# Replace LG Home with a script and SAM

Hearth is mounted in LG Home's own place, so the TV never opens LG Home. The app is a small black page
(`shim.html`) that the TV believes is LG Home (`com.webos.app.home`); it opens Hearth at once.

Files on the TV (written by the launcher, nothing to copy by hand):

| What | Where |
|---|---|
| script, shim page, switched-on flag | `/media/developer/launcher-takeover/` |
| start-at-boot link | `/var/lib/webosbrew/init.d/47-launcher-takeover` |
| the mount | over `/usr/palm/applications/com.webos.app.home` (memory only) |
| log | `/tmp/launcher-takeover.log` (a copy that survives a restart: `/media/developer/launcher-takeover-last.log`) |
| the watcher that opens Hearth (pid) | `/tmp/launcher-takeover-watch.pid` |
| permission to restart the app manager | `/media/developer/launcher-takeover/allow-restart` |
| note that a restart was needed | `/media/developer/launcher-takeover/method` (contains `restart`) |
| a start-up takeover not yet seen to finish | `/media/developer/launcher-takeover/boot-attempt` |
| the original blocked-app list, kept before the first nudge | `/media/developer/launcher-takeover/blocklist-original` |
| the picture repair: its log, "switched off for good", "running" marks | `/media/developer/launcher-takeover/repair.log`, `repair-off`, `repair-try` |

## Restarting the app manager (SAM)

Where the TV has a gentle way to make the TV's app manager (SAM) read the replacement, it is used and SAM is not restarted:
configd's blocked-app list, `blockSystemApp`, or on webOS 7 the country list in
`/var/preferences/com.webos.applicationManager/blockedAppList/` (as Glasshouse does it: the list is written with one extra id and
written back as it was). The original list is kept in `blocklist-original`; switching the method off writes it back if the
extra id is still in configd's list (configd keeps a value written once; whether it can be deleted is not known). Only where
none of that works is SAM restarted, the way Glasshouse does it: systemd's failure counters are cleared, the AirPlay helper
(`LunaExecutable`) is killed, SAM is killed so systemd starts it again, anything that depended on it and was refused a restart is
started, and the app that was in front is opened again. The screen may blink for a few seconds. Switching the method off needs
one more restart.

Choosing the method in Settings is the permission to restart SAM (the launcher writes `allow-restart`). Run by hand
without that file, `takeover.sh on` refuses with `needs-restart` and changes nothing.

How Home opens Hearth: the stand-in page is plain black and has no script, because a web app that carries LG Home's id gets no
answer to Luna calls (every call from its page timed out). A watcher running as root is told by the TV that the stand-in is in
front and opens Hearth. It is started as early as possible, before the mount exists, where it works like the helper script;
it is stopped before SAM is restarted and started afresh after. Hearth marks itself alive (`/tmp/launcher-alive`) whenever it is on
screen, and a checker asks again (closing Hearth first on the third ask) if Hearth was asked for and did not show itself.

Safety nets: with no permission and no gentle way, it refuses up front and changes nothing. If a start-up takeover that needed a
restart never finishes (a black screen, a power-cycle), `boot-attempt` is still there at the next start, and the takeover then
switches itself off and leaves LG Home alone. After six failed asks for Hearth it switches itself off. The "LG Home" tile does
nothing on such a TV (it would need a second restart).

## Picture repair after a SAM restart (issue #68)

A report says that after SAM was killed the video services (`videooutputd`, `umediaserver`) can be left with no app in front: the
picture scaler then names `none` and the picture is black. It never happened on the reference TV (webOS 7.6.0; the scaler kept naming
Hearth after a restart, with or without an HDMI input open), so this is a net for a rare case. After a restart of SAM made by this script
it checks, in a background process, and acts only if every one of these holds:

- the scaler named an app in the read taken just before our restart, and names none on two reads 5 s apart after a 20 s wait;
- Hearth is in front, the TV is active (not standby or saver), no other app or HDMI input is a video client, no video is playing;
- no repair was tried in this boot and the repair was not switched off.

Then it restarts `videooutputd`, reads again, and restarts `umediaserver` only if the scaler still names none. Each step re-checks
the blockers first (an input opened meanwhile stops it, nothing is cut). If the scaler still names none after both, or a repair never
finishes (TV power-cycled in the middle), `repair-off` is written and no repair is tried again. Every decision, also "nothing to repair",
goes to `repair.log` (Hearth: Tests tab, test 144).

## If Home or Back gives a black screen

The stand-in is only a black page ("Opening Hearth..." in grey); it cannot open Hearth itself, because a web app that carries
LG Home's id gets no answer to Luna calls. A watcher running as root does it. Over SSH:

    grep -i 'watch\|verify' /tmp/launcher-takeover.log | tail -n 30
    sh /media/developer/launcher-takeover/takeover.sh diagnose
    luna-send -n 1 luna://com.webos.applicationManager/getForegroundAppInfo '{}'

The diagnose output says whether the watcher is running. To get out of it:

    sh /media/developer/launcher-takeover/takeover.sh off

## If something is stuck: undo over SSH

Log in interactively (`ssh root@<TV-IP>`), then run the commands one level at a time, stopping when the TV is back to normal.

**1. The normal way** (puts LG Home back without restarting anything):

    sh /media/developer/launcher-takeover/takeover.sh off

**2. Look at what is going on** (paste the output when reporting a problem):

    sh /media/developer/launcher-takeover/takeover.sh diagnose

**3. By hand, if the script is missing or does not answer** (does not need luna-send):

    rm -f /var/lib/webosbrew/init.d/47-launcher-takeover
    rm -f /media/developer/launcher-takeover/enabled
    umount /usr/palm/applications/com.webos.app.home || umount -l /usr/palm/applications/com.webos.app.home
    reboot

**4. Black screen and SSH works but nothing else does:** the same as 3 (the reboot restarts sam, which reads LG's own manifest again). The mount is in memory only, so after the
link and flag are gone, any restart gives LG Home back. Order matters: remove the link and flag first, otherwise the
start-at-boot step puts the stand-in back.

**5. No SSH at all:** unplug the TV for 30 seconds. The mount does not survive that, but the start-at-boot link puts
the stand-in back about 25 s after it starts; if Hearth works, use Settings → Options → Replace LG Home with a script and SAM to
switch it off. If Hearth does not open either, the stand-in switches itself off after three failed attempts to open it.

**Remove every trace** (after step 1 or 3):

    rm -rf /media/developer/launcher-takeover
