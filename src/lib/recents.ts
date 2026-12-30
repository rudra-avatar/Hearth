import {SYSTEM_APP} from '../config/constants';
import {exec, shellQuote} from './apps';
import {log} from './log';
import {readRecent} from './recency';
import {mergeSeen, readSeen, writeSeen, type BootSeen} from './recentsboot';
import {markClosed, ownRecents, readClosed, writeClosed} from './recentsown';

/** Recent apps through the TV's own services (root, via the Homebrew Channel's shell): the idea of the Back-key panel
 *  comes from a community contribution; the code is Hearth's own. */
export interface RecentApp {
	id: string;
	title: string;
}

const SELF = 'tld.my.customlauncher';
const SKIP = [SELF, SYSTEM_APP.lgHome, 'com.tvweb.home'];
const ID_RE = /^[A-Za-z0-9._-]+$/;

function lunaCmd (uri: string, payload: object): string {
	return `luna-send -n 1 ${uri} ${shellQuote(JSON.stringify(payload))}`;
}

function lunaJson (uri: string, payload: object = {}): Promise<any> {
	return exec(lunaCmd(uri, payload), 8000).then((out) => { try { return JSON.parse(out); } catch { return null; } });
}

/** L1b: the last list read, kept in memory only, so the panel can draw at once while the fresh list is read. */
let lastList: RecentApp[] | null = null;
export function cachedRecents (): RecentApp[] | null { return lastList; }

/** F5: apps opened through Hearth in this page (the page never outlives a boot), and the last set saved. */
const openedHere: string[] = [];
let kept: BootSeen | null = null;
export function noteOpenedSinceBoot (id: string): void { if (openedHere.indexOf(id) === -1) openedHere.push(id); }

type Running = {id: string; appType?: string}[];

/** F5: the apps seen since this boot and the apps running now, in one shell call. `seen` is null when the boot id or the
 *  running list cannot be read: nothing is filtered then. */
export function seenSinceBoot (): Promise<{run: Running | null; seen: string[] | null}> {
	const none = {run: null, seen: null};
	return exec(`cat /proc/sys/kernel/random/boot_id; ${lunaCmd('luna://com.webos.applicationManager/running', {})}`, 8000).then((out) => {
		const cut = out.indexOf('\n');
		const boot = out.slice(0, Math.max(0, cut)).trim();
		let run: Running | null = null;
		try { const r = JSON.parse(out.slice(cut + 1)); if (r && r.returnValue !== false && Array.isArray(r.running)) run = r.running; } catch { /* no list */ }
		if (!/^[0-9a-f-]{36}$/.test(boot) || !run) return {run, seen: null};
		kept = mergeSeen(kept || readSeen(), boot, openedHere.concat(run.map((a) => a.id)));
		writeSeen(kept);
		return {run, seen: kept.ids};
	}, () => none);
}

/** The apps the TV lists as recent, newest first, without Hearth, LG Home and apps from before a reboot. Rejects with a plain reason. */
export function listRecents (known: RecentApp[] = []): Promise<RecentApp[]> {
	const boot = seenSinceBoot();          // F5: read alongside the list, so the panel waits no longer
	return lunaJson('luna://com.webos.service.recent/listRecents').then(
		(r) => {
			if (!r || r.returnValue === false || !Array.isArray(r.recentsAppList)) {
				// p52j (#69): webOS 4.4 has no recent service (errorCode -1): build the list from Hearth's own history and the running apps
				if (!known.length) throw new Error('The TV did not list its recent apps');
				log(`recents: the TV service gave no list (${r ? 'returnValue ' + r.returnValue + ', errorCode ' + r.errorCode : 'no answer'}), using Hearth's own list`);
				return boot.then(({run, seen}) => {
					const history = readRecent().filter((id) => !seen || seen.indexOf(id) !== -1);
					const list = ownRecents(history, run ? run.map((a) => a.id) : [], known, readClosed(), SKIP.concat([SELF]));
					log(`recents: own list ${list.length} apps (history ${readRecent().length}, running ${run ? run.length : 'unknown'}, closed marks ${readClosed().length})`);
					lastList = list;
					return list;
				});
			}
			const seen: Record<string, boolean> = {};
			const apps: RecentApp[] = [];
			r.recentsAppList.forEach((a: any) => {
				const id = a && typeof a.appId === 'string' ? a.appId : '';
				if (!id || seen[id] || !ID_RE.test(id) || SKIP.indexOf(id) !== -1) return;
				seen[id] = true;
				apps.push({id, title: String(a.title || id)});
			});
			return boot.then(({seen: since}) => {
				const list = since ? apps.filter((a) => since.indexOf(a.id) !== -1) : apps;
				log(`recents: ${apps.length} from the TV, ${since ? apps.length - list.length + ' from before this boot left out' : 'boot filter not available'}`);
				lastList = list;
				return list;
			});
		},
		() => { lastList = null; throw new Error('Recent apps needs the Homebrew Channel (a rooted TV)'); }
	);
}

function running (): Promise<{id: string; appType?: string}[] | null> {
	return lunaJson('luna://com.webos.applicationManager/running').then((r) => (r && r.returnValue !== false && Array.isArray(r.running) ? r.running : null));
}

/** Closes the given apps (web apps are killed, the rest closed by id), waits until they are gone, then drops them from the
 *  recent list. Rejects when the TV would not close one. */
export function closeRecents (ids: string[]): Promise<void> {
	if (lastList) lastList = lastList.filter((a) => ids.indexOf(a.id) === -1);
	const refuse = (): never => { throw new Error('The TV would not close it'); };
	const gone = (tries: number): Promise<void> => running().then((run) => {
		if (!run) return refuse();
		if (!run.some((a) => ids.indexOf(a.id) !== -1)) return undefined;
		if (!tries) return refuse();
		return new Promise<void>((r) => window.setTimeout(r, 200)).then(() => gone(tries - 1));
	});
	return running().then((run) => {
		if (!run) return refuse();
		const cmds = run.filter((a) => ids.indexOf(a.id) !== -1).map((a) => a.appType === 'web'
			? lunaCmd('luna://com.palm.webappmanager/killApp', {appId: a.id})
			: lunaCmd('luna://com.webos.applicationManager/closeByAppId', {id: a.id}));
		return cmds.length ? exec(cmds.join('; ') + '; true', 15000).then(() => undefined) : undefined;
	}).then(() => gone(10)).then(() => { writeClosed(markClosed(readClosed(), ids)); return exec(ids.map((id) => lunaCmd('luna://com.webos.service.recent/removeRecent', {appId: id})).join('; ') + '; true', 15000); }).then(() => undefined);          // p52j: the closed mark is what keeps the own list (TVs without the recent service) from showing it again
}
