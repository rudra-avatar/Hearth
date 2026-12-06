import {useEffect, useRef, useState} from 'preact/hooks';
import {Clock} from './Clock';
import type {TimeFormat} from '../lib/clock';
import type {ClockConfig} from '../lib/storage';
import type {WeatherView} from '../lib/weather';

const STRIP_W = 1000;      // the widget is drawn at full size in a strip this wide, then scaled to the free space
const STRIP_H = 400;
const SIZE = 190;          // the widget size shown here is fixed (the Widget size setting is not followed), so the preview is always as large as it can be

/** Settings -> Widget (p39: now inside the help box, under the help text; before p39 it floated in the free space right of the option list,
 *  left/width measured from the list, 20 px gap, 3.125% edge, `top: 50%`, `.widget-preview`).
 *  A miniature of the home screen's widget, drawn from the live settings (P76): only the widget (no screen, no frame), the real Clock
 *  drawn at full size in a 1000x400 strip and scaled to the width of its box. The size and position settings are not shown: the widget sits
 *  left, centre or right of the strip, following the alignment. */
export function WidgetPreview ({now, format, config, weather}: {now: Date; format: TimeFormat; config: ClockConfig; weather: WeatherView | null}) {
	const box = useRef<HTMLDivElement>(null);
	const [scale, setScale] = useState(0);
	useEffect(() => {
		const measure = () => { const w = box.current ? box.current.offsetWidth : 0; if (w > 0) setScale((was) => (was === w / STRIP_W ? was : w / STRIP_W)); };
		measure();
		const timer = window.setTimeout(measure, 150);      // the help panel may still be laying out when it opens
		window.addEventListener('resize', measure);
		return () => { window.clearTimeout(timer); window.removeEventListener('resize', measure); };
	}, []);
	const shown = {...config, size: SIZE, top: 0, left: config.align === 'left' ? 0 : config.align === 'right' ? 100 : 50};
	const t = `scale(${scale.toFixed(4)})`;
	return (
		<div class="widget-preview" ref={box} aria-hidden="true">
			{scale > 0 && (
				<div class="widget-preview__strip" style={{width: `${STRIP_W}px`, height: `${STRIP_H}px`, transform: t, WebkitTransform: t}}>
					<Clock now={now} format={format} config={shown} weather={weather} />
				</div>
			)}
		</div>
	);
}
