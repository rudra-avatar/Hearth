// p52k (#11) Test 146 pure parts: the input icons report. Run: node scripts/test-probeinputs.mjs
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
const fail = [];
const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) fail.push(m); };
const out = fileURLToPath(new URL('../node_modules/.cache-probeinputscmd-test.mjs', import.meta.url));
await build({entryPoints: [fileURLToPath(new URL('../src/lib/probeinputscmd.ts', import.meta.url))], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'silent'});
const r = await import(pathToFileURL(out).href);
const info = r.editInfo({'com.webos.app.hdmi1': {label: 'PS5', iconData: 'data:image/png;base64,AAAA'}, 'com.webos.app.hdmi2': {icon: 'x'}});
ok(info.length === 2 && info[0].label && info[0].picture === 26 && !info[1].label && info[1].picture === 0, 'editInfo: name flag and picture size');
ok(r.editInfo(null).length === 0 && r.editInfo('x').length === 0 && r.editInfo(undefined).length === 0, 'editInfo: odd input gives an empty list');
const hdmi1 = {id: 'HDMI_1', appId: 'com.webos.app.hdmi1'}, hdmi2 = {id: 'HDMI_2', appId: 'com.webos.app.hdmi2'};
let t = r.inputsReportLines(info, info, [hdmi1, hdmi2], [hdmi1, hdmi2]).join('\n');
ok(/every saved edit is stored, loaded and matches/.test(t), 'healthy case');
ok(t.indexOf('PS5') === -1 && t.indexOf('base64') === -1, 'no name and no picture in the text');
const lost = info.slice(0, 1);
t = r.inputsReportLines(info, lost, [hdmi1, hdmi2], [hdmi1, hdmi2]).join('\n');
ok(/NOT used \(dropped when loading\): com\.webos\.app\.hdmi2/.test(t) && /an edit was stored but is not used/.test(t), 'an edit dropped by loading is named');
const moved = {id: 'HDMI_1', appId: 'com.webos.app.hdmi1.new'};
t = r.inputsReportLines(info, info, [hdmi1, hdmi2], [moved, hdmi2]).join('\n');
ok(/HDMI_1 \(com\.webos\.app\.hdmi1\.new\): NO edit/.test(t) && /was com\.webos\.app\.hdmi1 \(CHANGED\)/.test(t) && /changed its app id/.test(t), 'a changed app id is named');
t = r.inputsReportLines(info, info, [], null).join('\n');
ok(/read now: FAILED/.test(t) && /cache\): 0/.test(t) && /could not be checked/.test(t), 'failed read and empty cache do not throw');
t = r.inputsReportLines(info, info, [hdmi1], [hdmi1, {id: 'HDMI_3', appId: 'com.webos.app.hdmi3'}]).join('\n');
ok(/HDMI_3 \(com\.webos\.app\.hdmi3\): NO edit/.test(t) && /no edit under their current app id/.test(t), 'an input without an edit is listed');
t = r.inputsReportLines([], [], [hdmi1], [hdmi1]).join('\n');
ok(/saved edits as stored: 0/.test(t), 'no edits saved');
if (fail.length) { console.log(fail.length + ' FAILED'); process.exit(1); }
console.log('all ok');
