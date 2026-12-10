// Test 49 (p57a, 2.3.1): "Online services check". Asks the two services planned for 2.3.1 the way Hearth would: wallhaven (online
// wallpapers, PR #75) and MET Norway (weather service, PR #76). For each: through the web view (XHR, so a missing CORS permission shows
// as status 0) and, on a rooted TV, through the TV's curl (status, the CORS header the server sends, and for MET with and without a
// named User-Agent). Reads only public pages; saves nothing, changes no setting.

import {exec} from './apps';
import {isWebOS} from './luna';
import {metUrl, parseMet} from './weather';
import {searchUrl} from './onlinephotos';
import {classifyFailure, rootState} from './failure';
import type {ProbeResult, ProbeTest} from './probe';

const WALLHAVEN = searchUrl('nature');          // p57c: the very address the slideshow asks
const SAFE_URL = /^https:\/\/[A-Za-z0-9._\/?=&,%-]+$/;

interface WebReply {status: number; ms: number; bytes: number; type: string; text: string; error: string}

function viaWebView (url: string): Promise<WebReply> {
	return new Promise<WebReply>((resolve) => {
		const start = Date.now();
		const request = new XMLHttpRequest();
		const done = (error: string): void => resolve({
			status: request.status, ms: Date.now() - start, error,
			bytes: request.responseText ? request.responseText.length : 0,
			type: error ? '' : (request.getResponseHeader('Content-Type') || ''),
			text: error ? '' : request.responseText
		});
		request.open('GET', url, true);
		request.timeout = 15000;
		request.onload = () => done('');
		request.onerror = () => done('network error or blocked (no CORS permission, certificate or no route)');
		request.ontimeout = () => done('timed out');
		try { request.send(); } catch (e) { done('send failed'); }
	});
}

function webLine (r: WebReply): string {
	return r.error ? `web view: FAILED ${r.error}, status ${r.status}, ${r.ms} ms` : `web view: HTTP ${r.status}, ${r.bytes} chars, ${r.ms} ms, ${r.type || 'no content type'}`;
}

/** The TV's curl: one line with the status; `ua` names a User-Agent (empty = curl's own); `withOrigin` also reports the CORS header. */
function shellStatus (url: string, ua: string, withOrigin: boolean): Promise<string> {
	if (!SAFE_URL.test(url)) return Promise.resolve('unsafe address');
	const origin = (window.location.origin || 'file://').replace(/[^A-Za-z0-9:\/._-]/g, '');
	const agent = ua ? `-A '${ua.replace(/[^A-Za-z0-9 ._\/-]/g, '')}'` : '';
	const origH = withOrigin ? `-H 'Origin: ${origin}'` : '';
	const cmd = `U='${url}'; curl -s -m 15 ${agent} ${origH} -D /tmp/hearth-online-h.txt -o /dev/null -w 'HTTP %{http_code}, %{size_download} bytes, %{time_total} s' "$U"; echo; `
		+ (withOrigin ? `grep -i '^access-control-allow-origin' /tmp/hearth-online-h.txt || echo 'no Access-Control-Allow-Origin header'; ` : '')
		+ 'rm -f /tmp/hearth-online-h.txt';
	return exec(cmd, 40000).then((out) => out.replace(/\s+$/, '').split('\n').join(' | ')).catch((e: Error) => 'curl not run: ' + (e && e.message ? e.message : 'failed'));
}

/** p57c: the full picture downloaded through the web view as the slideshow does it (needs the image host's CORS permission). */
function pictureDownload (url: string): Promise<string> {
	return new Promise<string>((resolve) => {
		const start = Date.now();
		const request = new XMLHttpRequest();
		try {
			request.open('GET', url, true);
			request.responseType = 'blob';
			request.timeout = 60000;
		} catch (e) { resolve('could not start'); return; }
		request.onload = () => {
			const b = request.response as Blob | null;
			resolve(`HTTP ${request.status}, ${b ? b.size : 0} bytes, ${b && b.type ? b.type : 'no type'}, ${Date.now() - start} ms${request.status === 200 && b ? ' (the slideshow can keep pictures)' : ''}`);
		};
		request.onerror = () => resolve(`FAILED, status ${request.status}: blocked (no CORS permission) or no route; the slideshow then loads pictures by address and keeps none over a restart`);
		request.ontimeout = () => resolve('timed out after 60 s');
		try { request.send(); } catch (e) { resolve('send failed'); }
	});
}

function pictureLoads (url: string): Promise<string> {
	return new Promise<string>((resolve) => {
		const start = Date.now();
		const img = new Image();
		const timer = window.setTimeout(() => { img.onload = null; img.onerror = null; resolve('did not load within 15 s'); }, 15000);
		img.onload = () => { window.clearTimeout(timer); resolve(`loaded ${img.naturalWidth}x${img.naturalHeight} in ${Date.now() - start} ms`); };
		img.onerror = () => { window.clearTimeout(timer); resolve('FAILED to load'); };
		img.src = url;
	});
}

function run (): Promise<ProbeResult> {
	const shellOk = isWebOS() && rootState() !== 'no';
	const lines: string[] = [];
	let ok = true;
	let full = '';          // p57c: the first picture's address, downloaded below
	return viaWebView(WALLHAVEN).then((w) => {
		lines.push('wallhaven search', '  ' + webLine(w));
		let thumb = '';
		if (!w.error && w.status === 200) {
			try {
				const body = JSON.parse(w.text);
				const list = body && body.data ? body.data : [];
				lines.push(`  reply: ${list.length} pictures${body && body.meta && body.meta.total !== undefined ? ', total ' + body.meta.total : ''}`);
				const first = list[0];
				if (first && first.path) lines.push(`  first picture: ${first.resolution || '?'}, ${first.file_size || '?'} bytes`);
				if (first && typeof first.path === 'string' && SAFE_URL.test(first.path)) full = first.path;
				if (first && first.thumbs && typeof first.thumbs.small === 'string' && SAFE_URL.test(first.thumbs.small)) thumb = first.thumbs.small;
			} catch (e) { lines.push('  reply is not JSON'); ok = false; }
		} else ok = false;
		return thumb ? pictureLoads(thumb).then((s) => { lines.push('  small preview as <img>: ' + s); }) : undefined;
	}).then(() => (full ? pictureDownload(full).then((s) => { lines.push('  full picture as a download (web view): ' + s); }) : undefined))
	.then(() => undefined).then(() => (shellOk ? shellStatus(WALLHAVEN, 'Hearth-online-test', true).then((s) => { lines.push('  TV curl: ' + s); }) : undefined))
		.then(() => viaWebView(metUrl(51.5, -0.12)))
		.then((m) => {
			lines.push('MET Norway forecast', '  ' + webLine(m));
			if (!m.error && m.status === 200) {
				const d = parseMet(m.text, 51.5, -0.12, Date.now());
				lines.push(d ? `  reply read: ${d.tempC} C now, high ${d.highC}, low ${d.lowC}, code ${d.code}` : '  reply NOT readable by Hearth');
				if (!d) ok = false;
			} else ok = false;
			return shellOk ? shellStatus(metUrl(51.5, -0.12), 'Hearth-online-test', true).then((s) => { lines.push('  TV curl, named User-Agent: ' + s); })
				.then(() => shellStatus(metUrl(51.5, -0.12), '', false)).then((s) => { lines.push('  TV curl, curl\'s own User-Agent: ' + s); }) : undefined;
		})
		.then(() => {
			if (!shellOk) lines.push('TV curl lines skipped (needs a rooted TV).');
			lines.push(`Page origin: ${window.location.origin || 'unknown'}. Status 0 in the web view with a good TV curl status = the web view is refused (CORS or certificate).`);
			return {ok, text: lines.join('\n')};
		});
}

export const ONLINE_TESTS: ProbeTest[] = [
	{
		id: 'onlinecheck', label: '49. Online services check: wallhaven and MET Norway (about 40 s)',
		description: 'Asks wallhaven (online wallpapers) and MET Norway (weather) once, through the web view and, when rooted, through the TV\'s curl, and shows the status and whether the web view is allowed. Reads public pages only; saves nothing.',
		run: () => run().catch((e): ProbeResult => ({ok: false, text: `FAILED (${classifyFailure(e)}): ${String(e && (e as Error).message ? (e as Error).message : e)}`}))
	}
];
