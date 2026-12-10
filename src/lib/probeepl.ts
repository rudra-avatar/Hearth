// Test 50 (p58c + p58d, 2.3.1): "Saver: lift the panel-care hold". For the webOS 9.2.2 report (G3: the TV never enters the saver after the start call).
// Runs `screensaver.sh epltest` on the TV (needs Hearth's screen saver switched on, so the script is installed): the same steps as the Show screen saver
// row: the TV's own start call; when the TV stays out of the saver, the panel-care hold (oledepl, setEplAppInfo) is lifted for the app in front, the
// start call is made again, and the policy is put back when the saver has closed. Report file /tmp/hearth-epl-test.txt; the verdict word and
// the lines "epl:" in /tmp/launcher-screensaver.log say whether it worked. Press any key to end the saver afterwards.

import {exec} from './apps';
import {classifyFailure} from './failure';
import type {ProbeResult, ProbeTest} from './probe';

export const EPL_FILE = '/tmp/hearth-epl-test.txt';
const DIR = '/media/developer/launcher-screensaver';
export const EPL_COMMAND = `S=${DIR}/screensaver.sh; if [ ! -f "$S" ]; then echo installed=no; elif ! grep -q epltest "$S"; then echo installed=old; else sh "$S" epltest 2>&1 | tail -n 6; fi`;

export interface EplResult {installed: boolean; old: boolean; file: string; verdict: string; front: string; answer: string}

const val = (out: string, key: string): string => {
	const m = new RegExp(`(?:^|\\n)${key}=([^\\n]*)`).exec(out.replace(/\r\n?/g, '\n'));
	return m ? m[1].trim() : '';
};

export function parseEpl (out: string): EplResult {
	return {installed: val(out, 'installed') !== 'no', old: val(out, 'installed') === 'old', file: val(out, 'report'), verdict: val(out, 'verdict'), front: val(out, 'front'), answer: val(out, 'answer')};
}

const WORDS: Record<string, string> = {
	'lift-worked': 'The TV refused at first; after lifting the panel-care hold the saver STARTED.',
	'lift-failed': 'The panel-care hold was lifted, but the saver still did NOT start.',
	'started-without-lift': 'The saver started with the TV\'s own call, no hold in the way right now.',
	'unsupported': 'This TV has no panel-care call (setEplAppInfo): nothing was changed.',
	'no-lift': 'The TV stayed out of the saver and no lift was possible for the app in front (HDMI, live TV or no app).',
	'unknown': 'No clear result.'
};

export function eplText (r: EplResult): string {
	if (!r.installed) return 'Hearth\'s screen saver is off, so its script is not on the TV. Switch the screen saver on (System tab) and run this again.';
	if (r.old) return 'The saver script on the TV is an older copy without this test. Switch the screen saver off and on again in the Screen saver tab (or restart Hearth) so the new script is written, then run this again.';
	if (!r.file) return 'No answer from the TV.';
	return `${WORDS[r.verdict] || WORDS.unknown} Verdict: ${r.verdict || 'none'}. App in front: ${r.front || '?'}. TV answer to the lift: ${r.answer || 'none'}. Report: ${r.file}; also the lines "epl:" in /tmp/launcher-screensaver.log (send both). Press any key to end the saver.`;
}

export const EPL_TESTS: ProbeTest[] = [
	{
		id: 'saverepl', manual: true, label: '50. Saver: lift the panel-care hold (about 25 s)',
		description: 'For OLED TVs where the saver never starts (webOS 9.2.2, G3). Starts the saver; if the TV refuses, tells LG\'s panel care that the app in front may show a saver, asks again, then puts the setting back. Run after pressing a key on the remote (inside the 30 minute hold). Needs a rooted TV with Hearth\'s screen saver on. Saves /tmp/hearth-epl-test.txt: send it.',
		run: (): Promise<ProbeResult> => exec(EPL_COMMAND, 60000).then((out): ProbeResult => {
			const r = parseEpl(out);
			return {ok: r.installed && !r.old && (r.verdict === 'lift-worked' || r.verdict === 'started-without-lift'), text: eplText(r)};
		}, (e): ProbeResult => ({ok: false, text: `FAILED (${classifyFailure(e)}): ${String(e && (e as Error).message ? (e as Error).message : e)}`}))
	}
];
