#!/bin/sh
# Hearth passive Home key reader (extra method; Settings -> System -> Remote control; 2.2.1 p35). Written to the TV by the launcher
# (rooted TVs only); nothing to copy by hand.
# What it does: starts public/tools/homekeybridge.py (shipped inside Hearth's folder), which READS /dev/input/event* without grabbing
# and opens Hearth when Home (125, 172, 773) is pressed. LG's own Home bar still shows (nothing is swallowed). A start-up link makes it
# start with the TV. Off stops the reader and removes the link and this folder.
# Usage: sh passivehome.sh apply on|off    turn it on or off (off removes everything)
#        sh passivehome.sh status          print on=, reader=, linked=, python=
#        sh passivehome.sh [boot]          what the start-up link runs (starts the reader in the background)
#        sh passivehome.sh run             the work itself (foreground, ends after starting the reader)

DIR="${DIR:-/media/developer/launcher-passivehome}"
LINK="${LINK:-/var/lib/webosbrew/init.d/53-launcher-passivehome}"
LAUNCHER_ID="${LAUNCHER_ID:-tld.my.customlauncher}"
APPS="${APPS:-/media/developer/apps/usr/palm/applications}"
LAUNCHER="${LAUNCHER:-$APPS/$LAUNCHER_ID}"
PY="${PY:-$LAUNCHER/tools/homekeybridge.py}"
NAP="${NAP:-sleep}"                      # tests set it to "true" so nothing waits
LOG="${LOG:-/tmp/hearth-passive-reader.log}"
PIDFILE="${PIDFILE:-/tmp/hearth-passive-reader.pid}"

log () { { read _up _ < /proc/uptime; } 2>/dev/null; echo "$(date '+%H:%M:%S') up=${_up%%.*}s passivehome: $*" >> "$LOG"; }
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

find_python () {                         # webOS 3 has python 2; later TVs may have only python3 or none (unverified)
    for _c in python python3; do
        command -v "$_c" >/dev/null 2>&1 && { echo "$_c"; return 0; }
    done
    return 1
}

is_on () { [ -f "$DIR/on" ]; }

hearth_gone () {                         # Hearth is gone only when the apps folder is there and our appinfo.json is not (checked twice)
    [ -f "$LAUNCHER/appinfo.json" ] && return 1
    $NAP 2
    [ -f "$LAUNCHER/appinfo.json" ] && return 1
    [ -d "$APPS" ] && [ ! -f "$LAUNCHER/appinfo.json" ]
}

reader_pid () {
    _p=$(cat "$PIDFILE" 2>/dev/null)
    [ -n "$_p" ] && kill -0 "$_p" 2>/dev/null && grep -q homekeybridge "/proc/$_p/cmdline" 2>/dev/null && { echo "$_p"; return 0; }
    return 1
}

stop_reader () {
    _p=$(reader_pid) && kill "$_p" 2>/dev/null
    rm -f "$PIDFILE"
}

start_reader () {
    _py=$(find_python) || { log "no python on this TV"; return 1; }
    [ -f "$PY" ] || { log "reader file missing: $PY"; return 2; }
    reader_pid >/dev/null && return 0
    log "starting the reader with $_py ($(fdnote))"
    ( { fdclean; exec nohup "$_py" "$PY"; } >/dev/null 2>&1 </dev/null & )
    return 0
}

remove_all () {
    stop_reader
    rm -f "$LINK"
    rm -rf "$DIR"
}

run () {
    if hearth_gone; then log "Hearth is not installed: removing the reader files"; remove_all; return 0; fi
    is_on || return 0
    start_reader
}

case "${1:-boot}" in
    apply)
        case "$2" in
            off) log "apply: off"; remove_all; echo "result=off"; exit 0 ;;
            on) ;;
            *) echo "result=bad-argument"; exit 1 ;;
        esac
        find_python >/dev/null || { echo "result=no-python"; exit 1; }
        [ -f "$PY" ] || { echo "result=no-reader"; exit 1; }
        mkdir -p "$DIR" || { echo "result=no-folder"; exit 1; }
        echo on > "$DIR/on"
        ln -sf "$DIR/passivehome.sh" "$LINK" 2>/dev/null
        stop_reader
        log "apply: on"
        start_reader
        $NAP 2
        if reader_pid >/dev/null; then echo "result=ok"; else echo "result=not-running"; fi
        ;;
    status)
        if reader_pid >/dev/null; then r=running; else r=stopped; fi
        if [ -L "$LINK" ] || [ -f "$LINK" ]; then k=yes; else k=no; fi
        if find_python >/dev/null; then y=yes; else y=no; fi
        if is_on; then o=yes; else o=no; fi
        echo "on=$o reader=$r linked=$k python=$y"
        ;;
    run) run ;;
    boot) ( { fdclean; exec nohup sh "$0" run; } >/dev/null 2>&1 </dev/null & ) ;;
    *) echo "usage: passivehome.sh apply on|off | status | boot | run"; exit 1 ;;
esac
