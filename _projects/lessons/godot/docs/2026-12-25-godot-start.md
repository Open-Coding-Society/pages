---
layout: post
title: Set Up and Play OCS VR
description: Install Godot, open the OCS VR game on your own computer, sign in and play, with the Quest steps at the end
permalink: /godot/
categories: [Godot]
author: Aryan Malik
breadcrumb: true
toc: true
---

[OCS VR](https://github.com/Open-Coding-Society/vr-game) is a game that teaches how computers and networks work. Our team makes it in **Godot**, a free game engine. This page takes you from nothing installed to playing it on your own computer. You don't need a headset.

| Part | What you do |
| --- | --- |
| 1 | Install Godot |
| 2 | Get the game |
| 3 | Run it |
| 4 | Sign in and play |
| 5 | Play it on a Quest, if you have one |

**You need:**

- A Windows, Mac or Linux computer, not a phone or a Chromebook. If you don't have one, work with a partner.
- Git and a terminal. If you set up your computer for OCS, you have both. If not, do the [OCS computer setup]({{ site.baseurl }}/tools/os) first.
- About 2 GB of free space.

## 1. Install Godot

Godot has no installer. You download one program, unzip it and open it. Use **version 4.7.2, standard**, because the game is made in that one. Don't take the .NET version.

| Your computer | Download | Then |
| --- | --- | --- |
| Windows | [Godot 4.7.2 for Windows](https://github.com/godotengine/godot/releases/download/4.7.2-stable/Godot_v4.7.2-stable_win64.exe.zip) | Unzip it to a folder like `C:\Godot` and open the `.exe` that doesn't say `console` |
| Mac | [Godot 4.7.2 for macOS](https://github.com/godotengine/godot/releases/download/4.7.2-stable/Godot_v4.7.2-stable_macos.universal.zip) | Unzip it and drag **Godot** into **Applications** |
| Linux | [Godot 4.7.2 for Linux](https://github.com/godotengine/godot/releases/download/4.7.2-stable/Godot_v4.7.2-stable_linux.x86_64.zip) | Unzip it, allow the file to run in its **Properties**, and open it |

Open Godot. The **Project Manager** appears. It lists your projects, so it's empty for now. Leave it open.

**Keep Godot and the game out of OneDrive and iCloud.** Syncing locks files while Godot is writing them.

## 2. Get the game

### Copy it to your computer

`git clone` copies the whole game from GitHub, about 330 MB. It goes in your `opencs` folder, beside your other OCS projects.

**Mac or Linux.** Open a terminal and run these one at a time:

```bash
mkdir -p ~/opencs
cd ~/opencs
git clone https://github.com/Open-Coding-Society/vr-game.git
```

**Windows.** Godot is a Windows program, so the game goes in a Windows folder, not inside Ubuntu. Open your Ubuntu terminal and run these one at a time. Change `YOUR_NAME` to your Windows user name:

```bash
cd "/mnt/c/Users/YOUR_NAME"
mkdir -p opencs
cd opencs
git clone https://github.com/Open-Coding-Society/vr-game.git
```

Not sure of your user name? Run `ls /mnt/c/Users` to see the names on your computer.

### Open it in Godot

1. In the Project Manager, click **Import**.
2. Find your `opencs` folder, open `vr-game`, and choose `project.godot`. On Windows it's in `C:\Users\YOUR_NAME\opencs\vr-game`.
3. Leave **Edit Now** ticked and click **Import**.

**The first time is slow: about 5 to 15 minutes.** Godot is getting every 3D model ready for your computer. Leave it open until the bar is gone. After that, the game opens much faster.

## 3. Run it

The run buttons are at the top right of Godot.

![The run buttons at the top right of the Godot editor]({{ site.baseurl }}/images/projects/godot/run-buttons.png)

1. Click the **play sign**, the first button. The game opens in its own window and shows the home menu.
2. To stop it, close the game's window or click the square.

**Next time,** open Godot, double click the game in the Project Manager and click the play sign.

### Update the game

The game keeps getting better, and lessons need the newest version. Close Godot and run these one at a time. On Windows, the first line is `cd "/mnt/c/Users/YOUR_NAME/opencs/vr-game"`.

```bash
cd ~/opencs/vr-game
git pull
```

Open the game in Godot again and wait for the import to finish.

## 4. Sign in and play

1. On the home menu, click **Sign in with your OCS account**.
2. Type the same user ID and password as on this website, and click **Sign in**. **Choose how to play** opens.
3. Click **Start** beside "New here? Start with Story Mode, IRL, Act 1." You set up your first PC there.

![Choose how to play, with a Start button for Story Mode, IRL, Act 1 and four cards]({{ site.baseurl }}/images/projects/godot/choose-how-to-play.jpg)

| Card | What it's for |
| --- | --- |
| **Free Play** | Pick any level you like, in any order |
| **Story Mode** | The levels in order, one after another. **Start here** |
| **Open World** | No level at all. You get a desk and every part, and build what you want |
| **Troubleshoot** | Something is secretly broken. Find it and fix it against the clock |

**How to play with a mouse:**

- **To move a part,** press on it, drag it to its place and let go.
- **Stuck?** Press **H** or click **I'm stuck**. Hints are free.
- **To leave a level,** press **Esc**.

Your progress is saved to your OCS account, so you can carry on from another computer. If you click **Play locally** instead, it stays on your computer until somebody signs in there. Then it goes to that person's account.

Want to make your own game? Start with [Hello World in Godot]({{ site.baseurl }}/godot/hello-world).

## If something is wrong on your computer

| What you see | What to do |
| --- | --- |
| `git: command not found` | Do the [OCS computer setup]({{ site.baseurl }}/tools/os) first |
| `destination path 'vr-game' already exists` | You already have a copy. Open that one |
| Godot can't find `project.godot` | Choose the file inside `vr-game`, not the `opencs` folder |
| Godot says the project was made in another version | You have a different Godot. Get 4.7.2 from part 1 |
| The bar looks stuck | The first import is still going. Wait for it to finish |
| You can't sign in | Use the user ID and password from this website. No account yet? [Sign up]({{ site.baseurl }}/signup) first |
| The wrong thing starts | You clicked a different run button. Use the first one, the play sign |
| A message about OpenXR | That's normal without a headset. The game still runs in a window |

## 5. Play it on a Quest

This part is optional. You can play every level on your computer too.

**The Quest 3 in class already has the game.** It's the **Quest 3**, not the 3S.

1. Put the headset on and open the app library.
2. Open **OCSVR**. If you don't see it, look under **Unknown Sources**. That's where a Quest keeps apps that didn't come from its store.
3. Sign in with **your own** OCS account, and play. You pick parts up with the controllers instead of the mouse.
4. **Sign out when you're done.** The headset is shared, and the next person's progress would go to your account.

If the headset itself asks for a login or a PIN, ask Mr. Mortensen.

Testing on the headset isn't done yet, so expect some problems. If something doesn't work, tell us on [the game's issues page](https://github.com/Open-Coding-Society/vr-game/issues).

### If the game isn't installed

You put it on from a computer that already runs the game, with a USB cable that carries data.

1. **Get the headset ready.** Turn on **Developer Mode** in the Meta Horizon phone app. An adult with a verified Meta developer account has to do this. On Windows, also install [Meta's ADB driver](https://developers.meta.com/horizon/downloads/package/oculus-adb-drivers/).
2. **Get your computer ready.** Open `vr-game` in Godot and follow [The build tools]({{ site.baseurl }}/godot/plugins#the-build-tools). This is the longest step, but you only do it once. Stop before "The export", because the game already has those settings.
3. Plug the headset in, put it on, and allow **USB debugging** when it asks.
4. In Godot, click the **Remote Deploy** button beside the run buttons and choose the headset. The first time takes several minutes. Then the game starts on the headset.

### Update the game on the Quest

Use the **same computer** that put the game on the headset. Each computer signs the game with its own key, and a Quest only takes an update with the same key.

1. [Update the game](#update-the-game) on the computer.
2. Plug the headset in and click **Remote Deploy** again. The new version replaces the old one.

**Using a different computer?** Uninstall OCSVR on the headset first, and then install it as above. Progress saved to an OCS account comes back when you sign in. Anything that wasn't saved to an account is lost.
