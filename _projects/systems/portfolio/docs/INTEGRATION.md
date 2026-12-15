# Portfolio kit integration

This system publishes its home and About page wrapper to
`navigation/projects/portfolio/`. The wrapper renders the shared example from
`lessons/about`. Portfolio is not enabled in Pages, Education, or Business.

After syncing the system into the Portfolio kit:

1. Register `lessons/about` and `systems/portfolio` in `_projects/.makeprojects`;
   the About project publishes the include and images the portfolio wrapper needs. Add
   `:dev` to either when it should be built by default in development. Register
   `lessons/newbies` separately if the kit should also publish those lessons.
2. Preserve any customized root `index.md` or `navigation/about.md` before
   removing those old sources, so they do not conflict with the system's `/`
   and `/about/` pages. Remove an old `/aboutcss/` source if one exists too.
3. Change the `_config.yml` navigation entry from `navigation/about.md` to
   `navigation/projects/portfolio/about.md`. Keep the kit's own `baseurl`; the
   home redirect and page links use it.
4. Build with the shared Makefile. The portfolio home redirects to `/gamify`
   under the configured base URL. If the lessons are enabled, also run course
   splitting to create compatibility redirects.

The About lesson links to its legacy CSS version for comparison. The lesson
introduction links to the newer version, not the CSS version.
