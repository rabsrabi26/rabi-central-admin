<?php
// Reads and saves data/portfolio.json in the portfolio repository, using the signed-in GitHub session.
defined('RABI_ADMIN') || exit(http_response_code(404));

const PORTFOLIO_DATA_URL = 'https://api.github.com/repos/rabsrabi26/portfolio/contents/data/portfolio.json';

function portfolio_reply(int $status, array $body): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($body);
    exit;
}

/** Returns a list of problems in $value (a decoded JSON object) for the given schema fields. */
function portfolio_check($value, array $fields, string $where): array
{
    if (!$value instanceof stdClass) {
        return [$where . ' is missing.'];
    }

    $errors = [];

    foreach ($fields as $field) {
        [$key, $label, $type, $options] = $field + [3 => []];
        $name = ($where === '' ? '' : $where . ' › ') . $label;
        $item = $value->$key ?? null;

        if ($type === 'items') {
            if (!is_array($item)) {
                $errors[] = $name . ' must be a list.';
                continue;
            }
            foreach ($item as $i => $child) {
                $errors = array_merge($errors, portfolio_check($child, $options['fields'], $name . ' #' . ($i + 1)));
            }
        } elseif ($type === 'tags' || $type === 'lines') {
            if (!is_array($item) || array_filter($item, fn($line) => !is_string($line))) {
                $errors[] = $name . ' must be a list of text.';
            }
        } elseif (!is_string($item)) {
            $errors[] = $name . ' must be text.';
        } elseif (!empty($options['required']) && trim($item) === '') {
            $errors[] = $name . ' is required.';
        } elseif ($type === 'number' && !preg_match('/^\d+(\.\d+)?$/D', trim($item))) {
            $errors[] = $name . ' must be a number such as 17 or 99.9.';
        } elseif ($type === 'email' && !preg_match('/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/D', $item)) {
            $errors[] = $name . ' must be an email address.';
        } elseif ($type === 'url' && $item !== '' && !preg_match('~^https?://\S+$~iD', $item)) {
            $errors[] = $name . ' must start with http:// or https://';
        }
    }

    return $errors;
}

function portfolio_validate($data, array $schema): array
{
    if (!$data instanceof stdClass) {
        return ['Invalid portfolio data.'];
    }

    $errors = [];

    foreach ($schema as $section) {
        foreach ($section['groups'] as $group) {
            if (!empty($group['optional']) && !property_exists($data, $group['path'][0])) {
                continue;
            }
            $target = $data;
            foreach ($group['path'] as $key) {
                $target = $target instanceof stdClass ? ($target->$key ?? null) : null;
            }
            $errors = array_merge($errors, portfolio_check($target, $group['fields'], $group['path'] ? $section['label'] : ''));
        }
    }

    return $errors;
}

function portfolio_github(string $method, ?array $payload = null): array
{
    $headers = [
        'Accept: application/vnd.github+json',
        'Authorization: Bearer ' . $_SESSION['github_token'],
        'X-GitHub-Api-Version: 2022-11-28',
        'User-Agent: Rabi-Central-Admin',
    ];
    $options = [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 30,
        CURLOPT_CUSTOMREQUEST => $method,
    ];

    if ($payload !== null) {
        $headers[] = 'Content-Type: application/json';
        $options[CURLOPT_POSTFIELDS] = json_encode($payload);
    }

    $options[CURLOPT_HTTPHEADER] = $headers;

    // "ref=main" makes sure the editor reads the same branch that it saves to.
    $ch = curl_init(PORTFOLIO_DATA_URL . ($method === 'GET' ? '?ref=main' : ''));
    curl_setopt_array($ch, $options);
    $response = curl_exec($ch);
    $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $curlError = curl_error($ch);
    curl_close($ch);

    if ($response === false) {
        error_log('Portfolio GitHub API: ' . $curlError);
        portfolio_reply(502, ['error' => 'Could not connect to GitHub.']);
    }

    $result = json_decode($response, true);

    if ($status < 200 || $status >= 300 || !is_array($result)) {
        error_log('Portfolio GitHub API error: HTTP ' . $status . ' ' . $response);

        if ($status === 409) {
            portfolio_reply(409, ['error' => 'The portfolio was changed somewhere else. Copy any unsaved text, then reload this page.']);
        }
        if ($status === 404 && $method === 'GET') {
            portfolio_reply(404, ['error' => 'data/portfolio.json was not found. Merge the portfolio repository changes first.']);
        }
        portfolio_reply($status >= 400 && $status < 600 ? $status : 502, [
            'error' => 'GitHub could not complete the request. Sign out, sign in again and retry.',
        ]);
    }

    return $result;
}

function portfolio_api(): void
{
    if (empty($_SESSION['authenticated']) || empty($_SESSION['github_token'])) {
        portfolio_reply(401, ['error' => 'Please sign in again.']);
    }

    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

    if ($method === 'GET') {
        $result = portfolio_github('GET');
        $content = base64_decode($result['content'] ?? '', true);

        if ($content === false || $content === '' || empty($result['sha'])) {
            portfolio_reply(502, ['error' => 'Could not read the portfolio file from GitHub.']);
        }

        portfolio_reply(200, ['content' => $content, 'sha' => $result['sha']]);
    }

    if ($method !== 'PUT') {
        portfolio_reply(405, ['error' => 'Method not allowed.']);
    }

    // Other websites cannot send this header without permission, which blocks forged requests.
    if (($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'RabiAdmin') {
        portfolio_reply(403, ['error' => 'Request rejected.']);
    }

    $input = json_decode(file_get_contents('php://input'), true);

    if (
        !is_array($input) ||
        !is_string($input['content'] ?? null) ||
        !is_string($input['sha'] ?? null) ||
        $input['sha'] === '' ||
        strlen($input['content']) > 500000
    ) {
        portfolio_reply(400, ['error' => 'Invalid portfolio data.']);
    }

    $errors = portfolio_validate(json_decode($input['content']), require __DIR__ . '/schema.php');

    if ($errors) {
        portfolio_reply(422, ['error' => implode(' ', array_slice($errors, 0, 5))]);
    }

    $result = portfolio_github('PUT', [
        'message' => 'Update portfolio content via Central Admin',
        'content' => base64_encode($input['content']),
        'sha' => $input['sha'],
        'branch' => 'main',
    ]);

    portfolio_reply(200, ['sha' => $result['content']['sha'] ?? '']);
}
