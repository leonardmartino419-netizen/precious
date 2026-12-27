<?php

require dirname(__DIR__) . '/public_html/src/permissions.php';
require dirname(__DIR__) . '/public_html/src/validation.php';

$checks = 0;

function check($condition, string $message): void
{
    global $checks;
    $checks++;
    if (!$condition) {
        fwrite(STDERR, "Failed: $message\n");
        exit(1);
    }
}

check(can_role('church_admin', 'users:manage'), 'Church Admin should manage users');
check(can_role('church_admin', 'settings:manage'), 'Church Admin should manage settings');
check(can_role('church_admin', 'submissions:manage'), 'Church Admin should manage submissions');
check(can_role('pastor', 'submissions:view'), 'Pastor should view submissions');
check(!can_role('pastor', 'submissions:manage'), 'Pastor should not manage submissions');
check(!can_role('pastor', 'users:manage'), 'Pastor should not manage users');
check(can_role('prayer_band_leader', 'prayer_submissions:manage'), 'Prayer Band Leader should manage prayer submissions');
check(!can_role('prayer_band_leader', 'submissions:view'), 'Prayer Band Leader should not view all submissions');
check(can_role('media_director', 'media:manage'), 'Media Director should manage media');
check(!can_role('media_director', 'settings:manage'), 'Media Director should not manage church settings');
check(can_role('social_media_director', 'pages:manage'), 'Social Media Director should manage pages');
check(!can_role('social_media_director', 'media:manage'), 'Social Media Director should not manage media');
check(role_label('prayer_band_leader') === 'Prayer Band Leader', 'Role label should be readable');
check(admin_home_for_role('church_admin') === '/admin/index.php', 'Church Admin should land on submissions');
check(admin_home_for_role('pastor') === '/admin/index.php', 'Pastor should land on submissions');
check(admin_home_for_role('prayer_band_leader') === '/admin/index.php', 'Prayer Band Leader should land on submissions');
check(admin_home_for_role('media_director') === '/admin/content.php', 'Media Director should land on permitted content');
check(admin_home_for_role('social_media_director') === '/admin/content.php', 'Social Media Director should land on permitted content');

$validSubmission = validate_submission([
    'type' => 'prayer',
    'name' => 'Mary',
    'email' => 'mary@example.com',
    'phone' => '+234 800 000 0000',
    'message' => 'Please pray for my family.',
]);
check($validSubmission['errors'] === [], 'Valid prayer submission should pass');

$invalidSubmission = validate_submission([
    'type' => 'other',
    'name' => '',
    'email' => 'not-an-email',
    'phone' => 'abc',
    'message' => '',
]);
check(count($invalidSubmission['errors']) === 5, 'Invalid submission should return five errors');

check(valid_web_url('https://example.com/video'), 'HTTPS URL should be valid');
check(!valid_web_url('javascript:alert(1)'), 'JavaScript URL should be rejected');
check(valid_web_url(''), 'Empty optional URL should be valid');

$validSermon = validate_sermon([
    'title' => 'Faith',
    'description' => 'A message about faith.',
    'speaker' => 'Pastor',
    'sermon_date' => '2026-12-27',
    'video_url' => 'https://example.com/video',
    'audio_url' => '',
    'published' => '1',
]);
check($validSermon['errors'] === [], 'Valid sermon should pass');
check($validSermon['values']['published'] === 1, 'Published checkbox should be normalized');

$invalidSermon = validate_sermon([
    'title' => '',
    'sermon_date' => 'yesterday',
    'video_url' => 'javascript:alert(1)',
]);
check(count($invalidSermon['errors']) === 3, 'Invalid sermon should return three errors');

$validEvent = validate_event([
    'title' => 'Prayer vigil',
    'event_date' => '2026-12-31T18:00',
    'location' => 'Church auditorium',
    'published' => '1',
]);
check($validEvent['errors'] === [], 'Valid event should pass');

$invalidEvent = validate_event(['title' => '', 'event_date' => '']);
check(count($invalidEvent['errors']) === 2, 'Invalid event should return two errors');

echo "All $checks church app checks passed.\n";
