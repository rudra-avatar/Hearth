import type {ComponentChild} from 'preact';
import {useEffect, useRef, useState} from 'preact/hooks';
import {PickerIcon} from '../components/Glyph';
import {useKeys, clamp, type NavKey} from '../hooks/useKeys';
import {iconFromFile} from '../lib/customicon';
import {rootState} from '../lib/failure';
import {fetchLinkIcon} from '../lib/linkfetch';
import {DEFAULT_LINK_ICON, MAX_LINKS, hostTitle, newLinkId, normalizeUrl, putLink, removeLink, type LinkShortcut} from '../lib/links';
import {MAX_SOURCE_NAME} from '../lib/sourceicons';
import {Picker} from './Picker';
import {t as tt} from '../i18n';

// Web shortcuts (Settings > Apps & Sources > Web shortcuts, p3d): one form to add or change a shortcut; the list is that sub tab.
// Adding (user 2026-11-13): type the address; the moment it is confirmed the name and icon rows grey out while the TV looks up
// the website icon ONCE (the name is taken from the host name: https://www.uber.in -> uber); nothing found = the browser icon.
// The name can then be typed, and the icon replaced by a picture from a file (the same picker as for other tiles).
// A saved shortcut is never looked up again.

interface Props {
	links: LinkShortcut[];
	/** the shortcut to change; '' = a new one */
	editId: string;
	onChange: (list: LinkShortcut[]) => void;
	onToast: (text: string, kind?: 'info' | 'error') => void;
	onClose: () => void;
	/** p60d: the phone upload screen for ONE picture (the form keeps its draft while it is open); omitted = no phone row in the icon picker */
	renderPhone?: (onPicture: (path: string) => void, onClose: () => void) => ComponentChild;
}

interface Draft {
	/** '' while the shortcut is new */
	id: string;
	url: string;
	title: string;
	iconData: string;
}

type Field = 'url' | 'name';

export function LinkForm ({links, editId, onChange, onToast, onClose, renderPhone}: Props) {
	const first = editId ? links.filter((l) => l.id === editId)[0] : undefined;
	const [draft, setDraft] = useState<Draft>(first ? {id: first.id, url: first.url, title: first.title, iconData: first.iconData} : {id: '', url: '', title: '', iconData: ''});
	const [index, setIndex] = useState(0);
	const [typing, setTyping] = useState<Field | null>(null);
	const [busy, setBusy] = useState(false);
	const [picking, setPicking] = useState(false);
	const [phoning, setPhoning] = useState(false);          // p60d: the phone upload screen is open
	const [message, setMessage] = useState('');
	const own = useRef({title: !!first, icon: !!first});           // the user typed the name / chose the picture: never replaced by a suggestion
	const job = useRef(0);                                     // the running icon look-up; a new number cancels the old one
	const alive = useRef(true);
	const input = useRef<HTMLInputElement>(null);
	const rooted = rootState() !== 'no';
	useEffect(() => () => { alive.current = false; job.current++; }, []);
	useEffect(() => { if (typing && input.current) input.current.focus(); }, [typing]);

	const toList = () => { job.current++; setBusy(false); onClose(); };

	/** The address was confirmed: suggest the name and look up the icon (new shortcuts only). */
	const confirmUrl = (typed: string) => {
		const url = normalizeUrl(typed);
		if (!url) { setMessage(typed.trim() ? tt('links.badAddress') : ''); return; }
		setMessage('');
		const next: Draft = {...draft, url, title: !own.current.title ? hostTitle(url) : draft.title};
		setDraft(next);
		if (draft.id !== '' || own.current.icon) return;          // a saved shortcut or a chosen picture: no look-up
		const mine = ++job.current;
		setBusy(true);
		setIndex(2);
		fetchLinkIcon(url, () => job.current !== mine || !alive.current).then((data) => {
			if (!alive.current || job.current !== mine) return;
			setBusy(false);
			setDraft((d) => ({...d, iconData: data}));
		});
	};

	const save = () => {
		if (busy) return;
		if (!draft.url) { setMessage(tt('links.typeFirst')); setIndex(0); return; }
		if (draft.id === '' && links.length >= MAX_LINKS) { setMessage(tt('links.full')); return; }
		const link: LinkShortcut = {id: draft.id || newLinkId(links), url: draft.url, title: (draft.title.trim() || hostTitle(draft.url)).slice(0, MAX_SOURCE_NAME), iconData: draft.iconData};
		onChange(putLink(links, link));
		onToast(tt(draft.id === '' ? 'links.added' : 'links.saved'));
		toList();
	};
	const remove = () => {
		if (draft.id === '') return;
		onChange(removeLink(links, draft.id));
		onToast(tt('links.deleted'));
		toList();
	};
	const choosePicture = () => {
		if (busy) return;
		if (!rooted) { onToast(tt('links.noRoot'), 'error'); return; }
		setPicking(true);
	};

	// ---- rows ----
	type Row = {key: string; label: string; detail: string; image?: string; icon?: 'search' | 'info' | 'drive'; grey?: boolean; run: () => void};
	const iconDetail = busy ? tt('links.loading') : own.current.icon && draft.iconData ? tt('links.iconOwn') : draft.iconData ? tt('links.iconWeb') : rooted ? tt('links.iconDefault') : tt('links.iconDefaultNoRoot');
	const rows: Row[] = [
		{key: 'url', label: tt('links.address'), detail: draft.url || tt('links.empty'), icon: 'search', run: () => { if (!busy) setTyping('url'); }},
		{key: 'name', label: tt('links.name'), detail: draft.title || tt('links.empty'), icon: 'info', grey: busy, run: () => { if (!busy) setTyping('name'); }},
		{key: 'icon', label: tt('links.icon'), detail: iconDetail, image: draft.iconData || DEFAULT_LINK_ICON, grey: busy, run: choosePicture},
		{key: 'save', label: draft.id === '' ? tt('links.saveNew') : tt('links.save'), detail: '', icon: 'drive', grey: busy, run: save}
	];
	if (draft.id !== '') rows.push({key: 'delete', label: tt('links.delete'), detail: tt('links.deleteDetail'), icon: 'info', run: remove});
	rows.push({key: 'back', label: tt('links.back'), detail: '', icon: 'info', run: toList});
	const at = clamp(index, 0, rows.length - 1);

	const handleKey = (key: NavKey, event?: KeyboardEvent): boolean => {
		if (key === 'back') {
			if (busy) { job.current++; setBusy(false); }           // stop waiting: the browser icon stays
			else toList();
			return true;
		}
		if (key === 'enter' && event && event.repeat) return true;   // OK held down from the screen before: not a press
		if (key === 'up') setIndex(clamp(at - 1, 0, rows.length - 1));
		else if (key === 'down') setIndex(clamp(at + 1, 0, rows.length - 1));
		else if (key === 'enter') rows[at].run();
		return true;
	};
	useKeys(handleKey, !typing && !picking && !phoning);

	// the text field: Enter keeps the text, Back leaves it unchanged
	const onFieldKey = (e: KeyboardEvent) => {
		if (e.keyCode === 13) {
			e.preventDefault();
			const value = (e.target as HTMLInputElement).value;
			const field = typing;
			setTyping(null);
			if (field === 'url') confirmUrl(value);
			else if (field === 'name') {
				const name = value.trim().slice(0, MAX_SOURCE_NAME);
				own.current.title = name !== '';
				setDraft({...draft, title: name || hostTitle(draft.url)});
			}
		} else if (e.keyCode === 461 || e.keyCode === 27) { e.preventDefault(); setTyping(null); }
	};

	const applyIcon = (path: string) => iconFromFile(path).then(
		(data) => { if (alive.current) { own.current.icon = true; setDraft((d) => ({...d, iconData: data})); } },
		() => onToast(tt('links.pictureFailed'), 'error')
	);

	if (phoning && renderPhone) {          // p60d: the picture sent from the phone is used like one chosen in the picker; Back returns to the picker
		return <>{renderPhone((path) => { setPhoning(false); setPicking(false); applyIcon(path); }, () => setPhoning(false))}</>;
	}

	if (picking) {
		return (
			<Picker
				forIcon
				onPhoneUpload={renderPhone ? () => setPhoning(true) : undefined}
				onChoose={(choice) => {
					if (choice.mode !== 'image') return;
					setPicking(false);
					applyIcon(choice.path);
				}}
				onClose={() => setPicking(false)}
			/>
		);
	}

	const hint = busy ? tt('links.waitHint') : typing ? tt('links.typeHint') : tt('links.hint');
	return (
		<div class="screen screen--picker">
			<div class="settings">
				<h1 class="settings__title">{draft.id === '' ? tt('links.newTitle') : tt('links.editTitle')}</h1>
				<p class="settings__hint">{hint}</p>
				{message && <div class="picker__status picker__status--error">{message}</div>}
				<div class="picker">
					{rows.map((row, i) => (
						<div key={row.key} class={`picker__row${i === at ? ' picker__row--focused' : ''}${row.grey ? ' picker__row--disabled' : ''}`} onMouseEnter={() => { if (!typing) setIndex(i); }} onClick={() => { if (typing) return; setIndex(i); row.run(); }}>
							{row.image ? <img class="picker__icon" src={row.image} alt="" /> : <PickerIcon kind={row.icon || 'info'} />}
							<div class="picker__text">
								<div class="picker__label">{row.label}</div>
								{typing && ((typing === 'url' && row.key === 'url') || (typing === 'name' && row.key === 'name'))
									? <input ref={input} class="picker__input" type="text" defaultValue={typing === 'url' ? draft.url : draft.title} placeholder={typing === 'url' ? tt('links.exampleAddress') : hostTitle(draft.url)} maxLength={typing === 'url' ? 500 : MAX_SOURCE_NAME} onKeyDown={onFieldKey} />
									: row.detail && <div class="picker__detail">{row.detail}{i === at && !busy && (row.key === 'url' ? ' · ' + tt('links.addressHint') : row.key === 'name' ? ' · ' + tt('links.nameHint') : row.key === 'icon' ? ' · ' + tt('links.iconHint') : '')}</div>}
							</div>
						</div>
					))}
				</div>
			</div>
		</div>
	);
}
