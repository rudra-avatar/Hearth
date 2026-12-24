// Sources: Live TV (the tuner, if the TV has one) followed by the external inputs
// (HDMI etc.) from the External Input Manager, which is callable from a web app. EIM
// returns the labels set in the TV's input settings and the icon LG's UI uses for
// each port; we ship copies of those icons.

import {APP_ID, LUNA, SYSTEM_APP} from '../config/constants';
import {lunaCall, type LunaResponse} from './luna';
import {appExists} from './launch';
import {exec, shellQuote} from './apps';
import {t as tt} from '../i18n';

export interface InputSource {
	id: string;        // e.g. HDMI_1
	appId: string;     // e.g. com.webos.app.hdmi1 — launch this to switch
	label: string;     // user-visible name from the TV's input settings
	port: number;
	connected: boolean;
	icon: string;      // file name under icons/inputs/
	/** the name the connected device announces over HDMI-CEC, when known (rooted TVs; P62, PR #16) */
	deviceName?: string;
}

interface EimDevice {
	id: string;
	appId: string;
	label: string;
	port: number;
	connected?: boolean;
	icon?: string;
}

interface EimResponse extends LunaResponse {
	devices?: EimDevice[];
}

/** One entry of the TV service's HDMI-CEC device list (externaldevice/getExternalInputStatusList:
 *  webOS 4.x `cec.cecDeviceList`, webOS 3.x HDMI `deviceList[].props`). */
export interface CecDevice {
	osdName?: string;
	portId?: number;
	physicalAddr?: number;
}

const FALLBACK_ICON = 'hdmigeneric.png';
const CEC_LIST = 'luna://com.webos.service.tv.externaldevice/getExternalInputStatusList';

/** Live TV isn't an EIM device, but launching its app switches to the tuner, so it
 *  behaves like any other source. Port 0 sorts it ahead of HDMI 1. */
const LIVE_TV: InputSource = {
	id: 'LIVE_TV',
	appId: SYSTEM_APP.liveTv,
	get label () { return tt('inputs.liveTv'); },
	port: 0,
	connected: true,
	icon: 'tv.png'
};

/** p12 (user 2026-11-14): the input list as last read, so the inputs are drawn with the apps at the first paint (the real list is read after start and
 *  replaces it only when it differs: no row shift, no re-render). */
const INPUTS_CACHE_KEY = 'customlauncher-inputs-v1';
let savedInputs: string | null = null;

export function cachedInputs (): InputSource[] {
	try {
		const text = localStorage.getItem(INPUTS_CACHE_KEY);
		savedInputs = text;
		if (!text) return [];
		const list = JSON.parse(text) as Partial<InputSource>[];
		if (!Array.isArray(list)) return [];
		return list.filter((i) => typeof i.id === 'string' && typeof i.appId === 'string' && typeof i.label === 'string').map((i) => ({
			id: i.id as string, appId: i.appId as string, label: i.label as string, port: typeof i.port === 'number' ? i.port : 0,
			connected: i.connected !== false, icon: typeof i.icon === 'string' ? i.icon : FALLBACK_ICON, deviceName: typeof i.deviceName === 'string' ? i.deviceName : undefined
		}));
	} catch { return []; }
}

/** Written only when it changed. */
export function cacheInputs (list: InputSource[]): void {
	if (!list.length) return;
	const text = JSON.stringify(list);
	if (text === savedInputs) return;
	try { localStorage.setItem(INPUTS_CACHE_KEY, text); savedInputs = text; } catch { savedInputs = null; }
}

/** p30 (#11): one log line about a list and the user's edits: how many inputs, which app ids, how many saved edits match one (no names, no pictures). */
export function describeInputs (list: InputSource[], edits: Record<string, unknown>): string {
	let matched = 0;
	for (const i of list) if (edits[i.appId]) matched++;
	return `${list.length} (${list.map((i) => `${i.id}=${i.appId}`).join(',')}); edits ${Object.keys(edits).length}, matching ${matched}`;
}

/** Same inputs (what the row shows)? */
export function sameInputs (a: InputSource[], b: InputSource[]): boolean { return JSON.stringify(a) === JSON.stringify(b); }

export function listInputs (): Promise<InputSource[]> {
	return Promise.all([listExternalInputs(), appExists(LIVE_TV.appId)])
		.then(([external, hasTuner]) => (hasTuner ? [LIVE_TV] : []).concat(external));
}

function listExternalInputs (): Promise<InputSource[]> {
	return lunaCall<EimResponse>(LUNA.inputStatus, {}).then((r) =>
		(r.devices || [])
			.filter((d) => d.appId && (d.label || d.appId === APP_ID))     // the launcher's own entry may have no label
			.sort((a, b) => a.port - b.port)
			.map((d) => ({
				id: d.id,
				appId: d.appId,
				label: d.label || tt('inputs.launcher'),
				port: d.port,
				connected: d.connected !== false,
				icon: d.icon || FALLBACK_ICON
			}))
	);
}

/** The HDMI-CEC devices the TV knows about (internal API group: read as root through the Homebrew Channel). Any failure
 *  (not rooted, other webOS version) gives an empty list. */
export function readCecDevices (): Promise<CecDevice[]> {
	return exec(`luna-send -n 1 ${CEC_LIST} ${shellQuote('{}')}`, 6000).then(
		(out) => { try { return cecList(JSON.parse(out)); } catch (e) { return []; } },
		() => []
	);
}

/** The HDMI port of a webOS 3 deviceList entry: devicePort, or the number after HDMI_ in deviceID. */
function hdmiPort (deviceId: string, devicePort: unknown): number {
	if (typeof devicePort === 'number') return devicePort;
	const n = deviceId.indexOf('HDMI_') === 0 ? parseInt(deviceId.slice(5), 10) : 0;
	return n > 0 ? n : 0;
}

/** webOS 3.x getExternalInputStatusList: HDMI-CEC names live in deviceList[].props[].osdName. */
function cecFromDeviceList (reply: object): CecDevice[] {
	const devices = (reply as {deviceList?: unknown}).deviceList;
	if (!Array.isArray(devices)) return [];
	const out: CecDevice[] = [];
	for (let i = 0; i < devices.length; i++) {
		const d = devices[i];
		if (!d || typeof d !== 'object') continue;
		const id = (d as {deviceID?: unknown}).deviceID;
		if (typeof id !== 'string' || id.indexOf('HDMI') !== 0) continue;
		const props = (d as {props?: unknown}).props;
		if (!Array.isArray(props)) continue;
		const port = hdmiPort(id, (d as {devicePort?: unknown}).devicePort);
		for (let j = 0; j < props.length; j++) {
			const p = props[j];
			if (!p || typeof p !== 'object') continue;
			const name = (p as {osdName?: unknown}).osdName;
			if (typeof name === 'string' && name !== '') out.push({osdName: name, portId: port});
		}
	}
	return out;
}

/** The device list from a getExternalInputStatusList reply. */
export function cecList (reply: unknown): CecDevice[] {
	const cec = reply && typeof reply === 'object' ? (reply as {cec?: {cecDeviceList?: unknown}}).cec : undefined;
	const list = cec && Array.isArray(cec.cecDeviceList) ? cec.cecDeviceList : [];
	if (cec && Array.isArray(cec.cecDeviceList)) return list.filter((d): d is CecDevice => !!d && typeof d === 'object');
	return reply && typeof reply === 'object' ? cecFromDeviceList(reply) : [];
}

/** The HDMI port a CEC device is on: its port id, or the first digit of its physical address (2.0.0.0 -> HDMI 2). */
export function cecPort (d: CecDevice): number {
	if (typeof d.portId === 'number' && d.portId > 0) return d.portId;
	return typeof d.physicalAddr === 'number' && d.physicalAddr > 0 ? (d.physicalAddr >> 12) & 0xf : 0;
}

/** Adds the CEC names to the connected HDMI inputs they are plugged into (the first named device per port). */
export function withDeviceNames (inputs: InputSource[], cec: CecDevice[]): InputSource[] {
	const names: Record<number, string> = {};
	cec.forEach((d) => {
		const name = typeof d.osdName === 'string' ? d.osdName.trim() : '';
		const port = cecPort(d);
		if (name && port && !names[port]) names[port] = name.slice(0, 40);
	});
	return inputs.map((i) => (i.id.indexOf('HDMI') === 0 && names[i.port] && i.connected ? {...i, deviceName: names[i.port]} : i));
}

/** Sample data so the layout can be developed in a desktop browser. */
export const MOCK_INPUTS: InputSource[] = [
	LIVE_TV,
	{id: 'HDMI_1', appId: 'com.webos.app.hdmi1', label: 'Streaming Box', port: 1, connected: true, icon: 'streamingbox.png', deviceName: 'Fire TV Stick'},
	{id: 'HDMI_2', appId: 'com.webos.app.hdmi2', label: 'Sound Bar', port: 2, connected: true, icon: 'hometheater.png'},
	{id: 'HDMI_3', appId: 'com.webos.app.hdmi3', label: 'Games Console', port: 3, connected: true, icon: 'gameconsole.png'},
	{id: 'HDMI_4', appId: 'com.webos.app.hdmi4', label: 'HDMI 4', port: 4, connected: false, icon: 'HDMI_4.png'}
];
