---
layout: post
title: Hello World in Godot
description: Make your own project, write your first script and see when _ready and _process run
permalink: /godot/hello-world
categories: [Godot]
author: Aryan Malik
breadcrumb: true
toc: true
---

At the end of this page, you've made your own project and you know when Godot runs your code.

The only thing you need is Godot. If you don't have it yet, do [part 1 of the setup page]({{ site.baseurl }}/godot/#1-install-godot) first.

## Make the project

Your own projects get a folder of their own, called `godot`. Make it first, because Godot doesn't.

**Mac or Linux:**

```bash
mkdir -p ~/godot
```

**Windows,** in your Ubuntu terminal, with your Windows user name for `YOUR_NAME`:

```bash
mkdir -p "/mnt/c/Users/YOUR_NAME/godot"
```

1. Open Godot. If the game's project is open, close it with **Project > Quit to Project List**.
2. In the Project Manager, click **Create**.
3. Name it `Catch the Coins`, and choose your new `godot` folder for where to save it. On Windows that's `C:\Users\YOUR_NAME\godot`.
4. For **Renderer**, choose **Compatibility**. It works on older computers too.
5. Click **Create** again. The editor opens.

## Look at the files

Open the project's folder outside Godot. Files that start with a dot can be hidden. To see them, run `ls -a` in that folder in a terminal. It's small, but it has the same kinds of files as the real game:

| File | What it is |
| --- | --- |
| `project.godot` | The settings. This is what makes a folder a Godot project |
| `icon.svg` | A picture every new project comes with |
| `.godot` | Files Godot makes for itself. Leave it alone |
| `.gitignore`, `.gitattributes`, `.editorconfig` | Small settings for Git and code editors. You don't need them yet |

There's no `.tscn` or `.gd` file yet. You make both now.

## Write your first script

1. In the **Scene** panel, click **2D Scene**. You get one object, called a **node**, named `Node2D`.
2. Right click it, choose **Attach Script**, and click **Create**.
3. Delete everything in the new script and paste this in:

   ```gdscript
   extends Node2D

   var time := 0.0


   func _ready() -> void:
   	print("Hello, Godot!")


   func _process(delta: float) -> void:
   	time += delta
   	if time >= 1.0:
   		time = 0.0
   		print("One more second")
   ```

4. Click **Run Current Scene**, the clapperboard with the play sign. Save the scene as `hello.tscn` when Godot asks.

   ![The run buttons at the top right of the Godot editor]({{ site.baseurl }}/images/projects/godot/run-buttons.png)

An empty gray window opens. That's right, because the scene has nothing to draw. Look at the **Output** panel in the editor:

```text
Hello, Godot!
One more second
One more second
```

Stop it with the square.

**Copying code:** GDScript uses indentation like Python does. Use tabs, and don't mix tabs and spaces in one file.

## When your code runs

You never called `_ready` or `_process`. Godot did. You fill them in, and Godot decides when to run them.

| Function | When Godot runs it | What it's good for |
| --- | --- | --- |
| `_ready()` | Once, when the node and everything inside it is in the game | Setting things up |
| `_process(delta)` | On every frame, many times a second | Anything that moves or counts |

A **frame** is one picture on the screen. `delta` is the time since the last frame, in seconds. Adding it up is how the script knows that a second has passed, on a fast computer and on a slow one.

**Try it:**

1. Move `print("One more second")` out of the `if`, so it's the last line of `_process`. How often does it print now?
2. Change `1.0` to `0.5`. What happens?

## Find it in the real game

Open `vr-game` again and look at `scripts/parts/fan_spin.gd`. It turns the fans inside the PC. Its `_process` works like yours: every frame, it uses `delta` to turn the fans a little more.

## If something is wrong

| What you see | What to check |
| --- | --- |
| Nothing in **Output** | The script is on `Node2D`. It has a small script icon beside it in the **Scene** panel |
| An error about indentation | Paste the script again, and use tabs only |
| Godot asks for a main scene | You clicked the play sign. Use the clapperboard to run this scene |

## What to do next

You've made your first project. Pick what you want to do next:

- **Make a game:** learn the ideas in [How Godot Works]({{ site.baseurl }}/godot/how-it-works), then build [Your First Godot Game]({{ site.baseurl }}/godot/first-game) in the project you just made.
- **Play a game made in Godot:** open [OCS VR]({{ site.baseurl }}/vrexperience/).
- **Get ready for a headset:** read [Godot Plugins and Quest Setup]({{ site.baseurl }}/godot/plugins).
