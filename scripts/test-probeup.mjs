// Tests 94-96 (src/lib/probeupcmd.ts): syntax of every script, parsers, and a real run of both listeners on 127.0.0.1 (node and python3,
// when present): page GET, wrong token, non-JPEG refused, JPEG saved, second upload refused. Run: node scripts/test-probeup.mjs (also in
// npm test). Written in p9, NOT run yet.
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {execSync, spawn} from 'child_process';
import {mkdtempSync, writeFileSync, rmSync, readFileSync, readdirSync, existsSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';

const out = fileURLToPath(new URL('../node_modules/.cache-probeupcmd-test.mjs', import.meta.url));
await build({entryPoints: [fileURLToPath(new URL('../src/lib/probeupcmd.ts', import.meta.url))], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'silent'});
const u = await import(pathToFileURL(out).href);
let fail = 0;
const eq = (a, e, m) => { const ok = JSON.stringify(a) === JSON.stringify(e); if (!ok) fail++; console.log(ok ? 'ok  ' : 'FAIL', m, ok ? '' : `(${JSON.stringify(a)} != ${JSON.stringify(e)})`); };
const has = (t, re, m) => { const ok = re.test(t); if (!ok) fail++; console.log(ok ? 'ok  ' : 'FAIL', m, ok ? '' : `(${String(t).slice(0, 300)})`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dir = mkdtempSync(join(tmpdir(), 'pu-'));
const save = (name, text) => { const p = join(dir, name); writeFileSync(p, text); return p; };

const sh = (name, text) => {
	let ok = true;
	try { execSync(`sh -n ${save(name, text)}`, {stdio: 'pipe'}); } catch (e) { ok = false; console.log(String(e.stderr || e).slice(0, 300)); }
	if (!ok) fail++;
	console.log(ok ? 'ok  ' : 'FAIL', 'sh -n', name);
};
sh('tools.sh', u.TOOLS_COMMAND); sh('start.sh', u.START_COMMAND); sh('read.sh', u.READ_COMMAND); sh('up.sh', u.UP_SCRIPT_TEXT);
eq(/[^\x00-\x7f]/.test(u.NODE_SCRIPT_TEXT + u.PY_SCRIPT_TEXT + u.UP_SCRIPT_TEXT), false, 'scripts are ASCII (btoa)');

const has2 = (cmd) => { try { execSync(`command -v ${cmd}`, {stdio: 'pipe', shell: '/bin/sh'}); return true; } catch (e) { return false; } };
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(2000, 7)]);

async function live (engine, cmd, file, text, port) {
	const updir = join(dir, 'up-' + engine); execSync(`mkdir -p ${updir}`);
	const log = join(dir, `log-${engine}.txt`);
	const script = save(file, text);
	const p = spawn(cmd, [script, '127.0.0.1', String(port), 'TOKEN123', updir, log, '20'], {stdio: 'ignore'});
	await sleep(1500);
	const base = `http://127.0.0.1:${port}`;
	const page = await fetch(`${base}/TOKEN123`).then((r) => r.text(), () => '');
	has(page, /Hearth wallpaper test/, `${engine}: phone page served`);
	eq((await fetch(`${base}/WRONG`).then((r) => r.status, () => 0)), 404, `${engine}: wrong token 404`);
	eq((await fetch(`${base}/TOKEN123/up`, {method: 'POST', body: Buffer.from('not a picture at all')}).then((r) => r.status, () => 0)), 415, `${engine}: non-JPEG refused`);
	eq((await fetch(`${base}/TOKEN123/up`, {method: 'POST', body: jpeg}).then((r) => r.status, () => 0)), 200, `${engine}: JPEG accepted`);
	eq(readdirSync(updir).filter((f) => /^up-\d+\.jpg$/.test(f)).length, 1, `${engine}: one file saved`);
	eq((await fetch(`${base}/TOKEN123/up`, {method: 'POST', body: jpeg}).then((r) => r.status, () => 0)), 409, `${engine}: second upload refused`);
	await sleep(2500);
	const text2 = existsSync(log) ? readFileSync(log, 'utf8') : '';
	const r = u.parseUpLog(`ENGINE ${engine} x\nURL http://127.0.0.1:${port}/TOKEN123\n${text2}\n@@files\n-rw-r--r-- 1 a b 2004 Nov 13 09:00 up-1.jpg\n@@notrunning\n`);
	eq([r.listening, r.pages, r.saved.length, r.ended], [true, 1, 1, 'uploaded'], `${engine}: log parsed`);
	has(u.readText(r), /UPLOAD SAVED 2004 bytes/, `${engine}: read text`);
	p.kill();
}
if (has2('node')) await live('node', 'node', 'up.js', u.NODE_SCRIPT_TEXT, 48711); else console.log('skip node (not installed)');
if (has2('python3')) await live('python3', 'python3', 'up.py', u.PY_SCRIPT_TEXT, 48712); else console.log('skip python3 (not installed)');

// parsers
const t = u.parseTools('ip=192.168.1.20\nnode=/usr/bin/node v0.12.2\npython3=none\nwpdir=yes\nwpwrite=yes\nfirewall=-P INPUT ACCEPT;');
eq([t.ip, t.node, t.python, t.wpDir, t.wpWrite], ['192.168.1.20', '/usr/bin/node v0.12.2', '', true, true], 'tools parsed');
has(u.toolsText(t), /A listener is possible/, 'tools text possible');
has(u.toolsText(u.parseTools('ip=none\nnode=none\npython3=none')), /No listener possible/, 'tools text none');
has(u.startText(u.parseUpLog('ENGINE node v10\nURL http://10.0.0.5:30001/abcDEF12\n0s LISTENING 10.0.0.5:30001\n')), /open http:\/\/10\.0\.0\.5:30001\/abcDEF12 /, 'start text has the address');
has(u.startText(u.parseUpLog('NOIP no private network address found\n')), /^FAILED: NOIP/, 'start text error');
has(u.readText(u.parseUpLog('ENGINE node v10\nURL http://x/y\n0s LISTENING a\n@@files\n@@running\n@@stopped\n')), /never reached the TV/, 'no page = hint');
has(u.readText(u.parseUpLog('')), /run test 95 first/, 'empty log');

rmSync(dir, {recursive: true, force: true}); rmSync(out, {force: true});
console.log(fail ? `${fail} FAILED` : 'all ok');
process.exit(fail ? 1 : 0);
