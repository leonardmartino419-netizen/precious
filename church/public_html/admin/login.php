<?php
require dirname(__DIR__) . '/src/bootstrap.php';

if (current_user()) {
    redirect(admin_home_for_role(current_user()['role']));
}

$errors = [];
$email = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();
    $email = clean_text($_POST['email'] ?? '');
    $password = is_string($_POST['password'] ?? null) ? $_POST['password'] : '';

    $statement = db()->prepare('SELECT * FROM users WHERE email = ? AND active = 1');
    $statement->execute([$email]);
    $user = $statement->fetch();

    if ($user && password_verify($password, $user['password_hash'])) {
        session_regenerate_id(true);
        $_SESSION['user_id'] = (int) $user['id'];
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));

        if (password_needs_rehash($user['password_hash'], PASSWORD_DEFAULT)) {
            $update = db()->prepare('UPDATE users SET password_hash = ? WHERE id = ?');
            $update->execute([password_hash($password, PASSWORD_DEFAULT), $user['id']]);
        }

        redirect(admin_home_for_role($user['role']));
    }

    $errors[] = 'Invalid email or password.';
}

$flash = get_flash();
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Admin login</title>
    <link rel="stylesheet" href="/assets/css/style.css">
</head>
<body>
<main class="site-main">
    <div class="form-card">
        <h1>Church admin login</h1>
        <?php if ($flash): ?><div class="flash flash-<?= e($flash['type']) ?>"><?= e($flash['message']) ?></div><?php endif; ?>
        <?php if ($errors): ?><ul class="error-list"><?php foreach ($errors as $error): ?><li><?= e($error) ?></li><?php endforeach; ?></ul><?php endif; ?>
        <form method="post" action="/admin/login.php">
            <input type="hidden" name="_csrf" value="<?= e(csrf_token()) ?>">
            <label for="email">Email</label>
            <input id="email" type="email" name="email" value="<?= e($email) ?>" required autocomplete="username">
            <label for="password">Password</label>
            <input id="password" type="password" name="password" required autocomplete="current-password">
            <p><button type="submit">Log in</button></p>
        </form>
        <p><a href="/">Back to website</a></p>
    </div>
</main>
</body>
</html>
