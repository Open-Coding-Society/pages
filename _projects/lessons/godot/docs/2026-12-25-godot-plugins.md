---
layout: post
title: Godot Plugins and Quest Setup
description: Install plugins, write a tiny one of your own, and set Godot up for the Meta Quest
permalink: /godot/plugins
categories: [Godot]
author: Aryan Malik
breadcrumb: true
toc: true
---

A **plugin** adds something to Godot: new nodes, new buttons in the editor, or support for a device such as a VR headset. This post covers installing one, writing one, and the plugin setup our team uses for the Meta Quest.

## Where plugins live

Every plugin goes in a folder called `addons` inside your project. Plugins belong to the **project**, not to your computer. Commit the `addons` folder to GitHub and your whole team gets the same plugins at the same versions.

## Install one from the Asset Store

1. Open the **Asset Store** tab at the top of the editor. Older versions call it **AssetLib**.
2. The first time, click **Go Online**. New copies of Godot start offline.
3. Search for the plugin, open it and click **Download**.
4. When it's ready, click **Install...**, look over the list of files and click **Install**. Most plugins land in `addons`.

![The Asset Store tab with the Go Online button]({{ site.baseurl }}/images/projects/godot/asset-store.png)

**From GitHub instead:** download the plugin from the project's **Releases** page, unzip it, and copy its `addons` folder into your project folder.

Plugins are other people's code running on your computer. Before you install one, check who made it, when it was last updated and which Godot versions it supports.

## Turn it on

1. Open **Project > Project Settings** and go to the **Plugins** tab.
2. Tick **Enabled** next to the plugin.

![The Plugins tab with Hello Plugin turned on]({{ site.baseurl }}/images/projects/godot/plugins.png)

**Not in the list?** That can be normal. Only **editor plugins**, the ones with a `plugin.cfg` file, show up here. Some add-ons are just scripts and scenes you use directly. Others are built as a **GDExtension**, which Godot loads by itself. The Quest plugin below is one of those.

## Write your own

The best way to understand plugins is to make a tiny one. In the **FileSystem** panel, right click `res://` and use **Create New** to make a folder called `addons` with a folder called `hello` inside it. The plugin is two text files in there. You can make them in any code editor, such as VS Code.

`addons/hello/plugin.cfg` describes it:

```ini
[plugin]

name="Hello Plugin"
description="Adds a menu item that prints a message."
author="OCS VR team"
version="1.0"
script="hello.gd"
```

`addons/hello/hello.gd` does the work:

```python
@tool
extends EditorPlugin


func _enter_tree() -> void:
	add_tool_menu_item("Say hello", _say_hello)


func _exit_tree() -> void:
	remove_tool_menu_item("Say hello")


func _say_hello() -> void:
	print("Hello from my first plugin!")
```

Turn it on in the **Plugins** tab, then choose **Project > Tools > Say hello**. The message appears in the **Output** panel.

- `@tool` lets the script run inside the editor, not only in the game.
- `_enter_tree` runs when the plugin is turned on, and `_exit_tree` when it's turned off. Always remove in the second what you added in the first.

The menu item could just as well rename files or place a hundred trees. Many editor plugins start out this way.

## Set up Godot for the Meta Quest

You only need this part to build an app for a headset. It is the setup behind [OCS VR](https://github.com/Open-Coding-Society/vr-game).

**Only want to play OCS VR on a Quest?** Go to [Set Up and Play OCS VR]({{ site.baseurl }}/godot/#5-play-it-on-a-quest) instead.

**What we know so far:** these steps build an app file for OCS VR, and the same game runs on a computer. Testing on a headset isn't done yet. If you have a Quest, expect to find problems, and please tell us what you see on [the game's issues page](https://github.com/Open-Coding-Society/vr-game/issues).

### The plugins

| Plugin | What it does | Do you need it? |
| --- | --- | --- |
| [Godot OpenXR Vendors](https://github.com/GodotVR/godot_openxr_vendors/releases) | Adds the settings and features of each headset brand, such as passthrough on the Quest | Yes, for the Meta export options below. OCS VR uses 5.2.0 |
| [Godot XR Tools](https://github.com/GodotVR/godot-xr-tools) | Ready made grabbing, pointing and moving around | Optional. OCS VR wrote its own grabbing instead |

To install the first one, search the Asset Store for **OpenXR vendors**. From GitHub, download `godotopenxrvendorsaddon.zip` from its Releases page and copy the `godotopenxrvendors` folder inside it into your project's `addons` folder.

**OpenXR** itself, the standard that lets one game talk to many headsets, is already built into Godot.

### The project settings

In **Project > Project Settings**:

1. **XR > OpenXR**: turn **Enabled** on.
2. **XR > Shaders**: turn **Enabled** on.
3. **Rendering > Renderer**: use **Mobile**.
4. Turn on **Advanced Settings** at the top right of the window. Then in **Rendering > Textures > VRAM Compression**, turn on **Import ETC2 ASTC**, the picture format the headset reads.

Then click **Save & Restart**.

### The VR scene

Those settings only get a project ready. The coin game from the last post won't turn into a VR game by itself. A VR scene also needs:

- an **XROrigin3D**, the center of the player's space
- an **XRCamera3D** inside it, which follows the player's head
- a short script that starts VR when the game opens

Godot's guide to [setting up XR](https://docs.godotengine.org/en/4.7/tutorials/xr/setting_up_xr.html) has the scene and the script to copy.

### The build tools

A Quest runs Android, so Godot needs the Android tools to build for it. These are the versions our team uses with Godot 4.7.2:

| Tool | Version |
| --- | --- |
| Godot export templates | 4.7.2, always the same as your Godot |
| Java (OpenJDK) | 17 |
| Android platform tools | Latest |
| Android build tools | 35.0.1 |
| Android platform | 35 |
| Android NDK | 28.1.13356709 |
| CMake | 3.10.2.4988404 |

1. Follow Godot's guide to [exporting for Android](https://docs.godotengine.org/en/4.7/tutorials/export/exporting_for_android.html) to install Java and the Android tools.
2. In **Editor > Editor Settings > Export > Android**, fill in where Java and the Android SDK are. On a Mac, Editor Settings is in the **Godot** menu.
3. Get the templates from **Editor > Manage Export Templates**.
4. Choose **Project > Install Android Build Template**.

### The export

1. Open **Project > Export**, click **Add** and choose **Android**.
2. Turn on **Use Gradle Build**.
3. Under **XR Features**, set **XR Mode** to **OpenXR** and turn on the **Meta** plugin.
4. If your game goes online, turn on the **Internet** permission. Without it, your game can't reach a server.
5. Click **Export Project** to make an `.apk` file. The first build takes several minutes.

To put it on a headset, turn on Developer Mode in the Meta Horizon phone app. An adult with a verified Meta developer account has to do this. On Windows, also install Meta's ADB driver. Then plug the headset in with a USB cable that carries data, and accept the message inside the headset. Last, use Godot's one click deploy button, or run `adb install your-game.apk`.

Godot's guide to [deploying to Android headsets](https://docs.godotengine.org/en/4.7/tutorials/xr/deploying_to_android.html) has the details for each brand.

## Common problems

| Problem | Fix |
| --- | --- |
| The Asset Store is empty | Click **Go Online** |
| The plugin isn't in the Plugins tab | Check that the path is `addons/name/plugin.cfg`, with no extra folder in between |
| No Meta options in the export window | Check that the OpenXR Vendors plugin is in `addons`. On Windows, use the x64 Godot |
| The export complains about ETC2 or ASTC | Turn on **Import ETC2 ASTC** in the project settings, with **Advanced Settings** on |
| A teammate's project misses the plugin | Commit the `addons` folder |

**Back to:** [Set Up and Play OCS VR]({{ site.baseurl }}/godot/)
