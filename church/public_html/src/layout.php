<?php

function public_header(string $title): void
{
    $churchName = setting('church_name') ?: 'International Spiritual Healing Church of Christ';
    $logoPath = setting('logo_path') ?: 'assets/images/logo.svg';
    $logoUrl = '/' . ltrim($logoPath, '/');
    $pageTitle = $title ? $title . ' — ' . $churchName : $churchName;
    ?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="description" content="<?= e($churchName) ?> in Sapele, Nigeria.">
    <title><?= e($pageTitle) ?></title>
    <link rel="stylesheet" href="/assets/css/style.css">
    <script src="/assets/js/main.js" defer></script>
</head>
<body>
<header class="site-header">
    <a class="brand" href="/index.php">
        <img src="<?= e($logoUrl) ?>" alt="" class="brand-logo">
        <span><?= e($churchName) ?></span>
    </a>
    <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="site-nav">Menu</button>
    <nav id="site-nav" class="site-nav" aria-label="Main navigation">
        <a href="/index.php">Home</a>
        <a href="/about.php">About</a>
        <a href="/sermons.php">Sermons</a>
        <a href="/events.php">Events</a>
        <a href="/contact.php">Contact</a>
    </nav>
</header>
<main class="site-main">
    <?php $flash = get_flash(); ?>
    <?php if ($flash): ?>
        <div class="flash flash-<?= e($flash['type']) ?>"><?= e($flash['message']) ?></div>
    <?php endif; ?>
    <?php
}

function public_footer(): void
{
    $churchName = setting('church_name') ?: 'International Spiritual Healing Church of Christ';
    $address = setting('address');
    $phone = setting('phone');
    $email = setting('email');
    $whatsapp = preg_replace('/\D+/', '', setting('whatsapp'));
    ?>
</main>
<footer class="site-footer">
    <div>
        <strong><?= e($churchName) ?></strong>
        <?php if ($address): ?><p><?= e($address) ?></p><?php endif; ?>
        <?php if ($phone): ?><p>Phone: <?= e($phone) ?></p><?php endif; ?>
        <?php if ($email): ?><p>Email: <?= e($email) ?></p><?php endif; ?>
    </div>
    <div>
        <?php if (setting('sunday_service')): ?><p><?= e(setting('sunday_service')) ?></p><?php endif; ?>
        <?php if (setting('midweek_service')): ?><p><?= e(setting('midweek_service')) ?></p><?php endif; ?>
        <?php if ($whatsapp): ?><p><a href="https://wa.me/<?= e($whatsapp) ?>">Chat on WhatsApp</a></p><?php endif; ?>
    </div>
</footer>
</body>
</html>
    <?php
}

function admin_header(string $title): void
{
    $user = current_user();
    $links = [];

    if (can_view_submissions()) {
        $links['/admin/index.php'] = 'Submissions';
    }
    if (can('pages:manage') || can('settings:manage')) {
        $links['/admin/content.php'] = 'Content';
    }
    if (can('media:manage')) {
        $links['/admin/media.php'] = 'Media';
    }
    if (can('sermons:manage')) {
        $links['/admin/sermons.php'] = 'Sermons';
    }
    if (can('events:manage')) {
        $links['/admin/events.php'] = 'Events';
    }
    if (can('users:manage')) {
        $links['/admin/users.php'] = 'Users';
    }
    ?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title><?= e($title) ?> — Church Admin</title>
    <link rel="stylesheet" href="/assets/css/style.css">
    <script src="/assets/js/main.js" defer></script>
</head>
<body class="admin-body">
<header class="admin-header">
    <a class="brand" href="<?= e(admin_home_for_role($user['role'])) ?>">Church Admin</a>
    <nav class="admin-nav" aria-label="Admin navigation">
        <?php foreach ($links as $url => $label): ?>
            <a href="<?= e($url) ?>"><?= e($label) ?></a>
        <?php endforeach; ?>
        <a href="/" target="_blank" rel="noopener">View site</a>
    </nav>
    <div class="admin-user">
        <span><?= e($user['name']) ?> · <?= e(role_label($user['role'])) ?></span>
        <form method="post" action="/admin/logout.php">
            <input type="hidden" name="_csrf" value="<?= e(csrf_token()) ?>">
            <button type="submit" class="link-button">Log out</button>
        </form>
    </div>
</header>
<main class="admin-main">
    <?php $flash = get_flash(); ?>
    <?php if ($flash): ?>
        <div class="flash flash-<?= e($flash['type']) ?>"><?= e($flash['message']) ?></div>
    <?php endif; ?>
    <?php
}

function admin_footer(): void
{
    ?>
</main>
</body>
</html>
    <?php
}
