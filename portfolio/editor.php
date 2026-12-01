<?php
defined('RABI_ADMIN') || exit(http_response_code(404));

// Portfolio content is managed together; technical site metadata remains a separate system setting.
$area = ($_GET['area'] ?? '') === 'site' ? 'site' : 'updates';
$pageTitle = $area === 'site' ? 'Site details' : 'Portfolio updates';
$pageIntro = $area === 'site'
  ? 'Change your page title, search description, email address and profile links.'
  : 'Manage About, Research, experience, education, projects, publications and the rest of your portfolio content.';
$sections = array_values(array_filter(require __DIR__ . '/schema.php', fn($section) => $section['area'] === $area));
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="robots" content="noindex,nofollow">
  <meta name="theme-color" content="#F3F6FA" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#080D17" media="(prefers-color-scheme: dark)">
  <title>Portfolio · rabsrabi admin</title>
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@500;600;700;800&family=Instrument+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap">
  <link rel="stylesheet" href="/assets/brand/brand.css?v=20261127">
  <link rel="stylesheet" href="/notes/admin.css">
  <link rel="stylesheet" href="/portfolio/admin.css">
  <script src="/assets/brand/brand.js?v=20261127"></script>
</head>
<body>
  <a class="skip" href="#main">Skip to content</a>
  <header class="site-head">
    <div class="wrap head-in">
      <a class="lockup" href="/" aria-label="rabsrabi admin, home">
        <svg class="mark" aria-hidden="true"><use href="#rs-mark"/></svg>
        <span class="wm">rabs<i>rabi</i></span>
        <span class="sub">/ portfolio</span>
      </a>
      <div class="head-end">
        <a class="hide-sm" href="https://rabsrabi.com/" target="_blank" rel="noreferrer" style="font-size:13px">View site &nearr;</a>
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
      <div><div class="eyebrow">Content management</div><h1><?= $pageTitle ?></h1><p class="subheading"><?= $pageIntro ?></p></div>
      <div class="heading-actions">
        <?php if ($area === 'updates'): ?><button type="button" class="btn" id="history-open">Revision history</button><?php endif; ?>
        <a class="btn" href="/">&larr; Dashboard</a>
      </div>
    </div>
    <div id="notice" class="notice" role="status" hidden></div>
    <?php if ($area === 'updates'): ?>
    <section class="history-panel" id="history-panel" hidden aria-labelledby="history-title">
      <div class="history-head">
        <div><div class="eyebrow">GitHub versions</div><h2 id="history-title">Revision history</h2><p class="hint">The latest 100 saved versions are listed here. Restoring an older version creates a new revision; it never removes later versions.</p></div>
        <button type="button" class="btn" id="history-close">Close</button>
      </div>
      <p class="hint" id="history-loading">Loading saved versions…</p>
      <div class="history-layout">
        <div class="history-list" id="history-list" aria-label="Saved portfolio versions"></div>
        <div class="history-detail" id="history-detail" aria-live="polite">
          <p class="hint">Choose a version to inspect its details and preview.</p>
        </div>
      </div>
    </section>
    <?php endif; ?>
    <p id="loading" class="hint">Loading your portfolio&hellip;</p>
    <div class="mobile-workspace-tabs" id="workspace-tabs" hidden role="group" aria-label="Workspace view">
      <button type="button" class="btn active" data-workspace-view="editor" aria-pressed="true">Editor</button>
      <button type="button" class="btn" data-workspace-view="preview" aria-pressed="false">Preview</button>
    </div>
    <div class="workspace" id="workspace" data-mobile-view="editor" hidden>
      <aside class="post-list-panel">
        <div class="list-heading"><strong>Sections</strong></div>
        <nav id="section-list" class="post-list" aria-label="Portfolio sections"></nav>
      </aside>
      <form class="editor-panel" id="portfolio-form" novalidate>
        <div id="fields"></div>
        <div class="save-row">
          <span id="save-status" class="hint" aria-live="polite">No unsaved changes.</span>
          <button type="submit" id="save" class="btn primary" disabled>Publish changes</button>
        </div>
        <p class="hint">Publishing saves to GitHub and rebuilds the page in about a minute (<a href="https://github.com/rabsrabi26/portfolio/actions/workflows/build-page.yml" target="_blank" rel="noreferrer">check build status</a>). Then <a href="/?route=system">deploy the portfolio</a> to update the live site.</p>
      </form>
      <aside class="preview-panel" id="preview-panel" aria-label="Portfolio preview">
        <div class="preview-heading">
          <div><strong>Live content preview</strong><span class="hint">Updates as you edit · not published</span></div>
          <div class="preview-actions">
            <button type="button" class="btn preview-device active" data-preview-device="desktop" aria-pressed="true">Desktop</button>
            <button type="button" class="btn preview-device" data-preview-device="mobile" aria-pressed="false">Mobile</button>
            <a class="btn" href="https://rabsrabi.com/" target="_blank" rel="noreferrer">Live site ↗</a>
          </div>
        </div>
        <div class="preview-stage" id="preview-stage">
          <iframe id="portfolio-preview" title="Preview of the selected portfolio section" sandbox="allow-same-origin" loading="lazy"></iframe>
        </div>
        <p class="hint preview-footnote">Preview uses your current editor data and portfolio styling. It does not change the live website.</p>
      </aside>
    </div>
  </main>
  <script type="application/json" id="schema"><?= json_encode($sections, JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE) ?></script>
  <script src="/portfolio/admin.js?v=7"></script>
</body>
</html>
