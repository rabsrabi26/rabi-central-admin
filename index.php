<?php
define('RABI_ADMIN', true);
require_once __DIR__ . '/../private/config.php';

session_name(SESSION_NAME);
// Sign-in cookie: HTTPS only, hidden from scripts, and not sent with requests made by other websites
// (Lax still allows the return from GitHub). Lifetime, path and domain keep the server's settings.
session_set_cookie_params([
    'secure' => true,
    'httponly' => true,
    'samesite' => 'Lax',
]);
session_start();
// Database connection
$pdo = new PDO(
    'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4',
    DB_USER,
    DB_PASS,
    [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC
    ]
);
// Secure logout
if (($_GET['route'] ?? '') === 'logout') {
    $_SESSION = [];

    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();

        setcookie(
            session_name(),
            '',
            time() - 42000,
            $params['path'],
            $params['domain'],
            $params['secure'],
            $params['httponly']
        );
    }

    session_destroy();

    header('Location: ' . APP_URL . '/');
    exit;
}

// ---------------------------------------------------------------------------
// RabiNotes API — uses the existing central GitHub session
// ---------------------------------------------------------------------------

if (($_GET['route'] ?? '') === 'notes-api') {
    header('Content-Type: application/json; charset=utf-8');

    if (
        empty($_SESSION['authenticated']) ||
        empty($_SESSION['github_token'])
    ) {
        http_response_code(401);
        echo json_encode(['error' => 'Please sign in again.']);
        exit;
    }

    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

    if (!in_array($method, ['GET', 'PUT'], true)) {
        http_response_code(405);
        echo json_encode(['error' => 'Method not allowed.']);
        exit;
    }

    $githubUrl = 'https://api.github.com/repos/rabsrabi26/rabinotes/contents/assets/posts.js';

    $headers = [
        'Accept: application/vnd.github+json',
        'Authorization: Bearer ' . $_SESSION['github_token'],
        'X-GitHub-Api-Version: 2022-11-28',
        'User-Agent: Rabi-Central-Admin'
    ];

    $payload = null;

    if ($method === 'PUT') {
        $input = json_decode(file_get_contents('php://input'), true);

        if (
            !is_array($input) ||
            !isset($input['content'], $input['sha']) ||
            !is_string($input['content']) ||
            !is_string($input['sha'])
        ) {
            http_response_code(400);
            echo json_encode(['error' => 'Invalid post data.']);
            exit;
        }

        $payload = json_encode([
            'message' => 'Update RabiNotes posts via Central Admin',
            'content' => base64_encode($input['content']),
            'sha' => $input['sha'],
            'branch' => 'main'
        ]);
    }

    $ch = curl_init($githubUrl);

    $options = [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_TIMEOUT => 30
    ];

    if ($method === 'PUT') {
        $options[CURLOPT_CUSTOMREQUEST] = 'PUT';
        $options[CURLOPT_POSTFIELDS] = $payload;
        $options[CURLOPT_HTTPHEADER][] = 'Content-Type: application/json';
    }

    curl_setopt_array($ch, $options);

    $response = curl_exec($ch);
    $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $curlError = curl_error($ch);
    curl_close($ch);

    if ($response === false) {
        error_log('RabiNotes GitHub API: ' . $curlError);
        http_response_code(502);
        echo json_encode(['error' => 'Could not connect to GitHub.']);
        exit;
    }

    $result = json_decode($response, true);

    if ($status < 200 || $status >= 300 || !is_array($result)) {
        error_log('RabiNotes GitHub API error: HTTP ' . $status . ' ' . $response);
        http_response_code($status >= 400 && $status < 600 ? $status : 502);
        echo json_encode(['error' => 'GitHub could not complete the request. Check repository access and try again.']);
        exit;
    }

    if ($method === 'GET') {
        $content = base64_decode($result['content'] ?? '', true);

        if ($content === false || empty($result['sha'])) {
            http_response_code(502);
            echo json_encode(['error' => 'Could not read the posts file from GitHub.']);
            exit;
        }

        echo json_encode([
            'content' => $content,
            'sha' => $result['sha']
        ]);
    } else {
        echo json_encode([
            'sha' => $result['content']['sha'] ?? ''
        ]);
    }

    exit;
}
// ---------------------------------------------------------------------------
// Portfolio API (portfolio/api.php)
// ---------------------------------------------------------------------------

if (($_GET['route'] ?? '') === 'portfolio-api') {
    require __DIR__ . '/portfolio/api.php';
    portfolio_api();
}

// ---------------------------------------------------------------------------
// Deploy and status API (system/api.php)
// ---------------------------------------------------------------------------

if (($_GET['route'] ?? '') === 'system-api') {
    require __DIR__ . '/system/api.php';
    system_api();
}

if (($_GET['route'] ?? '') === 'login') {

    $state = bin2hex(random_bytes(32));

    $_SESSION['oauth_state'] = $state;

    $params = [
        'client_id' => GITHUB_CLIENT_ID,
        'redirect_uri' => APP_URL . '/callback',
        'scope' => 'read:user public_repo',
        'state' => $state
    ];

    $githubUrl = 'https://github.com/login/oauth/authorize?' .
        http_build_query($params);

    header('Location: ' . $githubUrl);
    exit;
}

if (($_GET['route'] ?? '') === 'callback') {

    try {
        $code = $_GET['code'] ?? '';
        $state = $_GET['state'] ?? '';

        if (
            $code === '' ||
            $state === '' ||
            empty($_SESSION['oauth_state']) ||
            !hash_equals($_SESSION['oauth_state'], $state)
        ) {
            throw new RuntimeException('Invalid OAuth state.');
        }

        unset($_SESSION['oauth_state']);

        // Exchange authorization code for access token
        $ch = curl_init('https://github.com/login/oauth/access_token');

        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => http_build_query([
                'client_id' => GITHUB_CLIENT_ID,
                'client_secret' => GITHUB_CLIENT_SECRET,
                'code' => $code,
                'redirect_uri' => APP_URL . '/callback'
            ]),
            CURLOPT_HTTPHEADER => [
                'Accept: application/json',
                'User-Agent: Rabi-Central-Admin'
            ],
            CURLOPT_TIMEOUT => 20
        ]);

        $response = curl_exec($ch);
        $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($response === false || $status !== 200) {
            throw new RuntimeException('GitHub token exchange failed.');
        }

        $tokenData = json_decode($response, true);

        if (empty($tokenData['access_token'])) {
            throw new RuntimeException('GitHub access token missing.');
        }

        // Retrieve GitHub account
        $ch = curl_init('https://api.github.com/user');

        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => [
                'Accept: application/vnd.github+json',
                'Authorization: Bearer ' . $tokenData['access_token'],
                'User-Agent: Rabi-Central-Admin'
            ],
            CURLOPT_TIMEOUT => 20
        ]);

        $userResponse = curl_exec($ch);
        $userStatus = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($userResponse === false || $userStatus !== 200) {
            throw new RuntimeException('Could not retrieve GitHub account.');
        }

        $user = json_decode($userResponse, true);

        if (($user['login'] ?? '') !== GITHUB_ALLOWED_LOGIN) {
            throw new RuntimeException('Unauthorized GitHub account.');
        }

        session_regenerate_id(true);

        $_SESSION['github_token'] = $tokenData['access_token'];
        $_SESSION['authenticated'] = true;
        $_SESSION['github_login'] = $user['login'];
        $_SESSION['github_name'] = $user['name'] ?? $user['login'];
        $_SESSION['github_scopes'] = (string) ($tokenData['scope'] ?? '');
        $_SESSION['signed_in_at'] = time();

        header('Location: ' . APP_URL . '/');
        exit;

    } catch (Throwable $e) {
        error_log('Central Admin callback: ' . $e->getMessage());
        http_response_code(400);
        render_message('Sign-in failed', 'GitHub sign-in failed', 'Please check the server error log, then try again.');
        exit;
    }
}

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------

function e($value): string
{
    return htmlspecialchars((string) $value, ENT_QUOTES, 'UTF-8');
}

function render_head(string $title): void
{
    ?><!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="robots" content="noindex,nofollow">
    <meta name="theme-color" content="#F3F6FA" media="(prefers-color-scheme: light)">
    <meta name="theme-color" content="#080D17" media="(prefers-color-scheme: dark)">
    <title><?= e($title) ?> &middot; rabsrabi admin</title>
    <link rel="icon" href="/favicon.svg" type="image/svg+xml">
    <link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">
    <link rel="apple-touch-icon" href="/apple-touch-icon.png">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@500;600;700;800&amp;family=Instrument+Sans:wght@400;500;600;700&amp;family=JetBrains+Mono:wght@400;500;600&amp;display=swap">
    <link rel="stylesheet" href="/assets/brand/brand.css?v=20261127">
    <link rel="stylesheet" href="/admin.css">
    <script src="/assets/brand/brand.js?v=20261127"></script>
</head>
<body>
    <a class="skip" href="#main">Skip to content</a>
<?php
}

function render_header(bool $signedIn): void
{
    ?>
    <header class="site-head">
        <div class="wrap head-in">
            <a class="lockup" href="/" aria-label="rabsrabi admin, home">
                <svg class="mark" aria-hidden="true"><use href="#rs-mark"/></svg>
                <span class="wm">rabs<i>rabi</i></span>
                <span class="sub">/ admin</span>
            </a>
<?php if ($signedIn): ?>
            <nav class="head-nav" id="brand-nav" aria-label="Main navigation">
                <a href="/" aria-current="page">Dashboard</a>
                <a href="?route=notes">Notes editor</a>
                <a href="?route=portfolio">Portfolio</a>
                <a href="?route=system">System</a>
            </nav>
<?php endif; ?>
            <div class="head-end">
<?php if ($signedIn): ?>
              <button type="button" class="mobile-nav-trigger" data-mobile-nav-trigger aria-label="Open navigation" aria-expanded="false" aria-controls="brand-nav">
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
              </button>
<?php endif; ?>
<?php if ($signedIn): ?>
                <button type="button" class="btn" data-palette-open style="min-height:36px;padding:0 12px;font-size:12px" aria-label="Open command palette"><span aria-hidden="true">&#8981;</span><span class="hide-sm">Search</span><kbd class="hide-sm">Ctrl K</kbd></button>
<?php endif; ?>
                <span data-theme-picker>
                  <button type="button" class="theme-trigger" data-theme-trigger aria-label="Theme preference: System" title="Theme preference: System">
                    <svg data-theme-trigger-icon="auto" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/></svg>
                    <svg data-theme-trigger-icon="light" viewBox="0 0 24 24" aria-hidden="true" focusable="false" hidden><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>
                    <svg data-theme-trigger-icon="dark" viewBox="0 0 24 24" aria-hidden="true" focusable="false" hidden><path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"/></svg>
                  </button>
                </span>
<?php if ($signedIn): ?>
                <a class="btn quiet hide-sm" style="min-height:36px" href="?route=logout">Sign out</a>
<?php endif; ?>
            </div>
        </div>
    </header>
<?php
}

function render_footer(bool $signedIn = false): void
{
    ?>
    <footer class="site-foot">
        <div class="wrap">
            <a class="lockup" href="/" aria-label="rabsrabi admin, home"><svg class="mark" style="width:26px;height:26px" aria-hidden="true"><use href="#rs-mark"/></svg><span class="wm" style="font-size:17px">rabs<i>rabi</i></span><span class="sub">/ admin</span></a>
<?php if ($signedIn): ?>
            <a class="links" href="?route=logout" style="color:var(--ink)">Sign out</a>
<?php endif; ?>
            <span class="copy">&copy; <?= date('Y') ?> Rabiul Islam</span>
        </div>
    </footer>
</body>
</html>
<?php
}

/** A short centered message, used for the sign-in page and for errors. */
function render_message(string $title, string $heading, string $text, ?string $buttonHref = null, ?string $buttonLabel = null, ?string $note = null): void
{
    http_response_code($buttonHref === null ? 400 : 200);
    render_head($title);
    render_header(false);
    ?>
    <main id="main" class="wrap auth-page">
        <section class="panel">
            <div class="eyebrow">Private workspace</div>
            <h1><?= e($heading) ?></h1>
            <p><?= e($text) ?></p>
<?php if ($note !== null): ?>
            <p class="hint"><?= e($note) ?></p>
<?php endif; ?>
<?php if ($buttonHref !== null): ?>
            <a class="btn primary" href="<?= e($buttonHref) ?>"><?= e($buttonLabel) ?></a>
<?php else: ?>
            <a class="btn" href="/">Back to sign in</a>
<?php endif; ?>
        </section>
    </main>
<?php
    render_footer();
}

// ---------------------------------------------------------------------------
// Signed in: dashboard
// ---------------------------------------------------------------------------

if (!empty($_SESSION['authenticated'])) {
    // Load Notes editor inside the central admin
    if (($_GET['route'] ?? '') === 'notes') {
        require __DIR__ . '/notes/editor.php';
        exit;
    }
    if (($_GET['route'] ?? '') === 'portfolio') {
        require __DIR__ . '/portfolio/editor.php';
        exit;
    }
    if (($_GET['route'] ?? '') === 'system') {
        require __DIR__ . '/system/page.php';
        exit;
    }
    $name  = $_SESSION['github_name'] ?? 'Administrator';
    $login = $_SESSION['github_login'] ?? '';

    render_head('Dashboard');
    render_header(true);
    ?>
    <main id="main" class="wrap dash">
        <section class="dash-head">
            <div>
                <div class="eyebrow">Central admin</div>
                <h1>Welcome, <?= e($name) ?></h1>
                <p class="muted">Signed in as <span class="mono"><?= e($login) ?></span></p>
            </div>
            <span class="tag"><span class="dot"></span>Signed in</span>
        </section>

        <section class="grid dash-grid" aria-label="Sites and tools">
            <a class="card" href="?route=notes">
                <div class="top"><span class="tag">Live</span><span>blog.rabsrabi.com</span></div>
                <h4>Notes editor</h4>
                <p>Write, edit and publish posts on rabsrabi notes.</p>
                <div class="bottom"><span>Opens in the blog</span><span class="go">Open editor &rarr;</span></div>
            </a>
            <a class="card" href="?route=portfolio">
                <div class="top"><span class="tag">Live</span><span>rabsrabi.com</span></div>
                <h4>Portfolio updates</h4>
                <p>Update your experience, education, certifications, training, projects, toolbox and stats.</p>
                <div class="bottom"><span>Portfolio editor</span><span class="go">Open editor &rarr;</span></div>
            </a>
            <a class="card" href="?route=portfolio&amp;area=details">
                <div class="top"><span class="tag">Live</span><span>rabsrabi.com</span></div>
                <h4>About &amp; research</h4>
                <p>Update your About and Research details, or add new ones.</p>
                <div class="bottom"><span>Portfolio editor</span><span class="go">Open editor &rarr;</span></div>
            </a>
            <a class="card" href="?route=system">
                <div class="top"><span class="tag plain">System</span><span>cPanel</span></div>
                <h4>System settings</h4>
                <p>Deploy your sites, edit site details and see your session.</p>
                <div class="bottom"><span>Deploy, site and session</span><span class="go">Open &rarr;</span></div>
            </a>
        </section>
    </main>
    <script>
    if (window.RabsBrand) {
        RabsBrand.palette.setItems([
            { group: 'Admin', label: 'Dashboard', hint: '/', href: '/' },
            { group: 'Admin', label: 'Notes editor', hint: 'blog.rabsrabi.com', href: '?route=notes' },
            { group: 'Admin', label: 'Portfolio updates', hint: 'rabsrabi.com', href: '?route=portfolio' },
            { group: 'Admin', label: 'About & research', hint: 'rabsrabi.com', href: '?route=portfolio&area=details' },
            { group: 'Admin', label: 'Deploy & status', hint: 'System settings', href: '?route=system' },
            { group: 'Admin', label: 'Site details', hint: 'System settings', href: '?route=portfolio&area=site' },
            { group: 'Admin', label: 'Sign out', hint: '', href: '?route=logout' }
        ]);
    }
    </script>
<?php
    render_footer(true);
    exit;
}

// ---------------------------------------------------------------------------
// Signed out: sign-in page
// ---------------------------------------------------------------------------

render_message(
    'Sign in',
    'rabsrabi admin',
    'One central place to manage your digital platforms.',
    '/login',
    'Continue with GitHub',
    'Sign in with your authorized GitHub account to continue.'
);
