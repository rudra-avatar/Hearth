// K1: the button action script (src/lib/keyactcmd.ts) run on a fake luna-send, and the bind command round trip.   Run: npm test
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {execFileSync} from 'node:child_process';
import {chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

let fail = 0;
const eq = (a, b, name) => { const x = JSON.stringify(a); const y = JSON.stringify(b); if (x === y) console.log('ok   ' + name); else { fail++; console.log(`FAIL ${name}\n  got  ${x}\n  want ${y}`); } };

const out = fileURLToPath(new URL('../node_modules/.cache-keyact-test.mjs', import.meta.url));
await build({entryPoints: [fileURLToPath(new URL('../src/lib/keyactcmd.ts', import.meta.url))], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'error'});
const k = await import(pathToFileURL(out).href);

eq(k.keyActionId(k.keyActionCommand('energy')), 'energy', 'a bind command reads back as its action');
eq(k.keyActionId('sh /tmp/other.sh energy'), null, 'a foreign command is no action');
eq(k.keyActionId(k.keyActionCommand('nonsense')), null, 'an unknown id is no action');
eq(k.keyLinkId(k.keyLinkCommand('link:abc12')), 'link:abc12', 'p50: a web shortcut command reads back as its shortcut id');
eq(k.keyLinkId('sh /tmp/other.sh link abc12'), null, 'p50: a foreign command is no web shortcut');
eq(k.keyLinkId(k.keyActionCommand('energy')), null, 'p50: an action is no web shortcut');
eq(k.keyLinkId(`sh ${k.KEYACT_SCRIPT} link a;rm`), null, 'p50: an unsafe code is refused');
eq(k.keyActionId(k.keyLinkCommand('link:abc12')), null, 'p50: a web shortcut is no TV action');
eq(k.KEY_ACTIONS.map((a) => a.id).filter((id, i, all) => all.indexOf(id) !== i), [], 'action ids are unique');

const dir = mkdtempSync(join(tmpdir(), 'keyact-'));
const state = join(dir, 'state'); mkdirSync(state);
const log = join(dir, 'luna.log');
writeFileSync(join(dir, 'luna-send'), [
  '#!/bin/sh',
  'uri=$5; json=$6',
  'echo "$uri $json" >> "$FAKE_LOG"',
  'case "$uri" in',
  '  *getSystemSettings) key=$(printf "%s" "$json" | sed \'s/.*"keys":\\["\\([^"]*\\)"\\].*/\\1/\'); v=$(cat "$FAKE_STATE/$key" 2>/dev/null)',
  '    case "$v" in [0-9]*) echo "{\\"settings\\":{\\"$key\\":$v},\\"returnValue\\":true}" ;; *) echo "{\\"settings\\":{\\"$key\\":\\"$v\\"},\\"returnValue\\":true}" ;; esac ;;',
  '  *) echo \'{"returnValue":true}\' ;;',
  'esac', ''
].join('\n'));
chmodSync(join(dir, 'luna-send'), 0o755);
writeFileSync(join(dir, 'keyact.sh'), k.KEYACT_SCRIPT_TEXT);
const env = {...process.env, HEARTH_KEYDIR: dir, HEARTH_LUNA: join(dir, 'luna-send'), HEARTH_LOG: join(dir, 'keyact.log'), FAKE_LOG: log, FAKE_STATE: state};
const run = (id) => execFileSync('sh', [join(dir, 'keyact.sh'), id], {env}).toString().trim();
const calls = () => readFileSync(log, 'utf8').split('\n').filter((l) => /setSystemSettings/.test(l)).map((l) => l.replace(/^\S+\s/, ''));
const reset = () => writeFileSync(log, '');

reset(); writeFileSync(join(state, 'energySaving'), 'min');
eq(run('energy'), 'keyact=done energy', 'energy: prints done');
eq(calls(), ['{"category":"picture","settings":{"energySaving":"med"}}'], 'energy: min goes to med');
reset(); writeFileSync(join(state, 'energySaving'), 'max'); run('energy');
eq(calls(), ['{"category":"picture","settings":{"energySaving":"off"}}'], 'energy: max wraps to off');
reset(); writeFileSync(join(state, 'energySaving'), 'weird'); run('energy');
eq(calls(), ['{"category":"picture","settings":{"energySaving":"off"}}'], 'energy: an unknown value starts at the first');
reset(); writeFileSync(join(state, 'backlight'), '95'); run('backlightup');
eq(calls(), ['{"category":"picture","settings":{"backlight":100}}'], 'backlight up stops at 100');
reset(); writeFileSync(join(state, 'backlight'), '5'); run('backlightdown');
eq(calls(), ['{"category":"picture","settings":{"backlight":0}}'], 'backlight down stops at 0');
reset(); writeFileSync(join(state, 'eyeComfortMode'), 'on'); run('eyecomfort');
eq(calls(), ['{"category":"picture","settings":{"eyeComfortMode":"off"}}'], 'eye comfort: on becomes off');
reset(); writeFileSync(join(state, 'dynamicToneMapping'), ''); run('tonemap');
eq(calls(), ['{"category":"picture","settings":{"dynamicToneMapping":"on"}}'], 'tone mapping: nothing read becomes on');
reset(); run('hearthsettings');
eq(readFileSync(log, 'utf8').split('\n').filter(Boolean), ['luna://com.webos.service.applicationmanager/launch {"id":"tld.my.customlauncher","params":{"hearthOpen":"settings"}}'], 'Hearth Settings: launches Hearth with the parameter');
eq([k.openRequest({hearthOpen: 'settings'}), k.openRequest('{"hearthOpen":"recents"}'), k.openRequest('{}'), k.openRequest(''), k.openRequest(undefined)], ['settings', 'recents', '', '', ''], 'only the parameter asks for a screen');
reset(); run('screenoff'); run('standby'); run('saver'); run('reboot');
eq(readFileSync(log, 'utf8').split('\n').filter(Boolean).map((l) => l.split(' ')[0].replace('luna://com.webos.service.tvpower/power/', '')), ['turnOffScreen', 'powerOff', 'turnOnScreenSaver', 'reboot'], 'power actions call the TV power service');
eq(run('nonsense'), 'keyact=fail unknown\nkeyact=done nonsense', 'an unknown action does nothing');
// p50: web shortcut: the address file next to the script, the browser launch with `target`, no launch for a bad code or a missing file
reset(); writeFileSync(join(dir, 'link-abc12.url'), 'https://example.com/a?b=1&c=2\n');
const runLink = (code) => execFileSync('sh', [join(dir, 'keyact.sh'), 'link', code], {env}).toString().trim();
eq(runLink('abc12'), 'keyact=done link', 'link: prints done');
eq(readFileSync(log, 'utf8').split('\n').filter(Boolean), ['luna://com.webos.service.applicationmanager/launch {"id":"com.webos.app.browser","params":{"target":"https://example.com/a?b=1&c=2"}}'], 'link: launches the browser with the address');
reset(); eq(runLink('nofile'), 'keyact=fail link\nkeyact=done link', 'link: no address file launches nothing');
eq(runLink('a;b'), 'keyact=fail link\nkeyact=done link', 'link: an unsafe code launches nothing');
eq(readFileSync(log, 'utf8'), '', 'link: nothing was called for the bad cases');
writeFileSync(join(dir, 'link-bad99.url'), 'javascript:alert(1)\n'); eq(runLink('bad99'), 'keyact=fail link\nkeyact=done link', 'link: only http(s) addresses are launched');
rmSync(dir, {recursive: true, force: true});
process.exit(fail ? 1 : 0);
