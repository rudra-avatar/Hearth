// p18 (2.2.1): what the phone page needs to draw an APPROXIMATE preview of the user's home screen on a chosen picture.
// The TV cannot screenshot its own home, so the page (phonepage in phoneupcmd.ts) redraws the widget and the first tiles from these values on a
// canvas. Fonts and icon artwork may differ a little (the phone has none of Hearth's fonts; icons come as small pictures read from the tiles
// on screen, or a letter when one cannot be read). Pure part: `buildLook`; `iconPictures` (canvas, TV only) fills the tile pictures afterwards.
// The look file is written once when the upload screen opens, ASCII only (escaped), and served by the listener at `<address>/look`.

import {dateFontPx, formatDate, timeParts, type TimeFormat} from './clock';
import {colorInfo, labelColorValue, validInk} from './clockcolor';
import {rowSide, tileSizes} from './homelook';
import {nearestWeight} from './clockfont';
import {favouriteSizes, favouriteSplit, rowOffsets, splitRows} from './rows';
import {FONT, LAYOUT} from '../theme/tokens';
import type {Appearance} from '../screens/Home';
import type {TileModel} from '../components/Tile';

export const LOOK_ICON_PX = 56;
/** Most tiles drawn in the preview (the rest of a long row is off screen anyway). */
export const LOOK_MAX_TILES = 18;

export interface LookTile {
	/** name under the icon */
	l: string;
	/** monogram colour (CSS) when there is no picture */
	c: string;
	/** small picture (data address) or '' */
	i: string;
	/** where the picture comes from on the TV; removed before the file is written */
	src?: string;
}

export interface LookRow {
	/** left edge of the first tile (px at 1080p) */
	x: number;
	/** top of the tiles (px at 1080p) */
	y: number;
	tiles: LookTile[];
}

export interface LookClock {
	time: string;
	period: string;
	date: string;
	datePx: number;
	size: number;
	weight: number;
	color: string;
	align: string;
	left: number;
	top: number;
	opacity: number;
	shadow: boolean;
}

export interface Look {
	v: 1;
	w: number;
	h: number;
	tile: number;
	/** space between tiles (px at 1080p) */
	gap: number;
	/** corner radii as fractions of the tile: top-left, top-right, bottom-right, bottom-left */
	radius: number[];
	opacity: number;
	labels: boolean;
	labelPx: number;
	labelColor: string;
	rows: LookRow[];
	clock: LookClock | null;
}

const SHAPES: Record<string, number[]> = {
	square: [0.04, 0.04, 0.04, 0.04],
	squircle: [0.34, 0.34, 0.34, 0.34],
	circle: [0.5, 0.5, 0.5, 0.5],
	leaf: [0.5, 0.08, 0.5, 0.08],
	arch: [0.5, 0.5, 0.12, 0.12],
	drop: [0.5, 0.5, 0.5, 0.06]
};

/** Corner radii (fractions of the tile) of a shape id; 'rounded' follows the icon size like the real tile. */
export function shapeRadius (id: string, scale: number): number[] {
	if (SHAPES[id]) return SHAPES[id];
	const r = LAYOUT.tileRadius * scale / (LAYOUT.tileSize * scale);
	return [r, r, r, r];
}

/** First letter for a tile without a picture. */
export function letterOf (label: string): string {
	const c = (label || '?').replace(/^\s+/, '').charAt(0);
	return c ? c.toUpperCase() : '?';
}

/** Builds the look from the live state: the rows as the home screen would show them (first tiles only), the widget, the icon shape and size. */
export function buildLook (items: TileModel[], favourites: string[], a: Appearance, format: TimeFormat, now: Date): Look {
	const scale = a.iconScale / 100;
	const {tileSize, tileGap} = tileSizes(a);
	const split = favouriteSplit(items, (item) => item.key, favourites);
	const favN = split.favourites;
	const sizes = favN ? favouriteSizes(favN, split.list.length, false) : splitRows(split.list.length, a.rows);
	const offsets = rowOffsets(sizes);
	const labelPx = Math.min(30, Math.max(13, Math.round(FONT.tileLabel * scale * a.labelSize / 100)));
	const labelBand = a.showLabels ? Math.round(labelPx * 1.7) + 12 : 0;
	const step = tileSize + tileGap;
	const shown = sizes.length > 2 ? 2 : sizes.length;          // the favourites list shows only its first row at rest, a two-row list both
	const rowCount = favN ? 1 : shown;
	let used = 0;
	const rows: LookRow[] = [];
	for (let r = 0; r < rowCount; r++) {
		const side = rowSide(a, favN, r);
		const width = LAYOUT.screenWidth - 2 * side;
		const room = Math.ceil(width / step) + 1;
		const list = split.list.slice(offsets[r], offsets[r] + sizes[r]);
		const total = list.length * tileSize + Math.max(0, list.length - 1) * tileGap;
		const x = total <= width ? side + Math.round((width - total) / 2) : side;          // a row that fits is centred, a longer one starts at the margin
		const bottom = favN > 0 ? a.favBottomMargin : a.bottomMargin;
		const fromBottom = (rowCount - 1 - r) * (tileSize + labelBand + 24);
		const y = LAYOUT.screenHeight - bottom - labelBand - tileSize - fromBottom;
		const tiles = list.slice(0, Math.min(room, LOOK_MAX_TILES - used)).map((m): LookTile => ({l: m.label, c: m.color || '#3a4a63', i: '', src: m.imageUrl}));
		used += tiles.length;
		rows.push({x, y, tiles});
	}
	let clock: LookClock | null = null;
	const c = a.clock;
	if (c.show) {
		const parts = timeParts(now, format);
		const ink = validInk(c.ink);
		const info = colorInfo(c.color);
		clock = {
			time: parts.time, period: c.showPeriod ? parts.period : '', date: c.showDate ? formatDate(now, c.dateFormat) : '', datePx: c.dateSize > 0 ? c.dateSize : dateFontPx(c.size), size: c.size, weight: nearestWeight(c.font, c.weight),
			color: ink || info.color || '#ffffff', align: c.align, left: c.left, top: c.top, opacity: c.opacity, shadow: c.shadow
		};
	}
	return {
		v: 1, w: LAYOUT.screenWidth, h: LAYOUT.screenHeight, tile: tileSize, gap: tileGap, radius: shapeRadius(a.tileShape, scale), opacity: a.iconOpacity,
		labels: a.showLabels, labelPx, labelColor: labelColorValue(a.labelColor) || '#e6e6ea', rows, clock
	};
}

/** The look as ASCII JSON (non-ASCII letters escaped), without the `src` helper; ready for `writeFileCommands` (btoa). */
export function lookJson (look: Look): string {
	const clean = {...look, rows: look.rows.map((r) => ({...r, tiles: r.tiles.map((t) => ({l: t.l, c: t.c, i: t.i}))}))};
	return JSON.stringify(clean).replace(/[\u0080-\uffff]/g, (ch) => '\\u' + ('0000' + ch.charCodeAt(0).toString(16)).slice(-4));
}

/** One tile picture as a small PNG data address; '' when it cannot be read (not loaded in 1.5 s, or the canvas refuses it). */
export function smallPicture (url: string): Promise<string> {
	return new Promise((resolve) => {
		if (!url) { resolve(''); return; }
		const img = new Image();
		let over = false;
		const done = (v: string) => { if (over) return; over = true; window.clearTimeout(timer); resolve(v); };
		const timer = window.setTimeout(() => done(''), 1500);
		img.onload = () => {
			try {
				const cv = document.createElement('canvas');
				cv.width = cv.height = LOOK_ICON_PX;
				const cx = cv.getContext('2d');
				if (!cx) { done(''); return; }
				cx.drawImage(img, 0, 0, LOOK_ICON_PX, LOOK_ICON_PX);
				done(cv.toDataURL('image/png'));
			} catch (e) { done(''); }
		};
		img.onerror = () => done('');
		img.src = url;
	});
}

/** Fills the tile pictures (all together, so the wait is at most one timeout). Never rejects. */
export function iconPictures (look: Look): Promise<Look> {
	const all: LookTile[] = [];
	look.rows.forEach((r) => r.tiles.forEach((t) => all.push(t)));
	return Promise.all(all.map((t) => smallPicture(t.src || ''))).then((pics) => {
		pics.forEach((p, i) => { all[i].i = p; });
		return look;
	}, () => look);
}
