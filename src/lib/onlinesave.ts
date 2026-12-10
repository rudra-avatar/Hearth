// p59d (user 2026-12-09): Settings -> Wallpaper -> "Save this wallpaper to the TV" (online slideshow only, needs root).
// The TV's own curl (wget as the second try) downloads the picture on screen again into the Wallpapers folder, so it can be chosen as a
// still wallpaper later. The address comes from the slideshow (lib/onlinesource.ts) and is checked by `savedPictureName`: only the three
// providers' picture addresses pass, so nothing else ever reaches the shell. The same picture always gets the same file name.

import {exec} from './apps';
import {log} from './log';
import {savedPictureName} from './onlinephotos';
import {shownOnlineAddress} from './onlinesource';

export const SAVE_FOLDER = '/media/developer/wallpapers';

/** The shell script: downloads to a `.part` file, keeps it only when it is a plausible picture, prints `saved <bytes>` or `failed <bytes>`. */
export function saveCommand (url: string, name: string): string {
	const f = `${SAVE_FOLDER}/${name}`;
	return `D='${SAVE_FOLDER}'; F='${f}'; T='${f}.part'; U='${url}'; mkdir -p "$D"; ` +
		'(curl -fsSL -m 90 -o "$T" "$U" || wget -qO "$T" -T 60 "$U") 2>/dev/null; ' +
		'S=$(wc -c < "$T" 2>/dev/null || echo 0); ' +
		'if [ "$S" -gt 1000 ] && [ "$S" -lt 12000000 ]; then mv -f "$T" "$F" && echo "saved $S"; else rm -f "$T"; echo "failed $S"; fi';
}

export interface SaveResult {ok: boolean; name: string; path: string; reason: string}          // path = the saved file (empty when not saved)

/** Saves the online picture on screen. `reason` = 'none' (no online picture with a known address on screen), 'no root' or a short text. */
export function saveOnlinePicture (): Promise<SaveResult> {
	const url = shownOnlineAddress();
	const name = savedPictureName(url);
	if (!name) { log('online: save asked, no picture with a known address on screen'); return Promise.resolve({ok: false, name: '', path: '', reason: 'none'}); }
	return exec(saveCommand(url, name), 120000).then((out) => {
		const m = /saved ([0-9]+)/.exec(out || '');
		if (m) { log(`online: picture saved as ${name}, ${Math.round(Number(m[1]) / 1024)} KB`); return {ok: true, name, path: `${SAVE_FOLDER}/${name}`, reason: ''}; }
		log('online: picture not saved (' + String(out || '').replace(/\s+/g, ' ').trim() + ')');
		return {ok: false, name, path: '', reason: 'download failed'};
	}, (e: Error) => {
		log('online: picture not saved, the shell did not run: ' + (e && e.message ? e.message : 'error'));
		return {ok: false, name, path: '', reason: 'no root'};
	});
}
