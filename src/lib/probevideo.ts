// Test 29 and 41 (p8/p43, 2.2.1): video wallpaper probes. 29 reads what the web view and the TV say about video; 41 plays ONE file on the TV's video plane under a
// see-through page and reports what the page can know. Commands and parsers: probevideocmd.ts, probevideofilecmd.ts.
// While a test runs, the Hearth screen is hidden and the page background is see-through; everything is put back at the end.
// (The 1080p/4K clip, own-file and leave-and-return tests were removed in p54.)

import {exec} from './apps';
import {classifyFailure} from './failure';
import {lunaCall} from './luna';
import { FIRST_FILE_COMMAND, VID_DIR, capsText, cpuCommand, emptyReport, mediaErrorDetail, parseCpu, parseFirstFile} from './probevideocmd';
import type {ClipReport} from './probevideocmd';
import {fileText, infoCommand, parseInfo, safeVideoPath} from './probevideofilecmd';
import {loadConfig} from './storage';
import {videoFileUrl} from './videowall';
import type {ProbeResult, ProbeTest} from './probe';

const clip = (text: string, n = 900): string => (text.length > n ? text.slice(0, n - 1) + '…' : text);
const msg = (e: unknown): string => String(e && (e as Error).message ? (e as Error).message : e || 'unknown');
const fail = (e: unknown): ProbeResult => ({ok: false, text: clip(`FAILED (${classifyFailure(e)}): ${msg(e)}`)});
const wait = (ms: number): Promise<void> => new Promise<void>((resolve) => { window.setTimeout(resolve, ms); });

type QualityVideo = HTMLVideoElement & {webkitDecodedFrameCount?: number; webkitDroppedFrameCount?: number};

function quality (v: HTMLVideoElement): [number, number] {
	const q = v as QualityVideo;
	if (q.getVideoPlaybackQuality) { const x = q.getVideoPlaybackQuality(); return [x.totalVideoFrames, x.droppedVideoFrames]; }
	return [q.webkitDecodedFrameCount || 0, q.webkitDroppedFrameCount || 0];
}

/** Share of the TV's processor time over `seconds` (percent, -1 when the TV gave none). */
function cpuSample (seconds: number): Promise<number> {
	return exec(cpuCommand(seconds), (seconds + 12) * 1000).then(parseCpu, () => -1);
}

export interface Stage {
	video: HTMLVideoElement;
	say: (text: string) => void;
	close: () => void;
}

/** Full-screen stage: Hearth hidden, page see-through, one muted looping video, a small text panel. Any key (or only OK/Back) ends it. */
export function openStage (onEnd: (why: string) => void, anyKey: boolean): Stage {
	const root = document.getElementById('root');
	const html = document.documentElement;
	const saved = [root ? root.style.visibility : '', html.style.background, document.body.style.background];
	if (root) root.style.visibility = 'hidden';
	html.style.background = 'transparent';
	document.body.style.background = 'transparent';
	const box = document.createElement('div');
	box.style.cssText = 'position:fixed;left:0;top:0;width:1920px;height:1080px;z-index:2147483647;background:transparent;';
	const video = document.createElement('video');
	video.style.cssText = 'position:absolute;left:0;top:0;width:1920px;height:1080px;background:transparent;';
	video.muted = true;
	video.loop = true;
	video.preload = 'auto';
	const panel = document.createElement('div');
	panel.style.cssText = 'position:absolute;left:40px;top:40px;max-width:1100px;padding:16px 22px;background:rgba(0,0,0,0.65);color:#fff;font:28px/1.35 sans-serif;white-space:pre-wrap;';
	box.appendChild(video);
	box.appendChild(panel);
	document.body.appendChild(box);
	let closed = false;
	const onKey = (e: KeyboardEvent): void => {
		const code = e.keyCode;
		if (!anyKey && code !== 13 && code !== 461 && code !== 27 && code !== 8) return;
		e.preventDefault();
		e.stopPropagation();
		onEnd('stopped by key ' + code);
	};
	window.addEventListener('keydown', onKey, true);
	return {
		video,
		say: (text) => { panel.textContent = text; },
		close: () => {
			if (closed) return;
			closed = true;
			window.removeEventListener('keydown', onKey, true);
			try { video.pause(); video.removeAttribute('src'); video.load(); } catch (e) { /* the element is dropped anyway */ }
			if (box.parentNode) box.parentNode.removeChild(box);
			if (root) root.style.visibility = saved[0];
			html.style.background = saved[1];
			document.body.style.background = saved[2];
		}
	};
}

/** Plays `src` for the measuring run: CPU before, 2 s settle + 4 s window while playing (frames, loops, CPU), CPU after. Never rejects. */
export function runClip (label: string, src: string): Promise<ClipReport> {
	const r = emptyReport(label);
	return cpuSample(3).then((before): Promise<ClipReport> => {
		r.cpuBefore = before;
		return new Promise<ClipReport>((resolve) => {
			let ended = false;
			let windowOpen = false;
			let last = 0;
			let ran = 0;
			const timers: number[] = [];
			const finish = (why: string): void => {
				if (ended) return;
				ended = true;
				timers.forEach((t) => window.clearInterval(t));
				timers.forEach((t) => window.clearTimeout(t));
				if (why) r.error = why;
				stage.close();
				wait(1000).then(() => cpuSample(3)).then((after) => { r.cpuAfter = after; resolve(r); });
			};
			const stage = openStage(finish, true);
			const v = stage.video;
			const t0 = performance.now();
			v.addEventListener('loadeddata', () => { if (r.loadedMs < 0) r.loadedMs = Math.round(performance.now() - t0); });
			v.addEventListener('error', () => { finish(mediaErrorDetail(v.error ? v.error.code : 0, v.error ? v.error.message : '')); });
			v.addEventListener('timeupdate', () => {
				const cur = v.currentTime;
				if (windowOpen) { if (cur >= last) ran += cur - last; else { r.loops++; ran += cur; } }
				last = cur;
			});
			v.addEventListener('playing', () => {
				if (r.playingMs >= 0) return;
				r.playingMs = Math.round(performance.now() - t0);
				r.width = v.videoWidth;
				r.height = v.videoHeight;
				stage.say(`${label}\nplaying after ${r.playingMs} ms, ${r.width}x${r.height}\nmeasuring ... (any key stops)`);
				timers.push(window.setTimeout(() => {
					const q0 = quality(v);
					last = v.currentTime;
					windowOpen = true;
					cpuSample(4).then((during) => {
						if (ended) return;
						windowOpen = false;
						r.cpuDuring = during;
						const q1 = quality(v);
						r.ran = ran;
						r.frames = q1[0] - q0[0];
						r.dropped = q1[1] - q0[1];
						finish('');
					});
				}, 2000));
			});
			stage.say(`${label}\nstarting ...`);
			v.src = src;
			try {
				const p = v.play() as Promise<void> | undefined;
				if (p && p.catch) p.catch((e: unknown) => finish('play refused: ' + msg(e)));
			} catch (e) { finish('play refused: ' + msg(e)); }
			timers.push(window.setTimeout(() => { if (r.playingMs < 0) finish('no picture after 8 s'); }, 8000));
		});
	});
}

export const VIDEO_TRIALS_ID = 'vid-methods';

export const VIDEO_TESTS: ProbeTest[] = [
	{
		id: VIDEO_TRIALS_ID, manual: true, label: '148. Video wallpaper: try every way to play a file (about 2 min)',
		description: 'Opens the video picker. Choose the video that does not play: Hearth tries nine ways to play it and shows the result on screen (take a photo). Look for a moving picture while it runs. Back stops. Your wallpaper setting is not changed. Needs a rooted TV.',
		run: () => Promise.resolve({ok: false, text: 'Open this test with OK to choose a video.'})          // app.tsx opens the picker instead
	},
	{
		id: 'vid-caps', label: '29. Video wallpaper: what this TV says',
		description: 'Asks the web view which video formats it plays, asks the TV whether it is a 4K model (UHD) and reads the screen size. Reads only.',
		run: () => {
			const v = document.createElement('video');
			const can = {hd: v.canPlayType('video/mp4; codecs="avc1.640028"') || 'no', uhd: v.canPlayType('video/mp4; codecs="avc1.640033"') || 'no', webm: v.canPlayType('video/webm; codecs="vp9"') || 'no'};
			const screen = `${window.screen.width}x${window.screen.height} (page ${window.innerWidth}x${window.innerHeight}, ratio ${window.devicePixelRatio})`;
			return lunaCall<Record<string, unknown>>('luna://com.webos.service.tv.systemproperty/getSystemInfo', {keys: ['UHD']}, 5000).then(
				(r) => ({ok: true, text: clip(capsText(can, r.UHD === undefined ? 'not answered (' + JSON.stringify(r).slice(0, 60) + ')' : String(r.UHD), screen))}),
				(e) => ({ok: false, text: clip(capsText(can, 'FAILED (' + msg(e) + ')', screen))})
			);
		}
	},
	{
		id: 'vid-fileinfo', manual: true, label: '41. Video file: size, frame rate, decoder reason (about 15 s)',
		description: 'Plays ONE file behind the page like a wallpaper video: the video you chose in Settings > Wallpaper, else the first file in /media/developer/hearth-videos. Reports the file size, the codec lines the TV can read from it (when it has gst-discoverer-1.0), the picture size, the frame rate measured while it plays against the file\'s own, and, if it fails, the web view\'s exact error text as the decoder reason. Any key stops it. Needs a rooted TV; nothing is changed.',
		run: () => {
			const saved = loadConfig().videoWallPath;
			const pick: Promise<string> = saved && safeVideoPath(saved)
				? Promise.resolve(saved)
				: exec(FIRST_FILE_COMMAND, 8000).then((out) => { const n = parseFirstFile(out); return n ? VID_DIR + '/' + n : ''; });
			return pick.then((path): Promise<ProbeResult> => {
				if (!path || !safeVideoPath(path)) return Promise.resolve({ok: false, text: 'NO FILE: choose a video in Settings > Wallpaper or copy one .mp4 into /media/developer/hearth-videos first.'});
				const name = path.slice(path.lastIndexOf('/') + 1);
				return exec(infoCommand(path), 20000).then(parseInfo, () => parseInfo('')).then((info) => runClip('file ' + name, videoFileUrl(path)).then((r) => ({ok: !r.error && r.playingMs >= 0, text: clip(fileText(name, r, info), 1200)})));
			}, fail);
		}
	}
];
