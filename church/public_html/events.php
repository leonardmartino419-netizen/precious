<?php
require __DIR__ . '/src/bootstrap.php';

$page = page_content('events');
$events = db()->query('SELECT * FROM events WHERE published = 1 AND event_date >= NOW() ORDER BY event_date ASC')->fetchAll();

public_header($page['title']);
?>
<h1><?= e($page['title']) ?></h1>
<div class="prose"><?= nl2br(e($page['body'])) ?></div>
<?php if (!$events): ?>
    <p class="muted">No upcoming events have been published.</p>
<?php endif; ?>
<div class="card-grid">
    <?php foreach ($events as $event): ?>
        <article class="card">
            <h2><?= e($event['title']) ?></h2>
            <p><strong><?= e(format_datetime($event['event_date'])) ?></strong></p>
            <?php if ($event['location']): ?><p><?= e($event['location']) ?></p><?php endif; ?>
            <div class="prose"><?= nl2br(e($event['description'])) ?></div>
        </article>
    <?php endforeach; ?>
</div>
<?php public_footer(); ?>
