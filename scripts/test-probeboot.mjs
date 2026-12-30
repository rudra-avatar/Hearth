// Tests 26-28 (src/lib/probebootcmd.ts, early start): parsers, `sh -n` on every command, and the activity list/cancel on a fake TV (fake luna-send).
// Run: node scripts/test-probeboot.mjs (also in npm test). Edited in p54 (native Home, preload, reboot and guard parts removed), NOT run since.
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {execSync} from 'child_process';
import {mkdtempSync, mkdirSync, writeFileSync, chmodSync, readFileSync, rmSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';

const bundle = async (name) => {
	const out = fileURLToPath(new URL(`../node_modules/.cache-${name}-test.mjs`, import.meta.url));
	await build({entryPoints: [fileURLToPath(new URL(`../src/lib/${name}.ts`, import.meta.url))], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'silent'});
	return import(pathToFileURL(out).href);
};
const b = await bundle('probebootcmd');
let fail = 0;
const eq = (a, e, m) => { const ok = JSON.stringify(a) === JSON.stringify(e); if (!ok) fail++; console.log(ok ? 'ok  ' : 'FAIL', m, ok ? '' : `(${JSON.stringify(a)} != ${JSON.stringify(e)})`); };
const has = (t, re, m) => { const ok = re.test(t); if (!ok) fail++; console.log(ok ? 'ok  ' : 'FAIL', m, ok ? '' : `(${String(t).slice(0, 300)})`); };

// syntax of every command and script text
const syntax = (name, text) => {
	const dir = mkdtempSync(join(tmpdir(), 'pb-'));
	writeFileSync(join(dir, 's.sh'), text);
	let ok = true;
	try { execSync(`sh -n ${join(dir, 's.sh')}`, {stdio: 'pipe'}); } catch (e) { ok = false; console.log(String(e.stderr || e).slice(0, 300)); }
	if (!ok) fail++;
	console.log(ok ? 'ok  ' : 'FAIL', 'sh -n', name);
	rmSync(dir, {recursive: true, force: true});
};
const cmds = {ARM: b.ARM_COMMAND, CANCEL: b.CANCEL_COMMAND, CANCEL_QUIET: b.CANCEL_QUIET, EARLY_READ: b.EARLY_READ_COMMAND};
Object.keys(cmds).forEach((k) => syntax(k, cmds[k]));

// the activity json is valid
eq(JSON.parse(b.ACTIVITY_JSON).activity.callback.params.id, 'tld.my.customlauncher', 'activity opens Hearth');
eq(JSON.parse(b.ACTIVITY_JSON).activity.callback.params.params.earlyProbe, 1, 'activity carries earlyProbe');

// parsers
eq(b.pageStartUptime(60, 15000), 45, 'page start uptime');
eq(b.pageStartUptime(-1, 15000), -1, 'page start unknown');
const early = b.parseEarlyRead('@@ids\n12\n13\n@@up\n88.4\n@@helper\n12:00:01 up=45s watcher: start\n@@keep\n');
eq([early.ids, early.uptime, early.helper, early.keep], [['12', '13'], 88.4, '12:00:01 up=45s watcher: start', ''], 'early read');
eq(b.parseKeyed('set={"returnValue":true}\nlaunch=x\n', 'set'), '{"returnValue":true}', 'keyed');

// fake TV: activity list, create, cancel; the preload logger
const dir = mkdtempSync(join(tmpdir(), 'pbtv-'));
mkdirSync(join(dir, 'bin'));
const calls = join(dir, 'calls.txt');
writeFileSync(join(dir, 'bin', 'luna-send'), `#!/bin/sh
echo "$@" >> '${calls}'
case "$*" in
*activitymanager/list*) cat '${dir}/list.json' ;;
*activitymanager/create*) echo '{"activityId":77,"returnValue":true}' ;;
*activitymanager/cancel*) echo '{"returnValue":true}' ;;
*applicationManager/running*) echo '{"running":[{"id":"com.webos.app.home","processid":"4321","instanceId":"a"},{"processid":"55","id":"x.y"}],"returnValue":true}' ;;
*getPreloadPolicy*) echo '{"policy":[{"isEnabled":true},{"isEnabled":false},{"isEnabled":true}],"returnValue":true}' ;;
*) echo '{"returnValue":true}' ;;
esac
`);
chmodSync(join(dir, 'bin', 'luna-send'), 0o755);
const own = `{"activities":[{"activityId":5,"name":"other.app.x","state":"running"},{"activityId":12,"name":"${b.ACT_NAME}","state":"running"}],"returnValue":true}`;
writeFileSync(join(dir, 'list.json'), own);
const tv = (t) => t.split(b.PB_DIR).join(join(dir, 'pb'));
const run = (t) => execSync(`PATH=${join(dir, 'bin')}:$PATH sh -c '${tv(t).replace(/'/g, `'\\''`)}'`, {encoding: 'utf8', timeout: 20000});
mkdirSync(join(dir, 'pb'));
has(run(b.ARM_COMMAND), /already=12/, 'arm finds our activity by name');
writeFileSync(join(dir, 'list.json'), '{"activities":[{"activityId":5,"name":"other.app.x"}],"returnValue":true}');
has(run(b.ARM_COMMAND), /armed=77/, 'arm creates when none');
has(readFileSync(join(dir, 'pb', 'activity.id'), 'utf8'), /77/, 'id kept in a file');
writeFileSync(join(dir, 'list.json'), own);
has(run(b.CANCEL_COMMAND), /cancelled=1/, 'cancel by id');
has(readFileSync(calls, 'utf8'), /cancel \{"activityId":12\}/, 'cancel call carries the id');
has(readFileSync(calls, 'utf8'), /"name"|probeboot/, 'create call carries the name');
rmSync(dir, {recursive: true, force: true});
console.log(fail ? `${fail} FAILED` : 'all ok');
process.exit(fail ? 1 : 0);
