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

1. In **Settings, Wallpaper** press left or right on the **Wallpaper** row until it says **Slideshow: online photos**.
2. **Wallpaper: online photos category** chooses what they show: Nature, Landscapes, Mountains, Forest, Ocean, Space, City, Architecture, Animals, Cars, Abstract or Minimal.
3. **Wallpaper: new picture after being away** works as for the other slideshows: a new picture after each restart and when Hearth is back after that long away. A new category shows a new picture at once.

The pictures come from [wallhaven.cc](https://wallhaven.cc)'s public search: only pictures marked safe for work, from its General category, exactly 1920x1080. Hearth asks for 24 random pictures at a time and shows them one by one. When the TV has no internet the plain background stays and Hearth tries again once a minute. The pictures belong to their uploaders; Hearth only shows them and keeps no copy.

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
5. Hearth crops the picture to 16:9, saves it in the TV's Wallpapers folder and shows it as your wallpaper. The phone page then says it is done.

Good to know:

- Back on the remote closes the screen; the sending page on the phone stops working with it, so a stored link no longer opens anything.
- Only phones on your own network can reach it, and only while the screen is open.
- Hearth never deletes the picture on your phone. The copy on the TV can be removed later in the picker (hold OK).
- If the page does not open: check both devices use the same Wi-Fi (not a guest network) and that the address on the TV matches. Run **Test 46** (see [Troubleshooting](../troubleshooting.md)) if a picture stays black.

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
