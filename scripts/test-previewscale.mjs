// p38b: picker preview small-copy helpers (src/lib/previewscale.ts). Written in p38b, NOT run yet (uses a fake gst-launch-1.0).
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, writeFileSync, chmodSync, mkdirSync, readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const out = fileURLToPath(new URL('../node_modules/.cache-previewscale-test.mjs', import.meta.url));
await build({entryPoints: [fileURLToPath(new URL('../src/lib/previewscale.ts', import.meta.url))], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'silent'});
const c = await import(pathToFileURL(out).href);
let fail = 0;
const eq = (a, e, m) => { const ok = JSON.stringify(a) === JSON.stringify(e); if (!ok) fail++; console.log(ok ? 'ok  ' : 'FAIL', m, ok ? '' : `(${JSON.stringify(a)} != ${JSON.stringify(e)})`); };
eq([c.decoderFor('/a/b.JPG'), c.decoderFor('x.jpeg'), c.decoderFor('x.png'), c.decoderFor('x.webp'), c.decoderFor('x')], ['jpegdec', 'jpegdec', 'pngdec ! videoconvert', null, null], 'decoders');
eq(c.previewScaleCommand('/a/x.webp', "'/a/x.webp'", 5e6), '', 'unhandled type gives no command');
eq(c.parsePreviewScale('size=1234\nok\nQUJD'), {size: 1234, base64: 'QUJD'}, 'parse ok');
eq(c.parsePreviewScale('size=99\n'), {size: 99, base64: ''}, 'parse no copy');
eq(c.parsePreviewScale('size=99\nok\n<script>'), {size: 99, base64: ''}, 'parse bad data');
eq(c.parsePreviewScale('garbage'), {size: 0, base64: ''}, 'parse garbage');
// the command run with a fake gst (writes FAKEJPEG into the target file), with no gst, and with a file over the limit
const dir = mkdtempSync(join(tmpdir(), 'pscale-'));
const bin = join(dir, 'bin'); mkdirSync(bin);
const pic = join(dir, "it's a pic.jpg"); writeFileSync(pic, 'x'.repeat(100));
const q = (v) => "'" + v.replace(/'/g, "'\\''") + "'";
const cmd = c.previewScaleCommand(pic, q(pic), 5000);
writeFileSync(join(dir, 'cmd.sh'), cmd);
try { execFileSync('sh', ['-n', join(dir, 'cmd.sh')], {stdio: 'pipe'}); eq(true, true, 'sh -n'); } catch (e) { eq(String(e.stderr), '', 'sh -n'); }
const fake = join(bin, 'gst-launch-1.0');
writeFileSync(fake, '#!/bin/sh\nfor a in "$@"; do case "$a" in location=/tmp/hearth-prev-*|location=/tmp/hearth-frame-*) printf FAKEJPEG > "${a#location=}";; esac; done\necho "$@" > ' + join(dir, 'args.txt') + '\n');
chmodSync(fake, 0o755);
const run = (script, path) => String(execFileSync('sh', ['-c', script], {env: {PATH: path, HOME: dir}}));
const r1 = c.parsePreviewScale(run(cmd, bin + ':/usr/bin:/bin'));
eq([r1.size, Buffer.from(r1.base64, 'base64').toString()], [100, 'FAKEJPEG'], 'fake gst: small copy returned');
const args = readFileSync(join(dir, 'args.txt'), 'utf8');
eq([/jpegdec/.test(args), /width=640/.test(args), /jpegenc/.test(args)], [true, true, true], 'pipeline words');
eq(c.parsePreviewScale(run(cmd, '/usr/bin:/bin')), {size: 100, base64: ''}, 'no gst: size only');
const big = c.previewScaleCommand(pic, q(pic), 50);
eq(c.parsePreviewScale(run(big, bin + ':/usr/bin:/bin')), {size: 100, base64: ''}, 'over the limit: size only, gst not run');
// p42: one still frame of a video (fake gst writes FAKEJPEG)
const vcmd = c.videoFrameCommand(q(pic));
writeFileSync(join(dir, 'vcmd.sh'), vcmd);
try { execFileSync('sh', ['-n', join(dir, 'vcmd.sh')], {stdio: 'pipe'}); eq(true, true, 'video frame: sh -n'); } catch (e) { eq(String(e.stderr), '', 'video frame: sh -n'); }
const v1 = c.parsePreviewScale(run(vcmd, bin + ':/usr/bin:/bin'));
eq([v1.size, Buffer.from(v1.base64, 'base64').toString()], [100, 'FAKEJPEG'], 'video frame: fake gst gives the frame');
eq(/decodebin/.test(readFileSync(join(dir, 'args.txt'), 'utf8')) && /snapshot=true/.test(readFileSync(join(dir, 'args.txt'), 'utf8')), true, 'video frame: decodebin and snapshot');
eq(c.parsePreviewScale(run(vcmd, '/usr/bin:/bin')), {size: 100, base64: ''}, 'video frame: no gst, no frame');
// p46: why gst gave nothing (exit code, first stderr words, no gst at all)
eq(c.parsePreviewNote(run(cmd, '/usr/bin:/bin')), {rc: -1, err: '', noGst: true}, 'note: no gst');
const bad = join(dir, 'bin2'); mkdirSync(bad);
writeFileSync(join(bad, 'gst-launch-1.0'), '#!/bin/sh\necho "ERROR: no element jpegenc" >&2\nexit 1\n'); chmodSync(join(bad, 'gst-launch-1.0'), 0o755);
const badOut = run(cmd, bad + ':/usr/bin:/bin');
eq([c.parsePreviewScale(badOut), c.parsePreviewNote(badOut)], [{size: 100, base64: ''}, {rc: 1, err: 'ERROR: no element jpegenc', noGst: false}], 'note: gst fails with its words');
eq(c.parsePreviewNote(run(vcmd, bad + ':/usr/bin:/bin')).rc, 1, 'note: video frame failure also reports the exit code');
process.exit(fail ? 1 : 0);
