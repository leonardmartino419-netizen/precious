<?php
require __DIR__ . '/src/bootstrap.php';

$page = page_content('contact');
$values = [
    'type' => 'contact',
    'name' => '',
    'email' => '',
    'phone' => '',
    'message' => '',
];
$errors = [];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();
    $result = validate_submission($_POST);
    $values = $result['values'];
    $errors = $result['errors'];

    if (clean_text($_POST['website'] ?? '') !== '') {
        set_flash('Thank you. Your message has been received.');
        redirect('/contact.php');
    }

    if (!$errors) {
        $statement = db()->prepare('INSERT INTO submissions (type, name, email, phone, message) VALUES (?, ?, ?, ?, ?)');
        $statement->execute([
            $values['type'],
            $values['name'],
            $values['email'],
            $values['phone'],
            $values['message'],
        ]);
        set_flash('Thank you. Your message has been received in the church admin dashboard.');
        redirect('/contact.php');
    }
}

public_header($page['title']);
?>
<h1><?= e($page['title']) ?></h1>
<div class="prose"><?= nl2br(e($page['body'])) ?></div>

<div class="card-grid">
    <?php if (setting('address')): ?><div class="card"><h2>Address</h2><p><?= e(setting('address')) ?></p></div><?php endif; ?>
    <?php if (setting('phone')): ?><div class="card"><h2>Phone</h2><p><?= e(setting('phone')) ?></p></div><?php endif; ?>
    <?php if (setting('email')): ?><div class="card"><h2>Email</h2><p><?= e(setting('email')) ?></p></div><?php endif; ?>
</div>

<?php if ($errors): ?>
    <ul class="error-list">
        <?php foreach ($errors as $error): ?><li><?= e($error) ?></li><?php endforeach; ?>
    </ul>
<?php endif; ?>

<form class="form-card" method="post" action="/contact.php">
    <input type="hidden" name="_csrf" value="<?= e(csrf_token()) ?>">
    <div class="hp-field" aria-hidden="true">
        <label for="website">Website</label>
        <input id="website" type="text" name="website" tabindex="-1" autocomplete="off">
    </div>

    <label for="type">I want to send</label>
    <select id="type" name="type" required>
        <option value="contact" <?= $values['type'] === 'contact' ? 'selected' : '' ?>>A contact message</option>
        <option value="prayer" <?= $values['type'] === 'prayer' ? 'selected' : '' ?>>A prayer request</option>
    </select>

    <label for="name">Name</label>
    <input id="name" type="text" name="name" value="<?= e($values['name']) ?>" maxlength="100" required>

    <label for="email">Email (optional)</label>
    <input id="email" type="email" name="email" value="<?= e($values['email']) ?>" maxlength="190">

    <label for="phone">Phone (optional)</label>
    <input id="phone" type="tel" name="phone" value="<?= e($values['phone']) ?>" maxlength="50">

    <label for="message">Message or prayer request</label>
    <textarea id="message" name="message" required><?= e($values['message']) ?></textarea>

    <p class="muted">Please do not include sensitive financial or identity information in this form.</p>
    <button type="submit">Send securely</button>
</form>
<?php public_footer(); ?>
