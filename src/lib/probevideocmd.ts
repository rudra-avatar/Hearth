// Tests 88-93 (p8, 2.2.1): pure parts of the video wallpaper probe (commands, parsers, texts), so they can be tested on their own
// (scripts/test-probevideo.mjs). The probe asks: can a page of Hearth show a looping video on the TV's video plane behind a see-through
// page (1080p, 3840x2160, a user file), what does it cost (CPU of the whole TV before, during, after) and what happens when Hearth is
// left and comes back. READ/PLAY only: nothing is saved, nothing is changed. The CPU figure is a share of the TV's processor time
// (never memory).

export const VID_DIR = '/media/developer/hearth-videos';
/** Share of processor time that was busy over `seconds`, in tenths of a percent, printed as `cpu=<n>`. */
export function cpuCommand (seconds: number): string {
	const read = 'read -r _c u n s idl w q sq _ < /proc/stat';
	return `${read}; T1=$((u + n + s + idl + w + q + sq)); I1=$((idl + w)); sleep ${Math.max(1, Math.round(seconds))}; `
		+ `${read}; T2=$((u + n + s + idl + w + q + sq)); I2=$((idl + w)); `
		+ 'if [ "$T2" -gt "$T1" ]; then echo "cpu=$(( (1000 * ((T2 - T1) - (I2 - I1))) / (T2 - T1) ))"; else echo cpu=-; fi';
}

/** Percent with one decimal from the printed tenths; -1 when the TV gave none. */
export function parseCpu (out: string): number {
	const m = /cpu=(\d+)/.exec(out);
	return m ? parseInt(m[1], 10) / 10 : -1;
}

/** The first video file in the video folder (name only). */
export const FIRST_FILE_COMMAND = `ls -1 '${VID_DIR}' 2>/dev/null | grep -i -E '\\.(mp4|m4v|mov|webm)$' | head -n 1`;

/** A safe file name from the listing, or empty (no folders, quotes or odd characters). */
export function parseFirstFile (out: string): string {
	const name = out.replace(/\r/g, '').split('\n')[0].trim();
	return /^[A-Za-z0-9 _.()+,-]{1,100}$/.test(name) && !/^\.+$/.test(name) ? name : '';
}

export function fileUrl (name: string): string {
	return 'file://' + VID_DIR + '/' + encodeURIComponent(name);
}

/** What the page can tell about one run. -1 = not measured. */
export interface ClipReport {
	label: string;
	error: string;
	/** ms from setting the address to `loadeddata` / to `playing` */
	loadedMs: number;
	playingMs: number;
	width: number;
	height: number;
	/** seconds of video that ran during the 4 s window, and loops seen in it */
	ran: number;
	loops: number;
	frames: number;
	dropped: number;
	cpuBefore: number;
	cpuDuring: number;
	cpuAfter: number;
}

export function emptyReport (label: string): ClipReport {
	return {label, error: '', loadedMs: -1, playingMs: -1, width: 0, height: 0, ran: -1, loops: 0, frames: -1, dropped: -1, cpuBefore: -1, cpuDuring: -1, cpuAfter: -1};
}

export function mediaErrorText (code: number): string {
	return code === 1 ? 'aborted' : code === 2 ? 'network or file not readable' : code === 3 ? 'could not decode' : code === 4 ? 'file or format not supported' : 'error ' + code;
}

export function capsText (can: Record<string, string>, uhd: string, screen: string): string {
	return `H.264 1080p "${can.hd}", 4K "${can.uhd}", webm "${can.webm}"; TV says UHD = ${uhd}; screen ${screen}.`;
}

/** p43: the error code text plus the web view's own message (Chromium's `MediaError.message`, e.g. the pipeline status), when it gives one. */
export function mediaErrorDetail (code: number, message: string | undefined): string {
	const m = (message || '').replace(/\s+/g, ' ').trim().slice(0, 160);
	return m ? `${mediaErrorText(code)} [${m}]` : mediaErrorText(code);
}
