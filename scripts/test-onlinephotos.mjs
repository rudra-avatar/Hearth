// Tests for src/lib/onlinephotos.ts (the online photo slideshow's search address, reply parsing and picture queue).   Run: npm test
import {build} from 'esbuild';
const out = new URL('../node_modules/.cache-onlinephotos-test.mjs', import.meta.url).pathname;
await build({entryPoints: [new URL('../src/lib/onlinephotos.ts', import.meta.url).pathname], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'error'});
const o = await import(out);
let fail = 0;
const eq = (a, b, m) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { fail++; console.log('FAIL', m, JSON.stringify(a), '!=', JSON.stringify(b)); } else console.log('ok  ', m); };

eq(o.searchUrl('space'), 'https://wallhaven.cc/api/v1/search?q=space&categories=100&purity=100&resolutions=1920x1080&sorting=random', 'search address: safe for work, 1920x1080, random');
eq(o.ONLINE_CATEGORIES.every((c) => /^[a-z]+$/.test(c)), true, 'categories are plain words');
eq(o.ONLINE_CATEGORIES.indexOf(o.DEFAULT_ONLINE_CATEGORY) !== -1, true, 'default category is in the list');
const reply = (paths) => JSON.stringify({data: paths.map((path) => ({path})), meta: {}});
eq(o.parsePhotos(reply(['https://w.wallhaven.cc/full/72/wallhaven-72w8pv.jpg', 'http://w.wallhaven.cc/full/a.jpg', 'https://evil.example/full/b.jpg', 'https://w.wallhaven.cc/full/x/"onload.jpg', 5])),
   ['https://w.wallhaven.cc/full/72/wallhaven-72w8pv.jpg'], 'only https pictures on the image host are kept');
eq(o.parsePhotos('not json'), [], 'bad reply: no pictures');
eq(o.parsePhotos('{"data":null}'), [], 'no data: no pictures');

let asked = [];
const fetcher = (pages) => (url) => { asked.push(url); return Promise.resolve(pages.shift() || reply([])); };
const pic = (n) => `https://w.wallhaven.cc/full/0${n}/p${n}.jpg`;
const f = fetcher([reply([pic(1), pic(2)]), reply([pic(3)]), reply([pic(4)])]);
eq(await o.nextOnlinePhoto('nature', f), pic(1), 'first picture of a new page');
eq(await o.nextOnlinePhoto('nature', f), pic(2), 'next picture from the same page');
eq(asked.length, 1, 'one request for the whole page');
eq(await o.nextOnlinePhoto('nature', f), pic(3), 'page used up: a new page');
eq(await o.nextOnlinePhoto('space', f), pic(4), 'another category: its own page');
eq(asked[2].indexOf('q=space') !== -1, true, 'the new category is asked for');
eq(await o.nextOnlinePhoto('space', f).then(() => 'ok', (e) => e.message), 'no pictures found', 'empty reply fails');

if (fail) { console.log(fail + ' failed'); process.exit(1); }
console.log('all passed');
