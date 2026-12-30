# Screen saver (rooted, experimental)

Replaces the TV's saver with your pictures, GIFs, videos or a slideshow. It is **on by default** with a fireplace video. If set-up fails, Hearth turns it off and says why.

![Screen saver settings](../screenshots/settings-saver.jpg)

## Settings, Screen saver

| Row | What it does |
|---|---|
| **Custom Screen Saver** | Main switch |
| **Screensaver file or folder** | A photo, GIF, video (mp4, mkv, webm; silent), folder, the bundled photos, **Photos slideshow (online)** (3 pictures kept on the TV and replaced while the saver runs; needs internet), or same as the wallpaper (also plays your video wallpaper or your online slideshow) |
| **Change picture every**, **shuffle** | For slideshows |
| **Online provider**, **online photos category** | For the online slideshow; they start as the wallpaper's choice |
| **Picture size** | Fit or Fill |
| **OLED care** | A thin moving frame against burn-in |
| **Brightness** | Bright, or dim by 10 to 80 percent |
| **Switch the TV off after** | Standby after this time (5 minutes by default) |
| **Show it now** | Try it |

**The TV decides when the saver starts**, so keep the TV's own screen saver on. Any key ends it.

Put your files in `/media/developer/screensavers`, or use a [network folder](network-folder.md). Large GIFs and videos use more memory and power.

## Videos in other apps

The saver closes itself if another app is playing a video. On some OLED TVs, Hearth asks again after LG's panel care delays it. This depends on the TV and app.

## If it does not work

- On webOS 10 and newer it is **untested**. Some TVs refuse it or hold it back (OLED, no-signal inputs).
- A restart puts LG's saver back, then Hearth applies yours again. Nothing is written over LG's files.
- To report it: turn on the [Debug tab](system.md#debug-report), run **Test 44. Saver report: full** with the saver on and then off, and send `/tmp/hearth-saver-full.txt`.
