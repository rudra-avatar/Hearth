import {useEffect, useRef} from 'preact/hooks';
import {varScope} from '../lib/cssvars';
import {log} from '../lib/log';
import {WALLPAPER} from '../config/constants';
import {PHOTO_IDS, photoUrl, nextPhoto, takeEarlyPhoto} from '../lib/backgrounds';
import type {WallpaperConfig} from '../lib/storage';
import {
	clearWallpaperCache, listImages, loadPicture, readWallpaperCache, releasePicture, createShuffleOrder,
	wallpaperCacheId, writeWallpaperCache, takeEarlyStatic, endEarlyStatic, readLastShown, writeLastShown
} from '../lib/wallpaper';
import {t as tt} from '../i18n';
import {awayChangeMs, frontDelayMs} from '../lib/wallpaperaway';
import {fetchOnlineNow, prefetchOnline, suspendOnline, takeOnline, type OnlinePicture} from '../lib/onlinesource';
import {retryDelayMs} from '../lib/onlinephotos';
import {startDelay} from '../lib/startup';
import {inNetFolder} from '../lib/netfoldercmd';

/** p1 (user 2026-11-13): every interval means the same: back in front after being away that long = a new picture, and a new picture after each restart (no change while Hearth stays in front, no timer). The saved 0 (old Each visit) counts as 1 minute (`awayChangeMs`). The change starts at once, no wait for a quiet moment (p31b/p31c); after a restart the saved picture shows first and the change starts as soon as the first frames are drawn. */
let restartHandled = false;

interface Props {
	config: WallpaperConfig;
	/** how solid the picture is, % (100 = fully) */
	opacity?: number;
	/** w1: also change the slideshow picture while Hearth is in front */
	inFront?: boolean;
	/** called (at most once per wallpaper choice) when pictures can't be shown; says why */
	onProblem: (text: string) => void;
}

/** Full-screen background: the default (black, or the calm gradient) with a picture or
 *  slideshow on top. Two layers cross-fade; the layer that faded out is emptied and its
 *  picture released, so only the picture on screen stays in memory.
 *
 *  Fast start: the picture last on screen is kept as a screen-sized copy in localStorage and
 *  shown at once when the launcher opens. A single picture then needs no further work; a
 *  slideshow lists its folder only when it is time for the next picture. The copy is brought
 *  up to date when the launcher goes to the background or this component is removed.
 *
 *  The slideshow pauses while the launcher is in the background. The picture from the copy appears at once
 *  (no fade); only a change from one slideshow picture to the next cross-fades. */
export function Wallpaper ({config, opacity = 100, onProblem, inFront = false}: Props) {
	const layerA = useRef<HTMLDivElement>(null);
	const layerB = useRef<HTMLDivElement>(null);
	const wrap = useRef<HTMLDivElement>(null);
	const report = useRef(onProblem);
	report.current = onProblem;
	// What the two layers hold lives here, not inside the effect: a change of wallpaper re-runs the effect, and the new run must
	// cross-fade from the picture on screen (P63; before, the cleanup blanked both layers and the new picture faded in from nothing).
	const shared = useRef({held: [null, null] as (string | null)[], front: -1, hiddenAt: 0, pending: false, dueAt: 0, shownAt: 0});          // p1: hiddenAt and pending outlive a re-run of the effect (a setting changed while away)

	useEffect(() => () => {                                  // only when the component goes away
		const st = shared.current;
		[layerA.current, layerB.current].forEach((layer, i) => {
			if (layer) { layer.classList.remove('wallpaper__layer--on'); layer.style.backgroundImage = ''; }
			const url = st.held[i];
			st.held[i] = null;
			if (url) releasePicture(url);
		});
		st.front = -1;
	}, []);

	useEffect(() => {
		const layers = [layerA.current as HTMLDivElement, layerB.current as HTMLDivElement];
		const root = wrap.current as HTMLDivElement;
		const st = shared.current;
		const held = st.held;                            // the picture URL each layer holds
		const cacheId = wallpaperCacheId(config.mode, config.path + (config.recursive ? '|sub' : ''));
		let disposed = false;
		const atRestart = !restartHandled;            // R9: first run after the page started (a later setting change is no restart)
		restartHandled = true;
		let failed = false;
		let told = false;
		let busy = false;
		let timer = 0;                        // only the retry of a change that is due (p1: no slideshow timer any more)
		let files: string[] = [];
		let position = -1;
		let order: ReturnType<typeof createShuffleOrder> | null = null;
		let lastError = '';
		let snapshot: string | null = null;    // screen-sized copy of the picture on screen
		let unsaved = false;                   // the copy isn't in the cache yet
		let cacheKnown = false;                // the cache already holds a picture for this choice
		// p31/p1: a due change stays pending until a new picture is really on screen (kept in `st`, so a re-run of the effect does not lose it).
		// Before p1 a timed slideshow had no such memory: one busy loader or one failed folder read ended its timer for good (the picture never changed).
		let retries = 0;

		const stopTimer = () => { window.clearTimeout(timer); timer = 0; };

		const saveCache = () => {
			if (unsaved && snapshot && writeWallpaperCache(cacheId, snapshot)) unsaved = false;
		};

		const release = (i: number) => {
			const url = held[i];
			held[i] = null;
			layers[i].style.backgroundImage = '';
			if (url) releasePicture(url);
		};

		const hide = (i: number) => {
			layers[i].classList.remove('wallpaper__layer--on');
			window.setTimeout(() => {
				if (!layers[i].classList.contains('wallpaper__layer--on')) release(i);
			}, WALLPAPER.fadeMs + 250);
		};

		const hideAll = () => {
			hide(0);
			hide(1);
			st.front = -1;
			root.classList.add('wallpaper--bare');       // no picture: the shade may be skipped (see the stylesheet)
		};

		/** Takes a layer off at once (no fade) once the new picture covers it. */
		const drop = (i: number) => {
			const layer = layers[i];
			layer.style.transition = 'none';
			layer.classList.remove('wallpaper__layer--on');
			void layer.offsetWidth;
			layer.style.transition = '';
			release(i);
		};

		/** `instant`: no fade (the picture is already known, e.g. when the launcher comes back to the front) */
		const show = (url: string, instant?: boolean) => {
			const back = st.front === 0 ? 1 : 0;
			const old = st.front;
			if (!instant && layers[back].classList.contains('wallpaper__layer--on')) {   // a fade of the layer still ending (short interval): take it off first, so the new picture fades in
				layers[back].style.transition = 'none';
				layers[back].classList.remove('wallpaper__layer--on');
				void layers[back].offsetWidth;
				layers[back].style.transition = '';
			}
			if (held[back]) release(back);
			held[back] = url;
			const layer = layers[back];
			layer.style.backgroundImage = `url("${url}")`;
			layer.style.zIndex = '2';                     // the new picture goes over the old one
			if (old >= 0) layers[old].style.zIndex = '1';
			root.classList.remove('wallpaper--bare');
			if (instant) {
				layer.style.transition = 'none';
				layer.classList.add('wallpaper__layer--on');
				void layer.offsetWidth;                // apply it now, before the transition is switched back on
				layer.style.transition = '';
			} else {
				window.requestAnimationFrame(() => layer.classList.add('wallpaper__layer--on'));
			}
			// Cross-fade: only the new picture changes (fades in over the old one), then the old one is taken off. Fading
			// both at once blended two full-screen layers and let the background show through half-way.
			if (old >= 0) {
				if (instant) hide(old);
				else window.setTimeout(() => { if (st.front !== old) drop(old); }, WALLPAPER.fadeMs + 150);   // not tied to this run: a re-run must not leave the old layer on
			}
			st.front = back;
		};

		// A failure keeps whatever picture is already showing (say, the USB drive was unplugged). Not for the network folder
		// (user 2026-11-08): when the share cannot be reached the default background shows, not a picture left from before; the
		// saved choice stays and is tried again at the next start or return.
		const retryLater = () => {          // p31: a due Each visit change that failed or found the loader busy is tried again, 10 s, 30 s, 90 s; a return to the front tries too
			if (!st.pending || disposed || document.hidden || retries >= 4) return;
			const ms = [10000, 30000, 90000, 300000][retries++];
			log(`wallpaper: change not done yet, next try in ${ms / 1000} s`);
			window.clearTimeout(timer);
			timer = window.setTimeout(() => advance(), ms);
		};

		// w1: one timer while Hearth is on screen; the away rule below stays as it was
		let front = 0;
		const armFront = () => {
			window.clearTimeout(front);
			if (!inFront || disposed || config.mode !== 'folder' || document.hidden) return;
			front = window.setTimeout(() => { if (!document.hidden && !busy) due('interval while in front'); else armFront(); }, frontDelayMs(config.intervalSec, st.shownAt, Date.now()));
		};

		const fail = (text: string) => {
			failed = true;
			busy = false;
			st.shownAt = Date.now();
			armFront();                       // w1: tried again one interval later
			if (!told) { told = true; report.current(text); }
			retryLater();
			if (inNetFolder(config.path)) { stopTimer(); clearWallpaperCache(); cacheKnown = false; hideAll(); }
		};

		const advance = () => {
			if (disposed) return;
			if (busy) { retryLater(); return; }
			if (files.length === 1) { st.pending = false; return; }
			if (files.length) { next(0); return; }
			listImages(config.path, config.recursive).then(
				(list) => {
					if (disposed) return;
					if (!list.length) { fail(tt('wallpaper.noPicturesFoundInThat')); return; }
					files = list;
					order = config.shuffle ? createShuffleOrder(files, cacheId) : null;
					if (!order && config.mode === 'folder') { const was = readLastShown(cacheId); const at = was ? files.indexOf(was) : -1; if (at >= 0) position = at; }          // p31b: carry on after the picture shown last
					if (files.length === 1) { st.pending = false; return; }          // a one-picture folder: nothing to rotate
					next(0);
				},
				() => { if (!disposed) fail(tt('wallpaper.couldnTReadTheWallpaper')); }
			);
		};

		const due = (why: string) => {          // p1: a change is due (restart, or back after being away long enough)
			if (!st.pending) { st.pending = true; st.dueAt = Date.now(); }
			retries = 0;
			log(`wallpaper: change due (${why})`);
			stopTimer();
			advance();          // p31b (user): at once, no quiet wait
		};

		const next = (attempt: number) => {
			if (disposed || busy) return;
			if (attempt >= files.length) { fail(lastError || tt('wallpaper.couldnTShowAnyPicture')); return; }
			busy = true;
			position = (position + 1) % files.length;
			const path = order ? order.take() : files[position];
			if (!path) { fail(tt('wallpaper.noPicturesFoundInThat')); return; }
			if (!order && config.mode === 'folder') writeLastShown(cacheId, path);          // p31b: a restart carries on after this one
			loadPicture(path).then(
				(loaded) => {
					busy = false;
					if (disposed) { releasePicture(loaded.url); return; }
					failed = false;
					if (order) order.shown(path);
					show(loaded.url);
					st.shownAt = Date.now();
					armFront();
					if (st.pending) { st.pending = false; retries = 0; log(`wallpaper: new picture shown ${Date.now() - st.dueAt} ms after it was due`); }
					snapshot = loaded.snapshot;
					unsaved = !!loaded.snapshot;
					if (!cacheKnown) { saveCache(); cacheKnown = !unsaved; }    // the first picture is cached at once
				},
				(error: Error) => {
					busy = false;
					if (disposed) return;
					lastError = error && error.message ? error.message : tt('wallpaper.couldnTShowThatPicture');
					if (files.length === 1) fail(lastError);
					else next(attempt + 1);
				}
			);
		};

		const start = () => {
			stopTimer();
			failed = false;
			position = -1;
			lastError = '';
			files = [];
			order = null;
			if (config.mode === 'gradient' || !config.path) { clearWallpaperCache(); hideAll(); return; }

			const cached = takeEarlyStatic(cacheId) || readWallpaperCache(cacheId);       // main.tsx may have read it already (P56)
			if (cached) {                                          // instant: no shell work at all
				show(cached, true);                 // already known: no fade-in at start-up
				if (!st.shownAt) st.shownAt = Date.now();
				armFront();
				window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
					endEarlyStatic();
					if (config.mode === 'folder' && atRestart && !disposed) { if (document.hidden) { st.pending = true; st.dueAt = Date.now(); } else due('restart, first frames drawn'); }          // hidden: done on the first return          // p1/p31c (user): after a restart the saved picture shows first, the new one follows at once
				}));
				snapshot = cached;
				unsaved = false;
				cacheKnown = true;
				// nothing is loaded at start-up (p1: no timer; a change comes at a restart or after being away)
				return;
			}
			if (config.mode === 'image') { files = [config.path]; next(0); return; }
			listImages(config.path, config.recursive).then(
				(list) => {
					if (disposed) return;
					if (!list.length) { fail(tt('wallpaper.noPicturesFoundInThat')); return; }
					files = list;
					order = config.shuffle ? createShuffleOrder(files, cacheId) : null;
					if (!order && config.mode === 'folder') { const was = readLastShown(cacheId); const at = was ? files.indexOf(was) : -1; if (at >= 0) position = at; }          // p31b: carry on after the picture shown last
					next(0);
				},
				() => { if (!disposed) fail(tt('wallpaper.couldnTReadTheWallpaper')); }
			);
		};

		const onVisibility = () => {
			if (config.mode === 'gradient') return;
			if (document.hidden) { if (!st.hiddenAt) st.hiddenAt = Date.now(); stopTimer(); window.clearTimeout(front); saveCache(); if (st.pending) log('wallpaper: change was waiting when the page went hidden'); return; }
			const away = st.hiddenAt ? Date.now() - st.hiddenAt : 0;
			st.hiddenAt = 0;
			armFront();                       // w1
			if (config.mode !== 'folder') { if (failed) start(); return; }
			const need = awayChangeMs(config.intervalSec);
			if (failed) { if (away >= need && !st.pending) { st.pending = true; st.dueAt = Date.now(); } start(); }          // the USB drive may be back
			else if (st.pending) due('still pending on return');       // p31: a change that was cut short or failed before is done now
			else if (away >= need) due(`back after ${Math.round(away / 1000)} s`);
			else if (away > 0) log(`wallpaper: back after ${Math.round(away / 1000)} s (under ${need / 1000} s): same picture`);
		};

		start();
		document.addEventListener('visibilitychange', onVisibility);
		document.addEventListener('hearth-visibility', onVisibility);          // p31: sent by the 1 s check in app.tsx when the TV skipped the event
		return () => {
			disposed = true;
			window.clearTimeout(front);
			stopTimer();
			saveCache();
			document.removeEventListener('visibilitychange', onVisibility);
			document.removeEventListener('hearth-visibility', onVisibility);
		};
	}, [config.mode, config.path, config.recursive, config.intervalSec, config.shuffle, inFront]);

	const vars = varScope('wallpaper', {'--wallpaper-opacity': opacity < 100 ? String(opacity / 100) : undefined});

	return (
		<div class={`wallpaper wallpaper--bare${config.fit === 'fit' ? ' wallpaper--fit' : ''}${opacity < 100 && config.mode !== 'gradient' ? ' wallpaper--dim' : ''}${vars.cls ? ' ' + vars.cls : ''}`} aria-hidden="true" ref={wrap} style={vars.css || undefined}>
			<div class="wallpaper__layer" ref={layerA} />
			<div class="wallpaper__layer" ref={layerB} />
			<div class="wallpaper__scrim" />
			<div class="wallpaper__fade" />
		</div>
	);
}

/** The bundled-photo slideshow, or with `online` (a category) the online photo slideshow (p57c: lib/onlinesource.ts keeps the next picture ready, so a change is instant and the wallpaper is never empty). Own component and own state, so a change of picture re-renders nothing else.
 *  The first photo appears at once; each next one is loaded and drawn invisibly for a moment (so the picture is
 *  already decoded), then fades in over the old one. Pauses while `paused` (launcher in the background). */
export function PhotoShow ({intervalSec, shuffle, paused, fit, opacity = 100, online = '', inFront = false, onOnlineBusy}: {inFront?: boolean; intervalSec: number; shuffle: boolean; paused: boolean; fit?: boolean; opacity?: number; online?: string; onOnlineBusy?: (busy: boolean) => void}) {
	const layerA = useRef<HTMLDivElement>(null);
	const layerB = useRef<HTMLDivElement>(null);
	const wrap = useRef<HTMLDivElement>(null);
	const busyCb = useRef(onOnlineBusy);
	busyCb.current = onOnlineBusy;
	const firstPhoto = useRef(takeEarlyPhoto()).current;       // chosen and already loading since main.tsx, else random
	const away = useRef(0);
	const pending = useRef(false);          // p31/p1: a change is due (back after being away, or a failed load) and no new photo is on screen yet (a re-run of the effect used to lose it)
	const state = useRef({front: -1, index: firstPhoto >= 0 ? firstPhoto : Math.floor(Math.random() * PHOTO_IDS.length), busy: false, fails: 0, release: null as (() => void) | null, stale: [] as Array<() => void>, shownAt: 0});
	const shownSource = useRef(online);

	useEffect(() => { clearWallpaperCache(); return () => { if (busyCb.current) busyCb.current(false); }; }, []);

	useEffect(() => {
		const layers = [layerA.current as HTMLDivElement, layerB.current as HTMLDivElement];
		const root = wrap.current as HTMLDivElement;
		const st = state.current;
		let disposed = false;
		let timer = 0;
		let warm = 0;
		let settle = 0;                                        // H1: the pause after a provider or category change
		let front = 0;                                         // w1: the next change while Hearth is on screen
		const armFront = () => {
			window.clearTimeout(front);
			if (!inFront || disposed || paused || document.hidden) return;
			front = window.setTimeout(() => { if (!document.hidden && !st.busy) change(); else armFront(); }, frontDelayMs(intervalSec, st.shownAt, Date.now()));
		};
		let img: HTMLImageElement | null = null;
		let abandon: (() => void) | null = null;          // set while a picture is loading (#84)
		let back = false;                                      // p1: back in front after being away long enough (awayChangeMs)
		const switched = shownSource.current !== online;          // p57c: another category, or between Hearth and online photos: a new picture at once
		if (online) suspendOnline(paused);
		const flushStale = () => { const list = st.stale; st.stale = []; list.forEach((r) => r()); };          // p57c: object addresses of pictures that are off screen
		if (paused) { if (!away.current) away.current = Date.now(); }
		else if (away.current) { if (Date.now() - away.current >= awayChangeMs(intervalSec)) pending.current = true; away.current = 0; }
		back = pending.current && !paused;

		const show = (url: string, release?: () => void) => {
			const back = st.front === 0 ? 1 : 0;
			const old = st.front;
			if (st.release && old >= 0) st.stale.push(st.release);
			st.release = release || null;
			const layer = layers[back];
			layer.style.transition = 'none';
			layer.classList.remove('wallpaper__layer--on');
			const firstNow = old < 0;
			layer.style.opacity = firstNow ? '' : '0.01';          // barely visible: the picture is decoded before it fades in
			layer.style.backgroundImage = `url("${url}")`;
			layer.style.zIndex = '2';
			if (old >= 0) layers[old].style.zIndex = '1';
			root.classList.remove('wallpaper--bare');
			st.front = back;
			const fadeIn = () => {
				layer.style.transition = '';
				void layer.offsetWidth;
				layer.style.opacity = '';
				layer.classList.add('wallpaper__layer--on');
				if (old >= 0) {
					warm = window.setTimeout(() => {
						if (disposed) return;
						const l = layers[old];
						l.style.transition = 'none';
						l.classList.remove('wallpaper__layer--on');
						l.style.backgroundImage = '';
						flushStale();
					}, WALLPAPER.fadeMs + 150);
				}
			};
			if (firstNow) {                                        // first photo of this start: drawn at once, no fade-in
				layer.classList.add('wallpaper__layer--on');
				void layer.offsetWidth;
				layer.style.transition = '';
				log(`wallpaper: first photo drawn at page +${Math.round(performance.now())} ms`);
			}
			else warm = window.setTimeout(() => { if (!disposed) fadeIn(); }, 200);
		};

		let spin = false;
		const setSpin = (flag: boolean) => { if (spin === flag) return; spin = flag; if (busyCb.current) busyCb.current(flag); };
		// p1: a photo that failed to load is tried again (10 s); an online one keeps the picture on screen and is tried again later (1, 2, 5, then every 10 min)
		const failed = (then: () => void) => {
			st.busy = false;
			setSpin(false);
			if (disposed) return;
			if (online) { pending.current = true; st.fails++; log(`wallpaper: online picture not available (try ${st.fails}); the current picture stays`); }
			then();
			st.shownAt = Date.now();
			armFront();
			if (pending.current) timer = window.setTimeout(() => { if (!disposed && !st.busy) change(undefined, false); }, online ? retryDelayMs(st.fails) : 10000);
		};
		const draw = (url: string, then: () => void, release?: () => void) => {
			const t0 = performance.now();
			img = new Image();
			const go = () => {
				st.busy = false;
				setSpin(false);
				if (disposed) { if (release) release(); return; }
				log(`wallpaper: photo ready in ${Math.round(performance.now() - t0)} ms`);
				show(url, release);
				pending.current = false;
				st.shownAt = Date.now();
				armFront();
				if (online) { st.fails = 0; prefetchOnline(online, startDelay(45000, 8000)); }          // p57c: the next one is fetched in the background, not in the first seconds after a start
				then();
			};
			// W1: where the browser can decode ahead (Chromium 64+), the photo is decoded before its layer is made; else the 0.01 opacity trick below
			img.onload = () => { abandon = null; const i = img as HTMLImageElement & {decode?: () => Promise<void>}; if (typeof i.decode === 'function') i.decode().then(go, go); else go(); };
			img.onerror = () => { abandon = null; if (release) release(); failed(then); };
			// #84: the effect can end while this loads (Hearth left the screen, a setting changed). The handlers go, so the flag must be
			// freed here, or no later picture is ever shown; the change stays due
			abandon = () => { st.busy = false; setSpin(false); pending.current = true; if (release) release(); };
			img.src = url;
		};
		// Online slideshow: use cached picture if ready; otherwise fetch immediately with the same busy spinner as screensaver (no bundled stand-in photo).
		const loadOnline = (then: () => void, showSpin: boolean) => {
			const first = st.front < 0;
			const use = (p: OnlinePicture) => { if (disposed) { p.release(); st.busy = false; setSpin(false); return; } draw(p.url, then, p.release); };
			takeOnline(online, first).then((p) => {
				if (p) { use(p); return; }
				if (disposed) { st.busy = false; setSpin(false); return; }
				if (showSpin) setSpin(true);
				fetchOnlineNow(online).then(use, () => failed(then));
			}, () => failed(then));
		};
		const load = (then: () => void, showSpin = false) => {
			st.busy = true;
			shownSource.current = online;
			if (online) loadOnline(then, showSpin); else draw(photoUrl(st.index), then);
		};

		// p1: no timer; a change comes when Hearth is back after being away long enough (`pending`), at once (p31b), no quiet wait
		const change = (done?: () => void, showSpin = false) => { if (!online) st.index = nextPhoto(st.index, shuffle); load(done || (() => {}), showSpin); };

		// P63: a re-run (the launcher went to the background, a setting changed) may have cancelled the end of a fade: finish it,
		// so the new picture is fully on and the old layer is empty (a stuck old layer showed through at a lowered picture opacity)
		if (st.front >= 0) {
			const f = layers[st.front];
			const o = layers[st.front === 0 ? 1 : 0];
			f.style.transition = 'none'; o.style.transition = 'none';
			f.style.opacity = '';
			f.classList.add('wallpaper__layer--on');
			o.classList.remove('wallpaper__layer--on');
			o.style.backgroundImage = '';
			flushStale();
			void f.offsetWidth;
			f.style.transition = ''; o.style.transition = '';
		}
		// H1 (user): stepping through providers or categories fetches only after 1 s of rest; a fetch still running is waited for
		const applySwitch = () => {
			if (disposed || shownSource.current === online) return;
			if (st.busy) { settle = window.setTimeout(applySwitch, 500); return; }
			change(undefined, !!online);
		};
		const nextDone = () => { try { window.dispatchEvent(new Event('hearth-next-done')); } catch { /* no event support: the spinner ends by its own timeout */ } };          // p61: ends the spinner of the Next row (picture shown, or the try failed)
		const onNext = () => { if (online && !st.busy) { log('wallpaper: next picture asked for (Settings)'); change(nextDone, false); } else nextDone(); };          // p59c
		window.addEventListener('hearth-next-picture', onNext);
		if (st.front < 0) load(() => {}, !!online && st.fails === 0); else if (switched) settle = window.setTimeout(applySwitch, online ? 1000 : 0); else if (back) { log('wallpaper: back in front after being away: a new photo at once'); if (!st.busy) change(undefined, false); }          // p31b (user): no quiet wait
		if (st.front >= 0) armFront();
		return () => {
			disposed = true;
			setSpin(false);
			window.clearTimeout(front);
			window.removeEventListener('hearth-next-picture', onNext);
			nextDone();
			window.clearTimeout(timer);
			window.clearTimeout(warm);
			window.clearTimeout(settle);
			if (img) { img.onload = null; img.onerror = null; }
			if (abandon) abandon();
		};
	}, [intervalSec, shuffle, paused, online, inFront]);

	// p29 (#63, TheoGal): the built-in photo show honours Wallpaper: opacity like the picture/folder wallpaper
	const vars = varScope('wallpaper', {'--wallpaper-opacity': opacity < 100 ? String(opacity / 100) : undefined});

	return (
		<div class={`wallpaper wallpaper--bare${fit ? ' wallpaper--fit' : ''}${opacity < 100 ? ' wallpaper--dim' : ''}${vars.cls ? ' ' + vars.cls : ''}`} aria-hidden="true" ref={wrap} style={vars.css || undefined}>
			<div class="wallpaper__layer" ref={layerA} />
			<div class="wallpaper__layer" ref={layerB} />
			<div class="wallpaper__scrim" />
			<div class="wallpaper__fade" />
		</div>
	);
}
