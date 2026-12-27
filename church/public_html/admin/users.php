<?php
require dirname(__DIR__) . '/src/bootstrap.php';

require_login();
require_permission('users:manage');

$errors = [];
$roles = role_options();
$current = current_user();
$emptyUser = [
    'id' => 0,
    'name' => '',
    'email' => '',
    'role' => 'pastor',
    'active' => 1,
];
$form = $emptyUser;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();
    $action = clean_text($_POST['action'] ?? '');

    if ($action === 'save') {
        $form = [
            'id' => (int) ($_POST['id'] ?? 0),
            'name' => clean_text($_POST['name'] ?? ''),
            'email' => clean_text($_POST['email'] ?? ''),
            'role' => clean_text($_POST['role'] ?? ''),
            'active' => !empty($_POST['active']) ? 1 : 0,
        ];
        $password = is_string($_POST['password'] ?? null) ? $_POST['password'] : '';

        if ($form['name'] === '') {
            $errors[] = 'Name is required.';
        }
        if (!filter_var($form['email'], FILTER_VALIDATE_EMAIL)) {
            $errors[] = 'Enter a valid email address.';
        }
        if (!isset($roles[$form['role']])) {
            $errors[] = 'Choose a valid role.';
        }
        if (!$form['id'] && strlen($password) < 12) {
            $errors[] = 'Password must be at least 12 characters.';
        }
        if ($form['id'] && $password !== '' && strlen($password) < 12) {
            $errors[] = 'A new password must be at least 12 characters.';
        }

        $statement = db()->prepare('SELECT id FROM users WHERE email = ? AND id != ?');
        $statement->execute([$form['email'], $form['id']]);
        if ($statement->fetch()) {
            $errors[] = 'That email address is already in use.';
        }

        if ($form['id'] === (int) $current['id'] && ($form['role'] !== $current['role'] || !$form['active'])) {
            $errors[] = 'You cannot remove your own full admin access.';
        }

        if ($form['id']) {
            $statement = db()->prepare('SELECT role, active FROM users WHERE id = ?');
            $statement->execute([$form['id']]);
            $target = $statement->fetch();
            if ($target && $target['role'] === 'church_admin' && $target['active'] && ($form['role'] !== 'church_admin' || !$form['active'])) {
                $count = db()->query("SELECT COUNT(*) FROM users WHERE role = 'church_admin' AND active = 1 AND id != " . (int) $form['id'])->fetchColumn();
                if ((int) $count === 0) {
                    $errors[] = 'At least one active Church Admin is required.';
                }
            }
        }

        if (!$errors) {
            if ($form['id']) {
                if ($password !== '') {
                    $statement = db()->prepare('UPDATE users SET name = ?, email = ?, role = ?, active = ?, password_hash = ? WHERE id = ?');
                    $statement->execute([$form['name'], $form['email'], $form['role'], $form['active'], password_hash($password, PASSWORD_DEFAULT), $form['id']]);
                } else {
                    $statement = db()->prepare('UPDATE users SET name = ?, email = ?, role = ?, active = ? WHERE id = ?');
                    $statement->execute([$form['name'], $form['email'], $form['role'], $form['active'], $form['id']]);
                }
            } else {
                $statement = db()->prepare('INSERT INTO users (name, email, password_hash, role, active) VALUES (?, ?, ?, ?, ?)');
                $statement->execute([$form['name'], $form['email'], password_hash($password, PASSWORD_DEFAULT), $form['role'], $form['active']]);
            }
            set_flash('User saved.');
            redirect('/admin/users.php');
        }
    }
}

if ($_SERVER['REQUEST_METHOD'] === 'GET' && !empty($_GET['edit'])) {
    $statement = db()->prepare('SELECT id, name, email, role, active FROM users WHERE id = ?');
    $statement->execute([(int) $_GET['edit']]);
    $user = $statement->fetch();
    if ($user) {
        $form = $user;
    }
}

$users = db()->query('SELECT id, name, email, role, active, created_at FROM users ORDER BY id')->fetchAll();

admin_header('Users');
?>
<h1>Admin users</h1>
<?php if ($errors): ?><ul class="error-list"><?php foreach ($errors as $error): ?><li><?= e($error) ?></li><?php endforeach; ?></ul><?php endif; ?>

<section class="panel">
    <h2><?= $form['id'] ? 'Edit user' : 'Create user' ?></h2>
    <form method="post" action="/admin/users.php">
        <input type="hidden" name="_csrf" value="<?= e(csrf_token()) ?>">
        <input type="hidden" name="action" value="save">
        <input type="hidden" name="id" value="<?= e($form['id']) ?>">
        <label for="name">Name</label>
        <input id="name" type="text" name="name" value="<?= e($form['name']) ?>" maxlength="100" required>
        <label for="email">Email</label>
        <input id="email" type="email" name="email" value="<?= e($form['email']) ?>" maxlength="190" required>
        <label for="role">Role</label>
        <select id="role" name="role">
            <?php foreach ($roles as $value => $label): ?>
                <option value="<?= e($value) ?>" <?= $form['role'] === $value ? 'selected' : '' ?>><?= e($label) ?></option>
            <?php endforeach; ?>
        </select>
        <label for="password"><?= $form['id'] ? 'New password (leave blank to keep current)' : 'Password' ?></label>
        <input id="password" type="password" name="password" <?= $form['id'] ? '' : 'required' ?> minlength="12" autocomplete="new-password">
        <label><input type="checkbox" name="active" value="1" <?= $form['active'] ? 'checked' : '' ?>> Active</label>
        <p><button type="submit">Save user</button></p>
    </form>
</section>

<h2>Existing users</h2>
<div class="table-wrap">
    <table>
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>
        <?php foreach ($users as $user): ?>
            <tr>
                <td><?= e($user['name']) ?></td>
                <td><?= e($user['email']) ?></td>
                <td><?= e(role_label($user['role'])) ?></td>
                <td><?= $user['active'] ? 'Active' : 'Disabled' ?></td>
                <td><a href="/admin/users.php?edit=<?= e($user['id']) ?>">Edit</a></td>
            </tr>
        <?php endforeach; ?>
        </tbody>
    </table>
</div>
<?php admin_footer(); ?>
