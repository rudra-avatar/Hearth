# Home button without root: Home Helper

Hearth itself cannot take over the Home button on a TV that is not rooted. **Home Helper by TheoGal** can: it is a separate, free project made for exactly this. With it, the Home button (and, if you want, the app buttons on the Magic Remote) opens Hearth. Developer Mode is enough; no root is needed.

!!! note
    Home Helper is not part of Hearth, and Hearth does not install it. The facts below come from its own page ([github.com/TheoGal/lg-homehelper](https://github.com/TheoGal/lg-homehelper)), which is the place to check for the newest version and its limits. The Hearth author has not tested it. Its author reports it works with Hearth on an LG C3 (firmware 43.91.26, webOS 26).

## What you need

- A TV with **Developer Mode** on (see [Developer Mode](../guide/developer-mode.md)).
- Hearth installed (see [Install Hearth](../guide/install.md)).
- **Both** Home Helper packages from its [latest release](https://github.com/TheoGal/lg-homehelper/releases/latest):
    - `io.github.theogal.homehelper_<version>_arm.ipk`: the helper that catches the Home button.
    - `io.github.theogal.homehelper.settings_<version>_all.ipk`: the settings app where you start the helper and pick the app.
- The TV on your home network (Wi-Fi or Ethernet; the internet is not needed). Without a network the Home button still works, but the helper cannot bring you back to Hearth when another app closes.

## Install

Install both files the same way you installed Hearth: with **webOS Dev Manager** (open the TV's Apps page and install each .ipk), or from a computer with the webOS CLI:

```
ares-install --device tv io.github.theogal.homehelper_<version>_arm.ipk
ares-install --device tv io.github.theogal.homehelper.settings_<version>_all.ipk
```

You will see **two new tiles** in LG Home, *Home Helper* and *Home Helper Settings*. Both open the settings screen; both are needed. They are visible on purpose, so you can find and remove them from LG's own app menu later.

## Set up

1. Open **Home Helper Settings** on the TV and choose **Start Home Helper**. The first time, the TV asks you to allow a device that wants to connect: choose **Allow**.
2. Pick **Hearth** in the app list (right side, OK). The first entry, *LG Home*, leaves the Home button as it is.

From then on the helper starts by itself at every boot. Press **Home**: Hearth opens.

## Good to know

- **Full boot.** If the TV was switched off completely (Quick Start+ off), the helper only starts about 30 to 45 seconds after the TV does, so Home opens Hearth only after that. With **Quick Start+** on and the power saving *auto power-off timer* off, the helper keeps running in standby and answers at once.
- **Tip.** Set the TV's start screen to *last input used* instead of *home screen*. The TV then boots into your last input and, half a minute later, Home opens Hearth.
- **Back.** When an app has used up its own Back steps and closes, you land in Hearth instead of LG Home.
- **IR remote.** A plain IR remote works too, with a short flash of LG Home before Hearth opens.
- **One Home helper only.** Do not run it together with Clean Your TV's Home Helper: both would react to the Home key.
- **If Developer Mode runs out,** the TV removes the apps. Reinstall both and repeat the set-up. After updating Home Helper, restart the TV.

## App buttons (optional)

Home Helper can also make the app buttons on the Magic Remote (the ones with a streaming logo) open any app. In **Home Helper Settings** choose **App buttons**, **Learn a new button**, press the button, then pick the app. You can rename, remap or forget each button there. Home, Back, OK, the arrows, volume, channels, the number keys, the coloured buttons and power cannot be changed.

## Emergency stop and uninstall

- **Home three times within two seconds** stops the helper and gives the Home button back to LG Home. It stays off until you start it again in Home Helper Settings.
- With Hearth as the target, the emergency stop can leave the Magic Remote pointer unresponsive for a few seconds (Hearth hides the pointer on its own). Hold the remote still for a few seconds and it works again. Stopping from Home Helper Settings does not do this.
- **To uninstall:** first choose **Stop Home Helper** in Home Helper Settings and wait for *Home Helper is stopped*. Then remove both apps from LG's own app menu (edit mode: hold OK on a tile, then *Delete*). If you uninstalled without stopping, nothing breaks; to clear the leftover boot task, reinstall both, stop the helper, uninstall again.

## Start the TV in Hearth (optional)

With the TV set to start with the *last input used*, you can register Hearth as a TV input so a full boot opens it straight away. This needs a terminal on the TV (for example the one in webOS Dev Manager):

```
luna-send-pub -n 1 luna://com.webos.service.eim/addDevice '{"appId":"tld.my.customlauncher","pigImage":"","mvpdIcon":""}'
```

To undo it (also before you uninstall Hearth or choose another home app):

```
luna-send-pub -n 1 luna://com.webos.service.eim/deleteDevice '{"appId":"tld.my.customlauncher"}'
```

Hearth then appears in the TV's list of inputs.

## Other ways without root

If Home Helper does not work on your TV, see [Without root](no-root.md): Quick Access (hold a number key 1 to 9) opens Hearth from any screen, and a second device can watch the TV and open Hearth.

If your TV is rooted, you do not need Home Helper: Hearth has its own Home button settings (see [System](system.md)).
