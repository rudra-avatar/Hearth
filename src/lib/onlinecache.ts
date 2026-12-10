// p57c: the online photo slideshow keeps pictures in the web view's own database (IndexedDB), so no root and no file is needed:
// `ready` = the picture fetched in advance (shown next, once), `last` = the picture shown last (used when nothing newer is kept).
// Every call is safe: no database, a refusal or a full disk answers "nothing" and never throws.

const DB_NAME = 'hearth-online-v1';
const STORE = 'pictures';

export interface KeptPicture {category: string; blob: Blob; url: string}          // p59d: `url` = where the picture came from ('' for one kept before p59d)

function open (): Promise<IDBDatabase> {
	return new Promise<IDBDatabase>((resolve, reject) => {
		try {
			const idb = typeof indexedDB !== 'undefined' ? indexedDB : null;
			if (!idb) { reject(new Error('no IndexedDB')); return; }
			const req = idb.open(DB_NAME, 1);
			req.onupgradeneeded = () => { try { req.result.createObjectStore(STORE); } catch { /* exists */ } };
			req.onsuccess = () => resolve(req.result);
			req.onerror = () => reject(new Error('IndexedDB refused'));
			req.onblocked = () => reject(new Error('IndexedDB blocked'));
		} catch (e) { reject(e); }
	});
}

function run<T> (mode: 'readonly' | 'readwrite', work: (store: IDBObjectStore) => IDBRequest | null): Promise<{ok: boolean; value: T | null}> {
	return open().then((db) => new Promise<{ok: boolean; value: T | null}>((resolve) => {
		let value: unknown = null;
		const end = (ok: boolean): void => { try { db.close(); } catch { /* ignore */ } resolve({ok, value: value as T | null}); };
		try {
			const tx = db.transaction(STORE, mode);
			const req = work(tx.objectStore(STORE));
			if (req) req.onsuccess = () => { value = req.result; };
			tx.oncomplete = () => end(true);
			tx.onerror = () => end(false);
			tx.onabort = () => end(false);
		} catch { end(false); }
	})).catch(() => ({ok: false, value: null}));
}

export type Slot = 'ready' | 'last';

export function readKept (slot: Slot): Promise<KeptPicture | null> {
	return run<{category?: unknown; blob?: unknown; url?: unknown}>('readonly', (s) => s.get(slot)).then((r) => {
		const v = r.value;
		if (!v || typeof v.category !== 'string' || !v.blob || typeof (v.blob as Blob).size !== 'number' || (v.blob as Blob).size < 1000) return null;
		return {category: v.category, blob: v.blob as Blob, url: typeof v.url === 'string' ? v.url : ''};
	});
}

/** True when the picture was written (false: not kept; the slideshow just works without a copy). */
export function writeKept (slot: Slot, category: string, blob: Blob, url = ''): Promise<boolean> {
	return run<unknown>('readwrite', (s) => s.put({category, blob, url, at: Date.now()}, slot)).then((r) => r.ok);
}

export function dropKept (slot: Slot): Promise<void> {
	return run<unknown>('readwrite', (s) => s.delete(slot)).then(() => undefined);
}
