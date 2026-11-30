<?php
// The editable parts of rabsrabi.com. The editor builds its forms from this list and the API
// checks saved data against it. It must match scripts/build-page.mjs in the portfolio repository.
//
// Field: [key, label, type, options]
// Types: text, area, number, url, tags (one per line), lines (one per line), items (repeating group)
defined('RABI_ADMIN') || exit(http_response_code(404));

$req = ['required' => true];
$format = ['help' => 'Formatting: **bold**, *italic*, `monospace`.'];
$tags = ['tags', 'Tags', 'tags', ['help' => 'One tag per line.']];
$heading = [
    ['heading', 'Section heading', 'text', $req],
    ['intro', 'Intro line', 'area', $format],
];
$paragraphs = ['paragraphs', 'Paragraphs', 'lines', ['help' => 'One paragraph per line. **bold**, *italic*, `monospace`.']];
$points = ['points', 'Bullet points', 'lines', ['help' => 'One bullet per line.']];

return [
    ['id' => 'experience', 'area' => 'updates', 'label' => 'Experience', 'groups' => [
        ['path' => ['experience'], 'fields' => [
            ['jobs', 'Jobs (newest first)', 'items', ['noun' => 'job', 'title' => 'title', 'fields' => [
                ['title', 'Job title or company', 'text', $req],
                ['period', 'Period', 'text', $req],
                ['organisation', 'Organisation and place', 'text', $req],
                $points,
                ['roles', 'Roles within this company', 'items', ['noun' => 'role', 'title' => 'title', 'fields' => [
                    ['title', 'Role', 'text', $req],
                    ['period', 'Period', 'text', $req],
                    $points,
                ]]],
            ]]],
        ]],
    ]],
    ['id' => 'education', 'area' => 'updates', 'label' => 'Education', 'groups' => [
        ['path' => [], 'fields' => [
            ['education', 'Education (newest first)', 'items', ['noun' => 'qualification', 'title' => 'title', 'fields' => [
                ['title', 'Qualification', 'text', $req],
                ['details', 'Institute, years and major', 'text', $req],
            ]]],
        ]],
    ]],
    ['id' => 'certifications', 'area' => 'updates', 'label' => 'Certifications', 'groups' => [
        ['path' => [], 'fields' => [
            ['certifications', 'Certifications (newest first)', 'items', ['noun' => 'certification', 'title' => 'name', 'fields' => [
                ['name', 'Certificate name', 'text', $req],
                ['issuer', 'Issued by (optional)', 'text', []],
                ['year', 'Year (optional)', 'text', []],
                ['linkUrl', 'Certificate link (optional)', 'url', []],
            ]]],
        ]],
    ]],
    ['id' => 'trainings', 'area' => 'updates', 'label' => 'Training', 'groups' => [
        ['path' => [], 'fields' => [
            ['trainings', 'Training (newest first)', 'items', ['noun' => 'training', 'title' => 'name', 'fields' => [
                ['name', 'Course name', 'text', $req],
                ['issuer', 'Training provider (optional)', 'text', []],
                ['year', 'Year (optional)', 'text', []],
                ['linkUrl', 'Certificate link (optional)', 'url', []],
            ]]],
        ]],
    ]],
    ['id' => 'projects', 'area' => 'updates', 'label' => 'Projects', 'groups' => [
        ['path' => ['projects'], 'fields' => [
            ['items', 'Projects', 'items', ['noun' => 'project', 'title' => 'title', 'fields' => [
                ['title', 'Project name', 'text', $req],
                ['meta', 'Year and sector', 'text', $req],
                ['highlight', 'Large highlight', 'text', $req + ['help' => 'For example 30+']],
                ['highlightNote', 'Small text beside the highlight', 'text', []],
                ['description', 'Description', 'area', $req + $format],
                $tags,
                ['linkUrl', 'Link address (optional)', 'url', []],
                ['linkText', 'Link text', 'text', []],
            ]]],
        ]],
    ]],
    ['id' => 'skills', 'area' => 'updates', 'label' => 'Toolbox', 'groups' => [
        ['path' => ['skills'], 'fields' => [
            ['groups', 'Skill groups', 'items', ['noun' => 'skill group', 'title' => 'title', 'fields' => [
                ['title', 'Group name', 'text', $req],
                $tags,
            ]]],
        ]],
    ]],
    ['id' => 'stats', 'area' => 'updates', 'label' => 'Stats', 'groups' => [
        ['path' => [], 'fields' => [
            ['stats', 'Stats', 'items', ['noun' => 'stat', 'title' => 'label', 'fields' => [
                ['number', 'Number (counts up)', 'number', $req],
                ['suffix', 'Text after the number', 'text', ['help' => 'For example % or +']],
                ['label', 'Label', 'text', $req],
            ]]],
        ]],
    ]],
    ['id' => 'site', 'area' => 'site', 'label' => 'Site details', 'groups' => [
        // "optional": publishing the other sections still works if the data file has no "site" block yet.
        ['path' => ['site'], 'optional' => true, 'fields' => [
            ['title', 'Page title', 'text', $req + ['help' => 'Shown in the browser tab, search results and shared links.']],
            ['description', 'Search description', 'area', $req],
            ['shareDescription', 'Description for shared links', 'area', $req],
            ['email', 'Email address', 'email', $req],
            ['linkedin', 'LinkedIn address', 'url', $req],
            ['github', 'GitHub address', 'url', $req],
        ]],
    ]],
    ['id' => 'about', 'area' => 'details', 'label' => 'About', 'groups' => [
        ['path' => ['about'], 'fields' => array_merge($heading, [
            ['cards', 'Cards', 'items', ['noun' => 'card', 'title' => 'title', 'fields' => [
                ['title', 'Title', 'text', $req],
                $paragraphs,
            ]]],
            $tags,
        ])],
    ]],
    ['id' => 'research', 'area' => 'details', 'label' => 'Research', 'groups' => [
        ['path' => ['research'], 'fields' => [
            ['studies', 'Research sections (newest first)', 'items', ['noun' => 'research section', 'title' => 'heading', 'fields' => array_merge($heading, [
                ['cards', 'Cards', 'items', ['noun' => 'card', 'title' => 'title', 'fields' => [
                    ['title', 'Title', 'text', $req],
                    $paragraphs,
                    $tags,
                ]]],
                ['figures', 'Result figures', 'items', ['noun' => 'figure', 'title' => 'label', 'fields' => [
                    ['value', 'Value', 'text', $req],
                    ['label', 'Label', 'text', $req],
                ]]],
                ['quote', 'Closing note', 'area', $format],
            ])]],
        ]],
    ]],
];
