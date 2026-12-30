// p54d-1 (EXIF route removed in p54o-a, user 2026-12-05): picture and video preview routes that need no GStreamer encoder (this TV, GStreamer 1.18.2, has no jpegdec/jpegenc/pngdec/pngenc; Test 123).
// Pure helpers, tested in test-previewroutes.mjs. UNVERIFIED on a TV: every route falls back to the next one and the Debug log says which one worked.
import {timeoutPrefixSh} from './shtimeout';

// ---- Route 2: the LG media indexer (luna://com.webos.service.mediaindexer), thumbnails the TV made itself. Call names from LG's Photo & Video sample;
// the exact reply shape is UNKNOWN, so the reader below walks the whole JSON for objects that have a `thumbnail` and a path-like field.

export const INDEXER_LIST_COMMAND = [
	'for M in getImageList getImageList2; do',
	`R=$(luna-send -n 1 -f luna://com.webos.service.mediaindexer/$M '{"count":2000}' 2>&1 | head -c 600000)`,
	'case "$R" in *thumbnail*) echo "$R"; break;; esac',
	'done'
].join('\n');

export interface IndexerEntry { path: string; thumb: string }

/** Every object in the reply that has a string `thumbnail` and at least one other string that looks like a path or uri. */
export function parseIndexerList (out: string): IndexerEntry[] {
	const found: IndexerEntry[] = [];
	const start = out.indexOf('{');
	if (start < 0) return found;
	let data: unknown;
	try { data = JSON.parse(out.slice(start)); } catch (e) { return found; }
	const walk = (node: unknown, depth: number): void => {
		if (!node || depth > 8) return;
		if (Array.isArray(node)) { for (let i = 0; i < node.length; i++) walk(node[i], depth + 1); return; }
		if (typeof node !== 'object') return;
		const obj = node as Record<string, unknown>;
		if (typeof obj.thumbnail === 'string' && obj.thumbnail) {
			const keys = Object.keys(obj);
			for (let i = 0; i < keys.length; i++) {
				const v = obj[keys[i]];
				if (keys[i] !== 'thumbnail' && typeof v === 'string' && v.indexOf('/') >= 0) found.push({path: v, thumb: obj.thumbnail as string});
			}
		}
		const keys = Object.keys(obj);
		for (let i = 0; i < keys.length; i++) if (obj[keys[i]] && typeof obj[keys[i]] === 'object') walk(obj[keys[i]], depth + 1);
	};
	walk(data, 0);
	return found;
}

/** The entry of the file `path` (the indexer path ends with the same last two parts, e.g. `wallpapers/photo.jpg`), or null. */
export function findIndexerThumb (list: IndexerEntry[], path: string): string | null {
	const parts = path.split('/').filter((s) => !!s);
	const tail = parts.slice(-2).join('/').toLowerCase();
	for (let i = 0; i < list.length; i++) {
		let p = list[i].path;
		try { p = decodeURIComponent(p); } catch (e) { /* keep as is */ }
		if (p.toLowerCase().slice(-tail.length) === tail) return list[i].thumb;
	}
	return null;
}

/** Shell text that reads the thumbnail file the indexer named (an absolute path, or one below /media/.thumbnail). Prints `thumb=<path>` then the base64 line, or `thumb=none`. */
export function thumbReadCommand (thumb: string): string {
	const t = thumb.replace(/^file:\/\//, '');
	const full = t.charAt(0) === '/' ? t : '/media/.thumbnail/' + t;
	const q = "'" + full.replace(/'/g, "'\\''") + "'";
	return `if [ -s ${q} ]; then echo "thumb=${q.replace(/"/g, '')}"; base64 ${q} | tr -d '\\n'; else echo "thumb=none"; fi`;
}

export function parseThumbRead (out: string): {thumb: string; base64: string} {
	const text = out.replace(/\r\n?/g, '\n');
	const cut = text.indexOf('\n');
	const first = (cut < 0 ? text : text.slice(0, cut)).trim();
	const data = (cut < 0 ? '' : text.slice(cut + 1)).trim();
	return {thumb: first.indexOf('thumb=') === 0 ? first.slice(6) : '', base64: /^[A-Za-z0-9+\/=]*$/.test(data) ? data : ''};
}

// ---- Video still frame without an encoder: avdec_h264 + videoscale + videoconvert can write ONE raw RGB frame; the app draws it on a canvas.
export const RAW_FRAME_W = 320;
export const RAW_FRAME_H = 180;
export const RAW_FRAME_BYTES = RAW_FRAME_W * RAW_FRAME_H * 3;
export const RAW_FRAME_TIMEOUT_S = 8;

/** Prints `size=`, `rc=`, `err=` and, when a whole frame came, `ok` and the raw RGB frame as ONE base64 line. Stops after the first frame (head -c). */
export function rawFrameCommand (quoted: string): string {
	return [
		`S=$(wc -c < ${quoted}); echo "size=$S"`,
		'if [ "$S" -gt 0 ]; then',
		'if command -v gst-launch-1.0 >/dev/null 2>&1; then',
		`T=/tmp/hearth-raw-$$.b64; E=/tmp/hearth-raw-$$.err; ${timeoutPrefixSh(RAW_FRAME_TIMEOUT_S)}`,
		`$TO gst-launch-1.0 -q filesrc location=${quoted} ! decodebin ! videoconvert ! videoscale ! video/x-raw,format=RGB,width=${RAW_FRAME_W},height=${RAW_FRAME_H} ! fdsink fd=1 2>$E | head -c ${RAW_FRAME_BYTES} | base64 | tr -d '\\n' > $T`,
		'echo "rc=$?"',
		'if [ -s $E ]; then echo "err=$(head -n 2 $E | tr \'\\n\' \' \' | cut -c1-200)"; fi',
		'if [ -s $T ]; then echo ok; cat $T; fi; rm -f $T $E',
		'else echo "gst=none"; fi',
		'fi'
	].join('\n');
}

/** The raw RGB frame from the command output, or null when it is not complete. */
export function parseRawFrame (out: string, decode: (b64: string) => Uint8Array): Uint8Array | null {
	const lines = out.replace(/\r\n?/g, '\n').split('\n');
	for (let i = 0; i < lines.length; i++) {
		if (lines[i] !== 'ok') continue;
		const data = (lines[i + 1] || '').trim();
		if (!/^[A-Za-z0-9+\/=]+$/.test(data)) return null;
		try {
			const bytes = decode(data);
			return bytes.length === RAW_FRAME_BYTES ? bytes : null;
		} catch (e) { return null; }
	}
	return null;
}

/** RGB bytes to RGBA pixels for a canvas. */
export function rgbToRgba (rgb: Uint8Array): Uint8ClampedArray {
	const px = rgb.length / 3;
	const out = new Uint8ClampedArray(px * 4);
	for (let i = 0; i < px; i++) {
		out[i * 4] = rgb[i * 3];
		out[i * 4 + 1] = rgb[i * 3 + 1];
		out[i * 4 + 2] = rgb[i * 3 + 2];
		out[i * 4 + 3] = 255;
	}
	return out;
}
