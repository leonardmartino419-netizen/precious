<?php

if (session_status() === PHP_SESSION_NONE) {
    session_name('ishcc_install');
    session_set_cookie_params([
        'httponly' => true,
        'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
        'samesite' => 'Lax',
    ]);
    session_start();
}

require __DIR__ . '/src/helpers.php';
require __DIR__ . '/src/validation.php';

$configPath = __DIR__ . '/src/config.php';
if (is_file($configPath)) {
    ?><!DOCTYPE html>
    <html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Already installed</title><link rel="stylesheet" href="/assets/css/style.css"></head>
    <body><main class="site-main"><div class="panel"><h1>Already installed</h1><p>The application is configured. You can <a href="/admin/login.php">log in to the admin dashboard</a>.</p><p>For security, delete <code>install.php</code> from the server.</p></div></main></body></html>
    <?php
    exit;
}

$errors = [];
$values = [
    'db_host' => 'localhost',
    'db_port' => '3306',
    'db_name' => '',
    'db_user' => '',
    'admin_name' => 'Church Admin',
    'admin_email' => '',
];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();
    foreach ($values as $key => $value) {
        $values[$key] = clean_text($_POST[$key] ?? '');
    }
    $dbPassword = is_string($_POST['db_password'] ?? null) ? $_POST['db_password'] : '';
    $adminPassword = is_string($_POST['admin_password'] ?? null) ? $_POST['admin_password'] : '';

    if ($values['db_host'] === '' || $values['db_name'] === '' || $values['db_user'] === '') {
        $errors[] = 'Database host, name and user are required.';
    }
    if ($values['admin_name'] === '') {
        $errors[] = 'Admin name is required.';
    }
    if (!filter_var($values['admin_email'], FILTER_VALIDATE_EMAIL)) {
        $errors[] = 'Enter a valid admin email.';
    }
    if (strlen($adminPassword) < 12) {
        $errors[] = 'Admin password must be at least 12 characters.';
    }

    if (!$errors) {
        try {
            $dsn = 'mysql:host=' . $values['db_host'] . ';port=' . $values['db_port'] . ';dbname=' . $values['db_name'] . ';charset=utf8mb4';
            $pdo = new PDO($dsn, $values['db_user'], $dbPassword, [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
                PDO::MYSQL_ATTR_MULTI_STATEMENTS => true,
            ]);
            $schema = file_get_contents(__DIR__ . '/src/schema.sql');
            if ($schema === false) {
                throw new RuntimeException('Database schema could not be read.');
            }
            $pdo->exec($schema);

            $statement = $pdo->prepare('INSERT INTO users (name, email, password_hash, role, active) VALUES (?, ?, ?, ?, 1) ON DUPLICATE KEY UPDATE name = VALUES(name), password_hash = VALUES(password_hash), role = VALUES(role), active = 1');
            $statement->execute([$values['admin_name'], $values['admin_email'], password_hash($adminPassword, PASSWORD_DEFAULT), 'church_admin']);

            $config = [
                'db' => [
                    'host' => $values['db_host'],
                    'port' => (int) $values['db_port'],
                    'name' => $values['db_name'],
                    'user' => $values['db_user'],
                    'pass' => $dbPassword,
                ],
                'app' => [
                    'timezone' => 'Africa/Lagos',
                ],
            ];
            $configContents = "<?php\n\nreturn " . var_export($config, true) . ";\n";
            $tempPath = $configPath . '.tmp';
            if (file_put_contents($tempPath, $configContents, LOCK_EX) === false || !rename($tempPath, $configPath)) {
                throw new RuntimeException('The configuration file could not be written. Check directory permissions.');
            }
            chmod($configPath, 0600);

            set_flash('Installation complete. You can now log in with the admin account you created.');
            redirect('/admin/login.php');
        } catch (Throwable $exception) {
            $errors[] = 'Installation failed: ' . $exception->getMessage();
        }
    }
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Install church app</title>
    <link rel="stylesheet" href="/assets/css/style.css">
</head>
<body>
<main class="site-main">
    <div class="form-card">
        <h1>Install church app</h1>
        <p>Create the MySQL tables and first Church Admin account. Delete this installer after installation.</p>
        <?php if ($errors): ?><ul class="error-list"><?php foreach ($errors as $error): ?><li><?= e($error) ?></li><?php endforeach; ?></ul><?php endif; ?>
        <form method="post" action="/install.php">
            <input type="hidden" name="_csrf" value="<?= e(csrf_token()) ?>">
            <h2>Database</h2>
            <label for="db_host">Host</label>
            <input id="db_host" type="text" name="db_host" value="<?= e($values['db_host']) ?>" required>
            <label for="db_port">Port</label>
            <input id="db_port" type="number" name="db_port" value="<?= e($values['db_port']) ?>" required>
            <label for="db_name">Database name</label>
            <input id="db_name" type="text" name="db_name" value="<?= e($values['db_name']) ?>" required>
            <label for="db_user">Database user</label>
            <input id="db_user" type="text" name="db_user" value="<?= e($values['db_user']) ?>" required>
            <label for="db_password">Database password</label>
            <input id="db_password" type="password" name="db_password" autocomplete="off">
            <h2>First Church Admin</h2>
            <label for="admin_name">Name</label>
            <input id="admin_name" type="text" name="admin_name" value="<?= e($values['admin_name']) ?>" required>
            <label for="admin_email">Email</label>
            <input id="admin_email" type="email" name="admin_email" value="<?= e($values['admin_email']) ?>" required>
            <label for="admin_password">Password (minimum 12 characters)</label>
            <input id="admin_password" type="password" name="admin_password" minlength="12" required autocomplete="new-password">
            <p><button type="submit">Install application</button></p>
        </form>
    </div>
</main>
</body>
</html>
