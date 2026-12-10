// p57c: where the online photo slideshow gets its next picture. The wallpaper must never show a plain background while a picture
// is on its way, so a picture is always ready BEFORE it is needed:
//  - after a picture is on screen, the next one is fetched in the background (`prefetchOnline`, not during the first start-up
//    seconds, not while Hearth is in the background) and kept in memory and in the web view's database (`onlinecache.ts`);
//  - a restart, or coming back after being away, shows that picture at once (`takeOnline`): no network wait;
//  - when nothing is kept yet the slideshow shows a bundled photo as a stand-in until the first online one is ready (Wallpaper.tsx);
//  - a failed fetch keeps the picture on screen and tries again later (1, 2, 5, then every 10 minutes).
// The picture's bytes are downloaded through the web view (needs the image host's CORS permission; Test 49 shows it). If the host
// refuses that, the picture is loaded by its address as before (still prefetched into the browser cache, but not kept over a restart).

import {log} from './log';
import {fetchText} from './weathernet';
import {rootState} from './failure';
import {ANY_SOURCE, anyOrder, hostOfUrl, MAX_PICTURE_BYTES, nextOnlinePhoto, retryDelayMs, tryInOrder} from './onlinephotos';
import {dropKept, readKept, writeKept} from './onlinecache';

export interface OnlinePicture {url: string; release: () => void}
interface Ready {category: string; url: string; blob?: Blob}

let memory: Ready | null = null;          // fetched in advance, not shown yet
const blobBlocked: Record<string, boolean> = {};          // per provider: the image host refused the web view's download (CORS): pictures are loaded by address
let shownUrl = '';          // p59d: the address of the picture handed to the screen last ('' = unknown, e.g. kept before p59d)
/** The address of the online picture on screen now, or '' when it is not known (Settings -> Wallpaper -> save this picture). */
export function shownOnlineAddress (): string { return shownUrl; }
let wanted = '';
let timer = 0;
let running = false;
let failures = 0;
let suspended = false;

const noop = (): void => undefined;

// p59: when a source does not answer twice in a row, the person is told once (per source, per page start) why; the picture on screen stays.
let errorHandler: ((source: string, reason: string) => void) | null = null;
let streak = 0;
const told: Record<string, boolean> = {};
/** The app registers the function that shows the one-time pop-up (`source` = wallhaven category, 'picsum' or 'bing'). */
export function setOnlineErrorHandler (fn: ((source: string, reason: string) => void) | null): void { errorHandler = fn; }
function noteFailure (source: string, e: Error | undefined): void {
	streak++;
	if (streak < 2 || told[source] || !errorHandler) return;
	told[source] = true;
	try { errorHandler(source, e && e.message ? e.message : 'error'); } catch { /* the pop-up must never break the wallpaper */ }
}
function noteSuccess (): void { streak = 0; }

function download (url: string): Promise<Blob> {
	return new Promise<Blob>((resolve, reject) => {
		const x = new XMLHttpRequest();
		try {
			x.open('GET', url, true);
			x.responseType = 'blob';
			x.timeout = 60000;
		} catch (e) { reject(new Error('blocked')); return; }
		x.onload = () => {
			const b = x.response as Blob | null;
			if (x.status !== 200 || !b) { reject(new Error('status ' + x.status)); return; }
			if (b.size > MAX_PICTURE_BYTES) { reject(new Error('too big')); return; }
			if (b.size < 1000 || (b.type && b.type.indexOf('image/') !== 0)) { reject(new Error('not a picture')); return; }
			resolve(b);
		};
		x.onerror = () => reject(new Error('blocked'));
		x.ontimeout = () => reject(new Error('timed out'));
		try { x.send(); } catch (e) { reject(new Error('blocked')); }
	});
}

/** Loads the picture by its address once (it stays in the browser's cache for the real draw). */
function preload (url: string): Promise<void> {
	return new Promise<void>((resolve, reject) => {
		const img = new Image();
		const t = window.setTimeout(() => { img.onload = null; img.onerror = null; reject(new Error('timed out')); }, 60000);
		img.onload = () => { window.clearTimeout(t); resolve(); };
		img.onerror = () => { window.clearTimeout(t); reject(new Error('picture failed to load')); };
		img.src = url;
	});
}

/** Provider *All (shuffled)*: a random one of the three; when it fails the other two are tried before the caller keeps the current picture. */
function fetchAny (tries: number): Promise<Ready> {
	return tryInOrder(anyOrder(), (part) => fetchOne(part, tries), (part, e) => { log(`online: ${part} failed (${e && e.message ? e.message : 'error'}), trying another provider`); })
		.then((r): Ready => ({category: ANY_SOURCE, url: r.url, blob: r.blob}));
}

function fetchNext (category: string, tries: number): Promise<Ready> {
	return category === ANY_SOURCE ? fetchAny(tries) : fetchOne(category, tries);
}

function fetchOne (category: string, tries: number): Promise<Ready> {
	return nextOnlinePhoto(category, (u) => fetchText(u, rootState() === 'yes')).then((url) => {
		const t0 = Date.now();
		const direct = (): Promise<Ready> => preload(url).then(() => ({category, url}));
		if (blobBlocked[hostOfUrl(url)]) return direct();
		return download(url).then((blob): Ready => {
			log(`online: picture downloaded, ${Math.round(blob.size / 1024)} KB in ${Date.now() - t0} ms`);
			return {category, url, blob};
		}, (e: Error) => {
			if (e.message === 'too big' || e.message === 'not a picture') {
				log(`online: picture skipped (${e.message})`);
				if (tries > 1) return fetchOne(category, tries - 1);
				throw e;
			}
			if (e.message === 'blocked') return direct().then((r) => { blobBlocked[hostOfUrl(url)] = true; log('online: the image host refuses the web view download: pictures load by address, none kept over a restart'); return r; });
			throw e;
		});
	});
}

function toPicture (r: Ready): OnlinePicture {
	shownUrl = r.url;          // p59d
	if (!r.blob || typeof URL === 'undefined' || !URL.createObjectURL) return {url: r.url, release: noop};
	const u = URL.createObjectURL(r.blob);
	return {url: u, release: () => { try { URL.revokeObjectURL(u); } catch { /* ignore */ } }};
}

/** Keeps a picture that is about to be shown as the "last shown" one. */
function keepLast (r: Ready): void {
	if (r.blob) writeKept('last', r.category, r.blob, r.url).then(() => undefined);
}

/** The picture to show now without the network: the one fetched in advance (memory, then the database), and with `allowLast` (a start)
 *  the one shown last. Null when nothing fits the category. */
export function takeOnline (category: string, allowLast: boolean): Promise<OnlinePicture | null> {
	if (memory && memory.category === category) {
		const r = memory;
		memory = null;
		keepLast(r);
		dropKept('ready');
		log('online: picture from memory');
		return Promise.resolve(toPicture(r));
	}
	if (memory) memory = null;          // another category was asked for since
	return readKept('ready').then((k) => {
		if (k && k.category === category) {
			const r: Ready = {category, url: k.url, blob: k.blob};
			keepLast(r);
			dropKept('ready');
			log('online: picture from the database (fetched before the restart)');
			return toPicture(r);
		}
		if (!allowLast) return null;
		return readKept('last').then((l) => {
			if (!l || l.category !== category) return null;
			log('online: last shown picture from the database');
			return toPicture({category, url: l.url, blob: l.blob});
		});
	});
}

/** Fetches a picture now (nothing kept fits). Rejects when it fails; the caller keeps what is on screen. */
export function fetchOnlineNow (category: string): Promise<OnlinePicture> {
	wanted = category;
	return fetchNext(category, 3).then((r) => { noteSuccess(); keepLast(r); log('online: picture fetched at once'); return toPicture(r); }, (e: Error) => { noteFailure(category, e); throw e; });
}

function runPrefetch (): void {
	timer = 0;
	if (running) return;
	if (suspended) { timer = window.setTimeout(runPrefetch, 30000); return; }
	const category = wanted;
	if (!category || (memory && memory.category === category)) return;
	running = true;
	fetchNext(category, 3).then((r) => {
		running = false;
		failures = 0;
		noteSuccess();
		if (r.category !== wanted) return;
		memory = r;
		if (r.blob) writeKept('ready', r.category, r.blob, r.url).then((ok) => { if (!ok) log('online: the picture could not be kept in the database'); });
		log('online: next picture ready');
	}, (e: Error) => {
		running = false;
		failures++;
		noteFailure(category, e);
		log(`online: fetch failed (${e && e.message ? e.message : 'error'}), try ${failures}, again in ${Math.round(retryDelayMs(failures) / 60000)} min`);
		timer = window.setTimeout(runPrefetch, retryDelayMs(failures));
	});
}

/** Fetches the next picture for the category in `delayMs` (once; asking again while one is planned or running changes nothing). */
export function prefetchOnline (category: string, delayMs: number): void {
	wanted = category;
	if (memory && memory.category === category) return;
	if (running || timer) return;
	timer = window.setTimeout(runPrefetch, Math.max(0, delayMs));
}

/** Hearth in the background: no new fetch starts until it is back in front. */
export function suspendOnline (flag: boolean): void { suspended = flag; }
