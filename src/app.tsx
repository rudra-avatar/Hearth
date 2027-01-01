import {HomeKey} from './screens/HomeKey';
import {Updates} from './screens/Updates';
import {ExtraKeys} from './screens/ExtraKeys';
import {setMonoIcons} from './lib/monoicon';
import {useCallback, useEffect, useMemo, useRef, useState} from 'preact/hooks';
import {Home, type Appearance} from './screens/Home';
import {Settings, type SettingsTab} from './screens/Settings';
import {WidgetPreview} from './components/WidgetPreview';
import {HomePreview} from './components/HomePreview';
import {PowerOnPicker, type PowerOnChoice} from './screens/PowerOnPicker';
import {activateSavedTheme, deleteTheme, ensureThemeFonts, loadThemeZip, removeLoadedTheme, readLoadedTheme, saveLoadedTheme, type LoadOutcome} from './lib/theme';
import {themeSlug} from './lib/themeslug';
import type {ThemeData} from './lib/themefile';
import {applyWholeTheme, mismatchText, removeThemeParts, themeMismatch} from './lib/themeapply';
import {activeSlug, savedIndex} from './lib/themelist';
import {isThemeFont} from './lib/clockfont';
import {Picker, type WallpaperChoice} from './screens/Picker';
import {PhoneUpload} from './screens/PhoneUpload';
import type {PhoneMode} from './lib/phoneupcmd';
import {buildLook} from './lib/phonelook';
import {CityPicker} from './screens/CityPicker';
import {Recents} from './screens/Recents';
import {lazyTab} from './lib/lazytab';
import {SourceEditor} from './screens/SourceEditor';
import {LinkForm} from './screens/LinkForm';
import {isLinkId, linkApp, linkLaunch, removeLink} from './lib/links';
import {iconFromFile} from './lib/customicon';
import {log, logLines, allLogLines} from './lib/log';
import {noteLife, previousLife} from './lib/lifemark';
import {enqueueBootTask, startDelay, TIER2_MS, TIER3_MS} from './lib/startup';
import {debugPages, reportText} from './lib/debuginfo';
import {startOkDiag} from './lib/okdiag';
import {HEARTH_VERSION} from './config/version';
import {autoIcon, setEdit, type SourceEdit} from './lib/sourceicons';
import {Toast, type ToastMessage} from './components/Toast';
import {PhotoShow, Wallpaper} from './components/Wallpaper';
import {VideoWallpaper} from './components/VideoWallpaper';
import {applyVideoBlack, videoBlackOn, SAVER_SHOW_EVENT, SAVER_SHOW_FAILED_EVENT, VIDEO_SAVER_AFTER_PAUSE_MS} from './lib/videowall';
import {applyVideoFrame} from './lib/videoframe';
import {INTERNAL_ROOT, listRoots, loadVideoFrameUrl, releasePicture} from './lib/wallpaper';
import {THEME_FOLDER} from './lib/themecmd';
import type {TileModel} from './components/Tile';
import {forgetTv, pairWithTv} from './lib/ssap';
import {NOROOT_MOCK} from './config/features';
import {cacheApps, cachedApps, clearIconCache, exec, listApps, probeRoot, shellQuote, type AppEntry} from './lib/apps';
import {checkUpdates} from './lib/updates';
import {NOTICE_RETRY_MS, dayKey, noticeDelay, noticeDue, noticeVerdict, readNoticeState, saveNoticeState} from './lib/updatenotice';
import {failureText, lastFailure, lastFailureDetail, rootState, whySuffix} from './lib/failure';
import {keepKnownIcons, sameApps} from './lib/appcache';
import type {TimeFormat} from './lib/clock';
import {cacheInputs, cachedInputs, describeInputs, listInputs, MOCK_INPUTS, readCecDevices, sameInputs, withDeviceNames, type CecDevice, type InputSource} from './lib/inputs';
import {launchApp, launchLgHome, launchSystemSettings} from './lib/launch';
import {lgHomeLearnRequested, openLgHomeByKey} from './lib/lghome';
import {openRequest} from './lib/keyactcmd';
import {customFilesOf, exportThemeBase} from './lib/themeexport';
import {isWebOS} from './lib/luna';
import {listenOwner, listening, resumeListening} from './lib/keydetect';
import {hearthCodes, keyLabel, readRecord, type AutoResult} from './lib/homekeycore';
import {retirePointerBlock} from './lib/pointergone';
import {kickEngineStart, setEngineAtBoot} from './lib/homeengine';
import {readBinds, setHomeKey, syncKeepBind, upgradeHomeBind} from './lib/homekey';
import {isHomeLaunch} from './lib/homekeycore';
import {Notice, type NoticeButton} from './components/Notice';
import {Preload} from './screens/Preload';
import {EssentialsEdit} from './screens/EssentialsEdit';
import {homeAppMessage, readHomeApp, restoreHomeApp, setHearthAsHome} from './lib/homeapp';
import {clearPowerOnApp, powerOnMessage, readPowerOn, restartTv, setPowerOnApp} from './lib/poweron';
import {needsRestart, powerOnName} from './lib/poweroncmd';
import {applyPreload} from './lib/preload';
import {applyKeepReady, readKeepReport, refreshKeepScript, readKeepList, readKeepStatus} from './lib/keepready';
import {applyPassiveHome} from './lib/passivehome';
import {passiveMessage} from './lib/passivehomecmd';
import {cleanupDone, cleanupOldBlock} from './lib/noupdate';
import {KEEP_WARNING, keepMessage, keepProblemText, statusMatches} from './lib/keepreadycmd';
import {askKeepAlive, askedRecently} from './lib/keepalive';
import {hidePointerOnForeground, startPointerGuard} from './lib/pointer';
import {startLogFile, writeReport, previousRunLines} from './lib/logfile';
import {readStats, type SystemStats, getLogo, setLogo, closeLgHome} from './lib/system';
import {readAnyHookMapping, readInputHookInUse} from './lib/hookguard';
import {getHookStatus, hookMessage, installHomeHook, launchParams, logLine, markAliveSoon, reapplyHomeHook, removeHomeHook, setBackReopen, stockHome} from './lib/homehook';
import {SAVER_PHOTOS, SAVER_VIDEO, SAVER_ONLINE, saverSource, saverProvider, saverCategory, saverVideoNameProblem} from './lib/saverconfig';
import {firstSaverPicture, refreshSaverPictures} from './lib/onlinesaver';
import {installSaver, reapplySaver, removeSaver, saverMessage, saverSettings, showSaverReport} from './lib/screensaver';
import {cleanupMessage, removeTakeover} from './lib/takeover';
import {getSamStatus, installSamHome, kickSamBoot, reapplySamHome, removeSamHome, samMessage, stockSam} from './lib/samhome';
import {t as tt} from './i18n';
import {applyLanguage, removePack, bundledReady, loadBundled, reapply} from './i18n/pack';
import {loadPackFile} from './lib/langpack';
import {PACK_ID, isBundledLanguage} from './lib/languages';
import {applyPref, disabledReason, essentialIds, findPref, homeReplacementOn, GROUP_PREFIX, optionsFor, resetLook, type Press, type PrefTab, type SystemInfo} from './lib/prefs';
import {exportSettings, importSettings, SETTINGS_FILE} from './lib/settingsexport';
import {bindToAction, hasSystemRestore, type BackupKey, type LgHomeRestore, type MemoryRestore, type PowerOnRestore, type SaverRestore, type SystemRestore, type VideoRestore} from './lib/backupcore';
import {extraCount, setExtraKey} from './lib/extrakeys';
import {readPreload, setPreloadOff} from './lib/preload';
import {storeReport} from './lib/storeguard';
import {setProbeContext} from './lib/probecontext';
import {loadConfig, saveConfig, saveConfigSoon, saveConfigVerified, setSaveFailHandler, isMonoStyle, effectiveIconStyle, hasLightTile, toggleId, DEFAULT_WALLPAPER, withBackedUpLook, dropPrefsBackup, type UserConfig} from './lib/storage';
import {readLastOpened, writeLastOpened} from './lib/homefocus';
import {startNavSounds} from './lib/navsound';
import {markOpened} from './lib/coldstart';
import {onlineSourceKey} from './lib/onlinephotos';
import {saveOnlinePicture} from './lib/onlinesave';
import {setOnlineErrorHandler} from './lib/onlinesource';
import {applyTheme, THEMES} from './theme/tokens';
import {setRootVars} from './lib/cssvars';
import {iconInkVars} from './lib/clockcolor';
import {applyBackground, ONLINE_SHOW, PHOTO_SHOW} from './lib/backgrounds';
import {mark, startupSplit} from './lib/perfmarks';
import {noteFirstScreen} from './lib/firstscreen';
import {aboutText, readHomebrewVersion, readIp, readVersions, type Versions} from './lib/about';
import {useTimeFormat} from './hooks/useTimeFormat';
import {AppMenu} from './components/AppMenu';
import {extendOrder, hiddenAfterUpgrade, toggleHidden, visibleApps} from './lib/apporder';
import {buildTargets, type RemapTarget} from './lib/maptargets';
import {keyFilterRetired, retireKeyFilter} from './lib/remapgone';
import {noteOpenedSinceBoot, seenSinceBoot} from './lib/recents';
import {markOpenedAgain, readClosed, writeClosed} from './lib/recentsown';
import {noteRecent, noteUsage, orderByUsage, readRecent, readUsage, writeRecent, writeUsage} from './lib/recency';
import {addTvInput, removeTvInput, TV_INPUT_LOG} from './lib/tvinput';
import {guardAtStart, noteGuardChange, readBootTrace} from './lib/bootguard';
import {uninstallApp, uninstallVerdict, UNINSTALL_LOG} from './lib/uninstall';
import {undoAll, UNDO_LOG} from './lib/undoallcmd';
import {appTile, inputTile, pickInOrder} from './lib/tiles';
import {orderTiles, orderUpdate, stepKeys} from './lib/tileorder';
import {SPINNER_LIMIT_MS, APP_ID, TIMING} from './config/constants';
import {useSpinnerLimit} from './hooks/useSpinnerLimit';
import {LEGACY, PROBE_ENABLED, WEATHER_ENABLED} from './config/features';
import {VIDEO_TRIALS_ID} from './lib/probevideo';
import {runVideoTrials} from './lib/probevideotrials';
import {PROBE_TESTS, RUN_ALL_ID, bad as probeBad, probeOptions, runAll, withLimit, type ProbeState} from './lib/probe';
import {fetchWeather} from './lib/weathernet';
import {FRESH_MS, isFresh, readWeatherCache, usableCached, weatherView, writeWeatherCache, type City, type WeatherData} from './lib/weather';
import {CONNECT_APPS_NOTE} from './config/connectapps';
import {flushKeys, noteRelaunch, noteReset, sinceKey} from './lib/hlstats';

type Screen = 'home' | 'settings' | 'picker' | 'saverpicker' | 'cities' | 'source' | 'iconpicker' | 'homekey' | 'preload' | 'poweron' | 'extrakeys' | 'themes' | 'languages' | 'updates' | 'essedit' | 'links' | 'videopicker' | 'phoneupload';

const TAB = {apps: 'apps', sources: 'sources', links: 'links', appsSources: 'appsources', essentials: 'essentials', look: 'look', clock: 'clock', wallpaper: 'wallpaper', saver: 'saver', system: 'system', debug: 'debug', tests: 'tests'} as const;
const HOME_KEY_MS = 1000;               // p33e: a Home key seen this long before a relaunch makes it a Home press
const RETURN_PRESS_MS = 2000;       // F2: a Home relaunch this soon after a return is the press that caused it
const DOUBLE_HOME_MIN_MS = 150;        // p33e: two relaunches between these two gaps = Home pressed twice (fallback)
const DOUBLE_HOME_MS = 2000;           // p11 (user 2026-11-14): two Home presses up to 2 s apart leave Settings (was 800 ms)
/** The raw launch parameters of the page ('' when none). */
const launchParamsRaw = (): string => {
	try { return String((window as unknown as {PalmSystem?: {launchParams?: string}}).PalmSystem?.launchParams || ''); } catch (e) { return ''; }
};
const HIDDEN_GRACE_MS = 3000;           // p24: hidden for less than this does not close Settings or the other screens
const MISC = {lgHome: 'lg-home', settings: 'settings', system: 'system-settings'} as const;

/** The three tiles that always end the row. */
const MISC_TILES: TileModel[] = [
	{key: MISC.lgHome, get label () { return tt('app.lgHome'); }, glyph: 'house'},          // LF1: getters, the text follows a language change
	{key: MISC.system, get label () { return tt('app.systemSettings'); }, glyph: 'tv'},
	{key: MISC.settings, get label () { return tt('app.hearthSettings'); }, glyph: 'gear'}
];

export function App () {
	// W2: Hearth was left while listening for buttons (the user pressed Home) and starts again within the window: back to the button screen, which finishes the mapping and shows its pop-up
	const [videoTrial, setVideoTrial] = useState(false);          // Test 148: the video picker chooses a file to try, not the wallpaper
	const [screen, setScreen] = useState<Screen>(() => (listening(resumeListening()) ? (listenOwner() === 'extrakeys' ? 'extrakeys' : 'homekey') : 'home'));
	const [phoneMode, setPhoneMode] = useState<PhoneMode>('wall');          // p60b: what the phone upload screen sends (pictures, video wallpaper, saver video)
	const settingsOpen = screen !== 'home';   // Settings stays open under its sub-screens (editor, pickers)
	const [config, setConfig] = useState<UserConfig>(loadConfig);
	applyLanguage(config.language);       // T2b: the texts follow the saved language (cheap when nothing changed; a loaded pack was already applied at start-up)
	const [apps, setApps] = useState<AppEntry[]>(cachedApps);      // last known list: the row is drawn at once
	const statsRef = useRef<SystemStats | null>(null);
	const [okLines, setOkLines] = useState<string[]>([]);              // 2.3.5 P3: Hold OK test page
	const [debugTick, setDebugTick] = useState(0);                    // bumped when the Debug tab opens, so it shows fresh events
	const listInfo = useRef<{source: string; count: number; at: number} | null>(null);
	const weatherNote = useRef('off');
	const [editKey, setEditKey] = useState<string | null>(null);      // the source being edited (Settings → Apps or Sources → hold OK on a tile)
	const [versions, setVersions] = useState<Versions>({});          // shown at the bottom right of Settings (read when Settings opens)
	const [probe, setProbe] = useState<ProbeState>({});            // Tests tab (probe builds only): answers shown in the rows
	const [asleep, setAsleep] = useState(document.hidden);
	const [wakes, setWakes] = useState(0);                    // counts each return to the front and each relaunch (list refresh, screens close)
	const [homeResets, setHomeResets] = useState(0);          // p22b: counts only the genuine returns (back from another app, TV start); only these put the highlight back at its start
	const wasHidden = useRef(document.hidden);
	const screenRef = useRef<Screen>(screen);                // p24: the effect below runs once, so it reads the open screen here
	screenRef.current = screen;
	const homeKeyAt = useRef(0);                              // p33e: when a Home key last reached the page
	const usedHomeKey = useRef(0);                            // 2.3.5 P3: the Home key press that already restarted the highlight
	const homeAgain = useRef(false);                          // 2.3.5 P3: this restart is Home pressed on the home screen itself
	const homeStuck = useRef(false);                          // F2: Home already went from the last app to the first: it stays on the first until an app is left again
	const returnedAt = useRef(0);                             // F2: when Hearth came back to the front; the Home relaunch that brought it is not a second press
	const hiddenHomeAt = useRef(0);                           // F2: that relaunch arrived before the page knew it was in front again
	const overlayOpen = useRef(false);                        // 2.3.5 P3: the tile menu or Recent apps is open
	const lastRelaunchAt = useRef(0);                         // p33e: when the last relaunch in front came
	const hiddenAt = useRef(0);                               // p24: when the page was first seen hidden (0 = visible)
	const [recents, setRecents] = useState(false);          // the Recent apps panel (Back on the home screen)
	const openRecents = useCallback(() => setRecents(true), []);
	const closeRecents = useCallback(() => setRecents(false), []);
	const [applied] = useState(() => { const l = readLoadedTheme(); return {t: (l ? l.theme : null) as ThemeData | null}; });          // P82: the theme whose parts are in the settings now
	const prevSel = useRef(config.themeSel);
	const [themeRev, setThemeRev] = useState(0);          // P81: bumped when the theme's pictures change, so the tiles are drawn again
	const [notice, setNotice] = useState<{title: string; text: string; buttons: NoticeButton[]; onBack?: () => void} | null>(null);       // a pop-up (warning or question)
	const chooseWallpaperRef = useRef<(choice: WallpaperChoice) => void>(() => undefined);          // p59d
	const [hidePractice, setHidePractice] = useState(false);     // R10: the person is trying the Hold OK way before the Settings tile is hidden
	const [tileBack, setTileBack] = useState(false);               // R10: Down x5 showed the hidden Settings tile again, until the next start
	const [menu, setMenu] = useState<{key: string; title: string; app: AppEntry | null; direct?: boolean; link?: boolean} | null>(null);   // the tile whose Move / Hide / Uninstall menu is open
	overlayOpen.current = !!menu || recents;
	const [focus, setFocus] = useState<{key: string; seq: number} | undefined>(undefined);               // asks Home to follow a moved tile
	const [moveMode, setMoveMode] = useState<{picked: string | null} | null>(null);                     // 2.0.3 T2: the home row's move mode (`picked` = the tile held up)
	const keysRef = useRef<string[]>([]);                                                               // the saved order as it is right now (a second key press before the redraw builds on it)
	const bootFirst = useRef(false);                                   // H1: this page started with the TV: the highlight starts on the first app
	const lastOpened = useRef<string | null>(readLastOpened());       // the app or input opened last (Settings -> Look -> When Home is pressed)
	const recentRef = useRef<string[] | null>(null);                  // the opened tiles, newest first (tie-break of Most used); read when first needed
	const usageRef = useRef<Record<string, number> | null>(null);     // open counts per tile (Settings -> Apps -> Most used); read when first needed
	const noteOpened = useCallback((key: string) => {
		if (lastOpened.current !== key) { lastOpened.current = key; writeLastOpened(key); }
		homeStuck.current = false;          // F2
		bootFirst.current = false;          // H3a: until an app is opened after the TV started, the first app stays the highlight
		markOpened();                       // H3a: /tmp/hearth-opened, once per page start
		log(`home: opened tile noted ${key}`);
		noteOpenedSinceBoot(key);          // F5
		const next = noteRecent(recentRef.current || readRecent(), key);
		recentRef.current = next;
		writeClosed(markOpenedAgain(readClosed(), key));          // p52j (#69): opened again = no longer closed in the own recent list
		writeRecent(next);          // the row itself reorders when Hearth next comes to the front (see orderedTiles)
		const counts = noteUsage(usageRef.current || readUsage(), key);
		usageRef.current = counts;
		writeUsage(counts);
	}, []);
	const [settingsTab, setSettingsTab] = useState('');            // the Settings tab showing (Widget tab: live preview, P76)
	useEffect(() => { if (screen === 'home' && settingsTab) setSettingsTab(''); }, [screen]);        // Settings opens on its first tab again
	// p22d (user): the Widget preview does not tick; its time is read when the tab opens and again when a clock setting changes
	const [previewNow, setPreviewNow] = useState(() => new Date());
	useEffect(() => { if (screen === 'settings' && settingsTab === TAB.clock) setPreviewNow(new Date()); }, [screen, settingsTab, config.clock, config.clockFormat]);
	const remoteWarned = useRef(false);
	/** R6: once per session, before a remote-button screen opens: what to do if the remote stops answering. */
	const askRemoteWarning = useCallback((go: () => void) => {
		if (remoteWarned.current) { go(); return; }
		setNotice({
			title: tt('app.beforeYouMapButtons'),
			text: tt('app.mappingButtonsChangesHow'),
			buttons: [
				{label: tt('app.proceed'), run: () => { remoteWarned.current = true; setNotice(null); go(); }},
				{label: tt('appmenu.cancel'), tone: 'light', run: () => setNotice(null)}
			],
			onBack: () => setNotice(null)
		});
	}, []);
	const replaceRef = useRef(config.replaceHome || config.samHome);
	const [allInputs, setInputs] = useState<InputSource[]>(() => (isWebOS() ? cachedInputs() : []));      // p12: last known inputs, drawn with the apps at once
	// the launcher itself may be in the TV's input list (see Options): it is not offered as a source
	const inputs = useMemo(() => allInputs.filter((i) => i.appId !== APP_ID), [allInputs]);
	const editsRef = useRef(config.sourceEdits);          // p30: for the log lines of the input list (read inside an effect that runs once)
	editsRef.current = config.sourceEdits;
	const cachedAtStart = useRef<InputSource[] | null>(allInputs);          // the list drawn at the first paint (the cache)
	const tvInput: boolean | null = allInputs.length === 0 ? null : allInputs.some((i) => i.appId === APP_ID);
	const [weather, setWeather] = useState<WeatherData | null>(() => (WEATHER_ENABLED ? readWeatherCache() : null));
	const weatherRef = useRef(weather);
	weatherRef.current = weather;
	const [toast, setToast] = useState<ToastMessage | null>(null);
	const [restoring, setRestoring] = useState(false);          // p56c2: spinner (and no input) while an import turns system settings on one by one
	const [videoSearch, setVideoSearch] = useState(false);          // 2.3.6 S4: spinner (and no input) while the first video method is found
	const [exporting, setExporting] = useState(false);          // p54i: spinner while Export theme runs
	const [themeBusy, setThemeBusy] = useState(false);          // spinner (and no input) while a theme zip is loaded
	const [saverBusy, setSaverBusy] = useState('');          // G2: spinner text (and no input) while the screen saver is started or set to online pictures
	const saverSent = useRef('');          // G2: settings already applied under that spinner: the saver effect skips them
	const [onlineBusy, setOnlineBusy] = useState(false);          // O3: spinner (same as screensaver) while the online wallpaper slideshow fetches its first/switched picture
	const [nextBusy, setNextBusy] = useState(false);          // p61: spinner (and no input) from OK on *Wallpaper: next picture now* until the picture is shown or the try failed
	const [saving, setSaving] = useState(false);          // p59d: spinner (and no input) while the online wallpaper is saved to the TV
	const [locBusy, setLocBusy] = useState(false);          // p54l: spinner (and no input) while Export location reads the USB drives
	useEffect(() => {          // p61: the wallpaper says when the next picture is shown (or failed); time limit: useSpinnerLimit (F1)
		if (!nextBusy) return undefined;
		const end = () => setNextBusy(false);
		window.addEventListener('hearth-next-done', end);
		return () => window.removeEventListener('hearth-next-done', end);
	}, [nextBusy]);
	const toastTimer = useRef(0);
	const closedAt = useRef(0);
	const [systemInfo, setSystemInfo] = useState<SystemInfo>({homeHook: null});
	const [powerOnBusy, setPowerOnBusy] = useState(false);       // "When the TV turns on" is being changed (P55b)
	const tvFormat = useTimeFormat();

	// p59: an online provider that does not answer twice in a row: one pop-up (per provider and page start) says why; the picture on screen stays.
	useEffect(() => {
		setOnlineErrorHandler((source, reason) => {
			const provider = source === 'picsum' ? tt('onlineprov.picsum') : source === 'bing' ? tt('onlineprov.bing') : source === 'wordpress' ? tt('onlineprov.wordpress') : source === 'minimalistic' ? tt('onlineprov.minimalistic') : source === 'any' ? tt('onlineprov.all') : tt('onlineprov.wallhaven');
			setNotice((previous) => previous || {
				title: tt('online.errorTitle'), text: tt('online.errorText', {provider, reason}),
				buttons: [{label: tt('app.ok'), run: () => setNotice(null)}], onBack: () => setNotice(null)
			});
		});
		return () => setOnlineErrorHandler(null);
	}, []);

	// p59b (user 2026-12-09): *When Home is pressed* = last app opened also holds right after a TV start (the H3a first-app reset after a boot is gone;
	// it jumped from the last app to the first one seconds after the start, when the marker read answered). `bootFirst` stays false.

	// With the hand-over helper on, note in its log how long this launcher took to show its first screen.
	useEffect(() => {
		if (!isWebOS()) return undefined;
		const noHelper = !config.replaceHome && !config.samHome;
		const frame = window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
			const began = window.performance && window.performance.timing ? window.performance.timing.navigationStart : 0;
			if (noHelper) {          // P94: no helper (non-root): the line goes to the Debug tab and the last starts are kept
				if (began) noteFirstScreen(`${Date.now() - began} ms after the page started (hidden: ${document.hidden}) launch: ${launchParams()} | ${previousLife()} | ${startupSplit()}`);
				return;
			}
			markAliveSoon(began ? `launcher: first screen ${Date.now() - began} ms after the page started (hidden: ${document.hidden}) launch: ${launchParams()} | keep: ${config.keepReady ? 'on' : 'off'} | ${previousLife()} | ${startupSplit()}` : undefined);
		}));
		return () => window.cancelAnimationFrame(frame);
	}, []);

	// While LG preloaded apps are switched off (Settings -> System -> Memory): tell the TV's preload manager again, a few seconds
	// after the start (it forgets the live change when it restarts; the start-up link does the same at every boot).
	useEffect(() => {
		if (!config.preloadOff || !isWebOS()) return undefined;
		return enqueueBootTask('preload', 2, () => { log(`startup: preload at page +${Math.round(performance.now())} ms`); return applyPreload(); }, 30000);
	}, []);

	// The helper watcher and the key engine's start-up job are started from main.tsx (lib/earlystart.ts) after the first frame (P56).

	// Colours follow the theme setting.
	useEffect(() => {
		const a = config.fadeStrength / 100;
		setRootVars({'--fade-display': a > 0 ? 'block' : 'none', '--fade-height': `${config.fadeHeight}%`, '--fade-a': String(a), '--fade-b': (a * 0.55).toFixed(3), '--fade-c': (a * 0.2).toFixed(3)});
	}, [config.fadeStrength, config.fadeHeight]);
	const stillShown = useRef(false);
	useEffect(() => {          // p41 + P2b; p2d: at start the still is decoded after the first screen (it cost about 0.4 s there)
		const on = videoBlackOn(config.videoWall, config.videoWallPath);
		applyVideoBlack(on);
		const timer = window.setTimeout(() => { stillShown.current = true; applyVideoFrame(on, config.videoWallPath); }, stillShown.current ? 0 : 500);
		return () => window.clearTimeout(timer);
	}, [config.videoWall, config.videoWallPath]);
	const [videoStill, setVideoStill] = useState<{path: string; url: string} | null>(null);
	useEffect(() => {          // p46: while a video wallpaper is on, the Settings preview shows one still frame of that video (gst, one call, kept in memory only); made when Settings opens, not at start-up
		const path = config.videoWall && config.videoWallPath ? config.videoWallPath : '';
		if (!path) { setVideoStill((was) => { if (was) releasePicture(was.url); return null; }); return undefined; }
		if (screen !== 'settings' || (videoStill && videoStill.path === path)) return undefined;
		let cancelled = false;
		loadVideoFrameUrl(path, () => cancelled).then(
			(url) => { if (cancelled) { releasePicture(url); return; } setVideoStill((was) => { if (was) releasePicture(was.url); return {path, url}; }); },
			() => undefined
		);
		return () => { cancelled = true; };
	}, [screen, config.videoWall, config.videoWallPath]);
	const videoOn = !!(config.videoWall && config.videoWallPath);
	const videoStillUrl = videoOn && videoStill && videoStill.path === config.videoWallPath ? videoStill.url : undefined;
	useEffect(() => { applyTheme(config.theme); applyBackground(config.background, THEMES[config.theme], config.wallpaper.mode === 'gradient', config.wallpaperOpacity); }, [config.theme, config.background, config.wallpaper.mode, config.wallpaperOpacity]);
	// p54e: Wallpaper: opacity also dims a video wallpaper (black layer of the missing share; the video plane itself cannot fade)
	useEffect(() => { const share = ((100 - config.wallpaperOpacity) / 100).toFixed(2); setRootVars({'--video-dim': config.wallpaperOpacity < 100 ? `rgba(0,0,0,${share})` : 'transparent'}); }, [config.wallpaperOpacity]);
	// P77 Icon colour: overrides the shape colours of the mono styles after the theme's own; Follow theme re-applies the theme (once, only after an override).
	const inkOverridden = useRef(false);
	useEffect(() => {
		const vars = isMonoStyle(effectiveIconStyle(config.iconStyle, config.theme)) ? iconInkVars(config.iconColor, config.iconLight) : null;
		if (!vars && !inkOverridden.current) return;
		applyTheme(config.theme);
		inkOverridden.current = !!vars;
		if (vars) setRootVars(vars);
	}, [config.theme, config.iconColor, config.iconStyle, config.iconLight]);

	// P80: a font of the loaded theme is read from the TV only when the widget or the names use it (nothing otherwise)
	useEffect(() => { if (isThemeFont(config.clock.font) || isThemeFont(config.labelFont)) ensureThemeFonts([config.clock.font, config.labelFont]); }, [config.clock.font, config.labelFont]);
	// P81: a saved theme picked under Current theme (← →) is brought back and applied; the theme already in use is left alone
	useEffect(() => {
		const sel = config.themeSel;
		if (!sel || sel === activeSlug() || !savedIndex().some((t) => t.slug === sel)) return;
		activateSavedTheme(sel, apps.map((a) => a.id)).then((o) => { if (o.ok) afterTheme(o, tt('app.themeSwitched')); else showToast(o.reason, 'error'); });
	}, [config.themeSel]);   // eslint-disable-line react-hooks/exhaustive-deps
	// P82: stepping to a built-in theme takes the loaded theme off: what it set goes back to the defaults, the chosen built-in theme stays
	useEffect(() => {
		const was = prevSel.current;
		prevSel.current = config.themeSel;
		const t = applied.t;
		if (config.themeSel || !was || !t) return;
		applied.t = null;
		const unsaved = !savedIndex().some((x) => x.slug === was);
		removeLoadedTheme().then(() => {
			setConfig((c) => { const next = {...removeThemeParts(c, t), theme: c.theme}; saveConfig(next); return next; });
			setThemeRev((n) => n + 1);
			showToast(unsaved ? tt('app.themeTakenOffIt') : tt('app.themeTakenOff'));
		});
	}, [config.themeSel]);   // eslint-disable-line react-hooks/exhaustive-deps
	const iconStyle = effectiveIconStyle(config.iconStyle, config.theme);          // Accent mono is not offered in OLED black
	useEffect(() => { document.documentElement.classList.toggle('look-minimal', config.minimal || iconStyle === 'glyph'); }, [config.minimal, iconStyle]);   // W1: Glyph uses Minimal's focus (larger only, no ring)
	// Dark mono icons: the tile background and the shape colour come from the theme (OLED black: pure #000, pixels off)
	useEffect(() => {
		const el = document.documentElement.classList;
		el.toggle('mono', isMonoStyle(iconStyle));
		for (const k of ['soft', 'accent', 'gradient', 'glyph']) el.toggle(`mono-${k}`, iconStyle === k);
		el.toggle('tinted', iconStyle === 'tinted');
		el.toggle('mono-light', config.iconLight && hasLightTile(iconStyle));          // P59b: light tile, dark shape
	}, [iconStyle, config.iconLight]);

	useEffect(() => { log(`Hearth ${HEARTH_VERSION} started${NOROOT_MOCK ? ' (MOCK NON-ROOT TEST BUILD: root calls are disabled)' : ''}`); }, []);
	// 2.3.2 p2: with the Debug tab on the report file is written at once and kept across restarts
	useEffect(() => startLogFile(TIMING.backgroundWorkMs + 1000, config.showDebug), [config.showDebug]);

	const showToast = useCallback((text: string, kind: ToastMessage['kind'] = 'info') => {
		window.clearTimeout(toastTimer.current);
		if (kind === 'error') log('Problem shown: ' + text);
		setToast({text, kind});
		toastTimer.current = window.setTimeout(() => setToast(null), kind === 'error' ? Math.max(TIMING.toastErrorMinMs, Math.min(TIMING.toastErrorMaxMs, 3000 + 60 * text.length)) : TIMING.toastMs);
	}, []);

	// F1: no spinner stays for ever
	const tooLong = useCallback(() => showToast(tt('app.tookTooLong'), 'error'), [showToast]);
	useSpinnerLimit(nextBusy, SPINNER_LIMIT_MS.nextPicture, () => setNextBusy(false), tooLong);
	useSpinnerLimit(saving, SPINNER_LIMIT_MS.savePicture, () => setSaving(false), tooLong);
	useSpinnerLimit(locBusy, SPINNER_LIMIT_MS.drives, () => setLocBusy(false), tooLong);
	useSpinnerLimit(themeBusy, SPINNER_LIMIT_MS.theme, () => setThemeBusy(false), tooLong);
	useSpinnerLimit(videoSearch, SPINNER_LIMIT_MS.videoSearch, () => setVideoSearch(false), tooLong);
	useSpinnerLimit(exporting, SPINNER_LIMIT_MS.themeExport, () => setExporting(false), tooLong);
	useSpinnerLimit(restoring, SPINNER_LIMIT_MS.restore, () => setRestoring(false), tooLong);
	useSpinnerLimit(saverBusy, saverBusy === tt('app.saverGettingPicture') ? SPINNER_LIMIT_MS.saverOnline : SPINNER_LIMIT_MS.saverShow, () => setSaverBusy(''), tooLong);
	useSpinnerLimit(onlineBusy, SPINNER_LIMIT_MS.onlineShow, () => setOnlineBusy(false), tooLong);

	// Phase 3a: the LG Home button job found no key device and opened Hearth with a request to learn it (lghome.ts); also read once at page start
	const lgLearning = useRef(false);
	const lgLearnRef = useRef<() => void>(() => undefined);
	lgLearnRef.current = () => {
		if (lgLearning.current) return;
		lgLearning.current = true;
		openLgHomeByKey(() => showToast(tt('app.pressHomeOnYour')))
			.then((r) => { if (r === 'learned') showToast(tt('app.homeKeyLearned')); else if (r !== 'sent') showToast(tt('app.couldnTOpenLg'), 'error'); })
			.then(() => { lgLearning.current = false; }, () => { lgLearning.current = false; });
	};
	useEffect(() => { if (lgHomeLearnRequested(undefined, true)) lgLearnRef.current(); }, []);
	// 2.3.2 p5a: a mapped button asks for Hearth Settings (keyact.sh launches Hearth with a parameter); at page start here, when running in onRelaunch
	const settingsAskedAt = useRef(0);
	const showAsked = (want: 'settings' | 'recents') => {
		settingsAskedAt.current = Date.now();
		setMenu(null); setRecents(want === 'recents'); setScreen(want === 'settings' ? 'settings' : 'home');
	};
	useEffect(() => { const want = openRequest(launchParamsRaw()); if (want) showAsked(want); }, []);          // eslint-disable-line react-hooks/exhaustive-deps

	// I2: a save that fails even after freeing caches tells the user once per start; the Debug report gets the store sizes (Debug tab on only, after the 30 s tier)
	useEffect(() => { setSaveFailHandler(() => showToast(tt('app.settingsNotSaved'), 'error')); return () => setSaveFailHandler(null); }, [showToast]);
	useEffect(() => {
		if (!config.showDebug) return;
		return enqueueBootTask('storeReport', 75, () => { try { storeReport(localStorage).forEach((l) => log(l)); } catch { /* no figures */ } }, 30000);
	}, [config.showDebug]);

	// J: state line written with tests 37 and 44 (the latest settings are read through a ref; nothing runs until a test asks)
	const ctxRef = useRef({config, systemInfo});
	ctxRef.current = {config, systemInfo};
	useEffect(() => {
		setProbeContext(() => {
			const {config: c, systemInfo: si} = ctxRef.current;
			return `state: theme ${c.theme}, backdrop ${c.clock.show ? (c.clock.scrim || 'off') : 'widget off'}, wallpaper ${c.wallpaper.mode}/${c.wallpaper.intervalSec}s bg ${c.background}, helper ${si.homeHook && si.homeHook.running ? 'on' : 'off'}, SAM ${c.samHome ? 'on' : 'off'}, keep-ready ${c.keepReady ? 'on' : 'off'}, ${storeReport(localStorage)[0]}`;
		});
		return () => setProbeContext(null);
	}, []);

	// T4: a bundled language is copied from the app folder the first time it is picked (and once after an update); no root needed.
	const [langTick, setLangTick] = useState(0);      // LF1: part of the memo lists below, so a language that finishes loading rebuilds every text kept in them
	useEffect(() => {
		const id = config.language;
		if (!isBundledLanguage(id) || bundledReady(id)) return;
		let live = true;
		loadBundled(id).then((ok) => {
			if (!live) return;
			if (ok) { reapply(); setLangTick((n) => n + 1); return; }
			showToast(tt('app.languageCouldNotLoad'), 'error');
			setConfig((c) => { if (c.language !== id) return c; const next = {...c, language: 'en'}; saveConfig(next); return next; });
		});
		return () => { live = false; };
	}, [config.language]);

	// P69/P73/P74 Keep Hearth ready (experimental, one switch). A change in Settings is applied 1.5 s after the last press.
	const keepSeen = useRef(config.keepReady);
	const keepDone = useRef<boolean | null>(null);          // p56c2: how the last Keep ready apply ended (null = not finished), read by the import restore
	const relaunchSeen = useRef(config.keepRelaunch);
	// A failure (from the TV script or at the start-up check): the switch goes back to Off, the TV is cleaned up, the reason is shown.
	const keepFailed = useCallback((why: string) => {
		keepSeen.current = false;
		keepDone.current = false;
		setConfig((c) => { const next = {...c, keepReady: false}; saveConfig(next); return next; });
		log(`keep: failed, switched off: ${why}`);
		syncKeepBind(false).then(() => applyKeepReady(false));
		showToast(tt('app.keepHearthReadyIs', {why}), 'error');
	}, [showToast]);
	useEffect(() => {
		if ((config.keepReady === keepSeen.current && config.keepRelaunch === relaunchSeen.current) || !isWebOS()) return undefined;
		const turned = config.keepReady !== keepSeen.current;
		keepSeen.current = config.keepReady;
		relaunchSeen.current = config.keepRelaunch;
		const on = config.keepReady;
		const relaunch = config.keepRelaunch;
		if (!on && !turned) return undefined;
		const timer = window.setTimeout(() => {
			// P71: the Home button's form follows the switch (script with keepAlive on; plain launch before everything is removed)
			(on ? Promise.resolve('') : syncKeepBind(false).then(() => '')).then(() => {
				if (on) showToast(tt('app.turningOnThisTakes'));
				return applyKeepReady(on, relaunch);
			}).then((why) => {
				keepDone.current = !(why && on);
				if (why && on) { keepFailed(why); return; }
				showToast(keepMessage(on, !why, why), why ? 'error' : 'info');
				if (!why && on && turned) { askKeepAlive(); syncKeepBind(true).then((bad) => { if (bad) log(`keep: Home button not changed: ${bad}`); }); }
			});
		}, 1500);
		return () => window.clearTimeout(timer);
	}, [config.keepReady, config.keepRelaunch]);
	// 2.2.1 p35 Home key reader (experimental, one switch). A change in Settings is applied 1.5 s after the last press; a failure puts the switch back to Off and shows the reason.
	const passiveSeen = useRef(config.passiveHome);
	const passiveDone = useRef<boolean | null>(null);          // p56c4: how the last Home key reader apply ended (null = not finished), read by the import restore
	useEffect(() => {
		if (config.passiveHome === passiveSeen.current || !isWebOS()) return undefined;
		const on = config.passiveHome;
		passiveSeen.current = on;
		const timer = window.setTimeout(() => {
			applyPassiveHome(on).then((why) => {
				passiveDone.current = !(why && on);
				if (why && on) {
					passiveSeen.current = false;
					setConfig((c) => { const next = {...c, passiveHome: false}; saveConfig(next); return next; });
					log(`passive Home reader: failed, switched off: ${why}`);
					applyPassiveHome(false);
					showToast(tt('app.passiveHomeIs', {why}), 'error');
					return;
				}
				showToast(passiveMessage(on, !why, why), why ? 'error' : 'info');
			});
		}, 1500);
		return () => window.clearTimeout(timer);
	}, [config.passiveHome]);
	// At every start with the switch on: ask the TV to keep this page alive (a page the TV started itself has no keepAlive), and
	// read what the TV script did (a failure switches the setting off, a script that is still working is left alone, a TV
	// that lost the setting gets it again).
	useEffect(() => {
		if (!config.keepReady || !isWebOS()) return undefined;
		// p2b (user 2026-12-27): keepAlive goes out right after the key engine check is sent (0.8 s), outside the queue: in the queue it
		// would wait 11-14 s for that check, and a page left before the request is closed by the TV. One Luna call.
		const ask = window.setTimeout(() => { if (keepSeen.current) askKeepAlive(); }, 1000);
		const c2 = enqueueBootTask('keepReady', 30, () => {
			if (!keepSeen.current) return undefined;
			return readKeepStatus().then((status) => {
				if (!keepSeen.current) return;
				const bad = status ? keepProblemText(status.state) : null;
				if (bad) { keepFailed(bad); return; }
				if (status && status.state === 'working') return;
				if (!statusMatches(status, true, relaunchSeen.current)) {
					return applyKeepReady(true, relaunchSeen.current).then((why) => { if (why) keepFailed(why); });
				}
				return refreshKeepScript();
			}).then(() => syncKeepBind(true).then((bad) => { if (bad) log(`keep: Home button not changed: ${bad}`); }));
		}, 30000);
		return () => { window.clearTimeout(ask); c2(); };
	}, []);

	useEffect(() => {
		if (config.keepReady || !isWebOS()) return undefined;
		return enqueueBootTask('homeBind', 60, () => upgradeHomeBind(), 30000);
	}, []);

	// Start in remote (5-way) mode: hide the Magic Remote pointer whenever we come to the
	// front. Shaking the remote still brings it back.
	useEffect(() => hidePointerOnForeground(), []);
	// p3c (#89): global navigation sounds across all of Hearth (off = zero listener, zero AudioContext).
	useEffect(() => startNavSounds(config.navSound, config.navSoundLevel), [config.navSound, config.navSoundLevel]);
	useEffect(() => { startPointerGuard(); }, []);
	// 2.1.6: once per TV, take away what the removed update-block row and the pop-up probes left behind (nothing runs when it is already done)
	useEffect(() => {
		if (!isWebOS() || cleanupDone()) return undefined;
		return enqueueBootTask('cleanupOldBlock', 70, () => cleanupOldBlock(), 30000);
	}, []);
	// p33g: the removed *Block the Magic Remote pointer* row: a leftover ignore entry for button 1198 (test builds only) is given back once, silently
	useEffect(() => {
		if (!isWebOS()) return undefined;
		return enqueueBootTask('retirePointerBlock', 71, () => retirePointerBlock(), 30000);
	}, []);
	// A button maps to Hearth: make sure the key engine's own start-up link is in place (repairs TVs set up before the engine had its own link).
	useEffect(() => {
		if (!isWebOS() || (!readRecord() && !extraCount())) return undefined;          // extra buttons need the engine at boot too
		return enqueueBootTask('engineLink', 0, () => { log(`startup: engine link check at page +${Math.round(performance.now())} ms`); return setEngineAtBoot(true, true); }, 800);
	}, []);
	// G3: when Home is mapped, run `homehook.sh start` as soon as the Homebrew exec service answers (atomic lock prevents double inject with init.d).
	useEffect(() => {
		if (!isWebOS() || !readRecord()) return undefined;
		const delays = [0, 1500, 3000, 5000, 9000];
		let stopped = false;
		let timer = 0;
		const attempt = (n: number): void => {
			if (stopped) return;
			kickEngineStart().then((ok) => {
				if (stopped || ok || n + 1 >= delays.length) return;
				timer = window.setTimeout(() => attempt(n + 1), delays[n + 1]);
			});
		};
		timer = window.setTimeout(() => attempt(0), delays[0]);
		return () => { stopped = true; window.clearTimeout(timer); };
	}, []);
	// Early takeover kick: when SAM takeover is enabled, run `takeover.sh early` as soon as Homebrew exec answers (BOOT_PID prevents double run with init.d).
	useEffect(() => {
		if (!isWebOS() || LEGACY || !config.samHome) return undefined;
		const delays = [0, 1500, 3000, 5000, 9000];
		let stopped = false;
		let timer = 0;
		const attempt = (n: number): void => {
			if (stopped) return;
			kickSamBoot().then((ok) => {
				if (stopped || ok || n + 1 >= delays.length) return;
				timer = window.setTimeout(() => attempt(n + 1), delays[n + 1]);
			});
		};
		timer = window.setTimeout(() => attempt(0), delays[0]);
		return () => { stopped = true; window.clearTimeout(timer); };
	}, [config.samHome]);

	// Load apps at start and whenever the Homebrew option changes. With a saved list on screen the real one is
	// fetched a few seconds later, off the critical path. It is fetched again each time the launcher comes back to
	// the front (at most every 10 s), so a newly installed app shows up without restarting the launcher.
	//
	// The saved list is the full Homebrew list (with its icons), and it is only ever replaced by a newer full list.
	// Just after the TV starts the Homebrew service is often not up yet: the saved list then stays on screen, and
	// the read is tried again a little later, quietly. The small built-in catalogue is used only when there is no
	// saved list at all (the very first start).
	const hadCache = useRef(apps.length > 0);
	const haveFull = useRef(apps.length > 0);           // the list on screen is a full Homebrew list
	const appsRef = useRef(apps);
	appsRef.current = apps;
	const lastLoad = useRef(0);
	const tvAppsRef = useRef(false);
	tvAppsRef.current = config.tvApps;
	const seenWakes = useRef(0);
	const [reloads, setReloads] = useState(0);        // the "Refresh list" button in Settings → Apps
	// f1: root works, so a saved "app list without root" is switched off (the pairing is kept)
	useEffect(() => {
		if (!config.tvApps || rootState() !== 'yes') return;
		tvAppsRef.current = false;
		setConfig((c) => { const next = {...c, tvApps: false}; saveConfig(next); return next; });
		setReloads((n) => n + 1);
	});
	const manualLoad = useRef(false);
	useEffect(() => {
		const woke = wakes !== seenWakes.current;
		seenWakes.current = wakes;
		const manual = manualLoad.current;               // asked for with the button: now, and say what happened
		manualLoad.current = false;
		if (woke && !manual && Date.now() - lastLoad.current < 10000) return undefined;
		let cancelled = false;
		let timer = 0;
		const retryAfter = [15000, 45000, 120000, 300000];      // quiet retries when the Homebrew service does not answer
		let told = false;
		// Settings from an older version listed the apps to show: now the real list is known, keep those apps hidden.
		// Apps not in the saved order yet (newly installed) go after the last app of the row, and stay there.
		const rememberApps = (list: AppEntry[]) => {
			if (list.length === 0) return;
			setConfig((c) => {
				if (c.hiddenIds === null) { const next = {...c, hiddenIds: hiddenAfterUpgrade(list, c.appIds)}; saveConfig(next); return next; }
				const order = extendOrder(list, c.appIds);
				if (order === c.appIds) return c;
				const next = {...c, appIds: order};
				saveConfig(next);
				return next;
			});
		};
		const load = (attempt: number): Promise<void> | undefined => {
			if (cancelled) return undefined;
			const keepSaved = haveFull.current;
			const retry = () => { if (!cancelled && attempt < retryAfter.length) timer = window.setTimeout(() => { if (document.hidden) return; load(attempt + 1); }, retryAfter[attempt]); };
			return listApps(keepSaved, tvAppsRef.current)
				.then(({apps: fresh, source}) => {
					if (cancelled) return;
					mark(`apps (${source})`);
					if (source !== 'catalog') {
						const list = keepKnownIcons(fresh, appsRef.current);
						if (manual) {
							const added = list.filter((a) => !appsRef.current.some((p) => p.id === a.id)).length;
							showToast(added > 0 ? (added === 1 ? tt('app.oneNewApp') : tt('app.newApps', {added})) : tt('app.theAppListIs'));
						}
						lastLoad.current = Date.now();       // counted only once a full list has been read, so a failed load is tried again
						haveFull.current = true;
						setApps((previous) => (sameApps(previous, list) ? previous : list));
						cacheApps(list);
						// settings from an older version listed the apps to show: now the real list is known, keep those apps hidden
						rememberApps(list);
						listInfo.current = {source, count: list.length, at: Date.now()};
						log(`App list: ${list.length} apps from ${source === 'tv' ? "the TV's remote-control service (experimental)" : 'the Homebrew Channel'}`);
						return;
					}
					// only the built-in catalogue was available (nothing saved yet, or the TV is not rooted)
					setApps((previous) => (sameApps(previous, fresh) ? previous : fresh));
					listInfo.current = {source: 'catalog', count: fresh.length, at: Date.now()};
					log(`App list: ${fresh.length} apps from the built-in list (the live list was not available)`);
					if (rootState() === 'no') rememberApps(fresh);      // a settled list (not a stop-gap while the service starts)
					offerNoRoot();                                       // P83: once per start, only while root has failed
					lastLoad.current = 0;
					if ((manual || !told) && rootState() !== 'no') { told = true; showToast(tt('app.builtInList', {why: whySuffix() || tt('app.homebrewNotYet')}), 'error'); }
					retry();
				})
				.catch(() => {
					if (cancelled) return;
					// the saved full list stays on screen; try again later without a word
					if (haveFull.current) retry();
					else if (manual || !told) { told = true; showToast(tt('app.couldNotReadThe', {why: whySuffix()}), 'error'); }
				});
		};
		// Not needed to draw the home screen, and it is a lot of work for the TV (a shell command and the icons), so
		// it waits until the launcher has been up for a few seconds (at once only when there is no saved list to show).
		// 2.3.5 p1d: the live app list waits 20 s (the other background tasks 30 s) so keys are free after a cold boot; no saved list: at once.
		let cancelTask: (() => void) | null = null;
		if (hadCache.current || woke) {
			cancelTask = enqueueBootTask('appList', 1, () => { if (woke && document.hidden) return undefined; log(`startup: app list at page +${Math.round(performance.now())} ms`); return load(0); }, woke ? TIMING.backgroundWorkMs : 20000, () => cancelled);
		} else {
			timer = window.setTimeout(() => { if (woke && document.hidden) return; log(`startup: app list at page +${Math.round(performance.now())} ms`); load(0); }, 0);
		}
		hadCache.current = false;
		return () => { cancelled = true; window.clearTimeout(timer); if (cancelTask) cancelTask(); };
	}, [wakes, reloads, showToast]);

	// In the background the launcher lets go of its wallpaper (the big bitmap) and stops its clock, but it
	// keeps its screen: if the TV ever reports "hidden" wrongly, the launcher must still be visible,
	// not a black screen. The state is also re-read every second as a safety net.
	replaceRef.current = config.replaceHome || config.samHome;
	// X1: Home pressed while the key mapper listens: it stays open (and keeps reading the key log) when Hearth comes back; every other screen goes home
	const keepKeyMapper = (s: Screen): Screen => ((s === 'homekey' || s === 'extrakeys') && listening(resumeListening()) && (listenOwner() === 'extrakeys') === (s === 'extrakeys') ? s : 'home');
	useEffect(() => {
		let hiddenTimer = 0;
		let seenTimer = 0;          // F5
		const leaveScreens = (why: string) => {
			if (Date.now() - settingsAskedAt.current < HIDDEN_GRACE_MS) return;          // p5a: the button that just opened Settings from the background
			if (screenRef.current !== 'home') log(`screen: ${screenRef.current} closed, ${why}`);
			setScreen(keepKeyMapper); setMenu(null); setRecents(false);
		};
		// timers may stand still while hidden, so the decision is also taken on return (above); this one frees the screen if the page stays hidden
		const armHiddenClose = () => { window.clearTimeout(hiddenTimer); hiddenTimer = window.setTimeout(() => { if (document.hidden) leaveScreens('hidden, timer'); }, HIDDEN_GRACE_MS + 250); };
		const sync = (why: string) => {
			const before = wasHidden.current;
			const hidden = document.hidden;
			if (hidden && !hiddenAt.current) { hiddenAt.current = Date.now(); armHiddenClose(); const keyRun = flushKeys(); if (keyRun) log(keyRun); }
			const away = hiddenAt.current ? Date.now() - hiddenAt.current : 0;
			if (!hidden) { hiddenAt.current = 0; window.clearTimeout(hiddenTimer); }
			if (wasHidden.current && !hidden) {
				setWakes((n) => n + 1);
				homeAgain.current = false;
				homeStuck.current = false;
				// F5: note what is running while the app just left is still open (rooted TVs; after the first frames)
				window.clearTimeout(seenTimer);
				if (rootState() === 'yes') seenTimer = window.setTimeout(() => { seenSinceBoot(); }, 3000);
				returnedAt.current = Date.now() - hiddenHomeAt.current < RETURN_PRESS_MS ? 0 : Date.now();
				setHomeResets((n) => n + 1);          // p22b: back from another app: the highlight starts again as *When Home is pressed* says
				log(`home: highlight reset (back from another app, away ${Math.round(away / 1000)} s); ${noteReset('back')}`);
				// W1 probe: how long the first frames after a return take (the Debug report shows it)
				const t0 = performance.now();
				window.requestAnimationFrame(() => window.requestAnimationFrame(() => log(`wallpaper: return, second frame after ${Math.round(performance.now() - t0)} ms`)));
			}
			if (wasHidden.current !== hidden) { noteLife(hidden); try { document.dispatchEvent(new Event('hearth-visibility')); } catch (e) { /* old web view: the real event still reaches the wallpaper */ } }
			wasHidden.current = hidden;
			setAsleep((was) => {
				if (was !== hidden && replaceRef.current) {
					// the helper checks for the "alive" mark after opening the launcher
					if (hidden) logLine(`launcher: hidden (${why})`);
					else markAliveSoon(`launcher: visible (${why})`);
				}
				return hidden;
			});
			// p24: screens close only when the person really went elsewhere (hidden for HIDDEN_GRACE_MS or more), not on a short "hidden"
			// flicker of the TV (an overlay, an input change, a helper relaunch): such a flicker used to throw the person out of Settings
			if (hidden ? Date.now() - hiddenAt.current >= HIDDEN_GRACE_MS : before && away >= HIDDEN_GRACE_MS) leaveScreens(`hidden ${hidden ? 'for good' : away + ' ms, back'} (${why})`);
			else if (before && !hidden && screenRef.current !== 'home') log(`screen: hidden for only ${away} ms (${why}), ${screenRef.current} kept`);
		};
		const onVisibility = () => sync('event');
		document.addEventListener('visibilitychange', onVisibility);
		const poll = window.setInterval(() => sync('check'), 1000);
		// Home pressed while the launcher is already in front: the TV relaunches it without hiding it first.
		let lastRelaunchNote = 0;
		const onHomeKey = (e: KeyboardEvent) => { if (e.keyCode === 773 || e.keyCode === 774 || e.keyCode === 125) homeKeyAt.current = Date.now(); };
		window.addEventListener('keydown', onHomeKey, true);
		const onRelaunch = (ev?: Event) => {
			if (lgHomeLearnRequested(ev && (ev as CustomEvent).detail)) lgLearnRef.current();    // the LG Home button job found no key device (lghome.ts)
			const detail = ev && (ev as CustomEvent).detail;
			const want = openRequest(detail || launchParamsRaw());
			if (want) {
				log(`screen: ${want} asked by a remote button`);
				showAsked(want);
				if (replaceRef.current) markAliveSoon(`launcher: ${want} asked while running`);
				return;
			}
			if (askedRecently()) { log('keep: relaunch event from the keepAlive request ignored'); return; }
			const inFront = !document.hidden && !wasHidden.current;
			// p24: a relaunch while Hearth is in front and a screen (Settings, a picker) is open does not close it: the TV, the helper or an update send
			// such relaunches by themselves, nothing tells them from a Home press, and they threw the person out of Settings (Back still leaves it)
			// p33e (user 2026-11-11): Home leaves an open screen when it is a real Home press. A: a Home key (773/774/125) reached the page within 1 s
			// before the relaunch; C (fallback, when the key never reaches the page): two relaunches 150-2000 ms apart = Home pressed twice.
			const nowT = Date.now();
			// p3e: the key hook takes the Home press, so it arrives as a launch parameter instead of a key
			// F2: each launch is a press of its own (presses under a second apart counted as one before); only a doubled event is dropped
			const gap = nowT - lastRelaunchAt.current;
			if (isHomeLaunch(detail || launchParamsRaw()) && (nowT - homeKeyAt.current >= HOME_KEY_MS || gap >= DOUBLE_HOME_MIN_MS)) homeKeyAt.current = nowT;
			const homeKey = nowT - homeKeyAt.current < HOME_KEY_MS;
			const twice = lastRelaunchAt.current > 0 && nowT - lastRelaunchAt.current >= DOUBLE_HOME_MIN_MS && nowT - lastRelaunchAt.current <= DOUBLE_HOME_MS;
			lastRelaunchAt.current = nowT;
			const relaunchCount = noteRelaunch(nowT);          // p56a: log only
			const homePress = inFront && screenRef.current !== 'home' && (homeKey || twice);
			if (homePress) log(`screen: Home press (${homeKey ? 'key seen' : 'pressed twice'}), ${screenRef.current} left`);
			if (inFront && screenRef.current !== 'home' && !homePress) log(`screen: relaunch while in front, ${screenRef.current} kept`);
			else { setScreen(keepKeyMapper); setMenu(null); setRecents(false); setWakes((n) => n + 1); }
			// p22b: Hearth was in front already, so nobody came back: the highlight stays where the person put it (the TV, the helper or an update
			// send such relaunches in bursts, and each one used to put the highlight back on the first app while the person was browsing)
			// p11 (user 2026-11-13): a real Home press with Hearth in front puts the highlight back as *When Home is pressed* says.
			// 2.2.1 audit (user 2026-12-06): ONLY a Home key the page saw restarts the highlight. The old "pressed twice" guess (two relaunches
			// 150-2000 ms apart) also fired on relaunch bursts from the TV, the helper or an update and threw the highlight back to the start
			// while the person was browsing (sim-browser S1/S2). `twice` still decides leaving a screen above (p33e), never the highlight.
			// 2.3.5 P3: one restart per key press. A second relaunch for the same press would move the highlight back (first app -> last app).
			// F2: the press that brought Hearth back has done its work with the return itself; it must not count again as Home on Home
			if (!inFront && homeKey) hiddenHomeAt.current = nowT;
			else if (homeKey && returnedAt.current && nowT - returnedAt.current < RETURN_PRESS_MS) { usedHomeKey.current = homeKeyAt.current; returnedAt.current = 0; log('home: the Home press that brought Hearth back'); }
			const sameKey = homeKey && usedHomeKey.current === homeKeyAt.current;
			if (inFront && homeKey && !sameKey) { usedHomeKey.current = homeKeyAt.current; homeAgain.current = screenRef.current === 'home' && !overlayOpen.current; setHomeResets((n) => n + 1); log(`home: Home key seen in front, highlight restarted; ${noteReset('homekey')}`); }
			else if (inFront && screenRef.current === 'home') log(`home: relaunch while in front, highlight kept${twice ? ' (two relaunches close together, no Home key seen)' : ''} (${relaunchCount} in 10 min, last Left/Right ${sinceKey(nowT) < 0 ? 'none' : sinceKey(nowT) + ' ms ago'})`);
			// a burst of presses makes one note and one touch set per 2.5 s
			const now = Date.now();
			if (now - lastRelaunchNote < 2500) return;
			lastRelaunchNote = now;
			// Home pressed while in front: the launcher never became hidden, so tell the helper it is here
			// (otherwise its check could think the launcher failed to show and open it again and again)
			if (replaceRef.current) markAliveSoon('launcher: relaunched while in front');
		};
		document.addEventListener('webOSRelaunch', onRelaunch);
		return () => { window.clearTimeout(seenTimer); document.removeEventListener('visibilitychange', onVisibility); document.removeEventListener('webOSRelaunch', onRelaunch); window.removeEventListener('keydown', onHomeKey, true); window.clearInterval(poll); };
	}, []);

	const recentKnown = useMemo(() => apps.map((a) => ({id: a.id, title: a.title})), [apps]);          // p52j (#69)
	const recentIcons = useMemo(() => { const m: Record<string, string | undefined> = {}; apps.forEach((a) => { m[a.id] = a.iconUrl; }); return m; }, [apps]);

	// The bundled-photo and online photo slideshows are drawn (and timed) by PhotoShow; it pauses while the launcher is in the background.
	const onlineShow = config.background === ONLINE_SHOW && config.wallpaper.mode === 'gradient';
	const photoShow = onlineShow || (config.background === PHOTO_SHOW && config.wallpaper.mode === 'gradient');

	// W1 (user 2026-11-07): the wallpaper is never released while Hearth runs (one decoded photo, about 8 MB), so coming back from an app
	// finds it ready: no rebuild, no second decode, no wipe. The slideshow only pauses its timer while hidden (`PhotoShow paused`).
	// Inputs are only read when they're needed: some are on the home row, or Settings is open.
	const needInputs = config.sourceIds.length > 0 || screen === 'settings';
	const cecNames = config.inputStatus;
	useEffect(() => {
		if (!needInputs) return undefined;
		let stopped = false;
		let retry = 0;
		let cecTimer = 0;
		let lastInputsLine = '';
		if (cachedAtStart.current) { log(`inputs: cache ${describeInputs(cachedAtStart.current, editsRef.current)}`); cachedAtStart.current = null; }          // p30: once, at the first read
		let cecSeen: CecDevice[] = [];   // device names read earlier, so a refresh does not blink them away
		const DELAYS = [2500, 6000, 15000, 30000];   // the TV's input service can answer late right after a boot: ask again quietly
		const refresh = () => {
			if (!isWebOS()) { setInputs(MOCK_INPUTS); return; }
			const again = (why: string) => {
				log(`inputs: ${why} (try ${retry + 1})`);
				if (stopped || retry >= DELAYS.length) return;
				retry++;
				window.setTimeout(() => { if (!stopped) refresh(); }, DELAYS[retry - 1]);
			};
			listInputs().then((list) => {
				if (stopped) return;
				const next = cecNames ? withDeviceNames(list, cecSeen) : list;
				const shownNow = describeInputs(next, editsRef.current);          // p30 (#11): logged when it differs from the last line, to catch an input list that does not match the saved icons
				if (shownNow !== lastInputsLine) { lastInputsLine = shownNow; log(`inputs: read ${shownNow}${document.hidden ? ' (hidden)' : ''}`); }
				if (list.length) cacheInputs(next);
				setInputs((prev) => (list.length === 0 && prev.length > 0) || sameInputs(prev, next) ? prev : next);          // p12: an empty or unchanged read leaves the row as drawn
				if (list.length === 0) again('empty list'); else retry = 0;
				// P62: device names need one root command; it waits for the late start-up tier, is read only when something is plugged in, and is not repeated on a timer
				if (cecNames && list.some((i) => i.connected && i.id.indexOf('HDMI') === 0)) {
					window.clearTimeout(cecTimer);
					cecTimer = window.setTimeout(() => { enqueueBootTask('cecNames', 60, () => readCecDevices().then((cec) => { if (stopped || !cec.length) return; cecSeen = cec; const named = withDeviceNames(list, cec); cacheInputs(named); setInputs((prev) => (sameInputs(prev, named) ? prev : named)); }), 0, () => stopped); }, startDelay(TIER3_MS, 1500));
				}
			}, (e) => { again(`read failed: ${e && e.message ? e.message : e}`); });
		};
		refresh();
		const onVisibility = () => { if (!document.hidden) { retry = 0; refresh(); } };
		document.addEventListener('visibilitychange', onVisibility);
		return () => { stopped = true; window.clearTimeout(cecTimer); document.removeEventListener('visibilitychange', onVisibility); };
	}, [needInputs, cecNames, showToast]);

	// Status reads for the Settings rows. L1b: they start after the first paint (not while Settings opens, when several root shell
	// commands would compete with the drawing) and land in one update each, so Settings is redrawn once or twice, not five times.
	useEffect(() => {
		if (!settingsOpen) return undefined;
		const t0 = performance.now();
		const since = () => Math.round(performance.now() - t0);
		log('settings: opened');
		let live = true;
		let timer = 0;
		const frame = window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
			if (!live) return;
			log(`settings: first paint +${since()} ms`);
			timer = window.setTimeout(() => {
				if (!live) return;
				if (isWebOS()) {
					// note the real size of the screen in the helper's log: this is what to look at if a list ever looks wrong on some TV
					const chrome = /Chrome\/([0-9.]+)/.exec(navigator.userAgent);
					logLine(`launcher: settings opened, window ${window.innerWidth}x${window.innerHeight}, pixel ratio ${window.devicePixelRatio}, screen ${window.screen.width}x${window.screen.height}, web view ${chrome ? chrome[1] : 'unknown'}`);
				}
				// One tiny command first: can this TV run commands at all? If not, the rows that need that are greyed out
				// with the reason, and the other status reads (which would only fail) are skipped.
				const plain = Promise.all([readVersions(), readIp()]).then(([v, ip]) => { if (live) setVersions((p) => ({...p, ...v, ...(ip ? {ip} : {})})); });
				const rooted = probeRoot().then((root) => {
					const rootDetail = lastFailureDetail();
					log(root === 'yes' ? 'Root check: the Homebrew Channel answered' : `Root check: not available (${rootDetail || 'no answer'})`);
					log(`settings: root check answered +${since()} ms`);
					if (!live) return undefined;
					if (root === 'no') { setSystemInfo({homeApp: null, homeHook: null, logo: null, powerOn: null, root, rootDetail}); return undefined; }
					return Promise.all([getHookStatus(), getLogo(), readPowerOn(), readHomeApp(), readInputHookInUse(), readAnyHookMapping(), root === 'yes' ? readHomebrewVersion() : Promise.resolve(undefined), getSamStatus()]).then(([homeHook, logo, powerOn, homeApp, inputHook, hookMapped, homebrew, samHome]) => {
						if (!live) return;
						setSystemInfo((previous) => ({homeApp, homeHook, samHome, logo, powerOn, root, rootDetail, inputHook, hookMapped, keepList: previous.keepList, samBusy: previous.samBusy}));
						readKeepList().then((keepList) => { if (live && keepList !== null) setSystemInfo((previous) => ({...previous, keepList})); });     // K2: apart, so the other rows never wait for it
						if (homebrew) setVersions((p) => ({...p, homebrew}));
						log(`settings: status reads done +${since()} ms`);
					});
				});
				Promise.all([plain, rooted]).then(() => { if (live) log(`settings: all reads answered +${since()} ms`); });
			}, 250);
		}));
		return () => { live = false; window.cancelAnimationFrame(frame); window.clearTimeout(timer); };
	}, [settingsOpen]);

	// One-time clean-up of the removed SAM method ("Replace LG Home with a script and SAM", gone since P28r): a TV whose saved
	// settings say it was on gets it switched off a few seconds after start (LG Home's own place is given back, the old files
	// and the start-up link are deleted). It never turns anything else on: the helper script is the user's choice.
	useEffect(() => {
		if (!config.takeoverHome || config.samHome || !isWebOS()) return undefined;
		let cancelled = false;
		const timer = window.setTimeout(() => {
			showToast(tt('app.removingTheOldSam'));
			removeTakeover().then((freed) => {
				if (freed) setConfig((c) => { const next = {...c, takeoverHome: false}; saveConfig(next); return next; });
				if (!cancelled || freed) showToast(cleanupMessage(freed), freed ? 'info' : 'error');
			});
		}, startDelay(TIER3_MS, 5000));
		return () => { cancelled = true; window.clearTimeout(timer); };
	}, [config.takeoverHome, config.samHome, showToast]);

	// Screen saver (when on): a few seconds after start, and whenever what it plays or how it plays changes, make sure the files
	// on the TV are current and mounted. A change is sent after a short pause so stepping through values sends only the last one.
	const saverKey = config.screensaver ? JSON.stringify(saverSettings(config)) : '';
	const saverFirst = useRef(true);
	useEffect(() => {
		if (!saverKey || !isWebOS()) return undefined;
		const first = saverFirst.current;
		saverFirst.current = false;
		const sent = saverSent.current;
		saverSent.current = '';
		if (sent === saverKey) return undefined;
		let cancelled = false;
		const timer = window.setTimeout(() => {
			reapplySaver(config).then((r) => {
				if (cancelled || r.unreachable) return;
				if (r.fatal) { setConfig((c) => { const next = {...c, screensaver: false}; saveConfig(next); return next; }); showToast(saverMessage(r.result, r.detail), 'error'); }
				else if (r.result === 'failed') showToast(saverMessage(r.result, r.detail), 'error');
			});
		}, first ? startDelay(TIER3_MS, 4000) : 1500);
		return () => { cancelled = true; window.clearTimeout(timer); };
	}, [saverKey, showToast]);

	// G2: a video the saver cannot play because of its name: said when it is chosen (not at start-up)
	const nameProblem = config.screensaver && saverVideoNameProblem(config) ? config.screensaverSource || config.videoWallPath : '';
	const nameWarned = useRef(nameProblem);
	useEffect(() => {
		if (nameProblem && nameProblem !== nameWarned.current) showToast(tt('app.saverVideoName'), 'error');
		nameWarned.current = nameProblem;
	}, [nameProblem, showToast]);

	// p4a: the saver's online pictures: fetched a while after the choice or the start, and on coming back when they are old
	useEffect(() => {
		if (!config.screensaver || saverSource(config) !== SAVER_ONLINE || !isWebOS()) return undefined;
		const key = onlineSourceKey(saverProvider(config), saverCategory(config));
		let timer = 0;
		const run = () => {
			window.clearTimeout(timer);
			if (document.hidden) return;
			timer = window.setTimeout(() => {
				refreshSaverPictures(key).then((changed) => (changed ? reapplySaver(loadConfig()).then(() => undefined) : undefined));
			}, 20000);
		};
		run();
		document.addEventListener('visibilitychange', run);
		return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', run); };
	}, [config.screensaver, saverSource(config), saverProvider(config), saverCategory(config)]);

	// Shortly after we come to the front (not at the very first moment, while the TV is still switching
	// apps): make sure the hand-over helper is running (if it is switched on), and end LG's home app to
	// free memory. If we are pushed to the back again within seconds, LG Home has come back in front of
	// us, so "Close LG Home" turns itself off (not needed when the helper is on: it hands straight back).
	useEffect(() => {
		if (!isWebOS()) return undefined;
		let timer = 0;
		let retryTimer = 0;
		const arm = () => {
			window.clearTimeout(timer);
			window.clearTimeout(retryTimer);
			if (document.hidden) return;
			timer = window.setTimeout(() => {
				if (config.closeHome) closedAt.current = Date.now();
				if (config.replaceHome) {
					// The Homebrew service is often not up yet just after the TV starts: then nothing is changed
					// (the setting stays on) and it is tried again a little later.
					const tryHelper = (attempt: number) => reapplyHomeHook().then(({result, detail, fatal, unreachable}) => {
						if (unreachable) {
							if (attempt < 4) retryTimer = window.setTimeout(() => { if (!document.hidden) tryHelper(attempt + 1); }, [10000, 30000, 90000, 240000][attempt]);
							return;
						}
						if (!fatal) { if (LEGACY && config.backReopen) setBackReopen(true); return; }
						setConfig((c) => { const next = {...c, replaceHome: false}; saveConfig(next); return next; });
						removeHomeHook();
						showToast(hookMessage(result, detail), 'error');
					});
					tryHelper(0);
				}
				if (config.samHome && !LEGACY) {       // 2.3.2 p1: on webOS 3 the takeover is never re-applied
					// 2.0.3 (R3): the SAM stand-in is kept in place the same way (files from an older Hearth are rewritten, nothing is switched)
					const trySam = (attempt: number) => reapplySamHome().then(({result, detail, fatal, unreachable}) => {
						if (unreachable) {
							if (attempt < 4) retryTimer = window.setTimeout(() => { if (!document.hidden) trySam(attempt + 1); }, [10000, 30000, 90000, 240000][attempt]);
							return;
						}
						if (!fatal) return;
						setConfig((c) => { const next = {...c, samHome: false}; saveConfig(next); return next; });
						removeSamHome();
						showToast(samMessage(result, detail), 'error');
					});
					trySam(0);
				}
				if (config.closeHome || config.replaceHome) closeLgHome().catch(() => undefined);      // the Homebrew service may not be up yet: nothing to do then
			}, TIMING.backgroundWorkMs);
		};
		const onVisibility = () => {
			if (config.closeHome && !config.replaceHome && document.hidden && Date.now() - closedAt.current < 2500) {
				setConfig((c) => { const next = {...c, closeHome: false}; saveConfig(next); return next; });
				try { localStorage.setItem('customlauncher-homekill-off', '1'); } catch { /* ignore */ }
			}
			arm();
		};
		arm();
		document.addEventListener('visibilitychange', onVisibility);
		return () => { window.clearTimeout(timer); window.clearTimeout(retryTimer); document.removeEventListener('visibilitychange', onVisibility); };
	}, [config.closeHome, config.replaceHome, config.samHome, showToast]);

	// 2.0.3 (S3c, webOS 3 only): Hearth reached its screen, so the boot guard (on while the TV input or the power-on app
	// is on) sets its count of boots without Hearth back to 0. If the guard switched the rows off by itself after boots that
	// never reached Hearth, say so once. The Homebrew service is often not up yet just after the TV starts: tried again later.
	useEffect(() => {
		if (!LEGACY || !isWebOS() || rootState() === 'no') return undefined;
		let timer = 0;
		let done = false;
		let running = false;
		const attempt = (n: number) => {
			window.clearTimeout(timer);
			if (done || running || document.hidden) return;
			timer = window.setTimeout(() => {
				if (done || running || document.hidden) return;
				running = true;
				guardAtStart().then((state) => {
					running = false;
					if (state === 'unreachable') {
						if (n < 4) timer = window.setTimeout(() => attempt(n + 1), [10000, 30000, 90000, 240000][n]);
						return;
					}
					done = true;
					if (state !== 'reverted') return;
					log('bootguard: the guard switched the TV input / power-on app off after boots that never reached Hearth');
					showToast(tt('app.bootGuardReverted'), 'error');
					readPowerOn().then((status) => {       // the saved power-on choice follows what the TV has now
						if (status) setConfig((c) => { const next = {...c, powerOnApp: status.chosen, powerOnNetwork: status.network}; saveConfig(next); return next; });
					});
				});
			}, n === 0 ? TIMING.backgroundWorkMs : 0);
		};
		const onVisibility = () => { if (!document.hidden) attempt(0); };
		attempt(0);
		document.addEventListener('visibilitychange', onVisibility);
		return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', onVisibility); };
	}, [showToast]);

	// The weather line: read from the saved copy at once (nothing is fetched to draw the home screen), refreshed in
	// the background a few seconds after the launcher appears, and then every 30 minutes while it is in front.
	const wx = config.weather;
	const wxCity: City | null = WEATHER_ENABLED && wx.on ? wx.city : null;
	const wxLat = wxCity ? wxCity.lat : 0;
	const wxLon = wxCity ? wxCity.lon : 0;
	const wxSource = useRef(wx.source);
	useEffect(() => {
		if (!wxCity) return undefined;
		const city = wxCity;
		const source = wx.source;
		const switched = wxSource.current !== source;          // another service: ask it at once, not when the reading is 30 minutes old
		wxSource.current = source;
		const allowShell = isWebOS();
		const backoff = [120000, 600000, 1800000];
		let cancelled = false;
		let timer = 0;
		let failures = 0;
		const run = () => {
			if (cancelled || document.hidden) return;        // coming back to the front starts this over
			fetchWeather(city, allowShell, source).then(
				(data) => {
					if (cancelled) return;
					failures = 0;
					weatherNote.current = 'updated ' + new Date().toTimeString().slice(0, 5);
					log('Weather updated');
					writeWeatherCache(data);
					setWeather(data);
					timer = window.setTimeout(run, FRESH_MS);
				},
				() => {
					if (cancelled) return;
					weatherNote.current = 'could not be fetched';
					log('Weather could not be fetched');
					if (failures === 0 && !usableCached(weatherRef.current, city.lat, city.lon, Date.now())) showToast(tt('app.couldnTGetThe'), 'error');
					timer = window.setTimeout(run, backoff[Math.min(failures, backoff.length - 1)]);
					failures++;
				}
			);
		};
		const now = Date.now();
		const known = weatherRef.current;
		const wait = switched ? 1500 : isFresh(known, city.lat, city.lon, now) && known
			? Math.max(0, FRESH_MS - (now - known.at))
			: (usableCached(known, city.lat, city.lon, now) ? startDelay(TIER2_MS, TIMING.backgroundWorkMs) : 1500);
		timer = window.setTimeout(run, wait);
		return () => { cancelled = true; window.clearTimeout(timer); };
	}, [wxCity !== null, wxLat, wxLon, wx.source, wakes, showToast]);

	const weatherLine = useMemo(() => {
		if (!wxCity) return null;
		const data = usableCached(weather, wxCity.lat, wxCity.lon, Date.now());
		return data ? weatherView(data, wx.unit, wx.showRange, wx.showCity ? wxCity.name : '') : null;
	}, [weather, wxCity, wx.unit, wx.showRange, wx.showCity, config.language, langTick]);

	// Tell the user once if the safety switch-off fired.
	useEffect(() => {
		const onVisibility = () => {
			if (document.hidden) return;
			try {
				if (localStorage.getItem('customlauncher-homekill-off')) {
					localStorage.removeItem('customlauncher-homekill-off');
					showToast(tt('app.closingLgHomeWas'), 'error');
				}
			} catch { /* ignore */ }
		};
		onVisibility();
		document.addEventListener('visibilitychange', onVisibility);
		return () => document.removeEventListener('visibilitychange', onVisibility);
	}, [showToast]);

	// P81: a theme was loaded or switched: put its parts into the settings, redraw the tiles, say what differs from this TV's apps
	const afterTheme = (outcome: LoadOutcome & {ok: true}, title: string) => {
		const old = applied.t;
		applied.t = outcome.theme;
		setConfig((c) => { const next = applyWholeTheme(old ? removeThemeParts(c, old) : c, outcome.theme, c.wallpaper.path, c.videoWallPath); if (next !== c) saveConfig(next); return next; });          // P82: the earlier theme's parts go first
		setThemeRev((n) => n + 1);
		const titles: Record<string, string> = {};
		apps.forEach((a) => { titles[a.id] = a.title; });
		const diff = mismatchText(themeMismatch(outcome.theme, apps.map((a) => a.id)), (id) => titles[id] || id);
		const notes = [`${outcome.name}: ${outcome.summary}.`];
		if (diff) notes.push(`The theme does not match this TV's apps: ${diff}. It was applied anyway.`);
		if (outcome.iconsFailed) notes.push(`${outcome.iconsFailed} icons could not be read or kept.`);
		setNotice({title: diff || outcome.iconsFailed ? tt('app.withDifferences', {title}) : title, text: notes.join(' '), buttons: [{label: tt('app.ok'), tone: 'light', run: () => setNotice(null)}], onBack: () => setNotice(null)});
	};
	// p2a: Settings presses (holding an arrow steps a value many times a second) are saved once the presses stop (storage.ts saveConfigSoon)
	const updateConfig = (next: UserConfig) => { setConfig(next); saveConfigSoon(next); };
	// I2: for callbacks that run later (after an await): applies the change to the CURRENT settings, never to the copy from click time
	const patchConfig = (patch: Partial<UserConfig> | ((c: UserConfig) => Partial<UserConfig>)) => setConfig((c) => { const next = {...c, ...(typeof patch === 'function' ? patch(c) : patch)}; saveConfig(next); return next; });

	// ----- Root has failed (P83) -----
	// Turns on the experimental app list through the TV's remote-control service (SSAP); no root needed.
	const startTvApps = () => {
		showToast(tt('app.lookAtTheTv'));
		pairWithTv().then(() => {
			tvAppsRef.current = true;
			setConfig((c) => { const next = {...c, tvApps: true}; saveConfig(next); return next; });
			manualLoad.current = true;
			setReloads((n) => n + 1);
			showToast(tt('app.pairedReadingTheApp'));
		}, (e) => showToast(tt('app.couldNotPair', {why: e && e.message ? e.message : e}), 'error'));
	};
	// K1: an automatic Home button mapping ended: the pop-up comes at once (it waits on screen if Hearth is hidden) and the row shows the button
	const onAutoMap = (result: AutoResult) => {
		log(`homekey: auto map pop-up and row (${result.ok ? 'mapped ' + result.code : 'not mapped: ' + result.why})`);
		if (result.ok) setSystemInfo((previous) => ({...previous, homeKey: result.code}));
		const close = () => setNotice(null);
		const vars = {keyLabel: keyLabel(result.code), why: result.why, tab: tt('app.system'), row: tt('pref.homeKey.label')};
		setNotice({
			title: result.ok ? tt('app.homeKeyMapped') : tt('app.homeKeyNotMapped'),
			text: result.ok ? tt('app.homeKeyMappedText', vars) : tt('app.homeKeyNotMappedText', vars),
			buttons: [{label: tt('app.ok'), tone: 'light', run: close}],
			onBack: close
		});
	};
	const rootNoticed = useRef(false);
	const bootWarned = useRef(false);        // L1: the webOS 3 start-up warning for the power-on row shows once per start
	const offerNoRoot = () => {
		if (rootNoticed.current || rootState() !== 'no' || tvAppsRef.current) return;
		rootNoticed.current = true;
		const close = () => setNotice(null);
		setNotice({
			title: tt('app.rootAccessFailed'),
			text: tt('app.hearthCouldNotUse') + CONNECT_APPS_NOTE,
			buttons: [
				{label: tt('app.turnOnSsapApp'), detail: tt('app.noRootNeededThe'), tone: 'light', run: () => { close(); startTvApps(); }},
				{label: tt('app.myTvIsRooted'), detail: tt('app.howToGetRoot'), run: () => setNotice({
					title: tt('app.getRootAccessBack'),
					text: tt('app.firstRunOnceOver'),
					buttons: [{label: tt('app.ok2'), tone: 'light', run: close}],
					onBack: close
				})},
				{label: tt('app.close'), run: close}
			],
			onBack: close
		});
	};
	const onRemoteModel = (m: UserConfig['remoteModel']) => setConfig((c) => { const next = {...c, remoteModel: m}; saveConfig(next); return next; });

	// ----- derived lists -----
	// the TV's apps plus the user's web shortcuts (p3): a shortcut is an app of the row (order, hide, favourites, edit all apply)
	const appsAll = useMemo(() => (config.links.length ? apps.concat(config.links.map(linkApp)) : apps), [apps, config.links]);
	const shownApps = useMemo(
		() => visibleApps(appsAll, config.appIds, config.hiddenIds),
		[appsAll, config.appIds, config.hiddenIds]
	);
	const shownInputs = useMemo(() => pickInOrder(inputs, config.sourceIds, (s) => s.appId), [inputs, config.sourceIds]);

	// an app that is also an input (Live TV) takes the edits made to the input, so its new name and icon show in the Apps tab and on Home (P39a)
	const appEditsShown = useMemo(() => {
		const merged = {...config.appEdits};
		inputs.forEach((i) => { if (config.sourceEdits[i.appId]) merged[i.appId] = config.sourceEdits[i.appId]; });
		return merged;
	}, [inputs, config.appEdits, config.sourceEdits]);

	// apps and inputs share one order (Move to start / left / right / end); LG Home and Settings always end the row
	// With "Most used" the row follows the open counts (favourites keep their places); it is rebuilt when Hearth comes
	// back to the front, so a tile never jumps while its app is opening. The manual order stays saved underneath.
	const recentWake = config.orderByRecent ? wakes : 0;
	const orderedTiles: TileModel[] = useMemo(
		() => {
			const manual = orderTiles(shownApps.map((a) => appTile(a, appEditsShown)).concat(shownInputs.map((i) => inputTile(i, config.sourceEdits, config.inputStatus))), (t) => t.key, config.tileOrder);
			if (!config.orderByRecent) return manual;
			if (!recentRef.current) recentRef.current = readRecent();
			if (!usageRef.current) usageRef.current = readUsage();
			return orderByUsage(manual, (t) => t.key, usageRef.current, recentRef.current, config.favourites);
		},
		[shownApps, shownInputs, config.tileOrder, config.sourceEdits, config.inputStatus, appEditsShown, config.orderByRecent, config.favourites, recentWake, themeRev]
	);
	const homeItems: TileModel[] = useMemo(
		() => orderedTiles.concat(MISC_TILES.filter((t) => (t.key === MISC.lgHome ? config.showLgHome : t.key === MISC.system ? config.showSystem : !config.hideSettings || tileBack))),
		[orderedTiles, config.showLgHome, config.showSystem, config.hideSettings, tileBack, config.language, langTick]
	);

	const timeFormat: TimeFormat = config.clockFormat === 'tv' ? tvFormat : config.clockFormat;

	/** What the Debug tab shows (built when it opens, not while Hearth runs). */
	const buildDebug = () => {
		const li = listInfo.current;
		const mins = li ? Math.round((Date.now() - li.at) / 60000) : 0;
		return debugPages({
			about: aboutText(versions, rootState(), lastFailure()),
			rootDetail: lastFailureDetail(),
			appList: li ? {source: li.source, count: li.count, ago: mins < 1 ? 'just now' : mins + ' min ago'} : null,
			weather: config.weather.on ? weatherNote.current : 'off',
			config,
			events: logLines(),
			stats: statsRef.current,
			userAgent: navigator.userAgent
		}, okLines);
	};
	const debugPagesNow = useMemo(buildDebug, [debugTick, versions, okLines]);       // eslint-disable-line react-hooks/exhaustive-deps
	const onDebugTab = screen === 'settings' && settingsTab === TAB.debug;
	useEffect(() => (onDebugTab ? startOkDiag(setOkLines) : undefined), [onDebugTab]);
	const onCollapse = useCallback((id?: string) => setOpenGroups((g) => {
		if (id) return g[id] ? {...g, [id]: ''} : g;
		return Object.keys(g).some((k) => !!g[k]) ? {} : g;
	}), []);
	const onTab = useCallback((id: string) => {
		setSettingsTab(id);
		if (id !== TAB.debug) return;
		setDebugTick((n) => n + 1);
		if (rootState() !== 'yes') return;
		const save = () => (LEGACY ? readBootTrace() : Promise.resolve([] as string[])).then((trace) => readKeepReport().then((keep) => writeReport(reportText(buildDebug(), allLogLines(), previousRunLines(), trace, keep))));
		readStats().then((st) => { statsRef.current = st; setDebugTick((n) => n + 1); save(); });
	}, [config, versions]);                                                  // eslint-disable-line react-hooks/exhaustive-deps

	// which group is open on each option tab (none stored: the first one; '': all closed)
	const [openGroups, setOpenGroups] = useState<Record<string, string>>({});
	const [extraRev, setExtraRev] = useState(0);          // p54d-3: bumped when Map additional keys closes, so the Settings row shows the new count
	const noRoot = rootState() === 'no';                       // the Screen saver tab is for rooted TVs only
	const groupsOf = (tab: PrefTab, info?: SystemInfo) => optionsFor(tab, config, info, openGroups[tab] || '');
	// ----- When the TV turns on, open... (P55b; from PR #25 by Obednal97, adapted) -----
	// The choices: the TV's own default, Hearth, then every app by name.
	const powerOnChoices: PowerOnChoice[] = useMemo(() => {
		const list: PowerOnChoice[] = [
			{id: '', label: tt('app.liveTvOrThe'), detail: tt('app.whatTheTvDoes')},
			{id: APP_ID, label: tt('app.hearth'), detail: tt('app.thisHomeScreen')}
		];
		apps.filter((a) => a.id !== APP_ID).slice().sort((a, b) => a.title.localeCompare(b.title))
			.forEach((a) => list.push({id: a.id, label: a.title, detail: tt('app.app')}));
		return list;
	}, [apps, config.language, langTick]);
	const powerOnTitle = useCallback((id: string): string => {
		if (!id) return '';
		const choice = powerOnChoices.filter((c) => c.id === id)[0];
		return choice ? choice.label : id;
	}, [powerOnChoices]);
	const powerOnNames = useMemo(() => {
		const status = systemInfo.powerOn;
		return {chosen: powerOnTitle(status ? status.chosen : config.powerOnApp), loaded: powerOnTitle(status ? status.loaded : '')};
	}, [systemInfo.powerOn, config.powerOnApp, powerOnTitle]);

	/** Puts a choice on the TV: `id` ('' = the TV's default), with or without network wake-ups. */
	const applyPowerOn = useCallback((id: string, network: boolean, done: string) => {
		setPowerOnBusy(true);
		showToast(tt('app.saving'));
		(id ? setPowerOnApp(id, network) : clearPowerOnApp()).then(({result, detail, status}) => {
			setPowerOnBusy(false);
			setSystemInfo((previous) => ({...previous, powerOn: status}));
			const ok = result === 'applied' || result === 'removed';
			if (ok && LEGACY) noteGuardChange(id ? 'powerOnSet' : 'powerOnCleared').then((done) => log(`bootguard: power-on app ${id ? 'set' : 'cleared'}, guard ${done ? 'updated' : 'NOT updated'}`));      // S3c: webOS 3 boot guard
			// the saved choice follows what the TV has now (a failed change leaves the earlier one in place)
			const now = status ? {app: status.chosen, network: status.network} : (ok ? {app: id, network} : null);
			if (now) setConfig((c) => { const next = {...c, powerOnApp: now.app, powerOnNetwork: now.network}; saveConfig(next); return next; });
			if (ok && !needsRestart(status)) showToast(done);
			else if (ok) showToast(powerOnMessage(result, powerOnTitle(id)));
			else showToast(powerOnMessage(result, status ? powerOnName(status.chosen, powerOnTitle(status.chosen)) : '', detail), 'error');
		}).catch((error: Error) => {
			setPowerOnBusy(false);
			showToast(powerOnMessage('failed', '', error && error.message ? error.message : ''), 'error');
		});
	}, [showToast, powerOnTitle]);

	const powerOnNetwork = systemInfo.powerOn ? systemInfo.powerOn.network : config.powerOnNetwork;
	const onPowerOnChoose = useCallback((id: string) => {
		applyPowerOn(id, !!id && powerOnNetwork && !(systemInfo.powerOn && systemInfo.powerOn.everyReason), tt('app.doneTheTvOpensV1', {v1: powerOnName(id, powerOnTitle(id))}));
	}, [applyPowerOn, powerOnNetwork, powerOnTitle, systemInfo.powerOn]);
	const onPowerOnNetwork = useCallback(() => {
		const app = systemInfo.powerOn ? systemInfo.powerOn.chosen : config.powerOnApp;
		if (app) applyPowerOn(app, !powerOnNetwork, powerOnNetwork ? tt('app.doneNetworkWakeUpsGo') : tt('app.doneNetworkWakeUpsOpen'));
	}, [applyPowerOn, powerOnNetwork, systemInfo.powerOn, config.powerOnApp]);
	const onPowerOnRestart = useCallback(() => {
		showToast(tt('app.restartingTheTv'));
		restartTv().then((started) => { if (!started) showToast(tt('app.theTvDidNot', {why: whySuffix()}), 'error'); });
	}, [showToast]);

	const [linkEdit, setLinkEdit] = useState('');          // p3d: the shortcut the form changes ('' = a new one)
	const tabs: SettingsTab[] = useMemo(() => [
		{id: TAB.appsSources, label: tt('app.appsSources'), items: [], shown: [], subs: [
			lazyTab({id: TAB.apps, label: tt('app.apps'), refresh: true, fav: true, remove: rootState() !== 'no', recent: {on: config.orderByRecent}, items: [], shown: [], edit: true}, {
				items: () => orderTiles(apps.map((a) => appTile(a, appEditsShown)), (t) => t.key, config.appIds),         // p54i: web shortcuts live only in the Web shortcuts tab
				shown: () => shownApps.filter((a) => !isLinkId(a.id)).map((a) => appTile(a, appEditsShown))
			}),
			lazyTab({id: TAB.sources, label: tt('app.sources'), fav: true, recent: {on: config.orderByRecent}, items: [], shown: [], edit: true}, {
				items: () => inputs.map((i) => inputTile(i, config.sourceEdits, config.inputStatus)),
				shown: () => shownInputs.map((i) => inputTile(i, config.sourceEdits, config.inputStatus))
			}),
			lazyTab({id: TAB.links, label: tt('app.webShortcuts'), links: true, items: [], shown: []}, {
				items: () => config.links.map((l) => appTile(linkApp(l), appEditsShown)),
				shown: () => shownApps.filter((a) => isLinkId(a.id)).map((a) => appTile(a, appEditsShown))
			})
		]},
		...(config.hideEssentials ? [] : [lazyTab({id: TAB.essentials, label: tt('app.essentials'), items: [], shown: []}, {options: () => groupsOf('essentials', systemInfo)})]),
		lazyTab({id: TAB.look, label: tt('app.look'), items: [], shown: []}, {options: () => groupsOf('look', systemInfo)}),
		lazyTab({id: TAB.clock, label: tt('app.widget'), items: [], shown: [], preview: config.clock.show}, {options: () => groupsOf('clock')}),
		lazyTab({id: TAB.wallpaper, label: tt('app.wallpaper'), items: [], shown: []}, {options: () => groupsOf('wallpaper')}),
		...(noRoot ? [] : [lazyTab({id: TAB.saver, label: tt('app.screenSaver'), items: [], shown: []}, {options: () => groupsOf('saver', systemInfo)})]),
		lazyTab({id: TAB.system, label: tt('app.system'), items: [], shown: []}, {options: () => groupsOf('system', {...systemInfo, tvInput, powerOnNames})}),
		...(config.showDebug ? [{id: TAB.debug, label: tt('app.debug'), items: [], shown: [], pages: debugPagesNow}] : []),
		...(PROBE_ENABLED && config.showDebug ? [{id: TAB.tests, label: tt('app.tests'), items: [], shown: [], options: probeOptions(probe)}] : [])
	], [apps, appsAll, inputs, shownApps, shownInputs, config, systemInfo, tvInput, probe, debugPagesNow, openGroups, noRoot, powerOnNames, themeRev, langTick, extraRev]);    // eslint-disable-line react-hooks/exhaustive-deps

	const editedSource = editKey ? inputs.filter((i) => i.appId === editKey)[0] : undefined;
	const editedApp = editKey && !editedSource ? appsAll.filter((a) => a.id === editKey)[0] : undefined;
	const editedKey = editedSource ? editedSource.appId : editedApp ? editedApp.id : '';
	const storeKey: 'sourceEdits' | 'appEdits' = editedSource ? 'sourceEdits' : 'appEdits';
	const changeEdit = (patch: SourceEdit) => setConfig((c) => { const next = {...c, [storeKey]: setEdit(c[storeKey], editedKey, patch)}; saveConfig(next); return next; });

	setMonoIcons(isMonoStyle(iconStyle));
	const appearance: Appearance = useMemo(
		() => ({iconScale: config.iconScale, iconOpacity: config.iconOpacity, labelColor: config.labelColor, labelFont: config.labelFont, labelSize: config.labelSize, labelWeight: config.labelWeight, scrollSpeed: config.scrollSpeed, iconGap: config.iconGap, tileShape: config.tileShape, iconStyle, quietSec: config.quietSec, quietDimSec: config.quietDimSec, quietDimLevel: config.quietDimLevel, quietPowerOff: config.quietPowerOff, oledShift: config.oledShift, sideMargin: config.sideMargin, bottomMargin: config.bottomMargin, favSideMargin: config.favSideMargin, favBottomMargin: config.favBottomMargin, favAlign: config.favAlign || 'center', homeAlign: config.homeAlign || 'center', showLabels: config.showLabels, rows: config.rows, clock: config.clock}),
		[config.iconScale, config.iconOpacity, config.labelColor, config.labelFont, config.labelSize, config.labelWeight, config.scrollSpeed, config.iconGap, config.tileShape, iconStyle, config.quietSec, config.quietDimSec, config.quietPowerOff, config.quietDimLevel, config.oledShift, config.sideMargin, config.bottomMargin, config.favSideMargin, config.favBottomMargin, config.favAlign, config.homeAlign, config.showLabels, config.rows, config.clock, config.theme]
	);

	// ----- actions -----
	const onActivate = useCallback((item: TileModel) => {
		if (item.key === MISC.settings) { setHidePractice(false); setScreen('settings'); return; }
		if (item.key === MISC.system) { launchSystemSettings().catch(() => showToast(tt('app.couldnTOpenThe'), 'error')); return; }
		if (item.key === MISC.lgHome) {
			// webOS 3 has no LG Home app: when the launch is refused, the Home key is sent to the TV instead (lghome.ts; needs root)
			const open = () => launchLgHome().catch(() => openLgHomeByKey(() => showToast(tt('app.pressHomeOnYour'))).then((r) => { if (r === 'learned') showToast(tt('app.homeKeyLearned')); else if (r !== 'sent') showToast(tt('app.couldnTOpenLg'), 'error'); }));
			// With the helper on, the real LG Home is let through first (the helper takes over again once LG Home is left)
			if (config.replaceHome) stockHome().then(() => window.setTimeout(open, 1200));
			else if (config.samHome) stockSam().then(() => window.setTimeout(open, 1200));
			else open();
			return;
		}
		// With the helper on: say the launcher is alive and note what is being opened, so the helper's check
		// can never mistake this moment for a failure, and its log shows what happened if an app does not open.
		if (config.replaceHome || config.samHome) markAliveSoon(`launcher: opening ${item.key}`, false);
		noteOpened(item.key);
		// a web shortcut opens its address in the LG browser (`target`; test 70)
		const link = isLinkId(item.key) ? config.links.filter((l) => l.id === item.key)[0] : undefined;
		(link ? (() => { const l = linkLaunch(link); return launchApp(l.id, l.params); })() : launchApp(item.key)).catch(() => {
			if (config.replaceHome || config.samHome) logLine(`launcher: the TV refused to open ${item.key}`);
			showToast(tt('app.couldnTOpen', {label: item.label}), 'error');
		});
	}, [showToast, config.replaceHome, config.samHome, config.links]);

	const onToggle = useCallback((tabId: string, key: string) => {
		if (tabId === TAB.apps || tabId === TAB.links) {
			// apps are shown unless hidden: OK adds the app to the hide-list, or takes it off
			const hidden = config.hiddenIds !== null ? config.hiddenIds : hiddenAfterUpgrade(appsAll, config.appIds);
			updateConfig({...config, hiddenIds: toggleHidden(hidden, key)});
		} else {
			updateConfig({...config, sourceIds: toggleId(config.sourceIds, key)});
		}
	}, [config, appsAll]);

	/** OK on a tile while picking favourites (Settings → Apps or Sources → Favourites). */
	const onFavourite = useCallback((_tabId: string, key: string) => {
		updateConfig({...config, favourites: toggleId(config.favourites, key)});
	}, [config]);

	// p56c2 (user 2026-12-07): after an import the person may restore the system settings of the file. Each one goes through the same switch the Settings row uses, one after the other;
	// the result pop-up lists only what failed.
	const restoreMemory = async (m: MemoryRestore): Promise<string[]> => {
		const failed: string[] = [];
		const sleep = (ms: number) => new Promise<void>((resolve) => { window.setTimeout(resolve, ms); });
		if (m.setKeep) {
			keepDone.current = null;
			patchConfig({keepReady: m.keepReady, keepRelaunch: m.keepRelaunch});
			let waited = 0;
			while (keepDone.current === null && waited < 40000) { await sleep(500); waited += 500; }
			if (keepDone.current !== true) failed.push(tt('sysrestore.keep'));
			else log(`import: Keep ready restored (${m.keepReady ? 'on' : 'off'})`);
		}
		if (m.preload.length) {
			let done = 0;
			for (let i = 0; i < m.preload.length; i++) {
				try {
					const view = await readPreload({});
					if (!view.supported) break;
					if (view.read.state.off.indexOf(m.preload[i]) !== -1) { done++; continue; }
					if ((await setPreloadOff(view, m.preload[i], true)) === 'ok') done++; else log(`import: preload ${m.preload[i]} not switched off`);
				} catch (e) { log(`import: preload ${m.preload[i]} failed: ${String(e && (e as Error).message ? (e as Error).message : e).slice(0, 80)}`); }
			}
			try { const now = await readPreload({}); patchConfig({preloadOff: now.read.state.off.length}); } catch (e) { /* the count stays */ }
			if (done < m.preload.length) failed.push(`${tt('sysrestore.preload')} (${done}/${m.preload.length})`);
		}
		return failed;
	};

	// p56c4: the LG Home group. Turn-offs first (the three ways to replace LG Home exclude each other), then the turn-on, then the Home key reader. Each one is checked against the live TV first and goes through the same calls the Settings rows use (no warning pop-ups: the restore pop-up was the consent).
	const restoreLgHome = async (m: LgHomeRestore): Promise<string[]> => {
		const failed: string[] = [];
		const sleep = (ms: number) => new Promise<void>((resolve) => { window.setTimeout(resolve, ms); });
		const liveHomeApp = async (): Promise<boolean | null> => { try { const v = await readHomeApp(); return typeof v === 'string' ? v === APP_ID : null; } catch (e) { return null; } };
		const liveHelper = async (): Promise<boolean> => { try { const h = await getHookStatus(); return !!(h && (h.running || h.linked)); } catch (e) { return false; } };
		const liveSam = async (): Promise<boolean> => { try { const h = await getSamStatus(); return !!(h && (h.enabled || h.linked)); } catch (e) { return false; } };
		const tried = (label: string, run: () => Promise<boolean>) => run().then((ok) => { if (!ok) failed.push(label); else log(`import: ${label} restored`); }, (e) => { failed.push(label); log(`import: ${label} failed: ${String(e && (e as Error).message ? (e as Error).message : e).slice(0, 80)}`); });
		if (m.homeApp === false && (await liveHomeApp()) === true) await tried(tt('sysrestore.homeApp'), async () => { const r = await restoreHomeApp(config.homeAppPrevious); if (r.result === 'restored') { patchConfig({homeApp: false, homeAppPrevious: ''}); return true; } return false; });
		if (m.replaceHome === false && await liveHelper()) await tried(tt('sysrestore.replaceHome'), async () => { await removeHomeHook(); patchConfig({replaceHome: false}); return !(await liveHelper()); });
		if (m.samHome === false && await liveSam()) await tried(tt('sysrestore.samHome'), async () => { const freed = await removeSamHome(); patchConfig({samHome: false}); return freed; });
		if (m.homeApp === true && (await liveHomeApp()) !== true) await tried(tt('sysrestore.homeApp'), async () => { const r = await setHearthAsHome(); if (r.result === 'applied') { patchConfig({homeApp: true, homeAppPrevious: r.detail}); return true; } return false; });
		if (m.replaceHome === true && !(await liveHelper())) await tried(tt('sysrestore.replaceHome'), async () => { const r = await installHomeHook(); if (r.result !== 'applied') return false; patchConfig({replaceHome: true}); return true; });
		if (!LEGACY && m.samHome === true && !(await liveSam())) await tried(tt('sysrestore.samHome'), async () => {
			patchConfig({samHome: true});          // saved first: SAM may restart under this page before the answer comes
			const r = await installSamHome();
			if (r.result !== 'applied' && r.result !== 'busy') patchConfig({samHome: false});
			return r.result === 'applied';
		});
		if (m.passiveHome !== null) {
			passiveDone.current = null;
			patchConfig({passiveHome: m.passiveHome});
			let waited = 0;
			while (passiveDone.current === null && waited < 20000) { await sleep(500); waited += 500; }
			if (passiveDone.current !== true) failed.push(tt('sysrestore.passive')); else log(`import: Home key reader restored (${m.passiveHome ? 'on' : 'off'})`);
		}
		// the rows show what the TV says now (old: the SAM row stayed Off until Hearth restarted)
		try {
			const [homeApp, homeHook, samHome] = await Promise.all([readHomeApp().catch(() => undefined), getHookStatus().catch(() => undefined), getSamStatus().catch(() => undefined)]);
			setSystemInfo((previous) => ({...previous, ...(homeApp !== undefined ? {homeApp} : {}), ...(homeHook ? {homeHook} : {}), ...(samHome ? {samHome} : {})}));
		} catch (e) { /* the rows keep their last state */ }
		return failed;
	};

	// p56c5: the Home button (the key-hook entry that opens Hearth). Not while the Home key reader is to be on (the Settings rows exclude the two).
	const restoreHomeKey = async (code: number, readerOn: boolean): Promise<string[]> => {
		const label = tt('sysrestore.homeKey');
		if (readerOn) { log('import: Home button not set: the Home key reader is on'); return [label]; }
		try {
			const r = await setHomeKey(code);
			if (r.ok) { setSystemInfo((previous) => ({...previous, homeKey: code})); log(`import: Home button ${code} restored`); return []; }
			log(`import: Home button not set: ${r.text.slice(0, 80)}`);
		} catch (e) { log(`import: Home button failed: ${String(e && (e as Error).message ? (e as Error).message : e).slice(0, 80)}`); }
		return [label];
	};

	// p56c5: the screen saver values; on to off removes it, off to on installs it with the file's values, on to on changes the values (the saver effect sends them to the TV).
	const restoreSaver = async (m: SaverRestore): Promise<string[]> => {
		const label = tt('sysrestore.saver');
		try {
			// the online pictures are not in the backup: fetch the first one before the saver is switched to them (as the row does)
			const target = {...config, ...m.values} as UserConfig;
			if (m.on && saverSource(target) === SAVER_ONLINE) {
				const got = await firstSaverPicture(onlineSourceKey(saverProvider(target), saverCategory(target)));
				if (!got.ok) { log(`import: no online picture for the screen saver: ${got.reason.slice(0, 80)}`); return [label]; }
			}
			if (config.screensaver && !m.on) { await removeSaver(); patchConfig({...m.values, screensaver: false} as Partial<UserConfig>); return []; }
			if (!config.screensaver && m.on) {
				patchConfig(m.values as Partial<UserConfig>);
				const r = await installSaver({...config, ...m.values} as UserConfig);
				if (r.result === 'applied') { patchConfig({screensaver: true}); log('import: screen saver restored'); return []; }
				log(`import: screen saver not set up: ${r.detail.slice(0, 80)}`);
				return [label];
			}
			patchConfig(m.values as Partial<UserConfig>);
			return [];
		} catch (e) { log(`import: screen saver failed: ${String(e && (e as Error).message ? (e as Error).message : e).slice(0, 80)}`); return [label]; }
	};

	// p56c5: the app that opens when the TV is switched on, through the same calls as the row (the result is saved the way applyPowerOn does).
	const restorePowerOn = async (m: PowerOnRestore): Promise<string[]> => {
		const label = tt('sysrestore.powerOn');
		try {
			const {result, status} = await (m.app ? setPowerOnApp(m.app, m.network) : clearPowerOnApp());
			const ok = result === 'applied' || result === 'removed';
			setSystemInfo((previous) => ({...previous, powerOn: status}));
			if (ok && LEGACY) noteGuardChange(m.app ? 'powerOnSet' : 'powerOnCleared').then((done) => log(`bootguard: power-on app ${m.app ? 'set' : 'cleared'}, guard ${done ? 'updated' : 'NOT updated'}`));
			const now = status ? {app: status.chosen, network: status.network} : (ok ? {app: m.app, network: m.network} : null);
			if (now) patchConfig({powerOnApp: now.app, powerOnNetwork: now.network});
			if (!ok) log(`import: power-on app not set: ${result}`);
			return ok ? [] : [label];
		} catch (e) { log(`import: power-on app failed: ${String(e && (e as Error).message ? (e as Error).message : e).slice(0, 80)}`); return [label]; }
	};

	// p56c5: the video wallpaper is a file on this TV: it is switched on only when the file is there.
	const restoreVideo = async (m: VideoRestore): Promise<string[]> => {
		if (!m.on) { patchConfig({videoWall: false}); return []; }
		let found = false;
		try { found = /yes/.test(await exec(`[ -f ${shellQuote(m.path)} ] && echo yes`, 6000)); } catch (e) { found = false; }
		if (!found) { log('import: video wallpaper file not found on this TV'); return [`${tt('sysrestore.video')} (${tt('sysrestore.fileMissing')})`]; }
		patchConfig({videoWall: true, videoWallPath: m.path});
		return [];
	};

	// p56c3: the remote buttons of the file, one after the other through the same call the Map additional keys screen uses.
	const restoreKeys = async (keys: BackupKey[]): Promise<string[]> => {
		let done = 0;
		for (let i = 0; i < keys.length; i++) {
			const action = bindToAction(keys[i].bind, keys[i].url || '');
			try {
				const r = action ? await setExtraKey(keys[i].code, action) : {ok: false, text: ''};
				if (r.ok) done++; else log(`import: button ${keys[i].code} not set: ${r.text.slice(0, 80)}`);
			} catch (e) { log(`import: button ${keys[i].code} failed: ${String(e && (e as Error).message ? (e as Error).message : e).slice(0, 80)}`); }
		}
		setExtraRev((n) => n + 1);
		return done < keys.length ? [`${tt('sysrestore.keys')} (${done}/${keys.length})`] : [];
	};

	// The second import pop-up: asks before any system setting is touched; then the spinner, then ONE result pop-up (only failures are listed).
	const askSystemRestore = (sys: SystemRestore) => {
		const m = sys.memory;
		const names = [m && m.setKeep ? tt('sysrestore.keep') : '', m && m.preload.length ? tt('sysrestore.preload') : '', sys.keys.length ? tt('sysrestore.keys') : '', sys.homeKey ? tt('sysrestore.homeKey') : '', sys.lgHome ? tt('sysrestore.lgHome') : '', sys.saver ? tt('sysrestore.saver') : '', sys.powerOn ? tt('sysrestore.powerOn') : '', sys.video ? tt('sysrestore.video') : ''].filter(Boolean).join(', ');
		setNotice({
			title: tt('sysrestore.title'),
			text: tt('sysrestore.text', {list: names}),
			buttons: [
				{label: tt('sysrestore.skip'), tone: 'light', run: () => { setNotice(null); showToast(tt('app.settingsImported')); }},
				{label: tt('sysrestore.restore'), tone: 'danger', run: () => {
					setNotice(null);
					setRestoring(true);
					(m ? restoreMemory(m) : Promise.resolve<string[]>([])).then((first) => restoreKeys(sys.keys).then((second) => first.concat(second))).then((so) => (sys.homeKey ? restoreHomeKey(sys.homeKey, sys.lgHome && sys.lgHome.passiveHome !== null ? sys.lgHome.passiveHome : config.passiveHome).then((x) => so.concat(x)) : so))
							.then((so) => (sys.lgHome ? restoreLgHome(sys.lgHome).then((x) => so.concat(x)) : so))
							.then((so) => (sys.saver ? restoreSaver(sys.saver).then((x) => so.concat(x)) : so))
							.then((so) => (sys.powerOn ? restorePowerOn(sys.powerOn).then((x) => so.concat(x)) : so))
							.then((so) => (sys.video ? restoreVideo(sys.video).then((x) => so.concat(x)) : so)).catch((): string[] => [tt('sysrestore.unknown')]).then((failed) => {
						setRestoring(false);
						const close = () => setNotice(null);
						setNotice({
							title: tt('sysrestore.doneTitle'),
							text: failed.length ? tt('sysrestore.doneFailed', {list: failed.join(', ')}) : tt('sysrestore.doneOk'),
							buttons: [{label: tt('app.ok'), tone: 'light', run: close}],
							onBack: close
						});
					});
				}}
			],
			onBack: () => { setNotice(null); showToast(tt('app.settingsImported')); }
		});
	};

	const changeOption = useCallback((optionId: string, press: Press) => {
		if (PROBE_ENABLED && optionId.indexOf('probe:') === 0) {
			if (press !== 'ok') return;
			const start = (id: string) => setProbe((p) => ({...p, [id]: {state: 'running'}}));
			const done = (id: string, result: {ok: boolean; text: string}) => { log(`probe ${id}: ${result.ok ? 'ok' : 'failed'}: ${result.text}`); setProbe((p) => ({...p, [id]: {state: 'done', result}})); };
			if (optionId === RUN_ALL_ID) { runAll(PROBE_TESTS, start, done); return; }
			const test = PROBE_TESTS.filter((t) => 'probe:' + t.id === optionId)[0];
			if (!test) return;
			if (test.id === VIDEO_TRIALS_ID) { setVideoTrial(true); setScreen('videopicker'); return; }          // Test 148: the picker first
			start(test.id);
			withLimit(test).then((r) => done(test.id, r), (e) => done(test.id, probeBad(e)));
			return;
		}
		if (optionId.indexOf(GROUP_PREFIX) === 0) {          // a group header: open it (closing the others) or close it
			const tabId = optionId.slice(GROUP_PREFIX.length).split(':')[0] as PrefTab;
			const name = optionId.slice(GROUP_PREFIX.length + tabId.length + 1);
			const header = optionsFor(tabId, config, tabId === 'system' ? {...systemInfo, tvInput, powerOnNames} : tabId === 'saver' || tabId === 'look' || tabId === 'essentials' ? systemInfo : undefined, openGroups[tabId] || '').filter((o) => o.id === optionId)[0];
			setOpenGroups((g) => ({...g, [tabId]: header && header.open ? '' : name}));
			return;
		}
		const pref = findPref(optionId);
		if (!pref) return;
		const blocked = disabledReason(optionId, systemInfo, config);
		if (blocked) { showToast(blocked, 'error'); return; }
		if (optionId === 'weatherOn' && !config.weather.city) { showToast(tt('app.chooseACityFirst')); setScreen('cities'); return; }
		if (optionId === 'passiveHome' && press === 'ok' && !config.passiveHome) {       // 2.2.1 p35: a notice before it is turned on
			setNotice({
				title: tt('app.passiveHomeTitle'),
				text: tt('app.passiveHomeText'),
				buttons: [
					{label: tt('app.keepItOff'), tone: 'light', run: () => setNotice(null)},
					{label: tt('app.passiveHomeTurnOn'), detail: tt('app.passiveHomeTurnOnDetail'), tone: 'danger', run: () => { setNotice(null); updateConfig({...config, passiveHome: true}); }}
				],
				onBack: () => setNotice(null)
			});
			return;
		}
		if (optionId === 'keepReady' && press === 'ok' && !config.keepReady) {       // P73: a warning before it is turned on
			setNotice({
				title: tt('app.keepHearthReady'),
				text: KEEP_WARNING,
				buttons: [
					{label: tt('app.keepItOff'), tone: 'light', run: () => setNotice(null)},
					{label: tt('app.turnOnExperimental'), detail: tt('app.usesTvRamOff'), tone: 'danger', run: () => { setNotice(null); updateConfig({...config, keepReady: true}); }}
				],
				onBack: () => setNotice(null)
			});
			return;
		}
		if (optionId === 'hideSettings' && press === 'ok' && !config.hideSettings) {       // R10: the tile is hidden only after the Hold OK way was used once
			setNotice({
				title: tt('app.hidePracticeTitle'),
				text: tt('app.hidePracticeText'),
				buttons: [
					{label: tt('app.hidePracticeGo'), tone: 'light', run: () => { setNotice(null); setHidePractice(true); setScreen('home'); }},
					{label: tt('appmenu.cancel'), run: () => setNotice(null)}
				],
				onBack: () => setNotice(null)
			});
			return;
		}
		if (optionId === 'theme' && press === 'ok' && systemInfo.root === 'yes') { setScreen('themes'); return; }       // OK (rooted TVs): load a theme zip; ← → step the built-in themes
		if (optionId === 'language' && press === 'ok' && systemInfo.root === 'yes') { setScreen('languages'); return; }       // OK (rooted TVs): load a language file; ← → switch
		if (optionId === 'essentialsEdit') { if (press === 'ok') setScreen('essedit'); return; }       // S3: edit and reorder the Essentials rows
		if (optionId === 'videoWall' && press === 'ok') { setScreen('videopicker'); return; }       // p15/p54a: OK picks the video file (one row)
		if (optionId === 'wallpaper' && press === 'ok') { setScreen('picker'); return; }       // OK: pick a picture or folder; ← → step the built-in backgrounds
		if (pref.kind === 'action') {
			if (optionId === 'weatherCity') setScreen('cities');
			else if (optionId === 'restoreLook') {
				const back = withBackedUpLook(config);
				if (back) { setConfig(back); if (saveConfigVerified(back)) { dropPrefsBackup(); showToast(tt('app.yourEarlierSettingsAre')); } else showToast(tt('app.restoreNotSaved'), 'error'); }          // I2: the backup goes only after a save that read back
				else { dropPrefsBackup(); showToast(tt('app.noEarlierSettingsFound'), 'error'); }
			}
			else if (optionId === 'languageRemove') { removePack(); updateConfig({...config, language: 'en'}); showToast(tt('app.languageRemoved')); }
			else if (optionId === 'resetLook') {       // p2 (user 2026-11-13): a pop-up says first that Essentials is emptied and the icon cache cleared
				setNotice({
					title: tt('resetlook.title'),
					text: tt('resetlook.text'),
					buttons: [
						{label: tt('app.ok'), tone: 'danger', run: () => { setNotice(null); updateConfig(resetLook(config)); clearIconCache(); showToast(tt('app.visualSettingsResetTo')); }},
						{label: tt('appmenu.cancel'), tone: 'light', run: () => setNotice(null)}
					]
				});
			}
			else if (optionId === 'undoAll') {       // U1: takes every Hearth change on the TV back, writes one log, then uninstalls Hearth
				setNotice({
					title: tt('undoall.title'),
					text: tt('undoall.text', {log: UNDO_LOG}),
					buttons: [
						{label: tt('app.ok'), tone: 'danger', run: () => {
							// p17: this pop-up has no buttons and ignores Back; it stays until the TV has removed Hearth (a failed start closes it)
							setNotice({title: tt('undoall.working'), text: tt('undoall.workingText', {log: UNDO_LOG}), buttons: [], onBack: () => undefined});
							undoAll().catch(() => { setNotice(null); showToast(tt('undoall.failed'), 'error'); });
						}},
						{label: tt('appmenu.cancel'), tone: 'light', run: () => setNotice(null)}
					],
					onBack: () => setNotice(null)
				});
			}
			else if (optionId === 'themeExportDir') {          // p54h: where Export theme writes its zip: the TV's themes folder or a USB drive found in /proc/mounts (the same list as the pickers)
				setLocBusy(true);
				listRoots().then((roots) => {
					setLocBusy(false);
					const usb = roots.filter((r) => r.path !== INTERNAL_ROOT.path);
					const pick = (dir: string) => { setNotice(null); updateConfig({...config, themeExportDir: dir}); };
					setNotice({
						title: tt('themeexport.whereTitle'),
						text: usb.length ? tt('themeexport.whereText') : tt('themeexport.whereNoUsb'),
						buttons: [
							{label: tt('themeexport.tvStorage'), detail: THEME_FOLDER, tone: 'dark', run: () => pick('')},
							...usb.map((r) => ({label: r.label, detail: r.path, tone: 'dark' as const, run: () => pick(r.path)})),
							{label: tt('appmenu.cancel'), tone: 'dark' as const, run: () => setNotice(null)}
						],
						onBack: () => setNotice(null)
					});
				}, () => { setLocBusy(false); showToast(tt('themeexport.noDrives'), 'error'); });
			}
			else if (optionId === 'onlineNext') { setNextBusy(true); try { window.dispatchEvent(new Event('hearth-next-picture')); } catch { setNextBusy(false); } }          // p59c
			else if (optionId === 'onlineSave') {          // p59d: a pop-up says whether the picture was saved; if so, set it as the wallpaper or keep the slideshow
				setSaving(true);
				saveOnlinePicture().then((r) => {
					setSaving(false);
					const close = () => setNotice(null);
					if (r.ok) {
						setNotice({
							title: tt('online.savedTitle'), text: tt('online.savedText', {name: r.name}),
							buttons: [
								{label: tt('online.setAsWallpaper'), detail: tt('online.endsSlideshow'), tone: 'black', run: () => { close(); chooseWallpaperRef.current({mode: 'image', path: r.path}); }},
								{label: tt('online.keepSlideshow'), tone: 'black', run: close}
							],
							onBack: close
						});
					} else {
						setNotice({
							title: tt('online.notSavedTitle'), text: r.reason === 'none' ? tt('online.saveNone') : tt('online.saveFailed', {reason: r.reason}),
							buttons: [{label: tt('app.ok'), tone: 'black', run: close}], onBack: close
						});
					}
				});
			}
			else if (optionId === 'themeExport') {
				// S1b: every app, hidden ones too, in the Apps-tab order; p54g: the user's own wallpaper / screen saver files are bundled too (only custom ones), after a size warning
				const jobs = customFilesOf(config);
				const dir = config.themeExportDir;
				const go = () => {
					showToast(tt('app.writingTheThemeBase'));
					setExporting(true);
					exportThemeBase(orderTiles(apps.map((a) => appTile(a, appEditsShown)), (t) => t.key, config.appIds).map((t) => ({id: t.key, name: t.label, image: t.imageUrl})), dir, jobs).then((r) => {
						setExporting(false);
						if (!r.ok) { showToast(r.reason || tt('app.notSaved'), 'error'); return; }
						const base = r.added ? tt('themeexport.savedWithFiles', {path: r.path || '', apps: r.apps, icons: r.icons, files: r.added, mb: Math.max(1, Math.round((r.bytes || 0) / 1048576))}) : tt('themeexport.savedAt', {path: r.path || '', apps: r.apps, icons: r.icons});
						showToast(r.note ? `${base} ${tt('themeexport.notBundled', {why: r.note})}` : base, r.note ? 'error' : 'info');
					});
				};
				if (!jobs.length) go();
				else setNotice({
					title: tt('themeexport.bigTitle'),
					text: tt(dir ? 'themeexport.bigTextUsb' : 'themeexport.bigTextTv', {what: jobs.map((j) => tt(j.kind === 'wallpaper' ? 'themeexport.kindWallpaper' : 'themeexport.kindSaver')).join(' + ')}),
					buttons: [
						{label: tt('themeexport.exportAnyway'), tone: 'danger', run: () => { setNotice(null); go(); }},
						{label: tt('appmenu.cancel'), tone: 'light', run: () => setNotice(null)}
					],
					onBack: () => setNotice(null)
				});
			}
			else if (optionId === 'themeSave') saveLoadedTheme().then((r) => { showToast(r.ok ? tt('app.themeSavedInHearth') : (r.reason || tt('app.notSaved')), r.ok ? 'info' : 'error'); patchConfig({}); });
			else if (optionId === 'themeRemove') {
				const slug = config.themeSel;
				const t = applied.t && themeSlug(applied.t.name) === slug ? applied.t : null;
				if (t) applied.t = null;
				deleteTheme(slug).then(() => { setConfig((c) => { const next = t ? removeThemeParts(c, t) : {...c, themeSel: ''}; saveConfig(next); return next; }); setThemeRev((n) => n + 1); showToast(tt('app.themeDeleted')); });
			}
			else if (optionId === 'homeKey') askRemoteWarning(() => setScreen('homekey'));
			else if (optionId === 'remap') askRemoteWarning(() => setScreen('extrakeys'));
			else if (optionId === 'preload') setScreen('preload');
			else if (optionId === 'updates') setScreen('updates');
			else if (optionId === 'powerOnApp') {
				if (systemInfo.powerOn && systemInfo.powerOn.foreign) showToast(powerOnMessage('foreign'), 'error');
				else if (LEGACY && !bootWarned.current) {       // L1: webOS 3 only (legacy bundle)
					setNotice({
						title: tt('app.bootLoopTitle'),
						text: tt('app.bootLoopPowerOn'),
						buttons: [
							{label: tt('app.keepItOff'), tone: 'light', run: () => setNotice(null)},
							{label: tt('app.bootLoopGo'), detail: tt('app.bootLoopGoDetail'), tone: 'danger', run: () => { bootWarned.current = true; setNotice(null); setScreen('poweron'); }}
						],
						onBack: () => setNotice(null)
					});
				}
				else setScreen('poweron');
			}
			else if (optionId === 'screensaver') {
				if (config.screensaver) {
					removeSaver().then(() => { patchConfig({screensaver: false}); showToast(tt('app.turnedOffTheTv')); });
				} else {
					showToast(tt('app.settingUp'));
					installSaver(config).then(({result, detail}) => {
						if (result === 'applied') patchConfig({screensaver: true});
						showToast(saverMessage(result, detail), result === 'applied' ? 'info' : 'error');
					});
				}
			}
			else if (optionId === 'screensaverPictures') setScreen('saverpicker');
			else if (optionId === 'screensaverShow') {
				setSaverBusy(tt('app.startingTheScreenSaver'));
				const start = () => showSaverReport().then((why) => {
					setSaverBusy('');
					const text = why || (saverVideoNameProblem(config) ? tt('app.saverVideoName') : '');
					if (why) window.dispatchEvent(new Event(SAVER_SHOW_FAILED_EVENT));
					if (text) showToast(text, 'error');
				});
				if (!videoBlackOn(config.videoWall, config.videoWallPath)) start();
				else { window.dispatchEvent(new Event(SAVER_SHOW_EVENT)); window.setTimeout(start, VIDEO_SAVER_AFTER_PAUSE_MS); }          // G1: the pause must reach the TV first
			}
			else if (optionId === 'tvApps') {
				if (config.tvApps) { forgetTv(); updateConfig({...config, tvApps: false}); showToast(tt('app.turnedOffTheBuilt')); }
				else startTvApps();
			}
			else if (optionId === 'noRootGuide') {
				const close = () => setNotice(null);
				setNotice({
					title: tt('app.openHearthWithoutRoot'),
					text: tt('app.withoutRootNothingCan') + CONNECT_APPS_NOTE + tt('app.detailsReadme'),
					buttons: [{label: tt('app.ok3'), tone: 'light', run: close}],
					onBack: close
				});
			}
			else if (optionId === 'homeApp') {
				const refresh = () => readHomeApp().then((homeApp) => setSystemInfo((previous) => ({...previous, homeApp})));
				const on = typeof systemInfo.homeApp === 'string' ? systemInfo.homeApp === APP_ID : config.homeApp;
				if (on) {
					showToast(tt('app.puttingTheTvS'));
					restoreHomeApp(config.homeAppPrevious).then(({result, detail}) => {
						if (result === 'restored') patchConfig({homeApp: false, homeAppPrevious: ''});
						refresh();
						showToast(homeAppMessage(result, detail), result === 'restored' ? 'info' : 'error');
					});
				} else {
					showToast(tt('app.settingUp2'));
					setHearthAsHome().then(({result, detail}) => {
						if (result === 'applied') patchConfig({homeApp: true, homeAppPrevious: detail});
						refresh();
						showToast(homeAppMessage(result, detail), result === 'applied' ? 'info' : 'error');
					});
				}
			}
			else if (optionId === 'backReopen') {
				if (press !== 'ok') return;
				const on = !config.backReopen;
				patchConfig({backReopen: on});
				setBackReopen(on);
			}
			else if (optionId === 'replaceHome') {
				const refresh = () => getHookStatus().then((homeHook) => setSystemInfo((previous) => ({...previous, homeHook})));
				const running = !!(systemInfo.homeHook && systemInfo.homeHook.running);
				if (running) {
					// off: only the helper goes; the Home button mapping is separate (System -> Remote control -> Map home button)
					removeHomeHook().then(() => {
						patchConfig({replaceHome: false});
						refresh();
						showToast(tt('app.turnedOffLgHome'));
					});
				} else {
					// on (P61h): the helper only; it no longer binds the Home button. Without a Hearth Home binding the user is warned first.
					const proceed = () => {
						setNotice(null);
						showToast(tt('app.settingUp3'));
						installHomeHook().then(({result, detail}) => {
							if (result !== 'applied') { refresh(); showToast(hookMessage(result, detail), 'error'); return; }
							patchConfig({replaceHome: true});
							if (LEGACY && config.backReopen) setBackReopen(true);
							refresh();
							showToast(tt('app.lgHomeIsReplaced'));
						});
					};
					readBinds().then((read) => (read.ok ? hearthCodes(read.binds).length > 0 : false), () => false).then((bound) => {
						if (bound) { proceed(); return; }
						setNotice({
							title: tt('app.replaceLgHomeAnyway'),
							text: tt('app.hearthWillOpenInstead'),
							buttons: [
								{label: tt('app.bindHomeKeyTo'), detail: tt('app.nothingIsReplacedNow'), tone: 'light', run: () => { setNotice(null); askRemoteWarning(() => setScreen('homekey')); }},
								{label: tt('app.replaceLgHomeWithout'), detail: tt('app.lgHomeMayFlash'), tone: 'danger', run: proceed}
							],
							onBack: () => setNotice(null)
						});
					});
				}
			}
			else if (optionId === 'samHome') {
				// 2.0.3 (R3): experimental. On: a pop-up first (it explains the restart of SAM), then install + switch on. Off: LG Home gets its place back.
				const refresh = () => getSamStatus().then((samHome) => setSystemInfo((previous) => ({...previous, samHome})));
				if (systemInfo.samBusy) return;          // F2: a set-up or switch-off is already running
				const busy = (v: boolean) => setSystemInfo((previous) => ({...previous, samBusy: v}));
				const on = !!(systemInfo.samHome && (systemInfo.samHome.enabled || systemInfo.samHome.linked)) || config.samHome;
				if (on) {
					busy(true);
					showToast(tt('app.samSettingUp'));
					removeSamHome().then((freed) => {
						patchConfig({samHome: false});
						busy(false);
						refresh();
						showToast(freed ? tt('app.turnedOffLgHome') : tt('app.samNeedsRestart'));
					});
				} else {
					setNotice({
						title: tt('app.replaceLgHomeWithSam'),
						text: tt('app.samExplain') + ' ' + tt('app.samBlackRare'),
						buttons: [
							{label: tt('app.keepItOff'), tone: 'light', run: () => setNotice(null)},
							{label: tt('app.turnOnExperimental'), detail: tt('app.samMayRestart'), tone: 'danger', run: () => {
								setNotice(null);
								busy(true);
								showToast(tt('app.samSettingUp'));
								patchConfig({samHome: true});          // saved first: SAM may restart under this page before the answer comes
								installSamHome().then(({result, detail}) => {
									if (result !== 'applied' && result !== 'busy') patchConfig({samHome: false});
									busy(false);
									refresh();
									showToast(samMessage(result, detail), result === 'applied' ? 'info' : 'error');
								});
							}}
						],
						onBack: () => setNotice(null)
					});
				}
			}
			else if (optionId === 'tvInput') {
				const adding = tvInput !== true;          // 2.0.2 (D1): one toggle: add when not listed, remove when listed
				const changeInput = () => {
					showToast(tt(adding ? 'app.addingHearthToThe' : 'app.removingHearthFromThe'));
					(adding ? addTvInput() : removeTvInput())
						.then((accepted) => (isWebOS() ? listInputs() : Promise.resolve(MOCK_INPUTS)).then((list) => {
							setInputs(list);
							const listed = list.some((i) => i.appId === APP_ID);
							if (listed === adding) {
								showToast(tt(adding ? 'app.addedToTheTv' : 'app.removedFromTheTv'));
								if (LEGACY) noteGuardChange(adding ? 'inputAdded' : 'inputRemoved').then((ok) => log(`bootguard: input ${adding ? 'added' : 'removed'}, guard ${ok ? 'updated' : 'NOT updated'}`));      // S3c: webOS 3 boot guard
							}
							else showToast(accepted ? tt('app.theTvAcceptedThat') : tt('app.theTvDidnT2', {TV_INPUT_LOG}), 'error');
						}))
						.catch((error) => showToast(failureText(error, tt('app.changeTheTvInput')), 'error'));
				};
				if (adding && LEGACY) {       // L1: webOS 3 only (legacy bundle); removing needs no warning
					setNotice({
						title: tt('app.bootLoopTitle'),
						text: tt('app.bootLoopInput'),
						buttons: [
							{label: tt('app.keepItOff'), tone: 'light', run: () => setNotice(null)},
							{label: tt('app.bootLoopGo'), detail: tt('app.bootLoopGoDetail'), tone: 'danger', run: () => { setNotice(null); changeInput(); }}
						],
						onBack: () => setNotice(null)
					});
				}
				else changeInput();
			}
			else if (optionId === 'lgLogo') {
				const wantOn = systemInfo.logo !== 'on';
				showToast(tt('app.changing'));
				setLogo(wantOn).then((ok) => getLogo().then((logo) => {
					setSystemInfo((previous) => ({...previous, logo}));
					showToast(ok ? (wantOn ? tt('app.theLgLogoWill') : tt('app.theLgLogoIs')) : tt('app.theTvDidnT3', {why: whySuffix()}), ok ? 'info' : 'error');
				}));
			}
			else if (optionId === 'settingsExport') {
				setNotice({
					title: tt('export.confirmTitle'),
					text: tt('export.confirmText', {path: SETTINGS_FILE}),
					buttons: [
						{label: tt('appmenu.cancel'), run: () => setNotice(null)},
						{
							label: tt('act.export'), tone: 'light', run: () => {
								setNotice(null);
								showToast(tt('app.exportingSettings'));
								exportSettings(config).then((res) => {
									if (res.ok && res.extrasFailed) showToast(tt('export.extrasFailed', {path: res.path || SETTINGS_FILE}), 'error');
									else if (res.ok) showToast(tt('app.settingsExported', {path: res.path || SETTINGS_FILE}));
									else showToast(tt('app.settingsExportFailed', {err: res.error || ''}), 'error');
								});
							}
						}
					],
					onBack: () => setNotice(null)
				});
			}
			else if (optionId === 'settingsImport') {
				setNotice({
					title: tt('import.confirmTitle'),
					text: tt('import.confirmText', {path: SETTINGS_FILE}),
					buttons: [
						{label: tt('appmenu.cancel'), run: () => setNotice(null)},
						{
							label: tt('act.import'), tone: 'danger', run: () => {
								setNotice(null);
								showToast(tt('app.importingSettings'));
								importSettings(config).then((res) => {
									if (res.ok && res.config) {
										updateConfig(res.config);
										if (LEGACY && res.config.backReopen !== config.backReopen) setBackReopen(res.config.backReopen);          // the helper's flag file (nothing happens without the helper)
										if (res.extrasFailed) showToast(tt('import.extrasFailed'), 'error');
										else if (res.extrasRestored) showToast(tt('import.extrasRestored', {n: res.extrasRestored}));
										else showToast(tt('app.settingsImported'));
										if (res.system && hasSystemRestore(res.system)) askSystemRestore(res.system);
									} else {
										showToast(tt('app.settingsImportFailed', {err: res.error || ''}), 'error');
									}
								});
							}
						}
					],
					onBack: () => setNotice(null)
				});
			}
			return;
		}
		const next = applyPref(config, optionId, press);
		if (next !== config) updateConfig(next);
	}, [config, showToast, systemInfo, tvInput, openGroups]);

	const onRefresh = useCallback(() => {
		manualLoad.current = true;
		showToast(tt('app.checkingForNewApps'));
		setReloads((n) => n + 1);
	}, [showToast]);

	const onOption = useCallback((optionId: string) => changeOption(optionId, 'ok'), [changeOption]);
	const onRecent = useCallback(() => { updateConfig({...config, orderByRecent: !config.orderByRecent}); }, [config]);          // eslint-disable-line react-hooks/exhaustive-deps
	const onAdjust = useCallback((optionId: string, direction: -1 | 1) => changeOption(optionId, direction < 0 ? 'left' : 'right'), [changeOption]);

	const onChooseWallpaper = useCallback((choice: WallpaperChoice, stopVideo?: boolean) => {
		const keep = {intervalSec: config.wallpaper.intervalSec, shuffle: config.wallpaper.shuffle, fit: config.wallpaper.fit};
		const wallpaper = choice.mode === 'gradient' || choice.mode === 'photos' || choice.mode === 'online'
			? {...DEFAULT_WALLPAPER, ...keep}
			: {mode: choice.mode, path: choice.path, ...keep, recursive: choice.mode === 'folder' && !!choice.recursive};
		updateConfig({...config, ...(stopVideo ? {videoWall: false} : {}), wallpaper, background: choice.mode === 'photos' ? PHOTO_SHOW : choice.mode === 'online' ? ONLINE_SHOW : config.background});
		setScreen('settings');
		showToast(choice.mode === 'online' ? tt('app.startingTheOnlineSlideshow') : choice.mode === 'photos' ? tt('app.startingThePhotoSlideshow') : choice.mode === 'gradient' ? tt('app.builtInBackgroundRestored') : choice.mode === 'image' ? tt('app.loadingWallpaper') : tt('app.startingSlideshow'));
	}, [config, showToast]);

	chooseWallpaperRef.current = onChooseWallpaper;          // p59d: the save pop-up may answer after the settings changed

	const onChooseSaver = useCallback((choice: WallpaperChoice) => {
		if (choice.mode === 'online') {
			// p4a: the saver is switched over only once a picture is on the TV, so the built-in photos never stand in
			setScreen('settings');
			setSaverBusy(tt('app.saverGettingPicture'));
			firstSaverPicture(onlineSourceKey(saverProvider(config), saverCategory(config))).then((got) => {
				if (!got.ok) { setSaverBusy(''); showToast(tt(got.listRead ? 'app.saverNoDownload' : 'app.saverNoNetwork', {why: got.reason}), 'error'); return; }
				// G2: the TV is told while the spinner is up; the choice is saved only when it took it
				const next = {...loadConfig(), screensaverSource: SAVER_ONLINE, screensaverRecursive: false, screensaverShuffle: true};
				return reapplySaver(next).then((r) => {
					setSaverBusy('');
					if (r.result !== 'applied') { showToast(saverMessage(r.result, r.detail), 'error'); return reapplySaver(loadConfig()).then(() => undefined); }
					saverSent.current = JSON.stringify(saverSettings(next));
					setConfig((c) => { const saved = {...c, screensaverSource: SAVER_ONLINE, screensaverRecursive: false, screensaverShuffle: true}; saveConfig(saved); return saved; });
					showToast(tt('app.screenSaverPhotoSlideshow'));
				});
			}).catch((e: Error) => { setSaverBusy(''); showToast(tt('app.saverNoAnswer', {why: e && e.message ? e.message : 'error'}), 'error'); });
			return;
		}
		// a folder or the built-in photos (a slideshow) turn the saver's shuffle on
		const source = choice.mode === 'image' || choice.mode === 'folder' ? choice.path : choice.mode === 'photos' ? SAVER_PHOTOS : '';
		updateConfig({...config, screensaverSource: source, screensaverRecursive: choice.mode === 'folder' && !!choice.recursive, screensaverShuffle: choice.mode === 'folder' || choice.mode === 'photos' ? true : config.screensaverShuffle});
		setScreen('settings');
		showToast(choice.mode === 'photos' ? tt('app.screenSaverPhotoSlideshow') : source ? tt('app.screenSaverPicturesSet') : tt('app.theScreenSaverFollows'));
	}, [config, showToast]);

	const onChooseSaverVideo = useCallback(() => {
		updateConfig({...config, screensaverSource: SAVER_VIDEO});
		setScreen('settings');
		showToast(tt('app.screenSaverBuiltIn'));
	}, [config, showToast]);

	const onChooseCity = useCallback((city: City) => {
		updateConfig({...config, weather: {...config.weather, city, on: true}});
		setScreen('settings');
		showToast(tt('app.weatherSetTo', {name: city.name}));
	}, [config, showToast]);

	// Hold OK on an app or input: its Move / Hide (/ Uninstall) menu. LG Home and Settings have no menu.
	const onLongPress = useCallback((item: TileModel) => {
		if (item.key === MISC.lgHome || item.key === MISC.settings || item.key === MISC.system) return;
		const app = apps.find((a) => a.id === item.key) || null;
		setMenu({key: item.key, title: item.label, app, link: !app && isLinkId(item.key)});     // p54i: a web shortcut is no TV app: its menu has Hide + Delete shortcut
	}, [apps]);

	// R10: the menu entry that opens Hearth Settings; during the practice it also hides the tile for good
	const onMenuSettings = useCallback(() => {
		setMenu(null);
		if (hidePractice) {
			setHidePractice(false);
			updateConfig({...config, hideSettings: true});
			showToast(tt('app.settingsTileHidden'));
		}
		setScreen('settings');
	}, [hidePractice, config, showToast]);       // eslint-disable-line react-hooks/exhaustive-deps

	const showTileAgain = useCallback(() => { setTileBack(true); showToast(tt('app.settingsTileBack')); }, [showToast]);

	const hideTile = useCallback((tile: {key: string; title: string; app: AppEntry | null; link?: boolean}) => {
		onToggle(tile.app ? TAB.apps : tile.link ? TAB.links : TAB.sources, tile.key);      // p54i: a shortcut goes on the app hide list, never on the Inputs list
		setMenu(null);
		showToast(tt('app.tileHidden', {title: tile.title, tab: tile.app ? tt('app.tabApps') : tile.link ? tt('app.tabWebShortcuts') : tt('app.tabSources')}));
	}, [onToggle, showToast]);

	// p54i: long-press menu on a web shortcut: Delete shortcut (no root needed); favourites, hide list and saved order lose the id too
	const deleteLinkTile = useCallback((key: string) => {
		setMenu(null);
		setConfig((c) => {
			const next = {...c, links: removeLink(c.links, key), favourites: c.favourites.filter((f) => f !== key), hiddenIds: c.hiddenIds ? c.hiddenIds.filter((f) => f !== key) : c.hiddenIds};
			saveConfig(next);
			return next;
		});
		showToast(tt('links.deleted'));
	}, [showToast]);

	// T2 move mode: OK on the long-press menu's *Reorder home row* starts it with that tile picked up.
	const startMoveMode = useCallback((key: string) => { setMenu(null); setMoveMode({picked: key}); }, []);
	const configLive = useRef(config);                                    // U2: the newest config, for the delayed save of the move mode
	configLive.current = config;
	const moveDirty = useRef(false);
	const moveTimer = useRef(0);
	const flushMoveSave = useCallback(() => {
		window.clearTimeout(moveTimer.current);
		if (!moveDirty.current) return;
		moveDirty.current = false;
		saveConfig(configLive.current);
	}, []);
	const onMoveStep = useCallback((key: string, dir: 'left' | 'right') => {
		const keys = keysRef.current;
		const next = stepKeys(keys, config.favourites, key, dir);          // favourites and the other tiles keep separate orders; stops at the ends
		if (next === keys) return;
		keysRef.current = next;
		const apps = shownApps.map((a) => a.id);
		const inputs = shownInputs.map((i) => i.appId);
		// U2: the screen changes at once, the save follows a moment after the last step (one write, not one per step)
		const c = configLive.current;                                      // built on the newest config, so two quick steps (or a save right after one) never use an older copy
		const update = orderUpdate(next, apps, inputs, c.hiddenIds !== null ? (c.appIds || []) : null, c.sourceIds);
		const out = {...c, tileOrder: update.tileOrder, appIds: update.appIds !== null ? update.appIds : c.appIds, sourceIds: update.sourceIds};
		configLive.current = out;
		setConfig(out);
		moveDirty.current = true;
		window.clearTimeout(moveTimer.current);
		moveTimer.current = window.setTimeout(flushMoveSave, 700);
		setFocus((f) => ({key, seq: (f ? f.seq : 0) + 1}));
	}, [config.favourites, shownApps, shownInputs]);        // eslint-disable-line react-hooks/exhaustive-deps
	const onMoveExit = useCallback(() => { flushMoveSave(); setMoveMode(null); }, []);
	const onMovePick = useCallback((key: string | null) => { if (!key) flushMoveSave(); setMoveMode((m) => (m ? {picked: key} : m)); }, []);
	useEffect(() => { if (!moveMode) flushMoveSave(); }, [!!moveMode]);                  // any way out of the mode saves the order
	useEffect(() => {                                                      // Hearth sent to the background or closed: nothing waits for the timer
		const out = () => { if (document.hidden) flushMoveSave(); };
		document.addEventListener('visibilitychange', out);
		window.addEventListener('pagehide', flushMoveSave);
		return () => { document.removeEventListener('visibilitychange', out); window.removeEventListener('pagehide', flushMoveSave); };
	}, []);
	useEffect(() => {                                                      // the wallpaper darkens while the mode is on (CSS: `body.hearth-move`)
		document.body.classList.toggle('hearth-move', !!moveMode);
		return () => document.body.classList.remove('hearth-move');
	}, [!!moveMode]);
	useEffect(() => { if (moveMode && config.orderByRecent) setMoveMode(null); }, [config.orderByRecent]);       // eslint-disable-line react-hooks/exhaustive-deps

	// Uninstall (after the menu's confirmation): remove it, then re-read the app list to see whether it is really gone.
	const removeApp = useCallback((app: AppEntry) => {
		uninstallApp(app.id).then((result) => listApps().then(
			({apps: list, source}) => { setApps(list); if (source !== 'catalog') cacheApps(list); },
			() => { if (result === 'removed') setApps((previous) => previous.filter((a) => a.id !== app.id)); }
		).then(() => {
			setMenu(null);
			if (result === 'removed') {
				updateConfig({...config, appIds: config.appIds ? config.appIds.filter((id) => id !== app.id) : null, hiddenIds: config.hiddenIds ? config.hiddenIds.filter((id) => id !== app.id) : config.hiddenIds});
				showToast(tt('app.uninstalled', {title: app.title}));
			} else {
				showToast(result === 'still-installed' ? tt('app.theTvDidNot2', {title: app.title, UNINSTALL_LOG}) : tt('app.couldnTUninstall', {why: whySuffix() || tt('app.tvNotAccept')}), 'error');
			}
		}));
	}, [config, showToast]);

	// Settings -> Apps -> Uninstall apps: OK on a tile goes straight to the confirmation (or says why the app cannot be removed).
	const onUninstallPick = useCallback((key: string) => {
		const app = apps.find((a) => a.id === key);
		if (!app) { if (isLinkId(key)) showToast(tt('links.removeHint')); return; }
		const verdict = uninstallVerdict(app);
		if (!verdict.ok) { showToast(verdict.reason, 'error'); return; }
		setMenu({key, title: app.title, app, direct: true});
	}, [apps, showToast]);

	const menuVerdict = menu && menu.app ? uninstallVerdict(menu.app) : null;
	// ----- Map additional keys (K1): every button job, in four groups (app, input, other button, TV action) -----
	const remapTargets: RemapTarget[] = useMemo(() => {
		if (screen !== 'extrakeys') return [];
		return buildTargets(
			apps.map((a) => ({id: a.id, title: a.title})),
			inputs.map((i) => ({appId: i.appId, label: (config.sourceEdits[i.appId] && config.sourceEdits[i.appId].label) || i.label})),
			APP_ID,
			config.links
		);
	}, [screen === 'extrakeys', apps, inputs, config.sourceEdits, config.links]);    // eslint-disable-line react-hooks/exhaustive-deps

	/** Before a button gets the LG Home job: with a Home replacement on, LG Home would not stay in front, so ask first. */
	const askLgHome = useCallback((go: () => void) => {
		if (!homeReplacementOn(systemInfo, config)) { go(); return; }
		setNotice({
			title: tt('app.aHomeReplacementIsOn'),
			text: tt('app.lgHomeWillNotComeTo'),
			buttons: [
				{label: tt('app.disableReplacementsFirst'), tone: 'light', run: () => { setNotice(null); showToast(tt('app.switchTheLgHomeReplacement')); }},
				{label: tt('app.proceed'), run: () => { setNotice(null); go(); }}
			],
			onBack: () => setNotice(null)
		});
	}, [systemInfo, config, showToast]);

	// K2 (2.1.6): "Reassign remote buttons" (the TV's key filter) is gone. A TV that still had it: once, a while after the start, the filter and
	// its boot link are taken out, the old map is backed up, and a pop-up says the buttons must be mapped again (lib/remapgone.ts).
	useEffect(() => {
		if (!isWebOS() || keyFilterRetired(config)) return undefined;
		const timer = window.setTimeout(() => {
			retireKeyFilter(config).then((out) => {
				if (!out) return;
				patchConfig(() => ({remap: {on: false, keys: config.remap.keys}, remapKept: false}));
				if (!out.count) return;
				setNotice({
					title: tt('app.reassignRemoteButtonsWasRemoved'),
					text: tt('app.nButtonsSetWithItAre', {n: out.count}),
					buttons: [{label: tt('app.ok'), run: () => setNotice(null)}],
					onBack: () => setNotice(null)
				});
			});
		}, startDelay(TIER3_MS, 6000));
		return () => window.clearTimeout(timer);
	}, []);                                                                 // eslint-disable-line react-hooks/exhaustive-deps

	const menuBlocked = menuVerdict && !menuVerdict.ok ? menuVerdict.reason : null;
	keysRef.current = orderedTiles.map((t) => t.key);

	// p56b (user 2026-12-07): aggressive update notice. With the switch On the list is read about 30 s after the page started (5 s after the switch was
	// turned on), whatever screen is open; a failed read is retried after 2, 10 and 30 minutes (and again 30 min after the last failure, when Hearth
	// comes back to the front); one successful read per calendar date. A pop-up (ONE per newer version) is queued and shown on the home screen.
	const noticeCtl = useRef({timer: 0, attempt: 0, day: '', busy: false, failedAt: 0});
	const noticePrev = useRef(config.updateNotify);
	const [noticeVersion, setNoticeVersion] = useState('');
	useEffect(() => {
		const ctl = noticeCtl.current;
		const justOn = config.updateNotify && !noticePrev.current;
		noticePrev.current = config.updateNotify;
		if (!config.updateNotify) return;
		if (justOn) { saveNoticeState({checkedAt: 0, notified: readNoticeState().notified}); ctl.attempt = 0; }          // switched on just now: read at once, whatever date the last read had
		let disposed = false;
		const arm = () => {
			if (disposed || ctl.timer || ctl.busy) return;
			const nowT = Date.now();
			const today = dayKey(nowT);
			if (ctl.day !== today) { ctl.day = today; ctl.attempt = 0; }
			if (ctl.attempt > NOTICE_RETRY_MS.length && nowT - ctl.failedAt >= NOTICE_RETRY_MS[NOTICE_RETRY_MS.length - 1]) ctl.attempt = 1;
			if (!noticeDue(readNoticeState(), nowT)) return;
			const wait = noticeDelay(ctl.attempt, performance.now());
			if (wait < 0) return;
			ctl.timer = window.setTimeout(run, wait);
		};
		const run = () => {
			ctl.timer = 0;
			ctl.busy = true;
			checkUpdates().then((result) => {
				ctl.busy = false;
				if (disposed) return;
				if (!result.ok) { ctl.attempt++; ctl.failedAt = Date.now(); log(`updates: notice check failed (try ${ctl.attempt})`); arm(); return; }
				const state = readNoticeState();
				const verdict = noticeVerdict(HEARTH_VERSION, result.entries, state.notified);
				saveNoticeState({checkedAt: Date.now(), notified: verdict.announce ? verdict.newest : state.notified});
				log(`updates: notice check, ${verdict.newest ? `newest ${verdict.newest}` : 'nothing newer'}${verdict.announce ? ', pop-up queued' : ''}`);
				if (verdict.announce) setNoticeVersion(verdict.newest);
			});
		};
		const back = () => { if (!document.hidden) arm(); };
		document.addEventListener('visibilitychange', back);
		document.addEventListener('webOSRelaunch', back);
		arm();
		return () => { disposed = true; window.clearTimeout(ctl.timer); ctl.timer = 0; document.removeEventListener('visibilitychange', back); document.removeEventListener('webOSRelaunch', back); };
	}, [config.updateNotify]);                                              // eslint-disable-line react-hooks/exhaustive-deps

	// Test 48 (Tests tab) pretends an older version and asks for the pop-up through this event; the pop-up is the real one.
	useEffect(() => {
		const on = (ev: Event) => { const v = (ev as CustomEvent).detail; if (typeof v === 'string' && /^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(v)) setNoticeVersion(v); };
		document.addEventListener('hearth-notice-test', on);
		return () => document.removeEventListener('hearth-notice-test', on);
	}, []);

	// The queued pop-up only shows on the home screen with nothing else open.
	useEffect(() => {
		if (!noticeVersion || screen !== 'home' || notice || menu || recents || asleep) return;
		setNotice({
			title: tt('updnote.title', {version: noticeVersion}),
			text: tt('updnote.text'),
			buttons: [
				{label: tt('updnote.open'), tone: 'black', run: () => { setNotice(null); setScreen('updates'); }},
				{label: tt('updnote.decline'), tone: 'black', run: () => setNotice(null)}
			]
		});
		setNoticeVersion('');
	}, [noticeVersion, screen, notice, menu, recents, asleep]);

	const pickerPreview = (wallpaperUrl: string, wallpaperCanvas?: HTMLCanvasElement | null, loading?: boolean) => (
		<HomePreview
			items={homeItems}
			favourites={config.favourites}
			appearance={appearance}
			timeFormat={timeFormat}
			weather={weatherLine}
			wallpaperUrl={wallpaperUrl || undefined}
			wallpaperCanvas={wallpaperCanvas || undefined}
			loading={loading}
			blank={!wallpaperUrl && !wallpaperCanvas}
		/>
	);
	const showOnlineBusy = onlineShow && onlineBusy;
	return (
		<>
			{photoShow && <PhotoShow fit={config.wallpaper.fit === 'fit'} opacity={config.wallpaperOpacity} intervalSec={config.wallpaper.intervalSec} inFront={config.wallpaperInFront} shuffle={config.wallpaper.shuffle} paused={asleep} online={onlineShow ? onlineSourceKey(config.onlineProvider, config.onlineCategory) : ''} onOnlineBusy={setOnlineBusy} />}
			<VideoWallpaper on={config.videoWall && !videoTrial} onSearch={setVideoSearch} path={config.videoWallPath} saverOn={config.screensaver} onProblem={(kind, detail, keep) => { setConfig((c) => { if (keep || !c.videoWall) return c; const next = {...c, videoWall: false}; saveConfig(next); return next; }); showToast(tt(kind === 'play' ? 'app.videoCannotPlay' : 'app.videoNotLoaded') + (detail ? ` (${detail})` : ''), 'error'); }} />
			{!photoShow && <Wallpaper config={config.wallpaper} inFront={config.wallpaperInFront && !(config.videoWall && config.videoWallPath)} opacity={config.wallpaperOpacity} onProblem={(text) => showToast(text, 'error')} />}
			{/* Home stays mounted under the other screens so it keeps its focus position. */}
			<Home homeAgain={homeAgain} homeStuck={homeStuck} numberKeys={config.numberKeys && !config.orderByRecent} items={homeItems} favourites={config.favourites} timeFormat={timeFormat} appearance={appearance} active={screen === 'home' && !menu && !recents && !notice && !showOnlineBusy && !videoSearch} paused={asleep} onActivate={onActivate} onLongPress={onLongPress} onDeadDown={config.hideSettings && !tileBack ? showTileAgain : undefined} onBack={openRecents} wake={homeResets} homeKey={config.homeFocus === 'last' && !bootFirst.current ? lastOpened.current : null} focus={focus} weather={weatherLine} moveMode={moveMode} tileKeys={keysRef.current} onMovePick={onMovePick} onMoveStep={onMoveStep} onMoveExit={onMoveExit} />
			{recents && screen === 'home' && <Recents icons={recentIcons} known={recentKnown} edits={config.appEdits} inputs={allInputs} sourceEdits={config.sourceEdits} width={config.recentsW} height={config.recentsH} onClose={closeRecents} onOpen={noteOpened} onToast={showToast} />}
			{/* Settings stays mounted under the picker so it keeps its tab. */}
			{(screen !== 'home') && <Settings tabs={tabs} active={screen === 'settings' && !notice && !menu && !videoSearch && !exporting && !locBusy && !saving && !restoring && !nextBusy && !themeBusy && !saverBusy && !showOnlineBusy} onToggle={onToggle} onRecent={onRecent} onOption={onOption} onRefresh={onRefresh} favourites={config.favourites} onFavourite={onFavourite} onUninstallPick={onUninstallPick} onEdit={(key) => { setEditKey(key); setScreen('source'); }} onLinks={(key) => { setLinkEdit(key); setScreen('links'); }} onAdjust={onAdjust} onTab={onTab} onCollapse={onCollapse} onClose={() => { onCollapse(); setScreen('home'); }} about={aboutText(versions, rootState(), lastFailure())} textSize={config.textSize || 'medium'} widgetPreview={appearance.clock.show ? () => <WidgetPreview now={previewNow} format={timeFormat} config={appearance.clock} weather={weatherLine} /> : undefined} homePreview={() => <HomePreview items={homeItems} favourites={config.favourites} appearance={appearance} timeFormat={timeFormat} weather={weatherLine} wallpaperUrl={videoStillUrl} blank={videoOn && !videoStillUrl} wallpaperRev={`${JSON.stringify(config.wallpaper)}|${config.background}|${config.wallpaperOpacity}|${config.fadeStrength}|${config.fadeHeight}`} />} />}
			{menu && <AppMenu title={menu.title} hideDetail={menu.app ? tt('app.youCanAddItBack') : menu.link ? tt('app.youCanAddItBack3') : tt('app.youCanAddItBack2')} showUninstall={!!menu.app} blockedReason={menuBlocked} isFavourite={config.favourites.indexOf(menu.key) !== -1} onFavourite={() => { onFavourite('', menu.key); setMenu(null); }} onReorder={config.orderByRecent || menu.key === MISC.lgHome || menu.key === MISC.settings || menu.key === MISC.system ? undefined : () => startMoveMode(menu.key)} onHide={() => hideTile(menu)} onUninstall={() => { if (menu.app) removeApp(menu.app); }} onDeleteLink={menu.link ? () => deleteLinkTile(menu.key) : undefined} startAtConfirm={!!menu.direct} settingsDetail={menu.direct ? undefined : hidePractice ? tt('appmenu.settingsPractice') : config.hideSettings && !tileBack ? tt('appmenu.settingsDetail') : undefined} onSettings={onMenuSettings} onClose={() => setMenu(null)} />}
			{screen === 'source' && (editedSource || editedApp) && (
				<SourceEditor
					base={editedSource ? {label: editedSource.label, icon: autoIcon(editedSource.icon)} : {label: editedApp!.title, icon: '', image: editedApp!.iconUrl}}
					kind={editedSource ? 'source' : 'app'}
					edit={config[storeKey][editedKey] || {}}
					onChange={changeEdit}
					onBrowse={() => { if (rootState() === 'no') showToast(tt('app.choosingAPictureNeeds'), 'error'); else setScreen('iconpicker'); }}
					canBrowse={rootState() !== 'no'}
					onClose={() => setScreen('settings')}
				/>
			)}
			{screen === 'iconpicker' && (editedSource || editedApp) && (
				<Picker
					forIcon
					onPhoneUpload={() => { setPhoneMode('icon'); setScreen('phoneupload'); }}          // p60c: one picture from the phone as the icon
					onChoose={(choice) => {
						if (choice.mode !== 'image') return;
						setScreen('source');
						iconFromFile(choice.path).then(
							(data) => changeEdit({iconData: data}),
							() => showToast(tt('app.couldnTUseThat') + whySuffix(), 'error')
						);
					}}
					onClose={() => setScreen('source')}
				/>
			)}
			{screen === 'picker' && (
				<Picker
					textSize={config.textSize || 'medium'}
					onChoose={onChooseWallpaper}
					onPhoneUpload={() => { setPhoneMode('wall'); setScreen('phoneupload'); }}
					onClose={() => setScreen('settings')}
					homePreview={pickerPreview}
				/>
			)}
			{screen === 'phoneupload' && (
				<PhoneUpload
					mode={phoneMode}
					onClose={() => setScreen(phoneMode === 'video' ? 'videopicker' : phoneMode === 'saver' ? 'saverpicker' : phoneMode === 'icon' ? 'iconpicker' : 'picker')}
					getLook={() => buildLook(homeItems, config.favourites, appearance, timeFormat, new Date())}
					onSetWallpaper={(path) => {
						if (phoneMode === 'icon') {          // p60c: the same steps as choosing a picture in the icon picker
							setScreen('source');
							iconFromFile(path).then((data) => changeEdit({iconData: data}), () => showToast(tt('app.couldnTUseThat') + whySuffix(), 'error'));
							return;
						}
						if (phoneMode === 'saver') onChooseSaver({mode: 'image', path});
						else onChooseWallpaper({mode: 'image', path}, true);
					}}
					onSetSlideshow={(path) => {
						if (phoneMode === 'saver') onChooseSaver({mode: 'folder', path});
						else onChooseWallpaper({mode: 'folder', path}, true);
					}}
					onSetVideo={(path, kind) => {          // p60c: the received file is set like a file chosen in the picker; a file that cannot play: VideoWallpaper shows the picture wallpaper again + error toast
						if (kind === 'saver') { updateConfig({...config, screensaverSource: path, screensaverRecursive: false}); showToast(tt('app.screenSaverVideoSet')); }
						else { updateConfig({...config, videoWall: true, videoWallPath: path}); showToast(tt('app.videoWallpaperChosen')); }
						setScreen('settings');
					}}
				/>
			)}
			{screen === 'essedit' && <EssentialsEdit chosen={essentialIds(config)} onChange={(list) => patchConfig({essentials: list})} onClose={() => setScreen('settings')} />}
			{screen === 'preload' && <Preload apps={apps} onClose={() => setScreen('settings')} onChanged={(n) => setConfig((c) => { if (c.preloadOff === n) return c; const next = {...c, preloadOff: n}; saveConfig(next); return next; })} onToast={showToast} />}
			{screen === 'links' && <LinkForm key={linkEdit} editId={linkEdit} links={config.links} onChange={(list) => patchConfig({links: list})} onToast={showToast} onClose={() => setScreen('settings')} renderPhone={(onPicture, onBack) => <PhoneUpload mode="icon" onClose={onBack} getLook={() => buildLook(homeItems, config.favourites, appearance, timeFormat, new Date())} onSetWallpaper={onPicture} />} />}
			{screen === 'updates' && <Updates debug={config.showDebug} paused={!!notice} notify={setNotice} closeNotice={() => setNotice(null)} onClose={() => setScreen('settings')} />}
			{screen === 'extrakeys' && <ExtraKeys targets={remapTargets} model={config.remoteModel} onModel={onRemoteModel} paused={!!notice} onLgHomeCheck={askLgHome} onClose={() => { setExtraRev((n) => n + 1); setScreen('settings'); }} onToast={showToast} />}
			{screen === 'themes' && <Picker forTheme onChoose={() => undefined} onClose={() => setScreen('settings')} onTheme={(path) => {
				setScreen('settings'); setThemeBusy(true);          // the picker closes at once; Settings takes no keys until the theme is in
				const failed = (reason: string) => setNotice({title: tt('app.themeNotLoaded'), text: tt('app.nothingWasChanged', {reason}), buttons: [{label: tt('app.ok4'), tone: 'light', run: () => setNotice(null)}], onBack: () => setNotice(null)});
				return loadThemeZip(path, apps.map((a) => a.id)).then((outcome: LoadOutcome) => {
					setThemeBusy(false);
					if (outcome.ok) afterTheme(outcome, tt('app.themeLoaded'));
					else failed(outcome.reason);
				}, (e: Error) => { setThemeBusy(false); failed(e && e.message ? e.message : 'error'); });
			}} />}
			{screen === 'languages' && <Picker forLanguage onChoose={() => undefined} onClose={() => setScreen('settings')} onLanguage={(path) => loadPackFile(path).then((outcome) => {
				if (outcome.ok) { setConfig((c) => { const next = {...c, language: PACK_ID}; saveConfig(next); return next; }); setScreen('settings'); showToast(tt('app.languageLoaded', {name: outcome.name, summary: outcome.summary})); }
				else setNotice({title: tt('app.languageNotLoaded'), text: tt('app.nothingWasChanged', {reason: outcome.reason}), buttons: [{label: tt('app.ok4'), tone: 'light', run: () => setNotice(null)}], onBack: () => setNotice(null)});
			})} />}
			{screen === 'poweron' && (
				<PowerOnPicker
					choices={powerOnChoices}
					chosen={systemInfo.powerOn ? systemInfo.powerOn.chosen : config.powerOnApp}
					network={powerOnNetwork}
					networkKeys={!(systemInfo.powerOn && systemInfo.powerOn.everyReason)}
					everyReason={!!(systemInfo.powerOn && systemInfo.powerOn.everyReason)}
					restartNeeded={needsRestart(systemInfo.powerOn)}
					untilRestart={systemInfo.powerOn ? powerOnName(systemInfo.powerOn.loaded, powerOnNames.loaded) : powerOnName('')}
					busy={powerOnBusy}
					onChoose={onPowerOnChoose}
					onNetwork={onPowerOnNetwork}
					onRestart={onPowerOnRestart}
					onClose={() => setScreen('settings')}
				/>
			)}
			{screen === 'homekey' && <HomeKey model={config.remoteModel} onModel={onRemoteModel} onClose={() => setScreen('settings')} onChanged={(code) => setSystemInfo((previous) => ({...previous, homeKey: code}))} onToast={showToast}  onAuto={onAutoMap} paused={!!notice} />}
			{screen === 'videopicker' && <Picker forVideo videoPreview={pickerPreview} onPhoneUpload={videoTrial ? undefined : () => { setPhoneMode('video'); setScreen('phoneupload'); }} onChoose={() => undefined} onClose={() => { setVideoTrial(false); setScreen('settings'); }} onVideo={(path) => { if (videoTrial) { setScreen('settings'); setProbe((p) => ({...p, [VIDEO_TRIALS_ID]: {state: 'running'}})); runVideoTrials(path).then((r) => { log(`probe ${VIDEO_TRIALS_ID}: ${r.ok ? 'ok' : 'failed'}: ${r.text}`); setProbe((p) => ({...p, [VIDEO_TRIALS_ID]: {state: 'done', result: r}})); setVideoTrial(false); }); return Promise.resolve(); } updateConfig({...config, videoWall: true, videoWallPath: path}); setScreen('settings'); showToast(tt('app.videoWallpaperChosen')); return Promise.resolve(); }} />}
			{screen === 'saverpicker' && <Picker forSaver onPhoneUpload={() => { setPhoneMode('saver'); setScreen('phoneupload'); }} onBuiltinVideo={onChooseSaverVideo} onChoose={onChooseSaver} onClose={() => setScreen('settings')} />}
			{WEATHER_ENABLED && screen === 'cities' && <CityPicker allowShell={isWebOS()} onChoose={onChooseCity} onClose={() => setScreen('settings')} />}
			{/* W2: last, so a pop-up is in front of every screen (all screens share one layer; the later one is on top) */}
			{notice && <Notice title={notice.title} text={notice.text} buttons={notice.buttons} onBack={notice.onBack} />}
			{(videoSearch || exporting || locBusy || saving || restoring || nextBusy || themeBusy || saverBusy || showOnlineBusy) && <div class="busyblock" />}
			{(videoSearch || exporting || locBusy || saving || restoring || nextBusy || themeBusy || saverBusy || showOnlineBusy) && <div class="busyspin"><div class="busyspin__ring" /><div class="busyspin__text">{videoSearch ? tt('app.videoFinding') : saverBusy ? saverBusy : showOnlineBusy ? tt('app.saverGettingPicture') : themeBusy ? tt('app.themeBusy') : restoring ? tt('sysrestore.busy') : nextBusy ? tt('online.nextBusy') : saving ? tt('online.saving') : locBusy ? tt('themeexport.readingDrives') : tt('app.exportBusy')}</div></div>}
			<Toast message={toast} />
		</>
	);
}
