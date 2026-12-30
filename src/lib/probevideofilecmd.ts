// Test 118 (p43, 2.2.1): "Video file: size, frame rate, decoder reason". Plays ONE file (the saved video wallpaper file, else the first file of
// /media/developer/hearth-videos) behind a see-through Hearth like tests 89-91 and adds what the TV can say about the file: size in bytes and, when the
// TV has `gst-discoverer-1.0`, container / codec / profile / resolution / frame rate. Frame rate is measured (frames of the 4 s window divided by the video
// seconds that ran) and compared with the file's own. On a failure the web view's own error message is kept as the decoder reason. Reads and plays only.
// Pure strings and parsers, tested in scripts/test-probevideofile.mjs.

import {TIMEOUT_PICK_SH} from './shtimeout';
import type {ClipReport} from './probevideocmd';

/** A path the shell may see: absolute, plain characters, no `..`, a video extension. */
export function safeVideoPath (path: string): boolean {
	return /^\/[A-Za-z0-9 _.()+,/-]{1,200}$/.test(path) && path.indexOf('..') < 0 && /\.(mp4|m4v|mov|webm)$/i.test(path);
}

/** Prints `size=<bytes>` (or `size=-`), `tool=gst|none` and `info=<lines joined by ;>`; the path must pass safeVideoPath. */
export function infoCommand (path: string): string {
	const uri = 'file://' + path.replace(/ /g, '%20');
	return [
		`F='${path}'`,
		'if [ -f "$F" ]; then echo "size=$(wc -c < "$F" | tr -d " ")"; else echo "size=-"; fi',
		'if command -v gst-discoverer-1.0 >/dev/null 2>&1; then',
		'  echo "tool=gst"',
		TIMEOUT_PICK_SH,
		`  echo "info=$($TMO 12 gst-discoverer-1.0 '${uri}' 2>&1 </dev/null | grep -i -E "container|video|codec|profile|level|resolution|width|height|frame rate|bitrate|audio|error|unsupported|missing" | sed "s/^ *//" | head -n 14 | tr "\\n" ";" | cut -c1-600)"`,
		'else',
		'  echo "tool=none"; echo "info="',
		'fi',
		''
	].join('\n');
}

export interface FileInfo {
	/** bytes, -1 = file not there / unreadable */
	size: number;
	tool: 'gst' | 'none';
	info: string;
	/** the file's own frame rate (frames per second), 0 = not known */
	nominalFps: number;
}

export function parseInfo (out: string): FileInfo {
	const rows = out.replace(/\r\n?/g, '\n').split('\n');
	const val = (key: string): string => { for (const r of rows) if (r.indexOf(key + '=') === 0) return r.slice(key.length + 1).trim(); return ''; };
	const size = /^[0-9]+$/.test(val('size')) ? parseInt(val('size'), 10) : -1;
	const info = val('info');
	const m = /frame rate:\s*([0-9]+)\/([0-9]+)/i.exec(info);
	const nominalFps = m && parseInt(m[2], 10) > 0 ? Math.round((parseInt(m[1], 10) / parseInt(m[2], 10)) * 100) / 100 : 0;
	return {size, tool: val('tool') === 'gst' ? 'gst' : 'none', info, nominalFps};
}

/** Measured frames per second of the 4 s window, 0 when the counters gave nothing. */
export function measuredFps (r: ClipReport): number {
	if (r.frames <= 0) return 0;
	const secs = r.ran > 0.5 ? r.ran : 4;
	return Math.round((r.frames / secs) * 10) / 10;
}

const mb = (n: number): string => (n < 0 ? 'size unknown' : (n / 1048576).toFixed(1) + ' MB');

/** The answer of test 118. */
export function fileText (name: string, r: ClipReport, i: FileInfo): string {
	const gst = i.tool === 'none' ? 'no gst-discoverer-1.0 on this TV: codec not read' : (i.info ? 'file says: ' + i.info : 'gst-discoverer gave no lines');
	if (r.error) return `FAILED ${name} (${mb(i.size)}): decoder reason: ${r.error}.${r.playingMs >= 0 ? ` (it had started after ${r.playingMs} ms)` : ''} ${gst}`;
	const fps = measuredFps(r);
	const fpsText = fps > 0 ? `${fps} fps measured${i.nominalFps > 0 ? ` (file ${i.nominalFps})` : ''}, dropped ${r.dropped < 0 ? '?' : r.dropped}` : `frame counters not available${i.nominalFps > 0 ? ` (file ${i.nominalFps} fps)` : ''}`;
	const cost = r.cpuBefore >= 0 && r.cpuDuring >= 0 ? `, processor +${(r.cpuDuring - r.cpuBefore).toFixed(1)} points` : '';
	return `${name} (${mb(i.size)}): plays, ${r.width}x${r.height}, loaded ${r.loadedMs} ms, playing ${r.playingMs} ms, ${fpsText}${cost}. Decoder reason: none (no error). ${gst}`;
}
