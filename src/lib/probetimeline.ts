// Tests 34-38 (p14, 2.2.1): cold-boot timeline and early-start run record. Commands and parsers: probetimelinecmd.ts. Rooted TV only.

import {exec} from './apps';
import {classifyFailure} from './failure';
import {launchParams} from './homehook';
import {writeFileCommands} from './homehookcmd';
import {pageStartUptime} from './probebootcmd';
import {
	EARLY_RUNS_CLEAR, EARLY_RUNS_READ, TL_ARM_COMMAND, TL_DIR, TL_DISARM_COMMAND, TL_END_UP, TL_LINK, TL_LINK_TEXT, TL_READ_COMMAND, TL_RUN_COMMAND,
	TL_SCRIPT, TL_SCRIPT_TEXT, earlyRunCommand, parseEarlyRuns, parseTlRead, summarizeEarlyRuns, summarizeTimeline
} from './probetimelinecmd';
import type {ProbeResult, ProbeTest} from './probe';

const clip = (text: string, n = 1100): string => (text.length > n ? text.slice(0, n - 1) + '…' : text);
const msg = (e: unknown): string => String(e && (e as Error).message ? (e as Error).message : e || 'unknown');
const fail = (e: unknown): ProbeResult => ({ok: false, text: clip(`FAILED (${classifyFailure(e)}): ${msg(e)}`)});

function writeFile (path: string, text: string): Promise<void> {
	return writeFileCommands(path, text).reduce((chain, piece) => chain.then(() => exec(piece, 8000).then(() => undefined)), Promise.resolve<undefined>(undefined));
}
const mkdir = (): Promise<void> => exec(`mkdir -p '${TL_DIR}'`, 5000).then(() => undefined);
const pageNow = (): number => (typeof performance !== 'undefined' && performance.now ? performance.now() : -1);

export const TIMELINE_TESTS: ProbeTest[] = [
	{
		id: 'tl-arm', manual: true, label: '34. Boot timeline: arm for the next cold boots',
		description: `Writes a start-up file so that every TV boot, from the moment Homebrew starts its scripts (about 45 s), logs the CPU of the busiest processes every 20 s until up=${TL_END_UP} s (low priority). Their CPU ticks count from power-on, so the first line already shows what ran before. Do 3 cold boots (unplug or power off at the wall), read with test 35, then run test 36. Needs a rooted TV.`,
		run: () => mkdir().then(() => writeFile(TL_SCRIPT, TL_SCRIPT_TEXT)).then(() => writeFile(TL_LINK, TL_LINK_TEXT)).then(() => exec(TL_ARM_COMMAND, 10000))
			.then((out): ProbeResult => (/armed/.test(out)
				? {ok: true, text: 'Armed: the next boots write the timeline. After each boot wait until up=300 s (about 5 min), then run test 35. Test 36 removes it.'}
				: {ok: false, text: 'FAILED: the start-up file could not be made executable (is the Homebrew start-up folder there?).'}), fail)
	},
	{
		id: 'tl-read', label: '35. Boot timeline: read the last boot and the one before',
		description: 'Summarises the latest timeline and the one before it: CPU by sample, the processes with the most CPU, the first line of each Hearth log (when our own scripts started). Reads only. Needs a rooted TV.',
		run: () => exec(TL_READ_COMMAND, 15000).then((out): ProbeResult => {
			const r = parseTlRead(out);
			if (!r.log.length && !r.prev.length) return {ok: false, text: `No timeline yet. ${r.armed ? 'Armed: cold-boot the TV and wait until up=300 s.' : 'Run test 34 first (or test 39 for a run now).'}`};
			const text = `${r.armed ? 'Armed. ' : 'Not armed. '}${r.running ? 'A run is still going. ' : ''}LATEST: ${summarizeTimeline(r.log, r.startUp)}`
				+ (r.prev.length ? ` BEFORE: ${summarizeTimeline(r.prev, r.prevStartUp)}` : '')
				+ (r.scripts.length ? ` Hearth logs (first line): ${r.scripts.join(' | ')}` : '');
			return {ok: true, text: clip(text, 1800)};
		}, fail)
	},
	{
		id: 'tl-disarm', label: '36. Boot timeline: remove the start-up file',
		description: 'Removes the start-up file of test 34 and stops a run that is going. The logs stay for test 35. Undo all removes everything too. Safe to run at any time. Needs a rooted TV.',
		run: () => exec(TL_DISARM_COMMAND, 10000).then((): ProbeResult => ({ok: true, text: 'Removed. No more timelines are written at boot.'}), fail)
	},
	{
		id: 'early-note', label: '37. Early start: note this boot',
		description: 'Adds one line to a record that survives cold boots: how this page was opened (the early-start activity from test 26 adds earlyProbe, anything else is the normal route) and at what second after power-on it started. Run it once after each cold boot, 3 boots per route; test 38 reads the record. Needs a rooted TV.',
		run: () => exec('cut -d. -f1 /proc/uptime', 5000).then((out): ProbeResult | Promise<ProbeResult> => {
			const now = parseInt(out.trim(), 10);
			const start = pageStartUptime(now, pageNow());
			const lp = launchParams();
			const route = /earlyProbe/.test(lp) ? 'activity' : 'normal';
			return exec(earlyRunCommand(route, start, lp), 8000).then((): ProbeResult => ({ok: start >= 0, text: `Noted: route ${route}, page start at about up=${start < 0 ? '?' : start + 's'}. Opened with: ${lp || 'nothing'}. Test 38 shows the record.`}));
		}, fail)
	},
	{
		id: 'early-runs', label: '38. Early start: read the record (3 boots per route)',
		description: 'Shows the boots noted by test 37, grouped by route, with the second after power-on at which the page started. Tell the route apart: activity = early-start activity armed (test 26), normal = the usual way. Reads only. Needs a rooted TV.',
		run: () => exec(EARLY_RUNS_READ, 10000).then((out): ProbeResult => {
			const runs = parseEarlyRuns(out);
			return {ok: runs.length > 0, text: clip(summarizeEarlyRuns(runs))};
		}, fail)
	},
	{
		id: 'early-clear', label: '39. Early start: clear the record',
		description: 'Deletes the record of test 37 so a new series can start. Needs a rooted TV.',
		run: () => exec(EARLY_RUNS_CLEAR, 8000).then((): ProbeResult => ({ok: true, text: 'Record cleared.'}), fail)
	},
	{
		id: 'tl-now', manual: true, label: '40. Boot timeline: run it now (one line, function check)',
		description: `Starts the same logger now, without a boot (low priority). The TV is already past up=${TL_END_UP} s, so it writes one line and ends. Use it only to check that the logger works; read with test 35. Needs a rooted TV.`,
		run: () => mkdir().then(() => writeFile(TL_SCRIPT, TL_SCRIPT_TEXT)).then(() => exec(TL_RUN_COMMAND, 15000)).then((out): ProbeResult => (/started/.test(out)
			? {ok: true, text: 'Logger ran once. Read it with test 35 in a few seconds.'}
			: {ok: /already/.test(out), text: /already/.test(out) ? 'A run is already going.' : 'FAILED: the script could not be written.'}), fail)
	}
];
