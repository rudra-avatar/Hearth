# Replace LG Home: the recommended set-up

This page is for a **rooted TV** (see [Root the TV](../guide/rooting.md)). It shows the five settings that, switched on together, make Hearth the screen you always see: when the TV starts, when you press **Home** and when you leave an app. You then never need to see LG's own home screen again.

!!! note
    No root? Hearth cannot take over the Home button by itself. Use [Home button without root (Home Helper)](home-helper.md) instead.

**Words used here**

- **LG Home** is the home screen that comes with the TV.
- **SAM** is the part of the TV that keeps the list of apps and decides what opens when you press Home.
- **The helper** is a small program that waits in the background and opens Hearth when it sees that LG Home came to the front.
- **Flash** means that LG Home is visible for a moment before Hearth opens.

## The five settings

Switch these on, in this order. All of them are in **Settings, System**.

1. **Replace LG Home with SAM** (experimental, in *TV start*). Hearth takes LG Home's place inside the TV itself, so LG Home never shows at all. It was tested on webOS 7. If it does not work on your TV, use **Replace LG Home (helper)** instead (see below).
2. **Map home button** (in *Remote control*). The Home button opens Hearth at once, with no flash.
3. **When the TV turns on, open...** (in *TV start*). Choose Hearth, so the TV starts in Hearth. On some webOS 3 TVs that also applies when the TV is woken by HDMI-CEC or the network.
4. **Keep Hearth ready** (experimental, in *Memory*). Hearth stays in the TV's memory, so it appears immediately.
5. **LG preloaded apps** (optional, in *Memory*). LG keeps many apps half-awake in the background, which can slow down older TVs. Switching some of them off gives a smoother TV.

The *LG Home* tile in Hearth still opens LG's home screen if you ever want to see it.

## Set it up (once)

1. Install Hearth from the Homebrew Channel (see [Install Hearth](../guide/install.md)).
2. Open **Settings, System, TV start** and switch on **Replace LG Home with SAM (experimental)**. Read its warning first. If it does not work on your TV, switch it off and use **Replace LG Home (helper)** instead.
3. Open **Settings, System, Remote control, Map home button** and press Home when asked.
4. In **Settings, System, TV start**, open **When the TV turns on, open...**, choose Hearth, then restart the TV once.
5. Open **Settings, System, Memory** and switch on **Keep Hearth ready**. Read its warning first.
6. Optional: switch off **Show the LG logo when the TV starts** (in *TV start*).

## SAM or the helper?

- **SAM** puts Hearth where LG Home would be, so LG Home does not show at all. It is experimental. It starts about 25 seconds after the TV starts, and the screen can blink for a few seconds when it is switched on.
- **The helper** can only react once LG Home is already in front. After leaving an app with **Back**, LG Home may flash for a moment. The Home button itself does not flash when **Map home button** is on.
- The two cannot be on at the same time: each one is greyed out while the other is on.
- Turn the one you use **off before you uninstall Hearth**.

The method behind SAM comes from [Glasshouse](https://github.com/rorygallagher2024/glasshouse) by Rory Gallagher.

## More about each setting

See [System](system.md) for every row in *TV start*, *Remote control* and *Memory*, and [Troubleshooting](../troubleshooting.md) if the Home button or the remote misbehaves.
