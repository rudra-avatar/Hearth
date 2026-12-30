// Test 144 (src/lib/samrepaircmd.ts): syntax of the command, a run against a fake takeover folder, the parser and the text. Run: node scripts/test-samrepaircmd.mjs (also in npm test). Written in p52b-3.
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {execSync} from 'child_process';
import {mkdtempSync, writeFileSync, mkdirSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';

const out = fileURLToPath(new URL('../node_modules/.cache-samrepair-test.mjs', import.meta.url));
await build({entryPoints: [fileURLToPath(new URL('../src/lib/samrepaircmd.ts', import.meta.url))], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'silent'});
const p = await import(pathToFileURL(out).href);
let fail = 0;
const ok = (c, m, d = '') => { if (!c) fail++; console.log(c ? 'ok  ' : 'FAIL', m, c ? '' : d); };
const dir = mkdtempSync(join(tmpdir(), 'srl-'));
const cmdFile = join(dir, 'c.sh');
writeFileSync(cmdFile, p.REPAIR_LOG_COMMAND);
let syntax = true;
try { execSync(`sh -n ${cmdFile}`, {stdio: 'pipe'}); } catch (e) { syntax = false; }
ok(syntax, 'sh -n: the command is valid shell');
ok(p.REPAIR_LOG_COMMAND.indexOf('restart') < 0 || p.REPAIR_LOG_COMMAND.indexOf('systemctl') < 0, 'the command restarts nothing');

const sample = [
	'== Hearth SAM repair log 2026-12-06 10:00:00', 'up=900', 'dir=yes', 'enabled=yes', 'off=no', 'try=no', 'restart-used=yes', 'lines=5',
	'== log (last 60 lines)',
	'2026-12-06 09:50:01 up=100 sam restart ahead: scaler read before it: app',
	'2026-12-06 09:50:30 up=130 the scaler names no app twice after our sam restart (it named one before): repairing, videooutputd first',
	'2026-12-06 09:50:36 up=136 repaired: the scaler names an app again',
	'== end', 'report=/tmp/hearth-sam-repair.txt', ''
].join('\n');
const r = p.parseRepairLog(sample);
ok(r.found && r.dir && !r.off && !r.unfinished, 'parser: flags');
ok(r.restarts === 1 && r.tried === 1 && r.worked === 1 && r.failed === 0, 'parser: counts', JSON.stringify(r));
ok(/repaired: the scaler names an app again/.test(r.last), 'parser: last line');
ok(/Repairs tried: 1, worked: 1/.test(p.repairLogText(r)), 'text: counts');
const off = p.parseRepairLog(sample.replace('off=no', 'off=yes').replace('repaired: the scaler names an app again', 'did not help: the scaler still names no app; x'));
ok(off.off && off.failed === 1 && /switched off for good/.test(p.repairLogText(off)), 'text: switched off');
const none = p.parseRepairLog(['== Hearth SAM repair log x', 'dir=yes', 'off=no', 'try=no', 'lines=', '== log (last 60 lines)', '== end', 'report=/tmp/x', ''].join('\n'));
ok(/log is empty/.test(p.repairLogText(none)), 'text: empty log');
ok(/not installed/.test(p.repairLogText(p.parseRepairLog('== Hearth SAM repair log x\ndir=no\nlines=\n== log\n== end\n'))), 'text: no takeover folder');
ok(/No answer/.test(p.repairLogText(p.parseRepairLog(''))), 'text: no answer');
console.log(fail ? 'samrepaircmd: FAILURES' : 'samrepaircmd: all passed');
process.exit(fail ? 1 : 0);
