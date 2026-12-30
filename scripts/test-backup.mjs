// Tests for src/lib/backupcore.ts (p56c1: settings backup format 2 and its extras file).   Run: npm test
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
const out = fileURLToPath(new URL('../node_modules/.cache-backup-test.mjs', import.meta.url));
await build({entryPoints: [fileURLToPath(new URL('../src/lib/backupcore.ts', import.meta.url))], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'error'});
const b = await import(pathToFileURL(out).href);
let fail = 0;
const eq = (a, c, m) => { const ok = JSON.stringify(a) === JSON.stringify(c); if (!ok) { fail++; console.log('FAIL', m, JSON.stringify(a), '!=', JSON.stringify(c)); } else console.log('ok  ', m); };

eq(['hearth-theme-v1', 'hearth-theme-saved-my_theme', 'customlauncher-usage-counts'].map(b.extraKeyAllowed), [true, true, true], 'theme, saved theme and Most used keys are extras');
eq(['customlauncher-config-v1', 'hearth-theme-saved-', 'hearth-theme-saved-a/b', 'hearth-theme-saved-"x', 'x'.repeat(200), 5, 'hearth-theme-icons-v1', 'customlauncher-wallpaper-data-v1'].map(b.extraKeyAllowed), [false, false, false, false, false, false, false, false], 'the settings key, bad names, long names, theme icon pictures and wallpaper data are not extras');
const store = {'hearth-theme-v1': '{"a":1}', 'customlauncher-config-v1': 'secret', 'hearth-theme-saved-z': 'zzz', 'hearth-theme-fonts-v1': ''};
const picked = b.pickExtras(Object.keys(store), (k) => store[k]);
eq(picked, {extras: {'hearth-theme-saved-z': 'zzz', 'hearth-theme-v1': '{"a":1}'}, skipped: []}, 'only allowed, non-empty keys are picked (sorted)');
const big = b.pickExtras(['hearth-theme-fonts-v1', 'hearth-theme-v1'], (k) => (k === 'hearth-theme-fonts-v1' ? 'x'.repeat(b.MAX_EXTRAS_CHARS) : 'ab'));
eq([Object.keys(big.extras), big.skipped], [['hearth-theme-fonts-v1'], ['hearth-theme-v1']], 'over the size cap: the key that does not fit is skipped');

const file = b.buildBackup({language: 'de', replaceHome: true}, '2.3.1');
eq(b.parseBackup(file), {format: 2, config: {language: 'de', replaceHome: true}, system: {preloadOff: [], keys: [], homeKey: 0}}, 'format 2 round trip');
const withSys = b.buildBackup({a: 1}, '2.3.1', {preloadOff: ['com.x.app', 'bad id!', 5]});
eq(b.parseBackup(withSys).system, {preloadOff: ['com.x.app'], keys: [], homeKey: 0}, 'preload list: only valid app ids');
eq(b.parseBackup('{"language":"fr","theme":"x"}'), {format: 1, config: {language: 'fr', theme: 'x'}, system: {preloadOff: [], keys: [], homeKey: 0}}, 'format 1 (plain settings) still imports');
eq(b.parseBackup('not json'), null, 'unreadable file');
eq(b.parseBackup('[1,2]'), null, 'array is not a backup');
eq(b.parseBackup('{"format":2,"config":5}').format, 1, 'format 2 without a config object is read as plain settings');

const ex = b.buildExtras({'hearth-theme-v1': 'T', 'customlauncher-config-v1': 'bad'});
eq(b.parseExtras(ex), {'hearth-theme-v1': 'T'}, 'extras file: a key that is not allowed is dropped');
eq(b.parseExtras('{"format":1,"extras":{}}'), null, 'wrong format: no extras');
eq(b.parseExtras('{'), null, 'unreadable extras');
eq(b.chunkText('abcdefg', 3), ['abc', 'def', 'g'], 'chunks');
eq(b.chunkText('', 3), [], 'no chunks for empty text');
// p56c2: Memory group
const cur = {keepReady: false, keepRelaunch: false};
eq(b.memoryRestore({keepReady: false, keepRelaunch: false}, [], cur), null, 'nothing differs: nothing to restore');
eq(b.memoryRestore({keepReady: true, keepRelaunch: true}, [], cur), {setKeep: true, keepReady: true, keepRelaunch: true, preload: []}, 'Keep ready and relaunch to turn on');
eq(b.memoryRestore({keepReady: false, keepRelaunch: true}, [], cur), null, 'relaunch alone (Keep ready off) is nothing');
eq(b.memoryRestore({keepReady: false, keepRelaunch: false}, [], {keepReady: true, keepRelaunch: false}).setKeep, true, 'file says off, TV on: turn off');
eq(b.memoryRestore({keepReady: false, keepRelaunch: false}, ['a.b'], cur), {setKeep: false, keepReady: false, keepRelaunch: false, preload: ['a.b']}, 'only the preload list');

// p56c3: remote buttons
const S = 'sh /media/developer/launcher-homekey/keyact.sh';
const keysIn = [
	{code: 1037, bind: {action: 'launch', id: 'com.x.app'}},
	{code: 403, bind: {action: 'replace', keycode: 113}},
	{code: 404, bind: {action: 'ignore'}},
	{code: 405, bind: {action: 'exec', command: S + ' screenoff'}},
	{code: 406, bind: {action: 'exec', command: S + ' link abc123'}, url: 'https://example.com/a?b=1'},
	{code: 407, bind: {action: 'exec', command: S + ' link abc123'}},
	{code: 408, bind: {action: 'exec', command: 'rm -rf /'}},
	{code: 409, bind: {action: 'launch', id: 'bad id!'}},
	{code: -5, bind: {action: 'ignore'}},
	{code: 410, bind: {action: 'replace', keycode: 99999}}
];
const sysKeys = b.parseBackup(b.buildBackup({a: 1}, '2.3.1', {preloadOff: [], keys: keysIn})).system.keys;
eq(sysKeys.map((k) => k.code), [1037, 403, 404, 405, 406], 'keys: only entries Hearth can set again (foreign command, bad id, bad code, link without address are dropped)');
eq(sysKeys[4].url, 'https://example.com/a?b=1', 'keys: the web shortcut address is kept');
eq(b.bindToAction({action: 'launch', id: 'a.b'}), {t: 'app', id: 'a.b'}, 'action: launch = app');
eq(b.bindToAction({action: 'replace', keycode: 113}), {t: 'key', code: 113}, 'action: replace = key');
eq(b.bindToAction({action: 'exec', command: S + ' screenoff'}), {t: 'act', id: 'screenoff'}, 'action: keyact id');
eq(b.bindToAction({action: 'exec', command: S + ' link abc123'}, 'ftp://x'), null, 'action: link needs an http(s) address');
eq(b.bindToAction({action: 'exec', command: 'echo hi'}), null, 'action: a foreign command is not set again');
eq(b.parseBackup('{"format":2,"config":{},"system":{"keys":"x"}}').system.keys, [], 'keys: not a list = none');
eq(b.parseBackup('{"format":2,"config":{}}').system.keys, [], 'keys: missing = none');
const cur2 = {'1037': {action: 'launch', id: 'com.x.app'}, '403': {action: 'ignore'}};
eq(b.keysToRestore(sysKeys, cur2).map((k) => k.code), [403, 404, 405, 406], 'keys to restore: the identical entry is skipped, a different one is restored');
eq(b.keysToRestore(sysKeys, null).length, 5, 'keys to restore: unreadable file = all');

// p56c4: LG Home group
const off = {homeApp: false, replaceHome: false, samHome: false, passiveHome: false};
eq(b.lgHomeRestore(off, off), null, 'LG Home: nothing differs');
eq(b.lgHomeRestore({...off, replaceHome: true}, off), {homeApp: null, replaceHome: true, samHome: null, passiveHome: null}, 'LG Home: helper on');
eq(b.lgHomeRestore(off, {...off, samHome: true}), {homeApp: null, replaceHome: null, samHome: false, passiveHome: null}, 'LG Home: file off, TV on = turn off');
eq(b.lgHomeRestore({...off, homeApp: true, samHome: true}, off), {homeApp: true, replaceHome: null, samHome: null, passiveHome: null}, 'LG Home: two methods on in the file keep the first only');
eq(b.lgHomeRestore({...off, homeApp: true, replaceHome: true}, {...off, replaceHome: true}), {homeApp: true, replaceHome: false, samHome: null, passiveHome: null}, 'LG Home: the other method on this TV goes off');
eq(b.lgHomeRestore({...off, passiveHome: true}, off), {homeApp: null, replaceHome: null, samHome: null, passiveHome: true}, 'LG Home: Home key reader on');
eq(b.lgHomeRestore({homeApp: 'yes', replaceHome: 1, samHome: null, passiveHome: undefined}, off), null, 'LG Home: only a real true counts');
eq([b.hasSystemRestore(undefined), b.hasSystemRestore({memory: null, keys: [], homeKey: 0, lgHome: null, saver: null, powerOn: null, video: null}), b.hasSystemRestore({memory: null, keys: [], homeKey: 0, lgHome: {homeApp: true, replaceHome: null, samHome: null, passiveHome: null}, saver: null, powerOn: null, video: null})], [false, false, true], 'something to restore?');

// p56c5: Home button, saver, power-on app, video wallpaper
eq(b.parseBackup(b.buildBackup({}, '2.3.1', {homeKey: 773})).system.homeKey, 773, 'Home button code is kept');
eq([5.5, -1, 70000, 'x', null].map((v) => b.parseBackup(JSON.stringify({format: 2, config: {}, system: {homeKey: v}})).system.homeKey), [0, 0, 0, 0, 0], 'Home button: only a whole number from 1 to 65535');
eq(b.hasSystemRestore({memory: null, keys: [], homeKey: 773, lgHome: null, saver: null, powerOn: null, video: null}), true, 'a Home button alone is something to restore');
const sv = {screensaver: true, screensaverSource: '/media/developer/pics', screensaverInterval: 20, screensaverShuffle: true, screensaverCare: 'a', screensaverPowerOff: 0, screensaverDim: false, screensaverDimLevel: 40, screensaverFit: 'fit', screensaverRecursive: false};
eq(b.saverRestore(sv, {...sv}), null, 'saver: same = nothing');
eq(b.saverRestore({...sv, screensaver: false}, {...sv, screensaver: false, screensaverInterval: 5}), null, 'saver: both off = nothing, even when values differ');
eq(b.saverRestore(sv, {...sv, screensaver: false}).on, true, 'saver: off here, on in the file');
eq(b.saverRestore({...sv, screensaverInterval: 60}, sv).values.screensaverInterval, 60, 'saver: a changed value is restored');
eq(b.saverRestore({...sv, screensaver: false}, sv).on, false, 'saver: on here, off in the file');
eq(b.powerOnRestore({powerOnApp: 'com.x.app', powerOnNetwork: true}, {powerOnApp: '', powerOnNetwork: false}), {app: 'com.x.app', network: true}, 'power-on: set');
eq(b.powerOnRestore({powerOnApp: 'com.x.app', powerOnNetwork: true}, {powerOnApp: 'com.x.app', powerOnNetwork: true}), null, 'power-on: same = nothing');
eq(b.powerOnRestore({powerOnApp: '', powerOnNetwork: true}, {powerOnApp: 'com.x.app', powerOnNetwork: false}), {app: '', network: false}, 'power-on: file has none, TV has one = clear');
eq(b.powerOnRestore({powerOnApp: 'bad id!', powerOnNetwork: false}, {powerOnApp: '', powerOnNetwork: false}), null, 'power-on: a bad id counts as none');
eq(b.videoRestore({videoWall: true, videoWallPath: '/media/x.mp4'}, {videoWall: false, videoWallPath: ''}), {on: true, path: '/media/x.mp4'}, 'video: on');
eq(b.videoRestore({videoWall: true, videoWallPath: '/media/x.mp4'}, {videoWall: true, videoWallPath: '/media/x.mp4'}), null, 'video: same = nothing');
eq(b.videoRestore({videoWall: false, videoWallPath: '/media/x.mp4'}, {videoWall: true, videoWallPath: '/media/y.mp4'}), {on: false, path: '/media/y.mp4'}, 'video: file off, TV on = off');
eq(b.videoRestore({videoWall: true, videoWallPath: ''}, {videoWall: false, videoWallPath: ''}), null, 'video: on without a path = nothing');

if (fail) { console.log(fail + ' failed'); process.exit(1); }
console.log('all passed');
