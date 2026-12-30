// p17 (2.2.1): phone upload for wallpapers, runtime part (rooted exec). The listener lives only while the upload screen is open.
// Pure parts, scripts and commands: phoneupcmd.ts. The screen: screens/PhoneUpload.tsx.

import {exec} from './apps';
import {writeFileCommands} from './homehookcmd';
import {
	NODE_SCRIPT_TEXT, POLL_COMMAND, PREPARE_COMMAND, PU_CAPS, PU_JS, PU_LOOK, PU_MODE, PU_PY, PU_SCRIPT_TEXT, PU_SH, PY_SCRIPT_TEXT, START_COMMAND, STOP_COMMAND,
	parsePhoneLog, type PhoneMode, type PhoneState
} from './phoneupcmd';

function writeFile (path: string, text: string): Promise<void> {
	return writeFileCommands(path, text).reduce((chain, piece) => chain.then(() => exec(piece, 8000).then(() => undefined)), Promise.resolve<undefined>(undefined));
}

/** Writes the mode (p60a: `wall` pictures, `video` for the video wallpaper picker, `saver` for the saver picker) and the three script files, starts a fresh listener and resolves with its first log (address, engine, or the error). Rejects when exec is refused. */
export function startPhoneUpload (mode: PhoneMode = 'wall'): Promise<PhoneState> {
	return exec(PREPARE_COMMAND, 6000)
		.then(() => writeFile(PU_MODE, mode))
		.then(() => writeFile(PU_JS, NODE_SCRIPT_TEXT)).then(() => writeFile(PU_PY, PY_SCRIPT_TEXT)).then(() => writeFile(PU_SH, PU_SCRIPT_TEXT))
		.then(() => exec(START_COMMAND, 25000)).then(parsePhoneLog);
}

/** One read of the listener's log (number of pictures saved, still running). */
export function pollPhoneUpload (): Promise<PhoneState> {
	return exec(POLL_COMMAND, 6000).then(parsePhoneLog);
}

/** Stops the listener; never rejects. */
export function stopPhoneUpload (): Promise<void> {
	return exec(STOP_COMMAND, 6000).then(() => undefined, () => undefined);
}

/** p18: writes the look file the phone page's preview reads (`<address>/look`); never rejects (without it the page shows the picture alone). */
export function writePhoneLook (json: string): Promise<void> {
	return writeFile(PU_LOOK, json).then(() => undefined, () => undefined);
}

/** P2c: writes the TV video capability JSON the phone page reads (`<address>/caps`) in video/saver mode; never rejects. */
export function writePhoneCaps (json: string): Promise<void> {
	return writeFile(PU_CAPS, json).then(() => undefined, () => undefined);
}
