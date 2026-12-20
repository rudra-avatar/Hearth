import {useCallback, useEffect, useState} from 'preact/hooks';
import {PickerIcon} from '../components/Glyph';
import {useKeys, clamp, type NavKey} from '../hooks/useKeys';
import {HA_MAX, LIST_DOMAINS, haDomain, haName, haValue, readHa, writeHa, type HaEntity, type HaList} from '../lib/ha';
import {haEntities} from '../lib/hanet';
import {t as tt, td} from '../i18n';

// Settings → Home Assistant → Under the clock / On the home row / Pop-ups: every entity of a kind that fits the place, by name.
// OK adds or removes one (a new one goes last, so the order is the order they were picked); Back saves and leaves.

interface Props {
	list: HaList;
	onClose: () => void;
}

const VISIBLE_ROWS = 8;          // every row has a detail line, so one fewer than the city list
const PREF_ID: Record<HaList, string> = {clock: 'haClock', row: 'haRow', notify: 'haNotify'};

export function HaEntities ({list, onClose}: Props) {
	const [entities, setEntities] = useState<HaEntity[] | null>(null);
	const [failed, setFailed] = useState('');
	const [chosen, setChosen] = useState<string[]>(() => { const s = readHa(); return s ? s[list] : []; });
	const [index, setIndex] = useState(0);
	const [note, setNote] = useState('');

	useEffect(() => {
		const s = readHa();
		if (!s) { onClose(); return undefined; }
		let alive = true;
		haEntities(s.url, s.token).then((all) => {
			if (!alive) return;
			const fits = LIST_DOMAINS[list];
			setEntities(all.filter((e) => fits.indexOf(haDomain(e.id)) !== -1).sort((a, b) => haName(a).localeCompare(haName(b))));
		}, (e: Error) => { if (alive) setFailed(e.message === 'auth' ? tt('ha.whyAuth') : tt('ha.whyNetwork', {url: s.url})); });
		return () => { alive = false; };
	}, [list]);

	const save = () => {
		const s = readHa();
		// entities that are gone from HA are dropped; while the list could not be read, the saved choice stays as it was
		if (s && entities) writeHa({...s, [list]: chosen.filter((id) => entities.some((e) => e.id === id))});
		onClose();
	};
	const flip = (id: string) => {
		setNote('');
		if (chosen.indexOf(id) !== -1) setChosen(chosen.filter((x) => x !== id));
		else if (chosen.length >= HA_MAX) setNote(tt('ha.tooMany', {n: HA_MAX}));
		else setChosen(chosen.concat(id));
	};

	const rows = entities || [];
	const handleKey = useCallback((key: NavKey): boolean => {
		if (key === 'up') setIndex((i) => clamp(i - 1, 0, Math.max(0, rows.length - 1)));
		else if (key === 'down') setIndex((i) => clamp(i + 1, 0, Math.max(0, rows.length - 1)));
		else if (key === 'enter') { if (rows[index]) flip(rows[index].id); }
		else if (key === 'back') save();
		return true;
	}, [rows, index, chosen, entities]);
	useKeys(handleKey, true);

	const start = clamp(index - Math.floor(VISIBLE_ROWS / 2), 0, Math.max(0, rows.length - VISIBLE_ROWS));
	const status = failed || note || (entities === null ? tt('ha.loading') : entities.length === 0 ? tt('ha.noEntities') : '');

	return (
		<div class="screen screen--picker">
			<div class="settings">
				<h1 class="settings__title">{td(`pref.${PREF_ID[list]}.label`)}</h1>
				<p class="settings__hint">{tt('ha.listHint')}</p>
				<div class="picker__path">{td(`pref.${PREF_ID[list]}.desc`)}</div>
				{status && <div class={`picker__status${failed || note ? ' picker__status--error' : ''}`}>{status}</div>}
				<div class="picker">
					{rows.slice(start, start + VISIBLE_ROWS).map((e, n) => {
						const i = start + n;
						return (
							<div key={e.id} class={`picker__row${i === index ? ' picker__row--focused' : ''}`} onMouseEnter={() => setIndex(i)} onClick={() => { setIndex(i); flip(e.id); }}>
								<PickerIcon kind={chosen.indexOf(e.id) !== -1 ? 'tick' : 'circle'} />
								<div class="picker__text">
									<div class="picker__label">{haName(e)}</div>
									<div class="picker__detail">{`${e.id}  ·  ${haValue(e)}`}</div>
								</div>
							</div>
						);
					})}
				</div>
			</div>
		</div>
	);
}
