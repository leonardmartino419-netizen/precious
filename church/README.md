# International Spiritual Healing Church website

A PHP/MySQL church website and admin CMS for `ishcc.org.ng`. It includes Home, About, Sermons, Events and Contact pages, plus an admin dashboard for page content, media, sermons, events and contact/prayer submissions.

The existing Drift GP game in the repository root is unrelated and unchanged.

## Requirements

- PHP 7.4 or later with PDO MySQL and fileinfo
- MySQL or MariaDB
- cPanel/Apache hosting
- HTTPS for production

## cPanel deployment

1. Create a MySQL database and database user in cPanel.
2. Upload the contents of `church/public_html/` into the domain's `public_html` directory. Install at the domain root because asset and admin URLs are root-relative.
3. Make `assets/uploads/` writable by the web server. Make `src/` writable only while running the installer.
4. Open `https://ishcc.org.ng/install.php` and enter the database and first Church Admin details.
5. Delete `install.php` from the server after installation.
6. Enable AutoSSL in cPanel and test the public contact/prayer form and admin dashboard.

The installer creates `src/config.php` with database credentials. That file is generated on the server and is not included in this repository. Keep it protected and include it in backups.

## Roles

| Role | Permissions |
| --- | --- |
| Church Admin | Full access, including users and church settings |
| Pastor | Manage sermons/events and view submissions read-only |
| Prayer Band Leader | View, mark read and delete prayer submissions |
| Media Director | Manage pages, media, sermons and events |
| Social Media Director | Manage pages and events |

Church Admin can create the separate accounts from **Users** in the dashboard. Passwords must be at least 12 characters.

## Checks

From the repository root:

```sh
php church/tests/run.php
find church/public_html -name '*.php' -print0 | xargs -0 -n1 php -l
node tests/logic.test.js
node tests/smoke.test.js
node 3d/tests/logic.test.js
node 3d/tests/smoke.test.js
```

Contact and prayer submissions are stored in MySQL and received in the admin dashboard, not by email. FormSubmit is not used.
