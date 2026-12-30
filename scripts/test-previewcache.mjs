// p54j: picker preview disk cache (src/lib/previewcache.ts). Written in p54j, NOT run yet. Uses a fake gst-launch-1.0 and a temporary cache folder
// (the real folder name in the command text is replaced by a temp one).
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, writeFileSync, chmodSync, mkdirSync, existsSync, readdirSync, utimesSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const out = fileURLToPath(new URL('../node_modules/.cache-previewcache-test.mjs', import.meta.url));
await build({entryPoints: [fileURLToPath(new URL('../src/lib/previewcache.ts', import.meta.url))], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'silent'});
const c = await import(pathToFileURL(out).href);
let fail = 0;
const eq = (a, e, m) => { const ok = JSON.stringify(a) === JSON.stringify(e); if (!ok) fail++; console.log(ok ? 'ok  ' : 'FAIL', m, ok ? '' : `(${JSON.stringify(a)} != ${JSON.stringify(e)})`); };
eq(c.parseCacheLookup('hit=123-456-789\nok\nRkFLRQ==\n'), {state: 'hit', key: '123-456-789', data: 'RkFLRQ=='}, 'parse hit');
eq(c.parseCacheLookup('hit=1-2-3\n').state, 'miss', 'a hit without data counts as a miss');
eq(c.parseCacheLookup('miss=1-2-3'), {state: 'miss', key: '1-2-3', data: ''}, 'parse miss');
eq(c.parseCacheLookup('none'), {state: 'none', key: '', data: ''}, 'parse none');
eq(c.parseCacheLookup('miss=../../etc'), {state: 'none', key: '', data: ''}, 'a bad key is refused');
eq(c.isCacheKey('1-2-3') && c.isCacheKey('3f9a0c1b22de-1565167-a41c09d77e10') && !c.isCacheKey('1-2;rm') && !c.isCacheKey(''), true, 'key check');
eq(c.cacheFillCommand("'/a.jpg'", 'x;rm', ['jpegdec'], 640, 5e6), '', 'fill refuses a bad key');
eq(c.cacheFillCommand("'/a.jpg'", '1-2-3', [], 640, 5e6), '', 'fill needs a decoder');
eq(c.parseCacheFill('size=5\nfilled=1234\nkb=77'), {filled: 1234, fail: '', noGst: false, kb: 77}, 'parse fill');
eq(c.parseCacheFill('size=5\ngst=none'), {filled: 0, fail: '', noGst: true, kb: 0}, 'parse no gst');
eq(c.parseCacheFill('fillfail=no element jpegdec\nkb=3').fail, 'no element jpegdec', 'parse failure');
// run on a temp folder
const dir = mkdtempSync(join(tmpdir(), 'pcache-'));
const bin = join(dir, 'bin'); mkdirSync(bin);
const cache = join(dir, '.hearth-cache');
const pic = join(dir, "it's a pic.jpg"); writeFileSync(pic, 'x'.repeat(100));
const q = (v) => "'" + v.replace(/'/g, "'\\''") + "'";
const real = (s) => s.split(c.CACHE_DIR).join(cache);
const fake = join(bin, 'gst-launch-1.0');
writeFileSync(fake, '#!/bin/sh\nfor a in "$@"; do case "$a" in location=*.tmp) printf FAKEJPEG > "${a#location=}";; esac; done\n');
chmodSync(fake, 0o755);
const run = (script, path) => String(execFileSync('sh', ['-c', script], {env: {PATH: path, HOME: dir}}));
const P = bin + ':/usr/bin:/bin';
const lookup = real(c.cacheLookupCommand(q(pic)));
writeFileSync(join(dir, 'l.sh'), lookup);
try { execFileSync('sh', ['-n', join(dir, 'l.sh')]); eq(true, true, 'lookup sh -n'); } catch (e) { eq(String(e.stderr), '', 'lookup sh -n'); }
const l1 = c.parseCacheLookup(run(lookup, P));
eq(l1.state, 'miss', 'first lookup is a miss');
const fill = real(c.cacheFillCommand(q(pic), l1.key, ['jpegdec', 'decodebin ! videoconvert'], 640, 5e6, 64));
writeFileSync(join(dir, 'f.sh'), fill);
try { execFileSync('sh', ['-n', join(dir, 'f.sh')]); eq(true, true, 'fill sh -n'); } catch (e) { eq(String(e.stderr), '', 'fill sh -n'); }
const f1 = c.parseCacheFill(run(fill, P));
eq(f1.filled, 8, 'fill wrote the fake copy (8 bytes)');
eq(existsSync(join(cache, l1.key + '.jpg')) && !existsSync(join(cache, l1.key + '.jpg.tmp')), true, 'cache file in place, no temp file left');
eq(c.parseCacheLookup(run(lookup, P)), {state: 'hit', key: l1.key, data: 'RkFLRUpQRUc='}, 'second lookup is a hit and carries the file as base64');
writeFileSync(pic, 'y'.repeat(150));
eq(c.parseCacheLookup(run(lookup, P)).state, 'miss', 'a changed file is a miss again');
const nogst = c.parseCacheFill(run(fill, '/usr/bin:/bin'));
eq(nogst.noGst || nogst.filled > 0, true, 'no gst on PATH is reported (or the file was already there)');
// p54l: store a small JPEG without gst, in pieces
const b64 = Buffer.from('JPEGDATA'.repeat(50)).toString('base64');
const store = c.cacheStoreCommands('7-8-9', b64, 40, 64).map(real);
eq(store.length > 3, true, 'store writes in several pieces');
let sout = '';
for (const cmd of store) sout = run(cmd, P);
eq(c.parseCacheStore(sout).stored, 400, 'store: the file came back at full size');
eq(String(execFileSync('cat', [join(cache, '7-8-9.jpg')])), 'JPEGDATA'.repeat(50), 'store: content intact');
eq(existsSync(join(cache, '7-8-9.b64')) || existsSync(join(cache, '7-8-9.jpg.tmp')), false, 'store: no temp files left');
eq(c.cacheStoreCommands('x;rm', b64), [], 'store refuses a bad key');
eq(c.cacheStoreCommands('1-2-3', "a'b"), [], 'store refuses odd data');
// prune: three old files of 40 KB, cap 64 KB: the oldest go
for (let i = 1; i <= 3; i++) { const f = join(cache, `${i}-1-1.jpg`); writeFileSync(f, 'z'.repeat(40 * 1024)); utimesSync(f, 1000 * i, 1000 * i); }
const l2 = c.parseCacheLookup(run(lookup, P));
const fill2 = real(c.cacheFillCommand(q(pic), l2.key, ['jpegdec'], 640, 5e6, 64));
const f2 = c.parseCacheFill(run(fill2, P));
eq(f2.kb <= 64, true, `folder kept under the cap (${f2.kb} KB)`);
eq(existsSync(join(cache, l2.key + '.jpg')), true, 'the newest file survives the prune');
eq(existsSync(join(cache, '1-1-1.jpg')), false, 'the oldest file was deleted');
eq(c.CACHE_REMOVE_COMMAND.indexOf('.hearth-cache') > 0 && c.CACHE_REMOVE_COMMAND.indexOf('rm -rf') === 0, true, 'undo command removes the folder');
// p54n-a: Test 137 helpers (written, NOT run)
const diagRun = c.parseCacheDiag(run(real(c.cacheDiagCommand(q(pic))), P));
eq(diagRun.values.size, '150', 'diag: size');
eq(/^-/.test(diagRun.values.ls || ''), true, 'diag: ls line');
eq(diagRun.values.writable, 'yes', 'diag: folder writable');
eq(/^[0-9a-f]+$/.test(diagRun.values.time || '') && /^[0-9a-f]+$/.test(diagRun.values.path || ''), true, 'diag: hash values');
eq(c.parseCacheLookup('none size=[] time=[] path=[]'), {state: 'none', key: '', data: ''}, 'none with a reason still parses as none');
console.log(fail ? `${fail} FAILED` : 'all ok');
process.exit(fail ? 1 : 0);
