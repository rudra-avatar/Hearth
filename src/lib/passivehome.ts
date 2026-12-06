// "Home key reader (extra)" (2.2.1 p35, experimental), the part that runs on the TV through the Homebrew Channel's root shell. See
// passivehomecmd.ts (commands, texts) and src/passivehome/passivehome.sh (what it does). Replaces the p26 passivereader.ts (dead code).

import passiveSh from '../passivehome/passivehome.sh?raw';
import {exec} from './apps';
import {failureText} from './failure';
import {log} from './log';
import {isWebOS} from './luna';
import {REMOVE_COMMAND, STATUS_COMMAND, installSteps, parseStatus, problemText, type PassiveStatus} from './passivehomecmd';
import {t as tt} from '../i18n';

const lf = (text: string): string => text.replace(/\r\n?/g, '\n');     // plain line ends even from a Windows checkout

/** What the TV has (null when it could not be read). */
export function readPassiveStatus (): Promise<PassiveStatus | null> {
	if (!isWebOS()) return Promise.resolve(null);
	return exec(STATUS_COMMAND, 6000).then(parseStatus).catch(() => null);
}

/** Turns it on or off on the TV (off removes everything). Resolves '' on success, else the reason in plain words. */
export function applyPassiveHome (on: boolean): Promise<string> {
	if (!isWebOS()) return Promise.resolve(tt('passivehome.notOnATv'));
	if (!on) {
		return exec(REMOVE_COMMAND, 12000).then((out) => { log('passive Home reader: off'); return /result=off/.test(out) ? '' : tt('passivehome.theTvDidNotConfirm'); }, (e: Error) => (e && e.message) || tt('passivehome.noAnswer'));
	}
	const steps = installSteps(lf(passiveSh));
	const run = (i: number): Promise<string> => {
		if (i >= steps.length) return Promise.resolve('');
		return exec(steps[i].command, 15000).then((out) => {
			if (i === steps.length - 1 && !/result=ok/.test(out)) return problemText(out);
			return run(i + 1);
		}, (e: Error) => failureText(e, tt('passivehome.turnOnTheReader', {name: steps[i].name})));
	};
	return run(0).then((why) => { log(`passive Home reader: on ${why ? 'failed: ' + why : 'set'}`); return why; });
}
