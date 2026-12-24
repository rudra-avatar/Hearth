// d5: the settings screenshots with a stand-in for the TV service (rooted rows, app and input lists). Paths at the top are those of the agent machine.
// p33d: screenshots of the features new since 2.0.0 for README / guide / Reddit, from the browser simulation (Playwright + Chromium, no TV).
// Only bundled wallpapers (public/wallpapers) and apps with a bundled icon (config/catalog.ts: entries with `icon`); catalogue apps that would show only a
// letter, and the duplicate Apple TV / Plex entries, are hidden through `hiddenIds`. Nothing is faked: screens that need TV data (Map additional keys, Check
// for updates, Undo confirm, weather) are not shot because a browser shows only their empty or error state.
// Run: `npx vite build`, serve dist (`cd dist && python3 -m http.server 8765 &`), then
//   node scripts/sim-shots.mjs http://localhost:8765 <outdir> [shot ...]      (default: all). Output: <outdir>/<name>.jpg, 1920x1080.
import {chromium} from '/tmp/pw/node_modules/playwright-core/index.mjs';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
const BASE = process.argv[2];
const OUT = process.argv[3] || '/tmp/shots-new';
const ALL = ['home', 'settings-essentials', 'essentials-edit', 'help-icon-size', 'help-saver', 'help-scroll-speed', 'settings-thai', 'cities-thailand', 'wallpaper-help'];
const WANT = process.argv.slice(4).length ? process.argv.slice(4) : ALL;
mkdirSync(OUT, {recursive: true});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// catalogue apps without a bundled icon (they would show a letter) and the two duplicate entries
const cat = readFileSync('/home/claude/launcher/src/config/catalog.ts', 'utf8');
const NO_ICON = [...cat.matchAll(/\{id: '([^']+)', title: '[^']+'(?:, color: '[^']+')?\}/g)].map((m) => m[1]).concat(['com.apple.tv', 'plex']);
const PHOTO = 'photo-02';
const browser = await chromium.launch({executablePath: process.env.CHROME, args: ['--no-sandbox']});

const POINTS = [...cat.matchAll(/\{id: '([^']+)', title: '([^']+)'/g)].filter((m) => !NO_ICON.includes(m[1])).map((m) => ({id: m[1], title: m[2], removable: true}));
async function open (config) {
  const ctx = await browser.newContext({viewport: {width: 1920, height: 1080}});
  await ctx.addInitScript(({config, POINTS}) => {
    window.__hidden = false;
    window.PalmServiceBridge = function () { this.call = (uri, params) => setTimeout(() => {
      let r = {returnValue: true, stdoutString: ''};
      if (/listLaunchPoints/.test(params)) r = {returnValue: true, stdoutString: JSON.stringify({launchPoints: POINTS})};
      if (/getAllInputStatus/.test(uri)) r = {returnValue: true, devices: [1, 2, 3].map((n) => ({id: 'HDMI_' + n, appId: 'com.webos.app.hdmi' + n, label: 'HDMI ' + n, connected: n === 1}))};
      this.onservicecallback && this.onservicecallback(JSON.stringify(r)); }, 30); this.cancel = () => {}; };
    Object.defineProperty(document, 'hidden', {get: () => window.__hidden, configurable: true});
    localStorage.setItem('customlauncher-config-v1', JSON.stringify(Object.assign({defaultsV: 1, quietSec: 0, showDebug: false, language: 'en'}, config || {})));
  }, {config, POINTS});
  const page = await ctx.newPage();
  page.errs = [];
  page.on('pageerror', (e) => page.errs.push(String(e)));
  await page.goto(BASE + '/index.html');
  await page.waitForSelector('.tile', {timeout: 20000});
  await sleep(2500);
  page.ctx = ctx;
  return page;
}
const key = async (page, k, n = 1, gap = 150) => { for (let i = 0; i < n; i++) { await page.keyboard.press(k); await sleep(gap); } };
// the footer line `Hearth 2.1.6 · Root: checking…` only reads like that in a browser (no TV to ask): hidden in the shots, nothing else is changed
const snap = async (page, name) => { await page.addStyleTag({content: '.settings__about{visibility:hidden}'}); return page.screenshot({path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 88}); };
const settingsOpen = (page) => page.evaluate(() => !!document.querySelector('.screen--settings'));
async function openSettings (page) { await key(page, 'ArrowLeft', 1, 400); await key(page, 'Enter', 1, 1500); if (!(await settingsOpen(page))) throw new Error('Settings did not open'); }
const focusedRow = (page) => page.evaluate(() => { const f = document.querySelector('.settings .option--focused'); const t = (el) => (el ? el.textContent.trim() : ''); return f ? {label: t(f.querySelector('.option__label')), group: f.classList.contains('option--group'), open: f.classList.contains('option--open')} : null; });
async function findRow (page, re, max = 90) {
  await key(page, 'ArrowDown', 1, 250);
  for (let i = 0; i < max; i++) {
    const r = await focusedRow(page);
    if (!r) return null;
    if (re.test(r.label)) return r;
    if (r.group && !r.open) await key(page, 'Enter', 1, 250);
    await key(page, 'ArrowDown', 1, 150);
  }
  return null;
}
const base = {background: PHOTO, hiddenIds: NO_ICON};
const tab = (n) => key(page_, 'ArrowRight', n, 450);
let page_ = null;

const T = {};
const hold = async (p) => { await p.keyboard.down('Enter'); await sleep(1100); await p.keyboard.up('Enter'); await sleep(900); };
const tabTo = async (p, n) => { await openSettings(p); if (n) await key(p, 'ArrowRight', n, 500); };
const groupShot = async (p, n, re, name) => { await tabTo(p, n); await key(p, 'ArrowDown', 1, 400);
  for (let i = 0; i < 20; i++) { const r = await focusedRow(p); if (r && re.test(r.label)) { if (!r.open) await key(p, 'Enter', 1, 700); break; } await key(p, 'ArrowDown', 1, 200); }
  await key(p, 'ArrowDown', 1, 500); await sleep(500); await snap(p, name); };
T['settings-apps'] = async (p) => { await tabTo(p, 0); await sleep(800); await snap(p, 'settings-apps'); };
T['settings-essentials'] = async (p) => { await tabTo(p, 1); await key(p, 'ArrowDown', 1, 700); await snap(p, 'settings-essentials'); };
T['essentials-edit'] = async (p) => { await tabTo(p, 1); const r = await findRow(p, /^(Edit Essentials|Add\/edit)/); if (!r) throw new Error('no edit row'); await key(p, 'Enter', 1, 900); await snap(p, 'essentials-edit'); };
T['settings-theme'] = (p) => groupShot(p, 2, /^Theme$/i, 'settings-theme');
T['settings-icons'] = (p) => groupShot(p, 2, /^Icons$/i, 'settings-icons');
T['settings-home-row'] = (p) => groupShot(p, 2, /^Home row$/i, 'settings-home-row');
T['settings-widget'] = (p) => groupShot(p, 3, /^Widget look$/i, 'settings-widget');
T['settings-saver'] = async (p) => { await tabTo(p, 5); await key(p, 'ArrowDown', 1, 700); await snap(p, 'settings-saver'); };
T['settings-system'] = (p) => groupShot(p, 6, /^Remote control$/i, 'settings-system');
T['help-icon-size'] = async (p) => { await tabTo(p, 2); const r = await findRow(p, /^Icon size/); if (!r) throw new Error('no row'); await sleep(700); await snap(p, 'help-icon-size'); };
T['help-scroll-speed'] = async (p) => { await tabTo(p, 2); const r = await findRow(p, /scroll speed/i); if (!r) throw new Error('no row'); await sleep(700); await snap(p, 'help-scroll-speed'); };
T['cities-thailand'] = async (p) => { await tabTo(p, 3); const r = await findRow(p, /^Weather: city$/); if (!r) throw new Error('no row (weather off)'); await key(p, 'Enter', 1, 900);
  for (let i = 0; i < 40; i++) { const t = await p.evaluate(() => { const f = document.querySelector('.picker__row--focused'); return f ? f.textContent.trim() : ''; }); if (/^Thailand/.test(t)) break; await key(p, 'ArrowDown', 1, 120); } await sleep(500); await snap(p, 'cities-thailand'); };
T['wallpaper-picker'] = async (p) => { await tabTo(p, 4); await key(p, 'ArrowDown', 1, 400); await key(p, 'Enter', 1, 1500); await snap(p, 'wallpaper-picker'); };
T['app-menu'] = async (p) => { await sleep(500); await key(p, 'ArrowRight', 1, 300); await hold(p); await snap(p, 'app-menu'); };
T['edit-app-icon'] = async (p) => { await tabTo(p, 0); await key(p, 'ArrowDown', 3, 250); await hold(p); await key(p, 'ArrowDown', 1, 500); await snap(p, 'edit-app-icon'); };
T['edit-source-icon'] = async (p) => { await tabTo(p, 0); const has = () => p.evaluate(() => (document.querySelector('.settings [class*="focused"]') || {}).textContent || '');
  await key(p, 'ArrowDown', 1, 300); for (let i = 0; i < 6; i++) { if (/Sources/i.test(await has())) break; await key(p, 'ArrowRight', 1, 250); } await key(p, 'ArrowDown', 2, 300); await hold(p); await key(p, 'ArrowDown', 1, 500); await snap(p, 'edit-source-icon'); };
T['remote-home-button'] = async (p) => { await tabTo(p, 6); const r = await findRow(p, /^Map home button/); if (!r) throw new Error('no row'); await key(p, 'Enter', 1, 1500); await key(p, 'Enter', 1, 2500); await snap(p, 'remote-home-button'); };
T['remote-extra-keys'] = async (p) => { await tabTo(p, 6); const r = await findRow(p, /^Map additional keys/); if (!r) throw new Error('no row'); await key(p, 'Enter', 1, 1500); await key(p, 'Enter', 1, 1500); await snap(p, 'remote-extra-keys'); };
const CONFIG = {'cities-thailand': {weather: {on: true}}};
const log = [];
for (const name of (process.argv.length > 4 ? WANT : Object.keys(T))) {
  let p = null;
  try {
    p = await open(Object.assign({}, base, CONFIG[name] || {}));
    page_ = p;
    await Promise.race([T[name](p), sleep(60000).then(() => { throw new Error('watchdog'); })]);
    log.push(`ok   ${name}${p.errs.length ? ' (page errors: ' + p.errs.join(' | ') + ')' : ''}`);
  } catch (e) { log.push(`FAIL ${name}: ${e.message}`); }
  if (p) await p.ctx.close();
}
await browser.close();
console.log(log.join('\n'));
console.log(`hidden for no icon: ${NO_ICON.length} ids`);
writeFileSync(`${OUT}/report.txt`, log.join('\n') + '\n');
