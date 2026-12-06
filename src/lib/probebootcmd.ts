// Tests 26-28 (early start, p6, 2.2.1): pure commands and parsers, so they can be tested on their own (scripts/test-probeboot.mjs). Nothing here runs on
// its own; probeboot.ts runs it from the Tests tab (rooted TV). ONE persistent activitymanager activity (launch-home way, gprot42, MIT) opens Hearth when the
// TV reports core-boot-done; it is found and cancelled by NAME through the list (every luna-send run is a new creator).


export const PB_DIR = '/media/developer/launcher-probe';
export const HEARTH_ID = 'tld.my.customlauncher';
export const ACT_NAME = `${HEARTH_ID}.probeboot`;
const AM = 'luna://com.webos.service.activitymanager';
const SQ = String.fromCharCode(39);

/** The activity: when core-boot-done is true, open Hearth with the launch parameter earlyProbe (nothing else, never closes LG Home). */
export const ACTIVITY_JSON = '{"activity":{"name":"' + ACT_NAME + '","description":"Hearth early start probe","type":{"foreground":true,"persist":true,"continuous":true},'
	+ '"trigger":{"method":"luna://com.webos.bootManager/getBootStatus","params":{"subscribe":true},"where":{"prop":["signals","core-boot-done"],"op":"=","val":true}},'
	+ '"callback":{"method":"luna://com.webos.applicationManager/launch","params":{"id":"' + HEARTH_ID + '","params":{"earlyProbe":1}}}},"start":true}';

/** Shell text: the ids of our probe activities, one per line (each activity starts with "activityId" in the list answer). */
const LIST_OURS = `luna-send -n 1 ${AM}/list ${SQ}{"details":true,"subscribers":true,"current":true,"internal":true}${SQ} 2>/dev/null </dev/null`
	+ ` | sed ${SQ}s/"activityId":/\\\n/g${SQ}`
	+ ` | sed -n ${SQ}s/^\\([0-9][0-9]*\\),.*"name":"${ACT_NAME.replace(/\./g, '\\.')}".*/\\1/p${SQ}`;

/** Makes the activity unless one is there; keeps the id in a file. Prints armed=<id>, already=<ids> or failed=<reply>. */
export const ARM_COMMAND = [
	`mkdir -p '${PB_DIR}'`,
	`ids=$(${LIST_OURS} | tr ${SQ}\\n${SQ} ${SQ} ${SQ})`,
	'if [ -n "$ids" ]; then echo "already=$ids"; exit 0; fi',
	`out=$(luna-send -n 1 ${AM}/create ${SQ}${ACTIVITY_JSON}${SQ} 2>&1 </dev/null)`,
	`id=$(printf ${SQ}%s${SQ} "$out" | sed -n ${SQ}s/.*"activityId":\\([0-9][0-9]*\\).*/\\1/p${SQ})`,
	`if [ -z "$id" ]; then echo "failed=$(printf ${SQ}%s${SQ} "$out" | tr -d ${SQ}\\n${SQ} | cut -c1-160)"; exit 0; fi`,
	`echo "$id" > '${PB_DIR}/activity.id'`,
	'echo "armed=$id"'
].join('; ');

/** Cancels every copy of the activity by id. Prints cancelled=<count>. */
export const CANCEL_COMMAND = [
	`n=0; for id in $(${LIST_OURS}); do luna-send -n 1 ${AM}/cancel "{\\"activityId\\":$id}" >/dev/null 2>&1 </dev/null; n=$((n+1)); done`,
	`rm -f '${PB_DIR}/activity.id'`,
	'echo "cancelled=$n"'
].join('; ');

/** The same cancel, for Undo all (no output, no marker folder needed): a persistent activity must never outlive the app. */
export const CANCEL_QUIET = `for id in $(${LIST_OURS}); do luna-send -n 1 ${AM}/cancel "{\\"activityId\\":$id}" >/dev/null 2>&1 </dev/null; done; true`;

const M_IDS = '@@ids';
const M_UP = '@@up';
const M_HELPER = '@@helper';
const M_KEEP = '@@keep';

/** Reads: our activity ids, the uptime, the first line of the helper log and of the keep-ready log. */
export const EARLY_READ_COMMAND = [
	`echo ${M_IDS}; ${LIST_OURS}`,
	`echo ${M_UP}; cut -d' ' -f1 /proc/uptime`,
	`echo ${M_HELPER}; head -n 1 /tmp/launcher-homehook.log 2>/dev/null`,
	`echo ${M_KEEP}; head -n 1 /tmp/hearth-keep.log 2>/dev/null`
].join('; ');

function between (text: string, from: string, to: string): string {
	const a = text.indexOf(from);
	if (a === -1) return '';
	const start = a + from.length;
	const b = to ? text.indexOf(to, start) : -1;
	return text.slice(start, b === -1 ? text.length : b).trim();
}

export interface EarlyRead {
	ids: string[];
	uptime: number;
	helper: string;
	keep: string;
}

export function parseEarlyRead (out: string): EarlyRead {
	const text = out.replace(/\r\n?/g, '\n');
	const ids = between(text, M_IDS, M_UP).split('\n').map((s) => s.trim()).filter((s) => /^\d+$/.test(s));
	const up = parseFloat(between(text, M_UP, M_HELPER));
	return {ids, uptime: isNaN(up) ? -1 : up, helper: between(text, M_HELPER, M_KEEP), keep: between(text, M_KEEP, '')};
}

/** When this page started, in seconds of TV uptime: the uptime now minus the page's own clock (performance.now() counts from the page start; Date does not, the TV sets its clock after boot). */
export function pageStartUptime (uptimeNow: number, pageMs: number): number {
	return uptimeNow < 0 || pageMs < 0 ? -1 : Math.max(0, Math.round(uptimeNow - pageMs / 1000));
}

// ---- native Home category ----

export function parseKeyed (out: string, key: string): string {
	const m = new RegExp(`(?:^|\\n)${key}=([^\\n]*)`).exec(out.replace(/\r\n?/g, '\n'));
	return m ? m[1].trim() : '';
}

// ---- preload manager + LG Home restart log (counts and CPU; no memory) ----

/** LG Home's files and any checkpoint (CRIU) names, names only; read only. */
export const LGHOME_COMMAND = [
	'H=/usr/palm/applications/com.webos.app.home',
	'echo "@@folder"; ls "$H" 2>&1 | head -n 30',
	'echo "@@layout"; find "$H" -maxdepth 3 \\( -iname "*layout*" -o -iname "*shelf*" \\) 2>/dev/null | head -n 15',
	'echo "@@criu"; command -v criu 2>/dev/null; for d in /var /tmp /usr/palm /media/cryptofs; do find "$d" -maxdepth 4 \\( -iname "*criu*" -o -iname "*checkpoint*" \\) 2>/dev/null | head -n 6; done',
	'echo "@@end"'
].join('; ');

// ---- reboot compare ----

export interface RebootRead {
	kind: string;
	markDate: string;
	markUp: number;
	nowUp: number;
	nowDate: string;
	answer: string;
	power: string;
	reset: string;
	reasons: string;
}

/** True when the uptime now is lower than at the marker: the TV started again since then (a shell or Luna reboot, not a standby). */
export function restarted (r: RebootRead): boolean {
	return r.markUp >= 0 && r.nowUp >= 0 && r.nowUp < r.markUp;
}
