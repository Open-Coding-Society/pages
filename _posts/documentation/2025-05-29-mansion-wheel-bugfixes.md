---
toc: True
layout: post
title: Mansion Wheel | Bug Fixes and Known Issues
description: A breakdown of bugs found and fixed in the Mansion Level 5 Wheel of Fortune minigame, plus two issues still open.
menu: nav/game_intro.html
permalink: /game/intro/mansion-wheel-bugfixes
author: Aryan Malik
---

## Overview

This post covers the bugs I found and fixed while building the Wheel of Fortune minigame for Level 5 of the Mansion Game, plus two bugs that are still open.

The code lives in `_projects/games/mansionGame/levels/`:

- `WheelOfFortune.js` holds the minigame itself: `startGame()`, `spinWheel()`, `guessConsonant()`, `buyVowel()`, `solvePhrase()`, `render()` and `close()`.
- `mansionLevel5.js` is the level that opens the wheel from the Wheel Table and handles the win: `winLevel()` and `spawnFinishDoor()`.

---

## Fixed Bugs

### Bug 1: Wheel Reopened After Already Winning

Once you solved the phrase, you could walk back to the Wheel Table and press E again. The overlay reopened with everything still working, and hitting Solve a second time duplicated the "Level 5 Complete" dialogue on screen.

The issue was that `close()` reset the `gameActive` flag to false, so the guard in `startGame()` thought the game had never been played. Adding a check for `this.solved` fixed it since that flag never resets.

```js
startGame() {
  if (this.gameActive || this.solved) return;
}
```

---

### Bug 2: Double-Clicking Continue Spawned Multiple Doors

At the time, clicking Continue more than once in the win dialogue spawned multiple finish door NPCs stacked in the same spot. Each door registered its own keypress listener, so pressing E fired the level transition multiple times and crashed the game.

`spawnFinishDoor()` had no guard, it just created a new NPC every single call. A simple check at the top stopped that.

```js
spawnFinishDoor() {
  if (this.finishDoor) return;
  this.finishDoor = new Npc(this.createFinishDoorData(), this.gameEnv);
  this.gameEnv.gameObjects.push(this.finishDoor);
}
```

**Current behavior:** `winLevel()` no longer builds a door. The Continue button closes the dialogue and sends you straight back to the main mansion level through `transitionToLevel()`. `spawnFinishDoor()` and its guard are still in `mansionLevel5.js`, but nothing calls them now. If you bring the door back, keep the guard.

---

### Bug 3: Coins Went Negative

A wrong solve attempt cost $100. If you only had $50, your coins dropped to -$50. The display showed negative numbers and Bankrupt on top of that produced values like "-$150."

The deduction had no floor. Wrapping it in `Math.max` fixed it.

```js
this.coins = Math.max(0, this.coins - 100);
```

---

### Bug 4: Background Music Crashed the Level on Safari

On Safari and some Chrome settings, the browser blocks audio autoplay. Without a `.catch()`, that rejection bubbled up and caused the entire level to fail, leaving the player on a black screen.

```js
this.backgroundMusic.play().catch((error) =>
  console.warn('Level 5 music failed to play:', error)
);
```

---

### Bug 5: Win Dialogue Appeared Twice From Rapid Clicking

Solving the phrase queued `onWin` inside a 900ms timeout. If you pressed Solve twice before the timeout fired, two calls to `winLevel()` went through and stacked the win dialogue.

Adding a guard at the top of `winLevel()` made it so only the first call ever runs.

```js
winLevel() {
  if (this.puzzleSolved) return;
  this.puzzleSolved = true;
  ...
}
```

---

## Known Issues (Not Yet Fixed)

### Bug 6: Game Can Become Unwinnable

If all consonants are revealed and you land on Bankrupt, you are stuck. Spinning does nothing since no consonants remain, and vowels cost $200 (`vowelCost`) you no longer have, because Bankrupt sets your coins to 0. There is no way out unless you bought a Bankrupt Shield from the shop first.

**To reproduce:** guess every consonant, land on Bankrupt, then try to buy a vowel or spin. Neither works.

**Status:** still open in `WheelOfFortune.js`. `buyVowel()` has no free vowel path yet. Its error message also still says $250 even though `vowelCost` is 200, so the text and the number should be fixed together.

**Planned fix:** In `buyVowel()`, check if any consonants are left. If there are none and you cannot afford a vowel, give it for free.

```js
const consonantsLeft = [...this.phrase].some(
  (c) => /[A-Z]/.test(c) && !/[AEIOU]/.test(c) && !this.guessedLetters.has(c)
);
if (this.coins < this.vowelCost) {
  if (!consonantsLeft) {
    this.applyLetterGuess(letter, 0);
    input.value = "";
    this.render();
    return;
  }
  this.setMessage(`Need $${this.vowelCost} to buy a vowel. Current: $${this.coins}.`);
  return;
}
```

---

### Bug 7: Guess Button Stays Enabled After Solving

I first thought the Guess button stayed active for a moment after landing on Bankrupt. Rereading the code shows that cannot happen: `spinWheel()` sets `currentSpinValue` to `null` and calls `render()` in the same step, and `guessConsonant()` returns early when there is no spin. What is still open is the 900ms after a correct solve. `solved` is already true, but `render()` only looks at the spin value, so the Guess button can still be enabled and a leftover spin can still be used before the overlay closes.

**To reproduce:** spin a dollar value, then solve the phrase without guessing, and click Guess before the overlay closes.

**Planned fix:** The render logic should also check `this.solved` before enabling the button, not just the spin value.

```js
const canGuess = !!this.currentSpinValue && !this.solved;
consonantButton.disabled = !canGuess;
consonantButton.style.opacity = canGuess ? "1" : "0.55";
```
