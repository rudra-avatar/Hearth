# All settings

Every setting with a short explanation, as the TV shows it. Some rows appear only when they apply. Press a tab name to open it.

??? abstract "Look"


    | Setting | What it does |
    |---|---|
    | **Restore my settings from before the update** | Brings back the look, widget, wallpaper and home row you had before the update. Shows only while a backup exists and works once. |

    **Theme**

    | Setting | What it does |
    |---|---|
    | **Current theme** | The colours of tiles, text and background. Arrows browse your saved themes; the preview shows the result. |
    | **Export theme base** | Writes theme_base.zip (one file, replaced at each export) into the place set under Export location (default: the themes folder, /media/developer/themes): a ready starting point for your own theme. It already holds your apps in their present order, their names and their icons. If you use your own wallpaper or screen saver (a picture, folder, GIF or video you picked, not the built-in ones), those files are copied into the zip too; a pop-up warns first because the zip can be big (needs python3 on the TV). Loading the zip under Current theme brings them back. Copy it to a computer, change colours, fonts, names or icons in its manifest.json (or hand it to an AI helper together with the theme guide that is inside the zip), zip it again and copy it back. Then pick it under Current theme (OK loads a zip). Parts you leave out change nothing, so you can make a theme of only colours or only icons. Needs a rooted TV. |
    | **Export location** | Chooses where Export theme base writes its zip: the TV itself (the themes folder) or a USB drive that is plugged in. The zip keeps one fixed name, so each export replaces the earlier one. Needs root. |
    | **Save this theme** | Keeps the current theme in Hearth, so you can pick it again under Current theme. Needs root; shown only for a theme that is not saved yet. |
    | **Delete this theme** | Deletes the current theme from Hearth; what it set goes back to the defaults. Needs root. |

    **Icons**

    | Setting | What it does |
    |---|---|
    | **Icon size** | Makes the app icons on the home row larger or smaller. |
    | **Icon shape** | The outline of every app icon: rounded, square, circle and more. |
    | **Icon style (experimental)** | How the icons are drawn: the original artwork, one-colour shapes, or artwork on a themed tile. Experimental. |
    | **Icon tile** | Dark tiles with light shapes, or light tiles with dark shapes. Only for the one-colour styles. |
    | **Icon colour** | The colour of the one-colour icon shapes: the theme's own or a plain colour. |
    | **Icon spacing** | The space between the icons. |
    | **Icon opacity** | Lower values let the wallpaper show through the icons. |

    **Home row**

    | Setting | What it does |
    |---|---|
    | **Home row: rows of apps** | Shows the apps in one row or split over two rows. |
    | **Home row: scroll speed** | How fast the home row moves while Left or Right is held down, and while the Magic Remote pointer rests at the edge of the row. |
    | **When Home is pressed** | Where the highlight starts when you come back to the home screen from another app. While you browse the row it stays where you put it. |
    | **Home row: side margin** | The space left and right of the app row. |
    | **Home row: bottom margin** | The space between the app row and the bottom of the screen. |
    | **Home row alignment** | Places the Home rows at the left edge, centered (as before), or at the right edge. It only shows when a row has fewer apps than fit the screen. |
    | **Show input status** | Unplugged inputs are greyed out, and a connected device's name shows under its tile. Rooted TVs. |
    | **Show the LG Home tile** | Adds a tile that opens LG's own Home screen. |
    | **Show the System Settings tile** | Adds a tile that opens the TV's own settings. |
    | **Hide the Hearth Settings tile** | Hides the Hearth Settings tile. Hold OK on an app and choose Hearth Settings to get in. |

    **Labels**

    | Setting | What it does |
    |---|---|
    | **Show app names** | Shows or hides the app names under the icons. |
    | **App names: colour** | The colour of the app names. |
    | **App names: font** | The typeface of the app names. |
    | **App names: size** | How large the app names are. |
    | **App names: thickness** | How thick the app names are. |

    **Quiet mode**

    | Setting | What it does |
    |---|---|
    | **Quiet mode** | Hides the apps after the chosen time without a key press, and any key brings them back. Dimming and switching the TV off after a while can be added below. Off turns it off. |
    | **Quiet mode: dim the screen after** | Dims the whole screen this long after the apps hide. Off means no dimming. Quiet mode must be on. |
    | **Quiet mode: dim strength** | How dark the dimming gets; a higher value is darker. Shown only while dimming is on. |
    | **Quiet mode: switch the TV off after** | Switches the TV off this long after the apps hide. Off keeps the TV on. Quiet mode must be on. |
    | **Home: OLED shift** | Moves the clock and apps a few pixels every minute, so nothing stays in the same place and burn-in is less likely on OLED screens. |

    **Favourites**

    | Setting | What it does |
    |---|---|
    | **Favourites alignment** | Places the favourites row at the left edge, centered, or at the right edge. |
    | **Favourites: side margin** | The space left and right of the favourites row. |
    | **Favourites: bottom margin** | The space below the favourites row while it is alone. Raise it for a higher row. |

    **Recent apps**

    | Setting | What it does |
    |---|---|
    | **Recent apps panel size** | How large the Recent apps panel is, the one that opens when you press Back on the home screen. |

    | Setting | What it does |
    |---|---|
    | **Reset Hearth visual settings to default** | Puts theme, wallpaper, look, quiet mode, clock and weather back to their defaults, clears the icon cache and empties the Essentials tab (a pop-up asks first). Favourites, their order, the apps on the home row and the screen saver are not touched. |

??? abstract "Widget"


    | Setting | What it does |
    |---|---|
    | **Show widget** | Turns the clock, date and weather on or off. With it on, the Widget tab shows more rows and a live preview. |

    **Time and date**

    | Setting | What it does |
    |---|---|
    | **Widget: time format** | 12-hour, 24-hour, or the same as the TV. |
    | **Widget: show AM / PM** | Shows AM or PM beside the time. Only in 12-hour format. |
    | **Widget: show the date** | Shows the day and date under the time. |
    | **Widget: date format** | Chooses how the date under the time is written, for example 13 November, 13.11.2026, 2026-11-13 or Fri 13 Nov. The default is the full date with the weekday. |
    | **Date font** | The typeface of the date. Same as clock uses the clock font. |
    | **Date size** | How large the date is. Auto scales with the clock size; the other steps are fixed sizes. |
    | **Date thickness** | How thick the date is. Auto follows the clock thickness; the other steps are fixed. |

    **Widget look**

    | Setting | What it does |
    |---|---|
    | **Clock size** | How large the time is. The date and weather follow it while their size is Auto. |
    | **Clock font** | The typeface of the time. The date and weather use it too, unless they have their own font. |
    | **Clock thickness** | How thick the time is. The date and weather follow it while their thickness is Auto. |
    | **Widget position (vertical)** | How far the widget sits from the top of the screen. |
    | **Widget position (horizontal)** | Where the widget sits from left to right. 50% is the centre. |
    | **Widget alignment** | Lines the time, date and weather up left, centre or right of the widget's position. |
    | **Widget colour (clock, date, weather)** | The colour of the time, date and weather. Follow theme keeps the theme's own. |
    | **Widget shadow** | A soft shadow so the widget reads on bright pictures. |
    | **Widget backdrop** | A soft glow behind the widget so it reads on any picture. Dark behind light text, light behind dark text. |
    | **Widget opacity** | How solid the time, date and weather are. |

    **Weather**

    | Setting | What it does |
    |---|---|
    | **Show the weather** | Shows the temperature and conditions under the date. Needs internet. |
    | **Weather: temperature unit** | Celsius or Fahrenheit. |
    | **Weather: city** | The city the weather is for. Opens the city list. |
    | **Weather: service** | Open-Meteo or MET Norway (the forecast behind yr.no). Both are free and need no account; they get only the city's map position. With MET Norway the high and low are those of the next 24 hours. |
    | **Weather: show the city name** | Puts the city name before the temperature. |
    | **Weather: show today's high and low** | Adds today's high and low: a full thermometer before the high, an almost empty one before the low. |
    | **Weather font** | The typeface of the weather line. Same as clock uses the clock font. |
    | **Weather size** | How large the weather line is. Auto scales with the clock size; the weather icon scales with it. |
    | **Weather thickness** | How thick the weather line is. Auto follows the clock thickness; the other steps are fixed. |

??? abstract "Wallpaper"


    | Setting | What it does |
    |---|---|
    | **Wallpaper** | A built-in background, your own picture or a slideshow. The preview shows it behind your home screen. |
    | **Wallpaper: online provider** | Where the online photos come from; the TV needs the internet. If it does not answer, the picture you have stays. All (shuffled) mixes them all. |
    | **Wallpaper: online photos category** | What the online photos show (only for providers with categories). |
    | **Wallpaper: next picture now** | OK shows the next online picture at once. |
    | **Wallpaper: save current online wallpaper to the TV** | OK saves the picture on screen to the Wallpapers folder, to use later as a still wallpaper. |
    | **Wallpaper: picture size** | Fill crops the picture to the screen; Fit shows all of it. |
    | **Wallpaper: new picture after being away** | A new slideshow picture when Hearth comes back to the front after being away this long, and after every restart. The picture does not change while you are looking at Home. |
    | **Wallpaper: change while Hearth is open** | Off: the slideshow shows a new picture only when you come back to Hearth after the set time away, and after a restart. On: it also changes each time that much time has passed while Hearth stays on screen. |
    | **Wallpaper: shuffle** | Plays the slideshow in random order. Off plays A to Z. |
    | **Wallpaper: opacity** | How solid the picture is. Lower values soften it. |
    | **Wallpaper: bottom fade** | Darkens the bottom of the picture so the icons stay easy to read. |
    | **Video wallpaper (experimental)** | Press OK to pick a .mp4, .m4v, .mov or .webm file; left or right turns it off or on. Experimental. Most likely to work: .mp4 with H.264 up to 1080p, or HEVC (H.265); .webm with VP9. Other formats (4K H.264 at 60 fps, 10-bit H.264, AV1) may or may not play on your TV. Plays the chosen video behind Home. The video runs only while Hearth is in front, uses more of the TV than a picture and may lag on older TVs. Off by default; needs root. |

    **Video wallpaper**

    | Setting | What it does |
    |---|---|
    | **Video wallpaper (experimental)** | Press OK to pick a .mp4, .m4v, .mov or .webm file; left or right turns it off or on. Experimental. Most likely to work: .mp4 with H.264 up to 1080p, or HEVC (H.265); .webm with VP9. Other formats (4K H.264 at 60 fps, 10-bit H.264, AV1) may or may not play on your TV. Plays the chosen video behind Home. The video runs only while Hearth is in front, uses more of the TV than a picture and may lag on older TVs. Off by default; needs root. |

??? abstract "Screen saver"


    | Setting | What it does |
    |---|---|
    | **Custom Screen Saver (Photo, GIF, Video or Slideshow)** | Replaces the TV screen saver with your own pictures, GIFs, videos or a slideshow. Rooted TVs only and experimental; if the set-up fails, it switches itself off and says why. |
    | **Screensaver file or folder** | Chooses what the saver plays: the built-in photos or video, one of your own pictures, GIFs or videos, or a whole folder as a slideshow. Rooted TVs only. |
    | **Screensaver: change picture every** | How long each picture stays on screen in a slideshow before the next one comes. Shown only for a slideshow. |
    | **Screensaver: shuffle** | Plays the slideshow in random order. Off plays the pictures in name order, A to Z. Shown only for a slideshow. |
    | **Screensaver: online provider** | Where the saver's online photos come from. Starts as the wallpaper's choice. Shown only for the online slideshow. |
    | **Screensaver: online photos category** | What the saver's online photos show. Shown only for providers with categories. |
    | **Screensaver: picture size** | Fit shows the whole picture, with black bars where it does not match the screen. Fill covers the whole screen and crops what does not fit. |
    | **Screensaver: OLED care** | Moves a thin frame slowly around the picture so a still image does not burn into an OLED screen. Best left on for a single picture. |
    | **Screensaver: brightness** | Darkens the saver pictures by the chosen amount, which is gentler on an OLED screen and in a dark room. Bright shows them unchanged. |
    | **Screensaver: switch the TV off after** | Switches the TV off after the saver has run for this long. Off lets the saver run until you press a key. |
    | **Screensaver: show it now** | Starts the saver right now so you can try your settings. |

??? abstract "System"


    **Hearth**

    | Setting | What it does |
    |---|---|
    | **Settings text size** | Makes the text and options in Settings smaller or larger. |
    | **Navigation sounds** | Short Android TV sounds when you move and select in Hearth. Off by default. |
    | **Export settings** | Writes all Hearth preferences to /media/developer/hearth-settings.json on the TV, which can be restored later or imported by Hearth Native. |
    | **Import settings** | Reads and applies preferences from /media/developer/hearth-settings.json on the TV. |
    | **Check for updates** | Looks for a newer Hearth and offers to install it. It runs only when you press OK; nothing checks in the background. |
    | **Check and notify when a new update is released** | Once a day, with Hearth on the home screen, Hearth reads the update list from GitHub and shows one pop-up when a new version is out. Each version is announced once. Off by default. |
    | **Hearth language** | The language of Hearth's menus. Left and right switch between the bundled languages; the texts in them are mostly machine translated. On a rooted TV, OK loads your own language file (a .json file from a USB drive or the folder /media/developer/languages); a wrong file changes nothing and the pop-up says why. The format is described in the language pack guide. |
    | **Remove the language file** | Deletes the language file you loaded and takes it out of Hearth. The menus go back to English. Bundled languages are not touched, and you can load a file again at any time. |
    | **Show the Essentials tab** | Shows the Essentials tab in Settings. Turn it off if you do not use it: every row stays in its own tab, and your Essentials list comes back when you turn it on again. |
    | **Show the Debug tab** | Adds the Debug and Tests tabs to Settings. Debug shows technical facts about your TV and Hearth, and writes a report to /tmp/hearth-debug.txt; the Tests tab holds checks you run by hand. Turn it on only when you are reporting a problem or were asked to; the tabs do nothing on their own. |

    **Remote control**

    | Setting | What it does |
    |---|---|
    | **Map home button** | Makes the Home button open Hearth directly, so LG Home does not flash. Hearth uses its bundled key hook for this and finds the button code itself; if another tool already uses the Input Hook, these rows grey out. Needs root. This is the cleanest way to replace LG Home. |
    | **Map additional keys** | Give another remote button a job: open an app, switch to an input, act as another button or run a TV action. Home, arrows, OK, Back, power, volume, channels and numbers cannot be mapped. Mapped buttons work through Hearth's bundled key hook, so they need root. Actions marked experimental may not work on every TV; tell us which ones do. |
    | **Number keys open apps** | The number keys 1 to 9 on the remote open the tile at that place on the home row (with favourites, on the row you see). Off by default. |
    | **Home key reader (experimental)** | Another way to open Hearth when Home is pressed: a small program reads the remote's key events and launches Hearth. It never blocks or changes a key, so LG's own Home screen may still flash first. Meant for TVs where the Home button mapping does not work (such as older webOS 3 TVs); it needs Python on the TV. Off removes it. Experimental. |

    **TV start**

    | Setting | What it does |
    |---|---|
    | **Load app list from the TV without root (experimental)** | For TVs without root. Reads the list of apps from the TV through LG's own connection, so the home row can show your apps. It needs LG Connect Apps switched on in the TV's network settings (Mobile Connection Management). It is experimental and does not work on every webOS version. Rooted TVs do not need it. |
    | **Open Hearth without root: guide** | Without root, Hearth alone cannot take over the Home button. OK shows ways to open Hearth anyway: the Home Helper by TheoGal (a separate project, first choice), one of LG's Quick Access buttons (1 to 9), or a small watcher on a second device that opens Hearth when LG Home appears. Read-only; nothing is changed on the TV. |
    | **Add Hearth as a TV input** | Lists Hearth next to HDMI 1 in the TV's input list, so you can switch to it like an input. If you set the TV to start on its last input, the TV boots straight into Hearth. Rooted TVs only. |
    | **Replace LG Home (helper)** | A small helper runs on the TV and opens Hearth whenever LG Home comes to the front. LG Home can flash briefly first, except when the Home button is mapped (Map home button). Rooted TVs only. |
    | **Back from the last app opens Hearth** | webOS 3 has no LG Home app, so Back from the last app can leave you on Live TV. With this on, Hearth opens instead. Picking an input or Live TV with the remote is not changed. It needs the LG Home replacement to be on. Experimental: not tried on a webOS 3 TV. |
    | **Replace LG Home with SAM (experimental)** | A second way to replace LG Home: Hearth mounts a stand-in over LG Home, so pressing Home opens Hearth instead. It may restart the TV's app manager, which closes running apps for a moment. Use it only if the other ways do not work for you. Experimental. |
    | **When the TV turns on, open...** | The app the TV opens when it is switched on, instead of Live TV or the last input. Pick Hearth or any other app. It takes effect after one TV restart, because the TV reads the setting at boot. Rooted TVs only. |
    | **Show the LG logo when the TV starts** | LG's own switch for the logo shown while the TV starts. Hearth only flips LG's own setting; it does not change how long the TV needs to boot. Not available on every TV. |
    | **Set Hearth as the TV's Home app (experimental, webOS 4.x)** | Registers Hearth as the TV's Home app, so the TV's own Home setting points to Hearth. It worked on webOS 4.x and did not work on webOS 7.x, so try it only on an older TV and keep it off otherwise. Experimental. Undo all system changes puts the old value back. |

    **Memory**

    | Setting | What it does |
    |---|---|
    | **LG preloaded apps (experimental)** | Choose which LG apps the TV keeps loaded in the background, so they open faster when you start them. Every app you tick uses TV memory, so tick only the ones you really use. Experimental; if the TV becomes slow, untick them again. |
    | **Keep Hearth ready (experimental)** | Keeps Hearth in the TV's memory so pressing Home brings it back at once instead of starting it again. The more you keep ready, the more TV memory Hearth uses, which can slow other apps on a TV with little memory. Experimental. Switch it off if the TV feels slower. |
    | **Reopen Hearth if the TV closed it (experimental)** | Loads Hearth again at start-up if the TV closed it while it was kept ready. It needs Keep Hearth ready to be on; on its own it does nothing. Experimental. |

    | Setting | What it does |
    |---|---|
    | **Uninstall Hearth and undo all system changes** | Takes back every change Hearth made on the TV: start-up links, folders, screen saver, button settings, the Home app. It writes one log file, then uninstalls Hearth. Your own wallpaper, theme and language folders stay. The TV may restart at the end. Use it before removing Hearth for good. |

    | Setting | What it does |
    |---|---|
    | **Uninstall Hearth and undo all system changes** | Takes back every change Hearth made on the TV: start-up links, folders, screen saver, button settings, the Home app. It writes one log file, then uninstalls Hearth. Your own wallpaper, theme and language folders stay. The TV may restart at the end. Use it before removing Hearth for good. |
