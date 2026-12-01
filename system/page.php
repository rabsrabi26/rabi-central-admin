<?php
defined('RABI_ADMIN') || exit(http_response_code(404));

$sessionName = (string) ($_SESSION['github_name'] ?? 'Administrator');
$sessionLogin = (string) ($_SESSION['github_login'] ?? '');
$sessionScopes = (string) ($_SESSION['github_scopes'] ?? '');
$signedInAt = (int) ($_SESSION['signed_in_at'] ?? 0);
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="robots" content="noindex,nofollow">
  <meta name="theme-color" content="#F3F6FA" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#080D17" media="(prefers-color-scheme: dark)">
  <title>System settings · rabsrabi admin</title>
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@500;600;700;800&family=Instrument+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap">
  <link rel="stylesheet" href="/assets/brand/brand.css?v=20261127">
  <link rel="stylesheet" href="/notes/admin.css">
  <link rel="stylesheet" href="/system/admin.css?v=20261201-layout">
  <script src="/assets/brand/brand.js?v=20261127"></script>
</head>
<body>
  <a class="skip" href="#main">Skip to content</a>
  <header class="site-head">
    <div class="wrap head-in">
      <a class="lockup" href="/" aria-label="rabsrabi admin, home">
        <svg class="mark" aria-hidden="true"><use href="#rs-mark"/></svg>
        <span class="wm">rabs<i>rabi</i></span>
        <span class="sub">/ system</span>
      </a>
      <div class="head-end">
        <span data-theme-picker>
          <button type="button" class="theme-trigger" data-theme-trigger aria-label="Theme preference: System" title="Theme preference: System">
            <svg data-theme-trigger-icon="auto" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/></svg>
            <svg data-theme-trigger-icon="light" viewBox="0 0 24 24" aria-hidden="true" focusable="false" hidden><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>
            <svg data-theme-trigger-icon="dark" viewBox="0 0 24 24" aria-hidden="true" focusable="false" hidden><path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"/></svg>
          </button>
        </span>
        <a class="btn quiet" style="min-height:36px" href="/?route=logout">Sign out</a>
      </div>
    </div>
  </header>
  <main class="shell" id="main">
    <div class="page-heading">
      <div><div class="eyebrow">System settings</div><h1>System settings</h1><p class="subheading">Deploy your sites, edit site details and check your session.</p></div>
      <div class="actions"><button type="button" id="refresh" class="btn">Refresh</button><a class="btn" href="/">&larr; Dashboard</a></div>
    </div>
    <div id="notice" class="notice" role="status" hidden></div>
    <h2 class="part">Deploy &amp; status</h2>
    <section id="setup" class="setup" hidden>
      <h2>Connect cPanel to enable deploying</h2>
      <ol>
        <li>In cPanel, open <strong>Manage API Tokens</strong> and create a token.</li>
        <li>In cPanel&rsquo;s File Manager, open <code>private/config.php</code> and add these lines with your own values:</li>
      </ol>
      <pre><code>define('CPANEL_URL', 'https://your-cpanel-address:2083');
define('CPANEL_USER', 'your-cpanel-username');
define('CPANEL_TOKEN', 'paste-the-token-here');</code></pre>
      <p class="hint">Use the same address you use to sign in to cPanel. The token can give wide access to your hosting account: never share it or commit it to GitHub.</p>
    </section>
    <p id="loading" class="hint">Checking your sites&hellip;</p>
    <div id="sites" class="sites" aria-live="polite"></div>
    <div class="sites more">
      <section class="site" aria-labelledby="site-details-title">
        <h2 id="site-details-title">Site details</h2>
        <p class="message">Page title, search description, shared link text, email address, LinkedIn and GitHub links.</p>
        <a class="btn" href="/?route=portfolio&amp;area=site">Edit site details</a>
      </section>
      <section class="site" aria-labelledby="session-title">
        <h2 id="session-title">Session info</h2>
        <dl>
          <dt>Signed in with GitHub as</dt>
          <dd><?= e($sessionName) ?> (<span class="mono"><?= e($sessionLogin) ?></span>)</dd>
<?php if ($signedInAt > 0): ?>
          <dt>Signed in since</dt>
          <dd><time id="signed-in" datetime="<?= e(gmdate('c', $signedInAt)) ?>"><?= e(gmdate('j M Y, H:i', $signedInAt)) ?> UTC</time></dd>
<?php endif; ?>
<?php if ($sessionScopes !== ''): ?>
          <dt>GitHub permissions</dt>
          <dd class="mono"><?= e(str_replace(',', ', ', $sessionScopes)) ?></dd>
<?php endif; ?>
        </dl>
        <a class="btn danger" href="/?route=logout">Sign out</a>
      </section>
    </div>
  </main>
  <script src="/system/admin.js?v=2"></script>
</body>
</html>
