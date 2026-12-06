// p23b/p23c/p26b: which Settings rows show the home preview under the help text (row ids).
// Wallpaper tab: the picture, its size, opacity and bottom fade (interval and shuffle change nothing you can see here).
// Look: icon size, spacing, shape, style, tile, colour, opacity, margins, rows, the extra tiles, the app names, the theme.
// Widget look group (p28a, user): every row in the group shows the 16:9 preview EXCEPT Widget font and Widget thickness (clockFont, clockWeight),
// which keep the bigger widget-only strip of the Widget tab (old value p26b: clockWeight was in the list).
const IDS = ['iconScale', 'iconGap', 'tileShape', 'iconStyle', 'iconLight', 'iconColor', 'iconOpacity', 'rows', 'sideMargin', 'bottomMargin', 'favSideMargin', 'favBottomMargin', 'favAlign', 'homeAlign',
	'inputStatus', 'showLgHome', 'showSystem', 'hideSettings', 'theme', 'showLabels', 'labelColor', 'labelFont', 'labelSize', 'labelWeight',
	'wallpaper', 'wallpaperFit', 'wallpaperOpacity', 'fadeStrength',
	'clockSize', 'clockTop', 'clockLeft', 'clockAlign', 'clockColor', 'clockShadow', 'clockScrim', 'clockOpacity'];

export function homePreviewFor (id: string): boolean {
	return IDS.indexOf(id) !== -1;
}

/** p28a: the Widget look rows that show the full 16:9 preview (the widget-only strip of the Widget tab hides while one is highlighted).
 *  Widget font and Widget thickness are not in this list: they show the bigger widget-only strip. */
export function widgetFullRow (id: string): boolean {
	return ['clockSize', 'clockTop', 'clockLeft', 'clockAlign', 'clockColor', 'clockShadow', 'clockScrim', 'clockOpacity'].indexOf(id) !== -1;
}
