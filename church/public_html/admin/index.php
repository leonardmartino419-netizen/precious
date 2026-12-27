<?php
require dirname(__DIR__) . '/src/bootstrap.php';

require_login();
if (!can_view_submissions()) {
    redirect(admin_home_for_role(current_user()['role']));
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();
    $action = clean_text($_POST['action'] ?? '');
    $id = (int) ($_POST['id'] ?? 0);

    $statement = db()->prepare('SELECT * FROM submissions WHERE id = ?');
    $statement->execute([$id]);
    $submission = $statement->fetch();

    if (!$submission) {
        http_response_code(404);
        exit('Submission not found.');
    }
    if (!can_manage_submission($submission['type'])) {
        http_response_code(403);
        exit('You do not have permission to manage this submission.');
    }

    if ($action === 'mark_read') {
        db()->prepare('UPDATE submissions SET is_read = 1 WHERE id = ?')->execute([$id]);
        set_flash('Submission marked as read.');
    } elseif ($action === 'delete') {
        db()->prepare('DELETE FROM submissions WHERE id = ?')->execute([$id]);
        set_flash('Submission deleted.');
    } else {
        http_response_code(400);
        exit('Invalid action.');
    }

    redirect('/admin/index.php');
}

$canViewAll = can('submissions:view') || can('submissions:manage');
$where = $canViewAll ? '' : "WHERE type = 'prayer'";
$submissions = db()->query('SELECT * FROM submissions ' . $where . ' ORDER BY created_at DESC LIMIT 100')->fetchAll();

admin_header('Submissions');
?>
<h1>Contact and prayer submissions</h1>
<p class="muted">Showing the latest 100 submissions available to your role.</p>
<?php if (!$submissions): ?>
    <div class="panel"><p>No submissions found.</p></div>
<?php endif; ?>
<?php foreach ($submissions as $submission): ?>
    <article class="panel">
        <h2><?= e(ucfirst($submission['type'])) ?> from <?= e($submission['name']) ?></h2>
        <p class="muted">
            <?= e(format_datetime($submission['created_at'])) ?>
            · <?= $submission['is_read'] ? 'Read' : 'Unread' ?>
        </p>
        <?php if ($submission['email']): ?><p>Email: <a href="mailto:<?= e($submission['email']) ?>"><?= e($submission['email']) ?></a></p><?php endif; ?>
        <?php if ($submission['phone']): ?><p>Phone: <?= e($submission['phone']) ?></p><?php endif; ?>
        <div class="prose"><?= nl2br(e($submission['message'])) ?></div>
        <?php if (can_manage_submission($submission['type'])): ?>
            <div class="card-grid">
                <?php if (!$submission['is_read']): ?>
                    <form class="inline-form" method="post" action="/admin/index.php">
                        <input type="hidden" name="_csrf" value="<?= e(csrf_token()) ?>">
                        <input type="hidden" name="id" value="<?= e($submission['id']) ?>">
                        <input type="hidden" name="action" value="mark_read">
                        <button type="submit">Mark as read</button>
                    </form>
                <?php endif; ?>
                <form class="inline-form" method="post" action="/admin/index.php" data-confirm="Delete this submission permanently?">
                    <input type="hidden" name="_csrf" value="<?= e(csrf_token()) ?>">
                    <input type="hidden" name="id" value="<?= e($submission['id']) ?>">
                    <input type="hidden" name="action" value="delete">
                    <button type="submit" class="button-danger">Delete</button>
                </form>
            </div>
        <?php endif; ?>
    </article>
<?php endforeach; ?>
<?php admin_footer(); ?>
