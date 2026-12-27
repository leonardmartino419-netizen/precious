<?php
require __DIR__ . '/src/bootstrap.php';

$page = page_content('about');
$media = db()->query('SELECT file_path, alt_text FROM media ORDER BY id DESC LIMIT 6')->fetchAll();

public_header($page['title']);
?>
<section class="panel">
    <h1><?= e($page['title']) ?></h1>
    <div class="prose"><?= nl2br(e($page['body'])) ?></div>
</section>
<?php if ($media): ?>
    <section>
        <h2>Church gallery</h2>
        <div class="media-grid">
            <?php foreach ($media as $item): ?>
                <img src="/<?= e(ltrim($item['file_path'], '/')) ?>" alt="<?= e($item['alt_text']) ?>" loading="lazy">
            <?php endforeach; ?>
        </div>
    </section>
<?php endif; ?>
<?php public_footer(); ?>
