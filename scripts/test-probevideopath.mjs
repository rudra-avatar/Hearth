// Test 43 (src/lib/probevideopathcmd.ts; the guard, emulation and repair tests 139-142 were removed in p54): shell syntax, the commands run against a fake `bin` (luna-send, systemctl, pidof, killall, sleep FIRST on PATH), parsers, guards and texts.
// Run: node scripts/test-probevideopath.mjs (also in npm test). Written in p52a-2, NOT run by the agent unless the user commands it.
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {execSync} from 'child_process';
import {mkdtempSync, writeFileSync, readFileSync, mkdirSync, chmodSync, existsSync, rmSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';

const out = fileURLToPath(new URL('../node_modules/.cache-probevideopath-test.mjs', import.meta.url));
await build({entryPoints: [fileURLToPath(new URL('../src/lib/probevideopathcmd.ts', import.meta.url))], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'silent'});
const p = await import(pathToFileURL(out).href);
let fail = 0;
const ok = (c, m, d = '') => { if (!c) fail++; console.log(c ? 'ok  ' : 'FAIL', m, c ? '' : d); };
const dir = mkdtempSync(join(tmpdir(), 'pvp-'));
const bin = join(dir, 'bin'); mkdirSync(bin);
const st = join(dir, 'state'); mkdirSync(st);
const put = (name, body) => { writeFileSync(join(bin, name), '#!/bin/sh\n' + body); chmodSync(join(bin, name), 0o755); };
const ME = 'tld.my.customlauncher';
// fake luna-send: answers come from files in `st`
put('luna-send', `case "$3" in
*getForegroundAppInfo) echo '{"appId":"'$(cat ${st}/fg)'","returnValue":true}';;
*debugScalerStatus) cat ${st}/scaler 2>/dev/null;;
*getStatus) cat ${st}/status 2>/dev/null;;
*listLaunchPoints) echo '{"launchPoints":[ "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" ]}';;
*launch) echo launched >> ${st}/launches;;
esac`);
// fake systemctl: `kill sam` = a sam restart (new pid and start time; optionally the picture path is lost / the input is dropped)
put('systemctl', `case "$1" in
show) U=$2; echo "LoadState=loaded"; echo "ActiveState=active"; echo "SubState=running"
 case "$U" in sam.service) echo "MainPID=$(cat ${st}/sampid)"; echo "ActiveEnterTimestampMonotonic=$(cat ${st}/samsince)";; *) echo "MainPID=200"; echo "ActiveEnterTimestampMonotonic=45000000";; esac;;
kill) echo 4321 > ${st}/sampid; echo 99000000 > ${st}/samsince; echo killed >> ${st}/kills
 if [ -f ${st}/loseonkill ]; then cp ${st}/scaler.bad ${st}/scaler; fi
 if [ -f ${st}/dropclients ]; then cp ${st}/status.noclients ${st}/status; fi;;
restart) echo "$2" >> ${st}/restarts
 if [ "$2" = "$(cat ${st}/fixedby 2>/dev/null)" ]; then cp ${st}/scaler.good ${st}/scaler; fi;;
list-units) echo "sam.service loaded active running";;
list-dependencies) echo "  eim.service";;
is-failed) exit 1;;
esac`);
put('pidof', `if [ "$1" = sam ]; then cat ${st}/sampid; else echo 200; fi`);
put('killall', 'exit 0');
put('pkill', 'exit 0');
put('sleep', 'exit 0');
const sc = (vss, w = 3840) => `{"returnValue":true,"sub":{"source":{"w":0,"h":0},"apps":{"vssClientID":"none","vssClientAppID":"","vssForegroundAppID":"${vss}"}},"main":{"source":{"w":${w},"y":0,"h":${w ? 2160 : 0},"x":0},"apps":{"vssClientID":"none","vssClientAppID":"com.webos.app.hdmi1","vssForegroundAppID":"${vss}"}}}`;
const stat = (clients, connected = false) => `{"video":[{"sink":"MAIN","connected":${connected},"muted":false,"appId":"unknown"},{"sink":"SUB0","connected":false,"muted":true}],"clients":[${clients.map((c) => `{"activation":false,"appId":"${c}","sinkName":"MAIN"}`).join(',')}],"returnValue":true}`;
const HDMI = 'com.webos.app.hdmi1';
const set = (o = {}) => {
	const w = (n, v) => writeFileSync(join(st, n), v);
	w('fg', o.fg || ME); w('scaler', o.scaler ?? sc(ME)); w('status', o.status ?? stat(o.clients || [], !!o.connected));
	w('scaler.good', sc(ME)); w('scaler.bad', sc('none', 0)); w('status.noclients', stat([]));
	w('sampid', '100'); w('samsince', '7000000'); w('fixedby', o.fixedby || ''); w('restarts', ''); w('kills', ''); w('launches', '');
	for (const f of ['loseonkill', 'dropclients']) { try { rmSync(join(st, f)); } catch (e) { /* none */ } }
	if (o.loseonkill) w('loseonkill', '1');
	if (o.dropclients) w('dropclients', '1');
};
const run = (cmd) => {
	const f = join(dir, 'cmd.sh'); writeFileSync(f, cmd);
	try { execSync(`sh -n ${f}`, {stdio: 'pipe'}); } catch (e) { return 'SYNTAX ' + String(e.stderr || e).slice(0, 300); }
	try { return execSync(`PATH=${bin}:/usr/bin:/bin sh ${f}`, {stdio: 'pipe', timeout: 20000}).toString(); } catch (e) { return 'ERR ' + e; }
};
const waitFile = (f, mark) => { for (let i = 0; i < 60; i++) { if (existsSync(f) && readFileSync(f, 'utf8').indexOf(mark) >= 0) return true; execSync('sleep 0.2'); } return false; };

ok(!/^(SYNTAX|ERR)/.test(run(p.VIDEOPATH_READ_COMMAND)), 'sh -n: read command is valid shell');
// 138 on the user's real shape: Hearth in front, HDMI 1 open behind -> facts only, NO verdict
set({clients: [HDMI]});
let o = run(p.VIDEOPATH_READ_COMMAND);
let r = p.parseVideoPath(o);
ok(r.units[0].sinceS === 7 && r.units[1].sinceS === 45, 'start times read (sam 7 s, video services 45 s)', o.slice(0, 300));
ok(r.now.fg === ME && r.now.scaler.vss === ME && r.now.scaler.w === 3840 && r.now.main.connected === false && r.now.clients.join() === HDMI, 'snapshot: Hearth in front, scaler names Hearth, 3840 wide, MAIN not connected, client hdmi1', JSON.stringify(r.now).slice(0, 300));
ok(!/detached|looks like/i.test(p.videoPathText(r)) && /Facts only, no verdict/.test(p.videoPathText(r)) && /Video clients: com.webos.app.hdmi1/.test(p.videoPathText(r)), 'text: no verdict, lists the client', p.videoPathText(r));
ok(existsSync(p.VIDEOPATH_FILE) && /== Hearth video path read/.test(readFileSync(p.VIDEOPATH_FILE, 'utf8')), 'report file written');
ok(p.videoPathText(p.parseVideoPath('')) === 'No answer from the TV.', 'empty output: no answer');
console.log(fail ? `${fail} FAILED` : 'all ok');
process.exit(fail ? 1 : 0);
