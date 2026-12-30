# Wallpaper

Open **Settings, Wallpaper**.

| Row | What it does |
|---|---|
| **Wallpaper** | Plain colour, one of 25 photos, a slideshow, online photos, or your own picture or folder |
| **Picture size** | **Fill** crops to cover the screen. **Fit** shows the whole picture |
| **Wallpaper: new picture after being away** | 1 to 60 minutes. Also changes after a restart |
| **Wallpaper: change while Hearth is open** | Off by default. Also changes while Hearth is on screen |
| **Wallpaper: shuffle** | Random order, or A to Z |
| **Wallpaper: opacity** | Lower is softer |
| **Wallpaper: bottom fade** | Darkens the bottom so icons stay readable |
| **Video wallpaper** (experimental, rooted) | A looping video |

![Wallpaper picker](../screenshots/wallpaper-picker.jpg)

## Online photos

Needs internet, but no account and no root.

1. On the **Wallpaper** row choose **Photos slideshow (online)**.
2. **Wallpaper: online provider:** All (shuffled), Wallhaven, Picsum, Bing, WordPress Photo Directory or Minimalistic Collection.
3. **Wallpaper: online photos category:** Wallhaven only.
4. **Wallpaper: next picture now** shows the next one.
5. **Wallpaper: save current online wallpaper to the TV** (rooted) keeps the picture.

The current picture stays until the next one has loaded. Without internet Hearth keeps it and tries again later.

??? note "Where the pictures come from"
    [Wallhaven](https://wallhaven.cc) (safe-for-work, General category), [Picsum](https://picsum.photos) (photos from [Unsplash](https://unsplash.com)) and Bing daily pictures from [Bing-Wallpaper-Archive](https://github.com/npanuhin/Bing-Wallpaper-Archive), the [WordPress Photo Directory](https://wordpress.org/photos/) (CC0) and the [Minimalistic Wallpaper Collection](https://github.com/DenverCoder1/minimalistic-wallpaper-collection) kept by DenverCoder1. Pictures belong to their authors. Bing's may be used as wallpaper only. The Minimalistic Collection says it holds no rights to its pictures; Hearth ships none of them.

## Your own pictures (rooted)

Pick a file from a USB drive or internal storage, or choose **Play this folder as a slideshow**.

Copy files to `/media/developer/wallpapers` with `scp -O photo.jpg root@<TV address>:/media/developer/wallpapers/`, with [webOS Dev Manager](https://github.com/webosbrew/dev-manager-desktop), or from USB. A [network folder](network-folder.md) works too.

**Size:** 1920x1080 is best. The limit is 8 MB and 25 megapixels. Use JPG, PNG, WebP or BMP.

## Send from your phone (rooted)

1. In the picker choose **Send pictures from your phone** or **Send a video from your phone**.
2. Scan the QR code. Phone and TV must be on the same network.
3. Choose the file on the phone and send it.

Keep the TV screen open until it finishes. It works for the video wallpaper and the screen saver too.

## Delete a file (rooted)

Hold **OK** on it in the picker. Only files in Hearth's own folders can be deleted.

## Video wallpaper

1. Copy the video to `/media/developer/hearth-videos` or a USB drive.
2. Choose it on the **Video wallpaper** row.

MP4 (H.264 up to 1080p, or HEVC) and WebM (VP9) work best. If a video fails, the picture wallpaper returns. Older TVs may stutter. Picture rows are grey while a video is on.
