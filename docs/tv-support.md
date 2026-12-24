# What works on your TV

Reported results are in [Tested TVs](COMPATIBILITY.md).

## webOS 3

Hearth works on webOS 3. The maintainer has no webOS 3 TV; the results below come from users.

- One user (webOS 3.x, web view 38): clock, apps and Settings work, and the Home button opens Hearth, also after standby
- Another user (55UH6030-UC, webOS 3.4.3): buttons, weather and wallpaper work, but the *LG Home* tile says "Couldn't open LG Home" (the cause is not known yet)
- Scrolling with the Magic Remote pointer can feel very sensitive

One install file serves every TV: a loader picks `assets/app.js` (CSS custom properties supported, webOS 4+) or `assets/app.legacy.js` (ES5, webOS 3), and on webOS 3 the *helper script* opens Hearth when the Home bar is shown. webOS 1 and 2 are not supported.

## Rooted TV

The Homebrew Channel lets Hearth run a few fixed commands on the TV. That powers the live app list with real icons, Recent apps, USB and storage browsing, the Home button and power-on app, the screen saver, remote buttons, theme and language files, phone uploads and uninstalling apps.

## Not rooted

**Works:** the home screen, clock, date and weather (the web view's own connection), themes, sizes, fonts and colours, the built-in app list, bundled and online photos, languages, launching apps.

**Needs root, so it is greyed out with the reason:** Recent apps, reading USB and storage, the Home button and power-on app, the screen saver, remote buttons, theme and language files, phone uploads, uninstalling apps.

Without root, Hearth is an app you open yourself; Hearth itself cannot replace LG Home or start the TV into itself. To get the Home button on a TV without root, use TheoGal's Home Helper (see *Opening Hearth without root* below).

**More apps on the row without root.** The built-in list only shows well-known apps. Two ways to get the rest:

- **Settings, System, the app-list row (tested on webOS 11.2).** Hearth asks the TV for its full app list through LG's remote-control service, with no root and no computer.
  1. Turn on "LG Connect Apps" in the TV's settings (LG menu: Network > LG Connect Apps; newer TVs: All Settings > Connection > Mobile Connection Management).
  2. Choose the row in Hearth.
  3. Press OK on the TV when it asks to allow the connection.

  Newer firmware refuses a web page's own connection, so a small helper service packaged with Hearth makes it. It may not work on every TV or firmware; when it fails, the built-in list stays. The pairing key is kept only inside Hearth. The row shows only when the TV refuses root access.

  ![LG Connect Apps switched On in the TV settings (Network)](screenshots/lg-connect-apps.jpg)
- **By hand.** The [partridgeworks/webos-launcher](https://github.com/partridgeworks/webos-launcher) guide explains how to add custom apps and icons.

## Experimental, not tested on a TV

These are marked experimental in Settings too:

- the screen saver on webOS 10 and newer
- *Video Wallpaper*
