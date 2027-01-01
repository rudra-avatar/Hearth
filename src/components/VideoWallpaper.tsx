import {useEffect} from 'preact/hooks';
import {log} from '../lib/log';
import {ensureNetFolder} from '../lib/netfolder';
import {inNetFolder} from '../lib/netfoldercmd';
import {applyVideoFrame, buildVideoFrame, readFramePath} from '../lib/videoframe';
import {methodQueue, saveMethod, savedMethod, stopVideoServer, videoAddress} from '../lib/videomethod';
import {showSaver} from '../lib/screensaver';
import {mediaErrorDetail} from '../lib/probevideocmd';
import {CLIP_SETTLE_MS, clipBaseName, emptyRun, wallpaperLine} from '../lib/testclips';
import {measureVideo} from '../lib/videoquality';
import type {WindowHandle} from '../lib/videoquality';
import {LAUNCH_FAILED_EVENT, LEAVE_BACK_MS, LEAVE_KEY_GRACE_MS, LEAVING_EVENT, SAVER_SHOW_EVENT, SAVER_SHOW_FAILED_EVENT, SAVER_SHOW_HOLD_MS, VIDEO_IDLE_PAUSE_MS, VIDEO_MOVING_CHECK_MS, VIDEO_REBUILD_AFTER_MS, VIDEO_RESUME_MS, VIDEO_SAVER_AFTER_PAUSE_MS, VIDEO_START_MS, VIDEO_START_TIMEOUT_MS, isVideoPath} from '../lib/videowall';

interface Props {
	/** Home video wallpaper on (saved `videoWall`) */
	on: boolean;
	/** absolute path of the video file on the TV (saved `videoWallPath`) */
	path: string;
	/** called once per choice when the video cannot be played: 'play' = the file is not playable here, 'load' = it could not be loaded */
	onProblem: (kind: 'play' | 'load', detail?: string, keep?: boolean) => void;
	/** p42b: the custom screen saver is on: pause the video after VIDEO_IDLE_PAUSE_MS without a key so the TV's idle timer can start the saver */
	saverOn?: boolean;
	/** 2.3.6 S4: true while the first search for a playing method goes on (spinner) */
	onSearch?: (searching: boolean) => void;
}

/** p15: ONE looping muted video on the TV's video plane under the page. The picture wallpaper stays as it is until the video really plays; then the
 *  page background and the picture layers go see-through (class `videowall` on <html>, global.css), the shade for the text stays. On an error the class is
 *  taken off again and the picture shows. Nothing is made at start-up: the element comes VIDEO_START_MS later. While Hearth is hidden nothing is
 *  called (the TV pauses the video itself); after the return a still video gets play(). */
export function VideoWallpaper ({on, path, onProblem, saverOn, onSearch}: Props) {
	useEffect(() => { if (!on) stopVideoServer(); }, [on]);
	useEffect(() => {
		if (!on || !isVideoPath(path)) return undefined;
		const html = document.documentElement;
		let video: HTMLVideoElement | null = null;
		let startTimer = 0;
		let startupTimer = 0;
		let resumeTimer = 0;
		let told = false;
		const saved = savedMethod();          // 2.3.6 S4: the method that played before on this TV comes first
		const queue = methodQueue(saved);
		let at = 0;
		let tvSilent = false;          // a method could not be prepared: the setting then stays on
		const search = (yes: boolean) => { if (onSearch) onSearch(yes); };
		let played = false;
		let disposed = false;
		let idleTimer = 0;
		let idlePaused = false;
		let saverTimer = 0;
		let checkTimer = 0;
		let holdUntil = 0;           // G1: pointer moves do not end the pause for Show it now before this
		let covered = false;         // G1: the still is shown again (class `videowall` off) until the video moves after a return
		let coveredAt = 0;
		let hiddenAt = 0;
		let visChanges = 0;          // p54k-1: counts hide/show, so a measuring window that spanned one is not reported
		let measureTimer = 0;
		let leaveTimer = 0;
		let leftAt = 0;              // G4: time of the launch we are waiting on (0 = none)
		let measure: WindowHandle | null = null;
		const name = clipBaseName(path);
		const see = (yes: boolean) => { if (yes) html.classList.add('videowall'); else html.classList.remove('videowall'); };
		const uncover = () => { covered = false; see(true); };
		const fail = (kind: 'play' | 'load', detail = '', keep = false) => {          // keep: the setting stays on (the file was never reached)
			window.clearTimeout(startupTimer);
			see(false);
			document.documentElement.classList.remove('videoblack');          // p41: the picture shows again when the video cannot play
			applyVideoFrame(false, '');
			log(`video wallpaper: FAILED ${name}: ${detail || (kind === 'play' ? 'file cannot be played' : 'file could not be loaded')}`);          // p54k-1: the file name and the web view's own reason
			if (!told) { told = true; onProblem(kind, detail, keep); }
		};
		// One method failed: take the next one; after the last, give up as before.
		const miss = (kind: 'play' | 'load', detail: string, keep = false) => {
			log(`video wallpaper: method ${queue[at]} did not play ${name}: ${detail}`);
			window.clearTimeout(startupTimer);
			if (at + 1 < queue.length) {
				at++;
				if (!saved) search(true);
				rebuild(`trying method ${queue[at]}`);
				return;
			}
			if (!tvSilent) saveMethod(null);          // the TV not answering (early at start-up) says nothing about the saved method
			search(false);
			fail(kind, detail, keep || tvSilent);
		};
		const isPauseOrAbort = (err: unknown): boolean => {
			const n = err && typeof (err as {name?: unknown}).name === 'string' ? (err as {name: string}).name : '';
			const m = err && typeof (err as {message?: unknown}).message === 'string' ? (err as {message: string}).message : String(err || '');
			return n === 'AbortError' || /abort|interrupted|pause/i.test(m);
		};
		const armStartup = () => {
			window.clearTimeout(startupTimer);
			if (played || told || document.hidden || !video || !video.getAttribute('src')) return;
			startupTimer = window.setTimeout(() => {
				if (disposed || played || told || document.hidden) return;
				miss('load', `no picture after ${Math.round(VIDEO_START_TIMEOUT_MS / 1000)} s`);
			}, VIDEO_START_TIMEOUT_MS);
		};
		const poke = () => {
			if (!video || !video.getAttribute('src')) return;
			const el = video;
			try {
				const p = el.play();
				if (p && p.catch) {
					p.catch((err: unknown) => {
						// 2.3.6 S2: a refused address also rejects play(). The element's `error` handler decides then (it may retry through a link), and a rejection
						// from an element that was already replaced says nothing about the new one.
						if (disposed || el !== video || el.error || document.hidden || isPauseOrAbort(err)) return;
						const msg = err && typeof (err as {message?: unknown}).message === 'string' ? (err as {message: string}).message : String(err || 'play rejected');
						miss('play', msg);
					});
				}
			} catch (e) {
				if (!disposed && !document.hidden && !isPauseOrAbort(e)) miss('play', String(e || 'play failed'));
			}
		};
		const make = () => {
			if (disposed) return;
			played = false;
			const v = document.createElement('video');
			v.className = 'videowall__video';
			v.muted = true;
			v.loop = true;
			v.preload = 'auto';
			v.setAttribute('aria-hidden', 'true');
			const t0 = Date.now();
			let counted = false;
			v.addEventListener('timeupdate', () => { if (covered && video === v && !document.hidden && v.currentTime !== coveredAt) uncover(); });
			v.addEventListener('playing', () => {
				if (video !== v) return;
				played = true;
				search(false);
				if (savedMethod() !== queue[at]) { saveMethod(queue[at]); log(`video wallpaper: method ${queue[at]} works on this TV`); }
				if (queue[at] !== 'server') stopVideoServer();
				window.clearTimeout(startupTimer);
				if (document.hidden) { covered = true; coveredAt = v.currentTime; } else uncover();
				if (readFramePath() !== path) { buildVideoFrame(path).then((ok) => { if (ok && !disposed) applyVideoFrame(true, path, true); }); }
				if (counted) return;          // p54k-1: ONE check per element: after a short settle, a 2 s window of frames shown / dropped, then one line in the Debug log
				counted = true;
				const startedMs = Date.now() - t0;
				const seen = visChanges;
				window.clearTimeout(measureTimer);
				measureTimer = window.setTimeout(() => {
					if (video !== v || document.hidden) return;
					measure = measureVideo(v, 2000);
					measure.done.then((w) => {
						measure = null;
						if (!w) return;
						if (seen !== visChanges || document.hidden) { log(`video wallpaper: PLAYING ${name}, ${v.videoWidth}x${v.videoHeight}, ${startedMs} ms after the start (not measured: Hearth was hidden meanwhile)`); return; }
						const r = emptyRun(name);
						r.playingMs = startedMs; r.width = v.videoWidth; r.height = v.videoHeight;
						r.frames = w.frames; r.dropped = w.dropped; r.windowMs = w.windowMs; r.ran = w.ran; r.loops = w.loops;
						log(wallpaperLine(name, r));
					});
				}, CLIP_SETTLE_MS);
			});
			v.addEventListener('error', () => {
				if (video !== v) return;          // an element already replaced
				const code = v.error ? v.error.code : 0;
				const detail = mediaErrorDetail(code, v.error ? v.error.message : '');
				// P2a: error 1 (aborted) or a hidden page is no verdict on the method
				if (document.hidden || code === 1) {
					window.clearTimeout(startupTimer);
					log(`video wallpaper: error ignored (${name}): ${detail}`);
					return;
				}
				miss(code === 3 || code === 4 ? 'play' : 'load', detail, code === 2);
			});
			log(`video wallpaper: starting ${name}`);
			if (document.body.firstChild) document.body.insertBefore(v, document.body.firstChild); else document.body.appendChild(v);
			video = v;
			videoAddress(queue[at], path).then((url) => {
				if (disposed || video !== v) return;
				v.src = url;
				armStartup();
				if (!document.hidden) poke();
			}, (e: Error) => {
				if (disposed || video !== v) return;
				tvSilent = true;
				miss('load', e && e.message ? e.message : `${queue[at]} could not be prepared`);
			});
		};
		// p54a (user: after the saver the video stayed black until the file was chosen again): the TV drops the video pipeline while the saver or another app has the video plane,
		// and play() on that element does nothing. Rebuild the element (the same as choosing the file again) when the video does not move after the return.
		const rebuild = (why: string) => {
			log(`video wallpaper: element made again (${why})`);
			see(false);          // G1: the still until the new element plays
			window.clearTimeout(measureTimer);
			if (measure) { measure.cancel(); measure = null; }
			if (video) {
				try { video.pause(); video.removeAttribute('src'); video.load(); } catch (e) { /* dropped anyway */ }
				if (video.parentNode) video.parentNode.removeChild(video);
				video = null;
			}
			make();
		};
		const checkMoving = (why: string) => {
			if (!video || !video.getAttribute('src')) return;
			const before = video.currentTime;
			window.clearTimeout(checkTimer);
			checkTimer = window.setTimeout(() => {
				if (document.hidden || !video) return;
				const stuck = video.readyState < 2 || video.paused || video.currentTime === before;
				if (stuck) rebuild(`${why}: not moving (state ${video.readyState}, ${video.paused ? 'paused' : 'playing'})`);
				else if (covered) uncover();
			}, VIDEO_MOVING_CHECK_MS);
		};
		// p42b: pause after a quiet spell (only with the saver on); any key or pointer move plays it again
		const armIdle = () => {
			window.clearTimeout(idleTimer);
			if (!saverOn) return;
			idleTimer = window.setTimeout(() => {
				if (document.hidden || !video || video.paused) return;
				idlePaused = true;
				try { video.pause(); } catch (e) { /* stays playing */ }
				log('video wallpaper: paused after a quiet spell so the screen saver can start');
				window.clearTimeout(saverTimer);          // p47: the TV's idle timer did not start the saver after the pause: start it by hand (the same call as the Show screen saver row), once, if still quiet and Hearth still in front
				saverTimer = window.setTimeout(() => {
					if (!idlePaused || document.hidden) return;
					showSaver().then((shown) => log(`video wallpaper: screen saver started by hand after the pause (${shown ? 'the saver script answered shown' : 'no confirmation'})`));
				}, VIDEO_SAVER_AFTER_PAUSE_MS);
			}, VIDEO_IDLE_PAUSE_MS);
		};
		const onActivity = (e?: Event) => {
			if (e && e.type === 'mousemove' && Date.now() < holdUntil) return;
			holdUntil = 0;
			window.clearTimeout(saverTimer);
			if (idlePaused) { idlePaused = false; log('video wallpaper: playing again after a key'); poke(); checkMoving('key after the quiet spell'); }
			armIdle();
		};
		// G1: Show it now: pause at once (app.tsx asks for the saver shortly after); a key plays it again
		const onSaverShow = () => {
			if (!video) return;
			window.clearTimeout(idleTimer);
			window.clearTimeout(saverTimer);
			window.clearTimeout(checkTimer);
			idlePaused = true;
			holdUntil = Date.now() + SAVER_SHOW_HOLD_MS;
			try { video.pause(); } catch (e) { /* stays playing */ }
			log('video wallpaper: paused for Show it now');
		};
		const onSaverShowFailed = () => { if (idlePaused) onActivity(); };
		// G4: cover the video BEFORE leaving. A hidden page is not painted again, so the TV showed the last (see-through, black) page first on return.
		const onLeaving = () => {
			if (!video || !played || document.hidden) return;
			covered = true;
			see(false);
			try { video.pause(); } catch (e) { /* stays playing */ }
			coveredAt = video.currentTime;
			window.clearTimeout(leaveTimer);
			leftAt = Date.now();
			leaveTimer = window.setTimeout(stayed, LEAVE_BACK_MS);
		};
		// still in front: play again (after LEAVE_BACK_MS, on a key, or when the launch was refused)
		const stayed = () => {
			if (!leftAt) return;
			leftAt = 0;
			window.clearTimeout(leaveTimer);
			if (document.hidden || !video) return;
			poke();
			checkMoving('still in front after a launch');
		};
		const onLeaveKey = () => { if (leftAt && Date.now() - leftAt > LEAVE_KEY_GRACE_MS) stayed(); };
		window.addEventListener(LEAVING_EVENT, onLeaving);
		window.addEventListener(LAUNCH_FAILED_EVENT, stayed);
		window.addEventListener('keydown', onLeaveKey, true);
		window.addEventListener(SAVER_SHOW_EVENT, onSaverShow);
		window.addEventListener(SAVER_SHOW_FAILED_EVENT, onSaverShowFailed);
		if (saverOn) {
			document.addEventListener('keydown', onActivity);
			document.addEventListener('mousemove', onActivity);
		}
		const onVisibility = () => {
			visChanges++;
			idlePaused = false;
			if (!document.hidden) armIdle(); else window.clearTimeout(idleTimer);
			window.clearTimeout(resumeTimer);
			window.clearTimeout(checkTimer);
			window.clearTimeout(leaveTimer);
			leftAt = 0;
			if (document.hidden) {
				hiddenAt = Date.now(); window.clearTimeout(startupTimer);
				// G1: the TV takes the video plane while we are away: show the still on return, not an empty (black) see-through page
				if (played && video) { covered = true; coveredAt = video.currentTime; see(false); }
				return;
			}                 // never call play() while hidden
			const away = hiddenAt ? Date.now() - hiddenAt : 0;
			resumeTimer = window.setTimeout(() => {
				if (!video) return;
				if (!played) armStartup();
				if (covered) coveredAt = video.currentTime;
				if (away > VIDEO_REBUILD_AFTER_MS) { rebuild(`back after ${Math.round(away / 1000)} s`); return; }
				if (video.paused) poke();
				checkMoving('back in front');
			}, VIDEO_RESUME_MS);
		};
		document.addEventListener('visibilitychange', onVisibility);
		const start = () => {
			if (inNetFolder(path)) {
				ensureNetFolder().then(() => { if (!disposed) { make(); armIdle(); } }, (e: Error) => { if (!disposed) fail('load', e && e.message ? e.message : 'network folder unavailable', true); });
			} else {
				make(); armIdle();
			}
		};
		startTimer = window.setTimeout(start, VIDEO_START_MS);
		return () => {
			disposed = true;
			search(false);
			document.removeEventListener('visibilitychange', onVisibility);
			window.removeEventListener(LEAVING_EVENT, onLeaving);
			window.removeEventListener(LAUNCH_FAILED_EVENT, stayed);
			window.removeEventListener('keydown', onLeaveKey, true);
			window.clearTimeout(leaveTimer);
			window.removeEventListener(SAVER_SHOW_EVENT, onSaverShow);
			window.removeEventListener(SAVER_SHOW_FAILED_EVENT, onSaverShowFailed);
			window.clearTimeout(startTimer);
			window.clearTimeout(startupTimer);
			window.clearTimeout(resumeTimer);
			window.clearTimeout(idleTimer);
			window.clearTimeout(saverTimer);
			window.clearTimeout(checkTimer);
			window.clearTimeout(measureTimer);
			if (measure) { measure.cancel(); measure = null; }
			document.removeEventListener('keydown', onActivity);
			document.removeEventListener('mousemove', onActivity);
			see(false);
			if (video) {
				try { video.pause(); video.removeAttribute('src'); video.load(); } catch (e) { /* dropped anyway */ }
				if (video.parentNode) video.parentNode.removeChild(video);
				video = null;
			}
		};
	}, [on, path, saverOn]);
	return null;
}
