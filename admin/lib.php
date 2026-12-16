<?php
// Divadlo Hvozdná – administrace obsahu: společné funkce
declare(strict_types=1);

const ROOT = __DIR__ . '/..';
const PRIV = __DIR__ . '/_private';
const CONTENT = ROOT . '/data/content.json';
const BACKUPS = ROOT . '/data/zalohy';
const UPLOADS = ROOT . '/uploads';
const MAX_UPLOAD = 8 * 1024 * 1024;
const KEEP_BACKUPS = 60;
// kompatibilita se staršími verzemi PHP (7.1+) a hostingy bez rozšíření mbstring
if (!function_exists('mb_substr')) {
    function mb_substr($s, $a, $l = null) { preg_match_all('/./us', (string)$s, $m); return implode('', array_slice($m[0], $a, $l)); }
    function mb_strlen($s) { return (int)preg_match_all('/./us', (string)$s); }
    function mb_strtolower($s) { return strtolower((string)$s); }
}

$https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
session_name('dhadmin');
if (PHP_VERSION_ID >= 70300) session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'httponly' => true, 'samesite' => 'Strict', 'secure' => $https]);
else session_set_cookie_params(0, '/; samesite=Strict', '', $https, true);
session_start();
header('X-Frame-Options: DENY');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');

function cfg(): array {
    static $c = null;
    if ($c === null) {
        $f = __DIR__ . '/config.php';
        if (!is_file($f)) {
            // první spuštění: vygeneruje se tajný instalační klíč (najdete ho v tomto souboru přes FTP)
            $key = substr(strtr(base64_encode(random_bytes(18)), '+/', 'kx'), 0, 20);
            file_put_contents($f, "<?php\n// Instalační klíč pro první nastavení administrace.\n// Po vytvoření prvního účtu už se nepoužívá.\nreturn ['setup_key' => '" . $key . "'];\n", LOCK_EX);
        }
        $c = require $f;
    }
    return $c;
}
function read_json(string $f, $def) {
    if (!is_file($f)) return $def;
    $d = json_decode((string)file_get_contents($f), true);
    return $d === null ? $def : $d;
}
function write_json(string $f, $data): void {
    $dir = dirname($f);
    if (!is_dir($dir)) mkdir($dir, 0755, true);
    $tmp = $f . '.tmp' . bin2hex(random_bytes(4));
    $json = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
    if ($json === false || file_put_contents($tmp, $json, LOCK_EX) === false) throw new RuntimeException('Zápis se nezdařil: ' . basename($f));
    rename($tmp, $f);
}
function users(): array { return read_json(PRIV . '/users.json', []); }
function save_users(array $u): void { write_json(PRIV . '/users.json', $u); }
function me(): ?string {
    $u = $_SESSION['user'] ?? null;
    return ($u && isset(users()[$u])) ? $u : null;
}
function csrf(): string {
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(24));
    return $_SESSION['csrf'];
}
function out($data, int $code = 200): void {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
function fail(string $msg, int $code = 400): void { out(['error' => $msg], $code); }

// --- přihlášení: omezení pokusů
function ip(): string { return $_SERVER['REMOTE_ADDR'] ?? '?'; }
function throttle_check(): void {
    $t = read_json(PRIV . '/throttle.json', []);
    $now = time();
    $t = array_filter($t, function ($v) use ($now) { return $v['until'] > $now || $v['first'] > $now - 900; });
    $k = hash('sha256', ip());
    if (($t[$k]['until'] ?? 0) > $now) fail('Příliš mnoho pokusů. Zkuste to znovu za několik minut.', 429);
}
function throttle_hit(bool $ok): void {
    $t = read_json(PRIV . '/throttle.json', []);
    $k = hash('sha256', ip());
    $now = time();
    if ($ok) { unset($t[$k]); }
    else {
        $e = $t[$k] ?? ['n' => 0, 'first' => $now, 'until' => 0];
        if ($e['first'] < $now - 900) $e = ['n' => 0, 'first' => $now, 'until' => 0];
        $e['n']++;
        if ($e['n'] >= 6) $e['until'] = $now + 900;
        $t[$k] = $e;
    }
    write_json(PRIV . '/throttle.json', $t);
}

// --- čištění obsahu
function s($v, int $max = 500): string {
    $v = is_scalar($v) ? (string)$v : '';
    $v = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/u', '', $v) ?? '';
    return mb_substr(trim($v), 0, $max);
}
function url_ok($v): string {
    $v = s($v, 600);
    if ($v === '') return '';
    return preg_match('~^(#[\w\-]*|https?://[^\s"<>]+|(assets|uploads|data)/[\w\-./]+|mailto:[^\s"<>]+|tel:[\d+ ]+)$~iu', $v) ? $v : '';
}
function date_ok($v): string { $v = s($v, 10); return preg_match('/^\d{4}-\d{2}-\d{2}$/', $v) ? $v : ''; }
function perf_ok($v): string { $v = s($v, 180); $d = date_ok(substr($v, 0, 10)); if (!$d) return ''; $n = trim(str_replace('|', '/', (string)substr($v, 11))); return $n === '' ? $d : $d . '|' . $n; }
function pos_ok($v): string { $v = s($v, 40); return preg_match('/^[\w%. \-]{1,40}$/u', $v) ? $v : 'center'; }
function id_ok($v): string { $v = s($v, 40); return preg_match('/^[\w\-]{1,40}$/', $v) ? $v : 'i' . bin2hex(random_bytes(5)); }

function clean_html(string $html): string {
    $html = mb_substr($html, 0, 20000);
    $allowed = ['p', 'br', 'strong', 'b', 'em', 'i', 'u', 'ul', 'ol', 'li', 'a'];
    if (!class_exists('DOMDocument')) {
        $html = strip_tags($html, '<' . implode('><', $allowed) . '>');
        $html = preg_replace('/\s(on\w+|style|class|id)\s*=\s*("[^"]*"|\'[^\']*\'|[^\s>]+)/i', '', $html) ?? '';
        return preg_replace('/href\s*=\s*["\']?\s*javascript:[^"\'>]*["\']?/i', 'href="#"', $html) ?? '';
    }
    $doc = new DOMDocument();
    libxml_use_internal_errors(true);
    $doc->loadHTML('<?xml encoding="utf-8"?><div id="r">' . $html . '</div>', LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD | LIBXML_NONET);
    libxml_clear_errors();
    $root = $doc->getElementById('r');
    if (!$root) return '';
    $walk = function (DOMNode $n) use (&$walk, $allowed, $doc) {
        foreach (iterator_to_array($n->childNodes) as $c) {
            if ($c instanceof DOMElement) {
                $tag = strtolower($c->tagName);
                if (in_array($tag, ['script', 'style', 'iframe', 'object', 'embed', 'form'], true)) { $n->removeChild($c); continue; }
                $walk($c);
                if (!in_array($tag, $allowed, true)) {
                    while ($c->firstChild) $n->insertBefore($c->firstChild, $c);
                    if (in_array($tag, ['div', 'h1', 'h2', 'h3', 'h4'], true)) $n->insertBefore($doc->createElement('br'), $c);
                    $n->removeChild($c);
                    continue;
                }
                $href = $tag === 'a' ? url_ok($c->getAttribute('href')) : '';
                foreach (iterator_to_array($c->attributes) as $a) $c->removeAttribute($a->name);
                if ($tag === 'a') {
                    $c->setAttribute('href', $href ?: '#');
                    if (preg_match('~^https?://~i', $href)) { $c->setAttribute('target', '_blank'); $c->setAttribute('rel', 'noopener'); }
                }
            } elseif (!($c instanceof DOMText)) {
                $n->removeChild($c);
            }
        }
    };
    $walk($root);
    $res = '';
    foreach ($root->childNodes as $c) $res .= $doc->saveHTML($c);
    return trim($res);
}

function clean_content($c): array {
    if (!is_array($c)) fail('Neplatná data.');
    $out = ['banners' => [], 'news' => [], 'program' => [], 'shows' => []];
    foreach (array_slice((array)($c['banners'] ?? []), 0, 30) as $b) {
        if (!is_array($b)) continue;
        $facts = [];
        foreach (array_slice((array)($b['facts'] ?? []), 0, 6) as $f) {
            if (!is_array($f)) continue;
            $f = ['label' => s($f['label'] ?? '', 40), 'value' => s($f['value'] ?? '', 80), 'note' => s($f['note'] ?? '', 80)];
            if ($f['label'] !== '' || $f['value'] !== '') $facts[] = $f;
        }
        $out['banners'][] = [
            'id' => id_ok($b['id'] ?? ''), 'title' => s($b['title'] ?? '', 120), 'subtitle' => s($b['subtitle'] ?? '', 120),
            'tag1' => s($b['tag1'] ?? '', 60), 'tag2' => s($b['tag2'] ?? '', 60), 'text' => s($b['text'] ?? '', 600),
            'facts' => $facts, 'btnLabel' => s($b['btnLabel'] ?? '', 40), 'btnLink' => url_ok($b['btnLink'] ?? ''),
            'img' => url_ok($b['img'] ?? ''), 'pos' => pos_ok($b['pos'] ?? ''), 'mpos' => pos_ok($b['mpos'] ?? '50%'),
            'until' => date_ok($b['until'] ?? ''), 'hidden' => !empty($b['hidden']),
        ];
    }
    foreach (array_slice((array)($c['news'] ?? []), 0, 500) as $n) {
        if (!is_array($n)) continue;
        $out['news'][] = [
            'id' => id_ok($n['id'] ?? ''), 'date' => date_ok($n['date'] ?? '') ?: date('Y-m-d'), 'title' => s($n['title'] ?? '', 160),
            'img' => url_ok($n['img'] ?? ''), 'html' => clean_html((string)($n['html'] ?? '')), 'hidden' => !empty($n['hidden']),
        ];
    }
    foreach (array_slice((array)($c['program'] ?? []), 0, 2000) as $p) {
        if (!is_array($p)) continue;
        $out['program'][] = [
            'id' => id_ok($p['id'] ?? ''), 'date' => date_ok($p['date'] ?? '') ?: date('Y-m-d'), 'time' => s($p['time'] ?? '', 40),
            'title' => s($p['title'] ?? '', 160), 'meta' => s($p['meta'] ?? '', 240), 'poster' => s($p['poster'] ?? '', 60),
            'img' => url_ok($p['img'] ?? ''), 'imgPos' => pos_ok($p['imgPos'] ?? ''), 'kids' => !empty($p['kids']),
            'link' => url_ok($p['link'] ?? ''), 'cta' => s($p['cta'] ?? '', 30), 'ctaLink' => url_ok($p['ctaLink'] ?? ''),
            'hidden' => !empty($p['hidden']),
        ];
    }
    $out['shows'] = [];
    $seen = [];
    $pairs = function ($v, int $n, int $len = 200): array {
        $r = [];
        foreach (array_slice((array)$v, 0, $n) as $x) {
            if (!is_array($x)) continue;
            $a = s($x[0] ?? '', $len); $b = s($x[1] ?? '', $len);
            if ($a !== '' || $b !== '') $r[] = [$a, $b];
        }
        return $r;
    };
    foreach (array_slice((array)($c['shows'] ?? []), 0, 500) as $h) {
        if (!is_array($h)) continue;
        $slug = strtolower(s($h['s'] ?? '', 80));
        if (!preg_match('/^[a-z0-9][a-z0-9\-]{0,79}$/', $slug) || isset($seen[$slug])) continue;
        $seen[$slug] = true;
        $aw = [];
        foreach (array_slice((array)($h['aw'] ?? []), 0, 30) as $x) {
            if (!is_array($x)) continue;
            $x = [s($x[0] ?? '', 160), s($x[1] ?? '', 300), url_ok($x[2] ?? '')];
            if ($x[0] !== '') $aw[] = $x;
        }
        $vid = [];
        foreach (array_slice((array)($h['video'] ?? []), 0, 12) as $x) {
            if (is_array($x) && preg_match('/^(\d{5,12}|yt:[A-Za-z0-9_-]{11})$/', (string)($x[0] ?? ''))) $vid[] = [(string)$x[0], s($x[1] ?? '', 120)];
        }
        $rep = $h['rep'] ?? null;
        $out['shows'][] = [
            's' => $slug, 't' => s($h['t'] ?? '', 160), 'sub' => s($h['sub'] ?? '', 160), 'au' => s($h['au'] ?? '', 200),
            'y' => s($h['y'] ?? '', 10), 'kids' => !empty($h['kids']), 'cur' => !empty($h['cur']), 'hidden' => !empty($h['hidden']),
            'lead' => array_values(array_filter(array_map(function ($x) { return s($x, 4000); }, array_slice((array)($h['lead'] ?? []), 0, 30)), 'strlen')),
            'cast' => $pairs($h['cast'] ?? [], 120), 'crew' => $pairs($h['crew'] ?? [], 120), 'meta' => $pairs($h['meta'] ?? [], 12, 120),
            'aw' => $aw, 'ph' => array_values(array_filter(array_map('url_ok', array_slice((array)($h['ph'] ?? []), 0, 300)))),
            'hero' => url_ok($h['hero'] ?? ''), 'pos' => pos_ok($h['pos'] ?? ''), 'prem' => s($h['prem'] ?? '', 40),
            'rep' => ($rep === null || $rep === '') ? null : max(0, min(9999, (int)$rep)), 'last' => s($h['last'] ?? '', 40), 'video' => $vid,
            'perf' => array_values(array_filter(array_map('perf_ok', array_slice((array)($h['perf'] ?? []), 0, 2000)))),
        ];
    }
    $st = is_array($c['settings'] ?? null) ? $c['settings'] : [];
    $ga = strtoupper(s($st['ga4'] ?? '', 20));
    $px = s($st['metaPixel'] ?? '', 20);
    $out['settings'] = ['ga4' => preg_match('/^G-[A-Z0-9]{4,15}$/', $ga) ? $ga : '', 'metaPixel' => preg_match('/^\d{8,20}$/', $px) ? $px : ''];
    $gt = strtoupper(s($st['gtm'] ?? '', 20));
    $out['settings']['gtm'] = preg_match('/^GTM-[A-Z0-9]{4,12}$/', $gt) ? $gt : '';
    $re = s($st['rentalEmail'] ?? '', 120);
    $out['settings']['rentalEmail'] = filter_var($re, FILTER_VALIDATE_EMAIL) ? $re : '';
    $te = s($st['tourEmail'] ?? '', 120);
    $out['settings']['tourEmail'] = filter_var($te, FILTER_VALIDATE_EMAIL) ? $te : '';
    return $out;
}
function content_version(): string { return is_file(CONTENT) ? md5_file(CONTENT) : ''; }
