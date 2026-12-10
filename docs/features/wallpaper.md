# Wallpaper

The wallpaper is the picture behind everything. Open **Settings, Wallpaper**.

- **Wallpaper:** OK opens a picker. Choose plain black (or the theme's colour), one of the **25 photos** that come with Hearth, a **slideshow** of those photos, or your **own picture** or **folder**.
- **Picture size:** *Fill the screen* crops the picture so it covers the whole screen (as before). *Fit* shows the whole picture; where its shape is different from the screen, the plain background shows at the sides or at the top and bottom. Photos are never turned.
- **Change picture every:** from 10 seconds to 1 hour (10, 20, 30 seconds, 1 minute and longer), or **Each visit**: a new picture when Hearth starts again and when you come back to Hearth after at least 1 minute away.
- **Shuffle:** random order, or A to Z.
- **Wallpaper opacity:** lower numbers make the picture softer.
- **Bottom fade:** darkens the bottom of the picture so the icons stay easy to read.

![The wallpaper picker](../screenshots/wallpaper-picker.jpg)

## Online photos

A slideshow of new pictures from the internet, by category. No account and no root needed; the TV must be online.

1. In **Settings, Wallpaper** press OK on the **Wallpaper** row and choose **Photos slideshow (online)** (or press left or right on the row until it says **Slideshow: online photos**).
2. **Wallpaper: online provider** chooses where the pictures come from: **All (shuffled)** (a random one of the three for each batch; if that one does not answer, the other two are tried before the current picture stays), **Wallhaven**, **Picsum (Unsplash photos)** or **Bing daily pictures (archive)**.
3. **Wallpaper: online photos category** (only when the provider is Wallhaven; hidden for All, Picsum and Bing; with All, Wallhaven pictures come from a random category) chooses what they show: All (shuffled through every category below, a random one for each batch of pictures), Nature, Landscapes, Mountains, Forest, Ocean, Space, City, Architecture, Animals, Cars, Abstract or Minimal. Picsum and Bing have no categories.
4. **Wallpaper: next picture now**: OK shows the next online picture at once.
5. **Wallpaper: save current online wallpaper to the TV** (rooted TVs only): OK saves the picture on screen to the TV's Wallpapers folder (`/media/developer/wallpapers`). A pop-up says whether it worked; if so you can choose **Set as wallpaper** (that picture becomes your still wallpaper and the slideshow ends; pick the online slideshow again any time in the Wallpaper row) or **Keep the slideshow going**. The file name comes from the picture (for example `wallhaven-xxxxxx.jpg`, `picsum-237.jpg`, `bing-2024-01-02.jpg`); saving the same picture twice makes no second copy.
6. **Wallpaper: new picture after being away** works as for the other slideshows: a new picture after each restart and when Hearth is back after that long away. A new provider or category shows a new picture as soon as it has loaded.

The wallpaper is never left empty. Hearth fetches the next picture in the background while the current one is on screen (not in the first seconds after the TV starts), so a restart or a return from an app shows a ready picture at once. The picture shown stays until the next one has loaded. When the TV has no internet, or the provider does not answer, the current picture stays and Hearth tries again after 1, 2 and 5 minutes, then every 10 minutes. If the provider fails twice in a row, one pop-up says why (once per provider until Hearth restarts); you can then pick another provider. Until the first online picture has loaded after you switch this on, one of Hearth's own photos stands in.

The providers are free and need no account:

- **Wallhaven** ([wallhaven.cc](https://wallhaven.cc)): only pictures marked safe for work, from its General category, exactly 1920x1080 and under 6 MB. Hearth asks for 24 random pictures at a time.
- **Picsum** ([picsum.photos](https://picsum.photos)): about a thousand photos from [Unsplash](https://unsplash.com), asked for at 1920x1080.
- **Bing daily pictures (archive)**: the pictures of Bing's start page since 2018 (US edition), from the community archive [Bing-Wallpaper-Archive](https://github.com/npanuhin/Bing-Wallpaper-Archive) by npanuhin. They are larger files (about 3.5 MB); the pictures belong to their owners and Microsoft allows them as wallpaper only.

Hearth shows the pictures one by one; they belong to their authors and Hearth only shows them. When the image host allows it, Hearth keeps at most two of them (the next one and the last one shown) in its own storage on the TV, so a restart needs no wait for the internet.

## Your own pictures (rooted TV)

The picker shows a folder browser: a **USB stick**, or **Internal storage** (`/media/developer`). Press OK on a picture to use it. Press OK on **Play this folder as a slideshow** to show every picture in it. When the folder has other folders inside, a second row plays those too. There is no limit on how many pictures.

Hearth makes two folders for you: `/media/developer/wallpapers` for wallpapers and `/media/developer/screensavers` for the screen saver. The picker shows them first. To copy pictures there:

1. From a computer with SSH: `scp photo.jpg root@<TV address>:/media/developer/wallpapers/` (if that fails, try `scp -O photo.jpg ...`).
2. Or open the TV in [webOS Dev Manager](https://github.com/webosbrew/dev-manager-desktop) and use its file manager.
3. Or put the pictures on a USB stick and plug it into the TV.

`<TV address>` is the **IP** number at the bottom right of Hearth's Settings.

Your pictures can also be on a **NAS** or another shared folder in your home network: see [Network folder](network-folder.md).

## Picture size matters

A big picture makes the TV work harder. **The best size is 1920x1080**: it looks good and Hearth stays fast. Please make your pictures that size. The hard limit is **8 MB and 25 megapixels** per picture; a bigger picture is skipped in a slideshow and refused as a single wallpaper. Use JPG, PNG, WebP or BMP. A photo that appears turned the wrong way should be rotated on the computer first.

![Clouds wallpaper](../screenshots/home-clouds.jpg)
![Lava wallpaper](../screenshots/home-lava.jpg)

## Send pictures from your phone (rooted TV)

Put a picture from your phone on the TV without a USB stick.

1. On the TV open **Settings, Wallpaper**, press OK on the wallpaper picker row and choose **Send pictures from your phone** at the top of the picker.
2. The TV shows a QR code and a web address. The phone and the TV must be on the **same Wi-Fi or network**.
3. Scan the code with the phone camera (or type the address into the phone's browser).
4. On the phone page choose a picture and press **Set as Wallpaper**.
5. Hearth saves the picture in the TV's Wallpapers folder and shows it as your wallpaper (the Fit/Fill setting decides how it fills the screen). The phone page then says it is done.

Good to know:

- Back on the remote closes the screen; the sending page on the phone stops working with it, so a stored link no longer opens anything.
- Only phones on your own network can reach it, and only while the screen is open.
- Hearth never deletes the picture on your phone. The copy on the TV can be removed later in the picker (hold OK).
- If the page does not open: check both devices use the same Wi-Fi (not a guest network) and that the address on the TV matches. Run **Test 46** (see [Troubleshooting](../troubleshooting.md)) if a picture stays black.

## Send a video from your phone (rooted TV)

The same QR code works for a video, for the video wallpaper and for the screen saver.

1. On the TV open the picker you want: **Settings, Wallpaper, Video wallpaper**, or the screen saver's picture picker. Choose **Send a video from your phone** at the top.
2. Scan the code (phone and TV on the same network), press **Choose video** on the phone page and then **Set as video wallpaper** or **Set as screensaver**, whichever the page shows.
3. A bar on the phone and one on the TV show how much has arrived. There is no size limit; the phone page refuses a video only when the TV does not have enough free space.
4. When the last byte is in, Hearth saves the file (video wallpaper: `hearth-videos`, screen saver: `screensavers`) and sets it. The picture wallpaper shows again, with an error message, if the TV cannot play that file.

Good to know: the page shows no preview of a video. If the connection breaks half way, no half file is kept and the old wallpaper stays. Large videos take a while over Wi-Fi; keep the TV screen open until the bar is full. The formats are the ones listed under *Video wallpaper* below.

## Delete a picture from the picker (rooted TV)

In the picker, **hold OK** on a picture, video, theme, language file or folder to delete it from the TV. Hearth asks first; a folder asks twice. Only files inside Hearth's own folders can be deleted.

## Opacity

**Wallpaper: opacity** (Wallpaper tab) sets how solid the picture is. Lower values soften it toward black.

## Video wallpaper (rooted TV, experimental)

A looping video behind the home row.

1. Copy your video to `/media/developer/hearth-videos` on the TV, or put it on a USB stick.
2. In **Settings, Wallpaper** press OK on **Video wallpaper** and pick the file (.mp4, .m4v, .mov or .webm). Left or right on the row turns it off or on.
3. Go back to Home. The picture wallpaper shows until the video starts, and again if the video fails.

Formats: most likely to work are .mp4 with H.264 up to 1080p, HEVC (H.265), and .webm with VP9. 4K H.264 at 60 fps, 10-bit H.264 and AV1 may or may not play on your TV. The video runs only while Hearth is in front and uses more of the TV than a picture, so older TVs may stutter; choose a shorter, lower-resolution clip if so. While a video wallpaper is on, the picture rows are greyed out.

The picker shows a preview of a large picture faster than before: it reads the file in big pieces and shrinks it in the web view. A very large picture can still take a few seconds the first time.
