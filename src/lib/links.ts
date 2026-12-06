// Web shortcuts (2.2.x p3): a Home tile that opens a web address in the LG browser. Pure helpers (no UI, no TV): the address
// check, the title taken from the host name, the saved list and the launch call. Fetching the icon: linkfetch.ts.
// A shortcut is saved as {id, url, title, iconData?}; its tile is an app entry with the id `link:<code>`, so the order, hide,
// favourites and name/icon edit of the Apps tab all work on it.

import type {AppEntry} from './apps';
import {MAX_SOURCE_NAME} from './sourceicons';

export const BROWSER_APP = 'com.webos.app.browser';
/** The bundled browser icon: used while nothing else is known and whenever no icon could be fetched. */
export const DEFAULT_LINK_ICON = 'icons/apps/com.webos.app.browser.png';
export const MAX_LINKS = 40;
export const MAX_URL = 500;
const ICON_MAX_CHARS = 150000;

export interface LinkShortcut {
	/** `link:` + a short code, never changed */
	id: string;
	/** a full address, https:// or http:// */
	url: string;
	title: string;
	/** `data:image/png;base64,...` picture; empty = the default browser icon */
	iconData: string;
}

/** The characters shell scripts may receive (same set as probelinkcmd.ts `safeUrl`). */
const SAFE_URL = /^https?:\/\/[A-Za-z0-9._~:/?#[\]@!$&()*+,;=%-]+$/;

export const isLinkId = (id: string): boolean => /^link:[a-z0-9]{3,16}$/.test(id);

/** What the user typed, made into an address: https:// is added when missing. '' when it cannot be used. */
export function normalizeUrl (input: string): string {
	let u = String(input || '').trim();
	if (!u || /\s/.test(u)) return '';
	const scheme = /^([a-z][a-z0-9+.-]*):(\/\/)?/i.exec(u);
	if (scheme && scheme[2]) { if (!/^https?$/i.test(scheme[1])) return ''; }
	else if (scheme && !/^[^/:]+:\d/.test(u)) return '';        // mailto:, javascript: ... (but `host:8080` is an address)
	else u = 'https://' + u;
	if (u.length > MAX_URL || !SAFE_URL.test(u)) return '';
	const host = /^https?:\/\/([^/?#]*)/i.exec(u);
	if (!host || !/[A-Za-z0-9]/.test(host[1].replace(/^[^@]*@/, ''))) return '';
	return u;
}

const SECOND_LEVEL = ['co', 'com', 'org', 'net', 'gov', 'edu', 'ac', 'or', 'ne', 'go'];

/** The title suggested from the host name (user 2026-11-13): no http(s), no www, no domain ending, so https://www.uber.in gives
 *  `uber` and https://news.bbc.co.uk gives `bbc`; an address or a name without a dot stays as it is. The user can edit it. */
export function hostTitle (url: string): string {
	let host = String(url || '').replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').replace(/[/?#].*$/, '').replace(/^[^@]*@/, '').replace(/:\d+$/, '').toLowerCase();
	if (!host) return '';
	if (/^[\d.]+$/.test(host) || host.indexOf(':') !== -1 || host.indexOf('.') === -1) return host.slice(0, MAX_SOURCE_NAME);
	const labels = host.split('.').filter(Boolean);
	if (labels.length > 2 && labels[0] === 'www') labels.shift();
	if (labels.length >= 2) {
		const tld = labels.pop() as string;
		if (labels.length >= 2 && tld.length === 2 && SECOND_LEVEL.indexOf(labels[labels.length - 1]) !== -1) labels.pop();     // co.uk, com.au ...
	}
	host = labels[labels.length - 1] || host;
	return host.slice(0, MAX_SOURCE_NAME);
}

/** A new id that no saved shortcut has. */
export function newLinkId (existing: LinkShortcut[], random: () => number = Math.random): string {
	const taken: Record<string, boolean> = {};
	existing.forEach((l) => { taken[l.id] = true; });
	for (let i = 0; i < 50; i++) {
		const id = 'link:' + (Math.floor(random() * 2176782336) + 60466176).toString(36).slice(0, 6);
		if (!taken[id] && isLinkId(id)) return id;
	}
	return 'link:' + String(Date.now()).slice(-8);
}

/** The saved list as read back: bad entries dropped, names cut, pictures checked (unknown or too big = default icon). */
export function cleanLinks (raw: unknown): LinkShortcut[] {
	const out: LinkShortcut[] = [];
	if (!Array.isArray(raw)) return out;
	const seen: Record<string, boolean> = {};
	for (const e of raw as unknown[]) {
		if (out.length >= MAX_LINKS) break;
		if (!e || typeof e !== 'object') continue;
		const r = e as Record<string, unknown>;
		const id = typeof r.id === 'string' ? r.id : '';
		const url = typeof r.url === 'string' ? r.url : '';
		if (!isLinkId(id) || seen[id] || url.length > MAX_URL || !SAFE_URL.test(url)) continue;
		const title = (typeof r.title === 'string' ? r.title.trim() : '').slice(0, MAX_SOURCE_NAME) || hostTitle(url) || url.slice(0, MAX_SOURCE_NAME);
		const iconData = typeof r.iconData === 'string' && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(r.iconData) && r.iconData.length <= ICON_MAX_CHARS ? r.iconData : '';
		seen[id] = true;
		out.push({id, url, title, iconData});
	}
	return out;
}

/** The shortcut as an app of the Home row. */
export function linkApp (l: LinkShortcut): AppEntry {
	return {id: l.id, title: l.title, iconUrl: l.iconData || DEFAULT_LINK_ICON};
}

/** The launch call for a shortcut (same call the TV took in test 70: browser + `target`). */
export function linkLaunch (l: Pick<LinkShortcut, 'url'>): {id: string; params: {target: string}} {
	return {id: BROWSER_APP, params: {target: l.url}};
}

/** The list with one shortcut added or replaced (by id). */
export function putLink (list: LinkShortcut[], link: LinkShortcut): LinkShortcut[] {
	const at = list.findIndex((l) => l.id === link.id);
	return cleanLinks(at === -1 ? list.concat([link]) : list.map((l, i) => (i === at ? link : l)));
}

export const removeLink = (list: LinkShortcut[], id: string): LinkShortcut[] => list.filter((l) => l.id !== id);
