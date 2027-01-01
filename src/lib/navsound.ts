// Navigation sounds (#89): global UI sounds across Hearth using AOSP Android TV effects (Apache-2.0):
//   - move: Effect_Tick_48k.ogg (platform/frameworks/base/data/sounds/effects/ogg/Effect_Tick_48k.ogg)
//   - open: KeypressReturn.ogg  (platform/frameworks/base/data/sounds/effects/ogg/KeypressReturn.ogg)
// Off = nothing is created, decoded, or listened to. AudioContext and decoded buffers are created lazily
// on the first sound, never at start-up. Chromium 38 safe (callback decodeAudioData, webkitAudioContext,
// no fetch, no optional chaining).

export type NavSoundKind = 'move' | 'open';

export const NAV_SOUND_LEVELS = ['low', 'medium', 'high'] as const;
export type NavSoundLevel = typeof NAV_SOUND_LEVELS[number];
// Low = the only level up to 2.3.5. High keeps both samples below clipping (peaks -15 dB move, -8 dB open).
const LEVEL_GAIN: Record<NavSoundLevel, number> = {low: 1, medium: 1.6, high: 2.5};
let levelGain = LEVEL_GAIN.low;

interface AudioWin {
	AudioContext?: new () => AudioContext;
	webkitAudioContext?: new () => AudioContext;
}

const TICK_OGG_B64 =
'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' +
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAQ4AAAEGAhFBqyIgCIEwAwOA40' +
'DZoGzwM4lgXPg+dBFAGOZcHz4HkQRQAAAAAAAAAAAAA0z4OqQlXhqgDN82CqUFWoLgAAAAAAAAAAAACW50FVoapwXYDleTBVmCpU' +
'FQAAAAAAAAAAAABPFKG6UF24KsAzRbgqXBWqCwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAYcAAACDChDBQasiIAiBMAcDiKZQEA' +
'gOM4lgUAAI7jWBYAAFiWJYoAAGBZmigCAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
'AAAAAAAAAAAAAAAAAAgAABhwAAAIMKEMFBqyEgCIAgAwKIplAcuyLGBZlgU0zbIAlgbQPIDnAUQRAAgAAChwAAAIsEFTYnGAQkNW' +
'AgBRAAAGRbEsTRNFmqZpmiaKNE3TNE0UeZ6meZ5pQtM8zzQhip5nmhBFzzNNmKYoqioQRVUVAABQ4AAAEGCDpsTiAIWGrAQAQgIA' +
'DI5iWZ4niqIoiqapqjRN0zxPFEXRNFXVVWmapnmeKIqiaaqq6vI8TRNF0xRF01RV14WmiaJpmqJpqqrrwvNE0TRNU1VV1XXheaJo' +
'mqapqq7ruhBFUTRN01RV13VdIIqmaZqq6rqyDETRNFVVVV1XloEomqaqqqrryjIwTdNUVdeVXVkGmKaquq4syzJAVV3XdWVZtgGq' +
'6rquK8uyDXBd15VlWbZtAK4ry7Js2wIAAA4cAAACjKCTjCqLsNGECw9AoSErAoAoAADAGKYUU8owJiGkEBrGJIQSQiYllZRKqiCk' +
'UlIpFYRUUiolo5JSailVEFIpKZUKQiqllVQAANiBAwDYgYVQaMhKACAPAIAgRinGGGMMMqYUY845B5VSijHnnJOMMcaYc85JKRlj' +
'zDnnpJSMOeecc1JK5pxzzjkppXPOOeeclFJK55xzTkopJYTOOSellNI555wTAABU4AAAEGCjyOYEI0GFhqwEAFIBAAyOY1mapmme' +
'J4qWJGma53meKJqmZkma5nmeJ4qmyfM8TxRF0TRVled5niiKommqKtcVRdM0TVVVVbIsiqZpmqrqujBN01RV13VlmKZpqqrrui5s' +
'21RV1XVlGbatmqoqu7IMXFd1Zde2geu6ruzatgAA8AQHAKACG1ZHOCkaCyw0ZCUAkAEAQBiDjEIIIYUQQgohhJRSCAkAABhwAAAI' +
'MKEMFBqyEgBIBQAAkLHWWmuttdZARymllFJKqXCMUkoppZRSSimllFJKKaWUSkoppZRSSimllFJKKaWUUkoppZRSSimllFJKKaWU' +
'UkoppZRSSimllFJKKaWUUkoppZRSSimllFJKKaWUUkoppZRSSimllFJKBQAuVTgA6D7YsDrCSdFYYKEhKwGAVAAAwBilmHJOQikV' +
'Qow5JiGlFiuEGHNOSkoxFs85B6GU1losnnMOQimtxVhU6pyUlFqKragUMikppdZiEMKUlFprpbUghCqpxJZaa0EIXVNqKZbYghC2' +
'tpJSjDEG4YOPsZVYagw++CBbKzHVWgAAZoMDAESCDasjnBSNBRYashIACAkAIIxRijHGGHPOOeckY4wx5pxzEEIIoWSMMeeccw5C' +
'CCGUzjnnnHMQQgghhFJKx5xzDkIIIYRQUuqccxBCCKGEEEoqnXMOQgghhFJKSaVzEEIIoYRQQkklpdQ5CCGEEEIpKaWUQgghhBJC' +
'KCWllFIIIYQQQiihpJRSCiGEUkIIpZSUUkophRBKCKWUklJJKaUSSgkhhFJSSSmlFEIIJZRSSioppZRKCaGEUkoppaSUUkohlFBC' +
'KQUAABw4AAAEGEEnGVUWYaMJFx6AQkNWAgBkAACUslJKKK1VQCKlGKTaQkeZgxRziSxzDFrNpWIOKQathsoxpRi0FjIImVJMSgkl' +
'dUwpJy3FmErnnKSYc42lcxAAAABBAICAkAAAAwQFMwDA4ADhcxB0AgRHGwCAIERmiETDQnB4UAkQEVMBQGKCQi4AVFhcpF1cQJcB' +
'LujirgMhBCEIQSwOoIAEHJxwwxNveMINTtApKnUgAAAAAAALAPAAAJBcABER0cxhZGhscHR4fICEiIyQCAAAAAAAFgB8AAAkJUBE' +
'RDRzGBkaGxwdHh8gISIjJAEAgAACAAAAACCAAAQEBAAAAAAAAgAAAAQET2dnUwAEoBEAAAAAAAAAAAAAAgAAALdZQ4EHLSzu4dzf' +
'pSRbjzJyydajjNzWCigrkCtvIODzONFxnE4bLzTep+NOtmrY+l8f8akatv7XAVTl11SFX5VfUxXe1m6TVSAjgPmlMZUO08kYzTi8' +
'9Lyqzb/FzdvvtfKbN6vvmkfdkndm3nfnN3hCzZhHvZB35tB25ze4oWb0rlWLMjKyqOYoYi3ktLM9bZOtCVUV/4dhwDUYaaUeO432' +
'H7zOE8d1SSCtrA8NZvjT09bJMjFJk8Yy0kWTUTKux2EcxmG1b5pSQtNDSh3csstzOuyysbrHcHBI1qOV0KakwlyfzFUi8/4X8zb1' +
'O2Vudo+4g20Xu2W33E+9e5qZyreSANVAOx8lwmPP7YG0wJoAGZKXoY9/3CzjN9zfbEZzMJX+UpIUX4+/Yv7oxbFzbi/915lZ6bem' +
'+/HVb91CKiabvLVne2SzJAcIe1ma0SUBtAE4AJ5HvbELN3MHyTssaop51Du7ctN3wDssaoqWQQjBVkn/B0EgqbEaXX7960dv3dYf' +
'nxyavkm28cdn5R3IuP/queGnc/2//+eFB5Jvc8Nb4nQcOx1s5qX2sGRGGj23CeFucmrWhMV6bJUSLp202d/0KMrZfWpgu2jK9NiQ' +
'vXMmbJ9G0+7ZM3XvhcvhPLtLF3mu2D3e6FQayIIt9xX2SqLAK85V//4OqVb233MX1/l76+hRazt1qZgQW/Fbr/etzPIwqUZttF5h' +
'aJWuRD+bTb7GdbSqmMYPcbVPIzHQttAgAs0BDZ5HfcuTXecuoXjHrlFTzKO+5cFH2wHvsKgpGkn4pm1jgRAkwZFY/4dhYLR3uPq6' +
's9bZnW+u/OBP77tfObS+bV3V2nUc5Qk9jSbkvjn5EQ+/++Rza/6s8i6scpbVrMLZWGAm5m51yWFTNu3skX36lOS1xaxLK2yxj/jU' +
'dBrVburp2PsQ5tiQx8bV7boRVajTFrhaXf1H3v/sgLOSP1pvNJI0qhXQO90XirU9/v/D8vP5/Yz9dx6faTdybsNktG51FDFBerB+' +
'YujHma1ziFUh1CU308ik6QYCmIAAGQDeRr3gLTu1g+ENNcU76kuc3MwdDO9QUVN0QErb6QQIIdiC9H8QBABX5fyl+jadCt0+tl/O' +
'FdhY3K245d5uhan6tt36adbF+tsnx4cexwN//uNheTZ3t6iKslQNPYnYKlQ9C62h7NvmaSdOzqanhVhjd0eqkllas24u+tb2ET+V' +
'T12YnPbrrCq45mprl31zvTwmHjST3rr9OBlCpOBuqc785chTNVvy1Rt5nb3qunsZM++1SMp/dJE9N33sz8mrZEynbtJyuy1g9Oxu' +
'PuYZPFB32TIROcIeAWUbDNADhwE4/kbdvBRe9Z0L3lBTjKP+njuf7Tua5g01RcskkQQ7IRAGYRCEARAAAAAAiOUZ59asXXNu1TLS' +
'jKxnzOe3j3dJ5qSbvPPH7x5cZ+qsyVwMtrthut9Jc7t+vK/2OwhfX/Cn1BTX78+l6MZwweoBSNOU+X4mMHU5j25NM0/zNAe2z/t5' +
'P+9nw+V6mdPsW3Xi53hTpnkFzi9YPQzI8CYACDABCg4aNAAM';

const OPEN_OGG_B64 =
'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' +
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAcTQM0UQQ0UQQAAAAAAAAATRQBUTUBTzQB' +
'AAAAAAAAQBNFQDRNQFRNAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAQ4AAAEWQqEhKwKAOAEAh+NAkiBJ8DSAY1nwPHgaTBPgWBY8D5oH0wQA' +
'AAAAAAAAAABA8jR4HjwPpgmQNA+eB8+DaQIAAAAAAAAAAAAgeR48D54H0wRIngfPg+fBNAEAAAAAAAAAAADwTBOmCdGEagI804Rp' +
'wjRhqgAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAACAAQcAgAATykChISsCgDgBAIejSBIAADiSZFkAAKBIkmUBAIBlWZ4HAACSZXke' +
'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' +
'W8ueZgDWWOcd';

const MOVE_KEYS: Record<number, number> = {37: 1, 38: 1, 39: 1, 40: 1, 27: 1, 461: 1};
const OPEN_KEYS: Record<number, number> = {13: 1};
const MIN_MOVE_GAP_MS = 60;
const MIN_OPEN_GAP_MS = 120;
const INTERACTIVE_SEL = '.tile, .tab, .option, .picker__row, .settings__button, button, a, [role="button"], [role="tab"], [role="option"]';
const DISABLED_SEL = '.option--disabled, .picker__row--disabled, .picker__row--info, .tab--locked, .recents__closeall--off';

let ctx: AudioContext | null = null;
const buffers: {move?: AudioBuffer; open?: AudioBuffer} = {};
const decoding: {move?: boolean; open?: boolean} = {};
const failed: {move?: boolean; open?: boolean} = {};
let lastMoveAt = 0;
let lastOpenAt = 0;

function matchesSel (el: Element, sel: string): boolean {
	const fn = el.matches || (el as unknown as {webkitMatchesSelector?: (s: string) => boolean; msMatchesSelector?: (s: string) => boolean}).webkitMatchesSelector || (el as unknown as {msMatchesSelector?: (s: string) => boolean}).msMatchesSelector;
	return typeof fn === 'function' ? fn.call(el, sel) : false;
}

/** Chromium 38 safe lookup (no Element.closest). Returns null for empty background or disabled/info rows. */
function findInteractive (target: EventTarget | null): Element | null {
	let node = target as Node | null;
	while (node && node !== document) {
		if (node.nodeType === 1) {
			const el = node as Element;
			if (matchesSel(el, INTERACTIVE_SEL)) {
				return matchesSel(el, DISABLED_SEL) ? null : el;
			}
		}
		node = node.parentNode;
	}
	return null;
}

function ensureContext (): AudioContext | null {
	if (ctx) return ctx;
	if (typeof window === 'undefined') return null;
	const w = window as unknown as AudioWin;
	const Ctor = w.AudioContext || w.webkitAudioContext;
	if (!Ctor) return null;
	try {
		ctx = new Ctor();
		return ctx;
	} catch (e) {
		return null;
	}
}

function b64ToBuffer (b64: string): ArrayBuffer {
	const bin = atob(b64);
	const len = bin.length;
	const bytes = new Uint8Array(len);
	for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
	return bytes.buffer;
}

function resumeIfNeeded (audio: AudioContext): void {
	if (audio.state === 'suspended' && typeof audio.resume === 'function') {
		try {
			const res = audio.resume();
			if (res && typeof (res as Promise<void>).catch === 'function') {
				(res as Promise<void>).catch(() => undefined);
			}
		} catch (e) { /* ignore */ }
	}
}

function playFallbackTone (audio: AudioContext, kind: NavSoundKind): void {
	try {
		const now = audio.currentTime;
		const osc = audio.createOscillator();
		const gain = audio.createGain();
		const isMove = kind === 'move';
		osc.type = 'triangle';
		osc.frequency.setValueAtTime(isMove ? 420 : 540, now);
		osc.frequency.linearRampToValueAtTime(isMove ? 180 : 320, now + (isMove ? 0.02 : 0.035));
		gain.gain.setValueAtTime(0.001, now);
		gain.gain.linearRampToValueAtTime((isMove ? 0.06 : 0.08) * levelGain, now + 0.003);
		gain.gain.linearRampToValueAtTime(0.001, now + (isMove ? 0.025 : 0.04));
		osc.connect(gain);
		gain.connect(audio.destination);
		osc.onended = () => {
			try { osc.disconnect(); gain.disconnect(); } catch (e) { /* ignore */ }
		};
		osc.start(now);
		osc.stop(now + (isMove ? 0.03 : 0.045));
	} catch (e) { /* stay silent */ }
}

function playDecoded (audio: AudioContext, buffer: AudioBuffer, kind: NavSoundKind): void {
	try {
		const src = audio.createBufferSource();
		const gain = audio.createGain();
		src.buffer = buffer;
		gain.gain.value = (kind === 'move' ? 0.85 : 0.9) * levelGain;
		src.connect(gain);
		gain.connect(audio.destination);
		src.onended = () => {
			try { src.disconnect(); gain.disconnect(); } catch (e) { /* ignore */ }
		};
		src.start(0);
	} catch (e) { /* stay silent */ }
}

/** Plays a short Android TV-style sound when `enabled` is true; does nothing at all when false. Never throws. */
export function playNavSound (enabled: boolean, kind: NavSoundKind): void {
	if (!enabled) return;
	const now = Date.now();
	if (kind === 'move') {
		if (now - lastMoveAt < MIN_MOVE_GAP_MS) return;
		lastMoveAt = now;
	} else {
		if (now - lastOpenAt < MIN_OPEN_GAP_MS) return;
		lastOpenAt = now;
	}
	const audio = ensureContext();
	if (!audio) return;
	resumeIfNeeded(audio);
	const cached = buffers[kind];
	if (cached) {
		playDecoded(audio, cached, kind);
		return;
	}
	if (failed[kind] || typeof audio.decodeAudioData !== 'function') {
		playFallbackTone(audio, kind);
		return;
	}
	if (decoding[kind]) return;
	decoding[kind] = true;
	try {
		const raw = b64ToBuffer(kind === 'move' ? TICK_OGG_B64 : OPEN_OGG_B64);
		audio.decodeAudioData(
			raw,
			(decoded: AudioBuffer) => {
				decoding[kind] = false;
				buffers[kind] = decoded;
				playDecoded(audio, decoded, kind);
			},
			() => {
				decoding[kind] = false;
				failed[kind] = true;
				playFallbackTone(audio, kind);
			}
		);
	} catch (e) {
		decoding[kind] = false;
		failed[kind] = true;
		playFallbackTone(audio, kind);
	}
}

/** Installs capture-phase listeners (remote keys + Magic Remote pointer) across all of Hearth while `enabled` is true.
 *  Returns a cleanup function (or undefined when off: zero listeners attached). */
export function startNavSounds (enabled: boolean, level: NavSoundLevel = 'low'): (() => void) | undefined {
	if (!enabled || typeof window === 'undefined') return undefined;
	levelGain = LEVEL_GAIN[level];
	let lastHover: Element | null = null;
	const onKey = (e: KeyboardEvent) => {
		const code = e.keyCode;
		if (MOVE_KEYS[code]) {
			playNavSound(true, 'move');
		} else if (OPEN_KEYS[code] && !e.repeat) {
			playNavSound(true, 'open');
		}
	};
	const onMouseOver = (e: MouseEvent) => {
		const el = findInteractive(e.target);
		if (!el) { lastHover = null; return; }
		if (el === lastHover) return;
		lastHover = el;
		playNavSound(true, 'move');
	};
	const onClick = (e: MouseEvent) => {
		if (findInteractive(e.target)) playNavSound(true, 'open');
	};
	window.addEventListener('keydown', onKey, true);
	window.addEventListener('mouseover', onMouseOver, true);
	window.addEventListener('click', onClick, true);
	return () => {
		window.removeEventListener('keydown', onKey, true);
		window.removeEventListener('mouseover', onMouseOver, true);
		window.removeEventListener('click', onClick, true);
	};
}
