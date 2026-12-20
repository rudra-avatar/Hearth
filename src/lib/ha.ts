// Home Assistant on the home screen (Settings → Home Assistant): the saved connection, the chosen entities, and the pure parts
// of HA's websocket API (lib/hanet.ts does the talking). The connection is kept under its own key, never in the settings,
// so a settings export or a Debug page can never carry the access token.

import type {GlyphName} from '../components/Glyph';
import type {TileModel} from '../components/Tile';
import {td} from '../i18n';

/** What the user chose for each place: values under the clock, tiles on the home row, pop-ups when the state changes. */
export type HaList = 'clock' | 'row' | 'notify';
export const HA_LISTS: readonly HaList[] = ['clock', 'row', 'notify'];

export interface HaSetup {
	/** http(s)://host[:port], no path */
	url: string;
	/** a long-lived access token (HA: your profile → Security) */
	token: string;
	clock: string[];
	row: string[];
	notify: string[];
}

export interface HaEntity {
	id: string;
	state: string;
	attrs: Record<string, unknown>;
}
export type HaStates = Record<string, HaEntity>;

const KEY = 'hearth-ha-v1';
/** At most this many entities in each place (the clock lines and the row stay readable, the subscription stays small). */
export const HA_MAX = 30;
const ENTITY_ID = /^[a-z0-9_]+\.[a-z0-9_]+$/;
const ids = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && ENTITY_ID.test(x)).slice(0, HA_MAX) : []);

/** The saved connection, or null when none is set up (or the saved value is broken). */
export function readHa (): HaSetup | null {
	try {
		const raw = localStorage.getItem(KEY);
		const p = raw ? JSON.parse(raw) as Partial<HaSetup> : null;
		const url = p ? cleanHaUrl(p.url) : '';
		if (!p || !url || typeof p.token !== 'string' || !p.token) return null;
		return {url, token: p.token, clock: ids(p.clock), row: ids(p.row), notify: ids(p.notify)};
	} catch { return null; }
}

/** Save the connection (null forgets it). */
export function writeHa (setup: HaSetup | null): void {
	try {
		if (setup) localStorage.setItem(KEY, JSON.stringify(setup));
		else localStorage.removeItem(KEY);
	} catch { /* no room: nothing is saved */ }
}

/** The address as typed, as http(s)://host[:port] ('' when it is not one). A bare host gets http://, HA's own default;
 *  a path (a dashboard address pasted whole) is dropped. */
export function cleanHaUrl (input: unknown): string {
	if (typeof input !== 'string') return '';
	const s = input.trim();
	const m = /^(?:(https?):\/\/)?([A-Za-z0-9.-]+|\[[0-9A-Fa-f:.]+\])(:\d{1,5})?(?:\/.*)?$/i.exec(s);
	return m ? `${(m[1] || 'http').toLowerCase()}://${m[2].toLowerCase()}${m[3] || ''}` : '';
}

/** The websocket address for a cleaned HA address. */
export const socketUrl = (url: string): string => url.replace(/^http/, 'ws') + '/api/websocket';

export const haDomain = (id: string): string => id.split('.')[0];

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {});

/** The entities from a `get_states` reply. */
export function fromStates (result: unknown): HaEntity[] {
	if (!Array.isArray(result)) return [];
	return result.map(obj).filter((s) => typeof s.entity_id === 'string' && ENTITY_ID.test(s.entity_id as string))
		.map((s) => ({id: s.entity_id as string, state: String(s.state == null ? '' : s.state), attrs: obj(s.attributes)}));
}

type Compressed = {s?: unknown; a?: unknown};
/** The states after one `subscribe_entities` event: `a` adds whole entities, `c` changes them (`+` new state and
 *  attributes, `-` attributes taken away), `r` removes them. */
export function applyEntities (states: HaStates, event: unknown): HaStates {
	const e = obj(event);
	const out: HaStates = {...states};
	const added = obj(e.a);
	Object.keys(added).forEach((id) => {
		const x = obj(added[id]) as Compressed;
		out[id] = {id, state: String(x.s == null ? '' : x.s), attrs: obj(x.a)};
	});
	const changed = obj(e.c);
	Object.keys(changed).forEach((id) => {
		const old = out[id];
		if (!old) return;
		const plus = obj(obj(changed[id])['+']) as Compressed;
		const minus = obj(obj(changed[id])['-']);
		const attrs = {...old.attrs, ...obj(plus.a)};
		if (Array.isArray(minus.a)) minus.a.forEach((k) => { delete attrs[String(k)]; });
		out[id] = {id, state: plus.s == null ? old.state : String(plus.s), attrs};
	});
	if (Array.isArray(e.r)) e.r.forEach((id) => { delete out[String(id)]; });
	return out;
}

/** The entity's name as HA shows it. */
export function haName (e: HaEntity): string {
	const n = e.attrs.friendly_name;
	return typeof n === 'string' && n.trim() ? n.trim() : e.id;
}

const NO_VALUE = ['unavailable', 'unknown', ''];

/** The entity's value as one short text: a number with its unit, On / Off, an event's type, else HA's own state word. */
export function haValue (e: HaEntity): string {
	if (NO_VALUE.indexOf(e.state) !== -1) return '–';
	if (haDomain(e.id) === 'event') return typeof e.attrs.event_type === 'string' ? e.attrs.event_type : '–';
	if (e.state === 'on' || e.state === 'off') return td(e.state === 'on' ? 'ha.on' : 'ha.off');
	const unit = typeof e.attrs.unit_of_measurement === 'string' ? e.attrs.unit_of_measurement : '';
	const n = Number(e.state);
	const value = isFinite(n) && /\.\d{2,}$/.test(e.state) ? String(Math.round(n * 10) / 10) : e.state;
	return unit ? value + (unit === '%' ? '%' : ' ' + unit) : value;
}

/** The lines under the clock: "Name value", three to a line, like the weather line. */
export function clockLines (chosen: string[], states: HaStates): string[] {
	const parts = chosen.filter((id) => states[id]).map((id) => `${haName(states[id])} ${haValue(states[id])}`);
	const lines: string[] = [];
	for (let i = 0; i < parts.length; i += 3) lines.push(parts.slice(i, i + 3).join('  ·  '));
	return lines;
}

/** Which entities each place offers (keeps the lists short in a big HA). Locks and alarms are left out of the row on purpose:
 *  one press on the remote should never open a door. */
export const LIST_DOMAINS: Record<HaList, readonly string[]> = {
	clock: ['sensor', 'binary_sensor', 'input_number', 'input_select', 'input_text', 'input_boolean', 'counter', 'person', 'climate', 'cover', 'lock'],
	row: ['light', 'switch', 'fan', 'input_boolean', 'scene', 'script', 'button', 'input_button', 'cover', 'media_player', 'vacuum', 'automation'],
	notify: ['binary_sensor', 'event', 'sensor', 'input_boolean', 'input_select', 'switch', 'cover', 'lock', 'alarm_control_panel', 'person', 'vacuum', 'camera']
};

/** The service OK on a row tile calls: [domain, service]. */
export function tileService (e: HaEntity): [string, string] {
	const d = haDomain(e.id);
	if (d === 'scene' || d === 'script') return [d, 'turn_on'];
	if (d === 'button' || d === 'input_button') return [d, 'press'];
	if (d === 'cover') return ['cover', 'toggle'];
	if (d === 'media_player') return ['media_player', 'media_play_pause'];
	if (d === 'vacuum') return ['vacuum', e.state === 'cleaning' ? 'return_to_base' : 'start'];
	return ['homeassistant', 'toggle'];
}

export const HA_TILE = 'ha:';

function glyphFor (domain: string): GlyphName {
	if (domain === 'light') return 'bulb';
	if (domain === 'scene') return 'scene';
	if (domain === 'cover') return 'blinds';
	if (domain === 'script' || domain === 'button' || domain === 'input_button' || domain === 'media_player') return 'play';
	return 'power';
}

/** Entities whose state is only the time they were last used: their tiles show no state line. */
const STATELESS = ['scene', 'button', 'input_button'];

/** A home-row tile for the entity: its name, an icon for its kind and its state on the line under the name; greyed out
 *  while HA has not said anything about it (not connected yet) or says it is unavailable. ("unknown" is a scene or a
 *  button never used yet: it still works.) */
export function haTile (id: string, states: HaStates): TileModel {
	const e = states[id];
	return {
		key: HA_TILE + id,
		label: e ? haName(e) : id,
		glyph: glyphFor(haDomain(id)),
		note: STATELESS.indexOf(haDomain(id)) !== -1 ? undefined : e ? haValue(e) : '–',
		disconnected: !e || e.state === 'unavailable'
	};
}

const ON_ONLY = ['binary_sensor', 'input_boolean', 'switch'];

/** Does this change deserve a pop-up? A real state change (not an attribute), not to or from "unavailable", and for on/off
 *  entities only the switch to On. An event entity's state is the time of its last event, so every new event counts. */
export function shouldNotify (before: HaEntity | undefined, after: HaEntity): boolean {
	if (!before || before.state === after.state) return false;
	const d = haDomain(after.id);
	if (d === 'camera' || NO_VALUE.indexOf(after.state) !== -1) return false;
	if (d !== 'event' && NO_VALUE.indexOf(before.state) !== -1) return false;
	return ON_ONLY.indexOf(d) !== -1 ? after.state === 'on' : true;
}

/** The picture for a pop-up: the first camera in the pop-up list (its `entity_picture` carries a short-lived token that HA
 *  renews, so the address is read from the latest state). '' when there is none. */
export function cameraUrl (setup: HaSetup, states: HaStates): string {
	for (let i = 0; i < setup.notify.length; i++) {
		const e = states[setup.notify[i]];
		const pic = e && haDomain(e.id) === 'camera' ? e.attrs.entity_picture : '';
		if (typeof pic === 'string' && pic.indexOf('/api/') === 0) return setup.url + pic;
	}
	return '';
}
