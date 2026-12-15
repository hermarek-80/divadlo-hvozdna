<?php
declare(strict_types=1);
require __DIR__ . '/lib.php';

$act = $_GET['a'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];
$body = [];
if ($method === 'POST' && strpos((string)($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json') === 0) {
    $body = json_decode((string)file_get_contents('php://input'), true) ?: [];
}

// --- bez přihlášení: první nastavení a přihlášení
if ($act === 'setup' && $method === 'POST') {
    if (users()) fail('Administrace už je nastavená.', 403);
    throttle_check();
    $key = (string)($body['key'] ?? '');
    if (!hash_equals((string)cfg()['setup_key'], $key)) { throttle_hit(false); fail('Nesprávný instalační klíč.', 403); }
    $u = mb_strtolower(s($body['user'] ?? '', 40));
    $p = (string)($body['pass'] ?? '');
    if (!preg_match('/^[\p{L}\d._\-]{2,40}$/u', $u)) fail('Uživatelské jméno: 2–40 znaků, bez mezer.');
    if (mb_strlen($p) < 10) fail('Heslo musí mít alespoň 10 znaků.');
    save_users([$u => ['name' => s($body['name'] ?? $u, 80), 'hash' => password_hash($p, PASSWORD_DEFAULT), 'admin' => true, 'created' => date('c')]]);
    session_regenerate_id(true);
    $_SESSION['user'] = $u;
    out(['ok' => true]);
}
if ($act === 'login' && $method === 'POST') {
    throttle_check();
    $u = mb_strtolower(s($body['user'] ?? '', 40));
    $all = users();
    $ok = isset($all[$u]) && password_verify((string)($body['pass'] ?? ''), $all[$u]['hash']);
    throttle_hit($ok);
    if (!$ok) { usleep(400000); fail('Nesprávné jméno nebo heslo.', 403); }
    if (password_needs_rehash($all[$u]['hash'], PASSWORD_DEFAULT)) { $all[$u]['hash'] = password_hash((string)$body['pass'], PASSWORD_DEFAULT); save_users($all); }
    session_regenerate_id(true);
    $_SESSION['user'] = $u;
    out(['ok' => true]);
}
if ($act === 'state') {
    if (!users()) cfg(); // vytvoří config.php s instalačním klíčem
    $u = me();
    out(['setup' => !users(), 'user' => $u, 'name' => $u ? users()[$u]['name'] : null, 'admin' => $u ? !empty(users()[$u]['admin']) : false, 'csrf' => csrf()]);
}

// --- vše ostatní jen po přihlášení
$user = me();
if (!$user) fail('Nejste přihlášeni.', 401);
if ($method === 'POST' && !hash_equals(csrf(), (string)($_SERVER['HTTP_X_CSRF'] ?? ''))) fail('Platnost stránky vypršela, obnovte ji prosím.', 403);
$isAdmin = !empty(users()[$user]['admin']);

switch ($act) {
    case 'logout':
        $_SESSION = [];
        session_destroy();
        out(['ok' => true]);

    case 'load':
        out(['content' => read_json(CONTENT, ['banners' => [], 'news' => [], 'program' => []]), 'version' => content_version()]);

    case 'save':
        if ($method !== 'POST') fail('Metoda není povolena.', 405);
        $fp = fopen(ROOT . '/data/.lock', 'c');
        flock($fp, LOCK_EX);
        if (($body['version'] ?? '') !== content_version()) fail('Mezitím obsah uložil někdo jiný. Načtěte stránku znovu, ať nepřepíšete jeho změny.', 409);
        $clean = clean_content($body['content'] ?? null);
        if (is_file(CONTENT)) {
            if (!is_dir(BACKUPS)) mkdir(BACKUPS, 0755, true);
            copy(CONTENT, BACKUPS . '/content-' . date('Y-m-d_H-i-s') . '-' . preg_replace('/[^\w\-]/u', '', $user) . '.json');
            $old = glob(BACKUPS . '/content-*.json') ?: [];
            sort($old);
            foreach (array_slice($old, 0, max(0, count($old) - KEEP_BACKUPS)) as $f) unlink($f);
        }
        write_json(CONTENT, $clean);
        flock($fp, LOCK_UN);
        out(['ok' => true, 'version' => content_version(), 'content' => $clean]);

    case 'upload':
        if ($method !== 'POST' || empty($_FILES['file'])) fail('Chybí soubor.');
        $f = $_FILES['file'];
        if ($f['error'] !== UPLOAD_ERR_OK) fail('Nahrání se nezdařilo (kód ' . $f['error'] . ').');
        if ($f['size'] > MAX_UPLOAD) fail('Soubor je příliš velký (max. 8 MB).');
        $info = @getimagesize($f['tmp_name']);
        $types = [IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', IMAGETYPE_WEBP => 'webp'];
        if (!$info || !isset($types[$info[2]])) fail('Povolené jsou jen obrázky JPG, PNG nebo WebP.');
        $dir = UPLOADS . '/' . date('Y/m');
        if (!is_dir($dir)) mkdir($dir, 0755, true);
        $base = preg_replace('/[^a-z0-9\-]+/', '-', strtolower(iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', pathinfo((string)$f['name'], PATHINFO_FILENAME)) ?: 'foto'));
        $name = trim(substr($base, 0, 40), '-') . '-' . bin2hex(random_bytes(3)) . '.' . $types[$info[2]];
        if (!move_uploaded_file($f['tmp_name'], $dir . '/' . $name)) fail('Soubor se nepodařilo uložit.');
        @chmod($dir . '/' . $name, 0644);
        out(['ok' => true, 'url' => 'uploads/' . date('Y/m') . '/' . $name, 'w' => $info[0], 'h' => $info[1]]);

    case 'backups':
        $list = glob(BACKUPS . '/content-*.json') ?: [];
        rsort($list);
        out(['backups' => array_map(function ($f) { return ['file' => basename($f), 'size' => filesize($f)]; }, array_slice($list, 0, KEEP_BACKUPS))]);

    case 'backup':
        $file = basename((string)($_GET['f'] ?? ''));
        if (!preg_match('/^content-[\w\-]+\.json$/u', $file) || !is_file(BACKUPS . '/' . $file)) fail('Záloha nenalezena.', 404);
        out(['content' => read_json(BACKUPS . '/' . $file, null)]);

    case 'password':
        if ($method !== 'POST') fail('Metoda není povolena.', 405);
        $all = users();
        if (!password_verify((string)($body['old'] ?? ''), $all[$user]['hash'])) fail('Současné heslo nesouhlasí.', 403);
        if (mb_strlen((string)($body['new'] ?? '')) < 10) fail('Nové heslo musí mít alespoň 10 znaků.');
        $all[$user]['hash'] = password_hash((string)$body['new'], PASSWORD_DEFAULT);
        save_users($all);
        out(['ok' => true]);

    case 'users':
        if (!$isAdmin) fail('Jen pro správce.', 403);
        $all = users();
        if ($method === 'POST') {
            $op = $body['op'] ?? '';
            $u = mb_strtolower(s($body['user'] ?? '', 40));
            if ($op === 'add') {
                if (!preg_match('/^[\p{L}\d._\-]{2,40}$/u', $u)) fail('Uživatelské jméno: 2–40 znaků, bez mezer.');
                if (isset($all[$u])) fail('Takový uživatel už existuje.');
                if (mb_strlen((string)($body['pass'] ?? '')) < 10) fail('Heslo musí mít alespoň 10 znaků.');
                $all[$u] = ['name' => s($body['name'] ?? $u, 80), 'hash' => password_hash((string)$body['pass'], PASSWORD_DEFAULT), 'admin' => !empty($body['admin']), 'created' => date('c')];
            } elseif ($op === 'delete') {
                if ($u === $user) fail('Sami sebe smazat nemůžete.');
                unset($all[$u]);
            } elseif ($op === 'reset') {
                if (!isset($all[$u])) fail('Uživatel neexistuje.');
                if (mb_strlen((string)($body['pass'] ?? '')) < 10) fail('Heslo musí mít alespoň 10 znaků.');
                $all[$u]['hash'] = password_hash((string)$body['pass'], PASSWORD_DEFAULT);
            } else fail('Neznámá operace.');
            save_users($all);
        }
        out(['users' => array_map(function ($k, $v) { return ['user' => $k, 'name' => $v['name'], 'admin' => !empty($v['admin'])]; }, array_keys($all), $all)]);

    default:
        fail('Neznámá akce.', 404);
}
