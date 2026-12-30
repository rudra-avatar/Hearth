// Tests for P2c (src/lib/videocaps.ts) using all 6 research files' values from ARCHIVE "2.3.2 video-research".
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';

const out = fileURLToPath(new URL('../node_modules/.cache-videocaps-test.mjs', import.meta.url));
await build({
	entryPoints: [fileURLToPath(new URL('../src/lib/videocaps.ts', import.meta.url))],
	bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'error',
	plugins: [{name: 'stub', setup (b) {
		b.onResolve({filter: /\.\/(apps|luna)$/}, (a) => ({path: a.path, namespace: 'stub'}));
		b.onLoad({filter: /.*/, namespace: 'stub'}, () => ({contents: 'export const exec=()=>Promise.resolve(""); export const shellQuote=(s)=>"\'"+s+"\'"; export const isWebOS=()=>false; export const lunaCall=()=>Promise.resolve({});', loader: 'js'}));
	}}]
});
const vc = await import(pathToFileURL(out).href);
let fail = 0;
const eq = (a, b, msg) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { fail++; console.log('FAIL', msg, a, '!=', b); } else console.log('ok  ', msg); };

// Reference TV caps (55UQ7500PSF, webOS 7.6.0, UHD: true, H.264 max 30 fps)
const tvJson = JSON.stringify({
	video: [
		{codec: 'H.264', maxWidth: 4096, maxHeight: 2176, maxFrameRate: 30, maxBitRate: 125},
		{codec: 'HEVC', maxWidth: 4096, maxHeight: 2176, maxFrameRate: 60, maxBitRate: 125},
		{codec: 'VP9', maxWidth: 4096, maxHeight: 2176, maxFrameRate: 60, maxBitRate: 50},
		{codec: 'AV1', maxWidth: 4096, maxHeight: 2176, maxFrameRate: 60, maxBitRate: 50}
	]
});
const sys = {modelName: '55UQ7500PSF', firmwareVersion: '04.60.90', sdkVersion: '7.6.0', UHD: true};
const caps = vc.parseTvCodecJson(tvJson, sys);
eq(caps.source, 'tv-json', 'tv-json source');
eq(caps.cacheKey, '55UQ7500PSF|04.60.90|7.6.0', 'cacheKey format');
eq(caps.codecs.h264.maxFps, 30, 'H.264 maxFps 30');
eq(caps.codecs.hevc.maxFps, 60, 'HEVC maxFps 60');

// webOS 3.0 spec fallback (no AV1)
const w3 = vc.specCapsForSystemInfo({modelName: '49UH664V', firmwareVersion: '05.00', sdkVersion: '3.4.3', UHD: true});
eq(w3.source, 'webos-spec', 'webOS 3 spec fallback');
eq(!!w3.codecs.av1, false, 'webOS 3 has no AV1');

// All 6 research files' values
const f1 = vc.checkVideoCaps(caps, {container: 'mp4', codec: 'h264', width: 3840, height: 2160, fps: 30, vuiFps: 30, bitDepth: 8, chroma: '4:2:0'});
eq(f1.ok, true, 'file 1 (1039099 4K30 H.264): OK');

const f2 = vc.checkVideoCaps(caps, {container: 'mp4', codec: 'h264', width: 3840, height: 2160, fps: 24, vuiFps: 24000, numUnits: 1, timeScale: 48000, bitDepth: 8, chroma: '4:2:0'});
eq(f2.ok, false, 'file 2 (13134430 broken 24000 fps SPS VUI): WARN');
eq(f2.warnings.some((w) => w.includes('24000')), true, 'file 2 mentions 24000 fps');

const f3 = vc.checkVideoCaps(caps, {container: 'mp4', codec: 'h264', width: 3840, height: 2160, fps: 59.94, vuiFps: 59.94, bitDepth: 8, chroma: '4:2:0'});
eq(f3.ok, false, 'file 3 (14291590 4K59.94 H.264): WARN');

const f4 = vc.checkVideoCaps(caps, {container: 'mp4', codec: 'h264', width: 3840, height: 2160, fps: 30, vuiFps: 30, bitDepth: 8, chroma: '4:2:0'});
eq(f4.ok, true, 'file 4 (16118765 4K30 H.264): OK');

const f5 = vc.checkVideoCaps(caps, {container: 'mp4', codec: 'h264', width: 3840, height: 2160, fps: 59.94, vuiFps: 59.94, bitDepth: 8, chroma: '4:2:0'});
eq(f5.ok, false, 'file 5 (16940679 4K59.94 H.264): WARN');

const f6 = vc.checkVideoCaps(caps, {container: 'mp4', codec: 'h264', width: 1920, height: 1080, fps: 30, vuiFps: 30, bitDepth: 8, chroma: '4:2:0'});
eq(f6.ok, true, 'file 6 (Lakeside Bench 1080p30 H.264): OK');

// Empirical traps
eq(vc.checkVideoCaps(caps, {container: 'mp4', codec: 'h264', width: 1920, height: 1080, fps: 30, bitDepth: 10, chroma: '4:2:0'}).ok, false, '10-bit H.264 warned');
eq(vc.checkVideoCaps(caps, {container: 'mp4', codec: 'hevc', width: 1920, height: 1080, fps: 30, bitDepth: 10, chroma: '4:2:2'}).ok, false, '4:2:2 HEVC warned');
eq(vc.checkVideoCaps(caps, {container: 'mov', codec: 'prores', width: 1280, height: 720, fps: 30, bitDepth: 10, chroma: '4:2:2'}).ok, false, 'ProRes warned');

// Real binary H.264 SPS RBSP VUI test: build minimal SPS with High@L5.2, 4:2:0, 8-bit, num_units=1, time_scale=48000 (24000 fps)
function makeSps(numUnits, timeScale) {
	const bits = [];
	const push = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
	const ue = (v) => { const x = v + 1; const l = x.toString(2).length; for (let i = 0; i < l - 1; i++) bits.push(0); push(x, l); };
	ue(0); // sps_id
	ue(1); // chroma 4:2:0
	ue(0); ue(0); push(0, 1); push(0, 1); // 8-bit, no scaling
	ue(0); ue(0); ue(0); // frame_num, poc
	ue(4); push(0, 1); // ref frames, gaps
	ue(239); ue(134); // 3840x2160 in MBs
	push(1, 1); push(1, 1); push(0, 1); // frame_mbs_only, direct_8x8, no crop
	push(1, 1); // vui_present
	push(0, 1); push(0, 1); push(0, 1); push(0, 1); // ar, overscan, video_sig, chroma_loc
	push(1, 1); // timing_info_present
	push(numUnits, 32); push(timeScale, 32);
	while (bits.length % 8) bits.push(0);
	const body = [];
	for (let i = 0; i < bits.length; i += 8) {
		let b = 0; for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
		body.push(b);
	}
	return new Uint8Array([0x67, 100, 0x00, 52, ...body]);
}
const spsBad = vc.parseH264Sps(makeSps(1, 48000));
eq(spsBad.profileIdc, 100, 'SPS profile High');
eq(spsBad.chroma, '4:2:0', 'SPS chroma 4:2:0');
eq(spsBad.bitDepth, 8, 'SPS bitDepth 8');
eq(spsBad.vuiFps, 24000, 'SPS VUI catches 24000 fps');
const spsGood = vc.parseH264Sps(makeSps(1, 60));
eq(spsGood.vuiFps, 30, 'SPS VUI parses 30 fps');

// Wrap bad SPS inside minimal MP4 box hierarchy and test inspectMp4Header!
function box(type, payload) {
	const out = new Uint8Array(8 + payload.length);
	const dv = new DataView(out.buffer);
	dv.setUint32(0, out.length, false);
	for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
	out.set(payload, 8);
	return out;
}
function cat(...arrs) {
	const len = arrs.reduce((s, a) => s + a.length, 0);
	const out = new Uint8Array(len); let o = 0;
	for (const a of arrs) { out.set(a, o); o += a.length; }
	return out;
}
const ftyp = box('ftyp', new Uint8Array([105,115,111,109, 0,0,0,0]));
const badSpsNal = makeSps(1, 48000);
const avcC = box('avcC', new Uint8Array([1, 100, 0, 52, 0xFF, 0xE1, (badSpsNal.length >> 8) & 255, badSpsNal.length & 255, ...badSpsNal]));
const avc1Body = new Uint8Array(78);
const avcDv = new DataView(avc1Body.buffer);
avcDv.setUint16(24, 3840, false); avcDv.setUint16(26, 2160, false);
const avc1 = box('avc1', cat(avc1Body, avcC));
const stsd = box('stsd', cat(new Uint8Array([0,0,0,0, 0,0,0,1]), avc1));
const mp4 = cat(ftyp, box('moov', box('trak', box('mdia', box('minf', box('stbl', stsd))))));
const parsed = vc.inspectMp4Header(mp4);
eq(parsed.codec, 'h264', 'MP4 box parser codec=h264');
eq(parsed.width, 3840, 'MP4 box parser width=3840');
eq(parsed.height, 2160, 'MP4 box parser height=2160');
eq(parsed.vuiFps, 24000, 'MP4 box parser catches 24000 fps from avcC SPS');
eq(vc.checkVideoCaps(caps, parsed).ok, false, 'MP4 binary check flags file 2');

// Multi-track MP4: audio track after video track must NOT clobber width/height/fps/codec
const mp4aBody = new Uint8Array(28);
const mp4aDv = new DataView(mp4aBody.buffer);
mp4aDv.setUint16(16, 2, false); // channels
mp4aDv.setUint16(18, 16, false); // sample size
const mp4a = box('mp4a', mp4aBody);
const audioStsd = box('stsd', cat(new Uint8Array([0,0,0,0, 0,0,0,1]), mp4a));
const audioMdhd = box('mdhd', new Uint8Array([0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0xBB,0x80, 0,0,0,0, 0,0,0,0])); // 48000 Hz
const audioStts = box('stts', new Uint8Array([0,0,0,0, 0,0,0,1, 0,0,0,10, 0,0,0x04,0x00]));
const audioTrak = box('trak', box('mdia', cat(audioMdhd, box('minf', box('stbl', cat(audioStsd, audioStts))))));
const vidMdhd = box('mdhd', new Uint8Array([0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0x75,0x30, 0,0,0,0, 0,0,0,0])); // 30000
const vidStts = box('stts', new Uint8Array([0,0,0,0, 0,0,0,1, 0,0,0,10, 0,0,0x03,0xE8])); // delta 1000 -> 30 fps
const vidStsd = (w, h, nal) => {
	const ac = box('avcC', new Uint8Array([1, nal[1], 0, nal[3], 0xFF, 0xE1, (nal.length >> 8) & 255, nal.length & 255, ...nal]));
	const b = new Uint8Array(78); const dv = new DataView(b.buffer); dv.setUint16(24, w, false); dv.setUint16(26, h, false);
	return box('stsd', cat(new Uint8Array([0,0,0,0, 0,0,0,1]), box('avc1', cat(b, ac))));
};
const makeSpsAdv = (profile, chromaIdc, bdMinus8, numUnits, timeScale) => {
	const bits = [];
	const push = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
	const ue = (v) => { const x = v + 1; const l = x.toString(2).length; for (let i = 0; i < l - 1; i++) bits.push(0); push(x, l); };
	ue(0); ue(chromaIdc);
	if (chromaIdc === 3) push(0, 1);
	ue(bdMinus8); ue(bdMinus8); push(0, 1); push(0, 1);
	ue(0); ue(0); ue(0); ue(4); push(0, 1); ue(119); ue(67);
	push(1, 1); push(1, 1); push(0, 1);
	push(1, 1); push(0, 1); push(0, 1); push(0, 1); push(0, 1);
	push(1, 1); push(numUnits, 32); push(timeScale, 32);
	while (bits.length % 8) bits.push(0);
	const body = [];
	for (let i = 0; i < bits.length; i += 8) { let v = 0; for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j]; body.push(v); }
	const escaped = [];
	for (let i = 0; i < body.length; i++) {
		if (escaped.length >= 2 && escaped[escaped.length - 1] === 0 && escaped[escaped.length - 2] === 0 && body[i] <= 3) escaped.push(3);
		escaped.push(body[i]);
	}
	return new Uint8Array([0x67, profile, 0x00, 52, ...escaped]);
};
const makeMp4 = (w, h, nal, scale, delta, moovAtEnd) => {
	const mhd = box('mdhd', new Uint8Array([0,0,0,0, 0,0,0,0, 0,0,0,0, (scale>>>24)&255,(scale>>>16)&255,(scale>>>8)&255,scale&255, 0,0,0,0, 0,0,0,0]));
	const sts = box('stts', new Uint8Array([0,0,0,0, 0,0,0,1, 0,0,0,10, (delta>>>24)&255,(delta>>>16)&255,(delta>>>8)&255,delta&255]));
	const vtrak = box('trak', box('mdia', cat(mhd, box('minf', box('stbl', cat(vidStsd(w, h, nal), sts))))));
	const moov = box('moov', cat(audioTrak, vtrak, audioTrak));
	if (!moovAtEnd) return cat(ftyp, moov, box('mdat', new Uint8Array(128)));
	return cat(ftyp, box('mdat', new Uint8Array(300000)), moov);
};

// Multi-track check
const mtParsed = vc.inspectMp4Header(makeMp4(3840, 2160, makeSpsAdv(100, 1, 0, 1, 120), 60000, 1001, false));
eq(mtParsed.codec, 'h264', 'multi-track keeps video codec');
eq(mtParsed.width, 3840, 'multi-track keeps video width (not audio 2)');
eq(Math.round(mtParsed.vuiFps), 60, 'multi-track keeps video SPS fps 60');
eq(vc.checkVideoCaps(caps, mtParsed).ok, false, 'multi-track 4K60 H.264 warned');

// moov-at-end (> 256 KB) scan & parse via videocaps helpers
const end4k60 = makeMp4(3840, 2160, makeSpsAdv(100, 1, 0, 1, 120), 60000, 1001, true);
const scan = vc.findMoovInBuffer(end4k60.subarray(0, 262144));
eq(scan.state, 'missing', 'moov-at-end reports missing in first 256 KB');
eq(scan.nextOffset, ftyp.length + 300008, 'moov-at-end nextOffset points right at moov');
const endHdr = vc.parseTopBoxHeader(end4k60, scan.nextOffset);
eq(endHdr.type, 'moov', 'top box header at nextOffset is moov');
const endParsed = vc.inspectMp4Boxes(end4k60.subarray(scan.nextOffset, scan.nextOffset + endHdr.size), scan.container, false);
eq(endParsed.width, 3840, 'moov-at-end parses width 3840');
eq(Math.round(endParsed.vuiFps), 60, 'moov-at-end parses 60 fps');
eq(vc.checkVideoCaps(caps, endParsed).ok, false, 'moov-at-end 4K60 warned');

// PHONE_PAGE_JS ES5 syntax check + chkVid behavior on all cases (incl. moov-at-end!)
const puOut = fileURLToPath(new URL('../node_modules/.cache-phoneupcmd-test.mjs', import.meta.url));
await build({
	entryPoints: [fileURLToPath(new URL('../src/lib/phoneupcmd.ts', import.meta.url))],
	bundle: true, format: 'esm', outfile: puOut, platform: 'node', logLevel: 'error'
});
const pu = await import(pathToFileURL(puOut).href);
const {transform} = await import('esbuild');
await transform(pu.PHONE_PAGE_JS, {target: 'es5', loader: 'js'});
console.log('ok   PHONE_PAGE_JS transforms cleanly as ES5');
eq(/[^\x00-\x7F]/.test(pu.PHONE_PAGE_JS), false, 'PHONE_PAGE_JS is ASCII only');

// Extract chkVid from PHONE_PAGE_JS and run against mock File.slice + FileReader
const runPhoneChk = (bytes, capsObj) => new Promise((resolve) => {
	const m = /function chkVid\(f,cb\)\{[\s\S]*?\}\$\("vf"\)/.exec(pu.PHONE_PAGE_JS);
	if (!m) throw new Error('chkVid not found in PHONE_PAGE_JS');
	const fnSrc = m[0].slice(0, -'$("vf")'.length);
	class MockFR {
		readAsArrayBuffer(blob) {
			queueMicrotask(() => { this.result = blob._bytes.buffer.slice(blob._bytes.byteOffset, blob._bytes.byteOffset + blob._bytes.byteLength); if (this.onload) this.onload(); });
		}
	}
	const makeFile = (u8) => ({
		size: u8.length,
		slice(a, b) { return {_bytes: u8.subarray(Math.max(0, a), Math.min(u8.length, b))}; }
	});
	const fn = new Function('caps', 'FileReader', fnSrc + '; return chkVid;')(capsObj, MockFR);
	fn(makeFile(bytes), resolve);
});

const phoneCaps = {...caps, summary: vc.capsSummary(caps)};
const pw = async (bytes, expectOk, label) => {
	const res = await runPhoneChk(bytes, phoneCaps);
	eq(res.length === 0, expectOk, 'phone ' + label + (res.length ? ' -> ' + res[0] : ''));
};
await pw(makeMp4(3840, 2160, makeSpsAdv(100, 1, 0, 1, 60), 30000, 1000, false), true, 'file 1/4 (4K30): OK');
await pw(makeMp4(3840, 2160, makeSpsAdv(100, 1, 0, 1, 48000), 24000, 1000, false), false, 'file 2 (24000 fps SPS): WARN');
await pw(makeMp4(3840, 2160, makeSpsAdv(100, 1, 0, 1, 120), 60000, 1001, false), false, 'file 3/5 (4K60 H.264): WARN');
await pw(makeMp4(1920, 1080, makeSpsAdv(100, 1, 0, 1, 60), 30000, 1000, false), true, 'file 6 (1080p30): OK');
await pw(makeMp4(1920, 1080, makeSpsAdv(110, 1, 2, 1, 60), 30000, 1000, false), false, '10-bit H.264: WARN');
await pw(makeMp4(1920, 1080, makeSpsAdv(122, 2, 0, 1, 60), 30000, 1000, false), false, '4:2:2 chroma: WARN');
await pw(makeMp4(1920, 1080, makeSpsAdv(244, 3, 0, 1, 60), 30000, 1000, false), false, '4:4:4 chroma: WARN');
await pw(end4k60, false, 'moov-at-end 4K60 (>256 KB): WARN');
await pw(makeMp4(1920, 1080, makeSpsAdv(100, 1, 0, 1, 60), 30000, 1000, true), true, 'moov-at-end 1080p30 (>256 KB): OK');

process.exit(fail ? 1 : 0);
