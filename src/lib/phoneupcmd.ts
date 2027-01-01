// p17 (2.2.1): phone upload for wallpapers (rooted TVs). Pure parts: the listener scripts, the shell commands and the log parser.
// Facts (tests 94-96, TV 2026-11-13): a rooted TV runs node 12 or python3 3.8, the wallpaper folder is writable, a phone on the same
// Wi-Fi reached the listener and a picture was saved. Rules (Luma way, ARCHIVE r2a): the listener binds ONLY the TV's private IPv4
// address, random port, an 8-character code in the address (wrong code = 404), Host and Origin checks, JPEG header check, body max
// 12 MiB, at most MAX_UPLOADS pictures and MAX_REQUESTS requests, 20 s socket timeout, strict page policy, ends after SESSION_S seconds
// or when Hearth stops it (Back on the screen). It lives ONLY while the upload screen is open: nothing runs at start-up or idle.
// Pictures are written under a hidden temporary name and renamed when complete, so the picker never lists half a file.
// p28a: the phone page has ONE button, *Set as Wallpaper* (small text under it: the file is saved to the TV): /set saves `phone-<id>.jpg` in the
// wallpaper folder and Hearth sets it as the wallpaper. Hearth never deletes a phone picture by itself (the p28 hidden-file idea is gone).
// p60a (2.3.1, user 2026-12-09): the listener can also receive a VIDEO (route `/<code>/video?n=<name>`, only when the screen asked for mode `video`
// or `saver` via the `mode` file): streamed to disk (no size limit, no RAM copy), type by the first bytes (mp4/m4v/mov `ftyp`, webm `1A45DFA3`), safe
// ASCII name, refused when the free space would drop under VIDEO_RESERVE (also `GET /<code>/room?size=N` for the phone to ask first), progress in
// `progress.txt` (`<received> <total>`, polled as `@@prog`), a stopped phone leaves no half file, the session ends only when no video is in flight.
// W-G: the Host check is back (DNS-rebinding guard) and the bare `/` route is gone (the page is served only under the code).

import {detached} from './fdclean';

const SQ = String.fromCharCode(39);
export const PU_DIR = '/media/developer/launcher-phoneup';
export const PU_WALLPAPERS = '/media/developer/wallpapers';
export const PU_ICONS = '/media/developer/icons';          // p61: pictures sent for an icon go here, not into the wallpapers folder
export const PU_LOG = `${PU_DIR}/log.txt`;
export const PU_PID = `${PU_DIR}/up.pid`;
export const PU_SH = `${PU_DIR}/up.sh`;
export const PU_JS = `${PU_DIR}/up.js`;
export const PU_PY = `${PU_DIR}/up.py`;
export const PU_LOOK = `${PU_DIR}/look.json`;
export const PU_CAPS = `${PU_DIR}/caps.json`;          // P2c: TV video capabilities served at /<code>/caps in video/saver mode
/** p60a: progress of the video being received (`<received> <total>` bytes, overwritten about every 0.4 s) and the mode the screen asks for (`video` or `saver`; no file = pictures). */
export const PU_PROG = `${PU_DIR}/progress.txt`;
export const PU_MODE = `${PU_DIR}/mode`;
export const PU_VIDEO_DIR = '/media/developer/hearth-videos';
export const PU_SAVER_DIR = '/media/developer/screensavers';
export type PhoneMode = 'wall' | 'video' | 'saver' | 'icon';          // p60c: `icon` = ONE picture for a tile's icon (the picture page without the Home preview; the TV turns it into the icon)
/** Seconds the screen (and so the listener) stays open. */
export const SESSION_S = 600;
export const MAX_UPLOADS = 20;
export const MAX_REQUESTS = 200;
export const MAX_BYTES = 12 * 1024 * 1024;
/** p60a: a video has NO size limit (user 2026-12-09); the only guard is the TV's free disk space: the listener refuses a file that would leave less than this free. */
export const VIDEO_RESERVE = 64 * 1024 * 1024;

/** The phone page (p18): choose pictures, see an approximate preview of the user's widget and icons on the picture (Fill or Fit), send them
 *  as the ORIGINAL (p54a: a JPEG up to 8 MiB goes unchanged; any other picture, or a bigger JPEG, is re-encoded at its full pixel size, never cropped or scaled; quality drops only to get under 8 MiB), so the TV Fit/Fill setting decides how they show. The preview is drawn from `<address>/look` (lib/phonelook.ts); without it the picture shows alone. ASCII only. */
export const PHONE_PAGE_JS = [
	'var $=function(i){return document.getElementById(i)};',
	'var MODE="@@MODE@@";',
	'var files=[],mode="fill",look=null,busy=false,pic=null,caps=null,base=location.pathname;',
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
	'function isVid(f){return/^video\\//.test(f.type||"")||/\\.(mp4|m4v|mov|webm|mkv)$/i.test(f.name||"")}',
	'function cnt(){var v=0;files.forEach(function(f){if(isVid(f))v++});return{v:v,p:files.length-v}}',
	'function kind(){var c=cnt();if(!files.length||c.v>1||(c.v&&c.p))return"";if(c.v)return"video";return c.p>1?"slides":"photo"}',
	'function label(k){var s=MODE=="saver";if(MODE=="icon")return"Set as icon";if(k=="slides")return s?"Set as screensaver slideshow":"Set as slideshow";if(s)return"Set as screensaver";return k=="video"?"Set as video wallpaper":"Set as Wallpaper"}',
	'function show(){var k=kind(),c=cnt(),one=k=="photo";$("pv").style.display=one?"block":"none";$("box").style.display=one?"none":"block";$("setwall").style.display=k?"block":"none";$("setwall").textContent=label(k);',
	'var n=[],z=0;files.forEach(function(f){z+=f.size||0});if(c.p)n.push(c.p+(c.p>1?" photos":" photo"));if(c.v)n.push(c.v+(c.v>1?" videos":" video"));$("box").textContent=files.length?n.join(", ")+" ("+sz(z)+")":"Nothing chosen";',
	'if(!one)return;var cv=$("cv");$("bf").className=mode=="fill"?"on":"";$("bt").className=mode=="fit"?"on":"";put(cv,pic,mode,960,540);over(cv);',
	'$("cap").textContent=look?"Your widget and icons on this picture.":"The picture only, without the Home screen."}',
	'function getLook(){var r=new XMLHttpRequest();r.open("GET",base+"/look");r.onload=function(){if(r.status!=200)return;try{look=JSON.parse(r.responseText)}catch(e){look=null}',
	'if(!look)return;look.rows.forEach(function(w){w.tiles.forEach(function(t){if(t.i){var m=new Image();m.onload=show;m.src=t.i;t.im=m}})});show()};r.send()}',
	'$("f").onchange=function(){files=[].slice.call($("f").files);pic=null;$("m").textContent="";$("vwarn").textContent="";show();var list=files;',
	'if(kind()=="photo"){if(!look&&(MODE=="wall"||MODE=="video"))getLook();ld(files[0],function(im){if(files!==list)return;pic=im;show()})}',
	'files.forEach(function(f){if(isVid(f))chkVid(f,function(w){if(files!==list||!w.length)return;$("vwarn").textContent+="Warning ("+f.name+"): "+w.join(" ")+" ";if(kind()=="video")$("setwall").textContent="Upload anyway"})})};',
	'$("bf").onclick=function(){mode="fill";show()};$("bt").onclick=function(){mode="fit";show()};',
	'function end(t){busy=false;$("bar").style.display="none";$("m").textContent=t}',
	'function post(url,body,prog,ok){var r=new XMLHttpRequest();r.open("POST",url);if(prog)r.upload.onprogress=prog;r.onload=function(){if(r.status==200)ok();else end("Refused ("+r.status+"): "+r.responseText)};',
	'r.onerror=function(){end("Failed: is the TV screen still open?")};r.send(body)}',
	'function prep(f,cb){var LIM=8388608;if(f.type=="image/jpeg"&&f.size<=LIM){cb(f);return}',
	'ld(f,function(im){if(!im){end("Cannot read this picture: "+(f.name||""));return}',
	'var c=document.createElement("canvas");c.width=im.width;c.height=im.height;c.getContext("2d").drawImage(im,0,0);',
	'function enc(q){c.toBlob(function(b){if(!b){end("Cannot convert this picture");return}if(b.size>LIM&&q>0.5){enc(q-0.1)}else cb(b)},"image/jpeg",q)}enc(0.95)})}',
	'function sz(n){return n>=1073741824?(n/1073741824).toFixed(2)+" GB":Math.round(n/1048576)+" MB"}',
	'function chkVid(f,cb){if(!caps||!f||!f.slice){cb([]);return}',
	'function rd(o,l,fn){var r=new FileReader();r.onload=function(){fn(new Uint8Array(r.result||[]))};r.onerror=function(){fn(new Uint8Array(0))};r.readAsArrayBuffer(f.slice(o,o+l))}',
	'function u16(b,o){return(b[o]<<8)|b[o+1]}',
	'function u32(b,o){return((b[o]<<24)|(b[o+1]<<16)|(b[o+2]<<8)|b[o+3])>>>0}',
	'function u64(b,o){return u32(b,o)*4294967296+u32(b,o+4)}',
	'function s4(b,o){return String.fromCharCode(b[o],b[o+1],b[o+2],b[o+3])}',
	'function parseSps(nal){if(nal.length<5)return null;var rb=[],i,j;for(i=1;i<nal.length;i++){if(i>=3&&nal[i]===3&&nal[i-1]===0&&nal[i-2]===0)continue;rb.push(nal[i])}if(rb.length<3)return null;',
	'var pos=0,buf=rb.slice(3),bl=buf.length*8;',
	'function rbN(n){var v=0,k;for(k=0;k<n;k++){if(pos>=bl)return v;v=(v<<1)|((buf[pos>>3]>>(7-(pos&7)))&1);pos++}return v}',
	'function ue(){var z=0;while(pos<bl&&rbN(1)===0)z++;return z===0?0:((1<<z)-1)+rbN(z)}',
	'function se(){var v=ue();return(v&1)?((v+1)>>1):-(v>>1)}',
	'function sk(sz){var ls=8,nx=8;for(j=0;j<sz;j++){if(nx!==0)nx=(ls+se()+256)%256;ls=nx===0?ls:nx}}',
	'var pIdc=rb[0],ci=1,bd=8,hp=[100,110,122,244,44,83,86,118,128,138,139,134,135];ue();',
	'if(hp.indexOf(pIdc)!==-1){ci=ue();if(ci===3)rbN(1);bd=8+ue();ue();rbN(1);if(rbN(1)){var sn=ci!==3?8:12;for(i=0;i<sn;i++)if(rbN(1))sk(i<6?16:64)}}',
	'ue();var poc=ue();if(poc===0)ue();else if(poc===1){rbN(1);se();se();var pn=ue();for(i=0;i<pn;i++)se()}',
	'ue();rbN(1);ue();ue();if(!rbN(1))rbN(1);rbN(1);if(rbN(1)){ue();ue();ue();ue()}',
	'var vf=0;if(rbN(1)){if(rbN(1)){var ar=rbN(8);if(ar===255)rbN(32)}if(rbN(1))rbN(1);if(rbN(1)){rbN(4);if(rbN(1))rbN(24)}if(rbN(1)){ue();ue()}if(rbN(1)){var nu=rbN(32)>>>0,ts=rbN(32)>>>0;if(nu>0&&ts>0)vf=ts/(2*nu)}}',
	'return{bd:bd,ch:ci===2?"4:2:2":ci===3?"4:4:4":"4:2:0",vf:vf}}',
	'function evalBuf(b){var tr=null,ch=null,w=[];',
	'function wk(s,e){var p=s;while(p+8<=e){var z=u32(b,p),t=s4(b,p+4),h=8;if(z===1){if(p+16>e)break;z=u64(b,p+8);h=16}if(!z)z=e-p;if(z<h)break;var re=p+z;if(re>e&&t!="moov")break;var bd=p+h,be=re>e?e:re;',
	'if(t=="moov"){wk(bd,be)}',
	'else if(t=="trak"){var pv=tr;tr={sc:0,fp:0,cod:"",vw:0,vh:0,bd:8,ch:"unknown",vf:0};wk(bd,be);if(tr.cod&&(!ch||tr.vw*tr.vh>ch.vw*ch.vh))ch=tr;tr=pv}',
	'else if(t=="mdia"||t=="minf"||t=="stbl"){wk(bd,be)}',
	'else if(t=="mdhd"&&tr){var vr=b[bd];if(vr===1&&bd+24<=be)tr.sc=u32(b,bd+20);else if(vr===0&&bd+16<=be)tr.sc=u32(b,bd+12)}',
	'else if(t=="stts"&&tr&&bd+16<=be&&tr.fp===0&&tr.sc>0){if(u32(b,bd+4)>0){var dl=u32(b,bd+12);if(dl>0)tr.fp=tr.sc/dl}}',
	'else if(t=="stsd"&&tr&&bd+16<=be){var es=bd+8;if(es+8<=be){var f4=s4(b,es+4),cd="";if(f4=="avc1"||f4=="avc3")cd="h264";else if(f4=="hvc1"||f4=="hev1")cd="hevc";else if(f4=="vp09")cd="vp9";else if(f4=="av01")cd="av1";else if(/^ap(ch|cn|cs|co|4h)$/.test(f4))cd="prores";',
	'if(cd){tr.cod=cd;if(es+36<=be){var tw=u16(b,es+32),th=u16(b,es+34);if(tw>0&&th>0){tr.vw=tw;tr.vh=th}}if(cd=="h264"&&es+86<be)wk(es+86,be)}}}',
	'else if(t=="avcC"&&tr&&bd+7<be){var ns=b[bd+5]&31,sp=bd+6;if(ns>0&&sp+2<=be){var sl=u16(b,sp);sp+=2;if(sp+sl<=be){var sps=parseSps(b.subarray(sp,sp+sl));if(sps){tr.bd=sps.bd;tr.ch=sps.ch;tr.vf=sps.vf}}}}',
	'p=be}}',
	'wk(0,b.length);',
	'if(ch){if(ch.cod=="prores"){w.push("ProRes video is not supported on LG TVs.");return w}',
	'if(ch.ch=="4:2:2"||ch.ch=="4:4:4")w.push(ch.ch+" chroma is not supported by the TV hardware decoder (use 4:2:0).");',
	'if(ch.cod=="h264"&&ch.bd>8)w.push("10-bit H.264 is not supported on LG TVs (use 8-bit H.264 or HEVC).");',
	'if(ch.vf&&ch.vf>240)w.push("Broken H.264 header timing ("+Math.round(ch.vf)+" fps in SPS VUI); LG decoder crashes with hardware error.");',
	'var c=caps.codecs&&caps.codecs[ch.cod];',
	'if(ch.cod&&!c)w.push(ch.cod.toUpperCase()+" is not supported on this TV.");',
	'else if(c){if(ch.vw>c.maxW||ch.vh>c.maxH)w.push(ch.vw+"x"+ch.vh+" exceeds this TV limit ("+c.maxW+"x"+c.maxH+").");',
	'var ef=ch.vf&&ch.vf<=240?ch.vf:ch.fp;if(ef>c.maxFps+0.5&&(ch.vw>1920||ch.vh>1080||ch.cod!="h264"))w.push((Math.round(ef*100)/100)+" fps "+ch.cod.toUpperCase()+" exceeds this TV limit ("+c.maxFps+" fps at "+ch.vw+"x"+ch.vh+").")}}',
	'return w}',
	'function walkFar(off,hops){if(hops<=0||off>=f.size){cb([]);return}rd(off,16,function(hb){if(hb.length<8){cb([]);return}var z=u32(hb,0),t=s4(hb,4),h=8;if(z===1){if(hb.length<16){cb([]);return}z=u64(hb,8);h=16}if(t=="moov"){rd(off,z>0?Math.min(z,1048576):1048576,function(mb){cb(evalBuf(mb))});return}if(!z||z<h){cb([]);return}walkFar(off+z,hops-1)})}',
	'rd(0,262144,function(b){if(b.length<12||s4(b,4)!="ftyp"){cb([]);return}var p=0;while(p+8<=b.length){var z=u32(b,p),t=s4(b,p+4),h=8;if(z===1){if(p+16>b.length){walkFar(p,64);return}z=u64(b,p+8);h=16}if(t=="moov"){if(z>0&&p+z<=b.length){cb(evalBuf(b));return}rd(p,z>0?Math.min(z,1048576):1048576,function(mb){cb(evalBuf(mb))});return}if(!z||z<h){cb([]);return}if(p+z>b.length){walkFar(p+z,64);return}p+=z}walkFar(p,64)})}',
	'function send(act){if(busy)return;var m=$("m");if(!files.length){m.textContent="Choose a file first.";return}if(files.length>20){m.textContent="Choose at most 20 files at a time.";return}',
	'busy=true;var list=files,slides=act=="set"&&kind()=="slides",g=String(Date.now()),i=0;',
	'function done(){end(act=="save"?"Saved on the TV.":MODE=="icon"?"Done: the TV now uses the picture as the icon.":"Done: the TV now sets it.");files=[];$("f").value="";$("vwarn").textContent="";show()}',
	'function next(){if(i>=list.length){if(slides)post(base+"/slide?g="+g,null,null,done);else done();return}',
	'var f=list[i],n=list.length>1?(i+1)+" of "+list.length+": ":"";i++;',
	'if(isVid(f)){video(f,n,act,next);return}',
	'm.textContent=n+"Preparing...";prep(f,function(b){m.textContent=n+"Sending ("+Math.round(b.size/1024)+" KB)...";post(base+"/set?act="+(slides?"slide&g="+g:act),b,null,next)})}',
	'next()}',
	'function video(f,n,act,ok){var m=$("m"),b=$("bar"),bf=$("barf");m.textContent=n+"Checking space on the TV...";',
	'var q=new XMLHttpRequest();q.open("GET",base+"/room?size="+f.size);',
	'q.onload=function(){if(q.status!=200){end(q.responseText||"The TV cannot take this video ("+q.status+")");return}',
	'b.style.display="block";bf.style.width="0";m.textContent=n+"Sending 0%";',
	'post(base+"/video?n="+encodeURIComponent(f.name)+"&act="+act,f,function(e){if(e.lengthComputable&&e.total){var p=Math.floor(e.loaded*100/e.total);bf.style.width=p+"%";m.textContent=n+"Sending "+p+"% ("+sz(e.loaded)+" of "+sz(e.total)+")"}},function(){b.style.display="none";ok()})};',
	'q.onerror=function(){end("Failed: is the TV screen still open?")};q.send()}',
	'$("setwall").onclick=function(){send("set")};$("save").onclick=function(){send("save")};',
	'if(MODE=="video"||MODE=="saver"||MODE=="wall"){var cr=new XMLHttpRequest();cr.open("GET",base+"/caps");cr.onload=function(){if(cr.status!=200)return;try{caps=JSON.parse(cr.responseText);$("vcaps").textContent="TV video support: "+(caps.summary||"")}catch(e){}};cr.send()}',
	'if(MODE=="icon"){$("f").accept="image/*";$("ft").textContent="Choose a picture";$("f").multiple=false;$("pt").textContent="Send a picture to use as the icon";$("row").style.display="none";$("cap").style.display="none";$("note").style.display="none"}else{if(MODE=="saver")$("row").style.display="none";if(MODE=="wall"||MODE=="video")getLook()}'
].join('');

export const PHONE_PAGE = '<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Hearth</title>'
	+ '<style>body{font:18px sans-serif;background:#101216;color:#e8e8ec;margin:0;padding:20px;max-width:560px;margin:auto}h2{margin:8px 0 2px}p{color:#a8acb6;margin:8px 0}'
	+ '#box{border:2px dashed #3a3f4a;border-radius:14px;padding:70px 10px;text-align:center;margin:18px 0}'
	+ 'button,.b{display:block;width:100%;box-sizing:border-box;padding:14px;border:0;border-radius:10px;background:#2b3038;color:#fff;font:600 18px sans-serif;text-align:center;margin:10px 0}'
	+ '.b{background:#2b6cb0}#setwall{background:#2b6cb0}#bf.on,#bt.on{background:#2b6cb0}canvas{width:100%;border-radius:10px;display:block}'
	+ '#row{display:flex;gap:10px}#row button{margin:6px 0}#pv{display:none}small{color:#8a8f9a}#setwall{display:none}#bar{display:none;height:14px;background:#2b3038;border-radius:7px;overflow:hidden;margin:12px 0}#barf{display:block;height:100%;width:0;background:#2b6cb0}</style>'
	+ '<body><h2>Hearth</h2><p id=pt>Send photos and videos to your TV</p><div id=box>Nothing chosen</div>'
	+ '<label class=b><span id=ft>Choose photos or videos</span><input type=file accept="image/*,video/*,.mkv" multiple id=f hidden></label>'
	+ '<div id=pv><h3>Preview on your TV</h3><canvas id=cv></canvas><p id=cap></p>'
	+ '<div id=row><button id=bf class=on>Fill</button><button id=bt>Fit</button></div>'
	+ '<small id=note>Approximate preview: fonts and icons may differ slightly. The Fit/Fill setting of the TV decides how the picture shows (the buttons only change this preview).</small></div>'
	+ '<p id=vcaps style="font-size:14px"></p><p id=vwarn style="color:#ff9b9b;font-size:15px"></p><div id=bar><i id=barf></i></div>'
	+ '<button id=setwall></button><button id=save>Save file only</button>'
	+ '<p id=m></p><script>' + PHONE_PAGE_JS + '</script>';

const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src blob: data:; connect-src 'self'; base-uri 'none'; form-action 'none'";

/** Node script (ES5, old node). Arguments: ip port token dir logfile seconds maxUploads maxRequests lookfile. */
export const NODE_SCRIPT_TEXT = [
	'var http=require("http"),fs=require("fs"),cp=require("child_process");',
	'var A=process.argv,ip=A[2],port=+A[3],tok=A[4],dir=A[5],logf=A[6],limit=+A[7]*1000,maxUp=+A[8],maxReq=+A[9],lookf=A[10],vdir=A[11]||"",vkind=A[12]||"",progf=A[13]||"";',
	'var MAX=' + MAX_BYTES + ',RES=' + VIDEO_RESERVE + ',n=0,reqs=0,active=0,t0=Date.now(),host=ip+":"+port,origin="http://"+host,endAt=t0+limit;',
	'function log(s){try{fs.appendFileSync(logf,Math.round((Date.now()-t0)/1000)+"s "+s+"\\n");}catch(e){}}',
	'var PAGE=' + JSON.stringify(PHONE_PAGE) + ',CSP=' + JSON.stringify(CSP) + ';',
	'function done(w){log("END "+w);try{srv.close();}catch(e){}setTimeout(function(){process.exit(0);},300);}',
	'function out(r,c,b,t,cl){var h={"Content-Type":t||"text/plain","Cache-Control":"no-store","Content-Security-Policy":CSP,"X-Content-Type-Options":"nosniff"};if(cl)h["Connection"]="close";r.writeHead(c,h);r.end(b);}',
	'function refuse(q,r,c,m){out(r,c,m,"text/plain",true);setTimeout(function(){try{q.socket.destroy();}catch(e){}},300);}',
	'function free(d,cb){cp.execFile("df",["-k",d],function(e,o){if(e){cb(-1);return;}var t=String(o).split("\\n").slice(1).join(" ").trim().split(/\\s+/),k=+t[3];cb(isNaN(k)?-1:k*1024);});}',
	'function vname(raw){var s="";try{s=decodeURIComponent(raw||"");}catch(e){s="";}s=s.replace(/^.*[\\/\\\\]/,"");var m=/\\.(mp4|m4v|mov|webm|mkv)$/i.exec(s),x=m?m[1].toLowerCase():"";var b=(m?s.slice(0,s.length-m[0].length):s).replace(/[^A-Za-z0-9 _.()+,-]/g,"_").replace(/\\.{2,}/g,"_").replace(/^[. ]+/,"").slice(0,60);return [b||"video",x];}',
	'function vfam(h){if(h.length<12)return "";if(h[0]===26&&h[1]===69&&h[2]===223&&h[3]===163)return "ebml";if(h[4]===102&&h[5]===116&&h[6]===121&&h[7]===112)return "iso";return "";}',
	'var srv=http.createServer(function(q,r){',
	'function qs(k){var m=new RegExp("[?&]"+k+"=([^&]*)").exec(q.url);return m?m[1]:"";}',
	'reqs++;if(reqs>maxReq){log("refused: too many requests");out(r,429,"busy");return;}',
	'if(q.headers.host!==host){log("refused: wrong Host");out(r,403,"no");return;}',
	'var u=q.url.split("?")[0].replace(/\\/+$/,"");',
	'if(q.method==="GET"&&u==="/"+tok){log("GET page from "+q.connection.remoteAddress);out(r,200,PAGE.replace("@@MODE@@",vkind||"wall"),"text/html; charset=utf-8");return;}',
	'if(q.method==="GET"&&u==="/"+tok+"/look"){var lk=null;try{lk=fs.readFileSync(lookf);}catch(e){}if(lk){log("GET look");out(r,200,lk,"application/json");}else{log("look missing");out(r,404,"no look");}return;}',
	'if(q.method==="GET"&&u==="/"+tok+"/caps"){var cpj=null;try{cpj=fs.readFileSync('+JSON.stringify(PU_CAPS)+');}catch(e){}if(cpj){log("GET caps");out(r,200,cpj,"application/json");}else{out(r,404,"no caps");}return;}',
	'if(q.method==="GET"&&u==="/"+tok+"/room"&&vdir){var sz=+qs("size");free(vdir,function(fr){if(fr>=0&&sz>0&&fr<sz+RES){log("refused: not enough space ("+fr+" free, "+sz+" needed)");out(r,507,"Not enough space on the TV ("+Math.floor(fr/1048576)+" MB free)");}else{out(r,200,"ok");}});return;}',
	'if(q.method==="POST"&&u==="/"+tok+"/video"&&vdir){',
	'if(q.headers.origin&&q.headers.origin!==origin){log("refused: wrong Origin");out(r,403,"no");return;}',
	'if(n>=maxUp){log("refused: upload limit");out(r,409,"Upload limit reached ("+maxUp+")");return;}',
	'var cl=+q.headers["content-length"];if(!(cl>0)){log("refused: no length");refuse(q,r,411,"Length required");return;}',
	'var nm=vname(qs("n"));',
	'free(vdir,function(fr){',
	'if(fr>=0&&fr<cl+RES){log("refused: not enough space ("+fr+" free, "+cl+" needed)");refuse(q,r,507,"Not enough space on the TV ("+Math.floor(fr/1048576)+" MB free)");return;}',
	'var id=Math.round(Date.now()/1000)+"-"+(n+1),tmp=vdir+"/.phone-"+id+".part",ws=fs.createWriteStream(tmp),got=0,head=Buffer.concat([]),fam="",dead=false,ok=false,lastp=0;',
	'active++;log("VIDEO_START "+nm[0]+" "+cl);',
	'function prog(f){var t=Date.now();if(!f&&t-lastp<400)return;lastp=t;try{fs.writeFileSync(progf,got+" "+cl);}catch(e){}}',
	'function kill(why,c,m){if(dead)return;dead=true;active--;try{ws.destroy();}catch(e){}try{fs.unlinkSync(tmp);}catch(e){}log("VIDEO_FAIL "+why);if(c)refuse(q,r,c,m);}',
	'prog(true);',
	'ws.on("error",function(e){log("WRITE ERROR "+e.message);kill("write error",507,"The TV could not save the video (disk full?)");});',
	'q.on("aborted",function(){kill("phone stopped",0);});',
	'q.on("error",function(){kill("connection error",0);});',
	'r.on("close",function(){if(!ok)kill("connection closed",0);});',
	'q.on("data",function(d){if(dead)return;got+=d.length;if(got>cl){kill("too much data",400,"Too much data");return;}',
	'if(head.length<12){head=Buffer.concat([head,d.slice(0,12-head.length)]);if(head.length>=12){fam=vfam(head);if(!fam){kill("not a video",415,"Not a video file (mp4, m4v, mov, webm or mkv)");return;}}}',
	'if(!ws.write(d)){q.pause();ws.once("drain",function(){q.resume();});}',
	'prog(false);});',
	'q.on("end",function(){if(dead)return;',
	'if(got!==cl){kill("incomplete",400,"Incomplete");return;}',
	'if(!fam){kill("not a video",415,"Not a video file (mp4, m4v, mov, webm or mkv)");return;}',
	'ws.end(function(){if(dead)return;',
	'var allow=fam==="ebml"?["webm","mkv"]:["mp4","m4v","mov"],x=allow.indexOf(nm[1])>=0?nm[1]:allow[0],f=vdir+"/"+nm[0]+"."+x;',
	'if(fs.existsSync(f))f=vdir+"/"+nm[0]+"-"+id+"."+x;',
	'try{fs.renameSync(tmp,f);}catch(e){log("WRITE ERROR "+e.message);kill("rename error",500,"The TV could not save the video");return;}',
	'ok=true;active--;n++;prog(true);endAt=Math.max(endAt,Date.now()+60000);',
	'log("VIDEO_OK "+f+" "+got+" bytes");if(qs("act")!=="save")log("SET_"+vkind.toUpperCase()+" "+f);',
	'out(r,200,"ok");});});',
	'});',
	'return;}',
	'if(q.method==="POST"&&u==="/"+tok+"/set"){',
	'if(q.headers.origin&&q.headers.origin!==origin){log("refused: wrong Origin");out(r,403,"no");return;}',
	'if(n>=maxUp){log("refused: upload limit");out(r,409,"Upload limit reached ("+maxUp+")");return;}',
	'var act=qs("act")||"set",g=qs("g");',
	'if(act==="slide"&&!/^[0-9]{1,16}$/.test(g)){refuse(q,r,400,"Bad group");return;}',
	'var sd=act==="slide"?dir+"/phone-slides-"+g:dir;',
	'var len=0,ch=[],bad=false;',
	'q.on("data",function(d){if(bad)return;len+=d.length;if(len>MAX){bad=true;log("refused: over 12 MiB");out(r,413,"Too big");return;}ch.push(d);});',
	'q.on("end",function(){if(bad)return;var b=Buffer.concat(ch);',
	'if(b.length<4||b[0]!==255||b[1]!==216||b[2]!==255){log("refused: not a JPEG ("+b.length+" bytes)");out(r,415,"Not a JPEG");return;}',
	'var id=Math.round(Date.now()/1000)+"-"+(n+1);',
	'var tmp=sd+"/.phone-"+id+".part";',
	'var f=sd+"/phone-"+id+".jpg";',
	'try{if(!fs.existsSync(sd))fs.mkdirSync(sd);fs.writeFileSync(tmp,b);fs.renameSync(tmp,f);}catch(e){log("WRITE ERROR "+e.message);try{fs.unlinkSync(tmp);}catch(x){}out(r,500,"The TV could not save the picture");return;}',
	'n++;endAt=Math.max(endAt,Date.now()+60000);log("SAVED "+f+" "+b.length+" bytes");if(act==="set")log("SET_WALLPAPER "+f);',
	'out(r,200,"ok");});',
	'return;}',
	'if(q.method==="POST"&&u==="/"+tok+"/slide"){',
	'if(q.headers.origin&&q.headers.origin!==origin){log("refused: wrong Origin");out(r,403,"no");return;}',
	'var s=qs("g"),p=dir+"/phone-slides-"+s;',
	'if(!/^[0-9]{1,16}$/.test(s)||!fs.existsSync(p)){log("refused: no slideshow");out(r,404,"no");return;}',
	'log("SET_SLIDESHOW "+p);out(r,200,"ok");return;}',
	'log("refused "+q.method+" "+u.slice(0,40));out(r,404,"no");});',
	'srv.on("error",function(e){log("LISTEN ERROR "+e.message);process.exit(1);});',
	'if(srv.setTimeout)srv.setTimeout(20000);',
	'srv.listen(port,ip,function(){log("LISTENING "+ip+":"+port);});',
	'setInterval(function(){if(active===0&&Date.now()>endAt)done("timeout");},5000);',
	''
].join('\n');

/** Python 3 script, the same behaviour. Arguments: ip port token dir logfile seconds maxUploads maxRequests lookfile [videoDir videoKind progressFile]. */
export const PY_SCRIPT_TEXT = [
	'import sys, os, re, time, threading',
	'from urllib.parse import unquote',
	'from http.server import BaseHTTPRequestHandler, HTTPServer',
	'a = sys.argv',
	'ip, port, tok, d, logf, limit, max_up, max_req, lookf = a[1], int(a[2]), a[3], a[4], a[5], int(a[6]), int(a[7]), int(a[8]), a[9]',
	'vdir = a[10] if len(a) > 10 else ""',
	'vkind = a[11] if len(a) > 11 else ""',
	'progf = a[12] if len(a) > 12 else ""',
	'MAX = ' + MAX_BYTES,
	'RES = ' + VIDEO_RESERVE,
	'st = {"n": 0, "reqs": 0, "active": 0}',
	'host = "%s:%d" % (ip, port)',
	'origin = "http://" + host',
	't0 = time.time()',
	'endat = [t0 + limit]',
	'PAGE = ' + JSON.stringify(PHONE_PAGE) + '.encode()',
	'CSP = ' + JSON.stringify(CSP),
	'def log(s):',
	'    try:',
	'        with open(logf, "a") as f:',
	'            f.write("%ds %s\\n" % (time.time() - t0, s))',
	'    except Exception:',
	'        pass',
	'def free(p):',
	'    try:',
	'        v = os.statvfs(p)',
	'        return v.f_bavail * v.f_frsize',
	'    except Exception:',
	'        return -1',
	'def vname(raw):',
	'    try:',
	'        s = unquote(raw or "")',
	'    except Exception:',
	'        s = ""',
	'    s = re.sub(r"^.*[/\\\\]", "", s)',
	'    m = re.search(r"\\.(mp4|m4v|mov|webm|mkv)$", s, re.I)',
	'    x = m.group(1).lower() if m else ""',
	'    b = s[:len(s) - len(m.group(0))] if m else s',
	'    b = re.sub(r"[^A-Za-z0-9 _.()+,-]", "_", b)',
	'    b = re.sub(r"\\.{2,}", "_", b)',
	'    b = re.sub(r"^[. ]+", "", b)[:60]',
	'    return (b or "video", x)',
	'def vfam(h):',
	'    if len(h) < 12:',
	'        return ""',
	'    if h[:4] == b"\\x1a\\x45\\xdf\\xa3":',
	'        return "ebml"',
	'    if h[4:8] == b"ftyp":',
	'        return "iso"',
	'    return ""',
	'def prog(got, cl):',
	'    try:',
	'        with open(progf, "w") as f:',
	'            f.write("%d %d" % (got, cl))',
	'    except Exception:',
	'        pass',
	'class Bad(Exception):',
	'    pass',
	'class H(BaseHTTPRequestHandler):',
	'    timeout = 20',
	'    def log_message(self, *x):',
	'        pass',
	'    def reply(self, c, b=b"", t="text/plain", close=False):',
	'        if isinstance(b, str):',
	'            b = b.encode()',
	'        try:',
	'            self.send_response(c)',
	'            self.send_header("Content-Type", t)',
	'            self.send_header("Content-Length", str(len(b)))',
	'            self.send_header("Cache-Control", "no-store")',
	'            self.send_header("Content-Security-Policy", CSP)',
	'            self.send_header("X-Content-Type-Options", "nosniff")',
	'            if close:',
	'                self.send_header("Connection", "close")',
	'            self.end_headers()',
	'            self.wfile.write(b)',
	'        except Exception:',
	'            pass',
	'        if close:',
	'            self.close_connection = True',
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
	'    def qs(self, k):',
	'        m = re.search(r"[?&]" + k + r"=([^&]*)", self.path)',
	'        return m.group(1) if m else ""',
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
	'        if p == "/" + tok + "/caps":',
	'            try:',
	'                with open(' + JSON.stringify(PU_CAPS) + ', "rb") as f:',
	'                    cb = f.read()',
	'                log("GET caps")',
	'                self.reply(200, cb, "application/json")',
	'            except Exception:',
	'                self.reply(404, b"no caps")',
	'            return',
	'        if p == "/" + tok + "/room" and vdir:',
	'            try:',
	'                sz = int(self.qs("size"))',
	'            except ValueError:',
	'                sz = 0',
	'            fr = free(vdir)',
	'            if fr >= 0 and sz > 0 and fr < sz + RES:',
	'                log("refused: not enough space (%d free, %d needed)" % (fr, sz))',
	'                self.reply(507, "Not enough space on the TV (%d MB free)" % (fr // 1048576))',
	'            else:',
	'                self.reply(200, b"ok")',
	'            return',
	'        if p == "/" + tok:',
	'            log("GET page from " + self.client_address[0])',
	'            self.reply(200, PAGE.replace(b"@@MODE@@", (vkind or "wall").encode()), "text/html; charset=utf-8")',
	'        else:',
	'            log("refused GET " + p)',
	'            self.reply(404, b"no")',
	'    def qs(self, k):',
	'        m = re.search("[?&]" + k + "=([^&]*)", self.path)',
	'        return m.group(1) if m else ""',
	'    def do_video(self):',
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
	'            cl = int(self.headers.get("Content-Length", "0"))',
	'        except ValueError:',
	'            cl = 0',
	'        if cl <= 0:',
	'            log("refused: no length")',
	'            self.reply(411, b"Length required", close=True)',
	'            return',
	'        nm = vname(self.qs("n"))',
	'        fr = free(vdir)',
	'        if fr >= 0 and fr < cl + RES:',
	'            log("refused: not enough space (%d free, %d needed)" % (fr, cl))',
	'            self.reply(507, "Not enough space on the TV (%d MB free)" % (fr // 1048576), close=True)',
	'            return',
	'        stamp = (int(time.time()), st["n"] + 1)',
	'        tmp = "%s/.phone-%d-%d.part" % ((vdir,) + stamp)',
	'        st["active"] += 1',
	'        log("VIDEO_START %s %d" % (nm[0], cl))',
	'        got = 0',
	'        head = b""',
	'        fam = ""',
	'        last = 0.0',
	'        code = 0',
	'        msg = ""',
	'        try:',
	'            prog(0, cl)',
	'            with open(tmp, "wb") as f:',
	'                while got < cl:',
	'                    b = self.rfile.read(min(1048576, cl - got))',
	'                    if not b:',
	'                        raise IOError("phone stopped")',
	'                    if len(head) < 12:',
	'                        head += b[:12 - len(head)]',
	'                        if len(head) >= 12:',
	'                            fam = vfam(head)',
	'                            if not fam:',
	'                                raise Bad("not a video")',
	'                    try:',
	'                        f.write(b)',
	'                    except OSError as e:',
	'                        log("WRITE ERROR %s" % e)',
	'                        code, msg = 507, "The TV could not save the video (disk full?)"',
	'                        raise IOError("write error")',
	'                    got += len(b)',
	'                    now = time.time()',
	'                    if now - last > 0.4:',
	'                        last = now',
	'                        prog(got, cl)',
	'            if not fam:',
	'                raise Bad("not a video")',
	'            allow = ["webm", "mkv"] if fam == "ebml" else ["mp4", "m4v", "mov"]',
	'            x = nm[1] if nm[1] in allow else allow[0]',
	'            fn = "%s/%s.%s" % (vdir, nm[0], x)',
	'            if os.path.exists(fn):',
	'                fn = "%s/%s-%d-%d.%s" % (vdir, nm[0], stamp[0], stamp[1], x)',
	'            os.rename(tmp, fn)',
	'        except Bad as e:',
	'            try: os.unlink(tmp)',
	'            except Exception: pass',
	'            st["active"] -= 1',
	'            log("VIDEO_FAIL %s" % e)',
	'            self.reply(415, b"Not a video file (mp4, m4v, mov, webm or mkv)", close=True)',
	'            return',
	'        except Exception as e:',
	'            try: os.unlink(tmp)',
	'            except Exception: pass',
	'            st["active"] -= 1',
	'            log("VIDEO_FAIL %s" % e)',
	'            self.close_connection = True',
	'            if code:',
	'                self.reply(code, msg, close=True)',
	'            return',
	'        st["active"] -= 1',
	'        st["n"] += 1',
	'        prog(got, cl)',
	'        endat[0] = max(endat[0], time.time() + 60)',
	'        log("VIDEO_OK %s %d bytes" % (fn, got))',
	'        if self.qs("act") != "save":',
	'            log("SET_%s %s" % (vkind.upper(), fn))',
	'        self.reply(200, b"ok")',
	'    def do_POST(self):',
	'        if not self.gate():',
	'            return',
	'        p = self.path.split("?")[0].rstrip("/")',
	'        if p == "/" + tok + "/video" and vdir:',
	'            self.do_video()',
	'            return',
	'        if p == "/" + tok + "/slide":',
	'            o = self.headers.get("Origin")',
	'            g = self.qs("g")',
	'            sd = "%s/phone-slides-%s" % (d, g)',
	'            if o and o != origin:',
	'                log("refused: wrong Origin")',
	'                self.reply(403, b"no")',
	'            elif not re.match("[0-9]{1,16}$", g) or not os.path.isdir(sd):',
	'                log("refused: no slideshow")',
	'                self.reply(404, b"no")',
	'            else:',
	'                log("SET_SLIDESHOW %s" % sd)',
	'                self.reply(200, b"ok")',
	'            return',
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
	'        act = self.qs("act") or "set"',
	'        g = self.qs("g")',
	'        if act == "slide" and not re.match("[0-9]{1,16}$", g):',
	'            self.reply(400, b"Bad group")',
	'            return',
	'        sd = "%s/phone-slides-%s" % (d, g) if act == "slide" else d',
	'        stamp = (int(time.time()), st["n"] + 1)',
	'        tmp = "%s/.phone-%d-%d.part" % ((sd,) + stamp)',
	'        fn = "%s/phone-%d-%d.jpg" % ((sd,) + stamp)',
	'        try:',
	'            if not os.path.isdir(sd):',
	'                os.mkdir(sd)',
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
	'        endat[0] = max(endat[0], time.time() + 60)',
	'        if act == "set":',
	'            log("SET_WALLPAPER %s" % fn)',
	'        self.reply(200, b"ok")',
	'try:',
	'    srv = HTTPServer((ip, port), H)',
	'except Exception as e:',
	'    log("LISTEN ERROR %s" % e)',
	'    sys.exit(1)',
	'log("LISTENING %s:%d" % (ip, port))',
	'def tick():',
	'    if st["active"] == 0 and time.time() > endat[0]:',
	'        srv.shutdown()',
	'    else:',
	'        threading.Timer(5, tick).start()',
	'threading.Timer(5, tick).start()',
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
	`W='${PU_WALLPAPERS}'; LOG='${PU_LOG}'; PIDF='${PU_PID}'; PROG='${PU_PROG}'`,
	`MODE=$(cat '${PU_MODE}' 2>/dev/null); VD=''; VK=''`,
	`[ "$MODE" = icon ] && W='${PU_ICONS}'`,
	'mkdir -p "$W"',
	`if [ "$MODE" = video ]; then VD='${PU_VIDEO_DIR}'; VK=video; elif [ "$MODE" = saver ]; then VD='${PU_SAVER_DIR}'; VK=saver; elif [ "$MODE" = icon ]; then VK=icon; else VD='${PU_VIDEO_DIR}'; VK=wall; fi`,
	'[ -n "$VD" ] && mkdir -p "$VD"',
	FIND_IP,
	'[ -z "$IP" ] && { echo "NOIP no private network address found" >> "$LOG"; exit 1; }',
	'PORT=$(( $(date +%s) % 30000 + 20000 ))',
	`TOK=$(tr -dc ${SQ}A-Za-z0-9${SQ} < /dev/urandom | head -c 8)`,
	'echo $$ > "$PIDF"',
	'NODE=$(command -v node || command -v nodejs)',
	'PY=$(command -v python3)',
	'if [ -n "$NODE" ]; then',
	'  echo "ENGINE node" >> "$LOG"; echo "URL http://$IP:$PORT/$TOK" >> "$LOG"',
	`  exec "$NODE" '${PU_JS}' "$IP" "$PORT" "$TOK" "$W" "$LOG" ${SESSION_S} ${MAX_UPLOADS} ${MAX_REQUESTS} '${PU_LOOK}' "$VD" "$VK" "$PROG"`,
	'elif [ -n "$PY" ]; then',
	'  echo "ENGINE python3" >> "$LOG"; echo "URL http://$IP:$PORT/$TOK" >> "$LOG"',
	`  exec "$PY" '${PU_PY}' "$IP" "$PORT" "$TOK" "$W" "$LOG" ${SESSION_S} ${MAX_UPLOADS} ${MAX_REQUESTS} '${PU_LOOK}' "$VD" "$VK" "$PROG"`,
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
	`rm -f '${PU_LOG}' '${PU_LOOK}' '${PU_CAPS}' '${PU_PROG}'`,
	detached(`sh '${PU_SH}'`),
	'i=0; while [ "$i" -lt 8 ]; do if grep -q -E ' + SQ + 'LISTENING|ERROR|NOENGINE|NOIP' + SQ + ` '${PU_LOG}' 2>/dev/null; then break; fi; i=$((i + 1)); sleep 1; done`,
	`cat '${PU_LOG}' 2>/dev/null`
].join('; ');

/** Reads the log and tells whether the listener still runs (`@@running` / `@@notrunning`). */
export const POLL_COMMAND = [
	`cat '${PU_LOG}' 2>/dev/null`,
	`if [ -f '${PU_PROG}' ]; then echo "@@prog $(cat '${PU_PROG}' 2>/dev/null)"; fi`,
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
	/** 2.3.6 S6: the newest folder of several photos to set as a slideshow */
	slidePath?: string;
	slideCount: number;
	/** 2.3.6 S6: videos the phone asked to set (a *Save file only* video is counted in videoCount only) */
	setVideoPath?: string;
	setVideoCount: number;
	/** p60a: video received (not a picture): a video is being received now, name and total bytes, bytes so far (from the progress file), finished videos, the newest finished file and what it is for, the newest failure */
	videoActive: boolean;
	videoName: string;
	total: number;
	recv: number;
	videoCount: number;
	videoPath?: string;
	videoKind?: 'video' | 'saver';
	videoFailed?: string;
}

export function parsePhoneLog (out: string): PhoneState {
	const text = out.replace(/\r\n?/g, '\n');
	const s: PhoneState = {engine: '', url: '', listening: false, pages: 0, saved: 0, refused: [], errors: [], ended: '', running: /@@running/.test(text), noScript: /@@noscript/.test(text), setCount: 0, slideCount: 0, setVideoCount: 0, videoActive: false, videoName: '', total: 0, recv: 0, videoCount: 0};
	text.split('\n').map((l) => l.trim()).filter(Boolean).forEach((l) => {
		let m: RegExpExecArray | null;
		if ((m = /^ENGINE (\S+)/.exec(l))) s.engine = m[1];
		else if ((m = /^URL (http:\/\/\S+)$/.exec(l))) s.url = m[1];
		else if (/LISTENING/.test(l)) s.listening = true;
		else if (/GET page from/.test(l)) s.pages++;
		else if (/SAVED \S+ \d+ bytes/.test(l)) s.saved++;
		else if ((m = /SET_WALLPAPER (\S+)/.exec(l))) { s.setWallpaperPath = m[1]; s.setCount++; }
		else if ((m = /VIDEO_START (.+) (\d+)$/.exec(l))) { s.videoActive = true; s.videoName = m[1]; s.total = +m[2]; s.recv = 0; s.videoFailed = undefined; }
		else if ((m = /VIDEO_OK (.+) (\d+) bytes/.exec(l))) { s.videoActive = false; s.videoPath = m[1]; s.videoCount++; s.recv = s.total = +m[2]; }
		else if ((m = /VIDEO_FAIL (.+)$/.exec(l))) { s.videoActive = false; s.videoFailed = m[1]; }
		else if ((m = /SET_SLIDESHOW (\S+)/.exec(l))) { s.slidePath = m[1]; s.slideCount++; }
		else if ((m = /SET_(VIDEO|SAVER|WALL) (.+)/.exec(l))) { s.videoKind = m[1] === 'SAVER' ? 'saver' : 'video'; s.setVideoPath = m[2]; s.setVideoCount++; }
		else if ((m = /^@@prog (\d+) (\d+)/.exec(l))) { s.recv = +m[1]; s.total = +m[2] || s.total; }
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

/** p60b: bytes as a short size for the progress line (MB, GB from 1 GiB). */
export function sizeText (bytes: number): string {
	return bytes >= 1073741824 ? `${(bytes / 1073741824).toFixed(2)} GB` : `${Math.round(bytes / 1048576)} MB`;
}

/** p60b: percent of the video received (0-100), 0 while the total is unknown. */
export function progressPercent (recv: number, total: number): number {
	return total > 0 ? Math.min(100, Math.floor(recv * 100 / total)) : 0;
}
