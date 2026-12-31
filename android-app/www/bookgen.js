/* ===== موتور تولید کتاب اندرویدی — نسخه ۳ =====
   خواننده ی حرفه ای: فهرست درختی، زیرفصل ها، پیشرفت مطالعه، نشان ها،
   جستجو، حالت شب/سپیا، اندازه ی قلم، لایت باکس تصویر و آیکون های برداری.
   کتاب ساز اندروید — حمید عزیزی */

function generateBookHTML(p, mode) {
  mode = mode || 'final';
  var L = p.look, L2 = p.look2, F = p.features, M = p.misc || {};

  var chapters = (p.chapters || []).map(function (c) {
    var encLocked = !!(c.locked && F.lock && c.enc);
    return {
      id: c.id, title: c.title, parent: c.parent || null,
      /* در رمزنگاری واقعی، متن خام هرگز وارد فایل کتاب نمی‌شود */
      html: encLocked ? '' : (c.html || ''),
      locked: !!(c.locked && F.lock), pass: encLocked ? '' : (c.password || ''),
      enc: encLocked ? c.enc : null
    };
  });
  if (mode === 'demo') {
    chapters = chapters.map(function (c, i) {
      if (i > 2) { c.html = '<div class="demo-lock">این بخش در نسخه ی دمو قفل است. برای مطالعه ی کامل، نسخه ی اصلی کتاب را تهیه کنید.</div>'; c.enc = null; c.pass = ''; }
      return c;
    });
  }
  /* بلوک های نسخه ۶.۵.۰: فقط وقتی واقعا موجودند CSS/ماژول تزریق می شود تا خروجی کتاب های ساده بیت به بیت مثل قبل بماند */
  var NEU = /bk-(quiz|cardq|note|tl|prog)|class="fnlist"|bk-table/.test(chapters.map(function (c) { return c.html || ''; }).join('\n'));

  var data = {
    title: p.title || p.name, author: p.author || '', version: p.version || '1.0.0',
    desc: p.desc || '', site: p.site || '', email: p.email || '', phone: p.phone || '',
    icon: p.icon || '', click: F.clickSound ? (p.clickSound || '') : '',
    menuStyle: p.menuStyle || 'grid', pass: M.globalPass || '',
    look: L, look2: L2, features: F, chapters: chapters,
    fonts: (Array.isArray(p.fonts) ? p.fonts : []).map(function (f) { return { n: f.n, d: f.d }; }),
    library: F.library ? (p.library || []) : [], products: p.products || '',
    demo: mode === 'demo'
  };
  var json = JSON.stringify(data).replace(/<\//g, '<\\/');

  return '<!DOCTYPE html>\n<html lang="fa" dir="rtl">\n<head>\n<meta charset="utf-8">\n' +
'<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=' + (F.zoom ? 'yes' : 'no') + '">\n' +
'<meta name="theme-color" content="' + L.headerBg + '">\n' +
'<meta name="mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-capable" content="yes">\n' +
'<title>' + escape_(data.title) + '</title>\n<style>\n' + bookCSS(L, L2, data.fonts, NEU, !!F.userNotes, !!F.marks) + XCSS(F) + '</style>\n</head>\n<body' + (F.noimg ? ' class="noimg"' : '') + '>\n' +
(L2 && L2.splash ? splashHTML(data) : '') +
shellHTML(F) +
'<script>\nvar D = ' + json + ';\n' + bookRuntime(NEU, !!F.userNotes) + '\n<\/script>\n</body>\n</html>';
}

/* ---------------- آیکون های برداری ---------------- */
var BICONS = {
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  back: '<path d="M9 6l6 6-6 6"/>',
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  print: '<path d="M6 9V3h12v6"/><path d="M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2"/><rect x="6" y="14" width="12" height="7"/>',
  book: '<path d="M4 5a2 2 0 012-2h12v18H6a2 2 0 01-2-2z"/><path d="M8 3v18"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  moon: '<path d="M21 13a8.5 8.5 0 01-10-10 8.5 8.5 0 1010 10z"/>',
  font: '<path d="M4 20l6-16 6 16M7 14h6"/><path d="M17 20h4"/>',
  mark: '<path d="M6 3h12v18l-6-5-6 5z"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>',
  folder: '<path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 018 0v3"/>',
  next: '<path d="M15 18l-6-6 6-6"/>',
  prev: '<path d="M9 18l6-6-6-6"/>',
  chapter: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/>',
  folderOpen: '<path d="M3 8a2 2 0 012-2h4l2 2h8a2 2 0 012 2H3z"/><path d="M3 8l2 10h14l2-8"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 13a7.7 7.7 0 000-2l2-1.4-2-3.4-2.3 1a7.6 7.6 0 00-1.7-1L14.9 3H9.1l-.5 2.6a7.6 7.6 0 00-1.7 1l-2.3-1-2 3.4 2 1.4a7.7 7.7 0 000 2l-2 1.4 2 3.4 2.3-1a7.6 7.6 0 001.7 1l.5 2.6h5.8l.5-2.6a7.6 7.6 0 001.7-1l2.3 1 2-3.4z"/>',
  play: '<path d="M7 4l12 8-12 8z"/>',
  check: '<path d="M4 12l5 5L20 6"/>'
};
function bicon(k, cls) {
  return '<svg class="ic ' + (cls || '') + '" viewBox="0 0 24 24">' + (BICONS[k] || '') + '</svg>';
}
function escape_(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
    return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c];
  });
}
function shade(hex, p) {
  var m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '#1e7fc4');
  if (!m) return hex;
  var v = [1, 2, 3].map(function (i) { return Math.max(0, Math.min(255, parseInt(m[i], 16) + p)); });
  return '#' + v.map(function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
}

/* ---------------- استایل کتاب ---------------- */
function bookCSS(L, L2, fonts, neu, notes, marks) {
  return [
'*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}',
'#content,#content *{-webkit-user-select:text;user-select:text}',
((fonts && fonts.length) ? fonts.map(function (f) { return "@font-face{font-family:'" + f.n + "';src:url(" + f.d + ")}"; }).join('') : '') +
'html,body{margin:0;padding:0;height:100%;font-family:' + L.font + ',Tahoma,system-ui,sans-serif;direction:rtl;overflow:hidden}',
'.rdtime{display:block;color:var(--mut);font-size:.82em;margin:-4px 0 10px}',
'#toup{position:fixed;bottom:18px;left:16px;z-index:60;width:44px;height:44px;border-radius:50%;border:0;background:rgba(22,32,46,.78);color:#fff;font-size:20px;opacity:0;pointer-events:none;transition:opacity .25s;box-shadow:0 4px 14px rgba(0,0,0,.3)}',
'#toup.on{opacity:1;pointer-events:auto}',
'.noimg #content img{display:none!important}',
((marks) ? [
'.bmk{padding:0 2px;border-radius:3px;cursor:pointer}',
'.bmk.c0{background:#f9f3a8}.bmk.c1{background:#b9e2ff}.bmk.c2{background:#c9f2c3}.bmk.c3{background:#ffd0c2}',
'.bmk-bar{position:fixed;top:0;left:0;right:0;z-index:85;background:#16202e;color:#fff;padding:10px 12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;box-shadow:0 2px 14px rgba(0,0,0,.3)}',
'.bmk-bar button{flex:1;min-width:52px;height:38px;border:0;border-radius:10px;font:inherit;font-size:13px}',
'.bmk-bar .x{flex:0 0 38px;background:#e05252;color:#fff}',
'.bmk-note{position:fixed;bottom:14px;left:10px;right:10px;max-width:420px;margin:auto;background:#fff;color:#16202e;border-radius:14px;box-shadow:0 8px 28px rgba(0,0,0,.22);padding:12px;z-index:80;font-size:14px}',
'.bmk-note textarea{width:100%;border:0;border-top:1px solid #eee;margin-top:8px;padding:6px;font:inherit;min-height:52px;background:none}',
'.dotb{width:14px;height:14px;border-radius:50%;flex:0 0 14px;display:inline-block}',
'.dotb.c0{background:#f9f3a8}.dotb.c1{background:#b9e2ff}.dotb.c2{background:#c9f2c3}.dotb.c3{background:#ffd0c2}',
].join('\n') : '') +
((neu) ? [
'#content .bk-note{border-radius:10px;padding:9px 12px;margin:12px 0;border-right:4px solid}',
'#content .bk-note.tip{background:#eefaf1e6;border-color:#27ae60}#content .bk-note.imp{background:#fdeeeef0;border-color:#e05252}#content .bk-note.ex{background:#eef4fdf0;border-color:#4478c8}#content .bk-note.act{background:#fdf6e9f0;border-color:#d99a2b}',
'#content .bk-note b{display:block;margin-bottom:3px}',
'#content .bk-quiz{border:1.5px dashed rgba(128,145,165,.45);border-radius:12px;padding:11px 13px;margin:12px 0}',
'#content .bk-quiz .qq{font-weight:700;margin:0 0 8px}',
'#content .bk-quiz ol{margin:0;padding-right:22px;list-style:none;counter-reset:q}',
'#content .bk-quiz ol li{padding:7px 10px;margin:5px 0;border:1px solid rgba(128,145,165,.35);border-radius:9px;counter-increment:q;cursor:pointer;position:relative}',
'#content .bk-quiz ol li::before{content:counter(q,persian);position:absolute;right:-22px;top:8px;opacity:.55;font-size:.85em}',
'#content .bk-quiz li.ok{border-color:#27ae60;background:#eefaf1e6}',
'#content .bk-quiz li.no{border-color:#e05252;background:#fdeeeef0}',
'#content .bk-quiz input.clz,#content .bk-quiz input.shz{border:0;border-bottom:1.5px dashed var(--tx);background:none;width:110px;text-align:center;color:var(--tx);font-family:inherit;font-size:.95em;padding:2px}',
'#content .bk-quiz input.ok{border-color:#27ae60}',
'#content .bk-quiz input.no{border-color:#e05252}',
'#content .bk-cardq{border:1.5px solid rgba(128,145,165,.45);border-radius:12px;padding:14px;margin:12px 0;text-align:center;cursor:pointer}',
'#content .bk-cardq .f{font-weight:700}',
'#content .bk-cardq .b{color:#1e9e5a;margin-top:8px;display:none}',
'#content .bk-cardq.flip .b{display:block}',
'#content sup.fn{color:var(--m1);font-weight:700}',

'#content .bk-tl{border:1.5px solid rgba(128,145,165,.4);border-radius:12px;padding:12px;margin:14px 0}',
'#content .bk-tl>b{display:block;margin-bottom:8px}',
'#content .bk-tl ol{list-style:none;margin:0;padding:0;position:relative}',
'#content .bk-tl ol::before{content:"";position:absolute;top:6px;bottom:6px;right:7px;width:2px;background:rgba(128,145,165,.35)}',
'#content .bk-tl li{position:relative;padding:6px 16px 2px 0}',
'#content .bk-tl li::before{content:"";position:absolute;right:2px;top:11px;width:10px;height:10px;border-radius:50%;background:#1e7fc4;border:2px solid #fff}',
'#content .bk-tl li b{margin-left:8px;white-space:nowrap}',
'#content .bk-prog{position:relative;height:24px;border-radius:12px;background:rgba(128,145,165,.25);overflow:hidden;margin:14px 0}',
'#content .bk-prog i{display:block;height:100%;background:#27ae60}',
'#content .bk-prog span{position:absolute;top:0;left:0;right:0;bottom:0;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700}',
'#content .fnlist{border-top:1px dashed rgba(128,145,165,.45);margin-top:14px;padding-top:6px;font-size:.82em;opacity:.9}'
].join('\n') : '') +
(notes ? '#pRead .rnotes-t{margin:18px 0 6px;font-size:.78em;opacity:.65;font-weight:700}' +
'#pRead .rnotes{min-height:96px;border:1.5px dashed rgba(128,145,165,.5);border-radius:12px;padding:10px 12px;outline:none;background:rgba(127,145,165,.08);-webkit-user-select:text;user-select:text}' +
'#pRead .rnotes:empty::before{content:attr(data-ph);opacity:.45}' : '') +
'#content table.bk-table{border-collapse:collapse;width:100%;direction:rtl;margin:12px 0}',
'#content table.bk-table td,#content table.bk-table th{border:1px solid rgba(128,145,165,.45);padding:6px 9px;font-size:.92em}',
'#content table.bk-table th{background:rgba(128,145,165,.18)}',
'body{background:var(--pg);color:var(--tx);font-size:var(--fs);line-height:2.05;display:flex;flex-direction:column}',
':root{--hd:' + L.headerBg + ';--hd2:' + shade(L.headerBg, -22) + ';--hdt:' + L.headerText + ';--pg:' + L.pageBg +
  ';--cd:' + L.contentBg + ';--tx:' + L.textColor + ';--m1:' + L.menuBg + ';--m2:' + L.menuBg2 + ';--mt:' + L.menuText +
  ';--r:' + L.radius + 'px;--fs:' + L.fontSize + 'px;--mut:#7c8ea3}',
'body.night{--pg:#12181f;--cd:#1b232d;--tx:#e6eef7;--m1:#232e3a;--m2:#1a222c;--mt:#dbe7f4;--mut:#8ea0b5}',
'body.sepia{--pg:#f4ecd8;--cd:#fbf5e6;--tx:#4a3b28;--m1:#f0e4c8;--m2:#e6d7b4;--mt:#5b4529;--mut:#8a7css}',
'body.sepia{--mut:#8a7a5f}',
'.ic{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;flex:none}',
/* هدر */
'#hdr{background:linear-gradient(135deg,var(--hd),var(--hd2));color:var(--hdt);display:flex;align-items:center;gap:4px;',
'  padding:calc(10px + env(safe-area-inset-top)) 10px 10px;box-shadow:0 3px 14px rgba(0,0,0,.22);z-index:9;position:relative}',
'#hdr h1{font-size:.95em;margin:0;flex:1;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
'#hdr button{background:rgba(255,255,255,.15);border:0;color:inherit;width:36px;height:36px;border-radius:11px;display:grid;place-items:center}',
'#hdr button:active{background:rgba(255,255,255,.34)}',
'#prog{height:4px;background:rgba(255,255,255,.22)}',
'#prog i{display:block;height:100%;background:linear-gradient(90deg,#fff,rgba(255,255,255,.7));width:0;transition:width .45s cubic-bezier(.3,.8,.3,1);box-shadow:0 0 8px rgba(255,255,255,.6)}',
/* بدنه */
'#main{flex:1;overflow:auto;-webkit-overflow-scrolling:touch;padding:12px 12px calc(14px + env(safe-area-inset-bottom))' +
  (L2 && L2.bgImage ? ';background:url(' + L2.bgImage + ') center/cover fixed' : '') + '}',
'.pane{display:none;animation:fade .25s both}.pane.on{display:block}',
'@keyframes fade{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}',
/* کارت منو */
'.menu{display:grid;gap:10px}',
'.menu.grid{grid-template-columns:1fr 1fr}.menu.list{grid-template-columns:1fr}',
'.card{background:linear-gradient(145deg,var(--m1),var(--m2));color:var(--mt);border-radius:var(--r);padding:14px 12px;',
'  display:flex;align-items:center;gap:10px;box-shadow:0 3px 10px rgba(0,0,0,.12);border:1px solid rgba(0,0,0,.05);position:relative;overflow:hidden}',
'.menu.grid .card{flex-direction:column;text-align:center;padding:16px 10px}',
'.card{transition:transform .16s,box-shadow .16s}',
'.card:before{content:"";position:absolute;top:0;right:0;width:3px;height:100%;background:linear-gradient(var(--hd),var(--hd2));opacity:.55}',
'.menu.grid .card:before{width:100%;height:3px}',
'.card:active{transform:scale(.975);box-shadow:0 1px 5px rgba(0,0,0,.12)}',
'.card .t{flex:1;font-weight:700;font-size:.94em;line-height:1.7}',
'.card .s{font-size:.72em;opacity:.75;display:block;font-weight:400}',
'.card .ic{opacity:.85}',
'.card{animation:cardIn .32s both}',
    '@keyframes aFade{from{opacity:0}to{opacity:1}}',
    '@keyframes aUp{from{opacity:0;transform:translateY(26px)}to{opacity:1;transform:none}}',
    '@keyframes aRight{from{opacity:0;transform:translateX(38px)}to{opacity:1;transform:none}}',
    '@keyframes aZoom{from{opacity:0;transform:scale(.92)}to{opacity:1;transform:none}}',
    '@keyframes aFlip{from{opacity:0;transform:perspective(900px) rotateY(-65deg)}to{opacity:1;transform:none}}',
    '@keyframes aRot{from{opacity:0;transform:rotate(-4deg) scale(.97)}to{opacity:1;transform:none}}',
    '@keyframes aBounce{0%{opacity:0;transform:translateY(-20px)}55%{opacity:1;transform:translateY(7px)}75%{transform:translateY(-3px)}100%{transform:none}}',
    '@keyframes aBlur{from{opacity:0;filter:blur(9px)}to{opacity:1;filter:blur(0)}}',
    '@keyframes aDrop{0%{opacity:0;transform:translateY(-44px)}60%{opacity:1;transform:translateY(9px)}80%{transform:translateY(-4px)}100%{transform:none}}',
    '.panim{animation:aFade .4s ease both}.panim.none{animation:none}',
    '.panim.fadeIn{animation:aFade .4s ease both}.panim.slideUp{animation:aUp .42s cubic-bezier(.2,.8,.3,1) both}',
    '.panim.slideRight{animation:aRight .42s cubic-bezier(.2,.8,.3,1) both}.panim.zoomIn{animation:aZoom .38s ease both}',
    '.panim.flip{animation:aFlip .5s cubic-bezier(.2,.8,.35,1) both}.panim.rotate{animation:aRot .45s ease both}',
    '.panim.bounce{animation:aBounce .55s ease both}.panim.blur{animation:aBlur .5s ease both}.panim.drop{animation:aDrop .5s ease both}',
'@keyframes cardIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}',
'.card .num{position:absolute;top:8px;right:10px;font-size:.62em;font-weight:800;opacity:.45}',
'.menu.grid .card{padding-top:20px}',
'.card.done:after{content:"";position:absolute;top:0;left:0;width:0;height:0;border-top:22px solid rgba(16,185,129,.85);border-left:22px solid transparent}',
/* عنوان بخش */
'.sec{display:flex;align-items:center;gap:8px;margin:14px 4px 8px;color:var(--mut);font-size:.78em;font-weight:700}',
'.sec:after{content:"";flex:1;height:1px;background:currentColor;opacity:.25}',
/* هیرو */
/* کارت ادامه ی مطالعه */
'.resume{width:100%;display:flex;align-items:center;gap:11px;background:linear-gradient(135deg,var(--hd),var(--hd2));',
'  color:var(--hdt);border:0;border-radius:calc(var(--r) + 4px);padding:14px 15px;margin:2px 0 4px;font-family:inherit;',
'  box-shadow:0 8px 22px rgba(0,0,0,.20);text-align:right;position:relative;overflow:hidden}',
'.resume:before{content:"";position:absolute;inset:0;background:radial-gradient(120px 60px at 90% -10%,rgba(255,255,255,.28),transparent)}',
'.resume:active{transform:scale(.985)}',
'.resume .t{flex:1;min-width:0}',
'.resume small{display:block;font-size:.68em;opacity:.85;letter-spacing:.3px}',
'.resume b{display:block;font-size:.95em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
/* هیرو درباره */
'.hero{background:linear-gradient(135deg,var(--hd),var(--hd2));color:var(--hdt);border-radius:calc(var(--r) + 4px);',
'  padding:16px;margin-bottom:12px;box-shadow:0 6px 20px rgba(0,0,0,.18);display:flex;gap:12px;align-items:center}',
'.hero img{width:60px;height:60px;border-radius:16px;object-fit:cover;flex:none;box-shadow:0 4px 12px #0003}',
'.hero b{font-size:1.05em;display:block}.hero small{opacity:.85;font-size:.76em}',
/* محتوا */
'#content{background:var(--cd);border-radius:var(--r);padding:16px;box-shadow:0 2px 10px rgba(0,0,0,.08)}',
'#content h2{margin:0 0 12px;font-size:1.16em;color:var(--hd);display:flex;align-items:center;gap:8px}',
'body.night #content h2{color:#7fb6e8}',
'#content img{max-width:100%;height:auto;border-radius:10px;display:block;margin:10px auto}',
'#content video,#content audio{max-width:100%;border-radius:10px;margin:8px 0}',
'#content .bk-item{margin:10px auto;padding:2px 0;text-align:center}',
'#content a{color:#2b7fd4}',
'#content p{margin:.6em 0}',
/* --- تایپوگرافی حرفه ای --- */
'#content{max-width:760px;margin:0 auto}',
'#content h2{position:relative;padding-bottom:10px;border-bottom:1px solid rgba(128,145,165,.20);font-weight:800;letter-spacing:-.2px}',
'#content h2:after{content:"";position:absolute;bottom:-1px;right:0;width:56px;height:3px;border-radius:3px;background:linear-gradient(90deg,var(--hd),var(--hd2))}',
'#content h3,#content h4{color:var(--hd);margin:1.1em 0 .4em;font-size:1.02em}',
'body.night #content h3,body.night #content h4{color:#7fb6e8}',
'#content p{margin:.7em 0;text-align:justify;text-justify:inter-word}',
'#content blockquote{margin:1em 0;padding:10px 14px;border-right:3px solid var(--hd);background:var(--m1);color:var(--mt);border-radius:0 12px 12px 0;font-size:.94em}',
'#content ul,#content ol{padding-right:1.3em;margin:.6em 0}',
'#content li{margin:.25em 0}',
'#content table{width:100%;border-collapse:collapse;margin:1em 0;font-size:.9em}',
'#content th,#content td{border:1px solid rgba(128,145,165,.28);padding:7px 9px;text-align:right}',
'#content th{background:var(--m1);color:var(--mt);font-weight:700}',
'#content hr{border:0;height:1px;background:linear-gradient(90deg,transparent,rgba(128,145,165,.5),transparent);margin:1.4em 0}',
'#content img{box-shadow:0 4px 16px rgba(10,25,50,.16)}',
'#content a{color:var(--hd);text-decoration:none;border-bottom:1px dashed currentColor}',
'body.night #content a{color:#7fb6e8}',
'mark.hl{background:linear-gradient(180deg,transparent 55%,#ffe27a 55%);color:inherit;padding:0 2px;border-radius:3px}',
'mark.hl.cur{background:#ffd54a;box-shadow:0 0 0 3px rgba(255,213,74,.35);animation:pulse 1.2s ease-out 2}',
'@keyframes pulse{0%{box-shadow:0 0 0 0 rgba(255,213,74,.7)}100%{box-shadow:0 0 0 10px rgba(255,213,74,0)}}',
'body.night mark.hl{background:linear-gradient(180deg,transparent 55%,rgba(255,213,74,.5) 55%);color:#fff}',
'.demo-lock{background:#fff4e5;color:#a15c00;border:1px dashed #e0a458;padding:12px;border-radius:12px;text-align:center}',
/* زیرفصل ها */
'.subs{margin-top:16px;border-top:1px dashed rgba(128,145,165,.35);padding-top:12px}',
'.subs h3{font-size:.86em;color:var(--mut);margin:0 0 8px;display:flex;align-items:center;gap:6px}',
'.bk-file{display:inline-flex;align-items:center;gap:6px;background:var(--m1);color:var(--hd);padding:7px 12px;border-radius:12px;text-decoration:none;font-size:.92em;font-weight:700}',
'.bk-pdf{border:1px solid rgba(128,145,165,.25);border-radius:14px;overflow:hidden;margin:14px 0}',
'.bk-pdf-h{background:linear-gradient(135deg,#dc2626,#f97316);color:#fff;padding:9px 13px;font-size:.9em;font-weight:700}',
'.bk-pdf-p{margin:10px;text-align:center}',
'.bk-pdf-p img{max-width:100%;border-radius:8px;box-shadow:0 3px 12px rgba(0,0,0,.15)}',
'.bk-pdf-p figcaption{font-size:.78em;opacity:.65;margin-top:5px}',
'.sub-item{display:flex;align-items:center;gap:9px;background:var(--cd);border:1px solid rgba(128,145,165,.22);',
'  border-radius:12px;padding:11px 12px;margin-bottom:7px;color:var(--tx);font-size:.9em}',
'.sub-item{transition:background .15s,transform .15s;box-shadow:0 1px 5px rgba(10,25,50,.06)}',
'.sub-item:active{background:var(--m1);transform:scale(.985)}',
'.sub-item .n{width:24px;height:24px;border-radius:8px;background:linear-gradient(var(--hd),var(--hd2));color:#fff;',
'  display:grid;place-items:center;font-size:.72em;flex:none}',
/* پیمایش */
'.nav2{display:flex;gap:8px;margin-top:14px}',
'.nav2{position:sticky;bottom:0;padding-top:10px;background:linear-gradient(to top,var(--pg) 55%,transparent)}',
'.nav2 button{flex:1;background:var(--cd);border:1px solid rgba(128,145,165,.25);color:var(--tx);border-radius:14px;',
'  padding:12px 10px;display:flex;align-items:center;justify-content:center;gap:6px;font-family:inherit;font-size:.85em;font-weight:700;',
'  box-shadow:0 2px 8px rgba(10,25,50,.08);transition:transform .15s}',
'.nav2 button:active:not(:disabled){transform:translateY(2px)}',
'.nav2 button:disabled{opacity:.4}',
/* فهرست کشویی */
'#toc{position:fixed;inset:0;z-index:20;pointer-events:none}',
'#toc.on{pointer-events:auto}',
'#toc .sc{position:absolute;inset:0;background:rgba(8,18,32,.55);opacity:0;transition:.22s}',
'#toc.on .sc{opacity:1}',
'#toc .pn{position:absolute;top:0;right:0;bottom:0;width:280px;max-width:84%;background:var(--cd);transform:translateX(100%);',
'  transition:transform .26s cubic-bezier(.3,.8,.3,1);overflow:auto;box-shadow:-6px 0 24px rgba(0,0,0,.3)}',
'#toc.on .pn{transform:none}',
'#toc .th{background:linear-gradient(135deg,var(--hd),var(--hd2));color:var(--hdt);padding:calc(16px + env(safe-area-inset-top)) 14px 16px}',
'#toc .th b{font-size:1em}#toc .th small{opacity:.85;font-size:.75em}',
'.tocitem{display:flex;align-items:center;gap:8px;padding:11px 14px;border-bottom:1px solid rgba(128,145,165,.16);font-size:.88em;color:var(--tx)}',
'.tocitem.lvl1{padding-right:34px;font-size:.83em;opacity:.92}',
'.tocitem.cur{background:var(--m1);color:var(--mt);font-weight:700}',
'.tocitem .ic{width:18px;height:18px;opacity:.7}',
/* لیست ها */
'.row{display:flex;align-items:center;gap:10px;background:var(--cd);border-radius:14px;padding:12px;margin-bottom:8px;color:var(--tx);font-size:.88em;',
'  box-shadow:0 2px 8px rgba(10,25,50,.07);border:1px solid rgba(128,145,165,.14);transition:transform .15s}',
'.row:active{transform:scale(.985)}',
'.row mark{background:#ffe27a;border-radius:3px;padding:0 2px}',
'.row b{flex:1;font-weight:500;word-break:break-word}',
'.row small{color:var(--mut);font-size:.8em}',
/* جستجو */
'#q{width:100%;padding:12px 14px;border:1.5px solid rgba(128,145,165,.3);border-radius:14px;font-family:inherit;',
'  background:var(--cd);color:var(--tx);font-size:.92em;margin-bottom:10px}',
'mark{background:#ffe08a;color:#4a3b00;border-radius:3px;padding:0 2px}',
/* دیالوگ */
'.dlg{position:fixed;inset:0;background:rgba(8,18,32,.6);display:grid;place-items:center;z-index:40;padding:22px}',
'.dlg .bx{background:var(--cd);border-radius:18px;padding:18px;width:100%;max-width:320px;box-shadow:0 12px 40px #0006;animation:pop .2s both}',
'@keyframes pop{from{transform:scale(.92);opacity:0}to{transform:none;opacity:1}}',
'.dlg h4{margin:0 0 10px;font-size:.98em;display:flex;align-items:center;gap:8px}',
'.dlg input{width:100%;padding:11px;border:1.5px solid rgba(128,145,165,.3);border-radius:12px;background:var(--pg);color:var(--tx);font-family:inherit}',
'.dlg .bt{display:flex;gap:8px;margin-top:14px}',
'.btn{flex:1;padding:11px;border-radius:12px;border:1px solid rgba(128,145,165,.3);background:var(--pg);color:var(--tx);font-family:inherit;font-weight:700;font-size:.86em}',
'.btn.p{background:linear-gradient(135deg,var(--hd),var(--hd2));color:var(--hdt);border-color:transparent}',
/* تنظیمات */
'.setrow{display:flex;align-items:center;gap:10px;padding:11px 2px;border-bottom:1px solid rgba(128,145,165,.18);font-size:.88em}',
'.setrow .g{flex:1}',
'.chips{display:flex;gap:6px;flex-wrap:wrap}',
'.chip{padding:7px 13px;border-radius:20px;border:1.5px solid rgba(128,145,165,.3);background:var(--pg);color:var(--tx);font-family:inherit;font-size:.82em}',
'.chip.on{background:linear-gradient(135deg,var(--hd),var(--hd2));color:var(--hdt);border-color:transparent;font-weight:700}',
/* لایت باکس و توست */
'#lb{position:fixed;inset:0;background:#000d;display:none;place-items:center;z-index:50;padding:14px}',
'#lb.on{display:grid}#lb img{max-width:100%;max-height:100%;border-radius:10px}',
/* صفحه ی جستجو */
'#q{width:100%;padding:13px 15px;border-radius:16px;border:1px solid rgba(128,145,165,.3);background:var(--cd);color:var(--tx);',
'  font-family:inherit;font-size:.9em;margin-bottom:12px;box-shadow:0 3px 12px rgba(10,25,50,.07)}',
'#q:focus{outline:0;border-color:var(--hd);box-shadow:0 0 0 3px rgba(60,120,200,.16)}',
/* دیالوگ تنظیمات */
'.dlg .bx{border-radius:22px;box-shadow:0 20px 50px rgba(5,15,35,.35);animation:dlgPop .24s cubic-bezier(.2,.9,.3,1.1) both}',
'@keyframes dlgPop{from{opacity:0;transform:translateY(16px) scale(.96)}to{opacity:1;transform:none}}',
'.dlg h4{display:flex;align-items:center;gap:8px;color:var(--hd)}',
'body.night .dlg h4{color:#7fb6e8}',
'.setrow{transition:background .15s}',
'.setrow:active{background:var(--m1)}',
'.chip{transition:transform .14s}.chip:active{transform:scale(.94)}',
/* فهرست کشویی */
'.tocitem{transition:background .15s}',
'.tocitem:active{background:var(--m1)}',
'#tst{position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#15243ae6;color:#fff;padding:10px 18px;',
'  border-radius:22px;font-size:.8em;z-index:60;opacity:0;transition:.25s;pointer-events:none}',
'#tst.on{opacity:1}',
/* اسپلش */
'#splash{position:fixed;inset:0;background:linear-gradient(150deg,var(--hd),var(--hd2));color:#fff;display:flex;',
'  flex-direction:column;align-items:center;justify-content:center;gap:14px;z-index:80;text-align:center;transition:opacity .5s}',
'#splash img{width:104px;height:104px;border-radius:26px;box-shadow:0 10px 30px #0005}',
'#splash .ring{width:34px;height:34px;border:3px solid rgba(255,255,255,.35);border-top-color:#fff;border-radius:50%;animation:sp .8s linear infinite}',
'@keyframes sp{to{transform:rotate(360deg)}}',
'.fab{position:fixed;bottom:calc(18px + env(safe-area-inset-bottom));left:16px;width:50px;height:50px;border-radius:50%;',
'  background:linear-gradient(135deg,var(--hd),var(--hd2));color:var(--hdt);border:0;box-shadow:0 6px 18px rgba(0,0,0,.3);display:grid;place-items:center;z-index:8}'
  ].join('\n') + '\n';
}

function splashHTML(d) {
  return '<div id="splash">' + bicon('book') +
    '<h2 style="margin:0">' + escape_(d.title) + '</h2>' +
    '<div style="opacity:.85;font-size:.85em">' + escape_((d.look2 && d.look2.splashText) || '') + '</div>' +
    '<div class="ring"></div></div>\n';
}

function XCSS(F) {
  if (!(F.fontFamily || F.lineH || F.justify || F.pageW || F.animOff || F.autoscroll || F.brightness || F.immersive || F.tocSearch || F.tocNum || F.statsCard || F.randomBtn || F.searchNav || F.printAll)) return '';
  return '\n/* ---- امکانات ۶.۱۱.۰ ---- */\n' +
    (F.lineH ? '#content{line-height:var(--lh,1.9)}\n' : '') +
    'body.jst #content p{text-align:justify}\n' +
    'body.pw1 #content{max-width:660px;margin:0 auto}\n' +
    'body.pw2 #content{max-width:500px;margin:0 auto}\n' +
    'body.noanim .panim,body.noanim .card,body.noanim .resume{animation:none!important}\n' +
    (F.immersive ? '#hdr{transition:transform .28s ease}body.imm #hdr{transform:translateY(-110%)}\n' : '') +
    (F.brightness ? '#bright{position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:95}\n' : '') +
    (F.tocNum ? '.num2{display:inline-block;min-width:30px;opacity:.5;font-size:.78em;direction:ltr;text-align:center}\n' : '') +
    (F.tocSearch ? '#tocQ{width:calc(100% - 28px);margin:6px 14px 2px;border:1.5px solid rgba(128,145,165,.35);border-radius:10px;background:transparent;color:var(--tx);padding:8px 12px;font:inherit;font-size:13px;outline:0}\n' : '') +
    (F.statsCard ? '.statcard{display:flex;align-items:center;gap:12px;background:linear-gradient(135deg,var(--hd),var(--hd2));color:var(--hdt);border-radius:16px;padding:14px;margin:10px 0 4px;box-shadow:0 8px 22px rgba(0,0,0,.15)}\n.statcard .pc{font-size:26px;font-weight:800;direction:ltr}\n.statcard small{opacity:.85;display:block;font-size:.72em;margin-top:2px}\n' : '') +
    (F.searchNav ? '.qnav{display:flex;gap:8px;align-items:center;margin:4px 0 8px;color:var(--mut);font-size:.85em}\n' : '') +
    (F.printAll ? '#printAll{display:none}\n@media print{body.prnt>*{display:none!important}body.prnt>#printAll{display:block!important}#printAll h2{page-break-before:always;margin:0 0 10px}#printAll h2:first-of-type{page-break-before:avoid}}\n' : '');
}

function shellHTML(F) {
  var btn = function (id, ic, t) { return '<button id="' + id + '" title="' + t + '">' + bicon(ic) + '</button>'; };
  return [
'<div id="hdr">',
'  ' + btn('bBack', 'back', 'بازگشت'),
'  <h1 id="ttl"></h1>',
  (F.search ? '  ' + btn('bSearch', 'search', 'جستجو') : ''),
  (F.marks ? '  ' + btn('bMark2', 'mark', 'هایلایت') : ''),
'  ' + btn('bToc', 'list', 'فهرست'),
'  ' + btn('bMenu', 'settings', 'تنظیمات'),
'</div>',
'<div id="prog"><i></i></div>',
'<div id="main">',
'  <div id="pHome" class="pane on"></div>',
'  <div id="pRead" class="pane"></div>',
'  <div id="pSearch" class="pane"><input id="q" placeholder="جستجو در متن کتاب..."><div id="sres"></div></div>',
'  <div id="pMarks" class="pane"></div>',
'  <div id="pAbout" class="pane"></div>',
'</div>',
'<div id="toc"><div class="sc"></div><div class="pn"><div class="th"><b id="tocT"></b><small id="tocS"></small></div>' +
    (F.tocSearch ? '<input id="tocQ" placeholder="جستجوی فصل ...">' : '') + '<div id="tocL"></div></div></div>',
'<div id="lb"><img></div>',
    (F.brightness ? '<div id="bright"></div>' : ''),
'<div id="tst"></div>',
'<audio id="clk"></audio>'
  ].join('\n') + '\n';
}

/* ---------------- زمان اجرا ---------------- */
function bookRuntime(neu, notes) {
  return String(BOOK_RUNTIME).replace(/^function\s+BOOK_RUNTIME\s*\(\)\s*\{/, '').replace(/\}\s*$/, '') +
    '\nvar ICONS = ' + JSON.stringify(BICONS) + ';\nBoot();' +
    (neu ?
    '\n;(function(){function nrm(s){return String(s||"").replace(/\s+/g," ").replace(/[يى]/g,"ی").replace(/ك/g,"ک").trim();}' +
    'document.addEventListener("click",function(e){var q=e.target.closest(".bk-quiz"),li,card;' +
    'if(q){li=e.target.closest("li");' +
    'if(li&&li.parentNode&&li.parentNode.tagName==="OL"&&!li.querySelector("input")){' +
    'var a=q.getAttribute("data-a"),ty=q.getAttribute("data-ty");' +
    'if(ty==="mc"||ty==="tf"){var k=[].indexOf.call(li.parentNode.children,li);var ok=(ty==="tf")?((+a===1&&k===0)||(+a===0&&k===1)): (+a===k);' +
    '[].forEach.call(li.parentNode.children,function(x){x.classList.remove("ok","no")});li.classList.add(ok?"ok":"no");}}' +
    'if(e.target.classList&&e.target.classList.contains("shz")){e.target.classList.remove("ok","no");e.target.classList.add(nrm(e.target.value)===nrm(decodeURIComponent(q.getAttribute("data-a")||""))?"ok":"no");}' +
    'if(e.target.classList&&e.target.classList.contains("clz")){e.target.classList.remove("ok","no");' +
    'var ans=decodeURIComponent(q.getAttribute("data-a")||"").split("|");var ins=q.querySelectorAll(".clz");var kk=[].indexOf.call(ins,e.target);' +
    'e.target.classList.add(nrm(e.target.value)===nrm(ans[kk]||"")?"ok":"no");}}' +
    'if((card=e.target.closest(".bk-cardq")))card.classList.toggle("flip");});})();' : '') +
    (notes ?
    '\n;(function(){var o=B.open;B.open=function(id){o(id);setTimeout(function(){' +
    'var rd=document.getElementById("pRead");if(!rd||rd.querySelector(".rnotes"))return;' +
    'var has=false;D.chapters.forEach(function(c){if(c.id===id)has=true;});if(!has)return;' +
    'var k="bm.note."+id+"."+(D.title||"b");var sv="";try{sv=localStorage.getItem(k)||""}catch(e){}' +
    'var t=document.createElement("div");t.className="rnotes-t";t.textContent="\u270d\u06cc\u0627\u062f\u062f\u0627\u0634\u062a \u0634\u0645\u0627 \u0631\u0648\u06cc \u0627\u06cc\u0646 \u0628\u062e\u0634 (\u062e\u0648\u062f\u06a9\u0627\u0631 \u0630\u062e\u06cc\u0631\u0647 \u0645\u06cc \u0634\u0648\u062f)";' +
    'var box=document.createElement("div");box.className="rnotes";box.contentEditable="true";box.setAttribute("data-ph","\u06cc\u0627\u062f\u062f\u0627\u0634\u062a \u062e\u0648\u062f \u0631\u0627 \u0627\u06cc\u0646\u062c\u0627 \u0628\u0646\u0648\u06cc\u0633\u06cc\u062f...");box.textContent=sv;' +
    'box.oninput=function(){try{localStorage.setItem(k,box.textContent)}catch(e){}};' +
    'rd.appendChild(t);rd.appendChild(box);},60);};})();' : '');
}

function BOOK_RUNTIME() {
  var S = {
    cur: null, stack: [], read: {}, marks: [], fs: 0, theme: 'light', last: null, H: {}, sc: {},
    ff: 0, lh: 0, jst: 0, pw: 0, an: 1, asv: 0, br: 100, wk: 0, tt: 0, td: '', tdv: 0
  };
  var K = 'bk_' + (D.title || 'book').replace(/\s/g, '_');

  function $(s) { return document.querySelector(s); }
  function E(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function icon(k, cls) { return '<svg class="ic ' + (cls || '') + '" viewBox="0 0 24 24">' + (ICONS[k] || '') + '</svg>'; }
  function save() { try { localStorage.setItem(K, JSON.stringify({ read: S.read, marks: S.marks, fs: S.fs, theme: S.theme, last: S.last, H: S.H, sc: S.sc, ff: S.ff, lh: S.lh, jst: S.jst, pw: S.pw, an: S.an, asv: S.asv, br: S.br, wk: S.wk, tt: S.tt, td: S.td, tdv: S.tdv })); } catch (e) { } }
  function load() {
    try {
      var o = JSON.parse(localStorage.getItem(K) || '{}');
      S.read = o.read || {}; S.marks = o.marks || []; S.fs = o.fs || 0; S.theme = o.theme || 'light'; S.last = o.last || null; S.H = o.H || {}; S.sc = o.sc || {};
      S.ff = o.ff || 0; S.lh = o.lh || 0; S.jst = o.jst || 0; S.pw = o.pw || 0; S.an = o.an === 0 ? 0 : 1; S.asv = o.asv || 0; S.br = o.br || 100; S.wk = o.wk || 0; S.tt = o.tt || 0; S.td = o.td || ''; S.tdv = o.tdv || 0;
    } catch (e) { }
  }
  function toast(m) {
    var t = $('#tst'); t.textContent = m; t.classList.add('on');
    clearTimeout(t._t); t._t = setTimeout(function () { t.classList.remove('on'); }, 1900);
  }
  function click() { var a = $('#clk'); if (a && a.src) { try { a.currentTime = 0; a.play(); } catch (e) { } } if (D.features.vibrate && navigator.vibrate) { try { navigator.vibrate(12); } catch (e) { } } }

  /* ---- ساختار درختی ---- */
  function kids(id) { return D.chapters.filter(function (c) { return (c.parent || null) === (id || null); }); }
  function byId(id) { for (var i = 0; i < D.chapters.length; i++) if (D.chapters[i].id === id) return D.chapters[i]; return null; }
  function flat() {
    var out = [];
    (function walk(pid, depth) {
      kids(pid).forEach(function (c) { c._d = depth; out.push(c); walk(c.id, depth + 1); });
    })(null, 0);
    return out;
  }
  function plain(h) { return String(h || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); }
  function hasBody(c) { return plain(c.html).length > 0 || /<(img|video|audio|iframe)/i.test(c.html || ''); }

  /* ---- نمایش ---- */
  function show(pane) {
    ['pHome', 'pRead', 'pSearch', 'pMarks', 'pAbout'].forEach(function (id) {
      $('#' + id).classList.toggle('on', id === pane);
    });
    $('#bBack').style.visibility = pane === 'pHome' ? 'hidden' : 'visible';
    $('#main').scrollTop = 0;
  }
  function progress() {
    var total = D.chapters.length || 1, done = Object.keys(S.read).length;
    var pc = Math.min(100, Math.round(done * 100 / total));
    $('#prog i').style.width = pc + '%';
    return pc;
  }

  /* ===== تاریخچه ی صفحه ها برای دکمه ی بازگشت ===== */
  var HIST = [], NB = false;
  function pushView(d) {
    if (NB) return;
    var t = HIST[HIST.length - 1];
    if (t && t.v === d.v && t.id === d.id) return;
    HIST.push(d);
    if (HIST.length > 80) HIST.shift();
  }
  function gotoView(d) {
    NB = true;
    try {
      if (d.v === 'read') open(d.id, true);
      else if (d.v === 'marks') marks();
      else if (d.v === 'about') about();
      else if (d.v === 'search') { $('#ttl').textContent = 'جستجو'; show('pSearch'); }
      else home();
    } catch (e) { NB = false; home(); }
    NB = false;
  }

  function home() {
    S.cur = null; S.stack = [];
    pushView({ v: 'home' });
    progress();
    var list = kids(null);
    var h = '';
    if (D.features.statsCard) {
      var pc0 = progress(), dn0 = Object.keys(S.read).length;
      h += '<div class="statcard"><span class="pc">' + faD(pc0) + '٪</span><span style="flex:1"><b>پیشرفت مطالعه</b>' +
        '<small>' + faD(dn0) + ' فصل از ' + faD(D.chapters.length) + ' خوانده شده' +
        (D.features.readTimer && S.tt ? ' • ' + fmtT(S.tt) + ' مطالعه' : '') + '</small></span></div>';
    }

    if (S.last && byId(S.last)) {
      var lc = byId(S.last);
      h += '<button class="resume" onclick="B.open(' + S.last + ')">' + icon('play') +
        '<span class="t"><small>ادامه ی مطالعه — ' + progress() + '٪ خوانده شده</small><b>' + E(lc.title) + '</b></span>' + icon('back') + '</button>';
    }
    if (D.features.randomBtn) h += '<button class="resume" onclick="B.random()">' + icon('play') +
      '<span class="t"><small>مطالعه ی تصادفی</small><b>یک فصل تصادفی را برای من باز کن</b></span>' + icon('back') + '</button>';
    h += '<div class="sec">' + icon('list') + 'فهرست مطالب</div>';
    h += '<div class="menu ' + (D.menuStyle === 'list' ? 'list' : 'grid') + '">' + list.map(function (c, i) { return cardHTML(c, i); }).join('') + '</div>';

    $('#pHome').innerHTML = h;
    $('#ttl').textContent = D.title;
    show('pHome');
  }

  function cardHTML(c, i) {
    var k = kids(c.id).length;
    return '<button class="card' + (S.read[c.id] ? ' done' : '') + '" style="animation-delay:' + Math.min(i || 0, 12) * 35 + 'ms" onclick="B.open(' + c.id + ')">' +
      (typeof i === 'number' ? '<span class="num">' + (i + 1) + '</span>' : '') +
      icon(c.locked ? 'lock' : (k ? 'folderOpen' : 'chapter')) +
      '<span class="t">' + E(c.title) +
      (k ? '<span class="s">' + k + ' زیر بخش</span>' : '') + '</span></button>';
  }

  /* ---- باز کردن سرفصل ---- */
  function open(id, skipPass, hl) {
    var c = byId(id); if (!c) return;
    S.hl = hl || '';
    click();
    if (c.locked && (c.pass || c.enc) && !skipPass) { askPass(c); return; }
    S.cur = c.id; S.last = c.id; S.read[c.id] = 1; save();
    pushView({ v: 'read', id: c.id });
    var sub = kids(c.id);
    var anim = (D.look && D.look.animation) ? String(D.look.animation).replace(/[^a-zA-Z]/g, '') : 'fadeIn';
    if (anim !== 'none' && !/^(fadeIn|slideUp|slideRight|zoomIn|flip|rotate|bounce|blur|drop)$/.test(anim)) anim = 'fadeIn';
    if (D.features.flip) anim = 'flip';
    var wrds = ((plain(c.html) || '').match(/\S+/g) || []).length;
    var mins = Math.max(1, Math.ceil(wrds / 180));
    var h = '<div id="content" class="panim ' + anim + '"><h2>' + icon('chapter') + '<span>' + E(c.title) + '</span></h2>' +
      '<small class="rdtime">⏱ حدود ' + mins + ' دقیقه مطالعه' + (D.features.wordCount ? ' • ' + faD(wrds) + ' واژه' : '') + '</small>';
    if (hasBody(c)) h += c.html;
    else if (!sub.length) h += '<p style="color:var(--mut)">محتوایی برای این بخش ثبت نشده است.</p>';

    if (sub.length) {
      h += '<div class="subs">' +
        sub.map(function (s, i) {
          return '<button class="sub-item" onclick="B.open(' + s.id + ')"><span class="n">' + (i + 1) + '</span>' +
            (s.locked ? icon('lock') : '') + '<b style="flex:1;text-align:right;font-weight:600">' + E(s.title) + '</b>' +
            icon('back') + '</button>';
        }).join('') + '</div>';
    }
    h += '</div>';

    var order = flat(), idx = -1;
    order.forEach(function (x, i) { if (x.id === c.id) idx = i; });
    var prev = idx > 0 ? order[idx - 1] : null, next = idx >= 0 && idx < order.length - 1 ? order[idx + 1] : null;
    h += '<div class="nav2">' +
      '<button ' + (prev ? 'onclick="B.open(' + prev.id + ')"' : 'disabled') + '>' + icon('next') + 'قبلی</button>' +
      (D.features.bookmark ? '<button onclick="B.mark()">' + icon('mark') + (S.marks.indexOf(c.id) > -1 ? 'نشان شده' : 'نشان') + '</button>' : '') +
      (D.features.copy !== false ? '<button onclick="B.copy()" title="کپی متن">' + icon('copy') + '</button>' : '') +
      (D.features.share ? '<button onclick="B.share()">' + icon('share') + '</button>' : '') +
      (next ? '<button onclick="B.open(' + next.id + ')">بعدی' + icon('prev') + '</button>' :
        (D.features.finishPage ? '<button onclick="B.finish()">پایان کتاب 🎉</button>' : '<button disabled>بعدی' + icon('prev') + '</button>')) + '</div>';

    h += '<button id="toup" aria-label="رفتن به بالای فصل">↑</button>';
    $('#pRead').innerHTML = h;
    var pcx = progress();
    $('#ttl').textContent = c.title + (D.features.hdrProgress ? ' — ' + faD(pcx) + '٪' : '');
    show('pRead');
    applyDisp();
    bindImages();
    if (S.hl) highlight(S.hl);
    if (D.features.marks) applySavedMarks();
    var mn = $('#main');
    if (mn) {
      if (S.sc && S.sc[c.id]) mn.scrollTop = S.sc[c.id];    /* ادامه از همان جای فصل */
      mn.onscroll = function () {
        var up = document.getElementById('toup');
        if (up) up.classList.toggle('on', this.scrollTop > 500);
        if (D.features.immersive) {
          var ly = this._ly || 0;
          document.body.classList.toggle('imm', this.scrollTop > ly + 6 && this.scrollTop > 90);
          if (Math.abs(this.scrollTop - ly) > 6) this._ly = this.scrollTop;
        }
        var self = this;
        clearTimeout(this._sct);
        this._sct = setTimeout(function () {
          if (S.cur != null) { S.sc = S.sc || {}; S.sc[S.cur] = self.scrollTop; save(); }
        }, 600);
      };
    }
  }

  function bindImages() {
    Array.prototype.forEach.call(document.querySelectorAll('#content img'), function (im) {
      im.onclick = function () { $('#lb img').src = im.src; $('#lb').classList.add('on'); };
    });
  }

  function askPass(c) {
    var d = document.createElement('div');
    d.className = 'dlg';
    d.innerHTML = '<div class="bx"><h4>' + icon('lock') + 'این بخش رمز دارد</h4>' +
      '<input id="pw" type="password" placeholder="رمز عبور را وارد کنید">' +
      '<div class="bt"><button class="btn" id="no">انصراف</button><button class="btn p" id="ok">تأیید</button></div></div>';
    document.body.appendChild(d);
    d.querySelector('#no').onclick = function () { d.remove(); };
    d.querySelector('#ok').onclick = function () {
      var v = d.querySelector('#pw').value;
      if (c.enc) {
        if (!(window.crypto && crypto.subtle)) { toast('این مرورگر/نسخه امکان رمزگشایی AES-GCM ندارد'); return; }
        var u8 = function (b64) { var bin = atob(b64), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
        crypto.subtle.importKey('raw', new TextEncoder().encode(v), 'PBKDF2', false, ['deriveKey'])
          .then(function (k) { return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: u8(c.enc.salt), iterations: 120000, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['decrypt']); })
          .then(function (key) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: u8(c.enc.iv) }, key, u8(c.enc.data)); })
          .then(function (buf) { c.html = new TextDecoder().decode(buf); c.locked = false; d.remove(); open(c.id, true); })
          .catch(function () { toast('رمز عبور نادرست است'); });
      }
      else if (v === c.pass) { d.remove(); open(c.id, true); }
      else { toast('رمز عبور نادرست است'); }
    };
    setTimeout(function () { d.querySelector('#pw').focus(); }, 80);
  }

  /* ---- فهرست کشویی ---- */
  function toc(on) {
    var t = $('#toc');
    if (on === false) { t.classList.remove('on'); return; }
    $('#tocT').textContent = D.title;
    $('#tocS').textContent = D.chapters.length + ' سرفصل • ' + progress() + '٪ مطالعه شده';
    var cnt = [];
    $('#tocL').innerHTML = flat().map(function (c) {
      cnt[c._d] = (cnt[c._d] || 0) + 1; for (var k = c._d + 1; k < 6; k++) cnt[k] = 0;
      var num = D.features.tocNum ? '<span class="num2">' + faD(cnt.slice(0, c._d + 1).join('-')) + '</span>' : '';
      return '<div class="tocitem lvl' + Math.min(c._d, 1) + (S.cur === c.id ? ' cur' : '') + '" onclick="B.open(' + c.id + '),B.toc(false)">' + num +
        icon(c.locked ? 'lock' : (S.read[c.id] ? 'check' : (kids(c.id).length ? 'folderOpen' : 'chapter'))) +
        '<span style="flex:1">' + E(c.title) + '</span></div>';
    }).join('');
    var tq = $('#tocQ');
    if (tq && !tq._b) {
      tq._b = 1;
      tq.oninput = function () {
        var q = normS(this.value);
        Array.prototype.forEach.call($('#tocL').children, function (it) {
          it.style.display = (!q || normS(it.textContent).indexOf(q) > -1) ? '' : 'none';
        });
      };
    }
    t.classList.add('on');
  }

  /* ---- نرمال سازی فارسی برای جستجو (ي/ك عربی، اعراب، نیم فاصله، ارقام) ---- */
  var NMAP = {
    'ي': 'ی', 'ك': 'ک', 'إ': 'ا', 'أ': 'ا', 'ٱ': 'ا', 'ة': 'ه', 'ؤ': 'و', 'ئ': 'ی', 'ٔ': '',
    'ً': '', 'ٌ': '', 'ٍ': '', 'َ': '', 'ُ': '', 'ِ': '', 'ّ': '', 'ْ': '', 'ـ': '', '\u200c': ' ',
    '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
    '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9'
  };
  function normS(s) {
    s = String(s == null ? '' : s).toLowerCase();
    var o = '';
    for (var i = 0; i < s.length; i++) { var c = s[i]; o += (c in NMAP) ? NMAP[c] : c; }
    return o.replace(/\s+/g, ' ').trim();
  }
  /* رشته ی نرمال + نگاشت اندیس، برای پیدا کردن محل اصلی هر حرف در متن اصلی */
  function normMap(s) {
    var o = '', idx = [], lastSpace = true;
    for (var i = 0; i < s.length; i++) {
      var c = s[i], n = (c in NMAP) ? NMAP[c] : c.toLowerCase();
      if (n === '') continue;
      if (n === ' ' || n === '\n' || n === '\t' || n === '\u200c') {
        if (lastSpace) continue;
        o += ' '; idx.push(i); lastSpace = true; continue;
      }
      o += n; idx.push(i); lastSpace = false;
    }
    return { n: o.replace(/\s+$/, ''), ix: idx };
  }

  /* ---- هایلایت کلمه ی یافته شده در متن ---- */
  function highlight(q) {
    if (!q || q.length < 2) return;
    var nq = normS(q);
    if (nq.length < 2) return;
    var root = $('#content'); if (!root) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
    var nodes = [], n, first = null, count = 0;
    while ((n = walker.nextNode())) nodes.push(n);
    nodes.forEach(function (t) {
      if (t.parentNode && t.parentNode.tagName === 'MARK') return;
      var s = t.nodeValue;
      if (!s || !s.trim()) return;
      var m = normMap(s), hits = [], pos = m.n.indexOf(nq);
      while (pos > -1) { hits.push(pos); pos = m.n.indexOf(nq, pos + nq.length); }
      if (!hits.length) return;
      var frag = document.createDocumentFragment(), from = 0;
      hits.forEach(function (hp) {
        var a = m.ix[hp], b = m.ix[Math.min(hp + nq.length - 1, m.ix.length - 1)] + 1;
        if (a == null || b == null || a >= s.length) return;
        if (a > from) frag.appendChild(document.createTextNode(s.substring(from, a)));
        var mk = document.createElement('mark');
        mk.className = 'hl';
        mk.textContent = s.substring(a, Math.max(b, a + 1));
        frag.appendChild(mk);
        if (!first) first = mk;
        count++;
        from = Math.max(b, a + 1);
      });
      if (from < s.length) frag.appendChild(document.createTextNode(s.substring(from)));
      if (frag.childNodes.length) t.parentNode.replaceChild(frag, t);
    });
    if (first) {
      first.classList.add('cur');
      if (first.scrollIntoView) try { first.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { first.scrollIntoView(); }
      toast(count + ' مورد یافت و نشانه گذاری شد');
    }
  }

  /* ---- جستجو (هوشمند و نرمال شده) ---- */
  function search(q) {
    var r = $('#sres');
    SR = []; SRI = -1;
    if (!q || q.length < 2) { r.innerHTML = '<p style="color:var(--mut);text-align:center">حداقل دو حرف بنویسید</p>'; return; }
    var nq = normS(q), out = [], seen = {};
    D.chapters.forEach(function (c) {
      if (seen[c.id]) return;
      var txt = plain(c.html), hit = null;
      if (normS(c.title).indexOf(nq) > -1) hit = { ex: '', ht: q };
      if (!hit) {
        var m = normMap(txt), i = m.n.indexOf(nq);
        if (i > -1) {
          var a = m.ix[i], b = m.ix[Math.min(i + nq.length - 1, m.ix.length - 1)] + 1;
          var ht = txt.substring(a, b);
          hit = { ex: txt.substring(Math.max(0, a - 30), Math.min(txt.length, b + 60)), ht: ht };
        }
      }
      if (hit) {
        seen[c.id] = 1; SR.push([c.id, q]);
        var markEx = hit.ex ? '<br><small>...' + E(hit.ex).split(E(hit.ht)).join('<mark>' + E(hit.ht) + '</mark>') + '...</small>' : '';
        out.push('<div class="row" onclick="B.open(' + c.id + ',false,\'' + E(q).replace(/'/g, "\\'") + '\')">' + icon('chapter') +
          '<b>' + E(c.title) + markEx + '</b>' + icon('back') + '</div>');
      }
    });
    if (D.features.searchNav && out.length) out.unshift('<div class="qnav"><b>' + faD(out.length) + ' نتیجه</b><button class="chip" onclick="B.sres(1)">نتیجه ی بعدی ▾</button><button class="chip" onclick="B.sres(-1)">قبلی ▴</button></div>');
    r.innerHTML = out.length ? out.join('') : '<p style="color:var(--mut);text-align:center">موردی یافت نشد</p>';
  }

  /* ---- نشان ها / کتابخانه / درباره ---- */
  function printCh() { try { window.print(); } catch (e) { } }
  function marks() {
    var h = '<div class="sec">' + icon('mark') + 'نشان های من</div>';
    h += S.marks.length ? S.marks.map(function (id) {
      var c = byId(id); if (!c) return '';
      return '<div class="row" onclick="B.open(' + id + ')">' + icon('mark') + '<b>' + E(c.title) + '</b>' +
        '<button class="chip" onclick="event.stopPropagation();B.unmark(' + id + ')">حذف</button></div>';
    }).join('') : '<p style="color:var(--mut);text-align:center">هنوز نشانی ثبت نشده است</p>';
    pushView({ v: 'marks' });
    $('#pMarks').innerHTML = h; $('#ttl').textContent = 'نشان های من'; show('pMarks');
  }
  function about() {
    var h = '<div class="hero">' + (D.icon ? '<img src="' + D.icon + '">' : icon('book')) +
      '<div><b>' + E(D.title) + '</b><small>' + E(D.author) + '</small></div></div>' +
      '<div id="content"><p>' + E(D.desc) + '</p>' +
      (D.products ? '<p>' + E(D.products) + '</p>' : '') +
      '<div class="setrow">' + icon('book') + '<span class="g">نسخه</span><b>' + E(D.version) + '</b></div>' +
      '<div class="setrow">' + icon('list') + '<span class="g">تعداد سرفصل</span><b>' + D.chapters.length + '</b></div>' +
      (D.site ? '<div class="setrow">' + icon('share') + '<span class="g">وب سایت</span><a href="' + E(D.site) + '">پیوند</a></div>' : '') +
      (D.email ? '<div class="setrow">' + icon('info') + '<span class="g">ایمیل</span><span dir="ltr">' + E(D.email) + '</span></div>' : '') +
      (D.phone ? '<div class="setrow">' + icon('info') + '<span class="g">تماس</span><span dir="ltr">' + E(D.phone) + '</span></div>' : '') +
      (D.demo ? '<p style="color:#c0392b">این نسخه، نسخه ی دمو است.</p>' : '') +
      '<p style="color:var(--mut);font-size:.8em;text-align:center;margin-top:14px">ساخته شده با کتاب ساز اندروید — حمید عزیزی</p></div>';
    pushView({ v: 'about' });
    $('#pAbout').innerHTML = h; $('#ttl').textContent = 'درباره ی کتاب'; show('pAbout');
  }

  /* ---- تنظیمات خواندن ---- */
  function settings() {
    var d = document.createElement('div');
    d.className = 'dlg';
    d.innerHTML = '<div class="bx"><h4>' + icon('settings') + 'تنظیمات مطالعه</h4>' +
      '<div class="setrow">' + icon('font') + '<span class="g">اندازه ی قلم</span>' +
      '<div class="chips"><button class="chip" data-fs="-2">ـ</button><button class="chip" data-fs="0">پیش فرض</button><button class="chip" data-fs="2">+</button></div></div>' +
      '<div class="setrow">' + icon('moon') + '<span class="g">حالت نمایش</span></div>' +
      '<div class="chips" style="margin:6px 0 2px">' +
      ['light:روشن', 'sepia:کاهی', 'night:شب'].map(function (x) {
        var k = x.split(':');
        return '<button class="chip ' + (S.theme === k[0] ? 'on' : '') + '" data-th="' + k[0] + '">' + k[1] + '</button>';
      }).join('') + '</div>' +
      (D.features.fontFamily ? '<div class="setrow">' + icon('font') + '<span class="g">قلم متن</span></div>' +
        '<div class="chips" style="margin:6px 0 2px">' + [[0, 'پیش فرض'], [1, 'Tahoma'], [2, 'کلاسیک']].concat((D.fonts && D.fonts.length) ? [[3, 'قلم کتاب']] : []).map(function (x) {
          return '<button class="chip ' + ((S.ff || 0) === x[0] ? 'on' : '') + '" data-ff="' + x[0] + '">' + x[1] + '</button>';
        }).join('') + '</div>' : '') +
      (D.features.lineH ? '<div class="setrow">' + icon('font') + '<span class="g">فاصله ی سطرها</span></div>' +
        '<div class="chips" style="margin:6px 0 2px">' + [[1, 'فشرده'], [0, 'عادی'], [3, 'راحت']].map(function (x) {
          return '<button class="chip ' + ((S.lh || 0) === x[0] ? 'on' : '') + '" data-lh="' + x[0] + '">' + x[1] + '</button>';
        }).join('') + '</div>' : '') +
      (D.features.justify ? '<div class="setrow">' + icon('font') + '<span class="g">متن با حاشینه (justify)</span>' +
        '<div class="chips" style="margin:6px 0 2px"><button class="chip ' + (S.jst ? 'on' : '') + '" data-jst="1">روشن</button><button class="chip ' + (!S.jst ? 'on' : '') + '" data-jst="0">خاموش</button></div></div>' : '') +
      (D.features.pageW ? '<div class="setrow">' + icon('font') + '<span class="g">عرض صفحه ی متن</span></div>' +
        '<div class="chips" style="margin:6px 0 2px">' + [[0, 'تمام عرض'], [1, 'متعادل'], [2, 'باریک']].map(function (x) {
          return '<button class="chip ' + ((S.pw || 0) === x[0] ? 'on' : '') + '" data-pw="' + x[0] + '">' + x[1] + '</button>';
        }).join('') + '</div>' : '') +
      (D.features.animOff ? '<div class="setrow">' + icon('font') + '<span class="g">انیمیشن صفحات</span>' +
        '<div class="chips" style="margin:6px 0 2px"><button class="chip ' + (S.an !== 0 ? 'on' : '') + '" data-an="1">روشن</button><button class="chip ' + (S.an === 0 ? 'on' : '') + '" data-an="0">خاموش</button></div></div>' : '') +
      (D.features.brightness ? '<div class="setrow">' + icon('moon') + '<span class="g">روشنایی صفحه</span></div>' +
        '<input type="range" id="brg" min="35" max="100" value="' + (S.br || 100) + '" style="width:100%;margin:4px 0 6px">' : '') +
      (D.features.autoscroll ? '<div class="setrow">' + icon('play') + '<span class="g">پیمایش خودکار متن</span></div>' +
        '<div class="chips" style="margin:6px 0 2px"><button class="chip ' + (!S.asv ? 'on' : '') + '" data-as="0">خاموش</button>' + [[1, 'آرام'], [2, 'متوسط'], [3, 'تند']].map(function (x) {
          return '<button class="chip ' + (S.asv === x[0] ? 'on' : '') + '" data-as="' + x[0] + '">' + x[1] + '</button>';
        }).join('') + '</div>' : '') +
      (D.features.keepAwake ? '<div class="setrow">' + icon('moon') + '<span class="g">روشن ماندن صفحه هنگام مطالعه</span>' +
        '<div class="chips" style="margin:6px 0 2px"><button class="chip ' + (S.wk ? 'on' : '') + '" data-wk="1">روشن</button><button class="chip ' + (!S.wk ? 'on' : '') + '" data-wk="0">خاموش</button></div></div>' : '') +
      (D.features.fullscreen && document.documentElement.requestFullscreen ? '<div class="setrow" onclick="B.fsT();this.closest(\'.dlg\').remove()">' + icon('sizing') + '<span class="g">تغییر حالت تمام صفحه</span></div>' : '') +
      (D.features.readTimer ? '<div class="setrow">' + icon('info') + '<span class="g">زمان مطالعه — امروز: ' + fmtT(S.tdv || 0) + ' • مجموع: ' + fmtT(S.tt || 0) + '</span></div>' : '') +
      (D.features.resetRead ? '<div class="setrow" onclick="B.rst()">' + icon('settings') + '<span class="g">بازنشانی پیشرفت مطالعه</span></div>' : '') +
      (D.features.exportNotes ? '<div class="setrow" onclick="B.expN();">' + icon('mark') + '<span class="g">خروجی نشان ها و یادداشت ها</span></div>' : '') +
      (D.features.printAll ? '<div class="setrow" onclick="B.printA();">' + icon('print') + '<span class="g">چاپ کل کتاب</span></div>' : '') +
      (D.features.bookmark ? '<div class="setrow" onclick="B.marks();this.closest(\'.dlg\').remove()">' + icon('mark') + '<span class="g">نشان های من</span></div>' : '') +
      (D.features.marks ? '<div class="setrow" onclick="B.hlv();this.closest(\'.dlg\').remove()">' + icon('mark') + '<span class="g">هایلایت ها و یادداشت ها</span></div>' : '') +
      (D.features.printc ? '<div class="setrow" onclick="B.print();this.closest(\'.dlg\').remove()">' + icon('print') + '<span class="g">چاپ این فصل</span></div>' : '') +
      '<div class="setrow" onclick="B.about();this.closest(\'.dlg\').remove()">' + icon('info') + '<span class="g">درباره ی کتاب</span></div>' +
      '<div class="bt"><button class="btn p" id="cl">بستن</button></div></div>';
    document.body.appendChild(d);
    d.querySelector('#cl').onclick = function () { d.remove(); };
    d.addEventListener('click', function (e) { if (e.target === d) d.remove(); });
    Array.prototype.forEach.call(d.querySelectorAll('[data-fs]'), function (b) {
      b.onclick = function () {
        var v = +b.dataset.fs;
        S.fs = v === 0 ? 0 : Math.max(-4, Math.min(8, S.fs + v));
        document.documentElement.style.setProperty('--fs', (D.look.fontSize + S.fs) + 'px'); save();
      };
    });
    Array.prototype.forEach.call(d.querySelectorAll('[data-th]'), function (b) {
      b.onclick = function () {
        S.theme = b.dataset.th; applyTheme(); save();
        Array.prototype.forEach.call(d.querySelectorAll('[data-th]'), function (x) { x.classList.toggle('on', x === b); });
      };
    });
    function chipBind(sel, fn) {
      Array.prototype.forEach.call(d.querySelectorAll(sel), function (b) {
        b.onclick = function () {
          fn(b);
          Array.prototype.forEach.call(b.parentNode.querySelectorAll('.chip'), function (x) { x.classList.toggle('on', x === b); });
        };
      });
    }
    if (D.features.fontFamily) chipBind('[data-ff]', function (b) { S.ff = +b.dataset.ff; applyDisp(); save(); });
    if (D.features.lineH) chipBind('[data-lh]', function (b) { S.lh = +b.dataset.lh; applyDisp(); save(); });
    if (D.features.justify) chipBind('[data-jst]', function (b) { S.jst = +b.dataset.jst; applyDisp(); save(); });
    if (D.features.pageW) chipBind('[data-pw]', function (b) { S.pw = +b.dataset.pw; applyDisp(); save(); });
    if (D.features.animOff) chipBind('[data-an]', function (b) { S.an = +b.dataset.an; applyDisp(); save(); });
    if (D.features.autoscroll) chipBind('[data-as]', function (b) { S.asv = +b.dataset.as; if (S.asv) asStart(S.asv); else asStop(); save(); });
    if (D.features.keepAwake) chipBind('[data-wk]', function (b) { S.wk = +b.dataset.wk; wakeAsk(!!S.wk); save(); });
    var brg = d.querySelector('#brg');
    if (brg) brg.oninput = function () { S.br = +this.value; applyDisp(); save(); };
  }
  function applyTheme() {
    document.body.classList.toggle('night', S.theme === 'night');
    document.body.classList.toggle('sepia', S.theme === 'sepia');
  }

  /* ---- عمومی ---- */
  /* ===== هایلایت و یادداشت خواننده ===== */
  function pathOf(node, root) {
    var p = [];
    while (node && node !== root) {
      var par = node.parentNode;
      if (!par) break;
      var kids = par.childNodes, ix = 0;
      for (var i = 0; i < kids.length; i++) {
        var k = kids[i];
        if (k === node) { p.push(ix); break; }
        ix += k.nodeType === 3 ? k.nodeValue.length : 1;
      }
      node = par;
    }
    return p;
  }
  function nodeAt(path, root) {
    var nd = root;
    for (var i = path.length - 1; i >= 0; i--) {
      if (!nd || !nd.childNodes) return null;
      var kids = nd.childNodes, n = 0, next = null;
      for (var j = 0; j < kids.length; j++) {
        var k = kids[j], len = k.nodeType === 3 ? k.nodeValue.length : 1;
        if (path[i] >= n && path[i] < n + len) { next = k; break; }
        n += len;
      }
      if (!next) return null;
      nd = next;
    }
    return nd;
  }
  var BMARK = {
    st: null,
    start: function () {
      var sel = window.getSelection ? window.getSelection() : null;
      if (!sel || sel.isCollapsed || !sel.rangeCount) { toast('بخشی از متن را انتخاب کنید'); return; }
      var root = $('#content'); if (!root) return;
      var r = sel.getRangeAt(0);
      if (!root.contains(r.startContainer) || !root.contains(r.endContainer)) { toast('انتخاب باید داخل متن فصل باشد'); return; }
      this.st = { s: pathOf(r.startContainer, root), so: r.startOffset, e: pathOf(r.endContainer, root), eo: r.endOffset, x: String(sel).slice(0, 90) };
      var old = document.getElementById('bmkbar'); if (old) old.remove();
      var bar = document.createElement('div'); bar.className = 'bmk-bar'; bar.id = 'bmkbar';
      var cols = [['#f9f3a8', 'زرد'], ['#b9e2ff', 'آبی'], ['#c9f2c3', 'سبز'], ['#ffd0c2', 'نارنجی']];
      bar.innerHTML = '<b style="flex:1 1 100%;font-size:13px;overflow:hidden;white-space:nowrap;text-align:right">' + E(this.st.x) + '</b>' +
        cols.map(function (c, ci) { return '<button style="background:' + c[0] + '" data-c="' + ci + '">' + c[1] + '</button>'; }).join('') +
        '<button data-n="1" style="background:#fff">📝 یادداشت</button>' +
        '<button class="x" data-x="1">✕</button>';
      var self = this;
      bar.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('button') : null;
        if (!b) return;
        if (b.dataset.x) { bar.remove(); return; }
        if (b.dataset.n) {
          bar.remove();
          self.save(3, '');
          var arr = S.H[S.cur] || [];
          BMARK.note(arr.length - 1);
          return;
        }
        self.save(+b.dataset.c || 0, '');
        bar.remove();
      });
      document.body.appendChild(bar);
    },
    save: function (c, note) {
      if (!this.st || !S.cur) return;
      if (!S.H[S.cur]) S.H[S.cur] = [];
      S.H[S.cur].push({ s: this.st.s, so: this.st.so, e: this.st.e, eo: this.st.eo, c: c, n: note || '', t: Date.now(), x: this.st.x });
      save();
      this.st = null;
      applySavedMarks();
      toast(note ? 'هایلایت + یادداشت ثبت شد' : 'هایلایت ثبت شد');
    },
    note: function (ix) {
      var a = S.H[S.cur] || []; var m = a[ix]; if (!m) return;
      var d = document.createElement('div'); d.className = 'bmk-note';
      d.innerHTML = '<b>' + E(m.x || '') + '</b><textarea placeholder="یادداشت شما ...">' + E(m.n || '') + '</textarea>' +
        '<div style="display:flex;gap:8px;margin-top:8px"><button class="btn sm danger" data-d="1">حذف هایلایت</button><span style="flex:1"></span><button class="btn sm" data-c="1">بستن</button><button class="btn sm primary" data-s="1">ذخیره</button></div>';
      d.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('button') : null;
        if (!b) return;
        if (b.dataset.d) { a.splice(ix, 1); save(); d.remove(); applySavedMarks(); toast('هایلایت حذف شد'); }
        else if (b.dataset.s) { m.n = d.querySelector('textarea').value; save(); d.remove(); toast('یادداشت ذخیره شد'); }
        else d.remove();
      });
      document.body.appendChild(d);
    }
  };
  function applySavedMarks() {
    var root = $('#content'); if (!root) return;
    Array.prototype.forEach.call(root.querySelectorAll('.bmk'), function (b) {
      var par = b.parentNode;
      while (b.firstChild) par.insertBefore(b.firstChild, b);
      par.removeChild(b);
    });
    root.normalize();
    var arr = (S.H && S.cur && S.H[S.cur]) || [];
    arr.forEach(function (m, ix) {
      try {
        var sc = nodeAt(m.s, root), ec = nodeAt(m.e, root);
        if (!sc || !ec) return;
        var rng = document.createRange();
        rng.setStart(sc, Math.min(m.so, sc.nodeValue ? sc.nodeValue.length : 1));
        rng.setEnd(ec, Math.min(m.eo, ec.nodeValue ? ec.nodeValue.length : 1));
        var wrap = document.createElement('span');
        wrap.className = 'bmk c' + (m.c || 0);
        wrap.setAttribute('data-bmk', ix);
        rng.surroundContents(wrap);
      } catch (e) { }
    });
    Array.prototype.forEach.call(root.querySelectorAll('.bmk'), function (b) {
      b.onclick = function () { BMARK.note(+this.getAttribute('data-bmk') || 0); };
    });
  }
  function hlv() {
    var h = '<div class="sec">' + icon('mark') + 'هایلایت ها و یادداشت ها</div>';
    var rows = [];
    D.chapters.forEach(function (c) {
      (S.H[c.id] || []).forEach(function (m) {
        rows.push('<div class="row" onclick="B.open(' + c.id + ',false)">' +
          '<span class="dotb c' + (m.c || 0) + '"></span><b style="flex:1;font-weight:500">' + E(m.x || '...') +
          (m.n ? '<br><small>📝 ' + E(m.n) + '</small>' : '') + '</b>' +
          '<small style="color:var(--mut);white-space:nowrap">' + E(c.title) + '</small>' + icon('back') + '</div>');
      });
    });
    h += rows.length ? rows.join('') : '<p style="color:var(--mut);text-align:center">هنوز هایلایتی ثبت نشده است</p>';
    pushView({ v: 'marks' });
    $('#pMarks').innerHTML = h; $('#ttl').textContent = 'هایلایت ها و یادداشت ها'; show('pMarks');
  }

  /* ===== امکانات ۶.۱۱.۰ ===== */
  function faD(x) { return String(x).replace(/[0-9]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[+d]; }); }
  function fmtT(sec) { var m = Math.round((sec || 0) / 60); return m < 60 ? m + ' دقیقه' : (Math.floor(m / 60) + ' ساعت و ' + (m % 60) + ' دقیقه'); }
  var ASI = null, SRI = -1, SR = [], WL = null;
  function asStop() { if (ASI) { clearInterval(ASI); ASI = null; } }
  function asStart(sp) {
    asStop(); if (!sp) return;
    var st = sp === 1 ? 120 : (sp === 2 ? 70 : 40);
    ASI = setInterval(function () {
      var m = $('#main');
      if (!m || !$('#pRead') || !$('#pRead').classList.contains('on')) { asStop(); return; }
      m.scrollTop += 1;
    }, st);
  }
  function applyDisp() {
    try {
      document.body.classList.toggle('jst', !!S.jst);
      document.body.classList.toggle('noanim', S.an === 0);
      document.body.classList.remove('pw1', 'pw2');
      if (S.pw === 1) document.body.classList.add('pw1'); else if (S.pw === 2) document.body.classList.add('pw2');
      document.documentElement.style.setProperty('--lh', ['', '1.55', '1.9', '2.25'][S.lh || 0] || '1.9');
      var cf = $('#content');
      if (cf) {
        var ff = S.ff === 1 ? 'Tahoma' : (S.ff === 2 ? '"Nazanin", Georgia, serif' : (S.ff === 3 && D.fonts && D.fonts[0] ? '"' + D.fonts[0].n + '"' : ''));
        cf.style.fontFamily = ff;
      }
      var br = $('#bright');
      if (br) br.style.opacity = (S.br || 100) >= 100 ? '0' : String((100 - (S.br || 100)) / 100 * 0.72);
    } catch (e) { }
  }
  function wakeAsk(on) {
    try {
      if (on && navigator.wakeLock && navigator.wakeLock.request) navigator.wakeLock.request('screen').then(function (w) { WL = w; }).catch(function () { });
      else if (!on && WL) { WL.release(); WL = null; }
    } catch (e) { }
  }
  function finish() {
    var pc = progress(), done = Object.keys(S.read).length;
    var h = '<div id="content" class="panim fadeIn" style="text-align:center;padding-top:26px">' +
      '<div style="font-size:52px">🎉</div><h2 style="border:0">به پایان کتاب رسیدید!</h2>' +
      '<p style="color:var(--mut)">' + faD(done) + ' فصل از ' + faD(D.chapters.length) + ' • ' + faD(pc) + '٪ مطالعه شده</p>' +
      (D.features.readTimer && S.tt ? '<p class="rdtime">⏱ زمان مطالعه شما: ' + fmtT(S.tt) + '</p>' : '') +
      '<div class="nav2" style="justify-content:center">' +
      '<button onclick="B.home()">صفحه ی اصلی</button>' +
      (D.features.share ? '<button onclick="B.share()">اشتراک گذاری</button>' : '') + '</div></div>';
    $('#pRead').innerHTML = h; $('#ttl').textContent = 'پایان کتاب'; show('pRead');
  }
  function randomCh() { var f = flat(); if (!f.length) return; open(f[Math.floor(Math.random() * f.length)].id); }
  function fsToggle() {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen();
    } catch (e) { toast('در این دستگاه ممکن نیست'); }
  }
  function sresNav(dd) { if (!SR.length) return; SRI = (SRI + dd + SR.length) % SR.length; open(SR[SRI][0], false, SR[SRI][1]); }
  function expNotes() {
    var L = [];
    L.push('📚 ' + D.title + (D.author ? ' — ' + D.author : ''));
    L.push('');
    if (S.marks.length) { L.push('★ نشان‌ها:'); S.marks.forEach(function (id) { var c = byId(id); if (c) L.push('• ' + c.title); }); L.push(''); }
    var hl = 0;
    D.chapters.forEach(function (c) {
      (S.H[c.id] || []).forEach(function (m) {
        if (!hl) { L.push('🖍 هایلایت‌ها:'); hl = 1; }
        L.push('• «' + (m.x || '...') + '» — ' + c.title + (m.n ? ' | یادداشت: ' + m.n : ''));
      });
    });
    if (hl) L.push('');
    var nn = 0;
    D.chapters.forEach(function (c) {
      var k = 'bm.note.' + c.id + '.' + (D.title || 'b'), v = '';
      try { v = localStorage.getItem(k) || ''; } catch (e) { }
      if (v) { if (!nn) { L.push('📝 یادداشت‌های من:'); nn = 1; } L.push('• ' + c.title + ': ' + v); }
    });
    if (!S.marks.length && !hl && !nn) L.push('هنوز نشان، هایلایت یا یادداشتی ثبت نشده است.');
    var d = document.createElement('div'); d.className = 'dlg';
    d.innerHTML = '<div class="bx"><h4>خروجی نشان ها و یادداشت ها</h4>' +
      '<textarea id="expTA" readonly style="width:100%;height:44vh;direction:rtl;font:inherit;font-size:12px;border:1.5px solid rgba(128,145,165,.3);border-radius:12px;background:var(--pg);color:var(--tx);padding:10px">' + E(L.join('\n')) + '</textarea>' +
      '<div class="bt"><button class="btn" id="expC">کپی متن</button><button class="btn p" id="expX">بستن</button></div></div>';
    document.body.appendChild(d);
    d.querySelector('#expX').onclick = function () { d.remove(); };
    d.querySelector('#expC').onclick = function () { var t = d.querySelector('#expTA'); t.select(); try { document.execCommand('copy'); toast('کپی شد'); } catch (e) { toast('متن را انتخاب و کپی کنید'); } };
    d.addEventListener('click', function (e) { if (e.target === d) d.remove(); });
  }
  function printAllCh() {
    var w = document.createElement('div'); w.id = 'printAll';
    w.innerHTML = D.chapters.map(function (c) { return '<h2>' + E(c.title) + '</h2>' + (c.html || ''); }).join('');
    document.body.appendChild(w);
    document.body.classList.add('prnt');
    var done2 = function () { document.body.classList.remove('prnt'); if (w.parentNode) w.remove(); };
    setTimeout(function () { try { window.print(); } catch (e) { } setTimeout(done2, 800); }, 60);
  }

  var B = {
    open: open, home: home, toc: toc, marks: marks, hl: BMARK, hlv: hlv, print: printCh, about: about, settings: settings,
    finish: finish, random: randomCh, fsT: fsToggle, sres: sresNav, expN: expNotes, printA: printAllCh,
    rst: function () { S.read = {}; S.sc = {}; S.last = null; save(); toast('پیشرفت مطالعه بازنشانی شد'); var dg = document.querySelector('.dlg'); if (dg) dg.remove(); home(); },
    mark: function () {
      if (!S.cur) return;
      var i = S.marks.indexOf(S.cur);
      if (i > -1) { S.marks.splice(i, 1); toast('نشان برداشته شد'); } else { S.marks.push(S.cur); toast('به نشان ها افزوده شد'); }
      save(); open(S.cur, true);
    },
    unmark: function (id) { var i = S.marks.indexOf(id); if (i > -1) S.marks.splice(i, 1); save(); marks(); },
    share: function () {
      var c = byId(S.cur); if (!c) return;
      if (navigator.share) navigator.share({ title: D.title, text: c.title + '\n' + plain(c.html).substring(0, 200) });
      else toast('اشتراک گذاری پشتیبانی نمی شود');
    },
    back: function () {
      if (document.querySelector('.dlg')) { document.querySelector('.dlg').remove(); return true; }
      if ($('#toc').classList.contains('on')) { toc(false); return true; }
      if ($('#lb').classList.contains('on')) { $('#lb').classList.remove('on'); return true; }
      if (HIST.length > 1) {            /* یک صفحه به صفحه ی قبلی */
        HIST.pop();
        gotoView(HIST[HIST.length - 1]);
        return true;
      }
      if (!$('#pHome').classList.contains('on')) { home(); return true; }
      return false;
    },
    copy: function () {
      var c = byId(S.cur); if (!c) return;
      var txt = c.title + '\n\n' + plain(c.html);
      function fallback() {
        var ta = document.createElement('textarea');
        ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); toast('متن این بخش کپی شد'); }
        catch (e) { toast('کپی ممکن نشد'); }
        ta.remove();
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(function () { toast('متن این بخش کپی شد'); }, fallback);
      } else fallback();
    }
  };
  window.B = B;

  function Boot() {
    load();
    applyTheme();
    applyDisp();
    if (D.features.nightAuto) {
      if (S.theme === 'light' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches) { S.theme = 'night'; applyTheme(); save(); }
      if (window.matchMedia) {
        try {
          var mq = matchMedia('(prefers-color-scheme: dark)');
          var ml = function () { S.theme = mq.matches ? 'night' : 'light'; applyTheme(); save(); };
          if (mq.addEventListener) mq.addEventListener('change', ml);
        } catch (e) { }
      }
    }
    if (D.features.readTimer) {
      setInterval(function () {
        try {
          if (document.visibilityState && document.visibilityState !== 'visible') return;
          if (!S.cur || !$('#pRead') || !$('#pRead').classList.contains('on')) return;
          S.tt = (S.tt || 0) + 1;
          var td = new Date().toDateString();
          if (S.td !== td) { S.td = td; S.tdv = 0; }
          S.tdv = (S.tdv || 0) + 1;
          if (S.tt % 20 === 0) save();
        } catch (e) { }
      }, 1000);
    }
    if (D.features.kbdNav) {
      document.addEventListener('keydown', function (e) {
        var t = e.target;
        if (t && /input|textarea|select/i.test(t.tagName)) return;
        if (!$('#pRead') || !$('#pRead').classList.contains('on')) return;
        if (e.key === 'ArrowLeft') {
          var o1 = flat(), i1 = -1; o1.forEach(function (x, ix) { if (x.id === S.cur) i1 = ix; });
          if (i1 > -1 && i1 < o1.length - 1) { open(o1[i1 + 1].id); e.preventDefault(); }
        } else if (e.key === 'ArrowRight') {
          var o2 = flat(), i2 = -1; o2.forEach(function (x, ix) { if (x.id === S.cur) i2 = ix; });
          if (i2 > 0) { open(o2[i2 - 1].id); e.preventDefault(); }
        } else if (e.key === ' ') {
          var m = $('#main'); if (m) { m.scrollTop += 260; e.preventDefault(); }
        }
      });
    }
    if (D.features.autoscroll) {
      var mm = $('#main');
      if (mm) mm.addEventListener('touchstart', function () { asStop(); }, { capture: true, passive: true });
    }
    if (D.features.keepAwake) {
      if (S.wk) wakeAsk(true);
      document.addEventListener('visibilitychange', function () { if (S.wk && document.visibilityState === 'visible') wakeAsk(true); });
    }
    if (S.fs) document.documentElement.style.setProperty('--fs', (D.look.fontSize + S.fs) + 'px');
    if (D.click) $('#clk').src = D.click;

    $('#bBack').onclick = function () { B.back(); };
    if ($('#bMark2')) $('#bMark2').onclick = function () { BMARK.start(); };
    if (D.features.swipe) {
      var pr2 = $('#pRead');
      if (pr2 && !pr2._sw) {
        pr2._sw = 1;
        pr2.addEventListener('touchstart', function (e) {
          var t = e.changedTouches[0]; this._sx = t.clientX; this._sy = t.clientY;
        }, true);
        pr2.addEventListener('touchend', function (e) {
          var t = e.changedTouches[0], dx = t.clientX - this._sx, dy = t.clientY - this._sy;
          if (Math.abs(dx) < 70 || Math.abs(dy) > 60) return;
          var order = flat(), i = -1;
          order.forEach(function (x, ix) { if (x.id === S.cur) i = ix; });
          if (dx > 0 && i > -1 && i < order.length - 1) B.open(order[i + 1].id);   /* کشیدن به راست = بعدی */
          else if (dx < 0 && i > 0) B.open(order[i - 1].id);
        }, true);
      }
    }
    $('#bToc').onclick = function () { toc(); };
    $('#bMenu').onclick = settings;
    if ($('#bSearch')) $('#bSearch').onclick = function () { pushView({ v: 'search' }); $('#ttl').textContent = 'جستجو'; show('pSearch'); search($('#q').value); setTimeout(function () { $('#q').focus(); }, 100); };
    $('#q').oninput = function () { search(this.value); };
    $('#toc .sc').onclick = function () { toc(false); };
    $('#lb').onclick = function () { this.classList.remove('on'); };
    document.addEventListener('backbutton', function () { if (!B.back()) navigator.app && navigator.app.exitApp(); }, false);

    home();
    if (D.pass) { /* قفل نمایشی کل کتاب: رمز داخل فایل است و فقط جلوی بازشدن اتفاقی را می‌گیرد */
      var gd = document.createElement('div'); gd.className = 'dlg';
      gd.innerHTML = '<div class="bx"><h4>' + icon('lock') + 'این کتاب رمز دارد</h4><input id="gpw" type="password" placeholder="رمز کتاب را وارد کنید"><div class="bt"><button class="btn p" id="gok">ورود به کتاب</button></div></div>';
      document.body.appendChild(gd);
      var gtry = function () { if (gd.querySelector('#gpw').value === D.pass) gd.remove(); else toast('رمز کتاب نادرست است'); };
      gd.querySelector('#gok').onclick = gtry;
      gd.querySelector('#gpw').addEventListener('keydown', function (e) { if (e.key === 'Enter') gtry(); });
      setTimeout(function () { try { gd.querySelector('#gpw').focus(); } catch (e) { } }, 100);
    }
    var sp = document.getElementById('splash');
    if (sp) setTimeout(function () { sp.style.opacity = 0; setTimeout(function () { sp.remove(); }, 500); }, 1500);
  }
}
