---
layout: post
title: Your First Godot Game
description: Build a small coin catching game step by step with three short scripts
permalink: /godot/first-game
categories: [Godot]
author: Aryan Malik
breadcrumb: true
toc: true
---

You will build a game where coins fall and you slide left and right to catch them. It takes three scenes and three short scripts. Every script here was run in Godot 4.7.2.

![The finished game, with the player at the bottom, coins falling and the score at the top]({{ site.baseurl }}/images/projects/godot/game.png)

Start in the `Catch the Coins` project from [Hello World]({{ site.baseurl }}/godot/hello-world). You don't need any artwork, because every new project comes with the Godot icon, `icon.svg`.

On a Mac, use **Cmd** wherever this post says Ctrl.

## 1. The player

1. Make a new scene with **Scene > New Scene**. Click **Other Node**, choose **Area2D** and click **Create**.
2. Rename the node to `Player`. Use this exact name, because the coin looks for it.
3. Drag `icon.svg` from the **FileSystem** panel into the view. In the Inspector, open **Transform** and set its **Position** to `0, 0`. Rename it to `Sprite2D`.
4. Click `Player`, press **Ctrl + A** and add a **CollisionShape2D**.
5. In the Inspector, set its **Shape** to **New RectangleShape2D**. Click the shape and set **Size** to `128, 128`, the size of the icon.
6. Save it as `player.tscn`.

Right click `Player`, choose **Attach Script**, and save it as `player.gd`. Godot fills the file with a starter script, so **delete everything in it first**, then paste this in:

```python
extends Area2D

@export var speed := 400.0


func _process(delta: float) -> void:
	var direction := Input.get_axis("ui_left", "ui_right")
	position.x += direction * speed * delta
	position.x = clampf(position.x, 0.0, get_viewport_rect().size.x)
```

- `Input.get_axis` gives `-1` for the left arrow, `1` for the right arrow and `0` for neither.
- `clampf` keeps a number between a smallest and a largest value, so the player can't leave the screen.

## 2. The coin

1. Make another new scene with an **Area2D** and rename it to `Coin`.
2. Drag in `icon.svg` again, set its **Position** to `0, 0` and its **Scale** to `0.3, 0.3`.
3. To tint it, open **Visibility** in the Inspector and change **Modulate**. This multiplies the colors, so yellow on a blue icon comes out green.
4. Add a **CollisionShape2D** to `Coin` with a **RectangleShape2D** of size `38, 38`.
5. Save it as `coin.tscn`.

Attach a script called `coin.gd`. Delete the starter script and paste this in:

```python
extends Area2D

signal caught

@export var fall_speed := 250.0


func _process(delta: float) -> void:
	position.y += fall_speed * delta
	if position.y > get_viewport_rect().size.y:
		queue_free()


func _on_area_entered(area: Area2D) -> void:
	if area.name == "Player":
		caught.emit()
		queue_free()
```

Now connect the coin's own signal, so that function runs:

1. Click `Coin`, then open the **Signals** tab beside the Inspector.
2. Double click `area_entered`.
3. Choose `Coin` and click **Connect**. Godot uses the `_on_area_entered` function you already have.

`queue_free()` deletes the coin. Without it, missed coins would keep falling below the screen forever and slowly fill up memory.

## 3. The main scene

1. Make a new **2D Scene** and rename the node to `Main`.
2. Drag `player.tscn` from the FileSystem panel into the view, and set its **Position** to `576, 560`.
3. Add a **Timer** to `Main`. In the Inspector, turn **Autostart** on. Its **Wait Time** is already 1 second.
4. Add a **Label** to `Main` and rename it to `ScoreLabel`. Set its **Text** to `Score: 0` and move it to the top left.
5. Save it as `main.tscn`.

Attach a script called `main.gd`. Delete the starter script and paste this in:

```gdscript
extends Node2D

const COIN := preload("res://coin.tscn")

var score := 0


func _on_timer_timeout() -> void:
	var coin := COIN.instantiate()
	coin.position = Vector2(randf_range(40.0, get_viewport_rect().size.x - 40.0), -40.0)
	coin.caught.connect(_on_coin_caught)
	add_child(coin)


func _on_coin_caught() -> void:
	score += 1
	$ScoreLabel.text = "Score: %d" % score
```

Then click `Timer`, open the **Signals** tab, double click `timeout` and connect it to `Main`.

Once a second, the timer runs `_on_timer_timeout`. It makes a new coin with `instantiate()`, puts it at a random spot above the screen, listens for its `caught` signal and adds it to the game.

## 4. Play it

Click **Run Project**, the play sign at the top right. Godot asks for a main scene the first time, so choose **Select Current** while `main.tscn` is open. Use the left and right arrow keys to catch the coins.

## If something is wrong

| What you see | What to check |
| --- | --- |
| Coins fall but the score stays at 0 | The player's node must be named exactly `Player`, and the coin's `area_entered` must be connected |
| No coins | The timer's **Autostart** is on, and `timeout` is connected to `Main` |
| The error mentions `ScoreLabel` | The label's name must match `$ScoreLabel` in the script |
| The player doesn't move | The script is on `Player`, not on its picture |
| Coins are caught from too far away | The picture and the shape should both be at position `0, 0` |

## Make it yours

Try these in order. Each is a little harder than the last.

1. **Change a number.** Click the player and change **Speed** in the Inspector.
2. **Speed up.** Make the coins fall faster as the score goes up. Set `coin.fall_speed` before `add_child(coin)`.
3. **Lose.** Give the player three lives and take one away for each missed coin. The coin will need a second signal.
4. **Add a hazard.** Duplicate `coin.tscn` as `hazard.tscn` and give it a different tint. It can share `coin.gd`. In `main.gd`, make hazards the way you make coins, and connect their `caught` signal to a new function that takes a point away.

**Next:** [Godot Plugins and Quest Setup]({{ site.baseurl }}/godot/plugins)
