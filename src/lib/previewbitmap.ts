// p54o: pure helpers of the faster picker preview. The whole file is read (big pieces), its size is taken from the header bytes, and the web view shrinks it while decoding
// (`createImageBitmap` with a resize), so the TV never decodes the full 6000x4000 picture. UNVERIFIED on a TV; tested in scripts/test-previewbitmap.mjs.
// Only pictures whose orientation is plain (JPEG without an EXIF rotation, PNG) take this way: a rotated photo keeps the old image-element way, which turns it the right way.

export interface ImageInfo {
	width: number;
	height: number;
	/** EXIF orientation 1-8 (1 = upright or none) */
	orientation: number;
}

/** Size (and EXIF orientation) from the first bytes of a JPEG or PNG; null for anything else or a cut-short head. */
export function imageInfo (b: Uint8Array): ImageInfo | null {
	if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) {
		const w = ((b[16] << 24) | (b[17] << 16) | (b[18] << 8) | b[19]) >>> 0;
		const h = ((b[20] << 24) | (b[21] << 16) | (b[22] << 8) | b[23]) >>> 0;
		return w > 0 && h > 0 ? {width: w, height: h, orientation: 1} : null;
	}
	if (b.length < 4 || b[0] !== 0xFF || b[1] !== 0xD8) return null;
	let p = 2;
	let orientation = 1;
	while (p + 4 <= b.length) {
		if (b[p] !== 0xFF) return null;
		const marker = b[p + 1];
		if (marker === 0xFF) { p++; continue; }
		if (marker === 0xD9 || marker === 0xDA) return null;          // image data starts before a size was found
		const len = (b[p + 2] << 8) | b[p + 3];
		if (len < 2) return null;
		if (marker >= 0xC0 && marker <= 0xCF && marker !== 0xC4 && marker !== 0xC8 && marker !== 0xCC) {
			if (p + 9 > b.length) return null;
			const h = (b[p + 5] << 8) | b[p + 6];
			const w = (b[p + 7] << 8) | b[p + 8];
			return w > 0 && h > 0 ? {width: w, height: h, orientation} : null;
		}
		if (marker === 0xE1 && p + 10 <= b.length && b[p + 4] === 0x45 && b[p + 5] === 0x78 && b[p + 6] === 0x69 && b[p + 7] === 0x66 && b[p + 8] === 0 && b[p + 9] === 0) {
			orientation = exifOrientation(b, p + 10, Math.min(b.length, p + 2 + len)) || 1;
		}
		p += 2 + len;
	}
	return null;
}

/** EXIF orientation (tag 0x0112 of IFD0) of the TIFF block that starts at `base`; 0 when there is none. */
function exifOrientation (b: Uint8Array, base: number, end: number): number {
	if (base + 8 > end) return 0;
	const little = b[base] === 0x49 && b[base + 1] === 0x49;
	if (!little && !(b[base] === 0x4D && b[base + 1] === 0x4D)) return 0;
	const u16 = (o: number): number => (o + 2 > end ? -1 : little ? b[o] | (b[o + 1] << 8) : (b[o] << 8) | b[o + 1]);
	const u32 = (o: number): number => (o + 4 > end ? -1 : little ? (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0 : ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0);
	if (u16(base + 2) !== 42) return 0;
	const ifd0 = u32(base + 4);
	if (ifd0 < 8 || base + ifd0 + 2 > end) return 0;
	const n = u16(base + ifd0);
	if (n < 0 || n > 512) return 0;
	for (let i = 0; i < n; i++) {
		const e = base + ifd0 + 2 + i * 12;
		if (u16(e) === 0x0112) { const v = u16(e + 8); return v >= 1 && v <= 8 ? v : 0; }
	}
	return 0;
}

/** The size the web view should shrink to so that the picture COVERS a W x H box (as the preview draws it); no enlarging: a small picture keeps its own size (`resize` false). */
export function coverSize (iw: number, ih: number, W = 960, H = 540): {width: number; height: number; resize: boolean} {
	const s = Math.max(W / iw, H / ih);
	if (!(s < 1)) return {width: iw, height: ih, resize: false};
	return {width: Math.max(1, Math.round(iw * s)), height: Math.max(1, Math.round(ih * s)), resize: true};
}

/** Pieces of 384 KB read 4 at once measured fastest on the reference TV (Test 136, 2026-12-05: 1215 ms for 3.7 MB against 1505 ms with 96 KB pieces). */
export const BIG_CHUNK_BYTES = 393216;
export const BIG_PARALLEL = 4;
