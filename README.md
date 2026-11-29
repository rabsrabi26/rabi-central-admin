# rabi-central-admin

Central administration for [rabsrabi.com](https://rabsrabi.com) and **rabsrabi / notes** ([blog.rabsrabi.com](https://blog.rabsrabi.com)), served at auth.rabsrabi.com.

- Sign-in: GitHub OAuth, restricted to one allowed account (`GITHUB_ALLOWED_LOGIN`).
- Dashboard: links to the notes editor and the portfolio editor. System settings is marked "Coming soon".
- Portfolio editor (`portfolio/`): saves `data/portfolio.json` in <https://github.com/rabsrabi26/portfolio>, whose workflow rebuilds `index.html`. The fields are listed in `portfolio/schema.php`; keep them in step with `scripts/build-page.mjs` in that repository. Deploy the portfolio in cPanel after the workflow finishes.
- Look: the shared rabsrabi brand. A copy of the brand kit (v1) is in `assets/brand/`, from <https://github.com/rabsrabi26/brand>. Do not edit those two files here; update them by copying from that repository. Page styles are in `admin.css`.

Configuration lives outside the web root in `../private/config.php` and is never committed.
