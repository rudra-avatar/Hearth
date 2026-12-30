# How to build a Hearth theme (guide for an AI agent or a person)

A theme is **one zip file**, for rooted TVs. A person or an AI helper can make one.

## Start here: export the base theme

Do not write a theme from nothing. The export already holds your apps, their order, names and icons.

1. **Settings, Look, Theme**, press OK on **Export theme base**. It writes `theme_base.zip` to `/media/developer/themes`.
2. Copy it to a computer (SSH, webOS Dev Manager or USB) and unzip it.
3. Edit `manifest.json` and the pictures. Delete any part you do not want to change.
4. Zip it again with `manifest.json` at the top level.
5. Copy it back to `/media/developer/themes`.
6. **Settings, Look, Theme, Current theme**: press OK and choose it. A wrong zip changes nothing and shows why.

**AI helpers:** ask for the person's `theme_base.zip` first, and use only the app ids and icon names in it.

## Rules
- The zip holds `manifest.json` (required, at the top level of the zip, not inside a folder) and data files. Make the zip so that `manifest.json` is at its root.
- Every part of the manifest is OPTIONAL. A part that is missing changes nothing on the TV. Build a theme of only colours, or only icons, or anything in between.
- NO limit on how many apps, icons, fonts or cities a theme holds. Only a file above 100 MB is refused.
- Allowed files: `.png .jpg .jpeg` (icons), `.woff2 .woff .ttf .otf` (fonts), `.json` (the manifest), `.md .txt` (notes). Anything else (scripts, pages, programs) makes Hearth refuse the whole theme. A theme never runs code.
- File names inside the zip: plain relative paths with `/`, no `..`, no leading `/`, no backslash, no `:`, at most 200 characters.
- A wrong or unsupported zip changes NOTHING; Hearth shows a pop-up with the reason (the first six problems).
- WARNING: very heavy assets (huge pictures, many large fonts) slow Hearth down on the TV, which is about 30 times slower than a PC. Keep icons small (64-256 px square, a few KB each) and fonts to the weights actually used.

## manifest.json (format 1)
```
{
  "format": 1,                      required, the number 1
  "name": "Theme name",             required, text, at most 40 characters
  "author": "Your name",            optional, at most 60 characters
  "colors": {                       optional; three independent choices, each optional
    "theme":  "black|grey|midnight|forest|teal|graphite",
    "widget": "theme|white|warm|blue|amber|grey|charcoal|black",
    "widgetInk": "#RRGGBB",         optional; your own widget colour (clock, date, weather), instead of "widget"; not both
    "icon":   "theme|white|warm|blue|amber|grey|charcoal|black"
  },                                "theme" for widget/icon = Follow theme (the theme's own colour)
  "fonts": {                        optional
    "files":  [{"id": "my-font", "label": "My font", "file": "fonts/my.woff2"}],
    "widget": "my-font",            a font id of this theme or a built-in font id
    "names":  "default"             a font id of this theme, a built-in font id, or "default"
  },                                font ids: 1-32 chars a-z 0-9 -, not the id of a built-in font
  "iconStyle": {                    optional
    "style": "original|mono|soft|accent|gradient|tinted|glyph",
    "tile":  "dark|light"
  },
  "wallpaper": {                    optional; the theme's OWN pictures (png or jpeg), one of the two
    "file": "wallpaper/main.jpg",   one picture, or
    "folder": "wallpaper",          a slideshow of the pictures directly inside this folder (no subfolders)
    "intervalSec": 60,              folder only, optional, whole seconds 5-3600 (else the user's setting)
    "shuffle": true                 folder only, optional (else the user's setting)
  },
  "video": {"file": "video/loop.mp4"},   optional (Hearth 2.3.5); the video wallpaper, switched on by the theme: one mp4, m4v, mov, webm or mkv of at most 100 MB. Older Hearth versions refuse a theme that has this entry
  "saver": {                        optional; the screen saver: same shape as "wallpaper" (file or folder, intervalSec, shuffle), but files may also be gif or mp4; a theme exported by Hearth holds the user's own saver files in "saver/"
    "file": "saver/clip.mp4"
  },
  "icons": [{"app": "app.id", "file": "icons/x.png"}],      one picture per app id (png or jpeg)
  "apps":  [{"id": "app.id", "name": "Edited name"}],       the LIST ORDER is the order of the apps; "name" optional, at most 24 characters
  "cities":[{"name": "Delhi", "lat": 28.6139, "lon": 77.209, "detail": "India"}]
}
```
Unknown keys anywhere in the manifest make the theme refused (a typo must not pass silently). The built-in font ids are listed in Hearth Settings -> Widget -> Font.

## Notes
- `accent` icon style is shown as `soft` in the OLED black theme.
- Applied (everything below): `colors`, `fonts`, `iconStyle`, `video` (switches the video wallpaper on; *Delete this theme* switches it off again), `saver` (replaces the screen saver source while the theme is loaded), `wallpaper` (it replaces the user's wallpaper while the theme is loaded; *Delete this theme* sets the default wallpaper again unless the user chose another one meanwhile; big pictures slow loading; 1920x1080 is the recommended resolution, a good balance of quality and performance, so please resize the theme's wallpapers to it) (they are put into the normal settings, which the user can still change). `icons`, `apps` and `cities` are applied too: icons are shrunk to 160 px and used for the apps whose id is on the TV (others are skipped); the `apps` order goes first and `name` becomes the edited name; `cities` are added at the top of the City list. A mismatch between the theme's apps/icons and the TV's apps shows a pop-up, but the theme is still applied. The user's own per-app icon wins over a theme icon.
- A theme font is read from the TV only while the widget or the names use it; until then, and if the file cannot be read, the text shows in Inter. Use `woff2` or `woff` (smallest); `ttf`/`otf` also work.
- Font weights: Hearth asks for weights 200-700; a font file carries one weight, so choose the file whose weight fits the widget (the widget weight row still applies, the browser fakes the others).
- This folder is a template: copy `manifest.json`, `icons/` and edit. This guide (`theme-guide.md`) may stay in the zip or be deleted (notes are allowed but ignored). The same file lies beside the dummy zip in `docs/theme/`.
- Settings -> Look -> Theme: *Current theme* (← → browse built-in and saved themes), *Save this theme*, *Delete this theme* (the parts the theme set go back to the defaults).
