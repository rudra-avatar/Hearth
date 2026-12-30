// Tests 68-70 (src/lib/probelinkcmd.ts): the page/icon parser, the picture sniffer and the scripts on a fake TV
// (fake curl, base64 binary). Run: npm test
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {execSync} from 'child_process';
import {mkdtempSync, mkdirSync, writeFileSync, chmodSync, rmSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';

const out = fileURLToPath(new URL('../node_modules/.cache-probelink-test.mjs', import.meta.url));
await build({entryPoints: [fileURLToPath(new URL('../src/lib/probelinkcmd.ts', import.meta.url))], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'error'});
const h = await import(pathToFileURL(out).href);
let fail = 0;
const eq = (a, b, m) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) fail++; console.log(ok ? 'ok  ' : 'FAIL', m, ok ? '' : `(${JSON.stringify(a)} != ${JSON.stringify(b)})`); };
const has = (text, re, m) => { const ok = re.test(text); if (!ok) fail++; console.log(ok ? 'ok  ' : 'FAIL', m, ok ? '' : `(${String(text).slice(0, 300)})`); };

// resolveUrl
eq(h.resolveUrl('/a.png', 'https://x.org/dir/page.html'), 'https://x.org/a.png', 'root-relative');
eq(h.resolveUrl('a.png', 'https://x.org/dir/page.html'), 'https://x.org/dir/a.png', 'relative');
eq(h.resolveUrl('//cdn.x.org/a.png', 'https://x.org/'), 'https://cdn.x.org/a.png', 'protocol-relative');
eq(h.resolveUrl('https://y.org/a.png', 'https://x.org/'), 'https://y.org/a.png', 'absolute');
eq(h.resolveUrl('data:image/png;base64,AAA', 'https://x.org/'), '', 'data address refused');

// parseLinkPage: og:title wins, apple-touch-icon before link icon before /favicon.ico, larger first, entities decoded
const html = '<html><head><title> Plain &amp; Title </title><meta property="og:title" content="Og &quot;Name&quot;">'
	+ '<link rel="icon" href="/f16.png" sizes="16x16"><link rel="shortcut icon" href="/f.ico">'
	+ '<link sizes="120x120" href="/a120.png" rel="apple-touch-icon"><link rel="apple-touch-icon" sizes="180x180" href="/a180.png">'
	+ '<link rel="mask-icon" href="/m.svg"></head></html>';
const info = h.parseLinkPage(html, 'https://x.org/home');
eq(info.title, 'Og "Name"', 'og:title first');
eq(info.icons.map((i) => i.href), ['https://x.org/a180.png', 'https://x.org/a120.png', 'https://x.org/f16.png', 'https://x.org/f.ico', 'https://x.org/favicon.ico'], 'icon order');
eq(h.parseLinkPage('<title>\n Hello\n World </title>', 'https://x.org').title, 'Hello World', 'title fallback and spaces');
eq(h.parseLinkPage('nothing', 'https://x.org/p').icons.map((i) => i.href), ['https://x.org/favicon.ico'], 'only the default icon');
eq(h.parseLinkPage('nothing', 'https://x.org/p').title, '', 'no title');

// p3d: the manifest address and the manifest icons (largest first, maskable-only skipped, relative to the manifest)
eq(h.parseLinkPage('<link rel="manifest" href="/site.webmanifest">', 'https://x.org/p').manifest, 'https://x.org/site.webmanifest', 'manifest address');
eq(h.parseLinkPage('nothing', 'https://x.org/p').manifest, '', 'no manifest');
const man = JSON.stringify({icons: [{src: 'i/48.png', sizes: '48x48'}, {src: '/512.png', sizes: '512x512'}, {src: 'm.png', sizes: '192x192', purpose: 'maskable'}, {src: '192.png', sizes: '192x192 96x96'}, {sizes: '1x1'}]});
eq(h.parseManifestIcons(man, 'https://x.org/app/manifest.json').map((i) => i.href + ' ' + i.size), ['https://x.org/512.png 512', 'https://x.org/app/192.png 192', 'https://x.org/app/i/48.png 48'], 'manifest icons');
eq(h.parseManifestIcons('not json', 'https://x.org/'), [], 'bad manifest');
eq(h.parseManifestIcons('{"icons":5}', 'https://x.org/'), [], 'icons not a list');

// sniff
eq(h.sniffBase64('iVBORw0KGgoAAAA'), 'png', 'png'); eq(h.sniffBase64('/9j/4AAQ'), 'jpeg', 'jpeg'); eq(h.sniffBase64('AAABAAEAEBA'), 'ico', 'ico');
eq(h.sniffBase64(Buffer.from('<svg xmlns="x"></svg>').toString('base64')), 'svg', 'svg'); eq(h.sniffBase64(Buffer.from('<html>no</html>').toString('base64')), 'unknown', 'html is no picture');

// output parsers
eq(h.parsePageOut('x\n@@PAGE 200 https://x.org/\n<html>a</html>\n'), {code: '200', url: 'https://x.org/', html: '<html>a</html>\n'}, 'page out');
eq(h.parsePageOut('nothing').html, '', 'page out without marker');
eq(h.parseIconOut('@@ICON 12\nQUJD\n'), {bytes: 12, b64: 'QUJD'}, 'icon out'); eq(h.parseIconOut('@@ICON 999999 too big\n').bytes, -1, 'icon too big'); eq(h.parseIconOut('@@ICON 0\n\n'), {bytes: 0, b64: ''}, 'icon none');

// scripts on a fake TV: fake curl writes the file named after -o, fake base64
const dir = mkdtempSync(join(tmpdir(), 'hearth-lk-'));
const bin = join(dir, 'bin'); mkdirSync(bin);
writeFileSync(join(bin, 'curl'), ['#!/bin/sh', 'F=""; U=""; while [ $# -gt 0 ]; do case "$1" in -o) F="$2"; shift;; -w|-m|-A|--max-filesize) shift;; -V) echo "curl 7.1 (OpenSSL)"; exit 0;; -*) ;; *) U="$1";; esac; shift; done',
	'case "$U" in *icon.png) printf "ABCDEFGH" > "$F";; */none) : ;; *) printf "<html><head><title>Fake</title></head></html>" > "$F"; printf "200 $U";; esac', ''].join('\n'));
chmodSync(join(bin, 'curl'), 0o755);
const env = Object.assign({}, process.env, {PATH: `${bin}:${process.env.PATH}`});
// the scripts put /usr/bin first (right on a TV); here the fake bin must win over this machine's real curl
const run = (s) => execSync(s.split('PATH=/usr/sbin:/usr/bin:/sbin:/bin:$PATH').join(`PATH=${bin}:/usr/sbin:/usr/bin:/sbin:/bin:$PATH`), {env, shell: '/bin/sh', encoding: 'utf8'});
const o = {out: join(dir, 'out.txt'), page: join(dir, 'page.html'), icon: join(dir, 'icon.bin')};
{ const p = h.parsePageOut(run(h.pageScript('https://example.org', o))); eq([p.code, p.url], ['200', 'https://example.org'], 'page script code and address'); has(p.html, /<title>Fake<\/title>/, 'page script body'); }
{ const g = h.parseIconOut(run(h.iconScript('https://example.org/icon.png', o))); eq(g.bytes, 8, 'icon script size'); eq(g.b64, Buffer.from('ABCDEFGH').toString('base64'), 'icon script base64'); }
{ const g = h.parseIconOut(run(h.iconScript('https://example.org/none', o))); eq(g.bytes, 0, 'icon script nothing'); }
// unsafe address is replaced, never put in the shell
has(h.pageScript("https://x.org/';rm -rf /;'", o), /U='https:\/\/invalid\.invalid'/, 'unsafe address replaced');

rmSync(dir, {recursive: true, force: true});
console.log(fail ? `${fail} FAILED` : 'all ok');
process.exit(fail ? 1 : 0);
