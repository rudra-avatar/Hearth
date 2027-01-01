// 2.3.6 S4 (user 2026-12-31): the ways to play one video-wallpaper file, tried in this order until one plays: the file itself, a link in the
// app folder, a copy in the app folder, a small server on the TV (127.0.0.1 only). The one that played is remembered on this TV (its own
// localStorage key: not a setting, so never exported) and used first for every later video. All but `file` need a rooted TV.
import {exec} from './apps';
import {linkVideo, linkName, LINK_FOLDER} from './videolink';
import {appDirFrom, mimeOf, extOf, shq, COPY_MAX, NODE_SERVER, PY_SERVER, SERVER_BASE, STOP_SERVER_COMMAND} from './videotrials';
import {videoFileUrl} from './videowall';

export type VideoMethod = 'file' | 'link' | 'copy' | 'server';
export const VIDEO_METHODS: readonly VideoMethod[] = ['file', 'link', 'copy', 'server'];

const METHOD_KEY = 'hearth.videoMethod';
const SERVER_KEY = 'hearth.videoServer';          // set while our server may be running
export const SERVER_PORT = 38917;

function read (key: string): string { try { return window.localStorage.getItem(key) || ''; } catch (e) { return ''; } }
function write (key: string, value: string): void {
	try { if (value) window.localStorage.setItem(key, value); else window.localStorage.removeItem(key); } catch (e) { /* searched again next time */ }
}

export function savedMethod (): VideoMethod | null {
	const m = read(METHOD_KEY) as VideoMethod;
	return VIDEO_METHODS.indexOf(m) === -1 ? null : m;
}
export function saveMethod (m: VideoMethod | null): void { write(METHOD_KEY, m || ''); }

/** The saved method first (when there is one), then the others in the fixed order. */
export function methodQueue (saved: VideoMethod | null): VideoMethod[] {
	return (saved ? [saved] : []).concat(VIDEO_METHODS.filter((m) => m !== saved));
}

export function copyCommand (path: string, appDir: string, name: string): string {
	return [
		`F=${shq(path)}; D=${shq(appDir + '/' + LINK_FOLDER)}; C="$D/${name}"`,
		'[ -f "$F" ] && mkdir -p "$D" || { echo failed; exit 0; }',
		'S=$(stat -c %s "$F")',
		'[ -f "$C" ] && [ "$(stat -c %s "$C")" = "$S" ] && [ ! "$F" -nt "$C" ] && { echo copied; exit 0; }',
		'rm -f "$D"/copy-* "$D"/wall-*',
		`[ "$S" -le ${COPY_MAX} ] || { echo toobig; exit 0; }`,
		`FREE=$(df -k "$D" | tail -n 1 | awk '{print $(NF-2)}')`,
		'[ "$((S / 1024 + 51200))" -le "$FREE" ] || { echo nospace; exit 0; }',
		'cp "$F" "$C.part" && chmod 644 "$C.part" && mv "$C.part" "$C" && echo copied || { rm -f "$C.part"; echo failed; }'
	].join('\n');
}

/** One server for one file. It stays until it is stopped or the TV restarts (the test server's 2-minute end is left out). */
export function serverStartCommand (path: string): string {
	const node = NODE_SERVER.split('\n').filter((l) => l.indexOf('process.exit') === -1).join('\n');
	const py = PY_SERVER.split('\n').filter((l) => l.indexOf('os._exit') === -1).join('\n');
	return [
		STOP_SERVER_COMMAND,
		`cat > ${SERVER_BASE}.js <<'HVW'`, node, 'HVW',
		`cat > ${SERVER_BASE}.py <<'HVW'`, py, 'HVW',
		`N=$(command -v node || command -v nodejs); S=${SERVER_BASE}.js`,
		`[ -n "$N" ] || { N=$(command -v python3); S=${SERVER_BASE}.py; }`,
		'[ -n "$N" ] || { echo noengine; exit 0; }',
		// #54: a process started through the Homebrew service must not keep its sockets (fds 3 and up)
		`( for f in /proc/self/fd/*; do n=\${f##*/}; case "$n" in [3-9]) eval "exec $n>&-" ;; esac; done; exec nohup "$N" "$S" ${shq(path)} ${SERVER_PORT} ${shq(mimeOf(extOf(path)))} </dev/null >${SERVER_BASE}.log 2>&1 ) >/dev/null 2>&1 &`,
		`P=$!; sleep 1; kill -0 "$P" 2>/dev/null && { echo "$P" > ${SERVER_BASE}.pid; echo serving; } || echo failed`
	].join('\n');
}

/** Gets the TV ready for one method and resolves with the address to play. `tvError` marks "the TV did not answer" (not the video's fault). */
export function videoAddress (method: VideoMethod, path: string): Promise<string> {
	if (method === 'file') return Promise.resolve(videoFileUrl(path));
	if (method === 'link') return linkVideo(path);
	const need = (out: string, word: string, url: string): string => {
		if (!new RegExp('^' + word + '$', 'm').test(out)) throw new Error(`${method}: the TV answered "${out.trim().slice(0, 60)}"`);
		return url;
	};
	if (method === 'copy') {
		const name = 'copy-' + linkName(path).slice(5);
		return exec(copyCommand(path, appDirFrom(window.location.href), name), 120000).then((out) => need(out, 'copied', `${LINK_FOLDER}/${name}`));
	}
	write(SERVER_KEY, '1');
	return exec(serverStartCommand(path), 20000).then((out) => need(out, 'serving', `http://127.0.0.1:${SERVER_PORT}/${linkName(path)}`));
}

/** Stops our server if one may be running. */
export function stopVideoServer (): void {
	if (!read(SERVER_KEY)) return;
	exec(STOP_SERVER_COMMAND, 10000).then(() => write(SERVER_KEY, ''), () => undefined);
}
