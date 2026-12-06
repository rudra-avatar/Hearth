// Web shortcuts: the icon of an address, fetched ONCE when the shortcut is added (user 2026-11-13). Needs root (the shell goes
// through the Homebrew Channel; probe tests 68-69 showed curl, https and base64 on the reference TV). Page and icon scripts
// and parsers are shared with the probe (probelinkcmd.ts). Nothing is fetched at start-up or later; any failure gives ''
// (= the default browser icon), never an error.
// p3d (user 2026-11-13, blurry icon): up to TRIES pictures are tried (apple-touch-icon, the web app manifest, link icons, the
// favicon), each one's real size is logged, the sharpest one is kept (a vector picture counts as sharp) and a small picture is
// never enlarged above 2x. Nothing sharper than the favicon exists on some sites: then the picture stays small, not blown up.

import {exec} from './apps';
import {rootState} from './failure';
import {log} from './log';
import {iconScript, MIME, pageScript, parseIconOut, parseLinkPage, parseManifestIcons, parsePageOut, sniffBase64} from './probelinkcmd';

const SIDE = 160;                // same size as a picture chosen from a file (customicon.ts)
const SMALL = 96;
const MAX_CHARS = 150000;
const TRIES = 5;                 // icon addresses tried, best first
const SHARP = 160;               // a source this large (or a vector picture) ends the search
export const FETCH_LIMIT_MS = 30000;

export interface Drawn { data: string; side: number; vector: boolean }

/** Draws the icon on a square canvas and returns a PNG data URL with the source size, or null when the TV cannot show it.
 *  A raster source is cropped square and drawn at most 2x its own size (never above SIDE); a vector source fills SIDE. */
function redraw (kind: string, b64: string): Promise<Drawn | null> {
	return new Promise((resolve) => {
		const img = new Image();
		const timer = window.setTimeout(() => resolve(null), 4000);
		img.onload = () => {
			window.clearTimeout(timer);
			try {
				const vector = kind === 'svg';
				const w = img.naturalWidth || 0;
				const h = img.naturalHeight || 0;
				const side = vector ? SIDE : Math.min(w, h);
				if (!vector && side < 16) { resolve(null); return; }                // a 1 px tracking picture is no icon
				const out = (n: number): string => {
					const c = document.createElement('canvas');
					c.width = c.height = n;
					const g = c.getContext('2d');
					if (!g) return '';
					if (vector) g.drawImage(img, 0, 0, n, n);
					else {
						let src: CanvasImageSource = img;
						let sw = side, sx = (w - side) / 2, sy = (h - side) / 2;
						while (sw > n * 2) {                                          // halve step by step: one big step aliases
							const half = document.createElement('canvas');
							half.width = half.height = Math.ceil(sw / 2);
							const hg = half.getContext('2d');
							if (!hg) break;
							hg.drawImage(src, sx, sy, sw, sw, 0, 0, half.width, half.height);
							src = half; sx = 0; sy = 0; sw = half.width;
						}
						g.drawImage(src, sx, sy, sw, sw, 0, 0, n, n);
					}
					return c.toDataURL('image/png');
				};
				const target = vector ? SIDE : Math.min(SIDE, side * 2);
				let data = out(target);
				if (data.length > MAX_CHARS) data = out(SMALL);
				resolve(data.length > 0 && data.length <= MAX_CHARS && data.indexOf('data:image/png') === 0 ? {data, side, vector} : null);
			} catch (e) { resolve(null); }
		};
		img.onerror = () => { window.clearTimeout(timer); resolve(null); };
		img.src = `data:${MIME[kind as keyof typeof MIME] || MIME.unknown};base64,${b64}`;
	});
}

/** Larger score = sharper; a vector picture beats every raster one. */
const score = (d: Drawn): number => (d.vector ? 100000 : d.side);

/** Tries the icon addresses one by one and keeps the sharpest picture in `best.pick`; stops at a sharp one. */
function tryIcons (icons: {href: string}[], n: number, best: {pick: Drawn | null}, stop: () => boolean): Promise<void> {
	if (n >= icons.length || n >= TRIES || stop() || (best.pick && score(best.pick) >= SHARP)) return Promise.resolve();
	const next = () => tryIcons(icons, n + 1, best, stop);
	return exec(iconScript(icons[n].href), 40000).then((out) => {
		const got = parseIconOut(out);
		if (stop()) return;
		const kind = got.bytes > 0 && got.b64 ? sniffBase64(got.b64) : 'unknown';
		if (kind === 'unknown') { log(`link icon ${icons[n].href}: none`); return next(); }
		return redraw(kind, got.b64).then((d) => {
			log(`link icon ${icons[n].href}: ${kind} ${d ? (d.vector ? 'vector' : d.side + ' px') : 'not drawn'}`);
			if (d && (!best.pick || score(d) > score(best.pick))) best.pick = d;
			return next();
		});
	}, next);
}

/** Apple icons first, then the manifest's, then the rest (the first tries are the likely sharp ones). */
function mergeIcons (icons: {href: string; kind: string}[], extra: {href: string; kind: string}[]): {href: string; kind: string}[] {
	const seen: Record<string, boolean> = {};
	const all = icons.filter((i) => i.kind === 'apple').concat(extra, icons.filter((i) => i.kind !== 'apple'));
	return all.filter((i) => (seen[i.href] ? false : (seen[i.href] = true)));
}

/** The icon for `url` as a PNG data URL, or '' (no root, no internet, no icon, or `stop()` became true). Never rejects; gives up
 *  after FETCH_LIMIT_MS with the sharpest picture found so far. */
export function fetchLinkIcon (url: string, stop: () => boolean = () => false): Promise<string> {
	if (rootState() === 'no') return Promise.resolve('');
	const best: {pick: Drawn | null} = {pick: null};
	const work = exec(pageScript(url), 40000).then((out) => {
		const page = parsePageOut(out);
		if (!page.html || stop()) return;
		const info = parseLinkPage(page.html, page.url || url);
		if (!info.manifest) return tryIcons(info.icons, 0, best, stop);
		return exec(pageScript(info.manifest), 40000).then((m) => {
			const parsed = parsePageOut(m);
			return parseManifestIcons(parsed.html, parsed.url || info.manifest);
		}, () => []).then((extra) => (stop() ? undefined : tryIcons(mergeIcons(info.icons, extra), 0, best, stop)));
	}).catch(() => undefined);
	const limit = new Promise<void>((resolve) => { window.setTimeout(resolve, FETCH_LIMIT_MS); });
	return Promise.race([work, limit]).then(() => (best.pick && !stop() ? best.pick.data : ''));
}
