// Test 147 (2.3.2 p5): what the TV reports about an app's video. Starts `screensaver.sh mediaprobe` (needs Hearth's screen saver
// on): after 40 s, time to go back to the video, it appends the raw answers to the report file.

import {exec} from './apps';
import {classifyFailure} from './failure';
import type {ProbeResult, ProbeTest} from './probe';

const S = '/media/developer/launcher-screensaver/screensaver.sh';
const COMMAND = `if grep -q mediaprobe '${S}' 2>/dev/null; then sh '${S}' mediaprobe; else echo missing; fi`;

export const MEDIA_TESTS: ProbeTest[] = [
	{
		id: 'savermedia', manual: true, label: '147. Saver: what the TV says about a video (40 s delay)',
		description: 'Run it, then go back to a video app within 40 s and leave the video playing (run again with it paused). Saves /media/developer/hearth-media-probe.txt: send it.',
		run: (): Promise<ProbeResult> => exec(COMMAND, 15000).then((out): ProbeResult => {
			const ok = /^started$/m.test(out);
			return {ok, text: ok ? 'Started. Go back to the video now. Report in 40 s: /media/developer/hearth-media-probe.txt' : 'Switch Hearth\'s screen saver on (or off and on again), then run this again.'};
		}, (e): ProbeResult => ({ok: false, text: `FAILED (${classifyFailure(e)})`}))
	}
];
