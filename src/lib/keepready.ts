// "Keep Hearth ready" (experimental), the part that runs on the TV through the Homebrew Channel's root shell. See
// keepreadycmd.ts (commands) and src/keepready/keepready.sh (what it does).

import keepShUrl from '../keepready/keepready.sh?rawurl';
import {loadRaw} from './rawasset';
import {exec} from './apps';
import {log} from './log';
import {isWebOS} from './luna';
import {KEEP_DIR, LIST_COMMAND, REMOVE_COMMAND, STATUS_COMMAND, installSteps, REPORT_COMMAND, keepProblemText, parseListAnswer, parseStatus, type KeepStatus} from './keepreadycmd';
import {failureText} from './failure';
import {t as tt} from '../i18n';



/** What the TV has (null when it could not be read). */
export function readKeepStatus (): Promise<KeepStatus | null> {
	if (!isWebOS()) return Promise.resolve(null);
	return exec(STATUS_COMMAND, 6000).then(parseStatus).catch(() => null);
}

let listKnown: boolean | null = null;      // K2: asked once per page start (the answer cannot change by itself)

/** K2: has this TV a memory list Keep can change? Only read when Settings opens; null while unknown or unreadable. */
export function readKeepList (): Promise<boolean | null> {
	if (!isWebOS()) return Promise.resolve(null);
	if (listKnown !== null) return Promise.resolve(listKnown);
	return exec(LIST_COMMAND, 20000).then((out) => {
		const found = parseListAnswer(out);
		if (found !== null) { listKnown = found; log(`keep: memory list ${found ? 'found' : 'not found'} on this TV`); }
		return found;
	}).catch(() => null);
}

/** P74: after `apply on` the script works in the background (memory list, restart of the memory manager, about 15 s on the TV).
 *  Reads its state every 3 s, at most 45 s; resolves '' when it is ok, else the plain reason. */
function waitForOutcome (): Promise<string> {
	const began = Date.now();
	const poll = (): Promise<string> => new Promise<void>((resolve) => { window.setTimeout(resolve, 3000); }).then(() => readKeepStatus()).then((status) => {
		const bad = status ? keepProblemText(status.state) : null;
		if (bad) return bad;
		if (status && status.state === 'ok') return '';
		return Date.now() - began > 100000 ? (keepProblemText('timeout') as string) : poll();
	});
	return poll();
}

// p2e: one writer / switcher of the TV script at a time. Two at once shared the side file (a write failed) and could mount the
// memory list twice (junior J5).
let last: Promise<unknown> = Promise.resolve();
function inTurn<T> (job: () => Promise<T>): Promise<T> {
	const next = last.then(job, job);
	last = next.catch(() => undefined);
	return next;
}

/** At start with the switch on: a copy of the script on the TV that differs in size from Hearth's is written again (no apply, so
 *  nothing restarts; the new one runs at the next start of the TV). Never throws. */
export function refreshKeepScript (): Promise<void> {
	return inTurn(refreshNow);
}

function refreshNow (): Promise<void> {
	if (!isWebOS()) return Promise.resolve();
	return loadRaw(keepShUrl).then((text) =>
		exec(`[ -f '${KEEP_DIR}/keepready.sh' ] && [ "$(wc -c < '${KEEP_DIR}/keepready.sh')" -ne ${text.length} ] && echo stale; true`, 5000).then((out) => {
			if (out.indexOf('stale') === -1) return undefined;
			const steps = installSteps(text).slice(0, -1);          // everything but `apply on`
			const run = (i: number): Promise<void> => (i >= steps.length ? Promise.resolve() : exec(steps[i].command, 15000).then(() => run(i + 1)));
			return run(0).then(() => log('keep: script on the TV brought up to date'));
		})
	).catch(() => undefined);
}

/** Turns it on or off on the TV (off removes everything). Resolves '' on success, else the reason in plain words. */
export function applyKeepReady (on: boolean, relaunch = false): Promise<string> {
	return inTurn(() => applyNow(on, relaunch)).then((why) => { listKnown = null; return why; });
}

/** The keep-in-memory lines for the Debug report; empty when there are none. */
export function readKeepReport (): Promise<string[]> {
	if (!isWebOS()) return Promise.resolve([]);
	return exec(REPORT_COMMAND, 6000).then((out) => out.split('\n').filter((l) => l !== '')).catch(() => []);
}

function applyNow (on: boolean, relaunch: boolean): Promise<string> {
	if (!isWebOS()) return Promise.resolve(tt('keepready.notRunningOnATv'));
	if (!on) {
		return exec(REMOVE_COMMAND, 12000).then((out) => { log('Keep ready: off'); return /result=off/.test(out) ? '' : tt('keepready.theTvDidNotConfirm'); }, (e: Error) => (e && e.message) || tt('keepready.noAnswer'));
	}
	return loadRaw(keepShUrl).then((text) => {
		const steps = installSteps(text, relaunch);
		const run = (i: number): Promise<string> => {
			if (i >= steps.length) return Promise.resolve('');
			return exec(steps[i].command, 15000).then((out) => {
				if (i === steps.length - 1 && !/result=ok/.test(out)) return tt('keepready.theTvDidNotConfirm');
				return run(i + 1);
			}, (e: Error) => failureText(e, tt('keepready.turnOnKeepHearthReady', {name: steps[i].name})));
		};
		return run(0);
	}).catch((error: Error) => error.message).then((why) => (why ? why : waitForOutcome())).then((why) => { log(`Keep ready: on ${why ? 'failed: ' + why : 'set'}`); return why; });
}
