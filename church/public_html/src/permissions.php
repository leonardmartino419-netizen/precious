<?php

function role_options(): array
{
    return [
        'church_admin' => 'Church Admin',
        'pastor' => 'Pastor',
        'prayer_band_leader' => 'Prayer Band Leader',
        'media_director' => 'Media Director',
        'social_media_director' => 'Social Media Director',
    ];
}

function role_permissions(string $role): array
{
    $permissions = [
        'church_admin' => [
            'pages:manage',
            'settings:manage',
            'media:manage',
            'sermons:manage',
            'events:manage',
            'submissions:view',
            'submissions:manage',
            'prayer_submissions:manage',
            'users:manage',
        ],
        'pastor' => [
            'sermons:manage',
            'events:manage',
            'submissions:view',
        ],
        'prayer_band_leader' => [
            'prayer_submissions:manage',
        ],
        'media_director' => [
            'pages:manage',
            'media:manage',
            'sermons:manage',
            'events:manage',
        ],
        'social_media_director' => [
            'pages:manage',
            'events:manage',
        ],
    ];

    return $permissions[$role] ?? [];
}

function can_role(string $role, string $permission): bool
{
    return in_array($permission, role_permissions($role), true);
}

function role_label(string $role): string
{
    $roles = role_options();
    return $roles[$role] ?? $role;
}

function admin_home_for_role(string $role): string
{
    $permissions = role_permissions($role);

    if (in_array('submissions:view', $permissions, true) || in_array('submissions:manage', $permissions, true) || in_array('prayer_submissions:manage', $permissions, true)) {
        return '/admin/index.php';
    }
    if (in_array('pages:manage', $permissions, true) || in_array('settings:manage', $permissions, true)) {
        return '/admin/content.php';
    }
    if (in_array('media:manage', $permissions, true)) {
        return '/admin/media.php';
    }
    if (in_array('sermons:manage', $permissions, true)) {
        return '/admin/sermons.php';
    }
    if (in_array('events:manage', $permissions, true)) {
        return '/admin/events.php';
    }
    if (in_array('users:manage', $permissions, true)) {
        return '/admin/users.php';
    }

    return '/admin/login.php';
}
