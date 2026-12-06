import {useCallback, useEffect, useRef, useState} from 'preact/hooks';
import {useKeys, type NavKey} from '../hooks/useKeys';
import {failureText} from '../lib/failure';
import {pollPhoneUpload, startPhoneUpload, stopPhoneUpload, writePhoneLook} from '../lib/phoneup';
import {iconPictures, lookJson, type Look} from '../lib/phonelook';
import {SESSION_S, shownUrl, type PhoneState} from '../lib/phoneupcmd';
import {makeQr} from '../lib/qr';
import {t as tt} from '../i18n';

interface Props {
	onClose: () => void;
	/** p18: the home screen's look for the phone page's preview (built when the listener is up) */
	getLook: () => Look;
	/** p26b: set uploaded photo as active wallpaper */
	onSetWallpaper?: (path: string) => void;
}

const POLL_MS = 2000;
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

function problemText (s: PhoneState): string {
	if (s.errors.some((e) => /^NOIP/.test(e))) return tt('phoneup.noNetwork');
	if (s.errors.some((e) => /^NOENGINE/.test(e))) return tt('phoneup.noEngine');
	if (s.errors.length) return tt('phoneup.listenFailed');
	return tt('phoneup.cannotStart');
}

/** p17: "Send pictures from your phone" (rooted TVs). A small web server runs on the TV only while this screen is open; the phone scans
 *  the code, picks pictures, and they land in the wallpaper folder. Back stops the server and closes. */
export function PhoneUpload ({onClose, getLook, onSetWallpaper}: Props) {
	const [state, setState] = useState<PhoneState | null>(null);
	const [problem, setProblem] = useState('');
	const [minutes, setMinutes] = useState(Math.round(SESSION_S / 60));
	const handledSets = useRef(0);

	useEffect(() => {
		let cancelled = false;
		let timer = 0;
		const end = Date.now() + SESSION_S * 1000;
		const tick = () => {
			pollPhoneUpload().then((s) => {
				if (cancelled) return;
				setState((old) => (old ? {...old, saved: s.saved, running: s.running, ended: s.ended || old.ended, setWallpaperPath: s.setWallpaperPath, setCount: s.setCount} : s));
				setMinutes(Math.max(1, Math.ceil((end - Date.now()) / 60000)));
				if (s.setWallpaperPath && s.setCount > handledSets.current && onSetWallpaper) {
					handledSets.current = s.setCount;
					onSetWallpaper(s.setWallpaperPath);
				}
				if (s.running) timer = window.setTimeout(tick, POLL_MS);
			}, () => { if (!cancelled) timer = window.setTimeout(tick, POLL_MS * 2); });
		};
		startPhoneUpload().then((s) => {
			if (cancelled) return;
			if (!shownUrl(s.url) || s.errors.length || s.noScript) { setProblem(problemText(s)); return; }
			setState(s);
			timer = window.setTimeout(tick, POLL_MS);
			iconPictures(getLook()).then((look) => (cancelled ? undefined : writePhoneLook(lookJson(look))), () => undefined);          // p18: after the code shows; the phone asks for it only once a picture is chosen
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
				<h1 class="settings__title">{tt('phoneup.title')}</h1>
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
							<div class="phoneup__head">{tt('phoneup.step3')}</div>
							<div class="phoneup__text">{tt('phoneup.step3Text')}</div>
							<div class="phoneup__status">{closed ? tt('phoneup.closed', {count: state.saved}) : tt('phoneup.open', {minutes, count: state.saved})}</div>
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
