import {useCallback, useEffect, useRef, useState} from 'preact/hooks';
import {useKeys, clamp, type NavKey} from '../hooks/useKeys';
import {useOkPress} from '../hooks/useOkPress';

export interface NoticeButton {
	label: string;
	detail?: string;
	/** a filled button: red (a risky choice), white, or (p54l) black with a white highlight, or (p57e) 'black': black, a white outline when focused */
	tone?: 'danger' | 'light' | 'dark' | 'black';
	run: () => void;
}

interface Props {
	title: string;
	text: string;
	/** the first button is focused; Back presses the last one */
	buttons: NoticeButton[];
	/** Back does this instead of pressing the last button */
	onBack?: () => void;
	/** a picture above the text (a Home Assistant camera), loaded again every 2 seconds while the pop-up shows */
	image?: string;
}

/** A small pop-up with a message and buttons (a warning, or a yes/no question). */
export function Notice ({title, text, buttons, onBack, image}: Props) {
	const [index, setIndex] = useState(0);
	const [frame, setFrame] = useState(0);
	useEffect(() => {
		if (!image) return undefined;
		const timer = window.setInterval(() => setFrame((n) => n + 1), 2000);
		return () => window.clearInterval(timer);
	}, [image]);
	const mouseMoved = useRef(false);

	const handleKey = useCallback((key: NavKey): boolean => {
		mouseMoved.current = false;
		if (key === 'up' || key === 'left') setIndex((i) => clamp(i - 1, 0, buttons.length - 1));
		else if (key === 'down' || key === 'right') setIndex((i) => clamp(i + 1, 0, buttons.length - 1));
		else if (key === 'back') { if (onBack) onBack(); else buttons[buttons.length - 1].run(); }
		return true;
	}, [buttons, onBack]);

	useKeys(handleKey, true);
	useOkPress({onPress: () => { const b = buttons[index]; if (b) b.run(); }, onLongPress: () => undefined}, true);

	return (
		<div class="screen screen--dialog">
			<div class="dialog">
				{image && <img class="dialog__image" src={`${image}${image.indexOf('?') === -1 ? '?' : '&'}_=${frame}`} alt="" />}
				<h1 class="dialog__title">{title}</h1>
				<p class="dialog__text">{text}</p>
				{buttons.map((b, i) => (
					<div
						key={b.label}
						class={`picker__row${i === index ? ' picker__row--focused' : ''}${b.tone ? ` picker__row--${b.tone}` : ''}`}
						onMouseMove={() => { mouseMoved.current = true; setIndex(i); }}
						onMouseEnter={() => { if (mouseMoved.current) setIndex(i); }}
						onClick={() => { setIndex(i); b.run(); }}
					>
						<div class="picker__text">
							<div class="picker__label">{b.label}</div>
							{b.detail && <div class="picker__detail">{b.detail}</div>}
						</div>
					</div>
				))}
			</div>
		</div>
	);
}
