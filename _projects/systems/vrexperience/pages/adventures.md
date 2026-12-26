---
layout: opencs
title: OCS VR Adventures
description: The adventures are on the OCS VR hub.
permalink: /vrexperience/adventures/
search_exclude: true
---
{%- assign hub_adventures_url = '/vrexperience/#adventures' | relative_url -%}
{%- comment -%} For somebody who shortens the address of an adventure. {%- endcomment -%}
<meta http-equiv="refresh" content="0; url={{ hub_adventures_url }}">
<p><a href="{{ hub_adventures_url }}">{{ site.data.projects.vrexperience.hub.adventures.open }}</a></p>
