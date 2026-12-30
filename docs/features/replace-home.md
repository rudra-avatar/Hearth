# Replace LG Home

Make Hearth open when the TV starts and when you press **Home**. Needs a [rooted TV](../guide/rooting.md). No root? Use [Home Helper](home-helper.md).

## 1. Pick one method

| Method | Choose it if | Good to know |
|---|---|---|
| **SAM** (experimental) | You never want to see LG Home | Tested on webOS 7 only. Not shown on webOS 3 |
| **Helper** | SAM does not work on your TV | LG Home can flash, mostly after **Back** |
| **Home Chooser** | You prefer that separate app | Not on webOS 3. Not tried with Hearth |

Use only one method at a time.

## 2. Set it up (SAM or helper)

Everything is in **Settings, System**. Read each warning before you accept it.

1. **TV start:** switch on **Replace LG Home with SAM** or **Replace LG Home (helper)**.
2. **Remote control:** open **Map home button** and press Home when asked.
3. **TV start:** open **When the TV turns on, open...** and choose Hearth. On some webOS 3 TVs this also applies when the TV is woken by HDMI-CEC or the network. If the TV still starts on something else, open the TV's own settings and set its power-on screen to the last input used (on some TVs: *Power On Screen*, *Recent Input*).
4. **Memory:** switch on **Keep Hearth ready** (experimental), so Hearth appears at once.
5. **Restart the TV** once.

The **LG Home** tile in Hearth still opens LG's own home screen.

!!! warning
    Switch your method off **before you uninstall Hearth**.

## Or: set it up with Home Chooser

1. In **Settings, System**, switch off **Map home button** and both **Replace LG Home** rows.
2. Install [Home Chooser](https://repo.webosbrew.org/apps/org.webosbrew.homechooser/) from the Homebrew Channel.
3. Open it, choose Hearth and confirm.
4. Press **Home**.

To go back, choose **LG Home (stock)** in Home Chooser.

??? note "What are SAM and the helper?"
    **SAM** is the part of the TV that decides what opens when you press Home. Hearth's setting puts itself in LG Home's place there. It starts about 25 seconds after the TV does, and the screen can blink when you switch it on. The method comes from [Glasshouse](https://github.com/rorygallagher2024/glasshouse) by Rory Gallagher.

    The **helper** is a small program that opens Hearth when it sees LG Home come to the front. It replaces nothing on the TV.

??? note "Optional: free some memory"
    **Settings, System, Memory, LG preloaded apps** stops LG from keeping chosen apps loaded in the background. This can help older TVs.

??? note "Something is wrong"
    See [Troubleshooting](../troubleshooting.md) and every row explained in [System](system.md).
