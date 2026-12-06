// Test 45 (was 144) (p52b-3, 2.2.1): "SAM repair: what happened". Reads only. The SAM takeover (takeover.sh) checks the picture after its own sam restart and repairs
// it only in the #68 state (p52b-2); every decision goes to `repair.log` in the takeover folder. This row shows that log and says in one line whether a repair
// ever ran, worked, or switched itself off. Needs a rooted TV; nothing is restarted.

export const REPAIR_DIR = '/media/developer/launcher-takeover';
export const REPAIR_REPORT = '/tmp/hearth-sam-repair.txt';

const D = REPAIR_DIR;

export const REPAIR_LOG_COMMAND = [
	`R=${REPAIR_REPORT}`,
	'{',
	'echo "== Hearth SAM repair log $(date \'+%Y-%m-%d %H:%M:%S\')"',
	'echo "up=$(cut -d. -f1 /proc/uptime)"',
	`echo "dir=$([ -d ${D} ] && echo yes || echo no)"`,
	`echo "enabled=$([ -f ${D}/enabled ] && echo yes || echo no)"`,
	`echo "off=$([ -f ${D}/repair-off ] && echo yes || echo no)"`,
	`echo "try=$([ -f ${D}/repair-try ] && echo yes || echo no)"`,
	`echo "restart-used=$([ -f ${D}/method ] && echo yes || echo no)"`,
	`echo "lines=$(wc -l < ${D}/repair.log 2>/dev/null | tr -d ' ')"`,
	'echo "== log (last 60 lines)"',
	`tail -n 60 ${D}/repair.log 2>/dev/null`,
	'echo "== end"',
	'} > "$R" 2>&1',
	'cat "$R"',
	'echo "report=$R"',
	''
].join('\n');

export interface RepairLog {
	found: boolean;
	dir: boolean;
	off: boolean;
	unfinished: boolean;
	lines: number;
	restarts: number;
	tried: number;
	worked: number;
	failed: number;
	last: string;
	file: string;
}

const flag = (out: string, k: string): boolean => new RegExp(`^${k}=yes$`, 'm').test(out);

export function parseRepairLog (out: string): RepairLog {
	const m = /^lines=(\d*)$/m.exec(out);
	const i = out.indexOf('== log');
	const body: string[] = i < 0 ? [] : out.slice(i).split('\n').slice(1).filter((l) => l && l.indexOf('== end') !== 0 && l.indexOf('report=') !== 0);
	const count = (s: string): number => body.filter((l) => l.indexOf(s) >= 0).length;
	const f = /^report=(.*)$/m.exec(out);
	return {
		found: !!m && out.indexOf('== Hearth SAM repair log') >= 0,
		dir: flag(out, 'dir'), off: flag(out, 'off'), unfinished: flag(out, 'try'),
		lines: m && m[1] ? parseInt(m[1], 10) : 0,
		restarts: count('sam restart ahead'),
		tried: count('repairing, videooutputd first'),
		worked: count('repaired: the scaler names an app again'),
		failed: count('did not help: the scaler still names no app'),
		last: body.length ? body[body.length - 1].slice(0, 200) : '',
		file: f ? f[1] : REPAIR_REPORT
	};
}

export function repairLogText (r: RepairLog): string {
	if (!r.found) return 'No answer from the TV. UNVERIFIED.';
	if (!r.dir) return 'The SAM takeover is not installed on this TV (no takeover folder): nothing to report.';
	const state = r.off ? 'The repair is switched off for good (a repair did not help or never finished).' : r.unfinished ? 'A repair is marked as running (or never finished).' : 'The repair is on.';
	if (!r.lines) return `${state} The log is empty: the takeover has not restarted sam since it was installed, or it was cleared. Report: ${r.file}.`;
	return `${state} Sam restarts of the takeover logged: ${r.restarts}. Repairs tried: ${r.tried}, worked: ${r.worked}, did not help: ${r.failed}. `
		+ `${r.tried === 0 ? 'No repair ever ran (the picture was fine or a safety check stopped it: see the log). ' : ''}Last line: ${r.last || 'none'}. Report: ${r.file} (send it if a repair ran). UNVERIFIED on a TV.`;
}
