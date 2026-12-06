// "Home key reader (extra)" (2.2.1 p35, experimental): one On/Off switch, its commands and texts. Pure (no imports of bundled
// files), so it can be tested on its own. The part that runs them is passivehome.ts, the TV script is src/passivehome/passivehome.sh,
// the reader is public/tools/homekeybridge.py (read only, never grabs a device; LG's Home bar still shows).

import {writeFileCommands, type InstallStep} from './homehookcmd';
import {t as tt} from '../i18n';

export const PASSIVE_DIR = '/media/developer/launcher-passivehome';
export const PASSIVE_LINK = '/var/lib/webosbrew/init.d/53-launcher-passivehome';
export const PASSIVE_LOG = '/tmp/hearth-passive-reader.log';

/** Writes the script and turns the switch on (the script's own `apply on` adds the start-up link and starts the reader). */
export function installSteps (scriptSh: string): InstallStep[] {
	const write = writeFileCommands(`${PASSIVE_DIR}/passivehome.sh`, scriptSh);
	return [
		{name: 'create the folder', command: `mkdir -p '${PASSIVE_DIR}'`},
		...write.map((command, i) => ({name: write.length > 1 ? `write passivehome.sh (${i + 1}/${write.length})` : 'write passivehome.sh', command})),
		{name: 'make the script runnable', command: `chmod +x '${PASSIVE_DIR}/passivehome.sh'`},
		{name: 'turn it on', command: `sh '${PASSIVE_DIR}/passivehome.sh' apply on`}
	];
}

/** Off: the script stops the reader and removes the link and its folder. When the script is not on the TV, the files are removed directly (and a reader that still runs is stopped by its pid file). */
export const REMOVE_COMMAND = `if [ -f '${PASSIVE_DIR}/passivehome.sh' ]; then sh '${PASSIVE_DIR}/passivehome.sh' apply off; else p=$(cat /tmp/hearth-passive-reader.pid 2>/dev/null); if [ -n "$p" ] && grep -q homekeybridge "/proc/$p/cmdline" 2>/dev/null; then kill "$p" 2>/dev/null; fi; rm -f '${PASSIVE_LINK}' /tmp/hearth-passive-reader.pid; rm -rf '${PASSIVE_DIR}'; echo result=off; fi`;

export const STATUS_COMMAND = `if [ -f '${PASSIVE_DIR}/passivehome.sh' ]; then sh '${PASSIVE_DIR}/passivehome.sh' status; else echo 'on=no reader=stopped linked=no python=unknown'; fi`;

export interface PassiveStatus {on: boolean; reader: boolean; linked: boolean; python: boolean | null}

/** null when the answer is not a status line (nothing is assumed). */
export function parseStatus (text: unknown): PassiveStatus | null {
	if (typeof text !== 'string') return null;
	const m = /on=(yes|no) reader=(running|stopped) linked=(yes|no) python=(yes|no|unknown)/.exec(text);
	return m ? {on: m[1] === 'yes', reader: m[2] === 'running', linked: m[3] === 'yes', python: m[4] === 'unknown' ? null : m[4] === 'yes'} : null;
}

/** The first line of the script's last answer to a failed `apply on`, as plain words. */
export function problemText (answer: string): string {
	if (/result=no-python/.test(answer)) return tt('passivehome.noPython');
	if (/result=no-reader/.test(answer)) return tt('passivehome.noReader');
	if (/result=not-running/.test(answer)) return tt('passivehome.notRunning', {PASSIVE_LOG});
	if (/result=no-folder/.test(answer)) return tt('passivehome.noFolder');
	return tt('passivehome.theTvDidNotConfirm');
}

export function passiveMessage (on: boolean, ok: boolean, why: string): string {
	if (!ok) return why || tt('passivehome.theTvDidNotConfirm');
	return on ? tt('passivehome.on') : tt('passivehome.off');
}
