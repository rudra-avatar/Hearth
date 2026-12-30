// P2c (ARCHIVE "2.3.2 video-research"): 3-layer TV video capability detection + MP4/MOV header & H.264 SPS VUI parser.
// Cached once per modelName|firmwareVersion|sdkVersion in localStorage['hearth-videocaps-v1'].
// Read ONLY when the video picker or Phone Upload (video/saver) opens: zero start-up cost.

import {exec, shellQuote} from './apps';
import {isWebOS, lunaCall} from './luna';

export const VIDEO_CAPS_KEY = 'hearth-videocaps-v1';
export const TV_CODEC_JSON = '/etc/umediaserver/device_codec_capability_config.json';

export interface CodecCap {
	maxW: number;
	maxH: number;
	maxFps: number;
	maxMbps: number;
	allow10bit: boolean;
}

export interface VideoCaps {
	cacheKey: string;
	modelName: string;
	firmwareVersion: string;
	sdkVersion: string;
	source: 'tv-json' | 'webos-spec';
	codecs: {
		h264?: CodecCap;
		hevc?: CodecCap;
		vp9?: CodecCap;
		vp8?: CodecCap;
		av1?: CodecCap;
	};
}

export interface SystemInfoLite {
	modelName?: string;
	firmwareVersion?: string;
	sdkVersion?: string;
	UHD?: boolean | string;
}

export interface ParsedVideoInfo {
	container: 'mp4' | 'mov' | 'mkv' | 'webm' | 'unknown';
	codec: 'h264' | 'hevc' | 'vp9' | 'vp8' | 'av1' | 'prores' | 'unknown';
	width: number;
	height: number;
	fps: number;
	/** FPS declared by H.264 SPS VUI timing (catches broken 24000 fps headers like file 2). */
	vuiFps?: number;
	numUnits?: number;
	timeScale?: number;
	bitDepth: number;
	chroma: '4:2:0' | '4:2:2' | '4:4:4' | 'unknown';
	profileIdc?: number;
	levelIdc?: number;
}

export interface CapsCheck {
	ok: boolean;
	warnings: string[];
}

export function capsCacheKey (info: SystemInfoLite): string {
	return `${info.modelName || 'unknown'}|${info.firmwareVersion || '0'}|${info.sdkVersion || '0'}`;
}

function majorWebOS (sdk: string): number {
	const m = /^(\d+)/.exec(String(sdk || '').trim());
	return m ? parseInt(m[1], 10) : 0;
}

/** Layer 2: conservative webOS 3-26 fallback caps from LG developer docs (used when TV JSON is absent or unrooted). */
export function specCapsForSystemInfo (info: SystemInfoLite): VideoCaps {
	const maj = majorWebOS(info.sdkVersion || '');
	const uhd = info.UHD === true || info.UHD === 'true' || info.UHD === 'Y';
	const h264: CodecCap = uhd
		? {maxW: 3840, maxH: 2160, maxFps: 30, maxMbps: 50, allow10bit: false}
		: {maxW: 1920, maxH: 1080, maxFps: 60, maxMbps: 40, allow10bit: false};
	const hevc: CodecCap = uhd
		? {maxW: 3840, maxH: 2160, maxFps: 60, maxMbps: 60, allow10bit: true}
		: {maxW: 1920, maxH: 1080, maxFps: 60, maxMbps: 40, allow10bit: true};
	const codecs: VideoCaps['codecs'] = {h264, hevc, vp8: {maxW: 1920, maxH: 1080, maxFps: 30, maxMbps: 25, allow10bit: false}};
	if (maj >= 5 || (maj >= 4 && uhd)) codecs.vp9 = {maxW: 3840, maxH: 2160, maxFps: 60, maxMbps: 50, allow10bit: true};
	if (maj >= 5) codecs.av1 = {maxW: 3840, maxH: 2160, maxFps: 60, maxMbps: 50, allow10bit: true};
	return {
		cacheKey: capsCacheKey(info),
		modelName: info.modelName || 'unknown',
		firmwareVersion: info.firmwareVersion || '0',
		sdkVersion: info.sdkVersion || '0',
		source: 'webos-spec',
		codecs
	};
}

/** Layer 1: parse LG's `/etc/umediaserver/device_codec_capability_config.json` when available on rooted TVs. */
export function parseTvCodecJson (text: string, info: SystemInfoLite): VideoCaps | null {
	let raw: any;
	try { raw = JSON.parse(text); } catch { return null; }
	const list: any[] = [];
	const walk = (o: any) => {
		if (!o || typeof o !== 'object') return;
		if (Array.isArray(o)) { o.forEach(walk); return; }
		if (typeof o.codec === 'string' || typeof o.type === 'string' || typeof o.name === 'string') list.push(o);
		Object.keys(o).forEach((k) => { if (k !== 'codec' && k !== 'type' && k !== 'name') walk(o[k]); });
	};
	walk(raw);
	const codecs: VideoCaps['codecs'] = {};
	const take = (key: keyof VideoCaps['codecs'], entry: any, allow10: boolean) => {
		const maxW = Number(entry.maxWidth || entry.width || 0) || (allow10 ? 3840 : 1920);
		const maxH = Number(entry.maxHeight || entry.height || 0) || (allow10 ? 2160 : 1080);
		const maxFps = Number(entry.maxFrameRate || entry.frameRate || entry.fps || 0) || 30;
		const mbpsRaw = Number(entry.maxBitRate || entry.bitRate || 0);
		const maxMbps = mbpsRaw > 1000 ? Math.round(mbpsRaw / 1e6) : (mbpsRaw || 50);
		const prev = codecs[key];
		if (!prev || maxW * maxH >= prev.maxW * prev.maxH) codecs[key] = {maxW, maxH, maxFps, maxMbps, allow10bit: allow10};
	};
	list.forEach((e) => {
		const n = String(e.codec || e.type || e.name || '').toLowerCase();
		if (/h\.?264|avc/.test(n)) take('h264', e, false);
		else if (/h\.?265|hevc/.test(n)) take('hevc', e, true);
		else if (/vp9/.test(n)) take('vp9', e, true);
		else if (/vp8/.test(n)) take('vp8', e, false);
		else if (/av1|av01/.test(n)) take('av1', e, true);
	});
	if (!Object.keys(codecs).length) return null;
	const base = specCapsForSystemInfo(info);
	return {...base, source: 'tv-json', codecs: {...base.codecs, ...codecs}};
}

/** Layer 3: empirical webOS compatibility check against parsed video metadata. */
export function checkVideoCaps (caps: VideoCaps, v: ParsedVideoInfo): CapsCheck {
	const warnings: string[] = [];
	if (v.codec === 'prores') {
		warnings.push('ProRes video is not supported on LG webOS TVs.');
		return {ok: false, warnings};
	}
	if (v.chroma === '4:2:2' || v.chroma === '4:4:4') {
		warnings.push(`${v.chroma} chroma is not supported by the TV hardware decoder (use 4:2:0).`);
	}
	if (v.codec === 'h264' && v.bitDepth > 8) {
		warnings.push('10-bit H.264 is not supported on LG TVs (use 8-bit H.264 or HEVC).');
	}
	if (v.vuiFps && v.vuiFps > 240) {
		warnings.push(`Broken H.264 header timing (${Math.round(v.vuiFps)} fps in SPS VUI); LG decoder crashes with hardware error.`);
	}
	if (v.codec !== 'unknown') {
		const cap = caps.codecs[v.codec];
		if (!cap) {
			warnings.push(`${v.codec.toUpperCase()} is not supported on this TV (webOS ${caps.sdkVersion || '?'}).`);
		} else {
			if (v.width > cap.maxW || v.height > cap.maxH) {
				warnings.push(`${v.width}x${v.height} exceeds this TV's ${v.codec.toUpperCase()} limit (${cap.maxW}x${cap.maxH}).`);
			}
			const effFps = v.vuiFps && v.vuiFps <= 240 ? v.vuiFps : v.fps;
			if (effFps > cap.maxFps + 0.5 && (v.width > 1920 || v.height > 1080 || v.codec !== 'h264')) {
				warnings.push(`${Math.round(effFps * 100) / 100} fps ${v.codec.toUpperCase()} exceeds this TV's limit (${cap.maxFps} fps at ${v.width}x${v.height}).`);
			}
		}
	}
	return {ok: warnings.length === 0, warnings};
}

export function capsSummary (caps: VideoCaps): string {
	const fmt = (name: string, c?: CodecCap) => (c ? `${name} ${c.maxH >= 2160 ? '4K' : '1080p'}${c.maxFps}` : '');
	return [fmt('H.264', caps.codecs.h264), fmt('HEVC', caps.codecs.hevc), fmt('VP9', caps.codecs.vp9), fmt('AV1', caps.codecs.av1)].filter(Boolean).join(', ');
}

// ---------- Pure MP4/MOV box + H.264 SPS VUI parser ----------

function u16 (b: Uint8Array, o: number): number { return (b[o] << 8) | b[o + 1]; }
function u32 (b: Uint8Array, o: number): number { return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0; }
function u64 (b: Uint8Array, o: number): number { return u32(b, o) * 4294967296 + u32(b, o + 4); }
function ascii4 (b: Uint8Array, o: number): string { return String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]); }

export interface TopBoxHeader {
	type: string;
	size: number;
	hdr: number;
}

/** Parses one ISO BMFF top-level box header (8 bytes, or 16 bytes for 64-bit extended size). */
export function parseTopBoxHeader (b: Uint8Array, offset: number = 0): TopBoxHeader | null {
	if (offset + 8 > b.length) return null;
	let sz = u32(b, offset);
	const type = ascii4(b, offset + 4);
	let hdr = 8;
	if (sz === 1) {
		if (offset + 16 > b.length) return null;
		sz = u64(b, offset + 8);
		hdr = 16;
	}
	return {type, size: sz, hdr};
}

export interface MoovScan {
	state: 'found' | 'partial' | 'missing' | 'not-iso';
	container: 'mp4' | 'mov' | 'mkv' | 'unknown';
	offset: number;
	size: number;
	nextOffset: number;
}

/** Scans a prefix buffer (e.g. first 256 KB) for a complete or partial top-level `moov` box, or the next box offset past `mdat`. */
export function findMoovInBuffer (b: Uint8Array): MoovScan {
	if (b.length >= 4 && b[0] === 0x1A && b[1] === 0x45 && b[2] === 0xDF && b[3] === 0xA3) {
		return {state: 'not-iso', container: 'mkv', offset: 0, size: 0, nextOffset: 0};
	}
	if (b.length < 12 || ascii4(b, 4) !== 'ftyp') {
		return {state: 'not-iso', container: 'unknown', offset: 0, size: 0, nextOffset: 0};
	}
	const container: 'mp4' | 'mov' = ascii4(b, 8) === 'qt  ' ? 'mov' : 'mp4';
	let p = 0;
	while (p + 8 <= b.length) {
		const h = parseTopBoxHeader(b, p);
		if (!h) return {state: 'missing', container, offset: 0, size: 0, nextOffset: p};
		if (h.type === 'moov') {
			if (h.size > 0 && p + h.size <= b.length) {
				return {state: 'found', container, offset: p, size: h.size, nextOffset: p + h.size};
			}
			return {state: 'partial', container, offset: p, size: h.size, nextOffset: p};
		}
		if (h.size === 0 || h.size < h.hdr) {
			return {state: 'not-iso', container, offset: 0, size: 0, nextOffset: 0};
		}
		if (p + h.size > b.length) {
			return {state: 'missing', container, offset: 0, size: 0, nextOffset: p + h.size};
		}
		p += h.size;
	}
	return {state: 'missing', container, offset: 0, size: 0, nextOffset: p};
}

class BitReader {
	private pos = 0;
	constructor (private buf: Uint8Array) {}
	read (n: number): number {
		let v = 0;
		for (let i = 0; i < n; i++) {
			if (this.pos >= this.buf.length * 8) return v;
			const byte = this.buf[this.pos >> 3];
			v = (v << 1) | ((byte >> (7 - (this.pos & 7))) & 1);
			this.pos++;
		}
		return v;
	}
	ue (): number {
		let z = 0;
		while (this.pos < this.buf.length * 8 && this.read(1) === 0) z++;
		if (z === 0) return 0;
		return ((1 << z) - 1) + this.read(z);
	}
	se (): number {
		const v = this.ue();
		return (v & 1) ? ((v + 1) >> 1) : -(v >> 1);
	}
	skipScaling (size: number): void {
		let last = 8; let next = 8;
		for (let j = 0; j < size; j++) {
			if (next !== 0) next = (last + this.se() + 256) % 256;
			last = next === 0 ? last : next;
		}
	}
}

function unescapeRbsp (nal: Uint8Array): Uint8Array {
	const out: number[] = [];
	for (let i = 0; i < nal.length; i++) {
		if (i >= 2 && nal[i] === 0x03 && nal[i - 1] === 0x00 && nal[i - 2] === 0x00) continue;
		out.push(nal[i]);
	}
	return new Uint8Array(out);
}

/** Parses H.264 SPS NAL payload (without start code) for profile, chroma, bit depth, and VUI fps. */
export function parseH264Sps (nal: Uint8Array): {profileIdc: number; levelIdc: number; chroma: '4:2:0' | '4:2:2' | '4:4:4'; bitDepth: number; numUnits?: number; timeScale?: number; vuiFps?: number} | null {
	if (nal.length < 5) return null;
	const rbsp = unescapeRbsp(nal.slice(1)); // skip NAL header byte
	if (rbsp.length < 3) return null;
	const profileIdc = rbsp[0];
	const levelIdc = rbsp[2];
	const br = new BitReader(rbsp.slice(3));
	br.ue(); // seq_parameter_set_id
	let chromaIdc = 1;
	let bitDepth = 8;
	const highProfiles = [100, 110, 122, 244, 44, 83, 86, 118, 128, 138, 139, 134, 135];
	if (highProfiles.indexOf(profileIdc) !== -1) {
		chromaIdc = br.ue();
		if (chromaIdc === 3) br.read(1);
		bitDepth = 8 + br.ue();
		br.ue(); // bit_depth_chroma_minus8
		br.read(1); // qpprime_y_zero_transform_bypass_flag
		if (br.read(1)) {
			const n = chromaIdc !== 3 ? 8 : 12;
			for (let i = 0; i < n; i++) if (br.read(1)) br.skipScaling(i < 6 ? 16 : 64);
		}
	}
	br.ue(); // log2_max_frame_num_minus4
	const poc = br.ue();
	if (poc === 0) br.ue();
	else if (poc === 1) {
		br.read(1); br.se(); br.se();
		const n = br.ue();
		for (let i = 0; i < n; i++) br.se();
	}
	br.ue(); // max_num_ref_frames
	br.read(1); // gaps_in_frame_num_value_allowed_flag
	br.ue(); // pic_width_in_mbs_minus1
	br.ue(); // pic_height_in_map_units_minus1
	if (!br.read(1)) br.read(1); // frame_mbs_only_flag + mb_adaptive
	br.read(1); // direct_8x8_inference_flag
	if (br.read(1)) { br.ue(); br.ue(); br.ue(); br.ue(); } // cropping
	let numUnits: number | undefined;
	let timeScale: number | undefined;
	let vuiFps: number | undefined;
	if (br.read(1)) { // vui_parameters_present_flag
		if (br.read(1)) { const ar = br.read(8); if (ar === 255) br.read(32); } // aspect_ratio
		if (br.read(1)) br.read(1); // overscan
		if (br.read(1)) { br.read(4); if (br.read(1)) br.read(24); } // video_signal_type
		if (br.read(1)) { br.ue(); br.ue(); } // chroma_loc
		if (br.read(1)) { // timing_info_present_flag
			numUnits = br.read(32) >>> 0;
			timeScale = br.read(32) >>> 0;
			if (numUnits > 0 && timeScale > 0) vuiFps = timeScale / (2 * numUnits);
		}
	}
	const chroma: '4:2:0' | '4:2:2' | '4:4:4' = chromaIdc === 2 ? '4:2:2' : chromaIdc === 3 ? '4:4:4' : '4:2:0';
	return {profileIdc, levelIdc, chroma, bitDepth, numUnits, timeScale, vuiFps};
}

/** Parses ISO BMFF boxes from either a full file prefix (starting with `ftyp`) or a standalone `moov` buffer. */
export function inspectMp4Boxes (b: Uint8Array, containerHint: 'mp4' | 'mov' | 'unknown' = 'unknown', requireFtyp: boolean = false): ParsedVideoInfo {
	const info: ParsedVideoInfo = {container: containerHint, codec: 'unknown', width: 0, height: 0, fps: 0, bitDepth: 8, chroma: 'unknown'};
	if (b.length >= 4 && b[0] === 0x1A && b[1] === 0x45 && b[2] === 0xDF && b[3] === 0xA3) {
		info.container = 'mkv';
		return info;
	}
	if (requireFtyp) {
		if (b.length < 12 || ascii4(b, 4) !== 'ftyp') return info;
		info.container = ascii4(b, 8) === 'qt  ' ? 'mov' : 'mp4';
	} else if (b.length >= 12 && ascii4(b, 4) === 'ftyp') {
		info.container = ascii4(b, 8) === 'qt  ' ? 'mov' : 'mp4';
	}

	interface TrakInfo {
		scale: number;
		fps: number;
		codec: ParsedVideoInfo['codec'];
		width: number;
		height: number;
		bitDepth: number;
		chroma: ParsedVideoInfo['chroma'];
		profileIdc?: number;
		levelIdc?: number;
		numUnits?: number;
		timeScale?: number;
		vuiFps?: number;
	}
	let trak: TrakInfo | null = null;
	let chosen: TrakInfo | null = null;

	const walk = (start: number, end: number) => {
		let p = start;
		while (p + 8 <= end) {
			let sz = u32(b, p);
			const type = ascii4(b, p + 4);
			let hdr = 8;
			if (sz === 1) {
				if (p + 16 > end) break;
				sz = u64(b, p + 8);
				hdr = 16;
			}
			if (sz === 0) sz = end - p;
			if (sz < hdr) break;
			const rawEnd = p + sz;
			if (rawEnd > end && type !== 'moov') break;
			const body = p + hdr;
			const boxEnd = rawEnd > end ? end : rawEnd;
			if (type === 'moov') {
				walk(body, boxEnd);
			} else if (type === 'trak') {
				const prev = trak;
				trak = {scale: 0, fps: 0, codec: 'unknown', width: 0, height: 0, bitDepth: 8, chroma: 'unknown'};
				walk(body, boxEnd);
				if (trak.codec !== 'unknown' && (!chosen || chosen.codec === 'unknown' || (trak.width * trak.height > chosen.width * chosen.height))) {
					chosen = trak;
				}
				trak = prev;
			} else if (type === 'mdia' || type === 'minf' || type === 'stbl') {
				walk(body, boxEnd);
			} else if (type === 'mdhd' && trak) {
				const ver = b[body];
				if (ver === 1 && body + 24 <= boxEnd) trak.scale = u32(b, body + 20);
				else if (ver === 0 && body + 16 <= boxEnd) trak.scale = u32(b, body + 12);
			} else if (type === 'stts' && trak && body + 16 <= boxEnd && trak.fps === 0 && trak.scale > 0) {
				const cnt = u32(b, body + 4);
				if (cnt > 0) {
					const delta = u32(b, body + 12);
					if (delta > 0) trak.fps = trak.scale / delta;
				}
			} else if (type === 'stsd' && trak && body + 16 <= boxEnd) {
				const eStart = body + 8;
				if (eStart + 8 <= boxEnd) {
					const fmt = ascii4(b, eStart + 4);
					let cod: ParsedVideoInfo['codec'] = 'unknown';
					if (fmt === 'avc1' || fmt === 'avc3') cod = 'h264';
					else if (fmt === 'hvc1' || fmt === 'hev1') cod = 'hevc';
					else if (fmt === 'vp09') cod = 'vp9';
					else if (fmt === 'av01') cod = 'av1';
					else if (/^ap(ch|cn|cs|co|4h)$/.test(fmt)) cod = 'prores';
					if (cod !== 'unknown') {
						trak.codec = cod;
						if (eStart + 36 <= boxEnd) {
							const w = u16(b, eStart + 32);
							const h = u16(b, eStart + 34);
							if (w > 0 && h > 0) { trak.width = w; trak.height = h; }
						}
						if (cod === 'h264' && eStart + 86 < boxEnd) walk(eStart + 86, boxEnd);
					}
				}
			} else if (type === 'avcC' && trak && body + 7 < boxEnd) {
				const numSps = b[body + 5] & 0x1F;
				let sp = body + 6;
				if (numSps > 0 && sp + 2 <= boxEnd) {
					const slen = u16(b, sp);
					sp += 2;
					if (sp + slen <= boxEnd) {
						const sps = parseH264Sps(b.slice(sp, sp + slen));
						if (sps) {
							trak.profileIdc = sps.profileIdc;
							trak.levelIdc = sps.levelIdc;
							trak.chroma = sps.chroma;
							trak.bitDepth = sps.bitDepth;
							trak.numUnits = sps.numUnits;
							trak.timeScale = sps.timeScale;
							trak.vuiFps = sps.vuiFps;
						}
					}
				}
			}
			p = boxEnd;
		}
	};
	walk(0, b.length);
	const picked = chosen as TrakInfo | null;
	if (picked) {
		info.codec = picked.codec;
		info.width = picked.width;
		info.height = picked.height;
		info.fps = picked.fps;
		info.bitDepth = picked.bitDepth;
		info.chroma = picked.chroma;
		info.profileIdc = picked.profileIdc;
		info.levelIdc = picked.levelIdc;
		info.numUnits = picked.numUnits;
		info.timeScale = picked.timeScale;
		info.vuiFps = picked.vuiFps;
	}
	return info;
}

/** Walks ISO BMFF boxes in a header slice (e.g. first 256 KB of an MP4/MOV file) to inspect codec/res/fps/SPS VUI. */
export function inspectMp4Header (b: Uint8Array): ParsedVideoInfo {
	return inspectMp4Boxes(b, 'unknown', true);
}

// ---------- Cached TV read (called ONLY when video picker / phone upload opens) ----------

function readCachedCaps (key: string): VideoCaps | null {
	try {
		const raw = localStorage.getItem(VIDEO_CAPS_KEY);
		if (!raw) return null;
		const c = JSON.parse(raw) as VideoCaps;
		return c && c.cacheKey === key ? c : null;
	} catch { return null; }
}

function saveCachedCaps (caps: VideoCaps): void {
	try { localStorage.setItem(VIDEO_CAPS_KEY, JSON.stringify(caps)); } catch { /* ignore */ }
}

export function loadVideoCaps (): Promise<VideoCaps> {
	const fallback: SystemInfoLite = {modelName: 'unknown', firmwareVersion: '0', sdkVersion: '0', UHD: false};
	if (!isWebOS()) return Promise.resolve(specCapsForSystemInfo(fallback));
	return lunaCall('luna://com.webos.service.tv.systemproperty/getSystemInfo', {keys: ['modelName', 'firmwareVersion', 'sdkVersion', 'UHD']})
		.catch(() => fallback)
		.then((res: any) => {
			const info: SystemInfoLite = {
				modelName: res && res.modelName,
				firmwareVersion: res && res.firmwareVersion,
				sdkVersion: res && res.sdkVersion,
				UHD: res && res.UHD
			};
			const key = capsCacheKey(info);
			const cached = readCachedCaps(key);
			if (cached) return cached;
			return exec(`cat '${TV_CODEC_JSON}' 2>/dev/null || true`, 5000).then(
				(txt) => {
					const caps = parseTvCodecJson(txt, info) || specCapsForSystemInfo(info);
					saveCachedCaps(caps);
					return caps;
				},
				() => {
					const caps = specCapsForSystemInfo(info);
					saveCachedCaps(caps);
					return caps;
				}
			);
		});
}

function decodeBase64 (raw: string): Uint8Array | null {
	const clean = raw.trim();
	if (!clean || !/^[A-Za-z0-9+\/=]+$/.test(clean)) return null;
	try {
		const bin = atob(clean);
		const bytes = new Uint8Array(bin.length);
		for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
		return bytes;
	} catch { return null; }
}

const TV_HEAD_MAX = 262144;
const TV_MOOV_MAX = 262144;
const TV_DD_BLK = 4096;
const TV_BOX_HOPS = 32;

function readTvRange (path: string, offset: number, length: number): Promise<Uint8Array | null> {
	if (offset < 0 || length <= 0) return Promise.resolve(null);
	const blk = Math.floor(offset / TV_DD_BLK);
	const rem = offset - blk * TV_DD_BLK;
	const cnt = Math.ceil((rem + length) / TV_DD_BLK);
	const cmd = `dd if=${shellQuote(path)} bs=${TV_DD_BLK} skip=${blk} count=${cnt} 2>/dev/null | base64 | tr -d '\\n'`;
	return exec(cmd, 8000).then((b64) => {
		const bytes = decodeBase64(b64);
		if (!bytes || bytes.length <= rem) return null;
		const end = Math.min(bytes.length, rem + length);
		return bytes.subarray(rem, end);
	}, () => null);
}

function findTvMoov (path: string, off: number, hops: number): Promise<{offset: number; size: number} | null> {
	if (hops <= 0 || off < 0) return Promise.resolve(null);
	return readTvRange(path, off, 16).then((hdr) => {
		if (!hdr || hdr.length < 8) return null;
		const box = parseTopBoxHeader(hdr, 0);
		if (!box) return null;
		if (box.type === 'moov') return {offset: off, size: box.size};
		if (box.size === 0 || box.size < box.hdr) return null;
		return findTvMoov(path, off + box.size, hops - 1);
	});
}

/** Reads the first 256 KB of a video file on the TV; if `moov` is past 256 KB (e.g. at the end), walks top-level boxes and reads `moov` with `dd` at that offset. Never throws. */
export function checkTvVideoFile (path: string, caps: VideoCaps): Promise<CapsCheck> {
	if (!isWebOS()) return Promise.resolve({ok: true, warnings: []});
	const cmd = `dd if=${shellQuote(path)} bs=${TV_HEAD_MAX} count=1 2>/dev/null | base64 | tr -d '\\n'`;
	return exec(cmd, 8000).then((b64) => {
		const bytes = decodeBase64(b64);
		if (!bytes) return {ok: true, warnings: []};
		const scan = findMoovInBuffer(bytes);
		if (scan.state === 'found' || scan.state === 'not-iso') {
			return checkVideoCaps(caps, inspectMp4Header(bytes));
		}
		const loc = scan.state === 'partial'
			? Promise.resolve({offset: scan.offset, size: scan.size})
			: findTvMoov(path, scan.nextOffset, TV_BOX_HOPS);
		return loc.then((moov) => {
			if (!moov) return {ok: true, warnings: []};
			const want = moov.size > 0 ? Math.min(moov.size, TV_MOOV_MAX) : TV_MOOV_MAX;
			return readTvRange(path, moov.offset, want).then((mb) => {
				if (!mb) return {ok: true, warnings: []};
				return checkVideoCaps(caps, inspectMp4Boxes(mb, scan.container === 'mov' ? 'mov' : 'mp4', false));
			});
		});
	}, () => ({ok: true, warnings: []}));
}
