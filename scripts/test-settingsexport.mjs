// p27 (W-C, W-F): settings import goes through the loadConfig sanitiser and never copies TV-state values.   Run: node scripts/test-settingsexport.mjs
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {writeFileSync} from 'fs';

const r = await build({entryPoints: [fileURLToPath(new URL('../src/lib/storage.ts', import.meta.url))], bundle: true, format: 'esm', write: false, platform: 'node', logLevel: 'error'});
const outFile = fileURLToPath(new URL('../node_modules/.cache-settingsexport-test.mjs', import.meta.url));
writeFileSync(outFile, r.outputFiles[0].text);
const store = {};
globalThis.localStorage = {getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; }};
const s = await import(pathToFileURL(outFile).href);
const KEY = 'customlauncher-config-v1';
let fail = 0;
const eq = (a, b, m) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { fail++; console.log('FAIL', m, JSON.stringify(a), '!=', JSON.stringify(b)); } else console.log('ok  ', m); };

// this TV's current settings: installs present
store[KEY] = JSON.stringify({defaultsV: s.DEFAULTS_VERSION, replaceHome: true, homeApp: true, powerOnApp: 'com.x.app', screensaver: false, keepReady: true, samHome: true, theme: 'black'});
const cur = s.loadConfig();

// not an object: refused
eq([null, 5, 'x', [1], undefined].map((v) => s.withImportedSettings(cur, v)), [null, null, null, null, null], 'import: a non-object is refused');

// a foreign file: bad types, out-of-range numbers, unknown keys, TV-state values, old defaultsV
const foreign = {defaultsV: 0, replaceHome: false, homeApp: false, powerOnApp: 'org.y', screensaver: true, keepReady: false, samHome: false, remoteModel: 'magic-2021', videoWall: true,
	theme: 'grey', favourites: ['a', 'b', 7], iconScale: 999, evil: 1, clock: {size: 12, weight: 999}, weather: 'junk', wallpaper: 'junk'};
const imp = s.withImportedSettings(cur, foreign);
eq([imp.replaceHome, imp.homeApp, imp.powerOnApp, imp.screensaver, imp.keepReady, imp.samHome], [true, true, 'com.x.app', false, true, true], 'import: TV-state switches keep this TV\'s values (W-F)');
eq([imp.remoteModel, imp.videoWall], [cur.remoteModel, cur.videoWall], 'import: remote model and video wallpaper stay');
eq([imp.theme, imp.favourites], ['grey', ['a', 'b']], 'import: look and favourites are taken, non-strings dropped');
eq([imp.iconScale, imp.clock.size, imp.clock.weight, imp.weather.on, imp.wallpaper.mode], [140, 80, 400, false, 'gradient'], 'import: numbers clamped, bad nested values fall back (W-C)');
eq(imp.evil, undefined, 'import: unknown keys are dropped');
eq(imp.defaultsV, s.DEFAULTS_VERSION, 'import: defaultsV is current, so the next load does not reset the look');

// saved and loaded again: the look survives
store[KEY] = JSON.stringify(imp);
eq(s.loadConfig().theme, 'grey', 'import: saved result loads with the imported look');

// round trip: export then import on the same TV changes nothing
const again = s.withImportedSettings(cur, JSON.parse(JSON.stringify(cur)));
eq(again, cur, 'import: export then import on the same TV is the identity');

// the reset still keeps the same fields (set unchanged by p27)
const reset = s.withDefaultLook({...cur, favourites: ['z'], theme: 'grey'});
eq([reset.favourites, reset.theme, reset.replaceHome, reset.powerOnApp, reset.textSize], [['z'], 'black', true, 'com.x.app', cur.textSize], 'reset: apps and TV state kept, look back to default');

// p29 (#63): clock weight Thin (200) is saved and loaded back (the sanitiser used to reset it to Regular)
store[KEY] = JSON.stringify({defaultsV: s.DEFAULTS_VERSION, clock: {weight: 200}});
eq(s.loadConfig().clock.weight, 200, 'loadConfig keeps clock weight 200 (Thin)');
store[KEY] = JSON.stringify({defaultsV: s.DEFAULTS_VERSION, clock: {weight: 250}});
eq(s.loadConfig().clock.weight, 400, 'loadConfig still resets a weight that is not a step');

console.log(fail ? `${fail} FAILED` : 'all ok');
process.exit(fail ? 1 : 0);
