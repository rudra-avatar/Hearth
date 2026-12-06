// Browser simulation of the LEGACY bundle (webOS 3, Chromium 38 build) in current Chromium: CSS.supports('--a','0') is made to answer false,
// so index.html loads assets/app.legacy.js. Checks: the legacy script is the one loaded, 0 page errors, home row drawn, Right moves, relaunch
// bursts keep the highlight, a seen Home key restarts it, Settings opens. Not an old Chromium: syntax/polyfill problems of that engine are NOT found here.
// Run: `npm run build` (makes app.legacy.js) or `npx vite build && node scripts/legacy.mjs`, serve `dist`, then `node scripts/sim-legacy.mjs http://localhost:8765`.
import {chromium} from '/opt/npm-tools/node_modules/playwright/index.mjs';
const BASE = process.argv[2];
const browser = await chromium.launch({executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox']});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ctx = await browser.newContext({viewport: {width: 1920, height: 1080}});
await ctx.addInitScript(() => {
  window.__hidden = false;
  Object.defineProperty(document, 'hidden', {get: () => window.__hidden, configurable: true});
  const real = window.CSS && CSS.supports ? CSS.supports.bind(CSS) : null;
  CSS.supports = function (a, b) { if (a === '--a') return false; return real ? real.apply(null, arguments) : false; };
  localStorage.setItem('customlauncher-config-v1', JSON.stringify({defaultsV: 1, quietSec: 0}));
});
const page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
const scripts = []; page.on('response', (r) => { if (/assets\/app(\.legacy)?\.js/.test(r.url())) scripts.push(r.url().split('/').pop()); });
await page.goto(BASE + '/index.html');
await page.waitForSelector('.tile', {timeout: 20000});
await sleep(1500);
const idx = () => page.evaluate(() => { const row = document.querySelector('.row--focused') || document.querySelector('.row'); const t = [...row.querySelectorAll('.tile')]; return t.findIndex((x) => x.classList.contains('tile--focused')); });
const results = []; let bad = 0;
const check = (name, ok, detail) => { results.push(`${ok ? 'OK  ' : 'FAIL'} ${name}${detail ? ' (' + detail + ')' : ''}`); if (!ok) bad++; };
check('legacy script loaded, not app.js', scripts.length === 1 && scripts[0] === 'app.legacy.js', scripts.join(','));
const tiles = await page.evaluate(() => document.querySelectorAll('.tile').length);
check('home row drawn', tiles > 3, tiles + ' tiles');
for (let i = 0; i < 4; i++) { await page.keyboard.press('ArrowRight'); await sleep(150); }
const a = await idx();
check('Right x4 moves the highlight', a === 4, 'idx ' + a);
for (let i = 0; i < 3; i++) { await page.evaluate(() => document.dispatchEvent(new Event('webOSRelaunch'))); await sleep(300); }
const b = await idx();
check('relaunch burst without a Home key keeps the highlight', b === a, a + ' -> ' + b);
await page.evaluate(() => { const e = new KeyboardEvent('keydown', {bubbles: true}); Object.defineProperty(e, 'keyCode', {get: () => 773}); window.dispatchEvent(e); document.dispatchEvent(new Event('webOSRelaunch')); });
await sleep(700);
const c = await idx();
check('a seen Home key restarts the highlight', c === 0, 'idx ' + c);
await page.keyboard.press('ArrowLeft'); await sleep(400); await page.keyboard.press('Enter'); await sleep(1500);
const settings = await page.evaluate(() => !!document.querySelector('.settings__title'));
check('Settings opens', settings);
check('0 page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
console.log(results.join('\n'));
await browser.close();
process.exit(bad ? 1 : 0);
