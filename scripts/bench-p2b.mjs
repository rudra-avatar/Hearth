// p2b: time and CPU of the p2a changes against the build without them, Chromium with CPU slowed 30x (Emulation.setCPUThrottlingRate). Sandbox, NOT a TV.
// Run: build both trees (`npx vite build --outDir <dist>`), serve them (`cd dist-new && python3 -m http.server 8765 &`, `cd dist-old && python3 -m http.server 8766 &`), then
//   node scripts/bench-p2b.mjs <new source root> <old source root> http://localhost:8765 http://localhost:8766 [runs]
// A  hold Right on a Settings stepper row (real UI): config writes, time inside setItem, long tasks, key-to-frame time, CPU task time.
// B  return home with 30 apps and a ~300 KB icon cache (cacheApps / cachedApps of the real apps.ts, bundled with esbuild).
// C  wallpaper change (prepare() of the real wallpaper.ts: draw, snapshot, shrink).
// No memory or heap figures are read (AGENT rule): the freed canvas of idea A is a memory change and is not measured here.
import {chromium} from '/opt/npm-tools/node_modules/playwright/index.mjs';
import {build} from 'esbuild';
import {cpSync, mkdirSync, readFileSync, writeFileSync, rmSync} from 'node:fs';
import {join} from 'node:path';

const [NEWSRC, OLDSRC, NEWURL, OLDURL, RUNS_ARG] = process.argv.slice(2);
if (!NEWSRC || !OLDSRC || !NEWURL || !OLDURL) { console.log('usage: see header'); process.exit(1); }
const RUNS = Number(RUNS_ARG) || 5;
const RATE = 30;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const p95 = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * 0.95))] : 0; };
const r1 = (n) => Math.round(n * 10) / 10;

const browser = await chromium.launch({executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox']});

async function throttled (ctx, page) {
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', {rate: RATE});
  return cdp;
}
const unthrottle = (cdp) => cdp.send('Emulation.setCPUThrottlingRate', {rate: 1});

// ---------- A: hold Right in Settings ----------
async function benchA (url) {
  const ctx = await browser.newContext({viewport: {width: 1920, height: 1080}});
  await ctx.addInitScript(() => {
    window.__w = []; window.__lat = []; window.__long = [];
    const o = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { const t = performance.now(); const r = o.call(this, k, v); window.__w.push([k, String(v).length, performance.now() - t]); return r; };
    new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(e.duration))).observe({entryTypes: ['longtask']});
    window.addEventListener('keydown', (e) => { if (e.key !== 'ArrowRight') return; const t0 = performance.now(); requestAnimationFrame(() => requestAnimationFrame(() => window.__lat.push(performance.now() - t0))); }, true);
    localStorage.setItem('customlauncher-config-v1', JSON.stringify({defaultsV: 1, quietSec: 0}));
  });
  const page = await ctx.newPage();
  await page.goto(url + '/index.html'); await page.waitForSelector('.tile'); await sleep(1500);
  await page.keyboard.press('ArrowLeft'); await sleep(400); await page.keyboard.press('Enter'); await sleep(1300);
  await page.keyboard.press('ArrowRight'); await sleep(500);         // as found by hand: Right on the first row, Down once, then Right changes the saved value
  await page.keyboard.press('ArrowDown'); await sleep(400);
  await page.keyboard.press('ArrowRight'); await sleep(1200);        // a probe step, not counted: it must write the config, else the row is not a stepper
  const probe = await page.evaluate(() => window.__w.filter((x) => x[0] === 'customlauncher-config-v1').length);
  if (!probe) console.log('  WARNING: probe step wrote no config, the stepper row was not found');
  await page.evaluate(() => { window.__w.length = 0; window.__lat.length = 0; window.__long.length = 0; });
  const cdp = await throttled(ctx, page);
  await cdp.send('Performance.enable');
  const m0 = await cdp.send('Performance.getMetrics');
  const STEPS = 30, GAP = 100;                                       // a held key: 10 steps a second for 3 s
  const t0 = Date.now();
  for (let i = 0; i < STEPS; i++) { await page.keyboard.press('ArrowRight'); await sleep(GAP); }
  await sleep(1200);                                                 // lets a waiting save (p2a: 300 ms) land
  const wall = Date.now() - t0;
  const m1 = await cdp.send('Performance.getMetrics');
  const get = (m, n) => (m.metrics.find((x) => x.name === n) || {}).value || 0;
  const res = await page.evaluate(() => ({w: window.__w.filter((x) => x[0] === 'customlauncher-config-v1'), lat: window.__lat, long: window.__long}));
  await unthrottle(cdp);
  const stored = await page.evaluate(() => localStorage.getItem('customlauncher-config-v1'));
  await ctx.close();
  return {
    writes: res.w.length, writeMs: res.w.reduce((s, x) => s + x[2], 0), writeBytes: res.w.reduce((s, x) => s + x[1], 0),
    longN: res.long.length, longMs: res.long.reduce((s, x) => s + x, 0),
    latMed: med(res.lat), latP95: p95(res.lat), latN: res.lat.length,
    taskMs: (get(m1, 'TaskDuration') - get(m0, 'TaskDuration')) * 1000, scriptMs: (get(m1, 'ScriptDuration') - get(m0, 'ScriptDuration')) * 1000,
    wall, finalLen: stored ? stored.length : 0, finalSig: stored
  };
}

// ---------- B / C: the real source files, bundled ----------
function prep (src, tag) {
  const dir = join('/tmp', 'bench-p2b-' + tag);
  rmSync(dir, {recursive: true, force: true}); mkdirSync(dir, {recursive: true});
  cpSync(join(src, 'src'), join(dir, 'src'), {recursive: true});
  const wp = join(dir, 'src/lib/wallpaper.ts');
  writeFileSync(wp, readFileSync(wp, 'utf8').replace(/^function prepare /m, 'export function prepare '));
  writeFileSync(join(dir, 'entry.ts'), "export {cachedApps, cacheApps} from './src/lib/apps';\nexport {prepare} from './src/lib/wallpaper';\n");
  return build({entryPoints: [join(dir, 'entry.ts')], bundle: true, format: 'iife', globalName: 'H', write: false, platform: 'browser', target: 'es2020', logLevel: 'error', banner: {js: 'var __noglob = function () { return {}; };'}, define: {'import.meta.glob': '__noglob'}, loader: {'.woff': 'dataurl', '.woff2': 'dataurl', '.png': 'dataurl', '.svg': 'dataurl', '.jpg': 'dataurl', '.mp4': 'dataurl'}})
    .then((r) => r.outputFiles[0].text);
}

async function benchBC (url, code) {
  const ctx = await browser.newContext({viewport: {width: 1920, height: 1080}});
  const page = await ctx.newPage();
  await page.goto(url + '/__bench_blank__');                         // a 404 page: only the origin (and its localStorage) is needed
  await page.evaluate(() => localStorage.clear());
  await page.addScriptTag({content: code});
  // 30 apps, each with an icon of about 10 KB text in the icon cache (the cache is then about 300 KB)
  await page.evaluate(() => {
    const apps = []; const cache = {};
    for (let i = 0; i < 30; i++) {
      const path = '/usr/palm/applications/app' + i + '/icon.png';
      apps.push({id: 'app.' + i, title: 'App ' + i, iconPath: path, removable: i % 2 === 0});
      cache[path] = 'data:image/png;base64,' + 'A'.repeat(10000 + i);
    }
    localStorage.setItem('launcher-icon-cache-v1', JSON.stringify(cache));
    window.__apps = apps;
    window.__ser = (l) => l.map((a) => ({id: a.id, title: a.title, color: a.color, iconPath: a.iconPath, tvIcon: a.tvIcon, removable: a.removable, iconUrl: a.iconUrl && a.iconUrl.indexOf('data:') === 0 ? undefined : a.iconUrl}));
    const o = Storage.prototype.setItem; window.__sets = [];
    Storage.prototype.setItem = function (k, v) { const t = performance.now(); const r = o.call(this, k, v); window.__sets.push([k, String(v).length, performance.now() - t]); return r; };
    H.cacheApps(window.__apps);                                      // the list a previous start saved
    window.__sets.length = 0;
  });
  const cdp = await throttled(ctx, page);
  // B: 20 returns home: the list is read again (cachedApps reads the icon cache) and saved (cacheApps)
  const B = await page.evaluate(async () => {
    const readT = [], saveT = [];
    for (let i = 0; i < 20; i++) {
      let t = performance.now(); H.cachedApps(); readT.push(performance.now() - t);
      t = performance.now(); H.cacheApps(window.__apps.map((a) => ({...a}))); saveT.push(performance.now() - t);
      await new Promise((r) => setTimeout(r, 5));
    }
    const apps = window.__sets.filter((x) => x[0] === 'customlauncher-apps-v1');
    return {readT, saveT, writes: apps.length, writeMs: apps.reduce((s, x) => s + x[2], 0)};
  });
  // C: 8 wallpaper changes: a 4000x2250 picture is drawn at screen size, snapshotted and shrunk
  await unthrottle(cdp);
  await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 4000; c.height = 2250; const g = c.getContext('2d');
    for (let i = 0; i < 60; i++) { g.fillStyle = `hsl(${i * 6},60%,${30 + (i % 5) * 8}%)`; g.fillRect((i * 97) % 4000, (i * 53) % 2250, 900, 700); }
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
    window.__pic = URL.createObjectURL(blob);
    window.__img = new Image(); await new Promise((r) => { window.__img.onload = r; window.__img.src = window.__pic; });
  });
  await throttled(ctx, page);
  const C = await page.evaluate(async () => {
    const t = [];
    for (let i = 0; i < 8; i++) { const t0 = performance.now(); await H.prepare(window.__pic, window.__img); t.push(performance.now() - t0); }
    return t;
  });
  await ctx.close();
  return {B, C};
}

const fmt = (label, o, n) => console.log(`${label.padEnd(8)}${n}`);
const agg = (list, f) => med(list.map(f));

console.log(`p2b benchmark, CPU slowed ${RATE}x in Chromium (sandbox, not a TV), ${RUNS} runs each, medians`);
const oldCode = await prep(OLDSRC, 'old'); const newCode = await prep(NEWSRC, 'new');
const A = {old: [], new: []}; const BC = {old: [], new: []};
for (let i = 0; i < RUNS; i++) {
  for (const k of ['old', 'new']) {                                 // alternate, so a drifting machine hits both the same
    A[k].push(await benchA(k === 'new' ? NEWURL : OLDURL));
    BC[k].push(await benchBC(k === 'new' ? NEWURL : OLDURL, k === 'new' ? newCode : oldCode));
  }
}
const row = (name, f, unit = '') => console.log(`  ${name.padEnd(46)} old ${String(r1(agg(A.old, f))).padStart(8)}${unit}   new ${String(r1(agg(A.new, f))).padStart(8)}${unit}`);
console.log('\nA  hold Right on a Settings stepper row: 30 steps, one every 100 ms (3 s)');
row('config writes to localStorage', (x) => x.writes);
row('time inside those writes', (x) => x.writeMs, ' ms');
row('bytes written', (x) => x.writeBytes, ' B');
row('long tasks (> 50 ms, throttled)', (x) => x.longN);
row('long task time', (x) => x.longMs, ' ms');
row('key to second frame, median', (x) => x.latMed, ' ms');
row('key to second frame, 95th percentile', (x) => x.latP95, ' ms');
row('main thread task time (CDP TaskDuration)', (x) => x.taskMs, ' ms');
row('script time (CDP ScriptDuration)', (x) => x.scriptMs, ' ms');
console.log('  final saved config identical old/new in every run: ' + (A.old.every((o, i) => o.finalLen === A.new[i].finalLen) ? 'length yes' : 'length NO (see below)') + ` (old ${A.old[0].finalLen} B, new ${A.new[0].finalLen} B)`);

const rowB = (name, f, unit = '') => console.log(`  ${name.padEnd(46)} old ${String(r1(agg(BC.old, f))).padStart(8)}${unit}   new ${String(r1(agg(BC.new, f))).padStart(8)}${unit}`);
console.log('\nB  20 returns home, 30 apps, ~300 KB icon cache (real cachedApps / cacheApps)');
rowB('cachedApps() per call, median of 20', (x) => med(x.B.readT), ' ms');
rowB('cachedApps() per call, slowest of 20', (x) => Math.max(...x.B.readT), ' ms');
rowB('cacheApps() per call, median of 20', (x) => med(x.B.saveT), ' ms');
rowB('app list writes to localStorage (of 20)', (x) => x.B.writes);
rowB('time inside those writes', (x) => x.B.writeMs, ' ms');

console.log('\nC  8 wallpaper changes (4000x2250 JPEG, prepare(): draw, snapshot, shrink)');
rowB('time per change, median', (x) => med(x.C), ' ms');
rowB('time per change, slowest', (x) => Math.max(...x.C), ' ms');
await browser.close();
