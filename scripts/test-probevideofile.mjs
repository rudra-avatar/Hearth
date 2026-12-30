// Test 118 (src/lib/probevideofilecmd.ts + mediaErrorDetail in probevideocmd.ts): path check, shell syntax and a run of the info command with fake tools, parser, fps, texts.
// Run: node scripts/test-probevideofile.mjs (also in npm test). Written in p43, NOT run yet.
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {execSync} from 'child_process';
import {mkdtempSync, writeFileSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';

const bundle = async (file, name) => {
	const out = fileURLToPath(new URL(`../node_modules/.cache-${name}-test.mjs`, import.meta.url));
	await build({entryPoints: [fileURLToPath(new URL(`../src/lib/${file}`, import.meta.url))], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'silent'});
	return import(pathToFileURL(out).href);
};
const p = await bundle('probevideofilecmd.ts', 'probevideofile');
const c = await bundle('probevideocmd.ts', 'probevideocmd2');
let fail = 0;
const ok = (cond, m, d = '') => { if (!cond) fail++; console.log(cond ? 'ok  ' : 'FAIL', m, cond ? '' : d); };
ok(p.safeVideoPath('/media/developer/hearth-videos/a b.mp4') && !p.safeVideoPath('/x/../y.mp4') && !p.safeVideoPath("/x/a'b.mp4") && !p.safeVideoPath('rel.mp4') && !p.safeVideoPath('/x/a.txt') && !p.safeVideoPath('/x/a;rm.mp4'), 'safeVideoPath');
ok(c.mediaErrorDetail(4, 'DEMUXER_ERROR_COULD_NOT_OPEN: x') === 'file or format not supported [DEMUXER_ERROR_COULD_NOT_OPEN: x]' && c.mediaErrorDetail(3, '') === 'could not decode' && c.mediaErrorDetail(2, undefined) === 'network or file not readable', 'mediaErrorDetail');
const dir = mkdtempSync(join(tmpdir(), 'pvf-'));
const bin = join(dir, 'bin');
execSync(`mkdir -p ${bin}`);
const media = join(dir, 'my clip.mp4');
writeFileSync(media, 'x'.repeat(2048));
const cmd = p.infoCommand(media);
const sh = join(dir, 'info.sh');
writeFileSync(sh, cmd);
let s = true;
try { execSync(`sh -n ${sh}`, {stdio: 'pipe'}); } catch (e) { s = false; console.log(String(e.stderr || e).slice(0, 300)); }
ok(s, 'sh -n: the info command is valid shell');
writeFileSync(join(bin, 'gst-discoverer-1.0'), '#!/bin/sh\necho "Properties:"\necho "  Container: Quicktime"\necho "    video #1: H.264 (High Profile)"\necho "      Width: 1920"\necho "      Frame rate: 30000/1001"\n', {mode: 0o755});
let o = '';
try { o = execSync(`PATH=${bin}:/usr/bin:/bin sh ${sh}`, {stdio: 'pipe', timeout: 20000}).toString(); } catch (e) { o = 'ERR ' + e; }
const i = p.parseInfo(o);
ok(i.size === 2048 && i.tool === 'gst' && /H\.264/.test(i.info) && i.nominalFps === 29.97, 'fake gst: size, tool, codec line, nominal 29.97 fps', o);
const none = p.parseInfo('size=-\ntool=none\ninfo=\n');
ok(none.size === -1 && none.tool === 'none' && none.nominalFps === 0, 'no tool: parsed');
const r = {label: 'f', error: '', loadedMs: 300, playingMs: 900, width: 1920, height: 1080, ran: 4, loops: 0, frames: 120, dropped: 2, cpuBefore: 5, cpuDuring: 25, cpuAfter: 6};
ok(p.measuredFps(r) === 30 && p.measuredFps({...r, frames: -1}) === 0 && p.measuredFps({...r, ran: 0, frames: 100}) === 25, 'measuredFps');
const t = p.fileText('a.mp4', r, i);
ok(/a\.mp4 \(0\.0 MB\)/.test(t) && /30 fps measured \(file 29\.97\), dropped 2/.test(t) && /1920x1080/.test(t) && /processor \+20\.0 points/.test(t) && /Decoder reason: none/.test(t) && /H\.264/.test(t), 'text: plays', t);
const f = p.fileText('a.mp4', {...r, error: 'could not decode [PIPELINE_ERROR_DECODE]', playingMs: -1}, none);
ok(/FAILED a\.mp4/.test(f) && /decoder reason: could not decode \[PIPELINE_ERROR_DECODE\]/.test(f) && /no gst-discoverer-1\.0/.test(f), 'text: failure keeps the exact reason', f);
console.log(fail ? `${fail} FAILED` : 'all ok');
process.exit(fail ? 1 : 0);
