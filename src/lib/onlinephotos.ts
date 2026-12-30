// Online photos (Settings -> Wallpaper -> "Slideshow: online photos"): pictures from a free online provider, with no account or key
// (p59: the provider is a Wallpaper row: wallhaven.cc, Picsum (Unsplash photos) or the Bing daily-picture archive).
// Wallhaven: only safe-for-work pictures from the General category, exactly 1920x1080 (the size Hearth draws).
// Pure code (no imports, no network): storage.ts reads the category list from here, and the tests run it as it is.
// PR #75 (meron1122) was the start; p57c changed the way pictures are fetched (lib/onlinesource.ts: prefetch, cache).

export const ONLINE_CATEGORIES: readonly string[] = ['all', 'nature', 'landscape', 'mountains', 'forest', 'ocean', 'space', 'city', 'architecture', 'animals', 'cars', 'abstract', 'minimalism'];
export const DEFAULT_ONLINE_CATEGORY = 'nature';
/** p59: where the online photos come from (saved as `onlineProvider`; ids are permanent). */
export const ONLINE_PROVIDERS: readonly string[] = ['all', 'wallhaven', 'picsum', 'bing', 'wordpress', 'minimalistic'];          // p59d: 'all' = a random one of the providers for each list (first in the row; the default stays wallhaven)
export const DEFAULT_ONLINE_PROVIDER = 'wallhaven';
/** The source key the slideshow and the picture cache use: the category for wallhaven (as before p59, so kept pictures still fit),
 *  the provider's id for the providers without categories. */
export function onlineSourceKey (provider: string, category: string): string {
	if (provider === 'all') return ANY_SOURCE;          // p59d: no category (the category row is hidden), every provider
	return provider === 'picsum' || provider === 'bing' || provider === 'wordpress' || provider === 'minimalistic' ? provider : category;
}
/** p59d: the source key of provider *All (shuffled)*; its parts are wallhaven's random category ('all'), 'picsum', 'bing', 'wordpress' and 'minimalistic'. */
export const ANY_SOURCE = 'any';
const ANY_PARTS: readonly string[] = ['all', 'picsum', 'bing', 'wordpress', 'minimalistic'];
/** The parts of *All (shuffled)* in a random order (the first is tried first, the others only when it fails). */
export function anyOrder (): string[] { return shuffled(ANY_PARTS.slice()); }
/** Tries `attempt` for each part in turn until one works; rejects with the last error when none does. `failed` is told about each part that fails. */
export function tryInOrder<T> (order: string[], attempt: (part: string) => Promise<T>, failed?: (part: string, e: Error) => void): Promise<T> {
	const go = (n: number, last: Error | null): Promise<T> => {
		if (n >= order.length) return Promise.reject(last || new Error('no pictures found'));
		return attempt(order[n]).then((v) => v, (e: Error) => { if (failed) failed(order[n], e); return go(n + 1, e); });
	};
	return go(0, null);
}
/** Which provider a picture address belongs to: 'wallhaven', 'picsum', 'bing' or 'wordpress'. */
export function hostOfUrl (url: string): string {
	return url.indexOf('https://picsum.photos/') === 0 ? 'picsum' : url.indexOf('https://bing.npanuhin.me/') === 0 ? 'bing' : url.indexOf('https://pd.w.org/') === 0 ? 'wordpress' : url.indexOf(MINIMALISTIC_BASE) === 0 ? 'minimalistic' : 'wallhaven';
}
/** The file name a picture is saved under in the Wallpapers folder (p59d), or '' when the address is not one of our hosts' picture
 *  addresses (nothing else is ever put into a shell command). The same picture always gets the same name, so saving twice makes no copy. */
export function savedPictureName (url: string): string {
	if (typeof url !== 'string' || url.indexOf('..') !== -1) return '';
	let m = /^https:\/\/w\.wallhaven\.cc\/full\/[A-Za-z0-9/_.-]+\/([A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:jpg|jpeg|png))$/.exec(url);
	if (m) return m[1];
	m = /^https:\/\/picsum\.photos\/id\/([0-9]{1,6})\/1920\/1080\.jpg$/.exec(url);
	if (m) return 'picsum-' + m[1] + '.jpg';
	m = /^https:\/\/bing\.npanuhin\.me\/[A-Za-z]{2,3}\/[A-Za-z]{2,3}\/([0-9]{4}-[0-9]{2}-[0-9]{2})\.jpg$/.exec(url);
	if (m) return 'bing-' + m[1] + '.jpg';
	m = /^https:\/\/pd\.w\.org\/([0-9]{4})\/([0-9]{2})\/([A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:jpg|jpeg|png))$/.exec(url);
	if (m) return 'wordpress-' + m[1] + '-' + m[2] + '-' + m[3];
	if (url.indexOf(MINIMALISTIC_BASE) === 0 && MINIMALISTIC_NAME_RE.test(url.slice(MINIMALISTIC_BASE.length))) return 'minimalistic-' + url.slice(MINIMALISTIC_BASE.length);
	return '';
}
/** Pictures bigger than this are skipped (a 1080p photo is usually 0.3-4 MB; a huge one decodes slowly and fills the memory). */
export const MAX_PICTURE_BYTES = 6000000;

/** One page (24 pictures) of a random search for the category. */
export function searchUrl (category: string): string {
	return 'https://wallhaven.cc/api/v1/search?q=' + encodeURIComponent(category) + '&categories=100&purity=100&resolutions=1920x1080&sorting=random';
}

/** The picture addresses in a search reply; only https files on wallhaven's own image host are kept, and pictures the reply
 *  says are bigger than `MAX_PICTURE_BYTES` are left out (a missing size is accepted: the download checks it again). */
export function parsePhotos (text: string): string[] {
	try {
		const data = JSON.parse(text).data;
		if (!Array.isArray(data)) return [];
		const out: string[] = [];
		for (let i = 0; i < data.length; i++) {
			const d = data[i];
			const path = d ? d.path : null;
			if (typeof path !== 'string' || !/^https:\/\/w\.wallhaven\.cc\/full\/[A-Za-z0-9/_.-]+$/.test(path)) continue;
			if (typeof d.file_size === 'number' && d.file_size > MAX_PICTURE_BYTES) continue;
			out.push(path);
		}
		return out;
	} catch { return []; }
}

/** Picsum (picsum.photos, Unsplash photos): one page of its list (100 pictures; about a thousand exist). Each picture is asked for at 1920x1080. */
export function picsumListUrl (page: number): string {
	return 'https://picsum.photos/v2/list?page=' + Math.max(1, Math.floor(page)) + '&limit=100';
}

/** The picture addresses in a Picsum list reply (only numeric ids; pictures smaller than 1280x720 are left out). */
export function parsePicsum (text: string): string[] {
	try {
		const data = JSON.parse(text);
		if (!Array.isArray(data)) return [];
		const out: string[] = [];
		for (let i = 0; i < data.length; i++) {
			const d = data[i];
			const id = d ? d.id : null;
			if (typeof id !== 'string' || !/^[0-9]{1,6}$/.test(id)) continue;
			if (typeof d.width === 'number' && typeof d.height === 'number' && (d.width < 1280 || d.height < 720)) continue;
			out.push('https://picsum.photos/id/' + id + '/1920/1080.jpg');
		}
		return out;
	} catch { return []; }
}

/** The Bing daily-picture archive (npanuhin/Bing-Wallpaper-Archive, MIT; the pictures belong to their owners, Microsoft allows them as wallpaper):
 *  the list of one year, US edition. */
export function bingYearUrl (year: number): string {
	return 'https://bing.npanuhin.me/US-en.' + Math.floor(year) + '.min.json';
}

/** The picture addresses in a Bing archive reply (only the archive's own https .jpg files). */
export function parseBing (text: string): string[] {
	try {
		const data = JSON.parse(text);
		if (!Array.isArray(data)) return [];
		const out: string[] = [];
		for (let i = 0; i < data.length; i++) {
			const url = data[i] ? data[i].url : null;
			if (typeof url !== 'string' || !/^https:\/\/bing\.npanuhin\.me\/[A-Za-z]{2,3}\/[A-Za-z]{2,3}\/[0-9]{4}-[0-9]{2}-[0-9]{2}\.jpg$/.test(url)) continue;
			out.push(url);
		}
		return out;
	} catch { return []; }
}

/** WordPress Photo Directory (wordpress.org/photos, CC0): one page of 50 photos with featured media embedded (no separate media requests). */
export function wordpressListUrl (page: number): string {
	return 'https://wordpress.org/photos/wp-json/wp/v2/photos?per_page=50&page=' + Math.max(1, Math.floor(page)) + '&_embed=1';
}

const WP_URL_RE = /^https:\/\/pd\.w\.org\/[0-9]{4}\/[0-9]{2}\/[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:jpg|jpeg|png)$/;

/** The picture addresses in a WordPress Photo Directory reply: landscape only (width > height), at least 1920x1080,
 *  preferring the 2048px size when it qualifies, skipping files over `MAX_PICTURE_BYTES` and non-pd.w.org addresses. */
export function parseWordpress (text: string): string[] {
	try {
		const data = JSON.parse(text);
		if (!Array.isArray(data)) return [];
		const out: string[] = [];
		for (let i = 0; i < data.length; i++) {
			const d = data[i];
			const emb = d && d._embedded ? d._embedded['wp:featuredmedia'] : null;
			const media = Array.isArray(emb) ? emb[0] : null;
			const details = media && media.media_details ? media.media_details : null;
			if (!details) continue;
			let url = '';
			const s2048 = details.sizes ? details.sizes['2048x2048'] : null;
			if (s2048 && typeof s2048.source_url === 'string' && typeof s2048.width === 'number' && typeof s2048.height === 'number' &&
				s2048.width > s2048.height && s2048.width >= 1920 && s2048.height >= 1080 &&
				!(typeof s2048.filesize === 'number' && s2048.filesize > MAX_PICTURE_BYTES)) {
				url = s2048.source_url;
			} else if (typeof media.source_url === 'string' && typeof details.width === 'number' && typeof details.height === 'number' &&
				details.width > details.height && details.width >= 1920 && details.height >= 1080 &&
				!(typeof details.filesize === 'number' && details.filesize > MAX_PICTURE_BYTES)) {
				url = media.source_url;
			}
			if (!url || url.indexOf('..') !== -1 || !WP_URL_RE.test(url)) continue;
			out.push(url);
		}
		return out;
	} catch { return []; }
}

/** Minimalistic Wallpaper Collection (DenverCoder1, GitHub): the file list of its `images` folder (one reply names every picture).
 *  The pictures belong to their artists; Hearth ships none of them. */
export const MINIMALISTIC_LIST_URL = 'https://api.github.com/repos/DenverCoder1/minimalistic-wallpaper-collection/git/trees/main%3Aimages';
const MINIMALISTIC_BASE = 'https://raw.githubusercontent.com/DenverCoder1/minimalistic-wallpaper-collection/main/images/';
const MINIMALISTIC_NAME_RE = /^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:jpg|jpeg|png)$/;

/** The picture addresses in the list reply (plain file names only; files over `MAX_PICTURE_BYTES` are left out). */
export function parseMinimalistic (text: string): string[] {
	try {
		const tree = JSON.parse(text).tree;
		if (!Array.isArray(tree)) return [];
		const out: string[] = [];
		for (let i = 0; i < tree.length; i++) {
			const d = tree[i];
			const path = d ? d.path : null;
			if (typeof path !== 'string' || path.indexOf('..') !== -1 || !MINIMALISTIC_NAME_RE.test(path)) continue;
			if (typeof d.size === 'number' && d.size > MAX_PICTURE_BYTES) continue;
			out.push(MINIMALISTIC_BASE + path);
		}
		return out;
	} catch { return []; }
}

/** A copy of the list in random order. */
export function shuffled (list: string[]): string[] {
	const a = list.slice();
	for (let i = a.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		const t = a[i]; a[i] = a[j]; a[j] = t;
	}
	return a;
}

/** The address of the next list to read for the source (a random page or year), and how to read it. */
function listFor (source: string): {url: string; parse: (text: string) => string[]; mix: boolean} {
	if (source === 'picsum') return {url: picsumListUrl(1 + Math.floor(Math.random() * 10)), parse: parsePicsum, mix: true};
	if (source === 'bing') {
		const now = new Date().getFullYear();
		return {url: bingYearUrl(2018 + Math.floor(Math.random() * (now - 2018 + 1))), parse: parseBing, mix: true};          // 2018 on: the older ones are lower quality
	}
	if (source === 'wordpress') return {url: wordpressListUrl(1 + Math.floor(Math.random() * 200)), parse: parseWordpress, mix: true};
	if (source === 'minimalistic') return {url: MINIMALISTIC_LIST_URL, parse: parseMinimalistic, mix: true};
	if (source === 'all') {          // p59c: a random one of the categories for each list
		const cats = ONLINE_CATEGORIES.filter((c) => c !== 'all');
		return {url: searchUrl(cats[Math.floor(Math.random() * cats.length)]), parse: parsePhotos, mix: false};
	}
	return {url: searchUrl(source), parse: parsePhotos, mix: false};
}

const queues: Record<string, string[]> = {};          // p59d: one list per source (the three parts of *All (shuffled)* each keep theirs)

/** The next picture address for the source (a wallhaven category, 'picsum', 'bing', 'wordpress' or 'minimalistic'): from the list read last, or from a new random list
 *  once that one is used up (wallhaven: one request per 24 pictures, far under its 45 per minute). */
export function nextOnlinePhoto (source: string, fetchText: (url: string) => Promise<string>): Promise<string> {
	const ready = queues[source] ? queues[source].shift() : undefined;
	if (ready) return Promise.resolve(ready);
	const l = listFor(source);
	return fetchText(l.url).then((text) => {
		const parsed = l.parse(text);
		const list = l.mix ? shuffled(parsed) : parsed;
		if (!list.length) throw new Error('no pictures found');
		queues[source] = list.slice(1);
		return list[0];
	});
}

/** Minutes to wait before asking again after `failures` failed tries in a row: 1, 2, 5, then every 10 (a TV without internet is not asked often). */
export function retryDelayMs (failures: number): number {
	const steps = [60000, 120000, 300000, 600000];
	return steps[Math.min(Math.max(failures, 1), steps.length) - 1];
}
