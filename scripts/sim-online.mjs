// p57c simulation (browser, no TV): the online photo slideshow with a mocked wallhaven. Usage: node scripts/sim-online.mjs http://localhost:8765
// Shows: (1) first start with nothing kept = a bundled photo stands in, then an online picture (blob) replaces it at about +45 s and the
// next picture is kept in IndexedDB; (2) a reload shows a kept picture AT ONCE (blob, no bundled stand-in); (3) a network failure keeps the picture.
// playwright: sandbox global install
import {chromium} from '/opt/npm-tools/node_modules/playwright/index.mjs';
const BASE = process.argv[2];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox']});
const ctx = await browser.newContext({viewport: {width: 1920, height: 1080}});
const shot = await ctx.newPage();
const jpegs = [];
for (const c of ['#c33', '#3c3', '#33c', '#cc3']) {
  await shot.setContent(`<body style="margin:0;background:${c}"><div style="width:1920px;height:1080px;background:linear-gradient(${c},#000)"></div></body>`);
  jpegs.push(await shot.screenshot({type: 'jpeg', quality: 80}));
}
await shot.close();
let apiCalls = 0, imgCalls = 0, offline = false;
const cors = {'access-control-allow-origin': '*'};
await ctx.route('https://wallhaven.cc/**', (r) => {
  if (offline) return r.abort('failed');
  apiCalls++;
  const data = [1, 2, 3, 4].map((n) => ({path: `https://w.wallhaven.cc/full/0${n}/wallhaven-${n}.jpg`, file_size: jpegs[n - 1].length}));
  r.fulfill({status: 200, headers: {...cors, 'content-type': 'application/json'}, body: JSON.stringify({data, meta: {}})});
});
await ctx.route('https://w.wallhaven.cc/**', (r) => {
  if (offline) return r.abort('failed');
  imgCalls++;
  const n = Number((/wallhaven-(\d)/.exec(r.request().url()) || [0, 1])[1]);
  r.fulfill({status: 200, headers: {...cors, 'content-type': 'image/jpeg'}, body: jpegs[n - 1]});
});
const config = {defaultsV: 1, background: 'online-show', onlineCategory: 'nature', wallpaper: {mode: 'gradient', fit: 'fill', intervalSec: 60, shuffle: true}};
await ctx.addInitScript((c) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('customlauncher-config-v1', JSON.stringify(c)); sessionStorage.setItem('seeded', '1'); } }, config);
const layers = (p) => p.evaluate(() => Array.from(document.querySelectorAll('.wallpaper__layer')).map((l) => (l.style.backgroundImage || '').slice(0, 30) + (l.classList.contains('wallpaper__layer--on') ? ' [on]' : '')));
const kept = (p) => p.evaluate(() => new Promise((res) => { const q = indexedDB.open('hearth-online-v1', 1); q.onerror = () => res('no db'); q.onsuccess = () => { try { const tx = q.result.transaction('pictures'); const s = tx.objectStore('pictures'); const out = {}; s.getAllKeys().onsuccess = (e) => { out.keys = e.target.result; }; tx.oncomplete = () => res(JSON.stringify(out)); } catch (e) { res('err ' + e); } }; }));
const errs = [];
const page = await ctx.newPage();
page.on('pageerror', (e) => errs.push(String(e)));
await page.goto(BASE + '/index.html');
await page.waitForSelector('.tile');
await sleep(3000);
console.log('1a start, nothing kept   :', JSON.stringify(await layers(page)), 'api', apiCalls, 'img', imgCalls);
await sleep(52000);
console.log('1b after about 55 s      :', JSON.stringify(await layers(page)), 'api', apiCalls, 'img', imgCalls);
await sleep(6000);
console.log('1c kept in the database  :', await kept(page));
await page.reload();
await page.waitForSelector('.tile');
await sleep(2500);
console.log('2  after reload          :', JSON.stringify(await layers(page)), '(blob = kept picture at once)');
offline = true;
await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
await sleep(1500);
console.log('3  offline, picture stays:', JSON.stringify(await layers(page)));
console.log('page errors:', JSON.stringify(errs));
await browser.close();
