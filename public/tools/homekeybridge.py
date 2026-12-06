#!/usr/bin/python
# Hearth passive Home key reader (extra method; 2.2.1 p26, reworked in p35). The idea and the key codes follow HomeKeyBridge
# (MIT, tested by its author on a webOS 3.9.3 TV) and Lightkeeper. It only READS /dev/input/event*: it never grabs a device
# and never writes one, so LG's own Home bar still shows. When Home (125, 172 or 773) is pressed it opens Hearth through luna-send.
# Python 2 and 3. Started by src/passivehome/passivehome.sh; log /tmp/hearth-passive-reader.log (capped).

import errno
import os
import re
import select
import signal
import struct
import sys
import time

APP_ID = 'tld.my.customlauncher'
HOME_CODES = (125, 172, 773)
EV_KEY = 1
GUARD_SECONDS = 1.5            # one press never launches twice (also guards two devices that report the same press)
PIDFILE = '/tmp/hearth-passive-reader.pid'
LOGFILE = '/tmp/hearth-passive-reader.log'
LOG_LIMIT = 20000
FOLLOW_SECONDS = 4.0           # p40: after a Home press, watch this long for LG Home coming to the front over Hearth
FOLLOW_STEP = 0.4              # seconds between two looks at the front app (idle cost: none, the watch only runs after a press)
FOLLOW_MAX = 3                 # at most this many extra launches per press
HOME_APP = re.compile(r'"appId"\s*:\s*"com\.webos\.app\.home"')
running = True
last_launch = 0.0
follow_until = 0.0
follow_next = 0.0
follow_count = 0


def log(text):
    try:
        if os.path.exists(LOGFILE) and os.path.getsize(LOGFILE) > LOG_LIMIT:
            os.unlink(LOGFILE)
        f = open(LOGFILE, 'a')
        f.write('%s passive: %s\n' % (time.strftime('%H:%M:%S'), text))
        f.close()
    except Exception:
        pass


def stop(signum, frame):
    global running
    running = False


def already_running():
    try:
        f = open(PIDFILE, 'r')
        pid = int(f.read().strip())
        f.close()
        if pid == os.getpid():
            return False
        f = open('/proc/%d/cmdline' % pid, 'rb')
        cmd = f.read()
        f.close()
        return b'homekeybridge.py' in cmd
    except Exception:
        return False


def launch_now():
    os.system("/usr/bin/luna-send -n 1 -w 2500 "
              "luna://com.webos.applicationManager/launch "
              "'{\"id\":\"%s\"}' >/dev/null 2>&1 &" % APP_ID)


def launch_hearth():
    global last_launch, follow_until, follow_next, follow_count
    now = time.time()
    if now - last_launch < GUARD_SECONDS:
        return
    last_launch = now
    log('Home seen, opening Hearth')
    launch_now()
    # p40: LG handles the same press and puts its Home screen in front a moment later, over Hearth. Watch for that and open Hearth again.
    follow_until = now + FOLLOW_SECONDS
    follow_next = now + FOLLOW_STEP
    follow_count = 0


def lg_home_in_front():
    try:
        f = os.popen("/usr/bin/luna-send -n 1 -w 1000 luna://com.webos.applicationManager/getForegroundAppInfo '{}' 2>/dev/null")
        text = f.read()
        f.close()
        return bool(HOME_APP.search(text))
    except Exception:
        return False


def follow_up():
    global follow_next, follow_count
    now = time.time()
    if follow_until <= 0 or now > follow_until or follow_count >= FOLLOW_MAX:
        return
    if now < follow_next:
        return
    follow_next = now + FOLLOW_STEP
    if lg_home_in_front():
        follow_count += 1
        log('LG Home is in front, opening Hearth again (%d)' % follow_count)
        launch_now()
        follow_next = now + 1.0


def open_devices():
    fds = []
    for i in range(32):
        path = '/dev/input/event%d' % i
        try:
            fds.append((os.open(path, os.O_RDONLY | os.O_NONBLOCK), path))
        except Exception:
            pass
    return fds


def main():
    if already_running():
        return 0
    try:
        f = open(PIDFILE, 'w')
        f.write(str(os.getpid()))
        f.close()
    except Exception:
        pass
    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)

    fds = open_devices()
    log('started, %d input device(s) open: %s' % (len(fds), ' '.join([p.replace('/dev/input/', '') for _, p in fds])))
    if not fds:
        try:
            os.unlink(PIDFILE)
        except OSError:
            pass
        return 1

    while running:
        try:
            ready, _, _ = select.select([fd for fd, _ in fds], [], [], FOLLOW_STEP if follow_until > time.time() else 1.0)
        except select.error as e:
            if e.args and e.args[0] == errno.EINTR:
                continue
            break
        except Exception:
            break
        follow_up()
        for fd in ready:
            try:
                data = os.read(fd, 16)
            except OSError as e:
                if e.errno in (errno.EAGAIN, errno.EINTR):
                    continue
                continue
            except Exception:
                continue
            if len(data) != 16:
                continue
            try:
                tv_sec, tv_usec, typ, code, val = struct.unpack('IIHHi', data)
            except Exception:
                continue
            if typ == EV_KEY and code in HOME_CODES and val == 1:
                launch_hearth()

    for fd, _ in fds:
        try:
            os.close(fd)
        except Exception:
            pass
    try:
        os.unlink(PIDFILE)
    except OSError:
        pass
    log('stopped')
    return 0


if __name__ == '__main__':
    sys.exit(main())
