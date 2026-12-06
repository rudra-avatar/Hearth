// Tests 30-32 (p9, 2.2.1): phone upload probe. 94 reads what the TV offers, 95 starts a short-lived listener and shows its address,
// 96 shows what arrived and stops it. Rooted TV. Commands, scripts and parsers: probeupcmd.ts. The upload goes into the probe's own
// folder (/media/developer/hearth-upload-probe), never the wallpaper folder.

import {exec} from './apps';
import {classifyFailure} from './failure';
import {writeFileCommands} from './homehookcmd';
import {PB_DIR} from './probebootcmd';
import {NODE_SCRIPT_TEXT, PY_SCRIPT_TEXT, READ_COMMAND, START_COMMAND, TOOLS_COMMAND, UP_JS, UP_LIMIT_S, UP_PY, UP_SH, UP_SCRIPT_TEXT, parseTools, parseUpLog, readText, startText, toolsText} from './probeupcmd';
import type {ProbeResult, ProbeTest} from './probe';

const clip = (text: string, n = 900): string => (text.length > n ? text.slice(0, n - 1) + '…' : text);
const msg = (e: unknown): string => String(e && (e as Error).message ? (e as Error).message : e || 'unknown');
const fail = (e: unknown): ProbeResult => ({ok: false, text: clip(`FAILED (${classifyFailure(e)}): ${msg(e)}`)});

function writeFile (path: string, text: string): Promise<void> {
	return writeFileCommands(path, text).reduce((chain, piece) => chain.then(() => exec(piece, 8000).then(() => undefined)), Promise.resolve<undefined>(undefined));
}

export const UP_TESTS: ProbeTest[] = [
	{
		id: 'up-tools', label: '30. Phone upload: what this TV offers',
		description: 'Looks for node and python3, the TV\'s network address, the wallpaper folder (creates and removes one empty hidden file there to see if it can be written) and the first firewall rules. Needs a rooted TV.',
		run: () => exec(TOOLS_COMMAND, 15000).then((out): ProbeResult => {
			const t = parseTools(out);
			return {ok: !!(t.ip && (t.node || t.python)), text: clip(toolsText(t))};
		}, fail)
	},
	{
		id: 'up-start', manual: true, label: `31. Phone upload: start the listener (ends after ${UP_LIMIT_S} s)`,
		description: 'Starts a small web server on the TV for one upload and shows its address (home network only, random port and code). Open the address on a phone on the same Wi-Fi and pick a picture. Saves into /media/developer/hearth-upload-probe only. Needs a rooted TV.',
		run: () => exec(`mkdir -p '${PB_DIR}'`, 5000)
			.then(() => writeFile(UP_JS, NODE_SCRIPT_TEXT)).then(() => writeFile(UP_PY, PY_SCRIPT_TEXT)).then(() => writeFile(UP_SH, UP_SCRIPT_TEXT))
			.then(() => exec(START_COMMAND, 25000)).then((out): ProbeResult => {
				const r = parseUpLog(out);
				return {ok: r.listening && !!r.url && !r.errors.length, text: clip((/@@already/.test(out) ? 'Already running. ' : '') + startText(r))};
			}, fail)
	},
	{
		id: 'up-read', label: '32. Phone upload: what arrived (and stop the listener)',
		description: 'Shows whether the phone reached the TV, whether a picture was saved and its size, then stops the listener. Run it after the phone says Done, or to cancel.',
		run: () => exec(READ_COMMAND, 10000).then((out): ProbeResult => {
			const r = parseUpLog(out);
			return {ok: r.saved.length > 0, text: clip(readText(r))};
		}, fail)
	}
];
