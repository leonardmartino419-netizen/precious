<?php

function clean_text($value): string
{
    return is_string($value) ? trim($value) : '';
}

function text_length(string $value): int
{
    return function_exists('mb_strlen') ? mb_strlen($value) : strlen($value);
}

function valid_web_url(string $url): bool
{
    if ($url === '') {
        return true;
    }

    if (!filter_var($url, FILTER_VALIDATE_URL)) {
        return false;
    }

    $scheme = parse_url($url, PHP_URL_SCHEME);
    return in_array($scheme, ['http', 'https'], true);
}

function validate_submission(array $input): array
{
    $values = [
        'type' => clean_text($input['type'] ?? 'contact'),
        'name' => clean_text($input['name'] ?? ''),
        'email' => clean_text($input['email'] ?? ''),
        'phone' => clean_text($input['phone'] ?? ''),
        'message' => clean_text($input['message'] ?? ''),
    ];
    $errors = [];

    if (!in_array($values['type'], ['contact', 'prayer'], true)) {
        $errors[] = 'Choose a valid submission type.';
    }
    if ($values['name'] === '') {
        $errors[] = 'Please enter your name.';
    } elseif (text_length($values['name']) > 100) {
        $errors[] = 'Name must be 100 characters or fewer.';
    }
    if ($values['email'] !== '' && !filter_var($values['email'], FILTER_VALIDATE_EMAIL)) {
        $errors[] = 'Please enter a valid email address.';
    } elseif (text_length($values['email']) > 190) {
        $errors[] = 'Email address is too long.';
    }
    if ($values['phone'] !== '' && !preg_match('/^[0-9+()\-\s]{7,50}$/', $values['phone'])) {
        $errors[] = 'Please enter a valid phone number.';
    }
    if ($values['message'] === '') {
        $errors[] = 'Please enter a message.';
    }

    return ['values' => $values, 'errors' => $errors];
}

function validate_sermon(array $input): array
{
    $values = [
        'title' => clean_text($input['title'] ?? ''),
        'description' => clean_text($input['description'] ?? ''),
        'speaker' => clean_text($input['speaker'] ?? ''),
        'sermon_date' => clean_text($input['sermon_date'] ?? ''),
        'video_url' => clean_text($input['video_url'] ?? ''),
        'audio_url' => clean_text($input['audio_url'] ?? ''),
        'published' => !empty($input['published']) ? 1 : 0,
    ];
    $errors = [];

    if ($values['title'] === '') {
        $errors[] = 'Title is required.';
    } elseif (text_length($values['title']) > 150) {
        $errors[] = 'Title must be 150 characters or fewer.';
    }
    if ($values['sermon_date'] !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $values['sermon_date'])) {
        $errors[] = 'Enter a valid sermon date.';
    }
    if (!valid_web_url($values['video_url'])) {
        $errors[] = 'Video URL must be a valid http or https URL.';
    }
    if (!valid_web_url($values['audio_url'])) {
        $errors[] = 'Audio URL must be a valid http or https URL.';
    }

    return ['values' => $values, 'errors' => $errors];
}

function validate_event(array $input): array
{
    $values = [
        'title' => clean_text($input['title'] ?? ''),
        'description' => clean_text($input['description'] ?? ''),
        'event_date' => clean_text($input['event_date'] ?? ''),
        'location' => clean_text($input['location'] ?? ''),
        'published' => !empty($input['published']) ? 1 : 0,
    ];
    $errors = [];

    if ($values['title'] === '') {
        $errors[] = 'Title is required.';
    } elseif (text_length($values['title']) > 150) {
        $errors[] = 'Title must be 150 characters or fewer.';
    }
    if ($values['event_date'] === '' || strtotime($values['event_date']) === false) {
        $errors[] = 'Enter a valid event date and time.';
    }

    return ['values' => $values, 'errors' => $errors];
}
