/** p1: how long Hearth must have been away (hidden) before the wallpaper slideshow shows a new picture, in ms.
 *  The saved interval is the answer; the old Each visit (0) counts as 1 minute. */
export function awayChangeMs (intervalSec: number): number {
	return (intervalSec > 0 ? intervalSec : 60) * 1000;
}
