#!/bin/sh
# Puts Hearth in LG Home's place (experimental). Written to the TV by the launcher; nothing to copy by hand.
#
# What it does: a small black "shim" app is bind-mounted over LG Home's own folder
# (/usr/palm/applications/com.webos.app.home), so the TV's app manager (sam) reads it as the app with LG Home's id.
# Everything that opens LG Home (Home button, Back out of the last app, waking from standby) then opens the shim.
# LG Home itself is never started, so it can never be seen. The shim is only a black page: a web app with LG Home's id
# gets no answer to any Luna call (seen on a webOS 7 TV: every call from the page timed out), so it cannot open Hearth
# itself. A small watcher, started here as root, does that: it is told by the TV that "LG Home" (the shim) is in front,
# and asks for Hearth at once. See cmd_watch.
#
# The watcher is started as early as it can be, before the mount exists: until Hearth holds LG Home's place (a restart
# of sam, about 15 s, after the start-up hook has run) it behaves as the helper of the release build does (LG Home can
# flash for a moment), and from then on it is what opens Hearth from the stand-in.
# The mount lives only in memory: a reboot puts LG Home back, and the start-at-boot link (47-launcher-takeover)
# does it all again about 25 s into the start. Nothing on the TV's flash is changed.
#
# Where the TV has no gentle way to make sam read the manifest (no value in configd's blocked-app list and no
# blockSystemApp: webOS 7 starts without a configd value, so the list is first taken from the country file, see
# country_check), the only way left is to restart sam. That is done only if the user has allowed it (the file
# allow-restart), the way Glasshouse does on firmware like that: reset systemd's failure counters, stop the AirPlay helper
# that hangs a polite restart, kill sam so systemd starts it again, start whatever it takes down with it, and open
# the app that was in front again. A start-up that does not finish is not repeated: see boot-attempt.
#
# The method (mount, make sam read the manifest again, then stop LG's own process) and the two ways of making sam read
# again are taken from the Glasshouse project (https://github.com/rorygallagher2024/glasshouse, MIT,
# Copyright (c) 2026 Rory Gallagher): server/lib/home-takeover.js, server/lib/samrescan.js, server/50-tvweb.sh.
#
# Restarting sam stays the last resort. By itself (start-up, Hearth opening, after "LG Home" was left) the script does it at
# most once per boot, and never while an HDMI input with a signal is on screen (prints deferred; the next time Hearth
# opens does it); switching on or off by hand is never limited.
#
# Usage: sh takeover.sh on | off | apply | stock | status | diagnose | boot
#   on        switch it on (and keep it on at boot). Prints applied, launcher-missing, files-missing, sam-refused, busy or failed.
#   off       switch it off: LG Home gets its place back. Prints removed.
#   apply     if it is switched on, make sure it is in place (cheap when it is). Same words as "on"; "off" if not switched on.
#   stock     LG's own Home is wanted now: put it back, and take the place again once LG Home has been left.
#             (Prints unsupported where LG Home can only be put back by restarting sam.)
#   boot      (also: no argument, as run from the startup folder) apply, in the background, after a restart.
#   status    one word per line: enabled, mounted, web (sam reports the shim), linked, watching, restart-allowed, restart-used.
#   watch     (internal) the watcher that opens Hearth whenever the shim comes to the front.
#   verify    (internal) after Hearth was asked for: still the shim in front a moment later? ask again; after three, switch off.
#   diagnose  everything needed to see what is going on.

DIR="${DIR:-/media/developer/launcher-takeover}"
APP_DIR="${APP_DIR:-/usr/palm/applications/com.webos.app.home}"
STAGE="${STAGE:-$DIR/stage}"
LAUNCHER_ID="${LAUNCHER_ID:-tld.my.customlauncher}"
LAUNCHER="${LAUNCHER:-/media/developer/apps/usr/palm/applications/$LAUNCHER_ID}"
LINK="${LINK:-/var/lib/webosbrew/init.d/47-launcher-takeover}"
FLAG="${FLAG:-$DIR/enabled}"
LOG="${LOG:-/tmp/launcher-takeover.log}"
LOCK="${LOCK:-/tmp/launcher-takeover.lock}"
GUARD_PID="${GUARD_PID:-/tmp/launcher-takeover-guard.pid}"
PROC="${PROC:-/proc}"
MOUNTS="${MOUNTS:-/proc/mounts}"
LUNA="${LUNA_SEND:-luna-send}"
MOUNT="${MOUNT_CMD:-mount}"
UMOUNT="${UMOUNT_CMD:-umount}"
KILL="${KILL_CMD:-kill}"
NAP="${NAP:-sleep}"                      # tests set it to "true" so nothing waits
WAIT_SAM="${WAIT_SAM:-16}"               # seconds to wait for sam to report a change, per method
SYSTEMCTL="${SYSTEMCTL:-systemctl}"
KILLALL="${KILLALL:-killall}"
BLOCK_SCHEMA="${BLOCK_SCHEMA:-/etc/palm/schemas/sam/applicationManager.blockSystemApp.schema}"
ALLOW_RESTART="${ALLOW_RESTART:-$DIR/allow-restart}"   # the user's permission to restart sam
METHOD="${METHOD:-$DIR/method}"                        # says "restart" once the takeover has needed a restart of sam
BOOT_ATTEMPT="${BOOT_ATTEMPT:-$DIR/boot-attempt}"      # present while a start-up takeover has not been seen to finish
UPTIME_FILE="${UPTIME_FILE:-/proc/uptime}"
WATCH_PID="${WATCH_PID:-/tmp/launcher-takeover-watch.pid}"
BOOT_PID="${BOOT_PID:-/tmp/launcher-takeover-boot.pid}"
EARLY_MARK="${EARLY_MARK:-/tmp/launcher-takeover-early}"
VERIFY_PID="${VERIFY_PID:-/tmp/launcher-takeover-verify.pid}"
DEBOUNCE_S="${DEBOUNCE_S:-1}"
FRONT_URI=luna://com.webos.applicationManager/getForegroundAppInfo
ALIVE="${ALIVE_FILE:-/tmp/launcher-alive}"             # Hearth touches this whenever it is on screen (as under the release helper)
MARK="${MARK_FILE:-/tmp/launcher-takeover-mark}"       # touched when Hearth is asked for: it must touch ALIVE after that
KEEP_LOG="${KEEP_LOG:-/media/developer/launcher-takeover-last.log}"   # a copy of the log that survives a restart
LG_HOME=com.webos.app.home
NUDGE_ID=tld.my.customlauncher.rescan    # not an app: blocking it blocks nothing
COUNTRY_DIR="${COUNTRY_DIR:-/var/preferences/com.webos.applicationManager/blockedAppList}"   # LG's list per country (webOS 7)
SAM_BIN="${SAM_BIN:-/usr/sbin/sam}"
LIST_BACKUP="${LIST_BACKUP:-$DIR/blocklist-original}"   # the list as it was before the first nudge (p52b-1)
SCALER_URI=luna://com.webos.service.videooutput/display/debugScalerStatus
VSTATUS_URI=luna://com.webos.service.videooutput/getStatus
POWER_URI=luna://com.webos.service.tvpower/power/getPowerState
REPAIR_LOG="${REPAIR_LOG:-$DIR/repair.log}"            # p52b-2: every decision of the picture repair, kept across restarts
REPAIR_OFF="${REPAIR_OFF:-$DIR/repair-off}"            # present once a repair did not work: no repair is tried again
REPAIR_TRY="${REPAIR_TRY:-$DIR/repair-try}"            # present while a repair is running (still there at the next start = it never finished)
RESTART_MARK="${RESTART_MARK:-/tmp/launcher-takeover-restart}"   # our own sam restart of this boot (+ the scaler read before it)
REPAIR_DONE="${REPAIR_DONE:-/tmp/launcher-takeover-repaired}"   # a repair was tried in this boot
REPAIR_PID="${REPAIR_PID:-/tmp/launcher-takeover-repair.pid}"
REPAIR_SETTLE="${REPAIR_SETTLE:-20}"                   # seconds to let the TV settle after our sam restart before the first read
CONFIG_WAIT="${CONFIG_WAIT:-30}"                       # at boot: seconds to wait for configd before choosing a method
HDMI_PROC="${HDMI_PROC:-/proc/lg/hdmi20}"              # HDMI port status, LG's driver
RTK_PROC="${RTK_PROC:-/proc/lgtv-driver/hdmi_status}"  # HDMI port status, Realtek models
AUTO=                                                  # set where nobody pressed a button: one sam restart per boot
BOOTING=                                               # set in the start-up job: a sam restart is guarded by boot-attempt
DEFERRED=                                              # a restart was put off because an HDMI input is being watched

log () { { read _up _ < /proc/uptime; } 2>/dev/null; echo "$(date '+%H:%M:%S') up=${_up%%.*}s takeover: $*" >> "$LOG"; }
# >>> fdclean (the same lines in every helper; checked by scripts/test-fdclean.sh) >>>
# #54: a helper started through the Homebrew service inherits its sockets (fds 3 and up) and a stuck registration can follow.
# fdclean closes every fd above 2 in the process that runs it (use it in the background part, before `exec`); a shell that
# cannot name a two-digit fd (dash) closes only fds 3 to 9. fdnote prints the count for the log.
fdclean () {
    _w=0; ( eval "exec 10>&-" ) 2>/dev/null && _w=1
    for _f in /proc/self/fd/*; do
        _n=${_f##*/}
        case "$_n" in ''|*[!0-9]*|0|1|2) continue ;; esac
        [ "${#_n}" -gt 1 ] && [ "$_w" = 0 ] && continue
        eval "exec $_n>&-" 2>/dev/null
    done
}
fdnote () { set -- /proc/self/fd/*; echo "fds=$#"; }
# <<< fdclean <<<
# /tmp is gone after a restart; a copy is kept at the moments that matter, so a bad start can be read afterwards
keep_log () { cp "$LOG" "$KEEP_LOG" 2>/dev/null; }
lsend () { "$LUNA" -n 1 "$@" 2>/dev/null; }
flat () { tr -d '\n' | tr -s ' ' | cut -c1-240; }

is_mounted () { grep -q " $APP_DIR " "$MOUNTS" 2>/dev/null; }

# Another launcher's web stand-in over LG Home (ours says vendor hearth): never taken for ours, never unmounted.
foreign_mount () {
    is_mounted && grep -q '"type": *"web"' "$APP_DIR/appinfo.json" 2>/dev/null &&
        ! grep -q '"vendor": *"hearth"' "$APP_DIR/appinfo.json" 2>/dev/null
}

# web: sam has the shim as LG Home. native: sam has LG's own. unknown: sam did not answer.
sam_type () {
    out=$(lsend luna://com.webos.applicationManager/getAppInfo "{\"id\":\"$LG_HOME\"}" | tr -d '\n')
    case "$out" in
        *'"type": "web"'*|*'"type":"web"'*) echo web ;;
        *'"type"'*) echo native ;;
        *) echo unknown ;;
    esac
}

wait_for () {   # wait_for web|native [seconds]
    want="$1"; n="${2:-$WAIT_SAM}"
    while :; do
        [ "$(sam_type)" = "$want" ] && return 0
        n=$((n - 1)); [ "$n" -le 0 ] && return 1
        $NAP 1
    done
}

# sam reads an appinfo.json only when it scans. Where configd has LG's blocked-app list, adding an id no app has and
# putting the list back as it was makes sam scan again, without restarting it (Glasshouse: samrescan.js, 50-tvweb.sh).
# webOS 7 (Glasshouse samrescan.js countryList): configd holds no value until one is written, so the list the nudge
# starts from is LG's country file. Answers "ok <list>" or "no <reason>". Only where sam has no blockSystemApp, sam's
# binary names the key, configd answered, and exactly one country file exists.
country_check () {   # country_check <configd reply, one line>
    [ -f "$BLOCK_SCHEMA" ] && { echo "no sam-has-blockSystemApp"; return 1; }
    echo "$1" | grep -q '"returnValue": *true' || { echo "no configd-did-not-answer"; return 1; }
    grep -q 'profile\.blockedAppList' "$SAM_BIN" 2>/dev/null || { echo "no sam-lacks-the-key"; return 1; }
    n=0; file=
    for f in "$COUNTRY_DIR"/*.json; do [ -f "$f" ] || continue; n=$((n + 1)); file="$f"; done
    [ "$n" = 1 ] || { echo "no country-files-$n"; return 1; }
    cl=$(tr -d '\n' < "$file" | sed -n 's/.*"blocked_applist" *: *\(\[[^]]*\]\).*/\1/p')
    [ -n "$cl" ] || { echo "no country-list-not-found"; return 1; }
    echo "ok $cl"
    return 0
}

# The list as it was before the first nudge, kept once: $1 = configd or country-file, $2 = the list.
backup_list () {
    [ -f "$LIST_BACKUP" ] && return 0
    printf 'source=%s\nlist=%s\nsaved=%s\n' "$1" "$2" "$(date '+%Y-%m-%d %H:%M:%S')" > "$LIST_BACKUP" 2>/dev/null &&
        log "kept the original blocked-app list ($1) in $LIST_BACKUP"
    return 0
}

# Taking the takeover off: if our nudge left its fake id in configd's list, write the original back. The original
# value itself stays saved in configd (configd has no call to drop a value; whether it can be deleted is undecided).
list_restore () {
    [ -f "$LIST_BACKUP" ] || return 0
    src=$(sed -n 's/^source=//p' "$LIST_BACKUP" | head -1)
    orig=$(sed -n 's/^list=//p' "$LIST_BACKUP" | head -1)
    [ -n "$orig" ] || return 0
    raw=$(lsend luna://com.webos.service.config/getConfigs '{"configNames":["profile.blockedAppList"]}' | tr -d '\n')
    cur=$(echo "$raw" | sed -n 's/.*"profile\.blockedAppList": *\(\[[^]]*\]\).*/\1/p')
    if echo "$cur" | grep -q "\"$NUDGE_ID\""; then
        lsend luna://com.webos.service.config/setConfigs "{\"configs\":{\"profile.blockedAppList\":$orig}}" |
            grep -q '"returnValue": *true' && log "restore: the original blocked-app list ($src) was written back" ||
            log "restore: writing the original blocked-app list back failed"
    else
        log "restore: configd's blocked-app list has no Hearth entry: left as it is ($src)"
    fi
    return 0
}

sam_nudge () {
    raw=$(lsend luna://com.webos.service.config/getConfigs '{"configNames":["profile.blockedAppList"]}' | tr -d '\n')
    list=$(echo "$raw" | sed -n 's/.*"profile\.blockedAppList": *\(\[[^]]*\]\).*/\1/p')
    src=configd
    if [ -z "$list" ]; then
        cc=$(country_check "$raw")
        case "$cc" in
            "ok "*) list="${cc#ok }"; src=country-file; log "configd has no blocked-app list: using LG's country file list" ;;
            *) log "configd said: $(echo "$raw" | tr -s ' ' | cut -c1-240); country file: ${cc#no }"; return 1 ;;
        esac
    fi
    backup_list "$src" "$list"
    lg=$(echo "$list" | sed "s/\"$NUDGE_ID\"//g; s/, *,/,/g; s/\[ *,/[/; s/, *\]/]/")
    inner=$(echo "$lg" | sed 's/^\[ *//; s/ *\]$//')
    if [ -z "$inner" ]; then nudged="[\"$NUDGE_ID\"]"; else nudged="[$inner,\"$NUDGE_ID\"]"; fi
    lsend luna://com.webos.service.config/setConfigs "{\"configs\":{\"profile.blockedAppList\":$nudged}}" >/dev/null || return 1
    $NAP 2
    for _ in 1 2 3; do
        lsend luna://com.webos.service.config/setConfigs "{\"configs\":{\"profile.blockedAppList\":$lg}}" |
            grep -q '"returnValue": *true' && return 0
        $NAP 1
    done
    log "the original blocked-app list could not be written back: the Hearth entry is still in it"
    return 1
}

# Newer firmware ignores that list; there sam rereads one app on a block followed by a release. The release is always
# sent, so an app is never left blocked (a blocked app cannot launch).
sam_reread_app () {
    force=
    grep -q '"forceBlockSystemApp"' "$BLOCK_SCHEMA" 2>/dev/null && force=',"forceBlockSystemApp":false'
    log "sam_reread_app: calling blockSystemApp"
    reply=$(lsend luna://com.webos.applicationManager/blockSystemApp "{\"id\":\"$1\"$force}" | flat)
    log "blockSystemApp said: ${reply:-nothing}"
    if ! echo "$reply" | grep -q '"returnValue": *true'; then
        return 1       # no such method (or refused): nothing was blocked, so there is nothing to wait for
    fi
    # the release is always sent, and tried again if it fails: an app left blocked cannot launch
    for _ in 1 2 3; do
        reply=$(lsend luna://com.webos.applicationManager/releaseBlockSystemApp "{\"id\":\"$1\"}" | flat)
        if echo "$reply" | grep -q '"returnValue": *true'; then
            log "releaseBlockSystemApp said: $reply"
            return 0
        fi
        $NAP 1
    done
    log "releaseBlockSystemApp said: ${reply:-nothing}"
    return 1
}

# Is there a gentle way on this TV: configd's blocked-app list, or sam's own blockSystemApp?
gentle_possible () {
    [ -f "$BLOCK_SCHEMA" ] && return 0
    raw=$(lsend luna://com.webos.service.config/getConfigs '{"configNames":["profile.blockedAppList"]}' | tr -d '\n')
    echo "$raw" | grep -q '"profile\.blockedAppList": *\[' && return 0
    case "$(country_check "$raw")" in "ok "*) return 0 ;; esac
    return 1
}

# May sam be restarted? By the user's say-so, or because the takeover has already needed it (taking it off needs it too).
restart_allowed () { [ -f "$ALLOW_RESTART" ] || [ "$(cat "$METHOD" 2>/dev/null)" = restart ]; }

fg_app () {
    lsend luna://com.webos.applicationManager/getForegroundAppInfo '{}' | tr -d '\n' | sed -n 's/.*"appId": *"\([^"]*\)".*/\1/p'
}

# sam and every unit that requires it, as systemctl lists them on the TV.
sam_units () {
    echo sam.service
    "$SYSTEMCTL" list-dependencies --reverse --plain --no-legend sam.service 2>/dev/null |
        sed -n 's/^[^A-Za-z0-9]*\([A-Za-z0-9@._-]*\.service\)$/\1/p'
}

# sam answers while it is still loading the home screen's tiles, so it counts as back once the launch points read
# the same size three times running.
wait_sam_back () {
    n=0; same=0; last=
    while [ "$n" -lt 30 ]; do
        sig=$(lsend luna://com.webos.applicationManager/listLaunchPoints '{}' | wc -c | tr -d ' ')
        if [ "${sig:-0}" -gt 100 ] && [ "$sig" = "$last" ]; then same=$((same + 1)); else same=0; fi
        last="$sig"
        [ "$same" -ge 2 ] && return 0
        n=$((n + 1))
        $NAP 1
    done
    return 1
}

# A unit that requires sam and was refused a restart (its own limit hit) is started again, so the TV is never left without inputs.
start_failed_dependents () {
    command -v "$SYSTEMCTL" >/dev/null 2>&1 || { command -v initctl >/dev/null 2>&1 && initctl restart eim >/dev/null 2>&1; return 0; }
    for u in $(sam_units); do
        if "$SYSTEMCTL" is-failed --quiet "$u" 2>/dev/null; then
            log "starting $u again"
            "$SYSTEMCTL" reset-failed "$u" >/dev/null 2>&1
            "$SYSTEMCTL" start --no-block "$u" >/dev/null 2>&1
        fi
    done
}

# LG's HDMI input service follows sam's front app only from its own start: after a sam restart it is started again, or the
# input on screen is refused EDID updates (Glasshouse).
hdmi_resubscribe () {
    command -v "$SYSTEMCTL" >/dev/null 2>&1 || return 0
    "$SYSTEMCTL" cat extinput-integration.service >/dev/null 2>&1 || return 0
    "$SYSTEMCTL" restart --no-block extinput-integration.service >/dev/null 2>&1 && log "restarted the HDMI input service"
    return 0
}

# False only where the TV says the saved HDMI input has no signal (Glasshouse's port files); anything else counts as yes.
has_signal () {
    num=$(echo "$1" | sed -n 's/.*hdmi\([1-4]\).*/\1/p')
    [ -n "$num" ] || return 0
    file="$HDMI_PROC/port$((4 - num))/status"
    if [ ! -f "$file" ]; then
        file=
        for f in "$RTK_PROC"/hdmi.p[0-3]; do
            [ -f "$f" ] && grep -q "^[[:space:]]*hwport:[[:space:]]*$num[[:space:]]*$" "$f" && { file="$f"; break; }
        done
        f="$RTK_PROC/hdmi.p$((num - 1))"
        [ -z "$file" ] && [ -f "$f" ] && ! grep -q '^[[:space:]]*hwport:' "$f" && file="$f"
    fi
    [ -n "$file" ] || return 0
    if grep -q '^[[:space:]]*phy_lock_status:' "$file"; then
        grep -q '^[[:space:]]*phy_lock_status:[[:space:]]*1[[:space:]]*$' "$file"
        return
    fi
    if grep -qi 'PHY Lock' "$file"; then
        grep -qi 'PHY Lock\[1\]' "$file"
        return
    fi
    return 0
}

# An HDMI input on screen with a signal (or a TV that does not say): someone is watching it.
watching_hdmi () {
    front=$(fg_app)
    case "$front" in *hdmi[1-4]*) has_signal "$front" ;; *) return 1 ;; esac
}

restore_app () {
    case "$1" in ""|"$LG_HOME"|com.webos.app.screensaver) log "restore: nothing to open again (saved: ${1:-none})"; return 0 ;; esac
    has_signal "$1" || { log "restore: $1 has no signal, not opened again"; return 0; }
    n=0
    while [ "$n" -lt 10 ]; do
        if lsend luna://com.webos.applicationManager/getForegroundAppInfo '{}' | grep -q '"returnValue": *true'; then
            reply=$(lsend luna://com.webos.applicationManager/launch "{\"id\":\"$1\"}" | flat)
            log "opened $1 again (reply: ${reply:-nothing}; in front now: $(fg_app))"
            return 0
        fi
        n=$((n + 1))
        $NAP 1
    done
    log "could not open $1 again"
}

# ---- p52b-2: the black picture after a sam restart (#68), repaired only when it is really there ----
# videooutputd and umediaserver learn the app in front from sam at boot; a sam that was killed can leave them with no app
# ("vssForegroundAppID": "none", black picture). On the reference TV that never happened (Tests 139/140), so this is a rare-case
# net, and a repair must never cut a live HDMI input (Test 139 did). Layers: the restart was ours in this boot, the read before
# it named an app, Hearth is in front, nothing else is a video client, no playback, no saver, the TV is active, the scaler
# names no app twice in a row after a settle wait, and a blocker seen at any later step stops it. One repair per boot; a repair
# that did not help (or never finished) switches the repair off for good (file repair-off).
rlog () {
    log "repair: $*"
    echo "$(date '+%Y-%m-%d %H:%M:%S') up=$(cut -d. -f1 "$UPTIME_FILE" 2>/dev/null) $*" >> "$REPAIR_LOG" 2>/dev/null
    [ "$(wc -l < "$REPAIR_LOG" 2>/dev/null | tr -d ' ')" -gt 300 ] 2>/dev/null &&
        { tail -n 150 "$REPAIR_LOG" > "$REPAIR_LOG.new" 2>/dev/null && cat "$REPAIR_LOG.new" > "$REPAIR_LOG"; rm -f "$REPAIR_LOG.new"; }
    return 0
}

# app: the MAIN part of the scaler answer names an app; none: it names none or an empty id; unknown: no answer
scaler_state () {
    s=$(lsend "$SCALER_URI" '{}' | tr -d '\n')
    [ -z "$s" ] && { echo unknown; return; }
    if echo "$s" | sed 's/.*"main"//' | grep -q -E '"vssForegroundAppI[dD]"[[:space:]]*:[[:space:]]*"(none)?"'; then echo none; else echo app; fi
}

power_state () { lsend "$POWER_URI" '{}' | tr -d '\n' | sed -n 's/.*"state"[^"]*"\([^"]*\)".*/\1/p' | head -n 1; }

# Prints why the picture path must not be touched now, or nothing when it may be. Any answer that is missing blocks.
repair_blocker () {
    f=$(fg_app)
    [ -z "$f" ] && { echo "app-in-front-unknown"; return; }
    [ "$f" = "$LAUNCHER_ID" ] || { echo "in-front:$f"; return; }
    ps=$(power_state)
    [ -z "$ps" ] && { echo "power-state-unknown"; return; }
    [ "$ps" = Active ] || { echo "power:$ps"; return; }
    st=$(lsend "$VSTATUS_URI" '{}' | tr -d '\n')
    [ -z "$st" ] && { echo "video-status-unknown"; return; }
    cl=$(echo "$st" | sed -n 's/.*"clients" *: *\[\([^]]*\)\].*/\1/p' | grep -o '"appId" *: *"[^"]*"' | sed 's/.*: *"//; s/"$//' | grep -v -x "$LAUNCHER_ID" | grep -v '^$' | head -n 1)
    [ -n "$cl" ] && { echo "video-client:$cl"; return; }
    if echo "$st" | tr '}' '\n' | grep '"sink" *: *"MAIN"' | grep -q '"connected" *: *true'; then echo "playing"; return; fi
}

repair_snap () { rlog "$1: scaler $2, in front $(fg_app), power $(power_state), blocker: $(repair_blocker)"; }

# called at the start of a sam restart: the read to compare with, and the mark that the restart is ours
restart_mark () {
    pre=$(scaler_state)
    printf 'pre=%s\nup=%s\nat=%s\n' "$pre" "$(cut -d. -f1 "$UPTIME_FILE" 2>/dev/null)" "$(date '+%H:%M:%S')" > "$RESTART_MARK" 2>/dev/null
    rlog "sam restart ahead: scaler read before it: $pre"
}

repair_start () {
    if [ -n "$DRY_RUN" ]; then repair_job; else ( { fdclean; exec nohup sh "$0" repairjob; } >/dev/null 2>&1 </dev/null & ); fi
}

# one step of the ladder: restart a unit, wait, read again. Prints ok (the scaler names an app now), still, or stop:<why>
repair_step () {   # repair_step <unit> <seconds>
    why=$(repair_blocker)
    [ -n "$why" ] && { rlog "$1: not restarted, $why"; echo "stop:$why"; return; }
    if "$SYSTEMCTL" restart "$1.service" >/dev/null 2>&1 </dev/null; then rlog "$1 restarted"; else rlog "$1: restart failed"; fi
    $NAP "$2"
    r=$(scaler_state)
    rlog "after $1: scaler $r"
    [ "$r" = app ] && echo ok || echo still
}

repair_job () {
    [ -f "$REPAIR_OFF" ] && { rlog "no repair: switched off after an earlier repair that did not work"; return 0; }
    [ -f "$REPAIR_DONE" ] && { rlog "no repair: one was already tried in this boot"; return 0; }
    [ -f "$RESTART_MARK" ] || { rlog "no repair: no sam restart of ours in this boot"; return 0; }
    alive "$REPAIR_PID" && { rlog "no repair: another repair check is running"; return 0; }
    echo $$ > "$REPAIR_PID"
    pre=$(sed -n 's/^pre=//p' "$RESTART_MARK" | head -n 1)
    [ "$pre" = app ] || { rlog "no repair: the scaler read before the restart was '${pre:-none}', not an app"; rm -f "$REPAIR_PID"; return 0; }
    $NAP "$REPAIR_SETTLE"
    r1=$(scaler_state)
    repair_snap "first read" "$r1"
    [ "$r1" = none ] || { rlog "no repair needed: scaler $r1"; rm -f "$REPAIR_PID"; return 0; }
    why=$(repair_blocker); [ -z "$why" ] || { rlog "no repair: $why"; rm -f "$REPAIR_PID"; return 0; }
    $NAP 5
    r2=$(scaler_state)
    repair_snap "second read" "$r2"
    [ "$r2" = none ] || { rlog "no repair needed: scaler $r2 on the second read"; rm -f "$REPAIR_PID"; return 0; }
    why=$(repair_blocker); [ -z "$why" ] || { rlog "no repair: $why"; rm -f "$REPAIR_PID"; return 0; }
    command -v "$SYSTEMCTL" >/dev/null 2>&1 || { rlog "no repair: no systemctl on this TV"; rm -f "$REPAIR_PID"; return 0; }
    # from here a repair is tried: once per boot, and if it does not finish or does not help, never again
    : > "$REPAIR_DONE"; : > "$REPAIR_TRY"
    rlog "the scaler names no app twice after our sam restart (it named one before): repairing, videooutputd first"
    res=$(repair_step videooutputd 3)
    case "$res" in
        stop:*) rm -f "$REPAIR_TRY" "$REPAIR_PID"; rlog "stopped before the end ($res): the repair stays on for the next restart"; return 0 ;;
        ok) ;;
        *) res=$(repair_step umediaserver 4)
           case "$res" in stop:*) rm -f "$REPAIR_TRY" "$REPAIR_PID"; rlog "stopped before the end ($res): the repair stays on for the next restart"; return 0 ;; esac ;;
    esac
    if [ "$res" = ok ]; then
        rlog "repaired: the scaler names an app again"
    else
        : > "$REPAIR_OFF"
        rlog "did not help: the scaler still names no app; the repair is switched off for good (restart the TV)"
    fi
    rm -f "$REPAIR_TRY" "$REPAIR_PID"
    keep_log
    return 0
}

# at the start of a boot: a repair that never finished (TV power-cycled in the middle) switches the repair off
repair_boot_check () {
    [ -f "$REPAIR_TRY" ] || return 0
    : > "$REPAIR_OFF"; rm -f "$REPAIR_TRY"
    rlog "the last repair never finished: the repair is switched off for good"
}

# Restarts sam (Glasshouse's way, apps.js restartSamNow): systemd limits restarts to 5 in 10 s, so the counters are cleared
# first; the AirPlay helper ignores a polite stop and would hold the restart up for 90 s, so it is killed; sam is killed
# outright and systemd starts it again within a second.
sam_restart () {
    saved=$(fg_app)
    log "restarting sam (the app in front was: ${saved:-unknown})"
    restart_mark
    # at boot, set before the first restart too: one that leaves the TV black is then not repeated at the next start
    [ -n "$BOOTING" ] && : > "$BOOT_ATTEMPT"
    keep_log
    # the watcher's subscription dies with sam; a fresh one is started once sam is back and Hearth is in place (take_inner)
    stop_watcher
    if command -v "$SYSTEMCTL" >/dev/null 2>&1; then
        "$SYSTEMCTL" reset-failed $(sam_units | tr '\n' ' ') >/dev/null 2>&1
        "$KILLALL" -9 LunaExecutable >/dev/null 2>&1
        "$SYSTEMCTL" kill -s 9 sam.service >/dev/null 2>&1 || "$SYSTEMCTL" restart --no-block sam >/dev/null 2>&1
    elif command -v initctl >/dev/null 2>&1; then
        initctl restart sam >/dev/null 2>&1 || pkill -9 -x sam >/dev/null 2>&1
    else
        pkill -9 -x sam >/dev/null 2>&1
    fi
    $NAP 1
    wait_sam_back || log "sam did not settle in time"
    start_failed_dependents
    hdmi_resubscribe
    restore_app "$saved"
    # p36: what is in front a moment later? (a log line only; shows whether LG Home or Hearth replaced the app)
    $NAP 3
    log "restart done: in front 3 s after restoring: $(fg_app) (saved: ${saved:-none})"
    keep_log
    repair_start
}

# Makes sam report web or native for LG Home: gently where the TV allows, by restarting sam only where the user allowed it.
reread () {   # reread web|native
    want="$1"
    [ "$(sam_type)" = "$want" ] && return 0
    if gentle_possible; then
        log "reread($want): gentle_possible=yes, starting sam_nudge"
        if sam_nudge; then
            wait_for "$want" && return 0
            log "the blocked-app list nudge did not make sam report $want"
        else
            log "no usable blocked-app list on this TV"
        fi
        log "reread($want): starting sam_reread_app"
        if sam_reread_app "$LG_HOME"; then
            wait_for "$want" && return 0
            log "the block and release did not make sam report $want"
        fi
        reply=$(lsend luna://com.webos.applicationManager/scan '{}' | flat)
        log "scan said: ${reply:-nothing}"
        if echo "$reply" | grep -q '"returnValue": *true'; then
            wait_for "$want" 8 && return 0
            log "scan did not make sam report $want"
        fi
    else
        log "this TV has no gentle way to make sam read LG Home again (no blocked-app list, no blockSystemApp)"
    fi
    if [ "$want" = web ] && [ -n "$AUTO" ] && [ -f "$RESTART_MARK" ]; then
        log "sam was already restarted in this boot: not again by itself"
    elif [ "$want" = web ] && [ -n "$AUTO" ] && restart_allowed && watching_hdmi; then
        DEFERRED=1
        log "an HDMI input is on screen: sam is not restarted now, the next time Hearth opens does it"
    elif restart_allowed; then
        sam_restart
        if wait_for "$want" 20; then
            if [ "$want" = web ]; then echo restart > "$METHOD"; else rm -f "$METHOD"; fi
            return 0
        fi
        log "sam did not report $want after being restarted"
    fi
    return 1
}

# At boot configd may not answer yet, and without its answer the gentle way looks missing. Wait for it a while; if it
# stays silent the take goes on as before.
wait_configd () {
    [ -f "$BLOCK_SCHEMA" ] && { log "wait_configd: block schema present, skipped"; return 0; }
    log "wait_configd: waiting for configd"
    n=0
    while [ "$n" -lt "$CONFIG_WAIT" ]; do
        r=$(lsend luna://com.webos.service.config/getConfigs '{"configNames":["profile.blockedAppList"]}' | tr -d '\n')
        case "$r" in
            *"does not exist"*) ;;
            *'"returnValue"'*) log "wait_configd: answered after $n s"; return 0 ;;
        esac
        n=$((n + 1))
        $NAP 1
    done
    log "configd did not answer in $CONFIG_WAIT s: going on"
    return 1
}

# What this TV's sam and configd look like, written to the log so a refusal can be understood.
probe () {
    log "probe ($1): getAppInfo said: $(lsend luna://com.webos.applicationManager/getAppInfo "{\"id\":\"$LG_HOME\"}" | flat)"
    log "probe ($1): this folder's appinfo type: $(grep -o '"type"[^,]*' "$APP_DIR/appinfo.json" 2>/dev/null | head -1)"
    log "probe ($1): sam schemas: $(ls /etc/palm/schemas/sam 2>&1 | tr '\n' ' ' | cut -c1-300)"
    log "probe ($1): systemctl: $(command -v systemctl || echo none), initctl: $(command -v initctl || echo none)"
    log "probe ($1): processes: $(ps 2>/dev/null | grep -i '[s]am\|[W]ebAppMgr' | head -4 | tr -s ' ' | tr '\n' '|' | cut -c1-300)"
}

# LG Home's own process(es), found before the shim exists so the shim's page can never be mistaken for it.
lg_home_pids () {
    # H2: one grep picks the few processes that name LG Home; a `tr` for every process took many seconds at start-up
    for f in $(grep -l "$LG_HOME" "$PROC"/[0-9]*/cmdline 2>/dev/null); do
        d="${f%/cmdline}"
        pid="${d##*/}"
        [ "$pid" = "$$" ] && continue
        cmd=$(tr '\0' ' ' < "$d/cmdline" 2>/dev/null) || continue
        case "$cmd" in
            *WebAppMgr*|*luna-send*|*takeover.sh*|*grep*|*pgrep*|*pkill*) continue ;;
            *"$LG_HOME "*|*"$LG_HOME/"*) echo "$pid" ;;
        esac
    done
}

# The shim: opens Hearth whenever the TV opens "LG Home".
stage () {
    mkdir -p "$STAGE" || return 1
    cp "$DIR/shim.html" "$STAGE/index.html" || return 1
    cp "$LAUNCHER/icon.png" "$STAGE/icon.png" 2>/dev/null
    cp "$LAUNCHER/largeIcon.png" "$STAGE/largeIcon.png" 2>/dev/null
    cat > "$STAGE/appinfo.json" <<'APPINFO'
{
  "id": "com.webos.app.home",
  "version": "1.0.0",
  "vendor": "hearth",
  "type": "web",
  "main": "index.html",
  "title": "Home",
  "icon": "icon.png",
  "largeIcon": "largeIcon.png",
  "iconColor": "#000000",
  "bgColor": "#000000",
  "resolution": "1920x1080",
  "visible": false,
  "disableBackHistoryAPI": true,
  "transparent": false,
  "appCategory": ["home"]
}
APPINFO
}

do_umount () {
    n=0
    while is_mounted && [ "$n" -lt 4 ]; do
        "$UMOUNT" "$APP_DIR" 2>>"$LOG" || "$UMOUNT" -l "$APP_DIR" 2>>"$LOG"
        n=$((n + 1))
    done
    if is_mounted; then return 1; fi
    return 0
}

lock () {
    if [ -f "$LOCK" ]; then
        other=$(cat "$LOCK" 2>/dev/null)
        if [ -n "$other" ] && [ "$other" != "$$" ] && kill -0 "$other" 2>/dev/null; then return 1; fi
    fi
    echo "$$" > "$LOCK"
    return 0
}
unlock () { rm -f "$LOCK"; }

# LG Home back in its own place: unmount, make sam read LG's manifest, and only then close the shim's page.
# (Changing the app's type under a running instance leaves the TV with a black screen, so the page goes last.)
put_back () {
    stop_watcher
    foreign_mount && { log "another app holds LG Home's place: left alone"; return 1; }
    do_umount || { log "the mount is held: LG Home could not be put back"; return 1; }
    if reread native; then
        lsend luna://com.palm.webappmanager/killApp "{\"appId\":\"$LG_HOME\"}" >/dev/null
        log "LG Home is back in its place"
        return 0
    fi
    log "sam still reports the shim after unmounting: restart the TV to finish"
    return 1
}

# Hearth in LG Home's place. Prints one result word.
take_inner () {
    [ -f "$LAUNCHER/appinfo.json" ] || { log "Hearth is not installed: leaving LG Home alone"; echo launcher-missing; return 2; }
    [ -f "$DIR/shim.html" ] || { log "shim.html is missing"; echo files-missing; return 4; }
    stage || { log "could not write the shim"; echo failed; return 1; }
    if foreign_mount; then log "another app holds LG Home's place: nothing was changed"; echo sam-refused; return 3; fi
    if is_mounted && [ "$(sam_type)" = web ]; then start_watcher; echo applied; return 0; fi
    if ! gentle_possible && ! restart_allowed; then
        log "this TV can only do it by restarting sam, which has not been allowed: nothing was changed"
        echo needs-restart
        return 6
    fi
    log "take: files staged, looking for LG Home's process"
    pids=$(lg_home_pids)
    log "take: process look done (${pids:-none})"
    [ "$BOOTING" = 1 ] || probe before
    if ! is_mounted; then
        "$MOUNT" --bind "$STAGE" "$APP_DIR" 2>>"$LOG"
        is_mounted || { log "the mount did not take"; echo failed; return 1; }
    fi
    if reread web; then
        # sam has the shim; now LG's own process can go (where it was in front, the TV opens Home again as the shim)
        [ -n "$pids" ] && $KILL $pids 2>/dev/null
        log "Hearth is in LG Home's place (stopped LG Home: ${pids:-it was not running}; in front: $(fg_app))"
        start_watcher
        echo applied
        return 0
    fi
    if [ -n "$DEFERRED" ]; then
        put_back
        # the watcher went with the undo: without it Home would not open Hearth, and nothing would finish the job
        start_watcher
        echo deferred
        return 7
    fi
    log "sam did not take the shim as LG Home: undoing"
    probe refused
    put_back
    probe after-undo
    echo sam-refused
    return 3
}

take () {
    lock || { echo busy; return 5; }
    take_inner
    rc=$?
    unlock
    return $rc
}

last_word () { tail -n 1; }

alive () { [ -f "$1" ] && other=$(cat "$1" 2>/dev/null) && [ -n "$other" ] && kill -0 "$other" 2>/dev/null; }

start_watcher () {
    alive "$WATCH_PID" && return 0
    log "starting the watcher"
    [ -n "$DRY_RUN" ] && return 0
    ( { fdclean; exec nohup sh "$0" watch; } >/dev/null 2>&1 </dev/null & )
}

# (a stop request is only noticed when the command it is waiting for ends, so the watcher and its children are killed outright)
stop_watcher () {
    pid=$(cat "$WATCH_PID" 2>/dev/null)
    if [ -n "$pid" ]; then
        pkill -9 -P "$pid" 2>/dev/null
        kill -9 "$pid" 2>/dev/null
    fi
    rm -f "$WATCH_PID"
}

open_hearth () {
    "$LUNA" -n 1 luna://com.webos.applicationManager/launch "{\"id\":\"$LAUNCHER_ID\",\"params\":{}}" 2>/dev/null
}

is_launcher_report () {
    case "$1" in
        *"\"appId\":\"$LAUNCHER_ID\""*|*"\"appId\": \"$LAUNCHER_ID\""*) return 0 ;;
    esac
    return 1
}

is_home_report () {
    case "$1" in
        *'"appId":"com.webos.app.home"'*|*'"appId": "com.webos.app.home"'*) return 0 ;;
    esac
    return 1
}

# One report from the TV about the app in front. The launch comes first, so the hand-over is as quick as it can be.
home_seen=0
last_open=0
watch_report () {
    case "$1" in
        *'"appId"'*) ;;
        *) return ;;                                   # not a report about the app in front
    esac
    if ! is_home_report "$1"; then home_seen=0; return; fi
    now="${FAKE_NOW:-$(date +%s)}"
    # a repeat report while it is still in front: not again at once
    if [ "$home_seen" = 1 ] && [ $((now - last_open)) -lt "$DEBOUNCE_S" ]; then return; fi
    home_seen=1
    [ -f "$LAUNCHER/appinfo.json" ] || { log "watch: Hearth is not installed: switching the takeover off"; ( sh "$0" off >/dev/null 2>&1 & ); return; }
    touch "$MARK"
    if is_mounted; then
        open_hearth >/dev/null
        last_open="$now"
        log "watch: the stand-in is in front: asked for Hearth"
        # (only where the stand-in is in place: before that this is the helper's job, and LG Home in front is no failure)
        if [ -z "$DRY_RUN" ]; then ( { fdclean; exec nohup sh "$0" verify; } >/dev/null 2>&1 </dev/null & ); fi
    else
        lsend luna://com.webos.applicationManager/closeByAppId "{\"id\":\"$LG_HOME\"}" >/dev/null
        open_hearth >/dev/null
        last_open="$now"
        log "watch: LG Home is in front (the stand-in is not in place yet): closed LG Home and asked for Hearth"
    fi
}

cmd_watch () {
    if alive "$WATCH_PID" && [ "$other" != "$$" ]; then exit 0; fi
    echo "$$" > "$WATCH_PID"
    trap 'pkill -P $$ 2>/dev/null; rm -f "$WATCH_PID"; exit 0' TERM INT
    log "watcher started (pid $$, $(fdnote))"
    quick=0
    while [ -f "$FLAG" ]; do
        started=$(date +%s)
        "$LUNA" -i "$FRONT_URI" '{"subscribe":true}' 2>/dev/null | while IFS= read -r report; do watch_report "$report"; done
        [ -n "$DRY_RUN" ] && break
        if [ $(( $(date +%s) - started )) -lt 5 ]; then quick=$((quick + 1)); else quick=0; fi
        if [ "$quick" -ge 2 ]; then
            log "watch: the subscription keeps ending: asking once a second instead"
            while [ -f "$FLAG" ]; do
                watch_report "$(lsend "$FRONT_URI" '{}')"
                sleep 1
            done
        fi
        sleep 1
    done
    log "watcher stopped"
    rm -f "$WATCH_PID"
}

# After Hearth was asked for: has it shown itself? It must touch the alive file after the mark, as under the release helper:
# the TV can report an app in front when its process has been closed, which is a black screen, so "something other than
# LG Home is in front" is not proof. If not, ask again; on the third ask Hearth is closed first, so it starts afresh.
# Hearth can take 20 s to load on a slow TV, so it is given time: six more asks, six seconds apart. Then the takeover
# is switched off, so a TV is never left on a black screen for good.
cmd_verify () {
    if alive "$VERIFY_PID" && [ "$other" != "$$" ]; then exit 0; fi
    echo "$$" > "$VERIFY_PID"
    [ -f "$MARK" ] || touch "$MARK"
    n=0
    while [ "$n" -le 6 ]; do
        $NAP 6
        if [ -f "$ALIVE" ] && [ "$ALIVE" -nt "$MARK" ]; then rm -f "$VERIFY_PID"; exit 0; fi   # Hearth has shown itself
        front=$(lsend "$FRONT_URI" '{}')
        if ! is_home_report "$front" && ! is_launcher_report "$front"; then rm -f "$VERIFY_PID"; exit 0; fi   # another app is in front
        [ "$n" -eq 6 ] && break
        n=$((n + 1))
        if is_home_report "$front"; then where="the stand-in"; else where="Hearth, reported in front"; fi
        log "verify: Hearth has not shown itself ($where is in front): asking again ($n of 6)"
        if [ "$n" -eq 3 ]; then
            log "verify: closing Hearth so it starts afresh"
            lsend luna://com.webos.applicationManager/closeByAppId "{\"id\":\"$LAUNCHER_ID\"}" >/dev/null
            $NAP 1
        fi
        touch "$MARK"
        open_hearth >/dev/null
    done
    log "verify: Hearth did not show itself after six more tries: switching the takeover off"
    keep_log
    rm -f "$VERIFY_PID"
    sh "$0" off >/dev/null 2>&1
}

cmd_on () {
    [ -f "$LAUNCHER/appinfo.json" ] || { echo launcher-missing; return 2; }
    [ -f "$DIR/shim.html" ] || { echo files-missing; return 4; }
    : > "$FLAG"
    result=$(take | last_word)
    case "$result" in
        applied)
            mkdir -p "$(dirname "$LINK")" 2>/dev/null
            ln -sf "$DIR/takeover.sh" "$LINK" 2>/dev/null || log "could not add the start-at-boot link"
            ;;
        busy) ;;
        *) rm -f "$FLAG" "$LINK" ;;
    esac
    echo "$result"
}

stop_guard () {
    pid=$(cat "$GUARD_PID" 2>/dev/null)
    [ -n "$pid" ] && [ "$pid" != "$$" ] && kill "$pid" 2>/dev/null
    rm -f "$GUARD_PID"
}

cmd_off () {
    log "off: switching the takeover off"
    keep_log
    stop_guard
    stop_watcher
    rm -f "$FLAG" "$LINK"
    if lock; then
        if is_mounted; then put_back; fi
        unlock
    else
        log "off: another run holds the lock; waiting"
        $NAP 5
        if is_mounted; then put_back; fi
    fi
    list_restore
    echo removed
}

# LG's own Home is wanted: put it back now, and take the place again once LG Home has been left.
cmd_stock () {
    if [ "$(cat "$METHOD" 2>/dev/null)" = restart ]; then
        log "stock: LG Home can only be put back by restarting sam again; not done"
        echo unsupported
        return 0
    fi
    stop_guard
    stop_watcher
    if is_mounted; then
        lock || { echo busy; return 5; }
        put_back
        unlock
    fi
    if [ -z "$DRY_RUN" ]; then ( { fdclean; exec nohup sh "$0" guard; } >/dev/null 2>&1 </dev/null & ); fi
    echo stock
}

# Waits for LG Home to have been in front and left again (or 90 s), then takes the place again.
cmd_guard () {
    echo "$$" > "$GUARD_PID"
    AUTO=1
    trap 'rm -f "$GUARD_PID"; exit 0' TERM INT
    seen=0; waited=0
    while [ -f "$FLAG" ]; do
        front=$(lsend luna://com.webos.applicationManager/getForegroundAppInfo '{}' | tr -d '\n')
        case "$front" in
            *"\"appId\": \"$LG_HOME\""*|*"\"appId\":\"$LG_HOME\""*) seen=1 ;;
            *)
                if [ "$seen" = 1 ] || [ "$waited" -ge 90 ]; then
                    $NAP 1
                    result=$(take | last_word)
                    log "guard: LG Home was left: $result"
                    break
                fi
                ;;
        esac
        $NAP 2
        waited=$((waited + 2))
        [ -n "$DRY_RUN" ] && [ "$waited" -ge 8 ] && break
    done
    rm -f "$GUARD_PID"
}

cmd_apply () {
    [ -f "$FLAG" ] || { echo off; return 0; }
    # at once, whatever else is decided below: from now on Home opens Hearth (with a flash of LG Home until the stand-in is in place)
    start_watcher
    if alive "$BOOT_PID"; then echo busy; return 0; fi
    AUTO=1
    if [ -L "$LINK" ] && [ "$(cat "$METHOD" 2>/dev/null)" = restart ] && ! is_mounted; then
        up=$(cut -d. -f1 "$UPTIME_FILE" 2>/dev/null)
        # the start-up hook is about to do it; restarting sam this early in a start would be asking for trouble
        if [ "${up:-999}" -lt 120 ]; then echo busy; return 0; fi
    fi
    take
    rc=$?
    # a refused take undoes itself and stops the watcher on the way: start it again, or Home would no longer open Hearth
    case "$rc" in 3|6) start_watcher ;; esac
    return $rc
}

boot_job () {
    if alive "$BOOT_PID"; then log "boot: a boot job is already running ($other)"; return 0; fi
    echo "$$" > "$BOOT_PID"
    trap 'rm -f "$BOOT_PID"; exit 0' TERM INT
    log "boot job started ($(fdnote))"
    # Where this needs sam restarted, a start-up that never finishes (the TV left black and power-cycled) is not repeated:
    # the mark is only taken off once the take has come back, healthy or not.
    [ "$(cat "$METHOD" 2>/dev/null)" = restart ] && : > "$BOOT_ATTEMPT"
    AUTO=1
    BOOTING=1
    wait_configd
    n=0; waited=0; tries=0
    while [ "$n" -lt 2 ]; do
        tries=$((tries + 1))
        result=$(take | last_word)
        log "boot, try $tries: $result"
        keep_log
        case "$result" in applied|launcher-missing|files-missing|needs-restart|deferred) break ;; esac
        if [ "$result" = busy ]; then
            [ "$waited" -ge 15 ] && break
            waited=$((waited + 3))
            $NAP 3
            continue
        fi
        n=$((n + 1))
        [ "$n" -lt 2 ] && $NAP 15
    done
    rm -f "$BOOT_ATTEMPT" "$BOOT_PID"
    # not in place (this TV would not take it): the watcher still works as the release build's helper does
    case "$result" in applied) ;; *) [ -f "$FLAG" ] && [ -f "$LAUNCHER/appinfo.json" ] && start_watcher ;; esac
    keep_log
}

cmd_boot () {
    [ -f "$FLAG" ] || exit 0
    # a start-up job that is still running owns boot-attempt: it must not be read as an unfinished start
    if alive "$BOOT_PID"; then log "boot: a boot job is already running ($other)"; exit 0; fi
    if [ -f "$BOOT_ATTEMPT" ]; then
        log "boot: the last start-up takeover was not seen to finish, so it is switched off (LG Home stays)"
        rm -f "$BOOT_ATTEMPT" "$FLAG" "$LINK" "$METHOD"
        exit 0
    fi
    log "boot: Hearth takes LG Home's place"
    repair_boot_check
    start_watcher
    # a block cut short in an earlier run would leave LG Home unable to launch
    lsend luna://com.webos.applicationManager/releaseBlockSystemApp "{\"id\":\"$LG_HOME\"}" >/dev/null
    if [ -n "$DRY_RUN" ]; then boot_job; else ( { fdclean; exec nohup sh "$0" bootjob; } >/dev/null 2>&1 </dev/null & ); fi
}

# Hearth's own early call (G3): once per start of the TV, only in its first two minutes, never where sam has to be restarted
# (those TVs keep to the start-up folder and its boot-attempt guard).
cmd_early () {
    [ -f "$FLAG" ] || exit 0
    up=$(cut -d. -f1 "$UPTIME_FILE" 2>/dev/null)
    [ "${up:-999}" -lt 120 ] || exit 0
    [ "$(cat "$METHOD" 2>/dev/null)" != restart ] || exit 0
    is_mounted && exit 0
    ( set -C; : > "$EARLY_MARK" ) 2>/dev/null || exit 0
    cmd_boot
}

cmd_status () {
    [ -f "$FLAG" ] && echo enabled
    is_mounted && echo mounted
    [ "$(sam_type)" = web ] && echo web
    [ -L "$LINK" ] && echo linked
    alive "$WATCH_PID" && echo watching
    [ -f "$ALLOW_RESTART" ] && echo restart-allowed
    [ "$(cat "$METHOD" 2>/dev/null)" = restart ] && echo restart-used
    [ -f "$REPAIR_OFF" ] && echo repair-off
    true
}

cmd_diagnose () {
    {
    echo "== time"; date
    echo "== files"; ls -l "$DIR" "$STAGE" 2>&1
    echo "== switched on (flag file)?"; ls -l "$FLAG" 2>&1
    echo "== start-at-boot link"; ls -l "$LINK" 2>&1
    echo "== restart allowed / method used / start-up attempt pending"; ls -l "$ALLOW_RESTART" "$METHOD" "$BOOT_ATTEMPT" 2>&1
    echo "== mounted over LG Home's folder?"; grep " $APP_DIR " "$MOUNTS" || echo "no"
    echo "== what sam has for LG Home (type web = the shim)"; lsend luna://com.webos.applicationManager/getAppInfo "{\"id\":\"$LG_HOME\"}"
    echo "== LG Home process(es) (should be none while the shim has the place)"; lg_home_pids
    echo "== app in front"; lsend luna://com.webos.applicationManager/getForegroundAppInfo '{}'
    echo "== is Hearth installed?"; ls "$LAUNCHER" 2>&1 | head -5
    echo "== the watcher that opens Hearth (pid file; should be alive while the takeover is on)"; cat "$WATCH_PID" 2>&1; alive "$WATCH_PID" && echo alive || echo "not running"
    echo "== the guard (runs only after 'LG Home' was chosen in Hearth)"; cat "$GUARD_PID" 2>&1
    echo "== picture repair (repair-off present = switched off for good) and its log"; ls -l "$REPAIR_OFF" "$REPAIR_TRY" 2>&1; tail -n 40 "$REPAIR_LOG" 2>&1
    echo "== log"; tail -n 60 "$LOG" 2>&1
    echo "== end"
    } 2>&1 | tee /tmp/launcher-takeover-diagnose.txt
}

case "${1:-boot}" in
    on) cmd_on ;;
    off) cmd_off ;;
    apply) cmd_apply ;;
    stock) cmd_stock ;;
    boot) cmd_boot ;;
    early) cmd_early ;;
    bootjob) boot_job ;;
    repairjob) repair_job ;;
    guard) cmd_guard ;;
    watch) cmd_watch ;;
    verify) cmd_verify ;;
    status) cmd_status ;;
    diagnose) cmd_diagnose ;;
    *) echo "usage: takeover.sh on|off|apply|stock|status|diagnose|boot"; exit 1 ;;
esac
