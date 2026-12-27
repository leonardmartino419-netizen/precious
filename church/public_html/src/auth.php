<?php

function current_user(): ?array
{
    if (empty($_SESSION['user_id'])) {
        return null;
    }

    static $user = null;
    if ($user !== null) {
        return $user;
    }

    $statement = db()->prepare('SELECT id, name, email, role, active FROM users WHERE id = ? AND active = 1');
    $statement->execute([(int) $_SESSION['user_id']]);
    $user = $statement->fetch() ?: null;

    if (!$user) {
        unset($_SESSION['user_id']);
    }

    return $user;
}

function require_login(): array
{
    $user = current_user();
    if (!$user) {
        redirect('/admin/login.php');
    }

    return $user;
}

function can(string $permission): bool
{
    $user = current_user();
    return $user !== null && can_role($user['role'], $permission);
}

function require_permission(string $permission): void
{
    if (!can($permission)) {
        http_response_code(403);
        exit('You do not have permission to access this page.');
    }
}

function can_view_submissions(): bool
{
    return can('submissions:view') || can('submissions:manage') || can('prayer_submissions:manage');
}

function can_manage_submission(string $type): bool
{
    if (can('submissions:manage')) {
        return true;
    }

    return $type === 'prayer' && can('prayer_submissions:manage');
}
