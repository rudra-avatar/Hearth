import {useCallback, useEffect, useRef, useState} from 'preact/hooks';
import {useKeys, type NavKey} from '../hooks/useKeys';
import {failureText} from '../lib/failure';
import {pollPhoneUpload, startPhoneUpload, stopPhoneUpload, writePhoneCaps, writePhoneLook} from '../lib/phoneup';
import {capsSummary, loadVideoCaps} from '../lib/videocaps';
import {iconPictures, lookJson, type Look} from '../lib/phonelook';
import {progressPercent, SESSION_S, shownUrl, sizeText, type PhoneMode, type PhoneState} from '../lib/phoneupcmd';
import {makeQr} from '../lib/qr';
import {t as tt} from '../i18n';

interface Props {
	/** p60b: `wall` pictures (default), `video` for the video wallpaper picker, `saver` for the saver picker; p60c: `icon` = one picture for a tile's icon */
	mode?: PhoneMode;
	onClose: () => void;
	/** p18: the home screen's look for the phone page's preview (built when the listener is up) */
	getLook: () => Look;
	/** p26b: set uploaded photo as active wallpaper */
	onSetWallpaper?: (path: string) => void;
	/** 2.3.6 S6: several photos were sent as a slideshow: their folder */
	onSetSlideshow?: (dir: string) => void;
	/** p60c: a finished video: the file and what it is for (the screen asked for `video` or `saver`) */
	onSetVideo?: (path: string, kind: 'video' | 'saver') => void;
}

const POLL_MS = 2000;
const VIDEO_POLL_MS = 1000;          // p60b: while a video arrives
const QUIET = 4;

/** The code as one SVG path (a rectangle per run of dark modules), inside the quiet zone the standard asks for. */
function qrPath (rows: boolean[][]): {d: string; size: number} {
	let d = '';
	rows.forEach((row, y) => {
		let x = 0;
		while (x < row.length) {
			if (!row[x]) { x++; continue; }
			let w = 1;
			while (x + w < row.length && row[x + w]) w++;
			d += `M${x + QUIET} ${y + QUIET}h${w}v1h${-w}z`;
			x += w;
		}
	});
	return {d, size: rows.length + QUIET * 2};
}

/** p60b: why the newest video was not saved (the listener's log reason, three texts). */
function videoFailText (why: string): string {
	if (why === 'not a video') return tt('phoneup.videoNotVideo');
	if (why === 'write error' || why === 'rename error') return tt('phoneup.videoNoRoom');
	return tt('phoneup.videoStopped');
}

function problemText (s: PhoneState): string {
	if (s.errors.some((e) => /^NOIP/.test(e))) return tt('phoneup.noNetwork');
	if (s.errors.some((e) => /^NOENGINE/.test(e))) return tt('phoneup.noEngine');
	if (s.errors.length) return tt('phoneup.listenFailed');
	return tt('phoneup.cannotStart');
}

/** p17: "Send pictures from your phone" (rooted TVs). A small web server runs on the TV only while this screen is open; the phone scans
 *  the code, picks pictures, and they land in the wallpaper folder. Back stops the server and closes. */
export function PhoneUpload ({mode = 'wall', onClose, getLook, onSetWallpaper, onSetSlideshow, onSetVideo}: Props) {
	const callbacks = useRef({onSetWallpaper, onSetSlideshow, onSetVideo});
	callbacks.current = {onSetWallpaper, onSetSlideshow, onSetVideo};          // p60c: the poll loop lives from the first render: it must call the newest callbacks (they hold the newest settings)
	const handledVideos = useRef(0);
	const [state, setState] = useState<PhoneState | null>(null);
	const [problem, setProblem] = useState('');
	const [minutes, setMinutes] = useState(Math.round(SESSION_S / 60));
	const handledSets = useRef(0);
	const handledSlides = useRef(0);

	useEffect(() => {
		let cancelled = false;
		let timer = 0;
		const end = Date.now() + SESSION_S * 1000;
		const tick = () => {
			pollPhoneUpload().then((s) => {
				if (cancelled) return;
				setState((old) => (old ? {...old, saved: s.saved, running: s.running, ended: s.ended || old.ended, setWallpaperPath: s.setWallpaperPath, setCount: s.setCount, slidePath: s.slidePath, slideCount: s.slideCount, videoActive: s.videoActive, videoName: s.videoName, total: s.total, recv: s.recv, videoCount: s.videoCount, videoPath: s.videoPath, videoKind: s.videoKind, videoFailed: s.videoFailed} : s));
				setMinutes(Math.max(1, Math.ceil((end - Date.now()) / 60000)));
				if (s.setWallpaperPath && s.setCount > handledSets.current && callbacks.current.onSetWallpaper) {
					handledSets.current = s.setCount;
					callbacks.current.onSetWallpaper(s.setWallpaperPath);
				}
				if (s.slidePath && s.slideCount > handledSlides.current && callbacks.current.onSetSlideshow) {
					handledSlides.current = s.slideCount;
					callbacks.current.onSetSlideshow(s.slidePath);
				}
				if (s.setVideoPath && s.setVideoCount > handledVideos.current && callbacks.current.onSetVideo) {          // p60c: the finished video becomes the wallpaper / the saver
					handledVideos.current = s.setVideoCount;
					callbacks.current.onSetVideo(s.setVideoPath, mode === 'saver' ? 'saver' : 'video');
				}
				if (s.running) timer = window.setTimeout(tick, s.videoActive ? VIDEO_POLL_MS : POLL_MS);
			}, () => { if (!cancelled) timer = window.setTimeout(tick, POLL_MS * 2); });
		};
		startPhoneUpload(mode).then((s) => {
			if (cancelled) return;
			if (!shownUrl(s.url) || s.errors.length || s.noScript) { setProblem(problemText(s)); return; }
			setState(s);
			timer = window.setTimeout(tick, POLL_MS);
			if (mode === 'wall' || mode === 'video') iconPictures(getLook()).then((look) => (cancelled ? undefined : writePhoneLook(lookJson(look))), () => undefined);          // p18: after the code shows; the phone asks for it only once a picture is chosen
			if (mode !== 'icon') loadVideoCaps().then((c) => (cancelled ? undefined : writePhoneCaps(JSON.stringify({modelName: c.modelName, sdkVersion: c.sdkVersion, source: c.source, summary: capsSummary(c), codecs: c.codecs}))), () => undefined);          // P2c: serve TV caps at /<code>/caps
		}, (e) => { if (!cancelled) setProblem(failureText(e, tt('phoneup.cannotStart'))); });
		return () => { cancelled = true; window.clearTimeout(timer); stopPhoneUpload(); };
	}, []);

	const handleKey = useCallback((key: NavKey): boolean => {
		if (key === 'back') onClose();
		return true;
	}, [onClose]);
	useKeys(handleKey, true);

	const url = state ? shownUrl(state.url) : '';
	const rows = url ? makeQr(url) : null;
	const qr = rows ? qrPath(rows) : null;
	const closed = !!state && !state.running;

	return (
		<div class="screen screen--picker">
			<div class="settings phoneup">
				<h1 class="settings__title">{mode === 'icon' ? tt('phoneup.titleIcon') : tt('phoneup.titleFiles')}</h1>
				<p class="settings__hint">{tt('phoneup.hint')}</p>
				{problem && <div class="picker__status picker__status--error">{problem}</div>}
				{!problem && !state && <div class="picker__status">{tt('phoneup.starting')}</div>}
				{!problem && state && (
					<div class="phoneup__body">
						<div class="phoneup__steps">
							<div class="phoneup__head">{tt('phoneup.step1')}</div>
							<div class="phoneup__text">{tt('phoneup.step1Text')}</div>
							<div class="phoneup__head">{tt('phoneup.step2')}</div>
							<div class="phoneup__text">{tt('phoneup.step2Text', {url})}</div>
							<div class="phoneup__head">{mode === 'icon' ? tt('phoneup.step3') : tt('phoneup.step3Files')}</div>
							<div class="phoneup__text">{mode === 'icon' ? tt('phoneup.step3IconText') : tt('phoneup.step3FilesText')}</div>
							{!state.videoActive && <div class="phoneup__status">{mode === 'icon'          /* p60c: while a video arrives the countdown is hidden (the listener does not close then); the progress line below shows instead */
								? (closed ? tt('phoneup.closed', {count: state.saved}) : tt('phoneup.open', {minutes, count: state.saved}))
								: (closed ? tt('phoneup.closedFiles', {count: state.saved + state.videoCount}) : tt('phoneup.openFiles', {minutes, count: state.saved + state.videoCount}))}</div>}
							{state.videoActive && (
								<div class="phoneup__prog">
									<div class="phoneup__text">{tt('phoneup.receiving', {name: state.videoName, recv: sizeText(state.recv), total: sizeText(state.total), percent: progressPercent(state.recv, state.total)})}</div>
									<div class="upd__bar"><div class="upd__fill" style={{width: `${progressPercent(state.recv, state.total)}%`}} /></div>
								</div>
							)}
							{!state.videoActive && state.videoFailed && <div class="picker__status picker__status--error">{videoFailText(state.videoFailed)}</div>}
						</div>
						{qr && !closed && (
							<div class="phoneup__qr">
								<svg viewBox={`0 0 ${qr.size} ${qr.size}`} shape-rendering="crispEdges" role="img" aria-label={tt('phoneup.step2')}>
									<rect width={qr.size} height={qr.size} fill="#ffffff" />
									<path d={qr.d} fill="#000000" />
								</svg>
							</div>
						)}
					</div>
				)}
			</div>
		</div>
	);
}
