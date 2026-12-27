<?php
require dirname(__DIR__) . '/src/bootstrap.php';

require_login();
require_permission('media:manage');

$errors = [];
$uploadDirectory = dirname(__DIR__) . '/assets/uploads/';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();
    $action = clean_text($_POST['action'] ?? '');

    if ($action === 'upload') {
        $file = $_FILES['image'] ?? null;
        $altText = clean_text($_POST['alt_text'] ?? '');

        if (!$file || $file['error'] !== UPLOAD_ERR_OK) {
            $errors[] = 'Choose an image to upload.';
        } elseif ($file['size'] > 5 * 1024 * 1024) {
            $errors[] = 'Images must be 5 MB or smaller.';
        } elseif (!is_dir($uploadDirectory) || !is_writable($uploadDirectory)) {
            $errors[] = 'The uploads directory is not writable. Check its permissions in cPanel.';
        } else {
            $finfo = finfo_open(FILEINFO_MIME_TYPE);
            $mime = $finfo ? finfo_file($finfo, $file['tmp_name']) : '';
            if ($finfo) {
                finfo_close($finfo);
            }
            $extensions = [
                'image/jpeg' => 'jpg',
                'image/png' => 'png',
                'image/webp' => 'webp',
                'image/gif' => 'gif',
            ];

            if (!isset($extensions[$mime])) {
                $errors[] = 'Only JPG, PNG, WebP and GIF images are allowed.';
            } else {
                $filename = date('YmdHis') . '-' . bin2hex(random_bytes(8)) . '.' . $extensions[$mime];
                $destination = $uploadDirectory . $filename;
                $filePath = 'assets/uploads/' . $filename;
                $originalName = clean_text($file['name']);
                if ($originalName === '') {
                    $originalName = $filename;
                }
                $originalName = substr($originalName, 0, 255);

                if (!move_uploaded_file($file['tmp_name'], $destination)) {
                    $errors[] = 'The image could not be saved.';
                } else {
                    try {
                        $statement = db()->prepare('INSERT INTO media (file_path, original_name, alt_text, created_by) VALUES (?, ?, ?, ?)');
                        $statement->execute([$filePath, $originalName, $altText, current_user()['id']]);
                        set_flash('Image uploaded.');
                        redirect('/admin/media.php');
                    } catch (Throwable $exception) {
                        unlink($destination);
                        throw $exception;
                    }
                }
            }
        }
    }

    if ($action === 'update_alt') {
        $id = (int) ($_POST['id'] ?? 0);
        $altText = clean_text($_POST['alt_text'] ?? '');
        db()->prepare('UPDATE media SET alt_text = ? WHERE id = ?')->execute([$altText, $id]);
        set_flash('Image description updated.');
        redirect('/admin/media.php');
    }

    if ($action === 'delete') {
        $id = (int) ($_POST['id'] ?? 0);
        $statement = db()->prepare('SELECT * FROM media WHERE id = ?');
        $statement->execute([$id]);
        $media = $statement->fetch();

        if (!$media) {
            http_response_code(404);
            exit('Image not found.');
        }
        if (setting('logo_path') === $media['file_path'] || setting('hero_image_path') === $media['file_path']) {
            set_flash('Remove this image from the logo or hero image settings before deleting it.', 'error');
            redirect('/admin/media.php');
        }

        db()->prepare('DELETE FROM media WHERE id = ?')->execute([$id]);
        $uploadRoot = realpath($uploadDirectory);
        $filePath = realpath(dirname(__DIR__) . '/' . $media['file_path']);
        if ($uploadRoot && $filePath && strpos($filePath, $uploadRoot . DIRECTORY_SEPARATOR) === 0 && is_file($filePath)) {
            unlink($filePath);
        }
        set_flash('Image deleted.');
        redirect('/admin/media.php');
    }
}

$media = db()->query('SELECT * FROM media ORDER BY id DESC')->fetchAll();

admin_header('Media');
?>
<h1>Media library</h1>
<?php if ($errors): ?><ul class="error-list"><?php foreach ($errors as $error): ?><li><?= e($error) ?></li><?php endforeach; ?></ul><?php endif; ?>

<section class="panel">
    <h2>Upload an image</h2>
    <form method="post" action="/admin/media.php" enctype="multipart/form-data">
        <input type="hidden" name="_csrf" value="<?= e(csrf_token()) ?>">
        <input type="hidden" name="action" value="upload">
        <label for="image">JPG, PNG, WebP or GIF (maximum 5 MB)</label>
        <input id="image" type="file" name="image" accept="image/jpeg,image/png,image/webp,image/gif" required>
        <label for="alt_text">Image description</label>
        <input id="alt_text" type="text" name="alt_text" maxlength="255">
        <p><button type="submit">Upload image</button></p>
    </form>
</section>

<?php if (!$media): ?><p class="muted">No images have been uploaded.</p><?php endif; ?>
<div class="media-grid">
    <?php foreach ($media as $item): ?>
        <article class="panel">
            <img src="/<?= e(ltrim($item['file_path'], '/')) ?>" alt="<?= e($item['alt_text']) ?>" loading="lazy">
            <p><strong><?= e($item['original_name']) ?></strong></p>
            <form method="post" action="/admin/media.php">
                <input type="hidden" name="_csrf" value="<?= e(csrf_token()) ?>">
                <input type="hidden" name="action" value="update_alt">
                <input type="hidden" name="id" value="<?= e($item['id']) ?>">
                <label for="alt-<?= e($item['id']) ?>">Description</label>
                <input id="alt-<?= e($item['id']) ?>" type="text" name="alt_text" value="<?= e($item['alt_text']) ?>" maxlength="255">
                <p><button type="submit">Save description</button></p>
            </form>
            <form method="post" action="/admin/media.php" data-confirm="Delete this image permanently?">
                <input type="hidden" name="_csrf" value="<?= e(csrf_token()) ?>">
                <input type="hidden" name="action" value="delete">
                <input type="hidden" name="id" value="<?= e($item['id']) ?>">
                <button type="submit" class="button-danger">Delete image</button>
            </form>
        </article>
    <?php endforeach; ?>
</div>
<?php admin_footer(); ?>
