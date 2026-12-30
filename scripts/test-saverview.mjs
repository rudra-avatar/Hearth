// Test 122 (src/lib/saverviewcmd.ts, p47): syntax of the command, a run on this machine (reads only; must print view=<file> and write it), the parser and the text.
// Run: node scripts/test-saverview.mjs (also in npm test). Written in p47, NOT run yet.
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const out = fileURLToPath(new URL('../node_modules/.cache-saverview-test.mjs', import.meta.url));
await build({entryPoints: [fileURLToPath(new URL('../src/lib/saverviewcmd.ts', import.meta.url))], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'silent'});
const p = await import(pathToFileURL(out).href);
let fail = 0;
const ok = (c, m, d = '') => { if (!c) fail++; console.log(c ? 'ok  ' : 'FAIL', m, c ? '' : d); };
const dir = mkdtempSync(join(tmpdir(), 'sv-'));
writeFileSync(join(dir, 'cmd.sh'), p.SAVER_VIEW_COMMAND);
try { execFileSync('sh', ['-n', join(dir, 'cmd.sh')], {stdio: 'pipe'}); ok(true, 'sh -n'); } catch (e) { ok(false, 'sh -n', String(e.stderr)); }
const res = String(execFileSync('sh', [join(dir, 'cmd.sh')], {env: {PATH: '/usr/bin:/bin'}}));
const v = p.parseSaverView(res);
ok(v.file === p.SAVER_VIEW_FILE && existsSync(p.SAVER_VIEW_FILE), 'run: view= line and the file written', res.slice(0, 200));
ok(/== processes whose command/.test(readFileSync(p.SAVER_VIEW_FILE, 'utf8')), 'file has the process section');
ok(!/hearth-saver-view\.sum/.test(res), 'summary temp file is not listed as a process');
const sample = 'view=/tmp/x.txt\nqml /a/Main.qml covered=1\npid=12 ns=other sees_mounts=0 cmd=/usr/bin/qml main.qml\nnoise\npid=13 ns=same sees_mounts=2 cmd=x';
const s = p.parseSaverView(sample);
ok(s.file === '/tmp/x.txt' && s.lines.length === 3, 'parser keeps qml and pid lines', JSON.stringify(s));
ok(/1 saver process\(es\) run in ANOTHER mount namespace/.test(p.saverViewText(s)), 'text names another namespace');
ok(/No saver process in another mount namespace/.test(p.saverViewText({file: '/t', lines: ['pid=1 ns=same sees_mounts=1 cmd=q']})), 'text: same namespace');
ok(/No answer/.test(p.saverViewText(p.parseSaverView(''))), 'text: no answer');
try { rmSync(p.SAVER_VIEW_FILE); } catch (e) { /* none */ }
process.exit(fail ? 1 : 0);
