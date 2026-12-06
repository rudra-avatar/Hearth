import {useEffect} from 'preact/hooks';
import {log} from '../lib/log';
import {showSaver} from '../lib/screensaver';
import {mediaErrorDetail} from '../lib/probevideocmd';
import {CLIP_SETTLE_MS, clipBaseName, emptyRun, wallpaperLine} from '../lib/testclips';
import {measureVideo} from '../lib/videoquality';
import type {WindowHandle} from '../lib/videoquality';
import {VIDEO_IDLE_PAUSE_MS, VIDEO_MOVING_CHECK_MS, VIDEO_REBUILD_AFTER_MS, VIDEO_RESUME_MS, VIDEO_SAVER_AFTER_PAUSE_MS, VIDEO_START_MS, isVideoPath, videoFileUrl} from '../lib/videowall';

interface Props {
	/** Home video wallpaper on (saved `videoWall`) */
	on: boolean;
	/** absolute path of the video file on the TV (saved `videoWallPath`) */
	path: string;
	/** called once per choice when the video cannot be played: 'play' = the file is not playable here, 'load' = it could not be loaded */
	onProblem: (kind: 'play' | 'load') => void;
	/** p42b: the custom screen saver is on: pause the video after VIDEO_IDLE_PAUSE_MS without a key so the TV's idle timer can start the saver */
	saverOn?: boolean;
}

/** p15: ONE looping muted video on the TV's video plane under the page. The picture wallpaper stays as it is until the video really plays; then the
 *  page background and the picture layers go see-through (class `videowall` on <html>, global.css), the shade for the text stays. On an error the class is
 *  taken off again and the picture shows. Nothing is made at start-up: the element comes VIDEO_START_MS later. While Hearth is hidden nothing is
 *  called (the TV pauses the video itself); after the return a still video gets play(). */
export function VideoWallpaper ({on, path, onProblem, saverOn}: Props) {
	useEffect(() => {
		if (!on || !isVideoPath(path)) return undefined;
		const html = document.documentElement;
		let video: HTMLVideoElement | null = null;
		let startTimer = 0;
		let resumeTimer = 0;
		let told = false;
		let idleTimer = 0;
		let idlePaused = false;
		let saverTimer = 0;
		let checkTimer = 0;
		let hiddenAt = 0;
		let visChanges = 0;          // p54k-1: counts hide/show, so a measuring window that spanned one is not reported
		let measureTimer = 0;
		let measure: WindowHandle | null = null;
		const name = clipBaseName(path);
		const see = (yes: boolean) => { if (yes) html.classList.add('videowall'); else html.classList.remove('videowall'); };
		const poke = () => {
			if (!video) return;
			try { const p = video.play(); if (p && p.catch) p.catch(() => undefined); } catch (e) { /* the TV refused: the picture stays */ }
		};
		const fail = (kind: 'play' | 'load', detail = '') => {
			see(false);
			document.documentElement.classList.remove('videoblack');          // p41: the picture shows again when the video cannot play
			log(`video wallpaper: FAILED ${name}: ${detail || (kind === 'play' ? 'file cannot be played' : 'file could not be loaded')}`);          // p54k-1: the file name and the web view's own reason
			if (!told) { told = true; onProblem(kind); }
		};
		const make = () => {
			const v = document.createElement('video');
			v.className = 'videowall__video';
			v.muted = true;
			v.loop = true;
			v.preload = 'auto';
			v.setAttribute('aria-hidden', 'true');
			const t0 = Date.now();
			let counted = false;
			v.addEventListener('playing', () => {
				see(true);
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
			v.addEventListener('error', () => { fail(v.error && v.error.code === 4 ? 'play' : 'load', mediaErrorDetail(v.error ? v.error.code : 0, v.error ? v.error.message : '')); });
			log(`video wallpaper: starting ${name}`);
			v.src = videoFileUrl(path);
			if (document.body.firstChild) document.body.insertBefore(v, document.body.firstChild); else document.body.appendChild(v);
			video = v;
			poke();
		};
		// p54a (user: after the saver the video stayed black until the file was chosen again): the TV drops the video pipeline while the saver or another app has the video plane,
		// and play() on that element does nothing. Rebuild the element (the same as choosing the file again) when the video does not move after the return.
		const rebuild = (why: string) => {
			log(`video wallpaper: element made again (${why})`);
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
			if (!video) return;
			const before = video.currentTime;
			window.clearTimeout(checkTimer);
			checkTimer = window.setTimeout(() => {
				if (document.hidden || !video) return;
				const stuck = video.readyState < 2 || video.paused || video.currentTime === before;
				if (stuck) rebuild(`${why}: not moving (state ${video.readyState}, ${video.paused ? 'paused' : 'playing'})`);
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
		const onActivity = () => {
			window.clearTimeout(saverTimer);
			if (idlePaused) { idlePaused = false; log('video wallpaper: playing again after a key'); poke(); checkMoving('key after the quiet spell'); }
			armIdle();
		};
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
			if (document.hidden) { hiddenAt = Date.now(); return; }                 // never call play() while hidden
			const away = hiddenAt ? Date.now() - hiddenAt : 0;
			resumeTimer = window.setTimeout(() => {
				if (!video) return;
				if (away > VIDEO_REBUILD_AFTER_MS) { rebuild(`back after ${Math.round(away / 1000)} s`); return; }
				if (video.paused) poke();
				checkMoving('back in front');
			}, VIDEO_RESUME_MS);
		};
		document.addEventListener('visibilitychange', onVisibility);
		startTimer = window.setTimeout(() => { make(); armIdle(); }, VIDEO_START_MS);
		return () => {
			document.removeEventListener('visibilitychange', onVisibility);
			window.clearTimeout(startTimer);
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
