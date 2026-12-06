// p54k-1 (2.2.1): measures a playing <video> over a short window: frames shown and dropped (web view counters), how much video time ran and how often it
// looped. Used by Test 132 (all bundled clips) and, once per element, by the video wallpaper (one line in the Debug log). Reads only; no CPU figures.

type QualityVideo = HTMLVideoElement & {webkitDecodedFrameCount?: number; webkitDroppedFrameCount?: number};

/** [frames shown so far, frames dropped so far]; zeros when the web view has no counters. */
export function videoQuality (v: HTMLVideoElement): [number, number] {
	const q = v as QualityVideo;
	if (q.getVideoPlaybackQuality) {
		const x = q.getVideoPlaybackQuality();
		return [x.totalVideoFrames, x.droppedVideoFrames];
	}
	return [q.webkitDecodedFrameCount || 0, q.webkitDroppedFrameCount || 0];
}

export interface VideoWindow {
	frames: number;
	dropped: number;
	windowMs: number;
	ran: number;
	loops: number;
}

export interface WindowHandle {
	/** resolves with the result, or null when cancelled */
	done: Promise<VideoWindow | null>;
	cancel: () => void;
}

/** Watches `v` for `ms` milliseconds. */
export function measureVideo (v: HTMLVideoElement, ms: number): WindowHandle {
	const q0 = videoQuality(v);
	const t0 = performance.now();
	let last = v.currentTime;
	let ran = 0;
	let loops = 0;
	let timer = 0;
	let finish: (r: VideoWindow | null) => void = () => undefined;
	const onTime = (): void => {
		const cur = v.currentTime;
		if (cur >= last) ran += cur - last;
		else { loops++; ran += (isFinite(v.duration) ? v.duration - last : 0) + cur; }          // a loop: the rest of the clip + the start of the next round
		last = cur;
	};
	v.addEventListener('timeupdate', onTime);
	const done = new Promise<VideoWindow | null>((resolve) => { finish = resolve; });
	timer = window.setTimeout(() => {
		onTime();          // the last quarter second since the final timeupdate
		v.removeEventListener('timeupdate', onTime);
		const q1 = videoQuality(v);
		finish({frames: q1[0] - q0[0], dropped: q1[1] - q0[1], windowMs: Math.round(performance.now() - t0), ran, loops});
	}, ms);
	return {
		done,
		cancel: () => { window.clearTimeout(timer); v.removeEventListener('timeupdate', onTime); finish(null); }
	};
}
