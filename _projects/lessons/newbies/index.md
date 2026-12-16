---
layout: post
courses: {'csse': {'week': 4}, 'csp': {'week': 2}, 'csa': {'week': 0}}
canonical_id: sprints-home
title: GitHub Pages (index.md)
description: Build a game-focused portfolio home page with GameBuilder levels and a Gamify project.
permalink: /github/pages/
author: John Mortensen
date: 2023-08-23
microblog: true
assignment: true
assignment_submission_type: link
assignment_creator_uids:
  - "jm1021"
---

## Your Game Portfolio Home

Turn your portfolio home into a page for your games. Your root `index.md` will redirect visitors to a game project, where a notebook imports your GameBuilder levels. You can keep the sample's navigation buttons and make them your own; the focus here is building and sharing games.

## References

- [GameBuilder](https://pages.opencodingsociety.com/gamebuilder/v2/) to create and test levels.
- [Portfolio root index.md example](https://raw.githubusercontent.com/jm1021/portfolio/refs/heads/main/index.md) to see the redirect.
- [Gamify project notebook](https://github.com/jm1021/portfolio/blob/main/_projects/games/gamify/index.ipynb) and [project folder](https://github.com/jm1021/portfolio/tree/main/_projects/games/gamify) for the game runner, levels, images, and navigation.
- [Notebooks & Jokes]({{site.baseurl}}/github/pages/jokes), [Anatomy]({{site.baseurl}}/github/pages/anatomy), [Theme]({{site.baseurl}}/github/pages/theme), [Markdown]({{site.baseurl}}/github/pages/markdown), [Jekyll]({{site.baseurl}}/github/pages/jekyll), [Hacks]({{site.baseurl}}/github/pages/hacks), and [About]({{site.baseurl}}/github/pages/about/) for background when you need it.

## Build Your Game Home

### 1. Start with Gamify

Your portfolio already has `_projects/games/gamify/`. Copy that entire folder alongside the original and give the copy a new name, such as `_projects/games/my-games/`. Leave the original `gamify` folder unchanged and do the rest of this assignment in your copy.

In the copy, `index.ipynb` defines the game page, `levels/` contains the level code, and `images/` holds project images. Add or remove levels and images as you personalize it, but keep the files needed by the levels you use.

In the first cell of `_projects/games/my-games/index.ipynb`, choose a new `permalink`, such as `/my-games/`, so it does not conflict with the original Gamify page. Register the copy as `games/my-games` in `_projects/.makeprojects`, leaving the original registration in place. Update the copy's level imports and image paths to use the new project name. If copied documentation has its own permalinks, change them to unique paths or remove the copied documents you do not need.

### 2. Redirect the portfolio home

In your portfolio's root `index.md`, follow the [redirect example](https://raw.githubusercontent.com/jm1021/portfolio/refs/heads/main/index.md). Set the destination to the same permalink you chose in the notebook. For example, with `/my-games/`:

{% raw %}
```html
---
layout: post
title: Portfolio Home
hide: true
---
<script>
  window.location.replace("{{ site.baseurl }}/my-games/");
</script>
```
{% endraw %}

Keep `site.baseurl` so the redirect works when the portfolio is hosted under a repository path.

### 3. Make and save levels

In [GameBuilder](https://pages.opencodingsociety.com/gamebuilder/v2/), try four levels: one each of **RPG, Racing, Platform, and Clicker**. Configure each type, use **Push** to generate code, and run it to test. Use **Export Code** to download each level's JavaScript, and save it under your copied project's `levels/` directory with a distinct filename. Export Workspace JSON as a backup if you want to continue editing its settings later.

GameBuilder exports code for a standalone runner. To import the generated level as a module like Gamify's levels, keep its imports and class, and add a default export using the generated class name. For example, if the class is `GameLevelForest`, add `export default GameLevelForest;` at the end of that file. Keep class names and filenames distinct. In the exported level, change engine imports beginning `/assets/` to `@assets/` so they respect the site's base path. Check that the generated image paths are available on your own site; copy any needed assets into your project and update their paths.

### 4. Connect your levels

In the `GAME_RUNNER` cell of your copied project's `index.ipynb`, follow the sample's imports and `gameLevelClasses` array. Import each saved level from its published project path and add its class to the array. For example, for a project copied to `my-games`:

```javascript
import GameControl from '@assets/js/GameEnginev1.1/essentials/GameControl.js';
import GameLevelForest from '@assets/js/projects/my-games/levels/GameLevelForest.js';

export const gameLevelClasses = [GameLevelForest];
export { GameControl };
```

Add the other level imports and classes in the same way. If you remove a sample level, also remove its import and array entry. Preserve any sample assets still referenced by your remaining levels. If your copy has a different name, replace `my-games` in the import path with that name.

### 5. Test and publish

Run your portfolio's normal `make` workflow, open the root home page, and confirm it redirects to your game page. Run and play each level, checking that its images load and controls work. Fix any missing imports or asset paths, then commit and publish your changes. Test the published home page too.

## Assignment and Submission

Your work should demonstrate a working home-page redirect, a Gamify-style project with imported GameBuilder levels, and an attempt at all four game types. Your game page may retain and personalize the sample navigation buttons.

### AI Grading Plan

| Task | Weight | Evidence |
| :--- | :--- | :--- |
| Home-page redirect | 20% | The portfolio's root `index.md` points to the copied game's permalink and uses `site.baseurl`. |
| Copied game project | 20% | A separate Gamify-based project has its own permalink and registration, with the original retained. |
| Four GameBuilder levels | 60% | The copied game notebook imports and lists four personalized levels: RPG, Racing, Platform, and Clicker. Each type is worth 15%. |

The AI grader evaluates the submitted links against these criteria and gives partial credit for incomplete work. It should report evidence it cannot access or verify, including whether the redirect and games run, rather than assume they work. The highest automatic AI grade band is 90%; your teacher may review the grade. Navigation buttons are optional and are not graded.

### Hack #1 (Weight: 20%): Redirect the Home Page

Point the portfolio's root `index.md` to the copied game page's permalink, preserving `site.baseurl`. Publish and test the redirect.

### Hack #2 (Weight: 20%): Make Your Own Game Project

Copy the existing Gamify folder, keep the original, and give the copy its own permalink and project registration. Update its paths and personalize its contents.

### Hack #3 (Weight: 60%): Build and Connect Four Levels

Make and save an RPG, Racing, Platform, and Clicker level. Import each level into the copied notebook's `GAME_RUNNER` and add it to `gameLevelClasses`. Run each level and check its controls and images. Each game type contributes 15%; incomplete levels can receive partial credit.

### Live Review

Review your work in groups of three or four students with the teacher:

1. Open your submitted project folder and identify `index.ipynb`, `levels/`, and `images/`.
2. Pick one level and explain a code change you made beyond GameBuilder, or describe one you would make next.
3. Run your published games one at a time and let's celebrate creative variations together.

### How to Submit

In **Submit Assignment**, enter the public URL of your portfolio's root index page. In the required description, briefly identify your four levels and include public links to your published game page, root `index.md` source, and copied game project folder with its notebook and level files. Click **Submit Link**, and make sure the links open without signing in.
