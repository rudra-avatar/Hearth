// p25: Settings export and import for Hearth
// p56c1 (2026-12-07): format 2: the main file holds every saved setting (system values included); a second file holds the extras (themes, Most used, recents).
// An import still keeps the values describing this TV's installs (TV_STATE_KEYS); restoring those on the TV is the next phases (p56c2 onwards).

import {exec} from './apps';
import {isWebOS} from './luna';
import {HEARTH_VERSION} from '../config/version';
import {importedSystemValues, saveConfigVerified, withImportedSettings, type UserConfig} from './storage';
import {readPreload} from './preload';
import {readBinds} from './homekey';
import {hearthCodes, readRecord, type Keybinds} from './homekeycore';
import {mappedExtras} from './extrakeyscore';
import {keyLinkId, linkFile} from './keyactcmd';
import {EXTRAS_FILE, WRITE_CHUNK, buildBackup, buildExtras, chunkText, extraKeyAllowed, keysToRestore, lgHomeRestore, memoryRestore, parseBackup, parseExtras, pickExtras, powerOnRestore, saverRestore, videoRestore, type BackupKey, type SystemRestore} from './backupcore';

export const SETTINGS_FILE = '/media/developer/hearth-settings.json';
const MAX_IMPORT_CHARS = 3000000;
const MAX_EXTRAS_READ = 6000000;

export interface ExportResult {
	ok: boolean;
	path?: string;
	error?: string;
	/** extras saved (storage keys) and not saved */
	extras?: number;
	extrasFailed?: boolean;
	skipped?: number;
}

export interface ImportResult {
	ok: boolean;
	config?: UserConfig;
	error?: string;
	/** extras written back (themes, Most used ...); they apply after Hearth restarts */
	extrasRestored?: number;
	extrasFailed?: boolean;
	/** system settings in the file that differ from this TV (restored only after the person agrees: p56c2 onwards) */
	system?: SystemRestore;
}

function storageKeys (): string[] {
	const out: string[] = [];
	try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k) out.push(k); } } catch (e) { /* none */ }
	return out;
}

function b64 (text: string): string { return btoa(unescape(encodeURIComponent(text))); }

/** Writes the extras file in pieces (one shell word is limited), then decodes it in one step. */
async function writeExtras (json: string): Promise<boolean> {
	const tmp = EXTRAS_FILE + '.b64';
	const pieces = chunkText(b64(json), WRITE_CHUNK);
	for (let i = 0; i < pieces.length; i++) await exec(`printf '%s' "${pieces[i]}" ${i === 0 ? '>' : '>>'} ${tmp}`, 8000);
	await exec(`base64 -d ${tmp} > ${EXTRAS_FILE} && rm -f ${tmp} && [ -s ${EXTRAS_FILE} ]`, 8000);
	return true;
}

/** Exports every saved setting to /media/developer/hearth-settings.json and the extras to hearth-settings-extras.json */
export async function exportSettings (config: UserConfig): Promise<ExportResult> {
	try {
		// p56c2: the list of apps with LG preloading off lives on the TV (the saved setting is only a number); a failed read leaves the list out
		let preloadOff: string[] = [];
		if (isWebOS() && config.preloadOff > 0) { try { preloadOff = (await readPreload({})).read.state.off.slice(); } catch (e) { preloadOff = []; } }
		// p56c3: the remote buttons Hearth set (Map additional keys): their key-hook entries, and the address of each web shortcut (kept in a file on the TV); a failed read leaves them out
		let keys: BackupKey[] = [];
		let homeKey = 0;          // p56c5: the button that opens Hearth (the saved record, when the key-hook file still holds Hearth's entry for it)
		if (isWebOS()) {
			try {
				const read = await readBinds();
				if (read.ok) {
					const codes = hearthCodes(read.binds);
					const rec = readRecord();
					homeKey = rec && codes.indexOf(rec.code) !== -1 ? rec.code : (codes[0] || 0);
					for (const m of mappedExtras(read.binds)) {
						const key: BackupKey = {code: m.code, bind: m.bind};
						const link = m.bind.action === 'exec' ? keyLinkId(m.bind.command) : null;
						if (link) { try { key.url = (await exec(`cat '${linkFile(link)}'`, 5000)).replace(/[\r\n]+$/, ''); } catch (e) { /* no address: the entry is skipped on import */ } }
						keys.push(key);
					}
				}
			} catch (e) { keys = []; homeKey = 0; }
		}
		const json = buildBackup(config, HEARTH_VERSION, {preloadOff, keys, homeKey});
		const picked = pickExtras(storageKeys(), (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } });
		const count = Object.keys(picked.extras).length;
		if (!isWebOS()) {
			// In sandbox / browser: store in localStorage / simulate
			localStorage.setItem('hearth-exported-settings', json);
			localStorage.setItem('hearth-exported-extras', buildExtras(picked.extras));
			return {ok: true, path: SETTINGS_FILE, extras: count, skipped: picked.skipped.length};
		}
		// Base64 encode to safely write via shell without quoting issues
		await exec(`echo "${b64(json)}" | base64 -d > ${SETTINGS_FILE} && [ -s ${SETTINGS_FILE} ]`, 8000);
		let extrasFailed = false;
		try {
			if (count) await writeExtras(buildExtras(picked.extras)); else await exec(`rm -f ${EXTRAS_FILE}`, 8000);
		} catch (e) { extrasFailed = true; }          // the settings themselves are saved
		return {ok: true, path: SETTINGS_FILE, extras: count, extrasFailed, skipped: picked.skipped.length};
	} catch (e: any) {
		return {ok: false, error: e?.message || String(e)};
	}
}

/** Imports settings from /media/developer/hearth-settings.json (format 1 or 2) and saves them; the extras file, when there is one, is written back too */
export async function importSettings (current: UserConfig): Promise<ImportResult> {
	try {
		let raw = '';
		let rawExtras = '';
		if (!isWebOS()) {
			raw = localStorage.getItem('hearth-exported-settings') || '';
			rawExtras = localStorage.getItem('hearth-exported-extras') || '';
		} else {
			const cmd = `[ -f ${SETTINGS_FILE} ] && cat ${SETTINGS_FILE}`;
			raw = await exec(cmd, 8000);
		}
		if (!raw || !raw.trim()) {
			return {ok: false, error: 'File not found at ' + SETTINGS_FILE};
		}
		if (raw.length > MAX_IMPORT_CHARS) {
			return {ok: false, error: 'Settings file too large'};
		}
		const backup = parseBackup(raw);
		if (!backup) {
			return {ok: false, error: 'Invalid settings format (not a JSON object)'};
		}
		// p27: read through the same checks as saved settings; values describing this TV's installs stay as they are
		const merged = withImportedSettings(current, backup.config);
		if (!merged) {
			return {ok: false, error: 'Invalid settings format (not a JSON object)'};
		}
		const saved = saveConfigVerified(merged);
		if (!saved) {
			return {ok: false, error: 'Failed to write settings to storage'};
		}
		let restored = 0;
		let extrasFailed = false;
		if (backup.format === 2) {
			try {
				if (isWebOS()) rawExtras = await exec(`[ -f ${EXTRAS_FILE} ] && cat ${EXTRAS_FILE}`, 15000);
				if (rawExtras && rawExtras.trim()) {
					const extras = rawExtras.length > MAX_EXTRAS_READ ? null : parseExtras(rawExtras);
					if (!extras) extrasFailed = true;
					else Object.keys(extras).forEach((k) => {
						if (!extraKeyAllowed(k)) return;
						try { localStorage.setItem(k, extras[k]); restored++; } catch (e) { extrasFailed = true; }
					});
				}
			} catch (e) { extrasFailed = true; }
		}
		const sys = importedSystemValues(backup.config);
		const memory = sys ? memoryRestore({keepReady: sys.keepReady, keepRelaunch: sys.keepRelaunch}, backup.system.preloadOff, {keepReady: current.keepReady, keepRelaunch: current.keepRelaunch}) : null;
		// p56c4: LG Home group (compared with the saved settings; the live state is read again when the person agrees)
		const lgHome = sys ? lgHomeRestore({homeApp: sys.homeApp, replaceHome: sys.replaceHome, samHome: sys.samHome, passiveHome: sys.passiveHome}, {homeApp: current.homeApp, replaceHome: current.replaceHome, samHome: current.samHome, passiveHome: current.passiveHome}) : null;
		// p56c3: remote buttons of the file that this TV does not have yet
		let keys: BackupKey[] = [];
		let homeKey = 0;
		if ((backup.system.keys.length || backup.system.homeKey) && isWebOS()) {
			let binds: Keybinds | null = null;
			try { const read = await readBinds(); binds = read.ok ? read.binds : null; } catch (e) { binds = null; }
			keys = keysToRestore(backup.system.keys, binds);
			// p56c5: the Home button, when this TV does not already open Hearth with it
			if (backup.system.homeKey && !(binds && hearthCodes(binds).indexOf(backup.system.homeKey) !== -1)) homeKey = backup.system.homeKey;
		}
		const cur = current as unknown as Record<string, unknown>;
		const saver = sys ? saverRestore(sys, cur) : null;
		const powerOn = sys ? powerOnRestore({powerOnApp: sys.powerOnApp, powerOnNetwork: sys.powerOnNetwork}, {powerOnApp: current.powerOnApp, powerOnNetwork: current.powerOnNetwork}) : null;
		const video = sys ? videoRestore({videoWall: sys.videoWall, videoWallPath: sys.videoWallPath}, {videoWall: current.videoWall, videoWallPath: current.videoWallPath}) : null;
		return {ok: true, config: merged, extrasRestored: restored, extrasFailed, system: {memory, keys, homeKey, lgHome, saver, powerOn, video}};
	} catch (e: any) {
		return {ok: false, error: e?.message || String(e)};
	}
}
