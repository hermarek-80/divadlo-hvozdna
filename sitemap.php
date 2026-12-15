<?php
// Mapa webu pro vyhledávače (adresa /sitemap.xml)
declare(strict_types=1);
const SITE = 'https://www.divadlohvozdna.cz/';
$c = json_decode((string)@file_get_contents(__DIR__ . '/data/content.json'), true) ?: [];
$urls = ['', 'program', 'repertoar', 'archiv', 'historie', 'pronajem', 'krouzek', 'kontakt', 'vanoce'];
foreach ($c['shows'] ?? [] as $s) if (empty($s['hidden']) && !empty($s['s'])) $urls[] = 'inscenace/' . $s['s'];
header('Content-Type: application/xml; charset=utf-8');
echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n" . '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";
foreach ($urls as $u) echo '<url><loc>' . htmlspecialchars(SITE . $u, ENT_XML1) . '</loc></url>' . "\n";
echo '</urlset>' . "\n";
