// Tests for the Home Assistant parts that need no network (src/lib/ha.ts).   Run: npm test
import {build} from 'esbuild';
const out = new URL('../node_modules/.cache-ha-test.mjs', import.meta.url).pathname;
await build({entryPoints: [new URL('../src/lib/ha.ts', import.meta.url).pathname], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'error'});
const store = {};
globalThis.localStorage = {getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; }};
const h = await import(out);
let fail = 0;
const eq = (a, b, m) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { fail++; console.log('FAIL', m, JSON.stringify(a), '!=', JSON.stringify(b)); } else console.log('ok  ', m); };

eq(h.cleanHaUrl('192.168.1.20:8123'), 'http://192.168.1.20:8123', 'a bare address gets http://');
eq(h.cleanHaUrl(' HTTPS://Home.Example.org/lovelace/0 '), 'https://home.example.org', 'scheme and host lower case, a pasted path dropped');
eq(h.cleanHaUrl('homeassistant.local:8123/'), 'http://homeassistant.local:8123', 'a trailing slash is dropped');
eq([h.cleanHaUrl('ftp://x'), h.cleanHaUrl('a b'), h.cleanHaUrl(''), h.cleanHaUrl(5)], ['', '', '', ''], 'not an address');
eq(h.socketUrl('https://ha.example.org'), 'wss://ha.example.org/api/websocket', 'https becomes wss');

eq(h.readHa(), null, 'nothing saved');
h.writeHa({url: 'http://10.0.0.2:8123', token: 'abc', clock: ['sensor.t', 'bad id', 7], row: [], notify: ['event.door']});
eq(h.readHa(), {url: 'http://10.0.0.2:8123', token: 'abc', clock: ['sensor.t'], row: [], notify: ['event.door']}, 'saved setup read back, bad ids dropped');
store['hearth-ha-v1'] = '{"url":"nope nope","token":"x"}';
eq(h.readHa(), null, 'a broken saved address reads as not set up');
h.writeHa(null);
eq(h.readHa(), null, 'forget');

let s = h.applyEntities({}, {a: {'sensor.t': {s: '21.46', a: {friendly_name: 'Living room', unit_of_measurement: '°C'}}, 'binary_sensor.bell': {s: 'off', a: {}}}});
eq(Object.keys(s).sort(), ['binary_sensor.bell', 'sensor.t'], 'added entities');
const before = s;
s = h.applyEntities(s, {c: {'sensor.t': {'+': {s: '22', a: {icon: 'x'}}}, 'binary_sensor.bell': {'-': {a: ['device_class']}}, 'sensor.unknown': {'+': {s: '1'}}}});
eq([s['sensor.t'].state, s['sensor.t'].attrs.friendly_name, s['sensor.t'].attrs.icon], ['22', 'Living room', 'x'], 'a change keeps the attributes it does not name');
eq(before['sensor.t'].state, '21.46', 'the old states are not changed');
eq(s['sensor.unknown'], undefined, 'a change to an entity never added is ignored');
s = h.applyEntities(s, {c: {'sensor.t': {'+': {a: {icon: 'y'}}}}});
eq(s['sensor.t'].state, '22', 'an attribute-only change keeps the state');
eq(Object.keys(h.applyEntities(s, {r: ['sensor.t']})), ['binary_sensor.bell'], 'removed entity');
eq(h.applyEntities(s, 'garbage'), s, 'garbage changes nothing');
eq(h.fromStates([{entity_id: 'light.a', state: 'on', attributes: {friendly_name: 'Lamp'}}, {entity_id: 'BAD'}, 3]).map((e) => e.id), ['light.a'], 'get_states reply');

const ent = (id, state, attrs = {}) => ({id, state, attrs});
eq(h.haValue(ent('sensor.t', '21.46', {unit_of_measurement: '°C'})), '21.5 °C', 'number rounded, unit after a space');
eq(h.haValue(ent('sensor.h', '48', {unit_of_measurement: '%'})), '48%', 'percent sticks to the number');
eq([h.haValue(ent('light.a', 'on')), h.haValue(ent('light.a', 'off'))], ['On', 'Off'], 'on and off are translated');
eq([h.haValue(ent('sensor.x', 'unavailable')), h.haValue(ent('event.door', '2026-12-20T10:00:00', {event_type: 'ring'}))], ['–', 'ring'], 'unavailable, and an event shows its type');
eq(h.haValue(ent('sensor.v', '1.5')), '1.5', 'one decimal is kept');
eq(h.haName(ent('sensor.x', '1')), 'sensor.x', 'no friendly name: the id');

const st = {'sensor.a': ent('sensor.a', '1', {friendly_name: 'A'}), 'sensor.b': ent('sensor.b', '2', {friendly_name: 'B'}), 'sensor.c': ent('sensor.c', '3', {friendly_name: 'C'}), 'sensor.d': ent('sensor.d', '4', {friendly_name: 'D'})};
eq(h.clockLines(['sensor.a', 'sensor.missing', 'sensor.b', 'sensor.c', 'sensor.d'], st), ['A 1  ·  B 2  ·  C 3', 'D 4'], 'clock lines: three to a line, unknown entities left out');

eq(h.tileService(ent('scene.movie', 'x')), ['scene', 'turn_on'], 'a scene is turned on');
eq(h.tileService(ent('light.a', 'on')), ['homeassistant', 'toggle'], 'a light is toggled');
eq(h.tileService(ent('vacuum.r', 'cleaning')), ['vacuum', 'return_to_base'], 'a cleaning vacuum goes home');
eq(h.LIST_DOMAINS.row.indexOf('lock'), -1, 'locks are never on the row');
const tile = h.haTile('light.a', {'light.a': ent('light.a', 'on', {friendly_name: 'Lamp'})});
eq([tile.key, tile.label, tile.glyph, tile.note, tile.disconnected], ['ha:light.a', 'Lamp', 'bulb', 'On', false], 'a row tile');
eq([h.haTile('light.x', {}).disconnected, h.haTile('light.x', {}).note], [true, '–'], 'an entity not heard of yet is greyed out');
const scene = h.haTile('scene.movie', {'scene.movie': ent('scene.movie', 'unknown', {friendly_name: 'Movie'})});
eq([scene.note, scene.disconnected], [undefined, false], 'a scene never used yet: no state line, not greyed out');
eq(h.haTile('light.a', {'light.a': ent('light.a', 'unavailable')}).disconnected, true, 'an unavailable light is greyed out');

eq(h.shouldNotify(undefined, ent('binary_sensor.bell', 'on')), false, 'the first state is not a change');
eq(h.shouldNotify(ent('binary_sensor.bell', 'off'), ent('binary_sensor.bell', 'on')), true, 'doorbell pressed');
eq(h.shouldNotify(ent('binary_sensor.bell', 'on'), ent('binary_sensor.bell', 'off')), false, 'doorbell released: quiet');
eq(h.shouldNotify(ent('sensor.washer', 'running'), ent('sensor.washer', 'finished')), true, 'any change of a sensor');
eq(h.shouldNotify(ent('sensor.washer', 'unavailable'), ent('sensor.washer', 'idle')), false, 'coming back online is quiet');
eq(h.shouldNotify(ent('event.door', 'unknown'), ent('event.door', '2026-12-20T10:00:00')), true, 'the first event after HA started counts');
eq(h.shouldNotify(ent('camera.door', 'idle'), ent('camera.door', 'streaming')), false, 'a camera never pops up by itself');

const setup = {url: 'http://ha:8123', token: 't', clock: [], row: [], notify: ['binary_sensor.bell', 'camera.door']};
eq(h.cameraUrl(setup, {'camera.door': ent('camera.door', 'idle', {entity_picture: '/api/camera_proxy/camera.door?token=k'})}), 'http://ha:8123/api/camera_proxy/camera.door?token=k', 'camera picture address');
eq(h.cameraUrl(setup, {'camera.door': ent('camera.door', 'idle', {entity_picture: 'https://evil.example/x.jpg'})}), '', 'only HA\'s own picture address');

console.log(fail ? `${fail} FAILED` : 'all ok');
process.exit(fail ? 1 : 0);
