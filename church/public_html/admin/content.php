<?php
require dirname(__DIR__) . '/src/bootstrap.php';

require_login();
if (!can('pages:manage') && !can('settings:manage')) {
    http_response_code(403);
    exit('You do not have permission to manage content.');
}

$errors = [];
$slugs = ['home', 'about', 'sermons', 'events', 'contact'];
$settingKeys = [
    'church_name',
    'address',
    'phone',
    'whatsapp',
    'email',
    'sunday_service',
    'midweek_service',
    'footer_text',
    'logo_path',
    'hero_image_path',
];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();
    $action = clean_text($_POST['action'] ?? '');

    if ($action === 'save_pages') {
        require_permission('pages:manage');
        $pages = isset($_POST['pages']) && is_array($_POST['pages']) ? $_POST['pages'] : [];
        $statement = db()->prepare('UPDATE pages SET title = ?, body = ? WHERE slug = ?');

        foreach ($slugs as $slug) {
            $title = clean_text($pages[$slug]['title'] ?? '');
            $body = clean_text($pages[$slug]['body'] ?? '');
            if ($title === '') {
                $errors[] = 'Page title is required for ' . $slug . '.';
                continue;
            }
            $statement->execute([$title, $body, $slug]);
        }

        if (!$errors) {
            set_flash('Page content updated.');
            redirect('/admin/content.php');
        }
    }

    if ($action === 'save_settings') {
        require_permission('settings:manage');
        $values = [];
        foreach ($settingKeys as $key) {
            $values[$key] = clean_text($_POST[$key] ?? '');
        }

        if ($values['church_name'] === '') {
            $errors[] = 'Church name is required.';
        }
        if ($values['email'] !== '' && !filter_var($values['email'], FILTER_VALIDATE_EMAIL)) {
            $errors[] = 'Enter a valid contact email.';
        }

        $allowedPaths = ['assets/images/logo.svg'];
        foreach (db()->query('SELECT file_path FROM media')->fetchAll(PDO::FETCH_COLUMN) as $path) {
            $allowedPaths[] = $path;
        }
        if (!in_array($values['logo_path'], $allowedPaths, true)) {
            $errors[] = 'Choose a valid logo image.';
        }
        if ($values['hero_image_path'] !== '' && !in_array($values['hero_image_path'], $allowedPaths, true)) {
            $errors[] = 'Choose a valid hero image.';
        }

        if (!$errors) {
            $statement = db()->prepare('INSERT INTO settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)');
            foreach ($values as $key => $value) {
                $statement->execute([$key, $value]);
            }
            set_flash('Site settings updated.');
            redirect('/admin/content.php');
        }
    }
}

$pages = [];
foreach ($slugs as $slug) {
    $pages[$slug] = page_content($slug);
}
$media = db()->query('SELECT file_path, original_name FROM media ORDER BY id DESC')->fetchAll();

admin_header('Content');
?>
<h1>Website content</h1>
<?php if ($errors): ?><ul class="error-list"><?php foreach ($errors as $error): ?><li><?= e($error) ?></li><?php endforeach; ?></ul><?php endif; ?>

<?php if (can('pages:manage')): ?>
    <section class="panel">
        <h2>Page text</h2>
        <form method="post" action="/admin/content.php">
            <input type="hidden" name="_csrf" value="<?= e(csrf_token()) ?>">
            <input type="hidden" name="action" value="save_pages">
            <?php foreach ($pages as $slug => $page): ?>
                <fieldset>
                    <legend><?= e(ucfirst($slug)) ?></legend>
                    <label for="title-<?= e($slug) ?>">Title</label>
                    <input id="title-<?= e($slug) ?>" type="text" name="pages[<?= e($slug) ?>][title]" value="<?= e($page['title']) ?>" maxlength="150" required>
                    <label for="body-<?= e($slug) ?>">Body text</label>
                    <textarea id="body-<?= e($slug) ?>" name="pages[<?= e($slug) ?>][body]"><?= e($page['body']) ?></textarea>
                </fieldset>
            <?php endforeach; ?>
            <p><button type="submit">Save page text</button></p>
        </form>
    </section>
<?php endif; ?>

<?php if (can('settings:manage')): ?>
    <section class="panel">
        <h2>Church details and images</h2>
        <form method="post" action="/admin/content.php">
            <input type="hidden" name="_csrf" value="<?= e(csrf_token()) ?>">
            <input type="hidden" name="action" value="save_settings">
            <?php
            $labels = [
                'church_name' => 'Church name',
                'address' => 'Street address',
                'phone' => 'Phone number',
                'whatsapp' => 'WhatsApp number (include country code)',
                'email' => 'Contact email',
                'sunday_service' => 'Sunday service time',
                'midweek_service' => 'Midweek service time',
                'footer_text' => 'Footer text',
            ];
            foreach ($labels as $key => $label):
            ?>
                <label for="<?= e($key) ?>"><?= e($label) ?></label>
                <input id="<?= e($key) ?>" type="text" name="<?= e($key) ?>" value="<?= e(setting($key)) ?>">
            <?php endforeach; ?>

            <label for="logo_path">Logo image</label>
            <select id="logo_path" name="logo_path">
                <option value="assets/images/logo.svg" <?= setting('logo_path') === 'assets/images/logo.svg' ? 'selected' : '' ?>>Default logo</option>
                <?php foreach ($media as $item): ?>
                    <option value="<?= e($item['file_path']) ?>" <?= setting('logo_path') === $item['file_path'] ? 'selected' : '' ?>><?= e($item['original_name']) ?></option>
                <?php endforeach; ?>
            </select>

            <label for="hero_image_path">Home hero image</label>
            <select id="hero_image_path" name="hero_image_path">
                <option value="">No hero image</option>
                <?php foreach ($media as $item): ?>
                    <option value="<?= e($item['file_path']) ?>" <?= setting('hero_image_path') === $item['file_path'] ? 'selected' : '' ?>><?= e($item['original_name']) ?></option>
                <?php endforeach; ?>
            </select>

            <p><button type="submit">Save church details</button></p>
        </form>
    </section>
<?php endif; ?>
<?php admin_footer(); ?>
