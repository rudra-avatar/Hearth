// Tests for p3 (date formats, number keys switch) and p4 (update notice helpers).   Run: npm test
import {build} from 'esbuild';
import {writeFileSync} from 'node:fs';
const mk = async (src, name) => {
  const r = await build({entryPoints: [new URL(src, import.meta.url).pathname], bundle: true, format: 'esm', write: false, platform: 'node', logLevel: 'error'});
  const out = new URL(`../node_modules/.cache-${name}-test.mjs`, import.meta.url).pathname;
  writeFileSync(out, r.outputFiles[0].text);
  return import(out);
};
const store = {};
globalThis.localStorage = {getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; }};
const clock = await mk('../src/lib/clock.ts', 'p3clock');
const notice = await mk('../src/lib/updatenotice.ts', 'p4notice');
const s = await mk('../src/lib/storage.ts', 'p3p4storage');
let fail = 0;
const eq = (a, b, m) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { fail++; console.log('FAIL', m, JSON.stringify(a), '!=', JSON.stringify(b)); } else console.log('ok  ', m); };

// p3: date formats (Friday 13 November 2026; Thursday 5 March 2026)
const fri = new Date(2026, 10, 13), thu = new Date(2026, 2, 5);
const f = (d, id) => clock.formatDate(d, id);
eq(f(fri, 'full'), 'Friday, 13 November 2026', 'full date (the earlier look)');
eq(f(fri, undefined), 'Friday, 13 November 2026', 'no format = the earlier look');
eq(f(fri, 'nope'), 'Friday, 13 November 2026', 'unknown format = the earlier look');
eq(f(fri, 'dayMonth'), '13 November', 'day and month');
eq(f(fri, 'dots'), '13.11.2026', 'dots');
eq(f(fri, 'dmy'), '13/11/2026', 'day/month/year');
eq(f(fri, 'mdy'), '11/13/2026', 'month/day/year');
eq(f(fri, 'iso'), '2026-11-13', 'ISO');
eq(f(fri, 'short'), 'Fri 13 Nov', 'short with names');
eq(f(thu, 'dots'), '05.03.2026', 'numbers are padded');
eq(f(thu, 'short'), 'Thu 5 Mar', 'short keeps the day unpadded');
eq(Array.from(clock.DATE_FORMATS), ['full', 'dayMonth', 'dots', 'dmy', 'mdy', 'iso', 'short'], 'the format list');

// p3/p4: saved settings
store['customlauncher-config-v1'] = JSON.stringify({defaultsV: 1});
let c = s.loadConfig();
eq([c.clock.dateFormat, c.numberKeys, c.updateNotify], ['full', false, false], 'saved settings from before p3/p4 read: full date, both switches Off');
eq([s.DEFAULT_CONFIG.clock.dateFormat, s.DEFAULT_CONFIG.numberKeys, s.DEFAULT_CONFIG.updateNotify], ['full', false, false], 'new installs: same defaults');
store['customlauncher-config-v1'] = JSON.stringify({defaultsV: 1, numberKeys: true, updateNotify: true, clock: {dateFormat: 'iso'}});
c = s.loadConfig();
eq([c.clock.dateFormat, c.numberKeys, c.updateNotify], ['iso', true, true], 'saved values load');
store['customlauncher-config-v1'] = JSON.stringify({defaultsV: 1, numberKeys: 'yes', clock: {dateFormat: 'xx'}});
c = s.loadConfig();
eq([c.clock.dateFormat, c.numberKeys], ['full', false], 'bad values fall back');

// p4: update notice state
const DAY = 24 * 3600 * 1000;
eq(notice.parseNoticeState(null), {checkedAt: 0, notified: ''}, 'no state');
eq(notice.parseNoticeState('{bad'), {checkedAt: 0, notified: ''}, 'unreadable state');
eq(notice.parseNoticeState('{"checkedAt":5,"notified":"2.2.2"}'), {checkedAt: 5, notified: '2.2.2'}, 'saved state');
eq(notice.parseNoticeState('{"checkedAt":"x","notified":"<b>"}'), {checkedAt: 0, notified: ''}, 'bad fields dropped');
eq(notice.noticeDue({checkedAt: 0, notified: ''}, 1000), true, 'never checked: due');
eq(notice.noticeDue({checkedAt: 1000, notified: ''}, 1000 + DAY - 1), false, 'a day not over: not due');
eq(notice.noticeDue({checkedAt: 1000, notified: ''}, 1000 + DAY), true, 'a day over: due');
eq(notice.noticeDue({checkedAt: 5000, notified: ''}, 1000), true, 'clock went back: due');
notice.saveNoticeState({checkedAt: 7, notified: '2.3.0'});
eq(notice.readNoticeState(), {checkedAt: 7, notified: '2.3.0'}, 'state round trip');

console.log(fail ? `${fail} FAILED` : 'all ok');
process.exit(fail ? 1 : 0);
