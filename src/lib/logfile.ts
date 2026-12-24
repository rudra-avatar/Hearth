// Keeps the event log in the one report file (REPORT_FILE) on a rooted TV, so it survives an app restart.
// Opening the Debug tab overwrites the file with the full report; in between, new events are appended in batches.
// Debug tab off: it begins after the TV has settled, and only when root works.
// Debug tab on (2.3.2 p2): it begins at once, is retried until the TV answers, and the file is kept across restarts
// (a second real copy in REPORT_KEEP_FILE; REPORT_FILE is restored from it after each restart).

import {exec, shellQuote} from './apps';
import {rootState} from './failure';
import {allLogLines, onLog} from './log';
import {REPORT_FILE, REPORT_KEEP_FILE} from './debuginfo';

const KEEP_LINES = 100;          // what is kept from the last run
const CAP_BYTES = 65536;         // while running, the file is cut back to its last lines once it passes this
const CAP_LINES = 300;
const FLUSH_MS = 4000;
/** Debug tab on: when to try, counted from the call. The Homebrew service can answer as late as 45 s after the TV starts. */
const KEEP_TRIES_MS = [500, 5000, 15000, 30000, 60000, 120000];
/** f3: two real files. An older version's link is removed; after a TV start REPORT_FILE is restored from the kept copy. */
const PREPARE = `[ -L ${REPORT_FILE} ] && rm -f ${REPORT_FILE}; [ -f ${REPORT_FILE} ] || cp ${REPORT_KEEP_FILE} ${REPORT_FILE} 2>/dev/null; true`;
const MIRROR = `cp -f ${REPORT_FILE} ${REPORT_KEEP_FILE}`;
/** f3: the helper's and SAM's own logs, added to the report so they can be read without SSH. */
const SCRIPT_LOGS = ['/tmp/launcher-homehook.log', '/tmp/launcher-takeover.log']
	.map((f) => `[ -f ${f} ] && { echo '== ${f}'; tail -n 40 ${f}; } >> ${REPORT_FILE}`).join('; ');

let before: string[] = [];       // the end of the file as the last run left it
let queue: string[] = [];
let timer = 0;
let live = false;
let keep = false;          // the Debug tab is on
let listening = false;

/** What the file held when this run started (newest last). */
export function previousRunLines (): string[] { return before.slice(); }

function flush (): void {
	timer = 0;
	if (!queue.length) return;
	const batch = queue;
	queue = [];
	// the size check runs only after an append (nothing runs while idle): over the cap, keep the last lines
	const cap = `s=$(wc -c < ${REPORT_FILE}); if [ "$s" -gt ${CAP_BYTES} ]; then tail -n ${CAP_LINES} ${REPORT_FILE} > ${REPORT_FILE}.t && cat ${REPORT_FILE}.t > ${REPORT_FILE}; rm -f ${REPORT_FILE}.t; fi`;
	const mirror = keep ? `; ${MIRROR}` : '';
	exec(`printf '%s\\n' ${batch.map(shellQuote).join(' ')} >> ${REPORT_FILE}; ${cap}${mirror}`, 5000).catch(() => undefined);
}

/** Overwrite the file with the full report (the Debug tab does this each time it opens). */
export function writeReport (text: string): Promise<unknown> {
	queue = [];
	return exec(`${keep ? PREPARE + '; ' : ''}printf '%s' ${shellQuote(text)} > ${REPORT_FILE}; ${SCRIPT_LOGS}${keep ? '; ' + MIRROR : '; true'}`, 5000).catch(() => undefined);
}

// read the old tail and trim the file to it, so it never grows without end
const TRIM = `t=$(tail -n ${KEEP_LINES} ${REPORT_FILE} 2>/dev/null); printf '%s\\n' "$t" > ${REPORT_FILE}; printf '%s\\n' "$t"`;

function remember (out: string): void { before = out.split('\n').filter((l) => l.trim() !== ''); }

function begin (): boolean {
	if (rootState() !== 'yes') return false;
	live = true;
	queue = allLogLines();
	exec(TRIM, 5000).then(remember, () => undefined);
	timer = window.setTimeout(flush, FLUSH_MS);
	return true;
}

/** Debug tab on: link, trim and write what is logged so far in one call, without waiting for root to be known. */
function beginKept (): Promise<boolean> {
	const lines = allLogLines();
	// already writing (the Debug tab was switched on just now): nothing to add, nothing is written twice
	const add = live || !lines.length ? '' : `; printf '%s\\n' ${lines.map(shellQuote).join(' ')} >> ${REPORT_FILE}`;
	const was = live;
	return exec(`${PREPARE}; { ${TRIM}${add}; ${MIRROR}; }`, 8000).then((out) => {
		if (!was) {
			remember(out);
			queue = allLogLines().slice(lines.length);          // logged while the call was under way
			live = true;
			if (queue.length && !timer) timer = window.setTimeout(flush, FLUSH_MS);
		}
		return true;
	}, () => false);
}

/** Debug tab off: start after `delayMs`, try once more later if root was not known yet. On: see KEEP_TRIES_MS.
 *  Returns a stop function. */
export function startLogFile (delayMs: number, debugOn = false): () => void {
	let t1 = 0;
	let t2 = 0;
	let stopped = false;
	keep = debugOn;
	if (!listening) {
		listening = true;
		onLog((line) => {
			if (!live) return;
			queue.push(line);
			if (!timer) timer = window.setTimeout(flush, FLUSH_MS);
		});
	}
	if (debugOn) {
		const attempt = (i: number): void => {
			t1 = window.setTimeout(() => {
				beginKept().then((ok) => { if (!ok && !stopped && i + 1 < KEEP_TRIES_MS.length) attempt(i + 1); });
			}, KEEP_TRIES_MS[i] - (i ? KEEP_TRIES_MS[i - 1] : 0));
		};
		attempt(0);
	} else if (!live) {
		t1 = window.setTimeout(() => { if (!begin()) t2 = window.setTimeout(begin, 25000); }, delayMs);
	}
	return () => { stopped = true; window.clearTimeout(t1); window.clearTimeout(t2); };
}
