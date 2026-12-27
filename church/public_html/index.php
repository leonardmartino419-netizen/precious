<?php
require __DIR__ . '/src/bootstrap.php';

$page = page_content('home');
$events = db()->query("SELECT title, event_date, location FROM events WHERE published = 1 AND event_date >= NOW() ORDER BY event_date ASC LIMIT 3")->fetchAll();
$sermons = db()->query("SELECT title, speaker, sermon_date FROM sermons WHERE published = 1 ORDER BY sermon_date DESC, id DESC LIMIT 3")->fetchAll();
$heroImage = setting('hero_image_path');

public_header($page['title']);
?>
<section class="hero">
    <div>
        <p class="eyebrow">Sapele, Nigeria</p>
        <h1><?= e($page['title']) ?></h1>
        <div class="prose"><?= nl2br(e($page['body'])) ?></div>
        <p><a class="button" href="/contact.php">Plan a visit</a></p>
    </div>
    <?php if ($heroImage): ?>
        <img class="hero-image" src="/<?= e(ltrim($heroImage, '/')) ?>" alt="Church worship and community">
    <?php endif; ?>
</section>

<section class="card-grid" aria-label="Service times">
    <?php if (setting('sunday_service')): ?><div class="card"><h2>Sunday</h2><p><?= e(setting('sunday_service')) ?></p></div><?php endif; ?>
    <?php if (setting('midweek_service')): ?><div class="card"><h2>Midweek</h2><p><?= e(setting('midweek_service')) ?></p></div><?php endif; ?>
    <?php if (setting('address')): ?><div class="card"><h2>Location</h2><p><?= e(setting('address')) ?></p></div><?php endif; ?>
</section>

<section>
    <h2>Upcoming events</h2>
    <?php if (!$events): ?><p class="muted">No upcoming events have been published.</p><?php endif; ?>
    <div class="card-grid">
        <?php foreach ($events as $event): ?>
            <article class="card">
                <h3><?= e($event['title']) ?></h3>
                <p><?= e(format_datetime($event['event_date'])) ?></p>
                <?php if ($event['location']): ?><p><?= e($event['location']) ?></p><?php endif; ?>
            </article>
        <?php endforeach; ?>
    </div>
</section>

<section>
    <h2>Recent sermons</h2>
    <?php if (!$sermons): ?><p class="muted">No sermons have been published.</p><?php endif; ?>
    <div class="card-grid">
        <?php foreach ($sermons as $sermon): ?>
            <article class="card">
                <h3><?= e($sermon['title']) ?></h3>
                <p><?= e($sermon['speaker']) ?></p>
                <p class="muted"><?= e(format_date($sermon['sermon_date'])) ?></p>
            </article>
        <?php endforeach; ?>
    </div>
    <p><a href="/sermons.php">View all sermons</a></p>
</section>
<?php public_footer(); ?>
