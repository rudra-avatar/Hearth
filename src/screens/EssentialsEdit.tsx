import {useLayoutEffect, useRef, useState} from 'preact/hooks';
import {PickerIcon} from '../components/Glyph';
import {useKeys, clamp, type NavKey} from '../hooks/useKeys';
import {ROOT_OPTIONS, essentialChoices, findPref, prefGroup, prefTab, type PrefTab} from '../lib/prefs';
import {rootState} from '../lib/failure';
import {t as tt, td} from '../i18n';

// S3 + p56d: "Edit Essentials" as a tab and group tree like Settings. The Essentials tab lists the chosen rows in their order
// (OK removes, ← → moves); every other tab lists its rows, grouped as in Settings (a group header opens or closes, one at a time).
// A newly chosen row goes to the end of the chosen list. Every change is saved at once (`onChange`; null = back to the default list).
// The screen is tinted and framed (`screen--essedit`) so it is clear that this is the edit mode; chosen rows are drawn in rose.

interface Props {
	/** the chosen row ids, in order (already cleaned: `essentialIds`) */
	chosen: string[];
	onChange: (list: string[] | null) => void;
	onClose: () => void;
}

/** p20 (user): the list uses the room down to the bottom edge. Same measure as the file picker: a row is 96 px with its gap. */
const MAX_ROWS = 11;
const MIN_ROWS = 3;
const ROW_PX = 96;
const RESET_KEY = '@reset';

const TABS: PrefTab[] = ['essentials', 'look', 'clock', 'wallpaper', 'saver', 'system'];
const TAB_TEXT: Record<PrefTab, string> = {
	essentials: 'app.essentials', look: 'app.look', clock: 'app.widget', wallpaper: 'app.wallpaper', saver: 'app.screenSaver', ha: 'app.homeAssistant', system: 'app.system'
};

interface Item {key: string; kind: 'header' | 'row' | 'reset'; id: string; grouped?: boolean; open?: boolean; count?: number}

export function EssentialsEdit ({chosen, onChange, onClose}: Props) {
	const [tabIndex, setTabIndex] = useState(0);
	const [zone, setZone] = useState<'tabs' | 'list'>(chosen.length ? 'list' : 'tabs');
	const [openGroup, setOpenGroup] = useState('');
	const [focusKey, setFocusKey] = useState(chosen.length ? 'r:' + chosen[0] : RESET_KEY);
	const areaRef = useRef<HTMLDivElement>(null);
	const [fit, setFit] = useState(7);

	const noRoot = rootState() === 'no';
	const tab = TABS[tabIndex];
	const offered = (id: string): boolean => !(noRoot && ROOT_OPTIONS.indexOf(id) !== -1);

	/** the list of the shown tab: Essentials = the chosen rows and the reset row; other tabs = their rows with group headers */
	const buildItems = (list: string[], group: string): Item[] => {
		if (tab === 'essentials') {
			const rows: Item[] = list.map((id): Item => ({key: 'r:' + id, kind: 'row', id}));
			return rows.concat([{key: RESET_KEY, kind: 'reset', id: RESET_KEY}]);
		}
		const ids = essentialChoices().filter((id) => prefTab(id) === tab && offered(id));
		const out: Item[] = [];
		let seen = '';
		ids.forEach((id) => {
			const g = prefGroup(id);
			if (!g) { out.push({key: 'r:' + id, kind: 'row', id}); return; }
			if (g !== seen) {
				seen = g;
				const count = ids.filter((x) => prefGroup(x) === g && list.indexOf(x) !== -1).length;
				out.push({key: 'g:' + g, kind: 'header', id: g, open: g === group, count});
			}
			if (g === group) out.push({key: 'r:' + id, kind: 'row', id, grouped: true});
		});
		return out;
	};
	const items = buildItems(chosen, openGroup);
	const found = items.findIndex((it) => it.key === focusKey);
	const at = found === -1 ? 0 : found;

	const countIn = (tabId: PrefTab): number => chosen.filter((id) => prefTab(id) === tabId).length;
	const labelOf = (it: Item): string => {
		if (it.kind === 'reset') return tt('ess.reset');
		if (it.kind === 'header') return td(`group.${it.id}`);
		const p = findPref(it.id);
		return p ? p.label : it.id;
	};
	const detailOf = (it: Item): string => {
		if (it.kind === 'reset') return tt('ess.resetDetail');
		if (it.kind === 'header') return '';
		const p = findPref(it.id);
		if (tab !== 'essentials') return p ? p.description : '';
		const g = prefGroup(it.id);
		const tb = prefTab(it.id);
		return (tb ? td(TAB_TEXT[tb]) : '') + (g ? ' · ' + td(`group.${g}`) : '');
	};

	function switchTab (i: number): void {
		setTabIndex(i);
		setOpenGroup('');
		setFocusKey('');
	}

	function choose (it: Item): void {
		if (it.kind === 'reset') { onChange(null); setFocusKey(RESET_KEY); return; }
		if (it.kind === 'header') {
			setOpenGroup(it.open ? '' : it.id);
			return;
		}
		const i = chosen.indexOf(it.id);
		if (i === -1) { onChange(chosen.concat([it.id])); if (tab === 'essentials') setFocusKey('r:' + it.id); return; }          // added: goes to the end of the chosen rows
		const next = chosen.slice(0, i).concat(chosen.slice(i + 1));
		onChange(next);
		if (tab === 'essentials') {            // removed: the focus stays at the same place in the list
			const after = buildItems(next, openGroup);
			setFocusKey(after[Math.min(at, after.length - 1)].key);
		}
	}

	const handleKey = (key: NavKey): boolean => {
		if (zone === 'tabs') {
			if (key === 'left') switchTab(clamp(tabIndex - 1, 0, TABS.length - 1));
			else if (key === 'right') switchTab(clamp(tabIndex + 1, 0, TABS.length - 1));
			else if ((key === 'down' || key === 'enter') && items.length) { setZone('list'); setFocusKey(items[0].key); }
			else if (key === 'back') onClose();
			return true;
		}
		const it = items[at];
		if (key === 'up') { if (at === 0) setZone('tabs'); else setFocusKey(items[at - 1].key); }
		else if (key === 'down') setFocusKey(items[clamp(at + 1, 0, items.length - 1)].key);
		else if (key === 'enter') { if (it) choose(it); }
		else if ((key === 'left' || key === 'right') && tab === 'essentials' && it && it.kind === 'row') {
			const i = chosen.indexOf(it.id);
			const j = i + (key === 'left' ? -1 : 1);
			if (i !== -1 && j >= 0 && j < chosen.length) {
				const next = chosen.slice();
				next[i] = chosen[j];
				next[j] = chosen[i];
				onChange(next);
			}
		} else if (key === 'back') {
			if (openGroup) { setFocusKey('g:' + openGroup); setOpenGroup(''); }            // Back closes the open group first
			else onClose();
		}
		return true;
	};
	useKeys(handleKey, true);

	useLayoutEffect(() => {
		const el = areaRef.current;
		const box = el ? el.parentElement : null;
		if (!el || !box) return;
		const n = Math.max(MIN_ROWS, Math.min(MAX_ROWS, Math.floor((box.clientHeight - el.offsetTop) / ROW_PX)));
		if (n !== fit) setFit(n);
	}, [fit]);

	const start = clamp(at - Math.floor(fit / 2), 0, Math.max(0, items.length - fit));
	const visible = items.slice(start, start + fit);

	return (
		<div class="screen screen--picker screen--essedit">
			<div class="essedit__banner"><span>{tt('ess.banner')}</span><span class="essedit__note">{tt('ess.bannerNote')}</span></div>
			<div class="settings essedit__body">
				<h1 class="settings__title">{tt('ess.title')}</h1>
				<p class="settings__hint">{tab === 'essentials' ? tt('ess.hint') : tt('ess.hintOther')}</p>
				<div class="settings__tabs essedit__tabs">
					{TABS.map((id, i) => {
						const n = id === 'essentials' ? 0 : countIn(id);
						return (
							<div
								key={id}
								class={['tab', i === tabIndex && 'tab--active', zone === 'tabs' && i === tabIndex && 'tab--focused'].filter(Boolean).join(' ')}
								onMouseEnter={() => { if (zone !== 'tabs' || i !== tabIndex) { setZone('tabs'); if (i !== tabIndex) switchTab(i); } }}
								onClick={() => { setZone('tabs'); if (i !== tabIndex) switchTab(i); }}
							>
								{td(TAB_TEXT[id])}{n > 0 && <span class="essedit__badge">{n}</span>}
							</div>
						);
					})}
				</div>
				<div class="picker" ref={areaRef}>
					{visible.map((it) => {
						const isChosen = it.kind === 'row' && chosen.indexOf(it.id) !== -1;
						const focused = zone === 'list' && it.key === items[at].key;
						const pos = tab === 'essentials' && it.kind === 'row' ? chosen.indexOf(it.id) + 1 : 0;
						const cls = ['picker__row', focused && 'picker__row--focused', isChosen && 'picker__row--chosen', it.kind === 'header' && 'essedit__header', it.kind === 'header' && (it.count || 0) > 0 && 'picker__row--chosen', it.grouped && 'essedit__sub'].filter(Boolean).join(' ');
						return (
							<div
								key={it.key}
								class={cls}
								onMouseEnter={() => { setZone('list'); setFocusKey(it.key); }}
								onClick={() => { setZone('list'); setFocusKey(it.key); choose(it); }}
							>
								{it.kind === 'header' ? null : <PickerIcon kind={it.kind === 'reset' ? 'search' : isChosen ? 'tick' : 'circle'} />}
								<div class="picker__text">
									<div class="picker__label">{labelOf(it)}</div>
									{it.kind !== 'header' && <div class="picker__detail">{detailOf(it)}</div>}
								</div>
								{pos > 0 && <div class="essedit__pos">{pos}</div>}
								{it.kind === 'header' && (
									<div class="essedit__side">
										{(it.count || 0) > 0 && <span>{tt('ess.chosen', {n: it.count || 0})}</span>}
										<svg class="option__chev" viewBox="0 0 24 24" aria-hidden="true"><polyline points={it.open ? '5,15 12,8 19,15' : '5,9 12,16 19,9'} /></svg>
									</div>
								)}
							</div>
						);
					})}
				</div>
			</div>
		</div>
	);
}
