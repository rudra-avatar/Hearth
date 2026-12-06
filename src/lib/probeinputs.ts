// Test 47 (p52k, 2.2.1): "Input icons report" for issue #11 (an input's own icon shows the default after the TV was switched off, until Settings is opened).
// Run it WHILE the default icon shows (TV off and on first). It reads what is stored, what Hearth loaded, the list drawn at start and the list the TV
// gives now, and says whether an edit is missing, dropped or no longer matches. Changes nothing saved. No names, no pictures, no memory figures.
// Report: /tmp/hearth-inputs-icons.txt (written when the TV is rooted; the text also shows on screen).

import {exec, shellQuote} from './apps';
import {classifyFailure} from './failure';
import {log} from './log';
import {STORAGE_KEY} from '../config/constants';
import {cachedInputs, listInputs} from './inputs';
import {loadConfig} from './storage';
import {INPUTS_FILE, editInfo, inputsReportLines} from './probeinputscmd';
import type {ProbeResult, ProbeTest} from './probe';

function storedEdits (): unknown {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		return raw ? (JSON.parse(raw) as {sourceEdits?: unknown}).sourceEdits : undefined;
	} catch { return undefined; }
}

function run (): Promise<ProbeResult> {
	const raw = editInfo(storedEdits());
	const loaded = editInfo(loadConfig().sourceEdits);
	const cache = cachedInputs();
	return listInputs().then((l) => l, () => null).then((fresh) => {
		const lines = inputsReportLines(raw, loaded, cache, fresh);
		lines.forEach((l) => log('Input icons report: ' + l));
		const text = lines.join('\n');
		return exec(`printf '%s\\n' ${shellQuote(text)} > ${INPUTS_FILE}; echo saved`, 10000).then(
			() => ({ok: true, text: text.slice(-1500) + '\nSaved: ' + INPUTS_FILE}),
			() => ({ok: true, text: text.slice(-1500) + '\n(file not written: no root; send this text)'})
		);
	});
}

export const INPUTS_TESTS: ProbeTest[] = [
	{
		id: 'inputicons', manual: true, label: '47. Input icons report (about 3 s)',
		description: 'For an input whose own icon or name shows the default after the TV was off (#11). Run it while the default shows: it lists the saved edits, the list drawn at start and the list the TV gives now, and says if an edit is missing, dropped or no longer matches. Changes nothing saved; no names or pictures are written. Report: /tmp/hearth-inputs-icons.txt (rooted TV) or copy the text.',
		run: () => run().catch((e): ProbeResult => ({ok: false, text: `FAILED (${classifyFailure(e)}): ${String(e && (e as Error).message ? (e as Error).message : e)}`}))
	}
];
