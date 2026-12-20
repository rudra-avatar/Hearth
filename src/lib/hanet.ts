// Talking to Home Assistant over its websocket API (https://developers.home-assistant.io/docs/api/websocket). The web view
// connects straight to HA on the home network; nothing goes through the TV's shell. A session follows only the chosen entities
// (`subscribe_entities` with their ids), so a big HA does not flood a slow TV with every state change in the house.

import {applyEntities, fromStates, socketUrl, type HaEntity, type HaStates} from './ha';

type Msg = {id?: number; type?: string; success?: boolean; result?: unknown; event?: unknown; error?: {message?: string}};

/** Why a connection failed: HA refused the token, or HA could not be reached (or did not answer in time). */
export type HaProblem = 'auth' | 'network';

function parse (data: unknown): Msg {
	try { return JSON.parse(String(data)) as Msg; } catch { return {}; }
}

/** Open the socket and log in with the token; rejects with Error('auth') or Error('network'). */
function login (url: string, token: string, ms = 10000): Promise<WebSocket> {
	return new Promise<WebSocket>((resolve, reject) => {
		let ws: WebSocket | null = null;
		let done = false;
		const finish = (problem: HaProblem | null) => {
			if (done) return;
			done = true;
			window.clearTimeout(timer);
			if (!ws) { reject(new Error('network')); return; }
			ws.onmessage = ws.onerror = ws.onclose = null;
			if (problem) { try { ws.close(); } catch { /* already closed */ } reject(new Error(problem)); }
			else resolve(ws);
		};
		const timer = window.setTimeout(() => finish('network'), ms);
		try { ws = new WebSocket(socketUrl(url)); } catch { finish('network'); return; }
		const sock = ws;
		sock.onmessage = (e: MessageEvent) => {
			const m = parse(e.data);
			if (m.type === 'auth_required') sock.send(JSON.stringify({type: 'auth', access_token: token}));
			else if (m.type === 'auth_ok') finish(null);
			else if (m.type === 'auth_invalid') finish('auth');
		};
		sock.onerror = () => finish('network');
		sock.onclose = () => finish('network');
	});
}

/** Connect once and list every entity (the connection form and the entity lists use it). */
export function haEntities (url: string, token: string): Promise<HaEntity[]> {
	return login(url, token).then((ws) => new Promise<HaEntity[]>((resolve, reject) => {
		const timer = window.setTimeout(() => { ws.close(); reject(new Error('network')); }, 20000);
		ws.onmessage = (e: MessageEvent) => {
			const m = parse(e.data);
			if (m.id !== 1 || m.type !== 'result') return;
			window.clearTimeout(timer);
			ws.close();
			if (m.success) resolve(fromStates(m.result)); else reject(new Error('network'));
		};
		ws.onclose = () => { window.clearTimeout(timer); reject(new Error('network')); };
		ws.send(JSON.stringify({id: 1, type: 'get_states'}));
	}));
}

export interface HaSession {
	/** call a service on one entity; rejects when HA is not connected or refuses */
	call: (domain: string, service: string, entity: string) => Promise<void>;
	close: () => void;
}

const RETRY_MS = [5000, 30000, 120000];

/** Stay connected and follow `ids`: `onStates` gets the new states and the ones before each change; `onStatus` says when
 *  the session is live or why it is not. A lost connection is tried again (5 s, 30 s, then every 2 minutes); a refused token is not. */
export function haSession (url: string, token: string, ids: string[], onStates: (now: HaStates, before: HaStates) => void, onStatus: (s: 'live' | HaProblem) => void): HaSession {
	let ws: WebSocket | null = null;
	let closed = false;
	let timer = 0;
	let fails = 0;
	let next = 2;
	let states: HaStates = {};
	let waiting: Record<number, {ok: () => void; no: (e: Error) => void}> = {};
	const dropWaiting = () => { const w = waiting; waiting = {}; Object.keys(w).forEach((k) => w[Number(k)].no(new Error('network'))); };

	const retry = (problem: HaProblem) => {
		onStatus(problem);
		if (closed || problem === 'auth') return;
		timer = window.setTimeout(connect, RETRY_MS[Math.min(fails++, RETRY_MS.length - 1)]);
	};
	const connect = () => {
		login(url, token).then((sock) => {
			if (closed) { sock.close(); return; }
			ws = sock;
			fails = 0;
			states = {};          // the subscription starts with every chosen entity: nothing in it counts as a change
			onStatus('live');
			sock.onmessage = (e: MessageEvent) => {
				const m = parse(e.data);
				if (m.type === 'event' && m.id === 1) {
					const before = states;
					states = applyEntities(states, m.event);
					onStates(states, before);
				} else if (m.type === 'result' && m.id && waiting[m.id]) {
					const w = waiting[m.id];
					delete waiting[m.id];
					if (m.success) w.ok(); else w.no(new Error((m.error && m.error.message) || 'refused'));
				}
			};
			sock.onclose = () => { ws = null; dropWaiting(); retry('network'); };
			sock.send(JSON.stringify({id: 1, type: 'subscribe_entities', entity_ids: ids}));
		}, (e: Error) => retry(e.message === 'auth' ? 'auth' : 'network'));
	};
	connect();

	return {
		call: (domain, service, entity) => new Promise<void>((ok, no) => {
			if (!ws) { no(new Error('network')); return; }
			const id = next++;
			waiting[id] = {ok, no};
			ws.send(JSON.stringify({id, type: 'call_service', domain, service, target: {entity_id: entity}}));
		}),
		close: () => {
			closed = true;
			window.clearTimeout(timer);
			if (ws) { ws.onclose = null; ws.close(); ws = null; }
			dropWaiting();
		}
	};
}
