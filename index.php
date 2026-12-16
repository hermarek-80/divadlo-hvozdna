<?php
// Divadlo Hvozdná – vrací index.html s titulkem, popisem a náhledem pro konkrétní adresu
// (kvůli Googlu a sdílení na Facebooku, které nespouští JavaScript).
declare(strict_types=1);

const SITE = 'https://www.divadlohvozdna.cz/';
// kompatibilita se staršími verzemi PHP (7.1+) a hostingy bez rozšíření mbstring
if (!function_exists('mb_substr')) {
    function mb_substr($s, $a, $l = null) { preg_match_all('/./us', (string)$s, $m); return implode('', array_slice($m[0], $a, $l)); }
    function mb_strlen($s) { return (int)preg_match_all('/./us', (string)$s); }
    function mb_strtolower($s) { return strtolower((string)$s); }
}
$html = (string)file_get_contents(__DIR__ . '/index.html');
$c = json_decode((string)@file_get_contents(__DIR__ . '/data/content.json'), true) ?: [];

$base = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/') . '/';
$path = rawurldecode((string)parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH));
if (strpos($path, $base) === 0) $path = substr($path, strlen($base));
$path = trim(preg_replace('~^index\.(php|html)$~', '', $path), '/');

$pages = [
    '' => ['', ''],
    'program' => ['Program', 'Program představení Divadla Hvozdná – termíny, vstupné a rezervace vstupenek.'],
    'repertoar' => ['Repertoár', 'Inscenace, které Divadlo Hvozdná právě hraje.'],
    'archiv' => ['Archiv inscenací', 'Inscenace, které Divadlo Hvozdná odehrálo – obsazení, tvůrci, fotky a záznamy.'],
    'historie' => ['Historie', 'Historie Kroužku divadelních ochotníků ve Hvozdné od roku 1909.'],
    'pronajem' => ['Pronájem sálu', 'Pronájem sálu a klubu Divadla Hvozdná pro svatby, plesy, oslavy a firemní akce.'],
    'kontakt' => ['Kontakt', 'Kontakty a fakturační údaje Kroužku divadelních ochotníků ve Hvozdné z.s.'],
    'krouzek' => ['Dětský kroužek', 'Divadelní kroužek pro děti a mládež v Divadle Hvozdná.'],
    'vanoce' => ['Vánoce v divadle', 'Vánoce v Divadle Hvozdná – pohádka, svařák a vánoční atmosféra.'],
    'galerie' => ['Galerie', ''],
    'ochrana-osobnich-udaju' => ['Ochrana osobních údajů', ''],
    'rezervace' => ['Rezervace', ''],
    'odber-potvrzen' => ['Odběr potvrzen', ''],
];

$title = ''; $desc = ''; $img = ''; $found = true; $noindex = ($path === 'rezervace' || $path === 'odber-potvrzen');
if (isset($pages[$path])) {
    [$title, $desc] = $pages[$path];
} elseif (preg_match('~^inscenace/([a-z0-9\-]+)$~', $path, $m)) {
    $found = false;
    foreach ($c['shows'] ?? [] as $s) {
        if (($s['s'] ?? '') === $m[1] && empty($s['hidden'])) {
            $found = true;
            $title = $s['t'] . (!empty($s['sub']) ? ' – ' . $s['sub'] : '');
            $desc = (string)($s['lead'][0] ?? '');
            $img = (string)($s['hero'] ?: ($s['ph'][0] ?? ''));
        }
    }
} elseif (preg_match('~^rezervace/[\w\-]+$~', $path)) {
    $title = 'Rezervace';
    $noindex = true;
} else {
    $found = false;
}
if (!$found) { http_response_code(404); $title = 'Stránka nenalezena'; }

$e = function ($s) { return htmlspecialchars((string)$s, ENT_QUOTES | ENT_HTML5, 'UTF-8'); };
$desc = trim(preg_replace('/\s+/u', ' ', $desc));
if (mb_strlen($desc) > 160) $desc = rtrim(mb_substr($desc, 0, 157)) . '…';
$url = SITE . ($found ? $path : '');

if ($title !== '') {
    $full = $title . ' – Divadlo Hvozdná';
    $html = preg_replace('~<title>.*?</title>~s', '<title>' . $e($full) . '</title>', $html, 1);
    $html = preg_replace('~(<meta property="og:title" content=")[^"]*~', '${1}' . $e($full), $html, 1);
}
if ($desc !== '') {
    $html = preg_replace('~(<meta name="description" content=")[^"]*~', '${1}' . $e($desc), $html, 1);
    $html = preg_replace('~(<meta property="og:description" content=")[^"]*~', '${1}' . $e($desc), $html, 1);
}
if ($img !== '' && preg_match('~^(assets|uploads)/[\w\-./]+$~', $img)) {
    $html = preg_replace('~(<meta property="og:image" content=")[^"]*~', '${1}' . $e(SITE . $img), $html, 1);
    $html = preg_replace('~\s*<meta property="og:image:(width|height)" content="\d+">~', '', $html);
}
$html = preg_replace('~(<link rel="canonical" href=")[^"]*~', '${1}' . $e($url), $html, 1);
$html = preg_replace('~(<meta property="og:url" content=")[^"]*~', '${1}' . $e($url), $html, 1);
// adresa webu (funguje i ve složce, např. při zkoušce v /novy-web/)
$html = preg_replace('~<script id="baseJs">.*?</script>~s', '<base href="' . $e($base) . '">', $html, 1);

if ($noindex || !$found) $html = preg_replace('~<meta charset="utf-8">~', '<meta charset="utf-8">' . "\n" . '<meta name="robots" content="noindex">', $html, 1);
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-cache');
echo $html;
