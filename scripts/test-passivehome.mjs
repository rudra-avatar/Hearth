// Tests for the extra Home key reader (2.2.1 p35; src/lib/passivehomecmd.ts, src/passivehome/passivehome.sh, public/tools/homekeybridge.py):
// the status parser and install steps, the script on this machine in a scratch folder with a fake `python` (apply on / status / apply off,
// no python, Hearth gone) and the Python file's syntax (when python3 exists). Run: node scripts/test-passivehome.mjs (also in npm test).
// Written in p35; run and fixed in p32.
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {execSync} from 'child_process';
import {mkdtempSync, mkdirSync, writeFileSync, chmodSync, symlinkSync, existsSync, lstatSync} from 'fs';
const linkExists = (p) => { try { lstatSync(p); return true; } catch (e) { return false; } };   // the link points at a file the test never installs: existsSync would follow it
import {tmpdir} from 'os';
import {join} from 'path';

const out = fileURLToPath(new URL('../node_modules/.cache-passivehomecmd-test.mjs', import.meta.url));
await build({entryPoints: [fileURLToPath(new URL('../src/lib/passivehomecmd.ts', import.meta.url))], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'error'});
const m = await import(pathToFileURL(out).href);
const script = fileURLToPath(new URL('../src/passivehome/passivehome.sh', import.meta.url));
const pyFile = fileURLToPath(new URL('../public/tools/homekeybridge.py', import.meta.url));
let fail = 0;
const ok = (c, msg) => { if (!c) fail++; console.log(c ? 'ok  ' : 'FAIL', msg); };
const sh = (cmd, env = {}) => { try { return execSync(cmd, {stdio: 'pipe', env: {...process.env, ...env}}).toString(); } catch (e) { return 'ERR ' + String(e.stdout || '') + String(e.stderr || e); } };

// pure parts
const st = m.parseStatus('on=yes reader=running linked=yes python=yes\n');
ok(st && st.on && st.reader && st.linked && st.python === true, 'a status line is read');
ok(m.parseStatus('on=no reader=stopped linked=no python=unknown').python === null, 'python=unknown reads as null');
ok(m.parseStatus('garbage') === null && m.parseStatus(7) === null, 'garbage is no status');
const steps = m.installSteps('echo hi\n');
ok(steps[0].command.indexOf('launcher-passivehome') > 0 && /apply on$/.test(steps[steps.length - 1].command), 'install steps: folder first, apply on last');
ok(!/49-launcher-homekey|launcher-homekey|48-launcher-homehook/.test(m.PASSIVE_DIR + m.PASSIVE_LINK + m.REMOVE_COMMAND), 'own link and folder, never the key engine\'s');
ok(/53-launcher-passivehome/.test(m.PASSIVE_LINK), 'own boot link 53');

// syntax
const dir = mkdtempSync(join(tmpdir(), 'ph-'));
const rmF = join(dir, 'remove.sh'); writeFileSync(rmF, m.REMOVE_COMMAND);
ok(!/^ERR/.test(sh(`sh -n ${script}`)), 'sh -n passivehome.sh');
ok(!/^ERR/.test(sh(`sh -n ${rmF}`)), 'sh -n REMOVE_COMMAND');
ok(!/^ERR/.test(sh(`sh -c ${JSON.stringify(m.STATUS_COMMAND)} >/dev/null`)), 'STATUS_COMMAND runs with nothing installed');
if (sh('command -v python3').trim()) ok(!/^ERR/.test(sh(`python3 -m py_compile ${pyFile}`)), 'homekeybridge.py compiles (python3)');
else console.log('skip python syntax: no python3 here');
const py = (await import('fs')).readFileSync(pyFile, 'utf8');
ok(!/EVIOCGRAB|0x40044590|O_RDWR|O_WRONLY/.test(py), 'the reader never grabs or opens a device for writing');
ok(/GUARD_SECONDS/.test(py) && /event%d/.test(py), 'repeat guard and device scan are there');
ok(/FOLLOW_SECONDS/.test(py) && /getForegroundAppInfo/.test(py) && /com\\\.webos\\\.app\\\.home/.test(py) && /FOLLOW_MAX/.test(py), 'p40: after a press it watches for LG Home in front and opens Hearth again (bounded)');

// the script in a scratch folder with a fake python (writes its pid file, then sleeps)
const root = join(dir, 'tv'); const apps = join(root, 'apps'); const hearth = join(apps, 'tld.my.customlauncher');
mkdirSync(join(hearth, 'tools'), {recursive: true}); writeFileSync(join(hearth, 'appinfo.json'), '{}');
writeFileSync(join(hearth, 'tools', 'homekeybridge.py'), '# fake\n');
const bin = join(dir, 'bin'); mkdirSync(bin);
const pid = join(dir, 'reader.pid');
writeFileSync(join(bin, 'python'), `#!/bin/sh\necho $$ > '${pid}'\ntrap 'kill $! 2>/dev/null; exit 0' TERM\nsleep 30 &\nwait\n`); chmodSync(join(bin, 'python'), 0o755);
const env = {DIR: join(root, 'dir'), LINK: join(root, 'link'), APPS: apps, LAUNCHER: hearth, PY: join(hearth, 'tools', 'homekeybridge.py'), LOG: join(dir, 'log'), PIDFILE: pid, NAP: 'sleep', PATH: `${bin}:${process.env.PATH}`};
const S = (arg) => sh(`sh ${script} ${arg}`, env);
ok(/result=ok/.test(S('apply on')), 'apply on with python: result=ok');
const s1 = m.parseStatus(S('status'));
ok(s1 && s1.on && s1.reader && s1.linked && s1.python === true, 'status after on: on, running, linked, python');
ok(linkExists(env.LINK), 'the start-up link exists');
ok(/result=off/.test(S('apply off')), 'apply off: result=off');
const s2 = m.parseStatus(S('status'));
ok(s2 && !s2.on && !s2.reader && !s2.linked, 'status after off: nothing left');
ok(!linkExists(env.LINK) && !existsSync(env.DIR), 'link and folder are gone');

// no python at all: a PATH holding only the plain tools the script needs
const tools = join(dir, 'tools'); mkdirSync(tools);
for (const t of ['mkdir', 'ln', 'rm', 'cat', 'grep', 'date', 'nohup', 'sleep', 'tr', 'kill']) { const p = sh(`command -v ${t}`).trim(); if (p && !/^ERR/.test(p) && p[0] === '/') { try { symlinkSync(p, join(tools, t)); } catch (e) { /* already there */ } } }
const nop = sh(`/bin/sh ${script} apply on`, {...env, PATH: tools});
ok(/result=no-python/.test(nop) && !linkExists(env.LINK), 'no python: result=no-python and nothing installed');
ok(/result=no-python/.test(m.problemText('result=no-python')) === false && m.problemText('result=no-python').length > 0, 'no-python has a plain text');

// Hearth gone: `run` removes everything
mkdirSync(env.DIR, {recursive: true}); writeFileSync(join(env.DIR, 'on'), 'on\n'); symlinkSync(join(env.DIR, 'x'), env.LINK);
sh(`rm -f ${join(hearth, 'appinfo.json')}`);
sh(`sh ${script} run`, env);
ok(!existsSync(env.DIR) && !linkExists(env.LINK), 'Hearth gone: run removes the folder and the link');

console.log(fail ? `${fail} FAILED` : 'all ok');
process.exit(fail ? 1 : 0);
