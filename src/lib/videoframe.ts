// P2b: full-size cached first frame of the chosen video wallpaper (1920x1080 RGB PNG).
// Made in the background by gst-launch-1.0 -> raw BGR -> python3 stdlib PNG (zlib level 6; no JPEG encoder, no PIL, never sent through exec output).
// Shown instead of pure black until the video plays. Zero start-up calls: only reads localStorage['hearth-videoframe'].

import {timeoutPrefixSh} from './shtimeout';
import {exec, shellQuote} from './apps';
import {setRootVars} from './cssvars';
import {isWebOS} from './luna';
import {log} from './log';
import {isVideoPath} from './videowall';

export const VIDEO_FRAME_DIR = '/media/developer/hearth-cache';
export const VIDEO_FRAME_FILE = `${VIDEO_FRAME_DIR}/videoframe.png`;
export const VIDEO_FRAME_LINK = '/media/developer/apps/usr/palm/applications/tld.my.customlauncher/videoframe.png';
export const VIDEO_FRAME_URL = './videoframe.png';
export const VIDEO_FRAME_KEY = 'hearth-videoframe';
export const VIDEO_FRAME_W = 1920;
export const VIDEO_FRAME_H = 1080;
export const VIDEO_FRAME_RAW_BYTES = VIDEO_FRAME_W * VIDEO_FRAME_H * 3; // 6220800
export const VIDEO_FRAME_TIMEOUT_S = 10;
export const VIDEO_FRAME_PNG_LEVEL = 6;
const OLD_BMP_FILE = `${VIDEO_FRAME_DIR}/videoframe.bmp`;
const OLD_BMP_LINK = '/media/developer/apps/usr/palm/applications/tld.my.customlauncher/videoframe.bmp';

/** Shell command that extracts one 1920x1080 BGR frame and writes videoframe.png atomically via python3 stdlib (struct + zlib). Prints `frame=ok` or `frame=...`. */
export function makeVideoFrameCommand (path: string): string {
	const q = shellQuote(path);
	const mp4 = /\.(mp4|m4v|mov)$/i.test(path);
	const raw = '/tmp/hearth-vf-$$.bgr';
	const tmp = `${VIDEO_FRAME_FILE}.new`;
	const lines = [
		`if ! command -v gst-launch-1.0 >/dev/null 2>&1; then echo frame=nogst; exit 0; fi`,
		`if ! command -v python3 >/dev/null 2>&1; then echo frame=nopy; exit 0; fi`,
		`if [ ! -f ${q} ]; then echo frame=missing; exit 0; fi`,
		`mkdir -p '${VIDEO_FRAME_DIR}' 2>/dev/null`,
		`R="${raw}"; T="${tmp}"; rm -f "$R" "$T"`,
		`${timeoutPrefixSh(VIDEO_FRAME_TIMEOUT_S)}`,
		`$TO gst-launch-1.0 -q filesrc location=${q} ! decodebin ! videoconvert ! videoscale add-borders=true ! video/x-raw,format=BGR,width=${VIDEO_FRAME_W},height=${VIDEO_FRAME_H} ! identity eos-after=1 ! filesink location="$R" >/dev/null 2>&1`,
		...(mp4 ? [
			`SZ=$(wc -c < "$R" 2>/dev/null || echo 0)`,
			`if [ "$SZ" -lt ${VIDEO_FRAME_RAW_BYTES} ]; then rm -f "$R"; $TO gst-launch-1.0 -q filesrc location=${q} ! qtdemux ! h264parse ! avdec_h264 ! videoconvert ! videoscale add-borders=true ! video/x-raw,format=BGR,width=${VIDEO_FRAME_W},height=${VIDEO_FRAME_H} ! identity eos-after=1 ! filesink location="$R" >/dev/null 2>&1; fi`
		] : []),
		`SZ=$(wc -c < "$R" 2>/dev/null || echo 0)`,
		`if [ "$SZ" -ge ${VIDEO_FRAME_RAW_BYTES} ]; then`,
		`python3 - "$R" "$T" <<'PY' && mv -f "$T" '${VIDEO_FRAME_FILE}' && ln -sf '${VIDEO_FRAME_FILE}' '${VIDEO_FRAME_LINK}' && rm -f '${OLD_BMP_FILE}' '${OLD_BMP_LINK}' && echo frame=ok || { rm -f "$T"; echo frame=writefail; }`,
		`import struct, sys, zlib`,
		`w, h = ${VIDEO_FRAME_W}, ${VIDEO_FRAME_H}`,
		`raw = open(sys.argv[1], 'rb').read(w * h * 3)`,
		`stride = w * 3`,
		`rgb = bytearray(raw)`,
		`rgb[0::3], rgb[2::3] = raw[2::3], raw[0::3]`,
		`scan = bytearray(h * (1 + stride))`,
		`for y in range(h):`,
		`    o = y * (1 + stride)`,
		`    scan[o] = 0`,
		`    scan[o + 1:o + 1 + stride] = rgb[y * stride:(y + 1) * stride]`,
		`def chunk(tag, data):`,
		`    return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)`,
		`idat = zlib.compress(scan, ${VIDEO_FRAME_PNG_LEVEL})`,
		`png = b'\\x89PNG\\r\\n\\x1a\\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', idat) + chunk(b'IEND', b'')`,
		`open(sys.argv[2], 'wb').write(png)`,
		`PY`,
		`else echo "frame=short:$SZ"; fi`,
		`rm -f "$R"`
	];
	return lines.join('\n');
}

export function readFramePath (): string {
	try { return localStorage.getItem(VIDEO_FRAME_KEY) || ''; } catch (e) { return ''; }
}

export function saveFramePath (path: string): void {
	try { if (path) localStorage.setItem(VIDEO_FRAME_KEY, path); else localStorage.removeItem(VIDEO_FRAME_KEY); } catch (e) { /* storage full */ }
}

let frameGen = 0;
let activeFrameUrl = '';
let heldFrameImg: HTMLImageElement | null = null;

function dropHeldFrame (): void {
	if (heldFrameImg) { heldFrameImg.onload = null; heldFrameImg.onerror = null; heldFrameImg = null; }
}

/** Preloads and decodes videoframe.bmp offscreen (same W1 pattern as PhotoShow in Wallpaper.tsx) before revealing it,
 *  so the full 1920x1080 still appears in one frame instead of painting top-down scanlines. Zero exec calls. */
export function applyVideoFrame (on: boolean, path: string, bust = false): boolean {
	const show = !!(on && isVideoPath(path) && readFramePath() === path);
	const cl = document.documentElement.classList;
	if (!show) {
		frameGen++;
		activeFrameUrl = '';
		dropHeldFrame();
		cl.remove('videoframe-ready');
		cl.remove('videoframe');
		setRootVars({'--video-frame-url': 'none'});
		return false;
	}
	const url = `${VIDEO_FRAME_URL}${bust ? `?t=${Date.now()}` : ''}`;
	if (!bust && activeFrameUrl === url && cl.contains('videoframe')) return true;
	const myGen = ++frameGen;
	activeFrameUrl = url;
	dropHeldFrame();
	cl.remove('videoframe-ready');
	cl.add('videoframe');
	setRootVars({'--video-frame-url': 'none'});
	const img = new Image();
	heldFrameImg = img;
	const reveal = () => {
		if (myGen !== frameGen) return;
		setRootVars({'--video-frame-url': `url('${url}')`});
		cl.add('videoframe-ready');
		// Keep the Image reference across two animation frames so Chromium paints the already-decoded bitmap without re-decoding top-down, then drop it.
		window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
			if (myGen === frameGen) dropHeldFrame();
		}));
	};
	img.onload = () => {
		if (myGen !== frameGen) return;
		const dec = img as HTMLImageElement & {decode?: () => Promise<void>};
		if (typeof dec.decode === 'function') dec.decode().then(reveal, reveal);
		else reveal();
	};
	img.onerror = () => {
		if (myGen !== frameGen) return;
		activeFrameUrl = '';
		dropHeldFrame();
		cl.remove('videoframe-ready');
		cl.remove('videoframe');
		setRootVars({'--video-frame-url': 'none'});
	};
	img.src = url;
	return true;
}

let inflight = '';
let failed = '';          // not tried again in this run: 'playing' fires again after every return

/** Builds videoframe.bmp in the background for `path` (deduped while in flight). Never throws. */
export function buildVideoFrame (path: string): Promise<boolean> {
	if (!isWebOS() || !isVideoPath(path) || inflight === path || failed === path) return Promise.resolve(false);
	inflight = path;
	const t0 = Date.now();
	return exec(makeVideoFrameCommand(path), 35000).then((out) => {
		inflight = '';
		const ok = /frame=ok/.test(out);
		if (ok) {
			saveFramePath(path);
			log(`video frame: cached for ${path.split('/').pop()} in ${Date.now() - t0} ms`);
		} else {
			failed = path;
			log(`video frame: failed for ${path.split('/').pop()}: ${out.trim().slice(0, 80)}`);
		}
		return ok;
	}, (e: Error) => {
		inflight = '';
		failed = path;
		log(`video frame: error for ${path.split('/').pop()}: ${String(e && e.message ? e.message : e).slice(0, 80)}`);
		return false;
	});
}
