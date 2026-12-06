// p25: Settings export and import for Hearth
// Exports current UserConfig to /media/developer/hearth-settings.json (portable JSON)
// Imports settings through the loadConfig sanitiser (p27), providing a seamless bridge to Hearth Native.

import {exec} from './apps';
import {isWebOS} from './luna';
import {saveConfigVerified, withImportedSettings, type UserConfig} from './storage';

export const SETTINGS_FILE = '/media/developer/hearth-settings.json';
const MAX_IMPORT_CHARS = 3000000;

export interface ExportResult {
	ok: boolean;
	path?: string;
	error?: string;
}

export interface ImportResult {
	ok: boolean;
	config?: UserConfig;
	error?: string;
}

/** Exports the current configuration to /media/developer/hearth-settings.json */
export async function exportSettings (config: UserConfig): Promise<ExportResult> {
	try {
		const json = JSON.stringify(config, null, 2);
		if (!isWebOS()) {
			// In sandbox / browser: store in localStorage / simulate
			localStorage.setItem('hearth-exported-settings', json);
			return {ok: true, path: SETTINGS_FILE};
		}
		// Base64 encode to safely write via shell without quoting issues
		const b64 = btoa(unescape(encodeURIComponent(json)));
		const cmd = `echo "${b64}" | base64 -d > ${SETTINGS_FILE} && [ -s ${SETTINGS_FILE} ]`;
		await exec(cmd, 8000);
		return {ok: true, path: SETTINGS_FILE};
	} catch (e: any) {
		return {ok: false, error: e?.message || String(e)};
	}
}

/** Imports settings from /media/developer/hearth-settings.json and saves them */
export async function importSettings (current: UserConfig): Promise<ImportResult> {
	try {
		let raw = '';
		if (!isWebOS()) {
			raw = localStorage.getItem('hearth-exported-settings') || '';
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
		// p27: read through the same checks as saved settings; values describing this TV's installs stay as they are
		const merged = withImportedSettings(current, JSON.parse(raw));
		if (!merged) {
			return {ok: false, error: 'Invalid settings format (not a JSON object)'};
		}
		const saved = saveConfigVerified(merged);
		if (!saved) {
			return {ok: false, error: 'Failed to write settings to storage'};
		}
		return {ok: true, config: merged};
	} catch (e: any) {
		return {ok: false, error: e?.message || String(e)};
	}
}
