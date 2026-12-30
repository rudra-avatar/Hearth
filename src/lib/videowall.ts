// p15 (2.2.1): video wallpaper on Home (opt-in, rooted TV: the file sits on the TV). Pure helpers; the player is components/VideoWallpaper.tsx.
// TV facts (tests 87-93, user 2026-11-13): 1080p and 4K files play behind a see-through page; the TV pauses the video while Hearth is hidden and
// it moves again 0.4-0.6 s after the return (a very short hide can leave it still: the player nudges it with play()).

export const VIDEO_DIR = '/media/developer/hearth-videos';
export const MAKE_VIDEO_FOLDER = `mkdir -p '${VIDEO_DIR}' 2>/dev/null; echo made`;
export const VIDEO_FILE = /\.(mp4|m4v|mov|webm|mkv)$/i;
/** Wait after start-up before the video element is made, so the first frames of Home are not slowed (nothing runs at start-up). */
export const VIDEO_START_MS = 1500;
/** P2a: if the video does not reach `playing` within this time while Hearth is in front, fall back to the picture wallpaper. */
export const VIDEO_START_TIMEOUT_MS = 15000;
/** Wait after Hearth is visible again before a still video gets play(). */
export const VIDEO_RESUME_MS = 500;      // p54i: was 900 (user: resume too slow); the TV moves the video 0.4-0.6 s after the return
/** p54a: after the return the video must have moved within this time, else the element is made again (the TV drops the pipeline while the saver runs) */
export const VIDEO_MOVING_CHECK_MS = 1500;
/** p54a: away longer than this (the saver, another app): make the element again without waiting to see whether it moves */
export const VIDEO_REBUILD_AFTER_MS = 30000;

/** file:// address of a video on the TV (every path piece encoded). */
export function videoFileUrl (path: string): string {
	return 'file://' + path.split('/').map(encodeURIComponent).join('/');
}

/** True when the saved choice is a file name this player can open. */
/** p41/p41b (user: not theme dependent): with a video wallpaper on and a playable file, whatever the theme, the picture / bundled photo / early saved picture /
 *  theme gradient is not painted: the screen is pure black from the first frame (cold boot) until the video plays (class `videoblack` on <html>, global.css).
 *  p41 had it for the theme OLED black only (`videoBlackOn(theme, videoWall, path)`). */
export function videoBlackOn (videoWall: boolean, path: string): boolean {
	return videoWall && isVideoPath(path);
}

export function applyVideoBlack (on: boolean): void {
	const cl = document.documentElement.classList;
	if (on) cl.add('videoblack'); else cl.remove('videoblack');
}

/** p42b: with the video wallpaper AND the custom screen saver on, the video is paused after this long without a key or pointer move while Hearth is in front,
 *  so the TV's own idle timer can start the saver (a playing video may count as activity: UNVERIFIED on a TV; the TV's idle time is not read, so this
 *  delay is a guess: 180 s by the user, 2026-11-17, p42c; tests 115-117 look for the TV time). Any key or pointer move plays it again. */
export const VIDEO_IDLE_PAUSE_MS = 180000;
/** p47: after the video was paused for the saver, the saver is started by hand this long after (the TV's own idle timer did not start it: user 2026-12-01) */
export const VIDEO_SAVER_AFTER_PAUSE_MS = 1500;

/** G1: window events between *Show it now* (app.tsx) and the player: a playing video keeps the TV from starting the saver. */
export const SAVER_SHOW_EVENT = 'hearth:saver-show';
/** G4: sent just before Hearth opens another app or input, while the page can still paint: the still goes over the video. */
export const LEAVING_EVENT = 'hearth:leaving';
export const LEAVE_BACK_MS = 5000;          // still in front after this (launch refused or an overlay): play again
export const LAUNCH_FAILED_EVENT = 'hearth:launch-failed';
export const LEAVE_KEY_GRACE_MS = 500;      // the press that started the launch must not count
export const SAVER_SHOW_FAILED_EVENT = 'hearth:saver-show-failed';
/** G1: pointer movement is ignored this long after that pause (the Magic Remote moves while OK is pressed) */
export const SAVER_SHOW_HOLD_MS = 15000;

export function isVideoPath (path: string): boolean {
	return path.charAt(0) === '/' && VIDEO_FILE.test(path);
}
