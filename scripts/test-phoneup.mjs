// p17/p18/p28 (2.2.1): phone upload and its phone-side preview (QR encoder, listener scripts, log parser) and the picker's delete rule. NOT run since p26b/p28.
// The QR code is checked for size and fixed patterns only: a real phone scan is still to be done.
import {build} from 'esbuild';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const bundle = async (name) => {
	const out = new URL(`../node_modules/.cache-${name}-test.mjs`, import.meta.url).pathname;
	await build({entryPoints: [new URL(`../src/lib/${name}.ts`, import.meta.url).pathname], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'silent', define: {'import.meta.glob': '__glob'}, banner: {js: 'const __glob = () => ({});'}});
	return import(out);
};
let fail = 0;
const eq = (a, e, m) => { const ok = JSON.stringify(a) === JSON.stringify(e); if (!ok) fail++; console.log(ok ? 'ok  ' : 'FAIL', m, ok ? '' : `(${JSON.stringify(a)} != ${JSON.stringify(e)})`); };

// ---- QR
const q = await bundle('qr');
const url = 'http://192.168.29.55:23379/AbCd1234/';
const m = q.makeQr(url);
eq([m.length, m[0].length], [29, 29], 'a 36-byte address is version 3 (29 x 29)');
eq(q.makeQr('abc').length, 21, 'a short text is version 1 (21 x 21)');
eq(q.makeQr('x'.repeat(106)).length, 41, '106 bytes is version 6 (41 x 41)');
eq(q.makeQr('x'.repeat(107)), null, '107 bytes do not fit');
const finder = (ox, oy) => { for (let d = 0; d < 7; d++) for (const [x, y] of [[d, 0], [d, 6], [0, d], [6, d]]) if (!m[oy + y][ox + x]) return false; return m[oy + 3][ox + 3] && !m[oy + 1][ox + 1] && m[oy + 2][ox + 2]; };
eq([finder(0, 0), finder(22, 0), finder(0, 22)], [true, true, true], 'three finder patterns');
let timing = true;
for (let i = 8; i < 21; i++) if (m[6][i] !== (i % 2 === 0) || m[i][6] !== (i % 2 === 0)) timing = false;
eq(timing, true, 'timing patterns');
eq(m[29 - 8][8], true, 'dark module');
eq(JSON.stringify(q.makeQr(url)) === JSON.stringify(m), true, 'same text, same code');
eq(JSON.stringify(q.makeQr('http://192.168.29.55:23379/AbCd1235/')) !== JSON.stringify(m), true, 'other text, other code');

// ---- listener scripts and commands
const c = await bundle('phoneupcmd');
const dir = mkdtempSync(join(tmpdir(), 'phoneup-'));
const put = (name, text) => { const p = join(dir, name); writeFileSync(p, text); return p; };
const tryRun = (cmd, args, msg) => { try { execFileSync(cmd, args, {stdio: 'pipe'}); eq(true, true, msg); } catch (e) { if (e.code === 'ENOENT') console.log('skip', msg, '(no', cmd + ')'); else eq(String(e.stderr || e.message).trim(), '', msg); } };
tryRun('sh', ['-n', put('up.sh', c.PU_SCRIPT_TEXT)], 'launcher script: sh -n');
tryRun('sh', ['-n', put('start.sh', c.START_COMMAND)], 'start command: sh -n');
tryRun('sh', ['-n', put('poll.sh', c.POLL_COMMAND)], 'poll command: sh -n');
tryRun('sh', ['-n', put('stop.sh', c.STOP_COMMAND)], 'stop command: sh -n');
tryRun('node', ['--check', put('up.js', c.NODE_SCRIPT_TEXT)], 'node listener: syntax');
tryRun('python3', ['-m', 'py_compile', put('up.py', c.PY_SCRIPT_TEXT)], 'python listener: syntax');
eq(/^[\x00-\x7f]*$/.test(c.NODE_SCRIPT_TEXT + c.PY_SCRIPT_TEXT + c.PU_SCRIPT_TEXT + c.PHONE_PAGE), true, 'scripts and page are plain ASCII (btoa)');
eq(/0\.0\.0\.0/.test(c.NODE_SCRIPT_TEXT + c.PY_SCRIPT_TEXT), false, 'never binds all interfaces');
eq(/wallpapers/.test(c.PU_SCRIPT_TEXT) && c.PU_WALLPAPERS === '/media/developer/wallpapers', true, 'pictures go to the wallpaper folder');

const log = '0s x\nENGINE node\nURL http://192.168.29.55:23379/AbCd1234\n0s LISTENING 192.168.29.55:23379\n4s GET page from 192.168.29.80\n9s SAVED /media/developer/wallpapers/phone-1-1.jpg 700000 bytes\n11s SAVED /media/developer/wallpapers/phone-1-2.jpg 650000 bytes\n12s refused: wrong Host\n@@running\n';
const s = c.parsePhoneLog(log);
eq([s.engine, s.url, s.listening, s.pages, s.saved, s.refused.length, s.running, s.ended], ['node', 'http://192.168.29.55:23379/AbCd1234', true, 1, 2, 1, true, ''], 'log parsed');
eq(c.parsePhoneLog('NOIP no private network address found\n@@notrunning').errors.length, 1, 'no address is an error');
eq(c.parsePhoneLog('@@noscript').noScript, true, 'missing scripts');
eq(c.parsePhoneLog('3s END timeout\n@@notrunning').ended, 'timeout', 'ended');
eq([c.shownUrl('http://192.168.29.55:23379/AbCd1234'), c.shownUrl('http://evil.example/AbCd1234'), c.shownUrl('http://10.0.0.2:20000/short')], ['http://192.168.29.55:23379/AbCd1234/', '', ''], 'shown address only for a private-looking address with an 8-character code');

// ---- p18: phone preview page, look route, look builder (written in p18, NOT run yet)
tryRun('node', ['--check', put('page.js', c.PHONE_PAGE_JS)], 'phone page script: syntax');
eq([c.PU_LOOK, /\/look/.test(c.PHONE_PAGE_JS), c.START_COMMAND.indexOf(c.PU_LOOK) !== -1, c.PU_SCRIPT_TEXT.indexOf(c.PU_LOOK) !== -1], ['/media/developer/launcher-phoneup/look.json', true, true, true], 'look file: page asks for it, start removes the old one, listeners get its path');
eq(['bf', 'bt', 'setwall', 'cv', 'nx', 'pv2'].every((id) => c.PHONE_PAGE.indexOf('id=' + id) !== -1), true, 'page has preview canvas, Fill, Fit, the one wallpaper button, Next, Back (p28: no separate Send button)');
// p28: both listeners (node and python3) over a real socket: Host check (W-G), no bare route, the wallpaper route
{
	const {spawn} = await import('node:child_process');
	const http = await import('node:http');
	const {mkdirSync, readdirSync} = await import('node:fs');
	const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
	const lookFile = put('look.json', '{"v":1}');
	const req = (port, method, path, host, body) => new Promise((res) => { const r = http.request({host: '127.0.0.1', port, path, method, headers: {Host: host || `127.0.0.1:${port}`, ...(body ? {'Content-Length': body.length} : {})}}, (rs) => { let b = ''; rs.on('data', (d) => { b += d; }); rs.on('end', () => res([rs.statusCode, b, rs.headers['content-type']])); }); r.on('error', () => res([0, '', ''])); if (body) r.write(body); r.end(); });
	const engines = [['node', 'node', 'up2.js', c.NODE_SCRIPT_TEXT], ['python3', 'python3', 'up2.py', c.PY_SCRIPT_TEXT]];
	for (const [label, bin, file, text] of engines) {
		try { execFileSync(bin, ['--version'], {stdio: 'pipe'}); } catch { console.log('skip', label, 'listener (no', bin + ')'); continue; }
		const wdir = join(dir, 'w-' + label); mkdirSync(wdir);
		const port = 20000 + Math.floor(Math.random() * 20000);
		const logf = join(dir, 'log-' + label + '.txt');
		const script = put(file, text);
		const srv = spawn(bin, bin === 'node' ? [script, '127.0.0.1', String(port), 'Tok12345', wdir, logf, '20', '5', '50', lookFile] : [script, '127.0.0.1', String(port), 'Tok12345', wdir, logf, '20', '5', '50', lookFile], {stdio: 'ignore'});
		await new Promise((r) => setTimeout(r, 900));
		eq(await req(port, 'GET', '/Tok12345/look'), [200, '{"v":1}', 'application/json'], label + ' listener serves the look file');
		eq((await req(port, 'GET', '/Wrong999/look'))[0], 404, label + ': wrong code: 404 for the look file too');
		eq((await req(port, 'GET', '/Tok12345/look', 'evil.example'))[0], 403, label + ': wrong Host: 403 for the look file (W-G)');
		eq((await req(port, 'GET', '/Tok12345', 'evil.example'))[0], 403, label + ': wrong Host: 403 for the page (W-G)');
		eq((await req(port, 'GET', '/'))[0], 404, label + ': the bare / route is gone (W-G)');
		eq((await req(port, 'GET', '/Tok12345'))[1].indexOf('Preview on your TV') !== -1, true, label + ': page is served under the code');
		eq((await req(port, 'POST', '/Tok12345/set', 'evil.example', JPEG))[0], 403, label + ': wrong Host: 403 for an upload');
		eq((await req(port, 'POST', '/Tok12345/up', null, JPEG))[0], 404, label + ': the old /up route is gone');
		eq((await req(port, 'POST', '/Tok12345/set', null, Buffer.from('not a jpeg')))[0], 415, label + ': a non-JPEG is refused');
		eq((await req(port, 'POST', '/Tok12345/set', null, JPEG))[0], 200, label + ': Set as Wallpaper: accepted');
		eq((await req(port, 'POST', '/Tok12345/set', null, JPEG))[0], 200, label + ': a second picture is accepted');
		eq((await req(port, 'POST', '/Tok12345/setkeep', null, JPEG))[0], 404, label + ': the old /setkeep route is gone');
		const names = readdirSync(wdir);
		eq([names.filter((n) => /^phone-\d+-\d+\.jpg$/.test(n)).length, names.filter((n) => /^\./.test(n) && !/\.part$/.test(n)).length, names.filter((n) => /\.part$/.test(n)).length], [2, 0, 0], label + ': two kept files, no hidden wallpaper file, no half-written file');
		const st = c.parsePhoneLog((await import('node:fs')).readFileSync(logf, 'utf8'));
		eq([st.saved, st.setCount, (st.setWallpaperPath || '').indexOf(wdir + '/phone-') === 0 && /\/phone-\d+-\d+\.jpg$/.test(st.setWallpaperPath || '')], [2, 2, true], label + ': log: 2 pictures sent, 2 wallpaper sets, the file is kept as phone-<id>.jpg');
		srv.kill();
	}
}
const pl = await bundle('phonelook');
eq([pl.shapeRadius('circle', 1), pl.shapeRadius('rounded', 1)], [[0.5, 0.5, 0.5, 0.5], [24 / 144, 24 / 144, 24 / 144, 24 / 144]], 'shape radii as fractions of the tile');
eq([pl.letterOf('netflix'), pl.letterOf(''), pl.letterOf('  hbo')], ['N', '?', 'H'], 'monogram letter');
const app = {iconScale: 100, iconGap: 100, iconOpacity: 100, labelColor: 'theme', labelSize: 100, showLabels: true, rows: 1, sideMargin: 100, bottomMargin: 80, favSideMargin: 100, favBottomMargin: 80, tileShape: 'rounded',
	clock: {show: true, ink: '#ff8800', color: 'white', showPeriod: true, showDate: false, dateFormat: 'full', size: 100, weight: 300, align: 'center', left: 50, top: 10, opacity: 100, shadow: true}};
const items = ['Ünï', 'B', 'C'].map((l, i) => ({key: 'k' + i, label: l, imageUrl: 'icons/apps/x.png'}));
const look = pl.buildLook(items, [], app, '24h', new Date(2026, 10, 14, 7, 5));
eq([look.rows.length, look.rows[0].tiles.length, look.rows[0].x, look.rows[0].y, look.tile, look.gap], [1, 3, 716, 812, 144, 28], 'three tiles: one row, centred, bottom margin and label band applied');
eq([look.clock.time, String(look.clock.color).toLowerCase(), look.clock.period], ['07:05', '#ff8800', ''], 'widget: 24 h time, ink colour');
const json = pl.lookJson(look);
eq([/^[\x00-\x7f]*$/.test(json), json.indexOf('src') === -1, JSON.parse(json).rows[0].tiles[0].l], [true, true, 'Ünï'], 'look file is ASCII, has no source paths, and keeps the names');
const many = pl.buildLook(Array.from({length: 40}, (_, i) => ({key: 'k' + i, label: 'T' + i})), [], {...app, clock: {...app.clock, show: false}}, '24h', new Date());
eq([many.rows[0].tiles.length <= pl.LOOK_MAX_TILES, many.rows[0].x, many.clock], [true, 100, null], 'a long row is cut and starts at the margin; widget off gives none');

// ---- picker delete rule
const d = await bundle('pickerdelete');
const ok = ['/media/developer/wallpapers/a.jpg', '/media/developer/wallpapers/Mountains', '/media/developer/screensavers/x/y.mp4', '/media/developer/hearth-videos/a.mp4', '/media/developer/themes/t.zip', '/media/developer/languages/de.json'];
const no = ['/media/developer/wallpapers', '/media/developer/wallpapers/', '/media/developer', '/media/developer/wallpapers/../x', '/media/developer/wallpapers/./a', '/media/developer/wallpapersX/a.jpg', '/tmp/a.jpg', '/media/usb/a.jpg', 'wallpapers/a.jpg', '/media/developer/wallpapers//a.jpg', '/media/developer/wallpapers/a\nb', '/media/developer/mnt/net/a.jpg', ''];
eq(ok.map(d.canDelete), ok.map(() => true), 'inside Hearth folders: deletable');
eq(no.map(d.canDelete), no.map(() => false), 'folders themselves, drives, parents, odd paths: not deletable');
eq(d.deleteCommand('/tmp/a', false), '', 'no command for a forbidden path');
eq(d.deleteCommand('/media/developer/wallpapers/it\'s.jpg', false).indexOf("rm -f -- '/media/developer/wallpapers/it'\\''s.jpg'"), 0, 'quote in a name is escaped');
eq(d.deleteCommand('/media/developer/wallpapers/Mountains', true).indexOf('rm -rf -- '), 0, 'a folder uses rm -rf');
process.exit(fail ? 1 : 0);
