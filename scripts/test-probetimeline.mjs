// Tests 100-106 (p14, 2.2.1): parsers and `sh -n` of the boot timeline commands (src/lib/probetimelinecmd.ts). Written in p14, NOT run yet.
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {execSync} from 'child_process';
import {mkdtempSync, writeFileSync, rmSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';

const out = fileURLToPath(new URL('../node_modules/.cache-probetimelinecmd-test.mjs', import.meta.url));
await build({entryPoints: [fileURLToPath(new URL('../src/lib/probetimelinecmd.ts', import.meta.url))], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'silent'});
const b = await import(pathToFileURL(out).href);
let fail = 0;
const eq = (a, e, m) => { const ok = JSON.stringify(a) === JSON.stringify(e); if (!ok) fail++; console.log(ok ? 'ok  ' : 'FAIL', m, ok ? '' : `(${JSON.stringify(a)} != ${JSON.stringify(e)})`); };
const syntax = (name, text) => {
	const dir = mkdtempSync(join(tmpdir(), 'tl-'));
	writeFileSync(join(dir, 's.sh'), text);
	let ok = true;
	try { execSync(`sh -n ${join(dir, 's.sh')}`, {stdio: 'pipe'}); } catch (e) { ok = false; console.log(String(e.stderr || e).slice(0, 300)); }
	if (!ok) fail++;
	console.log(ok ? 'ok  ' : 'FAIL', 'sh -n', name);
	rmSync(dir, {recursive: true, force: true});
};
syntax('logger script', b.TL_SCRIPT_TEXT);
syntax('link text', b.TL_LINK_TEXT);
['TL_RUN_COMMAND', 'TL_ARM_COMMAND', 'TL_DISARM_COMMAND', 'TL_READ_COMMAND', 'EARLY_RUNS_READ', 'EARLY_RUNS_CLEAR'].forEach((k) => syntax(k, b[k]));
syntax('early run line', b.earlyRunCommand('activity', 31, '{"earlyProbe":1}; rm -rf /'));
eq(/rm -rf \//.test(b.earlyRunCommand('x', 1, 'a; rm -rf /')) && /;/.test(b.earlyRunCommand('x', 1, 'a; b').split('params=')[1].split('"')[0]), false, 'params are cleaned (no ; in the written text)');

const log = ['start up=44 date=2026-11-14 10:00:00', 'up=45 cpu=- top=900:12:foo,500:7:bar baz,100:3:q', 'up=65 cpu=40 top=1100:12:foo,520:7:bar baz,100:3:q', 'up=85 cpu=10 top=1150:12:foo,530:7:bar baz,100:3:q', 'end up=90'];
const p = b.parseTlLines(log);
eq([p.startUp, p.samples.length, p.samples[0].cpu, p.samples[0].top[1].name], [44, 3, -1, 'bar baz'], 'parse the log (names with spaces, first cpu unknown)');
const text = b.summarizeTimeline(p.samples, p.startUp);
eq([/average 25%/.test(text), /highest 40% at up=65s/.test(text), /foo 900/.test(text), /foo \+250/.test(text)], [true, true, true, true], 'summary: average, peak, ticks before, ticks gained');
const read = b.parseTlRead(`@@armed\nyes\n@@running\nno\n@@log\n${log.join('\n')}\n@@prev\n@@scripts\nlauncher-homehook.log: up=47 x\n`);
eq([read.armed, read.running, read.log.length, read.prev.length, read.scripts.length], [true, false, 3, 0, 1], 'parse the read output');
const runs = b.parseEarlyRuns('date=2026-11-14_10:00:00 route=activity start=31 params=x\ndate=2026-11-14_11:00:00 route=normal start=46 params=\nbad line\ndate=2026-11-14_12:00:00 route=activity start=30 params=x\n');
eq(b.summarizeEarlyRuns(runs), 'activity: 2 boot(s), page start up=31s, 30s. normal: 1 boot(s), page start up=46s.', 'early runs grouped by route');
eq(b.summarizeEarlyRuns([]), 'No boot noted yet.', 'no runs');
process.exit(fail ? 1 : 0);
