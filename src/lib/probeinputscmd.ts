// Test 47 (was 146) pure parts (p52k, issue #11): the report lines about the TV inputs and the user's own input names and pictures. No names and no pictures are
// written, only ids, app ids and sizes. Tested in scripts/test-probeinputs.mjs.

export const INPUTS_FILE = '/tmp/hearth-inputs-icons.txt';

export interface InputLike { id: string; appId: string }
export interface EditInfo { key: string; label: boolean; picture: number }

/** What the saved edits hold: per app id, whether a name is set and how many characters the picture has. Pure; anything odd gives an empty list. */
export function editInfo (edits: unknown): EditInfo[] {
	if (!edits || typeof edits !== 'object') return [];
	const out: EditInfo[] = [];
	for (const key of Object.keys(edits as Record<string, unknown>)) {
		const e = (edits as Record<string, unknown>)[key];
		const o = e && typeof e === 'object' ? e as {label?: unknown; iconData?: unknown} : {};
		out.push({key, label: typeof o.label === 'string' && o.label.length > 0, picture: typeof o.iconData === 'string' ? o.iconData.length : 0});
	}
	return out;
}

const list = (l: InputLike[]): string => l.length ? l.map((i) => `${i.id}=${i.appId}`).join(', ') : '(none)';

/** The report. `raw` = edits as stored, `loaded` = edits Hearth uses after loading, `cache` = the input list drawn at start, `fresh` = the list read now (null = the read failed). Pure. */
export function inputsReportLines (raw: EditInfo[], loaded: EditInfo[], cache: InputLike[], fresh: InputLike[] | null): string[] {
	const L: string[] = [];
	const fmt = (e: EditInfo): string => `${e.key}[name ${e.label ? 'yes' : 'no'}, picture ${e.picture} chars]`;
	L.push(`saved edits as stored: ${raw.length}${raw.length ? ' (' + raw.map(fmt).join(', ') + ')' : ''}`);
	const loadedKeys: Record<string, boolean> = {};
	loaded.forEach((e) => { loadedKeys[e.key] = true; });
	const dropped = raw.filter((e) => !loadedKeys[e.key]).map((e) => e.key);
	L.push(`saved edits Hearth uses after loading: ${loaded.length}${dropped.length ? '; NOT used (dropped when loading): ' + dropped.join(', ') : ''}`);
	L.push(`input list drawn at start (cache): ${cache.length} (${list(cache)})`);
	if (fresh === null) L.push('input list read now: FAILED');
	else L.push(`input list read now: ${fresh.length} (${list(fresh)})`);
	const used: Record<string, boolean> = {};
	loaded.forEach((e) => { used[e.key] = true; });
	const cacheById: Record<string, string> = {};
	cache.forEach((i) => { cacheById[i.id] = i.appId; });
	(fresh || []).forEach((i) => {
		const has = used[i.appId] ? 'edit found' : 'NO edit for this app id';
		const c = cacheById[i.id];
		const same = c === undefined ? 'not in the cache' : c === i.appId ? 'same app id as the cache' : `app id in the cache was ${c} (CHANGED)`;
		L.push(`${i.id} (${i.appId}): ${has}; ${same}`);
	});
	const known: Record<string, boolean> = {};
	(fresh || []).forEach((i) => { known[i.appId] = true; });
	cache.forEach((i) => { known[i.appId] = true; });
	const orphans = loaded.filter((e) => !known[e.key]).map((e) => e.key);
	if (orphans.length) L.push(`edits that match no input now or in the cache: ${orphans.join(', ')}`);
	const changed = (fresh || []).filter((i) => cacheById[i.id] !== undefined && cacheById[i.id] !== i.appId);
	const unmatched = (fresh || []).filter((i) => !used[i.appId] && i.id !== 'LIVE_TV');
	if (dropped.length) L.push('READ: an edit was stored but is not used after loading (probably its picture is too large).');
	else if (fresh === null) L.push('READ: the TV gave no input list now, so the match could not be checked.');
	else if (changed.length) L.push('READ: an input changed its app id since the last list: the edit under the old id no longer matches.');
	else if (fresh && unmatched.length && raw.length) L.push('READ: some inputs have no edit under their current app id although edits are saved.');
	else L.push('READ: every saved edit is stored, loaded and matches an input now. Run this test again when the default icon shows after the TV was switched off.');
	return L;
}
