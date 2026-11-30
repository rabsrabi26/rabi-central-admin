<?php
// Deploy and status for the sites, using GitHub (what changed) and cPanel's API (what is deployed).
// Optional settings in ../private/config.php: CPANEL_URL, CPANEL_USER, CPANEL_TOKEN.
defined('RABI_ADMIN') || exit(http_response_code(404));

const SYSTEM_SITES = [
    'portfolio' => [
        'name' => 'Portfolio',
        'address' => 'rabsrabi.com',
        'repo' => 'rabsrabi26/portfolio',
        'workflow' => 'build-page.yml',
    ],
    'admin' => [
        'name' => 'Central admin',
        'address' => 'auth.rabsrabi.com',
        'repo' => 'rabsrabi26/rabi-central-admin',
        'workflow' => null,
    ],
];

/** A problem to show to the signed-in user. */
class SystemProblem extends RuntimeException {}

function system_reply(int $status, array $body): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($body);
    exit;
}

function system_configured(): bool
{
    foreach (['CPANEL_URL', 'CPANEL_USER', 'CPANEL_TOKEN'] as $name) {
        if (!defined($name) || trim((string) constant($name)) === '') {
            return false;
        }
    }
    return true;
}

/** GET a JSON document. Returns [HTTP status, decoded body or null]. */
function system_get(string $url, array $headers): array
{
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_CONNECTTIMEOUT => 10,
        CURLOPT_TIMEOUT => 60,
        // Never forward the token to another address.
        CURLOPT_FOLLOWLOCATION => false,
    ]);
    $response = curl_exec($ch);
    $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $error = curl_error($ch);
    curl_close($ch);

    if ($response === false) {
        error_log('System settings request failed: ' . $error);
        return [0, null];
    }

    $body = json_decode($response, true);
    return [$status, is_array($body) ? $body : null];
}

function system_github(string $path, string $token): array
{
    [$status, $body] = system_get('https://api.github.com/repos/' . $path, [
        'Accept: application/vnd.github+json',
        'Authorization: Bearer ' . $token,
        'X-GitHub-Api-Version: 2022-11-28',
        'User-Agent: Rabi-Central-Admin',
    ]);

    if ($status !== 200 || $body === null) {
        error_log('System settings GitHub error: HTTP ' . $status . ' ' . $path);
        throw new SystemProblem($status === 401
            ? 'GitHub sign-in has expired. Sign out and sign in again.'
            : 'Could not read the status from GitHub.');
    }

    return $body;
}

/** Calls one cPanel UAPI function and returns its "data". */
function system_cpanel(string $function, array $params = [])
{
    $base = rtrim(CPANEL_URL, '/');

    if (stripos($base, 'https://') !== 0) {
        throw new SystemProblem('CPANEL_URL must start with https://');
    }

    $url = $base . '/execute/' . $function . ($params ? '?' . http_build_query($params) : '');
    [$status, $body] = system_get($url, ['Authorization: cpanel ' . CPANEL_USER . ':' . CPANEL_TOKEN]);

    if ($status === 0) {
        throw new SystemProblem('Could not connect to cPanel. Check CPANEL_URL, including the port, and the server error log.');
    }
    if ($status === 401 || $status === 403) {
        throw new SystemProblem('cPanel refused access. Check CPANEL_USER and CPANEL_TOKEN.');
    }

    $result = $body['result'] ?? $body;

    if ($status !== 200 || !is_array($result) || empty($result['status'])) {
        $detail = is_array($result) ? implode(' ', array_filter((array) ($result['errors'] ?? []), 'is_string')) : '';
        error_log('System settings cPanel error: HTTP ' . $status . ' ' . $function . ' ' . $detail);
        throw new SystemProblem('cPanel could not complete the request. ' . ($detail ?: 'HTTP ' . $status));
    }

    return $result['data'] ?? [];
}

/** The cPanel repository that was cloned from the given GitHub repository, or null. */
function system_find_repo(array $repos, string $name): ?array
{
    $pattern = '~github\.com[:/]' . preg_quote($name, '~') . '(\.git)?/?$~i';

    foreach ($repos as $repo) {
        if (preg_match($pattern, (string) ($repo['source_repository']['url'] ?? ''))) {
            return $repo;
        }
    }

    return null;
}

/** The newest deployment task for a repository: "running", "failed", "succeeded" or null. */
function system_task_state(array $tasks, string $root): ?array
{
    $latest = null;

    foreach ($tasks as $task) {
        if (($task['repository_root'] ?? '') === $root && ($latest === null || $task['deploy_id'] > $latest['deploy_id'])) {
            $latest = $task;
        }
    }

    if ($latest === null) {
        return null;
    }

    $times = $latest['timestamps'] ?? [];
    $state = !empty($times['succeeded']) ? 'succeeded'
        : (!empty($times['failed']) || !empty($times['canceled']) ? 'failed' : 'running');

    return [
        'state' => $state,
        'commit' => $latest['repository_state']['identifier'] ?? '',
        'log' => $latest['log_path'] ?? '',
    ];
}

/** Everything the page shows about one site. $cpanel is [repositories, deployment tasks] or null. */
function system_site(string $id, string $token, ?array $cpanel): array
{
    $site = SYSTEM_SITES[$id];
    $info = [
        'id' => $id,
        'name' => $site['name'],
        'address' => $site['address'],
        'latest' => null,
        'build' => null,
        'deployed' => null,
        'state' => 'unknown',
        'message' => '',
    ];

    try {
        $commit = system_github($site['repo'] . '/commits/main', $token);
        $info['latest'] = [
            'commit' => $commit['sha'] ?? '',
            'message' => strtok((string) ($commit['commit']['message'] ?? ''), "\n"),
            'date' => $commit['commit']['committer']['date'] ?? '',
        ];

        if ($site['workflow'] !== null) {
            $runs = system_github($site['repo'] . '/actions/workflows/' . $site['workflow'] . '/runs?branch=main&per_page=1', $token);
            $run = $runs['workflow_runs'][0] ?? null;
            if ($run !== null) {
                $info['build'] = [
                    'state' => ($run['status'] ?? '') !== 'completed' ? 'running'
                        : (($run['conclusion'] ?? '') === 'success' ? 'succeeded' : 'failed'),
                    'url' => $run['html_url'] ?? '',
                ];
            }
        }
    } catch (SystemProblem $problem) {
        $info['message'] = $problem->getMessage();
        return $info;
    }

    if ($cpanel === null) {
        return $info;
    }

    [$repos, $tasks] = $cpanel;
    $repo = system_find_repo($repos, $site['repo']);

    if ($repo === null) {
        $info['state'] = 'missing';
        $info['message'] = 'No cPanel Git repository was found that was cloned from github.com/' . $site['repo'] . '.';
        return $info;
    }

    $last = $repo['last_deployment'] ?? null;
    if ($last !== null) {
        $info['deployed'] = [
            'commit' => $last['repository_state']['identifier'] ?? '',
            'date' => (int) ($last['deployment_date'] ?? $last['timestamps']['succeeded'] ?? 0),
        ];
    }

    $task = system_task_state($tasks, $repo['repository_root']);
    $build = $info['build']['state'] ?? null;

    if ($task !== null && $task['state'] === 'running') {
        $info['state'] = 'deploying';
    } elseif ($build === 'running') {
        $info['state'] = 'building';
    } elseif ($build === 'failed') {
        $info['state'] = 'build-failed';
    } elseif (empty($repo['deployable'])) {
        $info['state'] = 'blocked';
        $info['message'] = 'cPanel cannot deploy this repository. It needs .cpanel.yml and no uncommitted changes.';
    } elseif ($task !== null && $task['state'] === 'failed' && $task['commit'] === $info['latest']['commit']) {
        $info['state'] = 'deploy-failed';
        $info['message'] = 'The deployment log is on your server: ' . $task['log'];
    } elseif (($info['deployed']['commit'] ?? '') === $info['latest']['commit']) {
        $info['state'] = 'current';
    } else {
        $info['state'] = 'waiting';
    }

    return $info;
}

function system_cpanel_overview(): array
{
    return [
        (array) system_cpanel('VersionControl/retrieve'),
        (array) system_cpanel('VersionControlDeployment/retrieve'),
    ];
}

function system_deploy(string $id, string $token): void
{
    $site = system_site($id, $token, system_cpanel_overview());

    $refusals = [
        'unknown' => $site['message'] ?: 'The status is unknown, so nothing was deployed.',
        'missing' => $site['message'],
        'blocked' => $site['message'],
        'building' => 'The page is still building. Wait for it to finish, then deploy.',
        'build-failed' => 'The last build failed, so nothing was deployed. Check the build first.',
        'deploying' => 'A deployment is already running.',
    ];

    if (isset($refusals[$site['state']])) {
        throw new SystemProblem($refusals[$site['state']]);
    }

    $repo = system_find_repo((array) system_cpanel('VersionControl/retrieve'), SYSTEM_SITES[$id]['repo']);
    $root = $repo['repository_root'];

    // Step 1: "Update from Remote".
    system_cpanel('VersionControl/update', ['repository_root' => $root, 'branch' => 'main']);

    // Only deploy once cPanel really has the newest commit.
    $repo = system_find_repo((array) system_cpanel('VersionControl/retrieve'), SYSTEM_SITES[$id]['repo']);

    if (($repo['last_update']['identifier'] ?? '') !== $site['latest']['commit']) {
        throw new SystemProblem('cPanel does not have the latest changes yet. Wait a moment and try again.');
    }

    // Step 2: "Deploy HEAD Commit".
    system_cpanel('VersionControlDeployment/create', ['repository_root' => $root]);
}

function system_api(): void
{
    if (empty($_SESSION['authenticated']) || empty($_SESSION['github_token'])) {
        system_reply(401, ['error' => 'Please sign in again.']);
    }

    $token = $_SESSION['github_token'];
    // Let other requests from this session continue while GitHub and cPanel answer.
    session_write_close();

    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

    if ($method === 'GET') {
        $cpanel = null;
        $problem = '';

        if (system_configured()) {
            try {
                $cpanel = system_cpanel_overview();
            } catch (SystemProblem $e) {
                $problem = $e->getMessage();
            }
        }

        system_reply(200, [
            'configured' => system_configured(),
            'problem' => $problem,
            'sites' => array_map(fn($id) => system_site($id, $token, $cpanel), array_keys(SYSTEM_SITES)),
        ]);
    }

    if ($method !== 'POST') {
        system_reply(405, ['error' => 'Method not allowed.']);
    }

    // Block forged requests: other websites cannot send this header, and their Origin differs.
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $own = preg_replace('~^(https?://[^/]+).*$~i', '$1', APP_URL);

    if (
        ($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'RabiAdmin' ||
        ($origin !== '' && strcasecmp($origin, $own) !== 0)
    ) {
        system_reply(403, ['error' => 'Request rejected.']);
    }

    $input = json_decode(file_get_contents('php://input'), true);
    $id = is_array($input) ? ($input['site'] ?? null) : null;

    if (!is_string($id) || !isset(SYSTEM_SITES[$id])) {
        system_reply(400, ['error' => 'Unknown site.']);
    }

    if (!system_configured()) {
        system_reply(409, ['error' => 'cPanel is not connected yet.']);
    }

    try {
        system_deploy($id, $token);
    } catch (SystemProblem $problem) {
        system_reply(409, ['error' => $problem->getMessage()]);
    }

    system_reply(200, ['started' => true]);
}
