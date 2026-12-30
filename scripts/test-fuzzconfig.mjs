// Debug phase (2.2.1): random garbage in every saved setting must never throw in loadConfig / withImportedSettings, and the result
// must keep the type of every default (a launcher that cannot read its own saved settings does not start).   Run: node scripts/test-fuzzconfig.mjs
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {writeFileSync} from 'fs';

const r = await build({entryPoints: [fileURLToPath(new URL('../src/lib/storage.ts', import.meta.url))], bundle: true, format: 'esm', write: false, platform: 'node', logLevel: 'error'});
const outFile = fileURLToPath(new URL('../node_modules/.cache-fuzzconfig-test.mjs', import.meta.url));
writeFileSync(outFile, r.outputFiles[0].text);
const store = {};
globalThis.localStorage = {getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; }};
const s = await import(pathToFileURL(outFile).href);
const KEY = 'customlauncher-config-v1';
let seed = 12345;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const garbage = () => pick([null, 0, -1, 1e9, -1e9, 0.5, 'x', '', '999', 'NaN', true, false, [], [1, 'a', null], {}, {a: 1}, [[]], {x: {y: []}}, '\u0000', 'a'.repeat(5000), Number.MAX_SAFE_INTEGER, -0, '__proto__', {'__proto__': {polluted: 1}}]);
const mutate = (v, depth = 0) => {
	if (v && typeof v === 'object' && !Array.isArray(v) && depth < 3 && rnd() < 0.6) { const o = {}; for (const k of Object.keys(v)) o[k] = rnd() < 0.5 ? mutate(v[k], depth + 1) : v[k]; return o; }
	return garbage();
};
const def = s.loadConfig(); // fresh defaults (store empty)
const keys = Object.keys(def);
let fail = 0, runs = 0;
const shapeOk = (a, b, path) => {
	if (b === null || b === undefined) return true;
	if (a === null && typeof b === 'object') return true; // an optional object (a city, a theme ...) falls back to none
	if (Array.isArray(b)) return Array.isArray(a);
	if (typeof b === 'object') { if (!a || typeof a !== 'object' || Array.isArray(a)) return false; for (const k of Object.keys(b)) { if (k === 'detail' && a[k] === undefined) continue; if (!shapeOk(a[k], b[k], path + '.' + k)) return false; } return true; }
	if (typeof b === 'number') return typeof a === 'number' && Number.isFinite(a);
	return typeof a === typeof b;
};
for (let i = 0; i < 4000; i++) {
	const o = {defaultsV: s.DEFAULTS_VERSION};
	const n = 1 + Math.floor(rnd() * 8);
	for (let j = 0; j < n; j++) { const k = pick(keys); o[k] = mutate(def[k]); }
	let cfg;
	try { store[KEY] = JSON.stringify(o); cfg = s.loadConfig(); } catch (e) { fail++; if (fail < 8) console.log('THROW loadConfig', e.message, JSON.stringify(o).slice(0, 200)); continue; }
	runs++;
	for (const k of Object.keys(o)) if (k !== 'defaultsV' && !((k === 'essentials' || k === 'hiddenIds') && cfg[k] === null) && !shapeOk(cfg[k], def[k], k)) { fail++; if (fail < 12) console.log('SHAPE', k, String(JSON.stringify(cfg[k])).slice(0, 80), 'from', String(JSON.stringify(o[k])).slice(0, 80)); break; }
	try { s.withImportedSettings(def, o); } catch (e) { fail++; if (fail < 8) console.log('THROW import', e.message); }
}
// raw junk in the key itself
for (const raw of ['', '{', 'null', '[]', '"x"', '5', '{"clock":null,"weather":null,"wallpaper":null,"favourites":null,"links":null}', '{"links":[null,5,{"id":1}],"appEdits":{"a":null,"b":5,"c":{"label":5}},"sourceEdits":[]}']) {
	try { store[KEY] = raw; s.loadConfig(); } catch (e) { fail++; console.log('THROW raw', JSON.stringify(raw).slice(0, 60), e.message); }
}
if (({}).polluted) { fail++; console.log('PROTOTYPE POLLUTED'); }
console.log(fail ? `FAIL ${fail}` : `ok   ${runs} random saved-settings loads: no throw, every default keeps its type`);
process.exit(fail ? 1 : 0);
