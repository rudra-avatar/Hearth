// p52j (#69, 2.2.1): Recent apps panel on TVs without `com.webos.service.recent` (webOS 4.4: listRecents answers errorCode -1).
// Fallback list built from Hearth's own data: the tiles opened through Hearth (the "recent order" list `customlauncher-recent-order`, newest
// first), then the apps the TV reports as running that Hearth did not start (opened with a remote button), both limited to installed apps
// (the app list), minus Hearth and LG Home. Closing from the panel stops the app (as before) and puts it on a small "closed" list kept
// here; an app leaves that list when it is opened again (through Hearth, or seen running). Pure functions plus one small storage key.
// Idea and the first sketch: issue #69; the code is Hearth's own.

export const CLOSED_KEY = 'hearth-recents-closed-v1';
export const OWN_MAX = 10;
export const CLOSED_MAX = 60;

export interface OwnApp {
	id: string;
	title: string;
}

/** `history`: tile keys, newest first. `running`: ids of running apps. `known`: installed apps. `closed`: ids closed from the panel. `skip`: never listed. */
export function ownRecents (history: string[], running: string[], known: OwnApp[], closed: string[], skip: string[], max: number = OWN_MAX): OwnApp[] {
	const title: Record<string, string> = {};
	known.forEach((a) => { title[a.id] = a.title; });
	const hidden: Record<string, boolean> = {};
	closed.forEach((id) => { hidden[id] = true; });
	const live: Record<string, boolean> = {};
	running.forEach((id) => { live[id] = true; });
	const seen: Record<string, boolean> = {};
	skip.forEach((id) => { seen[id] = true; });
	const out: OwnApp[] = [];
	const add = (id: string) => {
		if (seen[id] || title[id] === undefined || out.length >= max) return;
		seen[id] = true;
		out.push({id, title: title[id] || id});
	};
	// a running app was opened again after it was closed: it counts as open (the closed mark is not applied)
	history.forEach((id) => { if (!hidden[id] || live[id]) add(id); });
	running.forEach((id) => add(id));
	return out;
}

export function readClosed (): string[] {
	try {
		const parsed = JSON.parse(localStorage.getItem(CLOSED_KEY) || '[]');
		return Array.isArray(parsed) ? parsed.filter((k) => typeof k === 'string' && k.length <= 200).slice(0, CLOSED_MAX) : [];
	} catch { return []; }
}

export function writeClosed (list: string[]): void {
	try { localStorage.setItem(CLOSED_KEY, JSON.stringify(list)); }
	catch { /* no storage: a closed app may show again in the fallback list */ }
}

export function markClosed (list: string[], ids: string[]): string[] {
	return ids.concat(list.filter((k) => ids.indexOf(k) === -1)).slice(0, CLOSED_MAX);
}

export function markOpenedAgain (list: string[], id: string): string[] {
	return list.indexOf(id) === -1 ? list : list.filter((k) => k !== id);
}
