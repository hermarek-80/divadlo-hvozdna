/* Divadlo Hvozdná – administrace obsahu (bannery, program, novinky) */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LINKS = [["#program","Program"],["#repertoar","Repertoár"],["#vanoce","Vánoce v divadle"],["#sekal","Je třeba zabít Sekala (detail)"],["#pirati","Piráti a Lumie (detail)"],["#krouzek","Dětský kroužek"],["#pronajem","Pronájem sálu"],["#kontakt","Kontakt"],["#historie","Historie"],["#h-osm-zen","Osm žen (detail)"],["#h-sedmimilove-boty-aneb-hleda-se-zenich","Sedmimílové boty, aneb hledá se ženich … (detail)"],["#h-stovik-pecene-brambory","Šťovík, pečené brambory (detail)"],["#h-balada-pro-banditu","Balada pro banditu (archiv)"],["#h-cervena-karkulka","Červená Karkulka (archiv)"],["#h-divadlo-bude","Divadlo bude! (archiv)"],["#h-dum-u-dvou-vrazd","Dům u dvou vražd (archiv)"],["#h-ferda-mravenec","Ferda Mravenec (archiv)"],["#h-galashow","Galashow (archiv)"],["#h-gazdina-roba","Gazdina roba (archiv)"],["#h-jak-rozesmat-princeznu","Jak rozesmát princeznu (archiv)"],["#h-kdyz-se-zhasne","Když se zhasne (archiv)"],["#h-kod-nula","Kód nula (archiv)"],["#h-marysa","Maryša (archiv)"],["#h-milacku-uz-me-ne-ser-a-napis-komedii","Miláčku, už mě nes.r a napiš komedii! (archiv)"],["#h-misantrop","Misantrop (archiv)"],["#h-motyli","Motýli (archiv)"],["#h-mrazik","Mrazík (archiv)"],["#h-o-princi-jakubovi","O princi Jakubovi (archiv)"],["#h-o-spanile-barunce","O spanilé Barunce (archiv)"],["#h-palackeho-trida-c-27","Palackého třída č. 27 (archiv)"],["#h-poprask-na-lagune","Poprask na laguně (archiv)"],["#h-recital-ss","Recitál S+Š (archiv)"],["#h-rumcajs","Rumcajs (archiv)"],["#h-sedmimilove-boty","Sedmimílové boty (archiv)"],["#h-smouli-pohadka","Šmoulí pohádka (archiv)"],["#h-snehurka-a-sedm-trpasliku","Sněhurka a sedm trpaslíků (archiv)"],["#h-starci-na-chmelu","Starci na chmelu (archiv)"],["#h-tanecek-pres-dve-pekla","Taneček přes dvě pekla (archiv)"],["#h-the-best-of","The Best Of ... (archiv)"],["#h-v-hodine-rysa","V hodině rysa (archiv)"],["#h-vceli-medvidci","Včelí medvídci (archiv)"],["#h-vydrz-milacku","Vydrž, miláčku (archiv)"],["#h-kocour-v-botach","Kocour v botách (archiv)"],["#h-kupecko","Kupéčko (archiv)"],["#h-odpust-nataso","Odpusť, Natašo! (archiv)"],["#h-strycek-harry","Strýček Harry (archiv)"]];
const LINKS_STATIC = LINKS.filter(([v]) => !v.startsWith('#h-') && v !== '#sekal' && v !== '#pirati');
const DN = ['ne', 'po', 'út', 'st', 'čt', 'pá', 'so'];
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fmtD = iso => { if (!iso) return 'bez data'; const x = new Date(iso + 'T12:00'); return `${DN[x.getDay()]} ${x.getDate()}. ${x.getMonth() + 1}. ${x.getFullYear()}`; };
const src = u => !u ? '' : /^https?:\/\//.test(u) ? u : '../' + u;
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const clone = o => JSON.parse(JSON.stringify(o));

let S = { csrf: '', user: null, name: '', admin: false };
let C = null, VER = '', dirty = false, tab = 'program', showPast = false, showArch = false;
const sel = { banners: null, program: null, news: null, shows: null };
const app = $('#app');

async function api(a, { method = 'GET', body, form } = {}) {
  const o = { method, headers: { 'X-CSRF': S.csrf }, credentials: 'same-origin' };
  if (body) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
  if (form) o.body = form;
  let r, d;
  try { r = await fetch('api.php?a=' + a, o); d = await r.json(); }
  catch (e) { throw new Error('Server neodpověděl. Zkontrolujte připojení.'); }
  if (r.status === 401 && a !== 'login') { boot(); throw new Error(d.error || 'Nejste přihlášeni.'); }
  if (!r.ok) { const e = new Error(d.error || 'Chyba ' + r.status); e.status = r.status; throw e; }
  return d;
}
function toast(msg, bad) {
  const t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = msg; t.setAttribute('role', 'status');
  document.body.append(t); setTimeout(() => t.remove(), bad ? 6000 : 2800);
}
function setDirty(v = true) { dirty = v; const b = $('#saveBar'); if (b) b.classList.toggle('on', dirty); }
addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- přihlášení ---------- */
async function boot() {
  try { S = await api('state'); } catch (e) { app.innerHTML = `<p class="boot">${h(e.message)}</p>`; return; }
  if (S.setup) return setupView();
  if (!S.user) return loginView();
  const d = await api('load'); C = d.content; VER = d.version;
  ['banners', 'news', 'program', 'shows'].forEach(k => { C[k] = C[k] || []; });
  shell();
}
function authForm(title, intro, fields, btn, onsubmit) {
  app.innerHTML = `<div class="auth"><form novalidate><img src="../assets/logo-lockup.png" alt="Divadlo Hvozdná"><h1>${title}</h1><p>${intro}</p>${fields}<p class="err" hidden></p><button class="btn" type="submit">${btn}</button></form></div>`;
  const f = $('form', app);
  f.onsubmit = async e => { e.preventDefault(); const er = $('.err', f); er.hidden = true; const b = $('button[type=submit]', f); b.disabled = true;
    try { await onsubmit(Object.fromEntries(new FormData(f))); boot(); } catch (x) { er.textContent = x.message; er.hidden = false; b.disabled = false; } };
  $('input', f)?.focus();
}
function loginView() {
  authForm('Administrace webu', 'Přihlaste se pro úpravu bannerů, programu a novinek.',
    `<label class="f">Uživatelské jméno<input name="user" autocomplete="username" required></label><label class="f">Heslo<input name="pass" type="password" autocomplete="current-password" required></label>`,
    'Přihlásit se', v => api('login', { method: 'POST', body: v }));
}
function setupView() {
  authForm('První nastavení', 'Vytvořte účet správce. Instalační klíč najdete na FTP v souboru <b>admin/config.php</b>.',
    `<label class="f">Instalační klíč<input name="key" autocomplete="off" required></label><label class="f">Vaše jméno<input name="name" autocomplete="name"></label><label class="f">Uživatelské jméno<input name="user" autocomplete="username" required></label><label class="f">Heslo <small>alespoň 10 znaků</small><input name="pass" type="password" autocomplete="new-password" minlength="10" required></label>`,
    'Vytvořit účet a pokračovat', v => api('setup', { method: 'POST', body: v }));
}

/* ---------- hlavní rozvržení ---------- */
const TABS = [['program', 'Program'], ['shows', 'Inscenace'], ['banners', 'Bannery'], ['news', 'Novinky'], ['settings', 'Nastavení'], ['backups', 'Zálohy'], ['account', 'Účet']];
function shell() {
  app.innerHTML = `<header class="top"><div class="in"><div class="brand"><img src="../assets/logo-lockup.png" alt="Divadlo Hvozdná"><span>administrace</span></div>
<nav class="tabs" role="tablist">${TABS.map(([k, l]) => `<button type="button" role="tab" data-tab="${k}">${l}</button>`).join('')}</nav>
<div class="who"><span class="nm">${h(S.name || S.user)}</span><a class="btn ghost sm" href="../" target="_blank" rel="noopener">Zobrazit web ↗</a><button class="btn ghost sm" type="button" id="logout">Odhlásit</button></div></div></header>
<main id="main"></main>
<div class="save" id="saveBar"><div class="in"><span>Máte neuložené změny</span><button class="btn ghost" type="button" id="discard">Zahodit změny</button><button class="btn" type="button" id="saveBtn">Uložit a zveřejnit</button></div></div>
<datalist id="links"></datalist>`;
  fillLinks();
  $$('.tabs button').forEach(b => b.onclick = () => go(b.dataset.tab));
  $('#logout').onclick = async () => { if (dirty && !confirm('Máte neuložené změny. Opravdu se odhlásit?')) return; await api('logout', { method: 'POST' }); setDirty(false); boot(); };
  $('#saveBtn').onclick = save;
  $('#discard').onclick = async () => { if (!confirm('Zahodit všechny neuložené změny?')) return; const d = await api('load'); C = d.content; VER = d.version; ['banners', 'news', 'program', 'shows'].forEach(k => { C[k] = C[k] || []; }); setDirty(false); go(tab); };
  setDirty(dirty);
  go(tab);
}
function fillLinks() {
  const dl = $('#links'); if (!dl) return;
  const sh = C.shows.map(x => ['#h-' + x.s, x.t + (x.cur ? ' (repertoár)' : ' (archiv)')]);
  dl.innerHTML = [...sh, ...LINKS_STATIC].map(([v, l]) => `<option value="${h(v)}">${h(l)}</option>`).join('');
}
function go(t) { tab = t; $$('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t)); fillLinks(); ({ banners: vBanners, program: vProgram, shows: vShows, news: vNews, settings: vSettings, backups: vBackups, account: vAccount })[t](); }

async function save() {
  const b = $('#saveBtn'); b.disabled = true; b.textContent = 'Ukládám…';
  try { const d = await api('save', { method: 'POST', body: { content: C, version: VER } }); C = d.content; VER = d.version; setDirty(false); toast('Uloženo. Změny jsou na webu.'); go(tab); }
  catch (e) { toast(e.message, true); }
  finally { b.disabled = false; b.textContent = 'Uložit a zveřejnit'; }
}

/* ---------- společné: seznam + editor ---------- */
function split(listHtml, edHtml) { $('#main').innerHTML = `<div class="split"><section class="panel list" id="list">${listHtml}</section><section class="panel ed" id="ed">${edHtml}</section></div>`; }
function itemRow(kind, x, i, title, sub, img, acts = '') {
  return `<div class="it${sel[kind] === x.id ? ' on' : ''}${x.hidden ? ' off' : ''}" data-id="${h(x.id)}" tabindex="0" role="button"><span class="th" style="${img ? `background-image:url('${h(src(img))}')` : ''}"></span><span><b>${h(title || '(bez názvu)')}${x.hidden ? '<span class="badge">skryto</span>' : ''}</b><small>${h(sub)}</small></span><span class="acts">${acts}</span></div>`;
}
function bindList(kind, rerender) {
  $$('#list .it').forEach(el => {
    const pick = e => { if (e.target.closest('.acts')) return; sel[kind] = el.dataset.id; rerender(); };
    el.onclick = pick; el.onkeydown = e => { if (e.key === 'Enter') pick(e); };
  });
}
/* napojení polí editoru na objekt: data-k="cesta.k.hodnote" */
function bindEditor(obj, onChange) {
  const ed = $('#ed');
  const setPath = (o, path, v) => { const ks = path.split('.'); let t = o; ks.slice(0, -1).forEach(k => { t = t[k]; }); t[ks.at(-1)] = v; };
  const handler = e => {
    const el = e.target.closest('[data-k]'); if (!el) return;
    const v = el.type === 'checkbox' ? el.checked : el.value;
    setPath(obj, el.dataset.k, v); setDirty(); onChange && onChange(el.dataset.k);
  };
  ed.addEventListener('input', handler); ed.addEventListener('change', handler);
}
const fld = (label, k, v, { type = 'text', hint = '', list = '', ph = '' } = {}) =>
  `<label class="f"><span>${label}${hint ? ` <small>${hint}</small>` : ''}</span><input type="${type}" data-k="${k}" value="${h(v)}"${list ? ` list="${list}"` : ''}${ph ? ` placeholder="${h(ph)}"` : ''}></label>`;
const area = (label, k, v, hint = '') => `<label class="f"><span>${label}${hint ? ` <small>${hint}</small>` : ''}</span><textarea data-k="${k}">${h(v)}</textarea></label>`;
const chk = (label, k, v) => `<label class="chk"><input type="checkbox" data-k="${k}"${v ? ' checked' : ''}> ${label}</label>`;

/* ---------- obrázky ---------- */
async function resize(file, max) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Vyberte prosím obrázek JPG, PNG nebo WebP.');
  let bmp; try { bmp = await createImageBitmap(file); } catch (e) { return file; }
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  if (k === 1 && file.size < 900000) return file;
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  let b = await new Promise(r => c.toBlob(r, 'image/webp', .82));
  if (!b || b.type !== 'image/webp') b = await new Promise(r => c.toBlob(r, 'image/jpeg', .85));
  const name = file.name.replace(/\.\w+$/, '') + (b.type === 'image/webp' ? '.webp' : '.jpg');
  return new File([b], name, { type: b.type });
}
async function upload(file, max) {
  const f = await resize(file, max); const fd = new FormData(); fd.append('file', f);
  return (await api('upload', { method: 'POST', form: fd })).url;
}
/* obrázek s volbou ohniska: kind 'wide' (banner) nebo 'poster' */
function imgField(label, obj, key, posKey, opts = {}) {
  const max = opts.max || 2000, poster = opts.poster;
  return `<div class="img" data-img="${key}"><label class="f" style="margin:0">${label}${opts.hint ? ` <small>${opts.hint}</small>` : ''}</label>
<div class="pv${poster ? ' poster' : ''}${obj[key] ? '' : ' none'}" style="${obj[key] ? `background-image:url('${h(src(obj[key]))}');${posKey ? `background-position:${h(obj[posKey] || 'center')}` : ''}` : ''}">${obj[key] ? (posKey ? `<span class="dot" style="${dotStyle(obj[posKey])}"></span>` : '') : 'Zatím bez fotky – přetáhněte sem obrázek'}</div>
<div class="row"><label class="btn ghost sm" style="cursor:pointer">${obj[key] ? 'Vyměnit fotku' : 'Nahrát fotku'}<input type="file" accept="image/jpeg,image/png,image/webp" hidden></label>${obj[key] ? `<button type="button" class="btn ghost sm" data-rm>Odebrat</button>` : ''}${posKey && obj[key] ? '<span class="note">Klikněte do fotky na místo, které má zůstat vidět (obličeje).</span>' : ''}</div></div>`;
}
function dotStyle(pos) { const m = String(pos || '50% 50%').match(/(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%/); const x = m ? m[1] : 50, y = m ? m[2] : 50; return `left:${x}%;top:${y}%`; }
function bindImg(obj, key, posKey, opts, rerender) {
  const box = $(`#ed [data-img="${key}"]`); if (!box) return;
  const pv = $('.pv', box), inp = $('input[type=file]', box);
  const doUp = async file => {
    pv.classList.add('none'); pv.style.backgroundImage = ''; pv.textContent = 'Nahrávám…';
    try { obj[key] = await upload(file, opts.max || 2000); if (posKey && !obj[posKey]) obj[posKey] = '50% 50%'; setDirty(); rerender(); }
    catch (e) { toast(e.message, true); rerender(); }
  };
  inp.onchange = () => inp.files[0] && doUp(inp.files[0]);
  pv.ondragover = e => { e.preventDefault(); pv.classList.add('drop'); };
  pv.ondragleave = () => pv.classList.remove('drop');
  pv.ondrop = e => { e.preventDefault(); pv.classList.remove('drop'); const f = e.dataTransfer.files[0]; f && doUp(f); };
  const rm = $('[data-rm]', box); if (rm) rm.onclick = () => { obj[key] = ''; setDirty(); rerender(); };
  if (posKey && obj[key]) pv.onclick = e => {
    const r = pv.getBoundingClientRect(); const x = Math.round((e.clientX - r.left) / r.width * 100), y = Math.round((e.clientY - r.top) / r.height * 100);
    obj[posKey] = `${x}% ${y}%`; if (opts.mposKey) obj[opts.mposKey] = `${x}%`;
    pv.style.backgroundPosition = obj[posKey]; $('.dot', pv).setAttribute('style', dotStyle(obj[posKey])); setDirty();
  };
}

/* ---------- PROGRAM ---------- */
function vProgram() {
  const t = today();
  const up = C.program.filter(p => p.date >= t).sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
  const past = C.program.filter(p => p.date < t).sort((a, b) => b.date.localeCompare(a.date));
  const cur = C.program.find(p => p.id === sel.program) || null;
  const row = p => itemRow('program', p, 0, p.title, `${fmtD(p.date)}${p.time ? ' · ' + p.time : ''}`, p.img);
  split(`<div class="lh"><h2>Program</h2><button class="btn sm" type="button" id="add">+ Přidat termín</button></div>
<div class="grp">Nadcházející (${up.length})</div>${up.map(row).join('') || '<p class="note">Žádné nadcházející termíny.</p>'}
<div class="grp">Odehráno (${past.length}) <button type="button" id="tp">${showPast ? 'Skrýt' : 'Zobrazit'}</button></div>${showPast ? past.map(row).join('') : ''}`,
  cur ? edProgram(cur) : `<p class="empty">Vyberte termín vlevo, nebo přidejte nový.</p><div class="help"><b>Jak program funguje:</b> každý termín je jeden řádek programu. Na úvodní stránce se samy zobrazí tři nejbližší. Po datu konání se termín sám přesune do seznamu „Odehráno“, není potřeba nic mazat.</div>`);
  $('#add').onclick = () => { const n = { id: uid('p'), date: t, time: '19:00', title: '', meta: '', poster: '', img: '', imgPos: 'center', kids: false, link: '', cta: 'Rezervovat', ctaLink: '', hidden: false }; C.program.push(n); sel.program = n.id; setDirty(); vProgram(); $('#ed input[data-k=title]')?.focus(); };
  $('#tp').onclick = () => { showPast = !showPast; vProgram(); };
  bindList('program', vProgram);
  if (cur) {
    bindEditor(cur, k => { if (['title', 'date', 'time', 'hidden'].includes(k)) refreshItem(cur, 'program', cur.title, `${fmtD(cur.date)}${cur.time ? ' · ' + cur.time : ''}`); });
    bindImg(cur, 'img', 'imgPos', { max: 1600 }, vProgram);
    $('#dup').onclick = () => { const n = clone(cur); n.id = uid('p'); n.date = ''; C.program.push(n); sel.program = n.id; setDirty(); vProgram(); $('#ed input[data-k=date]')?.focus(); };
    $('#toBanner').onclick = () => toBanner(cur);
    $('#del').onclick = () => { if (!confirm(`Smazat termín „${cur.title || 'bez názvu'}“?`)) return; C.program = C.program.filter(p => p !== cur); sel.program = null; setDirty(); vProgram(); };
    $$('#ed input[name=ctaType]').forEach(r => r.onchange = () => {
      const v = r.value;
      if (v === 'none') { cur.cta = ''; cur.ctaLink = ''; }
      if (v === 'ext') { if (!['Rezervovat', 'Koupit vstupenky', 'Vstupenky'].includes(cur.cta)) cur.cta = 'Rezervovat'; if (!/^https?:\/\//.test(cur.ctaLink)) cur.ctaLink = ''; }
      if (v === 'int') { if (!cur.cta) cur.cta = 'Více'; if (/^https?:\/\//.test(cur.ctaLink)) cur.ctaLink = ''; }
      setDirty(); vProgram(); $(`#ed input[name=ctaType][value=${v}]`)?.focus();
    });
    const cl = $('#ed input[type=url][data-k=ctaLink]');
    if (cl) cl.addEventListener('input', () => { const ok = /^https?:\/\/\S+\.\S+/.test(cl.value); $('#extNote').innerHTML = ok ? 'Tlačítko se otevře v novém okně. <a href="' + h(cl.value) + '" target="_blank" rel="noopener">Vyzkoušet odkaz ↗</a>' : 'Vložte celou adresu začínající https://'; });
  }
}
const ctaType = p => !p.cta && !p.ctaLink ? 'none' : /^https?:\/\//.test(p.ctaLink || '') || (!p.ctaLink && ['Rezervovat', 'Koupit vstupenky', 'Vstupenky'].includes(p.cta)) ? 'ext' : 'int';
function refreshItem(x, kind, title, sub) {
  const el = $(`#list .it[data-id="${CSS.escape(x.id)}"]`); if (!el) return;
  $('b', el).innerHTML = h(title || '(bez názvu)') + (x.hidden ? '<span class="badge">skryto</span>' : '');
  $('small', el).textContent = sub; el.classList.toggle('off', !!x.hidden);
}
function edProgram(p) {
  return `<h2>${p.title ? h(p.title) : 'Nový termín'}</h2><p class="note sub">${fmtD(p.date)}${p.date && p.date < today() ? ' · odehráno' : ''}</p>
<div class="fg">
<div class="g3">${fld('Datum', 'date', p.date, { type: 'date' })}${fld('Čas', 'time', p.time, { hint: 'např. 19:00 nebo 15, 16, 17 h' })}<label class="f">Pro koho<select data-k="kids"><option value="">Pro dospělé</option><option value="1"${p.kids ? ' selected' : ''}>Pro děti</option></select></label></div>
${fld('Název představení', 'title', p.title)}
${fld('Popisek pod názvem', 'meta', p.meta, { hint: 'žánr · délka · vstupné', ph: 'Komedie · 200 Kč' })}
${imgField('Fotka', p, 'img', 'imgPos', { max: 1600 })}
${fld('Text na fotce', 'poster', p.poster, { hint: 'velký nápis přes fotku, nepovinné' })}
<fieldset><legend>Odkaz na detail</legend>
${fld('Kam vede název a fotka', 'link', p.link, { list: 'links', hint: 'detail představení; vyberte ze seznamu', ph: '#h-osm-zen' })}
</fieldset>
<fieldset><legend>Rezervace a vstupenky</legend>
<div style="display:flex;gap:18px;flex-wrap:wrap" role="radiogroup" aria-label="Typ tlačítka">
<label class="chk"><input type="radio" name="ctaType" value="none"${ctaType(p) === 'none' ? ' checked' : ''}> Bez tlačítka</label>
<label class="chk"><input type="radio" name="ctaType" value="ext"${ctaType(p) === 'ext' ? ' checked' : ''}> Rezervace na externím webu</label>
<label class="chk"><input type="radio" name="ctaType" value="int"${ctaType(p) === 'int' ? ' checked' : ''}> Odkaz na stránku tohoto webu</label></div>
${ctaType(p) === 'ext' ? `<div class="g2"><label class="f"><span>Text tlačítka</span><select data-k="cta">${['Rezervovat', 'Koupit vstupenky', 'Vstupenky'].map(o => `<option${p.cta === o ? ' selected' : ''}>${o}</option>`).join('')}${['Rezervovat', 'Koupit vstupenky', 'Vstupenky'].includes(p.cta) ? '' : `<option selected>${h(p.cta)}</option>`}</select></label>
${fld('Adresa rezervace', 'ctaLink', p.ctaLink, { type: 'url', hint: 'ProLístky: Prodej a sdílení → Tlačítko → adresa z kódu', ph: 'https://prolistky.cz/vlozit/akce/…/koupit' })}</div>
<p class="note" style="margin:0" id="extNote">${/^https?:\/\//.test(p.ctaLink) ? 'Tlačítko se otevře v novém okně. <a href="' + h(p.ctaLink) + '" target="_blank" rel="noopener">Vyzkoušet odkaz ↗</a>' : 'Vložte celou adresu začínající https://'}</p>` : ''}
${ctaType(p) === 'int' ? `<div class="g2">${fld('Text tlačítka', 'cta', p.cta, { ph: 'Více' })}${fld('Kam vede tlačítko', 'ctaLink', p.ctaLink, { list: 'links', ph: '#h-osm-zen' })}</div>` : ''}
</fieldset>
${chk('Skrýt na webu', 'hidden', p.hidden)}
</div>
<div class="edfoot"><span style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn ghost" type="button" id="dup">Duplikovat (nový termín téže hry)</button><button class="btn ghost" type="button" id="toBanner">Udělat z toho banner</button></span><button class="btn danger" type="button" id="del">Smazat termín</button></div>`;
}

function toBanner(p) {
  if (!p.title) { toast('Nejdřív vyplňte název představení.', true); return; }
  if (C.banners.some(b => b.title === p.title && b.until === p.date) && !confirm('Banner pro tento termín už existuje. Vytvořit další?')) return;
  const parts = (p.meta || '').split('·').map(s => s.trim()).filter(Boolean);
  const price = parts.find(s => /Kč|vstup/i.test(s));
  const facts = [{ label: 'Kdy', value: fmtD(p.date), note: p.time || '' }];
  const genre = parts[0] && parts[0] !== price && parts[0].length <= 30 && !/\d|naposled|derni/i.test(parts[0]) ? parts[0] : '';
  if (genre) facts.push({ label: 'Žánr', value: genre, note: '' });
  facts.push({ label: 'Pro koho', value: p.kids ? 'Pro děti' : 'Pro dospělé', note: '' });
  if (price) facts.push({ label: 'Vstupné', value: price, note: '' });
  const last = /naposled|derni/i.test(p.meta || '');
  const n = { id: uid('b'), title: p.title, subtitle: '', tag1: last ? 'Hrajeme naposledy' : '', tag2: `${fmtD(p.date)}${p.time ? ' · ' + p.time : ''}`, text: '', facts,
    btnLabel: p.cta || (p.link ? 'Více informací' : ''), btnLink: p.ctaLink || p.link || '', img: p.img, pos: /%.*%/.test(p.imgPos || '') ? p.imgPos : '50% 50%', mpos: (String(p.imgPos || '').match(/^\d+%/) || ['50%'])[0], until: p.date, hidden: false };
  const i = C.banners.findIndex(b => b.until && b.until > p.date);
  C.banners.splice(i < 0 ? C.banners.length : i, 0, n);
  sel.banners = n.id; setDirty(); go('banners');
  toast('Banner je předvyplněný. Doplňte text a uložte.');
  $('#ed textarea[data-k=text]')?.focus();
}

/* ---------- BANNERY ---------- */
function vBanners() {
  const t = today(); const cur = C.banners.find(b => b.id === sel.banners) || null;
  const sub = b => (b.until && b.until < t ? 'skončil ' : b.until ? 'do ' : '') + (b.until ? fmtD(b.until) : 'bez omezení');
  split(`<div class="lh"><h2>Bannery na úvodu</h2><button class="btn sm" type="button" id="add">+ Přidat banner</button></div>
<p class="note" style="margin:0 0 8px">Pořadí odpovídá pořadí na webu. Banner po datu „Zobrazovat do“ sám zmizí.</p>
${C.banners.map((b, i) => itemRow('banners', b, i, b.title, sub(b), b.img, `<button class="ic" type="button" data-mv="-1" data-i="${i}" aria-label="Posunout výš"${i ? '' : ' disabled'}>↑</button><button class="ic" type="button" data-mv="1" data-i="${i}" aria-label="Posunout níž"${i < C.banners.length - 1 ? '' : ' disabled'}>↓</button>`)).join('') || '<p class="note">Zatím žádné bannery.</p>'}`,
  cur ? edBanner(cur) : `<p class="empty">Vyberte banner vlevo, nebo přidejte nový.</p><div class="help"><b>Tip:</b> banner je velký obrázek s textem nahoře na úvodní stránce. Bannery se střídají po 5 vteřinách.</div>`);
  $('#add').onclick = () => { const n = { id: uid('b'), title: '', subtitle: '', tag1: '', tag2: '', text: '', facts: [{ label: 'Kdy', value: '', note: '' }, { label: 'Vstupné', value: '', note: '' }], btnLabel: 'Rezervovat místa', btnLink: '', img: '', pos: '50% 50%', mpos: '50%', until: '', hidden: false }; C.banners.unshift(n); sel.banners = n.id; setDirty(); vBanners(); $('#ed input[data-k=title]')?.focus(); };
  $$('#list [data-mv]').forEach(b => b.onclick = () => { const i = +b.dataset.i, j = i + +b.dataset.mv; [C.banners[i], C.banners[j]] = [C.banners[j], C.banners[i]]; setDirty(); vBanners(); });
  bindList('banners', vBanners);
  if (cur) {
    bindEditor(cur, k => { if (['title', 'until', 'hidden'].includes(k)) refreshItem(cur, 'banners', cur.title, sub(cur)); });
    bindImg(cur, 'img', 'pos', { max: 2400, mposKey: 'mpos' }, vBanners);
    $$('#ed [data-rmf]').forEach(b => b.onclick = () => { cur.facts.splice(+b.dataset.rmf, 1); setDirty(); vBanners(); });
    const af = $('#addFact'); if (af) af.onclick = () => { cur.facts.push({ label: '', value: '', note: '' }); setDirty(); vBanners(); };
    $('#del').onclick = () => { if (!confirm(`Smazat banner „${cur.title || 'bez názvu'}“?`)) return; C.banners = C.banners.filter(b => b !== cur); sel.banners = null; setDirty(); vBanners(); };
  }
}
function edBanner(b) {
  return `<h2>${b.title ? h(b.title) : 'Nový banner'}</h2><p class="note sub">${b.until ? 'Zobrazuje se do ' + fmtD(b.until) : 'Zobrazuje se bez omezení'}</p>
<div class="fg">
${imgField('Fotka na pozadí', b, 'img', 'pos', { max: 2400, hint: 'na šířku, ideálně 2400 px' })}
<div class="g2">${fld('Nadpis', 'title', b.title)}${fld('Podnadpis', 'subtitle', b.subtitle, { hint: 'nepovinné' })}</div>
<div class="g2">${fld('Zvýrazněný štítek', 'tag1', b.tag1, { ph: 'Hrajeme naposledy' })}${fld('Druhý štítek', 'tag2', b.tag2, { ph: 'pá 15. 1. 2027 · 19:00' })}</div>
${area('Text', 'text', b.text)}
<fieldset class="facts"><legend>Údaje pod textem</legend>
${b.facts.map((f, i) => `<div class="row"><input type="text" data-k="facts.${i}.label" value="${h(f.label)}" placeholder="Kdy" aria-label="Popis"><input type="text" data-k="facts.${i}.value" value="${h(f.value)}" placeholder="pá 15. 1. 2027" aria-label="Hodnota"><input type="text" data-k="facts.${i}.note" value="${h(f.note)}" placeholder="doplněk, menší řádek" aria-label="Doplněk"><button class="ic" type="button" data-rmf="${i}" aria-label="Odebrat řádek">×</button></div>`).join('')}
${b.facts.length < 4 ? '<div><button class="btn ghost sm" type="button" id="addFact">+ Přidat údaj</button></div>' : ''}
</fieldset>
<div class="g2">${fld('Text tlačítka', 'btnLabel', b.btnLabel, { hint: 'prázdné = bez tlačítka' })}${fld('Kam vede tlačítko', 'btnLink', b.btnLink, { list: 'links', hint: 'stránka webu nebo adresa externí rezervace', ph: 'https://prolistky.cz/akce/…' })}</div>
<div class="g2">${fld('Zobrazovat do', 'until', b.until, { type: 'date', hint: 'den konání; prázdné = stále' })}<div style="display:flex;align-items:flex-end;padding-bottom:10px">${chk('Skrýt na webu', 'hidden', b.hidden)}</div></div>
</div>
<div class="edfoot"><span></span><button class="btn danger" type="button" id="del">Smazat banner</button></div>`;
}


/* ---------- INSCENACE ---------- */
const slugify = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
const linesToPairs = v => v.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = l.match(/^(.*?)\s*(?::|\s[–-]\s)\s*(.+)$/); return m ? [m[1].trim(), m[2].trim()] : ['', l]; });
const pairsToLines = a => (a || []).map(([r, n]) => r ? `${r}: ${n}` : n).join('\n');
const vimeoId = s => { s = String(s).trim(); const y = s.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([A-Za-z0-9_-]{11})/) || s.match(/^yt:([A-Za-z0-9_-]{11})$/); if (y) return 'yt:' + y[1]; return (s.match(/(?:vimeo\.com\/(?:video\/)?|^)(\d{5,12})/) || [])[1] || ''; };
function vShows() {
  const cur = C.shows.find(x => x.s === sel.shows) || null;
  if (cur && !cur.hero && cur.ph[0]) cur.hero = cur.ph[0];
  const rep = C.shows.filter(x => x.cur), arch = C.shows.filter(x => !x.cur).sort((a, b) => a.t.localeCompare(b.t, 'cs'));
  const row = x => itemRow('shows', { ...x, id: x.s }, 0, x.t, [x.y, x.au].filter(Boolean).join(' · '), x.hero || x.ph[0],
    x.cur ? `<button class="ic" type="button" data-mv="-1" data-s="${h(x.s)}" aria-label="Posunout výš">↑</button><button class="ic" type="button" data-mv="1" data-s="${h(x.s)}" aria-label="Posunout níž">↓</button>` : '');
  split(`<div class="lh"><h2>Inscenace</h2><button class="btn sm" type="button" id="add">+ Přidat inscenaci</button></div>
<div class="grp">Aktuální repertoár (${rep.length})</div>${rep.map(row).join('') || '<p class="note">Prázdné.</p>'}
<div class="grp">Archiv (${arch.length}) <button type="button" id="tp">${showArch ? 'Skrýt' : 'Zobrazit'}</button></div>${showArch ? arch.map(row).join('') : ''}`,
  cur ? edShow(cur) : `<p class="empty">Vyberte inscenaci vlevo, nebo přidejte novou.</p><div class="help"><b>Repertoár a archiv:</b> u každé inscenace je přepínač „V aktuálním repertoáru“. Vypnutím se inscenace přesune do archivu a z „Hrají“ se na webu stane „Hráli“. Další termín se na stránce inscenace zobrazí sám z programu, pokud termín odkazuje na tuto inscenaci.</div>`);
  $('#add').onclick = () => {
    let t = prompt('Název nové inscenace:'); if (!t) return; t = t.trim();
    let s = slugify(t) || 'inscenace'; let k = 2; while (C.shows.some(x => x.s === s)) s = slugify(t) + '-' + k++;
    const n = { s, t, sub: '', au: '', y: String(new Date().getFullYear()), kids: false, cur: true, hidden: false, perf: [], lead: [], cast: [], crew: [], meta: [], aw: [], ph: [], hero: '', pos: '50% 30%', prem: '', rep: null, last: '', video: [], _new: true };
    const i = C.shows.findIndex(x => !x.cur); C.shows.splice(i < 0 ? C.shows.length : i, 0, n);
    sel.shows = s; setDirty(); vShows();
  };
  $('#tp').onclick = () => { showArch = !showArch; vShows(); };
  $$('#list [data-mv]').forEach(b => b.onclick = () => {
    const r = C.shows.filter(x => x.cur), i = r.findIndex(x => x.s === b.dataset.s), j = i + +b.dataset.mv; if (j < 0 || j >= r.length) return;
    const a = C.shows.indexOf(r[i]), z = C.shows.indexOf(r[j]); [C.shows[a], C.shows[z]] = [C.shows[z], C.shows[a]]; setDirty(); vShows();
  });
  $$('#list .it').forEach(el => { const pick = e => { if (e.target.closest('.acts')) return; sel.shows = el.dataset.id; vShows(); }; el.onclick = pick; el.onkeydown = e => { if (e.key === 'Enter') pick(e); }; });
  if (!cur) return;
  const ed = $('#ed');
  const sub = () => [cur.y, cur.au].filter(Boolean).join(' · ');
  bindEditor(cur, k => {
    if (k === 'cur') {
      const up = C.program.filter(p => p.link === '#h-' + cur.s && p.date >= today());
      if (!cur.cur && up.length && !confirm(`Inscenace má v programu ještě ${up.length === 1 ? 'termín ' + fmtD(up[0].date) : up.length + ' nadcházející termíny'}. Přesto přesunout do archivu?`)) cur.cur = true;
      vShows(); return;
    }
    if (['t', 'y', 'au', 'hidden'].includes(k)) refreshItem({ ...cur, id: cur.s }, 'shows', cur.t, sub());
  });
  ed.addEventListener('input', e => {
    const f = e.target.dataset.f; if (!f) return;
    const v = e.target.value;
    if (f === 'lead') cur.lead = v.split(/\n\s*\n/).map(x => x.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
    if (f === 'cast' || f === 'crew' || f === 'meta') cur[f] = linesToPairs(v);
    if (f === 'aw') cur.aw = v.split('\n').map(l => l.split('|').map(x => x.trim())).filter(a => a[0]).map(a => [a[0], a[1] || '', a[2] || '']);
    if (f === 'video') cur.video = v.split('\n').map(l => l.split('|').map(x => x.trim())).map(a => [vimeoId(a[0]), a[1] || '']).filter(a => a[0]);
    if (f === 'perf') cur.perf = v.split('\n').map(l => { const m = l.trim().match(/^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})(?:\s*[–\-:|]\s*(.*))?$/); if (!m) return ''; const n = (m[4] || '').replace(/\|/g, '/').trim().slice(0, 160); return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` + (n ? '|' + n : ''); }).filter(Boolean).reverse().sort((a, b) => a.slice(0, 10).localeCompare(b.slice(0, 10)));
    if (f === 'total') cur.rep = v === '' ? null : Math.max(0, (+v || 1) - 1);
    if (f === 'slug') { const s = slugify(v); if (s && !C.shows.some(x => x !== cur && x.s === s)) { relink(cur.s, s); cur.s = s; sel.shows = s; } }
    setDirty();
  });
  bindImg(cur, 'hero', 'pos', { max: 2400 }, vShows);
  // galerie
  const g = $('#gal');
  const addFiles = async files => {
    const list = [...files].filter(f => /^image\//.test(f.type)); if (!list.length) return;
    const st = $('#galSt');
    for (let i = 0; i < list.length; i++) { st.textContent = `Nahrávám ${i + 1} z ${list.length}…`; try { cur.ph.push(await upload(list[i], 2000)); setDirty(); } catch (e) { toast(e.message, true); } }
    vShows();
  };
  $('#galIn').onchange = e => addFiles(e.target.files);
  g.ondragover = e => { e.preventDefault(); g.classList.add('drop'); }; g.ondragleave = () => g.classList.remove('drop');
  g.ondrop = e => { e.preventDefault(); g.classList.remove('drop'); addFiles(e.dataTransfer.files); };
  $$('#gal [data-gi]').forEach(b => b.onclick = () => {
    const i = +b.dataset.gi, a = b.dataset.ga;
    if (a === 'l' && i > 0) [cur.ph[i - 1], cur.ph[i]] = [cur.ph[i], cur.ph[i - 1]];
    if (a === 'r' && i < cur.ph.length - 1) [cur.ph[i + 1], cur.ph[i]] = [cur.ph[i], cur.ph[i + 1]];
    if (a === 'x') cur.ph.splice(i, 1);
    if (a === 'h') { cur.hero = cur.ph[i]; cur.pos = cur.pos || '50% 30%'; }
    setDirty(); vShows();
  });
  $('#del').onclick = () => {
    const used = C.program.filter(p => p.link === '#h-' + cur.s).length;
    if (!confirm(`Smazat inscenaci „${cur.t}“?${used ? `\nOdkazuje na ni ${used} termínů v programu.` : ''}\nPro odehrané inscenace raději použijte přesun do archivu.`)) return;
    C.shows = C.shows.filter(x => x !== cur); sel.shows = null; setDirty(); vShows();
  };
}
function relink(a, b) { ['program', 'banners'].forEach(k => C[k].forEach(x => ['link', 'ctaLink', 'btnLink'].forEach(f => { if (x[f] === '#h-' + a) x[f] = '#h-' + b; }))); }
function edShow(x) {
  const next = C.program.filter(p => p.link === '#h-' + x.s && p.date >= today()).sort((a, b) => a.date.localeCompare(b.date))[0];
  return `<h2>${h(x.t)}</h2><p class="note sub">${x.cur ? 'Aktuální repertoár' : 'Archiv'} · <a href="../inscenace/${h(x.s)}" target="_blank" rel="noopener">Zobrazit na webu ↗</a>${next ? ` · další termín ${fmtD(next.date)}` : x.cur ? ' · žádný nadcházející termín v programu' : ''}</p>
<div class="fg">
<label class="chk" style="font-weight:600"><input type="checkbox" data-k="cur"${x.cur ? ' checked' : ''}> V aktuálním repertoáru <span class="note" style="font-weight:400">(vypnutím se přesune do archivu)</span></label>
<div class="g2">${fld('Název', 't', x.t)}${fld('Podtitul', 'sub', x.sub, { hint: 'nepovinné' })}</div>
<div class="g3">${fld('Autor', 'au', x.au)}${fld('Rok', 'y', x.y)}<label class="f"><span>Pro koho</span><select data-k="kids"><option value="">Pro dospělé</option><option value="1"${x.kids ? ' selected' : ''}>Pro děti</option></select></label></div>
${imgField('Úvodní fotka', x, 'hero', 'pos', { max: 2400, hint: 'když chybí, použije se první fotka z galerie' })}
<label class="f"><span>Popis <small>odstavce oddělte prázdným řádkem; první odstavec je pod nadpisem</small></span><textarea data-f="lead" style="min-height:180px">${h((x.lead || []).join('\n\n'))}</textarea></label>
<div class="g3"><label class="f"><span>Premiéra</span><input type="text" data-k="prem" value="${h(x.prem)}" placeholder="21. 11. 2026"></label>
<label class="f"><span>Počet uvedení <small>vč. premiéry; s historií se počítá sám</small></span><input type="number" min="1" data-f="total" value="${x.rep == null ? '' : x.rep + 1}"></label>
<label class="f"><span>Derniéra <small>u archivu</small></span><input type="text" data-k="last" value="${h(x.last)}" placeholder="16. 10. 2026"></label></div>
<label class="f"><span>Historie uvedení <small>jedno uvedení na řádek, nejnovější nahoře, poznámka za pomlčkou (např. 18. 11. 2023 – Zájezd Kroměříž); odehrané termíny z programu se doplní samy</small></span><textarea data-f="perf" style="min-height:160px">${h((x.perf || []).slice().reverse().map(e => { const [d, n] = [e.slice(0, 10), e.slice(11)]; const [y, m, dd] = d.split('-'); return `${+dd}. ${+m}. ${y}` + (n ? ' – ' + n : ''); }).join('\n'))}</textarea></label>
<label class="f"><span>${x.cur ? 'Hrají' : 'Hráli'} <small>každý na nový řádek ve tvaru Role: Jméno</small></span><textarea data-f="cast" style="min-height:160px">${h(pairsToLines(x.cast))}</textarea></label>
<label class="f"><span>Tvůrci <small>Funkce: Jméno, např. Režie: Jan Holcman</small></span><textarea data-f="crew" style="min-height:140px">${h(pairsToLines(x.crew))}</textarea></label>
<label class="f"><span>Další údaje v boxu <small>např. Délka: 120 min, Vstupné: 200 Kč</small></span><textarea data-f="meta" style="min-height:70px">${h(pairsToLines(x.meta))}</textarea></label>
<label class="f"><span>Přehlídky a ocenění <small>řádek: Název | popis | odkaz na recenzi (nepovinně)</small></span><textarea data-f="aw" style="min-height:70px">${h((x.aw || []).map(a => a.filter((v, i) => i < 2 || v).join(' | ')).join('\n'))}</textarea></label>
<label class="f"><span>Záznamy (Vimeo nebo YouTube) <small>řádek: odkaz na video | popisek (nepovinně)</small></span><textarea data-f="video" style="min-height:60px" placeholder="https://vimeo.com/1254180662">${h((x.video || []).map(([id, l]) => `${/^yt:/.test(id) ? 'https://youtu.be/' + id.slice(3) : 'https://vimeo.com/' + id}${l ? ' | ' + l : ''}`).join('\n'))}</textarea></label>
<fieldset><legend>Fotogalerie (${x.ph.length})</legend>
<div class="gal" id="gal">${x.ph.map((u, i) => `<div class="gi${u === (x.hero || x.ph[0]) ? ' hero' : ''}"><img src="${h(src(u))}" alt="" loading="lazy"><div class="ga"><button type="button" data-gi="${i}" data-ga="l" aria-label="Posunout dopředu">←</button><button type="button" data-gi="${i}" data-ga="r" aria-label="Posunout dozadu">→</button><button type="button" data-gi="${i}" data-ga="h" title="Použít jako úvodní fotku">★</button><button type="button" data-gi="${i}" data-ga="x" aria-label="Odebrat">×</button></div></div>`).join('')}</div>
<div class="row" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><label class="btn ghost sm" style="cursor:pointer">+ Přidat fotky<input type="file" id="galIn" accept="image/jpeg,image/png,image/webp" multiple hidden></label><span class="note" id="galSt">Můžete vybrat víc fotek najednou, nebo je sem přetáhnout. ★ = úvodní fotka.</span></div>
</fieldset>
<details><summary class="note" style="cursor:pointer">Pokročilé: adresa stránky</summary><div style="margin-top:12px">${`<label class="f"><span>Adresa <small>mění se i odkazy v programu a bannerech</small></span><input type="text" data-f="slug" value="${h(x.s)}"></label>`}</div></details>
${chk('Skrýt na webu', 'hidden', x.hidden)}
</div>
<div class="edfoot"><span></span><button class="btn danger" type="button" id="del">Smazat inscenaci</button></div>`;
}

/* ---------- NOVINKY ---------- */
function vNews() {
  const list = C.news.slice().sort((a, b) => b.date.localeCompare(a.date));
  const cur = C.news.find(n => n.id === sel.news) || null;
  split(`<div class="lh"><h2>Novinky</h2><button class="btn sm" type="button" id="add">+ Přidat novinku</button></div>
<p class="note" style="margin:0 0 8px">Na webu se řadí podle data, tři nejnovější jsou vidět hned.</p>
${list.map((n, i) => itemRow('news', n, i, n.title, fmtD(n.date), n.img)).join('') || '<p class="note">Zatím žádné novinky.</p>'}`,
  cur ? edNews(cur) : `<p class="empty">Vyberte novinku vlevo, nebo přidejte novou.</p>`);
  $('#add').onclick = () => { const n = { id: uid('n'), date: today(), title: '', img: '', html: '<p></p>', hidden: false }; C.news.push(n); sel.news = n.id; setDirty(); vNews(); $('#ed input[data-k=title]')?.focus(); };
  bindList('news', vNews);
  if (cur) {
    bindEditor(cur, k => { if (['title', 'date', 'hidden'].includes(k)) refreshItem(cur, 'news', cur.title, fmtD(cur.date)); });
    bindImg(cur, 'img', null, { max: 1600, poster: true }, vNews);
    const r = $('#rte');
    r.addEventListener('input', () => { cur.html = r.innerHTML; setDirty(); });
    r.addEventListener('paste', e => { e.preventDefault(); const t = (e.clipboardData || window.clipboardData).getData('text/plain'); document.execCommand('insertText', false, t); });
    $$('#ed .rtebar button').forEach(b => b.onclick = () => {
      r.focus(); const c = b.dataset.c;
      if (c === 'link') { const u = prompt('Adresa odkazu (https://… nebo #h-osm-zen):', 'https://'); if (!u) return; if (!/^(https?:\/\/|#|mailto:)/.test(u)) { toast('Odkaz musí začínat https://, # nebo mailto:', true); return; } document.execCommand('createLink', false, u); }
      else document.execCommand(c, false, null);
      cur.html = r.innerHTML; setDirty();
    });
    $('#del').onclick = () => { if (!confirm(`Smazat novinku „${cur.title || 'bez názvu'}“?`)) return; C.news = C.news.filter(n => n !== cur); sel.news = null; setDirty(); vNews(); };
  }
}
function edNews(n) {
  return `<h2>${n.title ? h(n.title) : 'Nová novinka'}</h2><p class="note sub">${fmtD(n.date)}</p>
<div class="fg">
<div class="g2">${fld('Nadpis', 'title', n.title)}${fld('Datum', 'date', n.date, { type: 'date' })}</div>
<div><label class="f" style="margin-bottom:6px">Text</label>
<div class="rtebar" role="toolbar" aria-label="Formátování"><button type="button" data-c="bold" title="Tučně"><b>B</b></button><button type="button" data-c="italic" title="Kurzíva"><i>I</i></button><button type="button" data-c="insertUnorderedList" title="Odrážky">• Seznam</button><button type="button" data-c="link" title="Vložit odkaz">Odkaz</button><button type="button" data-c="unlink" title="Zrušit odkaz">Zrušit odkaz</button><button type="button" data-c="removeFormat" title="Vymazat formát">Vymazat formát</button></div>
<div class="rte" id="rte" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Text novinky">${n.html || '<p></p>'}</div>
<p class="note" style="margin:6px 0 0">Nový odstavec Enterem, nový řádek Shift + Enter. Vložený text se vloží bez formátování.</p></div>
${imgField('Plakát / obrázek', n, 'img', null, { poster: true, hint: 'zobrazí se vlevo, po kliknutí zvětší' })}
${chk('Skrýt na webu', 'hidden', n.hidden)}
</div>
<div class="edfoot"><span></span><button class="btn danger" type="button" id="del">Smazat novinku</button></div>`;
}

/* ---------- NASTAVENÍ ---------- */
function vSettings() {
  C.settings = C.settings || { ga4: '', metaPixel: '', rentalEmail: '' };
  const s = C.settings;
  $('#main').innerHTML = `<section class="panel" style="max-width:760px" id="ed"><h2 style="margin-top:0">Měření návštěvnosti</h2>
<p class="note" style="margin-top:0">Když vyplníte některý kód, zobrazí se návštěvníkům lišta se souhlasem s cookies a měření se spustí jen po jejich souhlasu. Prázdné pole = měření vypnuté.</p>
<div class="fg">${fld('Google Analytics 4 – ID měření', 'ga4', s.ga4, { hint: 'najdete v Google Analytics → Správce → Datové proudy', ph: 'G-XXXXXXXXXX' })}
${fld('Google Tag Manager – ID kontejneru', 'gtm', s.gtm, { hint: 'GA4 a další značky se pak nastavují v Tag Manageru', ph: 'GTM-XXXXXXX' })}
${fld('Meta (Facebook) Pixel – ID', 'metaPixel', s.metaPixel, { hint: 'jen pokud budete inzerovat na Facebooku/Instagramu', ph: '123456789012345' })}
<p class="err" id="sErr" hidden></p></div>
<h2 style="margin:32px 0 6px">Formuláře</h2><div class="fg">${fld('E-mail pro poptávky pronájmu', 'rentalEmail', s.rentalEmail || '', { type: 'text', hint: 'prázdné = vjonasek@seznam.cz', ph: 'vjonasek@seznam.cz' })}${fld('E-mail pro objednávky představení (zájezdy)', 'tourEmail', s.tourEmail || '', { type: 'text', hint: 'prázdné = info@divadlohvozdna.cz', ph: 'info@divadlohvozdna.cz' })}</div></section>`;
  bindEditor(s, () => {
    const bad = [];
    if (s.ga4 && !/^G-[A-Z0-9]{4,15}$/i.test(s.ga4.trim())) bad.push('ID Google Analytics má tvar G-XXXXXXXXXX');
    if (s.metaPixel && !/^\d{8,20}$/.test(s.metaPixel.trim())) bad.push('ID Meta Pixelu obsahuje jen číslice');
    s.gtm = (s.gtm || '').trim().toUpperCase(); if (s.gtm && !/^GTM-[A-Z0-9]{4,12}$/.test(s.gtm)) bad.push('ID Tag Manageru má tvar GTM-XXXXXXX');
    s.ga4 = s.ga4.trim(); s.metaPixel = s.metaPixel.trim();
    $('#sErr').textContent = bad.join('. '); $('#sErr').hidden = !bad.length;
  });
}

/* ---------- ZÁLOHY ---------- */
async function vBackups() {
  $('#main').innerHTML = `<section class="panel"><div class="lh"><h2>Zálohy</h2></div><p class="note">Při každém uložení se předchozí verze obsahu uloží jako záloha (posledních 60). Zálohu můžete načíst, zkontrolovat a znovu uložit.</p><div id="bk">Načítám…</div></section>`;
  try {
    const d = await api('backups');
    $('#bk').innerHTML = d.backups.length ? `<table class="t"><thead><tr><th>Uloženo</th><th>Kdo ukládal</th><th></th></tr></thead><tbody>${d.backups.map(b => { const m = b.file.match(/content-(\d{4})-(\d\d)-(\d\d)_(\d\d)-(\d\d)-(\d\d)-?(.*)\.json/); return `<tr><td>${m ? `${+m[3]}. ${+m[2]}. ${m[1]} ${m[4]}:${m[5]}` : h(b.file)}</td><td>${h(m ? m[7] : '')}</td><td style="text-align:right"><button class="btn ghost sm" type="button" data-f="${h(b.file)}">Načíst tuto verzi</button></td></tr>`; }).join('')}</tbody></table>` : '<p class="note">Zatím žádné zálohy. Vzniknou s prvním uložením.</p>';
    $$('#bk [data-f]').forEach(b => b.onclick = async () => {
      if (!confirm('Načíst tuto verzi do editoru? Neuložené změny se ztratí. Na web se dostane až po uložení.')) return;
      const r = await api('backup&f=' + encodeURIComponent(b.dataset.f)); C = r.content; setDirty(); toast('Záloha načtena. Zkontrolujte ji a uložte.'); go('program');
    });
  } catch (e) { $('#bk').innerHTML = `<p class="err">${h(e.message)}</p>`; }
}

/* ---------- ÚČET ---------- */
async function vAccount() {
  $('#main').innerHTML = `<div class="cards2"><section class="panel"><h2 style="margin-top:0">Změna hesla</h2><form id="pw" class="fg">
<label class="f">Současné heslo<input type="password" name="old" autocomplete="current-password" required></label>
<label class="f">Nové heslo <small>alespoň 10 znaků</small><input type="password" name="new" autocomplete="new-password" minlength="10" required></label>
<p class="err" hidden></p><div><button class="btn" type="submit">Změnit heslo</button></div></form></section>
${S.admin ? `<section class="panel"><h2 style="margin-top:0">Uživatelé</h2><div id="us">Načítám…</div>
<h3 style="margin:24px 0 12px;font-size:16px">Přidat uživatele</h3><form id="ua" class="fg"><div class="g2"><label class="f">Jméno<input name="name"></label><label class="f">Uživatelské jméno<input name="user" autocomplete="off" required></label></div>
<label class="f">Heslo <small>alespoň 10 znaků; sdělte ho uživateli osobně</small><input name="pass" type="password" autocomplete="new-password" minlength="10" required></label>
<label class="chk"><input type="checkbox" name="admin"> Správce (může spravovat uživatele)</label><p class="err" hidden></p><div><button class="btn" type="submit">Přidat uživatele</button></div></form></section>` : ''}</div>`;
  $('#pw').onsubmit = async e => { e.preventDefault(); const f = e.target, er = $('.err', f); er.hidden = true;
    try { await api('password', { method: 'POST', body: Object.fromEntries(new FormData(f)) }); f.reset(); toast('Heslo změněno.'); } catch (x) { er.textContent = x.message; er.hidden = false; } };
  if (!S.admin) return;
  const draw = users => {
    $('#us').innerHTML = `<table class="t"><tbody>${users.map(u => `<tr><td><b>${h(u.name)}</b><br><span class="note">${h(u.user)}${u.admin ? ' · správce' : ''}</span></td><td style="text-align:right;white-space:nowrap">${u.user === S.user ? '<span class="note">to jste vy</span>' : `<button class="btn ghost sm" type="button" data-reset="${h(u.user)}">Nové heslo</button> <button class="btn danger sm" type="button" data-delu="${h(u.user)}">Smazat</button>`}</td></tr>`).join('')}</tbody></table>`;
    $$('#us [data-delu]').forEach(b => b.onclick = async () => { if (!confirm(`Smazat uživatele ${b.dataset.delu}?`)) return; try { draw((await api('users', { method: 'POST', body: { op: 'delete', user: b.dataset.delu } })).users); } catch (x) { toast(x.message, true); } });
    $$('#us [data-reset]').forEach(b => b.onclick = async () => { const p = prompt(`Nové heslo pro ${b.dataset.reset} (alespoň 10 znaků):`); if (!p) return; try { await api('users', { method: 'POST', body: { op: 'reset', user: b.dataset.reset, pass: p } }); toast('Heslo nastaveno.'); } catch (x) { toast(x.message, true); } });
  };
  try { draw((await api('users')).users); } catch (e) { $('#us').innerHTML = `<p class="err">${h(e.message)}</p>`; }
  $('#ua').onsubmit = async e => { e.preventDefault(); const f = e.target, er = $('.err', f); er.hidden = true; const v = Object.fromEntries(new FormData(f)); v.admin = !!v.admin; v.op = 'add';
    try { draw((await api('users', { method: 'POST', body: v })).users); f.reset(); toast('Uživatel přidán.'); } catch (x) { er.textContent = x.message; er.hidden = false; } };
}

boot();
})();
