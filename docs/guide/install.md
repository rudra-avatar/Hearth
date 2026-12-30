# Step 3: Install Hearth

Pick **one** way.

| Way | For |
|---|---|
| A. Homebrew Channel | Rooted TVs (easiest, with updates) |
| B. webOS Dev Manager | Any TV, from a computer or Android phone |
| C. SSH | Rooted TVs, typed commands |

## A. Homebrew Channel

1. Open the **Homebrew Channel**, then **Settings**.
2. **Add repository** and type: `https://raw.githubusercontent.com/rudra-avatar/Hearth/main/repo/apps.json`
3. Open **Hearth** in the app list and choose **Install**.

## B. webOS Dev Manager

Get it: [Android](https://play.google.com/store/apps/details?id=org.webosbrew.devman) or [Windows, Mac, Linux](https://github.com/webosbrew/dev-manager-desktop) (no iPhone version that we know of). Download `tld.my.customlauncher_<version>_all.ipk` from [Releases](https://github.com/rudra-avatar/Hearth/releases). Use the same network as the TV.

**Connect a TV that is not rooted**

1. Open the [Developer Mode](developer-mode.md) app. **Dev Mode Status** and **Key Server** must be on.
2. In Dev Manager, **Add device**: type the **IP address** and **passphrase** shown on the TV.

**Connect a rooted TV**

1. In the Homebrew Channel settings switch **Enable SSH server** on.
2. In Dev Manager, **Add device**: the TV's IP address, port `22`, user `root`, password `alpine` (unless you changed it).

![Adding a rooted TV](../screenshots/devmanager-add-rooted.png)

**Install**

Open the TV's **Apps** page, press **Install**, choose the `.ipk` file, then open Hearth on the TV.

## C. SSH

Replace `<version>` and `TV_IP`:

```
scp -O tld.my.customlauncher_<version>_all.ipk root@TV_IP:/tmp/
ssh root@TV_IP
luna-send -i luna://com.webos.appInstallService/dev/install '{"id":"com.ares.defaultName","ipkUrl":"/tmp/tld.my.customlauncher_<version>_all.ipk","subscribe":true}'
luna-send -n 1 luna://com.webos.applicationManager/launch '{"id":"tld.my.customlauncher"}'
```

## Typing without the TV remote

- [LG Power](https://play.google.com/store/apps/details?id=com.nic.lgpower) (free Android remote with a keyboard; a hobby project, [source](https://github.com/Nicsilver/LGPower)).
- From a computer: `ares-launch org.webosbrew.hbchannel -p '{"launchMode":"addRepository","url":"https://raw.githubusercontent.com/rudra-avatar/Hearth/main/repo/apps.json"}'`

## SSH: typing to the TV from a computer

Only needed for way C and some fixes. Switch the SSH server on in the Homebrew Channel, then type `ssh root@<TV address>` (password `alpine` unless changed). A Developer Mode TV uses port 9922 and user `prisoner` instead; Dev Manager handles this for you.

## webOS 3

Hearth installs the same way on webOS 3; one file serves every TV.

- **Home button:** use the *helper* or **Map home button**. The SAM and *TV input* choices are not shown, because they can stop these TVs from starting.
- **Opening at switch-on** is experimental. On some webOS 3 TVs opening an app at switch-on makes the TV hang at the logo.
- What users have reported: [What works on your TV](../tv-support.md).

## webOS 4.10: update stuck at 75 %

Older Hearth versions cannot update themselves on some webOS 4.10 TVs. Install the newer version once by hand on a rooted TV: copy the `.ipk` to `/tmp/hearth.ipk`, then run over SSH:

```
luna-send -w 60000 -i -f luna://com.webos.appInstallService/dev/install '{"id":"tld.my.customlauncher","ipkUrl":"/tmp/hearth.ipk","subscribe":true}'
```

## Updating and removing

- **Update:** press **Update** in the Homebrew Channel, use **Settings, System, Check for updates** in Hearth, or install the newer `.ipk`. Your apps, order, names and favourites stay.
- **From 1.x to 2.0.0** the look resets once. **Settings, Look, Restore my settings from before the update** brings it back.
- **Remove (rooted):** **Settings, System, Uninstall Hearth and undo all system changes**. Your own pictures and themes stay.
- **Remove (not rooted):** **Uninstall** in Dev Manager.

## Next

[Learn to use Hearth](../features/using.md).
