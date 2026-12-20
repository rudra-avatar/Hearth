import {useEffect, useRef, useState} from 'preact/hooks';
import {PickerIcon} from '../components/Glyph';
import {useKeys, clamp, type NavKey} from '../hooks/useKeys';
import {cleanHaUrl, readHa, writeHa} from '../lib/ha';
import {haEntities} from '../lib/hanet';
import {t as tt} from '../i18n';

// Settings → Home Assistant → Home Assistant: the address and the access token, typed with the TV's on-screen keyboard (or a
// USB keyboard, which makes the long token easier). Connect checks both with HA and saves them only when HA accepted the
// token; the token is never shown again.
// shortcut: no phone entry for the token (the phone upload listener takes pictures only); add a text route there if typing proves too hard.

interface Props {
	/** saved, or forgotten: back to Settings with this message */
	onDone: (message: string) => void;
	/** Back: leave with nothing changed */
	onClose: () => void;
}

type Field = 'url' | 'token';

export function HaForm ({onDone, onClose}: Props) {
	const saved = readHa();
	const [fields, setFields] = useState<Record<Field, string>>({url: saved ? saved.url : '', token: ''});
	const [typing, setTyping] = useState<Field | null>(null);
	const [busy, setBusy] = useState(false);
	const [index, setIndex] = useState(0);
	const [message, setMessage] = useState('');
	const alive = useRef(true);
	const input = useRef<HTMLInputElement>(null);
	useEffect(() => () => { alive.current = false; }, []);
	useEffect(() => { if (typing && input.current) input.current.focus(); }, [typing]);

	const connect = () => {
		const url = cleanHaUrl(fields.url);
		const token = fields.token.trim() || (saved && url === saved.url ? saved.token : '');
		if (fields.url && !url) { setMessage(tt('ha.badAddress')); return; }
		if (!url || !token) { setMessage(tt('ha.needBoth')); return; }
		setBusy(true);
		setMessage('');
		haEntities(url, token).then((list) => {
			if (!alive.current) return;
			const keep = saved && saved.url === url;           // another HA: its entity ids mean nothing here
			writeHa({url, token, clock: keep && saved ? saved.clock : [], row: keep && saved ? saved.row : [], notify: keep && saved ? saved.notify : []});
			onDone(tt('ha.connected', {n: list.length}));
		}, (e: Error) => {
			if (!alive.current) return;
			setBusy(false);
			setMessage(e.message === 'auth' ? tt('ha.whyAuth') : tt('ha.whyNetwork', {url}));
		});
	};
	const forget = () => { writeHa(null); onDone(tt('ha.forgotten')); };

	const tokenDetail = fields.token ? '•'.repeat(Math.min(12, fields.token.length)) : saved ? tt('ha.tokenSaved') : tt('netfolder.empty');
	const rows: Array<{key: string; label: string; detail: string; field?: Field; run: () => void}> = [
		{key: 'url', field: 'url', label: tt('ha.address'), detail: fields.url || tt('netfolder.empty'), run: () => setTyping('url')},
		{key: 'token', field: 'token', label: tt('ha.token'), detail: tokenDetail, run: () => setTyping('token')},
		{key: 'connect', label: busy ? tt('ha.connecting') : tt('ha.connect'), detail: tt('ha.connectDetail'), run: () => { if (!busy) connect(); }}
	];
	if (saved) rows.push({key: 'forget', label: tt('ha.forget'), detail: tt('ha.forgetDetail'), run: () => { if (!busy) forget(); }});
	rows.push({key: 'back', label: tt('netfolder.back'), detail: '', run: onClose});
	const at = clamp(index, 0, rows.length - 1);

	const handleKey = (key: NavKey): boolean => {
		if (key === 'up') setIndex(clamp(at - 1, 0, rows.length - 1));
		else if (key === 'down') setIndex(clamp(at + 1, 0, rows.length - 1));
		else if (key === 'enter') rows[at].run();
		else if (key === 'back') { if (!busy) onClose(); }
		return true;
	};
	useKeys(handleKey, !typing);

	// the text field: Enter keeps the text, Back leaves it unchanged
	const onFieldKey = (e: KeyboardEvent) => {
		if (e.keyCode === 13) {
			e.preventDefault();
			const value = (e.target as HTMLInputElement).value.trim();
			if (typing) setFields((f) => ({...f, [typing]: value}));
			setTyping(null);
		} else if (e.keyCode === 461 || e.keyCode === 27) { e.preventDefault(); setTyping(null); }
	};

	return (
		<div class="screen screen--picker">
			<div class="settings">
				<h1 class="settings__title">{tt('app.homeAssistant')}</h1>
				<p class="settings__hint">{tt('netfolder.hint')}</p>
				<div class="picker__note">
					<div class="picker__note-para">
						<div class="picker__note-line">{tt('ha.about')}</div>
						<div class="picker__note-line">{tt('ha.privacy')}</div>
					</div>
				</div>
				{message && <div class="picker__status picker__status--error">{message}</div>}
				<div class="picker">
					{rows.map((row, i) => (
						<div key={row.key} class={`picker__row${i === at ? ' picker__row--focused' : ''}`} onMouseEnter={() => setIndex(i)} onClick={() => { setIndex(i); row.run(); }}>
							<PickerIcon kind={row.field ? 'search' : row.key === 'connect' ? 'power' : 'info'} />
							<div class="picker__text">
								<div class="picker__label">{row.label}</div>
								{typing && row.field === typing
									? <input ref={input} class="picker__input" type={typing === 'token' ? 'password' : 'text'} defaultValue={typing === 'token' ? '' : fields.url}
										placeholder={typing === 'url' ? tt('ha.exampleAddress') : ''} maxLength={typing === 'token' ? 600 : 200} onKeyDown={onFieldKey} />
									: row.detail && <div class="picker__detail">{row.detail}</div>}
							</div>
						</div>
					))}
				</div>
			</div>
		</div>
	);
}
