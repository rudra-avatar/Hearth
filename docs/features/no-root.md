# Without root

Not rooted? Hearth still works. You open it from the TV's app list, or put it on the Home button with TheoGal's Home Helper (see [Home button without root](home-helper.md)).

## What works and what does not

| Works | Needs root |
|---|---|
| Home screen, clock, date, weather | Recent apps |
| Themes, icons, sizes, fonts | USB and TV storage, your own pictures and icons |
| Bundled and online photos | Uninstalling apps |
| Favourites, order, hiding, names | Theme and language files |
| Included languages | Home button, Replace LG Home, start at power-on |
| Opening apps, checking for updates | Screen saver, remote buttons, memory rows |

To update, press OK on **Check for updates**; it opens the Homebrew Channel.

## Get the full app list without root

By default Hearth shows a list of well-known apps. To see **all** your apps with their real icons:

1. On the TV turn **LG Connect Apps** on. It is in the LG menu under **Network, LG Connect Apps** (newer TVs: **All Settings, Connection, Mobile Connection Management**).
   ![LG Connect Apps switched On in the TV settings (Network)](../screenshots/lg-connect-apps.jpg)
2. In Hearth open **Settings, System** and press OK on the app-list row.
3. The TV asks if it may allow the connection. Press **OK** on the TV.

Newer LG TVs refuse a web page's own connection. So a tiny helper that comes with Hearth makes the connection instead. This was **tested on a TV that is not rooted** (webOS 11.2.0, firmware 43.21.44). It may not work on every TV; if it fails, the built-in list stays. The key that pairs Hearth with the TV stays inside Hearth.

## Opening Hearth without root

Hearth alone cannot take over the Home button. Choose one:

| Way | Good to know |
|---|---|
| [Home Helper by TheoGal](home-helper.md) (first choice) | A separate app. Makes Home open Hearth |
| **Quick Access** | Open Hearth once, hold a number key 1 to 9 and choose Hearth. Slower, as Hearth starts fresh |
| [webos-vibehack](https://github.com/OmkarK97/webos-vibehack) (advanced) | Needs a second device that stays on. Not tried with Hearth |

**Settings, System, Open Hearth without root: guide** shows the short version on the TV.
