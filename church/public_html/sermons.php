<?php
require __DIR__ . '/src/bootstrap.php';

$page = page_content('sermons');
$sermons = db()->query('SELECT * FROM sermons WHERE published = 1 ORDER BY sermon_date DESC, id DESC')->fetchAll();

public_header($page['title']);
?>
<h1><?= e($page['title']) ?></h1>
<div class="prose"><?= nl2br(e($page['body'])) ?></div>
<?php if (!$sermons): ?>
    <p class="muted">No sermons have been published yet.</p>
<?php endif; ?>
<div class="card-grid">
    <?php foreach ($sermons as $sermon): ?>
        <article class="card">
            <h2><?= e($sermon['title']) ?></h2>
            <?php if ($sermon['speaker']): ?><p><strong>Speaker:</strong> <?= e($sermon['speaker']) ?></p><?php endif; ?>
            <p class="muted"><?= e(format_date($sermon['sermon_date'])) ?></p>
            <div class="prose"><?= nl2br(e($sermon['description'])) ?></div>
            <?php if ($sermon['video_url']): ?><p><a href="<?= e($sermon['video_url']) ?>" target="_blank" rel="noopener noreferrer">Watch sermon</a></p><?php endif; ?>
            <?php if ($sermon['audio_url']): ?><p><a href="<?= e($sermon['audio_url']) ?>" target="_blank" rel="noopener noreferrer">Listen to sermon</a></p><?php endif; ?>
        </article>
    <?php endforeach; ?>
</div>
<?php public_footer(); ?>
