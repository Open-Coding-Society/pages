---
layout: post
title: Build a Network
description: Start with one cable between two PCs and end with a cluster of Raspberry Pis sharing a job
date: 2026-12-25 05:40:00 -0800
permalink: /vrexperience/adventures/build-a-network
vr_adventure: true
mission_ids:
  - build_network.connect_two
  - build_network.switch
  - build_network.router
  - build_network.send_packets
  - build_network.interrupt
  - build_network.redundancy
  - build_network.distribute
  - build_network.server_rack
  - build_network.pi_cluster
unit4_topic: "4.1 The Internet"
image: /images/projects/vrexperience/build-a-network.jpg
image_alt: "Four numbered packets leave a network switch along a blue cable, and green lights show which ports are connected"
categories: [OCS VR]
author: Aryan Malik
---

OCS VR adventure. [Back to all adventures]({{ site.baseurl }}/vrexperience/#adventures).

Pull a cable out while data is moving through it, and watch what happens. In this adventure you build a network one piece at a time, break it on purpose, then make it strong enough to take the hit.

![Four numbered packets leave a network switch along a blue cable, and green lights show which ports are connected]({{ site.baseurl }}/images/projects/vrexperience/build-a-network.jpg)

## What you'll build

| Mission | What you do | What you learn |
| --- | --- | --- |
| **Connect two computers** | Join two PCs with one cable | The smallest network there is |
| **Add a switch** | Cable three PCs to one switch | How three or more devices share one network |
| **Add a router** | Link the switch to a router, and the router to the internet | LAN is your side, WAN goes out to the internet |
| **Send data and watch the packets** | Drop a message in PC A's Outbox | A message travels as packets, which can arrive out of order |
| **Interrupt a connection** | Pull out the marked cable, then plug it back in | With only one path, one broken cable stops everything after it |
| **Add redundancy** | Add a second cable between two switches | A spare path keeps everyone connected |
| **Split a workload across machines** | Share 12 pieces of work between Mac minis | Working at the same time saves time |
| **Build a mini server rack** | Slide in three servers and a switch, then cable them | How data centers fit so many machines in |
| **A Raspberry Pi cluster** | Cable four small computers and split one job between them | What distributed computing means |

In **Add redundancy**, the game checks your work by cutting each cable between the switches in turn. If everyone can still talk, you're done.

## All three Unit 4 topics show up here

- **4.1 The Internet:** the first four missions and the server rack. The [Network Stack lesson]({{ site.baseurl }}/network/stack) goes much deeper.
- **4.2 Fault Tolerance:** Interrupt a connection and Add redundancy. They go with [Fault Tolerance of Networks]({{ site.baseurl }}/csp/faulttolerance/).
- **4.3 Parallel and Distributed Computing:** the Mac minis and the Raspberry Pis. The lesson is [Parallel and Distributed Computing]({{ site.baseurl }}/csp/parallel-distributed/).

## Time to set aside

About 30 minutes for all nine. The two missions where you share out work take the longest, because you place 12 pieces by hand. If you only have 10 minutes, play the first four.

## Where to find it

All nine are in **Free Play > Computer**. In **Story Mode > IRL** they're Act 4, which opens after the first three acts.

Play on a Windows or Mac laptop. The Quest version is still being tested, and phones and Chromebooks can't run the game. New to the game? [How to start and sign in]({{ site.baseurl }}/vrexperience/adventures/set-up-a-pc#how-to-play).

**A tip for three stars:** in the two missions where you share out work, the last 10 points are for giving every machine an equal share.

## A question for class

Why does sending the packets of one message separately work better than sending the whole message in one piece? Think about what happens when one part gets lost.

Moving the packets along the cables is a job for scripts in Godot. If you'd like to try that, begin with our [Godot lessons]({{ site.baseurl }}/godot/).

**Next adventure:** [Build Challenges]({{ site.baseurl }}/vrexperience/adventures/build-challenges), or see [all six]({{ site.baseurl }}/vrexperience/#adventures).
