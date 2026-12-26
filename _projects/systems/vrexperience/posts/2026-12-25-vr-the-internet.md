---
layout: post
title: The Internet
description: Stand inside the internet, send a packet, look up an address and get around a broken link
date: 2026-12-25 05:20:00 -0800
permalink: /vrexperience/adventures/the-internet
vr_adventure: true
mission_ids:
  - cloud_internet.follow_a_packet
  - cloud_internet.addresses_dns
  - cloud_internet.routing
unit4_topic: "4.1 The Internet"
image: /images/projects/vrexperience/the-internet.jpg
image_alt: "Numbered packets go around a broken link, through Router C, to reach the server"
categories: [OCS VR]
author: Aryan Malik
---

OCS VR adventure. [Back to all adventures]({{ site.baseurl }}/vrexperience/#adventures).

You open a website and it's just there. This time you stand between your laptop and the server, and watch what happens on the way.

![Numbered packets go around a broken link, through Router C, to reach the server]({{ site.baseurl }}/images/projects/vrexperience/the-internet.jpg)

The desk and the workshop are gone here. You're in the Cloud, a dark blue space where routers and servers are towers and the links between them glow.

| Mission | What you do | What you learn |
| --- | --- | --- |
| **Follow a packet** | Put one packet in your laptop's Outbox and watch it hop through three routers | Each router passes a packet one step closer to where it's going |
| **IP addresses and DNS** | Look up `ocs.cloud` at the DNS server, then send your packet to the address you get | Names are for people, and routers need numbers |
| **Route around a broken path** | Use a spare link to make a new way to the server | Packets can take another path when a link breaks |

It's short: about 5 to 10 minutes for all three. That makes it a good one to play right before or after the lesson.

## Lessons that go with it

The first two missions are 4.1 The Internet. Read the [Network Stack lesson]({{ site.baseurl }}/network/stack) for what's inside those packets. The third is about 4.2, and [Fault Tolerance of Networks]({{ site.baseurl }}/csp/faulttolerance/) explains the idea behind it.

## Where to find it

Open **Free Play** and choose **Cloud**. In **Story Mode**, they're Act 1 of the **Cloud** chapter, and you can start there without playing the IRL chapter first.

Play on a Windows or Mac laptop. The Quest version is still being tested, and phones and Chromebooks can't run the game. New to the game? [How to start and sign in]({{ site.baseurl }}/vrexperience/adventures/set-up-a-pc#how-to-play).

With so few steps, three stars is a fair goal for a first try. Watch out in the second mission: sending the packet before you've looked up its address counts as a mistake.

## Something to think about

When you typed a web address today, your computer needed an IP address before it could load the page. What would you see if every DNS server stopped working, but every website was still running?

The glowing links and hopping packets were built by students in Godot. Our [Godot lessons]({{ site.baseurl }}/godot/) show you how to start your own project.

**Next adventure:** [Parallel Computing]({{ site.baseurl }}/vrexperience/adventures/parallel-computing), or see [all six]({{ site.baseurl }}/vrexperience/#adventures).
