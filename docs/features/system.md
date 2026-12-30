# System

**Settings, System** holds what talks to the TV. Most of it needs a [rooted TV](../guide/rooting.md). Where root is refused, those rows are hidden or grey with the reason. The groups are **Hearth**, **Remote control**, **TV start** and **Memory**.

![System tab](../screenshots/settings-system.jpg)

## Hearth

| Row | What it does |
|---|---|
| **Settings text size** | Makes the text in Settings bigger or smaller |
| **Export settings** / **Import settings** | Saves your settings to a file, or loads them back |
| **Check for updates** | Lists newer versions. A rooted TV can install them |
| **Check and notify when a new update is released** | Off by default. Checks once a day and tells you once per version |
| **Hearth language** | English, the included languages, or your own [language file](../language_packs.md) |
| **Show the Essentials tab** | Off hides the tab. Your chosen rows are kept |
| **Navigation sounds** | Off by default. Short Android TV sounds when you move and select |
| **Show the Debug tab** | Adds the **Debug** and **Tests** tabs |

### Updating

1. Press **OK** on **Check for updates** and choose a version with Up and Down.
2. Press **OK**, then **Install**. Wait, and do not switch the TV off.

Hearth checks the file's fingerprint before installing. Your settings and apps stay. If it fails, nothing changes and you can open the Homebrew Channel. Without root, **OK** opens the Homebrew Channel.

## Remote control

| Row | What it does |
|---|---|
| **Map home button** | Home opens Hearth with no flash. Press Home when asked |
| **Map additional keys** (experimental) | New jobs for colour and other buttons |
| **Number keys open apps** | Keys 1 to 9 open the app at that place in the row |
| **Home key reader** (experimental) | Another Home method for TVs where mapping fails, such as older webOS 3 |

![Map home button](../screenshots/remote-home-button.jpg)

**Map additional keys:** choose **Add a button**, press it, then pick a job: open an app, switch input, act as another button, run a TV action, or open **Hearth Settings** (experimental) or **Recent apps**. Home, arrows, OK, Back, power, volume, channels and numbers are never taken.

![Map additional keys](../screenshots/remote-extra-keys.jpg)

Use only one Home method. The **Home key reader** needs Python on the TV and LG Home may flash first. If the remote stops answering, see [Troubleshooting](../troubleshooting.md#the-remote-stops-answering).

## TV start

| Row | What it does |
|---|---|
| **When the TV turns on, open...** | Opens Hearth or another app at power-on. Needs one full restart |
| **Add Hearth as a TV input** | Lists Hearth next to HDMI 1. Set the TV to start on its last input |
| **Replace LG Home (helper)** | A small helper opens Hearth when LG Home shows. LG Home may flash |
| **Replace LG Home with SAM** (experimental) | LG Home does not show at all. Tested on webOS 7 only |
| **Back from the last app opens Hearth** (experimental) | webOS 3 only, not tried on such a TV |
| **Show the LG logo when the TV starts** | LG's own hidden switch |
| **Set Hearth as the TV's Home app** (experimental) | Works on webOS 4.5, not on 7.6 |

To set these up, follow [Replace LG Home](replace-home.md). The helper and SAM cannot be on together. Switch them off before you uninstall Hearth.

!!! warning "webOS 3"
    Starting on the Hearth input or opening an app at power-on may hang some TVs at the logo. Hearth warns you first. The **TV input** and **SAM** rows are not shown.
    On some of these TVs *When the TV turns on, open...* also applies after HDMI-CEC and a network wake-up, and a cold start can take about a minute before the app shows. Tried on one webOS 3.4 TV.

??? note "More about SAM"
    SAM is the part of the TV that decides what opens on Home. It starts about 25 seconds after the TV does, and the screen may blink. Hearth first tries a gentle way and restarts SAM at most once per start, never while you watch an HDMI input. If the picture stays black, it tries one repair. The method comes from [Glasshouse](https://github.com/rorygallagher2024/glasshouse).

## Memory (experimental)

| Row | What it does |
|---|---|
| **LG preloaded apps** | Stops LG from keeping chosen apps in memory. Nothing running is closed |
| **Keep Hearth ready** | Keeps Hearth in memory so Home opens it at once |
| **Reopen Hearth if the TV closed it** | Works only with **Keep Hearth ready** |

## Uninstall and undo

**Uninstall Hearth and undo all system changes**, the last row, takes back what Hearth changed, restarts the TV if needed and removes Hearth.

## Debug report

With **Show the Debug tab** on, a rooted TV keeps the report in `/tmp/hearth-debug.txt`, with a second copy in `/media/developer/hearth-debug.txt` that survives restarts. It includes the end of the helper and SAM logs. Send it with a [GitHub issue](https://github.com/rudra-avatar/Hearth/issues).

## Folders Hearth makes on the TV

All are under `/media/developer`, made only when needed.

??? note "Show the folders"
    **For your files:** `wallpapers`, `screensavers`, `themes`, `languages`.

    **Hearth's own, leave them alone:** `launcher-homehook` (helper), `launcher-homekey` (Home button), `launcher-screensaver`, `launcher-poweron`, `launcher-homeapp`, `launcher-keepready`, `launcher-preload`, `launcher-remap` (extra keys), `launcher-theme`, `launcher-takeover` (SAM).
