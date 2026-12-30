// p54d-1 (EXIF parts removed in p54o-a): media indexer and raw frame helpers (src/lib/previewroutes.ts). Written in p54d-1, NOT run yet.
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const out = fileURLToPath(new URL('../node_modules/.cache-previewroutes-test.mjs', import.meta.url));
await build({entryPoints: [fileURLToPath(new URL('../src/lib/previewroutes.ts', import.meta.url))], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'silent'});
const c = await import(pathToFileURL(out).href);
let fail = 0;
const eq = (a, e, m) => { const ok = JSON.stringify(a) === JSON.stringify(e); if (!ok) fail++; console.log(ok ? 'ok  ' : 'FAIL', m, ok ? '' : `(${JSON.stringify(a)} != ${JSON.stringify(e)})`); };



const reply = JSON.stringify({returnValue: true, results: [{uri: 'msc://abc/media/developer/wallpapers/Pic%20One.jpg', thumbnail: '/media/.thumbnail/abc/1.jpg', file_size: 5}, {file_path: '/tmp/usb/sda/sda1/DCIM/x.jpg', thumbnail: 'abc/2.jpg'}, {uri: 'noThumb'}]});
const list = c.parseIndexerList('Some text\n' + reply);
eq(list.length, 2, 'indexer entries');
eq(c.findIndexerThumb(list, '/media/developer/wallpapers/Pic One.jpg'), '/media/.thumbnail/abc/1.jpg', 'indexer match (uri-encoded)');
eq(c.findIndexerThumb(list, '/tmp/usb/sda/sda1/DCIM/x.jpg'), 'abc/2.jpg', 'indexer match (usb)');
eq(c.findIndexerThumb(list, '/media/developer/wallpapers/other.jpg'), null, 'indexer no match');
eq(c.parseIndexerList('not json {'), [], 'indexer bad json');
eq(c.parseThumbRead('thumb=/x/1.jpg\nQUJD'), {thumb: '/x/1.jpg', base64: 'QUJD'}, 'thumb read');
eq(c.parseThumbRead('thumb=none\n'), {thumb: 'none', base64: ''}, 'thumb none');

const rgb = new Uint8Array(c.RAW_FRAME_BYTES).fill(9);
const b64 = Buffer.from(rgb).toString('base64');
const dec = (s) => new Uint8Array(Buffer.from(s, 'base64'));
eq(c.parseRawFrame(`size=9\nrc=0\nok\n${b64}`, dec) !== null, true, 'raw frame ok');
eq(c.parseRawFrame(`size=9\nok\n${Buffer.from(rgb.subarray(0, 100)).toString('base64')}`, dec), null, 'raw frame short');
eq(c.parseRawFrame('size=9\nrc=1', dec), null, 'raw frame none');
eq(Array.from(c.rgbToRgba(new Uint8Array([1, 2, 3, 4, 5, 6]))), [1, 2, 3, 255, 4, 5, 6, 255], 'rgb to rgba');

// the shell texts are valid sh
const dir = mkdtempSync(join(tmpdir(), 'proutes-'));
for (const [name, text] of [['raw', c.rawFrameCommand("'/a/v.mp4'")], ['list', c.INDEXER_LIST_COMMAND], ['thumb', c.thumbReadCommand('abc/1.jpg')]]) {
	writeFileSync(join(dir, name + '.sh'), text);
	try { execFileSync('sh', ['-n', join(dir, name + '.sh')], {stdio: 'pipe'}); eq(true, true, `sh -n ${name}`); } catch (e) { eq(String(e.stderr), '', `sh -n ${name}`); }
}
console.log(fail ? `${fail} FAILED` : 'all ok');
process.exit(fail ? 1 : 0);
