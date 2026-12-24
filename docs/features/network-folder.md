# Network folder (rooted TVs, experimental)

A **network folder** is a folder on another device in your home: a **NAS** (a small computer with disks that keeps your files), a router with a disk plugged in, or a PC. Hearth can read pictures, themes and language files from it, so you do not have to copy them onto the TV or a USB stick.

Hearth **only reads** from it. It never writes, changes or deletes anything on the NAS.

## What you need

- A rooted TV, on the same network as the NAS or PC.
- The NAS **address**, such as `192.168.1.71`.
- The **shared folder** name, shared with SMB (Windows sharing).
- A user name and password, only if the NAS asks.

## Set it up

1. **Settings, Wallpaper**, press OK on **Wallpaper**.
2. Choose **Network folder (not set up)**, the last row.
3. Type the address and shared folder, plus the login if needed.
4. Choose **Connect**.

One set-up serves every picker: wallpaper, screen saver, icon, theme and language.

## Use it

- **Wallpaper:** open **Network folder**, pick a picture, or press OK on **Play this folder as a slideshow**.
- **Screen saver (experimental):** in **Settings, Screen saver, Pictures**, open **Network folder** and pick a folder or a picture. A saver that follows the wallpaper uses the network folder too, when the wallpaper comes from it.
- **Icon, theme and language:** open **Network folder** in that picker and pick the file. Hearth reads the file once, when you pick it, and keeps its own copy, so these keep working when the NAS is off.

## What happens when the NAS is not there

The TV forgets the connection at every restart. Hearth connects again by itself, **only when something needs the folder**, so a start-up is never held back by a NAS that is off. If the NAS is off, asleep or the network is down, Hearth gives up after a while (about 25 seconds for one try) and uses the **default** of that place instead. It does **not** keep showing the last picture from the NAS, because that picture is gone from the TV when the connection is gone.

| Where | What you see when the NAS cannot be reached | Your choice | When the NAS is back |
| --- | --- | --- | --- |
| **Wallpaper** | The default background (plain black or the theme's colour) and a short message. | Stays saved. | A restart brings the folder back. |
| **Screen saver** | The built-in fireplace video. | Stays saved. | After a restart Hearth looks for the NAS every 20 seconds for 2 minutes, then plays your folder. If the NAS comes later, switch the saver off and on in **Settings, Screen saver**. |
| **Icon, theme, language** | A message; nothing changes. | What was set before stays. | Pick the file again. |

Icon, theme and language files are read **once**, when you pick them, and Hearth keeps its own copy. They keep working with the NAS off.

A file that fails to load from a USB drive keeps the last picture on screen. Only the network folder shows the default instead, because a NAS that is off is expected, not an error to hide.

## Change or forget it

In the picker choose **Change or forget the network folder**. **Disconnect and forget** removes the address and password from the TV. The NAS is not touched.

??? note "How it works, and your password"
    Hearth mounts the share read-only at `/tmp/hearth-netfolder`, trying SMB 3.0, 2.1, 2.0 and 1.0. Without a user name it connects as a guest. The login is kept on the TV in a file only root can read, is never logged or shown again, and nothing is added to the TV's start-up.

## When it does not connect

| The picker says | What it means | What to try |
| --- | --- | --- |
| The NAS refused the user name or password | The NAS knows you are there but did not accept the login. | Type both again; check capital letters. |
| The NAS does not let guests in | You left the user name empty, and the NAS does not allow guests. | Turn on the NAS guest account, or type a user name and password. |
| There is no shared folder with that name | The NAS answered, but has no shared folder with that name. | Check the spelling in the NAS settings. |
| The NAS does not answer | Nothing replied at that address. | Is the NAS on? Is it on the same network as the TV? |
| That address is not found on the network | A name was typed that the TV cannot turn into a number. | Type the number address instead. |
| The address, folder or user name has characters that cannot be used | One of the texts has a sign Hearth cannot pass on safely. | Use letters, digits and the usual signs (`. - _`). |

The log of the last attempts is in `/tmp/hearth-netfolder.log` on the TV (you need SSH to read it). It never contains the password. The screen saver writes its own lines about the network folder to `/tmp/launcher-screensaver.log`.

To try the connection by hand over SSH: `sh /media/developer/apps/usr/palm/applications/tld.my.customlauncher/netfolder/netfolder.sh set <NAS address> <shared folder> [user password]` prints `result=ok` when it works, `... status` shows what is saved, and `... forget` removes it.

## Good to know

- **Not tested on a TV yet.** Some TVs lack the needed support; the picker then says why.
- Give the NAS a fixed address, and use a cable if videos stutter.
- The first connection and big folders can be slow. **Back** cancels.
