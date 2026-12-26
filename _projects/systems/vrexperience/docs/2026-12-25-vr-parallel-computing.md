---
layout: post
title: Parallel Computing
description: Give a network a backup path, then split one big job across four servers
date: 2026-12-25 05:10:00 -0800
permalink: /vrexperience/adventures/parallel-computing
vr_adventure: true
mission_ids:
  - cloud_parallel.rebuild_route
  - cloud_parallel.split_job
unit4_topic: "4.3 Parallel and Distributed Computing"
image: /images/projects/vrexperience/parallel-computing.jpg
image_alt: "Job blocks are being shared out over four servers, and a bar shows that splitting the work takes less time"
categories: [OCS VR]
author: Aryan Malik
---

OCS VR adventure. [Back to all adventures]({{ site.baseurl }}/vrexperience/#adventures).

One server needs 12 seconds to finish a job. You have four servers. How fast can you get it done? It's more than 3 seconds, because sending the work over the network takes time too.

![Job blocks are being shared out over four servers, and a bar shows that splitting the work takes less time]({{ site.baseurl }}/images/projects/vrexperience/parallel-computing.jpg)

## Two missions, two big ideas

| Mission | What you do | What you learn |
| --- | --- | --- |
| **Rebuild a route when a link fails** | Use two spare links to add a second path to the server | The backup path is called redundancy. Being able to keep going is fault tolerance |
| **Split a job across servers** | Hand out 12 blocks of work and watch the time bar change | Splitting a job saves time, and the busiest server decides how much |

In the first one, the game tests your network by cutting the links between the routers and the server, one after another. In the second, one server isn't linked to the router yet, so it can't take any work until you fix that.

Once you share out the blocks, the servers all work at the same time. That's **parallel** computing. They're also separate computers sharing one job over a network, and that's **distributed** computing. This mission shows you both at once.

Together they take about 10 minutes.

## Share fairly for three stars

You can finish **Split a job across servers** with only three servers working, but that gets you 90 points at most. The last 10 are for sharing the blocks evenly between all four.

## Where to find it

Both are in **Free Play > Cloud**. In **Story Mode** they're Act 2 of the **Cloud** chapter, which opens after [The Internet]({{ site.baseurl }}/vrexperience/adventures/the-internet).

Play on a Windows or Mac laptop. The Quest version is still being tested, and phones and Chromebooks can't run the game. New to the game? [How to start and sign in]({{ site.baseurl }}/vrexperience/adventures/set-up-a-pc#how-to-play).

## Before the Unit 4 test

The first mission is 4.2, so read [Fault Tolerance of Networks]({{ site.baseurl }}/csp/faulttolerance/) with it. The second is 4.3, and the lesson is [Parallel and Distributed Computing]({{ site.baseurl }}/csp/parallel-distributed/). Look out for the word **speedup**. It means the time one machine takes, divided by the time it takes when the work is shared. The game works it out as you move blocks, so you can check your own math.

**Talk about it in class:** the job is 12 blocks, so 12 servers could take one each. Would 100 servers be any faster than 12?

The time bar is a small script that counts blocks. If you'd like to write scripts like that, try the [Godot lessons]({{ site.baseurl }}/godot/).

That was the last one. Go back to [all six adventures]({{ site.baseurl }}/vrexperience/#adventures).
