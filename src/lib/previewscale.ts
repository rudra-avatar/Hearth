// p38b: picker preview from a small copy made on the TV (gst-launch-1.0 scales the picture down, ONE shell call returns the
// small JPEG as base64, the temporary file is deleted at once; nothing is kept on the TV). Pure helpers, tested in test-previewscale.mjs.
// UNVERIFIED on a real TV: the pipeline is untested there; every failure falls back to the normal chunk reader (wallpaper.ts).

/** Width of the small copy (height follows the picture's shape). */
export const PREVIEW_WIDTH = 640;
export const PREVIEW_TIMEOUT_S = 5;          // p46: was 12; scaling a 640 px copy takes well under a second, so a longer wait only delayed the fallback (the old reader)

/** p54a: the gst decoder parts to try for a file name, in order (TV 04.60.90 / webOS 7.6.0 has no `jpegdec`: "no element jpegdec"), or [] when this route does not handle the type
 *  (webp, bmp ...). The first one that makes a small copy is remembered by the caller and tried alone from then on. */
export function decodersFor (path: string): string[] {
	const ext = (/\.([A-Za-z0-9]+)$/.exec(path) || [])[1];
	const e = ext ? ext.toLowerCase() : '';
	if (e === 'jpg' || e === 'jpeg') return ['jpegdec', 'avdec_mjpeg ! videoconvert', 'decodebin ! videoconvert'];
	if (e === 'png') return ['pngdec ! videoconvert', 'decodebin ! videoconvert'];
	return [];
}

/** The first decoder part for a file name, or null (kept for the older tests). */
export function decoderFor (path: string): string | null {
	const list = decodersFor(path);
	return list.length ? list[0] : null;
}

/** Shell text: prints `size=<bytes of the original>`, then, when the original is within `maxBytes`, tries the decoders one after the other
 *  (`only` = the one that worked before: tried alone). Prints `dec=<name>` for the one that made a file, `fail=<name> <first words of gst>` for each that did not,
 *  then `rc=`, `err=` of the last try and, when a file came, `ok` and the small JPEG as one base64 line. `quoted` is the shell-quoted path. Returns '' when the type is not handled. */
export function previewScaleCommand (path: string, quoted: string, maxBytes: number, only = ''): string {
	const all = decodersFor(path);
	if (!all.length) return '';
	const list = only && all.indexOf(only) >= 0 ? [only] : all;
	const tries = list.map((dec) => {
		const name = dec.split(' ')[0];
		return [
			'if [ ! -s $T ]; then',
			`$TO gst-launch-1.0 -q filesrc location=${quoted} ! ${dec} ! videoscale ! video/x-raw,width=${PREVIEW_WIDTH} ! jpegenc quality=75 ! filesink location=$T >/dev/null 2>$E; R=$?`,
			`if [ -s $T ]; then echo "dec=${name}"; else echo "fail=${name} $(head -n 1 $E | tr '\\n' ' ' | cut -c1-110)"; fi`,
			'fi'
		].join('\n');
	});
	return [
		`S=$(wc -c < ${quoted}); echo "size=$S"`,
		`if [ "$S" -gt 0 ] && [ "$S" -le ${Math.floor(maxBytes)} ]; then`,
		'if command -v gst-launch-1.0 >/dev/null 2>&1; then',
		`T=/tmp/hearth-prev-$$.jpg; E=/tmp/hearth-prev-$$.err; R=1; TO=""; command -v timeout >/dev/null 2>&1 && TO="timeout ${PREVIEW_TIMEOUT_S}"`,
		...tries,
		GST_TAIL,
		'else echo "gst=none"; fi',
		'fi'
	].join('\n');
}

/** p54a: which decoder made the copy and what the others said, for the Debug log. */
export function parsePreviewTries (out: string): {dec: string; fails: string[]} {
	const text = out.replace(/\r\n?/g, '\n');
	const dec = /^dec=(\S+)$/m.exec(text);
	const fails: string[] = [];
	const re = /^fail=(.*)$/gm;
	let m: RegExpExecArray | null;
	while ((m = re.exec(text)) !== null) fails.push(m[1].trim());
	return {dec: dec ? dec[1] : '', fails};
}

/** p46: shared end of both commands: the exit code and the first words gst wrote to stderr (for the Debug log), then the JPEG, then clean-up. */
const GST_TAIL = [
	'echo "rc=$R"',
	'if [ -s $E ]; then echo "err=$(head -n 2 $E | tr \'\\n\' \' \' | cut -c1-200)"; fi',
	"if [ -s $T ]; then echo ok; base64 $T | tr -d '\\n'; fi; rm -f $T $E"
].join('\n');

export interface ScaledPreview {
	/** bytes of the original file (0 when unknown) */
	size: number;
	/** base64 of the small JPEG, '' when gst made none */
	base64: string;
}

export function parsePreviewScale (out: string): ScaledPreview {
	const lines = out.replace(/\r\n?/g, '\n').split('\n');
	let size = 0;
	let base64 = '';
	for (let i = 0; i < lines.length; i++) {
		const m = /^size=(\d+)$/.exec(lines[i]);
		if (m) { size = parseInt(m[1], 10); continue; }
		if (lines[i] === 'ok') {
			const data = (lines[i + 1] || '').trim();
			base64 = /^[A-Za-z0-9+\/=]*$/.test(data) ? data : '';
			break;
		}
	}
	return {size, base64};
}

/** p46: what gst said, for the log line when no small copy came: exit code (-1 = none printed), first stderr words, and whether the TV has no gst-launch-1.0 at all. */
export function parsePreviewNote (out: string): {rc: number; err: string; noGst: boolean} {
	const text = out.replace(/\r\n?/g, '\n');
	const rc = /^rc=(\d+)$/m.exec(text);
	const err = /^err=(.*)$/m.exec(text);
	return {rc: rc ? parseInt(rc[1], 10) : -1, err: err ? err[1].trim() : '', noGst: /^gst=none$/m.test(text)};
}

/** p42: ONE still frame of a video file as a small JPEG (picker for the video wallpaper). Same output as `previewScaleCommand` (`size=`, `ok`, base64),
 *  parsed with `parsePreviewScale`. `quoted` is the shell-quoted path. UNVERIFIED on a TV: `decodebin` may pick a decoder that cannot run without the TV's
 *  player, or take long; `timeout` stops it (VIDEO_FRAME_TIMEOUT_S) and the picker then shows no still. */
export const VIDEO_FRAME_TIMEOUT_S = 8;          // p46: was 10
export function videoFrameCommand (quoted: string): string {
	return [
		`S=$(wc -c < ${quoted}); echo "size=$S"`,
		'if [ "$S" -gt 0 ]; then',
		'if command -v gst-launch-1.0 >/dev/null 2>&1; then',
		`T=/tmp/hearth-frame-$$.jpg; E=/tmp/hearth-frame-$$.err; TO=""; command -v timeout >/dev/null 2>&1 && TO="timeout ${VIDEO_FRAME_TIMEOUT_S}"`,
		`$TO gst-launch-1.0 -q filesrc location=${quoted} ! decodebin ! videoconvert ! videoscale ! video/x-raw,width=${PREVIEW_WIDTH} ! jpegenc snapshot=true ! filesink location=$T >/dev/null 2>$E; R=$?`,
		GST_TAIL,
		'else echo "gst=none"; fi',
		'fi'
	].join('\n');
}
