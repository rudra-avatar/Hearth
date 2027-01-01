// App-wide constants that are not visual tokens (see theme/tokens.ts for those).

export const APP_ID = 'tld.my.customlauncher';

/** webOS app IDs the launcher itself needs. */
export const SYSTEM_APP = {
	lgHome: 'com.webos.app.home',
	/** the TV's own Settings app (LG Home's gear opens it); the first that exists on the TV is used */
	systemSettings: ['com.palm.app.settings', 'com.webos.app.settings'],
	liveTv: 'com.webos.app.livetv',
	homebrewChannel: 'org.webosbrew.hbchannel'
} as const;

/** Luna service URIs. A sideloaded web app on webOS 6 may only call methods in the
 *  TV's "public" LS2 group; everything here except homebrewExec is in that group. */
export const LUNA = {
	launch: 'luna://com.webos.applicationManager/launch',
	appLoadStatus: 'luna://com.webos.applicationManager/getAppLoadStatus',
	inputStatus: 'luna://com.webos.service.eim/getAllInputStatus',
	preferences: 'luna://com.webos.service.systemservice/getPreferences',
	/** Homebrew Channel's root shell; only used when the user opts in (see lib/apps.ts) */
	homebrewExec: 'luna://org.webosbrew.hbchannel.service/exec'
} as const;

/** Remote-control key codes as delivered to a webOS web app. */
export const KEY = {
	left: 37, up: 38, right: 39, down: 40,
	enter: 13,
	back: 461,          // webOS "BACK" (needs disableBackHistoryAPI in appinfo.json)
	escape: 27          // handy when developing in a desktop browser
} as const;

/** F1 (user 2026-12-29): the longest a spinner blocks input. Then it closes with a message; the work itself is not cancelled and its
 *  late result still applies, so the settings keep matching the TV. */
export const SPINNER_LIMIT_MS = {
	onlineShow: 10000, drives: 10000, nextPicture: 15000, savePicture: 20000, saverShow: 20000,
	saverOnline: 30000, theme: 30000, themeExport: 60000, restore: 60000,
	videoSearch: 90000
};

export const TIMING = {
	lunaTimeoutMs: 4000,
	toastMs: 2200,
	/** G2: an error stays long enough to read: 3 s + 60 ms a character, within these */
	toastErrorMinMs: 6000,
	toastErrorMaxMs: 12000,
	clockTickMs: 1000,
	longPressMs: 400,       // OK held this long opens the tile's menu
	pointerHoldMs: 600,     // 2.3.2 p5b: the pointer held this long on a home tile (longer than the key: a click must never turn into a hold)
	/** Everything that is not needed to show the home screen (re-reading the app list, the helper check,
	 *  closing LG Home) waits this long after the launcher appears, so the screen comes up first. */
	backgroundWorkMs: 5000
} as const;

/** localStorage key for the user's selections. Bump the suffix on breaking changes. */
export const STORAGE_KEY = 'customlauncher-config-v1';

/** Wallpaper / slideshow settings. */
export const WALLPAPER = {
	fadeMs: 1400,                 // cross-fade between pictures (keep in sync with global.css)
	maxPixels: 25000000,          // pictures larger than this are skipped (too heavy for the TV)
	probeTimeoutMs: 15000,
	maxBytes: 8 * 1024 * 1024,    // pictures bigger than this file size are skipped
	chunkBytes: 98304,            // read per shell call: ~128 KB of base64, safely under the service's output limit; a multiple of 3 so every chunk's base64 stands alone
	parallelChunks: 6,
	intervals: [30, 60, 300, 900, 1800, 3600]   // seconds, the choices in Settings (p4a added 30): a new picture after Hearth was away this long, and after each restart. A saved 0 (the old Each visit) counts as 60; a saved 10/20/30 stays valid and works the same way (away that long)
} as const;

