// Test 143 (src/lib/probesaverfullcmd.ts): syntax of the command, a run on a fake TV (fake luna-send, ls-monitor, sleep first on PATH), the report file,
// the parser and the text. Run: node scripts/test-probesaverfull.mjs (also in npm test). Written in p52c-2.
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {execSync} from 'child_process';
import {mkdtempSync, writeFileSync, readFileSync, existsSync, chmodSync, mkdirSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';

const out = fileURLToPath(new URL('../node_modules/.cache-probesaverfull-test.mjs', import.meta.url));
await build({entryPoints: [fileURLToPath(new URL('../src/lib/probesaverfullcmd.ts', import.meta.url))], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'silent'});
const p = await import(pathToFileURL(out).href);
let fail = 0;
const ok = (c, m, d = '') => { if (!c) fail++; console.log(c ? 'ok  ' : 'FAIL', m, c ? '' : d); };
const dir = mkdtempSync(join(tmpdir(), 'psf-'));
const bin = join(dir, 'bin'); mkdirSync(bin);
const file = join(dir, 'full.sh');
writeFileSync(file, p.FULL_COMMAND);
let syntax = true;
try { execSync(`sh -n ${file}`, {stdio: 'pipe'}); } catch (e) { syntax = false; console.log(String(e.stderr || e).slice(0, 400)); }
ok(syntax, 'sh -n: the command is valid shell');
const put = (name, body) => { writeFileSync(join(bin, name), '#!/bin/sh\n' + body + '\n'); chmodSync(join(bin, name), 0o755); };
const log = join(dir, 'calls.log');
const saver = join(dir, 'saver');
put('sleep', 'exit 0');
put('luna-send', `echo "$*" >> ${log}
case "$*" in
  *getPowerState*) if [ -f ${saver} ]; then echo '{"state": "Screen Saver", "returnValue": true}'; else echo '{"state": "Active", "returnValue": true}'; fi ;;
  *turnOnScreenSaver*) : > ${saver}; echo '{"returnValue": true}' ;;
  *turnOnScreen\\ *|*turnOnScreen) rm -f ${saver}; echo '{"returnValue": true}' ;;
  *registerScreenSaverRequest*) echo '{"returnValue": true, "subscribed": true}'; echo '{"clientName": "tvpower", "timestamp": "1234567"}' ;;
  *responseScreenSaverRequest*) echo '{"returnValue": true}' ;;
  *getForegroundAppInfo*) echo '{"returnValue": true, "appId": "youtube.leanback.v4"}' ;;
  *videooutput/getStatus*) echo '{"video": [{"connected": true, "sink": "MAIN"}], "returnValue": true}' ;;
esac`);
put('ls-monitor', 'echo "call luna://com.webos.service.tvpower/power/turnOnScreenSaver from hearth"; echo "timestamp 1234567 screenmanager"');
put('dmesg', 'echo "[  216.803] send EOS"; echo "[  217.229] PAUSED_TO_PLAYING"');
let o = '';
try { o = execSync(`sh ${file}`, {stdio: 'pipe', timeout: 30000, env: {...process.env, PATH: `${bin}:${process.env.PATH}`}}).toString(); } catch (e) { o = 'ERR ' + e; }
const r = p.parseSaverFull(o);
ok(r.file === p.FULL_FILE, 'the report file is named', o.slice(0, 300));
ok(existsSync(p.FULL_FILE), 'the report file exists');
const rep = existsSync(p.FULL_FILE) ? readFileSync(p.FULL_FILE, 'utf8') : '';
ok(r.installed === 'no' && /turnOnScreenSaver/.test(readFileSync(log, 'utf8')), 'no Hearth saver here: the TV\'s own start call is used');
ok(r.latency !== 'none' && /^[0-9.]+$/.test(r.latency), 'start latency is a number', r.latency);
ok(/\[Screen Saver\]/.test(r.hold) && r.front === 'youtube.leanback.v4', 'hold samples and the app in front', JSON.stringify(r));
ok(r.video === 1, 'the video sink read connected');
ok(r.timestamp === '"1234567"', 'the request timestamp is taken with its quotes', r.timestamp);
ok(/responseScreenSaverRequest.*"timestamp":"1234567"/.test(readFileSync(log, 'utf8')) && /"ack":false/.test(readFileSync(log, 'utf8')), 'the answer ack:false carries the timestamp');
ok(r.answer.indexOf('returnValue') >= 0, 'the answer reply is kept', r.answer);
ok(r.after.trim() === 'Screen Saver' || r.after.trim() === 'Active', 'power after the probe is read', r.after);
ok(/== C: ls-monitor/.test(rep) && /turnOnScreenSaver from hearth/.test(rep), 'ls-monitor lines are in the file');
ok(/send EOS/.test(rep) && /PAUSED_TO_PLAYING/.test(rep), 'kernel loop lines are in the file');
ok(/end saver:/.test(rep) && !existsSync(saver), 'the saver was ended (turnOnScreen) at the end');
ok(/up [0-9.]+ power/.test(rep), 'uptime stamps are in the file');
ok(!/MemFree|MemAvailable|VmRSS/.test(p.FULL_COMMAND), 'no memory figures are read');
const t = p.saverFullText(r);
ok(/Report saved on the TV/.test(t) && /Facts only/.test(t) && /the TV's own/.test(t), 'text of a run without the Hearth saver', t);
ok(/Hearth's own/.test(p.saverFullText({...r, installed: 'yes', mounted: 1})), 'text: Hearth saver');
ok(/No answer/.test(p.saverFullText(p.parseSaverFull(''))), 'no output: no answer');
console.log(fail ? `${fail} FAILED` : 'all ok');
process.exit(fail ? 1 : 0);
