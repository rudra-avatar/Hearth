<p align="center"><img src="public/largeIcon.png" alt="Hearth icon" width="120"></p>

# Hearth for WebOS

A fast, calm home screen for LG webOS TVs (webOS 3 to 26): a clock, the weather and your apps and inputs in one row, on black, a picture or a slideshow.

![Hearth home screen with a favourites row](docs/screenshots/home-favourites.jpg)

**[Guide](https://rudra-avatar.github.io/Hearth/)** · [Beginners guide](https://rudra-avatar.github.io/Hearth/BEGINNERS-GUIDE/) · [Tested TVs](https://rudra-avatar.github.io/Hearth/COMPATIBILITY/) · [Troubleshooting](https://rudra-avatar.github.io/Hearth/troubleshooting/) · [Releases](../../releases)

## Install

1. On the TV, open the **Homebrew Channel**, then **Settings**, then **Add repository**.
2. Enter this address:

   ```
   https://raw.githubusercontent.com/rudra-avatar/Hearth/main/repo/apps.json
   ```

3. Go back to the app list, open **Hearth** and choose **Install**.

No Homebrew Channel, or not rooted? [Install the file yourself](https://rudra-avatar.github.io/Hearth/guide/install/).

**webOS 4.10:** if an update stops at 75 %, install the new version [once by hand](https://rudra-avatar.github.io/Hearth/guide/install/#webos-410-update-stuck-at-75) (rooted).

## What you get

| Feature | Needs root? |
|---|---|
| **Home row:** apps and inputs, favourites, reorder, hide | No |
| **Clock, date, weather** | No |
| **Looks:** themes, icon styles, sizes, fonts | No |
| **Wallpaper:** bundled and online photos | No |
| **Wallpaper and icons from USB, TV storage or phone** | Yes |
| **Home button** and TV start open Hearth | Yes |
| **Recent apps**, uninstall apps | Yes |
| **Screen saver** (experimental), remote buttons | Yes |
| **Custom themes** and language files | Yes |

Without root, Hearth is an app you open yourself. See [Without root](https://rudra-avatar.github.io/Hearth/features/no-root/).

## Make it your home screen (rooted)

Follow [Replace LG Home](https://rudra-avatar.github.io/Hearth/features/replace-home/). **Switch it off again before you uninstall Hearth.**

## Good to know

- **webOS 11, rooted:** options greyed out with "the TV refused the command"? Do [one extra step](https://rudra-avatar.github.io/Hearth/webos11/).
- **Uninstall:** use **Uninstall and Undo** in Hearth's System settings. It removes the changes Hearth made to the TV and keeps your own pictures and themes.
- **webOS 3:** works according to users; the maintainer has no such TV. Opening Hearth when the TV is switched on is experimental there. [Details](https://rudra-avatar.github.io/Hearth/tv-support/).
- **Report a problem:** switch on **System, Show the Debug tab**, then send `/tmp/hearth-debug.txt` in a [GitHub issue](https://github.com/rudra-avatar/Hearth/issues).

<details>
<summary><b>The remote does not work (Hold OK, pointer, or after mapping buttons)</b></summary>

- **First, check the remote itself.** If holding OK does nothing or the pointer does not appear, take the batteries out of the remote and put them (or new ones) back. Then pair the remote again: hold **Home** and **Back** together for about 5 seconds, then point it at the TV and press **OK**. One user's remote worked again after pairing it anew. The keys can differ between remote models; see your TV's manual.
- **The remote stops answering after you map buttons:** restart the TV (unplug it for 30 seconds). If that does not help, connect to the TV over SSH as `root` and remove Hearth's start-up links, then restart the TV again:
  ```
  sh /media/developer/launcher-remap/apply.sh off
  rm -f /var/lib/webosbrew/init.d/47-launcher-remap /var/lib/webosbrew/init.d/48-launcher-homehook /var/lib/webosbrew/init.d/49-launcher-homekey
  ```
  - If the first line says it cannot find the file, you never used the old *Reassign remote buttons*: go on with the second line.
  - **Only if you also use the Input Hook app** and the remote still does not work, type these two lines as well (they delete its start-up link and its saved button settings, which also removes Hearth's Home button mapping), then restart the TV:
    ```
    rm -f /var/lib/webosbrew/init.d/inputhook
    rm -f /home/root/.config/lginputhook/keybinds.json
    ```
  - The old *Reassigned buttons* switch no longer exists. If the problem comes back when Hearth opens, go to **Settings, System, Remote control** and remove the buttons you mapped in *Map additional keys* and *Map home button*. Step-by-step: [Troubleshooting guide](https://rudra-avatar.github.io/Hearth/troubleshooting/#the-remote-stops-answering).

</details>

<details>
<summary><b>More screenshots</b></summary>

| | |
|---|---|
| ![app menu](docs/screenshots/app-menu.jpg) | ![cities thailand](docs/screenshots/cities-thailand.jpg) |
| ![devmanager add rooted](docs/screenshots/devmanager-add-rooted.png) | ![edit app icon](docs/screenshots/edit-app-icon.jpg) |
| ![edit source icon](docs/screenshots/edit-source-icon.jpg) | ![essentials edit](docs/screenshots/essentials-edit.jpg) |
| ![help icon size](docs/screenshots/help-icon-size.jpg) | ![help scroll speed](docs/screenshots/help-scroll-speed.jpg) |
| ![home clouds](docs/screenshots/home-clouds.jpg) | ![home dark mono](docs/screenshots/home-dark-mono.jpg) |
| ![home fish](docs/screenshots/home-fish.jpg) | ![home lava](docs/screenshots/home-lava.jpg) |
| ![home mist](docs/screenshots/home-mist.jpg) | ![home ocean](docs/screenshots/home-ocean.jpg) |
| ![home teal](docs/screenshots/home-teal.jpg) | ![home warm](docs/screenshots/home-warm.jpg) |
| ![home weather](docs/screenshots/home-weather.jpg) | ![lg connect apps](docs/screenshots/lg-connect-apps.jpg) |
| ![quiet mode](docs/screenshots/quiet-mode.jpg) | ![recents](docs/screenshots/recents.jpg) |
| ![remote extra keys](docs/screenshots/remote-extra-keys.jpg) | ![remote home button](docs/screenshots/remote-home-button.jpg) |
| ![settings apps](docs/screenshots/settings-apps.jpg) | ![settings essentials](docs/screenshots/settings-essentials.jpg) |
| ![settings home row](docs/screenshots/settings-home-row.jpg) | ![settings icons](docs/screenshots/settings-icons.jpg) |
| ![settings saver](docs/screenshots/settings-saver.jpg) | ![settings system](docs/screenshots/settings-system.jpg) |
| ![settings theme](docs/screenshots/settings-theme.jpg) | ![settings widget](docs/screenshots/settings-widget.jpg) |
| ![wallpaper picker](docs/screenshots/wallpaper-picker.jpg) |  |

</details>

<details>
<summary><b>Credits</b></summary>

**Code contributions** (applied by hand into Hearth's own code; authors credited in the commits and the changelog):

- **Alejandro Morales**, pull request #1: slideshow shuffle that survives restarts.
- **chriskoperdraad-tech**, pull requests #2, #3, #37 and #54: webOS 3.x (Chromium 38) support (the Home-bar watcher lines are theirs; the ES5 build and the custom-property fallback are Hearth's own code) and the fix that lets *Map home button* find the Home button's code on webOS 3 (#37). The finding that helpers started through the Homebrew Channel keep its open sockets, and the idea of closing them before a helper starts (#54, written again in Hearth's own code). Also the testing and research on a webOS 3.9 TV that shaped Hearth's webOS 3 support (issue #23).
- **ganondorft**, pull request #6: the webOS 11 permission fix and the Windows line-ending fix.
- **iulyax27**, pull requests #8 and #10: icon batches, the Input Hook guide, and the ideas for quiet mode, OLED shift and *When Home is pressed*.
- **Obednal97**, pull requests #16 to #22, #25 and #39: input status (#16), the Settings scroll fix (#17), *Set Hearth as the TV's Home app* (#18), remote button reassigning and the remote drawings (#19, #22), *When Home is pressed* (#20), icon refresh after app updates (#21), *When the TV turns on, open...* with the TV's start-up table method (#25), and the clear message and the 2016 Magic Remote drawing for TVs that cannot use the other remote method (#39, issue #36), and the idea that a waking pointer must not click anything in quiet mode (#46). Hearth's code is adapted from theirs.
- **Maksim (lordmax895-oss)**, pull requests #51 and #53: the fallback weather hosts (#51, applied as sent) and the way to connect to a network share (#53, rewritten in Hearth's own code).
- **MangaThatsFine**, pull request #56: the Thai language pack.
- **doppiaRR**, pull request #55: the Italian language pack.
- **wouzzie**, pull request #61: the Dutch language pack.
- **meron1122**, pull requests #75, #76 and #77: the first online slideshow (reworked in Hearth's own code, now with providers and a kept next picture), the MET Norway weather source and the Polish texts for them.
- **itsempty77**, issue #47: the report and photos of Hearth drawn too large on a 1280x720 TV, which led to the screen fit in 2.1.5.
- **[batmanrises](https://github.com/batmanrises)**, author of Slopium: shared their code for a recent-apps panel. Thank you.
- **James18232**, issue #36: the debugging on a webOS 3.4.3 TV that found how the LG Home tile and button job can work there (sending the Home key) and which remote device takes it.
- **simbasjungles**, free-my-tv pull request #285: the fix for the "1008" error that newer LG firmware gives a web page's connection to the TV's remote-control service (SSAP): a small packaged service connects with the right origin. Hearth's helper service `tld.my.customlauncher.ssap` follows that idea and is written in Hearth's own code; it is what makes the app list work without root on webOS 11.2.
- **nhsqr**, pull requests #85 and #87: *When the TV turns on, open…* on webOS 3 TVs without a list of power-on reasons (#85), and HDMI-CEC device names on webOS 3 (#87).
- **Tiaguituh05**, issue #90 and pull request #91: HDMI shortcuts that wake a player behind a soundbar or receiver.
- **JuhaFIN1**, issue #86: the cause of the update stuck at 75 % on webOS 4.10.
- **Adorald**, issues #88 and #89: the request for navigation sounds.
- **maxxaminternet**, issue #84: the report about the wallpaper slideshow.
- **kitsuned**, issue #81: the request to keep *TV input* and *SAM takeover* away from webOS 3.
- **Chralekin**, issue #83: the request for a remote button that opens Hearth's Settings.
- **TheoGal**, issues #62, #63 and #64: the Home Helper for TVs without root (a separate project, named in the guides as the first choice for non-rooted TVs), the opacity and clock thickness fixes, and the Greek language pack with the Inter Greek font suggestion.
- **Recent apps panel, icon shapes and bottom fade:** community contribution, author not named. The idea and the TV services to call came from it; Hearth's code is its own.

**Projects and ideas:**

- **[partridgeworks/webos-launcher](https://github.com/partridgeworks/webos-launcher)** (MIT): the project this one began as a fork of: app skeleton, Luna service bridge, app list and icon loading, remote handling.
- **[Glasshouse](https://github.com/rorygallagher2024/glasshouse)** by Rory Gallagher (MIT): the ideas behind the screen saver (including the method for webOS 10 and newer), the *LG preloaded apps* feature (the TV's preload list plus the preload manager's live call) and the *Replace LG Home with SAM* option. Adapted parts are credited in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- **[webOS Brew / Homebrew Channel](https://github.com/webosbrew/webos-homebrew-channel)**: the root access, `exec` service and startup folder everything rooted runs on; **throwaway96's** Homebrew Channel 0.8.0-rc1 for the elevation fixes.
- **[custom-screensaver](https://github.com/webosbrew/custom-screensaver)** (webosbrew, MIT) and **[custom-screensaver-aerial](https://github.com/aabytt/custom-screensaver-aerial)** by aabytt (MIT): the idea of replacing the TV's screen saver QML, and how video is shown on the TV (the transparent video area, the multimedia imports). Hearth's screen saver code is its own.
- **[LG Input Hook](https://github.com/Simon34545/lginputhook)** by Simon34545 (BSD-3-Clause): the flash-free Home button. Hearth's *Map home button* carries Input Hook's key hook (its injector and library, unchanged, in the `homehook` folder of the install), so it works without the Input Hook app.
  - The library is built from **[inputhookpp](https://github.com/sundermann/inputhookpp)** by Sundermann (GPL-3.0).
  - It is loaded with **[ezinject](https://github.com/smx-smx/ezinject)** by smx-smx (zlib-style licence).
  - The original script is by Informatic.
  - Licences and source links: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- **[Magic Mapper](https://github.com/afonsojramos/magic-mapper-webos)** by afonsojramos and andrewfraley (MIT): ideas for *Map additional keys* (categories of targets, TV actions, listening for a button). No code taken.
- **[webos-vibehack](https://github.com/OmkarK97/webos-vibehack)** by OmkarK97 (MIT; design credited to tv-vibehack): the second-device watcher idea described under *Opening Hearth without root*.
- **[Lightkeeper](https://github.com/chiotas/lightkeeper)** by Francesco Gola (MIT): the ideas for *Back from the last app opens Hearth* and for scaling the screen up on webOS 3. Hearth's code is its own.
- **[Home Chooser](https://repo.webosbrew.org/apps/org.webosbrew.homechooser/)** (webOS Brew): another way to make Hearth open on the Home button.
- **Clean Your TV:** the idea of reading the app list through LG's remote-control service.
- **Online photos:** [Wallhaven](https://wallhaven.cc), [Picsum](https://picsum.photos), [Bing-Wallpaper-Archive](https://github.com/npanuhin/Bing-Wallpaper-Archive), [WordPress Photo Directory](https://wordpress.org/photos/) and DenverCoder1's [Minimalistic Wallpaper Collection](https://github.com/DenverCoder1/minimalistic-wallpaper-collection). The pictures belong to their authors.
- **Navigation sounds:** Android Open Source Project (Apache-2.0).
- **Photos:** the 25 bundled photos are public-domain photos supplied by the maintainer, resized to 1920x1080.
- **[Night Stock Videos by Vecteezy](https://www.vecteezy.com/free-videos/night):** the short fireplace clip used by the built-in video screen saver.
- Weather data: [Open-Meteo](https://open-meteo.com) (free for non-commercial use, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).
- Bundled third-party material, with its licences, is listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- **Developed with Claude (Anthropic).** Claude wrote and tested most of the code and the machine-made translations; the maintainer directed it and tried it on real LG TVs. (A credit, not an endorsement by Anthropic.)

Thank you to everyone who tested and reported problems.

</details>

<details>
<summary><b>Build</b></summary>

Needs Node 18+.

```
npm install
npm test           # unit tests, plus the shell tests of the TV scripts
npm run build      # type-check, then build dist/ (app.js for Chrome 53+, app.legacy.js for webOS 3.x / Chromium 38)
npm run package    # dist/ -> build/tld.my.customlauncher_<version>_all.ipk
```

`npm run dev` serves the UI in a desktop browser with sample apps and folders.

</details>

<details>
<summary><b>Notes for developers</b></summary>

- The build targets Chrome 53 (webOS 4 and newer) and, from the same sources, Chromium 38 (webOS 3, ES5 build); it avoids CSS grid, `gap` and `inset`. Module scripts do not load from `file://` on webOS, so the bundle is one classic script.
- Custom properties are set only through `src/lib/cssvars.ts` (`setRootVars`, `varScope`). In the normal build they are plain CSS variables; in the legacy build (`HEARTH_LEGACY=1`, see `scripts/legacy.mjs`) the stylesheet is rewritten with the values filled in.
- `src/lib/prefs.ts` describes every setting in one table; the Settings lists and key handling come from it. Every text is in the string table `src/i18n/en.ts`.
- Shell commands go through one place, `exec` in `src/lib/apps.ts`, which also learns whether this TV can run commands (`src/lib/failure.ts`) so rows can be greyed out and errors explained at no extra cost.
- The weather code is behind a build switch: `HEARTH_WEATHER=0 npm run build` leaves it out entirely.
- `scripts/gen-repo.mjs` writes `repo/apps.json`, the file the Homebrew Channel reads.
- Guides are built from `docs/` with MkDocs Material (`pip install mkdocs-material==9.5.50; mkdocs build --strict`) and published by `.github/workflows/pages.yml`.
- The *Tested TVs* table is filled in by `.github/workflows/compatibility.yml` from issues labelled `verified`.

</details>
