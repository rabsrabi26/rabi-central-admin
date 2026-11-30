# rabi-central-admin

Central administration for [rabsrabi.com](https://rabsrabi.com) and **rabsrabi / notes** ([blog.rabsrabi.com](https://blog.rabsrabi.com)), served at auth.rabsrabi.com.

- Sign-in: GitHub OAuth, restricted to one allowed account (`GITHUB_ALLOWED_LOGIN`).
- Dashboard: links to the notes editor and the portfolio editor. System settings shows build and deploy status.
- Portfolio editor (`portfolio/`): saves `data/portfolio.json` in <https://github.com/rabsrabi26/portfolio>, whose workflow rebuilds `index.html`. The fields are listed in `portfolio/schema.php`; keep them in step with `scripts/build-page.mjs` in that repository. Deploy the portfolio in cPanel after the workflow finishes.
- Look: the shared rabsrabi brand. A copy of the brand kit (v1) is in `assets/brand/`, from <https://github.com/rabsrabi26/brand>. Do not edit those two files here; update them by copying from that repository. Page styles are in `admin.css`.

Configuration lives outside the web root in `../private/config.php` and is never committed.

## Sign-in cookie

The session cookie is set to Secure, HttpOnly and SameSite=Lax in `index.php`, and `.htaccess` redirects HTTP to HTTPS.

## System settings

**Site details** opens the portfolio editor for the `site` block of `data/portfolio.json`. **Session info** shows who is signed in and since when.

## Deploy and status (`system/`)

Updates and deploys the portfolio and this admin through cPanel's API. It is off until these lines are added to `../private/config.php`:

```php
define('CPANEL_URL', 'https://your-cpanel-address:2083');
define('CPANEL_USER', 'your-cpanel-username');
define('CPANEL_TOKEN', 'paste-the-token-here');
```

Create the token under **Manage API Tokens** in cPanel. It can give wide access to the hosting account, so never commit it. Each cPanel Git repository is found by the GitHub address it was cloned from.
