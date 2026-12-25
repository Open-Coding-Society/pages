---
layout: post
title: Install and Set Up Godot
description: Download Godot on Windows, Mac or Linux and open your first project
permalink: /godot/setup
categories: [Godot]
author: Aryan Malik
breadcrumb: true
toc: true
---

Godot has no installer. You download one program, unzip it and open it.

## Pick the version

These posts use **Godot 4.7.2, standard**, because that is the version our team's game is made in. Newer versions come out often. Any 4.x version is fine for learning, but a **team** should pick one and stay on it, since a newer Godot can change the project files for everyone else.

Take **standard**, not **.NET**. The .NET one is for writing C#, and these posts use GDScript.

## Download it

| Your computer | Download | Then |
| --- | --- | --- |
| Windows | [Godot 4.7.2 for Windows](https://github.com/godotengine/godot/releases/download/4.7.2-stable/Godot_v4.7.2-stable_win64.exe.zip) | Unzip it to a folder like `C:\Godot` and open the `.exe` |
| Mac | [Godot 4.7.2 for macOS](https://github.com/godotengine/godot/releases/download/4.7.2-stable/Godot_v4.7.2-stable_macos.universal.zip) | Unzip it and drag **Godot** into **Applications** |
| Linux | [Godot 4.7.2 for Linux](https://github.com/godotengine/godot/releases/download/4.7.2-stable/Godot_v4.7.2-stable_linux.x86_64.zip) | Unzip it, allow the file to run, and open it |

Other versions are on the [Godot download page](https://godotengine.org/download).

**Two things that trip people up:**

- **Keep Godot and your projects out of OneDrive and iCloud.** Syncing locks files while Godot is writing them. Use a plain folder like `C:\Godot` or `~/Projects`.
- **Windows laptop with a Snapdragon chip?** Still use the Windows download above if you plan to build for a Quest. The Quest plugin has no ARM version for Windows.

## Make a project

1. Open Godot. The **Project Manager** appears.
2. Click **Create**.
3. Name it `Catch the Coins` and choose where to save it. Godot makes a new folder for it there.
4. For **Renderer**, choose **Compatibility**. It runs on the most computers. For a Quest game you would choose **Mobile**.
5. Click **Create** again. The editor opens.

A Godot project is just a folder. The file `project.godot` marks it as a project, and everything else you make goes beside it. To open a project someone gave you, use **Import** in the Project Manager and pick its `project.godot`.

## Check that it works

1. In the **Scene** panel, click **2D Scene**. You get one node called `Node2D`.
2. Right click it, choose **Attach Script**, and click **Create**.
3. Delete everything in the new script and paste this in:

    ```gdscript
    extends Node2D


    func _ready() -> void:
    	print("Hello, Godot!")
    ```

4. Press **F6** to run this scene, and save it as `hello.tscn` when Godot asks.

An empty window opens, and `Hello, Godot!` appears in the **Output** panel at the bottom of the editor. That is your first Godot program.

**Copying code:** GDScript uses indentation like Python does. Use tabs, and don't mix tabs and spaces in one file.

## Keys worth knowing

| Key | What it does |
| --- | --- |
| **F5** | Run the whole game |
| **F6** | Run only the scene you have open |
| **F8** | Stop the game |
| **Ctrl + S** | Save |
| **F1** | Search Godot's built in help |

On a Mac, use **Cmd + B** to run the game, **Cmd + R** to run the scene and **Cmd + .** to stop. Help is **Option + Space**, and **Cmd** replaces **Ctrl** everywhere else.

## Put it on GitHub

Godot projects work well with Git because scenes and scripts are text. When you create a project, leave **Version Control Metadata** on **Git** and Godot writes a `.gitignore` for you. It leaves out the `.godot` folder, which is a cache that each computer rebuilds on its own.

**Next:** [Your First Godot Game]({{ site.baseurl }}/godot/first-game)
