# Language files

Hearth is in English by default. Machine translations are marked *(machine translated)*.

## Use an included language (every TV)

**Settings, System, Hearth language**, then Left or Right. Missing texts stay in English. The list is at the end of this page.

## Load your own language file (rooted TVs)

1. Put the file on the TV in `/media/developer/languages`, or on a USB drive (the file name must end in `.json`).
2. In Hearth open **Settings → System** and press OK on **Hearth language**.
3. Pick the folder or drive, then the file. A wrong file changes nothing and the pop-up says why.
4. Your file joins the arrows list, after the languages that come with Hearth. **Remove the language file** takes it out again.

Loading your own file needs a rooted TV; choosing a language that comes with Hearth does not. Your own file and the bundled languages do not replace each other.

## Make a language file

Start from the English base file: [`languages/en.json`](languages/en.json). Copy it, then change:

- `"language"`: the name shown in Settings (up to 30 characters), for example `"Deutsch"`.
- `"code"`: the language code, for example `"de"` or `"pt-BR"` (optional for your own file; required for a file you share, and the file is named `<code>.json`).
- the texts under `"strings"`: translate the part after the colon, never the key on the left.

A file looks like this:

```json
{
  "format": 1,
  "language": "Deutsch",
  "code": "de",
  "strings": {
    "pref.theme.label": "Thema",
    "pref.quietSec.label": "Ruhemodus"
  }
}
```

Rules, checked when the file is loaded:

- The file is UTF-8 JSON, at most 400 KB, and `"format"` is `1`.
- Keep every `{placeholder}` exactly as in English (for example `{name}` or `{n}`): the same ones, no more, no fewer. The text around them may move.
- A text is not empty (one exception: `homekey.pluralSuffix` may be `""` for a language without a plural ending), has no more than 1000 characters and no control characters (a line break is allowed).
- Keys that Hearth does not know are ignored; keys you leave out stay English. You do not have to translate everything.

## Limits

- Hearth shows the letters the TV's fonts have. Latin, Cyrillic, Greek, Arabic and Thai packs come with Hearth. Arabic menus are laid out left to right. Chinese, Japanese, Korean and Hebrew are **not supported**.
- The menu changes at once; a few texts (such as lists that were already open) change after Hearth restarts.
- When a new Hearth version adds texts, they show in English until your file is updated.

## Share your translation

1. Name the file after the code, for example `de.json` or `pt-BR.json`, and load it on your TV first to see that the letters show.
2. Open a GitHub issue with the **Translation** form and attach the file as a `.zip` (GitHub does not take `.json`). A pull request that adds `docs/languages/packs/<code>.json` also works.
3. Maintainers add the file to the folder [`docs/languages/packs`](https://github.com/rudra-avatar/Hearth/tree/main/docs/languages/packs) (the file name must be `<code>.json` and the `"code"` inside must match) and to the list below, with your name if you want it. Your wording is not changed.
4. The next Hearth release carries it inside the app (the build copies every file of that folder; a wrong file stops the build). From then on everybody, rooted or not, picks it with the arrows.

**Included languages**

| Language | Written by |
|---|---|
| Français | Foxinou35 (issue #33) |
| Italiano | doppiaRR (pull request #55) |
| Polski | sir_RAFIK (issue #35) |
| Português (Brasil) | assanches (issue #38) |
| ไทย | MangaThatsFine (pull request #56) |
| Ελληνικά | TheoGal (issue #64) |
| Nederlands | wouzzie (pull request #61) |
| Bahasa Indonesia, Español, Deutsch, العربية, Русский | Translated by Claude (Anthropic), not a native speaker |

Some newer texts in every pack were also machine translated. Corrections are welcome through the *Translation* form.

## Keep a language file up to date

Each release lists the texts that are new or changed: maintainers run `node scripts/lang-check.mjs` and post the list with the release. Add the new keys to your file; for changed ones re-read the English text. A pack needs no update to keep working, because texts it lacks stay English. When a language that comes with Hearth is improved, the new Hearth version replaces the copy on the TV by itself (once, after the update).
