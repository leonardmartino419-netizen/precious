<?php
require dirname(__DIR__) . '/src/bootstrap.php';

require_login();
require_permission('sermons:manage');

$errors = [];
$emptySermon = [
    'id' => 0,
    'title' => '',
    'description' => '',
    'speaker' => '',
    'sermon_date' => '',
    'video_url' => '',
    'audio_url' => '',
    'published' => 1,
];
$form = $emptySermon;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();
    $action = clean_text($_POST['action'] ?? '');

    if ($action === 'save') {
        $result = validate_sermon($_POST);
        $form = $result['values'];
        $form['id'] = (int) ($_POST['id'] ?? 0);
        $errors = $result['errors'];

        if (!$errors) {
            $values = $form;
            $values['sermon_date'] = $values['sermon_date'] !== '' ? $values['sermon_date'] : null;
            if ($values['id']) {
                $statement = db()->prepare('UPDATE sermons SET title = ?, description = ?, speaker = ?, sermon_date = ?, video_url = ?, audio_url = ?, published = ? WHERE id = ?');
                $statement->execute([$values['title'], $values['description'], $values['speaker'], $values['sermon_date'], $values['video_url'], $values['audio_url'], $values['published'], $values['id']]);
            } else {
                $statement = db()->prepare('INSERT INTO sermons (title, description, speaker, sermon_date, video_url, audio_url, published) VALUES (?, ?, ?, ?, ?, ?, ?)');
                $statement->execute([$values['title'], $values['description'], $values['speaker'], $values['sermon_date'], $values['video_url'], $values['audio_url'], $values['published']]);
            }
            set_flash('Sermon saved.');
            redirect('/admin/sermons.php');
        }
    }

    if ($action === 'delete') {
        $id = (int) ($_POST['id'] ?? 0);
        db()->prepare('DELETE FROM sermons WHERE id = ?')->execute([$id]);
        set_flash('Sermon deleted.');
        redirect('/admin/sermons.php');
    }
}

if ($_SERVER['REQUEST_METHOD'] === 'GET' && !empty($_GET['edit'])) {
    $statement = db()->prepare('SELECT * FROM sermons WHERE id = ?');
    $statement->execute([(int) $_GET['edit']]);
    $sermon = $statement->fetch();
    if ($sermon) {
        $form = $sermon;
    }
}

$sermons = db()->query('SELECT * FROM sermons ORDER BY sermon_date DESC, id DESC')->fetchAll();

admin_header('Sermons');
?>
<h1>Sermons</h1>
<?php if ($errors): ?><ul class="error-list"><?php foreach ($errors as $error): ?><li><?= e($error) ?></li><?php endforeach; ?></ul><?php endif; ?>

<section class="panel">
    <h2><?= $form['id'] ? 'Edit sermon' : 'Add sermon' ?></h2>
    <form method="post" action="/admin/sermons.php">
        <input type="hidden" name="_csrf" value="<?= e(csrf_token()) ?>">
        <input type="hidden" name="action" value="save">
        <input type="hidden" name="id" value="<?= e($form['id']) ?>">
        <label for="title">Title</label>
        <input id="title" type="text" name="title" value="<?= e($form['title']) ?>" maxlength="150" required>
        <label for="speaker">Speaker</label>
        <input id="speaker" type="text" name="speaker" value="<?= e($form['speaker']) ?>" maxlength="150">
        <label for="sermon_date">Sermon date</label>
        <input id="sermon_date" type="date" name="sermon_date" value="<?= e($form['sermon_date']) ?>">
        <label for="description">Description</label>
        <textarea id="description" name="description"><?= e($form['description']) ?></textarea>
        <label for="video_url">Video URL (optional)</label>
        <input id="video_url" type="url" name="video_url" value="<?= e($form['video_url']) ?>">
        <label for="audio_url">Audio URL (optional)</label>
        <input id="audio_url" type="url" name="audio_url" value="<?= e($form['audio_url']) ?>">
        <label><input type="checkbox" name="published" value="1" <?= $form['published'] ? 'checked' : '' ?>> Published</label>
        <p><button type="submit">Save sermon</button></p>
    </form>
</section>

<h2>All sermons</h2>
<div class="table-wrap">
    <table>
        <thead><tr><th>Title</th><th>Date</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>
        <?php foreach ($sermons as $sermon): ?>
            <tr>
                <td><?= e($sermon['title']) ?></td>
                <td><?= e(format_date($sermon['sermon_date'])) ?></td>
                <td><?= $sermon['published'] ? 'Published' : 'Draft' ?></td>
                <td>
                    <a href="/admin/sermons.php?edit=<?= e($sermon['id']) ?>">Edit</a>
                    <form class="inline-form" method="post" action="/admin/sermons.php" data-confirm="Delete this sermon?">
                        <input type="hidden" name="_csrf" value="<?= e(csrf_token()) ?>">
                        <input type="hidden" name="action" value="delete">
                        <input type="hidden" name="id" value="<?= e($sermon['id']) ?>">
                        <button type="submit" class="link-button">Delete</button>
                    </form>
                </td>
            </tr>
        <?php endforeach; ?>
        </tbody>
    </table>
</div>
<?php admin_footer(); ?>
