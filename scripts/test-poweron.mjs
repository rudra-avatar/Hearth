// Tests for "When the TV turns on, open…": the start-up file it builds, reading the TV's status, the messages, and the
// install / remove commands run against a fake TV folder.   Run: npm test
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {execSync} from 'child_process';
import {existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, writeFileSync} from 'fs';
import {tmpdir} from 'os';

const out = fileURLToPath(new URL('../node_modules/.cache-poweroncmd-test.mjs', import.meta.url));
await build({entryPoints: [fileURLToPath(new URL('../src/lib/poweroncmd.ts', import.meta.url))], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'error'});
const h = await import(pathToFileURL(out).href);
let fail = 0;
const eq = (a, b, m) => { const ok = a === b; if (!ok) fail++; console.log(ok ? 'ok  ' : 'FAIL', m, ok ? '' : `(${a} != ${b})`); };

// The shape of /etc/palm/bootd.json on webOS 7.6 (shortened): the power table has remoteKey, localKey and upDownKey only
// (user's TV, 2026-10-29: no micomPower, no network keys). `full` below is the webOS 4.5 table the PR was written on.
const stock = JSON.stringify({
	inputApps: {DTV: 'com.webos.app.livetv', HDMI_1: 'com.webos.app.hdmi1'},
	common: {
		firstApp: {firstAppInFirstUse: 'com.palm.app.firstuse', firstAppInNormal: '{LAST_INPUT_APP}'},
		firstAppByPowerOnReason: {netflix: 'netflix', amazon: 'amazon', remoteKey: '{LAST_APP}', localKey: '{LAST_APP}', upDownKey: '{LAST_APP}'},
		logger: {logType: ['file', 'pmlog'], logLevel: 'debug'}
	},
	standard: {description: 'variant'}
}, null, 4);

// ---- the start-up file ----
const built = JSON.parse(h.buildOverride(stock, 'youtube.leanback.v4'));
const table = built.common.firstAppByPowerOnReason;
eq([table.remoteKey, table.localKey, table.upDownKey].join(), 'youtube.leanback.v4,youtube.leanback.v4,{LAST_APP}', 'the power button and the TV\'s button open the chosen app; the channel keys are left alone');
eq([table.micomPower, table.remoteKey].join(), 'youtube.leanback.v4,youtube.leanback.v4', 'the cold-start key is set too, even where LG\'s table on this TV lacks it (full PR, P57a)');
eq([table.netflix, table.amazon].join(), 'netflix,amazon', 'the Netflix and Prime Video buttons keep LG\'s own apps');
eq(table.wakeOnWiFi === undefined && table.hdmiCec === undefined, true, 'network wake-ups and HDMI-CEC are not given an app (they go where they ask)');
eq(JSON.stringify({...built, common: {...built.common, firstAppByPowerOnReason: JSON.parse(stock).common.firstAppByPowerOnReason}}), JSON.stringify(JSON.parse(stock)), 'everything else is LG\'s file unchanged');
eq(h.overrideApp(h.buildOverride(stock, 'tld.my.customlauncher')), 'tld.my.customlauncher', 'the app can be read back out of the file');
const net = JSON.parse(h.buildOverride(stock, 'youtube.leanback.v4', true)).common.firstAppByPowerOnReason;
eq(net.wakeOnWiFi === 'youtube.leanback.v4' && net.wakeOnLan === 'youtube.leanback.v4', true, 'with the network choice both network keys are set, listed or not');
eq(net.hdmiCec === undefined && net.netflix === 'netflix', true, 'HDMI-CEC and the partner buttons are still left alone');
eq(h.overrideNetwork(h.buildOverride(stock, 'youtube.leanback.v4', true)), true, 'the network choice reads back even where LG\'s table lacked the keys');
const full = JSON.stringify({common: {firstAppByPowerOnReason: {netflix: 'netflix', remoteKey: '{LAST_APP}', localKey: '{LAST_APP}', micomPower: '{LAST_APP}', wakeOnWiFi: '{LAST_APP}', wakeOnLan: '{LAST_APP}'}}});
const fb = JSON.parse(h.buildOverride(full, 'youtube.leanback.v4')).common.firstAppByPowerOnReason;
eq([fb.remoteKey, fb.localKey, fb.micomPower].join(), 'youtube.leanback.v4,youtube.leanback.v4,youtube.leanback.v4', 'a table that has a cold-start key (webOS 4.5): it is set too');
eq(fb.wakeOnWiFi, '{LAST_APP}', 'network keys stay with LG unless chosen');
eq(h.overrideNetwork(h.buildOverride(full, 'youtube.leanback.v4', true)), true, 'a table with network keys: they can be chosen and read back');
eq(h.overrideNetwork(h.buildOverride(stock, 'youtube.leanback.v4')), false, 'and are off unless chosen');
eq(h.overrideApp(stock), '', 'LG\'s own file names no app ({LAST_APP} is not one)');
eq(h.overrideApp('not json'), '', 'a file that is not JSON names no app');
let rejected = 0;
for (const bad of ["x'; reboot; '", 'a b', '', '$(id)']) { try { h.buildOverride(stock, bad); } catch { rejected++; } }
eq(rejected, 4, 'only a plain app id is ever written (no shell injection)');
let unknown = 0;
for (const other of ['{}', '{"common":{}}', '[1]', 'garbage']) { try { h.buildOverride(other, 'youtube.leanback.v4'); } catch { unknown++; } }
eq(unknown, 4, 'a start-up file of another kind is never rewritten');
eq(h.bootdSchema(stock), 'reason', 'a file with the reason table is the webOS 4+ schema, even when it also has firstAppInNormal');
eq(h.bootdSchema(full), 'reason', 'a table-only file is the reason schema');

// webOS 3.4 shape from a rooted 49UH664V-ZC: no firstAppByPowerOnReason; firstAppInNormal is {LAST_INPUT_APP}
const stock3 = JSON.stringify({
	common: {
		firstApp: {firstAppInFirstUse: 'com.palm.app.firstuse', firstAppInNormal: '{LAST_INPUT_APP}', firstAppInEmulator: 'com.webos.app.emulwelcome'},
		firstAppParams: [],
		logger: {logType: ['file', 'pmlog'], logLevel: 'debug'}
	},
	hwTimer: {},
	inputApps: {DTV: 'com.webos.app.livetv', HDMI_1: 'com.webos.app.hdmi1'}
}, null, 4);
eq(h.bootdSchema(stock3), 'firstApp', 'webOS 3.4: no reason table, firstAppInNormal present');
eq(h.bootdSchema('{"common":{"firstApp":{}}}'), '', 'firstApp without firstAppInNormal is not a known schema');
const built3 = JSON.parse(h.buildOverride(stock3, 'tld.my.customlauncher'));
eq(built3.common.firstApp.firstAppInNormal, 'tld.my.customlauncher', 'webOS 3.4: only firstAppInNormal is set to the chosen app');
eq(built3.common.firstApp.firstAppInFirstUse, 'com.palm.app.firstuse', 'first-use setup is left as LG has it');
eq(built3.common.firstApp.firstAppInEmulator, 'com.webos.app.emulwelcome', 'the emulator first app is left as LG has it');
eq(built3.common.firstAppByPowerOnReason === undefined, true, 'the reason table is not invented on this schema');
eq(JSON.stringify({...built3, common: {...built3.common, firstApp: JSON.parse(stock3).common.firstApp}}), JSON.stringify(JSON.parse(stock3)), 'everything else is LG\'s file unchanged');
eq(h.overrideApp(h.buildOverride(stock3, 'tld.my.customlauncher')), 'tld.my.customlauncher', 'the firstApp schema app can be read back');
eq(h.overrideApp(stock3), '', 'LG\'s own firstAppInNormal ({LAST_INPUT_APP}) names no app');
eq(h.overrideNetwork(h.buildOverride(stock3, 'tld.my.customlauncher', true)), false, 'the network flag is ignored on the firstApp schema');
eq(h.buildOverride(stock3, 'tld.my.customlauncher', true), h.buildOverride(stock3, 'tld.my.customlauncher', false), 'asking for network wake-ups does not change the firstApp copy');
let unknown3 = 0;
try { h.buildOverride(stock3, "x'; reboot; '"); } catch { unknown3++; }
eq(unknown3, 1, 'the firstApp schema still refuses a non-app id');

// ---- the status ----
const status = (fields, file = '') => h.parseStatus(Object.entries(fields).map(([k, v]) => `${k}=${v}`).join('\n') + '\n--- start-up file ---\n' + file);
const mine = h.buildOverride(stock, 'youtube.leanback.v4');
eq(JSON.stringify(status({support: 'yes', override: 'no', ours: 'no', loaded: ''})), JSON.stringify({supported: true, chosen: '', network: false, loaded: '', loadedNetwork: false, foreign: false, networkKeys: false, everyReason: false}), 'nothing in place: the TV default, nothing loaded');
eq(JSON.stringify(status({support: 'yes', override: 'yes', ours: 'yes', loaded: ''}, mine)), JSON.stringify({supported: true, chosen: 'youtube.leanback.v4', network: false, loaded: '', loadedNetwork: false, foreign: false, networkKeys: false, everyReason: false}), 'just chosen: chosen, not loaded yet');
eq(h.needsRestart(status({support: 'yes', override: 'yes', ours: 'yes', loaded: ''}, mine)), true, 'so a restart is needed');
eq(h.needsRestart(status({support: 'yes', override: 'yes', ours: 'yes', loaded: 'youtube.leanback.v4'}, mine)), false, 'after the restart it is not');
eq(h.needsRestart(status({support: 'yes', override: 'no', ours: 'no', loaded: 'youtube.leanback.v4'})), true, 'switched off while loaded: a restart is needed to go back');
eq(status({support: 'yes', override: 'no', ours: 'no', loaded: 'stock'}).loaded, '', '"stock" means nothing loaded');
const netFile = h.buildOverride(stock, 'youtube.leanback.v4', true);
eq(h.needsRestart(status({support: 'yes', override: 'yes', ours: 'yes', loaded: 'youtube.leanback.v4'}, netFile)), true, 'network wake-ups switched on: a restart is needed');
eq(h.needsRestart(status({support: 'yes', override: 'yes', ours: 'yes', loaded: 'youtube.leanback.v4+network'}, netFile)), false, 'and not once they are loaded');
eq(status({support: 'yes', override: 'yes', ours: 'yes', loaded: 'youtube.leanback.v4+network'}, netFile).loadedNetwork, true, '"+network" in the loaded note is read');
eq(h.needsRestart(status({support: 'yes', override: 'yes', ours: 'yes', loaded: 'youtube.leanback.v4+network'}, mine)), true, 'switched off again while loaded: a restart is needed');
eq(status({support: 'yes', override: 'yes', ours: 'no', loaded: ''}, mine).foreign, true, 'a start-up file Hearth did not write is someone else\'s');
eq(status({support: 'yes', override: 'yes', ours: 'no', loaded: ''}, mine).chosen, '', 'and its app is not taken for Hearth\'s');
eq(h.needsRestart(status({support: 'yes', override: 'yes', ours: 'no', loaded: ''}, mine)), false, 'nor does it ask for a restart');
eq(status({support: 'no', override: 'no', ours: 'no', loaded: ''}).supported, false, 'a TV without it says so');
eq(JSON.stringify(status({support: 'yes', schema: 'firstApp', override: 'no', ours: 'no', loaded: '', networkkeys: 'yes'})), JSON.stringify({supported: true, chosen: '', network: false, loaded: '', loadedNetwork: false, foreign: false, networkKeys: false, everyReason: true}), 'firstApp schema: supported, network choice not offered even if wakeOnWiFi appears');
const mine3 = h.buildOverride(stock3, 'tld.my.customlauncher');
eq(JSON.stringify(status({support: 'yes', schema: 'firstApp', override: 'yes', ours: 'yes', loaded: ''}, mine3)), JSON.stringify({supported: true, chosen: 'tld.my.customlauncher', network: false, loaded: '', loadedNetwork: false, foreign: false, networkKeys: false, everyReason: true}), 'firstApp schema: chosen app read from firstAppInNormal');
eq(h.needsRestart(status({support: 'yes', schema: 'firstApp', override: 'yes', ours: 'yes', loaded: ''}, mine3)), true, 'firstApp schema: a restart is needed until the start-up check notes it');
eq(h.needsRestart(status({support: 'yes', schema: 'firstApp', override: 'yes', ours: 'yes', loaded: 'tld.my.customlauncher'}, mine3)), false, 'firstApp schema: not after the restart');
eq(status({support: 'yes', override: 'no', ours: 'no', loaded: "x'; reboot"}).loaded, '', 'a loaded value that is not an app id is not used');
eq(h.parseStatus(''), null, 'no output: null');
eq(h.parseStatus('Permission denied'), null, 'other output: null');

// ---- messages ----
eq(/restarts once/.test(h.powerOnMessage('applied', 'YouTube')) && /YouTube/.test(h.powerOnMessage('applied', 'YouTube')), true, 'saved: names the app and says a restart is needed');
eq(/Live TV/.test(h.powerOnMessage('removed')), true, 'off: says what comes back');
eq(/It is set to: YouTube/.test(h.powerOnMessage('failed', 'YouTube', 'x')), true, 'a failure says what is set now (never claims nothing changed)');
eq(/couldn't check/.test(h.powerOnMessage('failed', '', 'x')), true, 'and, when that is not known, says so (no guess)');
eq(h.powerOnName(''), 'Live TV or the last input', 'the TV default has a name');
eq(h.powerOnName('youtube.leanback.v4', 'YouTube'), 'YouTube', 'an app is named by its title');

// ---- install and remove on a fake TV ----
const root = mkdtempSync(tmpdir() + '/poweron-');
const paths = [[h.POWER_ON_DIR, root + '/dir'], [h.POWER_ON_LINK, root + '/init.d/45-launcher-poweron'], [h.OVERRIDE_FILE, root + '/prefs/bootd.json'], [h.BOOTD_FILE, root + '/etc/bootd.json'], [h.BOOTD_BIN, root + '/bootd'], [h.LOADED_FILE, root + '/loaded']];
const onTv = (cmd) => paths.reduce((c, [from, to]) => c.split(from).join(to), cmd);
const sh = (cmd) => execSync(onTv(cmd), {shell: '/bin/sh'}).toString();
mkdirSync(root + '/init.d'); mkdirSync(root + '/prefs'); mkdirSync(root + '/etc');
writeFileSync(root + '/etc/bootd.json', stock);
writeFileSync(root + '/bootd', `ELF ... ${root}/prefs/bootd.json ...`);     // the path as onTv() rewrites it
const guardSh = readFileSync(fileURLToPath(new URL('../src/poweron/guard.sh', import.meta.url)), 'utf8');
const read = () => h.parseStatus(sh(h.STATUS_COMMAND));

eq(read().supported, true, 'the fake TV has it');
eq(sh(h.READ_STOCK_COMMAND), stock, 'LG\'s file is read as it is');
const steps = h.writeSteps(guardSh, mine, 'youtube.leanback.v4');
for (const step of steps) sh(step.command);
eq(sh(h.READ_NEW_COMMAND), mine, 'the new file is written under a temporary name and reads back the same');
eq(existsSync(root + '/prefs/bootd.json'), false, 'nothing is in the TV\'s place before it has been checked');
const finish = h.finishCommand('youtube.leanback.v4');
eq(/sync && ln -sf [^&]*45-launcher-poweron' && echo finished$/.test(finish), true, 'the start-up link is added last (after a sync), so a half-written check never runs');
eq(sh(finish).trim(), 'finished', 'finishing reports itself done');
eq(readFileSync(root + '/dir/override.md5', 'utf8').trim().split('\n').length, 1, 'only the new copy\'s sum is kept');
eq(readFileSync(root + '/prefs/bootd.json', 'utf8'), mine, 'then moved into place');
eq(readFileSync(root + '/dir/guard.sh', 'utf8'), guardSh, 'with the start-up check written as it is');
eq(lstatSync(root + '/init.d/45-launcher-poweron').isSymbolicLink() && readlinkSync(root + '/init.d/45-launcher-poweron'), root + '/dir/guard.sh', 'and linked from the startup folder');
eq(JSON.stringify(read()), JSON.stringify({supported: true, chosen: 'youtube.leanback.v4', network: false, loaded: '', loadedNetwork: false, foreign: false, networkKeys: false, everyReason: false}), 'the status reads it back: chosen, not loaded until a restart');
writeFileSync(root + '/loaded', 'youtube.leanback.v4\n');
eq(h.needsRestart(read()), false, 'once the start-up check has noted it loaded, no restart is needed');
for (const step of h.writeSteps(guardSh, netFile, 'youtube.leanback.v4')) sh(step.command);
eq(sh(h.finishCommand('youtube.leanback.v4', true)).trim(), 'finished', 'network wake-ups switched on');
eq(read().network, true, 'the status reads them back');
eq(readFileSync(root + '/dir/network', 'utf8').trim(), 'yes', 'and the start-up check is told');
eq(sh(h.REMOVE_COMMAND).trim(), 'removed', 'switching off removes it');
eq(existsSync(root + '/prefs/bootd.json') || existsSync(root + '/dir') || existsSync(root + '/init.d/45-launcher-poweron'), false, 'and leaves nothing behind');
eq(h.needsRestart(read()), true, 'until the restart the TV still has it loaded');

// a change to another app while YouTube is in place, interrupted right after the new copy was moved: still Hearth's copy
for (const step of h.writeSteps(guardSh, mine, 'youtube.leanback.v4')) sh(step.command);
sh(h.finishCommand('youtube.leanback.v4'));
const second = h.buildOverride(stock, 'tld.my.customlauncher');
for (const step of h.writeSteps(guardSh, second, 'tld.my.customlauncher')) sh(step.command);
const parts = h.finishCommand('tld.my.customlauncher').split(' && ');
const cut = parts.findIndex((p) => p.indexOf("mv -f '" + h.OVERRIDE_FILE + ".hearth-new'") === 0);
sh(parts.slice(0, cut + 1).join(' && '));
eq(read().foreign, false, 'a change interrupted after the move: the copy is still recognised as Hearth\'s');
eq(read().chosen, 'tld.my.customlauncher', 'and names the new app');
eq(readFileSync(root + '/dir/override.md5', 'utf8').trim().split('\n').length, 2, '(both sums are noted at that point)');
eq(sh(h.REMOVE_COMMAND).trim(), 'removed', 'so it can still be switched off from Hearth');

// a failed change leaves the earlier choice in place
for (const step of h.writeSteps(guardSh, mine, 'youtube.leanback.v4')) sh(step.command);
sh(h.finishCommand('youtube.leanback.v4'));
for (const step of h.writeSteps(guardSh, second, 'tld.my.customlauncher')) sh(step.command);
writeFileSync(root + '/dir/guard.sh.hearth-new', '#!/bin/sh\nif true; then\n');      // a half-written check
sh(h.ABANDON_COMMAND);
eq(read().chosen, 'youtube.leanback.v4', 'a change abandoned before the move keeps the earlier choice');
eq(readFileSync(root + '/dir/guard.sh', 'utf8'), guardSh, 'and the start-up check in use is never half-written (the new one is written aside)');
eq(existsSync(root + '/dir/guard.sh.hearth-new'), false, 'the half-written one is removed');
eq(existsSync(root + '/prefs/bootd.json.hearth-new'), false, 'and removes its temporary copy');
eq(existsSync(root + '/init.d/45-launcher-poweron'), true, 'and keeps the start-up check of the earlier choice');
sh(h.REMOVE_COMMAND);
for (const step of h.writeSteps(guardSh, mine, 'youtube.leanback.v4')) sh(step.command);
sh(h.ABANDON_COMMAND);
eq(existsSync(root + '/dir') || existsSync(root + '/prefs/bootd.json'), false, 'a first change abandoned leaves nothing behind');

// an empty copy (power cut right after writing) is cleaned up, never left as someone else's
writeFileSync(root + '/prefs/bootd.json', '');
eq(read().foreign, false, 'an empty copy is not taken for someone else\'s');
eq(sh(h.REMOVE_COMMAND).trim(), 'removed', 'and switching off removes it');

writeFileSync(root + '/prefs/bootd.json', '{"someone":"else"}');
eq(read().foreign, true, 'someone else\'s start-up file is recognised');
eq(sh(h.REMOVE_COMMAND).trim(), 'kept', 'and switching off never removes it');
eq(readFileSync(root + '/prefs/bootd.json', 'utf8'), '{"someone":"else"}', 'it is left exactly as it was');
writeFileSync(root + '/bootd', 'ELF without the copy');
eq(read().supported, false, 'a boot daemon that does not read the copy: not supported');

// fake TV with the webOS 3.4 start-up file
writeFileSync(root + '/etc/bootd.json', stock3);
writeFileSync(root + '/bootd', `ELF ... ${root}/prefs/bootd.json ...`);
if (existsSync(root + '/loaded')) rmSync(root + '/loaded');
eq(read().supported, true, 'webOS 3.4 fake TV: bootd reads the copy and the file has firstAppInNormal');
eq(read().everyReason, true, 'and the status says every power-on reason uses that app');
eq(read().networkKeys, false, 'the network choice is not offered');
eq(sh(h.READ_STOCK_COMMAND), stock3, 'LG\'s webOS 3.4 file is read as it is');
for (const step of h.writeSteps(guardSh, mine3, 'tld.my.customlauncher')) sh(step.command);
eq(sh(h.READ_NEW_COMMAND), mine3, 'the firstApp copy is written under a temporary name and reads back the same');
eq(sh(h.finishCommand('tld.my.customlauncher')).trim(), 'finished', 'finishing the firstApp copy reports itself done');
eq(readFileSync(root + '/prefs/bootd.json', 'utf8'), mine3, 'then moved into place');
eq(JSON.parse(readFileSync(root + '/prefs/bootd.json', 'utf8')).common.firstApp.firstAppInFirstUse, 'com.palm.app.firstuse', 'first-use is still LG\'s');
eq(JSON.stringify(read()), JSON.stringify({supported: true, chosen: 'tld.my.customlauncher', network: false, loaded: '', loadedNetwork: false, foreign: false, networkKeys: false, everyReason: true}), 'the firstApp status reads the chosen app back');
eq(readFileSync(root + '/dir/network', 'utf8').trim(), 'no', 'the start-up check is told network wake-ups are not a separate choice');
eq(sh(h.REMOVE_COMMAND).trim(), 'removed', 'choosing the TV default removes the firstApp copy');
eq(existsSync(root + '/prefs/bootd.json') || existsSync(root + '/dir') || existsSync(root + '/init.d/45-launcher-poweron'), false, 'and leaves nothing behind');

rmSync(root, {recursive: true, force: true});
process.exit(fail ? 1 : 0);
