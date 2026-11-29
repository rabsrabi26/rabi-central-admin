<?php
// The editable parts of rabsrabi.com. The editor builds its forms from this list and the API
// checks saved data against it. It must match scripts/build-page.mjs in the portfolio repository.
//
// Field: [key, label, type, options]
// Types: text, area, number, url, tags (one per line), lines (one per line), items (repeating group)
defined('RABI_ADMIN') || exit(http_response_code(404));

$req = ['required' => true];
$format = ['help' => 'Formatting: **bold**, *italic*, `monospace`.'];
$heading = [
    ['heading', 'Section heading', 'text', $req],
    ['intro', 'Intro line', 'area', $format],
];
$tags = ['tags', 'Tags', 'tags', ['help' => 'One tag per line.']];
$paragraphs = ['paragraphs', 'Paragraphs', 'lines', ['help' => 'One paragraph per line. **bold**, *italic*, `monospace`.']];
$points = ['points', 'Bullet points', 'lines', ['help' => 'One bullet per line.']];

return [
    ['id' => 'profile', 'label' => 'Profile & stats', 'groups' => [
        ['path' => ['hero'], 'fields' => [
            ['summary', 'Introduction under your headline', 'area', $req + $format],
            ['badgeTop', 'Photo badge 1', 'text', $req],
            ['badgeBottom', 'Photo badge 2', 'text', $req],
        ]],
        ['path' => [], 'fields' => [
            ['stats', 'Stats', 'items', ['noun' => 'stat', 'title' => 'label', 'fields' => [
                ['number', 'Number (counts up)', 'number', $req],
                ['suffix', 'Text after the number', 'text', ['help' => 'For example % or +']],
                ['label', 'Label', 'text', $req],
            ]]],
        ]],
    ]],
    ['id' => 'about', 'label' => 'About', 'groups' => [
        ['path' => ['about'], 'fields' => array_merge($heading, [
            ['cards', 'Cards', 'items', ['noun' => 'card', 'title' => 'title', 'fields' => [
                ['title', 'Title', 'text', $req],
                $paragraphs,
            ]]],
            $tags,
        ])],
    ]],
    ['id' => 'experience', 'label' => 'Experience', 'groups' => [
        ['path' => ['experience'], 'fields' => array_merge($heading, [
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
        ])],
    ]],
    ['id' => 'education', 'label' => 'Education & certifications', 'groups' => [
        ['path' => [], 'fields' => [
            ['education', 'Education', 'items', ['noun' => 'qualification', 'title' => 'title', 'fields' => [
                ['title', 'Qualification', 'text', $req],
                ['details', 'Institute, years and major', 'text', $req],
            ]]],
            ['certifications', 'Certifications & training', 'lines', ['help' => 'One certificate per line.']],
        ]],
    ]],
    ['id' => 'projects', 'label' => 'Projects', 'groups' => [
        ['path' => ['projects'], 'fields' => array_merge($heading, [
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
        ])],
    ]],
    ['id' => 'research', 'label' => 'Research', 'groups' => [
        ['path' => ['research'], 'fields' => array_merge($heading, [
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
        ])],
    ]],
    ['id' => 'skills', 'label' => 'Toolbox', 'groups' => [
        ['path' => ['skills'], 'fields' => array_merge($heading, [
            ['groups', 'Skill groups', 'items', ['noun' => 'group', 'title' => 'title', 'fields' => [
                ['title', 'Group name', 'text', $req],
                $tags,
            ]]],
        ])],
    ]],
];
