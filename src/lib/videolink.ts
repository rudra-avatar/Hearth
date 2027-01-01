// V1 (tester, webOS 26, Chromium 132, test 148 on 2026-12-30): the page's origin is file://<app id>-webos there and a video outside the app's folder is
// refused ("Media load rejected by URL safety check"). A link to the file INSIDE the app folder, opened by a short address, plays (test 148 E).
// Only used after that refusal, so TVs that play the plain file:// address are untouched. The link is made again each time (an app update removes it).
import {exec} from './apps';
import {appDirFrom, extOf, shq} from './videotrials';

export const LINK_FOLDER = '_media';

/** The web view's own words for this refusal (the tester's TV also showed them as "URL_safety"). */
export function isUrlSafetyError (detail: string): boolean {
	return /URL[ _]safety/i.test(detail);
}

/** One name per chosen file, so a changed choice is never an address the web view already knows. */
export function linkName (path: string): string {
	let h = 0;
	for (let i = 0; i < path.length; i++) h = (h * 31 + path.charCodeAt(i)) | 0;
	return `wall-${(h >>> 0).toString(36)}.${extOf(path)}`;
}

export function linkCommand (path: string, appDir: string): string {
	const dir = appDir + '/' + LINK_FOLDER;
	return `[ -f ${shq(path)} ] && mkdir -p ${shq(dir)} && rm -f ${shq(dir)}/wall-* && ln -s ${shq(path)} ${shq(dir + '/' + linkName(path))} && echo linked || echo failed`;
}

/** Makes the link; resolves with the short address to play. */
export function linkVideo (path: string): Promise<string> {
	return exec(linkCommand(path, appDirFrom(window.location.href)), 15000).then((out) => {
		if (!/^linked$/m.test(out)) throw new Error('the link could not be made');
		return `${LINK_FOLDER}/${linkName(path)}`;
	});
}
