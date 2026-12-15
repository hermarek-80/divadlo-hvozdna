# Divadlo Hvozdná – web

Nový web Kroužku divadelních ochotníků ve Hvozdné. Je to statická stránka (HTML + CSS + JS) bez buildu. Navíc má jednoduchou administraci v PHP, ve které se upravují bannery, program a novinky.

## Struktura

- `index.html`: celý web. Každá stránka má vlastní adresu (/program, /historie, /inscenace/osm-zen…).
- `index.php`: na hostingu obsluhuje všechny adresy a doplní do stránky titulek, popis a náhled pro Google a Facebook.
- `sitemap.php`: mapa webu pro vyhledávače (adresa /sitemap.xml), sestaví se sama z inscenací.
- `404.html`: kopie index.html, aby fungovaly adresy i v náhledu na GitHub Pages.
- `data/content.json`: bannery na úvodu, program a novinky. Web si je načítá při každém otevření a administrace je sem ukládá.
- `admin/`: administrace (PHP 7.4+, bez databáze).
- `uploads/`: fotky nahrané v administraci.
- `assets/`: fotky webu, logo a písmo.

Program se řadí sám podle data. Na úvodu se zobrazují tři nejbližší termíny. Po datu konání se termín sám přesune do „Odehráno“. Banner po datu „Zobrazovat do“ sám zmizí.

## Nahrání na hosting (FTP)

1. Nahrajte celý obsah repozitáře do kořene webu.
2. Složkám `data/`, `data/zalohy/`, `uploads/` a `admin/_private/` povolte zápis pro PHP (obvykle práva 755, případně 775).
3. Otevřete `https://www.divadlohvozdna.cz/admin/`. Při první návštěvě se vytvoří soubor `admin/config.php` s instalačním klíčem.
4. Stáhněte si `admin/config.php` přes FTP, opište z něj klíč a v administraci vytvořte účet správce. Další uživatele pak přidáte v záložce Účet.

Při dalších aktualizacích webu přes FTP **nepřepisujte** soubory `data/content.json`, `admin/config.php` ani složky `admin/_private/`, `data/zalohy/` a `uploads/`. Je v nich obsah, účty a fotky z administrace.

## Bezpečnost

- Hesla jsou uložena jen jako hash (`password_hash`). Po 6 chybných pokusech se přihlašování na 15 minut zablokuje.
- Všechny změny jsou chráněné CSRF tokenem. Server obsah při ukládání znovu kontroluje: povolí jen bezpečné odkazy a v novinkách jen základní formátování.
- Nahrávat jde jen obrázky JPG, PNG a WebP do 8 MB. Ve složce `uploads/` je spouštění skriptů zakázané.
- Každé uložení vytvoří zálohu předchozí verze (posledních 60), kterou jde v administraci obnovit.
- Soubory `.htaccess` blokují přístup k účtům a zálohám. Hosting proto musí běžet na Apache, nebo mít stejná pravidla nastavená jinak.
