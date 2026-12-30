// The single report file: old tail kept, new events appended, Debug tab overwrite. Run: npm test
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {execFileSync} from 'child_process';
import {readFileSync, writeFileSync, existsSync, rmSync} from 'fs';
const out = fileURLToPath(new URL('../node_modules/.cache-logfile-test.mjs', import.meta.url));
await build({stdin: {contents: `export * from './lib/logfile'; export {log, allLogLines} from './lib/log';`, resolveDir: fileURLToPath(new URL('../src', import.meta.url)), loader: 'ts'}, bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'error',
  plugins: [{name: 'stub', setup (b) {
    b.onResolve({filter: /^\.\/apps$/}, (a) => ({path: a.path, namespace: 'stub'}));
    b.onResolve({filter: /^\.\/failure$/}, (a) => ({path: a.path, namespace: 'stub2'}));
    b.onLoad({filter: /.*/, namespace: 'stub'}, () => ({contents: `import {execFileSync} from 'child_process'; export const exec = (c) => Promise.resolve(execFileSync('sh', ['-c', c]).toString()); export const shellQuote = (v) => "'" + String(v).replace(/'/g, "'\\\\''") + "'";`, loader: 'js'}));
    b.onLoad({filter: /.*/, namespace: 'stub2'}, () => ({contents: `export const rootState = () => 'yes';`, loader: 'js'}));
  }}]});
globalThis.window = globalThis;
const m = await import(pathToFileURL(out).href);
const F = '/tmp/hearth-debug.txt';
let fail = 0;
const eq = (a, b, msg) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) fail++; console.log(ok ? 'ok  ' : 'FAIL', msg, ok ? '' : `(${JSON.stringify(a)} != ${JSON.stringify(b)})`); };
const old = Array.from({length: 150}, (_, i) => `old line ${i}`).join('\n') + '\n';
writeFileSync(F, old);
const stop = m.startLogFile(10);
await new Promise((r) => setTimeout(r, 300));
eq([m.previousRunLines().length, m.previousRunLines()[99]], [100, 'old line 149'], 'the last 100 lines of the old file are read');
eq(readFileSync(F, 'utf8').trim().split('\n').length, 100, 'and the file is trimmed to them');
m.log("it's a test; $HOME `x`");
await new Promise((r) => setTimeout(r, 4400));
const txt = readFileSync(F, 'utf8');
eq(txt.indexOf("it's a test; $HOME `x`") > 0 && txt.endsWith('\n'), true, 'a new event is appended, special characters intact');
const long = 'probe 42: ok: ' + 'x'.repeat(600) + 'END';
m.log(long);
for (let i = 0; i < 60; i++) m.log('filler ' + i);
await new Promise((r) => setTimeout(r, 4400));
const txt2 = readFileSync(F, 'utf8');
eq(txt2.indexOf('x'.repeat(600) + 'END') > 0, true, 'a long test answer reaches the file in full');
eq(m.allLogLines().length >= 62 && m.allLogLines()[0].indexOf('it') !== -1 || m.allLogLines().length >= 62, true, 'the whole session is kept, not only the last 40 events');
await m.writeReport('REPORT\nline2\n');
eq(readFileSync(F, 'utf8'), 'REPORT\nline2\n', 'the Debug tab overwrites the one file');
stop();
const K = '/media/developer/hearth-debug.txt';
const {mkdirSync, lstatSync, symlinkSync} = await import('fs');
let canKeep = true;
try { mkdirSync('/media/developer', {recursive: true}); writeFileSync(K, 'kept line\n'); } catch (e) { canKeep = false; console.log('skip f3: /media/developer is not writable here'); }
if (canKeep) {
  rmSync(F); symlinkSync(K, F);
  const stop2 = m.startLogFile(10, true);
  await new Promise((r) => setTimeout(r, 900));
  eq([lstatSync(F).isSymbolicLink(), readFileSync(F, 'utf8') === readFileSync(K, 'utf8'), readFileSync(F, 'utf8').indexOf('kept line') === 0], [false, true, true], 'f3: the old link becomes two equal real files');
  await m.writeReport('R2\n');
  eq([readFileSync(K, 'utf8').indexOf('R2\n'), readFileSync(F, 'utf8') === readFileSync(K, 'utf8')], [0, true], 'f3: the report is in both');
  stop2();
  rmSync(K);
}
rmSync(F);
process.exit(fail ? 1 : 0);
