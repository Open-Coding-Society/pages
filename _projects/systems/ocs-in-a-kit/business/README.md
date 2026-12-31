# OCS Business trial

This site is assembled from Pages projects tagged `business`. It uses Flask
and Spring, including Profile, Messages, Calendar, Events, Topics, GameBuilder and UI
Builder. Video calls start from a Call link in Messages and hold up to 8 people.
They need no video server: the browsers send the video to each other, and Spring
decides who may join. To turn calls off, set `calls.enabled` to `false` in
Pages' `business/_config.preview.yml`, because a transfer replaces this
repository's `_config.yml`. In your own copy, change `_config.yml`.

Run `make business` after installing the Ruby and Python dependencies. The site
is a trial; review the shared files, backend settings and content before release.
