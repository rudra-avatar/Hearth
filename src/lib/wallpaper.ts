// Finding and loading wallpaper pictures: USB drives, folder listings and image loading.
//
// A sideloaded web app on webOS cannot list directories, and its web view cannot load
// pictures from file:// paths. So both go through the Homebrew Channel's root shell, with
// fixed commands only (every path is checked and shell-quoted first):
//   - folders are listed with `ls -1p`;
//   - a picture is read in chunks with `dd | base64` (the same proven route the app list
//     uses for icons), put back together in memory as a Blob, and shown from a blob: URL.
//     Chunks are small because the shell service caps how much one call may print.

import {WALLPAPER} from '../config/constants';
import {exec, shellQuote} from './apps';
import {isWebOS} from './luna';
import {ensureNetFolder} from './netfolder';
import {inNetFolder} from './netfoldercmd';
import {setRootVars} from './cssvars';
import {log} from './log';
import {BIG_CHUNK_BYTES, BIG_PARALLEL, coverSize as bitmapCoverSize, imageInfo} from './previewbitmap';
import {CACHE_MAX_KB, cacheLookupCommand, cacheStoreCommands, parseCacheLookup, parseCacheStore} from './previewcache';
import {parsePreviewNote, parsePreviewScale, decodersFor, parsePreviewTries, previewScaleCommand, videoFrameCommand} from './previewscale';
import {INDEXER_LIST_COMMAND, IndexerEntry, RAW_FRAME_H, RAW_FRAME_W, findIndexerThumb, parseIndexerList, parseRawFrame, parseThumbRead, rawFrameCommand, rgbToRgba, thumbReadCommand} from './previewroutes';
import {t as tt} from '../i18n';

export interface DirEntry {
	name: string;
	isDir: boolean;
}

export interface StorageRoot {
	label: string;
	path: string;
}

const IMAGE_NAME = /\.(jpe?g|png|webp|bmp)$/i;
/** Control characters (including newline) can never be part of a path we pass to a shell. */
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

export const INTERNAL_ROOT: StorageRoot = {get label () { return tt('wallpaper.internalStorage'); }, path: '/media/developer'};
/** The folders Hearth advises for your own pictures (wallpaper) and pictures or videos (screen saver); made once on a rooted TV. */
export const WALLPAPER_FOLDER: StorageRoot = {get label () { return tt('wallpaper.wallpapersFolder'); }, path: '/media/developer/wallpapers'};
export const SAVER_FOLDER: StorageRoot = {get label () { return tt('wallpaper.screenSaversFolder'); }, path: '/media/developer/screensavers'};
const FOLDERS_KEY = 'hearth-folders-made';

/** Makes the two folders once (`mkdir -p`, never again once it worked, so a folder you delete stays deleted). A TV that cannot run
 *  commands is tried again at the next start. Never throws. */
export function ensureUserFolders (): Promise<void> {
	if (!isWebOS()) return Promise.resolve();
	try { if (localStorage.getItem(FOLDERS_KEY)) return Promise.resolve(); } catch (e) { return Promise.resolve(); }
	return exec(`mkdir -p ${shellQuote(WALLPAPER_FOLDER.path)} ${shellQuote(SAVER_FOLDER.path)}; [ -d ${shellQuote(WALLPAPER_FOLDER.path)} ] && [ -d ${shellQuote(SAVER_FOLDER.path)} ] && echo made`, 6000).then((out) => {
		if (/^made$/m.test(out)) { try { localStorage.setItem(FOLDERS_KEY, '1'); } catch (e) { /* not saved: tried again next start */ } }
	}, () => undefined);
}

// ---------- path helpers ----------

export function isSafePath (path: string): boolean {
	return path.charAt(0) === '/' && !CONTROL_CHARS.test(path);
}

/** A path inside the network folder: connect it first (the TV drops the mount at every restart). Other paths: nothing. */
function netReady (path: string): Promise<void> {
	return inNetFolder(path) ? ensureNetFolder() : Promise.resolve();
}

export function isPicture (name: string): boolean {
	return name.charAt(0) !== '.' && IMAGE_NAME.test(name);
}

export function joinPath (base: string, name: string): string {
	return `${base.replace(/\/+$/, '')}/${name}`;
}

export function parentPath (path: string): string {
	const trimmed = path.replace(/\/+$/, '');
	const i = trimmed.lastIndexOf('/');
	return i <= 0 ? '/' : trimmed.slice(0, i);
}

export function baseName (path: string): string {
	const trimmed = path.replace(/\/+$/, '');
	return trimmed.slice(trimmed.lastIndexOf('/') + 1) || trimmed;
}

export function fileUrl (path: string): string {
	return 'file://' + path.split('/').map(encodeURIComponent).join('/');
}

export function shuffled<T> (list: T[]): T[] {
	const out = list.slice();
	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		const tmp = out[i]; out[i] = out[j]; out[j] = tmp;
	}
	return out;
}

// One persisted deck per selected folder, consumed only as photos are loaded.
const SHUFFLE_KEY = 'customlauncher-wallpaper-deck-v1';

/** A short fingerprint of a list of paths (a big folder tree would otherwise fill the storage with its own list). */
function listHash (files: string[]): string {
	let h = 5381;
	for (const f of files) for (let i = 0; i < f.length; i++) h = ((h * 33) ^ f.charCodeAt(i)) >>> 0;
	return h.toString(36);
}

export function createShuffleOrder (files: string[], folderId: string) {
	const id = `${folderId}#${files.length}#${listHash(files)}`;
	let remaining: string[] = [];
	let last = '';
	try {
		const saved: unknown = JSON.parse(localStorage.getItem(SHUFFLE_KEY) || 'null');
		if (saved && typeof saved === 'object' && 'id' in saved && saved.id === id &&
			'remaining' in saved && Array.isArray(saved.remaining) &&
			'last' in saved && typeof saved.last === 'string' && files.indexOf(saved.last) >= 0) {
			const valid = saved.remaining.filter((path): path is string => typeof path === 'string' && files.indexOf(path) >= 0);
			if (valid.length === saved.remaining.length && new Set(valid).size === valid.length && valid.indexOf(saved.last) < 0) {
				remaining = valid;
				last = saved.last;
			}
		}
	} catch { /* unavailable or corrupt storage: start a fresh deck */ }
	return {
		take (): string | undefined {
			if (!remaining.length) {
				remaining = shuffled(files);
				if (remaining.length > 1 && remaining[0] === last) {
					const swap = 1 + Math.floor(Math.random() * (remaining.length - 1));
					const first = remaining[0];
					remaining[0] = remaining[swap];
					remaining[swap] = first;
				}
			}
			return remaining.shift();
		},
		shown (path: string) {
			last = path;
			try { localStorage.setItem(SHUFFLE_KEY, JSON.stringify({id, remaining, last})); }
			catch { /* keep the in-memory deck if storage is full */ }
		}
	};
}

// ---------- listing ----------

/** Turns the output of `ls -1p` into entries: folders first, then pictures, each A–Z.
 *  Hidden files (including the "._" files macOS leaves on USB drives) and other file
 *  types are dropped. */
export function parseListing (output: string, gifs = false, zips = false, ext?: RegExp): DirEntry[] {
	const dirs: DirEntry[] = [];
	const pictures: DirEntry[] = [];
	for (const line of output.split('\n')) {
		const name = line.replace(/\r$/, '');
		if (!name || name.charAt(0) === '.') continue;
		if (name.charAt(name.length - 1) === '/') dirs.push({name: name.slice(0, -1), isDir: true});
		else if (ext ? ext.test(name) : zips ? /\.zip$/i.test(name) : isPicture(name) || (gifs && name.charAt(0) !== '.' && /\.(gif|mp4|m4v|mov|mkv|webm)$/i.test(name))) pictures.push({name, isDir: false});
	}
	const byName = (a: DirEntry, b: DirEntry) => a.name.toLowerCase() < b.name.toLowerCase() ? -1 : a.name.toLowerCase() > b.name.toLowerCase() ? 1 : 0;
	return dirs.sort(byName).concat(pictures.sort(byName));
}

/** `gifs`: animated GIFs and videos are listed too (the screen saver plays them; wallpapers do not). */
export function listDir (path: string, gifs = false, zips = false, ext?: RegExp): Promise<DirEntry[]> {
	if (!isWebOS()) return Promise.resolve(mockListing(path));
	if (!isSafePath(path)) return Promise.reject(new Error('Unsafe path'));
	return netReady(path).then(() => exec(`ls -1p -- ${shellQuote(path)} 2>/dev/null`)).then((out) => parseListing(out, gifs, zips, ext));
}

/** Full paths of every picture in `path` and in all folders inside it (no limit). The list is made in a temporary file on the TV
 *  and read back in pages, so a very large tree never hits the shell service's output limit. Hidden files and folders are skipped. */
const DEEP_FILE = '/tmp/hearth-wallpaper-list';
const DEEP_PAGE = 250;
const DEEP_NAMES = ['jpg', 'jpeg', 'png', 'webp', 'bmp'].map((x) => `-iname '*.${x}'`).join(' -o ');
export function listImagesDeep (path: string): Promise<string[]> {
	if (!isWebOS()) return Promise.resolve(listImages(path));
	if (!isSafePath(path)) return Promise.reject(new Error('Unsafe path'));
	const out: string[] = [];
	const page = (from: number, total: number): Promise<string[]> => {
		if (from > total) return Promise.resolve(out);
		return exec(`sed -n '${from},${from + DEEP_PAGE - 1}p' ${DEEP_FILE}`).then((text) => {
			for (const line of text.split('\n')) {
				const f = line.replace(/\r$/, '');
				if (f && isPicture(baseName(f)) && f.slice(path.length).indexOf('/.') < 0) out.push(f);
			}
			return page(from + DEEP_PAGE, total);
		});
	};
	return netReady(path).then(() => exec(`find -L ${shellQuote(path)} -type f \\( ${DEEP_NAMES} \\) 2>/dev/null | sort > ${DEEP_FILE}; wc -l < ${DEEP_FILE}`)).then((n) => {
		const total = parseInt(n.trim(), 10) || 0;
		return page(1, total);
	}).then((list) => exec(`rm -f ${DEEP_FILE}; true`).then(() => list, () => list));
}

/** Full paths of the pictures directly inside `path`; with `recursive`, also those in the folders inside it. No limit on the count. */
export function listImages (path: string, recursive = false): Promise<string[]> {
	if (recursive) return listImagesDeep(path);
	return listDir(path).then((entries) =>
		entries.filter((e) => !e.isDir).map((e) => joinPath(path, e.name))
	);
}

/** Reads /proc/mounts and returns the mounted USB drives, plus the TV's own developer
 *  storage (where pictures can also be put with scp). */
export function parseMounts (output: string): StorageRoot[] {
	const roots: StorageRoot[] = [];
	for (const line of output.split('\n')) {
		const parts = line.split(' ');
		if (parts.length < 3) continue;
		const mount = parts[1].replace(/\\040/g, ' ');
		const isUsb = /^\/dev\/sd[a-z]/.test(parts[0]) || /\/usb\//i.test(mount);
		if (!isUsb || !isSafePath(mount) || roots.some((r) => r.path === mount)) continue;
		roots.push({label: 'USB drive', path: mount});
	}
	if (roots.length > 1) roots.forEach((r, i) => { r.label = tt('wallpaper.usbDriveV1', {v1: i + 1}); });
	return roots;
}

export function listRoots (): Promise<StorageRoot[]> {
	if (!isWebOS()) return Promise.resolve([{label: tt('wallpaper.usbDrive'), path: '/tmp/usb/sda/sda1'}, INTERNAL_ROOT]);
	// Rejects when the shell service isn't reachable, so the picker can say why it is empty.
	return exec('cat /proc/mounts').then((out) => parseMounts(out).concat(INTERNAL_ROOT));
}

// ---------- loading a picture ----------

export type PictureProblem = 'bad-path' | 'unreadable' | 'too-large' | 'too-many-pixels' | 'not-a-picture';

export interface PictureError extends Error {
	problem: PictureProblem;
}

function pictureError (problem: PictureProblem, message: string): PictureError {
	const error = new Error(message) as PictureError;
	error.problem = problem;
	return error;
}

const MIME_TYPES: Record<string, string> = {jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', bmp: 'image/bmp'};

export function mimeType (path: string): string {
	const extension = (/\.([A-Za-z0-9]+)$/.exec(path) || [])[1];
	return (extension && MIME_TYPES[extension.toLowerCase()]) || 'image/jpeg';
}

type Run = (command: string, timeoutMs?: number) => Promise<string>;

function decodeBase64 (text: string): Uint8Array {
	const binary = atob(text);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
	return bytes;
}

/** Reads a file through the shell, `chunkBytes` per call, a few calls at a time.
 *  Resolves with the pieces in order. `run` is the shell (injectable for tests). */
export function readFileChunks (path: string, run: Run = exec): Promise<Uint8Array[]> {
	if (!isSafePath(path)) return Promise.reject(pictureError('bad-path', tt('wallpaper.thatFileNameCanT')));
	const quoted = shellQuote(path);
	const chunk = WALLPAPER.chunkBytes;

	return (run === exec ? netReady(path) : Promise.resolve()).then(() => run(`wc -c < ${quoted}`)).then((out) => {
		const size = parseInt(out.trim(), 10);
		if (!(size > 0)) throw pictureError('unreadable', "Can't read that picture");
		if (size > WALLPAPER.maxBytes) {
			throw pictureError('too-large', `That picture is ${(size / 1048576).toFixed(1)} MB; the limit is ${Math.round(WALLPAPER.maxBytes / 1048576)} MB`);
		}
		const count = Math.ceil(size / chunk);
		const parts: Uint8Array[] = new Array(count);

		const readBatch = (first: number): Promise<Uint8Array[]> => {
			if (first >= count) return Promise.resolve(parts);
			const indexes: number[] = [];
			for (let i = first; i < Math.min(count, first + WALLPAPER.parallelChunks); i++) indexes.push(i);
			return Promise.all(indexes.map((i) =>
				run(`dd if=${quoted} bs=${chunk} skip=${i} count=1 2>/dev/null | base64 | tr -d '\\n'`).then((text) => {
					const b64 = text.trim();
					if (!b64 || !/^[A-Za-z0-9+\/=]+$/.test(b64)) throw pictureError('unreadable', "Can't read that picture");
					return decodeBase64(b64);
				})
			)).then((got) => {
				got.forEach((bytes, k) => { parts[indexes[k]] = bytes; });
				return readBatch(first + WALLPAPER.parallelChunks);
			});
		};
		return readBatch(0);
	});
}

export interface LoadedPicture {
	/** what to show: a blob: URL (give it back with releasePicture) */
	url: string;
	/** a screen-sized JPEG (data URL) for the startup cache; null when it couldn't be made */
	snapshot: string | null;
}

const SCREEN = {width: 1920, height: 1080};

/** The size to draw a picture at so it just covers the screen (never enlarged). */
export function coverSize (width: number, height: number): {width: number; height: number} {
	const scale = Math.min(1, Math.max(SCREEN.width / width, SCREEN.height / height));
	return {width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale))};
}

/** Pictures much bigger than the screen are shrunk before showing: the TV would otherwise hold
 *  the whole full-size bitmap in memory for a 1080p screen. */
export function isOversized (width: number, height: number): boolean {
	return width > SCREEN.width * 1.5 || height > SCREEN.height * 1.5;
}

/** Resolves with the picture to show, or rejects with a PictureError whose message says what
 *  went wrong. */
export function loadPicture (path: string): Promise<LoadedPicture> {
	if (!isSafePath(path)) return Promise.reject(pictureError('bad-path', tt('wallpaper.thatFileNameCanT')));
	// p52i (#71): one log line per step, so a black wallpaper on a TV we cannot see tells where it stopped (read, decode, shrink)
	const t0 = Date.now();
	const name = baseName(path);
	const failed = (step: string, error: Error): never => {
		log(`wallpaper: ${name} failed at ${step} after ${Date.now() - t0} ms (${(error as PictureError).problem || 'error'}: ${error && error.message ? String(error.message).slice(0, 90) : 'no reason'})`);
		throw error;
	};
	const source: Promise<string> = isWebOS()
		? readFileChunks(path).then((parts) => {
			let bytes = 0;
			parts.forEach((p) => { bytes += p.length; });
			log(`wallpaper: ${name} read, ${Math.round(bytes / 1024)} KB, ${parts.length} pieces, ${Date.now() - t0} ms`);
			return URL.createObjectURL(new Blob(parts as unknown as BlobPart[], {type: mimeType(path)}));
		}, (error: Error) => failed('read', error))
		: Promise.resolve(fileUrl(path));        // desktop preview: file:// works there
	return source.then((url) => {
		const tDecode = Date.now();
		return decode(url).then(
			(img) => prepare(url, img).then((got) => {
				log(`wallpaper: ${name} decoded ${img.naturalWidth}x${img.naturalHeight} in ${Date.now() - tDecode} ms, ${got.url === url ? 'shown as read' : 'shrunk to screen size'}, startup copy ${got.snapshot ? Math.round(got.snapshot.length / 1024) + ' KB' : 'none'}, total ${Date.now() - t0} ms`);
				return got;
			}),
			(error: Error) => { releasePicture(url); return failed('decode', error); }
		);
	});
}

/** p28a: faster file read for picker previews. One shell call gives the size AND the first chunk (the normal reader asks the size first),
 *  the other chunks are read with a sliding window of `PREVIEW_PARALLEL` calls (no waiting for the slowest of a batch), and the read stops
 *  at the next chunk as soon as `cancelled()` is true (the user scrolled on), so a fast scroll leaves no queue of full-file reads behind.
 *  `run` is the shell (injectable for tests). Resolves with the pieces in order; rejects with problem `unreadable` when stopped. */
const PREVIEW_PARALLEL = 8;
export function readPreviewChunks (path: string, cancelled: () => boolean = () => false, run: Run = exec, opts: {chunkBytes?: number; parallel?: number} = {}): Promise<Uint8Array[]> {
	if (!isSafePath(path)) return Promise.reject(pictureError('bad-path', tt('wallpaper.thatFileNameCanT')));
	const quoted = shellQuote(path);
	const chunk = opts.chunkBytes || WALLPAPER.chunkBytes;          // p54o: the faster preview asks for bigger pieces
	const stopped = () => pictureError('unreadable', 'Preview stopped');
	const dd = (i: number) => `dd if=${quoted} bs=${chunk} skip=${i} count=1 2>/dev/null | base64 | tr -d '\\n'`;
	const decodePart = (text: string): Uint8Array => {
		const b64 = text.trim();
		if (!b64 || !/^[A-Za-z0-9+\/=]+$/.test(b64)) throw pictureError('unreadable', "Can't read that picture");
		return decodeBase64(b64);
	};

	return (run === exec ? netReady(path) : Promise.resolve()).then(() => run(`wc -c < ${quoted}; ${dd(0)}`)).then((out) => {
		if (cancelled()) throw stopped();
		const cut = out.indexOf('\n');
		const size = parseInt(cut < 0 ? out : out.slice(0, cut), 10);
		if (!(size > 0)) throw pictureError('unreadable', "Can't read that picture");
		if (size > WALLPAPER.maxBytes) {
			throw pictureError('too-large', `That picture is ${(size / 1048576).toFixed(1)} MB; the limit is ${Math.round(WALLPAPER.maxBytes / 1048576)} MB`);
		}
		const count = Math.ceil(size / chunk);
		const parts: Uint8Array[] = new Array(count);
		parts[0] = decodePart(cut < 0 ? '' : out.slice(cut + 1));
		let next = 1;
		let failed: Error | null = null;
		const worker = (): Promise<void> => {
			if (failed || next >= count) return Promise.resolve();
			if (cancelled()) { failed = stopped(); return Promise.resolve(); }
			const i = next++;
			return run(dd(i)).then((text) => { parts[i] = decodePart(text); }).then(worker, (error: Error) => { failed = error; });
		};
		const workers: Promise<void>[] = [];
		for (let k = 0; k < Math.min(opts.parallel || PREVIEW_PARALLEL, count - 1); k++) workers.push(worker());
		return Promise.all(workers).then(() => {
			if (failed) throw failed;
			return parts;
		});
	});
}

/** p26b/p28a: fast picture loader for picker previews: skips decode and canvas re-encoding (prepare), resolving directly with the blob URL.
 *  `cancelled` stops the read early (see `readPreviewChunks`). */
export function loadPreviewUrl (path: string, cancelled: () => boolean = () => false): Promise<string> {
	return oneAtATime(() => loadPreviewUrlNow(path, cancelled), cancelled);
}
function loadPreviewUrlNow (path: string, cancelled: () => boolean): Promise<string> {
	if (!isSafePath(path)) return Promise.reject(pictureError('bad-path', tt('wallpaper.thatFileNameCanT')));
	if (!isWebOS()) return Promise.resolve(fileUrl(path));
	const full = (): Promise<string> => {
		const started = Date.now();
		// p54o: big pieces (384 KB, 4 at once; Test 136) and, for a plain JPEG/PNG, the web view shrinks the picture while decoding (a finished canvas goes to the picker); any trouble = the old way
		return readPreviewChunks(path, cancelled, exec, bigRead ? {chunkBytes: BIG_CHUNK_BYTES, parallel: BIG_PARALLEL} : {}).then((parts) => {
			log(`Picker preview: whole file read in ${Date.now() - started} ms${bigRead ? ' (384 KB pieces)' : ''}`);          // p46
			return shrinkToCanvas(parts, path, cancelled).then((token) => token || URL.createObjectURL(new Blob(parts as unknown as BlobPart[], {type: mimeType(path)})));
		}, (error: Error) => {
			if (cancelled()) throw error;
			const problem = (error as PictureError).problem;
			if (bigRead && problem !== 'too-large' && problem !== 'bad-path') {          // a picture over the size limit is no reason to drop the big pieces
				bigRead = false;
				log(`Picker preview: 384 KB reads failed (${error && error.message ? String(error.message).slice(0, 80) : 'no reason'}), back to the small pieces for this session`);
				return full();
			}
			log(`Picker preview: reading the file failed (${error && error.message ? String(error.message).slice(0, 80) : 'no reason'})`);
			throw error;
		});
	};
	const gstThenFull = (): Promise<string> => gstRoute(path, cancelled, full);
	const rest = (): Promise<string> => {
		if (!indexerWorks) return gstThenFull();
		// p54o-a: the EXIF route is gone (user 2026-12-05); route 2 = the TV media indexer's thumbnail, then gst, then the whole file
		return indexerRoute(path, cancelled).then((u) => u || gstThenFull(), (error: Error) => { if (cancelled()) throw error; return gstThenFull(); });
	};
	// p54d-3 route 0: the browser loads the file itself (file:// image, no shell call, no base64); a failure turns the route off for good on this TV
	// p54j route -1: the small copy kept on the TV (disk cache); on a miss the normal routes run, and a slow route is followed by a background fill of the cache
	lastRouteCheap = false;
	pendingStore = null;
	return cacheRoute(path, cancelled).then((hit) => {
		if (hit.url) return hit.url;
		return directRoute(path, cancelled).then((u) => u || rest()).then((u) => { if (!lastRouteCheap && hit.key) pendingStore = {path, key: hit.key}; return u; });
	});
}
/** p54j: the disk cache of picker previews (`lib/previewcache.ts`). ONE shell call names the cache file (path + size + mtime) and says whether it exists; a hit is loaded
 *  straight from the file. Any trouble turns the cache off for this session (the normal routes carry on). */
let cacheWorks = true;
let lastRouteCheap = false;          // an indexer thumbnail is quick already: not worth a cache file
let pendingStore: {path: string; key: string} | null = null;          // p54l: the picture just shown after a cache miss: Picker hands its finished canvas to `storePreviewCanvas`
function cacheRoute (path: string, cancelled: () => boolean): Promise<{url: string; key: string}> {
	if (!cacheWorks) return Promise.resolve({url: '', key: ''});
	const started = Date.now();
	// p54l: ONE call names the cache file and, on a hit, returns the small JPEG (base64) in the same answer: no second call, no file:// load (images from file:// fail on this TV)
	return netReady(path).then(() => exec(cacheLookupCommand(shellQuote(path)), PREVIEW_CALL_MS)).then((out) => {
		const look = parseCacheLookup(out);
		if (cancelled()) throw pictureError('unreadable', 'Preview stopped');
		if (look.state === 'none') { cacheWorks = false; log(`Picker preview: cache off (this TV cannot name a cache file; shell said: ${out.replace(/\s+/g, ' ').slice(0, 100)})`); return {url: '', key: ''}; }
		if (look.state === 'miss') { log(`Picker preview: cache miss (${Date.now() - started} ms)`); return {url: '', key: look.key}; }
		try {
			const url = URL.createObjectURL(new Blob([decodeBase64(look.data) as unknown as BlobPart], {type: 'image/jpeg'}));
			log(`Picker preview: cache hit in ${Date.now() - started} ms`);
			return {url, key: look.key};
		} catch (e) {
			log('Picker preview: cache file not readable, using the normal routes');
			return {url: '', key: look.key};
		}
	}, (error: Error) => {
		if (cancelled()) throw error;
		cacheWorks = false;
		log(`Picker preview: cache off (${error && error.message ? String(error.message).slice(0, 80) : 'no reason'})`);
		return {url: '', key: ''};
	});
}
let cacheStoreBusy = false;
/** p54l (the TV has no jpegenc, so gst can never make the copy): after the picker drew the finished 960x540 canvas of a picture that came slowly, the canvas is saved as a small JPEG
 *  in the disk cache (toDataURL, written in pieces by the shell), in the background, one at a time. A canvas that cannot be read back (tainted) is skipped. */
export function storePreviewCanvas (path: string, canvas: HTMLCanvasElement): void {
	const pending = pendingStore;
	if (!pending || pending.path !== path || !cacheWorks || cacheStoreBusy) return;
	pendingStore = null;
	let b64 = '';
	try {
		const qualities = [0.75, 0.55, 0.4];          // the whole copy must come back in ONE shell answer (under ~160 KB of base64, the service's output limit is ~128 KB per call plus margin)
		for (let i = 0; i < qualities.length && (!b64 || b64.length > 160000); i++) {
			const u = canvas.toDataURL('image/jpeg', qualities[i]);
			b64 = /^data:image\/jpeg;base64,/.test(u) ? u.slice(u.indexOf(',') + 1) : '';
		}
		if (b64.length > 160000) b64 = '';
	} catch (e) { b64 = ''; }
	const cmds = b64 ? cacheStoreCommands(pending.key, b64, 30000, CACHE_MAX_KB) : [];
	if (!cmds.length) { log('Picker preview: cache file not made (the finished picture cannot be saved)'); return; }
	cacheStoreBusy = true;
	window.setTimeout(() => {
		const started = Date.now();
		let chain: Promise<string> = Promise.resolve('');
		cmds.forEach((c) => { chain = chain.then(() => exec(c, 20000)); });
		chain.then((out) => {
			cacheStoreBusy = false;
			const r = parseCacheStore(out);
			if (r.stored) log(`Picker preview: cache file made in ${Date.now() - started} ms (${r.stored} bytes, folder ${r.kb} KB)`);
			else log('Picker preview: cache file not made (the TV did not keep the file)');
		}, (error: Error) => { cacheStoreBusy = false; log(`Picker preview: cache save failed (${error && error.message ? String(error.message).slice(0, 80) : 'no reason'})`); });
	}, 700);
}
/** p54o: the faster preview way. `parts` = the whole file. For a plain JPEG/PNG (size from the header bytes, no EXIF rotation) the web view shrinks it while decoding
 *  (`createImageBitmap` with a resize to cover the 960x540 box), the result is drawn into the finished canvas and kept under a token URL (`hearth-canvas:N`) that `settlePreview`
 *  turns into that canvas. Resolves '' when this way does not apply or failed (the caller then uses the old blob URL way); two failures in a row turn it off for the session. */
let bigRead = true;
let bitmapFails = 0;
let canvasSeq = 0;
const readyCanvases: {[token: string]: HTMLCanvasElement} = {};
const CANVAS_TOKEN = 'hearth-canvas:';
function shrinkToCanvas (parts: Uint8Array[], path: string, cancelled: () => boolean): Promise<string> {
	const cib = (window as unknown as {createImageBitmap?: (b: Blob, o?: unknown) => Promise<ImageBitmap>}).createImageBitmap;
	if (bitmapFails >= 2 || typeof cib !== 'function' || !parts.length) return Promise.resolve('');
	const info = imageInfo(parts[0]);
	if (!info || info.orientation !== 1) return Promise.resolve('');          // other formats and rotated photos keep the image-element way (it turns them the right way)
	const started = Date.now();
	const W = 960, H = 540;
	const size = bitmapCoverSize(info.width, info.height, W, H);
	const blob = new Blob(parts as unknown as BlobPart[], {type: mimeType(path)});
	const made = size.resize ? cib.call(window, blob, {resizeWidth: size.width, resizeHeight: size.height, resizeQuality: 'low'}) : cib.call(window, blob);
	return made.then((bm) => {
		if (cancelled()) { if (bm.close) bm.close(); throw pictureError('unreadable', 'Preview stopped'); }
		const c = document.createElement('canvas');
		c.width = W; c.height = H;
		const g = c.getContext('2d');
		if (!g) { if (bm.close) bm.close(); return ''; }
		const s = Math.max(W / bm.width, H / bm.height);
		const dw = bm.width * s, dh = bm.height * s;
		g.fillStyle = '#000000';
		g.fillRect(0, 0, W, H);
		g.drawImage(bm, (W - dw) / 2, (H - dh) / 2, dw, dh);
		const got = `${bm.width}x${bm.height}`;
		if (bm.close) bm.close();
		bitmapFails = 0;
		const token = CANVAS_TOKEN + (++canvasSeq);
		readyCanvases[token] = c;
		log(`Picker preview: picture ${info.width}x${info.height} shrunk to ${got} by the web view in ${Date.now() - started} ms`);
		return token;
	}, (error: Error) => {
		if (cancelled()) throw error;
		bitmapFails++;
		log(`Picker preview: web-view shrink failed (${error && error.message ? String(error.message).slice(0, 80) : 'no reason'}) after ${Date.now() - started} ms, old way${bitmapFails >= 2 ? ' (off for this session)' : ''}`);
		return '';
	});
}
/** p54f (user: nothing but the finished preview, and faster): the picture is drawn WHOLE into a 960x540 canvas (cover, as the preview shows it) before it is shown.
 *  A big picture used as a background paints tile by tile on a slow TV; a finished canvas shows at once, is only ~2 MB, and lets the file copy go. A canvas is only shown,
 *  never read back (a file:// picture would taint it). Resolves null when it cannot be done (the plain picture is used) or when `cancelled()` became true. */
export function settlePreview (url: string, cancelled: () => boolean): Promise<HTMLCanvasElement | null> {
	if (url.indexOf(CANVAS_TOKEN) === 0) {          // p54o: the web view already made the finished canvas
		const ready = readyCanvases[url] || null;
		delete readyCanvases[url];
		return Promise.resolve(cancelled() ? null : ready);
	}
	return new Promise<HTMLCanvasElement | null>((resolve) => {
		const started = Date.now();
		const img = new Image();
		let done = false;
		const end = (c: HTMLCanvasElement | null, why: string): void => {
			if (done) return;
			done = true;
			window.clearTimeout(timer);
			if (!c && why && !cancelled()) log(`Picker preview: canvas copy not made (${why}) after ${Date.now() - started} ms`);
			img.onload = null; img.onerror = null;
			try { img.src = ''; } catch (e) { /* freed anyway */ }
			resolve(c);
		};
		const timer = window.setTimeout(() => end(null, 'too slow'), 20000);
		img.onerror = () => end(null, 'load error');
		img.onload = () => {
			window.setTimeout(() => {          // one frame first, so the spinner is on screen before the (blocking) draw
				if (cancelled()) { end(null, ''); return; }
				try {
					const iw = img.naturalWidth, ih = img.naturalHeight;
					if (!(iw > 0 && ih > 0)) { end(null, 'no size'); return; }
					const W = 960, H = 540;
					const c = document.createElement('canvas');
					c.width = W; c.height = H;
					const g = c.getContext('2d');
					if (!g) { end(null, 'no canvas'); return; }
					const s = Math.max(W / iw, H / ih);
					const dw = iw * s, dh = ih * s;
					g.fillStyle = '#000000';
					g.fillRect(0, 0, W, H);
					g.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
					log(`Picker preview: picture ${iw}x${ih} drawn complete in ${Date.now() - started} ms`);
					end(c, '');
				} catch (e) { end(null, 'draw failed'); }
			}, 30);
		};
		img.src = url;
	});
}
/** p54d-3: the picker preview straight from the file (a video wallpaper already plays from file://). Resolves with the file URL once the image loaded, '' when it did not (next route). */
const DIRECT_KEY = 'hearth-preview-direct';
let directWorks = (() => { try { return localStorage.getItem(DIRECT_KEY) !== '0'; } catch (e) { return true; } })();
function directRoute (path: string, cancelled: () => boolean): Promise<string> {
	if (!directWorks) return Promise.resolve('');
	const url = fileUrl(path), started = Date.now();
	return new Promise<string>((resolve) => {
		const img = new Image();
		let done = false;
		const end = (ok: boolean, why: string): void => {
			if (done) return;
			done = true;
			window.clearTimeout(timer);
			if (cancelled()) { resolve(''); return; }
			if (ok) { log(`Picker preview: direct file load in ${Date.now() - started} ms`); resolve(url); return; }
			if (why === 'error') { directWorks = false; try { localStorage.setItem(DIRECT_KEY, '0'); } catch (e) { /* kept for this run only */ } }
			log(`Picker preview: direct file load ${why === 'error' ? 'refused (route off)' : 'too slow'} after ${Date.now() - started} ms`);
			resolve('');
		};
		const timer = window.setTimeout(() => end(false, 'slow'), 6000);
		img.onload = () => end(true, '');
		img.onerror = () => end(false, 'error');
		img.src = url;
	});
}
function gstRoute (path: string, cancelled: () => boolean, full: () => Promise<string>): Promise<string> {
	if (!scaledPreviewWorks) return full();
	const command = previewScaleCommand(path, shellQuote(path), WALLPAPER.maxBytes, previewDecoder);
	if (!command) return full();
	// p38b: one call asks gst for a small copy (not kept on the TV); any failure falls back to reading the whole file and is not tried again this session
	// p46: the Debug log now says how long gst took and why it gave nothing (exit code, first words of its error)
	const started = Date.now();
	return netReady(path).then(() => exec(command, PREVIEW_CALL_MS)).then((out) => {
		const got = parsePreviewScale(out);
		const ms = Date.now() - started;
		if (cancelled()) throw pictureError('unreadable', 'Preview stopped');
		if (got.base64) {
			try {
				const bytes = decodeBase64(got.base64);
				if (bytes.length > 0) {
					const tries = parsePreviewTries(out);
					if (tries.dec) previewDecoder = tries.dec === 'avdec_mjpeg' || tries.dec === 'decodebin' ? decoderLine(path, tries.dec) : '';
					log(`Picker preview: small copy from gst in ${ms} ms (${bytes.length} bytes, original ${got.size}, decoder ${tries.dec || '?'}${tries.fails.length ? `, not usable: ${tries.fails.join(' | ')}` : ''})`);
					return URL.createObjectURL(new Blob([bytes as unknown as BlobPart], {type: 'image/jpeg'}));
				}
			} catch (e) { /* bad data: fall back below */ }
		}
		if (got.size > 0 && got.size <= WALLPAPER.maxBytes) {
			const note = parsePreviewNote(out);
			const tries = parsePreviewTries(out);
			if (!previewDecoder) gstOff();          // never worked on this TV: stop asking; a decoder that worked before stays in use (one bad file)
			log(`Picker preview: gst gave no small copy after ${ms} ms (${note.noGst ? 'no gst-launch-1.0 on this TV' : `exit ${note.rc}`}${note.err ? ': ' + note.err : ''}${tries.fails.length ? `; tried ${tries.fails.join(' | ')}` : ''}), reading the whole file ${previewDecoder ? 'this time' : 'from now on'}`);
		}
		return full();
	}, (error: Error) => {
		if (cancelled()) throw error;
		gstOff();
		log(`Picker preview: small-copy call failed after ${Date.now() - started} ms (${error && error.message ? String(error.message).slice(0, 80) : 'no reason'}), reading the whole file from now on`);
		return full();
	});
}
/** p54d-1 route 2: the thumbnail the TV's media indexer made. The list is read once and kept for the session (read again at most every 30 s when a file is missing from it). */
let indexerWorks = true;
let indexerList: IndexerEntry[] | null = null;
let indexerAt = 0;
function indexerRoute (path: string, cancelled: () => boolean): Promise<string> {
	if (!indexerWorks) return Promise.resolve('');
	const started = Date.now();
	const pick = (): string | null => (indexerList ? findIndexerThumb(indexerList, path) : null);
	const loadList = (): Promise<void> => {
		if (indexerList && Date.now() - indexerAt < 30000) return Promise.resolve();
		return exec(INDEXER_LIST_COMMAND, 25000).then((out) => {
			indexerAt = Date.now();
			indexerList = parseIndexerList(out);
			if (!indexerList.length) {
				indexerWorks = false;
				log(`Picker preview: indexer gave nothing (${out.trim() ? 'no thumbnail in the reply: ' + out.trim().replace(/\s+/g, ' ').slice(0, 100) : 'empty reply'}), off for this session`);
			} else log(`Picker preview: indexer list read in ${Date.now() - started} ms (${indexerList.length} entries)`);
		});
	};
	return netReady(path).then(() => (indexerList && pick() ? undefined : loadList())).then(() => {
		if (cancelled()) throw pictureError('unreadable', 'Preview stopped');
		const thumb = pick();
		if (!thumb) { if (indexerWorks) log('Picker preview: indexer has no thumbnail for this file'); return ''; }
		return exec(thumbReadCommand(thumb), PREVIEW_CALL_MS).then((out) => {
			const got = parseThumbRead(out);
			if (!got.base64) { log(`Picker preview: indexer thumbnail not readable (${got.thumb || thumb})`); return ''; }
			const bytes = decodeBase64(got.base64);
			if (!bytes.length) return '';
			log(`Picker preview: indexer thumbnail in ${Date.now() - started} ms (${bytes.length} bytes)`);
			lastRouteCheap = true;
			return URL.createObjectURL(new Blob([bytes as unknown as BlobPart], {type: bytes[0] === 0x89 ? 'image/png' : 'image/jpeg'}));
		});
	}, (error: Error) => {
		if (cancelled()) throw error;
		indexerWorks = false;
		log(`Picker preview: indexer call failed (${error && error.message ? String(error.message).slice(0, 80) : 'no reason'}), off for this session`);
		return '';
	});
}
/** p54d-1: the raw frame as a small JPEG blob: URL, drawn on a canvas. */
function rawFrameToUrl (rgb: Uint8Array): Promise<string> {
	const canvas = document.createElement('canvas');
	canvas.width = RAW_FRAME_W;
	canvas.height = RAW_FRAME_H;
	const ctx = canvas.getContext('2d');
	if (!ctx) return Promise.reject(pictureError('unreadable', 'No preview'));
	const image = ctx.createImageData(RAW_FRAME_W, RAW_FRAME_H);
	image.data.set(rgbToRgba(rgb));
	ctx.putImageData(image, 0, 0);
	return new Promise((resolve, reject) => {
		canvas.toBlob((b) => (b ? resolve(URL.createObjectURL(b)) : reject(pictureError('unreadable', 'No preview'))), 'image/jpeg', 0.85);
	});
}
let rawFrameWorks = true;
/** p42: one still frame of a video file for the video picker (blob: URL, give it back with releasePicture); rejects when the TV cannot make one (no gst, undecodable file, timeout). Nothing is kept on the TV.
 *  p46: the Debug log says how long it took and why it failed; also used by the Settings preview while a video wallpaper is on. */
export function loadVideoFrameUrl (path: string, cancelled: () => boolean = () => false): Promise<string> {
	return oneAtATime(() => loadVideoFrameUrlNow(path, cancelled), cancelled);
}
function loadVideoFrameUrlNow (path: string, cancelled: () => boolean): Promise<string> {
	if (!isSafePath(path) || !isWebOS()) return Promise.reject(pictureError('unreadable', 'No preview'));
	if (!rawFrameWorks) return videoFrameByJpeg(path, cancelled);
	// p54d-1: first the raw RGB frame (needs no encoder: this TV has none), then the old jpegenc route
	const t0 = Date.now();
	return netReady(path).then(() => exec(rawFrameCommand(shellQuote(path)), 20000)).then((out) => {
		if (cancelled()) throw pictureError('unreadable', 'Preview stopped');
		const rgb = parseRawFrame(out, decodeBase64);
		if (!rgb) {
			const note = parsePreviewNote(out);
			rawFrameWorks = false;
			log(`Video frame: raw frame gave nothing after ${Date.now() - t0} ms (${note.noGst ? 'no gst-launch-1.0 on this TV' : `exit ${note.rc}`}${note.err ? ': ' + note.err : ''}), off for this session`);
			return videoFrameByJpeg(path, cancelled);
		}
		return rawFrameToUrl(rgb).then((url) => { log(`Video frame: raw frame drawn in ${Date.now() - t0} ms`); return url; });
	}, (error: Error) => {
		if (cancelled()) throw error;
		rawFrameWorks = false;
		log(`Video frame: raw frame call failed after ${Date.now() - t0} ms (${error && error.message ? String(error.message).slice(0, 80) : 'no reason'}), off for this session`);
		return videoFrameByJpeg(path, cancelled);
	});
}
function videoFrameByJpeg (path: string, cancelled: () => boolean): Promise<string> {
	const started = Date.now();
	return netReady(path).then(() => exec(videoFrameCommand(shellQuote(path)), 20000)).then((out) => {
		if (cancelled()) throw pictureError('unreadable', 'Preview stopped');
		const got = parsePreviewScale(out);
		const ms = Date.now() - started;
		if (!got.base64) {
			const note = parsePreviewNote(out);
			log(`Video frame: gst gave no frame after ${ms} ms (${note.noGst ? 'no gst-launch-1.0 on this TV' : `exit ${note.rc}`}${note.err ? ': ' + note.err : ''})`);
			throw pictureError('unreadable', 'No preview');
		}
		const bytes = decodeBase64(got.base64);
		if (!bytes.length) throw pictureError('unreadable', 'No preview');
		log(`Video frame: made by gst in ${ms} ms (${bytes.length} bytes)`);
		return URL.createObjectURL(new Blob([bytes as unknown as BlobPart], {type: 'image/jpeg'}));
	}, (error: Error) => {
		if (!cancelled()) log(`Video frame: call failed after ${Date.now() - started} ms (${error && error.message ? String(error.message).slice(0, 80) : 'no reason'})`);
		throw error;
	});
}
/** p54a (user: ONE preview at a time, fast): picture previews and video stills run one after the other; a request the user already scrolled past
 *  (`cancelled`) is dropped when its turn comes, so fast scrolling never starts several gst runs at once. */
let previewChain: Promise<unknown> = Promise.resolve();
function oneAtATime (job: () => Promise<string>, cancelled: () => boolean): Promise<string> {
	const run = (): Promise<string> => (cancelled() ? Promise.reject(pictureError('unreadable', 'Preview stopped')) : job());
	const result = previewChain.then(run, run);
	previewChain = result.then(() => undefined, () => undefined);
	return result;
}
const GST_KEY = 'hearth-preview-gst';
let scaledPreviewWorks = (() => { try { return localStorage.getItem(GST_KEY) !== '0'; } catch (e) { return true; } })();          // p54d-3: a TV without a jpeg decoder is not asked again after a restart
function gstOff (): void { scaledPreviewWorks = false; try { localStorage.setItem(GST_KEY, '0'); } catch (e) { /* this run only */ } }
/** p54a: the gst decoder part that made a small copy on this TV (empty = not known yet, or the first of the list worked) */
let previewDecoder = '';
function decoderLine (path: string, name: string): string {
	const found = decodersFor(path).filter((d) => d.split(' ')[0] === name);
	return found.length ? found[0] : '';
}
const PREVIEW_CALL_MS = 15000;

export function releasePicture (url: string): void {
	if (url.indexOf(CANVAS_TOKEN) === 0) { delete readyCanvases[url]; return; }          // p54o
	if (url.indexOf('blob:') === 0) URL.revokeObjectURL(url);
}

/** Draws the picture at screen size for the startup cache, and, when it is huge, shows that
 *  smaller copy instead of the original. */
function prepare (url: string, img: HTMLImageElement): Promise<LoadedPicture> {
	const size = coverSize(img.naturalWidth, img.naturalHeight);
	let canvas: HTMLCanvasElement | null = null;
	let snapshot: string | null = null;
	try {
		canvas = document.createElement('canvas');
		canvas.width = size.width;
		canvas.height = size.height;
		const context = canvas.getContext('2d');
		if (!context) throw new Error('no canvas');
		context.drawImage(img, 0, 0, size.width, size.height);
		snapshot = canvas.toDataURL('image/jpeg', 0.82);
	} catch {
		if (canvas) freeCanvas(canvas);
		canvas = null;
		snapshot = null;
	}
	if (!canvas || !isOversized(img.naturalWidth, img.naturalHeight)) {
		if (canvas) freeCanvas(canvas);
		return Promise.resolve({url, snapshot});
	}
	const shrunk = canvas;
	return new Promise<LoadedPicture>((resolve) => {
		shrunk.toBlob((blob) => {
			freeCanvas(shrunk);
			if (!blob) { resolve({url, snapshot}); return; }
			releasePicture(url);
			resolve({url: URL.createObjectURL(blob), snapshot});
		}, 'image/jpeg', 0.9);
	});
}

/** p2a (idea: hustlergt fork): a screen-sized canvas holds about 8 MB of pixels until it is collected; a 0x0 size lets them go at once. */
function freeCanvas (canvas: HTMLCanvasElement): void {
	canvas.width = 0;
	canvas.height = 0;
}

export function decode (url: string): Promise<HTMLImageElement> {
	return new Promise<HTMLImageElement>((resolve, reject) => {
		const img = new Image();
		const timer = window.setTimeout(() => done(() => reject(pictureError('not-a-picture', tt('wallpaper.thePictureTookTooLong')))), WALLPAPER.probeTimeoutMs);
		const done = (fn: () => void) => {
			window.clearTimeout(timer);
			img.onload = null;
			img.onerror = null;
			fn();
		};
		img.onload = () => done(() => {
			const megapixels = Math.round(img.naturalWidth * img.naturalHeight / 1000000);
			if (img.naturalWidth * img.naturalHeight > WALLPAPER.maxPixels) {
				reject(pictureError('too-many-pixels', tt('wallpaper.thatPictureIsMegapixelsMegapixels', {megapixels, v2: WALLPAPER.maxPixels / 1000000})));
			} else resolve(img);
		});
		img.onerror = () => done(() => reject(pictureError('not-a-picture', tt('wallpaper.theTvCouldnTOpen'))));
		img.src = url;
	});
}

// ---------- the startup cache: the picture last on screen, at screen size ----------

const CACHE_ID_KEY = 'customlauncher-wallpaper-id-v1';
const CACHE_DATA_KEY = 'customlauncher-wallpaper-data-v1';

export function wallpaperCacheId (mode: string, path: string): string {
	return `${mode}|${path}`;
}

/** The cached picture for this wallpaper choice (a data URL), or null. */
export function readWallpaperCache (id: string): string | null {
	try {
		if (localStorage.getItem(CACHE_ID_KEY) !== id) return null;
		const data = localStorage.getItem(CACHE_DATA_KEY);
		return data && data.indexOf('data:image/') === 0 ? data : null;
	} catch { return null; }
}

// P56: a single saved picture (or a folder's saved picture) is painted by CSS before the first render, the way the bundled
// photos are: main.tsx calls `startEarlyStatic`, which reads the saved copy once and puts it into `--wallpaper-image`.
// `Wallpaper` takes the same copy (no second read) and, once its own layer is drawn, calls `endEarlyStatic`. At a lower opacity a black veil is added (P67). Nothing else changes.
let earlyStatic: {id: string; data: string} | null = null;
let earlyTimer = 0;

export function startEarlyStatic (mode: string, path: string, recursive: boolean, opacity: number): void {
	if (mode === 'gradient' || !path || opacity <= 0) return;
	const id = wallpaperCacheId(mode, path + (recursive ? '|sub' : ''));
	const data = readWallpaperCache(id);
	if (!data) return;
	earlyStatic = {id, data};
	// P67: below full strength a black veil of the missing share stands in for the lower opacity (exact on black themes)
	const share = ((100 - opacity) / 100).toFixed(2);
	setRootVars({'--wallpaper-image': `url(\"${data}\")`, '--wallpaper-veil': opacity < 100 ? `linear-gradient(rgba(0,0,0,${share}),rgba(0,0,0,${share}))` : 'none'});
	earlyTimer = window.setTimeout(endEarlyStatic, 5000);       // never stays if the component does not take over
}

/** The saved copy read in main.tsx for this choice, once (null when none). */
export function takeEarlyStatic (id: string): string | null {
	const e = earlyStatic;
	return e && e.id === id ? e.data : null;
}

/** The component's own layer is drawn: the early picture goes (the same picture is underneath). */
export function endEarlyStatic (): void {
	if (!earlyStatic) return;
	window.clearTimeout(earlyTimer);
	earlyStatic = null;
	setRootVars({'--wallpaper-image': 'none', '--wallpaper-veil': 'none'});
}

// p31b: the picture last shown by a folder slideshow without shuffle (shuffle keeps its own deck), so a restart carries on after it instead of at the first file
const LAST_KEY = 'hearth-wallpaper-last-v1';
export function readLastShown (id: string): string | null {
	try {
		const v: unknown = JSON.parse(localStorage.getItem(LAST_KEY) || 'null');
		return v && typeof v === 'object' && 'id' in v && 'path' in v && (v as {id: unknown}).id === id && typeof (v as {path: unknown}).path === 'string' ? (v as {path: string}).path : null;
	} catch { return null; }
}
export function writeLastShown (id: string, path: string): void {
	try { localStorage.setItem(LAST_KEY, JSON.stringify({id, path})); } catch { /* storage full: the slideshow starts at the first file next time */ }
}

export function writeWallpaperCache (id: string, data: string): boolean {
	try {
		localStorage.setItem(CACHE_DATA_KEY, data);
		localStorage.setItem(CACHE_ID_KEY, id);
		return true;
	} catch { log(`wallpaper: startup copy (${Math.round(data.length / 1024)} KB) not saved, the storage refused it`); return false; }      // quota exceeded: the next start just loads the picture normally
}

export function clearWallpaperCache (): void {
	try { localStorage.removeItem(CACHE_ID_KEY); localStorage.removeItem(CACHE_DATA_KEY); } catch { /* ignore */ }
}

// ---------- sample data, so the layout can be developed in a desktop browser ----------

function mockListing (path: string): DirEntry[] {
	if (path === '/tmp/usb/sda/sda1') return [
		{name: tt('wallpaper.wallpapers'), isDir: true}, {name: tt('wallpaper.holiday2025'), isDir: true}, {name: 'cover.jpg', isDir: false}
	];
	return [
		{name: 'mountains.jpg', isDir: false}, {name: 'night-sky.png', isDir: false}, {name: 'sea.jpg', isDir: false}
	];
}
