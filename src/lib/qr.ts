// p17 (2.2.1): a small QR code encoder for the phone-upload screen (no dependency). Byte mode, error correction M, versions 1-6
// (up to 106 bytes: enough for `http://192.168.xxx.xxx:ppppp/token`). Layout steps follow the QR standard (finder, timing, alignment,
// format bits, zig-zag data, 8 masks). Pure; scripts/test-phoneup.mjs checks the sizes and function patterns, NOT scanned by a phone yet.

/** Per version (1-6, ECC M): total code words, error-correction words per block, blocks (all blocks hold the same number of data words), alignment centre. */
const VERSIONS: {total: number; ec: number; blocks: number; align: number}[] = [
	{total: 26, ec: 10, blocks: 1, align: 0},
	{total: 44, ec: 16, blocks: 1, align: 18},
	{total: 70, ec: 26, blocks: 1, align: 22},
	{total: 100, ec: 18, blocks: 2, align: 26},
	{total: 134, ec: 24, blocks: 2, align: 30},
	{total: 172, ec: 16, blocks: 4, align: 34}
];

/** Most bytes one code can hold (version 6). */
export const QR_MAX_BYTES = 106;

function gfMul (x: number, y: number): number {
	let z = 0;
	for (let i = 7; i >= 0; i--) {
		z = (z << 1) ^ ((z >>> 7) * 0x11d);
		z ^= ((y >>> i) & 1) * x;
	}
	return z & 0xff;
}

function rsDivisor (degree: number): number[] {
	const result: number[] = [];
	for (let i = 0; i < degree; i++) result.push(0);
	result[degree - 1] = 1;
	let root = 1;
	for (let i = 0; i < degree; i++) {
		for (let j = 0; j < degree; j++) {
			result[j] = gfMul(result[j], root);
			if (j + 1 < degree) result[j] ^= result[j + 1];
		}
		root = gfMul(root, 2);
	}
	return result;
}

function rsRemainder (data: number[], divisor: number[]): number[] {
	const result: number[] = [];
	for (let i = 0; i < divisor.length; i++) result.push(0);
	data.forEach((b) => {
		const factor = b ^ (result.shift() as number);
		result.push(0);
		divisor.forEach((coef, i) => { result[i] ^= gfMul(coef, factor); });
	});
	return result;
}

/** The finished code words (data + error correction, interleaved) for the bytes. Null when they do not fit. */
function codewords (bytes: number[]): {version: number; words: number[]} | null {
	for (let v = 0; v < VERSIONS.length; v++) {
		const info = VERSIONS[v];
		const dataWords = info.total - info.ec * info.blocks;
		if (bytes.length > dataWords - 2) continue;       // 4 mode bits + 8 count bits = 1.5 words, round up to 2
		const bits: number[] = [];
		const put = (value: number, n: number) => { for (let i = n - 1; i >= 0; i--) bits.push((value >>> i) & 1); };
		put(4, 4);
		put(bytes.length, 8);
		bytes.forEach((b) => put(b, 8));
		const capacity = dataWords * 8;
		for (let i = 0; i < 4 && bits.length < capacity; i++) bits.push(0);
		while (bits.length % 8 !== 0) bits.push(0);
		const data: number[] = [];
		for (let i = 0; i < bits.length; i += 8) {
			let w = 0;
			for (let j = 0; j < 8; j++) w = (w << 1) | bits[i + j];
			data.push(w);
		}
		for (let pad = 0xec; data.length < dataWords; pad ^= 0xec ^ 0x11) data.push(pad);
		const per = dataWords / info.blocks;
		const divisor = rsDivisor(info.ec);
		const blocks: number[][] = [];
		const ecs: number[][] = [];
		for (let b = 0; b < info.blocks; b++) {
			const part = data.slice(b * per, (b + 1) * per);
			blocks.push(part);
			ecs.push(rsRemainder(part, divisor));
		}
		const words: number[] = [];
		for (let i = 0; i < per; i++) blocks.forEach((blk) => words.push(blk[i]));
		for (let i = 0; i < info.ec; i++) ecs.forEach((e) => words.push(e[i]));
		return {version: v + 1, words};
	}
	return null;
}

function utf8 (text: string): number[] {
	const out: number[] = [];
	const s = unescape(encodeURIComponent(text));
	for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
	return out;
}

/** The code as rows of dark (true) / light (false) modules, no quiet zone; null when the text is too long. */
export function makeQr (text: string): boolean[][] | null {
	const cw = codewords(utf8(text));
	if (!cw) return null;
	const info = VERSIONS[cw.version - 1];
	const size = cw.version * 4 + 17;
	const mods: boolean[][] = [];
	const fn: boolean[][] = [];
	for (let y = 0; y < size; y++) {
		const row: boolean[] = [];
		const frow: boolean[] = [];
		for (let x = 0; x < size; x++) { row.push(false); frow.push(false); }
		mods.push(row);
		fn.push(frow);
	}
	const set = (x: number, y: number, dark: boolean) => { if (x >= 0 && x < size && y >= 0 && y < size) { mods[y][x] = dark; fn[y][x] = true; } };
	for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
	[[3, 3], [size - 4, 3], [3, size - 4]].forEach((c) => {
		for (let dy = -4; dy <= 4; dy++) {
			for (let dx = -4; dx <= 4; dx++) {
				const dist = Math.max(Math.abs(dx), Math.abs(dy));
				set(c[0] + dx, c[1] + dy, dist !== 2 && dist !== 4);
			}
		}
	});
	if (info.align) {
		const pos = [6, info.align];
		pos.forEach((cy, i) => pos.forEach((cx, j) => {
			if ((i === 0 && j === 0) || (i === 0 && j === 1) || (i === 1 && j === 0)) return;      // the three corners have finder patterns
			for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
		}));
	}
	const formatBits = (mask: number): number => {
		const data = (0 << 3) | mask;                       // ECC M = 0
		let rem = data;
		for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
		return ((data << 10) | rem) ^ 0x5412;
	};
	const drawFormat = (mask: number) => {
		const bits = formatBits(mask);
		const bit = (i: number) => ((bits >>> i) & 1) !== 0;
		for (let i = 0; i <= 5; i++) set(8, i, bit(i));
		set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
		for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
		for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
		for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
		set(8, size - 8, true);
	};
	drawFormat(0);                                          // reserve the format area before the data is placed
	let n = 0;
	const total = cw.words.length * 8;
	for (let right = size - 1; right >= 1; right -= 2) {
		if (right === 6) right = 5;
		for (let vert = 0; vert < size; vert++) {
			for (let j = 0; j < 2; j++) {
				const x = right - j;
				const upward = ((right + 1) & 2) === 0;
				const y = upward ? size - 1 - vert : vert;
				if (!fn[y][x] && n < total) {
					mods[y][x] = ((cw.words[n >>> 3] >>> (7 - (n & 7))) & 1) !== 0;
					n++;
				}
			}
		}
	}
	const flip = (mask: number) => {
		for (let y = 0; y < size; y++) {
			for (let x = 0; x < size; x++) {
				let inv = false;
				switch (mask) {
					case 0: inv = (x + y) % 2 === 0; break;
					case 1: inv = y % 2 === 0; break;
					case 2: inv = x % 3 === 0; break;
					case 3: inv = (x + y) % 3 === 0; break;
					case 4: inv = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break;
					case 5: inv = ((x * y) % 2) + ((x * y) % 3) === 0; break;
					case 6: inv = (((x * y) % 2) + ((x * y) % 3)) % 2 === 0; break;
					default: inv = (((x + y) % 2) + ((x * y) % 3)) % 2 === 0; break;
				}
				if (!fn[y][x] && inv) mods[y][x] = !mods[y][x];
			}
		}
	};
	const penalty = (): number => {
		let score = 0;
		for (let pass = 0; pass < 2; pass++) {
			for (let a = 0; a < size; a++) {
				let run = 1;
				for (let b = 1; b < size; b++) {
					const cur = pass ? mods[b][a] : mods[a][b];
					const prev = pass ? mods[b - 1][a] : mods[a][b - 1];
					if (cur === prev) { run++; if (run === 5) score += 3; else if (run > 5) score++; } else run = 1;
				}
			}
		}
		let dark = 0;
		for (let y = 0; y < size; y++) {
			for (let x = 0; x < size; x++) {
				if (mods[y][x]) dark++;
				if (x + 1 < size && y + 1 < size && mods[y][x] === mods[y][x + 1] && mods[y][x] === mods[y + 1][x] && mods[y][x] === mods[y + 1][x + 1]) score += 3;
			}
		}
		score += Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
		return score;
	};
	let best = 0;
	let bestScore = 1e9;
	for (let m = 0; m < 8; m++) {
		flip(m);
		drawFormat(m);
		const p = penalty();
		if (p < bestScore) { bestScore = p; best = m; }
		flip(m);                                              // undo
	}
	flip(best);
	drawFormat(best);
	return mods;
}
