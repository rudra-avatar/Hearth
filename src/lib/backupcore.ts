// p56c1 (user 2026-12-07): the settings backup, format 2. Pure helpers (no TV calls), so a node test can run them.
// File 1 `hearth-settings.json`: {format: 2, hearth: version, config: <every saved setting, system values included>}. Format 1 (the plain settings object) still imports.
// File 2 `hearth-settings-extras.json`: {format: 2, extras: {<storage key>: <text>}}: the things kept outside the settings (saved themes and their fonts/icons,
// Most used counts, recents order). A separate file, so a big or unreadable extras file never blocks the settings themselves.

import {keyActionId, keyLinkId} from './keyactcmd';
import {isLgHomeCommand} from './lghomecmd';
import type {Keybind} from './homekeycore';
import type {RemapAction} from './remapcmd';

export const BACKUP_FORMAT = 2;
export const EXTRAS_FILE = '/media/developer/hearth-settings-extras.json';
export const MAX_EXTRAS_CHARS = 4000000;
export const WRITE_CHUNK = 48000;

const EXACT_KEYS: readonly string[] = [
	'customlauncher-usage-counts', 'customlauncher-recent-order',
	'hearth-theme-v1', 'hearth-theme-fonts-v1', 'hearth-theme-active-v1', 'hearth-themes-index-v1'
];          // no pictures: the theme's icons are made again from its files, and wallpaper, screen saver and icon files are files on the TV, never in the backup
const KEY_PREFIXES: readonly string[] = ['hearth-theme-saved-'];

/** Only these storage keys are ever written back by an import. */
export function extraKeyAllowed (key: string): boolean {
	if (typeof key !== 'string' || key.length > 120) return false;
	return EXACT_KEYS.indexOf(key) !== -1 || KEY_PREFIXES.some((p) => key.indexOf(p) === 0 && key.length > p.length && /^[A-Za-z0-9._-]+$/.test(key));
}

/** The keys of `all` that belong in the extras file. */
export function extraKeys (all: string[]): string[] {
	return all.filter(extraKeyAllowed);
}

/** The extras to save: the allowed keys with text, until the size cap (the rest is listed in `skipped`). */
export function pickExtras (all: string[], read: (key: string) => string | null): {extras: Record<string, string>; skipped: string[]} {
	const extras: Record<string, string> = {};
	const skipped: string[] = [];
	let total = 0;
	extraKeys(all).sort().forEach((k) => {
		const v = read(k);
		if (typeof v !== 'string' || !v) return;
		if (total + v.length > MAX_EXTRAS_CHARS) { skipped.push(k); return; }
		total += v.length;
		extras[k] = v;
	});
	return {extras, skipped};
}

/** p56c2: what lives only on the TV and is not a saved setting: the apps whose LG preloading is switched off (the saved setting is just their number). */
/** p56c3: one remote button Hearth set with "Map additional keys": its number, the key-hook entry, and (web shortcut) the address kept in a file on the TV. */
export interface BackupKey {code: number; bind: Keybind; url?: string}

/** `homeKey`: the button that opens Hearth (the Map home button entry), 0 = none */
export interface BackupSystem {preloadOff: string[]; keys: BackupKey[]; homeKey: number}

const EMPTY_SYSTEM = (): BackupSystem => ({preloadOff: [], keys: [], homeKey: 0});

export function buildBackup (config: unknown, version: string, system?: Partial<BackupSystem>): string {
	return JSON.stringify({format: BACKUP_FORMAT, hearth: version, config, system: {preloadOff: system && system.preloadOff ? system.preloadOff : [], keys: system && system.keys ? system.keys : [], homeKey: system && system.homeKey ? system.homeKey : 0}}, null, 2);
}

const APP_ID = /^[A-Za-z0-9._-]{1,100}$/;

const MAX_KEYS = 100;
const MAX_URL = 2000;

/** A key-hook entry read from a file: only the four known shapes, nothing else is kept. */
function readBind (v: unknown): Keybind | null {
	if (!v || typeof v !== 'object') return null;
	const b = v as Record<string, unknown>;
	if (b.action === 'launch') return typeof b.id === 'string' && APP_ID.test(b.id) ? {action: 'launch', id: b.id} : null;
	if (b.action === 'replace') return typeof b.keycode === 'number' && isFinite(b.keycode) && Math.floor(b.keycode) === b.keycode && b.keycode >= 0 && b.keycode <= 65535 ? {action: 'replace', keycode: b.keycode} : null;
	if (b.action === 'ignore') return {action: 'ignore'};
	if (b.action === 'exec') return typeof b.command === 'string' && b.command.length <= 300 ? {action: 'exec', command: b.command} : null;
	return null;
}

function readKeys (v: unknown): BackupKey[] {
	const out: BackupKey[] = [];
	if (!Array.isArray(v)) return out;
	v.slice(0, MAX_KEYS).forEach((x) => {
		const o = x && typeof x === 'object' ? (x as {code?: unknown; bind?: unknown; url?: unknown}) : null;
		if (!o || typeof o.code !== 'number' || !isFinite(o.code) || Math.floor(o.code) !== o.code || o.code < 0 || o.code > 65535) return;
		const bind = readBind(o.bind);
		if (!bind || !bindToAction(bind, typeof o.url === 'string' ? o.url : '')) return;          // only entries Hearth itself can set again
		const key: BackupKey = {code: o.code, bind};
		if (typeof o.url === 'string' && o.url.length <= MAX_URL && !/[\r\n]/.test(o.url)) key.url = o.url;
		out.push(key);
	});
	return out;
}

/** The "Map additional keys" job of a saved key-hook entry, or null when Hearth cannot set it again (a foreign command, Hearth's own Home entry, a web shortcut without its address). */
export function bindToAction (bind: Keybind, url: string = ''): RemapAction | null {
	if (bind.action === 'launch') return {t: 'app', id: bind.id};
	if (bind.action === 'replace') return {t: 'key', code: bind.keycode};
	if (bind.action === 'ignore') return {t: 'none'};
	if (isLgHomeCommand(bind.command)) return {t: 'lghome'};
	const act = keyActionId(bind.command);
	if (act) return {t: 'act', id: act};
	const link = keyLinkId(bind.command);
	if (link && /^https?:\/\/\S+$/i.test(url) && url.length <= MAX_URL) return {t: 'link', id: link, url};
	return null;
}

function readSystem (v: unknown): BackupSystem {
	const o = v && typeof v === 'object' ? (v as {preloadOff?: unknown; keys?: unknown; homeKey?: unknown}) : null;
	const ids = o && Array.isArray(o.preloadOff) ? o.preloadOff.filter((x): x is string => typeof x === 'string' && APP_ID.test(x)) : [];
	const hk = o && typeof o.homeKey === 'number' && isFinite(o.homeKey) && Math.floor(o.homeKey) === o.homeKey && o.homeKey > 0 && o.homeKey <= 65535 ? o.homeKey : 0;
	return {preloadOff: ids.slice(0, 200), keys: o ? readKeys(o.keys) : [], homeKey: hk};
}

export function buildExtras (extras: Record<string, string>): string {
	return JSON.stringify({format: BACKUP_FORMAT, extras});
}

/** The settings object of a backup file: format 2 holds it in `config`, format 1 is the settings object itself. Null when it is not an object. */
export function parseBackup (raw: string): {format: 1 | 2; config: unknown; system: BackupSystem} | null {
	let v: unknown;
	try { v = JSON.parse(raw); } catch (e) { return null; }
	if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
	const o = v as {format?: unknown; config?: unknown; system?: unknown};
	if (o.format === BACKUP_FORMAT && o.config && typeof o.config === 'object' && !Array.isArray(o.config)) return {format: 2, config: o.config, system: readSystem(o.system)};
	return {format: 1, config: v, system: EMPTY_SYSTEM()};
}

/** The extras of an extras file, only allowed keys with text; null when the file is not an extras file. */
export function parseExtras (raw: string): Record<string, string> | null {
	let v: unknown;
	try { v = JSON.parse(raw); } catch (e) { return null; }
	const e = v && typeof v === 'object' ? (v as {format?: unknown; extras?: unknown}) : null;
	if (!e || e.format !== BACKUP_FORMAT || !e.extras || typeof e.extras !== 'object' || Array.isArray(e.extras)) return null;
	const out: Record<string, string> = {};
	Object.keys(e.extras as Record<string, unknown>).forEach((k) => {
		const x = (e.extras as Record<string, unknown>)[k];
		if (extraKeyAllowed(k) && typeof x === 'string' && x) out[k] = x;
	});
	return out;
}

export function chunkText (text: string, size: number = WRITE_CHUNK): string[] {
	const out: string[] = [];
	for (let i = 0; i < text.length; i += size) out.push(text.slice(i, i + size));
	return out;
}

/** p56c2: the Memory group of system settings in a backup, as far as it differs from this TV; null = nothing to restore. */
export interface MemoryRestore {
	/** Keep Hearth in memory (and its relaunch part) must be applied */
	setKeep: boolean;
	keepReady: boolean;
	keepRelaunch: boolean;
	/** apps whose LG preloading is to be switched off */
	preload: string[];
}

export function memoryRestore (file: {keepReady: unknown; keepRelaunch: unknown}, preload: string[], current: {keepReady: boolean; keepRelaunch: boolean}): MemoryRestore | null {
	const keepReady = file.keepReady === true;
	const keepRelaunch = keepReady && file.keepRelaunch === true;
	const setKeep = (keepReady || current.keepReady) && (keepReady !== current.keepReady || keepRelaunch !== current.keepRelaunch);
	if (!setKeep && !preload.length) return null;
	return {setKeep, keepReady, keepRelaunch, preload: preload.slice()};
}

/** p56c3: the saved remote buttons that this TV does not have yet (a different entry, or none); `current` = the key-hook file now (null = unreadable: all are restored). */
export function keysToRestore (file: BackupKey[], current: Record<string, Keybind> | null): BackupKey[] {
	return file.filter((k) => {
		const now = current ? current[String(k.code)] : undefined;
		return !now || JSON.stringify(now) !== JSON.stringify(k.bind);
	});
}

/** p56c4: the LG Home group of system settings in a backup, as far as it differs from this TV. A value is the wanted state (true = on); null = leave it. */
export interface LgHomeRestore {
	/** Hearth as the TV's home app */
	homeApp: boolean | null;
	/** the helper that replaces LG Home */
	replaceHome: boolean | null;
	/** LG Home replaced by the SAM method */
	samHome: boolean | null;
	/** the Home key reader */
	passiveHome: boolean | null;
}

/** The three ways to replace LG Home exclude each other (the Settings rows grey the others out): a file that says on for several keeps the first (home app, helper, SAM). takeoverHome is the removed old SAM method (only ever cleaned up) and is never restored. */
export function lgHomeRestore (file: {homeApp: unknown; replaceHome: unknown; samHome: unknown; passiveHome: unknown}, current: {homeApp: boolean; replaceHome: boolean; samHome: boolean; passiveHome: boolean}): LgHomeRestore | null {
	let taken = false;
	const method = (want: unknown, now: boolean): boolean | null => {
		const on = want === true && !taken;
		if (want === true) taken = true;
		return on === now ? null : on;
	};
	const homeApp = method(file.homeApp, current.homeApp);
	const replaceHome = method(file.replaceHome, current.replaceHome);
	const samHome = method(file.samHome, current.samHome);
	const passiveHome = (file.passiveHome === true) === current.passiveHome ? null : file.passiveHome === true;
	if (homeApp === null && replaceHome === null && samHome === null && passiveHome === null) return null;
	return {homeApp, replaceHome, samHome, passiveHome};
}

/** p56c5: the screen saver group: the saved values to put back and whether the saver is to be on. null = nothing differs (or both off). */
export interface SaverRestore {on: boolean; values: Record<string, unknown>}

export const SAVER_KEYS: readonly string[] = ['screensaverSource', 'screensaverInterval', 'screensaverShuffle', 'screensaverProvider', 'screensaverCategory', 'screensaverCare', 'screensaverPowerOff', 'screensaverDim', 'screensaverDimLevel', 'screensaverFit', 'screensaverRecursive'];

export function saverRestore (file: Record<string, unknown>, current: Record<string, unknown>): SaverRestore | null {
	const on = file.screensaver === true;
	const was = current.screensaver === true;
	if (!on && !was) return null;
	const values: Record<string, unknown> = {};
	let differs = on !== was;
	SAVER_KEYS.forEach((k) => {
		values[k] = file[k];
		if (JSON.stringify(file[k]) !== JSON.stringify(current[k])) differs = true;
	});
	return differs ? {on, values} : null;
}

/** p56c5: the app that opens when the TV is switched on ('' = the TV's own choice) and the network wake-up option. */
export interface PowerOnRestore {app: string; network: boolean}

export function powerOnRestore (file: {powerOnApp: unknown; powerOnNetwork: unknown}, current: {powerOnApp: string; powerOnNetwork: boolean}): PowerOnRestore | null {
	const app = typeof file.powerOnApp === 'string' && APP_ID.test(file.powerOnApp) ? file.powerOnApp : '';
	const network = !!app && file.powerOnNetwork === true;
	return app === current.powerOnApp && network === (!!current.powerOnApp && current.powerOnNetwork) ? null : {app, network};
}

/** p56c5: the video wallpaper (a file on the TV: the path is checked before it is switched on). */
export interface VideoRestore {on: boolean; path: string}

export function videoRestore (file: {videoWall: unknown; videoWallPath: unknown}, current: {videoWall: boolean; videoWallPath: string}): VideoRestore | null {
	const path = typeof file.videoWallPath === 'string' && file.videoWallPath.length <= 400 && file.videoWallPath.indexOf('\n') === -1 ? file.videoWallPath : '';
	const on = file.videoWall === true && !!path;
	if (!on) return current.videoWall ? {on: false, path: current.videoWallPath} : null;
	return current.videoWall && current.videoWallPath === path ? null : {on, path};
}

/** Everything an import may restore on the TV after the person agrees. `homeKey` = the button that opens Hearth (0 = nothing to restore). */
export interface SystemRestore {
	memory: MemoryRestore | null;
	keys: BackupKey[];
	homeKey: number;
	lgHome: LgHomeRestore | null;
	saver: SaverRestore | null;
	powerOn: PowerOnRestore | null;
	video: VideoRestore | null;
}

export function hasSystemRestore (s: SystemRestore | undefined): boolean {
	return !!s && (!!s.memory || s.keys.length > 0 || s.homeKey > 0 || !!s.lgHome || !!s.saver || !!s.powerOn || !!s.video);
}
