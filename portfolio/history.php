<?php
// Read-only access to the Git history of the portfolio data file.
defined('RABI_ADMIN') || exit(http_response_code(404));

function portfolio_history_reply(int $status, array $body): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($body);
    exit;
}

function portfolio_history_request(string $url): array
{
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 25,
        CURLOPT_HTTPHEADER => [
            'Accept: application/vnd.github+json',
            'Authorization: Bearer ' . $_SESSION['github_token'],
            'X-GitHub-Api-Version: 2022-11-28',
            'User-Agent: Rabi-Central-Admin',
        ],
    ]);
    $response = curl_exec($ch);
    $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $error = curl_error($ch);
    curl_close($ch);

    if ($response === false) {
        error_log('Portfolio history GitHub API: ' . $error);
        portfolio_history_reply(502, ['error' => 'Could not connect to GitHub.']);
    }

    $result = json_decode($response, true);
    if ($status < 200 || $status >= 300 || !is_array($result)) {
        error_log('Portfolio history GitHub API error: HTTP ' . $status . ' ' . $response);
        portfolio_history_reply($status >= 400 && $status < 600 ? $status : 502, [
            'error' => 'GitHub could not retrieve portfolio history.',
        ]);
    }

    return $result;
}

function portfolio_history_api(): void
{
    if (empty($_SESSION['authenticated']) || empty($_SESSION['github_token'])) {
        portfolio_history_reply(401, ['error' => 'Please sign in again.']);
    }
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
        portfolio_history_reply(405, ['error' => 'Method not allowed.']);
    }

    $base = 'https://api.github.com/repos/rabsrabi26/portfolio';
    $version = $_GET['version'] ?? '';
    if (!is_string($version)) {
        portfolio_history_reply(400, ['error' => 'Invalid history version.']);
    }

    if ($version !== '') {
        if (!preg_match('/^[a-f0-9]{40}$/iD', $version)) {
            portfolio_history_reply(400, ['error' => 'Invalid history version.']);
        }
        $url = $base . '/contents/data/portfolio.json?ref=' . rawurlencode($version);
        $file = portfolio_history_request($url);
        $content = base64_decode($file['content'] ?? '', true);
        if ($content === false || $content === '') {
            portfolio_history_reply(502, ['error' => 'Could not read this portfolio version.']);
        }
        portfolio_history_reply(200, [
            'sha' => $version,
            'content' => $content,
        ]);
    }

    $commits = portfolio_history_request(
        $base . '/commits?path=data%2Fportfolio.json&per_page=100'
    );
    $items = [];
    foreach ($commits as $item) {
        $commit = $item['commit'] ?? [];
        $items[] = [
            'sha' => $item['sha'] ?? '',
            'message' => $commit['message'] ?? 'Portfolio update',
            'date' => $commit['author']['date'] ?? $commit['committer']['date'] ?? '',
            'author' => $commit['author']['name'] ?? $commit['committer']['name'] ?? 'Unknown',
            'url' => $item['html_url'] ?? '',
            'parent' => $item['parents'][0]['sha'] ?? '',
        ];
    }
    portfolio_history_reply(200, ['versions' => $items]);
}
