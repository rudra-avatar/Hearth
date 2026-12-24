/** p1: how long Hearth must have been away (hidden) before the wallpaper slideshow shows a new picture, in ms.
 *  The saved interval is the answer; the old Each visit (0) counts as 1 minute. */
/** w1: with *change while Hearth is open* on, how long until the next change: the interval counted from the last picture shown (at least 1 s). */
export function frontDelayMs (intervalSec: number, shownAt: number, now: number): number {
	const need = awayChangeMs(intervalSec);
	return Math.min(need, Math.max(1000, shownAt + need - now));
}

export function awayChangeMs (intervalSec: number): number {
	return (intervalSec > 0 ? intervalSec : 60) * 1000;
}
