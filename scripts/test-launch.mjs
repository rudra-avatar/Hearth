// Launch Settings and HDMI inputs through the real Luna wrapper with a fake TV. Run: npm test
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const {outputFiles} = await build({
  stdin: {contents: 'export * from "./src/lib/launch"; export {LUNA} from "./src/config/constants";',
    resolveDir: fileURLToPath(new URL('../', import.meta.url)), loader: 'ts'},
  bundle: true, format: 'esm', platform: 'node', write: false
});
const launch = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
const {LUNA} = launch;
const fake = {calls: [], state: {}, replies: []};
const timeout = Symbol('no reply');
globalThis.window = {
  // Replies below are synchronous. If the bridge stays silent, fire the real timeout handler next tick.
  setTimeout: fn => setTimeout(fn, 0), clearTimeout, dispatchEvent: () => true,
  PalmServiceBridge: class {
    call (uri, payload) {
      const params = JSON.parse(payload);
      fake.calls.push({uri, params});
      if (uri === LUNA.appLoadStatus) {
        const {refuse, existing} = fake.state;
        this.onservicecallback(JSON.stringify(refuse ? {returnValue: false} : {exist: existing.includes(params.appId)}));
        return;
      }
      const reply = fake.replies.shift();
      if (reply === timeout) return;
      this.onservicecallback(typeof reply === 'string' ? reply : JSON.stringify(reply ?? {returnValue: true}));
    }
  }
};
let fail = 0;
const eq = (a, b, m) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { fail++; console.log('FAIL', m, JSON.stringify(a), '!=', JSON.stringify(b)); } else console.log('ok  ', m); };
const launched = () => fake.calls.filter((c) => c.uri.indexOf('/launch') !== -1).map((c) => c.params.id);
const reset = (existing, refuse = false) => { fake.calls.length = 0; fake.state.existing = existing; fake.state.refuse = refuse; };

reset(['com.palm.app.settings']);
await launch.launchSystemSettings();
eq(launched(), ['com.palm.app.settings'], 'the usual Settings app is opened when it exists');
reset(['com.webos.app.settings']);
await launch.launchSystemSettings();
eq(launched(), ['com.webos.app.settings'], 'the other known ID is used when only that one exists');
reset([], true);
await launch.launchSystemSettings();
eq(launched(), ['com.palm.app.settings'], 'when the existence check is refused, the usual ID is launched anyway');
reset([]);
await launch.launchSystemSettings();
eq(launched(), ['com.palm.app.settings'], 'when neither exists, the usual ID is tried (the TV then says no)');

// Synthetic EIM replies. A soundbar on HDMI 3 has one player at 3.1.0.0.
const hdmi = n => 'com.webos.app.hdmi' + n;
const bar = {id: 'SIMPLINK', depth: 1, cecpDevType: 5, uniqueId: 5, physicalAddress: 0x3000};
const box = {id: 'SIMPLINK', depth: 2, cecpDevType: 4, uniqueId: 8, physicalAddress: 0x3100, cecPower: 'Off'};
const idOnly = {id: 'uniqueId', value: '8'};
const route = {...idOnly, PhysicalAddress: '3100'};
const denied = {returnValue: false};
function inputs (subList) {
  return {devices: [
    {appId: hdmi(1), subList: [{...box, depth: 1, physicalAddress: 0x1000, cecpDevType: 1}]},
    {appId: hdmi(2), subList: [{...box, depth: 1, physicalAddress: 0x2000}]},
    {appId: hdmi(3), subList, lastUniqueId: 5, connected: false}
  ]};
}
let cases = 0;
async function check (name, status, expected, {id = hdmi(3), params = {}, replies = [], fails = false, asks = []} = {}) {
  fake.calls.length = 0;
  fake.replies = status === null ? [...replies] : [status, ...replies];
  const result = launch.launchApp(id, params);
  if (fails) await assert.rejects(result, undefined, name);
  else await result;
  // asks[i]: that launch lets the TV ask about an update
  const calls = expected.map((p, i) => ({uri: LUNA.launch, params: {id, params: p, ...(asks[i] ? {checkUpdateOnLaunch: true} : {})}}));
  if (status !== null) calls.unshift({uri: LUNA.inputStatus, params: {}});
  assert.deepEqual(fake.calls, calls, name);
  cases++;
}

// Issue #90, LG NANO916NA + SK9Y. Only routing fields from the redacted EIM reply.
// The recorder comes first, and lastUniqueId is unset even though the box is present.
const reported = {returnValue: true, devices: [
  {appId: hdmi(1), subList: [{id: 'URCU'}]},
  {appId: hdmi(2), subList: [{id: 'URCU'}]},
  {appId: hdmi(3), connected: true, lastUniqueId: -1, subList: [
    {id: 'SIMPLINK', depth: 2, cecpDevType: 1, uniqueId: 1, physicalAddress: 12544},
    {id: 'SIMPLINK', depth: 1, cecpDevType: 5, uniqueId: 5, physicalAddress: 12288}
  ]},
  {appId: hdmi(4), subList: []}
]};
await check('select the player behind the SK9Y', reported, [{id: 'uniqueId', value: '1', PhysicalAddress: '3100'}]);
for (const n of [1, 2, 4]) await check('other TV input ' + n, reported, [{}], {id: hdmi(n)});

const status = inputs([bar, box]);
await check('a sleeping player behind the selected soundbar', status, [route]);
await check('device ID reassigned after reconnect', inputs([bar, {...box, uniqueId: '11'}]), [{...route, value: '11'}]);
await check('the address alone identifies the second hop', inputs([{...box, depth: undefined}]), [route]);
for (const cecpDevType of [1, 3, 4, '1', '3', '4', undefined]) {
  const child = {...box, cecpDevType, depth: '2'};
  await check('eligible player type ' + cecpDevType, inputs([bar, child]), [route]);
  await check('ignore remote setup, type ' + cecpDevType, inputs([child, bar, {id: 'URCU'}]), [route]);
}
for (const physicalAddress of ['3.1.0.0', '3100', 12544, '12544', '0x3100'])
  await check('address ' + physicalAddress, inputs([bar, {...box, physicalAddress}]), [route]);
const audio = {...bar, physicalAddress: undefined};
const player = {...box, physicalAddress: undefined};
const noAddress = inputs([audio, player]);
await check('explicit topology without physical addresses', noAddress, [idOnly]);
await check('another port', {devices: [{appId: hdmi(4), subList: [audio, player]}]}, [idOnly], {id: hdmi(4)});

for (const n of [1, 2]) await check('direct source on HDMI ' + n, status, [{}], {id: hdmi(n)});
for (const subList of [
  [], [bar], [player], [bar, null], [bar, {id: 'URCU'}], [bar, {id: 'SIMPLINK'}], undefined, 'broken',
  [bar, box, {...box, uniqueId: 11, physicalAddress: 0x3200}], [bar, {...box, cecpDevType: 5}],
  [bar, {...box, cecpDevType: 0}], [bar, {...box, depth: 1}], [bar, {...box, depth: 3}],
  [bar, {...box, id: 'URCU'}], [audio, {...player, depth: 1}], [audio, player, {...player, depth: 1, uniqueId: 1}]
]) await check('no unambiguous player ' + JSON.stringify(subList), inputs(subList), [{}]);
for (const uniqueId of [-1, 0, 255, '255', 'a', null, undefined, [8], 5])
  await check('invalid or duplicate ID ' + uniqueId, inputs([bar, {...box, uniqueId}]), [{}]);
for (const physicalAddress of [12288, 0x2100, 0x3110, 0, 65535, 'junk', '3.0.0.0'])
  await check('invalid route ' + physicalAddress, inputs([bar, {...box, physicalAddress}]), [{}]);
for (const reply of [denied, 'not JSON', {}, timeout, {devices: [{appId: hdmi(1), subList: [bar, box]}]},
  {devices: [status.devices[2], status.devices[2]]}])
  await check('missing or ambiguous input ' + String(reply), reply, [{}]);

for (const id of ['com.webos.app.livetv', 'com.palm.app.settings', 'com.webos.app.browser'])
  await check('skip discovery for ' + id, null, [{}], {id});
await check('preserve explicit HDMI arguments', null, [idOnly], {params: idOnly});
await check('preserve app arguments', null, [{preset: 2}], {id: 'youtube', params: {preset: 2}, asks: [true]});

// An app with an update waiting: the TV asks about it, and answers the launch only after the question
const app = {id: 'youtube', asks: [true]};
const cancelled = {returnValue: false, errorCode: -313, errorText: 'canceled to launch'};
await check('the TV may ask about an app update', null, [{}], app);
await check('Cancel in the question is not an error', null, [{}], {...app, replies: [cancelled]});
await check('a TV that refuses the question: plain launch', null, [{}, {}], {...app, replies: [denied]});
await check('plain launch refused too', null, [{}, {}], {...app, replies: [denied, denied], fails: true});
await check('address rejected', status, [route, idOnly], {replies: [denied]});
await check('address and ID rejected', status, [route, idOnly, {}], {replies: [denied, denied]});
await check('ID rejected without address', noAddress, [idOnly, {}], {replies: [denied]});
await check('plain launch failure propagates', noAddress, [idOnly, {}], {replies: [denied, denied], fails: true});
await check('no second launch after timeout', status, [route], {replies: [timeout], fails: true});
await check('no third launch after ID timeout', status, [route, idOnly], {replies: [denied, timeout], fails: true});
// While the question is open there is no answer: no error and no second launch, however long it takes
fake.calls.length = 0; fake.replies = [timeout];
const waiting = await Promise.race([launch.launchApp('youtube').then(() => 'opened', () => 'error'), new Promise((r) => setTimeout(r, 50, 'waiting'))]);
eq([waiting, fake.calls.length], ['waiting', 1], 'question still open: no error, no second launch');
console.log('ok  ', cases, 'input and app launch cases');
process.exit(fail ? 1 : 0);
