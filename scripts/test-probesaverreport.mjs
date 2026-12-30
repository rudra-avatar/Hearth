// Test 99 (src/lib/probesaverreportcmd.ts): syntax of the command, a run on a machine without the saver (must print shown=none and write the report), the parser and the text.
// Run: node scripts/test-probesaverreport.mjs (also in npm test). Written in p13, NOT run yet.
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {execSync} from 'child_process';
import {mkdtempSync, writeFileSync, readFileSync, existsSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';

const out = fileURLToPath(new URL('../node_modules/.cache-probesaverreport-test.mjs', import.meta.url));
await build({entryPoints: [fileURLToPath(new URL('../src/lib/probesaverreportcmd.ts', import.meta.url))], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'silent'});
const p = await import(pathToFileURL(out).href);
let fail = 0;
const ok = (c, m, d = '') => { if (!c) fail++; console.log(c ? 'ok  ' : 'FAIL', m, c ? '' : d); };
const dir = mkdtempSync(join(tmpdir(), 'psr-'));
const file = join(dir, 'report.sh');
writeFileSync(file, p.REPORT_COMMAND);
let syntax = true;
try { execSync(`sh -n ${file}`, {stdio: 'pipe'}); } catch (e) { syntax = false; console.log(String(e.stderr || e).slice(0, 400)); }
ok(syntax, 'sh -n: the command is valid shell');
let o = '';
try { o = execSync(`sh ${file}`, {stdio: 'pipe', timeout: 20000}).toString(); } catch (e) { o = 'ERR ' + e; }
const r = p.parseSaverReport(o);
ok(r.shown === 'none' && r.file === p.SAVER_REPORT_FILE, 'no saver here: shown=none and the report file named', o.slice(0, 300));
ok(existsSync(p.SAVER_REPORT_FILE) && /saver is not installed/.test(readFileSync(p.SAVER_REPORT_FILE, 'utf8')), 'the report file says the saver is not installed');
ok(/not installed/.test(p.saverReportText(r)), 'text: not installed');
const sample = 'report=/tmp/hearth-saver-report.txt\nshown=shown\nmounted=1\nstock=qml\npower= [Screen Saver] [Screen Saver]\nfront=com.webos.app.screensaver\nprocs=2\nours=3\nerrors=0\n';
const s = p.parseSaverReport(sample);
ok(s.shown === 'shown' && s.mounted === 1 && s.stock === 'qml' && s.front === 'com.webos.app.screensaver' && s.procs === 2 && s.ours === 3 && s.errors === 0, 'parser reads every key');
ok(/mounted over it: yes/.test(p.saverReportText(s)) && /QML in the journal: 3/.test(p.saverReportText(s)), 'text of a normal run');
ok(/mounted over it: NO/.test(p.saverReportText({...s, mounted: 0})), 'text: not mounted');
ok(/No answer/.test(p.saverReportText(p.parseSaverReport(''))), 'no output: no answer');
console.log(fail ? `${fail} FAILED` : 'all ok');
process.exit(fail ? 1 : 0);
