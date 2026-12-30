// p54o: header reader + cover size of the faster picker preview (src/lib/previewbitmap.ts). Written in p54o, NOT run yet.
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
const out = fileURLToPath(new URL('../node_modules/.cache-previewbitmap-test.mjs', import.meta.url));
await build({entryPoints: [fileURLToPath(new URL('../src/lib/previewbitmap.ts', import.meta.url))], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'silent'});
const c = await import(pathToFileURL(out).href);
let fail = 0;
const eq = (a, e, m) => { const ok = JSON.stringify(a) === JSON.stringify(e); if (!ok) fail++; console.log(ok ? 'ok  ' : 'FAIL', m, ok ? '' : `(${JSON.stringify(a)} != ${JSON.stringify(e)})`); };
const sof = (w, h) => [0xFF, 0xC0, 0, 17, 8, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1];
// EXIF APP1 with an IFD0 holding only the orientation tag
function app1 (little, orient) {
	const w16 = (v) => (little ? [v & 255, v >> 8] : [v >> 8, v & 255]);
	const w32 = (v) => (little ? [v & 255, (v >> 8) & 255, 0, 0] : [0, 0, (v >> 8) & 255, v & 255]);
	const tiff = [...(little ? [0x49, 0x49] : [0x4D, 0x4D]), ...w16(42), ...w32(8), ...w16(1), ...w16(0x0112), ...w16(3), ...w32(1), ...w16(orient), 0, 0, ...w32(0)];
	const body = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
	const len = body.length + 2;
	return [0xFF, 0xE1, len >> 8, len & 255, ...body];
}
const jpg = (parts) => new Uint8Array([0xFF, 0xD8, ...parts.flat(), 0xFF, 0xDA, 0, 2]);
eq(c.imageInfo(jpg([sof(6000, 4000)])), {width: 6000, height: 4000, orientation: 1}, 'jpeg size');
eq(c.imageInfo(jpg([[0xFF, 0xE0, 0, 4, 0x4A, 0x46], sof(300, 200)])), {width: 300, height: 200, orientation: 1}, 'jpeg size after JFIF');
for (const little of [true, false]) {
	eq(c.imageInfo(jpg([app1(little, 6), sof(4000, 3000)])), {width: 4000, height: 3000, orientation: 6}, `orientation 6 (${little ? 'II' : 'MM'})`);
	eq(c.imageInfo(jpg([app1(little, 1), sof(4000, 3000)])).orientation, 1, `orientation 1 (${little ? 'II' : 'MM'})`);
}
eq(c.imageInfo(jpg([])), null, 'no size before the image data');
eq(c.imageInfo(new Uint8Array([1, 2, 3, 4, 5])), null, 'not a picture');
eq(c.imageInfo(jpg([sof(10, 10)]).subarray(0, 10)), null, 'cut short');
const png = new Uint8Array(33); png.set([0x89, 0x50, 0x4E, 0x47, 13, 10, 26, 10, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 7, 0x80, 0, 0, 4, 0x38]);
eq(c.imageInfo(png), {width: 1920, height: 1080, orientation: 1}, 'png size');
eq(c.coverSize(6000, 4000), {width: 960, height: 640, resize: true}, 'cover 6000x4000');
eq(c.coverSize(4000, 6000), {width: 960, height: 1440, resize: true}, 'cover portrait');
eq(c.coverSize(3840, 1080), {width: 1920, height: 540, resize: true}, 'cover ultrawide');
eq(c.coverSize(800, 600), {width: 800, height: 600, resize: false}, 'small picture is not enlarged');
eq(c.BIG_CHUNK_BYTES % 3, 0, 'big chunk is a multiple of 3 (base64 pieces join cleanly)');
console.log(fail ? `${fail} FAILED` : 'all ok');
process.exit(fail ? 1 : 0);
