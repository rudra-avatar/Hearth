// Test 148 (V1, webOS 26 report: "Media load rejected by URL safety check"): pure parts of "try every way to play one video file".
import {VIDEO_DIR} from './videowall';

export const APP_DIR_FALLBACK = '/media/developer/apps/usr/palm/applications/tld.my.customlauncher';
export const TRIAL_FOLDER = '_vtest';          // made inside the app folder for the test, removed afterwards
export const HV_LINK = VIDEO_DIR + '/_hvtest';          // + extension
export const SERVER_JS = '/tmp/hearth-vt.js';
export const SERVER_PY = '/tmp/hearth-vt.py';
export const REPORT_FILE = '/tmp/hearth-video-methods.txt';
export const MSE_CLIP = 'saver/probe-mse.mp4';
export const MSE_TYPE = 'video/mp4; codecs="avc1.640029"';
export const OWN_CLIP = 'saver/probe-1080.mp4';
export const COPY_MAX = 500 * 1024 * 1024;
export const BLOB_MAX = 150 * 1024 * 1024;

export function extOf (path: string): string {
	const m = /\.([A-Za-z0-9]{2,4})$/.exec(path);
	return m ? m[1].toLowerCase() : 'mp4';
}

export function mimeOf (ext: string): string {
	return ext === 'webm' ? 'video/webm' : ext === 'mov' ? 'video/quicktime' : ext === 'mkv' ? 'video/x-matroska' : 'video/mp4';
}

/** The app's own folder, from the page address (file://.../index.html). */
export function appDirFrom (href: string): string {
	const m = /^file:\/\/(\/[^?#]*)\/[^/?#]*(\?|#|$)/.exec(href);
	if (!m) return APP_DIR_FALLBACK;
	try { return decodeURIComponent(m[1]); } catch (e) { return APP_DIR_FALLBACK; }
}

/** One shell word, whatever the file name holds. */
export function shq (s: string): string {
	return "'" + s.replace(/'/g, "'\\''") + "'";
}

/** Makes the two links (and, when small enough and there is room, the copy). Prints size=, link=, hv= and copy=. */
export function prepareCommand (path: string, appDir: string): string {
	const ext = extOf(path);
	const dir = appDir + '/' + TRIAL_FOLDER;
	return [
		`F=${shq(path)}; D=${shq(dir)}; H=${shq(HV_LINK + '.' + ext)}`,
		'rm -rf "$D"; rm -f "$H"',
		'[ -f "$F" ] || { echo "size=-"; exit 0; }',
		'S=$(stat -c %s "$F"); echo "size=$S"',
		`mkdir -p "$D" && ln -s "$F" "$D/link.${ext}" && echo link=ok || echo link=failed`,
		`mkdir -p ${shq(VIDEO_DIR)}; ln -s "$F" "$H" && echo hv=ok || echo hv=failed`,
		`FREE=$(df -k "$D" | tail -n 1 | awk '{print $(NF-2)}')`,
		`if [ "$S" -gt ${COPY_MAX} ]; then echo copy=toobig; elif [ "$((S / 1024 + 51200))" -gt "$FREE" ]; then echo copy=nospace; elif cp "$F" "$D/copy.${ext}" && chmod 644 "$D/copy.${ext}"; then echo copy=ok; else rm -f "$D/copy.${ext}"; echo copy=failed; fi`
	].join('\n');
}

export interface Prepared { size: number; link: string; hv: string; copy: string }

export function parsePrepared (out: string): Prepared {
	const get = (k: string) => { const m = new RegExp('^' + k + '=(.*)$', 'm').exec(out); return m ? m[1].trim() : ''; };
	const size = parseInt(get('size'), 10);
	return {size: isNaN(size) ? -1 : size, link: get('link'), hv: get('hv'), copy: get('copy')};
}

export function cleanCommand (path: string, appDir: string): string {
	return `rm -rf ${shq(appDir + '/' + TRIAL_FOLDER)}; rm -f ${shq(HV_LINK + '.' + extOf(path))} ${SERVER_JS} ${SERVER_PY} /tmp/hearth-vt.log; echo cleaned`;
}

// A server for ONE file, on the TV itself only (127.0.0.1), with byte ranges; it ends by itself after 2 minutes.
export const NODE_SERVER = [
	"var http=require('http'),fs=require('fs');",
	'var f=process.argv[2],port=+process.argv[3],type=process.argv[4];',
	'http.createServer(function(q,r){',
	" var s=fs.statSync(f).size,m=/bytes=(\\d*)-(\\d*)/.exec(q.headers.range||''),a=0,b=s-1,code=200;",
	' if(m){if(m[1]){a=+m[1];if(m[2])b=Math.min(+m[2],b);}else if(m[2]){a=Math.max(0,s-(+m[2]));}code=206;}',
	" var h={'Content-Type':type,'Accept-Ranges':'bytes','Content-Length':b-a+1,'Access-Control-Allow-Origin':'*'};",
	" if(code===206)h['Content-Range']='bytes '+a+'-'+b+'/'+s;",
	" r.writeHead(code,h);if(q.method==='HEAD')return r.end();fs.createReadStream(f,{start:a,end:b}).pipe(r);",
	"}).listen(port,'127.0.0.1');",
	'setTimeout(function(){process.exit(0)},120000);'
].join('\n');

export const PY_SERVER = [
	'import os,re,sys,threading',
	'from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer',
	'f,port,typ=sys.argv[1],int(sys.argv[2]),sys.argv[3]',
	'class H(BaseHTTPRequestHandler):',
	'    def do_GET(s):',
	'        n=os.path.getsize(f); a,b,c=0,n-1,200',
	"        m=re.search(r'bytes=(\\d*)-(\\d*)',s.headers.get('Range') or '')",
	'        if m:',
	'            c=206',
	'            if m.group(1):',
	'                a=int(m.group(1))',
	'                if m.group(2): b=min(int(m.group(2)),b)',
	'            elif m.group(2): a=max(0,n-int(m.group(2)))',
	'        s.send_response(c)',
	"        for k,v in (('Content-Type',typ),('Accept-Ranges','bytes'),('Content-Length',str(b-a+1)),('Access-Control-Allow-Origin','*')): s.send_header(k,v)",
	"        if c==206: s.send_header('Content-Range','bytes %d-%d/%d'%(a,b,n))",
	'        s.end_headers()',
	"        with open(f,'rb') as h:",
	'            h.seek(a); left=b-a+1',
	'            while left>0:',
	'                d=h.read(min(65536,left))',
	'                if not d: break',
	'                try: s.wfile.write(d)',
	'                except Exception: return',
	'                left-=len(d)',
	'    def log_message(s,*a): pass',
	'threading.Timer(120,lambda: os._exit(0)).start()',
	"ThreadingHTTPServer(('127.0.0.1',port),H).serve_forever()"
].join('\n');

/** Writes both server scripts and starts the one the TV can run. Prints `pid=<n> engine=<node|python3>` or `noengine`. */
export function serverCommand (path: string, port: number): string {
	const type = mimeOf(extOf(path));
	return [
		`cat > ${SERVER_JS} <<'HVT'`, NODE_SERVER, 'HVT',
		`cat > ${SERVER_PY} <<'HVT'`, PY_SERVER, 'HVT',
		`N=$(command -v node || command -v nodejs); P=$(command -v python3); E=node; S=${SERVER_JS}`,
		`if [ -z "$N" ]; then N="$P"; E=python3; S=${SERVER_PY}; fi`,
		'[ -z "$N" ] && { echo noengine; exit 0; }',
		`"$N" "$S" ${shq(path)} ${port} ${shq(type)} </dev/null >/tmp/hearth-vt.log 2>&1 &`,
		'PID=$!; sleep 1; kill -0 $PID 2>/dev/null && echo "pid=$PID engine=$E" || { echo "failed"; tail -n 3 /tmp/hearth-vt.log; }'
	].join('\n');
}

export interface TrialLine { id: string; name: string; ok: boolean; note: string }

export function trialText (t: TrialLine): string {
	return `${t.id}. ${t.ok ? 'PLAYS' : 'NO   '}  ${t.name}: ${t.note.length > 120 ? t.note.slice(0, 119) + '…' : t.note}`;
}

/** 2.3.6 S4: the video wallpaper's own server (lib/videomethod.ts); kept here so the undo-all commands stay free of page code. */
export const SERVER_BASE = '/tmp/hearth-vw-server';
export const STOP_SERVER_COMMAND = `P=$(cat ${SERVER_BASE}.pid 2>/dev/null); [ -n "$P" ] && grep -q hearth-vw-server "/proc/$P/cmdline" 2>/dev/null && kill "$P"; rm -f ${SERVER_BASE}.pid; true`;
