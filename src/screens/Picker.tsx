import {log} from '../lib/log';
import type {ComponentChildren} from 'preact';
import {WALLPAPER} from '../config/constants';
import {exec} from '../lib/apps';
import {MAKE_FOLDER_COMMAND, THEME_FOLDER} from '../lib/themecmd';
import {LANGUAGE_FOLDER, MAKE_LANGUAGE_FOLDER} from '../lib/langpack';
import {MAKE_VIDEO_FOLDER, VIDEO_DIR, VIDEO_FILE} from '../lib/videowall';
import {capsSummary, checkTvVideoFile, loadVideoCaps, type VideoCaps} from '../lib/videocaps';
import {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'preact/hooks';
import {PickerIcon} from '../components/Glyph';
import {NetFolderForm} from './NetFolderForm';
import {isWebOS} from '../lib/luna';
import {mountNetFolder, netReasonText, readNetFolder} from '../lib/netfolder';
import {NETFOLDER_MOUNT, type NetFolder} from '../lib/netfoldercmd';
import {failureText, whySuffix} from '../lib/failure';
import {useKeys, clamp, type NavKey} from '../hooks/useKeys';
import {useOkPress} from '../hooks/useOkPress';
import {Notice} from '../components/Notice';
import {canDelete, deleteCommand} from '../lib/pickerdelete';
import {t as tt} from '../i18n';
import {
	baseName, ensureUserFolders, INTERNAL_ROOT, joinPath, listDir, listRoots, loadPreviewUrl, loadVideoFrameUrl, settlePreview, storePreviewCanvas, parentPath, releasePicture, SAVER_FOLDER, WALLPAPER_FOLDER,
	type DirEntry, type StorageRoot
} from '../lib/wallpaper';

/** What the user picked. */
export type WallpaperChoice =
	| {mode: 'gradient'}
	| {mode: 'image'; path: string}
	| {mode: 'folder'; path: string; recursive?: boolean}
	| {mode: 'photos'}
	| {mode: 'online'};          // p58a: the online photo slideshow (wallhaven); p4a: also in the saver picker

interface Props {
	/** choosing one picture for a source's icon: no default-background or slideshow rows */
	forIcon?: boolean;
	/** choosing the screen saver's pictures: GIFs are listed, the first row follows the wallpaper, then the built-in photos and video */
	forSaver?: boolean;
	/** choosing the screen saver's pictures: the built-in video row was picked */
	onBuiltinVideo?: () => void;
	/** choosing a theme (.zip file, any folder or drive): the path was picked; the promise ends when loading is over */
	forTheme?: boolean;
	onTheme?: (path: string) => Promise<void>;
	/** T2b: choosing a language file (.json, any folder or drive); the path was picked; the promise ends when loading is over */
	forLanguage?: boolean;
	onLanguage?: (path: string) => Promise<void>;
	/** p15: choosing the video wallpaper (a .mp4/.m4v/.mov/.webm file, any folder or drive); the path was picked */
	forVideo?: boolean;
	onVideo?: (path: string) => Promise<void>;
	/** p17: the wallpaper picker's top level has a row that opens the phone upload screen (rooted TVs) */
	onPhoneUpload?: () => void;
	onChoose: (choice: WallpaperChoice) => void;
	onClose: () => void;
	textSize?: 'small' | 'medium' | 'large';
	homePreview?: (wallpaperUrl: string, wallpaperCanvas?: HTMLCanvasElement | null, loading?: boolean) => ComponentChildren;
	/** p54l: the same box for the video picker (a still frame of the video with the clock and app row on it) */
	videoPreview?: (wallpaperUrl: string, wallpaperCanvas?: HTMLCanvasElement | null, loading?: boolean) => ComponentChildren;
}

type RowKind = 'phone' | 'net' | 'netsetup' | 'theme' | 'gradient' | 'photos' | 'online' | 'video' | 'root' | 'folder' | 'picture' | 'slideshow' | 'info' | 'retry';

interface PickerRow {
	key: string;
	kind: RowKind;
	label: string;
	detail?: string;
	path?: string;
	/** the slideshow row that also takes the sub-folders */
	deep?: boolean;
}

const VISIBLE_ROWS = 9;
/** One row's height plus the gap below it (`.picker__row`: 84 + 12 px) and the fewest rows ever shown. */
const ROW_PX = 96;
const MIN_ROWS = 3;
const EDGE_PCT = 3.125;
const LIST_PCT = 65.0;
const GAP_PCT = 1.0417;
const HELP_LEFT = `${(EDGE_PCT + LIST_PCT * (100 - 2 * EDGE_PCT) / 100 + GAP_PCT).toFixed(3)}%`;
const themesFolderRow = (): StorageRoot => ({label: tt('picker.themesFolder'), path: THEME_FOLDER});       // read when the picker opens, so the language in use counts (T2b)
const languagesFolderRow = (): StorageRoot => ({label: tt('picker.languagesFolder'), path: LANGUAGE_FOLDER});
const JSON_FILE = /\.json$/i;
const videosFolderRow = (): StorageRoot => ({label: tt('picker.videosFolder'), path: VIDEO_DIR});

const HINTS = {
	get roots () { return tt('picker.pickWhereYourPicturesAre'); },
	get folder () { return tt('picker.okOpensAFolderOr'); }
};

/** Advice shown at the top level of the wallpaper picker (not in the icon picker): a warning, then how to copy files. */
const MB = 1048576;
/** First line is the title. Kept in capitals on purpose (user, P29a). */
const SAVER_WARNING = (): string[] => [
	tt('picker.warningHighPowerConsumption'),
	tt('picker.animatedGifsVideosAndFast'),
	tt('picker.forTheLowestPowerUse'),
	tt('picker.putYourOwnPicturesGifs')
];

const THEME_WARNING = (): string[] => [
	tt('picker.aThemeIsAZip'),
	tt('picker.veryHeavyFontsOrIcons')
];
const THEME_HOWTO = (): string[] => [
	tt('picker.putThemeFilesInMedia'),
	tt('picker.overSshFromAComputer'),
	tt('picker.withWebosDevManagerConnect'),
	tt('picker.tvAddressIsTheIp')
];

// p54a (user): the wallpaper note is 2 lines (was 7: size, limits, scp, Dev Manager, address); the how-to steps live in the docs
const WALLPAPER_NOTE = (): string[] => [
	tt('picker.wallpaperNote1', {mb: Math.round(WALLPAPER.maxBytes / MB), mp: WALLPAPER.maxPixels / 1000000}),
	tt('picker.wallpaperNote2')
];

/** Long paths keep their end (the current folder) and lose the start. */
function shortPath (path: string): string {
	return path.length > 90 ? `…${path.slice(path.length - 89)}` : path;
}

function pictureCount (entries: DirEntry[]): number {
	return entries.filter((e) => !e.isDir).length;
}

function buildRows (path: string | null, roots: StorageRoot[], entries: DirEntry[], failed: boolean, saver = false, userFolder: StorageRoot | null = null, theme = false, language = false, net: NetFolder | null = null, showNet = false, video = false, phone = false, icon = false): PickerRow[] {
	const first: PickerRow = saver
		? {key: 'gradient', kind: 'gradient', label: tt('picker.sameAsTheWallpaper'), detail: tt('picker.theScreenSaverFollows')}
		: {key: 'gradient', kind: 'gradient', label: tt('picker.builtInBackground'), detail: tt('picker.noPictureChangeWhich')};
	const top = (): PickerRow[] => theme ? [] : saver ? [first,
		{key: 'photos', kind: 'photos', label: tt('picker.photosSlideshowBuiltIn'), detail: tt('picker.the25PhotosThat')},
		{key: 'video', kind: 'video', label: tt('picker.builtInVideoScreen'), detail: tt('picker.aVideoThatComes')},
		{key: 'online', kind: 'online', label: tt('picker.onlinePhotosSlideshow'), detail: tt('picker.onlineSaverDetail')}
	] : [first, {key: 'photos', kind: 'photos', label: tt('picker.photosSlideshow'), detail: tt('picker.the25PhotosThat2')},
		{key: 'online', kind: 'online', label: tt('picker.onlinePhotosSlideshow'), detail: tt('picker.onlinePhotosDetail')}];          // p58a (user 2026-12-08): own row under the built-in photos
	if (failed) {
		const rows: PickerRow[] = [{key: 'retry', kind: 'retry', label: tt('picker.tryAgain'), detail: tt('picker.readTheStorageAgain')}];
		if (path === null) rows.unshift(...top());
		return rows;
	}
	if (path === null) {
		const rows: PickerRow[] = top();
		if (phone) rows.push({key: 'phone', kind: 'phone', label: video || saver ? tt('picker.phoneUploadVideo') : icon ? tt('picker.phoneUploadIcon') : tt('picker.phoneUpload'), detail: video || saver ? tt('picker.phoneUploadVideoDetail') : icon ? tt('picker.phoneUploadIconDetail') : tt('picker.phoneUploadDetail')});          // p60b: the video wallpaper and saver pickers send a video; p60c: the icon picker sends one picture
		if (userFolder) rows.push({key: `root:${userFolder.path}`, kind: 'root', label: userFolder.label, detail: tt('picker.putYourOwn', {path: userFolder.path, what: video ? tt('picker.videoFiles') : language ? tt('picker.themeFiles2') : theme ? tt('picker.themeFiles') : saver ? tt('picker.picturesAndVideos') : tt('picker.pictures')}), path: userFolder.path});
		roots.forEach((r) => rows.push({key: `root:${r.path}`, kind: 'root', label: r.label, detail: r.path, path: r.path}));
		if (!roots.some((r) => r.path !== INTERNAL_ROOT.path)) {
			rows.push({key: 'no-usb', kind: 'info', label: tt('picker.noUsbDriveFound'), detail: tt('picker.plugOneInThen')});
		}
		if (showNet) {
			if (net) {
				rows.push({key: 'net', kind: 'net', label: tt('picker.networkFolder'), detail: tt('picker.networkFolderSet', {where: `${net.host}/${net.share}`}), path: NETFOLDER_MOUNT});
				rows.push({key: 'netsetup', kind: 'netsetup', label: tt('picker.networkFolderChange'), detail: tt('picker.networkFolderChangeDetail')});
			} else rows.push({key: 'netsetup', kind: 'netsetup', label: tt('picker.networkFolderNone'), detail: tt('picker.networkFolderNoneDetail')});
		}
		return rows;
	}
	const rows: PickerRow[] = [];
	const count = pictureCount(entries);
	if (count > 0 && !theme) {
		rows.push({
			key: 'slideshow', kind: 'slideshow', label: saver ? tt('picker.useThisFolderFor') : tt('picker.playThisFolderAs'),
			detail: (count === 1 ? tt('picker.onePictureIn', {name: baseName(path)}) : tt('picker.picturesIn', {count, name: baseName(path)}))
		});
	}
	// a folder that has folders inside it: one more row that also takes everything in them (all levels)
	if (entries.some((e) => e.isDir) && !theme) {
		rows.push({
			key: 'slideshow-deep', kind: 'slideshow', deep: true,
			label: saver ? tt('picker.useThisFolderAnd') : tt('picker.playThisFolderAnd'),
			detail: tt('picker.everyPictureInAnd', {baseName: baseName(path)})
		});
	}
	entries.forEach((e) => rows.push({
		key: `${e.isDir ? 'dir' : 'pic'}:${e.name}`,
		kind: e.isDir ? 'folder' : theme ? 'theme' : 'picture',
		label: e.name,
		path: joinPath(path, e.name)
	}));
	if (!rows.length) rows.push({key: 'empty', kind: 'info', label: tt('picker.nothingHere'), detail: language ? tt('picker.thisFolderHasNoLanguage') : theme ? tt('picker.thisFolderHasNo') : tt('picker.thisFolderHasNo2')});
	return rows;
}

/** Folder browser for choosing a wallpaper picture or a slideshow folder.
 *  Top level: the default gradient, USB drives, internal storage. Inside a folder: sub-folders,
 *  pictures, and (when it has pictures) a row that plays the whole folder as a slideshow. */
/** p28: how many browsed pictures keep their preview (blob URL) while the picker is open. */
/** p54f: a finished preview = the picture drawn complete into a small canvas (`canvas`, the file URL already given back), or, when the TV cannot do that, the plain URL. */
interface PreviewItem { url: string; canvas: HTMLCanvasElement | null }
const PREVIEW_CACHE_MAX = 1;          // p54a (user): ONE preview at a time (was 3; several kept previews + the RAM pressure on old TVs)

export function Picker ({forIcon, forSaver, forTheme, onTheme, forLanguage, onLanguage, forVideo, onVideo, onBuiltinVideo, onPhoneUpload, onChoose, onClose, textSize, homePreview, videoPreview}: Props) {
	const [roots, setRoots] = useState<StorageRoot[]>([]);
	const [path, setPath] = useState<string | null>(null);
	const [entries, setEntries] = useState<DirEntry[]>([]);
	const [index, setIndex] = useState(0);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [attempt, setAttempt] = useState(0);
	const [busy, setBusy] = useState(false);
	const remembered = useRef<Record<string, number>>({});
	// the network folder: saved or not, its setup screen, a connect in progress (Back gives it up) and the last message
	const showNet = isWebOS();
	const [net, setNet] = useState<NetFolder | null>(null);
	const [form, setForm] = useState(false);
	const [connecting, setConnecting] = useState(false);
	const [message, setMessage] = useState<{text: string; error: boolean} | null>(null);
	const netTry = useRef(0);
	// p17: hold OK on a file or folder inside Hearth's own folders asks to delete it (a folder asks twice)
	const [del, setDel] = useState<{path: string; name: string; isDir: boolean; step: number} | null>(null);
	// How many rows fit under the title, note and path: the top level (with its warning note) has room for fewer than a folder,
	// and rows below the screen could not be reached (the list showed 9 rows whatever the room). Measured once per change of screen.
	const areaRef = useRef<HTMLDivElement>(null);
	const [fit, setFit] = useState(VISIBLE_ROWS);
	const [preview, setPreview] = useState<PreviewItem | null>(null);
	const [previewFailed, setPreviewFailed] = useState(false);          // p46: the picture could not be read: say so instead of 'Loading…' for ever
	const previewCache = useRef<Map<string, PreviewItem>>(new Map());
	const [frameUrl, setFrameUrl] = useState<string | null>(null);          // p42: one still frame of the highlighted video file
	const [frameState, setFrameState] = useState<'' | 'loading' | 'none'>('');
	const [videoCaps, setVideoCaps] = useState<VideoCaps | null>(null);     // P2c: loaded once when video picker opens
	const [videoWarn, setVideoWarn] = useState<string[]>([]);

	const rows = buildRows(path, roots, entries, !loading && error !== '', !!forSaver, forIcon ? null : forVideo ? videosFolderRow() : forLanguage ? languagesFolderRow() : forTheme ? themesFolderRow() : forSaver ? SAVER_FOLDER : WALLPAPER_FOLDER, !!forTheme || !!forLanguage || !!forVideo, !!forLanguage, net, showNet, !!forVideo, !!onPhoneUpload && showNet && !forTheme && !forLanguage, !!forIcon).filter((r) => !forIcon || (r.kind !== 'gradient' && r.kind !== 'photos' && r.kind !== 'online' && r.kind !== 'video' && r.kind !== 'slideshow'));
	const pathKey = path === null ? '' : path;

	const currentRow = rows[index];
	const currentPicPath = (currentRow && currentRow.kind === 'picture' && currentRow.path) ? currentRow.path : null;

	useEffect(() => {
		setPreviewFailed(false);
		if (!homePreview || !currentPicPath) {
			setPreview(null);
			return;
		}
		const cached = previewCache.current.get(currentPicPath);
		if (cached) {
			previewCache.current.delete(currentPicPath);          // p28: newest last, so the oldest preview is the one released
			previewCache.current.set(currentPicPath, cached);
			setPreview(cached);
			return;
		}
		setPreview(null);          // p54a: never show the previous picture while the next one loads
		let cancelled = false;
		const timer = setTimeout(() => {
			const started = Date.now();
			loadPreviewUrl(currentPicPath, () => cancelled).then(
				(url) => {
					if (cancelled) { releasePicture(url); return undefined; }          // p28: a picture the user already scrolled past is not kept
					// p54f (user: show nothing until the preview is complete): the picture is drawn whole into a small canvas first; the box shows only the finished canvas
					return settlePreview(url, () => cancelled).then((canvas) => {
						if (cancelled) { releasePicture(url); return; }
						const item: PreviewItem = canvas ? {url: '', canvas} : {url, canvas: null};
						if (canvas) releasePicture(url);          // the big file copy is not needed any more
						log(`Picker preview: ready after ${Date.now() - started} ms (${canvas ? 'canvas copy' : 'plain picture'})`);
						previewCache.current.set(currentPicPath, item);
						if (canvas) storePreviewCanvas(currentPicPath, canvas);          // p54l: kept in the disk cache for next time (only after a slow first view)
						while (previewCache.current.size > PREVIEW_CACHE_MAX) {          // p28 (W-H): only the last preview stays (old TVs)
							const oldest = previewCache.current.keys().next().value as string;
							const old = previewCache.current.get(oldest) as PreviewItem;
							if (old.url) releasePicture(old.url);
							previewCache.current.delete(oldest);
						}
						setPreview(item);
					});
				},
				() => {
					if (!cancelled) { setPreview(null); setPreviewFailed(true); }
				}
			);
		}, 120);          // p28a: was 250 ms
		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	}, [currentPicPath, homePreview]);

	const videoPath = forVideo && rows[index] && rows[index].kind === 'theme' && rows[index].path ? (rows[index].path as string) : null;
	useEffect(() => {          // P2c: read TV video caps once per model|fw|sdk, only when video picker opens
		if (!forVideo) return undefined;
		let cancelled = false;
		loadVideoCaps().then((c) => { if (!cancelled) setVideoCaps(c); }, () => undefined);
		return () => { cancelled = true; };
	}, [forVideo]);
	useEffect(() => {          // p42: a still frame of the highlighted video (made on the TV by gst, one call, not kept); none when the TV cannot make one
		setFrameUrl((was) => { if (was) releasePicture(was); return null; });
		setVideoWarn([]);
		if (!videoPath) { setFrameState(''); return undefined; }
		setFrameState('loading');
		let cancelled = false;
		const timer = setTimeout(() => {
			loadVideoFrameUrl(videoPath, () => cancelled).then(
				(url) => { if (cancelled) { releasePicture(url); return; } setFrameUrl(url); setFrameState(''); },
				() => { if (!cancelled) setFrameState('none'); }
			);
			if (videoCaps) checkTvVideoFile(videoPath, videoCaps).then((chk) => { if (!cancelled && !chk.ok) setVideoWarn(chk.warnings); }, () => undefined);
		}, 300);
		return () => { cancelled = true; clearTimeout(timer); };
	}, [videoPath, videoCaps]);
	useEffect(() => () => { setFrameUrl((was) => { if (was) releasePicture(was); return null; }); }, []);

	useEffect(() => {
		return () => {
			previewCache.current.forEach((item) => { if (item.url) releasePicture(item.url); });
			previewCache.current.clear();
		};
	}, []);

	// The advised folders are made when a picker for wallpaper or saver opens (once ever; a deleted folder stays deleted).
	useEffect(() => { if (forVideo) exec(MAKE_VIDEO_FOLDER, 6000).catch(() => undefined); else if (forLanguage) exec(MAKE_LANGUAGE_FOLDER, 6000).catch(() => undefined); else if (forTheme) exec(MAKE_FOLDER_COMMAND, 6000).catch(() => undefined); else if (!forIcon) ensureUserFolders(); }, []);

	// Roots load once; a folder's contents load whenever the path changes.
	useEffect(() => {
		let cancelled = false;
		if (path === null) {
			setLoading(true);
			setError('');
			if (showNet) readNetFolder().then((n) => { if (!cancelled) setNet(n); }, () => undefined);
			listRoots().then(
				(r) => { if (!cancelled) { setRoots(r); setLoading(false); } },
				(e) => { if (!cancelled) { setRoots([]); setError(failureText(e, tt('picker.readTheStorage'))); setLoading(false); } }
			);
		} else {
			setLoading(true);
			setError('');
			listDir(path, !!forSaver, !!forTheme, forLanguage ? JSON_FILE : forVideo ? VIDEO_FILE : undefined).then(
				(list) => { if (!cancelled) { setEntries(list); setLoading(false); } },
				() => { if (!cancelled) { setEntries([]); setError(tt('picker.couldnTReadThisFolder', {v1: whySuffix() || ''})); setLoading(false); } }
			);
		}
		return () => { cancelled = true; };
	}, [path, attempt]);

	const goTo = (next: string | null, restoreIndex: number) => {
		remembered.current[pathKey] = index;
		setEntries([]);
		setIndex(restoreIndex);
		setPath(next);
	};

	const goUp = () => {
		if (path === null) { onClose(); return; }
		const atRoot = roots.some((r) => r.path === path) || path === NETFOLDER_MOUNT;
		const target = atRoot ? null : parentPath(path);
		const restore = remembered.current[target === null ? '' : target] || 0;
		remembered.current[pathKey] = 0;
		setEntries([]);
		setIndex(restore);
		setPath(target);
	};

	const activate = (i: number) => {
		const row = rows[i];
		if (!row || loading || busy || connecting) return;
		setMessage(null);
		switch (row.kind) {
			case 'net': {
				const attempt = ++netTry.current;
				setConnecting(true);
				mountNetFolder().then((r) => {
					if (attempt !== netTry.current) return;        // Back gave it up
					setConnecting(false);
					if (r.ok) goTo(NETFOLDER_MOUNT, 0); else setMessage({text: tt('picker.networkFolderFailed', {why: netReasonText(r)}), error: true});
				}, (e) => {
					if (attempt !== netTry.current) return;
					setConnecting(false);
					setMessage({text: failureText(e, tt('picker.networkFolderFailed', {why: ''})), error: true});
				});
				break;
			}
			case 'phone': if (onPhoneUpload) onPhoneUpload(); break;
			case 'netsetup': setForm(true); break;
			case 'gradient': onChoose({mode: 'gradient'}); break;
			case 'photos': onChoose({mode: 'photos'}); break;
			case 'online': onChoose({mode: 'online'}); break;
			case 'video': if (onBuiltinVideo) onBuiltinVideo(); break;
			case 'retry': setIndex(0); setAttempt((n) => n + 1); break;
			case 'root':
			case 'folder': if (row.path) goTo(row.path, 0); break;
			case 'theme': { const pickFile = forVideo ? onVideo : forLanguage ? onLanguage : onTheme; if (row.path && pickFile) { setBusy(true); pickFile(row.path).then(() => setBusy(false), () => setBusy(false)); } } break;
			case 'picture': if (row.path) onChoose({mode: 'image', path: row.path}); break;
			case 'slideshow': if (path) onChoose(row.deep ? {mode: 'folder', path, recursive: true} : {mode: 'folder', path}); break;
			default: break;
		}
	};

	const handleKey = useCallback((key: NavKey): boolean => {
		switch (key) {
			case 'up': setIndex((i) => clamp(i - 1, 0, Math.max(0, rows.length - 1))); break;
			case 'down': setIndex((i) => clamp(i + 1, 0, Math.max(0, rows.length - 1))); break;
			case 'back': if (connecting) { netTry.current++; setConnecting(false); } else if (!busy) goUp(); break;
			default: break;
		}
		return true;
	}, [rows.length, index, path, roots, loading, entries, busy, connecting]);

	// p17: OK picks (on release); holding OK on a file or folder inside Hearth's own folders asks to delete it
	const askDelete = () => {
		const row = rows[index];
		if (!row || loading || busy || connecting || !row.path || !(row.kind === 'picture' || row.kind === 'theme' || row.kind === 'folder') || !canDelete(row.path)) return;
		setDel({path: row.path, name: row.label, isDir: row.kind === 'folder', step: 1});
	};
	const doDelete = (d: {path: string; name: string; isDir: boolean}) => {
		setDel(null);
		setMessage({text: tt('picker.deleting', {name: d.name}), error: false});
		exec(deleteCommand(d.path, d.isDir), 15000).then((out) => {
			const gone = /deleted/.test(out);
			setMessage({text: gone ? tt('picker.deletedName', {name: d.name}) : tt('picker.couldNotDelete', {name: d.name}), error: !gone});
			setIndex((i) => clamp(i, 0, Math.max(0, rows.length - 2)));
			setAttempt((n) => n + 1);
		}, (e) => { setMessage({text: failureText(e, tt('picker.couldNotDelete', {name: d.name})), error: true}); });
	};
	useKeys(handleKey, !form && !del);
	useOkPress({onPress: () => activate(index), onLongPress: askDelete}, !form && !del);

	useLayoutEffect(() => {
		const el = areaRef.current;
		const box = el ? el.parentElement : null;
		if (!el || !box) return;
		const n = Math.max(MIN_ROWS, Math.min(VISIBLE_ROWS, Math.floor((box.clientHeight - el.offsetTop) / ROW_PX)));
		if (n !== fit) setFit(n);
	}, [path, message, loading, error, connecting, busy, form, rows.length, fit]);

	const start = clamp(index - Math.floor(fit / 2), 0, Math.max(0, rows.length - fit));
	const visible = rows.slice(start, start + fit);
	const iconFor = (row: PickerRow) => row.kind === 'gradient' ? 'default' : row.kind === 'photos' || row.kind === 'online' || row.kind === 'video' ? 'slideshow' : row.kind === 'retry' || row.kind === 'netsetup' ? 'info' : row.kind === 'phone' ? 'app' : row.kind === 'net' ? 'drive' : row.kind === 'theme' ? 'app' : row.kind === 'root' ? (row.path === INTERNAL_ROOT.path || row.path === WALLPAPER_FOLDER.path || row.path === SAVER_FOLDER.path || row.path === THEME_FOLDER || row.path === LANGUAGE_FOLDER ? 'folder' : 'drive') : row.kind;

	const cancelDel = () => setDel(null);
	const folderStep2 = !!(del && del.isDir && del.step === 2);

	if (form) {
		return <NetFolderForm saved={net} onClose={() => setForm(false)} onDone={(text) => { setForm(false); setIndex(0); setAttempt((n) => n + 1); setMessage({text, error: false}); }} />;
	}

	return (
		<div class="screen screen--picker">
			<div class="settings" data-text-size={textSize || 'medium'}>
				<h1 class="settings__title">{forVideo ? tt('picker.chooseAVideo') : forLanguage ? tt('picker.loadALanguage') : forTheme ? tt('picker.loadATheme') : forIcon ? tt('picker.chooseAPictureForThe') : forSaver ? tt('picker.chooseScreenSaverPictures') : tt('picker.chooseWallpaper')}</h1>
				<p class="settings__hint">{connecting ? tt('picker.networkFolderConnecting') : busy ? (forLanguage ? tt('picker.loadingTheLanguage') : tt('picker.loadingTheTheme')) : forVideo ? (path === null ? tt('picker.pickWhereTheVideo') : tt('picker.okOpensAFolderVideo')) : forLanguage ? (path === null ? tt('picker.pickWhereTheLanguage') : tt('picker.okOpensAFolderLanguage')) : forTheme ? (path === null ? tt('picker.pickWhereTheThemeFile') : tt('picker.okOpensAFolderOr')) : path === null ? HINTS.roots : HINTS.folder}{path !== null && canDelete(path + '/x') ? ` ${tt('picker.holdOkDeletes')}` : ''}</p>
				{path === null && forSaver && (
					<div class="picker__note">
						<div class="picker__note-title">{SAVER_WARNING()[0]}</div>
						<div class="picker__note-para">{SAVER_WARNING().slice(1).map((line) => <div key={line} class="picker__note-line">{line}</div>)}</div>
					</div>
				)}
				{path === null && forTheme && !forLanguage && (
					<div class="picker__note">
						<div class="picker__note-title">{tt('picker.beforeYouChoose')}</div>
						<div class="picker__note-para">{THEME_WARNING().map((line) => <div key={line} class="picker__note-line">{line}</div>)}</div>
						<div class="picker__note-para">{THEME_HOWTO().map((line) => <div key={line} class="picker__note-line">{line}</div>)}</div>
					</div>
				)}
				{path === null && forLanguage && (
					<div class="picker__note">
						<div class="picker__note-title">{tt('picker.beforeYouChoose')}</div>
						<div class="picker__note-para">{[tt('picker.languageNote1'), tt('picker.languageNote2'), tt('picker.languageNote3')].map((line) => <div key={line} class="picker__note-line">{line}</div>)}</div>
					</div>
				)}
				{path === null && !forIcon && !forSaver && !forTheme && !forLanguage && !forVideo && (
					<div class="picker__note">
						<div class="picker__note-title">{tt('picker.beforeYouChoose2')}</div>
						<div class="picker__note-para">{WALLPAPER_NOTE().map((line) => <div key={line} class="picker__note-line">{line}</div>)}</div>
					</div>
				)}
				{path === null && forVideo && videoCaps && (
					<div class="picker__note">
						<div class="picker__note-title">{tt('picker.videoLimits', {model: videoCaps.modelName})}</div>
						<div class="picker__note-para"><div class="picker__note-line">{tt('picker.videoLimitsText', {caps: capsSummary(videoCaps)})}</div></div>
					</div>
				)}
				{videoWarn.length > 0 && path !== null && (
					<div class="picker__status picker__status--error">{videoWarn.join(' ')}</div>
				)}
				<div class="picker__path">{path === null ? tt('picker.locations') : shortPath(path)}</div>
				{message && <div class={`picker__status${message.error ? ' picker__status--error' : ''}`}>{message.text}</div>}
				{homePreview && path !== null && (
					<div class="help" style={{left: HELP_LEFT, top: '220px'}} aria-hidden="true">
						<div class="help__box">
							<div class="help__title">{rows[index]?.kind === 'picture' ? rows[index].label : tt('picker.previewWallpaper')}</div>
							<div class="help__body">{rows[index]?.kind === 'picture' ? (preview ? tt('picker.previewNote') : previewFailed ? tt('picker.previewNone') : tt('picker.loading')) : tt('picker.previewHelp')}</div>
							{rows[index]?.kind === 'picture' ? homePreview(preview ? preview.url : '', preview ? preview.canvas : null, !preview && !previewFailed) : null}          {/* p38: the box (clock and apps on a plain background) shows at once for the focused picture only; the picture fades in when read */}
						</div>
					</div>
				)}
				{forVideo && !homePreview && path !== null && (
					<div class="help" style={{left: HELP_LEFT, top: '220px'}} aria-hidden="true">
						<div class="help__box">
							<div class="help__title">{videoPath ? rows[index].label : tt('picker.videoFrameTitle')}</div>
							<div class="help__body">{videoPath ? (frameState === 'loading' ? tt('picker.loading') : frameState === 'none' ? tt('picker.videoFrameNone') : tt('picker.videoFrameNote')) : tt('picker.videoFrameHelp')}</div>
							{videoPath ? (videoPreview ? videoPreview(frameUrl || '', null, frameState === 'loading') : frameUrl ? <div class="homeprev"><img class="videoframe" src={frameUrl} alt="" /></div> : null) : null}          {/* p42/p54l: the still frame of the video in the same box as the picture preview (clock and app row on it, spinner while it loads) */}
						</div>
					</div>
				)}
				<div class={`picker${(homePreview || forVideo) && path !== null ? ' picker--with-preview' : ''}`} ref={areaRef}>
					{loading && <div class="picker__status">{tt('picker.loading')}</div>}
					{!loading && error && <div class="picker__status picker__status--error">{error}</div>}
					{!loading && visible.map((row, n) => {
						const i = start + n;
						return (
							<div
								key={row.key}
								class={`picker__row${i === index ? ' picker__row--focused' : ''}${row.kind === 'info' ? ' picker__row--info' : ''}`}
								onMouseEnter={() => setIndex(i)}
								onClick={() => { setIndex(i); activate(i); }}
							>
								<PickerIcon kind={iconFor(row)} />
								<div class="picker__text">
									<div class="picker__label">{row.label}</div>
									{row.detail && <div class="picker__detail">{row.detail}</div>}
								</div>
							</div>
						);
					})}
				</div>
			</div>
			{del && (
				<Notice
					key={`del${del.step}`}
					title={folderStep2 ? tt('picker.deleteAllTitle') : del.isDir ? tt('picker.deleteFolderTitle') : tt('picker.deleteFileTitle')}
					text={folderStep2 ? tt('picker.deleteAllText', {name: del.name}) : del.isDir ? tt('picker.deleteFolderText', {name: del.name}) : tt('picker.deleteFileText', {name: del.name})}
					buttons={[
						{label: tt('picker.deleteCancel'), run: cancelDel},
						{label: folderStep2 ? tt('picker.deleteEverything') : tt('picker.deleteYes'), tone: 'danger', run: () => { if (del.isDir && del.step === 1) setDel({...del, step: 2}); else doDelete(del); }}
					]}
					onBack={cancelDel}
				/>
			)}
		</div>
	);
}
