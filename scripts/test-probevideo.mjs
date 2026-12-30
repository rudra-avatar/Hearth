// Tests 88-93 (src/lib/probevideocmd.ts): CPU command (sh -n and a fake /proc/stat run is not possible, so syntax and parser), file name
// parser, summaries. Run: node scripts/test-probevideo.mjs (also in npm test). Written in p8, NOT run yet.
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {execSync} from 'child_process';
import {mkdtempSync, writeFileSync, rmSync, existsSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';

const out = fileURLToPath(new URL('../node_modules/.cache-probevideocmd-test.mjs', import.meta.url));
await build({entryPoints: [fileURLToPath(new URL('../src/lib/probevideocmd.ts', import.meta.url))], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'silent'});
const v = await import(pathToFileURL(out).href);
let fail = 0;
const eq = (a, e, m) => { const ok = JSON.stringify(a) === JSON.stringify(e); if (!ok) fail++; console.log(ok ? 'ok  ' : 'FAIL', m, ok ? '' : `(${JSON.stringify(a)} != ${JSON.stringify(e)})`); };
const has = (t, re, m) => { const ok = re.test(t); if (!ok) fail++; console.log(ok ? 'ok  ' : 'FAIL', m, ok ? '' : `(${String(t).slice(0, 300)})`); };

const syntax = (name, text) => {
	const dir = mkdtempSync(join(tmpdir(), 'pv-'));
	writeFileSync(join(dir, 's.sh'), text);
	let ok = true;
	try { execSync(`sh -n ${join(dir, 's.sh')}`, {stdio: 'pipe'}); } catch (e) { ok = false; console.log(String(e.stderr || e).slice(0, 300)); }
	if (!ok) fail++;
	console.log(ok ? 'ok  ' : 'FAIL', 'sh -n', name);
	rmSync(dir, {recursive: true, force: true});
};
syntax('CPU 3', v.cpuCommand(3));
syntax('FIRST_FILE', v.FIRST_FILE_COMMAND);
// the CPU command runs for real on this machine (Linux /proc/stat) and prints a number
if (existsSync('/proc/stat')) {
	const o = execSync(v.cpuCommand(1), {shell: '/bin/bash'}).toString();
	has(o, /^cpu=\d+\n?$/, 'cpu command prints cpu=<tenths>');
	const p = v.parseCpu(o);
	eq(p >= 0 && p <= 100, true, 'cpu parsed in 0-100');
}
eq(v.parseCpu('cpu=123'), 12.3, 'parseCpu tenths');
eq(v.parseCpu('cpu=-'), -1, 'parseCpu none');
eq(v.parseCpu(''), -1, 'parseCpu empty');

eq(v.parseFirstFile('loop one.mp4\nother.mp4\n'), 'loop one.mp4', 'first file');
eq(v.parseFirstFile(''), '', 'no file');
eq(v.parseFirstFile("a';rm -rf x.mp4"), '', 'quote refused');
eq(v.parseFirstFile('..'), '', 'dots refused');

eq(v.mediaErrorText(4), 'file or format not supported', 'media error 4');

has(v.capsText({hd: 'probably', uhd: '', webm: 'maybe'}, 'true', '1920x1080'), /UHD = true/, 'caps text');

rmSync(out, {force: true});
console.log(fail ? `${fail} FAILED` : 'all ok');
process.exit(fail ? 1 : 0);
