import {Component} from 'preact';
import {useLayoutEffect, useRef} from 'preact/hooks';
import {dateFontPx, formatDate, timeParts, weatherFontPx, type TimeFormat} from '../lib/clock';
import type {ClockConfig} from '../lib/storage';
import {colorInfo, inkIsDark, validInk} from '../lib/clockcolor';
import {CLOCK_FONT_IDS, fontFamily, nearestWeight} from '../lib/clockfont';
import type {WeatherView} from '../lib/weather';
import {RangeGlyph, WeatherGlyph} from './Glyph';
import {varScope} from '../lib/cssvars';
import {useClock} from '../hooks/useClock';

/** The clock: the time (with a small AM/PM beside it in 12-hour mode) and the date.
 *  Size, thickness, colour, position and what is shown all come from the settings. */
export function Clock ({now, format, config, weather}: {now: Date; format: TimeFormat; config: ClockConfig; weather?: WeatherView | null}) {
	const {time, period} = timeParts(now, format);
	const ref = useRef<HTMLDivElement>(null);
	const dateText = config.showDate ? formatDate(now, config.dateFormat) : '';
	const weatherKey = weather ? `${weather.city || ''}|${weather.main}|${weather.high || ''}|${weather.low || ''}` : '';
	// p9 whole-pixel text: the position is a whole pixel (from the parent's size) and the centring is a whole-pixel margin, not translateX(-50%), which can land the text on a half pixel
	useLayoutEffect(() => {
		const measure = () => {
		const el = ref.current, par = el && el.parentElement;
		if (!el || !par) return;
		const w = el.offsetWidth;
		const set = (k: 'left' | 'top' | 'marginLeft', v: string) => { if (el.style[k] !== v) el.style[k] = v; };
		set('left', `${Math.round(par.clientWidth * config.left / 100)}px`);
		set('top', `${Math.round(par.clientHeight * config.top / 100)}px`);
		set('marginLeft', config.align === 'left' ? '0px' : `${-(config.align === 'right' ? w : Math.round(w / 2))}px`);
		};
		measure();
		// F2: the width is wrong while the clock font is still loading: measure once more when it has arrived
		const fonts = (document as unknown as {fonts?: {status: string; ready: Promise<unknown>}}).fonts;
		let live = true;
		if (fonts && fonts.status === 'loading') fonts.ready.then(() => { if (live) measure(); });
		return () => { live = false; };
	}, [time, period, dateText, weatherKey, config.left, config.top, config.align, config.size, config.font, config.weight, config.showPeriod, config.dateFont, config.dateSize, config.dateWeight, config.weatherFont, config.weatherSize, config.weatherWeight]);
	const size = config.size;
	const info = colorInfo(config.color);
	const ink = validInk(config.ink);          // P100: a theme's own ink wins over the colour choice
	const vars: Record<string, string | undefined> = {};
	const style: Record<string, string> = {fontFamily: fontFamily(config.font)};
	if (ink) style.color = ink;
	else if (info.color) style.color = info.color;          // 'Follow theme': no colour set, the text keeps the theme's own
	if (config.shadow) {
		// strength 50% = the standard slight shadow (40% black, 8 px blur); the blur grows a little with the strength
		const a = (config.shadowStrength * 0.008).toFixed(2);
		const blur = Math.round(4 + config.shadowStrength * 0.08);
		vars['--clock-shadow'] = `0 2px ${blur}px rgba(0, 0, 0, ${a})`;
		vars['--clock-drop'] = `drop-shadow(0 2px ${blur}px rgba(0, 0, 0, ${a}))`;
	}
	const dark = ink ? inkIsDark(ink) : info.dark;
	// R1: a soft gradient behind the widget (black behind light text, white behind dark text); static, no blur
	const scrimTone = dark ? '255, 255, 255' : '0, 0, 0';
	const scrimA = config.scrim / 200;          // F1: 100 % = 0.5 opacity (the earlier maximum was 60 % opacity at the old 60; now 100 = old 50)
	const scrimBg = config.scrim > 0 ? `radial-gradient(ellipse at center, rgba(${scrimTone}, ${scrimA.toFixed(3)}) 0%, rgba(${scrimTone}, ${(scrimA * 0.6).toFixed(3)}) 35%, rgba(${scrimTone}, 0) 70%)` : '';
	// p54p: the date and weather lines have their own font, size and thickness; 'same' / 0 = the clock's font and the size that follows the clock (today's look)
	const sideStyle = (font: string, px: number, autoPx: number, weight: number, top: number): Record<string, string> => {
		const own = font !== 'same' && CLOCK_FONT_IDS.indexOf(font) !== -1;
		const st: Record<string, string> = {fontSize: `${px > 0 ? px : autoPx}px`, marginTop: `${top}px`, fontWeight: String(nearestWeight(own ? font : config.font, weight === 0 ? config.weight : weight))};
		if (own) st.fontFamily = fontFamily(font);
		return st;
	};
	const scope = varScope('clock', vars);
	for (const k in scope.obj) style[k] = scope.obj[k];
	if (config.opacity < 100) style.opacity = String(config.opacity / 100);
	const classes = [scope.cls, 'clock', dark && 'clock--dark', !config.shadow && 'clock--noshadow', config.align === 'left' && 'clock--left', config.align === 'right' && 'clock--right'].filter(Boolean).join(' ');
	return (
		<div ref={ref} class={classes} style={style}>
			{scrimBg && <div class="clock__scrim" style={{background: scrimBg}} />}
			<div class="clock__time" style={{fontSize: `${size}px`, fontWeight: nearestWeight(config.font, config.weight), letterSpacing: `${(size * 0.045).toFixed(1)}px`}}>
				{time}
				{period && config.showPeriod && (
					<span class="clock__period" style={{fontSize: `${Math.round(size * 0.27)}px`, marginLeft: `${Math.round(size * 0.12)}px`}}>{period}</span>
				)}
			</div>
			{config.showDate && (
				<div class="clock__date" style={sideStyle(config.dateFont, config.dateSize, dateFontPx(size), config.dateWeight, Math.round(size * 0.16))}>{dateText}</div>
			)}
			{weather && (
				<div class="clock__weather" style={sideStyle(config.weatherFont, config.weatherSize, weatherFontPx(size), config.weatherWeight, Math.round(size * 0.1))}>
					<WeatherGlyph icon={weather.icon} />
					<span>{weather.city ? weather.city + '  ·  ' : ''}{weather.main}{weather.high ? '  ·  ' : ''}</span>
					{weather.high && <RangeGlyph kind="high" />}
					{weather.high && <span>{weather.high}</span>}
					{weather.low && <RangeGlyph kind="low" />}
					{weather.low && <span>{weather.low}</span>}
				</div>
			)}
		</div>
	);
}

interface HomeClockProps {
	paused?: boolean;
	format: TimeFormat;
	config: ClockConfig;
	weather?: WeatherView | null;
}

function LiveClock ({paused, format, config, weather}: HomeClockProps) {
	const now = useClock(paused);
	return <Clock now={now} format={format} config={config} weather={weather} />;
}

/** Isolates the clock timer from Home so minute ticks never redraw the rows and arrow keys never redraw or measure the clock. */
export class HomeClock extends Component<HomeClockProps> {
	shouldComponentUpdate (next: HomeClockProps): boolean {
		return this.props.paused !== next.paused || this.props.format !== next.format || this.props.config !== next.config || this.props.weather !== next.weather;
	}
	render () {
		const {paused, format, config, weather} = this.props;
		return <LiveClock paused={paused} format={format} config={config} weather={weather} />;
	}
}
