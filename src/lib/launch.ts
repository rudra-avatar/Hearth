import {LUNA, SYSTEM_APP} from '../config/constants';
import {lunaCall, type LunaError, type LunaResponse} from './luna';
import {log} from './log';
import {LAUNCH_FAILED_EVENT, LEAVING_EVENT} from './videowall';

interface EimPeer {
	id?: string;
	depth?: number | string;
	cecpDevType?: number | string;
	uniqueId?: number | string;
	physicalAddress?: number | string;
}

interface InputStatus extends LunaResponse {
	devices?: {appId: string; subList?: EimPeer[]}[];
}

interface CecSource {
	id: 'uniqueId';
	value: string;
	PhysicalAddress?: string;
}

/** EIM normally reports a decimal number. Some firmware gives a hexadecimal string. */
function addressOf (peer: EimPeer, port: string): string {
	const raw = peer.physicalAddress;
	if (raw == null || raw === '') return '';
	const s = String(raw).trim().toLowerCase();
	if (/^0x[0-9a-f]{4}$/.test(s)) return s.slice(2);
	if (/^[0-9a-f](\.[0-9a-f]){3}$/.test(s)) return s.replace(/\./g, '');
	if (typeof raw === 'string' && s[0] === port && /^[0-9a-f]{4}$/.test(s)) return s;
	return /^\d{1,5}$/.test(s) ? Number(s).toString(16) : '?';
}

/** The one source behind a soundbar/receiver. Never choose between multiple devices.
 *  CoreELEC can announce itself as a recorder, tuner or player. A sleeping device
 *  is eligible: LG selects its route and handles waking it. */
function downstreamSource (list: EimPeer[], port: string): CecSource | undefined {
	const peers = list.filter((d) => d && d.id === 'SIMPLINK');
	const direct = (d: EimPeer) => {
		const address = addressOf(d, port);
		return (!address || address === port + '000') &&
			(d.depth == null ? !!address : Number(d.depth) === 1);
	};
	const children = peers.filter((d) => !direct(d));
	if (children.length !== 1) return;
	const child = children[0];
	const address = addressOf(child, port);
	if (child.depth != null && Number(child.depth) !== 2) return;
	if (address && (address[0] !== port || !/^[1-9][1-9a-e]00$/.test(address))) return;
	// A physical address such as 3.1.0.0 identifies a child even if the soundbar
	// itself is missing from subList. With no address, require explicit topology.
	const audio = peers.some((d) => direct(d) && Number(d.cecpDevType) === 5);
	if (!address && (!audio || Number(child.depth) !== 2)) return;
	if (peers.some((d) => direct(d) && Number(d.cecpDevType) === 4)) return;
	const type = Number(child.cecpDevType);
	if (child.cecpDevType == null ? !address : type !== 1 && type !== 3 && type !== 4) return;
	if (typeof child.uniqueId !== 'number' && typeof child.uniqueId !== 'string') return;
	const value = String(child.uniqueId);
	if (!/^[1-9]\d{0,2}$/.test(value) || Number(value) >= 255) return;
	if (peers.some((d) => d !== child && String(d.uniqueId) === value)) return;
	const source: CecSource = {id: 'uniqueId', value};
	if (address) source.PhysicalAddress = address;
	return source;
}

/** errorCode of a launch when *Cancel* was chosen in the TV's question about an app update. */
const LAUNCH_CANCELLED = -313;

/** Launch an app or switch to an input (HDMI inputs are apps too: com.webos.app.hdmiN).
 *  *Cancel* in the TV's update question is the user's choice, not a failure: it resolves. */
export function launchApp (id: string, params: object = {}): Promise<void> {
	if (typeof window !== 'undefined') window.dispatchEvent(new Event(LEAVING_EVENT));
	return openApp(id, params).then(undefined, (error: LunaError) => {
		if (typeof window !== 'undefined') window.dispatchEvent(new Event(LAUNCH_FAILED_EVENT));
		if (error && Number(error.code) === LAUNCH_CANCELLED) { log(`launch ${id}: cancelled in the TV's update question`); return; }
		throw error;
	});
}

/** LG Home launches apps with `checkUpdateOnLaunch`: when a newer version is waiting, the TV asks whether to update
 *  first, launch as it is or cancel. Without it an app too old for the TV's webOS just fails to open.
 *  The launch is answered only after the question, however long that takes, so there is no time limit.
 *  A TV that refuses the request gets the plain launch. */
function openAskingForUpdate (id: string, params: object): Promise<void> {
	return lunaCall(LUNA.launch, {id, params, checkUpdateOnLaunch: true}, 0).then(() => undefined, (err: LunaError) => {
		if (err && Number(err.code) === LAUNCH_CANCELLED) throw err;
		return lunaCall(LUNA.launch, {id, params}).then(() => undefined);
	});
}

/** LG's source picker passes the device ID to the HDMI app. Look it up on each
 *  selection because a device can be assigned a new ID after a reconnect. */
function openApp (id: string, params: object): Promise<void> {
	// Not for the TV's own screens and inputs: those open at once, as before
	if (!/^com\.(webos|palm)\./.test(id)) return openAskingForUpdate(id, params);
	const launch = (args: object) => lunaCall(LUNA.launch, {id, params: args}).then(() => undefined);
	const hdmi = /^com\.webos\.app\.hdmi([1-9])$/.exec(id);
	if (!hdmi || Object.keys(params).length) return launch(params);
	const port = hdmi[1];
	const logLine = (text: string) => log(`HDMI ${port} CEC: ${text}`);
	return lunaCall<InputStatus>(LUNA.inputStatus, {}, 900).then((reply) => {
		const matches = (reply.devices || []).filter((p) => p.appId === id);
		const list = matches.length === 1 ? matches[0].subList || [] : [];
		const target = downstreamSource(list, port);
		if (!target) {
			const seen = list.filter((p) => p && p.id === 'SIMPLINK').map((p) =>
				`${Number(p.depth) || '-'}/${Number(p.cecpDevType) || '-'}`);
			logLine('plain port, depth/type ' + (seen.slice(0, 6).join(' ') || 'none'));
		}
		return target;
	}).catch(() => { logLine('input list unavailable, using plain port'); return undefined; }).then((target) => {
		if (!target) return launch(params);
		logLine(`device ${target.value}${target.PhysicalAddress ? ' at ' + target.PhysicalAddress : ''}`);
		// If a request timed out it may already be switching. Avoid a second launch that undoes it.
		const retry = (err: Error, next: () => Promise<void>): Promise<void> => {
			if (err && /^Timed out:/.test(err.message)) throw err;
			return next();
		};
		const plain = () => { logLine('device rejected, using plain port'); return launch(params); };
		return launch(target).catch((err) => retry(err, () => {
			if (!target.PhysicalAddress) return plain();
			logLine('address rejected, retrying device ID alone');
			return launch({id: target.id, value: target.value}).catch((e) => retry(e, plain));
		}));
	});
}

/** Bring up LG's own home screen. */
export function launchLgHome (): Promise<void> {
	return launchApp(SYSTEM_APP.lgHome);
}

/** Whether an app with this ID exists on the TV (permitted from a web app, unlike listing). */
export function appExists (id: string): Promise<boolean> {
	return lunaCall<{exist?: boolean}>(LUNA.appLoadStatus, {appId: id})
		.then((r) => r.exist === true)
		.catch(() => false);
}

/** Open the TV's own Settings app: the first of its known IDs that exists on this TV. When none can be
 *  confirmed (the check itself may be refused on some TVs) the most likely ID is launched anyway. */
export function launchSystemSettings (): Promise<void> {
	const ids = SYSTEM_APP.systemSettings;
	const next = (i: number): Promise<void> => {
		if (i >= ids.length) return launchApp(ids[0]);
		return appExists(ids[i]).then((found) => (found ? launchApp(ids[i]) : next(i + 1)));
	};
	return next(0);
}
