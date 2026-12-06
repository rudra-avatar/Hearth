// Test 43 (was 138; 139-142 removed in p54) (p52a-2, 2.2.1): "Video path". Issue #68 (webOS 7.6.0): after `sam` was killed and restarted, `videooutputd` and `umediaserver` (which subscribe to the
// foreground app at boot) can stay detached: the scaler's `vssForegroundAppID` is `none`, the picture is black or has a wrong aspect ratio.
// p52a-2 (user 2026-12-06): Test 139 of p52a restarted videooutputd while a laptop HDMI input was open behind Hearth and cut that input (clients [] afterwards); Test 138 called a
// healthy TV "detached". So: 138 only READS and gives no verdict; 139/140 EMULATE the restart of sam the takeover does (with a read BEFORE and AFTER, in a background script because
// the app may close); 141 reads the emulation result; 142 repairs (videooutputd, umediaserver only if still none) ONLY when the scaler named no app AND nothing but Hearth is open.
// Every restart row asks for a second OK within 20 s and refuses (guard) when an input/app is open behind Hearth (except 140, which needs one) or a video is active.
// Pure strings + parsers, tested in scripts/test-probevideopath.mjs. Every Luna address is the reporter's / Test 85's, UNVERIFIED on other TVs: raw answers are in the files.

export const VIDEOPATH_FILE = '/tmp/hearth-videopath.txt';
export const GUARD_FILE = '/tmp/hearth-videopath-guard.txt';
export const EMU_FILE = '/tmp/hearth-videopath-emu.txt';
export const SCALER_URI = 'luna://com.webos.service.videooutput/display/debugScalerStatus';
export const STATUS_URI = 'luna://com.webos.service.videooutput/getStatus';
const FG_URI = 'luna://com.webos.applicationManager/getForegroundAppInfo';
const ME = 'tld.my.customlauncher';
const SQ = String.fromCharCode(39);
const q = (s: string): string => SQ + s + SQ;
export const UNITS = ['sam', 'videooutputd', 'umediaserver'];

/** shell pieces shared by all commands: one-line Luna read, systemd unit line, app in front, "scaler names no app" test */
const HELPERS = [
	`lu () { luna-send -n 1 "$1" ${q('{}')} 2>&1 </dev/null | tr -d ${q('\\n')} | cut -c1-8000; }`,
	`ui () { U=$1; if command -v systemctl >/dev/null 2>&1; then O=$(systemctl show "$U.service" -p LoadState -p ActiveState -p SubState -p MainPID -p ActiveEnterTimestampMonotonic 2>&1 </dev/null | tr ${q('\\n')} ${q(' ')}); else O=nosystemctl; fi; echo "$U: $O pid=$(pidof $U 2>/dev/null | cut -d${q(' ')} -f1)"; }`,
	`fgid () { lu ${FG_URI} | sed -n ${q('s/.*"appId"[^"]*"\\([^"]*\\)".*/\\1/p')} | head -n 1; }`,
	// yes = the MAIN part of the scaler answer names no app (none or empty); no = it names one; unknown = no answer
	`lost () { S=$(lu ${SCALER_URI}); if [ -z "$S" ]; then echo unknown; return; fi; if echo "$S" | sed ${q('s/.*"main"//')} | grep -q -E ${q('"vssForegroundAppI[dD]"[[:space:]]*:[[:space:]]*"(none)?"')}; then echo yes; else echo no; fi; }`
].join('\n');

/** one reading of the picture path: app in front, scaler, status, and the sam unit (for before/after compares) */
const DUMP = (tag: string): string => [
	`echo "${tag}.fg=$(fgid)"`,
	`echo "${tag}.sam=$(ui sam)"`,
	`echo "${tag}.scaler=$(lu ${SCALER_URI})"`,
	`echo "${tag}.status=$(lu ${STATUS_URI})"`
].join('\n');

const STAMP = `$(date ${q('+%Y-%m-%d %H:%M:%S')})`;

/** Test 138, also the guard read of 139/140/142: reads only, writes `file`, prints it and `report=<file>` last. */
export const videoPathReadCommand = (file: string): string => [
	`R=${file}`,
	HELPERS,
	'{',
	`echo "== Hearth video path read ${STAMP}"`,
	'echo "up=$(cut -d. -f1 /proc/uptime)"',
	...UNITS.map((u) => `echo "unit.${u}=$(ui ${u})"`),
	`echo "units=$(systemctl list-units --all --no-legend 2>/dev/null | grep -i -E ${q('sam|videooutput|umediaserver')} | sed ${q('s/[[:space:]].*//')} | tr ${q('\\n')} ${q(' ')} | cut -c1-300)"`,
	DUMP('now'),
	'} > "$R" 2>&1',
	'cat "$R"',
	'echo "report=$R"',
	''
].join('\n');

export const VIDEOPATH_READ_COMMAND = videoPathReadCommand(VIDEOPATH_FILE);
// ---------------------------------------------------------------- parsers

export interface UnitRead {
	name: string;
	/** the raw `systemctl show` text, or `nosystemctl` */
	raw: string;
	load: string;
	active: string;
	sub: string;
	pid: number;
	/** seconds after boot when the unit became active; -1 unknown */
	sinceS: number;
}

export interface MainSink {found: boolean; connected: boolean | null; muted: boolean | null}

/** the MAIN part of the scaler answer */
export interface MainScaler {found: boolean; vss: string | null; client: string | null; w: number; h: number}

/** one reading of the picture path */
export interface Snap {
	fg: string;
	sam: UnitRead;
	scaler: MainScaler;
	main: MainSink;
	/** appIds of the video clients the TV lists (an input open behind Hearth shows up here) */
	clients: string[];
	/** the scaler/status gave no answer at all */
	empty: boolean;
}

const lines = (out: string): string[] => out.replace(/\r\n?/g, '\n').split('\n');

export function val (out: string, key: string): string {
	const pre = key + '=';
	const l = lines(out).filter((x) => x.indexOf(pre) === 0)[0];
	return l ? l.slice(pre.length).trim() : '';
}

const pick = (raw: string, key: string): string => {
	const m = new RegExp(`${key}=([^ ]*)`).exec(raw);
	return m ? m[1] : '';
};

export function parseUnit (name: string, line: string): UnitRead {
	const raw = line.replace(/^[^:]*:\s*/, '');
	const ts = pick(raw, 'ActiveEnterTimestampMonotonic');
	const pid = /pid=(\d+)/.exec(raw);
	const main = pick(raw, 'MainPID');
	return {
		name, raw, load: pick(raw, 'LoadState'), active: pick(raw, 'ActiveState'), sub: pick(raw, 'SubState'),
		pid: pid ? parseInt(pid[1], 10) : (/^\d+$/.test(main) ? parseInt(main, 10) : 0),
		sinceS: /^\d+$/.test(ts) && ts !== '0' ? Math.round(parseInt(ts, 10) / 1000000) : -1
	};
}

/** the `connected` / `muted` flags of the object that holds `"sink":"MAIN"` (null = not in the text) */
export function parseMainSink (status: string): MainSink {
	const m = /"sink"\s*:\s*"MAIN"/.exec(status);
	if (!m) return {found: false, connected: null, muted: null};
	const start = status.lastIndexOf('{', m.index);
	const end = status.indexOf('}', m.index);
	const obj = status.slice(start < 0 ? 0 : start, end < 0 ? status.length : end + 1);
	const flag = (k: string): boolean | null => {
		const f = new RegExp(`"${k}"\\s*:\\s*(true|false)`).exec(obj);
		return f ? f[1] === 'true' : null;
	};
	return {found: true, connected: flag('connected'), muted: flag('muted')};
}

export function parseVss (text: string): string | null {
	const m = /"vssForegroundAppI[dD]"\s*:\s*"([^"]*)"/.exec(text);
	return m ? m[1] : null;
}

/** `main` part of the scaler answer: vssForegroundAppID, vssClientAppID, source size. Without a `main` key the first vssForegroundAppID counts. */
export function parseMainScaler (scaler: string): MainScaler {
	const i = scaler.indexOf('"main"');
	const part = i < 0 ? scaler : scaler.slice(i);
	const vss = parseVss(part);
	const cl = /"vssClientAppI[dD]"\s*:\s*"([^"]*)"/.exec(part);
	const src = /"source"\s*:\s*\{[^}]*\}/.exec(part);
	const num = (k: string): number => {
		const f = src ? new RegExp(`"${k}"\\s*:\\s*(\\d+)`).exec(src[0]) : null;
		return f ? parseInt(f[1], 10) : -1;
	};
	return {found: i >= 0, vss, client: cl ? cl[1] : null, w: num('w'), h: num('h')};
}

/** appIds in the `"clients":[...]` list of the status answer */
export function parseClients (status: string): string[] {
	const m = /"clients"\s*:\s*\[([^\]]*)\]/.exec(status);
	if (!m) return [];
	const out: string[] = [];
	const re = /"appId"\s*:\s*"([^"]*)"/g;
	let f = re.exec(m[1]);
	while (f) { if (f[1]) out.push(f[1]); f = re.exec(m[1]); }
	return out;
}

/** one stage of a file: `now`, `before`, `after`, `after1`, `after2` */
export function snapOf (out: string, tag: string): Snap {
	const scaler = val(out, tag + '.scaler');
	const status = val(out, tag + '.status');
	return {
		fg: val(out, tag + '.fg'), sam: parseUnit('sam', val(out, tag + '.sam')), scaler: parseMainScaler(scaler), main: parseMainSink(status),
		clients: parseClients(status), empty: !scaler && !status
	};
}

const isNone = (v: string | null): boolean => v !== null && (v === '' || v.toLowerCase() === 'none');

/** the scaler names no app although an app is in front (the #68 state) */
export const scalerLost = (s: Snap): boolean => !s.empty && isNone(s.scaler.vss) && !!s.fg;

/** video clients other than Hearth (an HDMI input or app open behind Hearth) */
export const othersOf = (s: Snap): string[] => s.clients.filter((c) => c !== ME);

export type GuardMode = 'plain' | 'behind' | 'repair';

/** '' = allowed, else the reason nothing was done (user 2026-12-06: never restart with an input open behind Hearth, except the test that needs one) */
export function guard (s: Snap, mode: GuardMode): string {
	if (s.empty) return 'Not run: the TV gave no scaler/status answer, so the picture path cannot be checked (nothing was restarted).';
	if (s.fg !== ME) return `Not run: Hearth must be in front (in front now: ${s.fg || '?'}). Open Hearth and run it again.`;
	if (s.main.connected === true) return 'Not run: the main video output is active (a video seems to be playing). Stop it first.';
	const o = othersOf(s);
	if (mode === 'plain' && o.length) return `Not run: an input/app is open behind Hearth (${o.join(', ')}). Close it first, or use the test that needs one open.`;
	if (mode === 'behind' && !o.length) return 'Not run: no input is open behind Hearth. Open the HDMI input, press Home to come back to Hearth, then run it again.';
	if (mode === 'repair') {
		if (o.length) return `Not repaired: an input/app is open behind Hearth (${o.join(', ')}); a restart would cut it (Test 139 of p52a did that). Nothing was restarted.`;
		if (!scalerLost(s)) return `Nothing to repair: the scaler names ${s.scaler.vss === null ? 'its state without an app field' : s.scaler.vss}, not "none". Nothing was restarted.`;
	}
	return '';
}

const sinceText = (u: UnitRead): string => (u.sinceS >= 0 ? `${u.name} active since ${u.sinceS} s` : `${u.name} start unknown`) + (u.load === 'not-found' ? ' (no such unit)' : '');

const scalerWord = (s: Snap): string => (s.empty ? 'no answer' : s.scaler.vss === null ? 'no app field' : s.scaler.vss === '' ? '(empty)' : s.scaler.vss);
const srcWord = (s: Snap): string => (s.scaler.w < 0 ? '?' : `${s.scaler.w}x${s.scaler.h}`);
const mainWord = (s: Snap): string => (s.main.found ? `connected ${s.main.connected === null ? '?' : s.main.connected}, muted ${s.main.muted === null ? '?' : s.main.muted}` : 'not in the answer');
const clientsWord = (s: Snap): string => (s.clients.length ? s.clients.join(', ') : 'none');

export interface VideoPathRead {
	file: string;
	up: number;
	units: UnitRead[];
	unitList: string;
	now: Snap;
}

export function parseVideoPath (out: string): VideoPathRead {
	return {
		file: val(out, 'report'), up: parseInt(val(out, 'up'), 10) || 0,
		units: UNITS.map((u) => parseUnit(u, val(out, 'unit.' + u))), unitList: val(out, 'units'), now: snapOf(out, 'now')
	};
}

/** Test 138: facts only, NO verdict (a healthy TV with an input open behind Hearth also shows MAIN not connected) */
export function videoPathText (r: VideoPathRead): string {
	if (!r.file) return 'No answer from the TV.';
	const known = r.units.filter((u) => u.sinceS >= 0).sort((a, b) => a.sinceS - b.sinceS);
	const order = known.length ? 'Start order (seconds after boot): ' + known.map((u) => `${u.name} ${u.sinceS}`).join(', ') + '.' : 'Start order unknown (' + (r.units[0].raw === 'nosystemctl' ? 'no systemctl' : 'no timestamps') + (r.unitList ? '; units seen: ' + r.unitList : '') + ').';
	const s = r.now;
	return `${order} ${sinceText(r.units[0])}. In front: ${s.fg || '?'}. Scaler (main) names: ${scalerWord(s)}, source ${srcWord(s)}. MAIN sink ${mainWord(s)}. Video clients: ${clientsWord(s)}. `
		+ `Report: ${r.file} (send it). Facts only, no verdict: compare a read on Home with one taken in the fault state.`;
}

