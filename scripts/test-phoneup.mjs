// p17/p18/p28 (2.2.1): phone upload and its phone-side preview (QR encoder, listener scripts, log parser) and the picker's delete rule. NOT run since p26b/p28.
// The QR code is checked for size and fixed patterns only: a real phone scan is still to be done.
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const bundle = async (name) => {
	const out = fileURLToPath(new URL(`../node_modules/.cache-${name}-test.mjs`, import.meta.url));
	await build({entryPoints: [fileURLToPath(new URL(`../src/lib/${name}.ts`, import.meta.url))], bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'silent', define: {'import.meta.glob': '__glob'}, banner: {js: 'const __glob = () => ({});'}});
	return import(pathToFileURL(out).href);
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
eq(c.PU_ICONS === '/media/developer/icons' && c.PU_SCRIPT_TEXT.indexOf("[ \"$MODE\" = icon ] && W='/media/developer/icons'") >= 0, true, 'p61: icon pictures go to the icons folder (not the wallpaper folder)');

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
// p60a: video receiving (both listeners, real sockets): no size limit (streamed to disk), file type by its first bytes, safe names, free-space check, progress file, abort leaves no half file
{
	const {spawn} = await import('node:child_process');
	const http = await import('node:http');
	const fsm = await import('node:fs');
	const {mkdirSync, readdirSync, readFileSync, existsSync, statSync} = fsm;
	const MP4 = (size) => { const b = Buffer.alloc(size, 7); b.write('ftypisom', 4, 'latin1'); return b; };
	const WEBM = (size) => { const b = Buffer.alloc(size, 9); Buffer.from([0x1a, 0x45, 0xdf, 0xa3]).copy(b); return b; };
	const post = (port, path, body, opts = {}) => new Promise((res) => {
		const r = http.request({host: '127.0.0.1', port, path, method: 'POST', headers: {Host: `127.0.0.1:${port}`, ...(opts.chunked ? {} : {'Content-Length': opts.len ?? body.length})}}, (rs) => { let t = ''; rs.on('data', (d) => { t += d; }); rs.on('end', () => res([rs.statusCode, t])); });
		r.on('error', () => res([0, 'error']));
		if (opts.abortAfter) { r.write(body.subarray(0, opts.abortAfter)); setTimeout(() => r.destroy(), 300); res([-1, 'aborted']); return; }
		const step = 1 << 20; let o = 0;
		const pump = () => { while (o < body.length) { const ok = r.write(body.subarray(o, o + step)); o += step; if (!ok) { r.once('drain', pump); return; } } r.end(); };
		pump();
	});
	const get = (port, path) => new Promise((res) => { http.get({host: '127.0.0.1', port, path, headers: {Host: `127.0.0.1:${port}`}}, (rs) => { let t = ''; rs.on('data', (d) => { t += d; }); rs.on('end', () => res([rs.statusCode, t])); }).on('error', (e) => res([0, 'error ' + e.message])); });
	const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
	for (const [label, bin, file, text] of [['node', 'node', 'upv.js', c.NODE_SCRIPT_TEXT], ['python3', 'python3', 'upv.py', c.PY_SCRIPT_TEXT]]) {
		try { execFileSync(bin, ['--version'], {stdio: 'pipe'}); } catch { console.log('skip', label, 'video listener (no', bin + ')'); continue; }
		const wdir = join(dir, 'vw-' + label), vdir = join(dir, 'vv-' + label); mkdirSync(wdir); mkdirSync(vdir);
		const port = 20000 + Math.floor(Math.random() * 20000);
		const logf = join(dir, 'vlog-' + label + '.txt'), progf = join(dir, 'vprog-' + label + '.txt');
		const script = put(file, text);
		const srv = spawn(bin, [script, '127.0.0.1', String(port), 'Tok12345', wdir, logf, '30', '20', '80', put('vlook.json', '{}'), vdir, 'video', progf], {stdio: 'ignore'});
		await sleep(900);
		const T = '/Tok12345';
		eq((await get(port, T + '/room?size=1000'))[0], 200, label + ': room check: small file fits');
		eq((await get(port, T + '/room?size=999999999999999'))[0], 507, label + ': room check: a file bigger than the free space is refused (507)');
		const pgV = await get(port, T);
		eq([pgV[0], /var MODE="video"/.test(pgV[1]), pgV[1].indexOf('@@MODE@@')], [200, true, -1], label + ': video mode serves the page with MODE video (no placeholder left)');
		eq((await post(port, T + '/video?n=a.mp4', Buffer.from('not a video at all, just text')))[0], 415, label + ': text is refused (415)');
		eq((await post(port, T + '/video?n=a.mp4', MP4(100), {chunked: true}))[0], 411, label + ': no Content-Length: refused (411)');
		eq((await post(port, T + '/video?n=a.mp4', MP4(100), {len: 100}).then((r) => r))[0], 200, label + ': a small mp4 is accepted');
		const big = MP4(40 * 1024 * 1024);
		eq((await post(port, T + '/video?n=Big%20Movie.mp4', big))[0], 200, label + ': 40 MiB (over the old 12 MiB picture limit) is accepted: no size limit');
		eq(existsSync(join(vdir, 'Big Movie.mp4')) && statSync(join(vdir, 'Big Movie.mp4')).size === big.length, true, label + ': the big file is complete on disk, name kept');
		eq(readFileSync(progf, 'utf8'), `${big.length} ${big.length}`, label + ': progress file ends at received = total');
		eq((await post(port, T + '/video?n=a.mp4', MP4(50)))[0], 200, label + ': same name again is accepted');
		eq(readdirSync(vdir).filter((n) => /^a(-\d+-\d+)?\.mp4$/.test(n)).length, 2, label + ': same name: the second file gets an id (nothing overwritten)');
		eq((await post(port, T + '/video?n=..%2F..%2Fevil%20v%C3%A9.mp4', MP4(64)))[0], 200, label + ': a path in the name is accepted but cut');
		eq(existsSync(join(vdir, 'evil v_.mp4')) && !existsSync(join(dir, 'evil v_.mp4')), true, label + ': name made safe (no path, odd letters become _)');
		eq((await post(port, T + '/video?n=clip.mp4', WEBM(64)))[0], 200, label + ': a webm body is accepted');
		eq(existsSync(join(vdir, 'clip.webm')), true, label + ': extension follows the content (webm body named .mp4 is saved .webm)');
		await post(port, T + '/video?n=half.mp4', MP4(4 * 1024 * 1024), {len: 8 * 1024 * 1024, abortAfter: 1024 * 1024});
		await sleep(1200);
		eq([readdirSync(vdir).some((n) => /half/.test(n)), readdirSync(vdir).filter((n) => /\.part$/.test(n)).length], [false, 0], label + ': a phone that stops leaves no half file');
		eq((await get(port, T + '/room?size=10'))[0], 200, label + ': the listener lives on after an abort');
		eq(/VIDEO_FAIL (phone stopped|connection closed|connection error)/.test(readFileSync(logf, 'utf8')), true, label + ': the abort really reached the streaming code (VIDEO_FAIL in the log)');
		const st = c.parsePhoneLog(readFileSync(logf, 'utf8') + `\n@@prog 5 10\n@@running`);
		eq([st.videoCount, st.videoActive, st.videoKind, (st.videoPath || '').indexOf(vdir) === 0, st.saved], [5, false, 'video', true, 0], label + ': log parsed: 5 videos, none active, kind video, pictures 0');
		srv.kill();
		// picture mode: no video route at all
		const port2 = port + 1, logf2 = join(dir, 'vlog2-' + label + '.txt');
		const srv2 = spawn(bin, [script, '127.0.0.1', String(port2), 'Tok12345', wdir, logf2, '30', '5', '80', put('vlook2.json', '{}')], {stdio: 'ignore'});
		await sleep(900);
		eq([(await post(port2, T + '/video?n=a.mp4', MP4(100)))[0], (await get(port2, T + '/room?size=1'))[0]], [404, 404], label + ': in picture mode the video routes do not exist');
		eq((await post(port2, T + '/set', MP4(100)))[0], 415, label + ': the picture route still refuses a video');
		const pgW = await get(port2, T);
		eq([pgW[0], /var MODE="wall"/.test(pgW[1])], [200, true], label + ': picture mode serves the page with MODE wall');
		srv2.kill();
		// p60c: icon mode (no video folder, kind icon): the page says icon, the video routes do not exist, a picture is still accepted
		const port3 = port + 2, logf3 = join(dir, 'vlog3-' + label + '.txt');
		const srv3 = spawn(bin, [script, '127.0.0.1', String(port3), 'Tok12345', wdir, logf3, '30', '5', '80', put('vlook3.json', '{}'), '', 'icon', ''], {stdio: 'ignore'});
		await sleep(900);
		const pgI = await get(port3, T);
		eq([pgI[0], /var MODE=\"icon\"/.test(pgI[1])], [200, true], label + ': icon mode serves the page with MODE icon');
		eq([(await post(port3, T + '/video?n=a.mp4', MP4(100)))[0], (await get(port3, T + '/room?size=1'))[0]], [404, 404], label + ': in icon mode the video routes do not exist');
		srv3.kill();
	}
	const ls = c.parsePhoneLog('0s LISTENING x\n2s VIDEO_START My Film.mp4 1000\n@@prog 250 1000\n@@running');
	eq([ls.videoActive, ls.videoName, ls.total, ls.recv, ls.videoCount], [true, 'My Film.mp4', 1000, 250, 0], 'log: a video in progress (name with a space, 250 of 1000 bytes)');
	const lf = c.parsePhoneLog('2s VIDEO_START a.mp4 1000\n5s VIDEO_FAIL phone stopped\n@@notrunning');
	eq([lf.videoActive, lf.videoFailed, lf.videoCount], [false, 'phone stopped', 0], 'log: a failed video');
	const sv = c.parsePhoneLog('9s VIDEO_OK /media/developer/screensavers/a b.mp4 77 bytes\n9s SET_SAVER /media/developer/screensavers/a b.mp4');
	eq([sv.videoKind, sv.videoPath, sv.videoCount], ['saver', '/media/developer/screensavers/a b.mp4', 1], 'log: a finished saver video (path with a space)');
	tryRun('sh', ['-n', put('poll2.sh', c.POLL_COMMAND)], 'poll command with progress: sh -n');
	eq([c.PU_SCRIPT_TEXT.indexOf('hearth-videos') > 0 || c.PU_VIDEO_DIR === '/media/developer/hearth-videos', c.PU_SCRIPT_TEXT.indexOf(c.PU_SAVER_DIR) > 0, c.START_COMMAND.indexOf(c.PU_PROG) > 0, c.POLL_COMMAND.indexOf('@@prog') > 0], [true, true, true, true], 'launcher knows both video folders; start clears, poll reads the progress file');
}
// p60b: the phone page in video and saver mode (script run against a stub page): hides the picture part, asks /room first, sends with a progress bar, shows refusals
{
	const vm = await import('node:vm');
	const run = (mode) => {
		const els = {}; const reqs = [];
		const el = (id) => els[id] || (els[id] = {id, style: {}, textContent: '', value: '', files: [], className: ''});
		class XHR { constructor () { reqs.push(this); this.upload = {}; } open (m, u) { this.m = m; this.u = u; } send (b) { this.body = b; } }
		const ctx = {document: {getElementById: el, createElement: () => ({getContext: () => ({})})}, location: {pathname: '/Tok12345/'}, XMLHttpRequest: XHR, URL: {createObjectURL: () => ''}, Image: function () {}, encodeURIComponent};
		vm.runInNewContext(c.PHONE_PAGE_JS.replace('@@MODE@@', mode), ctx);
		return {els, reqs};
	};
	for (const [mode, btn] of [['video', 'Set as video wallpaper'], ['saver', 'Set as screensaver']]) {
		const {els, reqs} = run(mode);
		eq([els.pics.style.display, els.vid.style.display, els.setvid.textContent, reqs.length, reqs[0] && reqs[0].m, reqs[0] && reqs[0].u], ['none', 'block', btn, 1, 'GET', '/Tok12345/caps'], `page (${mode}): picture part hidden, video part shown, button "${btn}", asks /caps (no /look)`);
		els.vf.files = [{name: 'a b.mp4', size: 5 * 1048576}]; els.vf.onchange();
		eq([els.vinfo.textContent, els.setvid.style.display], ['a b.mp4 (5 MB)', 'block'], `page (${mode}): name and size shown, button appears`);
		els.setvid.onclick();
		eq([reqs.length, reqs[1].m, reqs[1].u], [2, 'GET', '/Tok12345/room?size=5242880'], `page (${mode}): asks /room first`);
		reqs[1].status = 200; reqs[1].onload();
		eq([reqs.length, reqs[2].m, reqs[2].u, reqs[2].body.size], [3, 'POST', '/Tok12345/video?n=a%20b.mp4', 5 * 1048576], `page (${mode}): then posts the file (name encoded)`);
		reqs[2].upload.onprogress({lengthComputable: true, loaded: 2621440, total: 5242880});
		eq([els.barf.style.width, els.bar.style.display, /Sending 50%/.test(els.m.textContent)], ['50%', 'block', true], `page (${mode}): progress bar 50%`);
		reqs[2].status = 200; reqs[2].onload();
		eq([els.bar.style.display, els.setvid.style.display, /^Sent/.test(els.m.textContent)], ['none', 'none', true], `page (${mode}): done: bar hidden, button hidden`);
	}
	{
		const {els, reqs} = run('video');
		els.vf.files = [{name: 'b.mp4', size: 100}]; els.vf.onchange(); els.setvid.onclick();
		reqs[1].status = 507; reqs[1].responseText = 'Not enough space on the TV (10 MB free)'; reqs[1].onload();
		eq([reqs.length, els.m.textContent, els.bar.style.display], [2, 'Not enough space on the TV (10 MB free)', 'none'], 'page (video): no room: the TV text shows, nothing is sent');
		els.setvid.onclick();
		eq(reqs.length, 3, 'page (video): after a refusal the button works again');
	}
	{
		const {els, reqs} = run('wall');
		eq([els.pics, els.vid, reqs.length, reqs[0] && reqs[0].u], [undefined, undefined, 1, '/Tok12345/look'], 'page (pictures): unchanged: both parts untouched, asks for the look');
	}
	{
		// p60c: icon mode: the picture page without the Home preview; no look request, button and texts for an icon, /set unchanged
		const {els, reqs} = run('icon');
		eq([els.setwall.textContent, els.row.style.display, els.cap.style.display, els.note.style.display, els.pics, els.vid, reqs.length], ['Use as icon', 'none', 'none', 'none', undefined, undefined, 0], 'page (icon): button Use as icon, preview texts hidden, picture part kept, no look request');
		eq([c.PHONE_PAGE_JS.indexOf('if(!look&&MODE=="wall")getLook()') > 0, c.PHONE_PAGE_JS.indexOf('Done: the TV now uses the picture as the icon.') > 0], [true, true], 'page: choosing a picture asks the look only in picture mode; icon done text present');
		eq(c.PU_SCRIPT_TEXT.indexOf('VK=icon') > 0 && c.PU_SCRIPT_TEXT.indexOf('VK=icon; fi') > 0, true, 'launcher script: mode icon sets the page mode and no video folder');
	}
	eq([c.sizeText(5 * 1048576), c.sizeText(1610612736), c.progressPercent(250, 1000), c.progressPercent(5, 0), c.progressPercent(2000, 1000)], ['5 MB', '1.50 GB', 25, 0, 100], 'size text and percent');
	eq(/MODE@@/.test(c.PHONE_PAGE_JS) && c.PHONE_PAGE.indexOf('id=vid') !== -1 && ['vf', 'setvid', 'bar', 'barf', 'vinfo', 'pics'].every((id) => c.PHONE_PAGE.indexOf('id=' + id) !== -1), true, 'page has the video part and the mode placeholder');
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
