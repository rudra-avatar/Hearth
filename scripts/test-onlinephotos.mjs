// Tests for src/lib/onlinephotos.ts (the online photo slideshow's search address, reply parsing, size filter, picture queue, retry delays).   Run: npm test
// Based on PR #75 (meron1122); p57c added the size filter and the retry delays.
import {build} from 'esbuild';
const out = new URL('../node_modules/.cache-onlinephotos-test.mjs', import.meta.url).pathname;
await build({entryPoints: [new URL('../src/lib/onlinephotos.ts', import.meta.url).pathname], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'error'});
const o = await import(out);
let fail = 0;
const eq = (a, b, m) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { fail++; console.log('FAIL', m, JSON.stringify(a), '!=', JSON.stringify(b)); } else console.log('ok  ', m); };

eq(o.searchUrl('space'), 'https://wallhaven.cc/api/v1/search?q=space&categories=100&purity=100&resolutions=1920x1080&sorting=random', 'search address: safe for work, 1920x1080, random');
eq(o.ONLINE_CATEGORIES.every((c) => /^[a-z]+$/.test(c)), true, 'categories are plain words');
eq(o.ONLINE_CATEGORIES.indexOf(o.DEFAULT_ONLINE_CATEGORY) !== -1, true, 'default category is in the list');
const reply = (paths) => JSON.stringify({data: paths.map((path) => (typeof path === 'string' || path === 5 ? {path} : path)), meta: {}});
eq(o.parsePhotos(reply(['https://w.wallhaven.cc/full/72/wallhaven-72w8pv.jpg', 'http://w.wallhaven.cc/full/a.jpg', 'https://evil.example/full/b.jpg', 'https://w.wallhaven.cc/full/x/"onload.jpg', 5])),
   ['https://w.wallhaven.cc/full/72/wallhaven-72w8pv.jpg'], 'only https pictures on the image host are kept');
eq(o.parsePhotos('not json'), [], 'bad reply: no pictures');
eq(o.parsePhotos('{"data":null}'), [], 'no data: no pictures');
eq(o.parsePhotos(reply([
	{path: 'https://w.wallhaven.cc/full/aa/small.jpg', file_size: 500000},
	{path: 'https://w.wallhaven.cc/full/bb/huge.jpg', file_size: o.MAX_PICTURE_BYTES + 1},
	{path: 'https://w.wallhaven.cc/full/cc/nosize.jpg'}
])), ['https://w.wallhaven.cc/full/aa/small.jpg', 'https://w.wallhaven.cc/full/cc/nosize.jpg'], 'size filter: a picture the reply says is too big is left out, a missing size is accepted');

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

eq([0, 1, 2, 3, 4, 9].map(o.retryDelayMs), [60000, 60000, 120000, 300000, 600000, 600000], 'retry delays: 1, 2, 5, then every 10 minutes');

// p59: the other providers (Picsum, Bing archive) and the source key
eq(o.onlineSourceKey('wallhaven', 'space'), 'space', 'wallhaven: the category is the source');
eq(o.onlineSourceKey('picsum', 'space'), 'picsum', 'picsum: no category');
eq(o.onlineSourceKey('bing', 'space'), 'bing', 'bing: no category');
eq(o.picsumListUrl(3), 'https://picsum.photos/v2/list?page=3&limit=100', 'picsum list address');
eq(o.parsePicsum('[{"id":"10","width":5000,"height":3333},{"id":"x1","width":5000,"height":3333},{"id":"11","width":800,"height":600},{"id":"12"}]'), ['https://picsum.photos/id/10/1920/1080.jpg', 'https://picsum.photos/id/12/1920/1080.jpg'], 'picsum: numeric ids only, small pictures left out');
eq(o.parsePicsum('nope'), [], 'picsum: bad reply');
eq(o.bingYearUrl(2024), 'https://bing.npanuhin.me/US-en.2024.min.json', 'bing year address');
eq(o.parseBing('[{"url":"https://bing.npanuhin.me/US/en/2024-01-02.jpg"},{"url":"http://bing.npanuhin.me/US/en/2024-01-03.jpg"},{"url":"https://evil.example/US/en/2024-01-04.jpg"},{"url":null}]'), ['https://bing.npanuhin.me/US/en/2024-01-02.jpg'], 'bing: only the archive https jpg files');
eq(o.parseBing('{}'), [], 'bing: not a list');
{
	const asked = [];
	const f2 = async (u) => { asked.push(u); return JSON.stringify([{url: 'https://bing.npanuhin.me/US/en/2024-01-02.jpg'}, {url: 'https://bing.npanuhin.me/US/en/2024-01-03.jpg'}]); };
	const first = await o.nextOnlinePhoto('bing', f2);
	const second = await o.nextOnlinePhoto('bing', f2);
	eq(asked.length, 1, 'bing: one list serves the next picture too');
	eq(first !== second, true, 'bing: two different pictures');
	eq(/^https:\/\/bing\.npanuhin\.me\/US-en\.20[0-9]{2}\.min\.json$/.test(asked[0]), true, 'bing: a year list is asked for');
}

// p59d: provider All (shuffled), the save name, the try-the-others order
eq(o.ONLINE_PROVIDERS[0], 'all', 'providers: All (shuffled) is first');
eq(o.DEFAULT_ONLINE_PROVIDER, 'wallhaven', 'the default provider stays wallhaven');
eq(o.onlineSourceKey('all', 'space'), 'any', 'All: one source key for every provider, the category does not count');
eq(o.onlineSourceKey('wallhaven', 'space'), 'space', 'wallhaven keeps its category as source');
eq(o.anyOrder().slice().sort(), ['all', 'bing', 'picsum'], 'All: the three parts in some order');
{
	const seen = {};
	for (let i = 0; i < 200; i++) seen[o.anyOrder()[0]] = true;
	eq(Object.keys(seen).sort(), ['all', 'bing', 'picsum'], 'All: every part can come first');
}
{
	const tried = [];
	const failed = [];
	const r = await o.tryInOrder(['a', 'b', 'c'], (p) => { tried.push(p); return p === 'c' ? Promise.resolve('got ' + p) : Promise.reject(new Error('no ' + p)); }, (p) => failed.push(p));
	eq([r, tried, failed], ['got c', ['a', 'b', 'c'], ['a', 'b']], 'the other parts are tried when one fails');
	const t2 = [];
	eq(await o.tryInOrder(['a', 'b'], (p) => { t2.push(p); return Promise.resolve(p); }), 'a', 'the first part that works ends it');
	eq(t2, ['a'], 'no further try after a success');
	eq(await o.tryInOrder(['a', 'b'], (p) => Promise.reject(new Error('no ' + p))).then(() => 'ok', (e) => e.message), 'no b', 'all parts fail: the last error');
}
eq(o.hostOfUrl('https://picsum.photos/id/1/1920/1080.jpg'), 'picsum', 'host: picsum');
eq(o.hostOfUrl('https://bing.npanuhin.me/US/en/2024-01-02.jpg'), 'bing', 'host: bing');
eq(o.hostOfUrl('https://w.wallhaven.cc/full/ab/wallhaven-ab12cd.jpg'), 'wallhaven', 'host: wallhaven');
eq(o.savedPictureName('https://w.wallhaven.cc/full/ab/wallhaven-ab12cd.jpg'), 'wallhaven-ab12cd.jpg', 'save name: wallhaven keeps its own file name');
eq(o.savedPictureName('https://w.wallhaven.cc/full/ab/wallhaven-ab12cd.png'), 'wallhaven-ab12cd.png', 'save name: png kept');
eq(o.savedPictureName('https://picsum.photos/id/237/1920/1080.jpg'), 'picsum-237.jpg', 'save name: picsum');
eq(o.savedPictureName('https://bing.npanuhin.me/US/en/2024-01-02.jpg'), 'bing-2024-01-02.jpg', 'save name: bing');
eq(['', 'http://picsum.photos/id/1/1920/1080.jpg', 'https://evil.example/id/1/1920/1080.jpg', "https://picsum.photos/id/1/1920/1080.jpg'; rm -rf /; '", 'https://w.wallhaven.cc/full/../x/a.jpg', 'https://w.wallhaven.cc/full/ab/a.gif', 'https://picsum.photos/id/12a/1920/1080.jpg'].map(o.savedPictureName), ['', '', '', '', '', '', ''], 'save name: anything else is refused (nothing odd reaches the shell)');
{
	const asked = [];
	const fb = async (u) => { asked.push(u); return JSON.stringify([{url: 'https://bing.npanuhin.me/US/en/2024-01-02.jpg'}, {url: 'https://bing.npanuhin.me/US/en/2024-01-03.jpg'}]); };
	const a = await o.nextOnlinePhoto('bing', fb);
	await o.nextOnlinePhoto('picsum', async () => '[{"id":"5","width":3000,"height":2000}]');
	const b = await o.nextOnlinePhoto('bing', fb);
	eq(a !== b && asked.length >= 1, true, 'each source keeps its own list while another is used');
}

if (fail) { console.log(fail + ' failed'); process.exit(1); }
console.log('all passed');

