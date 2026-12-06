// p54k-1 / p54m-a (2.2.1): verdicts and the one-line play log of a started video wallpaper (VideoWallpaper.tsx). The bundled test clips and Test 132 were removed in p54m-a.

/** Settle time before the play log measures a started wallpaper (ms). */
export const CLIP_SETTLE_MS = 1000;

export function clipBaseName (path: string): string {
	return path.slice(path.lastIndexOf('/') + 1);
}

export interface ClipSpec {
	codec: string;
	bits: number;
	res: string;
	fps: number;
	ext: string;
}

const CODEC_TEXT: Record<string, string> = {h264: 'H.264', hevc: 'HEVC', vp9: 'VP9', av1: 'AV1'};

/** `NN-<codec>[-10bit]-<res>-<fps>.<ext>` -> its parts; null for any other name (a user's own file). */
export function parseClipName (name: string): ClipSpec | null {
	const m = /^\d\d-(h264|hevc|vp9|av1)(-10bit)?-(1080p|4k)-(\d{2})\.(mp4|webm|mov|m4v)$/.exec(name);
	if (!m) return null;
	return {codec: m[1], bits: m[2] ? 10 : 8, res: m[3] === '4k' ? '4K' : '1080p', fps: parseInt(m[4], 10), ext: m[5]};
}

/** `H.264 1080p 24 fps` (with `10-bit` and the container when it is not .mp4/.webm), empty for an unknown name. */
export function describeClip (name: string): string {
	const s = parseClipName(name);
	if (!s) return '';
	return `${CODEC_TEXT[s.codec]}${s.bits === 10 ? ' 10-bit' : ''} ${s.res} ${s.fps} fps${s.ext === 'mov' || s.ext === 'm4v' ? ' .' + s.ext : ''}`;
}

/** What one clip run found. -1 = not measured. */
export interface ClipRun {
	name: string;
	error: string;
	/** ms from setting the address to `loadeddata` / to `playing` */
	loadedMs: number;
	playingMs: number;
	width: number;
	height: number;
	/** frames the web view showed and dropped, and the real time the window lasted (ms) */
	frames: number;
	dropped: number;
	windowMs: number;
	/** seconds of video time that ran in the window */
	ran: number;
	loops: number;
}

export function emptyRun (name: string): ClipRun {
	return {name, error: '', loadedMs: -1, playingMs: -1, width: 0, height: 0, frames: -1, dropped: -1, windowMs: 0, ran: -1, loops: 0};
}

/** Frames per second the web view showed in the window (tenths), -1 when the TV gave no counters. */
export function measuredFps (r: ClipRun): number {
	if (r.frames <= 0 || r.windowMs <= 0) return -1;
	return Math.round((r.frames * 10000) / r.windowMs) / 10;
}

/** How fast the video time ran against the clock (1.00 = real time), -1 when not measured. */
export function speedOf (r: ClipRun): number {
	if (r.ran < 0 || r.windowMs <= 0) return -1;
	return Math.round((r.ran * 100000) / r.windowMs) / 100;
}

export type ClipVerdict = 'PLAYED' | 'SLOW' | 'STUCK' | 'FAILED' | 'NO PICTURE';

/** FAILED = the web view gave an error; NO PICTURE = nothing started within the limit; STUCK = it started but the time did not move;
 *  SLOW = it moves but shows clearly fewer frames than the file has (under 85 %) or runs slower than real time; PLAYED otherwise. */
export function verdictOf (r: ClipRun): ClipVerdict {
	if (r.error) return /^no picture/.test(r.error) ? 'NO PICTURE' : 'FAILED';
	if (r.playingMs < 0) return 'NO PICTURE';
	const sp = speedOf(r);
	if (sp >= 0 && sp < 0.2) return 'STUCK';
	const spec = parseClipName(r.name);
	const fps = measuredFps(r);
	if (spec && fps > 0 && fps < spec.fps * 0.85) return 'SLOW';
	if (sp >= 0 && sp < 0.85) return 'SLOW';
	return 'PLAYED';
}

/** Characters a log line may hold: everything else becomes `?`. */
export function cleanText (text: string): string {
	return text.replace(/[\r\n\t]+/g, ' ').replace(/[^A-Za-z0-9 ._:,;()[\]\/=%+x@-]/g, '?').replace(/\s+/g, ' ').trim();
}

const fpsText = (n: number): string => (n < 0 ? 'no counters' : n.toFixed(1) + ' fps shown');

/** The one-shot check of a video wallpaper that has just started (VideoWallpaper): what to log after the measuring time. */
export function wallpaperLine (name: string, r: ClipRun): string {
	const spec = describeClip(name);
	const fps = measuredFps(r);
	const sp = speedOf(r);
	return cleanText(`video wallpaper: ${verdictOf(r)} ${name}${spec ? ' (' + spec + ')' : ''} ${r.width}x${r.height}, playing ${r.playingMs} ms after the start, ${fpsText(fps)} over ${(r.windowMs / 1000).toFixed(1)} s, dropped ${r.dropped < 0 ? '?' : r.dropped}, speed ${sp < 0 ? '?' : 'x' + sp.toFixed(2)}`);
}
