// p2a (ideas from the hustlergt fork): wallpaper canvas freed, app list write skipped when unchanged, icon cache parsed once,
// Settings saves debounced (saveConfigSoon / flushConfig).   Run: npm test
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
let fail = 0;
const ok = (c, m) => { if (!c) { fail++; console.log('FAIL', m); } else console.log('ok  ', m); };
const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');

// a tiny localStorage that counts writes, a fake window with timers and listeners
const store = {}; const writes = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); writes[k] = (writes[k] || 0) + 1; },
  removeItem: (k) => { delete store[k]; }
};
const timers = []; let now = 0;
const listeners = {};
globalThis.window = {
  setTimeout: (fn, ms) => { timers.push({fn, at: now + ms}); return timers.length; },
  clearTimeout: (id) => { if (timers[id - 1]) timers[id - 1].fn = null; },
  addEventListener: (t, fn) => { (listeners[t] = listeners[t] || []).push(fn); },
  localStorage: globalThis.localStorage
};
globalThis.document = {hidden: false, addEventListener: (t, fn) => { (listeners['doc:' + t] = listeners['doc:' + t] || []).push(fn); }};
const advance = (ms) => { now += ms; timers.filter((t) => t.fn && t.at <= now).forEach((t) => { const f = t.fn; t.fn = null; f(); }); };

const out = fileURLToPath(new URL('../node_modules/.cache-p2a-test.mjs', import.meta.url));
await build({entryPoints: [fileURLToPath(new URL('../src/lib/storage.ts', import.meta.url))], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'error'});
const s = await import(pathToFileURL(out).href);
const KEY = 'customlauncher-config-v1';
const base = s.loadConfig();
const n0 = writes[KEY] || 0;
// holding an arrow: many changes, one write after 300 ms
for (let i = 0; i < 10; i++) { s.saveConfigSoon({...base, iconGap: 10 + i}); advance(20); }
ok((writes[KEY] || 0) === n0, 'no write while the presses go on');
advance(400);
ok((writes[KEY] || 0) === n0 + 1, 'one write after the presses stop');
ok(JSON.parse(store[KEY]).iconGap === 19, 'the last value is the one saved');
// leaving: hidden flushes at once
s.saveConfigSoon({...base, iconGap: 33});
document.hidden = true; (listeners['doc:visibilitychange'] || []).forEach((f) => f());
ok(JSON.parse(store[KEY]).iconGap === 33, 'hidden writes a waiting save at once');
// pagehide
s.saveConfigSoon({...base, iconGap: 34});
(listeners.pagehide || []).forEach((f) => f());
ok(JSON.parse(store[KEY]).iconGap === 34, 'pagehide writes a waiting save at once');
// loadConfig reads the newest settings
s.saveConfigSoon({...base, iconGap: 130});          // 50-200 in steps of 10: loadConfig clamps other values
ok(s.loadConfig().iconGap === 130, 'loadConfig flushes a waiting save first');
// a direct save replaces a waiting one and nothing is written twice later
s.saveConfigSoon({...base, iconGap: 40});
s.saveConfig({...base, iconGap: 41});
const w = writes[KEY]; advance(1000);
ok(writes[KEY] === w && JSON.parse(store[KEY]).iconGap === 41, 'a direct save replaces the waiting one');
ok(s.saveConfigVerified({...base, iconGap: 42}), 'saveConfigVerified still reads back what it wrote');

// source checks for the other three changes
const wp = src('lib/wallpaper.ts');
ok(/function freeCanvas[\s\S]{0,200}width = 0[\s\S]{0,60}height = 0/.test(wp), 'wallpaper: canvas set to 0x0');
ok((wp.match(/freeCanvas\(/g) || []).length === 3, 'wallpaper: freed on every path (catch, no resize, after toBlob)');
const ap = src('lib/apps.ts');
ok(/if \(text === savedApps\) return;/.test(ap), 'apps: an unchanged list is not written');
ok(/if \(!iconMemo\)/.test(ap) && (/return \{\.\.\.iconMemo\}/.test(ap) || (/function readIconCache\s*\(\s*copy\s*=\s*true\s*\)/.test(ap) && /return copy \? \{\.\.\.iconMemo\} : iconMemo/.test(ap))) && /loadIconsWith[\s\S]{0,120}readIconCache\(\)/.test(ap), 'apps: icon cache parsed once, writers get a copy');
ok(/iconMemo = null;/.test(ap), 'apps: a failed write drops the memo');
ok(/saveConfigSoon\(next\)/.test(src('app.tsx')), 'app: Settings changes use saveConfigSoon');
if (fail) { console.log(fail + ' failed'); process.exit(1); }
