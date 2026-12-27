<?php
require dirname(__DIR__) . '/src/bootstrap.php';

require_login();
require_permission('events:manage');

$errors = [];
$emptyEvent = [
    'id' => 0,
    'title' => '',
    'description' => '',
    'event_date' => '',
    'location' => '',
    'published' => 1,
];
$form = $emptyEvent;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();
    $action = clean_text($_POST['action'] ?? '');

    if ($action === 'save') {
        $result = validate_event($_POST);
        $form = $result['values'];
        $form['id'] = (int) ($_POST['id'] ?? 0);
        $errors = $result['errors'];

        if (!$errors) {
            $eventDate = date('Y-m-d H:i:s', strtotime($form['event_date']));
            if ($form['id']) {
                $statement = db()->prepare('UPDATE events SET title = ?, description = ?, event_date = ?, location = ?, published = ? WHERE id = ?');
                $statement->execute([$form['title'], $form['description'], $eventDate, $form['location'], $form['published'], $form['id']]);
            } else {
                $statement = db()->prepare('INSERT INTO events (title, description, event_date, location, published) VALUES (?, ?, ?, ?, ?)');
                $statement->execute([$form['title'], $form['description'], $eventDate, $form['location'], $form['published']]);
            }
            set_flash('Event saved.');
            redirect('/admin/events.php');
        }
    }

    if ($action === 'delete') {
        $id = (int) ($_POST['id'] ?? 0);
        db()->prepare('DELETE FROM events WHERE id = ?')->execute([$id]);
        set_flash('Event deleted.');
        redirect('/admin/events.php');
    }
}

if ($_SERVER['REQUEST_METHOD'] === 'GET' && !empty($_GET['edit'])) {
    $statement = db()->prepare('SELECT * FROM events WHERE id = ?');
    $statement->execute([(int) $_GET['edit']]);
    $event = $statement->fetch();
    if ($event) {
        $form = $event;
        $form['event_date'] = date('Y-m-d\TH:i', strtotime($event['event_date']));
    }
}

$events = db()->query('SELECT * FROM events ORDER BY event_date DESC, id DESC')->fetchAll();

admin_header('Events');
?>
<h1>Events</h1>
<?php if ($errors): ?><ul class="error-list"><?php foreach ($errors as $error): ?><li><?= e($error) ?></li><?php endforeach; ?></ul><?php endif; ?>

<section class="panel">
    <h2><?= $form['id'] ? 'Edit event' : 'Add event' ?></h2>
    <form method="post" action="/admin/events.php">
        <input type="hidden" name="_csrf" value="<?= e(csrf_token()) ?>">
        <input type="hidden" name="action" value="save">
        <input type="hidden" name="id" value="<?= e($form['id']) ?>">
        <label for="title">Title</label>
        <input id="title" type="text" name="title" value="<?= e($form['title']) ?>" maxlength="150" required>
        <label for="event_date">Date and time</label>
        <input id="event_date" type="datetime-local" name="event_date" value="<?= e($form['event_date']) ?>" required>
        <label for="location">Location</label>
        <input id="location" type="text" name="location" value="<?= e($form['location']) ?>" maxlength="255">
        <label for="description">Description</label>
        <textarea id="description" name="description"><?= e($form['description']) ?></textarea>
        <label><input type="checkbox" name="published" value="1" <?= $form['published'] ? 'checked' : '' ?>> Published</label>
        <p><button type="submit">Save event</button></p>
    </form>
</section>

<h2>All events</h2>
<div class="table-wrap">
    <table>
        <thead><tr><th>Title</th><th>Date</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>
        <?php foreach ($events as $event): ?>
            <tr>
                <td><?= e($event['title']) ?></td>
                <td><?= e(format_datetime($event['event_date'])) ?></td>
                <td><?= $event['published'] ? 'Published' : 'Draft' ?></td>
                <td>
                    <a href="/admin/events.php?edit=<?= e($event['id']) ?>">Edit</a>
                    <form class="inline-form" method="post" action="/admin/events.php" data-confirm="Delete this event?">
                        <input type="hidden" name="_csrf" value="<?= e(csrf_token()) ?>">
                        <input type="hidden" name="action" value="delete">
                        <input type="hidden" name="id" value="<?= e($event['id']) ?>">
                        <button type="submit" class="link-button">Delete</button>
                    </form>
                </td>
            </tr>
        <?php endforeach; ?>
        </tbody>
    </table>
</div>
<?php admin_footer(); ?>
