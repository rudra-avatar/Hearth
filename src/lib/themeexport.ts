// P97: writes the theme base zip (Settings -> Look -> Theme -> Export theme base). Rooted TVs only; run by hand, never at start-up.

import guideUrl from '../../docs/theme/theme-guide.md?rawurl';
import {loadRaw} from './rawasset';
import {exec} from './apps';
import {log} from './log';
import {AUG_OUT, AUG_PY, AUG_SCRIPT, SMALL_PIECE_CHARS, augRunCommand, buildThemeBase, exportPath, parseWritten, writeCommands, type AugJob, type BaseApp} from './themebase';
import type {UserConfig} from './storage';
import {bytesToBase64, dataUriBytes, utf8} from './zipwrite';
import {t as tt} from '../i18n';

const SIDE = 160;

export interface ExportItem {
	id: string;
	name: string;
	/** the picture shown now: a data: address or an asset path; undefined = none */
	image?: string;
}

export interface ExportResult {
	ok: boolean;
	reason?: string;
	apps: number;
	icons: number;
	skipped: number;
	size: number;
	/** p54g: where the zip was written and what the user's own files added (`added` = files, `bytes` = their size, `note` = why they were not bundled) */
	path?: string;
	added?: number;
	bytes?: number;
	note?: string;
}

/** p54g: the user's OWN wallpaper and screen saver files (nothing for the default background, the built-in photos or video, or a saver that follows the wallpaper). */
export function customFilesOf (c: UserConfig): AugJob[] {
	const jobs: AugJob[] = [];
	if (c.wallpaper.mode !== 'gradient' && c.wallpaper.path.charAt(0) === '/') jobs.push({kind: 'wallpaper', src: c.wallpaper.path, recursive: c.wallpaper.mode === 'folder' && !!c.wallpaper.recursive, intervalSec: c.wallpaper.intervalSec, shuffle: c.wallpaper.shuffle});
	if (c.videoWall && c.videoWallPath.charAt(0) === '/') jobs.push({kind: 'video', src: c.videoWallPath, recursive: false, intervalSec: 0, shuffle: false});
	if (c.screensaverSource.charAt(0) === '/') jobs.push({kind: 'saver', src: c.screensaverSource, recursive: !!c.screensaverRecursive, intervalSec: c.screensaverInterval, shuffle: c.screensaverShuffle});
	return jobs;
}

/** The picture as a PNG at most SIDE pixels wide or high (aspect kept); null when it cannot be drawn. */
function shrink (src: string): Promise<Uint8Array | null> {
	return new Promise((resolve) => {
		const img = new Image();
		img.onload = () => {
			try {
				const w = img.naturalWidth, h = img.naturalHeight;
				if (!w || !h) { resolve(null); return; }
				const k = Math.min(1, SIDE / Math.max(w, h));
				const canvas = document.createElement('canvas');
				canvas.width = Math.max(1, Math.round(w * k)); canvas.height = Math.max(1, Math.round(h * k));
				const ctx = canvas.getContext('2d');
				if (!ctx) { resolve(null); return; }
				ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
				resolve(dataUriBytes(canvas.toDataURL('image/png')));
			} catch (e) { resolve(null); }
		};
		img.onerror = () => resolve(null);
		img.src = src;
	});
}

function pictureOf (item: ExportItem): Promise<BaseApp> {
	const base: BaseApp = {id: item.id, name: item.name, icon: null};
	if (!item.image) return Promise.resolve(base);
	return shrink(item.image).then((png) => {
		if (png) return {...base, icon: png, type: 'png' as const};
		// the picture could not be redrawn: a data: picture is kept as it is, an asset path is skipped
		const raw = dataUriBytes(item.image!);
		return raw ? {...base, icon: raw, type: /^data:image\/jpe?g/.test(item.image!) ? 'jpg' as const : 'png' as const} : base;
	});
}

function pictures (items: ExportItem[]): Promise<BaseApp[]> {
	const out: BaseApp[] = [];
	const step = (from: number): Promise<BaseApp[]> => from >= items.length ? Promise.resolve(out)
		: Promise.all(items.slice(from, from + 6).map(pictureOf)).then((got) => { out.push(...got); return step(from + 6); });
	return step(0);
}

const runAll = (cmds: string[], at = 0): Promise<string> => at >= cmds.length ? Promise.resolve('')
	: exec(cmds[at], 20000).then((out) => at === cmds.length - 1 ? out : runAll(cmds, at + 1));

const AUG_POLL_MS = 2000;
const AUG_MAX_MS = 20 * 60 * 1000;
/** p54g: runs the TV-side helper in the background and waits for its result line (a big folder can take minutes). */
function addCustomFiles (zip: string, jobs: AugJob[]): Promise<{added: number; bytes: number; note: string}> {
	const none = (note: string) => ({added: 0, bytes: 0, note});
	const write = `echo '${bytesToBase64(utf8(AUG_PY), 0, utf8(AUG_PY).length)}' | base64 -d > ${AUG_SCRIPT} && echo ok`;
	return exec(write, 15000).then(() => exec(augRunCommand(zip, jobs), 15000)).then(() => new Promise<{added: number; bytes: number; note: string}>((resolve) => {
		const started = Date.now();
		const poll = (): void => {
			exec(`cat ${AUG_OUT} 2>/dev/null`, 10000).then((out) => {
				const done = /@@DONE (\d+) (\d+) ?(\S*)/.exec(out);
				const big = /@@TOOBIG/.test(out) ? tt('themeexport.videoTooBig') : '';
				if (done) { resolve(parseInt(done[1], 10) > 0 ? {added: parseInt(done[1], 10), bytes: parseInt(done[2], 10), note: big} : none(big || tt('themeexport.noFilesToBundle'))); return; }
				const space = /@@NOSPACE (\d+) (\d+)/.exec(out);
				if (space) { resolve(none(tt('themeexport.notEnoughSpace', {need: Math.ceil(parseInt(space[1], 10) / 1048576), free: Math.floor(parseInt(space[2], 10) / 1048576)}))); return; }
				const err = /@@ERR (.*)/.exec(out);
				if (err) { log(`theme export: own files not added (${err[1]})`); resolve(none(/python3/.test(err[1]) ? tt('themeexport.noPython') : tt('themeexport.couldNotAddFiles'))); return; }
				if (Date.now() - started > AUG_MAX_MS) { resolve(none(tt('themeexport.tookTooLong'))); return; }
				window.setTimeout(poll, AUG_POLL_MS);
			}, () => { if (Date.now() - started > AUG_MAX_MS) resolve(none(tt('themeexport.tookTooLong'))); else window.setTimeout(poll, AUG_POLL_MS); });
		};
		window.setTimeout(poll, AUG_POLL_MS);
	})).catch(() => none(tt('themeexport.couldNotAddFiles')));
}

/** The theme zip (theme_base.zip, ONE file, written over the old one) into `dir` ('' = the themes folder; else a USB drive's root); `jobs` = the user's own files to bundle (see customFilesOf), added on the TV. */
export function exportThemeBase (items: ExportItem[], dir = '', jobs: AugJob[] = []): Promise<ExportResult> {
	const dest = exportPath(dir);
	return Promise.all([pictures(items), loadRaw(guideUrl)]).then(([apps, guide]) => {
		const built = buildThemeBase(apps, guide);
		const skipped = apps.filter((a) => !a.icon).length;
		const result = (r: Partial<ExportResult>): ExportResult => ({ok: false, apps: built.apps, icons: built.icons, skipped, size: built.bytes.length, path: dest, ...r});
		log(`theme base: ${built.apps} apps, ${built.icons} icons (${skipped} without), ${built.bytes.length} bytes, to ${dest}`);
		const check = (out: string): Promise<ExportResult> => {
			if (parseWritten(out) !== built.bytes.length) return Promise.resolve(result({reason: tt('themeexport.theFileWasNotWritten')}));
			if (!jobs.length) return Promise.resolve(result({ok: true}));
			return addCustomFiles(dest, jobs).then((r) => { log(`theme export: own files ${r.added} (${r.bytes} bytes)${r.note ? ', ' + r.note : ''}`); return result({ok: true, added: r.added, bytes: r.bytes, note: r.note}); });
		};
		return runAll(writeCommands(built.bytes, undefined, dest)).then(check).catch((e: Error) => {
			// a long command may be refused: write again in small pieces
			log(`theme base: first write failed (${e && e.message ? e.message : 'failed'}), trying small pieces`);
			return runAll(writeCommands(built.bytes, SMALL_PIECE_CHARS, dest)).then(check).catch((e2: Error) => result({reason: tt('themeexport.couldNotWriteBasePath', {BASE_PATH: dest, v2: e2 && e2.message ? e2.message : 'failed'})}));
		});
	}).catch((error: Error): ExportResult => ({ok: false, apps: 0, icons: 0, skipped: 0, size: 0, path: dest, reason: error.message}));
}
