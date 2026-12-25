---
layout: post
title: How Godot Works
description: The four ideas behind every Godot game, which are nodes, scenes, scripts and signals
permalink: /godot/how-it-works
categories: [Godot]
author: Aryan Malik
breadcrumb: true
toc: true
---

Almost everything in Godot comes down to four ideas: **nodes**, **scenes**, **scripts** and **signals**. Learn these and the rest of the editor makes sense.

## Nodes are the building blocks

A **node** is one small piece with one job. Godot comes with hundreds of them.

| Node | Its job |
| --- | --- |
| `Sprite2D` | Shows a picture |
| `CollisionShape2D` | Says what shape something is, so it can be touched |
| `Area2D` | Notices when something overlaps it |
| `Timer` | Counts down, then tells you |
| `Label` | Shows text |

One node does very little. You get something useful by putting nodes inside each other. A player is an `Area2D` with a `Sprite2D` (what it looks like) and a `CollisionShape2D` (where it can be touched) inside it.

A node inside another is its **child**. Children move with their parent, so moving the player moves its picture and its shape too.

## Scenes are saved groups of nodes

Save a group of nodes and you have a **scene**, a file ending in `.tscn`. You can then put that scene inside other scenes, as many times as you like.

This is **abstraction**. You build a coin once, save it as `coin.tscn`, and drop in a hundred coins. Change the coin scene and all hundred change.

A whole game is one tree of nodes and scenes:

```text
Main
├── Player        (a scene of its own)
│   ├── Sprite2D
│   └── CollisionShape2D
├── Timer
└── ScoreLabel
```

Here is that same tree in the editor, in the **Scene** panel at the top left. The player's two children are tucked inside its own scene, so they aren't listed here:

![The Godot editor with the Scene panel, the 2D view and the Inspector]({{ site.baseurl }}/images/projects/godot/editor.png)

| Part of the editor | What it is for |
| --- | --- |
| **Scene** (top left) | The tree of nodes you are editing |
| **FileSystem** (bottom left) | Every file in your project. `res://` means the project folder |
| **Middle** | Where you place things, or write code in the Script tab |
| **Inspector** (right) | The settings of the node you clicked |

## Scripts tell a node what to do

A **script** is code attached to one node. Godot's own language is **GDScript**, and it reads a lot like Python.

```gdscript
extends Area2D

@export var speed := 400.0


func _process(delta: float) -> void:
	position.x += speed * delta
```

- `extends Area2D` says which kind of node this script controls.
- `@export` puts the variable in the Inspector, so you can change it without opening the code. You can see **Speed** at the top right of the picture above.
- `_process` is a function Godot calls for you on every frame.

### The game loop

Your game redraws many times a second. Each redraw is a **frame**, and Godot repeats the same loop for every one: read the input, run every `_process`, draw the picture.

Fast computers draw more frames than slow ones. `delta` is the time since the last frame in seconds, so multiplying by it makes the player move 400 pixels per second on **any** computer.

Two functions are enough to start:

| Function | When Godot calls it |
| --- | --- |
| `_ready()` | Once, when the node enters the game |
| `_process(delta)` | On every frame |

## Signals say that something happened

A **signal** is a message a node sends out. A `Timer` sends `timeout`. An `Area2D` sends `area_entered` when another area touches it. You **connect** a signal to a function, and the function runs each time the signal is sent.

You can make your own signals too:

```gdscript
signal caught

func _on_area_entered(area: Area2D) -> void:
	if area.name == "Player":
		caught.emit()
```

The coin only announces that it was caught. It doesn't know there is a score. The main scene listens and adds the point. That keeps each piece simple, and you can reuse the coin in another game.

## Check yourself

1. Why save a coin as its own scene instead of building each one by hand?
2. What goes wrong if you leave out `* delta`?
3. A door should open when a button is pressed. Which one sends the signal, and which one has the function?

<details>
<summary>Answers</summary>
<ol>
<li>You build and fix it once, and every copy follows.</li>
<li>The speed depends on the frame rate, so the game runs faster on a faster computer.</li>
<li>The button sends the signal. The door has the function that opens it.</li>
</ol>
</details>

**Next:** [Install and Set Up Godot]({{ site.baseurl }}/godot/setup)
