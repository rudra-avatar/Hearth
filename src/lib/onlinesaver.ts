// p4a/F3: online pictures for the screen saver. The saver runs outside Hearth and can only play files: the TV keeps 3 pictures (the
// saver's own folder) and a list of QUEUE addresses; while the saver runs, its script replaces each used picture with the next address
// (screensaver.sh, `feed`). Hearth renews the list when it is old or the source changed. The addresses pass `savedPictureName` first.

import {exec} from './apps';
import {log} from './log';
import {rootState} from './failure';
import {fetchText} from './weathernet';
import {ANY_SOURCE, anyOrder, nextOnlinePhoto, savedPictureName, tryInOrder} from './onlinephotos';
import {SAVER_DIR, SAVER_ONLINE_DIR} from './screensavercmd';
import {writeFileCommands} from './homehookcmd';

export const SAVER_SLOTS = 3;
const QUEUE = 500;
const REFRESH_MS = 6 * 60 * 60 * 1000;
const STAMP = 'hearth:saverOnline3';

export const slotName = (n: number): string => `online-${n < 10 ? '0' : ''}${n}.jpg`;

/** Downloads beside the slot and renames over it; prints `saved new` (the slot was empty), `saved` or `failed`. */
export function fetchCommand (url: string, slot: number): string {
	const f = `${SAVER_ONLINE_DIR}/${slotName(slot)}`;
	// G2: never make the saver's folder again after it was removed
	return `[ -d '${SAVER_DIR}' ] || { echo failed; exit 0; }; mkdir -p '${SAVER_ONLINE_DIR}'; F='${f}'; T='${f}.part'; U='${url}'; (curl -fsSL -m 90 -o "$T" "$U" || wget -qO "$T" -T 60 "$U") 2>/dev/null; ` +
		'S=$(wc -c < "$T" 2>/dev/null || echo 0); if [ "$S" -gt 1000 ] && [ "$S" -lt 12000000 ]; then N=""; [ -f "$F" ] || N=" new"; mv -f "$T" "$F" && echo "saved$N"; else rm -f "$T"; echo failed; fi';
}

function isFresh (key: string): boolean {
	try {
		const s = JSON.parse(localStorage.getItem(STAMP) || '') as {key?: string; at?: number};
		const age = Date.now() - Number(s.at);
		return s.key === key && age >= 0 && age < REFRESH_MS;
	} catch (e) {
		return false;
	}
}

let generation = 0;          // G2: raised when the saver is removed: work still under way stops
let filled = '';             // G2: source whose 3 pictures were just fetched: not downloaded a second time

/** The saver was removed (its folder with it): the next time it is on, fetch again. */
export function forgetSaverPictures (): void {
	generation++;
	filled = '';
	try { localStorage.removeItem(STAMP); } catch (e) { /* ignore */ }
}

/** A JPEG address (the slots are .jpg files): a few tries, as wallhaven also has PNG pictures. */
function nextAddress (key: string, tries = 12): Promise<string> {
	const one = (source: string) => nextOnlinePhoto(source, (u) => fetchText(u, rootState() === 'yes'));
	return (key === ANY_SOURCE ? tryInOrder(anyOrder(), one) : one(key)).then((url) => {
		if (/\.jpe?g$/.test(savedPictureName(url))) return url;
		if (tries > 1) return nextAddress(key, tries - 1);
		throw new Error('no JPEG picture found');
	});
}

/** One picture into `slot`: 'new', 'saved' or '' (not fetched; `why` is told the reason). */
function fetchSlot (key: string, slot: number, why?: (listRead: boolean, reason: string) => void): Promise<'new' | 'saved' | ''> {
	let listRead = false;
	const no = (reason: string): '' => { log(`saver pictures: ${reason}`); if (why) why(listRead, reason); return ''; };
	return nextAddress(key).then((url) => { listRead = true; return exec(fetchCommand(url, slot), 120000); })
		.then((out): 'new' | 'saved' | '' => (/saved new/.test(out) ? 'new' : /saved/.test(out) ? 'saved' : no('download failed')))
		.catch((e: Error): '' => no(e && e.message ? e.message : 'error'));
}

/** Removes the slots of the earlier 10-picture batch and fills any empty slot with the first one, so all 3 always exist. */
function tidyCommand (): string {
	return `cd '${SAVER_ONLINE_DIR}' || exit; R=""; for f in online-0[4-9].jpg online-10.jpg; do [ -f "$f" ] && rm -f "$f" && R=removed; done; ` +
		`for f in ${slotName(2)} ${slotName(3)}; do [ -f "$f" ] || { cp ${slotName(1)} "$f" && R=added; }; done; echo "$R"`;
}

function fillSlots (key: string, from: number): Promise<number> {
	if (from > SAVER_SLOTS) return Promise.resolve(0);
	return fetchSlot(key, from).then((got) => fillSlots(key, from + 1).then((n) => n + (got ? 1 : 0)));
}

export interface FirstPicture {ok: boolean; listRead: boolean; reason: string}

/** Called when the online slideshow is chosen, before the saver is switched to it: ok once there is a picture to show. */
export function firstSaverPicture (key: string): Promise<FirstPicture> {
	forgetSaverPictures();          // the address list is written by the next refresh
	const out: FirstPicture = {ok: false, listRead: false, reason: ''};
	return fetchSlot(key, 1, (listRead, reason) => { out.listRead = listRead; out.reason = reason; }).then((got) => {
		if (got === '') return out;
		out.ok = true;
		// slots 2 and 3 start as copies of the first, so the spinner waits for one download only; the other two follow
		return exec(tidyCommand()).then(() => { filled = key; fillSlots(key, 2); return out; }, () => out);
	});
}

/** Up to QUEUE different addresses; three errors in a row, or a long run with nothing new, end it. It rests between batches so
 *  the remote stays responsive (G2). */
function collectAddresses (key: string): Promise<string[]> {
	const list: string[] = [];
	const seen: Record<string, boolean> = {};
	const mine = generation;
	let misses = 0;
	let repeats = 0;
	const rest = () => new Promise<void>((resolve) => { window.setTimeout(resolve, 200); });
	const step = (tries: number): Promise<string[]> => {
		if (mine !== generation || list.length >= QUEUE || tries >= QUEUE * 2 || misses >= 3 || repeats >= 100) return Promise.resolve(list);
		return (tries % 10 === 9 ? rest() : Promise.resolve()).then(() => nextAddress(key)).then((url) => {
			misses = 0;
			if (!seen[url]) { seen[url] = true; list.push(url); repeats = 0; } else repeats++;
		}, () => { misses++; }).then(() => step(tries + 1));
	};
	return step(0);
}

function writeList (list: string[]): Promise<unknown> {
	return writeFileCommands(`${SAVER_ONLINE_DIR}/urls.txt`, list.join('\n') + '\n')
		.reduce((p: Promise<unknown>, command) => p.then(() => exec(command)), exec(`[ -d '${SAVER_DIR}' ] && mkdir -p '${SAVER_ONLINE_DIR}'`));
}

let running = false;

/** A new address list and 3 new pictures when the old ones are old or from another source. Resolves true when the saver's
 *  picture list must be rebuilt (files added or removed). */
export function refreshSaverPictures (key: string): Promise<boolean> {
	if (running || isFresh(key)) return Promise.resolve(false);
	running = true;
	const mine = generation;
	const have = filled === key;
	filled = '';
	return (have ? Promise.resolve(SAVER_SLOTS) : fillSlots(key, 1)).then((saved) => {
		if (!saved || mine !== generation) return false;
		return exec(tidyCommand()).then((out) => collectAddresses(key).then((list) => mine !== generation || !list.length ? false : writeList(list).then(() => {
			if (list.length >= 50) {          // G2: a small source is not fetched again on every return
				try { localStorage.setItem(STAMP, JSON.stringify({key, at: Date.now()})); } catch (e) { /* fetched again next time */ }
			}
			log(`saver pictures: ${saved} fetched, ${list.length} addresses kept (${key})`);
			return /added|removed/.test(out);
		})));
	}).then((changed) => { running = false; return changed; }, (e: Error) => { running = false; log(`saver pictures: ${e && e.message ? e.message : 'error'}`); return false; });
}
