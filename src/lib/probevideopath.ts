// Tests 43 and 45 (p52a-2/p52b-3, 2.2.1): "Video path" read (issue #68, black picture / wrong aspect after a sam restart) and the SAM takeover repair log.
// Both read only. Commands and parsers: probevideopathcmd.ts, samrepaircmd.ts. (The sam-restart emulation tests were removed in p54: they cut an open HDMI input.)

import {exec} from './apps';
import {classifyFailure} from './failure';
import {log} from './log';
import type {ProbeResult, ProbeTest} from './probe';
import { VIDEOPATH_READ_COMMAND, parseVideoPath, videoPathText
} from './probevideopathcmd';
import {REPAIR_LOG_COMMAND, parseRepairLog, repairLogText} from './samrepaircmd';

const msg = (e: unknown): string => String(e && (e as Error).message ? (e as Error).message : e || 'unknown');
const fail = (e: unknown): ProbeResult => ({ok: false, text: `FAILED (${classifyFailure(e)}): ${msg(e)}`});

export const VIDEOPATH_TESTS: ProbeTest[] = [
	{
		id: 'videopathread', manual: true, label: '43. Video path: read (about 5 s)',
		description: 'Reads only, gives no verdict: when sam, videooutputd and umediaserver started, which app is in front, what the picture scaler names, the main video output and the video clients (an input open behind Hearth shows up there). Run it on Home, and again in a fault state, then send /tmp/hearth-videopath.txt. Needs a rooted TV.',
		run: () => exec(VIDEOPATH_READ_COMMAND, 30000).then((out): ProbeResult => {
			const r = parseVideoPath(out);
			const text = videoPathText(r);
			log('Video path: ' + text);
			return {ok: !!r.file && (r.now.scaler.vss !== null || r.now.main.found), text};
		}, fail)
	},
	{
		id: 'samrepairlog', manual: true, label: '45. SAM takeover: picture repair log (about 3 s)',
		description: 'Reads only. The SAM takeover checks the picture after its own sam restart and repairs it only in the issue #68 state. This shows whether a repair ever ran, worked or switched itself off. Report: /tmp/hearth-sam-repair.txt (send it if a repair ran). Needs a rooted TV.',
		run: () => exec(REPAIR_LOG_COMMAND, 20000).then((out): ProbeResult => {
			const r = parseRepairLog(out);
			const text = repairLogText(r);
			log('SAM repair log: ' + text);
			return {ok: r.found, text};
		}, fail)
	}
];
