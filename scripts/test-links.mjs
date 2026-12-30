// Web shortcuts (src/lib/links.ts): address check, title from the host name, saved list, launch call. Run: npm test
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';

const out = fileURLToPath(new URL('../node_modules/.cache-links-test.mjs', import.meta.url));
await build({entryPoints: [fileURLToPath(new URL('../src/lib/links.ts', import.meta.url))], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'error'});
const h = await import(pathToFileURL(out).href);
let fail = 0;
const eq = (a, b, m) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) fail++; console.log(ok ? 'ok  ' : 'FAIL', m, ok ? '' : `(${JSON.stringify(a)} != ${JSON.stringify(b)})`); };

// normalizeUrl
eq(h.normalizeUrl('uber.in'), 'https://uber.in', 'https:// is added');
eq(h.normalizeUrl('  http://example.org/a?b=1&c=2 '), 'http://example.org/a?b=1&c=2', 'http kept, spaces trimmed');
eq(h.normalizeUrl('localhost:8080/x'), 'https://localhost:8080/x', 'host:port is an address');
eq(h.normalizeUrl('javascript:alert(1)'), '', 'javascript: refused');
eq(h.normalizeUrl('mailto:a@b.c'), '', 'mailto: refused');
eq(h.normalizeUrl('ftp://x.org'), '', 'ftp refused');
eq(h.normalizeUrl("https://x.org/'; rm -rf /"), '', 'quote and spaces refused (shell safety)');
eq(h.normalizeUrl(''), '', 'empty');
eq(h.normalizeUrl('https://'), '', 'no host');
eq(h.normalizeUrl('https://x.org/' + 'a'.repeat(600)), '', 'too long');

// hostTitle (user 2026-11-13: host name without www, https and the domain ending)
eq(h.hostTitle('https://www.uber.in'), 'uber', 'www.uber.in -> uber');
eq(h.hostTitle('https://uber.in/path?x=1'), 'uber', 'path ignored');
eq(h.hostTitle('https://en.wikipedia.org'), 'wikipedia', 'subdomain dropped');
eq(h.hostTitle('https://news.bbc.co.uk/'), 'bbc', 'co.uk handled');
eq(h.hostTitle('https://www.example.com.au'), 'example', 'com.au handled');
eq(h.hostTitle('https://github.com'), 'github', 'github');
eq(h.hostTitle('http://192.168.1.5:8080/'), '192.168.1.5', 'an address stays');
eq(h.hostTitle('http://nas:5000'), 'nas', 'a name without a dot stays');
eq(h.hostTitle('https://' + 'a'.repeat(40) + '.com'), 'a'.repeat(24), 'cut to 24');
eq(h.hostTitle('https://user:pw@www.site.org'), 'site', 'user info dropped');

// cleanLinks / putLink / removeLink
const png = 'data:image/png;base64,iVBORw0KGgo=';
const good = {id: 'link:abc123', url: 'https://uber.in', title: ' Uber ', iconData: png};
eq(h.cleanLinks([good]), [{id: 'link:abc123', url: 'https://uber.in', title: 'Uber', iconData: png}], 'a good entry is kept, title trimmed');
eq(h.cleanLinks([{...good, title: ''}])[0].title, 'uber', 'an empty title becomes the host title');
eq(h.cleanLinks([{...good, iconData: 'data:text/html;base64,AAAA'}])[0].iconData, '', 'a wrong picture type is dropped (default icon)');
eq(h.cleanLinks([{...good, iconData: 'data:image/png;base64,' + 'A'.repeat(150000)}])[0].iconData, '', 'a too big picture is dropped');
eq(h.cleanLinks([{...good, id: 'x'}, {...good, url: 'javascript:1'}, null, 5, good, good]).length, 1, 'bad id, bad url, junk and duplicates dropped');
eq(h.cleanLinks('nope'), [], 'not a list');
eq(h.cleanLinks(Array.from({length: 60}, (_, i) => ({...good, id: 'link:a' + String(i).padStart(3, '0')}))).length, h.MAX_LINKS, 'at most MAX_LINKS');
let list = h.putLink([], {...good, iconData: ''});
list = h.putLink(list, {...good, title: 'Changed', iconData: ''});
eq([list.length, list[0].title], [1, 'Changed'], 'putLink replaces by id');
eq(h.removeLink(list, 'link:abc123'), [], 'removeLink');

// ids, tile, launch
const ids = []; for (let i = 0; i < 200; i++) ids.push(h.newLinkId(ids.map((id) => ({id})), () => (i + 0.37) / 200));
eq([new Set(ids).size, ids.every(h.isLinkId)], [200, true], 'new ids are unique and valid');
eq(h.isLinkId('com.webos.app.browser'), false, 'an app id is no link id');
eq(h.linkApp(h.cleanLinks([{...good, iconData: ''}])[0]), {id: 'link:abc123', title: 'Uber', iconUrl: h.DEFAULT_LINK_ICON}, 'tile without picture uses the browser icon');
eq(h.linkApp(good).iconUrl, png, 'tile with picture');
eq(h.linkLaunch(good), {id: 'com.webos.app.browser', params: {target: 'https://uber.in'}}, 'launch call = browser + target');

console.log(fail ? `${fail} FAILED` : 'all ok');
process.exit(fail ? 1 : 0);
