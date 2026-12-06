// p17 (2.2.1): phone upload for wallpapers (rooted TVs). Pure parts: the listener scripts, the shell commands and the log parser.
// Facts (tests 94-96, TV 2026-11-13): a rooted TV runs node 12 or python3 3.8, the wallpaper folder is writable, a phone on the same
// Wi-Fi reached the listener and a picture was saved. Rules (Luma way, ARCHIVE r2a): the listener binds ONLY the TV's private IPv4
// address, random port, an 8-character code in the address (wrong code = 404), Host and Origin checks, JPEG header check, body max
// 12 MiB, at most MAX_UPLOADS pictures and MAX_REQUESTS requests, 20 s socket timeout, strict page policy, ends after SESSION_S seconds
// or when Hearth stops it (Back on the screen). It lives ONLY while the upload screen is open: nothing runs at start-up or idle.
// Pictures are written under a hidden temporary name and renamed when complete, so the picker never lists half a file.
// p28a: the phone page has ONE button, *Set as Wallpaper* (small text under it: the file is saved to the TV): /set saves `phone-<id>.jpg` in the
// wallpaper folder and Hearth sets it as the wallpaper. Hearth never deletes a phone picture by itself (the p28 hidden-file idea is gone).
// W-G: the Host check is back (DNS-rebinding guard) and the bare `/` route is gone (the page is served only under the code).

import {detached} from './fdclean';

const SQ = String.fromCharCode(39);
export const PU_DIR = '/media/developer/launcher-phoneup';
export const PU_WALLPAPERS = '/media/developer/wallpapers';
export const PU_LOG = `${PU_DIR}/log.txt`;
export const PU_PID = `${PU_DIR}/up.pid`;
export const PU_SH = `${PU_DIR}/up.sh`;
export const PU_JS = `${PU_DIR}/up.js`;
export const PU_PY = `${PU_DIR}/up.py`;
export const PU_LOOK = `${PU_DIR}/look.json`;
/** Seconds the screen (and so the listener) stays open. */
export const SESSION_S = 600;
export const MAX_UPLOADS = 20;
export const MAX_REQUESTS = 200;
export const MAX_BYTES = 12 * 1024 * 1024;

/** The phone page (p18): choose pictures, see an approximate preview of the user's widget and icons on the picture (Fill or Fit), send them
 *  as the ORIGINAL (p54a: a JPEG up to 8 MiB goes unchanged; any other picture, or a bigger JPEG, is re-encoded at its full pixel size, never cropped or scaled; quality drops only to get under 8 MiB), so the TV Fit/Fill setting decides how they show. The preview is drawn from `<address>/look` (lib/phonelook.ts); without it the picture shows alone. ASCII only. */
export const PHONE_PAGE_JS = [
	'var $=function(i){return document.getElementById(i)};',
	'var files=[],cur=0,mode="fill",look=null,busy=false,pic=null,base=location.pathname;',
	'if(base.charAt(base.length-1)=="/")base=base.slice(0,-1);',
	'function ld(f,cb){var im=new Image();im.onload=function(){cb(im)};im.onerror=function(){cb(null)};im.src=URL.createObjectURL(f)}',
	'function put(cv,im,m,w,h){var x=cv.getContext("2d");cv.width=w;cv.height=h;x.fillStyle="#000";x.fillRect(0,0,w,h);if(!im)return;',
	'var s=m=="fit"?Math.min(w/im.width,h/im.height):Math.max(w/im.width,h/im.height),dw=im.width*s,dh=im.height*s;x.drawImage(im,(w-dw)/2,(h-dh)/2,dw,dh)}',
	'function rr(x,X,Y,S,r){var a=r[0]*S,b=r[1]*S,c=r[2]*S,d=r[3]*S;x.beginPath();x.moveTo(X+a,Y);x.lineTo(X+S-b,Y);x.arcTo(X+S,Y,X+S,Y+b,b);',
	'x.lineTo(X+S,Y+S-c);x.arcTo(X+S,Y+S,X+S-c,Y+S,c);x.lineTo(X+d,Y+S);x.arcTo(X,Y+S,X,Y+S-d,d);x.lineTo(X,Y+a);x.arcTo(X,Y,X+a,Y,a);x.closePath()}',
	'function over(cv){var L=look;if(!L)return;var x=cv.getContext("2d"),k=cv.width/L.w,c=L.clock;',
	'L.rows.forEach(function(r){r.tiles.forEach(function(t,j){var X=(r.x+j*(L.tile+L.gap))*k,Y=r.y*k,S=L.tile*k;x.save();x.globalAlpha=L.opacity/100;rr(x,X,Y,S,L.radius);x.clip();',
	'if(t.im){x.drawImage(t.im,X,Y,S,S)}else{x.fillStyle=t.c;x.fillRect(X,Y,S,S);x.fillStyle="#fff";x.font="600 "+S*0.42+"px sans-serif";x.textAlign="center";x.textBaseline="middle";',
	'x.fillText((t.l||"?").charAt(0).toUpperCase(),X+S/2,Y+S/2)}x.restore();',
	'if(L.labels){var n=t.l||"",mw=S+L.gap*0.8;x.save();x.globalAlpha=L.opacity/100;x.fillStyle=L.labelColor;x.font=L.labelPx*k+"px sans-serif";x.textAlign="center";x.textBaseline="top";',
	'while(n.length>1&&x.measureText(n).width>mw)n=n.slice(0,-2)+"...";x.fillText(n,X+S/2,Y+S+8*k);x.restore()}})});',
	'if(c){x.save();x.globalAlpha=c.opacity/100;x.fillStyle=c.color;x.textBaseline="top";if(c.shadow){x.shadowColor="rgba(0,0,0,0.5)";x.shadowBlur=8*k;x.shadowOffsetY=2*k}',
	'var z=c.size*k,pz=z*0.27;x.font=c.weight+" "+z+"px sans-serif";var tw=x.measureText(c.time).width,pw=0;',
	'if(c.period){x.font=c.weight+" "+pz+"px sans-serif";pw=x.measureText(c.period).width+z*0.12}',
	'x.font=c.date?c.datePx*k+"px sans-serif":"10px sans-serif";var dw=c.date?x.measureText(c.date).width:0,bw=Math.max(tw+pw,dw);',
	'var X=c.left/100*cv.width,Y=c.top/100*cv.height,x0=c.align=="left"?X:c.align=="right"?X-bw:X-bw/2,off=c.align=="left"?0:c.align=="right"?1:0.5;',
	'x.textAlign="left";x.font=c.weight+" "+z+"px sans-serif";x.fillText(c.time,x0+(bw-tw-pw)*off,Y);',
	'if(c.period){x.font=c.weight+" "+pz+"px sans-serif";x.fillText(c.period,x0+(bw-tw-pw)*off+tw+z*0.12,Y+z*0.1)}',
	'if(c.date){x.font=c.datePx*k+"px sans-serif";x.fillText(c.date,x0+(bw-dw)*off,Y+z*1.2+z*0.16)}x.restore()}}',
	'function show(){var cv=$("cv");$("pv").style.display=files.length?"block":"none";$("box").style.display=files.length?"none":"block";if(!files.length)return;',
	'$("pos").textContent=files.length>1?(cur+1)+" of "+files.length:"";$("nav").style.display=files.length>1?"flex":"none";',
	'$("bf").className=mode=="fill"?"on":"";$("bt").className=mode=="fit"?"on":"";put(cv,pic,mode,960,540);over(cv);',
	'$("cap").textContent=look?"Your widget and icons on this picture.":"The picture only: the TV did not give its look."}',
	'function pick(){pic=null;show();ld(files[cur],function(im){pic=im;show()})}',
	'function getLook(){var r=new XMLHttpRequest();r.open("GET",base+"/look");r.onload=function(){if(r.status!=200)return;try{look=JSON.parse(r.responseText)}catch(e){look=null}',
	'if(!look)return;look.rows.forEach(function(w){w.tiles.forEach(function(t){if(t.i){var m=new Image();m.onload=show;m.src=t.i;t.im=m}})});show()};r.send()}',
	'$("f").onchange=function(){files=[].slice.call($("f").files);cur=0;if(!files.length){show();return}$("m").textContent="";if(!look)getLook();pick()};',
	'$("bf").onclick=function(){mode="fill";show()};$("bt").onclick=function(){mode="fit";show()};',
	'$("pv2").onclick=function(){cur=(cur+files.length-1)%files.length;pick()};$("nx").onclick=function(){cur=(cur+1)%files.length;pick()};',
	'function postPic(ep){if(busy||!files.length)return;busy=true;var m=$(\"m\"),f=files[cur],LIM=8388608;m.textContent=\"Preparing...\";',
	'function end(t){busy=false;m.textContent=t}',
	'function go(b,note){m.textContent=\"Sending \"+note+\" (\"+Math.round(b.size/1024)+\" KB)...\";',
	'var r=new XMLHttpRequest();r.open(\"POST\",base+ep);r.onload=function(){if(r.status==200){files=[];$(\"f\").value=\"\";end(\"Done: the wallpaper is set on the TV.\");show()}else end(\"Refused (\"+r.status+\"): \"+r.responseText)};',
	'r.onerror=function(){end(\"Failed: is the TV screen still open?\")};r.send(b)}',
	'if(f.type==\"image/jpeg\"&&f.size<=LIM){go(f,\"the original\");return}',
	'ld(f,function(im){if(!im){end(\"Cannot read this picture\");return}',
	'var c=document.createElement(\"canvas\");c.width=im.width;c.height=im.height;c.getContext(\"2d\").drawImage(im,0,0);',
	'function enc(q){c.toBlob(function(b){if(!b){end(\"Cannot convert this picture\");return}if(b.size>LIM&&q>0.5){enc(q-0.1)}else go(b,\"full size\")},\"image/jpeg\",q)}enc(0.95)})}',
	'$("setwall").onclick=function(){postPic("/set")};',
	'getLook();'
].join('');

export const PHONE_PAGE = '<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Hearth</title>'
	+ '<style>body{font:18px sans-serif;background:#101216;color:#e8e8ec;margin:0;padding:20px;max-width:560px;margin:auto}h2{margin:8px 0 2px}p{color:#a8acb6;margin:8px 0}'
	+ '#box{border:2px dashed #3a3f4a;border-radius:14px;padding:70px 10px;text-align:center;margin:18px 0}'
	+ 'button,.b{display:block;width:100%;box-sizing:border-box;padding:14px;border:0;border-radius:10px;background:#2b3038;color:#fff;font:600 18px sans-serif;text-align:center;margin:10px 0}'
	+ '.b{background:#2b6cb0}#setwall{background:#2b6cb0}#bf.on,#bt.on{background:#2b6cb0}canvas{width:100%;border-radius:10px;display:block}'
	+ '#row{display:flex;gap:10px}#row button{margin:6px 0}#nav{display:none;gap:10px;align-items:center}#nav button{width:auto;flex:0 0 auto;padding:10px 18px}#pv{display:none}small{color:#8a8f9a}</style>'
	+ '<body><h2>Hearth</h2><p>Send pictures to your TV</p><div id=box>No picture chosen</div>'
	+ '<label class=b>Choose pictures<input type=file accept="image/*" multiple id=f hidden></label>'
	+ '<div id=pv><h3>Preview on your TV</h3><canvas id=cv></canvas><p id=cap></p>'
	+ '<div id=nav><button id=pv2>Back</button><span id=pos></span><button id=nx>Next</button></div>'
	+ '<div id=row><button id=bf class=on>Fill</button><button id=bt>Fit</button></div>'
	+ '<button id=setwall>Set as Wallpaper</button><small>Saves the file to the TV.</small>'
	+ '<small>Approximate preview: fonts and icons may differ slightly. The original picture is sent over your home network; the Fit/Fill setting of the TV decides how it shows (the buttons only change this preview).</small></div>'
	+ '<p id=m></p><script>' + PHONE_PAGE_JS + '</script>';

const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src blob: data:; connect-src 'self'; base-uri 'none'; form-action 'none'";

/** Node script (ES5, old node). Arguments: ip port token dir logfile seconds maxUploads maxRequests lookfile. */
export const NODE_SCRIPT_TEXT = [
	'var http=require(\"http\"),fs=require(\"fs\");',
	'var A=process.argv,ip=A[2],port=+A[3],tok=A[4],dir=A[5],logf=A[6],limit=+A[7]*1000,maxUp=+A[8],maxReq=+A[9],lookf=A[10];',
	`var MAX=${MAX_BYTES},n=0,reqs=0,t0=Date.now(),host=ip+\":\"+port,origin=\"http://\"+host;`,
	'function log(s){try{fs.appendFileSync(logf,Math.round((Date.now()-t0)/1000)+\"s \"+s+\"\\n\");}catch(e){}}',
	'var PAGE=' + JSON.stringify(PHONE_PAGE) + ',CSP=' + JSON.stringify(CSP) + ';',
	'function done(w){log(\"END \"+w);try{srv.close();}catch(e){}setTimeout(function(){process.exit(0);},300);}',
	'function out(r,c,b,t){r.writeHead(c,{\"Content-Type\":t||\"text/plain\",\"Cache-Control\":\"no-store\",\"Content-Security-Policy\":CSP,\"X-Content-Type-Options\":\"nosniff\"});r.end(b);}',
	'var srv=http.createServer(function(q,r){',
	'reqs++;if(reqs>maxReq){log(\"refused: too many requests\");out(r,429,\"busy\");return;}',
	'if(q.headers.host!==host){log(\"refused: wrong Host\");out(r,403,\"no\");return;}',
	'var u=q.url.split(\"?\")[0].replace(/\\/+$/,\"\");',
	'if(q.method===\"GET\"&&u===\"/\"+tok){log(\"GET page from \"+q.connection.remoteAddress);out(r,200,PAGE,\"text/html; charset=utf-8\");return;}',
	'if(q.method===\"GET\"&&u===\"/\"+tok+\"/look\"){var lk=null;try{lk=fs.readFileSync(lookf);}catch(e){}if(lk){log(\"GET look\");out(r,200,lk,\"application/json\");}else{log(\"look missing\");out(r,404,\"no look\");}return;}',
	'if(q.method===\"POST\"&&u===\"/\"+tok+\"/set\"){',
	'if(q.headers.origin&&q.headers.origin!==origin){log(\"refused: wrong Origin\");out(r,403,\"no\");return;}',
	'if(n>=maxUp){log(\"refused: upload limit\");out(r,409,\"Upload limit reached (\"+maxUp+\")\");return;}',
	'var len=0,ch=[],bad=false;',
	'q.on(\"data\",function(d){if(bad)return;len+=d.length;if(len>MAX){bad=true;log(\"refused: over 12 MiB\");out(r,413,\"Too big\");return;}ch.push(d);});',
	'q.on(\"end\",function(){if(bad)return;var b=Buffer.concat(ch);',
	'if(b.length<4||b[0]!==255||b[1]!==216||b[2]!==255){log(\"refused: not a JPEG (\"+b.length+\" bytes)\");out(r,415,\"Not a JPEG\");return;}',
	'var id=Math.round(Date.now()/1000)+\"-\"+(n+1);',
	'var tmp=dir+\"/.phone-\"+id+\".part\";',
	'var f=dir+\"/phone-\"+id+\".jpg\";',
	'try{fs.writeFileSync(tmp,b);fs.renameSync(tmp,f);}catch(e){log(\"WRITE ERROR \"+e.message);try{fs.unlinkSync(tmp);}catch(x){}out(r,500,\"The TV could not save the picture\");return;}',
	'n++;log(\"SAVED \"+f+\" \"+b.length+\" bytes\");log(\"SET_WALLPAPER \"+f);',
	'out(r,200,\"ok\");});',
	'return;}',
	'log(\"refused \"+q.method+\" \"+u.slice(0,40));out(r,404,\"no\");});',
	'srv.on(\"error\",function(e){log(\"LISTEN ERROR \"+e.message);process.exit(1);});',
	'if(srv.setTimeout)srv.setTimeout(20000);',
	'srv.listen(port,ip,function(){log(\"LISTENING \"+ip+\":\"+port);});',
	'setTimeout(function(){done(\"timeout\");},limit);',
	''
].join('\n');

/** Python 3 script, the same behaviour. Arguments: ip port token dir logfile seconds maxUploads maxRequests lookfile. */
export const PY_SCRIPT_TEXT = [
	'import sys, os, time, threading',
	'from http.server import BaseHTTPRequestHandler, HTTPServer',
	'a = sys.argv',
	'ip, port, tok, d, logf, limit, max_up, max_req, lookf = a[1], int(a[2]), a[3], a[4], a[5], int(a[6]), int(a[7]), int(a[8]), a[9]',
	`MAX = ${MAX_BYTES}`,
	'st = {"n": 0, "reqs": 0}',
	'host = "%s:%d" % (ip, port)',
	'origin = "http://" + host',
	't0 = time.time()',
	'PAGE = ' + JSON.stringify(PHONE_PAGE) + '.encode()',
	'CSP = ' + JSON.stringify(CSP),
	'def log(s):',
	'    try:',
	'        with open(logf, "a") as f:',
	'            f.write("%ds %s\\n" % (time.time() - t0, s))',
	'    except Exception:',
	'        pass',
	'class H(BaseHTTPRequestHandler):',
	'    timeout = 20',
	'    def log_message(self, *x):',
	'        pass',
	'    def reply(self, c, b=b"", t="text/plain"):',
	'        if isinstance(b, str):',
	'            b = b.encode()',
	'        self.send_response(c)',
	'        self.send_header("Content-Type", t)',
	'        self.send_header("Content-Length", str(len(b)))',
	'        self.send_header("Cache-Control", "no-store")',
	'        self.send_header("Content-Security-Policy", CSP)',
	'        self.send_header("X-Content-Type-Options", "nosniff")',
	'        self.end_headers()',
	'        self.wfile.write(b)',
	'    def gate(self):',
	'        st["reqs"] += 1',
	'        if st["reqs"] > max_req:',
	'            log("refused: too many requests")',
	'            self.reply(429, b"busy")',
	'            return False',
	'        if self.headers.get("Host") != host:',
	'            log("refused: wrong Host")',
	'            self.reply(403, b"no")',
	'            return False',
	'        return True',
	'    def do_GET(self):',
	'        if not self.gate():',
	'            return',
	'        p = self.path.split("?")[0].rstrip("/")',
	'        if p == "/" + tok + "/look":',
	'            try:',
	'                with open(lookf, "rb") as f:',
	'                    lk = f.read()',
	'                log("GET look")',
	'                self.reply(200, lk, "application/json")',
	'            except Exception:',
	'                log("look missing")',
	'                self.reply(404, b"no look")',
	'            return',
	'        if p == "/" + tok:',
	'            log("GET page from " + self.client_address[0])',
	'            self.reply(200, PAGE, "text/html; charset=utf-8")',
	'        else:',
	'            log("refused GET " + p)',
	'            self.reply(404, b"no")',
	'    def do_POST(self):',
	'        if not self.gate():',
	'            return',
	'        p = self.path.split("?")[0].rstrip("/")',
	'        if p != "/" + tok + "/set":',
	'            log("refused POST " + p)',
	'            self.reply(404, b"no")',
	'            return',
	'        o = self.headers.get("Origin")',
	'        if o and o != origin:',
	'            log("refused: wrong Origin")',
	'            self.reply(403, b"no")',
	'            return',
	'        if st["n"] >= max_up:',
	'            log("refused: upload limit")',
	'            self.reply(409, "Upload limit reached (%d)" % max_up)',
	'            return',
	'        try:',
	'            n = int(self.headers.get("Content-Length", "0"))',
	'        except ValueError:',
	'            n = 0',
	'        if n < 4 or n > MAX:',
	'            log("refused: size %d" % n)',
	'            self.reply(413, b"Too big")',
	'            return',
	'        b = self.rfile.read(n)',
	'        if b[:3] != b"\\xff\\xd8\\xff":',
	'            log("refused: not a JPEG (%d bytes)" % len(b))',
	'            self.reply(415, b"Not a JPEG")',
	'            return',
	'        stamp = (int(time.time()), st["n"] + 1)',
	'        tmp = "%s/.phone-%d-%d.part" % ((d,) + stamp)',
	'        fn = "%s/phone-%d-%d.jpg" % ((d,) + stamp)',
	'        try:',
	'            with open(tmp, "wb") as f:',
	'                f.write(b)',
	'            os.rename(tmp, fn)',
	'        except Exception as e:',
	'            log("WRITE ERROR %s" % e)',
	'            try: os.unlink(tmp)',
	'            except Exception: pass',
	'            self.reply(500, b"The TV could not save the picture")',
	'            return',
	'        st["n"] += 1',
	'        log("SAVED %s %d bytes" % (fn, len(b)))',
	'        log("SET_WALLPAPER %s" % fn)',
	'        self.reply(200, b"ok")',
	'try:',
	'    srv = HTTPServer((ip, port), H)',
	'except Exception as e:',
	'    log("LISTEN ERROR %s" % e)',
	'    sys.exit(1)',
	'log("LISTENING %s:%d" % (ip, port))',
	'threading.Timer(limit, lambda: srv.shutdown()).start()',
	'srv.serve_forever()',
	'log("END timeout")',
	''
].join('\n');

const PRIVATE = `grep -E ${SQ}^(10\\.|192\\.168\\.|172\\.(1[6-9]|2[0-9]|3[01])\\.)${SQ}`;
/** Finds the first private IPv4 address of the TV (`ip`, then `ifconfig`); sets IP, empty when there is none. */
export const FIND_IP = [
	`IP=$(ip -4 -o addr show 2>/dev/null | sed -n ${SQ}s/.* inet \\([0-9.]*\\)\\/.*/\\1/p${SQ} | ${PRIVATE} | head -n 1)`,
	`if [ -z "$IP" ]; then IP=$(ifconfig 2>/dev/null | sed -n -e ${SQ}s/.*inet addr:\\([0-9.]*\\).*/\\1/p${SQ} -e ${SQ}s/.*inet \\([0-9.]*\\) .*/\\1/p${SQ} | ${PRIVATE} | head -n 1); fi`
].join('\n');

/** The launcher script: picks address, port, code and engine, logs them, then becomes the listener (so its pid is the listener's). */
export const PU_SCRIPT_TEXT = [
	'#!/bin/sh',
	`W='${PU_WALLPAPERS}'; LOG='${PU_LOG}'; PIDF='${PU_PID}'`,
	'mkdir -p "$W"',
	FIND_IP,
	'[ -z "$IP" ] && { echo "NOIP no private network address found" >> "$LOG"; exit 1; }',
	'PORT=$(( $(date +%s) % 30000 + 20000 ))',
	`TOK=$(tr -dc ${SQ}A-Za-z0-9${SQ} < /dev/urandom | head -c 8)`,
	'echo $$ > "$PIDF"',
	'NODE=$(command -v node || command -v nodejs)',
	'PY=$(command -v python3)',
	'if [ -n "$NODE" ]; then',
	'  echo "ENGINE node" >> "$LOG"; echo "URL http://$IP:$PORT/$TOK" >> "$LOG"',
	`  exec "$NODE" '${PU_JS}' "$IP" "$PORT" "$TOK" "$W" "$LOG" ${SESSION_S} ${MAX_UPLOADS} ${MAX_REQUESTS} '${PU_LOOK}'`,
	'elif [ -n "$PY" ]; then',
	'  echo "ENGINE python3" >> "$LOG"; echo "URL http://$IP:$PORT/$TOK" >> "$LOG"',
	`  exec "$PY" '${PU_PY}' "$IP" "$PORT" "$TOK" "$W" "$LOG" ${SESSION_S} ${MAX_UPLOADS} ${MAX_REQUESTS} '${PU_LOOK}'`,
	'else',
	'  echo "NOENGINE neither node nor python3 on this TV" >> "$LOG"; rm -f "$PIDF"; exit 1',
	'fi',
	''
].join('\n');

/** Makes the control folder (the three script files are written by `phoneup.ts`). */
export const PREPARE_COMMAND = `mkdir -p '${PU_DIR}' '${PU_WALLPAPERS}'; echo made`;

/** Stops an old listener, starts a new one and prints its log once it is listening (or failed, at most 8 s). Prints `@@noscript` when the files are missing. */
export const START_COMMAND = [
	`if [ -f '${PU_PID}' ]; then kill $(cat '${PU_PID}') 2>/dev/null; rm -f '${PU_PID}'; sleep 1; fi`,
	`if [ ! -f '${PU_SH}' ]; then echo @@noscript; exit 0; fi`,
	`rm -f '${PU_LOG}' '${PU_LOOK}'`,
	detached(`sh '${PU_SH}'`),
	'i=0; while [ "$i" -lt 8 ]; do if grep -q -E ' + SQ + 'LISTENING|ERROR|NOENGINE|NOIP' + SQ + ` '${PU_LOG}' 2>/dev/null; then break; fi; i=$((i + 1)); sleep 1; done`,
	`cat '${PU_LOG}' 2>/dev/null`
].join('; ');

/** Reads the log and tells whether the listener still runs (`@@running` / `@@notrunning`). */
export const POLL_COMMAND = [
	`cat '${PU_LOG}' 2>/dev/null`,
	`if [ -f '${PU_PID}' ] && kill -0 $(cat '${PU_PID}') 2>/dev/null; then echo @@running; else echo @@notrunning; fi`
].join('; ');

/** Stops the listener (Back on the screen). Leaves the log for the next read. */
export const STOP_COMMAND = `if [ -f '${PU_PID}' ]; then kill $(cat '${PU_PID}') 2>/dev/null; fi; rm -f '${PU_PID}'; echo stopped`;

export interface PhoneState {
	engine: string;
	url: string;
	listening: boolean;
	pages: number;
	/** pictures saved so far */
	saved: number;
	refused: string[];
	errors: string[];
	ended: string;
	running: boolean;
	noScript: boolean;
	/** p28: the newest picture the phone set as wallpaper, and how many were set (a count, so the same path twice cannot be missed) */
	setWallpaperPath?: string;
	setCount: number;
}

export function parsePhoneLog (out: string): PhoneState {
	const text = out.replace(/\r\n?/g, '\n');
	const s: PhoneState = {engine: '', url: '', listening: false, pages: 0, saved: 0, refused: [], errors: [], ended: '', running: /@@running/.test(text), noScript: /@@noscript/.test(text), setCount: 0};
	text.split('\n').map((l) => l.trim()).filter(Boolean).forEach((l) => {
		let m: RegExpExecArray | null;
		if ((m = /^ENGINE (\S+)/.exec(l))) s.engine = m[1];
		else if ((m = /^URL (http:\/\/\S+)$/.exec(l))) s.url = m[1];
		else if (/LISTENING/.test(l)) s.listening = true;
		else if (/GET page from/.test(l)) s.pages++;
		else if (/SAVED \S+ \d+ bytes/.test(l)) s.saved++;
		else if ((m = /SET_WALLPAPER (\S+)/.exec(l))) { s.setWallpaperPath = m[1]; s.setCount++; }
		else if (/refused/.test(l)) s.refused.push(l.replace(/^\d+s /, ''));
		else if (/ERROR|^NOIP|^NOENGINE/.test(l)) s.errors.push(l.replace(/^\d+s /, ''));
		else if ((m = /END (\w+)/.exec(l))) s.ended = m[1];
	});
	return s;
}

/** The address to show on the TV: the code has 8 letters/digits, the shown form has a closing slash. */
export function shownUrl (url: string): string {
	return /^http:\/\/\d+\.\d+\.\d+\.\d+:\d+\/[A-Za-z0-9]{8}$/.test(url) ? url + '/' : '';
}
