<?php
// Divadlo Hvozdná – odeslání poptávky pronájmu e-mailem správci
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

const FROM = 'info@divadlohvozdna.cz';           // odesílatel musí být z domény webu (WEDOS)
const DEFAULT_TO = 'vjonasek@seznam.cz';
const DEFAULT_TOUR = 'info@divadlohvozdna.cz';
const LIMIT_FILE = __DIR__ . '/admin/_private/poptavky-limit.json';

function done(bool $ok, string $msg, int $code = 200): void {
    http_response_code($code);
    echo json_encode(['ok' => $ok, 'msg' => $msg], JSON_UNESCAPED_UNICODE);
    exit;
}
function clean($v, int $max): string {
    $v = is_scalar($v) ? (string)$v : '';
    $v = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $v) ?? '';
    $v = trim($v);
    return function_exists('mb_substr') ? mb_substr($v, 0, $max) : substr($v, 0, $max);
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') done(false, 'Neplatný požadavek.', 405);
$in = json_decode((string)file_get_contents('php://input'), true);
if (!is_array($in)) done(false, 'Neplatná data.', 400);

// ochrana proti robotům: skryté pole a minimální doba vyplnění
if (!empty($in['web'])) done(true, 'Děkujeme, poptávku jsme přijali.');
if ((int)($in['t'] ?? 0) < 3000) done(false, 'Formulář byl odeslán příliš rychle, zkuste to prosím znovu.', 400);

$kind = ($in['kind'] ?? '') === 'zajezd' ? 'zajezd' : 'pronajem';
$show = clean($in['show'] ?? '', 120);
$place = clean($in['place'] ?? '', 120);
$when = clean($in['when'] ?? '', 80);
$date = clean($in['date'] ?? '', 10);
$type = clean($in['type'] ?? '', 40);
$guests = clean($in['guests'] ?? '', 20);
$name = clean($in['name'] ?? '', 80);
$contact = clean($in['contact'] ?? '', 120);
$note = clean($in['note'] ?? '', 2000);

if ($kind === 'pronajem' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) done(false, 'Vyplňte prosím datum akce.', 400);
if ($kind === 'zajezd' && ($show === '' || $place === '')) done(false, 'Vyplňte prosím místo představení.', 400);
if ($contact === '') done(false, 'Vyplňte prosím e-mail nebo telefon.', 400);
$isMail = (bool)filter_var($contact, FILTER_VALIDATE_EMAIL);
if (!$isMail && !preg_match('/^[+\d][\d\s\/-]{7,}$/', $contact)) done(false, 'Zadejte prosím platný e-mail nebo telefon.', 400);

// omezení počtu odeslání z jedné adresy (5 za hodinu)
$ip = hash('sha256', $_SERVER['REMOTE_ADDR'] ?? '?');
$now = time();
$lim = is_file(LIMIT_FILE) ? (json_decode((string)file_get_contents(LIMIT_FILE), true) ?: []) : [];
foreach ($lim as $k => $arr) { $lim[$k] = array_values(array_filter((array)$arr, function ($ts) use ($now) { return $ts > $now - 3600; })); if (!$lim[$k]) unset($lim[$k]); }
if (count($lim[$ip] ?? []) >= 5) done(false, 'Odeslali jste už několik poptávek. Zkuste to prosím později, nebo zavolejte.', 429);
$lim[$ip][] = $now;
@file_put_contents(LIMIT_FILE, json_encode($lim), LOCK_EX);

// příjemce lze změnit v administraci (Nastavení)
$c = json_decode((string)@file_get_contents(__DIR__ . '/data/content.json'), true);
$st = $c['settings'] ?? [];
if ($kind === 'zajezd') {
    $to = (!empty($st['tourEmail']) && filter_var($st['tourEmail'], FILTER_VALIDATE_EMAIL)) ? $st['tourEmail'] : DEFAULT_TOUR;
    $body = "Nová objednávka představení z webu divadlohvozdna.cz\n\n"
        . "Představení:  $show\n"
        . "Kdy:          " . ($when !== '' ? $when : '–') . "\n"
        . "Kde:          $place\n"
        . "Jméno:        " . ($name !== '' ? $name : '–') . "\n"
        . "Kontakt:      $contact\n"
        . ($note !== '' ? "\nPoznámka:\n$note\n" : '');
    $subj = "Objednávka představení: $show";
    $fail = 'Objednávku se nepodařilo odeslat. Zavolejte nám prosím na +420 777 225 672.';
    $okMsg = 'Děkujeme, objednávku jsme odeslali. Ozveme se vám co nejdříve.';
} else {
    $to = (!empty($st['rentalEmail']) && filter_var($st['rentalEmail'], FILTER_VALIDATE_EMAIL)) ? $st['rentalEmail'] : DEFAULT_TO;
    [$y, $m, $d] = explode('-', $date);
    $dateCz = (int)$d . '. ' . (int)$m . '. ' . $y;
    $body = "Nová poptávka pronájmu z webu divadlohvozdna.cz\n\n"
        . "Datum akce:   $dateCz\n"
        . "Typ akce:     $type\n"
        . "Počet hostů:  " . ($guests !== '' ? $guests : '–') . "\n"
        . "Jméno:        " . ($name !== '' ? $name : '–') . "\n"
        . "Kontakt:      $contact\n"
        . ($note !== '' ? "\nPoznámka:\n$note\n" : '');
    $subj = "Poptávka pronájmu: $type, $dateCz";
    $fail = 'Poptávku se nepodařilo odeslat. Zavolejte nám prosím na +420 604 296 127.';
    $okMsg = 'Děkujeme, poptávku jsme odeslali. Ozveme se vám co nejdříve.';
}
$body .= "\n—\nOdesláno " . date('j. n. Y H:i') . ($isMail ? "\nNa tento e-mail můžete rovnou odpovědět." : '') . "\n";
$subject = '=?UTF-8?B?' . base64_encode($subj) . '?=';
$headers = "From: =?UTF-8?B?" . base64_encode('Web Divadla Hvozdná') . "?= <" . FROM . ">\r\n"
    . ($isMail ? "Reply-To: $contact\r\n" : '')
    . "MIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: 8bit\r\n";

$ok = @mail($to, $subject, $body, $headers, '-f' . FROM);
if (!$ok) done(false, $fail, 500);
done(true, $okMsg);
