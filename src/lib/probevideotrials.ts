// Test 148 (V1): plays ONE chosen video in every way Hearth could, and shows the result full screen for a photo.
// Screen texts are English only (a test, like the rest of the Tests tab). Links, copy and server are removed at the end.
import {exec} from './apps';
import {log} from './log';
import {ensureNetFolder} from './netfolder';
import {inNetFolder} from './netfoldercmd';
import {mediaErrorDetail} from './probevideocmd';
import {videoFileUrl} from './videowall';
import {BLOB_MAX, HV_LINK, MSE_CLIP, MSE_TYPE, OWN_CLIP, REPORT_FILE, TRIAL_FOLDER, appDirFrom, cleanCommand, extOf, mimeOf, parsePrepared, prepareCommand, serverCommand, shq, trialText} from './videotrials';
import type {TrialLine} from './videotrials';
import type {ProbeResult} from './probe';

const msg = (e: unknown): string => String(e && (e as Error).message ? (e as Error).message : e || 'unknown').replace(/\s+/g, ' ');

/** A source to try: an address, or a function that attaches it to the element (MSE). `skip` says why it cannot be tried. */
interface Source { url?: string; attach?: (v: HTMLVideoElement, fail: (why: string) => void) => void; skip?: string; done?: () => void }

function readFile (url: string, type: 'blob' | 'arraybuffer'): Promise<Blob | ArrayBuffer> {
	return new Promise((resolve, reject) => {
		const x = new XMLHttpRequest();
		x.open('GET', url);
		x.responseType = type;
		x.timeout = 20000;
		x.onload = () => { if (x.response && (x.status === 200 || x.status === 0)) resolve(x.response); else reject(new Error('read answered ' + x.status)); };
		x.onerror = () => reject(new Error('the page may not read this file'));
		x.ontimeout = () => reject(new Error('read took over 20 s'));
		x.send();
	});
}

export function runVideoTrials (path: string): Promise<ProbeResult> {
	const html = document.documentElement;
	const root = document.getElementById('root');
	const saved = [root ? root.style.visibility : '', html.style.background, document.body.style.background, html.className];
	const appDir = appDirFrom(window.location.href);
	const ext = extOf(path);
	const name = path.slice(path.lastIndexOf('/') + 1);

	const box = document.createElement('div');
	box.style.cssText = 'position:fixed;left:0;top:0;width:1920px;height:1080px;z-index:2147483647;background:transparent;';
	const panel = document.createElement('div');
	panel.style.cssText = 'position:absolute;left:40px;top:40px;max-width:1840px;padding:14px 20px;background:rgba(0,0,0,0.75);color:#fff;font:30px/1.35 sans-serif;white-space:pre-wrap;word-break:break-word;';
	box.appendChild(panel);
	let stopped = false;
	let finished = false;
	let current: (() => void) | null = null;
	const restore = () => {
		if (root) root.style.visibility = saved[0];
		html.style.background = saved[1];
		document.body.style.background = saved[2];
		html.className = saved[3];
	};
	const onKey = (e: KeyboardEvent): void => {
		const code = e.keyCode;
		e.preventDefault();
		e.stopPropagation();
		const back = code === 461 || code === 27 || code === 8;
		if (finished) {
			if (!back && code !== 13) return;
			window.removeEventListener('keydown', onKey, true);
			if (box.parentNode) box.parentNode.removeChild(box);
			restore();
		} else if (back) {
			stopped = true;
			if (current) current();
		}
	};
	window.addEventListener('keydown', onKey, true);
	if (root) root.style.visibility = 'hidden';
	html.classList.remove('videoblack');
	html.classList.remove('videowall');
	html.style.background = 'transparent';
	document.body.style.background = 'transparent';
	document.body.appendChild(box);

	const lines: TrialLine[] = [];
	const head = [`Hearth video test 148. File: ${name}`];

	/** Plays one source on its own element: PLAYS = the video time moved. */
	const play = (id: string, title: string, src: Source): Promise<void> => new Promise<void>((resolve) => {
		const add = (ok: boolean, note: string) => { lines.push({id, name: title, ok, note}); log(`video test 148: ${trialText(lines[lines.length - 1])}`); };
		if (stopped) { add(false, 'not tried (stopped by Back)'); resolve(); return; }
		if (src.skip) { add(false, 'not tried: ' + src.skip); resolve(); return; }
		const v = document.createElement('video');
		v.style.cssText = 'position:absolute;left:0;top:0;width:1920px;height:1080px;background:transparent;';
		v.muted = true;
		v.loop = true;
		v.preload = 'auto';
		box.insertBefore(v, panel);
		panel.textContent = `Test ${id} of I: ${title}\nLook at the screen: do you see a moving picture?  (Back stops)`;
		let ended = false;
		let playing = false;
		let timer = 0;
		const t0 = Date.now();
		const finish = (ok: boolean, note: string) => {
			if (ended) return;
			ended = true;
			current = null;
			window.clearTimeout(timer);
			try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) { /* dropped anyway */ }
			box.removeChild(v);
			if (src.done) src.done();
			add(ok, note);
			window.setTimeout(resolve, 700);
		};
		current = () => finish(false, 'stopped by Back');
		v.addEventListener('error', () => finish(false, mediaErrorDetail(v.error ? v.error.code : 0, v.error ? v.error.message : '')));
		v.addEventListener('playing', () => {
			if (playing || ended) return;
			playing = true;
			const startMs = Date.now() - t0;
			const at = v.currentTime;
			window.clearTimeout(timer);
			timer = window.setTimeout(() => finish(v.currentTime !== at, v.currentTime !== at ? `${v.videoWidth}x${v.videoHeight} after ${startMs} ms` : 'started but stood still'), 3000);
		});
		timer = window.setTimeout(() => finish(false, 'no picture after 10 s'), 10000);
		try {
			if (src.attach) src.attach(v, (why) => finish(false, why)); else v.src = src.url as string;
			const p = v.play() as Promise<void> | undefined;
			if (p && p.catch) p.catch((e: unknown) => { window.setTimeout(() => finish(false, 'play refused: ' + msg(e)), 500); });
		} catch (e) { finish(false, msg(e)); }
	});

	const run = async (): Promise<ProbeResult> => {
		panel.textContent = 'Preparing the test...';
		if (inNetFolder(path)) await ensureNetFolder().catch(() => undefined);
		let prepFail = '';
		const prep = await exec(prepareCommand(path, appDir), 120000).then(parsePrepared, (e) => { prepFail = 'the TV refused the command: ' + msg(e).slice(0, 60); return parsePrepared(''); });
		const why = (v: string, what: string) => prepFail || (v === 'ok' ? '' : `${what} ${v || 'failed'}`);
		const chrome = /Chrome\/([\d.]+)/.exec(navigator.userAgent);
		head.push(`${prep.size >= 0 ? (prep.size / 1048576).toFixed(1) + ' MB' : 'size unknown'}  |  Chromium ${chrome ? chrome[1] : '?'}  |  page ${window.location.protocol}//, origin ${String((window as unknown as {origin?: string}).origin)}`);

		await play('A', 'Hearth\'s own clip, short address', {url: OWN_CLIP});
		await play('B', 'Hearth\'s own clip, file:// address', {url: window.location.href.replace(/[^/]*([?#].*)?$/, '') + OWN_CLIP});
		await play('C', 'your file, as Hearth does now', {url: videoFileUrl(path)});
		await play('D', 'your file, link without spaces', why(prep.hv, 'link') ? {skip: why(prep.hv, 'link')} : {url: videoFileUrl(HV_LINK + '.' + ext)});
		await play('E', 'your file, link inside Hearth\'s folder', why(prep.link, 'link') ? {skip: why(prep.link, 'link')} : {url: `${TRIAL_FOLDER}/link.${ext}`});
		await play('F', 'your file, copy inside Hearth\'s folder', why(prep.copy, 'copy') ? {skip: why(prep.copy, 'copy')} : {url: `${TRIAL_FOLDER}/copy.${ext}`});

		let blob: Source;
		if (prep.size > BLOB_MAX) blob = {skip: 'file over 150 MB'};
		else {
			try {
				const data = await readFile(videoFileUrl(path), 'blob') as Blob;
				const url = URL.createObjectURL(new Blob([data], {type: mimeOf(ext)}));
				blob = {url, done: () => URL.revokeObjectURL(url)};
			} catch (e) { blob = {skip: msg(e)}; }
		}
		await play('G', 'your file, loaded into memory first', blob);

		const port = 20000 + Math.floor(Math.random() * 30000);
		let pid = '';
		let server: Source;
		if (prepFail) server = {skip: prepFail};
		else {
			const out = stopped ? '' : await exec(serverCommand(path, port), 15000).then((o) => o.trim(), (e) => msg(e));
			const m = /pid=(\d+) engine=(\w+)/.exec(out);
			if (m) { pid = m[1]; server = {url: `http://127.0.0.1:${port}/video.${ext}`}; head.push(`web server: ${m[2]}`); } else server = {skip: 'no web server: ' + (out || 'stopped').slice(0, 80)};
		}
		await play('H', 'your file, web server on the TV', server);
		if (pid) await exec(`kill ${shq(pid)} 2>/dev/null; echo`, 6000).catch(() => undefined);

		let mse: Source;
		const MS = window.MediaSource;
		if (!MS || !MS.isTypeSupported(MSE_TYPE)) mse = {skip: 'this TV has no MediaSource for H.264'};
		else {
			try {
				const data = await readFile(MSE_CLIP, 'arraybuffer') as ArrayBuffer;
				const source = new MS();
				const url = URL.createObjectURL(source);
				mse = {
					done: () => URL.revokeObjectURL(url),
					attach: (v, fail) => {
						source.addEventListener('sourceopen', () => {
							try {
								const buffer = source.addSourceBuffer(MSE_TYPE);
								buffer.addEventListener('updateend', () => { try { if (source.readyState === 'open') source.endOfStream(); } catch (e) { fail(msg(e)); } });
								buffer.appendBuffer(data);
							} catch (e) { fail(msg(e)); }
						});
						v.src = url;
					}
				};
			} catch (e) { mse = {skip: msg(e)}; }
		}
		await play('I', 'Hearth\'s own clip, sent in pieces (MSE)', mse);

		await exec(cleanCommand(path, appDir), 30000).catch(() => undefined);
		const text = head.concat(lines.map(trialText)).join('\n');
		exec(`printf '%s\\n' ${shq(text)} > ${REPORT_FILE}`, 6000).catch(() => undefined);
		return {ok: lines.some((l) => l.ok && 'CDEFGH'.indexOf(l.id) >= 0), text};
	};

	const show = (r: ProbeResult): ProbeResult => {
		finished = true;
		box.style.background = '#000';
		panel.style.cssText = 'position:absolute;left:30px;top:24px;width:1860px;color:#fff;font:28px/1.42 sans-serif;white-space:pre-wrap;word-break:break-word;';
		panel.textContent = r.text + '\n\nPlease take a photo of this screen.  OK or Back closes it.';
		return r;
	};

	return run().then(show, (e) => {
		exec(cleanCommand(path, appDir), 30000).catch(() => undefined);
		return show({ok: false, text: head.concat(lines.map(trialText), 'TEST FAILED: ' + msg(e)).join('\n')});
	});
}
