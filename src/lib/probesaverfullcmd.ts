// Test 44 (was 143) (p52c-2, 2.2.1): "Saver report: full". ONE test for every saver issue (#66 black at start or at each loop, #67/#48 saver over playing
// video, the 9.2.2 saver that shows nothing). Rooted TV, one command, about 60 s, everything goes to FULL_FILE (to send); the output ends with
// `key=value` lines. Facts only, no verdict. What it does (the saver is started twice and ended again with turnOnScreen, the call LG's own saver
// makes on a key press):
//  A  device facts, processes, our saver (installed? mounted?), the video state, then the START (our `screensaver.sh show` if installed, otherwise
//     the TV's own turnOnScreenSaver, so a run with Hearth's saver OFF is the stock side of an A/B): uptime stamps of the call and of the first poll
//     that reads power state `Screen Saver` (start latency), 12 s of power/foreground samples, the video state during it.
//  B  refusal probe: registers as a saver client (registerScreenSaverRequest, subscription), starts the saver again, takes the `timestamp` from
//     the request and answers `ack:false` with it (earlier answer without it: -12 'timestamp' is needed); then power state. The request stream
//     is written out raw (parameter names are UNVERIFIED: whatever the TV answers is in the file).
//  C  collected: `ls-monitor -c` lines about the saver (started before A, ended after B), kernel lines of the video loop (EOS, pause, play, HDR) with
//     their time stamps (uptime seconds, same clock as the `up` stamps), journal lines of the launch (SAM, power, our QML).
// For #67/#48: start a video in an app and leave it in front, then run; once with Hearth's saver ON and once OFF (System tab) and send both files.
// Pure string building and parsing, tested in scripts/test-probesaverfull.mjs. No memory figures are read.

export const FULL_FILE = '/tmp/hearth-saver-full.txt';
const DIR = '/media/developer/launcher-screensaver';
const SQ = String.fromCharCode(39);
const q = (s: string): string => SQ + s + SQ;
const LP = 'luna://com.webos.service.tvpower/power';

export const FULL_COMMAND = [
	`R=${FULL_FILE}; D=${DIR}; S=$D/screensaver.sh; LP=${LP}; LSM=/tmp/hearth-saver-lsm.tmp; REQ=/tmp/hearth-saver-req.tmp; J=/tmp/hearth-saver-journal.tmp`,
	`up () { cut -d ${q(' ')} -f1 /proc/uptime; }`,
	`nap () { sleep 0.2 2>/dev/null || sleep 1; }`,
	`pst () { luna-send -n 1 $LP/getPowerState ${q('{}')} 2>/dev/null | tr -d ${q('\\n')} | sed -n ${q('s/.*"state"[^"]*"\\([^"]*\\)".*/\\1/p')} | head -n 1; }`,
	`fga () { luna-send -n 1 luna://com.webos.service.applicationManager/getForegroundAppInfo ${q('{}')} 2>/dev/null | tr -d ${q('\\n')} | sed -n ${q('s/.*"appId"[^"]*"\\([^"]*\\)".*/\\1/p')} | head -n 1; }`,
	`vstat () { luna-send -n 1 luna://com.webos.service.videooutput/getStatus ${q('{}')} 2>/dev/null | tr -d ${q('\\n')} | tr -s ${q(' ')} | cut -c1-700; }`,
	`startsaver () { if [ -f "$S" ]; then sh "$S" show 2>&1 | tail -n 1; else luna-send -n 1 $LP/turnOnScreenSaver ${q('{}')} 2>&1 | tr -d ${q('\\n')} | cut -c1-120; fi; }`,
	`endsaver () { luna-send -n 1 $LP/turnOnScreen ${q('{}')} 2>&1 | tr -d ${q('\\n')} | cut -c1-100; }`,
	`SH=none; LAT=none; LATS=; HOLD=; FGH=; TS=none; ANS=none; PA=; VID=0; INST=no; MNT=0; LSMON=no`,
	`: > $LSM; : > $REQ`,
	`if command -v ls-monitor >/dev/null 2>&1; then LSMON=yes; ( ls-monitor -c > $LSM 2>&1 & echo $! > /tmp/hearth-saver-lsm.pid ); fi`,
	'{',
	`echo "== Hearth saver report, full $(date ${q('+%Y-%m-%d %H:%M:%S')}) (uptime stamps: seconds since boot)"`,
	'echo "== system"',
	`echo "os_info: $(tr -d ${q('\\n')} < /var/run/nyx/os_info.json 2>/dev/null | tr -s ${q(' ')} | cut -c1-500)"`,
	`echo "device_info: $(tr -d ${q('\\n')} < /var/run/nyx/device_info.json 2>/dev/null | tr -s ${q(' ')} | cut -c1-500)"`,
	'echo "kernel: $(uname -a 2>&1 | cut -c1-200)"',
	`echo "qt libs: $(ls /usr/lib 2>/dev/null | grep -i -E ${q('^libQt5(Core|Quick|Multimedia)[.]so[.]5')} | tr ${q('\\n')} ${q(' ')})"`,
	'echo "== processes (power, screen manager, panel care, QML runner, saver)"',
	`(ps -ef 2>/dev/null || ps 2>/dev/null) | grep -i -E ${q('tvpower|screenmanager|eplmanager|oledepl|qml-runner|screensaver')} | grep -v grep | cut -c1-170`,
	'[ -f "$S" ] && INST=yes',
	'MNT=$(grep -c -i screensaver /proc/mounts)',
	'echo "== the Hearth saver: installed $INST, mount lines with screensaver: $MNT, ls-monitor on this TV: $LSMON"',
	'if [ "$INST" = yes ]; then echo "== saver diagnose (the script own report)"; sh "$S" diagnose 2>&1 | tail -n 40; fi',
	'echo "== before: up $(up) power $(pst) front $(fga)"',
	'echo "video before: $(vstat)"',
	'echo "== A: start"',
	'T0=$(up); SH=$(startsaver); T1=$(up)',
	'echo "start call: $SH (up $T0 to $T1)"',
	'i=0',
	'while [ $i -lt 40 ]; do',
	'  P=$(pst); U=$(up); echo "poll up $U power=$P"',
	'  case "$P" in *[Ss]creen*[Ss]aver*) LAT=$U; break ;; esac',
	'  i=$((i + 1)); nap',
	'done',
	`[ "$LAT" != none ] && LATS=$(awk -v a=$LAT -v b=$T0 ${q('BEGIN{printf "%.2f", a-b}')} 2>/dev/null)`,
	'echo "start latency: call at up $T0, first Screen Saver at up $LAT, seconds: ${LATS:-unknown}"',
	'for w in 2 2 2 2 2 2; do',
	'  sleep $w; P=$(pst); F=$(fga); HOLD="$HOLD [$P]"; FGH="$F"',
	'  echo "hold: up $(up) power $P front $F"',
	'done',
	'VD=$(vstat); echo "video during: $VD"',
	`VID=$(echo "$VD" | grep -c ${q('"connected": *true')})`,
	'echo "end saver: $(endsaver)"; sleep 2',
	'echo "after end: up $(up) power $(pst) front $(fga)"',
	'echo "== B: refusal probe (register as a saver client, start, answer no with the request timestamp)"',
	`luna-send -i $LP/registerScreenSaverRequest ${q('{"subscribe":true,"clientName":"hearth-probe"}')} > $REQ 2>&1 &`,
	'RP=$!; sleep 1',
	`echo "register reply: $(tr -d ${q('\\n')} < $REQ | tr -s ${q(' ')} | cut -c1-300)"`,
	'T0=$(up); SH2=$(startsaver); echo "start call: $SH2 (up $T0)"',
	'n=0; TS=',
	'while [ $n -lt 10 ] && [ -z "$TS" ]; do',
	'  sleep 1; n=$((n + 1))',
	`  TS=$(tr -d ${q('\\n')} < $REQ | grep -o ${q('"timestamp" *: *[^,}]*')} | tail -n 1 | sed ${q('s/^"timestamp" *: *//')})`,
	'done',
	'echo "request timestamp token: ${TS:-none} (waited $n s, up $(up))"',
	'if [ -n "$TS" ]; then',
	`  ANS=$(luna-send -n 1 $LP/responseScreenSaverRequest "{\\"clientName\\":\\"hearth-probe\\",\\"ack\\":false,\\"timestamp\\":$TS}" 2>&1 | tr -d ${q('\\n')} | tr -s ${q(' ')} | cut -c1-200)`,
	'  echo "answer ack:false: $ANS"',
	'fi',
	'sleep 3; PA=$(pst); echo "power after the answer: $PA, front $(fga), up $(up)"',
	'kill $RP 2>/dev/null; sleep 1',
	'echo "request stream (raw):"; cut -c1-300 $REQ | tail -n 20',
	'echo "end saver: $(endsaver)"; sleep 2',
	'echo "after end: up $(up) power $(pst) front $(fga)"',
	'if [ -f /tmp/hearth-saver-lsm.pid ]; then kill $(cat /tmp/hearth-saver-lsm.pid) 2>/dev/null; rm -f /tmp/hearth-saver-lsm.pid; fi',
	'echo "== C: ls-monitor -c, calls about the saver (80 lines)"',
	`if [ "$LSMON" = yes ]; then grep -i -E ${q('screensaver|screenmanager|tvpower|timestamp|oledepl|eplmanager')} $LSM | tail -n 80 | cut -c1-260; else echo "ls-monitor is not on this TV"; fi`,
	'echo "== C: kernel lines of the video loop (EOS, pause, play, HDR; the [seconds] stamp is the uptime)"',
	`(dmesg 2>/dev/null || journalctl -k -b --no-pager 2>/dev/null) | grep -E ${q('send EOS|EOS end|PLAYING_TO_PAUSED|PAUSED_TO_PLAYING|HDR Control')} | tail -n 60 | cut -c1-200`,
	'echo "== C: journal lines of the launch (SAM, power, our QML)"',
	'if command -v journalctl >/dev/null 2>&1; then journalctl -b -n 8000 --no-pager > "$J" 2>/dev/null; else cat /var/log/messages > "$J" 2>/dev/null || : > "$J"; fi',
	`grep -i -E ${q('NL_APP_LAUNCH|screensaver|Screen Saver|ScreenSaver|Request Screen|Screen On|hearth-saver')} "$J" | tail -n 80 | cut -c1-260`,
	'echo "our QML lines in the journal: $(grep -c hearth-saver "$J")"',
	'rm -f "$J" "$LSM" "$REQ"',
	'} > "$R" 2>&1',
	'echo "report=$R"',
	'echo "installed=$INST"',
	'echo "mounted=$MNT"',
	'echo "start=$SH"',
	'echo "latency=${LATS:-none}"',
	'echo "hold=$HOLD"',
	'echo "front=$FGH"',
	'echo "video=$VID"',
	'echo "timestamp=$TS"',
	'echo "answer=${ANS:-none}"',
	'echo "after=$PA"',
	''
].join('\n');

export interface SaverFull {
	file: string;
	installed: string;
	mounted: number;
	start: string;
	/** seconds from the start call to the first `Screen Saver` reading, or `none` */
	latency: string;
	hold: string;
	front: string;
	/** MAIN sink reads connected while the saver was up (video playing or an input open) */
	video: number;
	timestamp: string;
	answer: string;
	after: string;
}

const val = (out: string, key: string): string => {
	const m = new RegExp(`(?:^|\\n)${key}=([^\\n]*)`).exec(out.replace(/\r\n?/g, '\n'));
	return m ? m[1].trim() : '';
};

export function parseSaverFull (out: string): SaverFull {
	const mnt = val(out, 'mounted');
	const vid = val(out, 'video');
	return {
		file: val(out, 'report'), installed: val(out, 'installed') || 'no', mounted: /^[0-9]+$/.test(mnt) ? parseInt(mnt, 10) : 0,
		start: val(out, 'start') || 'none', latency: val(out, 'latency') || 'none', hold: val(out, 'hold'), front: val(out, 'front'),
		video: /^[0-9]+$/.test(vid) ? parseInt(vid, 10) : 0, timestamp: val(out, 'timestamp') || 'none', answer: val(out, 'answer') || 'none', after: val(out, 'after')
	};
}

export function saverFullText (r: SaverFull): string {
	if (!r.file) return 'No answer from the TV.';
	return `Report saved on the TV: ${r.file} (send that file). Saver run: ${r.installed === 'yes' ? 'Hearth\'s own (mounted lines: ' + r.mounted + ')' : 'the TV\'s own (Hearth saver not installed)'}. `
		+ `Start call: ${r.start}. Start latency: ${r.latency === 'none' ? 'no Screen Saver state seen' : r.latency + ' s'}. Power while it ran: ${r.hold.trim() || '?'}. In front: ${r.front || '?'}. `
		+ `Video sink connected: ${r.video ? 'yes' : 'no'}. Refusal probe: timestamp ${r.timestamp}, answer ${r.answer}, power after ${r.after.trim() || '?'}. Facts only, no verdict.`;
}
