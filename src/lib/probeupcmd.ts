// Tests 94-96 (p9, 2.2.1): pure parts of the QR/phone wallpaper upload probe (scripts, commands, parsers), testable on their own
// (scripts/test-probeup.mjs). Question: can a phone on the same Wi-Fi send a picture to a short-lived listener started on the TV
// (rooted exec, node or python3), and can that listener write a picture file on the TV? The probe saves into its OWN folder, not the
// wallpaper folder, and shows the address as text (the QR drawing is built only after the TV answers). The listener: private IPv4 only,
// random port, 8-character token in the address, one upload, JPEG header check, 12 MiB limit, ends after the upload or the time limit.

import {detached} from './fdclean';
import {PB_DIR} from './probebootcmd';

const SQ = String.fromCharCode(39);
export const UP_DIR = '/media/developer/hearth-upload-probe';
export const WP_DIR = '/media/developer/wallpapers';
export const UP_LOG = `${PB_DIR}/up-log.txt`;
export const UP_PID = `${PB_DIR}/up.pid`;
export const UP_SH = `${PB_DIR}/up.sh`;
export const UP_JS = `${PB_DIR}/up.js`;
export const UP_PY = `${PB_DIR}/up.py`;
/** Seconds the listener lives when nothing is uploaded. */
export const UP_LIMIT_S = 300;

/** The phone page: picks a picture, crops it to 16:9, draws 1920x1080, sends one JPEG. ASCII only. */
export const PHONE_PAGE = '<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><body style="font:20px sans-serif;padding:16px">'
	+ '<h3>Hearth wallpaper test</h3><input type=file accept="image/*" id=f><p id=m>Pick a picture.</p><script>'
	+ 'var f=document.getElementById("f"),m=document.getElementById("m");'
	+ 'f.onchange=function(){var file=f.files[0];if(!file)return;m.textContent="Reading...";var img=new Image();'
	+ 'img.onload=function(){var c=document.createElement("canvas");c.width=1920;c.height=1080;var x=c.getContext("2d");'
	+ 'var s=Math.max(1920/img.width,1080/img.height),w=img.width*s,h=img.height*s;x.drawImage(img,(1920-w)/2,(1080-h)/2,w,h);'
	+ 'c.toBlob(function(b){m.textContent="Sending "+Math.round(b.size/1024)+" KB...";var r=new XMLHttpRequest();r.open("POST",location.pathname+"/up");'
	+ 'r.onload=function(){m.textContent=r.status==200?"Done. Look at the TV.":"Refused: "+r.status};r.onerror=function(){m.textContent="Failed"};r.send(b)},"image/jpeg",0.94)};'
	+ 'img.onerror=function(){m.textContent="Cannot read this picture"};img.src=URL.createObjectURL(file)};</script>';

/** Node script (ES5, old node versions on the TV). Arguments: ip port token dir logfile seconds. */
export const NODE_SCRIPT_TEXT = [
	'var http=require("http"),fs=require("fs");',
	'var ip=process.argv[2],port=+process.argv[3],tok=process.argv[4],dir=process.argv[5],logf=process.argv[6],limit=+process.argv[7]*1000;',
	'var MAX=12*1024*1024,n=0,t0=Date.now();',
	'function log(s){try{fs.appendFileSync(logf,Math.round((Date.now()-t0)/1000)+"s "+s+"\\n");}catch(e){}}',
	'var PAGE=' + JSON.stringify(PHONE_PAGE) + ';',
	'function done(w){log("END "+w);try{srv.close();}catch(e){}setTimeout(function(){process.exit(0);},300);}',
	'var srv=http.createServer(function(q,r){',
	'var u=q.url.split("?")[0];',
	'if(q.method==="GET"&&u==="/"+tok){log("GET page from "+q.connection.remoteAddress);r.writeHead(200,{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"});r.end(PAGE);return;}',
	'if(q.method==="POST"&&u==="/"+tok+"/up"){',
	'if(n>=1){r.writeHead(409);r.end("done");return;}',
	'var len=0,ch=[],bad=false;',
	'q.on("data",function(d){if(bad)return;len+=d.length;if(len>MAX){bad=true;log("POST refused: over 12 MiB");r.writeHead(413);r.end("big");return;}ch.push(d);});',
	'q.on("end",function(){if(bad)return;var b=Buffer.concat(ch);',
	'if(b.length<4||b[0]!==255||b[1]!==216||b[2]!==255){log("POST refused: not a JPEG ("+b.length+" bytes)");r.writeHead(415);r.end("not jpeg");return;}',
	'var f=dir+"/up-"+Math.round(Date.now()/1000)+".jpg";',
	'try{fs.writeFileSync(f,b);}catch(e){log("WRITE ERROR "+e.message);r.writeHead(500);r.end("write");return;}',
	'n++;log("SAVED "+f+" "+b.length+" bytes");r.writeHead(200);r.end("ok");setTimeout(function(){done("uploaded");},1500);});',
	'return;}',
	'log("refused "+q.method+" "+u.slice(0,40));r.writeHead(404);r.end("no");});',
	'srv.on("error",function(e){log("LISTEN ERROR "+e.message);process.exit(1);});',
	'if(srv.setTimeout)srv.setTimeout(20000);',
	'srv.listen(port,ip,function(){log("LISTENING "+ip+":"+port);});',
	'setTimeout(function(){done("timeout");},limit);',
	''
].join('\n');

/** Python 3 script, the same behaviour. Arguments: ip port token dir logfile seconds. */
export const PY_SCRIPT_TEXT = [
	'import sys, time, threading',
	'from http.server import BaseHTTPRequestHandler, HTTPServer',
	'ip, port, tok, d, logf, limit = sys.argv[1], int(sys.argv[2]), sys.argv[3], sys.argv[4], sys.argv[5], int(sys.argv[6])',
	'MAX = 12 * 1024 * 1024',
	'st = {"n": 0}',
	't0 = time.time()',
	'PAGE = ' + JSON.stringify(PHONE_PAGE),
	'def log(s):',
	'    try:',
	'        with open(logf, "a") as f:',
	'            f.write("%ds %s\\n" % (time.time() - t0, s))',
	'    except Exception:',
	'        pass',
	'class H(BaseHTTPRequestHandler):',
	'    timeout = 20',
	'    def log_message(self, *a):',
	'        pass',
	'    def reply(self, c, b=b"", t="text/plain"):',
	'        self.send_response(c)',
	'        self.send_header("Content-Type", t)',
	'        self.send_header("Content-Length", str(len(b)))',
	'        self.send_header("Cache-Control", "no-store")',
	'        self.end_headers()',
	'        self.wfile.write(b)',
	'    def do_GET(self):',
	'        if self.path.split("?")[0] == "/" + tok:',
	'            log("GET page from " + self.client_address[0])',
	'            self.reply(200, PAGE.encode(), "text/html; charset=utf-8")',
	'        else:',
	'            log("refused GET")',
	'            self.reply(404, b"no")',
	'    def do_POST(self):',
	'        if self.path.split("?")[0] != "/" + tok + "/up":',
	'            log("refused POST")',
	'            self.reply(404, b"no")',
	'            return',
	'        if st["n"] >= 1:',
	'            self.reply(409, b"done")',
	'            return',
	'        try:',
	'            n = int(self.headers.get("Content-Length", "0"))',
	'        except ValueError:',
	'            n = 0',
	'        if n < 4 or n > MAX:',
	'            log("POST refused: size %d" % n)',
	'            self.reply(413, b"size")',
	'            return',
	'        b = self.rfile.read(n)',
	'        if b[:3] != b"\\xff\\xd8\\xff":',
	'            log("POST refused: not a JPEG (%d bytes)" % len(b))',
	'            self.reply(415, b"not jpeg")',
	'            return',
	'        p = "%s/up-%d.jpg" % (d, time.time())',
	'        try:',
	'            with open(p, "wb") as f:',
	'                f.write(b)',
	'        except Exception as e:',
	'            log("WRITE ERROR %s" % e)',
	'            self.reply(500, b"write")',
	'            return',
	'        st["n"] += 1',
	'        log("SAVED %s %d bytes" % (p, len(b)))',
	'        self.reply(200, b"ok")',
	'        threading.Timer(1.5, lambda: srv.shutdown()).start()',
	'try:',
	'    srv = HTTPServer((ip, port), H)',
	'except Exception as e:',
	'    log("LISTEN ERROR %s" % e)',
	'    sys.exit(1)',
	'log("LISTENING %s:%d" % (ip, port))',
	'threading.Timer(limit, lambda: srv.shutdown()).start()',
	'srv.serve_forever()',
	'log("END uploaded" if st["n"] else "END timeout")',
	''
].join('\n');

const PRIVATE = `grep -E ${SQ}^(10\\.|192\\.168\\.|172\\.(1[6-9]|2[0-9]|3[01])\\.)${SQ}`;
/** Finds the first private IPv4 address of the TV (`ip`, then `ifconfig`); prints nothing when there is none. */
export const FIND_IP = [
	`IP=$(ip -4 -o addr show 2>/dev/null | sed -n ${SQ}s/.* inet \\([0-9.]*\\)\\/.*/\\1/p${SQ} | ${PRIVATE} | head -n 1)`,
	`if [ -z "$IP" ]; then IP=$(ifconfig 2>/dev/null | sed -n -e ${SQ}s/.*inet addr:\\([0-9.]*\\).*/\\1/p${SQ} -e ${SQ}s/.*inet \\([0-9.]*\\) .*/\\1/p${SQ} | ${PRIVATE} | head -n 1); fi`
].join('\n');

/** The launcher script: picks address, port, token and engine, logs the address, then becomes the listener (so its pid is the listener's). */
export const UP_SCRIPT_TEXT = [
	'#!/bin/sh',
	`D='${UP_DIR}'; LOG='${UP_LOG}'; PIDF='${UP_PID}'`,
	'mkdir -p "$D"',
	FIND_IP,
	'[ -z "$IP" ] && { echo "NOIP no private network address found" >> "$LOG"; exit 1; }',
	'PORT=$(( $(date +%s) % 30000 + 20000 ))',
	`TOK=$(tr -dc ${SQ}A-Za-z0-9${SQ} < /dev/urandom | head -c 8)`,
	'echo $$ > "$PIDF"',
	`NODE=$(command -v node || command -v nodejs)`,
	`PY=$(command -v python3)`,
	'if [ -n "$NODE" ]; then',
	'  echo "ENGINE node $($NODE -v 2>&1 | head -n 1)" >> "$LOG"; echo "URL http://$IP:$PORT/$TOK" >> "$LOG"',
	`  exec "$NODE" '${UP_JS}' "$IP" "$PORT" "$TOK" "$D" "$LOG" ${UP_LIMIT_S}`,
	'elif [ -n "$PY" ]; then',
	'  echo "ENGINE python3 $($PY -V 2>&1 | head -n 1)" >> "$LOG"; echo "URL http://$IP:$PORT/$TOK" >> "$LOG"',
	`  exec "$PY" '${UP_PY}' "$IP" "$PORT" "$TOK" "$D" "$LOG" ${UP_LIMIT_S}`,
	'else',
	'  echo "NOENGINE neither node nor python3 on this TV" >> "$LOG"; rm -f "$PIDF"; exit 1',
	'fi',
	''
].join('\n');

/** Test 94: what the TV offers. One `key=value` line each. Creates and removes ONE empty hidden file in the wallpaper folder (write check). */
export const TOOLS_COMMAND = [
	FIND_IP,
	'echo "ip=${IP:-none}"',
	'N=$(command -v node || command -v nodejs); if [ -n "$N" ]; then echo "node=$N $($N -v 2>&1 | head -n 1)"; else echo node=none; fi',
	'P=$(command -v python3); if [ -n "$P" ]; then echo "python3=$P $($P -V 2>&1 | head -n 1)"; else echo python3=none; fi',
	`if [ -d '${WP_DIR}' ]; then echo wpdir=yes; else echo wpdir=no; fi`,
	`if touch '${WP_DIR}/.hearth-probe-w' 2>/dev/null; then rm -f '${WP_DIR}/.hearth-probe-w'; echo wpwrite=yes; else echo wpwrite=no; fi`,
	'echo "firewall=$(iptables -S INPUT 2>/dev/null | head -n 4 | tr ' + SQ + '\\n' + SQ + ' ' + SQ + ';' + SQ + ' | cut -c1-160)"'
].join('\n');

export interface Tools {
	ip: string;
	node: string;
	python: string;
	wpDir: boolean;
	wpWrite: boolean;
	firewall: string;
}

export function parseTools (out: string): Tools {
	const get = (k: string): string => { const m = new RegExp(`(?:^|\\n)${k}=([^\\n]*)`).exec(out.replace(/\r\n?/g, '\n')); return m ? m[1].trim() : ''; };
	const none = (s: string): string => (s === 'none' ? '' : s);
	return {ip: none(get('ip')), node: none(get('node')), python: none(get('python3')), wpDir: get('wpdir') === 'yes', wpWrite: get('wpwrite') === 'yes', firewall: get('firewall')};
}

export function toolsText (t: Tools): string {
	return `address ${t.ip || 'NONE (no private network address)'}; node ${t.node || 'none'}; python3 ${t.python || 'none'}; wallpaper folder ${t.wpDir ? 'exists' : 'missing'}, ${t.wpWrite ? 'writable' : 'NOT writable'}; `
		+ `firewall input rules: ${t.firewall || 'none shown (or not readable)'}.`
		+ (t.ip && (t.node || t.python) ? ' A listener is possible: run test 95.' : ' No listener possible with this.');
}

/** Test 95: start the listener and print its log after a few seconds. Prints `@@noscript` when the files are missing, `@@already` when one runs. */
export const START_COMMAND = [
	`mkdir -p '${PB_DIR}' '${UP_DIR}'`,
	`if [ -f '${UP_PID}' ] && kill -0 $(cat '${UP_PID}') 2>/dev/null; then echo @@already; cat '${UP_LOG}' 2>/dev/null; exit 0; fi`,
	`if [ ! -f '${UP_SH}' ]; then echo @@noscript; exit 0; fi`,
	`rm -f '${UP_LOG}'`,
	detached(`sh '${UP_SH}'`),
	'i=0; while [ "$i" -lt 8 ]; do if grep -q -E ' + SQ + 'LISTENING|ERROR|NOENGINE|NOIP' + SQ + ` '${UP_LOG}' 2>/dev/null; then break; fi; i=$((i + 1)); sleep 1; done`,
	`cat '${UP_LOG}' 2>/dev/null`
].join('; ');

/** Test 96: print the log and the saved files, then stop the listener. */
export const READ_COMMAND = [
	`cat '${UP_LOG}' 2>/dev/null`,
	`echo @@files; ls -l '${UP_DIR}' 2>/dev/null | grep '\\.jpg$' | tail -n 5`,
	`if [ -f '${UP_PID}' ] && kill -0 $(cat '${UP_PID}') 2>/dev/null; then echo @@running; kill $(cat '${UP_PID}') 2>/dev/null; echo @@stopped; else echo @@notrunning; fi`,
	`rm -f '${UP_PID}'`
].join('; ');

export interface UpRead {
	engine: string;
	url: string;
	listening: boolean;
	pages: number;
	refused: string[];
	saved: string[];
	errors: string[];
	ended: string;
	files: string[];
	wasRunning: boolean;
}

export function parseUpLog (out: string): UpRead {
	const text = out.replace(/\r\n?/g, '\n');
	const [logPart, rest] = text.split('@@files');
	const lines = logPart.split('\n').map((l) => l.trim()).filter(Boolean);
	const r: UpRead = {engine: '', url: '', listening: false, pages: 0, refused: [], saved: [], errors: [], ended: '', files: [], wasRunning: /@@running/.test(text)};
	lines.forEach((l) => {
		let m: RegExpExecArray | null;
		if ((m = /^ENGINE (.*)$/.exec(l))) r.engine = m[1];
		else if ((m = /^URL (\S+)$/.exec(l))) r.url = m[1];
		else if (/LISTENING/.test(l)) r.listening = true;
		else if (/GET page from/.test(l)) r.pages++;
		else if ((m = /SAVED \S+ (\d+) bytes/.exec(l))) r.saved.push(m[1] + ' bytes');
		else if (/refused/.test(l)) r.refused.push(l.replace(/^\d+s /, ''));
		else if (/ERROR|NOIP|NOENGINE/.test(l)) r.errors.push(l.replace(/^\d+s /, ''));
		else if ((m = /END (\w+)/.exec(l))) r.ended = m[1];
	});
	if (rest) r.files = rest.split('\n').map((l) => l.trim()).filter((l) => /\.jpg$/.test(l)).map((l) => l.split(/\s+/).slice(-1)[0]);
	return r;
}

/** Text for the start test: the address to type on the phone. */
export function startText (r: UpRead): string {
	if (r.errors.length) return `FAILED: ${r.errors.join('; ')}`;
	if (!r.url) return 'FAILED: the listener gave no address (see test 96)';
	return `Listener ${r.listening ? 'running' : 'starting'} (${r.engine || 'engine ?'}). On a phone on the SAME Wi-Fi open ${r.url} , pick a picture, wait for "Done". It ends by itself after ${UP_LIMIT_S} s or the upload. Then run test 96.`;
}

export function readText (r: UpRead): string {
	if (!r.url && !r.errors.length && !r.engine) return 'Nothing yet: run test 95 first.';
	const parts = [
		`${r.engine || 'engine ?'}; phone page opened ${r.pages} time(s)`,
		r.saved.length ? `UPLOAD SAVED ${r.saved.join(', ')} (${r.files.length ? r.files.join(', ') : 'file not listed'})` : 'no upload saved',
		r.refused.length ? `refused: ${r.refused.slice(0, 3).join(' | ')}` : '',
		r.errors.length ? `errors: ${r.errors.join('; ')}` : '',
		r.ended ? `ended: ${r.ended}` : r.wasRunning ? 'listener was still running and is stopped now' : 'listener not running'
	].filter(Boolean);
	const hint = !r.pages ? ' The phone never reached the TV: wrong Wi-Fi, a firewall on the TV or the router isolating devices.' : '';
	return parts.join('; ') + '.' + hint;
}
