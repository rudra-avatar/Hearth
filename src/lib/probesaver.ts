// Saver tests (Tests tab, rooted TV, read-only reports): 33 Saver report (saver shows nothing), 42 what the running saver sees, 44 Saver report: full.
// Commands and parsers: probesaverreportcmd.ts, saverviewcmd.ts, probesaverfullcmd.ts. (The old saver probe variants 49-53 were removed in p54.)

import {exec} from './apps';
import {SAVER_VIEW_COMMAND, parseSaverView, saverViewText} from './saverviewcmd';
import {classifyFailure} from './failure';
import {REPORT_COMMAND, parseSaverReport, saverReportText} from './probesaverreportcmd';
import {FULL_COMMAND, parseSaverFull, saverFullText} from './probesaverfullcmd';
import type {ProbeResult, ProbeTest} from './probe';

const msg = (e: unknown): string => String(e && (e as Error).message ? (e as Error).message : e || 'unknown');

export const SAVER_PROBE_TESTS: ProbeTest[] = [
	{
		id: 'saverreport', manual: true, label: '33. Saver report: the saver shows nothing',
		description: 'For "Starting the screen saver..." and then nothing on screen. Starts the saver now (the same call as the Show screen saver row) and takes a report for about 20 s: what the TV is (webOS, model), the saver script\'s own diagnosis, the power state and the app in front 2, 5, 9 and 14 s after the start, saver processes, and the TV\'s journal lines of our saver and of QML errors. Written to /tmp/hearth-saver-report.txt on the TV: send that file (ssh root@<TV address> cat /tmp/hearth-saver-report.txt). Press any key to end the saver afterwards. Needs a rooted TV with the screen saver on. Changes nothing.',
		run: (): Promise<ProbeResult> => exec(REPORT_COMMAND, 70000).then((out): ProbeResult => {
			const r = parseSaverReport(out);
			return {ok: r.shown === 'shown', text: saverReportText(r)};
		}, (e): ProbeResult => ({ok: false, text: `FAILED (${classifyFailure(e)}): ${msg(e)}`}))
	},
	{
		id: 'saverfull', manual: true, label: '44. Saver report: full (about 60 s)',
		description: 'ONE report for every saver problem (black at the start or at each loop, the saver over playing video, a saver that shows nothing). Starts the saver twice and ends it again: start time, power and app in front, the video state, a refusal test with the TV\'s own request, and the TV\'s logs. For video: start a video in an app and leave it in front, then run; once with the Hearth saver on and once off (System tab). Saves /tmp/hearth-saver-full.txt (send it). Facts only. Needs a rooted TV.',
		run: (): Promise<ProbeResult> => exec(FULL_COMMAND, 110000).then((out): ProbeResult => {
			const r = parseSaverFull(out);
			return {ok: !!r.file, text: saverFullText(r)};
		}, (e): ProbeResult => ({ok: false, text: `FAILED (${classifyFailure(e)}): ${msg(e)}`}))
	},
	{
		id: 'saverview', manual: true, label: '42. Saver: what the TV\'s running saver sees (about 3 s)',
		description: 'For a saver that shows nothing (webOS 9.2.2). Reads only: the stock saver\'s files, the QML files and whether our mount covers them, and for every saver process whether it runs in the same mount namespace as the system. Saves the full text to /tmp/hearth-saver-view.txt. Needs a rooted TV.',
		run: (): Promise<ProbeResult> => exec(SAVER_VIEW_COMMAND, 20000).then((out): ProbeResult => {
			const v = parseSaverView(out);
			return {ok: !!v.file, text: saverViewText(v)};
		}, (e): ProbeResult => ({ok: false, text: `FAILED (${classifyFailure(e)}): ${msg(e)}`}))
	},
];
