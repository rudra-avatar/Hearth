// Online photos (Settings → Wallpaper → "Slideshow: online photos"): pictures from wallhaven.cc's public search, with no
// account or key. Only safe-for-work pictures from the General category, exactly 1920x1080 (the size Hearth draws).
// No imports, so storage.ts can read the category list without pulling in the network code.

export const ONLINE_CATEGORIES: readonly string[] = ['nature', 'landscape', 'mountains', 'forest', 'ocean', 'space', 'city', 'architecture', 'animals', 'cars', 'abstract', 'minimalism'];
export const DEFAULT_ONLINE_CATEGORY = 'nature';

/** One page (24 pictures) of a random search for the category. */
export function searchUrl (category: string): string {
	return 'https://wallhaven.cc/api/v1/search?q=' + encodeURIComponent(category) + '&categories=100&purity=100&resolutions=1920x1080&sorting=random';
}

/** The picture addresses in a search reply; only https files on wallhaven's own image host are kept. */
export function parsePhotos (text: string): string[] {
	try {
		const data = JSON.parse(text).data;
		if (!Array.isArray(data)) return [];
		return data.map((d) => (d ? d.path : null)).filter((p): p is string => typeof p === 'string' && /^https:\/\/w\.wallhaven\.cc\/full\/[A-Za-z0-9/_.-]+$/.test(p));
	} catch { return []; }
}

let queue: string[] = [];
let queueFor = '';

/** The next picture for the category: from the page read last, or from a new random page once that one is used up
 *  (one request per 24 pictures, far under the service's 45 per minute). */
export function nextOnlinePhoto (category: string, fetchText: (url: string) => Promise<string>): Promise<string> {
	if (queueFor !== category) { queue = []; queueFor = category; }
	const ready = queue.shift();
	if (ready) return Promise.resolve(ready);
	return fetchText(searchUrl(category)).then((text) => {
		const list = parsePhotos(text);
		if (!list.length) throw new Error('no pictures found');
		if (queueFor === category) queue = list.slice(1);
		return list[0];
	});
}
