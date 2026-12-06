// p17 (2.2.1): deleting a picture, video, theme, language file or folder from Hearth's file picker (hold OK). Only INSIDE Hearth's own
// folders (never the folder itself, never a USB drive, never the network folder). Pure; the picker shows the confirmation pop-ups
// (a folder asks a second time because everything inside goes too).

import {THEME_FOLDER} from './themecmd';
import {LANGUAGE_FOLDER} from './langpack';
import {VIDEO_DIR} from './videowall';

const WALLPAPERS = '/media/developer/wallpapers';
const SAVERS = '/media/developer/screensavers';
export const OWN_FOLDERS: string[] = [WALLPAPERS, SAVERS, VIDEO_DIR, THEME_FOLDER, LANGUAGE_FOLDER];

/** True when `path` is a file or folder strictly inside one of Hearth's own folders, written plainly (no `..`, `.`, `//`, control characters). */
export function canDelete (path: string): boolean {
	if (path.charAt(0) !== '/' || /[\u0000-\u001f\u007f]/.test(path)) return false;
	if (/(^|\/)\.\.?(\/|$)/.test(path) || path.indexOf('//') >= 0 || path.charAt(path.length - 1) === '/') return false;
	return OWN_FOLDERS.some((root) => path.length > root.length + 1 && path.indexOf(root + '/') === 0);
}

const SQ = String.fromCharCode(39);
const quote = (s: string): string => SQ + s.split(SQ).join(SQ + '\\' + SQ + SQ) + SQ;

/** The shell command that deletes it and prints `deleted` when it is gone. Empty when the path is not allowed. */
export function deleteCommand (path: string, isDir: boolean): string {
	if (!canDelete(path)) return '';
	return `${isDir ? 'rm -rf --' : 'rm -f --'} ${quote(path)} 2>/dev/null; if [ -e ${quote(path)} ]; then echo failed; else echo deleted; fi`;
}
