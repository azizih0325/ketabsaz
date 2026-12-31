/* ===== کتاب ساز اندروید - نسخه ی موبایل (اندروید / iOS / ویندوز) ===== */
var app = (function () {
  var KEY = 'bookmaker.projects', CUR = 'bookmaker.current';
  var P = null, curTab = 0, selChapter = null, uid = 1;
  var APP_VER = '6.15.0';

  /* پشتیبانی WebView قدیمی (اندروید ۶): NodeList.forEach برای همه ی کد ها */
  if (window.NodeList && !NodeList.prototype.forEach) NodeList.prototype.forEach = Array.prototype.forEach;
  if (window.HTMLCollection && !HTMLCollection.prototype.forEach) HTMLCollection.prototype.forEach = Array.prototype.forEach;

  /* ---------- لایه ی ذخیره سازی امن (بی صدا؛ داده های بزرگ از مسیر SQLite تکه‌ای می روند) ---------- */
  function storeGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function storeSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function storeJSON(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }

  /* گزارش خطای داخلی در ۶.۶.۲ به درخواست سازنده حذف شد */

  /* ===== فاز ۱: واگرد/ازنو، بازیابی پس از کرش ===== */
  var undoStack = [], redoStack = [], UNDO_MAX = 40;
  /* کپی سطحی ساختار — رشته ی html تغییرناپذیر است و به اشتراک گذاشته می شود؛
     کلون عمیق قبلی روی کتاب های حجیم (PDF) تا ۴۰×حجم کتاب حافظه می گرفت و کرش می داد */
  function chapsCopy(arr) {
    return (arr || []).map(function (c) { var o = {}; for (var k in c) o[k] = c[k]; return o; });
  }
  function chapsSnap() { return chapsCopy(P.chapters); }
  function clearUndo() { undoStack.length = 0; redoStack.length = 0; updUndoBtns(); }
  function snapChap() { var c = ensureChapter(); return c ? { name: P.name, chapId: c.id, html: c.html } : null; }
  function pushUndoEntry(en) {
    if (!en) return;
    if (en.t === 'html' && en.before && en.after && en.before.html === en.after.html) return;
    undoStack.push(en); if (undoStack.length > UNDO_MAX) undoStack.shift();
    redoStack.length = 0; updUndoBtns();
  }
  function pushHtmlUndo(before) { var after = snapChap(); pushUndoEntry(before && after ? { t: 'html', before: before, after: after } : null); }
  function pushChapsUndo(beforeArr) { pushUndoEntry({ t: 'chapters', before: beforeArr, after: chapsSnap() }); }
  function applyEntry(en, dir) {
    var st = en[dir];
    if (en.t === 'html') {
      var c = chap(st.chapId); if (!c) { toast('فصل مربوطه پیدا نشد'); return false; }
      c.html = st.html; save();
      if (selChapter === st.chapId) { blkBarHide(); var r = document.getElementById('rich'); if (r) r.innerHTML = c.html; }
    } else {
      P.chapters = chapsCopy(st);
      if (!chap(selChapter)) selChapter = P.chapters.length ? P.chapters[0].id : null;
      save(); w2();
    }
    return true;
  }
  function updUndoBtns() {
    var u = document.getElementById('ub_u'), r = document.getElementById('ub_r');
    if (u) u.disabled = !undoStack.length;
    if (r) r.disabled = !redoStack.length;
  }
  /* جستجو/جایگزینی و اصلاح نگارش روی گره های متنی (رسانه ها دست نمی خورند) */
  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function countInDOM(root, q, cs) {
    var n = 0, tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), x;
    var Lq = cs ? q : q.toLowerCase();
    while ((x = tw.nextNode())) {
      var s = x.nodeValue || ''; if (!s) continue;
      var src = cs ? s : s.toLowerCase(), i = 0;
      while ((i = src.indexOf(Lq, i)) > -1) { n++; i += Lq.length; }
    }
    return n;
  }
  function replaceInDOM(root, q, r, cs) {
    var n = 0, tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), nodes = [], x;
    while ((x = tw.nextNode())) nodes.push(x);
    var Lq = cs ? q : q.toLowerCase();
    nodes.forEach(function (t) {
      var s = t.nodeValue || ''; if (!s) return;
      var src = cs ? s : s.toLowerCase(), i = 0, cnt = 0;
      while ((i = src.indexOf(Lq, i)) > -1) { cnt++; i += Lq.length; }
      if (!cnt) return;
      n += cnt;
      t.nodeValue = s.replace(new RegExp(escRe(q), cs ? 'g' : 'gi'), r);
    });
    return n;
  }
  function applyPairsDOM(root, pairs) {
    var n = 0, tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), nodes = [], x;
    while ((x = tw.nextNode())) nodes.push(x);
    nodes.forEach(function (t) {
      var s = t.nodeValue || ''; if (!s) return;
      var tot = 0;
      pairs.forEach(function (pr) { var parts = s.split(pr[0]); tot += parts.length - 1; s = parts.join(pr[1]); });
      if (tot) { t.nodeValue = s; n += tot; }
    });
    return n;
  }
  applyPairsDOM.countOnly = function (root, pairs) {
    var n = 0, tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), x;
    while ((x = tw.nextNode())) {
      var s = x.nodeValue || ''; if (!s) continue;
      pairs.forEach(function (pr) { var parts = s.split(pr[0]); n += parts.length - 1; });
    }
    return n;
  };
  function dataURLtoBlob(d) {
    var parts = String(d).split(','), mime = (parts[0].match(/data:([^;]+)/) || [])[1] || 'application/octet-stream';
    var b = atob(parts[1]), u = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return new Blob([u], { type: mime });
  }

/* ماژول جدا شد: qr.js (پیش از app.js بارگذاری می‌شود) */

  /* ===== صفحه آرایی و چاپ ===== */
  var PAGE_SIZES = [['a4', 'A4', 210, 297], ['a5', 'A5', 148, 210], ['b5', 'B5', 176, 250], ['raghel', 'قطع رقعی', 170, 240], ['viziri', 'قطع وزیری', 165, 235], ['rahli', 'قطع رحلی', 225, 320], ['custom', 'اندازه ی سفارشی', 0, 0]];
  function pageDims(pg) {
    var f = PAGE_SIZES.filter(function (x) { return x[0] === pg.size; })[0] || PAGE_SIZES[0];
    return { w: pg.size === 'custom' ? (+pg.w || 210) : f[2], h: pg.size === 'custom' ? (+pg.h || 297) : f[3] };
  }
  function coverHTMLFor(pj, W, H) {
    var cv = pj.cover;
    var html = '<div style="position:relative;width:' + W + 'mm;height:' + H + 'mm;overflow:hidden;' +
      (cv.bg ? 'background-image:url(\'' + cv.bg + '\');background-size:cover;background-position:center;' : 'background:' + cv.color + ';') + '">' +
      (cv.bg ? '<div style="position:absolute;inset:0;background:' + cv.color + ';opacity:' + cv.ov + '"></div>' : '') +
      coverInner(cv, H, 'mm', pj) + '</div>';
    return html;
  }
  function coverInner(cv, Hpx, unit, cur) {
    var u = unit || 'mm';
    var pos = cv.tpl === 2 ? 'top:8%;right:0;left:0;text-align:center;'
      : cv.tpl === 3 ? 'bottom:10%;right:8%;left:8%;text-align:center;'
      : 'top:50%;left:0;right:0;transform:translateY(-50%);text-align:center;';
    return '<div style="position:absolute;' + pos + 'color:#fff">' +
      '<div style="font-size:' + Math.round(Hpx * 0.052) + u + ';font-weight:800;line-height:1.5">' + esc(cv.title || (cur ? cur.title : '') || '') + '</div>' +
      (cv.sub ? '<div style="font-size:' + Math.round(Hpx * 0.026) + u + ';opacity:.85;margin-top:1.2%">' + esc(cv.sub) + '</div>' : '') +
      (cv.tpl === 1 ? '<div style="width:15' + u + ';height:1' + u + ';background:#fff;opacity:.7;margin:4% auto"></div>' : '') +
      '<div style="font-size:' + Math.round(Hpx * 0.024) + u + ';opacity:.9;margin-top:3%">' + esc(cv.author || (cur ? cur.author : '') || '') + '</div>' +
      (cv.publisher ? '<div style="font-size:' + Math.round(Hpx * 0.02) + u + ';opacity:.7;margin-top:1.5%">' + esc(cv.publisher) + '</div>' : '') +
      '</div>' +
      (cv.tpl === 4 ? '<div style="position:absolute;inset:4%;border:2px solid #fff;opacity:.55;border-radius:6px"></div>' : '') +
      (cv.tpl === 5 ? '<div style="position:absolute;bottom:0;left:0;right:0;height:26%;background:#fff;opacity:.14"></div>' : '');
  }
  function coverPNG(cv, cb) {
    var W = 840, H = 1188;
    var cv2 = document.createElement('canvas'); cv2.width = W; cv2.height = H;
    var c = cv2.getContext('2d');
    function draw() {
      c.fillStyle = cv.color || '#123a5e'; c.globalAlpha = cv.bg ? Math.min(1, +cv.ov || 0.35) : 1;
      c.fillRect(0, 0, W, H); c.globalAlpha = 1;
      c.fillStyle = '#fff'; c.textAlign = 'center';
      var ty = H * 0.42;
      c.font = '800 ' + Math.round(H * 0.052) + 'px Vazirmatn, Tahoma, sans-serif';
      c.fillText(cv.title || P.title || '', W / 2, ty);
      if (cv.sub) { c.font = Math.round(H * 0.026) + 'px Vazirmatn, Tahoma, sans-serif'; c.globalAlpha = .85; c.fillText(cv.sub, W / 2, ty + H * 0.05); c.globalAlpha = 1; }
      c.font = Math.round(H * 0.024) + 'px Vazirmatn, Tahoma, sans-serif';
      c.fillText(cv.author || P.author || '', W / 2, ty + H * 0.11);
      if (cv.publisher) { c.globalAlpha = .7; c.fillText(cv.publisher, W / 2, ty + H * 0.15); c.globalAlpha = 1; }
      cb(cv2.toDataURL('image/png'));
    }
    if (cv.bg) {
      var im = new Image();
      im.onload = function () {
        var k = Math.max(W / im.width, H / im.height);
        c.drawImage(im, (W - im.width * k) / 2, (H - im.height * k) / 2, im.width * k, im.height * k);
        draw();
      };
      im.onerror = function () { draw(); };
      im.src = cv.bg;
    } else draw();
  }
  /* موتور صفحه بندی: شکست بین بلوک ها، تکرار سربرگ جدول، عنوان تنها در انتهای صفحه نمی ماند */
  function paginateContent(srcHtml, contentW, contentH, base) {
    var meas = document.createElement('div');
    meas.style.cssText = 'position:absolute;left:-99999px;top:0;visibility:hidden;box-sizing:content-box;width:' + contentW + 'px;' + base;
    document.body.appendChild(meas);
    var tmp = document.createElement('div'); tmp.innerHTML = srcHtml || '';
    var pages = [], cur = [], curH = 0;
    function hOf(node) {
      meas.innerHTML = '';
      meas.appendChild(node.cloneNode(true));
      var cs = getComputedStyle(node);
      return meas.scrollHeight + (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0);
    }
    function closePage() { if (cur.length) { pages.push(cur.join('')); cur = []; curH = 0; } }
    function isHeading(el) { return /^(H1|H2|H3|H4)$/i.test(el.tagName || ''); }
    function isNoSplit(el) { return /^(IMG|VIDEO|AUDIO|FIGURE|IFRAME)$/i.test(el.tagName || '') || (el.classList && (el.classList.contains('bk-item') || el.classList.contains('bk-note') || el.classList.contains('bk-cardq') || el.classList.contains('bk-quiz'))); }
    function addEl(el) {
      var h = hOf(el);
      if (isNoSplit(el) && h > contentH) {          /* عنصر بلندتر از صفحه: محدود شود */
        var cl = el.cloneNode(true);
        if (cl.tagName === 'IMG' || cl.tagName === 'VIDEO') { cl.style.maxHeight = Math.floor(contentH) + 'px'; cl.style.width = 'auto'; cl.style.maxWidth = '100%'; }
        else cl.style.maxHeight = Math.floor(contentH) + 'px'; cl.style.overflow = 'hidden';
        el = cl; h = contentH;
      }
      if (isHeading(el) && curH > 0 && curH + h > contentH * 0.82) closePage();   /* یتیم نشدن عنوان */
      else if (curH + h > contentH + 2) closePage();
      cur.push(el.outerHTML ? el.outerHTML : ''); curH += h;
    }
    function addTable(tbl) {
      var rows = [].slice.call(tbl.rows);
      if (!rows.length) { addEl(tbl); return; }
      var headRows = tbl.tHead ? [].slice.call(tbl.tHead.rows) : [];
      var bodyRows = rows.filter(function (r) { return headRows.indexOf(r) < 0; });
      var open = null, used = 0;
      function startTable() {
        open = document.createElement('table');
        open.className = tbl.className; open.setAttribute('style', tbl.getAttribute('style') || '');
        if (headRows.length) { var th = document.createElement('thead'); headRows.forEach(function (r) { th.appendChild(r.cloneNode(true)); }); open.appendChild(th); }
        cur.push(open.outerHTML.replace('</table>', '')); curH += 24; used = 0;
      }
      function endTable() { if (open) { cur[cur.length - 1] = open.outerHTML; open = null; closePage(); } }
      startTable();
      bodyRows.forEach(function (r) {
        var rh = hOf(r);
        if (used + rh > contentH && used > 0) { endTable(); startTable(); }
        open.appendChild(r.cloneNode(true)); used += rh;
      });
      endTable();
    }
    [].slice.call(tmp.childNodes).forEach(function (node) {
      if (node.nodeType === 3) { if ((node.nodeValue || '').trim()) { var p = document.createElement('p'); p.textContent = node.nodeValue; addEl(p); } return; }
      if (node.nodeType !== 1) return;
      if (node.tagName === 'TABLE' || (node.classList && node.classList.contains('bk-table'))) addTable(node);
      else addEl(node);
    });
    closePage();
    meas.remove();
    return pages.length ? pages : [''];
  }
  function buildPrintDoc(pj) {
    var pg = pj.page || {}, st = pj.styles || {};
    if (!pg.size) pg = { size: 'a4', w: 210, h: 297, mt: 20, mr: 15, mb: 20, ml: 15, header: '', footer: '', pnum: true };
    var d = pageDims(pg), PX = 96 / 25.4;
    var fam = (pj.look && pj.look.font) || 'Tahoma';
    var uf = (pj.fonts || []).filter(function (f) { return f.n === fam; })[0];
    var ffCss = uf ? '@font-face{font-family:\'' + fam + '\';src:url(' + uf.d + ')}' : '';
    var cW = (d.w - pg.ml - pg.mr) * PX, cH = (d.h - pg.mt - pg.mb) * PX;
    var base = 'font-family:' + fam + ',Tahoma,sans-serif;font-size:' + (st.body || 15) + 'px;line-height:' + (st.bodyLH || 1.9) + ';direction:rtl;';
    var toc = [], lof = [], lot = [];
    var bodyPages = [];
    (pj.chapters || []).forEach(function (c, ci) {
      var pages = paginateContent(c.html || '', cW, cH, base + 'text-align:justify;');
      pages.forEach(function (ph, pi) {
        bodyPages.push({ ch: ci, html: ph });
        if (pi === 0) toc.push({ t: c.title, p: -1 });
      });
      var t2 = document.createElement('div'); t2.innerHTML = c.html || '';
      t2.querySelectorAll('figure.bk-item img, img').forEach(function (im) {
        var cap = im.alt || (im.closest('figure') && im.closest('figure').querySelector('figcaption') ? im.closest('figure').querySelector('figcaption').textContent : '');
        if (cap) lof.push({ t: cap, p: -1 });
      });
      t2.querySelectorAll('table').forEach(function (tb) {
        var hd = tb.querySelector('th, td');
        lot.push({ t: hd ? hd.textContent.trim().slice(0, 40) : 'جدول', p: -1 });
      });
    });
    /* فهرست ها و پاسخنامه به عنوان صفحات آغازین/پایانی */
    function listPage(title, items, kind) {
      var h = '<h2 style="font-size:' + (st.h2 || 19) + 'px;margin:0 0 14px">' + title + '</h2>';
      items.forEach(function (it) {
        h += '<div style="display:flex;align-items:baseline;gap:6px;font-size:13px;margin:7px 0">' +
          '<span style="flex:1">' + esc(it.t) + '</span><span style="letter-spacing:2px;opacity:.4">…</span><b class="pn-r"></b></div>';
      });
      return h;
    }
    var frontHtml = '';
    frontHtml += '<div class="frontpg">' + listPage('فهرست مطالب', toc) + '</div>';
    if (lof.length) frontHtml += '<div class="frontpg">' + listPage('فهرست تصاویر', lof) + '</div>';
    if (lot.length) frontHtml += '<div class="frontpg">' + listPage('فهرست جداول', lot) + '</div>';
    var meas2 = document.createElement('div');
    meas2.style.cssText = 'position:absolute;left:-99999px;top:0;visibility:hidden;width:' + cW + 'px;' + base;
    document.body.appendChild(meas2);
    var tmpF = document.createElement('div'); tmpF.innerHTML = frontHtml;
    var frontPages = [];
    [].slice.call(tmpF.children).forEach(function (sec) {
      var sub = paginateContent(sec.innerHTML, cW, cH, base);
      sub.forEach(function (ph) { frontPages.push({ cls: sec.className, html: ph }); });
    });
    meas2.remove();
    /* پاسخنامه ی آزمون ها */
    var answers = [];
    (pj.chapters || []).forEach(function (c) {
      var t3 = document.createElement('div'); t3.innerHTML = c.html || '';
      t3.querySelectorAll('.bk-quiz').forEach(function (q, qi) {
        var qt = q.querySelector('.qq, p');
        var a = q.getAttribute('data-a') || '';
        var atxt = a;
        try { atxt = decodeURIComponent(a); } catch (e) { }
        if (q.getAttribute('data-ty') === 'mc') atxt = 'گزینه ی ' + faNum((+atxt + 1));
        if (q.getAttribute('data-ty') === 'tf') atxt = +atxt ? 'درست' : 'غلط';
        answers.push({ t: (qt ? qt.textContent.trim().slice(0, 60) : 'سؤال ' + faNum(qi + 1)), a: atxt });
      });
    });
    var answerPages = answers.length ? paginateContent(listPage('پاسخنامه', answers.map(function (x) { return { t: x.t + ' — ' + x.a }; })), cW, cH, base).map(function (h) { return { cls: 'frontpg', html: h }; }) : [];
    var frontN = frontPages.length;
    var chStart = {};
    bodyPages.forEach(function (bp, i) { if (!(bp.ch in chStart)) chStart[bp.ch] = frontN + i + 1; });
    toc.forEach(function (e, i) { e.p = chStart[i] || 1; });
    lof.forEach(function (e) { e.p = 0; }); lot.forEach(function (e) { e.p = 0; });
    /* صفحات نهایی */
    var PH = frontPages.map(function (f) { return { cls: 'front', html: f.html }; })
      .concat(bodyPages.map(function (b) { return { cls: 'body', html: b.html }; }))
      .concat(answerPages);
    var pageHtml = PH.map(function (pgx, i) {
      var num = i + 1;
      var hd = pg.cls !== 'front' || i > 0 ? (pg.header || pj.title || '') : '';
      return '<div class="pg"><div class="pghd">' + esc(hd) + '</div><div class="pgc">' + pgx.html + '</div>' +
        '<div class="pgft">' + esc(pg.footer || '') + '</div>' + (pg.pnum ? '<div class="pgn">' + faNum(num) + '</div>' : '') + '</div>';
    }).join('\n');
    var coverPg = pj.cover && pj.cover.on ? '<div class="pg covpg"><div class="pgc" style="inset:0">' + coverHTMLFor(pj, d.w, d.h) + '</div></div>' : '';
    var css = ffCss + ' body{margin:0;background:#e8eaf0;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
      '.pg{width:' + d.w + 'mm;height:' + d.h + 'mm;background:#fff;position:relative;overflow:hidden;margin:0 auto 8px;page-break-after:always;break-after:page}' +
      '@media print{body{background:#fff}.pg{margin:0}}' +
      '.pgc{position:absolute;top:' + pg.mt + 'mm;bottom:' + pg.mb + 'mm;left:' + pg.ml + 'mm;right:' + pg.mr + 'mm;' + base + 'text-align:justify}' +
      '.pghd{position:absolute;top:' + (pg.mt / 2.6) + 'mm;left:' + pg.ml + 'mm;right:' + pg.mr + 'mm;font-size:8.5pt;opacity:.6;border-bottom:1px solid #0002;padding-bottom:1mm;direction:rtl}' +
      '.pgft{position:absolute;bottom:' + (pg.mb / 2.6) + 'mm;left:' + pg.ml + 'mm;right:' + pg.mr + 'mm;font-size:8.5pt;opacity:.6;direction:rtl;text-align:right}' +
      '.pgn{position:absolute;bottom:' + (pg.mb / 2.6) + 'mm;left:0;right:0;text-align:center;font-size:9pt;direction:rtl}' +
      '.pgc h1{font-size:' + (st.h1 || 24) + 'px;margin:0 0 12px}.pgc h2{font-size:' + (st.h2 || 19) + 'px;margin:14px 0 8px}.pgc h3{font-size:' + (st.h3 || 16) + 'px;margin:12px 0 6px}' +
      '.pgc table{border-collapse:collapse;width:100%;direction:rtl}.pgc td,.pgc th{border:1px solid #999;padding:5px 7px;font-size:12.5px}.pgc th{background:#f0f3f8}' +
      '.pgc blockquote{border-right:3px solid #8898b0;margin:10px 0;padding:4px 12px;color:#445;opacity:.9;font-size:' + (st.quote || 14) + 'px}' +
      '.pgc .fnlist{border-top:1px dashed #99a;margin-top:14px;padding-top:6px;font-size:' + (st.footnote || 11) + 'px;opacity:.85}' +
      '.pgc sup.fn{font-size:.7em}';
    var doc = '<!DOCTYPE html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>' + esc(pj.title || pj.name || 'کتاب') + '</title><style>' + css + '.bk-tl{border:1.5px solid #bbb;border-radius:10px;padding:10px;margin:12px 0}.bk-tl>b{display:block;margin-bottom:6px}.bk-tl ol{list-style:none;margin:0;padding:0}.bk-tl li{padding:4px 14px 0 0;position:relative}.bk-tl li::before{content:"";position:absolute;right:0;top:9px;width:9px;height:9px;border-radius:50%;background:#555}.bk-prog{height:18px;border-radius:9px;background:#e5e5e5;position:relative;overflow:hidden;margin:10px 0}.bk-prog i{display:block;height:100%;background:#27ae60}.bk-prog span{position:absolute;top:0;left:0;right:0;text-align:center;font-size:11px;font-weight:700}</style></head><body>' + coverPg + pageHtml + '</body></html>';
    return { html: doc, pages: PH.length + (pj.cover && pj.cover.on ? 1 : 0), toc: toc, lof: lof, lot: lot, answers: answers, dims: d };
  }

  /* ===== اعتبارسنجی پیش از خروجی ===== */
  function validateBook() {
    var items = [];
    var empty = 0, noAlt = 0, bigKb = 0;
    (P.chapters || []).forEach(function (c) {
      if (!String(c.title || '').trim()) items.push({ sev: 'err', msg: 'سرفصلی بدون عنوان وجود دارد', ch: c.id });
      var t = document.createElement('div'); t.innerHTML = c.html || '';
      var words = (t.textContent || '').trim();
      if (c.enc) { items.push({ sev: 'warn', msg: 'سرفصل «' + (c.title || 'بی نام') + '» رمزنگاری واقعی شده است؛ متن آن فقط در خروجی کتاب (APK/HTML تکی/PWA) باز می‌شود', ch: c.id }); }
      else if (!words) { empty++; items.push({ sev: 'warn', msg: 'سرفصل «' + (c.title || 'بی نام') + '» خالی است', ch: c.id }); }
      t.querySelectorAll('img:not([alt]), img[alt=""]').forEach(function () { noAlt++; });
      bigKb += Math.round((c.html || '').length * 0.75 / 1024);
      t.querySelectorAll('.bk-quiz').forEach(function (q) { if (!q.getAttribute('data-a') && q.getAttribute('data-a') !== '0') items.push({ sev: 'err', msg: 'آزمونی بدون پاسخ در «' + (c.title || '') + '»', ch: c.id }); });
    });
    if (!String(P.title || '').trim()) items.push({ sev: 'warn', msg: 'عنوان کتاب خالی است', tab: 'book' });
    if (!String(P.author || '').trim()) items.push({ sev: 'warn', msg: 'نام تهیه کننده خالی است', tab: 'book' });
    var fam = P.look && P.look.font;
    var builtIn = BUILTIN_FONTS;
    if (builtIn.indexOf(fam) < 0 && !(P.fonts || []).some(function (f) { return f.n === fam; })) items.push({ sev: 'err', msg: 'فونت انتخابی («' + fam + '») موجود نیست', tab: 'look' });
    if (!SQLB && bigKb > 3600) items.push({ sev: 'warn', msg: 'حجم رسانه های کتاب زیاد است (' + faNum(bigKb) + ' کیلوبایت)؛ پشتیبان بگیرید', tab: 'settings' });
    if (noAlt) items.push({ sev: 'warn', msg: faNum(noAlt) + ' تصویر بدون متن جایگزین (برای فهرست تصاویر و ناآبینایان)', tab: 'content' });
    return items;
  }
  function validateSheet(goCb) {
    var items = validateBook();
    var errs = items.filter(function (x) { return x.sev === 'err'; });
    var warns = items.filter(function (x) { return x.sev === 'warn'; });
    var checks = [
      ['متن و فصل ها', P.chapters.length > 0], ['تصاویر و رسانه ها', true],
      ['فهرست مطالب', P.chapters.length > 0], ['فونت ها', !errs.some(function (e) { return e.msg.indexOf('فونت') > -1; })],
      ['اطلاعات کتاب', !!P.title && !!P.author]
    ];
    dialog('بررسی آمادگی خروجی',
      checks.map(function (c2) { return '<div class="vrow">' + (c2[1] ? '✅' : '⚠️') + ' <span>' + c2[0] + '</span></div>'; }).join('') +
      '<div class="vsep"></div>' +
      (items.length
        ? items.map(function (x, i) {
          return '<div class="vrow vtap" data-i="' + i + '">' + (x.sev === 'err' ? '⛔' : '⚠️') + ' <span style="flex:1">' + esc(x.msg) + '</span></div>';
        }).join('')
        : '<div class="vrow">✅ <span>مشکلی پیدا نشد — آماده ی خروجی</span></div>'),
      [
        { t: 'انصراف' },
        {
          t: errs.length ? 'با وجود خطا ادامه بده' : 'ادامه ی خروجی', cls: 'primary', fn: function (mk) {
            document.querySelectorAll('.mask').forEach(function (x) { x.remove(); });
            flush(); goCb();
          }
        }
      ]);
    document.querySelectorAll('.vtap').forEach(function (r2) {
      r2.onclick = function () {
        var it = items[+r2.dataset.i]; if (!it) return;
        if (it.ch != null) { selChapter = it.ch; go('content'); }
        else if (it.tab) go(it.tab);
      };
    });
  }

  /* ===== درج تصویر — بدون هیچ سقف یا تغییر: دقیقاً همان فایل کاربر ===== */
  function processImgFile(dUrl, cb) { cb(dUrl); }

  /* ===== آداپتور ذخیره سازی: SQLite بومی در صورت وجود پل، وگرنه localStorage ===== */
  var SQLB = (function () { try { return (window.SqlStore && window.SqlStore.ready && window.SqlStore.ready()) ? window.SqlStore : null; } catch (e) { return null; } })();
  /* ===== انتقال تکه‌ای داده‌های بزرگ از پل اندروید — بدون هیچ سقف حجمی =====
     پل WebView روی رشته‌های خیلی بزرگ خطا می‌داد؛ حالا داده در تکه‌های ۳ مگابایتی می‌رود. */
  var XCH = 3 * 1048576;
  function xferSend(str) {
    AndroidBridge.xferBegin();
    for (var i = 0; i < str.length; i += XCH) AndroidBridge.xferChunk(str.substr(i, XCH));
  }
  function sqlbGetAll() {
    if (SQLB.readBegin) {
      var n = SQLB.readBegin(), s = '';
      for (var i = 0; i < n; i += XCH) s += SQLB.readSlice(i, XCH);
      SQLB.readEnd();
      return s;
    }
    return SQLB.getAll();
  }
  function sqlbPutAll(js) {
    if (SQLB.putBegin) {
      SQLB.putBegin();
      for (var i = 0; i < js.length; i += XCH) SQLB.putChunk(js.substr(i, XCH));
      return SQLB.putAllEnd();
    }
    return SQLB.putAll(js);
  }
  function sqlbMergePut(js) {
    if (SQLB.putBegin) {
      SQLB.putBegin();
      for (var i = 0; i < js.length; i += XCH) SQLB.putChunk(js.substr(i, XCH));
      return SQLB.mergePutEnd();
    }
    return SQLB.mergePut(js);
  }
  /* نگهبان خواندن دیتابیس: «خوانده نشد» (سقف ردیف اندروید و ...) هرگز «خالی» فرض نمی‌شود —
     در خطا، ذخیره‌سازی کامل بلوکه می‌شود تا کتاب‌های موجود در SQLite از بین نروند */
  var DBReadOK = true, dbReadWarned = false;
  function sqlbCount() { if (!SQLB || !SQLB.count) return -1; try { return +SQLB.count(); } catch (e) { return -1; } }
  function dbReadFail() {
    if (dbReadWarned) return; dbReadWarned = true;
    toast('خطا در خواندن کتاب‌های ذخیره‌شده! برای جلوگیری از دست رفتن داده، ذخیره‌سازی موقتاً متوقف شد — برنامه را ببندید و دوباره باز کنید', 8000);
  }
  function projAll() {
    if (SQLB) {
      var o = null;
      try { o = JSON.parse(sqlbGetAll() || '{}'); } catch (e) { o = null; }
      if (o && typeof o === 'object') {
        if (Object.keys(o).length || sqlbCount() <= 0) { DBReadOK = true; return o; }
        DBReadOK = false; dbReadFail(); return o;   /* دیتابیس پُر است اما خوانده نشد */
      }
      if (sqlbCount() > 0) { DBReadOK = false; dbReadFail(); }
    }
    return storeJSON(KEY, {});
  }
  function projSave(a) {
    if (SQLB && !DBReadOK) { dbReadFail(); return false; }
    var js = JSON.stringify(a);                    /* فقط یک بار serialize — قبلاً دو بار بود و حافظه دوبرابر می شد */
    if (SQLB) {
      try {
        if (sqlbPutAll(js)) {
          if (js.length < 4 * 1048576) { try { localStorage.setItem(KEY, js); } catch (e) { } } /* آینهٔ بی‌لاگ فقط برای دیتابیس کوچک؛ سهمیهٔ localStorage محدود است */
          return true;
        }
      } catch (e) { }
    }
    return storeSet(KEY, js);
  }
  /* ذخیرهٔ جراحی‌وار فقط یک پروژه — دیتابیس حجیم با هر ذخیره بازپارس/بازنویسی نمی‌شود
     (ریشه‌ی کرش PDF دوم: هر ذخیره کل دیتابیس را از نو رشته‌سازی می‌کرد و حافظه را می‌کشت) */
  function projMergeSave(pj) {
    if (!pj || !pj.name) return false;
    if (SQLB && !DBReadOK) { dbReadFail(); return false; }
    var one = {}; one[pj.name] = pj;
    if (SQLB) {
      try {
        if (sqlbMergePut(JSON.stringify(one))) {
          try { localStorage.removeItem(KEY); } catch (e) { }   /* آینهٔ کهنه نمانَد */
          return true;
        }
      } catch (e) { }
    }
    var a = all(); a[pj.name] = pj;                    /* پل قدیمی/مرورگر: مسیر کامل */
    return projSave(a);
  }
  /* حذف جراحی‌وار: فقط همان سطر در SQLite — بدون بازنویسی کل دیتابیس */
  function projDeletePersist(name, a) {
    if (SQLB && !DBReadOK) { dbReadFail(); return false; }
    if (SQLB && SQLB.removeProjects) {
      try {
        if (SQLB.removeProjects(JSON.stringify([name]))) {
          try { localStorage.removeItem(KEY); } catch (e) { }
          return true;
        }
      } catch (e) { }
    }
    return projSave(a);                                /* پل قدیمی: مسیر کامل */
  }
  function dbMigrate() {
    if (!SQLB) return false;
    try {
      if (SQLB.getMeta('migrated') === '1') return true;
      /* نگهبان: اگر SQLite از قبل پروژه دارد، هرگز با اسنپ‌شات localStorage بازنویسی نشود
         (آینهٔ localStorage برای دیتابیس‌های حجیم حذف می‌شود — بازنویسی یعنی پاک‌شدن کتاب‌ها) */
      if (sqlbCount() <= 0) SQLB.putAll(JSON.stringify(storeJSON(KEY, {})));
      SQLB.putMeta('migrated', '1');
      return true;
    } catch (e) { SQLB = null; return false; }                              /* در خطا: همان localStorage */
  }

/* ماژول جدا شد: backup-crypto.js (پیش از app.js بارگذاری می‌شود) */

  function storeDel(k) { try { localStorage.removeItem(k); } catch (e) { } }
  /* ---------- تنظیمات برنامه (پیش فرض ها) ---------- */
  function pref(k, d) {
    var v = storeGet('bm.' + k, '');
    if (v === '') return d;
    return (d === true || d === false) ? v === '1' : v;
  }
  function setPref(k, v) { storeSet('bm.' + k, v === true ? '1' : v === false ? '0' : String(v)); }
  /* حذف های حساس: در صورت خاموش بودن «تایید پیش از حذف» بدون دیالوگ اجرا می شود */
  function maybeConfirm(title, msg, cb, danger) {
    if (pref('confirmDel', true)) confirmBox(title, msg, cb, danger);
    else cb();
  }

/* ماژول جدا شد: persian.js (پیش از app.js بارگذاری می‌شود) */

/* ماژول جدا شد: sha256.js (پیش از app.js بارگذاری می‌شود) */

  function blank(name) {
    return {
      name: name || 'کتاب من', title: 'عنوان کتاب', author: 'نام تهیه کننده',
      desc: '', version: '1.0.0', showMenu: true, menuStyle: 'grid',
      icon: '', clickSound: '', site: 'http://کتاب ساز اندروید', email: '', phone: '',
      chapters: [],
      look: {
        menuBg: '#eaf6ff', menuBg2: '#bfe0f5', menuText: '#0f3f6b', headerBg: '#1e7fc4', headerText: '#ffffff',
        pageBg: '#eef3f8', contentBg: '#ffffff', textColor: '#22303c', font: 'Tahoma', fontSize: 15,
        radius: 12, animation: 'slideUp'
      },
      look2: { splash: true, splashText: 'در حال بارگذاری کتاب...', bgImage: '', theme: 'آبی' },
      library: [], products: '',
      fonts: [],
      page: { size: 'a4', w: 210, h: 297, mt: 20, mr: 15, mb: 20, ml: 15, header: '', footer: '', pnum: true },
      styles: { body: 15, bodyLH: 1.9, h1: 24, h2: 19, h3: 16, quote: 14, caption: 12, footnote: 11 },
      cover: { on: false, tpl: 0, bg: '', color: '#123a5e', ov: 0.35, title: '', sub: '', author: '', publisher: '' },
      misc: { pkg: 'com.learnniko.mybook', appName: 'کتاب من', minSdk: '21', globalPass: '', exitConfirm: true, orientation: 'auto', bookPkg: '', bookVer: 1 },
      features: {
        search: true, copy: true, night: true, bookmark: true, share: true, zoom: true,
        fontBtn: true, clickSound: true, offline: true, responsive: true, lock: true, media: true
      }
    };
  }

  function normalizeProject(p) {
    var b = blank();
    p.name = p.name || 'کتاب من';
    p.features = p.features || b.features; p.misc = p.misc || b.misc;
    if (!/^[0-9a-f]{8}$/.test(p.misc.bookPkg || '')) p.misc.bookPkg = newBookPkg(); /* پکیج ثابت کتاب خروجی: یک بار ساخته و برای همیشه حفظ می‌شود */
    if (!(parseInt(p.misc.bookVer, 10) >= 1)) p.misc.bookVer = 1;
    p.look = p.look || b.look; p.look2 = p.look2 || b.look2;
    p.library = Array.isArray(p.library) ? p.library : [];
    p.products = p.products || '';
    p.chapters = Array.isArray(p.chapters) ? p.chapters : [];
    p.chapters.forEach(function (c) { if (c.enc) { c.html = ''; } else if (c.html) { c.html = sanitizeHtml(c.html); } }); /* پاک‌سازی HTML واردشده هنگام Import/بازکردن پروژه */
    if (!p.created) p.created = Date.now();
    if (!p.updated) p.updated = Date.now();
    p.fonts = Array.isArray(p.fonts) ? p.fonts : [];
    p.page = p.page || { size: 'a4', w: 210, h: 297, mt: 20, mr: 15, mb: 20, ml: 15, header: '', footer: '', pnum: true };
    p.styles = p.styles || { body: 15, bodyLH: 1.9, h1: 24, h2: 19, h3: 16, quote: 14, caption: 12, footnote: 11 };
    p.cover = p.cover || { on: false, tpl: 0, bg: '', color: '#123a5e', ov: 0.35, title: '', sub: '', author: '', publisher: '' };
    /* حداکثر دو سطح: سرفصل و زیرفصل — زیرِ زیرفصل به سطح دوم آورده می شود */
    (function () {
      var ids = {}; p.chapters.forEach(function (c) { ids[c.id] = true; });
      function topOf(c) { var steps = 0; while (c.parent != null && ids[c.parent] && steps < 99) { c = p.chapters.filter(function (x) { return x.id === c.parent; })[0]; if (!c) return null; steps++; if (c.parent == null) return c; } return c.parent == null ? c : null; }
      p.chapters.forEach(function (c) {
        if (c.parent == null) return;
        if (!ids[c.parent]) { c.parent = null; return; }   /* والد گمشده = سرفصل */
        var t = topOf(c);
        if (t && c.id !== t.id) c.parent = t.id;
      });
    })();
    return p;
  }
  /* ===== شروع سریع: قالب‌های آماده ی کتاب ===== */
  var STARTERS = [
    {
      key: 'novel', name: 'قالب رمان و داستان', defName: 'رمان من',
      title: 'رمان من', author: '', desc: 'رمان یا مجموعه داستان شما؛ فصل‌ها را یکی‌یکی بنویسید.',
      look: { menuBg: '#f6ecdd', menuBg2: '#e7d3b5', menuText: '#5b3a1a', headerBg: '#7a4a21', headerText: '#fff7ea', pageBg: '#fbf3e4', contentBg: '#fffdf7', textColor: '#3d2c17', font: 'Tahoma', fontSize: 16, radius: 10, animation: 'slideUp' },
      look2: { splash: true, splashText: 'در حال بارگذاری رمان...', bgImage: '', theme: 'رمان' },
      cover: { on: true, tpl: 0, color: '#7a4a21' },
      chapters: [
        { t: 'فصل اول', h: '<p>ظهرِ یک روز داغ تابستان، وقتی آفتاب از پنجره ی اتاق روی فرش کشیده بود، پیرمرد کتاب کهنه ای را از قفسه پایین آورد و گفت: «این کتاب، مال توست».</p><p>این متن <b>نمونه</b> است؛ آن را با نوشته ی خودتان جایگزین کنید. هر فصل یک سرفصل جدا در تب «محتوا» است.</p><blockquote>«هر کتابی، دری است که اگر بازش کنی، راهت را عوض می‌کند.»</blockquote>' },
        { t: 'فصل دوم', h: '<p>متن فصل دوم را اینجا بنویسید. برای افزودن فصل تازه، از تب «محتوا» دکمه ی «+ سرفصل» را بزنید.</p>' },
        { t: 'درباره نویسنده', h: '<p>نام و شرح کوتاهی درباره ی خودتان اینجا بنویسید.</p>' }
      ]
    },
    {
      key: 'edu', name: 'قالب جزوه آموزشی', defName: 'جزوه آموزشی من', menuStyle: 'list',
      title: 'جزوه آموزشی', author: '', desc: 'جزوه درسی با فصل، درس و آزمون؛ ساختار آماده برای معلم و مدرس.',
      look: { menuBg: '#e7f4ec', menuBg2: '#bfe3cf', menuText: '#14532d', headerBg: '#15803d', headerText: '#ffffff', pageBg: '#f2f8f3', contentBg: '#ffffff', textColor: '#1f2937', font: 'Tahoma', fontSize: 15, radius: 12, animation: 'fadeIn' },
      look2: { splash: true, splashText: 'در حال بارگذاری جزوه...', bgImage: '', theme: 'آموزشی' },
      cover: { on: true, tpl: 1, color: '#15803d' },
      chapters: [
        { t: 'فصل اول: آشنایی', h: '<h3>هدف این جزوه</h3><p>در این جزوه، قدم‌به‌قدم یک موضوع را یاد می‌گیرید. متن نمونه را با محتوای درس خودتان جایگزین کنید.</p><ul><li>هدف جلسه را مشخص کنید</li><li>متن درس را بنویسید</li><li>در پایان، آزمون بگیرید</li></ul>' },
        { t: 'درس اول', parent: 0, h: '<h3>متن درس اول</h3><p>شرح درس را اینجا بنویسید. جدول زیر نمونه است:</p><table class="bk-table"><tr><td><b>عنوان</b></td><td><b>توضیح</b></td></tr><tr><td>مورد اول</td><td>شرح مورد اول</td></tr><tr><td>مورد دوم</td><td>شرح مورد دوم</td></tr></table>' },
        { t: 'درس دوم', parent: 0, h: '<p>متن درس دوم را اینجا بنویسید.</p><blockquote>نکته ی مهم درس را داخل کادر نقل قول بنویسید تا در چشم بماند.</blockquote>' },
        { t: 'آزمون پایان فصل', h: '<p>برای ساختن آزمون چهارگزینه‌ای یا درست/غلط، در ویرایشگر از دکمه ی ستاره (بلوک‌های آموزشی) استفاده کنید.</p>' }
      ]
    },
    {
      key: 'poetry', name: 'قالب شعر و ادبیات', defName: 'دیوان من',
      title: 'دیوان من', author: '', desc: 'مجموعه شعر شما با چیدمان وسط‌چین و حال‌وهوای ادبی.',
      look: { menuBg: '#f6eef5', menuBg2: '#e3c8de', menuText: '#581c48', headerBg: '#86198f', headerText: '#ffffff', pageBg: '#fdf6fb', contentBg: '#fffdfd', textColor: '#3b1f35', font: 'Tahoma', fontSize: 17, radius: 14, animation: 'fadeIn' },
      look2: { splash: true, splashText: 'در حال بارگذاری دیوان...', bgImage: '', theme: 'شعر' },
      cover: { on: true, tpl: 2, color: '#86198f' },
      chapters: [
        { t: 'شعرهای من', h: '<p style="text-align:center">شب آمد و ماه از پنجره خندید<br>دلِ خسته ی من، باز تو را دید<br>این بیت‌ها نمونه‌اند؛<br>شعر خودتان را اینجا بنویسید.</p>' },
        { t: 'شعر تازه', h: '<p style="text-align:center">هر مصرع را در یک خط جدا بنویسید<br>و از دکمه ی وسط‌چین در نوار ویرایشگر استفاده کنید.</p>' },
        { t: 'درباره شاعر', h: '<p>شرح کوتاهی درباره ی خودتان و شعرهایتان اینجا بنویسید.</p>' }
      ]
    },
    {
      key: 'catalog', name: 'قالب کاتالوگ و محصولات', defName: 'کاتالوگ من', menuStyle: 'list',
      title: 'کاتالوگ محصولات', author: '', desc: 'معرفی فروشگاه یا خدمات شما با جدول محصولات و قیمت.',
      look: { menuBg: '#eef2f7', menuBg2: '#cfdce8', menuText: '#1e3a5f', headerBg: '#1d4ed8', headerText: '#ffffff', pageBg: '#f5f7fa', contentBg: '#ffffff', textColor: '#1f2937', font: 'Tahoma', fontSize: 15, radius: 8, animation: 'slideUp' },
      look2: { splash: true, splashText: 'در حال بارگذاری کاتالوگ...', bgImage: '', theme: 'کاتالوگ' },
      cover: { on: true, tpl: 0, color: '#1d4ed8' },
      chapters: [
        { t: 'معرفی فروشگاه', h: '<h3>به فروشگاه ما خوش آمدید</h3><p>شرح کوتاهی درباره ی کسب‌وکار خودتان اینجا بنویسید؛ این متن نمونه است.</p>' },
        { t: 'محصولات', h: '<table class="bk-table"><tr><td><b>محصول</b></td><td><b>توضیح</b></td><td><b>قیمت</b></td></tr><tr><td>محصول نمونه یک</td><td>توضیح کوتاه</td><td>۱۰۰٬۰۰۰ تومان</td></tr><tr><td>محصول نمونه دو</td><td>توضیح کوتاه</td><td>۲۵۰٬۰۰۰ تومان</td></tr></table>' },
        { t: 'راه‌های خرید و تماس', h: '<p>تلفن سفارش: ۰۹۱۲ ــــ ــــ<br>وب‌سایت: www.example.com<br>نشانی: ...</p>' }
      ]
    }
  ];
  function starterList() {
    return STARTERS.map(function (d) { return { key: d.key, name: d.name, desc: d.desc, chapters: d.chapters.length }; });
  }
  function makeStarter(idx, name) {
    var d = STARTERS[idx];
    if (!d) return null;
    var p = blank(name || d.defName);
    p.title = d.title; p.author = d.author || ''; p.desc = d.desc || ''; p.version = '1.0.0';
    p.look = JSON.parse(JSON.stringify(d.look));
    p.look2 = JSON.parse(JSON.stringify(d.look2));
    if (d.cover) p.cover = Object.assign({}, blank().cover, d.cover);
    if (d.menuStyle) p.menuStyle = d.menuStyle;
    p.chapters = d.chapters.map(function (c, i) {
      var ch = { id: i + 1, parent: null, title: c.t, html: sanitizeHtml(c.h) };
      if (c.parent != null && d.chapters[c.parent]) ch.parent = c.parent + 1;
      return ch;
    });
    p.created = p.updated = Date.now();
    p.misc.bookPkg = newBookPkg();
    p.misc.bookVer = 1;
    return p;
  }

  function all() { return projAll(); }
  var saveT = null, dirty = false;
  function flush() {
    saveT = null;
    if (!dirty || !P) return;          /* پروژه ی خالی و دست نخورده ذخیره نشود */
    P.chapters.forEach(function (c) {  /* نشانه های موقت غلط یاب هرگز ذخیره نشوند */
      if (c.html) c.html = String(c.html).replace(/<span class="spell-err">([\s\S]*?)<\/span>/g, '$1');
    });
    if (projMergeSave(P)) { storeSet(CUR, P.name); dirty = false; }
  }
  /* ذخیره ی هوشمند: نوشتن با تاخیر کوتاه تا با هر حرف تایپ، کل پروژه ها رشته سازی نشود */
  function save(now) {
    P.updated = Date.now();
    dirty = true;
    if (saveT) clearTimeout(saveT);
    if (now) flush(); else saveT = setTimeout(flush, 350);
  }
  function load() {
    clearUndo();
    var a = all(), n = storeGet(CUR, null);
    P = (n && a[n]) ? normalizeProject(a[n]) : blank();
    uid = P.chapters.reduce(function (m, c) { return Math.max(m, c.id || 0); }, 0) + 1;
    selChapter = P.chapters.length ? P.chapters[0].id : null;
    dirty = false;
  }

  function el(h) { var d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstChild; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function toast(m, ms) {
    var t = el('<div class="toast">' + esc(m) + '</div>');
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, ms || 2400);
    return t;
  }
  function busy(on, msg) {
    var b = document.getElementById('busy');
    b.style.display = on ? 'flex' : 'none';
    if (msg) b.querySelector('span').textContent = msg;
  }
  function sheet(title, body, w) {
    var mask = el('<div class="mask"><div class="sheet"><div class="sh">' + esc(title) +
      '<button data-close>✕</button></div><div class="sb"></div></div></div>');
    mask.querySelector('.sb').innerHTML = body;
    mask.addEventListener('click', function (e) { if (e.target === mask || e.target.hasAttribute('data-close')) mask.remove(); });
    document.body.appendChild(mask); return mask;
  }
  /* ===== دیالوگ های داخلی (جایگزین prompt/confirm/alert مرورگر) ===== */
  function dialog(title, bodyHtml, buttons) {
    var mask = el('<div class="mask dlg"><div class="dialog"><div class="dh"></div><div class="db"></div><div class="df"></div></div></div>');
    mask.querySelector('.dh').textContent = title;
    mask.querySelector('.db').innerHTML = bodyHtml || '';
    var f = mask.querySelector('.df');
    (buttons || []).forEach(function (b) {
      var btn = el('<button class="btn ' + (b.cls || '') + '">' + esc(b.t) + '</button>');
      btn.onclick = function () {
        if (b.fn) { if (b.fn(mask) === false) return; }   /* false = دیالوگ باز بماند */
        mask.remove();
      };
      f.appendChild(btn);
    });
    mask.addEventListener('click', function (e) { if (e.target === mask) mask.remove(); });
    document.body.appendChild(mask);
    var inp = mask.querySelector('input');
    if (inp) setTimeout(function () { try { inp.focus(); inp.select(); } catch (e) { } }, 80);
    return mask;
  }
  function ask(title, value, cb, hint) {
    var m = dialog(title, '<div class="fwrap"><input id="dlgin" value="' + esc(value || '') + '">' +
      '<small class="ferr" id="dlgerr"></small></div>' +
      (hint ? '<p class="hint">' + esc(hint) + '</p>' : ''), [
      { t: 'انصراف' },
      {
        t: 'تأیید', cls: 'primary', fn: function (mk) {
          var inp = mk.querySelector('#dlgin'), v = inp.value.trim(), er = mk.querySelector('#dlgerr');
          if (!v) {
            er.textContent = 'این فیلد نمی تواند خالی باشد';
            inp.style.borderColor = 'var(--dan)';
            inp.classList.add('shake'); setTimeout(function () { inp.classList.remove('shake'); }, 400);
            inp.focus();
            return false;
          }
          cb(v);
        }
      }
    ]);
    m.querySelector('#dlgin').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        var v = this.value.trim();
        if (!v) {
          var er = m.querySelector('#dlgerr');
          if (er) er.textContent = 'این فیلد نمی تواند خالی باشد';
          this.style.borderColor = 'var(--dan)';
          return;
        }
        m.remove(); cb(v);
      }
    });
    return m;
  }
  function confirmBox(title, msg, cb, danger) {
    dialog(title, '<p>' + esc(msg) + '</p>', [
      { t: 'خیر' }, { t: 'بله', cls: danger ? 'danger' : 'primary', fn: function () { cb(); } }]);
  }
  function alertBox(title, msg) { dialog(title, '<p>' + esc(msg) + '</p>', [{ t: 'باشه', cls: 'primary' }]); }

  function pickFile(accept, cb) {
    var i = document.createElement('input'); i.type = 'file'; i.accept = accept || '';
    i.onchange = function () {
      var f = i.files[0]; if (!f) return;
      var r = new FileReader(); r.onload = function () { cb(r.result, f); }; r.readAsDataURL(f);
    };
    i.click();
  }
  /* خواندن باینری مستقیم — برای فایل های بزرگ/اندروید قدیمی که atob رشته ی بلند base64 را خراب می کند */
  function pickFileBin(accept, cb) {
    var i = document.createElement('input'); i.type = 'file'; i.accept = accept || '';
    i.onchange = function () {
      var f = i.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () { cb(r.result, f); };
      r.onerror = function () { toast('خواندن فایل از حافظه ممکن نشد'); };
      r.readAsArrayBuffer(f);
    };
    i.click();
  }

  /* ===== ساخت آیکون: جهت درست عکس (حذف EXIF) و مربع کردن با کیفیت ===== */
  function processIcon(dataUrl, cb) {
    var im = new Image();
    im.onload = function () {
      try {
        var MAX = 512;
        var sc = Math.min(1, MAX / Math.max(im.naturalWidth || 1, im.naturalHeight || 1));
        var w = Math.max(1, Math.round((im.naturalWidth || 1) * sc)), h = Math.max(1, Math.round((im.naturalHeight || 1) * sc));
        var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        var c = cv.getContext('2d');
        c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
        c.drawImage(im, 0, 0, w, h);          /* بازرمزگذاری: جهت روی پیکسل ها ثبت و EXIF حذف می شود */
        var side = Math.min(MAX, Math.ceil(Math.max(w, h) * 1.06) + 8);
        var k = (side * 0.94) / Math.max(w, h);
        var dw = Math.max(1, Math.round(w * k)), dh = Math.max(1, Math.round(h * k));
        var cv2 = document.createElement('canvas'); cv2.width = side; cv2.height = side;
        var c2 = cv2.getContext('2d');
        c2.imageSmoothingEnabled = true; c2.imageSmoothingQuality = 'high';
        c2.drawImage(cv, 0, 0, w, h, Math.round((side - dw) / 2), Math.round((side - dh) / 2), dw, dh);
        cb(cv2.toDataURL('image/png'));
      } catch (e) { cb(null); }
    };
    im.onerror = function () { cb(null); };
    im.src = dataUrl;
  }

  var NATIVE = !!(window.AndroidBridge && AndroidBridge.saveFile);
  function dl(blob, name) {
    if (NATIVE) {                                   /* ذخیره ی بومی در پوشه ی Download */
      var fr = new FileReader();
      fr.onload = function () {
        var b64 = fr.result.split(',')[1];
        var path = AndroidBridge.saveFileXfer ? (xferSend(b64), AndroidBridge.saveFileXfer(name)) : AndroidBridge.saveFile(name, b64);
        if (path && path.indexOf('ERR') !== 0) toast('در پوشه ی Download ذخیره شد: ' + name);
        else alertBox('خطا در ذخیره سازی', String(path));
      };
      fr.readAsDataURL(blob); return;
    }
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 8000);
  }
  function b64of(str) {
    var u = new TextEncoder().encode(str), s = '', C = 0x8000;
    for (var i = 0; i < u.length; i += C) s += String.fromCharCode.apply(null, u.subarray(i, i + C));
    return btoa(s);
  }
  function saveHist(name, size) {
    var h = storeJSON('bm.outputs', []);
    if (!Array.isArray(h)) h = [];
    h.unshift({ name: name, size: size, t: Date.now() });
    storeSet('bm.outputs', JSON.stringify(h.slice(0, 20)));
  }
  function apkDone(path, pkg, size, name, vc) {
    saveHist(name, size);
    var m = sheet('فایل APK آماده ی نصب است',
      '<div class="lib"><span>' + ic('install', 20) + '</span><b>' + esc(name) + '</b><small>' + Math.round(size / 1024) + ' KB</small></div>' +
      '<p class="hint">به صورت خودکار در پوشه ی <b>Download</b> ذخیره شد.<br>نام بسته: <span dir="ltr">' + esc(pkg) + '</span>' + (vc ? '<br>کد نسخه کتاب: ' + esc(vc) : '') + '</p>' +
      '<button class="btn primary block" id="inst">نصب روی همین گوشی</button>' +
      '<button class="btn block" id="shr">ارسال برای دیگران</button>');
    m.querySelector('#inst').onclick = function () { AndroidBridge.installApk(path); };
    m.querySelector('#shr').onclick = function () { AndroidBridge.shareFile(path); };
  }
  function saveOut(res) {
    dl(res.blob, res.name);
    toast('ساخته شد: ' + res.name);
    saveHist(res.name, res.blob.size);
  }
  function chk(lbl, attr, on) { return '<label class="chk"><input type="checkbox" ' + attr + (on ? ' checked' : '') + '><span>' + lbl + '</span></label>'; }
  function fld(lbl, inp, hint) {
    return '<div class="f"><label>' + lbl + '</label>' + inp + (hint ? '<small>' + hint + '</small>' : '') + '</div>';
  }

  /* ---------- تب ها ---------- */
  var ICON = {
    book: '<path d="M4 5a2 2 0 012-2h12v18H6a2 2 0 01-2-2z"/><path d="M8 3v18"/>',
    pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/>',
    brush: '<path d="M3 21c3 0 5-2 5-5"/><path d="M14 3l7 7-8 8-5-2-2-5z"/>',
    phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
    folder: '<path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 00-.1-1l2-1.5-2-3.5-2.3 1a7 7 0 00-1.7-1L14.5 3h-4l-.4 2.5a7 7 0 00-1.7 1l-2.3-1-2 3.5L6 11a7 7 0 000 2l-2 1.5 2 3.5 2.3-1a7 7 0 001.7 1l.4 2.5h4l.4-2.5a7 7 0 001.7-1l2.3 1 2-3.5-2-1.5a7 7 0 00.2-1z"/>',
    star: '<path d="M12 3l2.6 5.6 6 .8-4.4 4.2 1.1 6-5.3-3-5.3 3 1.1-6L3.4 9.4l6-.8z"/>',
    upload: '<path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 018 0v3"/>',
    open: '<path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><path d="M3 11h18"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/>',
    save: '<path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
    restore: '<path d="M3 12a9 9 0 109-9 9 9 0 00-6.4 2.6L3 8"/><path d="M3 3v5h5"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.6 2.6 0 015 1c0 1.7-2.5 2-2.5 4"/><path d="M12 18h.01"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 16l-5-5-9 9"/>',
    video: '<rect x="2" y="5" width="14" height="14" rx="2"/><path d="M22 8l-6 4 6 4z"/>',
    music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
    link: '<path d="M10 13a5 5 0 007 0l3-3a5 5 0 00-7-7l-1 1"/><path d="M14 11a5 5 0 00-7 0l-3 3a5 5 0 007 7l1-1"/>',
    ebook: '<path d="M4 4h9a3 3 0 013 3v13H7a3 3 0 01-3-3z"/><path d="M20 4v16"/><path d="M7 8h6M7 12h6"/>',
    eraser: '<path d="M4 15l7-7 7 7-4 4H8z"/><path d="M9 21h12"/>',
    android: '<path d="M6 10h12v7a2 2 0 01-2 2H8a2 2 0 01-2-2z"/><path d="M6 10a6 6 0 0112 0"/><path d="M9 6L7.5 3.5M15 6l1.5-2.5"/><path d="M9.5 8h.01M14.5 8h.01"/>',
    apple: '<path d="M15.5 3c.2 1.4-.9 2.9-2.3 3-.2-1.4.9-2.8 2.3-3z"/><path d="M18 15.5c-.6 1.7-1.9 4.5-3.4 4.5-1 0-1.4-.6-2.6-.6s-1.6.6-2.6.6c-1.6 0-3.4-3.4-3.9-5.6-.6-2.6.4-5.4 2.6-6 1.3-.3 2.3.5 3 .5s1.8-.8 3.1-.6c1 .1 2.1.6 2.8 1.7-2.4 1.5-2 4.6.9 5.5z"/>',
    windows: '<path d="M3 6l8-1v7H3z"/><path d="M13 4.5L21 3v9h-8z"/><path d="M3 13h8v6l-8-1z"/><path d="M13 13h8v8l-8-1.5z"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a15 15 0 010 18 15 15 0 010-18z"/>',
    epub: '<path d="M4 5a2 2 0 012-2h12v18H6a2 2 0 01-2-2z"/><path d="M8 3v18"/><path d="M12 8h4M12 12h4"/>',
    chm: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/><path d="M7 13h6M7 16h4"/>',
    html: '<path d="M8 6L3 12l5 6"/><path d="M16 6l5 6-5 6"/><path d="M13 4l-2 16"/>',
    text: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="M9 12h6M9 16h6"/>',
    box: '<path d="M3 8l9-5 9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
    grid: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
    qr: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM19 14h2M14 19h2M18 18h3v3h-3z"/>',
    note: '<path d="M4 4h16v12l-4 4H4z"/><path d="M16 20v-4h4M8 9h8M8 13h5"/>',
    print: '<path d="M6 9V3h12v6"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M8 17h8v4H8z"/>',
    install: '<path d="M12 3v11"/><path d="M8 10l4 4 4-4"/><path d="M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2"/>',
    magnify: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    pdf: '<path d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M14 3v5h5"/><path d="M9 17v-4h1.2a1.3 1.3 0 0 1 0 2.6H9"/><path d="M13.5 17v-4h1a2 2 0 0 1 0 4z"/>',
    alignR: '<path d="M4 6h16M8 12h12M6 18h14"/>',
    alignC: '<path d="M4 6h16M7 12h10M5 18h14"/>',
    alignL: '<path d="M4 6h16M4 12h12M4 18h14"/>',
    file: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h.01M3 12h.01M3 18h.01"/>',
    back: '<path d="M9 6l6 6-6 6"/>',
    check: '<path d="M4 12l5 5L20 6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>',
    backup: '<path d="M12 3a4 4 0 014 4h1a3 3 0 013 3v8a3 3 0 01-3 3H7a3 3 0 01-3-3v-8a3 3 0 013-3h1a4 4 0 014-4z"/><path d="M12 11v6M9 14h6"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M17 4l3 3M14 7l2 2"/>'
  };
  function ic(k, sz) {
    return '<svg class="mi-ic" viewBox="0 0 24 24" style="width:' + (sz || 19) + 'px;height:' + (sz || 19) +
      'px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none">' + (ICON[k] || '') + '</svg>';
  }
  window.ic = ic;

  /* ===== انیمیشن های ورود متنوع ===== */
  var ANIMS = [
    ['none', 'بدون'], ['fadeIn', 'محو شونده'], ['slideUp', 'از پایین'], ['slideRight', 'از راست'],
    ['zoomIn', 'بزرگ شونده'], ['flip', 'ورق خوردن'], ['rotate', 'چرخش ملایم'],
    ['bounce', 'فنری'], ['blur', 'مه آلود'], ['drop', 'سقوط']
  ];

  /* ===== قالب های آماده ی کامل: تصویری — طبیعت، گل، حرم؛ همه SVG داخلی و آفلاین ===== */
  var TEMPLATES = [
    { n: 'رز سرخ', d: 'گل — تصویری', menuStyle: 'grid', look: { menuBg: '#fdeef3', menuBg2: '#f7c6d8', menuText: '#7a1240', headerBg: '#c2185b', headerText: '#ffffff', pageBg: '#fdf2f6', contentBg: '#fffafc', textColor: '#3f1d2c', font: 'Nazanin', fontSize: 16, radius: 20, animation: 'drop' }, img: 'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%20360%20640%27%20preserveAspectRatio=%27xMidYMid%20slice%27%3E%3Cdefs%3E%3ClinearGradient%20id=%27g%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%23fce4ec%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%23f8bbd0%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27url%28%23g%29%27/%3E%3Ccircle%20cx=%2740%27%20cy=%2790%27%20r=%2726%27%20fill=%27%23e91e63%27/%3E%3Ccircle%20cx=%2728.299999999999997%27%20cy=%2782.2%27%20r=%2714.3%27%20fill=%27%23f06292%27/%3E%3Ccircle%20cx=%2751.7%27%20cy=%2782.2%27%20r=%2714.3%27%20fill=%27%23f06292%27/%3E%3Ccircle%20cx=%2740%27%20cy=%2777.0%27%20r=%2713.0%27%20fill=%27%23e91e63%27/%3E%3Ccircle%20cx=%2740%27%20cy=%2790%27%20r=%2710.4%27%20fill=%27%23f06292%27/%3E%3Ccircle%20cx=%27320%27%20cy=%27150%27%20r=%2722%27%20fill=%27%23e91e63%27/%3E%3Ccircle%20cx=%27310.1%27%20cy=%27143.4%27%20r=%2712.100000000000001%27%20fill=%27%23f06292%27/%3E%3Ccircle%20cx=%27329.9%27%20cy=%27143.4%27%20r=%2712.100000000000001%27%20fill=%27%23f06292%27/%3E%3Ccircle%20cx=%27320%27%20cy=%27139.0%27%20r=%2711.0%27%20fill=%27%23e91e63%27/%3E%3Ccircle%20cx=%27320%27%20cy=%27150%27%20r=%278.8%27%20fill=%27%23f06292%27/%3E%3Ccircle%20cx=%2760%27%20cy=%27560%27%20r=%2730%27%20fill=%27%23e91e63%27/%3E%3Ccircle%20cx=%2746.5%27%20cy=%27551.0%27%20r=%2716.5%27%20fill=%27%23f06292%27/%3E%3Ccircle%20cx=%2773.5%27%20cy=%27551.0%27%20r=%2716.5%27%20fill=%27%23f06292%27/%3E%3Ccircle%20cx=%2760%27%20cy=%27545.0%27%20r=%2715.0%27%20fill=%27%23e91e63%27/%3E%3Ccircle%20cx=%2760%27%20cy=%27560%27%20r=%2712.0%27%20fill=%27%23f06292%27/%3E%3Ccircle%20cx=%27300%27%20cy=%27520%27%20r=%2726%27%20fill=%27%23e91e63%27/%3E%3Ccircle%20cx=%27288.3%27%20cy=%27512.2%27%20r=%2714.3%27%20fill=%27%23f06292%27/%3E%3Ccircle%20cx=%27311.7%27%20cy=%27512.2%27%20r=%2714.3%27%20fill=%27%23f06292%27/%3E%3Ccircle%20cx=%27300%27%20cy=%27507.0%27%20r=%2713.0%27%20fill=%27%23e91e63%27/%3E%3Ccircle%20cx=%27300%27%20cy=%27520%27%20r=%2710.4%27%20fill=%27%23f06292%27/%3E%3Ccircle%20cx=%27180%27%20cy=%2760%27%20r=%2718%27%20fill=%27%23e91e63%27/%3E%3Ccircle%20cx=%27171.9%27%20cy=%2754.6%27%20r=%279.9%27%20fill=%27%23f06292%27/%3E%3Ccircle%20cx=%27188.1%27%20cy=%2754.6%27%20r=%279.9%27%20fill=%27%23f06292%27/%3E%3Ccircle%20cx=%27180%27%20cy=%2751.0%27%20r=%279.0%27%20fill=%27%23e91e63%27/%3E%3Ccircle%20cx=%27180%27%20cy=%2760%27%20r=%277.2%27%20fill=%27%23f06292%27/%3E%3Ccircle%20cx=%27340%27%20cy=%27610%27%20r=%2724%27%20fill=%27%23e91e63%27/%3E%3Ccircle%20cx=%27329.2%27%20cy=%27602.8%27%20r=%2713.200000000000001%27%20fill=%27%23f06292%27/%3E%3Ccircle%20cx=%27350.8%27%20cy=%27602.8%27%20r=%2713.200000000000001%27%20fill=%27%23f06292%27/%3E%3Ccircle%20cx=%27340%27%20cy=%27598.0%27%20r=%2712.0%27%20fill=%27%23e91e63%27/%3E%3Ccircle%20cx=%27340%27%20cy=%27610%27%20r=%279.600000000000001%27%20fill=%27%23f06292%27/%3E%3Cpath%20d=%27M0%20640%20L0%20560%20Q90%20520%20180%20560%20T360%20560%20L360%20640z%27%20fill=%27%232e7d32%27%20opacity=%27.85%27/%3E%3Ccircle%20cx=%2770%27%20cy=%27585%27%20r=%2722%27%20fill=%27%23c2185b%27/%3E%3Ccircle%20cx=%2760.1%27%20cy=%27578.4%27%20r=%2712.100000000000001%27%20fill=%27%23e91e63%27/%3E%3Ccircle%20cx=%2779.9%27%20cy=%27578.4%27%20r=%2712.100000000000001%27%20fill=%27%23e91e63%27/%3E%3Ccircle%20cx=%2770%27%20cy=%27574.0%27%20r=%2711.0%27%20fill=%27%23c2185b%27/%3E%3Ccircle%20cx=%2770%27%20cy=%27585%27%20r=%278.8%27%20fill=%27%23e91e63%27/%3E%3Ccircle%20cx=%27200%27%20cy=%27600%27%20r=%2726%27%20fill=%27%23c2185b%27/%3E%3Ccircle%20cx=%27188.3%27%20cy=%27592.2%27%20r=%2714.3%27%20fill=%27%23e91e63%27/%3E%3Ccircle%20cx=%27211.7%27%20cy=%27592.2%27%20r=%2714.3%27%20fill=%27%23e91e63%27/%3E%3Ccircle%20cx=%27200%27%20cy=%27587.0%27%20r=%2713.0%27%20fill=%27%23c2185b%27/%3E%3Ccircle%20cx=%27200%27%20cy=%27600%27%20r=%2710.4%27%20fill=%27%23e91e63%27/%3E%3Ccircle%20cx=%27310%27%20cy=%27590%27%20r=%2720%27%20fill=%27%23ad1457%27/%3E%3Ccircle%20cx=%27301.0%27%20cy=%27584.0%27%20r=%2711.0%27%20fill=%27%23d81b60%27/%3E%3Ccircle%20cx=%27319.0%27%20cy=%27584.0%27%20r=%2711.0%27%20fill=%27%23d81b60%27/%3E%3Ccircle%20cx=%27310%27%20cy=%27580.0%27%20r=%2710.0%27%20fill=%27%23ad1457%27/%3E%3Ccircle%20cx=%27310%27%20cy=%27590%27%20r=%278.0%27%20fill=%27%23d81b60%27/%3E%3C/svg%3E' },
    { n: 'گل بهاری', d: 'گل — تصویری', menuStyle: 'grid', look: { menuBg: '#e8f5e9', menuBg2: '#c8e6c9', menuText: '#1b5e20', headerBg: '#43a047', headerText: '#ffffff', pageBg: '#f1f8f1', contentBg: '#fefffe', textColor: '#1e2e1e', font: 'Vazir', fontSize: 15, radius: 18, animation: 'slideUp' }, img: 'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%20360%20640%27%20preserveAspectRatio=%27xMidYMid%20slice%27%3E%3Cdefs%3E%3ClinearGradient%20id=%27g%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%23e3f2fd%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%23bbdefb%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27url%28%23g%29%27/%3E%3Ccircle%20cx=%27300%27%20cy=%2790%27%20r=%2738%27%20fill=%27%23fff59d%27/%3E%3Cpath%20d=%27M0%20470%20Q90%20430%20180%20470%20T360%20470%20L360%20640%20L0%20640z%27%20fill=%27%2381c784%27/%3E%3Cpath%20d=%27M0%20520%20Q120%20480%20240%20520%20T360%20510%20L360%20640%20L0%20640z%27%20fill=%27%2366bb6a%27%20opacity=%27.9%27/%3E%3Cpath%20d=%27M16%20560%20q0%20-22.400000000000002%2014%20-22.400000000000002%20q14%200%2014%2022.400000000000002%20q-14%207.0%20-28%200z%27%20fill=%27%23ec407a%27/%3E%3Crect%20x=%2728.6%27%20y=%27560%27%20width=%272.8000000000000003%27%20height=%2721.0%27%20fill=%27%232d6a31%27/%3E%3Cpath%20d=%27M68%20560%20q0%20-22.400000000000002%2014%20-22.400000000000002%20q14%200%2014%2022.400000000000002%20q-14%207.0%20-28%200z%27%20fill=%27%23ab47bc%27/%3E%3Crect%20x=%2780.6%27%20y=%27560%27%20width=%272.8000000000000003%27%20height=%2721.0%27%20fill=%27%232d6a31%27/%3E%3Cpath%20d=%27M120%20560%20q0%20-22.400000000000002%2014%20-22.400000000000002%20q14%200%2014%2022.400000000000002%20q-14%207.0%20-28%200z%27%20fill=%27%23ff7043%27/%3E%3Crect%20x=%27132.6%27%20y=%27560%27%20width=%272.8000000000000003%27%20height=%2721.0%27%20fill=%27%232d6a31%27/%3E%3Cpath%20d=%27M172%20560%20q0%20-22.400000000000002%2014%20-22.400000000000002%20q14%200%2014%2022.400000000000002%20q-14%207.0%20-28%200z%27%20fill=%27%2326c6da%27/%3E%3Crect%20x=%27184.6%27%20y=%27560%27%20width=%272.8000000000000003%27%20height=%2721.0%27%20fill=%27%232d6a31%27/%3E%3Cpath%20d=%27M224%20560%20q0%20-22.400000000000002%2014%20-22.400000000000002%20q14%200%2014%2022.400000000000002%20q-14%207.0%20-28%200z%27%20fill=%27%23ec407a%27/%3E%3Crect%20x=%27236.6%27%20y=%27560%27%20width=%272.8000000000000003%27%20height=%2721.0%27%20fill=%27%232d6a31%27/%3E%3Cpath%20d=%27M276%20560%20q0%20-22.400000000000002%2014%20-22.400000000000002%20q14%200%2014%2022.400000000000002%20q-14%207.0%20-28%200z%27%20fill=%27%23ab47bc%27/%3E%3Crect%20x=%27288.6%27%20y=%27560%27%20width=%272.8000000000000003%27%20height=%2721.0%27%20fill=%27%232d6a31%27/%3E%3C/svg%3E' },
    { n: 'بوستان پروانه ها', d: 'گل — تصویری', menuStyle: 'grid', look: { menuBg: '#f3e5f5', menuBg2: '#d1c4e9', menuText: '#4a148c', headerBg: '#7e57c2', headerText: '#ffffff', pageBg: '#faf5fc', contentBg: '#fdfbff', textColor: '#2d2240', font: 'Vazir', fontSize: 15, radius: 16, animation: 'fadeIn' }, img: 'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%20360%20640%27%20preserveAspectRatio=%27xMidYMid%20slice%27%3E%3Cdefs%3E%3ClinearGradient%20id=%27g%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%23f3e5f5%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%23e1bee7%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27url%28%23g%29%27/%3E%3Ccircle%20cx=%2760%27%20cy=%2780%27%20r=%2730%27%20fill=%27%23ffe082%27%20opacity=%27.9%27/%3E%3Cpath%20d=%27M0%20500%20L360%20500%20L360%20640%20L0%20640z%27%20fill=%27%237e57c2%27%20opacity=%27.25%27/%3E%3Cpath%20d=%27M0%20540%20Q180%20500%20360%20545%20L360%20640%20L0%20640z%27%20fill=%27%239575cd%27%20opacity=%27.3%27/%3E%3Cg%20transform=%27translate%2850%20300%29%20rotate%28-15%29%27%3E%3Cellipse%20cx=%27-7%27%20cy=%270%27%20rx=%278%27%20ry=%275%27%20fill=%27%23ba68c8%27/%3E%3Cellipse%20cx=%277%27%20cy=%270%27%20rx=%278%27%20ry=%275%27%20fill=%27%23ce93d8%27/%3E%3Crect%20x=%27-1%27%20y=%27-5%27%20width=%272%27%20height=%2710%27%20fill=%27%234a148c%27/%3E%3C/g%3E%3Cg%20transform=%27translate%28300%20200%29%20rotate%28-15%29%27%3E%3Cellipse%20cx=%27-7%27%20cy=%270%27%20rx=%278%27%20ry=%275%27%20fill=%27%23ba68c8%27/%3E%3Cellipse%20cx=%277%27%20cy=%270%27%20rx=%278%27%20ry=%275%27%20fill=%27%23ce93d8%27/%3E%3Crect%20x=%27-1%27%20y=%27-5%27%20width=%272%27%20height=%2710%27%20fill=%27%234a148c%27/%3E%3C/g%3E%3Cg%20transform=%27translate%28150%20150%29%20rotate%28-15%29%27%3E%3Cellipse%20cx=%27-7%27%20cy=%270%27%20rx=%278%27%20ry=%275%27%20fill=%27%23ba68c8%27/%3E%3Cellipse%20cx=%277%27%20cy=%270%27%20rx=%278%27%20ry=%275%27%20fill=%27%23ce93d8%27/%3E%3Crect%20x=%27-1%27%20y=%27-5%27%20width=%272%27%20height=%2710%27%20fill=%27%234a148c%27/%3E%3C/g%3E%3Cg%20transform=%27translate%28280%20400%29%20rotate%28-15%29%27%3E%3Cellipse%20cx=%27-7%27%20cy=%270%27%20rx=%278%27%20ry=%275%27%20fill=%27%23ba68c8%27/%3E%3Cellipse%20cx=%277%27%20cy=%270%27%20rx=%278%27%20ry=%275%27%20fill=%27%23ce93d8%27/%3E%3Crect%20x=%27-1%27%20y=%27-5%27%20width=%272%27%20height=%2710%27%20fill=%27%234a148c%27/%3E%3C/g%3E%3Cg%20transform=%27translate%2880%20450%29%20rotate%28-15%29%27%3E%3Cellipse%20cx=%27-7%27%20cy=%270%27%20rx=%278%27%20ry=%275%27%20fill=%27%23ba68c8%27/%3E%3Cellipse%20cx=%277%27%20cy=%270%27%20rx=%278%27%20ry=%275%27%20fill=%27%23ce93d8%27/%3E%3Crect%20x=%27-1%27%20y=%27-5%27%20width=%272%27%20height=%2710%27%20fill=%27%234a148c%27/%3E%3C/g%3E%3Ccircle%20cx=%2720%27%20cy=%27590%27%20r=%2712%27%20fill=%27%238e44ad%27/%3E%3Ccircle%20cx=%2714.6%27%20cy=%27586.4%27%20r=%276.6000000000000005%27%20fill=%27%23ba68c8%27/%3E%3Ccircle%20cx=%2725.4%27%20cy=%27586.4%27%20r=%276.6000000000000005%27%20fill=%27%23ba68c8%27/%3E%3Ccircle%20cx=%2720%27%20cy=%27584.0%27%20r=%276.0%27%20fill=%27%238e44ad%27/%3E%3Ccircle%20cx=%2720%27%20cy=%27590%27%20r=%274.800000000000001%27%20fill=%27%23ba68c8%27/%3E%3Ccircle%20cx=%2760%27%20cy=%27608%27%20r=%2712%27%20fill=%27%238e44ad%27/%3E%3Ccircle%20cx=%2754.6%27%20cy=%27604.4%27%20r=%276.6000000000000005%27%20fill=%27%23ba68c8%27/%3E%3Ccircle%20cx=%2765.4%27%20cy=%27604.4%27%20r=%276.6000000000000005%27%20fill=%27%23ba68c8%27/%3E%3Ccircle%20cx=%2760%27%20cy=%27602.0%27%20r=%276.0%27%20fill=%27%238e44ad%27/%3E%3Ccircle%20cx=%2760%27%20cy=%27608%27%20r=%274.800000000000001%27%20fill=%27%23ba68c8%27/%3E%3Ccircle%20cx=%27100%27%20cy=%27590%27%20r=%2712%27%20fill=%27%238e44ad%27/%3E%3Ccircle%20cx=%2794.6%27%20cy=%27586.4%27%20r=%276.6000000000000005%27%20fill=%27%23ba68c8%27/%3E%3Ccircle%20cx=%27105.4%27%20cy=%27586.4%27%20r=%276.6000000000000005%27%20fill=%27%23ba68c8%27/%3E%3Ccircle%20cx=%27100%27%20cy=%27584.0%27%20r=%276.0%27%20fill=%27%238e44ad%27/%3E%3Ccircle%20cx=%27100%27%20cy=%27590%27%20r=%274.800000000000001%27%20fill=%27%23ba68c8%27/%3E%3Ccircle%20cx=%27140%27%20cy=%27608%27%20r=%2712%27%20fill=%27%238e44ad%27/%3E%3Ccircle%20cx=%27134.6%27%20cy=%27604.4%27%20r=%276.6000000000000005%27%20fill=%27%23ba68c8%27/%3E%3Ccircle%20cx=%27145.4%27%20cy=%27604.4%27%20r=%276.6000000000000005%27%20fill=%27%23ba68c8%27/%3E%3Ccircle%20cx=%27140%27%20cy=%27602.0%27%20r=%276.0%27%20fill=%27%238e44ad%27/%3E%3Ccircle%20cx=%27140%27%20cy=%27608%27%20r=%274.800000000000001%27%20fill=%27%23ba68c8%27/%3E%3Ccircle%20cx=%27180%27%20cy=%27590%27%20r=%2712%27%20fill=%27%238e44ad%27/%3E%3Ccircle%20cx=%27174.6%27%20cy=%27586.4%27%20r=%276.6000000000000005%27%20fill=%27%23ba68c8%27/%3E%3Ccircle%20cx=%27185.4%27%20cy=%27586.4%27%20r=%276.6000000000000005%27%20fill=%27%23ba68c8%27/%3E%3Ccircle%20cx=%27180%27%20cy=%27584.0%27%20r=%276.0%27%20fill=%27%238e44ad%27/%3E%3Ccircle%20cx=%27180%27%20cy=%27590%27%20r=%274.800000000000001%27%20fill=%27%23ba68c8%27/%3E%3Ccircle%20cx=%27220%27%20cy=%27608%27%20r=%2712%27%20fill=%27%238e44ad%27/%3E%3Ccircle%20cx=%27214.6%27%20cy=%27604.4%27%20r=%276.6000000000000005%27%20fill=%27%23ba68c8%27/%3E%3Ccircle%20cx=%27225.4%27%20cy=%27604.4%27%20r=%276.6000000000000005%27%20fill=%27%23ba68c8%27/%3E%3Ccircle%20cx=%27220%27%20cy=%27602.0%27%20r=%276.0%27%20fill=%27%238e44ad%27/%3E%3Ccircle%20cx=%27220%27%20cy=%27608%27%20r=%274.800000000000001%27%20fill=%27%23ba68c8%27/%3E%3Ccircle%20cx=%27260%27%20cy=%27590%27%20r=%2712%27%20fill=%27%238e44ad%27/%3E%3Ccircle%20cx=%27254.6%27%20cy=%27586.4%27%20r=%276.6000000000000005%27%20fill=%27%23ba68c8%27/%3E%3Ccircle%20cx=%27265.4%27%20cy=%27586.4%27%20r=%276.6000000000000005%27%20fill=%27%23ba68c8%27/%3E%3Ccircle%20cx=%27260%27%20cy=%27584.0%27%20r=%276.0%27%20fill=%27%238e44ad%27/%3E%3Ccircle%20cx=%27260%27%20cy=%27590%27%20r=%274.800000000000001%27%20fill=%27%23ba68c8%27/%3E%3Ccircle%20cx=%27300%27%20cy=%27608%27%20r=%2712%27%20fill=%27%238e44ad%27/%3E%3Ccircle%20cx=%27294.6%27%20cy=%27604.4%27%20r=%276.6000000000000005%27%20fill=%27%23ba68c8%27/%3E%3Ccircle%20cx=%27305.4%27%20cy=%27604.4%27%20r=%276.6000000000000005%27%20fill=%27%23ba68c8%27/%3E%3Ccircle%20cx=%27300%27%20cy=%27602.0%27%20r=%276.0%27%20fill=%27%238e44ad%27/%3E%3Ccircle%20cx=%27300%27%20cy=%27608%27%20r=%274.800000000000001%27%20fill=%27%23ba68c8%27/%3E%3Ccircle%20cx=%27340%27%20cy=%27590%27%20r=%2712%27%20fill=%27%238e44ad%27/%3E%3Ccircle%20cx=%27334.6%27%20cy=%27586.4%27%20r=%276.6000000000000005%27%20fill=%27%23ba68c8%27/%3E%3Ccircle%20cx=%27345.4%27%20cy=%27586.4%27%20r=%276.6000000000000005%27%20fill=%27%23ba68c8%27/%3E%3Ccircle%20cx=%27340%27%20cy=%27584.0%27%20r=%276.0%27%20fill=%27%238e44ad%27/%3E%3Ccircle%20cx=%27340%27%20cy=%27590%27%20r=%274.800000000000001%27%20fill=%27%23ba68c8%27/%3E%3C/svg%3E' },
    { n: 'کوهستان سرسبز', d: 'طبیعت — تصویری', menuStyle: 'list', look: { menuBg: '#e3f2fd', menuBg2: '#b0bec5', menuText: '#263238', headerBg: '#546e7a', headerText: '#ffffff', pageBg: '#eef5f0', contentBg: '#fdfffd', textColor: '#22313a', font: 'IRANSans', fontSize: 15, radius: 14, animation: 'slideRight' }, img: 'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%20360%20640%27%20preserveAspectRatio=%27xMidYMid%20slice%27%3E%3Cdefs%3E%3ClinearGradient%20id=%27g%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%23bbdefb%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%23e3f2fd%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27url%28%23g%29%27/%3E%3Ccircle%20cx=%27290%27%20cy=%27100%27%20r=%2734%27%20fill=%27%23fff9c4%27/%3E%3Cpath%20d=%27M-20%20420%20L90%20240%20L200%20420z%27%20fill=%27%2390a4ae%27/%3E%3Cpath%20d=%27M70%20240%20L90%20240%20L130%20305%20L110%20320z%27%20fill=%27%23eceff1%27/%3E%3Cpath%20d=%27M120%20430%20L250%20230%20L380%20430z%27%20fill=%27%2378909c%27/%3E%3Cpath%20d=%27M228%20230%20L250%20230%20L292%20292%20L268%20310z%27%20fill=%27%23fafafa%27/%3E%3Cpath%20d=%27M0%20640%20L0%20430%20L360%20430%20L360%20640z%27%20fill=%27%23a5d6a7%27/%3E%3Cpath%20d=%27M0%20500%20Q120%20470%20240%20505%20T360%20495%20L360%20640%20L0%20640z%27%20fill=%27%2381c784%27/%3E%3Cpath%20d=%27M60%20140%20q8%20-8%2016%200%20q-8%20-4%20-16%200z%27%20fill=%27%23546e7a%27/%3E%3Cpath%20d=%27M90%20120%20q8%20-8%2016%200%20q-8%20-4%20-16%200z%27%20fill=%27%23546e7a%27/%3E%3Cpath%20d=%27M130%20150%20q8%20-8%2016%200%20q-8%20-4%20-16%200z%27%20fill=%27%23546e7a%27/%3E%3C/svg%3E' },
    { n: 'جنگل مه آلود', d: 'طبیعت — تصویری', menuStyle: 'list', look: { menuBg: '#e8f5e9', menuBg2: '#a5d6a7', menuText: '#1b5e20', headerBg: '#2e7d32', headerText: '#ffffff', pageBg: '#f4f9f0', contentBg: '#fdfffb', textColor: '#1c2e1c', font: 'Vazir', fontSize: 15, radius: 12, animation: 'blur' }, img: 'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%20360%20640%27%20preserveAspectRatio=%27xMidYMid%20slice%27%3E%3Cdefs%3E%3ClinearGradient%20id=%27g%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%23dcedc8%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%23aed581%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27url%28%23g%29%27/%3E%3Cg%20opacity=%270.25%27%3E%3Crect%20x=%2740%27%20y=%27180%27%20width=%2716%27%20height=%27460%27%20fill=%27%2333691e%27/%3E%3Cellipse%20cx=%2748%27%20cy=%27180%27%20rx=%2770%27%20ry=%2795%27%20fill=%27%2333691e%27/%3E%3C/g%3E%3Cg%20opacity=%270.25%27%3E%3Crect%20x=%27120%27%20y=%27180%27%20width=%2716%27%20height=%27460%27%20fill=%27%2333691e%27/%3E%3Cellipse%20cx=%27128%27%20cy=%27180%27%20rx=%2770%27%20ry=%2795%27%20fill=%27%2333691e%27/%3E%3C/g%3E%3Cg%20opacity=%270.25%27%3E%3Crect%20x=%27210%27%20y=%27180%27%20width=%2716%27%20height=%27460%27%20fill=%27%2333691e%27/%3E%3Cellipse%20cx=%27218%27%20cy=%27180%27%20rx=%2770%27%20ry=%2795%27%20fill=%27%2333691e%27/%3E%3C/g%3E%3Cg%20opacity=%270.25%27%3E%3Crect%20x=%27310%27%20y=%27180%27%20width=%2716%27%20height=%27460%27%20fill=%27%2333691e%27/%3E%3Cellipse%20cx=%27318%27%20cy=%27180%27%20rx=%2770%27%20ry=%2795%27%20fill=%27%2333691e%27/%3E%3C/g%3E%3Cg%20opacity=%270.45%27%3E%3Crect%20x=%2770%27%20y=%27180%27%20width=%2716%27%20height=%27460%27%20fill=%27%232e7d32%27/%3E%3Cellipse%20cx=%2778%27%20cy=%27180%27%20rx=%2770%27%20ry=%2795%27%20fill=%27%232e7d32%27/%3E%3C/g%3E%3Cg%20opacity=%270.45%27%3E%3Crect%20x=%27170%27%20y=%27180%27%20width=%2716%27%20height=%27460%27%20fill=%27%232e7d32%27/%3E%3Cellipse%20cx=%27178%27%20cy=%27180%27%20rx=%2770%27%20ry=%2795%27%20fill=%27%232e7d32%27/%3E%3C/g%3E%3Cg%20opacity=%270.45%27%3E%3Crect%20x=%27260%27%20y=%27180%27%20width=%2716%27%20height=%27460%27%20fill=%27%232e7d32%27/%3E%3Cellipse%20cx=%27268%27%20cy=%27180%27%20rx=%2770%27%20ry=%2795%27%20fill=%27%232e7d32%27/%3E%3C/g%3E%3Cg%20opacity=%270.45%27%3E%3Crect%20x=%27340%27%20y=%27180%27%20width=%2716%27%20height=%27460%27%20fill=%27%232e7d32%27/%3E%3Cellipse%20cx=%27348%27%20cy=%27180%27%20rx=%2770%27%20ry=%2795%27%20fill=%27%232e7d32%27/%3E%3C/g%3E%3Cg%20opacity=%270.8%27%3E%3Crect%20x=%2730%27%20y=%27180%27%20width=%2716%27%20height=%27460%27%20fill=%27%231b5e20%27/%3E%3Cellipse%20cx=%2738%27%20cy=%27180%27%20rx=%2770%27%20ry=%2795%27%20fill=%27%231b5e20%27/%3E%3C/g%3E%3Cg%20opacity=%270.8%27%3E%3Crect%20x=%27110%27%20y=%27180%27%20width=%2716%27%20height=%27460%27%20fill=%27%231b5e20%27/%3E%3Cellipse%20cx=%27118%27%20cy=%27180%27%20rx=%2770%27%20ry=%2795%27%20fill=%27%231b5e20%27/%3E%3C/g%3E%3Cg%20opacity=%270.8%27%3E%3Crect%20x=%27200%27%20y=%27180%27%20width=%2716%27%20height=%27460%27%20fill=%27%231b5e20%27/%3E%3Cellipse%20cx=%27208%27%20cy=%27180%27%20rx=%2770%27%20ry=%2795%27%20fill=%27%231b5e20%27/%3E%3C/g%3E%3Cg%20opacity=%270.8%27%3E%3Crect%20x=%27290%27%20y=%27180%27%20width=%2716%27%20height=%27460%27%20fill=%27%231b5e20%27/%3E%3Cellipse%20cx=%27298%27%20cy=%27180%27%20rx=%2770%27%20ry=%2795%27%20fill=%27%231b5e20%27/%3E%3C/g%3E%3Crect%20width=%27360%27%20height=%27120%27%20y=%27520%27%20fill=%27%23f1f8e9%27%20opacity=%27.55%27/%3E%3C/svg%3E' },
    { n: 'ساحل و نخل', d: 'طبیعت — تصویری', menuStyle: 'grid', look: { menuBg: '#e1f5fe', menuBg2: '#b3e5fc', menuText: '#01579b', headerBg: '#0288d1', headerText: '#ffffff', pageBg: '#eef8fd', contentBg: '#fdfeff', textColor: '#17323d', font: 'Tahoma', fontSize: 15, radius: 18, animation: 'bounce' }, img: 'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%20360%20640%27%20preserveAspectRatio=%27xMidYMid%20slice%27%3E%3Cdefs%3E%3ClinearGradient%20id=%27g%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%23b3e5fc%27/%3E%3Cstop%20offset=%27.6%27%20stop-color=%27%234fc3f7%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%230288d1%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27url%28%23g%29%27/%3E%3Ccircle%20cx=%2770%27%20cy=%2790%27%20r=%2730%27%20fill=%27%23fffde7%27/%3E%3Cpath%20d=%27M0%20430%20Q60%20415%20120%20430%20T240%20430%20T360%20425%20L360%20640%20L0%20640z%27%20fill=%27%23ffe0b2%27/%3E%3Cpath%20d=%27M0%20470%20Q90%20450%20180%20468%20T360%20462%20L360%20640%20L0%20640z%27%20fill=%27%23b3e5fc%27%20opacity=%27.5%27/%3E%3Cg%20fill=%27%23004d40%27%3E%3Crect%20x=%27284%27%20y=%27240%27%20width=%2712%27%20height=%27200%27/%3E%3Cpath%20d=%27M290%20250%20q-60%20-30%20-85%205%20q55%20-12%2085%20-5z%27/%3E%3Cpath%20d=%27M290%20250%20q60%20-30%2085%205%20q-55%20-12%20-85%20-5z%27/%3E%3Cpath%20d=%27M290%20240%20q-30%20-55%20-70%20-50%20q40%208%2070%2050z%27/%3E%3Cpath%20d=%27M290%20240%20q30%20-55%2070%20-50%20q-40%208%20-70%2050z%27/%3E%3C/g%3E%3C/svg%3E' },
    { n: 'حرم شب', d: 'حرم — تصویری', menuStyle: 'grid', look: { menuBg: '#283593', menuBg2: '#1a237e', menuText: '#e8eaf6', headerBg: '#0d1b4a', headerText: '#ffd54f', pageBg: '#1c2668', contentBg: '#28337a', textColor: '#e8eaf6', font: 'Nazanin', fontSize: 16, radius: 12, animation: 'fadeIn' }, img: 'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%20360%20640%27%20preserveAspectRatio=%27xMidYMid%20slice%27%3E%3Cdefs%3E%3ClinearGradient%20id=%27g%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%230d1b4a%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%23283593%27/%3E%3C/linearGradient%3E%20%3ClinearGradient%20id=%27au%27%20x1=%270%27%20y1=%270%27%20x2=%271%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%23ffd54f%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%23ffb300%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27url%28%23g%29%27/%3E%3Ccircle%20cx=%27170%27%20cy=%2785%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%2729%27%20cy=%2745%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27192%27%20cy=%2737%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%2724%27%20cy=%2752%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%270.8%27/%3E%3Ccircle%20cx=%2740%27%20cy=%27131%27%20r=%271%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27222%27%20cy=%2738%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27119%27%20cy=%2739%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27208%27%20cy=%2733%27%20r=%271%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27290%27%20cy=%2776%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%270.8%27/%3E%3Ccircle%20cx=%2778%27%20cy=%27284%27%20r=%271%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27162%27%20cy=%27294%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%2757%27%20cy=%27300%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27195%27%20cy=%2757%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%2737%27%20cy=%27296%27%20r=%271%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27110%27%20cy=%27262%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27223%27%20cy=%27168%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27237%27%20cy=%27193%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%2797%27%20cy=%27132%27%20r=%271%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27158%27%20cy=%27276%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%270.8%27/%3E%3Ccircle%20cx=%27234%27%20cy=%27155%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%2765%27%20cy=%27270%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27180%27%20cy=%2785%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%270.8%27/%3E%3Ccircle%20cx=%2725%27%20cy=%2747%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27165%27%20cy=%27182%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%270.8%27/%3E%3Ccircle%20cx=%27309%27%20cy=%27262%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%270.8%27/%3E%3Ccircle%20cx=%2740%27%20cy=%2755%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%270.8%27/%3E%3Ccircle%20cx=%27345%27%20cy=%2741%27%20r=%271%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27163%27%20cy=%27236%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27202%27%20cy=%27185%27%20r=%271%27%20fill=%27%23fff%27%20opacity=%270.8%27/%3E%3Ccircle%20cx=%27186%27%20cy=%2794%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27257%27%20cy=%2738%27%20r=%271%27%20fill=%27%23fff%27%20opacity=%270.8%27/%3E%3Ccircle%20cx=%2771%27%20cy=%27134%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%270.8%27/%3E%3Ccircle%20cx=%27259%27%20cy=%2749%27%20r=%271%27%20fill=%27%23fff%27%20opacity=%270.8%27/%3E%3Ccircle%20cx=%27210%27%20cy=%27289%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27225%27%20cy=%27289%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27217%27%20cy=%27191%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%270.8%27/%3E%3Ccircle%20cx=%27123%27%20cy=%2785%27%20r=%271%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%2782%27%20cy=%27126%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%2711%27%20cy=%27256%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27139%27%20cy=%27152%27%20r=%271%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Cpath%20d=%27M0%20520%20L360%20520%20L360%20640%20L0%20640z%27%20fill=%27%231a237e%27/%3E%3Cg%3E%3Crect%20x=%27150%27%20y=%27360%27%20width=%2760%27%20height=%27170%27%20fill=%27%23151b60%27/%3E%3Cpath%20d=%27M180%20250%20q34%2044%2034%2082%20q0%2034%20-34%2034%20q-34%200%20-34%20-34%20q0%20-38%2034%20-82z%27%20fill=%27url%28%23au%29%27/%3E%3Cpath%20d=%27M180%20226%20l5%2016%20h-10z%27%20fill=%27%23ffe082%27/%3E%3C/g%3E%3Cg%3E%3Crect%20x=%2793%27%20y=%27330%27%20width=%2714%27%20height=%27200%27%20fill=%27%23151b60%27/%3E%3Crect%20x=%2790%27%20y=%27322%27%20width=%2720%27%20height=%2712%27%20fill=%27url%28%23au%29%27/%3E%3Ccircle%20cx=%27100%27%20cy=%27312%27%20r=%276%27%20fill=%27url%28%23au%29%27/%3E%3C/g%3E%3Cg%3E%3Crect%20x=%27253%27%20y=%27330%27%20width=%2714%27%20height=%27200%27%20fill=%27%23151b60%27/%3E%3Crect%20x=%27250%27%20y=%27322%27%20width=%2720%27%20height=%2712%27%20fill=%27url%28%23au%29%27/%3E%3Ccircle%20cx=%27260%27%20cy=%27312%27%20r=%276%27%20fill=%27url%28%23au%29%27/%3E%3C/g%3E%3Cpath%20d=%27M300%2090%20a22%2022%200%201%200%2022%2022%20a17%2017%200%201%201%20-22%20-22z%27%20fill=%27%23fff9c4%27/%3E%3C/svg%3E' },
    { n: 'حرم طلایی', d: 'حرم — تصویری', menuStyle: 'grid', look: { menuBg: '#fff3e0', menuBg2: '#ffe0b2', menuText: '#7a3c10', headerBg: '#bf360c', headerText: '#fff8e1', pageBg: '#fdf6ec', contentBg: '#fffdf8', textColor: '#3a2415', font: 'Nazanin', fontSize: 16, radius: 14, animation: 'zoomIn' }, img: 'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%20360%20640%27%20preserveAspectRatio=%27xMidYMid%20slice%27%3E%3Cdefs%3E%3ClinearGradient%20id=%27g%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%23ffcc80%27/%3E%3Cstop%20offset=%27.55%27%20stop-color=%27%23ffab91%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%23e57373%27/%3E%3C/linearGradient%3E%20%3ClinearGradient%20id=%27au%27%20x1=%270%27%20y1=%270%27%20x2=%271%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%23fff176%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%23ffb300%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27url%28%23g%29%27/%3E%3Ccircle%20cx=%27180%27%20cy=%27250%27%20r=%2746%27%20fill=%27%23fff8e1%27%20opacity=%27.9%27/%3E%3Cpath%20d=%27M0%20540%20L360%20540%20L360%20640%20L0%20640z%27%20fill=%27%23bf360c%27%20opacity=%27.55%27/%3E%3Cg%3E%3Crect%20x=%27130%27%20y=%27380%27%20width=%27100%27%20height=%27160%27%20fill=%27%238d2f0b%27/%3E%3Cpath%20d=%27M180%20268%20q54%2062%2054%20118%20q0%2046%20-54%2046%20q-54%200%20-54%20-46%20q0%20-56%2054%20-118z%27%20fill=%27url%28%23au%29%27/%3E%3Cpath%20d=%27M180%20238%20l7%2020%20h-14z%27%20fill=%27%23fff59d%27/%3E%3C/g%3E%3Cg%3E%3Crect%20x=%2766%27%20y=%27340%27%20width=%2718%27%20height=%27200%27%20fill=%27%238d2f0b%27/%3E%3Crect%20x=%2762%27%20y=%27330%27%20width=%2726%27%20height=%2714%27%20fill=%27url%28%23au%29%27/%3E%3Ccircle%20cx=%2775%27%20cy=%27318%27%20r=%277%27%20fill=%27url%28%23au%29%27/%3E%3C/g%3E%3Cg%3E%3Crect%20x=%27276%27%20y=%27340%27%20width=%2718%27%20height=%27200%27%20fill=%27%238d2f0b%27/%3E%3Crect%20x=%27272%27%20y=%27330%27%20width=%2726%27%20height=%2714%27%20fill=%27url%28%23au%29%27/%3E%3Ccircle%20cx=%27285%27%20cy=%27318%27%20r=%277%27%20fill=%27url%28%23au%29%27/%3E%3C/g%3E%3C/svg%3E' },
    { n: 'اسلیمی سبز', d: 'اسلامی — تصویری', menuStyle: 'grid', look: { menuBg: '#e8f5e9', menuBg2: '#c8e6c9', menuText: '#1b5e20', headerBg: '#2e7d32', headerText: '#f1f8e9', pageBg: '#f2f9f2', contentBg: '#fcfffc', textColor: '#1d2e1d', font: 'Nazanin', fontSize: 16, radius: 10, animation: 'flip' }, img: 'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%20360%20640%27%20preserveAspectRatio=%27xMidYMid%20slice%27%3E%3Cdefs%3E%3Cpattern%20id=%27pt%27%20width=%2772%27%20height=%2772%27%20patternUnits=%27userSpaceOnUse%27%3E%3Crect%20width=%2772%27%20height=%2772%27%20fill=%27%23e8f5e9%27/%3E%3Cg%20fill=%27none%27%20stroke=%27%232e7d32%27%20stroke-width=%271.6%27%3E%3Crect%20x=%27-14%27%20y=%27-14%27%20width=%2728%27%20height=%2728%27%20transform=%27rotate%2845%29%27/%3E%3Crect%20x=%27-14%27%20y=%27-14%27%20width=%2728%27%20height=%2728%27/%3E%3C/g%3E%3Ccircle%20r=%274%27%20fill=%27%2366bb6a%27/%3E%3C/pattern%3E%3C/defs%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27url%28%23pt%29%27/%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27%23ffffff%27%20opacity=%27.35%27/%3E%3C/svg%3E' },
    { n: 'کاشی فیروزه', d: 'اسلامی — تصویری', menuStyle: 'list', look: { menuBg: '#e0f7fa', menuBg2: '#b2ebf2', menuText: '#004d40', headerBg: '#00838f', headerText: '#ffffff', pageBg: '#ecf9fa', contentBg: '#fcfeff', textColor: '#12333a', font: 'Vazir', fontSize: 15, radius: 16, animation: 'slideUp' }, img: 'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%20360%20640%27%20preserveAspectRatio=%27xMidYMid%20slice%27%3E%3Cdefs%3E%3Cpattern%20id=%27pt%27%20width=%2764%27%20height=%2764%27%20patternUnits=%27userSpaceOnUse%27%3E%3Cg%3E%3Crect%20width=%2764%27%20height=%2764%27%20fill=%27%2300695c%27/%3E%3Cpath%20d=%27M32%206%20L58%2032%20L32%2058%20L6%2032z%27%20fill=%27%234dd0e1%27/%3E%3Cpath%20d=%27M32%2016%20L48%2032%20L32%2048%20L16%2032z%27%20fill=%27%2300695c%27/%3E%3Ccircle%20cx=%2732%27%20cy=%2732%27%20r=%275%27%20fill=%27%23ffee58%27/%3E%3C/g%3E%3C/pattern%3E%3C/defs%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27url%28%23pt%29%27/%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27%23e0f7fa%27%20opacity=%27.18%27/%3E%3C/svg%3E' },
    { n: 'ستاره های شب', d: 'شب — تصویری', menuStyle: 'grid', look: { menuBg: '#1a1a4e', menuBg2: '#283593', menuText: '#e8eaf6', headerBg: '#101038', headerText: '#ffd54f', pageBg: '#232358', contentBg: '#2c2c6a', textColor: '#e8eaf6', font: 'IRANSans', fontSize: 15, radius: 14, animation: 'blur' }, img: 'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%20360%20640%27%20preserveAspectRatio=%27xMidYMid%20slice%27%3E%3Cdefs%3E%3ClinearGradient%20id=%27g%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%23101038%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%23311b92%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27url%28%23g%29%27/%3E%3Ccircle%20cx=%27234%27%20cy=%27578%27%20r=%272.3%27%20fill=%27%23fff%27%20opacity=%270.7%27/%3E%3Ccircle%20cx=%27263%27%20cy=%27606%27%20r=%271.2%27%20fill=%27%23fff%27%20opacity=%270.4%27/%3E%3Ccircle%20cx=%27265%27%20cy=%27492%27%20r=%271.2%27%20fill=%27%23fff%27%20opacity=%270.4%27/%3E%3Ccircle%20cx=%27231%27%20cy=%27315%27%20r=%271.2%27%20fill=%27%23fff%27%20opacity=%270.4%27/%3E%3Ccircle%20cx=%27278%27%20cy=%2747%27%20r=%272.3%27%20fill=%27%23fff%27%20opacity=%270.7%27/%3E%3Ccircle%20cx=%27337%27%20cy=%27166%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%2735%27%20cy=%2765%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%270.4%27/%3E%3Ccircle%20cx=%27126%27%20cy=%27619%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%270.7%27/%3E%3Ccircle%20cx=%27170%27%20cy=%27456%27%20r=%271.2%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27122%27%20cy=%27306%27%20r=%272.3%27%20fill=%27%23fff%27%20opacity=%270.4%27/%3E%3Ccircle%20cx=%27342%27%20cy=%2792%27%20r=%272.3%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27145%27%20cy=%27421%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27133%27%20cy=%27327%27%20r=%271.2%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27150%27%20cy=%2735%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%2758%27%20cy=%27415%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%270.7%27/%3E%3Ccircle%20cx=%27200%27%20cy=%2773%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%273%27%20cy=%27223%27%20r=%271.2%27%20fill=%27%23fff%27%20opacity=%270.4%27/%3E%3Ccircle%20cx=%27243%27%20cy=%27389%27%20r=%272.3%27%20fill=%27%23fff%27%20opacity=%270.7%27/%3E%3Ccircle%20cx=%2740%27%20cy=%27584%27%20r=%271.2%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27141%27%20cy=%27349%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%270.7%27/%3E%3Ccircle%20cx=%27173%27%20cy=%2720%27%20r=%272.3%27%20fill=%27%23fff%27%20opacity=%270.4%27/%3E%3Ccircle%20cx=%2771%27%20cy=%27257%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%270.4%27/%3E%3Ccircle%20cx=%2733%27%20cy=%27481%27%20r=%272.3%27%20fill=%27%23fff%27%20opacity=%270.4%27/%3E%3Ccircle%20cx=%27352%27%20cy=%27577%27%20r=%271.2%27%20fill=%27%23fff%27%20opacity=%270.7%27/%3E%3Ccircle%20cx=%27263%27%20cy=%27200%27%20r=%271.2%27%20fill=%27%23fff%27%20opacity=%270.7%27/%3E%3Ccircle%20cx=%27332%27%20cy=%27397%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%270.7%27/%3E%3Ccircle%20cx=%27218%27%20cy=%27222%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%270.7%27/%3E%3Ccircle%20cx=%27306%27%20cy=%27316%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%270.4%27/%3E%3Ccircle%20cx=%2798%27%20cy=%27408%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%270.4%27/%3E%3Ccircle%20cx=%2777%27%20cy=%27223%27%20r=%272.3%27%20fill=%27%23fff%27%20opacity=%270.7%27/%3E%3Ccircle%20cx=%277%27%20cy=%27629%27%20r=%271.7%27%20fill=%27%23fff%27%20opacity=%270.7%27/%3E%3Ccircle%20cx=%27200%27%20cy=%2780%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%270.4%27/%3E%3Ccircle%20cx=%27109%27%20cy=%27601%27%20r=%271.2%27%20fill=%27%23fff%27%20opacity=%270.4%27/%3E%3Ccircle%20cx=%27310%27%20cy=%27382%27%20r=%271.7%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27235%27%20cy=%27135%27%20r=%272.3%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%2772%27%20cy=%27400%27%20r=%271.2%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%2781%27%20cy=%27323%27%20r=%271.2%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27130%27%20cy=%27199%27%20r=%271.2%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27325%27%20cy=%27572%27%20r=%271.2%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27201%27%20cy=%27499%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%270.7%27/%3E%3Ccircle%20cx=%2727%27%20cy=%27111%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%270.4%27/%3E%3Ccircle%20cx=%27265%27%20cy=%27266%27%20r=%271.2%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27203%27%20cy=%27268%27%20r=%272.3%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27254%27%20cy=%27305%27%20r=%271.2%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%2738%27%20cy=%27134%27%20r=%271.2%27%20fill=%27%23fff%27%20opacity=%270.7%27/%3E%3Ccircle%20cx=%27289%27%20cy=%2780%27%20r=%271.7%27%20fill=%27%23fff%27%20opacity=%270.4%27/%3E%3Ccircle%20cx=%27107%27%20cy=%2721%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%270.7%27/%3E%3Ccircle%20cx=%27213%27%20cy=%27461%27%20r=%271.2%27%20fill=%27%23fff%27%20opacity=%270.4%27/%3E%3Ccircle%20cx=%2726%27%20cy=%27185%27%20r=%271.7%27%20fill=%27%23fff%27%20opacity=%270.7%27/%3E%3Ccircle%20cx=%27274%27%20cy=%27590%27%20r=%271.2%27%20fill=%27%23fff%27%20opacity=%270.4%27/%3E%3Ccircle%20cx=%27188%27%20cy=%27146%27%20r=%272.3%27%20fill=%27%23fff%27%20opacity=%270.7%27/%3E%3Ccircle%20cx=%27339%27%20cy=%27539%27%20r=%271.2%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%2720%27%20cy=%2723%27%20r=%272.3%27%20fill=%27%23fff%27%20opacity=%270.7%27/%3E%3Ccircle%20cx=%27162%27%20cy=%2739%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27328%27%20cy=%2781%27%20r=%272.3%27%20fill=%27%23fff%27%20opacity=%270.4%27/%3E%3Ccircle%20cx=%27162%27%20cy=%27331%27%20r=%271.2%27%20fill=%27%23fff%27%20opacity=%270.4%27/%3E%3Ccircle%20cx=%2741%27%20cy=%27468%27%20r=%271.7%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%2725%27%20cy=%27137%27%20r=%271.7%27%20fill=%27%23fff%27%20opacity=%270.7%27/%3E%3Ccircle%20cx=%2746%27%20cy=%27489%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%270.7%27/%3E%3Ccircle%20cx=%2718%27%20cy=%27516%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Cpath%20d=%27M250%20120%20L60%20210%27%20stroke=%27%23fff%27%20stroke-width=%272%27%20opacity=%27.7%27/%3E%3Ccircle%20cx=%2760%27%20cy=%27210%27%20r=%274%27%20fill=%27%23fff%27/%3E%3Ccircle%20cx=%27250%27%20cy=%27120%27%20r=%273.2%27%20fill=%27%23fff%27/%3E%3Cpath%20d=%27M310%2080%20a20%2020%200%201%200%2020%2020%20a15%2015%200%201%201%20-20%20-20z%27%20fill=%27%23fff9c4%27/%3E%3C/svg%3E' },
    { n: 'برگ پاییزی', d: 'پاییز — تصویری', menuStyle: 'grid', look: { menuBg: '#fff8e1', menuBg2: '#ffe0b2', menuText: '#7a3c10', headerBg: '#e65100', headerText: '#ffffff', pageBg: '#fdf6ec', contentBg: '#fffdf7', textColor: '#372413', font: 'Tahoma', fontSize: 15, radius: 12, animation: 'drop' }, img: 'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%20360%20640%27%20preserveAspectRatio=%27xMidYMid%20slice%27%3E%3Cdefs%3E%3ClinearGradient%20id=%27g%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%23fff3e0%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%23ffe0b2%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27url%28%23g%29%27/%3E%3Cg%20transform=%27translate%28262%20295%29%20rotate%28341%29%27%3E%3Cpath%20d=%27M0%20-15%20C15%20-7.5%2010.5%209.0%200%2015%20C-10.5%209.0%20-15%20-7.5%200%20-15z%27%20fill=%27%23e08e00%27/%3E%3C/g%3E%3Cg%20transform=%27translate%28199%20166%29%20rotate%28191%29%27%3E%3Cpath%20d=%27M0%20-12%20C12%20-6.0%208.399999999999999%207.199999999999999%200%2012%20C-8.399999999999999%207.199999999999999%20-12%20-6.0%200%20-12z%27%20fill=%27%23e65100%27/%3E%3C/g%3E%3Cg%20transform=%27translate%28267%20300%29%20rotate%28353%29%27%3E%3Cpath%20d=%27M0%20-15%20C15%20-7.5%2010.5%209.0%200%2015%20C-10.5%209.0%20-15%20-7.5%200%20-15z%27%20fill=%27%23bf360c%27/%3E%3C/g%3E%3Cg%20transform=%27translate%28327%20253%29%20rotate%28338%29%27%3E%3Cpath%20d=%27M0%20-15%20C15%20-7.5%2010.5%209.0%200%2015%20C-10.5%209.0%20-15%20-7.5%200%20-15z%27%20fill=%27%23e65100%27/%3E%3C/g%3E%3Cg%20transform=%27translate%28339%20168%29%20rotate%2883%29%27%3E%3Cpath%20d=%27M0%20-12%20C12%20-6.0%208.399999999999999%207.199999999999999%200%2012%20C-8.399999999999999%207.199999999999999%20-12%20-6.0%200%20-12z%27%20fill=%27%23f57f17%27/%3E%3C/g%3E%3Cg%20transform=%27translate%28193%20235%29%20rotate%28102%29%27%3E%3Cpath%20d=%27M0%20-9%20C9%20-4.5%206.3%205.3999999999999995%200%209%20C-6.3%205.3999999999999995%20-9%20-4.5%200%20-9z%27%20fill=%27%23e08e00%27/%3E%3C/g%3E%3Cg%20transform=%27translate%2858%20545%29%20rotate%28348%29%27%3E%3Cpath%20d=%27M0%20-15%20C15%20-7.5%2010.5%209.0%200%2015%20C-10.5%209.0%20-15%20-7.5%200%20-15z%27%20fill=%27%23f57f17%27/%3E%3C/g%3E%3Cg%20transform=%27translate%28227%20109%29%20rotate%28338%29%27%3E%3Cpath%20d=%27M0%20-9%20C9%20-4.5%206.3%205.3999999999999995%200%209%20C-6.3%205.3999999999999995%20-9%20-4.5%200%20-9z%27%20fill=%27%23e65100%27/%3E%3C/g%3E%3Cg%20transform=%27translate%28280%20248%29%20rotate%28227%29%27%3E%3Cpath%20d=%27M0%20-9%20C9%20-4.5%206.3%205.3999999999999995%200%209%20C-6.3%205.3999999999999995%20-9%20-4.5%200%20-9z%27%20fill=%27%23bf360c%27/%3E%3C/g%3E%3Cg%20transform=%27translate%2877%20453%29%20rotate%28160%29%27%3E%3Cpath%20d=%27M0%20-9%20C9%20-4.5%206.3%205.3999999999999995%200%209%20C-6.3%205.3999999999999995%20-9%20-4.5%200%20-9z%27%20fill=%27%23e08e00%27/%3E%3C/g%3E%3Cg%20transform=%27translate%28338%20591%29%20rotate%28284%29%27%3E%3Cpath%20d=%27M0%20-9%20C9%20-4.5%206.3%205.3999999999999995%200%209%20C-6.3%205.3999999999999995%20-9%20-4.5%200%20-9z%27%20fill=%27%23e65100%27/%3E%3C/g%3E%3Cg%20transform=%27translate%28107%20539%29%20rotate%28311%29%27%3E%3Cpath%20d=%27M0%20-9%20C9%20-4.5%206.3%205.3999999999999995%200%209%20C-6.3%205.3999999999999995%20-9%20-4.5%200%20-9z%27%20fill=%27%23bf360c%27/%3E%3C/g%3E%3Cg%20transform=%27translate%28234%20500%29%20rotate%28196%29%27%3E%3Cpath%20d=%27M0%20-12%20C12%20-6.0%208.399999999999999%207.199999999999999%200%2012%20C-8.399999999999999%207.199999999999999%20-12%20-6.0%200%20-12z%27%20fill=%27%23e08e00%27/%3E%3C/g%3E%3Cg%20transform=%27translate%28297%2051%29%20rotate%2898%29%27%3E%3Cpath%20d=%27M0%20-15%20C15%20-7.5%2010.5%209.0%200%2015%20C-10.5%209.0%20-15%20-7.5%200%20-15z%27%20fill=%27%23e65100%27/%3E%3C/g%3E%3Cg%20transform=%27translate%28153%20384%29%20rotate%28344%29%27%3E%3Cpath%20d=%27M0%20-12%20C12%20-6.0%208.399999999999999%207.199999999999999%200%2012%20C-8.399999999999999%207.199999999999999%20-12%20-6.0%200%20-12z%27%20fill=%27%23bf360c%27/%3E%3C/g%3E%3Cg%20transform=%27translate%28178%20136%29%20rotate%28171%29%27%3E%3Cpath%20d=%27M0%20-12%20C12%20-6.0%208.399999999999999%207.199999999999999%200%2012%20C-8.399999999999999%207.199999999999999%20-12%20-6.0%200%20-12z%27%20fill=%27%23ef6c00%27/%3E%3C/g%3E%3Cg%20transform=%27translate%28206%20400%29%20rotate%28256%29%27%3E%3Cpath%20d=%27M0%20-15%20C15%20-7.5%2010.5%209.0%200%2015%20C-10.5%209.0%20-15%20-7.5%200%20-15z%27%20fill=%27%23e08e00%27/%3E%3C/g%3E%3Cg%20transform=%27translate%28111%2048%29%20rotate%2816%29%27%3E%3Cpath%20d=%27M0%20-12%20C12%20-6.0%208.399999999999999%207.199999999999999%200%2012%20C-8.399999999999999%207.199999999999999%20-12%20-6.0%200%20-12z%27%20fill=%27%23bf360c%27/%3E%3C/g%3E%3Cpath%20d=%27M0%20560%20Q120%20530%20240%20565%20T360%20555%20L360%20640%20L0%20640z%27%20fill=%27%23bf360c%27%20opacity=%27.3%27/%3E%3C/svg%3E' },
    { n: 'آبشار مه آلود', d: 'طبیعت — تصویری', menuStyle: 'list', look: { menuStyle: 'list', menuBg: '#e0f2f1', menuBg2: '#b2dfdb', menuText: '#004d40', headerBg: '#00796b', headerText: '#ffffff', pageBg: '#effaf9', contentBg: '#fcfffe', textColor: '#123632', font: 'Vazir', fontSize: 15, radius: 16, animation: 'blur' }, img: 'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%20360%20640%27%20preserveAspectRatio=%27xMidYMid%20slice%27%3E%3Cdefs%3E%3ClinearGradient%20id=%27g%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%23b2dfdb%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%2380cbc4%27/%3E%3C/linearGradient%3E%3ClinearGradient%20id=%27w%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%23e0f7fa%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%23b3e5fc%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27url%28%23g%29%27/%3E%3Cpath%20d=%27M-30%20200%20L120%2080%20L270%20210z%27%20fill=%27%23607d8b%27/%3E%3Cpath%20d=%27M-30%20220%20L120%20100%20L270%20230z%27%20fill=%27%2378909c%27%20opacity=%27.7%27/%3E%3Cpath%20d=%27M40%20640%20L40%20190%20q60%20-30%20120%200%20q60%2030%20120%200%20L280%20640z%27%20fill=%27url%28%23w%29%27%20opacity=%27.95%27/%3E%3Cpath%20d=%27M95%20640%20L95%20210%20q22%20-12%2044%200%20L139%20640z%27%20fill=%27%23ffffff%27%20opacity=%27.8%27/%3E%3Cpath%20d=%27M205%20640%20L205%20215%20q22%20-12%2044%200%20L249%20640z%27%20fill=%27%23ffffff%27%20opacity=%27.7%27/%3E%3Cellipse%20cx=%2780%27%20cy=%27205%27%20rx=%2760%27%20ry=%2722%27%20fill=%27%23fff%27%20opacity=%27.5%27/%3E%3Cellipse%20cx=%27250%27%20cy=%27230%27%20rx=%2770%27%20ry=%2726%27%20fill=%27%23fff%27%20opacity=%27.45%27/%3E%3Cpath%20d=%27M0%20560%20Q90%20540%20180%20565%20T360%20560%20L360%20640%20L0%20640z%27%20fill=%27%234db6ac%27/%3E%3Ccircle%20cx=%27300%27%20cy=%27300%27%20r=%274%27%20fill=%27%23fff%27%20opacity=%27.8%27/%3E%3Ccircle%20cx=%27320%27%20cy=%27330%27%20r=%273%27%20fill=%27%23fff%27%20opacity=%27.6%27/%3E%3C/svg%3E' },
    { n: 'شالیزار سبز', d: 'طبیعت — تصویری', menuStyle: 'grid', look: { menuStyle: 'grid', menuBg: '#f1f8e9', menuBg2: '#c5e1a5', menuText: '#33691e', headerBg: '#558b2f', headerText: '#ffffff', pageBg: '#f6faf0', contentBg: '#fdfffb', textColor: '#26321f', font: 'Vazir', fontSize: 15, radius: 18, animation: 'slideUp' }, img: 'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%20360%20640%27%20preserveAspectRatio=%27xMidYMid%20slice%27%3E%3Cdefs%3E%3ClinearGradient%20id=%27g%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%23fffde7%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%23dcedc8%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27url%28%23g%29%27/%3E%3Cpath%20d=%27M-20%20360%20q45%20-55%2090%200%20q45%20-55%2090%200%20q45%20-55%2090%200%20q45%20-55%2090%200%20q45%20-55%2090%200%20L400%20360%20L400%20640%20L-60%20640z%27%20fill=%27%231b5e20%27%20opacity=%270.75%27/%3E%3Cpath%20d=%27M-50%20450%20q45%20-55%2090%200%20q45%20-55%2090%200%20q45%20-55%2090%200%20q45%20-55%2090%200%20q45%20-55%2090%200%20L400%20450%20L400%20640%20L-60%20640z%27%20fill=%27%232e7d32%27%20opacity=%270.81%27/%3E%3Cpath%20d=%27M-80%20540%20q45%20-55%2090%200%20q45%20-55%2090%200%20q45%20-55%2090%200%20q45%20-55%2090%200%20q45%20-55%2090%200%20q45%20-55%2090%200%20L400%20540%20L400%20640%20L-60%20640z%27%20fill=%27%2343a047%27%20opacity=%270.87%27/%3E%3Cpath%20d=%27M-110%20640%20q45%20-55%2090%200%20q45%20-55%2090%200%20q45%20-55%2090%200%20q45%20-55%2090%200%20q45%20-55%2090%200%20q45%20-55%2090%200%20L400%20640%20L400%20640%20L-60%20640z%27%20fill=%27%2366bb6a%27%20opacity=%270.9299999999999999%27/%3E%3Ccircle%20cx=%27290%27%20cy=%2790%27%20r=%2736%27%20fill=%27%23ffee58%27/%3E%3Cpath%20d=%27M60%20120%20q7%20-7%2014%200%20q7%20-7%2014%200z%27%20fill=%27%2337474f%27/%3E%3Cpath%20d=%27M100%20105%20q6%20-6%2012%200%20q6%20-6%2012%200z%27%20fill=%27%2337474f%27/%3E%3Cpath%20d=%27M150%20130%20q5%20-5%2010%200%20q5%20-5%2010%200z%27%20fill=%27%2337474f%27/%3E%3C/svg%3E' },
    { n: 'مزرعه آفتابگردان', d: 'طبیعت — تصویری', menuStyle: 'grid', look: { menuStyle: 'grid', menuBg: '#fffde7', menuBg2: '#ffe082', menuText: '#8d6e00', headerBg: '#f9a825', headerText: '#ffffff', pageBg: '#fffdf2', contentBg: '#fffefa', textColor: '#3d341a', font: 'Nazanin', fontSize: 16, radius: 20, animation: 'bounce' }, img: 'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%20360%20640%27%20preserveAspectRatio=%27xMidYMid%20slice%27%3E%3Cdefs%3E%3ClinearGradient%20id=%27g%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%23fff8e1%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%23ffe082%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27url%28%23g%29%27/%3E%3Cellipse%20cx=%2749.5%27%20cy=%27560%27%20rx=%2710.9%27%20ry=%275.2%27%20fill=%27%23ffca28%27%20transform=%27rotate%280%2030%20560%29%27/%3E%3Cellipse%20cx=%2749.5%27%20cy=%27560%27%20rx=%2710.9%27%20ry=%275.2%27%20fill=%27%23ffca28%27%20transform=%27rotate%2845%2030%20560%29%27/%3E%3Cellipse%20cx=%2749.5%27%20cy=%27560%27%20rx=%2710.9%27%20ry=%275.2%27%20fill=%27%23ffca28%27%20transform=%27rotate%2890%2030%20560%29%27/%3E%3Cellipse%20cx=%2749.5%27%20cy=%27560%27%20rx=%2710.9%27%20ry=%275.2%27%20fill=%27%23ffca28%27%20transform=%27rotate%28135%2030%20560%29%27/%3E%3Cellipse%20cx=%2749.5%27%20cy=%27560%27%20rx=%2710.9%27%20ry=%275.2%27%20fill=%27%23ffca28%27%20transform=%27rotate%28180%2030%20560%29%27/%3E%3Cellipse%20cx=%2749.5%27%20cy=%27560%27%20rx=%2710.9%27%20ry=%275.2%27%20fill=%27%23ffca28%27%20transform=%27rotate%28225%2030%20560%29%27/%3E%3Cellipse%20cx=%2749.5%27%20cy=%27560%27%20rx=%2710.9%27%20ry=%275.2%27%20fill=%27%23ffca28%27%20transform=%27rotate%28270%2030%20560%29%27/%3E%3Cellipse%20cx=%2749.5%27%20cy=%27560%27%20rx=%2710.9%27%20ry=%275.2%27%20fill=%27%23ffca28%27%20transform=%27rotate%28315%2030%20560%29%27/%3E%3Ccircle%20cx=%2730%27%20cy=%27560%27%20r=%2710.9%27%20fill=%27%23795548%27/%3E%3Crect%20x=%2728.5%27%20y=%27560%27%20width=%273%27%20height=%2746%27%20fill=%27%2333691e%27/%3E%3Cellipse%20cx=%27122.5%27%20cy=%27585%27%20rx=%2712.6%27%20ry=%276.0%27%20fill=%27%23ffca28%27%20transform=%27rotate%280%20100%20585%29%27/%3E%3Cellipse%20cx=%27122.5%27%20cy=%27585%27%20rx=%2712.6%27%20ry=%276.0%27%20fill=%27%23ffca28%27%20transform=%27rotate%2845%20100%20585%29%27/%3E%3Cellipse%20cx=%27122.5%27%20cy=%27585%27%20rx=%2712.6%27%20ry=%276.0%27%20fill=%27%23ffca28%27%20transform=%27rotate%2890%20100%20585%29%27/%3E%3Cellipse%20cx=%27122.5%27%20cy=%27585%27%20rx=%2712.6%27%20ry=%276.0%27%20fill=%27%23ffca28%27%20transform=%27rotate%28135%20100%20585%29%27/%3E%3Cellipse%20cx=%27122.5%27%20cy=%27585%27%20rx=%2712.6%27%20ry=%276.0%27%20fill=%27%23ffca28%27%20transform=%27rotate%28180%20100%20585%29%27/%3E%3Cellipse%20cx=%27122.5%27%20cy=%27585%27%20rx=%2712.6%27%20ry=%276.0%27%20fill=%27%23ffca28%27%20transform=%27rotate%28225%20100%20585%29%27/%3E%3Cellipse%20cx=%27122.5%27%20cy=%27585%27%20rx=%2712.6%27%20ry=%276.0%27%20fill=%27%23ffca28%27%20transform=%27rotate%28270%20100%20585%29%27/%3E%3Cellipse%20cx=%27122.5%27%20cy=%27585%27%20rx=%2712.6%27%20ry=%276.0%27%20fill=%27%23ffca28%27%20transform=%27rotate%28315%20100%20585%29%27/%3E%3Ccircle%20cx=%27100%27%20cy=%27585%27%20r=%2712.6%27%20fill=%27%23795548%27/%3E%3Crect%20x=%2798.5%27%20y=%27585%27%20width=%273%27%20height=%2746%27%20fill=%27%2333691e%27/%3E%3Cellipse%20cx=%27189.5%27%20cy=%27555%27%20rx=%2710.9%27%20ry=%275.2%27%20fill=%27%23ffca28%27%20transform=%27rotate%280%20170%20555%29%27/%3E%3Cellipse%20cx=%27189.5%27%20cy=%27555%27%20rx=%2710.9%27%20ry=%275.2%27%20fill=%27%23ffca28%27%20transform=%27rotate%2845%20170%20555%29%27/%3E%3Cellipse%20cx=%27189.5%27%20cy=%27555%27%20rx=%2710.9%27%20ry=%275.2%27%20fill=%27%23ffca28%27%20transform=%27rotate%2890%20170%20555%29%27/%3E%3Cellipse%20cx=%27189.5%27%20cy=%27555%27%20rx=%2710.9%27%20ry=%275.2%27%20fill=%27%23ffca28%27%20transform=%27rotate%28135%20170%20555%29%27/%3E%3Cellipse%20cx=%27189.5%27%20cy=%27555%27%20rx=%2710.9%27%20ry=%275.2%27%20fill=%27%23ffca28%27%20transform=%27rotate%28180%20170%20555%29%27/%3E%3Cellipse%20cx=%27189.5%27%20cy=%27555%27%20rx=%2710.9%27%20ry=%275.2%27%20fill=%27%23ffca28%27%20transform=%27rotate%28225%20170%20555%29%27/%3E%3Cellipse%20cx=%27189.5%27%20cy=%27555%27%20rx=%2710.9%27%20ry=%275.2%27%20fill=%27%23ffca28%27%20transform=%27rotate%28270%20170%20555%29%27/%3E%3Cellipse%20cx=%27189.5%27%20cy=%27555%27%20rx=%2710.9%27%20ry=%275.2%27%20fill=%27%23ffca28%27%20transform=%27rotate%28315%20170%20555%29%27/%3E%3Ccircle%20cx=%27170%27%20cy=%27555%27%20r=%2710.9%27%20fill=%27%23795548%27/%3E%3Crect%20x=%27168.5%27%20y=%27555%27%20width=%273%27%20height=%2746%27%20fill=%27%2333691e%27/%3E%3Cellipse%20cx=%27262.5%27%20cy=%27585%27%20rx=%2712.6%27%20ry=%276.0%27%20fill=%27%23ffca28%27%20transform=%27rotate%280%20240%20585%29%27/%3E%3Cellipse%20cx=%27262.5%27%20cy=%27585%27%20rx=%2712.6%27%20ry=%276.0%27%20fill=%27%23ffca28%27%20transform=%27rotate%2845%20240%20585%29%27/%3E%3Cellipse%20cx=%27262.5%27%20cy=%27585%27%20rx=%2712.6%27%20ry=%276.0%27%20fill=%27%23ffca28%27%20transform=%27rotate%2890%20240%20585%29%27/%3E%3Cellipse%20cx=%27262.5%27%20cy=%27585%27%20rx=%2712.6%27%20ry=%276.0%27%20fill=%27%23ffca28%27%20transform=%27rotate%28135%20240%20585%29%27/%3E%3Cellipse%20cx=%27262.5%27%20cy=%27585%27%20rx=%2712.6%27%20ry=%276.0%27%20fill=%27%23ffca28%27%20transform=%27rotate%28180%20240%20585%29%27/%3E%3Cellipse%20cx=%27262.5%27%20cy=%27585%27%20rx=%2712.6%27%20ry=%276.0%27%20fill=%27%23ffca28%27%20transform=%27rotate%28225%20240%20585%29%27/%3E%3Cellipse%20cx=%27262.5%27%20cy=%27585%27%20rx=%2712.6%27%20ry=%276.0%27%20fill=%27%23ffca28%27%20transform=%27rotate%28270%20240%20585%29%27/%3E%3Cellipse%20cx=%27262.5%27%20cy=%27585%27%20rx=%2712.6%27%20ry=%276.0%27%20fill=%27%23ffca28%27%20transform=%27rotate%28315%20240%20585%29%27/%3E%3Ccircle%20cx=%27240%27%20cy=%27585%27%20r=%2712.6%27%20fill=%27%23795548%27/%3E%3Crect%20x=%27238.5%27%20y=%27585%27%20width=%273%27%20height=%2746%27%20fill=%27%2333691e%27/%3E%3Cellipse%20cx=%27329.5%27%20cy=%27560%27%20rx=%2710.9%27%20ry=%275.2%27%20fill=%27%23ffca28%27%20transform=%27rotate%280%20310%20560%29%27/%3E%3Cellipse%20cx=%27329.5%27%20cy=%27560%27%20rx=%2710.9%27%20ry=%275.2%27%20fill=%27%23ffca28%27%20transform=%27rotate%2845%20310%20560%29%27/%3E%3Cellipse%20cx=%27329.5%27%20cy=%27560%27%20rx=%2710.9%27%20ry=%275.2%27%20fill=%27%23ffca28%27%20transform=%27rotate%2890%20310%20560%29%27/%3E%3Cellipse%20cx=%27329.5%27%20cy=%27560%27%20rx=%2710.9%27%20ry=%275.2%27%20fill=%27%23ffca28%27%20transform=%27rotate%28135%20310%20560%29%27/%3E%3Cellipse%20cx=%27329.5%27%20cy=%27560%27%20rx=%2710.9%27%20ry=%275.2%27%20fill=%27%23ffca28%27%20transform=%27rotate%28180%20310%20560%29%27/%3E%3Cellipse%20cx=%27329.5%27%20cy=%27560%27%20rx=%2710.9%27%20ry=%275.2%27%20fill=%27%23ffca28%27%20transform=%27rotate%28225%20310%20560%29%27/%3E%3Cellipse%20cx=%27329.5%27%20cy=%27560%27%20rx=%2710.9%27%20ry=%275.2%27%20fill=%27%23ffca28%27%20transform=%27rotate%28270%20310%20560%29%27/%3E%3Cellipse%20cx=%27329.5%27%20cy=%27560%27%20rx=%2710.9%27%20ry=%275.2%27%20fill=%27%23ffca28%27%20transform=%27rotate%28315%20310%20560%29%27/%3E%3Ccircle%20cx=%27310%27%20cy=%27560%27%20r=%2710.9%27%20fill=%27%23795548%27/%3E%3Crect%20x=%27308.5%27%20y=%27560%27%20width=%273%27%20height=%2746%27%20fill=%27%2333691e%27/%3E%3Cellipse%20cx=%2776.5%27%20cy=%27500%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%280%2060%20500%29%27/%3E%3Cellipse%20cx=%2776.5%27%20cy=%27500%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%2845%2060%20500%29%27/%3E%3Cellipse%20cx=%2776.5%27%20cy=%27500%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%2890%2060%20500%29%27/%3E%3Cellipse%20cx=%2776.5%27%20cy=%27500%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%28135%2060%20500%29%27/%3E%3Cellipse%20cx=%2776.5%27%20cy=%27500%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%28180%2060%20500%29%27/%3E%3Cellipse%20cx=%2776.5%27%20cy=%27500%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%28225%2060%20500%29%27/%3E%3Cellipse%20cx=%2776.5%27%20cy=%27500%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%28270%2060%20500%29%27/%3E%3Cellipse%20cx=%2776.5%27%20cy=%27500%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%28315%2060%20500%29%27/%3E%3Ccircle%20cx=%2760%27%20cy=%27500%27%20r=%279.2%27%20fill=%27%23795548%27/%3E%3Crect%20x=%2758.5%27%20y=%27500%27%20width=%273%27%20height=%2746%27%20fill=%27%2333691e%27/%3E%3Cellipse%20cx=%27156.5%27%20cy=%27515%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%280%20140%20515%29%27/%3E%3Cellipse%20cx=%27156.5%27%20cy=%27515%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%2845%20140%20515%29%27/%3E%3Cellipse%20cx=%27156.5%27%20cy=%27515%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%2890%20140%20515%29%27/%3E%3Cellipse%20cx=%27156.5%27%20cy=%27515%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%28135%20140%20515%29%27/%3E%3Cellipse%20cx=%27156.5%27%20cy=%27515%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%28180%20140%20515%29%27/%3E%3Cellipse%20cx=%27156.5%27%20cy=%27515%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%28225%20140%20515%29%27/%3E%3Cellipse%20cx=%27156.5%27%20cy=%27515%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%28270%20140%20515%29%27/%3E%3Cellipse%20cx=%27156.5%27%20cy=%27515%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%28315%20140%20515%29%27/%3E%3Ccircle%20cx=%27140%27%20cy=%27515%27%20r=%279.2%27%20fill=%27%23795548%27/%3E%3Crect%20x=%27138.5%27%20y=%27515%27%20width=%273%27%20height=%2746%27%20fill=%27%2333691e%27/%3E%3Cellipse%20cx=%27236.5%27%20cy=%27505%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%280%20220%20505%29%27/%3E%3Cellipse%20cx=%27236.5%27%20cy=%27505%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%2845%20220%20505%29%27/%3E%3Cellipse%20cx=%27236.5%27%20cy=%27505%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%2890%20220%20505%29%27/%3E%3Cellipse%20cx=%27236.5%27%20cy=%27505%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%28135%20220%20505%29%27/%3E%3Cellipse%20cx=%27236.5%27%20cy=%27505%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%28180%20220%20505%29%27/%3E%3Cellipse%20cx=%27236.5%27%20cy=%27505%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%28225%20220%20505%29%27/%3E%3Cellipse%20cx=%27236.5%27%20cy=%27505%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%28270%20220%20505%29%27/%3E%3Cellipse%20cx=%27236.5%27%20cy=%27505%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%28315%20220%20505%29%27/%3E%3Ccircle%20cx=%27220%27%20cy=%27505%27%20r=%279.2%27%20fill=%27%23795548%27/%3E%3Crect%20x=%27218.5%27%20y=%27505%27%20width=%273%27%20height=%2746%27%20fill=%27%2333691e%27/%3E%3Cellipse%20cx=%27316.5%27%20cy=%27500%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%280%20300%20500%29%27/%3E%3Cellipse%20cx=%27316.5%27%20cy=%27500%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%2845%20300%20500%29%27/%3E%3Cellipse%20cx=%27316.5%27%20cy=%27500%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%2890%20300%20500%29%27/%3E%3Cellipse%20cx=%27316.5%27%20cy=%27500%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%28135%20300%20500%29%27/%3E%3Cellipse%20cx=%27316.5%27%20cy=%27500%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%28180%20300%20500%29%27/%3E%3Cellipse%20cx=%27316.5%27%20cy=%27500%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%28225%20300%20500%29%27/%3E%3Cellipse%20cx=%27316.5%27%20cy=%27500%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%28270%20300%20500%29%27/%3E%3Cellipse%20cx=%27316.5%27%20cy=%27500%27%20rx=%279.2%27%20ry=%274.4%27%20fill=%27%23ffca28%27%20transform=%27rotate%28315%20300%20500%29%27/%3E%3Ccircle%20cx=%27300%27%20cy=%27500%27%20r=%279.2%27%20fill=%27%23795548%27/%3E%3Crect%20x=%27298.5%27%20y=%27500%27%20width=%273%27%20height=%2746%27%20fill=%27%2333691e%27/%3E%3Cellipse%20cx=%27118.5%27%20cy=%27455%27%20rx=%277.6%27%20ry=%273.6%27%20fill=%27%23ffca28%27%20transform=%27rotate%280%20105%20455%29%27/%3E%3Cellipse%20cx=%27118.5%27%20cy=%27455%27%20rx=%277.6%27%20ry=%273.6%27%20fill=%27%23ffca28%27%20transform=%27rotate%2845%20105%20455%29%27/%3E%3Cellipse%20cx=%27118.5%27%20cy=%27455%27%20rx=%277.6%27%20ry=%273.6%27%20fill=%27%23ffca28%27%20transform=%27rotate%2890%20105%20455%29%27/%3E%3Cellipse%20cx=%27118.5%27%20cy=%27455%27%20rx=%277.6%27%20ry=%273.6%27%20fill=%27%23ffca28%27%20transform=%27rotate%28135%20105%20455%29%27/%3E%3Cellipse%20cx=%27118.5%27%20cy=%27455%27%20rx=%277.6%27%20ry=%273.6%27%20fill=%27%23ffca28%27%20transform=%27rotate%28180%20105%20455%29%27/%3E%3Cellipse%20cx=%27118.5%27%20cy=%27455%27%20rx=%277.6%27%20ry=%273.6%27%20fill=%27%23ffca28%27%20transform=%27rotate%28225%20105%20455%29%27/%3E%3Cellipse%20cx=%27118.5%27%20cy=%27455%27%20rx=%277.6%27%20ry=%273.6%27%20fill=%27%23ffca28%27%20transform=%27rotate%28270%20105%20455%29%27/%3E%3Cellipse%20cx=%27118.5%27%20cy=%27455%27%20rx=%277.6%27%20ry=%273.6%27%20fill=%27%23ffca28%27%20transform=%27rotate%28315%20105%20455%29%27/%3E%3Ccircle%20cx=%27105%27%20cy=%27455%27%20r=%277.6%27%20fill=%27%23795548%27/%3E%3Crect%20x=%27103.5%27%20y=%27455%27%20width=%273%27%20height=%2746%27%20fill=%27%2333691e%27/%3E%3Cellipse%20cx=%27263.5%27%20cy=%27450%27%20rx=%277.6%27%20ry=%273.6%27%20fill=%27%23ffca28%27%20transform=%27rotate%280%20250%20450%29%27/%3E%3Cellipse%20cx=%27263.5%27%20cy=%27450%27%20rx=%277.6%27%20ry=%273.6%27%20fill=%27%23ffca28%27%20transform=%27rotate%2845%20250%20450%29%27/%3E%3Cellipse%20cx=%27263.5%27%20cy=%27450%27%20rx=%277.6%27%20ry=%273.6%27%20fill=%27%23ffca28%27%20transform=%27rotate%2890%20250%20450%29%27/%3E%3Cellipse%20cx=%27263.5%27%20cy=%27450%27%20rx=%277.6%27%20ry=%273.6%27%20fill=%27%23ffca28%27%20transform=%27rotate%28135%20250%20450%29%27/%3E%3Cellipse%20cx=%27263.5%27%20cy=%27450%27%20rx=%277.6%27%20ry=%273.6%27%20fill=%27%23ffca28%27%20transform=%27rotate%28180%20250%20450%29%27/%3E%3Cellipse%20cx=%27263.5%27%20cy=%27450%27%20rx=%277.6%27%20ry=%273.6%27%20fill=%27%23ffca28%27%20transform=%27rotate%28225%20250%20450%29%27/%3E%3Cellipse%20cx=%27263.5%27%20cy=%27450%27%20rx=%277.6%27%20ry=%273.6%27%20fill=%27%23ffca28%27%20transform=%27rotate%28270%20250%20450%29%27/%3E%3Cellipse%20cx=%27263.5%27%20cy=%27450%27%20rx=%277.6%27%20ry=%273.6%27%20fill=%27%23ffca28%27%20transform=%27rotate%28315%20250%20450%29%27/%3E%3Ccircle%20cx=%27250%27%20cy=%27450%27%20r=%277.6%27%20fill=%27%23795548%27/%3E%3Crect%20x=%27248.5%27%20y=%27450%27%20width=%273%27%20height=%2746%27%20fill=%27%2333691e%27/%3E%3Ccircle%20cx=%2760%27%20cy=%2780%27%20r=%2732%27%20fill=%27%23ffb300%27/%3E%3C/svg%3E' },
    { n: 'شکوفه های بهاری', d: 'طبیعت — تصویری', menuStyle: 'grid', look: { menuStyle: 'grid', menuBg: '#fdeef3', menuBg2: '#f8bbd0', menuText: '#880e4f', headerBg: '#d81b60', headerText: '#ffffff', pageBg: '#fdf3f6', contentBg: '#fffafb', textColor: '#3d1f2c', font: 'Nazanin', fontSize: 16, radius: 22, animation: 'drop' }, img: 'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%20360%20640%27%20preserveAspectRatio=%27xMidYMid%20slice%27%3E%3Cdefs%3E%3ClinearGradient%20id=%27g%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%23fce4ec%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%23f8bbd0%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27url%28%23g%29%27/%3E%3Cpath%20d=%27M0%20520%20Q100%20480%20200%20520%20T360%20515%20L360%20640%20L0%20640z%27%20fill=%27%23f8bbd0%27%20opacity=%27.6%27/%3E%3Cpath%20d=%27M170%20640%20L172%20380%27%20stroke=%27%238d6e63%27%20stroke-width=%2714%27%20fill=%27none%27/%3E%3Cpath%20d=%27M172%20400%20q-70%20-30%20-95%2010%20M172%20400%20q70%20-30%2095%2010%20M172%20440%20q-60%20-25%20-85%208%20M172%20440%20q60%20-25%2085%208%27%20stroke=%27%238d6e63%27%20stroke-width=%279%27%20fill=%27none%27/%3E%3Ccircle%20cx=%2780%27%20cy=%27358%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%2791%27%20cy=%27366%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%2787%27%20cy=%27379%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%2773%27%20cy=%27379%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%2769%27%20cy=%27366%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%2780%27%20cy=%27370%27%20r=%274%27%20fill=%27%23fce4ec%27/%3E%3Ccircle%20cx=%27265%27%20cy=%27353%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%27276%27%20cy=%27361%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%27272%27%20cy=%27374%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%27258%27%20cy=%27374%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%27254%27%20cy=%27361%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%27265%27%20cy=%27365%27%20r=%274%27%20fill=%27%23fce4ec%27/%3E%3Ccircle%20cx=%27110%27%20cy=%27433%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%27121%27%20cy=%27441%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%27117%27%20cy=%27454%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%27103%27%20cy=%27454%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%2799%27%20cy=%27441%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%27110%27%20cy=%27445%27%20r=%274%27%20fill=%27%23fce4ec%27/%3E%3Ccircle%20cx=%27240%27%20cy=%27438%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%27251%27%20cy=%27446%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%27247%27%20cy=%27459%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%27233%27%20cy=%27459%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%27229%27%20cy=%27446%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%27240%27%20cy=%27450%27%20r=%274%27%20fill=%27%23fce4ec%27/%3E%3Ccircle%20cx=%27150%27%20cy=%27318%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%27161%27%20cy=%27326%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%27157%27%20cy=%27339%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%27143%27%20cy=%27339%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%27139%27%20cy=%27326%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%27150%27%20cy=%27330%27%20r=%274%27%20fill=%27%23fce4ec%27/%3E%3Ccircle%20cx=%27210%27%20cy=%27323%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%27221%27%20cy=%27331%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%27217%27%20cy=%27344%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%27203%27%20cy=%27344%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%27199%27%20cy=%27331%27%20r=%279%27%20fill=%27%23f48fb1%27/%3E%3Ccircle%20cx=%27210%27%20cy=%27335%27%20r=%274%27%20fill=%27%23fce4ec%27/%3E%3Ccircle%20cx=%27130%27%20cy=%27330%27%20r=%272.5%27%20fill=%27%23f06292%27%20opacity=%27.55%27/%3E%3Ccircle%20cx=%27212%27%20cy=%27510%27%20r=%272.5%27%20fill=%27%23f06292%27%20opacity=%27.55%27/%3E%3Ccircle%20cx=%2756%27%20cy=%2788%27%20r=%272.5%27%20fill=%27%23f06292%27%20opacity=%27.55%27/%3E%3Ccircle%20cx=%27215%27%20cy=%27582%27%20r=%273.5%27%20fill=%27%23f06292%27%20opacity=%27.55%27/%3E%3Ccircle%20cx=%2740%27%20cy=%27247%27%20r=%274.5%27%20fill=%27%23f06292%27%20opacity=%27.55%27/%3E%3Ccircle%20cx=%27284%27%20cy=%27388%27%20r=%273.5%27%20fill=%27%23f06292%27%20opacity=%27.55%27/%3E%3Ccircle%20cx=%2798%27%20cy=%27128%27%20r=%273.5%27%20fill=%27%23f06292%27%20opacity=%27.55%27/%3E%3Ccircle%20cx=%27119%27%20cy=%2746%27%20r=%274.5%27%20fill=%27%23f06292%27%20opacity=%27.55%27/%3E%3Ccircle%20cx=%27143%27%20cy=%27298%27%20r=%272.5%27%20fill=%27%23f06292%27%20opacity=%27.55%27/%3E%3Ccircle%20cx=%2794%27%20cy=%27337%27%20r=%273.5%27%20fill=%27%23f06292%27%20opacity=%27.55%27/%3E%3Ccircle%20cx=%27331%27%20cy=%27401%27%20r=%272.5%27%20fill=%27%23f06292%27%20opacity=%27.55%27/%3E%3Ccircle%20cx=%27320%27%20cy=%27365%27%20r=%274.5%27%20fill=%27%23f06292%27%20opacity=%27.55%27/%3E%3Ccircle%20cx=%27208%27%20cy=%27538%27%20r=%272.5%27%20fill=%27%23f06292%27%20opacity=%27.55%27/%3E%3Ccircle%20cx=%27101%27%20cy=%27273%27%20r=%273.5%27%20fill=%27%23f06292%27%20opacity=%27.55%27/%3E%3C/svg%3E' },
    { n: 'دریاچه کوهستانی', d: 'طبیعت — تصویری', menuStyle: 'list', look: { menuStyle: 'list', menuBg: '#e1f5fe', menuBg2: '#b3e5fc', menuText: '#01579b', headerBg: '#0277bd', headerText: '#ffffff', pageBg: '#eef9fe', contentBg: '#fcfeff', textColor: '#153340', font: 'IRANSans', fontSize: 15, radius: 14, animation: 'slideRight' }, img: 'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%20360%20640%27%20preserveAspectRatio=%27xMidYMid%20slice%27%3E%3Cdefs%3E%3ClinearGradient%20id=%27g%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%23bbdefb%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%23e1f5fe%27/%3E%3C/linearGradient%3E%3ClinearGradient%20id=%27l%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%234fc3f7%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%23b3e5fc%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27url%28%23g%29%27/%3E%3Cpath%20d=%27M-20%20330%20L100%20150%20L220%20330z%27%20fill=%27%23546e7a%27/%3E%3Cpath%20d=%27M80%20150%20L100%20150%20L140%20210%20L118%20228z%27%20fill=%27%23eceff1%27/%3E%3Cpath%20d=%27M140%20335%20L260%20130%20L390%20335z%27%20fill=%27%23455a64%27/%3E%3Cpath%20d=%27M238%20130%20L260%20130%20L305%20198%20L280%20218z%27%20fill=%27%23fafafa%27/%3E%3Cpath%20d=%27M0%20330%20L360%20330%20L360%20640%20L0%20640z%27%20fill=%27url%28%23l%29%27/%3E%3Cpath%20d=%27M60%20380%20q40%20-8%2080%200%20M220%20430%20q45%20-9%2090%200%20M90%20500%20q50%20-10%20100%200%20M200%20560%20q40%20-8%2080%200%27%20stroke=%27%23ffffff%27%20stroke-width=%274%27%20fill=%27none%27%20opacity=%27.7%27/%3E%3Cpath%20d=%27M0%20340%20L360%20340%20L360%20640%20L0%20640z%27%20fill=%27none%27/%3E%3Cpath%20d=%27M120%2090%20q8%20-8%2016%200%20q8%20-8%2016%200z%27%20fill=%27%23546e7a%27/%3E%3Cpath%20d=%27M170%2075%20q7%20-7%2014%200%20q7%20-7%2014%200z%27%20fill=%27%23546e7a%27/%3E%3C/svg%3E' },
    { n: 'رودخانه و نیزار', d: 'طبیعت — تصویری', menuStyle: 'grid', look: { menuStyle: 'grid', menuBg: '#e8f5e9', menuBg2: '#a5d6c2', menuText: '#1b4d2e', headerBg: '#00838f', headerText: '#ffffff', pageBg: '#f0f9f5', contentBg: '#fcfffd', textColor: '#1a3328', font: 'Vazir', fontSize: 15, radius: 16, animation: 'fadeIn' }, img: 'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%20360%20640%27%20preserveAspectRatio=%27xMidYMid%20slice%27%3E%3Cdefs%3E%3ClinearGradient%20id=%27g%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%23d9f2e6%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%23a5d6c2%27/%3E%3C/linearGradient%3E%3ClinearGradient%20id=%27r%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%2381d4fa%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%2329b6f6%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27url%28%23g%29%27/%3E%3Ccircle%20cx=%2770%27%20cy=%2785%27%20r=%2730%27%20fill=%27%23fff59d%27/%3E%3Cpath%20d=%27M0%20360%20Q90%20330%20180%20365%20T360%20355%20L360%20640%20L0%20640z%27%20fill=%27url%28%23r%29%27%20opacity=%27.85%27/%3E%3Cpath%20d=%27M60%20380%20q60%20-14%20120%200%20q60%2014%20120%200%27%20stroke=%27%23e1f5fe%27%20stroke-width=%275%27%20fill=%27none%27%20opacity=%27.8%27/%3E%3Cpath%20d=%27M40%20385%20q70%20-16%20140%200%20q70%2016%20140%200%27%20stroke=%27%23e1f5fe%27%20stroke-width=%274%27%20fill=%27none%27%20opacity=%27.6%27/%3E%3Cpath%20d=%27M0%20355%20q4%20-60%2010%20-80%27%20stroke=%27%232e7d32%27%20stroke-width=%274%27%20fill=%27none%27%20opacity=%27.85%27/%3E%3Cpath%20d=%27M24%20355%20q4%20-98%2010%20-118%27%20stroke=%27%232e7d32%27%20stroke-width=%274%27%20fill=%27none%27%20opacity=%27.85%27/%3E%3Cpath%20d=%27M48%20355%20q4%20-86%2010%20-106%27%20stroke=%27%232e7d32%27%20stroke-width=%274%27%20fill=%27none%27%20opacity=%27.85%27/%3E%3Cpath%20d=%27M72%20355%20q4%20-74%2010%20-94%27%20stroke=%27%232e7d32%27%20stroke-width=%274%27%20fill=%27none%27%20opacity=%27.85%27/%3E%3Cpath%20d=%27M96%20355%20q4%20-62%2010%20-82%27%20stroke=%27%232e7d32%27%20stroke-width=%274%27%20fill=%27none%27%20opacity=%27.85%27/%3E%3Cpath%20d=%27M120%20355%20q4%20-100%2010%20-120%27%20stroke=%27%232e7d32%27%20stroke-width=%274%27%20fill=%27none%27%20opacity=%27.85%27/%3E%3Cpath%20d=%27M144%20355%20q4%20-88%2010%20-108%27%20stroke=%27%232e7d32%27%20stroke-width=%274%27%20fill=%27none%27%20opacity=%27.85%27/%3E%3Cpath%20d=%27M168%20355%20q4%20-76%2010%20-96%27%20stroke=%27%232e7d32%27%20stroke-width=%274%27%20fill=%27none%27%20opacity=%27.85%27/%3E%3Cpath%20d=%27M192%20355%20q4%20-64%2010%20-84%27%20stroke=%27%232e7d32%27%20stroke-width=%274%27%20fill=%27none%27%20opacity=%27.85%27/%3E%3Cpath%20d=%27M216%20355%20q4%20-102%2010%20-122%27%20stroke=%27%232e7d32%27%20stroke-width=%274%27%20fill=%27none%27%20opacity=%27.85%27/%3E%3Cpath%20d=%27M240%20355%20q4%20-90%2010%20-110%27%20stroke=%27%232e7d32%27%20stroke-width=%274%27%20fill=%27none%27%20opacity=%27.85%27/%3E%3Cpath%20d=%27M264%20355%20q4%20-78%2010%20-98%27%20stroke=%27%232e7d32%27%20stroke-width=%274%27%20fill=%27none%27%20opacity=%27.85%27/%3E%3Cpath%20d=%27M288%20355%20q4%20-66%2010%20-86%27%20stroke=%27%232e7d32%27%20stroke-width=%274%27%20fill=%27none%27%20opacity=%27.85%27/%3E%3Cpath%20d=%27M312%20355%20q4%20-104%2010%20-124%27%20stroke=%27%232e7d32%27%20stroke-width=%274%27%20fill=%27none%27%20opacity=%27.85%27/%3E%3Cpath%20d=%27M336%20355%20q4%20-92%2010%20-112%27%20stroke=%27%232e7d32%27%20stroke-width=%274%27%20fill=%27none%27%20opacity=%27.85%27/%3E%3Cg%20fill=%27%235d4037%27%3E%3Cpath%20d=%27M150%20470%20q30%20-14%2060%200%20l-8%2040%20q-22%208%20-44%200z%27/%3E%3Crect%20x=%27176%27%20y=%27430%27%20width=%276%27%20height=%2745%27/%3E%3C/g%3E%3C/svg%3E' },
    { n: 'کویر شب', d: 'طبیعت — تصویری', menuStyle: 'grid', look: { menuStyle: 'grid', menuBg: '#283593', menuBg2: '#1a237e', menuText: '#e8eaf6', headerBg: '#0d1350', headerText: '#ffe082', pageBg: '#1e2869', contentBg: '#2a3578', textColor: '#e8eaf6', font: 'Nazanin', fontSize: 16, radius: 12, animation: 'fadeIn' }, img: 'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%20360%20640%27%20preserveAspectRatio=%27xMidYMid%20slice%27%3E%3Cdefs%3E%3ClinearGradient%20id=%27g%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%231a237e%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%23303f9f%27/%3E%3C/linearGradient%3E%3ClinearGradient%20id=%27d%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%237986cb%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%233949ab%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27url%28%23g%29%27/%3E%3Ccircle%20cx=%27133%27%20cy=%27172%27%20r=%271.3%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27102%27%20cy=%2764%27%20r=%271.9%27%20fill=%27%23fff%27%20opacity=%270.8%27/%3E%3Ccircle%20cx=%27289%27%20cy=%27319%27%20r=%271.3%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27288%27%20cy=%27328%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%270.8%27/%3E%3Ccircle%20cx=%2718%27%20cy=%27260%27%20r=%271.3%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27263%27%20cy=%27204%27%20r=%271.3%27%20fill=%27%23fff%27%20opacity=%270.8%27/%3E%3Ccircle%20cx=%27168%27%20cy=%2766%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27137%27%20cy=%27279%27%20r=%272.4%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27119%27%20cy=%27104%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27106%27%20cy=%27292%27%20r=%272.4%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27279%27%20cy=%2745%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27112%27%20cy=%27174%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27299%27%20cy=%27242%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%2758%27%20cy=%27145%27%20r=%272.4%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27286%27%20cy=%2768%27%20r=%271.9%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%2732%27%20cy=%27212%27%20r=%271.3%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27297%27%20cy=%27247%27%20r=%272.4%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%2774%27%20cy=%27202%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%2730%27%20cy=%27259%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27187%27%20cy=%27227%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%270.8%27/%3E%3Ccircle%20cx=%27262%27%20cy=%27294%27%20r=%272.4%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27337%27%20cy=%27247%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27156%27%20cy=%27277%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27252%27%20cy=%27186%27%20r=%272.4%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%274%27%20cy=%2737%27%20r=%272.4%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%2717%27%20cy=%2710%27%20r=%271.3%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27345%27%20cy=%27244%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%270.8%27/%3E%3Ccircle%20cx=%27247%27%20cy=%2758%27%20r=%271.3%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27137%27%20cy=%27113%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%2788%27%20cy=%2782%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27123%27%20cy=%27262%27%20r=%272.4%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27311%27%20cy=%27219%27%20r=%272.4%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27141%27%20cy=%27312%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%270.8%27/%3E%3Ccircle%20cx=%27322%27%20cy=%27218%27%20r=%271.9%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27145%27%20cy=%27153%27%20r=%272.4%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%2713%27%20cy=%27309%27%20r=%272.4%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%2722%27%20cy=%2715%27%20r=%271.3%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%2750%27%20cy=%2761%27%20r=%271.3%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%2746%27%20cy=%27223%27%20r=%271.3%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27344%27%20cy=%27202%27%20r=%271.9%27%20fill=%27%23fff%27%20opacity=%270.8%27/%3E%3Ccircle%20cx=%27254%27%20cy=%27278%27%20r=%272.4%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27336%27%20cy=%27225%27%20r=%271.9%27%20fill=%27%23fff%27%20opacity=%270.8%27/%3E%3Ccircle%20cx=%2748%27%20cy=%27274%27%20r=%271.9%27%20fill=%27%23fff%27%20opacity=%270.8%27/%3E%3Ccircle%20cx=%27103%27%20cy=%27149%27%20r=%271.9%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27352%27%20cy=%27250%27%20r=%272.4%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27277%27%20cy=%27211%27%20r=%271.9%27%20fill=%27%23fff%27%20opacity=%270.8%27/%3E%3Ccircle%20cx=%27291%27%20cy=%27164%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%270.8%27/%3E%3Ccircle%20cx=%27349%27%20cy=%2758%27%20r=%271.3%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27188%27%20cy=%2731%27%20r=%271.3%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27323%27%20cy=%27293%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%2715%27%20cy=%27306%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%2769%27%20cy=%27144%27%20r=%271.3%27%20fill=%27%23fff%27%20opacity=%271%27/%3E%3Ccircle%20cx=%27179%27%20cy=%2736%27%20r=%272.4%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27157%27%20cy=%2746%27%20r=%271.9%27%20fill=%27%23fff%27%20opacity=%270.8%27/%3E%3Ccircle%20cx=%27335%27%20cy=%27323%27%20r=%270.8%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27280%27%20cy=%27120%27%20r=%2730%27%20fill=%27%23fffde7%27/%3E%3Ccircle%20cx=%27268%27%20cy=%27112%27%20r=%276%27%20fill=%27%23e8eaf6%27/%3E%3Ccircle%20cx=%27290%27%20cy=%27128%27%20r=%274%27%20fill=%27%23e8eaf6%27/%3E%3Cpath%20d=%27M0%20430%20Q120%20380%20240%20430%20T360%20420%20L360%20640%20L0%20640z%27%20fill=%27url%28%23d%29%27/%3E%3Cpath%20d=%27M0%20500%20Q150%20440%20300%20505%20T360%20495%20L360%20640%20L0%20640z%27%20fill=%27%23283593%27/%3E%3Cpath%20d=%27M0%20580%20Q120%20530%20260%20585%20T360%20575%20L360%20640%20L0%20640z%27%20fill=%27%231a237e%27/%3E%3Cpath%20d=%27M90%20200%20q9%20-9%2018%200%20q9%20-9%2018%200z%27%20fill=%27%23c5cae9%27/%3E%3Cpath%20d=%27M140%20185%20q8%20-8%2016%200%20q8%20-8%2016%200z%27%20fill=%27%23c5cae9%27/%3E%3C/svg%3E' },
    { n: 'شفق قطبی', d: 'طبیعت — تصویری', menuStyle: 'list', look: { menuStyle: 'list', menuBg: '#1c323a', menuBg2: '#0f2027', menuText: '#b2ebf2', headerBg: '#00695c', headerText: '#a7ffeb', pageBg: '#16262c', contentBg: '#1d323a', textColor: '#e0f7fa', font: 'IRANSans', fontSize: 15, radius: 14, animation: 'blur' }, img: 'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%20360%20640%27%20preserveAspectRatio=%27xMidYMid%20slice%27%3E%3Cdefs%3E%3ClinearGradient%20id=%27g%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%230f2027%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%23203a43%27/%3E%3C/linearGradient%3E%3ClinearGradient%20id=%27a1%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%2300e5ff%27%20stop-opacity=%27.0%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%2300e5ff%27%20stop-opacity=%27.55%27/%3E%3C/linearGradient%3E%3ClinearGradient%20id=%27a2%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%2376ff03%27%20stop-opacity=%27.0%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%2376ff03%27%20stop-opacity=%27.45%27/%3E%3C/linearGradient%3E%3ClinearGradient%20id=%27a3%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%23d500f9%27%20stop-opacity=%27.0%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%23d500f9%27%20stop-opacity=%27.4%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27url%28%23g%29%27/%3E%3Cpath%20d=%27M30%20640%20q40%20-350%2060%20-520%20q70%20190%2040%20520z%27%20fill=%27url%28%23a1%29%27/%3E%3Cpath%20d=%27M130%20640%20q60%20-300%20100%20-480%20q50%20200%2020%20480z%27%20fill=%27url%28%23a2%29%27/%3E%3Cpath%20d=%27M230%20640%20q30%20-320%2055%20-460%20q60%20180%2030%20460z%27%20fill=%27url%28%23a3%29%27/%3E%3Ccircle%20cx=%27120%27%20cy=%27195%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27102%27%20cy=%2728%27%20r=%270.9%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27130%27%20cy=%27265%27%20r=%270.9%27%20fill=%27%23fff%27%20opacity=%270.85%27/%3E%3Ccircle%20cx=%27332%27%20cy=%2721%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%270.85%27/%3E%3Ccircle%20cx=%27236%27%20cy=%27205%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27210%27%20cy=%2751%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%2714%27%20cy=%27142%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%270.85%27/%3E%3Ccircle%20cx=%27246%27%20cy=%27200%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27343%27%20cy=%27138%27%20r=%270.9%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27201%27%20cy=%27199%27%20r=%270.9%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27177%27%20cy=%27126%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27258%27%20cy=%27270%27%20r=%270.9%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27314%27%20cy=%2738%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27254%27%20cy=%27105%27%20r=%270.9%27%20fill=%27%23fff%27%20opacity=%270.85%27/%3E%3Ccircle%20cx=%27303%27%20cy=%27233%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%270.85%27/%3E%3Ccircle%20cx=%27222%27%20cy=%2775%27%20r=%270.9%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27276%27%20cy=%27166%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%270.85%27/%3E%3Ccircle%20cx=%27333%27%20cy=%27259%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27162%27%20cy=%2782%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%270.85%27/%3E%3Ccircle%20cx=%27265%27%20cy=%2742%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27180%27%20cy=%27130%27%20r=%270.9%27%20fill=%27%23fff%27%20opacity=%270.85%27/%3E%3Ccircle%20cx=%27179%27%20cy=%27118%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27220%27%20cy=%27136%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%270.85%27/%3E%3Ccircle%20cx=%27217%27%20cy=%2795%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%270.85%27/%3E%3Ccircle%20cx=%2763%27%20cy=%2791%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27107%27%20cy=%2788%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%2710%27%20cy=%27200%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27295%27%20cy=%27229%27%20r=%270.9%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27213%27%20cy=%27294%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%270.85%27/%3E%3Ccircle%20cx=%27217%27%20cy=%2747%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27151%27%20cy=%2754%27%20r=%270.9%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27343%27%20cy=%2760%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%270.85%27/%3E%3Ccircle%20cx=%2782%27%20cy=%27264%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%27313%27%20cy=%2738%27%20r=%270.9%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Ccircle%20cx=%2775%27%20cy=%27180%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%270.5%27/%3E%3Cpath%20d=%27M0%20600%20Q100%20560%20200%20600%20T360%20595%20L360%20640%20L0%20640z%27%20fill=%27%230f2027%27/%3E%3C/svg%3E' },
    { n: 'برف و کاج', d: 'طبیعت — تصویری', menuStyle: 'grid', look: { menuStyle: 'grid', menuBg: '#e8f4fd', menuBg2: '#bbdefb', menuText: '#1c3d5a', headerBg: '#3e6d9c', headerText: '#ffffff', pageBg: '#f2f9ff', contentBg: '#fdfeff', textColor: '#22333f', font: 'Tahoma', fontSize: 15, radius: 16, animation: 'zoomIn' }, img: 'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%20360%20640%27%20preserveAspectRatio=%27xMidYMid%20slice%27%3E%3Cdefs%3E%3ClinearGradient%20id=%27g%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%23e3f2fd%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%2390caf9%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27url%28%23g%29%27/%3E%3Cpath%20d=%27M-20%20340%20L90%20210%20L200%20340z%27%20fill=%27%23cfd8dc%27/%3E%3Cpath%20d=%27M120%20345%20L250%20190%20L380%20345z%27%20fill=%27%23b0bec5%27/%3E%3Cpath%20d=%27M-20%20345%20L360%20345%20L360%20640%20L0%20640z%27%20fill=%27%23eceff1%27/%3E%3Cpath%20d=%27M0%20470%20Q120%20440%20240%20475%20T360%20465%20L360%20640%20L0%20640z%27%20fill=%27%23fafafa%27/%3E%3Cpath%20d=%27M35%20430%20l34.2%2043.199999999999996%20h-68.4z%20M35%20458.8%20l41.4%2049.50000000000001%20h-82.8z%27%20fill=%27%232e5d50%27/%3E%3Crect%20x=%2733%27%20y=%27503.8%27%20width=%274%27%20height=%2718.0%27%20fill=%27%235d4037%27/%3E%3Cpath%20d=%27M8.0%20430%20h54.0%20l-27.0%20-16.2z%27%20fill=%27%23eceff1%27/%3E%3Cpath%20d=%27M95%20435%20l41.8%2052.8%20h-83.6z%20M95%20470.2%20l50.6%2060.50000000000001%20h-101.2z%27%20fill=%27%232e5d50%27/%3E%3Crect%20x=%2793%27%20y=%27525.2%27%20width=%274%27%20height=%2722.0%27%20fill=%27%235d4037%27/%3E%3Cpath%20d=%27M62.0%20435%20h66.0%20l-33.0%20-19.8z%27%20fill=%27%23eceff1%27/%3E%3Cpath%20d=%27M170%20440%20l32.3%2040.8%20h-64.6z%20M170%20467.2%20l39.1%2046.75000000000001%20h-78.2z%27%20fill=%27%232e5d50%27/%3E%3Crect%20x=%27168%27%20y=%27509.7%27%20width=%274%27%20height=%2717.0%27%20fill=%27%235d4037%27/%3E%3Cpath%20d=%27M144.5%20440%20h51.0%20l-25.5%20-15.299999999999999z%27%20fill=%27%23eceff1%27/%3E%3Cpath%20d=%27M250%20435%20l43.7%2055.199999999999996%20h-87.4z%20M250%20471.8%20l52.900000000000006%2063.25000000000001%20h-105.80000000000001z%27%20fill=%27%232e5d50%27/%3E%3Crect%20x=%27248%27%20y=%27529.3%27%20width=%274%27%20height=%2723.0%27%20fill=%27%235d4037%27/%3E%3Cpath%20d=%27M215.5%20435%20h69.0%20l-34.5%20-20.7z%27%20fill=%27%23eceff1%27/%3E%3Cpath%20d=%27M325%20435%20l36.1%2045.6%20h-72.2z%20M325%20465.4%20l43.7%2052.25000000000001%20h-87.4z%27%20fill=%27%232e5d50%27/%3E%3Crect%20x=%27323%27%20y=%27512.9%27%20width=%274%27%20height=%2719.0%27%20fill=%27%235d4037%27/%3E%3Cpath%20d=%27M296.5%20435%20h57.0%20l-28.5%20-17.099999999999998z%27%20fill=%27%23eceff1%27/%3E%3Ccircle%20cx=%27245%27%20cy=%27392%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%2778%27%20cy=%27200%27%20r=%272.6%27%20fill=%27%23fff%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%2711%27%20cy=%27356%27%20r=%272.6%27%20fill=%27%23fff%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27245%27%20cy=%27629%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27179%27%20cy=%27577%27%20r=%272.6%27%20fill=%27%23fff%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%2728%27%20cy=%27398%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27239%27%20cy=%27442%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%2794%27%20cy=%27253%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%2764%27%20cy=%27145%27%20r=%272.6%27%20fill=%27%23fff%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27310%27%20cy=%2774%27%20r=%272.6%27%20fill=%27%23fff%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27204%27%20cy=%27114%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27112%27%20cy=%27239%27%20r=%272.6%27%20fill=%27%23fff%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27223%27%20cy=%2799%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27115%27%20cy=%27416%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27182%27%20cy=%2754%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%2710%27%20cy=%27431%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27201%27%20cy=%27513%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%2720%27%20cy=%27252%27%20r=%272%27%20fill=%27%23fff%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%2765%27%20cy=%27621%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%2770%27%20cy=%27602%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27111%27%20cy=%27348%27%20r=%271.4%27%20fill=%27%23fff%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%2750%27%20cy=%27146%27%20r=%272.6%27%20fill=%27%23fff%27%20opacity=%27.9%27/%3E%3C/svg%3E' },
    { n: 'نیلوفر آبی', d: 'طبیعت — تصویری', menuStyle: 'grid', look: { menuStyle: 'grid', menuBg: '#e0f7fa', menuBg2: '#80deea', menuText: '#006064', headerBg: '#00acc1', headerText: '#ffffff', pageBg: '#eefafc', contentBg: '#fcfeff', textColor: '#123a3f', font: 'Nazanin', fontSize: 16, radius: 20, animation: 'drop' }, img: 'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%20360%20640%27%20preserveAspectRatio=%27xMidYMid%20slice%27%3E%3Cdefs%3E%3ClinearGradient%20id=%27g%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%23e0f7fa%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%2380deea%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27url%28%23g%29%27/%3E%3Cpath%20d=%27M0%20300%20Q90%20270%20180%20305%20T360%20295%20L360%20640%20L0%20640z%27%20fill=%27%234dd0e1%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M0%20380%20Q120%20350%20240%20385%20T360%20375%20L360%20640%20L0%20640z%27%20fill=%27%2326c6da%27%20opacity=%27.6%27/%3E%3Cellipse%20cx=%2750%27%20cy=%27480%27%20rx=%2742%27%20ry=%2717.64%27%20fill=%27%2366bb6a%27/%3E%3Cellipse%20cx=%2750%27%20cy=%27480%27%20rx=%276.72%27%20ry=%273.78%27%20fill=%27%23e0f7fa%27/%3E%3Cpath%20d=%27M50%20480%20l-33.6%20-17.64%27%20stroke=%27%232e7d32%27%20stroke-width=%272%27/%3E%3Cellipse%20cx=%27150%27%20cy=%27560%27%20rx=%2750%27%20ry=%2721.0%27%20fill=%27%2366bb6a%27/%3E%3Cellipse%20cx=%27150%27%20cy=%27560%27%20rx=%278.0%27%20ry=%274.5%27%20fill=%27%23e0f7fa%27/%3E%3Cpath%20d=%27M150%20560%20l-40.0%20-21.0%27%20stroke=%27%232e7d32%27%20stroke-width=%272%27/%3E%3Cellipse%20cx=%27270%27%20cy=%27500%27%20rx=%2746%27%20ry=%2719.32%27%20fill=%27%2366bb6a%27/%3E%3Cellipse%20cx=%27270%27%20cy=%27500%27%20rx=%277.36%27%20ry=%274.14%27%20fill=%27%23e0f7fa%27/%3E%3Cpath%20d=%27M270%20500%20l-36.800000000000004%20-19.32%27%20stroke=%27%232e7d32%27%20stroke-width=%272%27/%3E%3Cellipse%20cx=%27320%27%20cy=%27600%27%20rx=%2736%27%20ry=%2715.12%27%20fill=%27%2366bb6a%27/%3E%3Cellipse%20cx=%27320%27%20cy=%27600%27%20rx=%275.76%27%20ry=%273.2399999999999998%27%20fill=%27%23e0f7fa%27/%3E%3Cpath%20d=%27M320%20600%20l-28.8%20-15.12%27%20stroke=%27%232e7d32%27%20stroke-width=%272%27/%3E%3Cellipse%20cx=%2790%27%20cy=%27620%27%20rx=%2740%27%20ry=%2716.8%27%20fill=%27%2366bb6a%27/%3E%3Cellipse%20cx=%2790%27%20cy=%27620%27%20rx=%276.4%27%20ry=%273.5999999999999996%27%20fill=%27%23e0f7fa%27/%3E%3Cpath%20d=%27M90%20620%20l-32.0%20-16.8%27%20stroke=%27%232e7d32%27%20stroke-width=%272%27/%3E%3Cg%20transform=%27translate%28120%20440%29%27%3E%3Cpath%20d=%27M0%200%20q14%20-22%2030%20-6%20q-8%2018%20-30%206z%27%20fill=%27%23f06292%27/%3E%3Cpath%20d=%27M0%200%20q-4%20-26%2012%20-34%20q10%2012%20-12%2034z%27%20fill=%27%23ec407a%27/%3E%3Ccircle%20cx=%274%27%20cy=%27-14%27%20r=%275%27%20fill=%27%23fff59d%27/%3E%3C/g%3E%3Cg%20transform=%27translate%28230%20580%29%27%3E%3Cpath%20d=%27M0%200%20q14%20-22%2030%20-6%20q-8%2018%20-30%206z%27%20fill=%27%23f06292%27/%3E%3Cpath%20d=%27M0%200%20q-4%20-26%2012%20-34%20q10%2012%20-12%2034z%27%20fill=%27%23ec407a%27/%3E%3Ccircle%20cx=%274%27%20cy=%27-14%27%20r=%275%27%20fill=%27%23fff59d%27/%3E%3C/g%3E%3Cg%20transform=%27translate%28310%20430%29%27%3E%3Cpath%20d=%27M0%200%20q14%20-22%2030%20-6%20q-8%2018%20-30%206z%27%20fill=%27%23f06292%27/%3E%3Cpath%20d=%27M0%200%20q-4%20-26%2012%20-34%20q10%2012%20-12%2034z%27%20fill=%27%23ec407a%27/%3E%3Ccircle%20cx=%274%27%20cy=%27-14%27%20r=%275%27%20fill=%27%23fff59d%27/%3E%3C/g%3E%3C/svg%3E' },
    { n: 'برگ های گرمسیری', d: 'طبیعت — تصویری', menuStyle: 'grid', look: { menuStyle: 'grid', menuBg: '#e8f5e9', menuBg2: '#c8e6c9', menuText: '#1b5e20', headerBg: '#2e7d32', headerText: '#f1f8e9', pageBg: '#f3faf3', contentBg: '#fcfffc', textColor: '#1c2e1c', font: 'Vazir', fontSize: 15, radius: 18, animation: 'fadeIn' }, img: 'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%20360%20640%27%20preserveAspectRatio=%27xMidYMid%20slice%27%3E%3Cdefs%3E%3ClinearGradient%20id=%27g%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%23e8f5e9%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%23c8e6c9%27/%3E%3C/linearGradient%3E%3ClinearGradient%20id=%27b%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%232e7d32%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%231b5e20%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27url%28%23g%29%27/%3E%3Cg%20transform=%27translate%2840%2090%29%20rotate%28-25%29%27%3E%3Cpath%20d=%27M0%20-70%20C52.5%20-35.0%2042.0%2038.5%200%2070%20C-42.0%2038.5%20-52.5%20-35.0%200%20-70z%27%20fill=%27url%28%23b%29%27%20opacity=%27.85%27/%3E%3Cpath%20d=%27M0%20-70%20L0%2070%27%20stroke=%27%23a5d6a7%27%20stroke-width=%272.5%27/%3E%3Cpath%20d=%27M0%20-28.0%20L21.0%20-10.5%20M0%200%20L-22.400000000000002%2015.4%20M0%2028.0%20L19.6%2042.0%27%20stroke=%27%23a5d6a7%27%20stroke-width=%271.6%27/%3E%3C/g%3E%3Cg%20transform=%27translate%28300%20140%29%20rotate%2820%29%27%3E%3Cpath%20d=%27M0%20-80%20C60.0%20-40.0%2048.0%2044.0%200%2080%20C-48.0%2044.0%20-60.0%20-40.0%200%20-80z%27%20fill=%27url%28%23b%29%27%20opacity=%27.85%27/%3E%3Cpath%20d=%27M0%20-80%20L0%2080%27%20stroke=%27%23a5d6a7%27%20stroke-width=%272.5%27/%3E%3Cpath%20d=%27M0%20-32.0%20L24.0%20-12.0%20M0%200%20L-25.6%2017.6%20M0%2032.0%20L22.400000000000002%2048.0%27%20stroke=%27%23a5d6a7%27%20stroke-width=%271.6%27/%3E%3C/g%3E%3Cg%20transform=%27translate%2870%20420%29%20rotate%2815%29%27%3E%3Cpath%20d=%27M0%20-85%20C63.75%20-42.5%2051.0%2046.75000000000001%200%2085%20C-51.0%2046.75000000000001%20-63.75%20-42.5%200%20-85z%27%20fill=%27url%28%23b%29%27%20opacity=%27.85%27/%3E%3Cpath%20d=%27M0%20-85%20L0%2085%27%20stroke=%27%23a5d6a7%27%20stroke-width=%272.5%27/%3E%3Cpath%20d=%27M0%20-34.0%20L25.5%20-12.75%20M0%200%20L-27.2%2018.7%20M0%2034.0%20L23.8%2051.0%27%20stroke=%27%23a5d6a7%27%20stroke-width=%271.6%27/%3E%3C/g%3E%3Cg%20transform=%27translate%28300%20480%29%20rotate%28-18%29%27%3E%3Cpath%20d=%27M0%20-75%20C56.25%20-37.5%2045.0%2041.25%200%2075%20C-45.0%2041.25%20-56.25%20-37.5%200%20-75z%27%20fill=%27url%28%23b%29%27%20opacity=%27.85%27/%3E%3Cpath%20d=%27M0%20-75%20L0%2075%27%20stroke=%27%23a5d6a7%27%20stroke-width=%272.5%27/%3E%3Cpath%20d=%27M0%20-30.0%20L22.5%20-11.25%20M0%200%20L-24.0%2016.5%20M0%2030.0%20L21.000000000000004%2045.0%27%20stroke=%27%23a5d6a7%27%20stroke-width=%271.6%27/%3E%3C/g%3E%3Cg%20transform=%27translate%28180%20320%29%20rotate%2840%29%27%3E%3Cpath%20d=%27M0%20-95%20C71.25%20-47.5%2057.0%2052.25000000000001%200%2095%20C-57.0%2052.25000000000001%20-71.25%20-47.5%200%20-95z%27%20fill=%27url%28%23b%29%27%20opacity=%27.85%27/%3E%3Cpath%20d=%27M0%20-95%20L0%2095%27%20stroke=%27%23a5d6a7%27%20stroke-width=%272.5%27/%3E%3Cpath%20d=%27M0%20-38.0%20L28.5%20-14.25%20M0%200%20L-30.400000000000002%2020.9%20M0%2038.0%20L26.6%2057.0%27%20stroke=%27%23a5d6a7%27%20stroke-width=%271.6%27/%3E%3C/g%3E%3Cg%20transform=%27translate%2830%20610%29%20rotate%2875%29%27%3E%3Cpath%20d=%27M0%20-70%20C52.5%20-35.0%2042.0%2038.5%200%2070%20C-42.0%2038.5%20-52.5%20-35.0%200%20-70z%27%20fill=%27url%28%23b%29%27%20opacity=%27.85%27/%3E%3Cpath%20d=%27M0%20-70%20L0%2070%27%20stroke=%27%23a5d6a7%27%20stroke-width=%272.5%27/%3E%3Cpath%20d=%27M0%20-28.0%20L21.0%20-10.5%20M0%200%20L-22.400000000000002%2015.4%20M0%2028.0%20L19.6%2042.0%27%20stroke=%27%23a5d6a7%27%20stroke-width=%271.6%27/%3E%3C/g%3E%3Cg%20transform=%27translate%28330%20620%29%20rotate%28-70%29%27%3E%3Cpath%20d=%27M0%20-78%20C58.5%20-39.0%2046.8%2042.900000000000006%200%2078%20C-46.8%2042.900000000000006%20-58.5%20-39.0%200%20-78z%27%20fill=%27url%28%23b%29%27%20opacity=%27.85%27/%3E%3Cpath%20d=%27M0%20-78%20L0%2078%27%20stroke=%27%23a5d6a7%27%20stroke-width=%272.5%27/%3E%3Cpath%20d=%27M0%20-31.200000000000003%20L23.4%20-11.7%20M0%200%20L-24.96%2017.16%20M0%2031.200000000000003%20L21.840000000000003%2046.8%27%20stroke=%27%23a5d6a7%27%20stroke-width=%271.6%27/%3E%3C/g%3E%3C/svg%3E' },
    { n: 'باران و رنگین کمان', d: 'طبیعت — تصویری', menuStyle: 'grid', look: { menuStyle: 'grid', menuBg: '#f1f8e9', menuBg2: '#c5e1a5', menuText: '#33691e', headerBg: '#7cb342', headerText: '#ffffff', pageBg: '#f7faf2', contentBox: '#ffffff', pageBg2: '', contentBg: '#fdfffb', textColor: '#2b3620', font: 'Vazir', fontSize: 15, radius: 18, animation: 'slideRight' }, img: 'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%20360%20640%27%20preserveAspectRatio=%27xMidYMid%20slice%27%3E%3Cdefs%3E%3ClinearGradient%20id=%27g%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%23eceff1%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%23b0bec5%27/%3E%3C/linearGradient%3E%3ClinearGradient%20id=%27rb%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%23ffffff00%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%23ffffff00%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27url%28%23g%29%27/%3E%3Cpath%20d=%27M60%20470%20A120%20120%200%200%201%20300%20470%20A104%20104%200%200%200%2060%20470z%27%20fill=%27%23ef5350%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M60%20470%20A104%20104%200%200%201%20268%20470%20A88%2088%200%200%200%2060%20470z%27%20fill=%27%23ffca28%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M60%20470%20A88%2088%200%200%201%20236%20470%20A72%2072%200%200%200%2060%20470z%27%20fill=%27%2366bb6a%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M60%20470%20A72%2072%200%200%201%20204%20470%20A56%2056%200%200%200%2060%20470z%27%20fill=%27%2342a5f5%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M60%20470%20A56%2056%200%200%201%20172%20470%20A40%2040%200%200%200%2060%20470z%27%20fill=%27%237e57c2%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M0%20470%20L360%20470%20L360%20640%20L0%20640z%27%20fill=%27%2381c784%27/%3E%3Cpath%20d=%27M0%20510%20Q120%20480%20240%20515%20T360%20505%20L360%20640%20L0%20640z%27%20fill=%27%2366bb6a%27/%3E%3Ccircle%20cx=%2770%27%20cy=%27560%27%20r=%279%27%20fill=%27%23ec407a%27/%3E%3Crect%20x=%2768.5%27%20y=%27560%27%20width=%273%27%20height=%2726%27%20fill=%27%232e7d32%27/%3E%3Ccircle%20cx=%27200%27%20cy=%27585%27%20r=%279%27%20fill=%27%2326c6da%27/%3E%3Crect%20x=%27198.5%27%20y=%27585%27%20width=%273%27%20height=%2726%27%20fill=%27%232e7d32%27/%3E%3Ccircle%20cx=%27300%27%20cy=%27560%27%20r=%279%27%20fill=%27%23ff7043%27/%3E%3Crect%20x=%27298.5%27%20y=%27560%27%20width=%273%27%20height=%2726%27%20fill=%27%232e7d32%27/%3E%3Cpath%20d=%27M242%20137%20l6%2016%27%20stroke=%27%2390a4ae%27%20stroke-width=%272%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M336%20270%20l6%2016%27%20stroke=%27%2390a4ae%27%20stroke-width=%272%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M341%20179%20l6%2016%27%20stroke=%27%2390a4ae%27%20stroke-width=%272%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M73%20195%20l6%2016%27%20stroke=%27%2390a4ae%27%20stroke-width=%272%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M5%20191%20l6%2016%27%20stroke=%27%2390a4ae%27%20stroke-width=%272%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M247%20140%20l6%2016%27%20stroke=%27%2390a4ae%27%20stroke-width=%272%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M329%20235%20l6%2016%27%20stroke=%27%2390a4ae%27%20stroke-width=%272%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M353%20307%20l6%2016%27%20stroke=%27%2390a4ae%27%20stroke-width=%272%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M116%20285%20l6%2016%27%20stroke=%27%2390a4ae%27%20stroke-width=%272%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M0%20338%20l6%2016%27%20stroke=%27%2390a4ae%27%20stroke-width=%272%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M319%2074%20l6%2016%27%20stroke=%27%2390a4ae%27%20stroke-width=%272%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M225%20188%20l6%2016%27%20stroke=%27%2390a4ae%27%20stroke-width=%272%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M83%20173%20l6%2016%27%20stroke=%27%2390a4ae%27%20stroke-width=%272%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M107%2030%20l6%2016%27%20stroke=%27%2390a4ae%27%20stroke-width=%272%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M295%20102%20l6%2016%27%20stroke=%27%2390a4ae%27%20stroke-width=%272%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M38%20262%20l6%2016%27%20stroke=%27%2390a4ae%27%20stroke-width=%272%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M351%20172%20l6%2016%27%20stroke=%27%2390a4ae%27%20stroke-width=%272%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M348%20207%20l6%2016%27%20stroke=%27%2390a4ae%27%20stroke-width=%272%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M44%209%20l6%2016%27%20stroke=%27%2390a4ae%27%20stroke-width=%272%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M31%20338%20l6%2016%27%20stroke=%27%2390a4ae%27%20stroke-width=%272%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M260%20114%20l6%2016%27%20stroke=%27%2390a4ae%27%20stroke-width=%272%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M46%20216%20l6%2016%27%20stroke=%27%2390a4ae%27%20stroke-width=%272%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M227%2057%20l6%2016%27%20stroke=%27%2390a4ae%27%20stroke-width=%272%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M338%20216%20l6%2016%27%20stroke=%27%2390a4ae%27%20stroke-width=%272%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M69%20276%20l6%2016%27%20stroke=%27%2390a4ae%27%20stroke-width=%272%27%20opacity=%27.55%27/%3E%3Cpath%20d=%27M160%20318%20l6%2016%27%20stroke=%27%2390a4ae%27%20stroke-width=%272%27%20opacity=%27.55%27/%3E%3C/svg%3E' },
    { n: 'شبنم و برگ', d: 'طبیعت — تصویری', menuStyle: 'list', look: { menuStyle: 'list', menuBg: '#f1f8e9', menuBg2: '#dcedc8', menuText: '#33691e', headerBg: '#558b2f', headerText: '#f9fbe9', pageBg: '#f6faf0', contentBg: '#fdfffa', textColor: '#28321c', font: 'Vazir', fontSize: 15, radius: 14, animation: 'slideUp' }, img: 'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%20360%20640%27%20preserveAspectRatio=%27xMidYMid%20slice%27%3E%3Cdefs%3E%3ClinearGradient%20id=%27g%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%23f1f8e9%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%23dcedc8%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27url%28%23g%29%27/%3E%3Cg%20transform=%27translate%2850%20130%29%20rotate%28-20%29%27%3E%3Cpath%20d=%27M0%20-95%20C76.0%20-42.75%2058.9%2057.0%200%2095%20C-58.9%2057.0%20-76.0%20-42.75%200%20-95z%27%20fill=%27%2381c784%27%20opacity=%27.9%27/%3E%3Cpath%20d=%27M0%20-95%20L0%2095%27%20stroke=%27%232e7d32%27%20stroke-width=%272%27%20opacity=%27.6%27/%3E%3C/g%3E%3Cg%20transform=%27translate%28310%20180%29%20rotate%2825%29%27%3E%3Cpath%20d=%27M0%20-100%20C80.0%20-45.0%2062.0%2060.0%200%20100%20C-62.0%2060.0%20-80.0%20-45.0%200%20-100z%27%20fill=%27%2366bb6a%27%20opacity=%27.9%27/%3E%3Cpath%20d=%27M0%20-100%20L0%20100%27%20stroke=%27%232e7d32%27%20stroke-width=%272%27%20opacity=%27.6%27/%3E%3C/g%3E%3Cg%20transform=%27translate%2860%20470%29%20rotate%2818%29%27%3E%3Cpath%20d=%27M0%20-105%20C84.0%20-47.25%2065.1%2063.0%200%20105%20C-65.1%2063.0%20-84.0%20-47.25%200%20-105z%27%20fill=%27%234caf50%27%20opacity=%27.9%27/%3E%3Cpath%20d=%27M0%20-105%20L0%20105%27%20stroke=%27%232e7d32%27%20stroke-width=%272%27%20opacity=%27.6%27/%3E%3C/g%3E%3Cg%20transform=%27translate%28310%20500%29%20rotate%28-22%29%27%3E%3Cpath%20d=%27M0%20-95%20C76.0%20-42.75%2058.9%2057.0%200%2095%20C-58.9%2057.0%20-76.0%20-42.75%200%20-95z%27%20fill=%27%2381c784%27%20opacity=%27.9%27/%3E%3Cpath%20d=%27M0%20-95%20L0%2095%27%20stroke=%27%232e7d32%27%20stroke-width=%272%27%20opacity=%27.6%27/%3E%3C/g%3E%3Cg%20transform=%27translate%28180%20330%29%20rotate%2842%29%27%3E%3Cpath%20d=%27M0%20-120%20C96.0%20-54.0%2074.4%2072.0%200%20120%20C-74.4%2072.0%20-96.0%20-54.0%200%20-120z%27%20fill=%27%2343a047%27%20opacity=%27.9%27/%3E%3Cpath%20d=%27M0%20-120%20L0%20120%27%20stroke=%27%232e7d32%27%20stroke-width=%272%27%20opacity=%27.6%27/%3E%3C/g%3E%3Ccircle%20cx=%27162%27%20cy=%27327%27%20r=%274.5%27%20fill=%27%23e1f5fe%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27160.65%27%20cy=%27325.65%27%20r=%271.575%27%20fill=%27%23ffffff%27/%3E%3Ccircle%20cx=%27125%27%20cy=%27266%27%20r=%274.5%27%20fill=%27%23e1f5fe%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27123.65%27%20cy=%27264.65%27%20r=%271.575%27%20fill=%27%23ffffff%27/%3E%3Ccircle%20cx=%27105%27%20cy=%27260%27%20r=%274.5%27%20fill=%27%23e1f5fe%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27103.65%27%20cy=%27258.65%27%20r=%271.575%27%20fill=%27%23ffffff%27/%3E%3Ccircle%20cx=%27125%27%20cy=%27163%27%20r=%272.5%27%20fill=%27%23e1f5fe%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27124.25%27%20cy=%27162.25%27%20r=%270.875%27%20fill=%27%23ffffff%27/%3E%3Ccircle%20cx=%27302%27%20cy=%27249%27%20r=%274.5%27%20fill=%27%23e1f5fe%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27300.65%27%20cy=%27247.65%27%20r=%271.575%27%20fill=%27%23ffffff%27/%3E%3Ccircle%20cx=%27180%27%20cy=%2760%27%20r=%273.5%27%20fill=%27%23e1f5fe%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27178.95%27%20cy=%2758.95%27%20r=%271.2249999999999999%27%20fill=%27%23ffffff%27/%3E%3Ccircle%20cx=%2794%27%20cy=%2744%27%20r=%273.5%27%20fill=%27%23e1f5fe%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%2792.95%27%20cy=%2742.95%27%20r=%271.2249999999999999%27%20fill=%27%23ffffff%27/%3E%3Ccircle%20cx=%27105%27%20cy=%27116%27%20r=%273.5%27%20fill=%27%23e1f5fe%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27103.95%27%20cy=%27114.95%27%20r=%271.2249999999999999%27%20fill=%27%23ffffff%27/%3E%3Ccircle%20cx=%27260%27%20cy=%27477%27%20r=%272.5%27%20fill=%27%23e1f5fe%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27259.25%27%20cy=%27476.25%27%20r=%270.875%27%20fill=%27%23ffffff%27/%3E%3Ccircle%20cx=%27161%27%20cy=%27394%27%20r=%272.5%27%20fill=%27%23e1f5fe%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27160.25%27%20cy=%27393.25%27%20r=%270.875%27%20fill=%27%23ffffff%27/%3E%3Ccircle%20cx=%27279%27%20cy=%27592%27%20r=%274.5%27%20fill=%27%23e1f5fe%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27277.65%27%20cy=%27590.65%27%20r=%271.575%27%20fill=%27%23ffffff%27/%3E%3Ccircle%20cx=%27249%27%20cy=%27402%27%20r=%273.5%27%20fill=%27%23e1f5fe%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27247.95%27%20cy=%27400.95%27%20r=%271.2249999999999999%27%20fill=%27%23ffffff%27/%3E%3Ccircle%20cx=%27190%27%20cy=%27150%27%20r=%273.5%27%20fill=%27%23e1f5fe%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27188.95%27%20cy=%27148.95%27%20r=%271.2249999999999999%27%20fill=%27%23ffffff%27/%3E%3Ccircle%20cx=%27164%27%20cy=%27489%27%20r=%274.5%27%20fill=%27%23e1f5fe%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27162.65%27%20cy=%27487.65%27%20r=%271.575%27%20fill=%27%23ffffff%27/%3E%3Ccircle%20cx=%2799%27%20cy=%27480%27%20r=%274.5%27%20fill=%27%23e1f5fe%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%2797.65%27%20cy=%27478.65%27%20r=%271.575%27%20fill=%27%23ffffff%27/%3E%3Ccircle%20cx=%27257%27%20cy=%27578%27%20r=%272.5%27%20fill=%27%23e1f5fe%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27256.25%27%20cy=%27577.25%27%20r=%270.875%27%20fill=%27%23ffffff%27/%3E%3Ccircle%20cx=%27180%27%20cy=%27237%27%20r=%272.5%27%20fill=%27%23e1f5fe%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27179.25%27%20cy=%27236.25%27%20r=%270.875%27%20fill=%27%23ffffff%27/%3E%3Ccircle%20cx=%27297%27%20cy=%27394%27%20r=%273.5%27%20fill=%27%23e1f5fe%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27295.95%27%20cy=%27392.95%27%20r=%271.2249999999999999%27%20fill=%27%23ffffff%27/%3E%3Ccircle%20cx=%27220%27%20cy=%27500%27%20r=%273.5%27%20fill=%27%23e1f5fe%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27218.95%27%20cy=%27498.95%27%20r=%271.2249999999999999%27%20fill=%27%23ffffff%27/%3E%3Ccircle%20cx=%27173%27%20cy=%27435%27%20r=%272.5%27%20fill=%27%23e1f5fe%27%20opacity=%27.9%27/%3E%3Ccircle%20cx=%27172.25%27%20cy=%27434.25%27%20r=%270.875%27%20fill=%27%23ffffff%27/%3E%3C/svg%3E' },
    { n: 'دنیای زیر آب', d: 'طبیعت — تصویری', menuStyle: 'grid', look: { menuStyle: 'grid', menuBg: '#e1f5fe', menuBg2: '#81d4fa', menuText: '#01579b', headerBg: '#0288d1', headerText: '#ffffff', pageBg: '#eef9fe', contentBg: '#f9fcff', textColor: '#123545', font: 'Tahoma', fontSize: 15, radius: 18, animation: 'blur' }, img: 'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%20360%20640%27%20preserveAspectRatio=%27xMidYMid%20slice%27%3E%3Cdefs%3E%3ClinearGradient%20id=%27g%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%234fc3f7%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%230277bd%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27url%28%23g%29%27/%3E%3Cpath%20d=%27M0%20640%20q6%20-70%2014%20-96%20q8%2070%2014%2096%27%20stroke=%27%2301579b%27%20stroke-width=%276%27%20fill=%27none%27%20opacity=%27.6%27/%3E%3Cpath%20d=%27M45%20640%20q6%20-115%2014%20-141%20q8%20115%2014%20141%27%20stroke=%27%2301579b%27%20stroke-width=%276%27%20fill=%27none%27%20opacity=%27.6%27/%3E%3Cpath%20d=%27M90%20640%20q6%20-100%2014%20-126%20q8%20100%2014%20126%27%20stroke=%27%2301579b%27%20stroke-width=%276%27%20fill=%27none%27%20opacity=%27.6%27/%3E%3Cpath%20d=%27M135%20640%20q6%20-85%2014%20-111%20q8%2085%2014%20111%27%20stroke=%27%2301579b%27%20stroke-width=%276%27%20fill=%27none%27%20opacity=%27.6%27/%3E%3Cpath%20d=%27M180%20640%20q6%20-70%2014%20-96%20q8%2070%2014%2096%27%20stroke=%27%2301579b%27%20stroke-width=%276%27%20fill=%27none%27%20opacity=%27.6%27/%3E%3Cpath%20d=%27M225%20640%20q6%20-115%2014%20-141%20q8%20115%2014%20141%27%20stroke=%27%2301579b%27%20stroke-width=%276%27%20fill=%27none%27%20opacity=%27.6%27/%3E%3Cpath%20d=%27M270%20640%20q6%20-100%2014%20-126%20q8%20100%2014%20126%27%20stroke=%27%2301579b%27%20stroke-width=%276%27%20fill=%27none%27%20opacity=%27.6%27/%3E%3Cpath%20d=%27M315%20640%20q6%20-85%2014%20-111%20q8%2085%2014%20111%27%20stroke=%27%2301579b%27%20stroke-width=%276%27%20fill=%27none%27%20opacity=%27.6%27/%3E%3Cg%3E%3Cellipse%20cx=%2760%27%20cy=%27170%27%20rx=%2720%27%20ry=%2712%27%20fill=%27%23ff7043%27/%3E%3Cpath%20d=%27M40%20170%20l-14%20-9%20v18z%27%20fill=%27%23f4511e%27/%3E%3Ccircle%20cx=%2768%27%20cy=%27166%27%20r=%273%27%20fill=%27%23fff%27/%3E%3Ccircle%20cx=%2769%27%20cy=%27166%27%20r=%271.5%27%20fill=%27%23263238%27/%3E%3C/g%3E%3Cg%3E%3Cellipse%20cx=%27290%27%20cy=%27230%27%20rx=%2720%27%20ry=%2712%27%20fill=%27%23ff7043%27/%3E%3Cpath%20d=%27M270%20230%20l-14%20-9%20v18z%27%20fill=%27%23f4511e%27/%3E%3Ccircle%20cx=%27298%27%20cy=%27226%27%20r=%273%27%20fill=%27%23fff%27/%3E%3Ccircle%20cx=%27299%27%20cy=%27226%27%20r=%271.5%27%20fill=%27%23263238%27/%3E%3C/g%3E%3Cg%3E%3Cellipse%20cx=%27150%27%20cy=%27420%27%20rx=%2720%27%20ry=%2712%27%20fill=%27%23ff7043%27/%3E%3Cpath%20d=%27M130%20420%20l-14%20-9%20v18z%27%20fill=%27%23f4511e%27/%3E%3Ccircle%20cx=%27158%27%20cy=%27416%27%20r=%273%27%20fill=%27%23fff%27/%3E%3Ccircle%20cx=%27159%27%20cy=%27416%27%20r=%271.5%27%20fill=%27%23263238%27/%3E%3C/g%3E%3Cg%3E%3Cellipse%20cx=%27310%27%20cy=%27500%27%20rx=%2720%27%20ry=%2712%27%20fill=%27%23ff7043%27/%3E%3Cpath%20d=%27M290%20500%20l-14%20-9%20v18z%27%20fill=%27%23f4511e%27/%3E%3Ccircle%20cx=%27318%27%20cy=%27496%27%20r=%273%27%20fill=%27%23fff%27/%3E%3Ccircle%20cx=%27319%27%20cy=%27496%27%20r=%271.5%27%20fill=%27%23263238%27/%3E%3C/g%3E%3Cg%3E%3Cellipse%20cx=%2750%27%20cy=%27520%27%20rx=%2720%27%20ry=%2712%27%20fill=%27%23ff7043%27/%3E%3Cpath%20d=%27M30%20520%20l-14%20-9%20v18z%27%20fill=%27%23f4511e%27/%3E%3Ccircle%20cx=%2758%27%20cy=%27516%27%20r=%273%27%20fill=%27%23fff%27/%3E%3Ccircle%20cx=%2759%27%20cy=%27516%27%20r=%271.5%27%20fill=%27%23263238%27/%3E%3C/g%3E%3Ccircle%20cx=%2764%27%20cy=%27559%27%20r=%272%27%20fill=%27%23e1f5fe%27%20opacity=%27.6%27/%3E%3Ccircle%20cx=%27148%27%20cy=%27281%27%20r=%273%27%20fill=%27%23e1f5fe%27%20opacity=%27.6%27/%3E%3Ccircle%20cx=%2747%27%20cy=%27480%27%20r=%273%27%20fill=%27%23e1f5fe%27%20opacity=%27.6%27/%3E%3Ccircle%20cx=%27248%27%20cy=%27426%27%20r=%273%27%20fill=%27%23e1f5fe%27%20opacity=%27.6%27/%3E%3Ccircle%20cx=%2770%27%20cy=%27289%27%20r=%272%27%20fill=%27%23e1f5fe%27%20opacity=%27.6%27/%3E%3Ccircle%20cx=%27171%27%20cy=%27386%27%20r=%273%27%20fill=%27%23e1f5fe%27%20opacity=%27.6%27/%3E%3Ccircle%20cx=%27194%27%20cy=%27548%27%20r=%272%27%20fill=%27%23e1f5fe%27%20opacity=%27.6%27/%3E%3Ccircle%20cx=%2792%27%20cy=%27584%27%20r=%274%27%20fill=%27%23e1f5fe%27%20opacity=%27.6%27/%3E%3Ccircle%20cx=%27349%27%20cy=%27301%27%20r=%272%27%20fill=%27%23e1f5fe%27%20opacity=%27.6%27/%3E%3Ccircle%20cx=%2715%27%20cy=%2791%27%20r=%272%27%20fill=%27%23e1f5fe%27%20opacity=%27.6%27/%3E%3Ccircle%20cx=%27314%27%20cy=%27365%27%20r=%272%27%20fill=%27%23e1f5fe%27%20opacity=%27.6%27/%3E%3Ccircle%20cx=%2752%27%20cy=%27300%27%20r=%272%27%20fill=%27%23e1f5fe%27%20opacity=%27.6%27/%3E%3Ccircle%20cx=%27205%27%20cy=%27433%27%20r=%274%27%20fill=%27%23e1f5fe%27%20opacity=%27.6%27/%3E%3Ccircle%20cx=%27234%27%20cy=%27116%27%20r=%274%27%20fill=%27%23e1f5fe%27%20opacity=%27.6%27/%3E%3Ccircle%20cx=%2767%27%20cy=%27392%27%20r=%272%27%20fill=%27%23e1f5fe%27%20opacity=%27.6%27/%3E%3Ccircle%20cx=%2758%27%20cy=%27518%27%20r=%274%27%20fill=%27%23e1f5fe%27%20opacity=%27.6%27/%3E%3Cpath%20d=%27M0%20640%20L360%20640%20L360%20600%20Q180%20570%200%20600z%27%20fill=%27%2301579b%27%20opacity=%27.7%27/%3E%3C/svg%3E' },
    { n: 'غروب و پرندگان', d: 'طبیعت — تصویری', menuStyle: 'list', look: { menuStyle: 'list', menuBg: '#fff3e0', menuBg2: '#ffcc80', menuText: '#7a3c10', headerBg: '#e65100', headerText: '#fffde7', pageBg: '#fdf6ec', contentBg: '#fffdf8', textColor: '#3c2a15', font: 'Nazanin', fontSize: 16, radius: 14, animation: 'zoomIn' }, img: 'data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20viewBox=%270%200%20360%20640%27%20preserveAspectRatio=%27xMidYMid%20slice%27%3E%3Cdefs%3E%3ClinearGradient%20id=%27g%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%23ffcc80%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%23ef6c00%27/%3E%3C/linearGradient%3E%3ClinearGradient%20id=%27s%27%20x1=%270%27%20y1=%270%27%20x2=%270%27%20y2=%271%27%3E%3Cstop%20offset=%270%27%20stop-color=%27%23fff59d%27/%3E%3Cstop%20offset=%271%27%20stop-color=%27%23ffb300%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width=%27360%27%20height=%27640%27%20fill=%27url%28%23g%29%27/%3E%3Ccircle%20cx=%27180%27%20cy=%27300%27%20r=%2752%27%20fill=%27url%28%23s%29%27/%3E%3Cpath%20d=%27M0%20640%20L0%20430%20Q60%20400%20120%20435%20T240%20430%20T360%20425%20L360%20640z%27%20fill=%27%23bf360c%27%20opacity=%27.75%27/%3E%3Cpath%20d=%27M0%20640%20L0%20520%20Q90%20480%20180%20515%20T360%20510%20L360%20640z%27%20fill=%27%238d2f0b%27%20opacity=%27.8%27/%3E%3Cpath%20d=%27M0%20590%20Q120%20555%20240%20590%20T360%20585%20L360%20640%20L0%20640z%27%20fill=%27%235c1e07%27/%3E%3Cpath%20d=%27M90%20190%20q9%20-9%2018%200%20q9%20-9%2018%200z%27%20fill=%27%234e2a0a%27/%3E%3Cpath%20d=%27M130%20165%20q8%20-8%2016%200%20q8%20-8%2016%200z%27%20fill=%27%234e2a0a%27/%3E%3Cpath%20d=%27M175%20185%20q7%20-7%2014%200%20q7%20-7%2014%200z%27%20fill=%27%234e2a0a%27/%3E%3Cpath%20d=%27M235%20155%20q9%20-9%2018%200%20q9%20-9%2018%200z%27%20fill=%27%234e2a0a%27/%3E%3Cpath%20d=%27M265%20190%20q7%20-7%2014%200%20q7%20-7%2014%200z%27%20fill=%27%234e2a0a%27/%3E%3Cpath%20d=%27M60%20230%20q6%20-6%2012%200%20q6%20-6%2012%200z%27%20fill=%27%234e2a0a%27/%3E%3C/svg%3E' }
  ];

  /* پوسته های تصویری خود برنامه (از تصاویر قالب ها) */
  var BUILTIN_FONTS = ['Tahoma', 'IRANSans', 'Vazir', 'Vazirmatn', 'Sahel', 'Shabnam', 'Parastoo', 'Samim', 'Estedad', 'Nazanin', 'Mitra', 'Arial'];
  var APP_SKINS = [
    { n: 'جنگل مه آلود', t: 4 }, { n: 'حرم شب', t: 6 }, { n: 'ستاره های شب', t: 10 }, { n: 'کویر شب', t: 18 },
    { n: 'شفق قطبی', t: 19 }, { n: 'برف و کاج', t: 20 }, { n: 'دنیای زیر آب', t: 25 }, { n: 'غروب و پرندگان', t: 26 },
    { n: 'رز سرخ', t: 0 }, { n: 'کوهستان سرسبز', t: 3 }, { n: 'ساحل و نخل', t: 5 }, { n: 'آبشار مه آلود', t: 12 },
    { n: 'شالیزار سبز', t: 13 }, { n: 'شکوفه های بهاری', t: 15 }, { n: 'دریاچه کوهستانی', t: 16 }, { n: 'نیلوفر آبی', t: 21 },
    { n: 'باران و رنگین کمان', t: 23 }, { n: 'شبنم و برگ', t: 24 }
  ];
  function applySkin() {
    var v = pref('skin', ''), sk = v === '' ? null : APP_SKINS[+v];
    document.body.classList.toggle('skinned', !!sk);
    if (!sk) { document.body.style.backgroundImage = ''; document.body.style.backgroundSize = ''; document.body.style.backgroundAttachment = ''; document.body.style.backgroundPosition = ''; return; }
    var img = (TEMPLATES[sk.t] && TEMPLATES[sk.t].img) || '';
    if (!img) return;
    document.body.style.backgroundImage = 'url(\'' + img + '\')';
    document.body.style.backgroundSize = 'cover';
    document.body.style.backgroundAttachment = 'fixed';
    document.body.style.backgroundPosition = 'center';
  }

  var TABS = [
    { k: 'book',     t: 'کتاب',    i: 'book',   r: function () { return tab1(); }, w: function () { w1(); } },
    { k: 'look',     t: 'ظاهر',    i: 'brush',  r: function () { return tab3(); }, w: function () { w3(); } },
    { k: 'content',  t: 'محتوا',   i: 'pen',    r: function () { return tab2(); }, w: function () { w2(); } },
    { k: 'features', t: 'امکانات', i: 'star',   r: function () { return tab7(); }, w: function () { w7(); } },
    { k: 'export',   t: 'خروجی',   i: 'upload', r: function () { return tab8(); }, w: function () { w8(); } },
    { k: 'settings', t: 'تنظیمات', i: 'gear',   r: function () { return tab6(); }, w: function () { w6(); } },
    { k: 'about',    t: 'درباره',  i: 'info',   r: function () { return tab9(); }, w: function () { w9(); }, h: 1 }
  ];

  function tabIndex(k) {
    if (typeof k === 'number') return Math.max(0, Math.min(TABS.length - 1, k));
    for (var i = 0; i < TABS.length; i++) if (TABS[i].k === k) return i;
    return 0;
  }
  function svgIcon(k) { return '<svg viewBox="0 0 24 24">' + ICON[k] + '</svg>'; }
  function drawNav() {
    var n = document.getElementById('nav'); n.innerHTML = '';
    TABS.forEach(function (x, i) {
      if (x.h) return;                               /* تب های پنهان (درباره) در نوار نیستند */
      var b = el('<button class="' + (i === curTab ? 'on' : '') + '">' + svgIcon(x.i) + x.t + '</button>');
      b.onclick = function () { go(i); }; n.appendChild(b);
    });
    var on = n.querySelector('.on');
    if (on && on.scrollIntoView) { try { on.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (e) { } }
  }
  /* پیش نمایش صدای کلیک: تنها یک پخش کننده، با دکمه ی دو حالته ی پخش/توقف */
  var clickSnd = null;
  function stopClickSnd() {
    if (clickSnd) {
      try { clickSnd.pause(); } catch (e) { }
      try { clickSnd.currentTime = 0; } catch (e) { }
      clickSnd = null;
    }
    var b = document.getElementById('sndbtn');
    if (b) b.textContent = '▶ پخش';
  }
  function go(key) {
    stopClickSnd();
    var i = tabIndex(key);
    curTab = i; drawNav();
    var c = document.getElementById('page');
    c.innerHTML = TABS[i].r();
    TABS[i].w();
    document.getElementById('ttl').textContent = P.name;
    var sb = document.getElementById('subttl'); if (sb) sb.textContent = TABS[i].t + ' • ' + P.title;
    c.scrollTop = 0;
    document.querySelectorAll('.mask').forEach(function (m) { m.remove(); });
  }

  /* ===== ۱ کتاب ===== */
  function stats() {
    var w = 0, med = 0, bytes = 0;
    P.chapters.forEach(function (c) {
      var t = String(c.html || '').replace(/<[^>]+>/g, ' ');
      w += (t.match(/[^\s]+/g) || []).length;
      med += (String(c.html || '').match(/src="data:/g) || []).length;
      bytes += (c.html || '').length;
    });
    (P.library || []).forEach(function (f) { bytes += f.data.length; med++; });
    return { ch: P.chapters.length, w: w, med: med, kb: Math.round(bytes * 0.75 / 1024) };
  }
  function tab1() {
    var S = stats(), M = P.misc;
    return '<div class="hero"><div class="hero-glow"></div><b>' + esc(P.title) + '</b><small>' + esc(P.author) + ' • نسخه ' + esc(P.version) + '</small>' +
      '<div class="stats">' +
      '<div><b>' + S.ch + '</b><small>سرفصل</small></div>' +
      '<div><b>' + S.w.toLocaleString('fa') + '</b><small>کلمه</small></div>' +
      '<div><b>' + S.med + '</b><small>رسانه</small></div>' +
      '<div><b>' + S.kb + '</b><small>کیلوبایت</small></div></div>' +
      '<div class="hero-qa">' +
      '<button class="qa" onclick="app.go(\'content\')">' + ic('pen', 16) + '<span>نوشتن</span></button>' +
      '<button class="qa" onclick="app.fabPreview()">' + ic('phone', 16) + '<span>پیش نمایش</span></button>' +
      '<button class="qa" onclick="app.go(\'export\')">' + ic('upload', 16) + '<span>ساخت کتاب</span></button>' +
      '</div></div>' +

      dashCards() +

      '<div class="card"><h3>مشخصات کتاب</h3>' +
      fld('نام پروژه', '<input id="f_name" value="' + esc(P.name) + '">') +
      fld('عنوان کتاب', '<input id="f_title" value="' + esc(P.title) + '">') +
      fld('تهیه کننده', '<input id="f_author" value="' + esc(P.author) + '">') +
      fld('محتوا / توضیح', '<textarea id="f_desc" rows="2">' + esc(P.desc) + '</textarea>') +
      fld('نسخه کتاب', '<input id="f_ver" value="' + esc(P.version) + '">', 'نمونه: 3.0.1') +
      '</div>' +
      '<div class="card"><h3>منوی صفحه ی اصلی</h3>' +
      chk('نمایش منوی صفحه ی اصلی', 'id="f_showmenu"', P.showMenu) +
      '<div class="seg"><button data-ms="grid" class="' + (P.menuStyle === 'grid' ? 'on' : '') + '">جدولی</button>' +
      '<button data-ms="list" class="' + (P.menuStyle === 'list' ? 'on' : '') + '">لیستی</button></div></div>' +
      '<div class="card"><h3>آیکون و صدا</h3><div class="rowx">' +
      '<div id="iconbox" class="thumb" style="background-image:url(' + (P.icon || '') + ')"></div>' +
      '<div><button class="btn" onclick="app.pickIcon()">انتخاب عکس آیکون</button>' +
      '<button class="btn danger" onclick="app.rmIcon()">حذف عکس</button>' +
      '</div></div>' +
      '<div class="rowx"><button class="btn" id="sndbtn" onclick="app.playClick()">▶ پخش</button>' +
      '<button class="btn" onclick="app.pickClick()">صدای کلیک</button>' +
      '<button class="btn danger" onclick="app.rmClick()">حذف صدا</button></div></div>' +
      '<div class="card"><h3>راه های ارتباطی</h3>' +
      fld('وب سایت', '<input id="f_site" dir="ltr" value="' + esc(P.site) + '">') +
      fld('ایمیل', '<input id="f_email" dir="ltr" value="' + esc(P.email) + '">') +
      fld('شماره تماس', '<input id="f_phone" dir="ltr" value="' + esc(P.phone) + '">') + '</div>' +
      '<div class="card"><h3>مشخصات کتاب خروجی</h3>' +
      fld('نام بسته (package)', '<input dir="ltr" data-misc="pkg" value="' + esc(M.pkg) + '">', 'مثال: com.example.mybook — فقط حروف انگلیسی، عدد و نقطه') +
      fld('نام نمایشی برنامه', '<input data-misc="appName" value="' + esc(M.appName) + '">') +
      fld('نسخه ی کتاب خروجی (versionCode)', '<input type="number" min="1" step="1" dir="ltr" data-misc="bookVer" value="' + esc(M.bookVer || 1) + '">', 'برای آپدیت کتاب‌های APK قبلی، هر بار خروجی گرفتن این عدد را یک واحد بیشتر کنید (مثلاً ۱، ۲، ۳...).') +
      fld('پکیج ثابت کتاب خروجی', '<input dir="ltr" readonly value="ir.learnniko.bk' + esc(bookPkgOf(P)) + '">', 'این شناسه یک بار برای همین پروژه ساخته شده و ثابت می‌ماند تا خواننده‌های قبلی کتاب، نسخه ی تازه را به‌عنوان آپدیت بگیرند. از «نسخه ی تازه از این پروژه» که بسازید، پکیج تازه‌ای می‌گیرد.') +
      fld('حداقل نسخه اندروید', '<select data-misc="minSdk">' + ['19', '21', '23', '26', '29'].map(function (v) {
        return '<option' + (M.minSdk === v ? ' selected' : '') + '>' + v + '</option>';
      }).join('') + '</select>') +
      fld('جهت صفحه', '<select data-misc="orientation">' + [['auto', 'خودکار'], ['portrait', 'عمودی'], ['landscape', 'افقی']].map(function (o) {
        return '<option value="' + o[0] + '"' + (M.orientation === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select>') +
      '<p class="hint" style="margin-bottom:8px">این متن در بخش «درباره ی کتاب» به خواننده نشان داده می شود:</p>' +
      '<textarea id="prodtxt" rows="3" placeholder="معرفی کوتاه محصولات یا آثار دیگر شما">' + esc(P.products || '') + '</textarea></div>';
  }
  function w1() {
    var m = { f_name: 'name', f_title: 'title', f_author: 'author', f_desc: 'desc', f_ver: 'version', f_site: 'site', f_email: 'email', f_phone: 'phone' };
    Object.keys(m).forEach(function (id) { var n = document.getElementById(id); n.oninput = function () { P[m[id]] = n.value; save(); }; });
    document.getElementById('f_showmenu').onchange = function () { P.showMenu = this.checked; save(); };
    document.querySelectorAll('[data-ms]').forEach(function (b) {
      b.onclick = function () { P.menuStyle = b.dataset.ms; save(); go('book'); };
    });
    document.querySelectorAll('[data-misc]').forEach(function (n) { n.oninput = n.onchange = function () { P.misc[n.dataset.misc] = n.value; save(); }; });
    var pt = document.getElementById('prodtxt');
    if (pt) pt.oninput = function () { P.products = this.value; save(); };
  }

  /* ===== داشبورد: هشدارها، آخرین فعالیت ها و وضعیت پروژه ===== */
  function dashCards() {
    var h = '';
    var prj = all(), prjOK = {};
    Object.keys(prj).forEach(function (n) { if (prj[n] && Array.isArray(prj[n].chapters)) prjOK[n] = prj[n]; });
    var prjCount = Object.keys(prjOK).length;
    var lastBak = +storeGet('bm.lastbak', '0') || 0;

    /* وضعیت پروژه */
    h += '<div class="card"><h3>وضعیت پروژه</h3><div class="dash">' +
      '<div class="drow">' + ic('clock', 17) + '<span>ایجاد</span><b>' + jStr(P.created || Date.now()) + '</b></div>' +
      '<div class="drow">' + ic('save', 17) + '<span>آخرین تغییر</span><b>' + jStrFull(P.updated || Date.now()) + '</b></div>' +
      '<div class="drow">' + ic('book', 17) + '<span>پروژه های ذخیره شده</span><b>' + faNum(prjCount) + '</b></div>' +
      (lastBak ? '<div class="drow">' + ic('backup', 17) + '<span>آخرین پشتیبان</span><b>' + jStr(lastBak) + '</b></div>' : '') +
      '</div><div style="padding:0 12px 12px"><button class="btn sm" onclick="app.openProjectDlg()">' + ic('folder', 15) + ' پروژه های ذخیره شده در برنامه</button></div></div>';

    return h;
  }

  /* ===== ۲ محتوا ===== */
  function tab2() {
    return '<div class="card pad0"><div class="hd chhd">' +
      '<button class="btn sm" onclick="app.addChapter()">+ سرفصل</button>' +
      '<span class="hdt">' + ic('list', 16) + 'سرفصل کتاب <small class="pill" id="chpill">' + P.chapters.length + '</small></span>' +
      '<button class="btn sm" onclick="app.addChapter(true)">+ زیرفصل</button></div>' +
      '<div class="chfilter">' + ic('magnify', 16) + '<input id="chq" placeholder="فیلتر سرفصل ها ...">' +
      '<button class="btn sm" id="chqclr" style="display:none">✕</button></div>' +
      '<ul id="chlist" class="chlist"></ul>' +
      '<div class="hd2">' +
      '<button class="btn sm" id="ub_u" onclick="app.undo()" title="واگرد آخرین عمل" disabled>↶ واگرد</button>' +
      '<button class="btn sm" id="ub_r" onclick="app.redo()" title="انجام دوباره ی آخرین عمل" disabled>↷ ازنو</button>' +
      '<button class="btn sm" onclick="app.findReplace()" title="جستجو و جایگزینی">جستجو</button>' +
      '<button class="btn sm" onclick="app.fixScript()" title="اصلاح نگارش فارسی">اصلاح نگارش</button>' +
      '<button class="btn sm" onclick="app.renChapter()">تغییر نام</button>' +
      '<button class="btn sm" onclick="app.moveChapter(-1)">▲</button>' +
      '<button class="btn sm" onclick="app.moveChapter(1)">▼</button>' +
      '<button class="btn sm" onclick="app.lockChapter()">🔒 رمز</button>' +
      '<button class="btn sm danger" onclick="app.delChapter()">حذف</button></div></div>' +
      '<div class="card pad0" id="edcard"><div class="etb">' +
      '<div class="etb-r">' +
      '<button class="tb b" onclick="app.cmd(\'bold\')" title="درشت (Bold)" aria-label="درشت (Bold)"><b>B</b></button>' +
      '<button class="tb i" onclick="app.cmd(\'italic\')" title="کج (Italic)" aria-label="کج (Italic)"><i>I</i></button>' +
      '<button class="tb u" onclick="app.cmd(\'underline\')" title="زیرخط (Underline)" aria-label="زیرخط (Underline)"><u>U</u></button>' +
      '<button class="tb" onclick="app.cmd(\'fontSize\',5)" title="قلم بزرگ" aria-label="قلم بزرگ">A<sup>+</sup></button>' +
      '<button class="tb" onclick="app.cmd(\'fontSize\',2)" title="قلم کوچک" aria-label="قلم کوچک">A<sub>-</sub></button>' +
      '<button class="tb" onclick="app.cmd(\'justifyRight\')" title="راست چین" aria-label="راست چین">' + ic('alignR', 18) + '</button>' +
      '<button class="tb" onclick="app.cmd(\'justifyCenter\')" title="وسط چین" aria-label="وسط چین">' + ic('alignC', 18) + '</button>' +
      '<button class="tb" onclick="app.cmd(\'justifyLeft\')" title="چپ چین" aria-label="چپ چین">' + ic('alignL', 18) + '</button>' +
      '<button class="tb" onclick="app.cmd(\'insertUnorderedList\')" title="فهرست نقطه ای" aria-label="فهرست نقطه ای">' + ic('list', 18) + '</button>' +
      '<label class="tb clr" title="رنگ متن" aria-label="رنگ متن">' + ic('brush', 18) + '<input type="color" id="e_color" value="#22303c"></label>' +
      '</div><div class="etb-r">' +
      '<button class="tb c1" onclick="app.insImage()" title="درج تصویر" aria-label="درج تصویر">' + ic('image', 19) + '</button>' +
      '<button class="tb c2" onclick="app.insVideo()" title="درج فیلم" aria-label="درج فیلم">' + ic('video', 19) + '</button>' +
      '<button class="tb c3" onclick="app.insAudio()" title="درج موزیک" aria-label="درج موزیک">' + ic('music', 19) + '</button>' +
      '<button class="tb c4" onclick="app.insPdf()" title="درج PDF" aria-label="درج PDF">' + ic('pdf', 19) + '</button>' +
      '<button class="tb c5" onclick="app.insFile()" title="درج فایل" aria-label="درج فایل">' + ic('file', 19) + '</button>' +
      '<button class="tb c6" onclick="app.insLink()" title="درج پیوند" aria-label="درج پیوند">' + ic('link', 19) + '</button>' +
      '<button class="tb c7" onclick="app.insBook()" title="کتاب الکترونیکی" aria-label="کتاب الکترونیکی">' + ic('ebook', 19) + '</button>' +
      '<button class="tb c8" onclick="app.clearFmt()" title="پاک کردن قالب" aria-label="پاک کردن قالب">' + ic('eraser', 19) + '</button>' +
      '<button class="tb c9" onclick="app.clearChapter()" title="پاک کردن کل محتوای این سرفصل" aria-label="پاک کردن کل محتوای این سرفصل">' + ic('trash', 19) + '</button>' +
      '<button class="tb c10" onclick="app.toolGuide()" title="راهنمای اشکال و ابزارها" aria-label="راهنمای اشکال و ابزارها">' + ic('help', 19) + '</button>' +
      '</div><div class="etb-r">' +
      '<button class="tb c11" onclick="app.insTable()" title="درج جدول" aria-label="درج جدول">' + ic('grid', 18) + '</button>' +
      '<button class="tb c12" onclick="app.insFootnote()" title="درج پاورقی" aria-label="درج پاورقی">⁙</button>' +
      '<button class="tb c13" onclick="app.eduSheet()" title="بلوک های آموزشی و آزمون" aria-label="بلوک های آموزشی و آزمون">' + ic('star', 18) + '</button>' +
      '<button class="tb c14" onclick="app.qrSheet()" title="درج کد QR" aria-label="درج کد QR">' + ic('qr', 18) + '</button>' +
      '</div><div class="etb-r">' +
      '<button class="tb c15" onclick="app.focusMode()" title="حالت تمرکز (نوشتن بدون حواس پرتی)" aria-label="حالت تمرکز (نوشتن بدون حواس پرتی)">🎯</button>' +
      '<button class="tb c16" onclick="app.spellSheet()" title="بررسی املا و نگارش فارسی" aria-label="بررسی املا و نگارش فارسی">ا✓</button>' +
      '<button class="tb c17" onclick="app.importSheet()" title="واردات متن از Word یا Markdown" aria-label="واردات متن از Word یا Markdown">' + ic('upload', 18) + '</button>' +
      '</div></div>' +
      '<div class="tbhint" id="tbhint">نام هر شکل: انگشت خود را روی آن نگه دارید یا لمس کنید</div>' +
      '<div id="rich" contenteditable="true"></div>' +
      '<div class="estat"><span id="wc"></span><span id="asv">ذخیره ی خودکار فعال است</span></div></div>';
  }
  function w2() {
    blkBarHide();
    drawChapters();
    var chp = document.getElementById('chpill'); if (chp) chp.textContent = P.chapters.length;
    var fq = document.getElementById('chq');
    if (fq && !fq._bound) {
      fq._bound = true;
      var ft = null;
      fq.oninput = function () {
        var cl = document.getElementById('chqclr');
        if (cl) cl.style.display = fq.value ? 'inline-flex' : 'none';
        if (ft) clearTimeout(ft);
        ft = setTimeout(drawChapters, 180);
      };
      var cl = document.getElementById('chqclr');
      if (cl) cl.onclick = function () { fq.value = ''; cl.style.display = 'none'; drawChapters(); };
    }
    var r = document.getElementById('rich'), c = chap(selChapter);
    var encLocked = !!(c && c.enc);
    r.contentEditable = encLocked ? 'false' : 'true';
    r.innerHTML = encLocked ? '<p class="hint">🔒 این سرفصل با رمزنگاری واقعی (AES-GCM) قفل شده است. برای ویرایش دوباره، رمز سرفصل را وارد کنید (دکمه قفل سرفصل).</p>' : (c ? c.html : '');
    if (!encLocked && wrapMedia(r) > 0 && c) c.html = r.innerHTML;
    function words() {
      var t = r.innerText || r.textContent || '';
      var n = (t.match(/[^\s]+/g) || []).length;
      var wc = document.getElementById('wc');
      var g = +pref('goal', '0') || 0;
      if (wc) wc.textContent = n.toLocaleString('fa') + ' کلمه • ' + Math.max(1, Math.ceil(n / 200)) + ' دقیقه مطالعه' +
        (g > 0 ? ' • هدف: ' + faNum(Math.min(n, g)) + '/' + faNum(g) : '');
      var fb = document.getElementById('focbar-n');
      if (fb) { fb.textContent = faNum(n) + ' کلمه' + (g > 0 ? ' — ' + faNum(Math.min(100, Math.round(n * 100 / g))) + '٪ هدف امروز' : ''); }
    }
    words();
    r.oninput = function () {
      if (encLocked) return;
      storeSet('bm.editing', P.name);
      var c = ensureChapter();
      c.html = r.innerHTML; save();
      words();
      var a = document.getElementById('asv');
      if (a) { a.textContent = 'ذخیره شد ✓'; clearTimeout(a._t); a._t = setTimeout(function () { a.textContent = 'ذخیره ی خودکار فعال است'; }, 1200); }
    };
    document.getElementById('e_color').oninput = function () { cmd('foreColor', this.value); };
    bindEditorHelpers(r);
    updUndoBtns();
  }
  /* ===== راهنمای اشکال + انتخاب و حذف دستی رسانه های داخل ویرایشگر ===== */
  var TOOLS = [
    ['edit', 'درشت (Bold)', 'متن انتخابی را درشت می کند'],
    ['edit', 'کج (Italic)', 'متن انتخابی را کج می کند'],
    ['edit', 'زیرخط (Underline)', 'زیر متن انتخابی خط می کشد'],
    ['edit', 'قلم بزرگ', 'اندازه حروف را یک پله بزرگ می کند'],
    ['edit', 'قلم کوچک', 'اندازه حروف را یک پله کوچک می کند'],
    ['alignR', 'راست چین', 'متن را راست چین می کند'],
    ['alignC', 'وسط چین', 'متن را وسط چین می کند'],
    ['alignL', 'چپ چین', 'متن را چپ چین می کند'],
    ['list', 'فهرست نقطه ای', 'یک فهرست گلوله ای می سازد'],
    ['brush', 'رنگ متن', 'رنگ متن انتخابی را عوض می کند'],
    ['image', 'درج تصویر', 'عکس داخل قاب نقطه چین قرار می گیرد؛ لمس قاب، ویرایش (عرض/تراز/توضیح) و حذف را نشان می دهد'],
    ['video', 'درج فیلم', 'ویدیو داخل قاب نقطه چین قرار می گیرد؛ لمس قاب، ویرایش (عرض/تراز/پخش) و حذف را نشان می دهد'],
    ['music', 'درج موزیک', 'پخش کننده ی صدا داخل قاب نقطه چین؛ لمس قاب (نه کنترل های پخش)، ویرایش و حذف را نشان می دهد'],
    ['pdf', 'درج PDF', 'تمام صفحه های فایل PDF را به تصویر تبدیل و درج می کند؛ هر بلوک PDF با لمس قابل حذف است'],
    ['file', 'درج فایل', 'هر فایل دیگری را پیوست می کند؛ قابل حذف با لمس'],
    ['link', 'درج پیوند', 'لینک روی متن انتخابی می گذارد'],
    ['ebook', 'کتاب الکترونیکی', 'فایل EPUB/PDF را به صورت پیوست دانلودی درج می کند'],
    ['eraser', 'پاک کردن قالب', 'قالب بندی (رنگ و درشتی و ...) متن انتخابی را برمی دارد'],
    ['trash', 'پاک کردن کل محتوا', 'تمام متن و رسانه های همین سرفصل را پاک می کند (با تایید)'],
    ['help', 'راهنمای اشکال', 'همین راهنما را نشان می دهد'],
    ['grid', 'درج جدول', 'جدول با سطر و ستون دلخواه؛ لمس لبه ی جدول + ویرایش = سطر/ستون/سربرگ'],
    ['note', 'درج پاورقی', 'شماره گذاری خودکار و فهرست پاورقی ها در انتهای سرفصل'],
    ['star', 'بلوک های آموزشی', 'کادر نکته/مهم/مثال/فعالیت، آزمون های چهارگزینه ای، درست و غلط، جای خالی، پاسخ کوتاه و فلش کارت — در کتاب خروجی تعاملی اند'],
    ['qr', 'درج کد QR', 'کد QR کاملاً آفلاین برای لینک یا متن؛ به صورت تصویر درج می شود']
  ];
  var selBlk = null, lastRemoved = null;
  function blkBar(mode) {
    var bar = document.getElementById('blkbar'); if (!bar) return;
    bar.classList.add('on');
    var del = bar.querySelector('#bbd'), und = bar.querySelector('#bbu'), ed = bar.querySelector('#bbe'), lbl = bar.querySelector('#bbl');
    del.style.display = mode === 'del' ? 'inline-flex' : 'none';
    ed.style.display = mode === 'del' ? 'inline-flex' : 'none';
    und.style.display = mode === 'undo' ? 'inline-flex' : 'none';
    if (lbl) lbl.textContent = mode === 'undo' ? 'بخش حذف شد' : 'رسانه انتخاب شد';
  }
  function blkBarHide() {
    var bar = document.getElementById('blkbar'); if (!bar) return;
    bar.classList.remove('on');
    if (selBlk) { selBlk.classList.remove('selblk'); selBlk = null; }
  }
  /* دور رسانه های لخت (عکس/فیلم/صدا) قاب لمس می گذارد؛ روی گوشی واقعی ضربه روی کنترل های بومی صدا/فیلم رویداد کلیک نمی دهد ولی قاب، همیشه قابل لمس است */
  function wrapMedia(r) {
    var n = 0;
    var ms = r.querySelectorAll('img, video, audio');
    for (var i = 0; i < ms.length; i++) {
      var m = ms[i];
      if (m.closest('figure, .bk-pdf, .bk-file, a[data], a[href]')) continue;
      var f = document.createElement('figure');
      f.className = 'bk-item';
      m.parentNode.insertBefore(f, m);
      f.appendChild(m);
      n++;
    }
    return n;
  }
  function bindEditorHelpers(r) {
    /* نمایش نام شکل ها روی نوار راهنما */
    var hint = document.getElementById('tbhint');
    if (hint) {
      if (!pref('tbhint', true)) hint.style.display = 'none';
      var card = r.closest('.card');
      var etb = card ? card.querySelector('.etb') : null;
      if (etb) Array.prototype.forEach.call(etb.querySelectorAll('.tb'), function (b) {
        function show() { hint.textContent = b.title || b.getAttribute('title') || ''; }
        b.addEventListener('pointerenter', show);
        b.addEventListener('click', show);
      });
    }
    /* انتخاب رسانه ها برای حذف دستی: عکس، فیلم، صدا، بلوک PDF، پیوست، پیوند */
    r.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var tc = t.closest('td, th');
      if (tc) {                                                   /* خانه ی جدول برای ادغام/تفکیک */
        var tt2 = tc.closest('table');
        if (tt2 && r.contains(tt2)) { if (selBlk && selBlk !== tt2) selBlk.classList.remove('selblk'); selBlk = tt2; }
        if (tblSelCell && tblSelCell !== tc) tblSelCell.classList.remove('tdsel');
        tblSelCell = tc; tc.classList.add('tdsel');
        return;
      }
      var blk = t.closest('.bk-pdf, .bk-item, table.bk-table, img, video, audio, iframe, figure, a.bk-file, a[data], .bk-file');
      if (!blk || !r.contains(blk)) { blkBarHide(); return; }
      if (selBlk && selBlk !== blk) selBlk.classList.remove('selblk');
      selBlk = blk;
      blk.classList.add('selblk');
      blkBar('del');
      if (e.preventDefault) e.preventDefault();
    });
  }
  function chap(id) { return P.chapters.filter(function (c) { return c.id === id; })[0]; }
  /* تمام فرزندان در همه ی عمق ها (برای حذف بی یتیمی) */
  function descendants(id) {
    var out = [], q = [id];
    while (q.length) {
      var x = q.shift();
      P.chapters.forEach(function (c) { if (c.parent === x) { out.push(c.id); q.push(c.id); } });
    }
    return out;
  }
  var openNodes = {};
  var tblSelCell = null;
  /* ===== باز کردن فایل PDF داخل ویرایشگر ===== */
  function pdfIntoEditor(src, f) {
    if (!window.pdfjsLib) { toast('موتور PDF بارگذاری نشده است'); return; }
    var t = toast('در حال باز کردن فایل PDF ...', 60000);
    try { pdfjsLib.GlobalWorkerOptions.workerSrc = ''; } catch (e) {}
    /* ورودی: رشته ی dataURL (سازگاری با قبل/تست ها) یا بایت های خام/ArrayBuffer (مسیر جدید اندروید قدیمی) */
    var u8 = null;
    try {
      if (typeof src === 'string') u8 = dataURLtoU8(src);
      else if (src && src.byteLength != null) u8 = new Uint8Array(src);
      else if (src && src.length != null) u8 = src instanceof Uint8Array ? src : new Uint8Array(src);
    } catch (e) { u8 = null; }
    if (!u8 || !u8.length) { if (t) t.remove(); toast('فایل خوانده نشد — بایت هایی دریافت نشد؛ فایل را دوباره انتخاب کنید', 7000); return; }
    var hdrOK = u8[0] === 0x25 && u8[1] === 0x50 && u8[2] === 0x44 && u8[3] === 0x46;   /* %PDF */
    var task = pdfjsLib.getDocument({ data: u8, disableFontFace: false });
    task.promise.then(function (pdf) {
      /* بدون هیچ سقفی — همه ی صفحات تا آخر تبدیل می شوند (خواسته ی سازنده) */
      var spent = 0, done = false;
      var total = pdf.numPages, n = total, pages = [], perrs = [];
      var jq = 0.66, jw = 1000;
      (function next(i) {
        if (i > n) { finish(); return; }
        if (t) t.textContent = 'تبدیل صفحه ی ' + i + ' از ' + n + ' ... (' + (spent / 1048576).toFixed(1) + ' مگابایت)';
        pdf.getPage(i).then(function (pg) {
          var v0 = pg.getViewport({ scale: 1 });
          var vp = pg.getViewport({ scale: Math.min(jw / v0.width, 1.6) });
          var cv = document.createElement('canvas');
          cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
          return pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise.then(function () {
            var d = cv.toDataURL('image/jpeg', jq);
            spent += d.length; pages.push(d);
            try { pg.cleanup(); } catch (e) { }
            cv.width = cv.height = 1;
            next(i + 1);
          });
        }).catch(function (e2) { perrs.push(String(e2 && e2.message || e2).slice(0, 70)); next(i + 1); });
      })(1);

      function finish() {
        if (done) return; done = true;
        try { if (pdf && pdf.destroy) pdf.destroy(); } catch (e) { }   /* آزادسازی فوری حافظهٔ موتور PDF */
        if (t) t.remove();
        if (!pages.length) { toast('صفحه ای از این PDF خوانده نشد — ' + pdfErrInfo() + (perrs.length ? '؛ خطا: ' + perrs[0] : ''), 7000); return; }
        if (pages.length < total) toast(pages.length + ' صفحه از ' + total + ' صفحه ی PDF خوانده شد' + (perrs.length ? ' — صفحات باقی مانده خطا دادند' : ''), 6000);
        var h = '<div class="bk-pdf"><div class="bk-pdf-h">' + esc(f.name) + ' — ' + pages.length + ' صفحه' +
          '</div>' +
          pages.map(function (p, i) {
            return '<figure class="bk-pdf-p"><img loading="lazy" src="' + p + '" alt="صفحه ' + (i + 1) + '"><figcaption>صفحه ی ' + (i + 1) + '</figcaption></figure>';
          }).join('') + '</div>';
        insHTML(h);
        toast(pages.length + ' صفحه ی PDF داخل ویرایشگر باز شد');
      }
    }).catch(function (e) {
      if (t) t.remove();
      var base = hdrOK ? 'ساختار این PDF برای موتور خوانا نیست — ' + pdfErrInfo(e)
        : 'فایل از حافظه ی گوشی سالم نخوانده شد (نشانه ی %PDF در ابتدای فایل نیست) — ' + pdfErrInfo(e);
      toast('این فایل PDF خوانده نشد. ' + base, 9000);
    });
    function pdfErrInfo(e) {
      var v = (window.pdfjsLib && pdfjsLib.version) ? 'موتور ' + pdfjsLib.version : 'بدون موتور';
      var m = e && (e.message || e.name) ? String(e.message || e.name) : '';
      return v + (m ? '؛ ' + m.slice(0, 80) : '');
    }
  }

  function drawChapters() {
    var ul = document.getElementById('chlist'); if (!ul) return;
    ul.innerHTML = '';
    var q = '';
    var qinp = document.getElementById('chq');
    if (qinp) q = norm(qinp.value);
    if (!P.chapters.length) {
      ul.innerHTML = '<div class="empty">' + ic('book', 34) + '<p>هنوز سرفصلی نساخته اید</p>' +
        '<button class="btn sm primary" onclick="app.addChapter()">ساخت نخستین سرفصل</button></div>';
      return;
    }
    /* حالت فیلتر: فقط سرفصل های منطبق (با حفظ عمق) */
    if (q) {
      var hits = P.chapters.filter(function (c) { return norm(c.title).indexOf(q) > -1; });
      if (!hits.length) {
        ul.innerHTML = '<div class="empty">' + ic('magnify', 30) + '<p>سرفصلی با این نام یافت نشد</p></div>';
        return;
      }
      hits.forEach(function (c) {
        var d = 0, p = c.parent;
        while (p != null) { var pc = chap(p); if (!pc) break; d++; p = pc.parent; }
        var li = el('<li class="' + (d ? 'sub ' : '') + (c.id === selChapter ? 'sel' : '') + '"' +
          ' style="margin-right:' + (d * 16) + 'px">' + ic('magnify', 15) +
          '<span style="flex:1">' + esc(c.title) + '</span>' +
          (c.locked ? ic('lock', 14) : '') + '</li>');
        li.onclick = function () {
          selChapter = c.id;
          if (qinp) { qinp.value = ''; var cl = document.getElementById('chqclr'); if (cl) cl.style.display = 'none'; }
          w2();
        };
        ul.appendChild(li);
      });
      return;
    }
    (function add(list, depth) {
      list.forEach(function (c) {
        var kidsArr = P.chapters.filter(function (x) { return x.parent === c.id; });
        var isOpen = !!openNodes[c.id];
        var li = el('<li class="' + (depth ? 'sub ' : '') + (c.id === selChapter ? 'sel' : '') + '"' +
          ' style="margin-right:' + (depth * 16) + 'px">' +
          (kidsArr.length ? '<span class="tw' + (isOpen ? ' op' : '') + '">' + ic('back', 15) + '</span>' : '<span class="tw ph"></span>') +
          ic(c.locked ? 'lock' : (kidsArr.length ? (isOpen ? 'open' : 'folder') : 'file'), 17) +
          '<span style="flex:1">' + esc(c.title) + '</span>' +
          (kidsArr.length ? '<small class="cnt">' + kidsArr.length + '</small>' : '') +
          '<button class="rowadd" title="افزودن زیرفصل به همین بخش">' + ic('plus', 15) + '</button>' +
          '</li>');
        var addb = li.querySelector('.rowadd');
        if (addb) addb.onclick = function (e) { e.stopPropagation(); api.addSub(c.id); };
        li.onclick = function (e) {
          if (kidsArr.length) openNodes[c.id] = !openNodes[c.id];   /* باز/بسته شدن */
          selChapter = c.id; w2();
        };
        ul.appendChild(li);
        if (isOpen) add(kidsArr, depth + 1);
      });
    })(P.chapters.filter(function (c) { return !c.parent; }), 0);
  }
  function expandAll(on) {
    P.chapters.forEach(function (c) { if (P.chapters.some(function (x) { return x.parent === c.id; })) openNodes[c.id] = on; });
    drawChapters();
  }
  function cmd(c, v) { var ub = snapChap(); document.getElementById('rich').focus(); document.execCommand(c, false, v || null); sync(); pushHtmlUndo(ub); }
  /* اگر فصلی انتخاب نیست (نصب تازه)، فصل نخست خودکار ساخته می شود تا هیچ محتوایی گم نشود */
  function ensureChapter() {
    var c = chap(selChapter);
    if (c) return c;
    if (P.chapters.length) { selChapter = P.chapters[0].id; return P.chapters[0]; }
    var nc = { id: uid++, parent: null, title: 'فصل ۱', html: '<p></p>', locked: false, password: '', enc: null };
    P.chapters.push(nc); selChapter = nc.id;
    return nc;
  }
  function sync() { var c = ensureChapter(); if (c.enc) return; /* سرفصل رمزنگاری‌شده از ویرایشگر لمس نمی‌شود */ c.html = document.getElementById('rich').innerHTML; save(); }
  function insHTML(h) { var ub = snapChap(); document.getElementById('rich').focus(); document.execCommand('insertHTML', false, h); sync(); pushHtmlUndo(ub); }

  /* ===== واردات: Markdown ===== */
  function mdToHtml(md) {
    var esc2 = function (x) { return String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
    var lines = String(md || '').replace(/\r\n?/g, '\n').split('\n'), out = [], list = null;
    function inline(x) {
      x = esc2(x);
      x = x.replace(/`([^`]+)`/g, '<code>$1</code>');
      x = x.replace(/!\[([^\]]*)\]\([^)]*\)/g, '<small>[$1]</small>');
      x = x.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
      x = x.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
      x = x.replace(/(^|\s)\*([^*\s][^*]*)\*/g, '$1<i>$2</i>');
      return x;
    }
    lines.forEach(function (ln) {
      var t = ln.trim(), m;
      if (!t) { if (list) { out.push(list === 'ul' ? '</ul>' : '</ol>'); list = null; } return; }
      if (/^(---|\*\*\*|___)$/.test(t)) { out.push('<hr>'); return; }
      if ((m = /^(#{1,6})\s+(.*)$/.exec(t))) { var lv = Math.min(5, m[1].length + 2); out.push('<h' + lv + '>' + inline(m[2]) + '</h' + lv + '>'); return; }
      if ((m = /^>\s?(.*)$/.exec(t))) { out.push('<blockquote><p>' + inline(m[1]) + '</p></blockquote>'); return; }
      if ((m = /^[-*+]\s+(.*)$/.exec(t))) { if (list !== 'ul') { if (list) out.push('</ol>'); out.push('<ul>'); list = 'ul'; } out.push('<li>' + inline(m[1]) + '</li>'); return; }
      if ((m = /^\d+[.)]\s+(.*)$/.exec(t))) { if (list !== 'ol') { if (list) out.push('</ul>'); out.push('<ol>'); list = 'ol'; } out.push('<li>' + inline(m[1]) + '</li>'); return; }
      out.push('<p>' + inline(t) + '</p>');
    });
    if (list) out.push(list === 'ul' ? '</ul>' : '</ol>');
    return out.join('\n') || '<p></p>';
  }

  /* ===== ابزارهای خواندن ZIP (DOCX و EPUB) و پکیج ثابت کتاب خروجی ===== */
  function decodeUtf8(bin) {
    try { return decodeURIComponent(escape(bin)); } catch (e) { return bin; }
  }
  function bytesToBinary(u8) {
    var s = '', i;
    for (i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return s;
  }
  /* همه ی ورودی‌های ZIP به صورت {نام: Uint8Array} (Stored یا Deflate با pako) */
  function zipEntries(u8) {
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), i, eocd = -1;
    for (i = u8.length - 22; i >= 0 && i > u8.length - 66000; i--) { if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; } }
    if (eocd < 0) throw new Error('zip-invalid');
    var count = dv.getUint16(eocd + 10, true), cdOff = dv.getUint32(eocd + 16, true), p = cdOff, out = {};
    for (var k = 0; k < count; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      var method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
      var nameLen = dv.getUint16(p + 28, true), extraLen = dv.getUint16(p + 30, true), cmtLen = dv.getUint16(p + 32, true);
      var lho = dv.getUint32(p + 42, true);
      var nameBytes = u8.subarray(p + 46, p + 46 + nameLen), name = '';
      try { name = new TextDecoder('utf-8').decode(nameBytes); } catch (e2) { name = decodeUtf8(bytesToBinary(nameBytes)); }
      var lNameLen = dv.getUint16(lho + 26, true), lExtraLen = dv.getUint16(lho + 28, true);
      var dataOff = lho + 30 + lNameLen + lExtraLen;
      var raw = u8.subarray(dataOff, dataOff + csize), data;
      if (method === 0) data = raw;
      else if (method === 8) {
        if (!window.pako || !pako.inflateRaw) throw new Error('zip-deflate-unavailable');
        data = pako.inflateRaw(raw);
      } else throw new Error('zip-method');
      if (name && name.charAt(name.length - 1) !== '/') out[name] = data instanceof Uint8Array ? data : new Uint8Array(data);
      p += 46 + nameLen + extraLen + cmtLen;
    }
    return out;
  }
  function entryText(entries, name) {
    var b = entries[name];
    if (!b) return null;
    try { return new TextDecoder('utf-8').decode(b); } catch (e) { return decodeUtf8(bytesToBinary(b)); }
  }
  function bytesToDataUri(u8, mime) { return 'data:' + (mime || 'application/octet-stream') + ';base64,' + btoa(bytesToBinary(u8)); }
  function mimeForName(name) {
    var m = /\.([a-z0-9]+)$/i.exec(name || ''), ext = m ? m[1].toLowerCase() : '';
    return ({ png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp', avif: 'image/avif' })[ext] || 'application/octet-stream';
  }
  function mediaDataUri(entries, name) {
    var b = entries[name];
    if (!b || b.length > 5 * 1024 * 1024) return ''; /* سقف ۵ مگابایت برای هر تصویر واردشده */
    return bytesToDataUri(b, mimeForName(name));
  }
  function xmlUnescape(s) {
    return String(s || '')
      .replace(/&#x([0-9a-fA-F]+);/g, function (m, h) { return String.fromCharCode(parseInt(h, 16)); })
      .replace(/&#(\d+);/g, function (m, d) { return String.fromCharCode(parseInt(d, 10)); })
      .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  }
  function zipResolve(baseDir, href) {
    var h = String(href || '').split('#')[0].split('?')[0];
    try { h = decodeURIComponent(h); } catch (e) { }
    var parts = (baseDir ? baseDir.split('/') : []).concat(h.split('/')), out = [];
    parts.forEach(function (seg) { if (!seg || seg === '.') return; if (seg === '..') { out.pop(); return; } out.push(seg); });
    return out.join('/');
  }
  function dirOf(path) { var i = String(path || '').lastIndexOf('/'); return i > -1 ? path.slice(0, i) : ''; }
  function relsParse(xml) {
    var out = {}, re = /<Relationship\b[^>]*>/g, m;
    while ((m = re.exec(xml || ''))) {
      var tag = m[0];
      var id = /\bId="([^"]+)"/.exec(tag), tg = /\bTarget="([^"]+)"/.exec(tag), ty = /\bType="([^"]+)"/.exec(tag);
      if (id && tg) out[id[1]] = { target: xmlUnescape(tg[1]), type: ty ? ty[1] : '' };
    }
    return out;
  }
  /* شناسه ی ثابت پکیج کتاب خروجی — یک بار برای هر پروژه ساخته می‌شود تا آپدیت کتاب روی همان نصب خواننده بنشیند */
  function newBookPkg() {
    try {
      var a = new Uint8Array(4);
      (window.crypto || crypto).getRandomValues(a);
      return Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    } catch (e) {
      return ('0000000' + Math.floor(Math.random() * 0xffffffff).toString(16)).slice(-8);
    }
  }
  function bookPkgOf(proj) {
    if (!proj) proj = P;
    if (!proj.misc) proj.misc = {};
    if (!/^[0-9a-f]{8}$/.test(proj.misc.bookPkg || '')) proj.misc.bookPkg = newBookPkg();
    return proj.misc.bookPkg;
  }
  function bookVerOf(proj) {
    var v = parseInt(proj && proj.misc ? proj.misc.bookVer : 1, 10);
    if (!(v >= 1) || v > 2100000000) v = 1;
    return v;
  }

  /* ===== واردات: Word (docx) — متن، تیتر، فهرست، جدول و عکس ===== */
  function docxXml(u8) { return entryText(zipEntries(u8), 'word/document.xml'); }
  function docxRunHtml(runXml, ctx) {
    var out = '', bOn = false, iOn = false, uOn = false;
    var rpr = /<w:rPr[\s\S]*?<\/w:rPr>/.exec(runXml);
    if (rpr) {
      var bp = /<w:b(?:\s+w:val="([^"]*)")?\s*\/?>/.exec(rpr[0]);
      if (bp && !/^(0|false|off)$/i.test(bp[1] || '')) bOn = true;
      var ip = /<w:i(?:\s+w:val="([^"]*)")?\s*\/?>/.exec(rpr[0]);
      if (ip && !/^(0|false|off)$/i.test(ip[1] || '')) iOn = true;
      uOn = /<w:u[\s/>]/.test(rpr[0]);
    }
    var tre = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\b[^>]*?(?:\/>|>[\s\S]*?<\/w:tab>)|<w:br\b[^>]*?(?:\/>|>[\s\S]*?<\/w:br>)|<w:cr\b[^>]*\/?>|<a:blip\b[^>]*>/g, m;
    while ((m = tre.exec(runXml))) {
      if (m[1] !== undefined) {
        var t = esc(xmlUnescape(m[1]));
        if (t) { if (uOn) t = '<u>' + t + '</u>'; if (iOn) t = '<i>' + t + '</i>'; if (bOn) t = '<b>' + t + '</b>'; out += t; }
      } else if (m[0].indexOf('<w:tab') === 0) out += '&nbsp;&nbsp;&nbsp;&nbsp;';
      else if (m[0].indexOf('<a:blip') === 0) {
        var rid = /r:(?:embed|link)="([^"]+)"/.exec(m[0]);
        var uri = rid && ctx && ctx.img ? ctx.img(rid[1]) : '';
        if (uri) out += '<img src="' + uri + '" style="max-width:100%" alt="">';
      } else out += '<br>';
    }
    return out;
  }
  function docxInnerHtml(inner, ctx) {
    var out = '', re = /<w:hyperlink\b[^>]*>[\s\S]*?<\/w:hyperlink>|<w:r\b[^>]*>[\s\S]*?<\/w:r>|<a:blip\b[^>]*>/g, m;
    while ((m = re.exec(inner))) {
      var tok = m[0];
      if (tok.indexOf('<w:hyperlink') === 0) {
        var hid = /r:id="([^"]+)"/.exec(tok);
        var runs = docxInnerHtml(tok.replace(/^<w:hyperlink[^>]*>/, '').replace(/<\/w:hyperlink>\s*$/, ''), ctx);
        var href = hid && ctx && ctx.rels && ctx.rels[hid[1]] ? ctx.rels[hid[1]].target : '';
        out += (href && /^(https?:|mailto:)/i.test(href)) ? '<a href="' + esc(href) + '">' + runs + '</a>' : runs;
      } else if (tok.indexOf('<a:blip') === 0) {
        var rid2 = /r:(?:embed|link)="([^"]+)"/.exec(tok);
        var uri2 = rid2 && ctx && ctx.img ? ctx.img(rid2[1]) : '';
        if (uri2) out += '<img src="' + uri2 + '" style="max-width:100%" alt="">';
      } else out += docxRunHtml(tok, ctx);
    }
    return out;
  }
  function docxParaHtml(pXml, ctx) {
    var stM = /<w:pStyle\s+w:val="([^"]+)"/.exec(pXml);
    var stKey = stM ? stM[1].replace(/\s+/g, '') : '';
    var jcM = /<w:jc\s+w:val="([^"]+)"/.exec(pXml), align = '';
    if (jcM) {
      if (jcM[1] === 'center') align = ' style="text-align:center"';
      else if (jcM[1] === 'right') align = ' style="text-align:right"';
      else if (jcM[1] === 'both') align = ' style="text-align:justify"';
    }
    var inner = docxInnerHtml(pXml, ctx);
    var plain = inner.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();
    var hasImg = inner.indexOf('<img') > -1;
    if (!plain && !hasImg) return null;
    if (/<w:numPr[\s/>]/.test(pXml)) return { li: inner }; /* با تگ پایانی یا خودبسته <w:numPr/> */
    if (!plain && hasImg) return { html: '<figure class="bk-item">' + inner + '</figure>' };
    var tag = 'p';
    if (stKey === 'Title') tag = 'h2';
    else if (/^Heading[12]$/.test(stKey)) tag = 'h3';
    else if (/^Heading[34]$/.test(stKey)) tag = 'h4';
    else if (stKey === 'Heading5') tag = 'h5';
    else if (stKey === 'Heading6') tag = 'h6';
    return { html: '<' + tag + align + '>' + inner + '</' + tag + '>' };
  }
  function docxTableHtml(tblXml, ctx) {
    var rows = '', rm, rowRe = /<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/g;
    while ((rm = rowRe.exec(tblXml))) {
      var cellTexts = [], cm, cellRe = /<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/g;
      while ((cm = cellRe.exec(rm[1]))) {
        var parts = [], pm, pRe = /<w:p\b[^>]*>[\s\S]*?<\/w:p>/g;
        while ((pm = pRe.exec(cm[1]))) {
          var pr = docxParaHtml(pm[0], ctx);
          if (pr) parts.push(pr.li !== undefined ? pr.li : pr.html.replace(/^<[^>]+>/, '').replace(/<\/[^>]+>$/, ''));
        }
        cellTexts.push(parts.join('<br>'));
      }
      if (cellTexts.length) rows += '<tr>' + cellTexts.map(function (t) { return '<td>' + t + '</td>'; }).join('') + '</tr>';
    }
    return rows ? '<table class="bk-table">' + rows + '</table>' : '';
  }
  function docxToHtml(xml, ctx) {
    xml = String(xml || '');
    var bodyM = /<w:body[^>]*>([\s\S]*?)<\/w:body>/.exec(xml);
    var src = bodyM ? bodyM[1] : xml;
    var out = [], lis = [], m, re = /<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>|<w:p\b[^>]*>[\s\S]*?<\/w:p>/g;
    function flushLis() {
      if (lis.length) { out.push('<ul>' + lis.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>'); lis = []; }
    }
    while ((m = re.exec(src))) {
      var tok = m[0];
      if (tok.indexOf('<w:tbl') === 0) {
        flushLis();
        var th = docxTableHtml(tok, ctx);
        if (th) out.push(th);
      } else {
        var pr = docxParaHtml(tok, ctx);
        if (!pr) continue;
        if (pr.li !== undefined) lis.push(pr.li);
        else { flushLis(); out.push(pr.html); }
      }
    }
    flushLis();
    return out.join('\n');
  }
  function docxToHtmlFull(u8) {
    var E = zipEntries(u8);
    var xml = entryText(E, 'word/document.xml');
    if (!xml) throw new Error('docx-no-document');
    var rels = relsParse(entryText(E, 'word/_rels/document.xml.rels') || '');
    var ctx = {
      rels: rels,
      img: function (rid) {
        var r = rels[rid];
        if (!r || !r.target || r.target.indexOf('://') > -1) return '';
        return mediaDataUri(E, zipResolve('word', r.target));
      }
    };
    return docxToHtml(xml, ctx);
  }

  /* ===== واردات: کتاب EPUB — پروژه تازه با سرفصل و عکس‌های داخلی ===== */
  function epubTitleOf(html, fallback) {
    var m = /<h[12]\b[^>]*>([\s\S]*?)<\/h[12]>/i.exec(html || '');
    var t = m ? xmlUnescape(m[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim() : '';
    return t || fallback || '';
  }
  function epubToChapters(u8) {
    var E = zipEntries(u8);
    var cont = entryText(E, 'META-INF/container.xml') || '';
    var opfM = /full-path="([^"]+)"/.exec(cont);
    var opfPath = opfM ? opfM[1] : '';
    var title = '', author = '', items = {}, spine = [];
    var opf = opfPath ? entryText(E, opfPath) : null;
    if (opf) {
      var tm = /<dc:title[^>]*>([\s\S]*?)<\/dc:title>/.exec(opf);
      if (tm) title = xmlUnescape(tm[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
      var am = /<dc:creator[^>]*>([\s\S]*?)<\/dc:creator>/.exec(opf);
      if (am) author = xmlUnescape(am[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
      var im, ire = /<item\s[^>]*>/g;
      while ((im = ire.exec(opf))) {
        var idM = /\bid="([^"]+)"/.exec(im[0]), hrM = /\bhref="([^"]+)"/.exec(im[0]);
        if (idM && hrM) items[idM[1]] = hrM[1];
      }
      var sm, sre = /<itemref\s[^>]*>/g;
      while ((sm = sre.exec(opf))) {
        if (/linear="no"/.test(sm[0])) continue;
        var ir = /\bidref="([^"]+)"/.exec(sm[0]);
        if (ir && items[ir[1]]) spine.push(items[ir[1]]);
      }
    }
    var opfDir = dirOf(opfPath);
    function convert(path, raw) {
      var html = raw || '';
      var bm = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(html);
      if (bm) html = bm[1];
      html = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<nav\b[\s\S]*?<\/nav>/gi, '').replace(/<head[\s\S]*?<\/head>/gi, '');
      html = html.replace(/<img\b[^>]*>/gi, function (tag) {
        var sm2 = /\bsrc="([^"]*)"/.exec(tag);
        if (!sm2) return '';
        if (/^(data:|https?:\/\/)/i.test(sm2[1])) return tag;
        var uri = mediaDataUri(E, zipResolve(dirOf(path), sm2[1]));
        return uri ? '<img src="' + uri + '" alt="">' : '';
      });
      html = html.replace(/<a\b[^>]*\bhref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, function (mm, href, inner) {
        return /^(https?:|mailto:)/i.test(href) ? mm : inner;
      });
      return sanitizeHtml(html);
    }
    function hasContent(html) { return html.replace(/<[^>]+>/g, '').trim() || html.indexOf('<img') > -1; }
    var chapters = [];
    spine.forEach(function (href, idx) {
      var pth = zipResolve(opfDir, href);
      var raw = entryText(E, pth);
      if (raw == null) return;
      var bh = convert(pth, raw);
      if (!hasContent(bh)) return;
      chapters.push({ title: epubTitleOf(raw, 'فصل ' + (idx + 1)), html: bh });
    });
    if (!chapters.length) {
      Object.keys(E).filter(function (n) { return /\.x?html?$/i.test(n) && n.indexOf('META-INF') !== 0; }).sort().forEach(function (pth, idx) {
        var raw = entryText(E, pth);
        if (raw == null) return;
        var bh = convert(pth, raw);
        if (!hasContent(bh)) return;
        chapters.push({ title: epubTitleOf(raw, pth.split('/').pop().replace(/\.x?html?$/i, '') || ('فصل ' + (idx + 1))), html: bh });
      });
    }
    if (!chapters.length) throw new Error('epub-empty');
    return { title: title || 'کتاب EPUB', author: author, chapters: chapters };
  }

  /* ===== ۳ ظاهر ===== */
  function tplCard(t, i) {
    var L = t.look, cur = P.look.headerBg === L.headerBg && P.look.font === L.font;
    return '<button class="tplcard' + (cur ? ' cur' : '') + '" onclick="app.applyTemplate(' + i + ',\'look\')">' +
      '<span class="tplmoke">' +
      '<span class="tm-h" style="background:' + L.headerBg + '"></span>' +
      '<span class="tm-b" style="background:' + L.menuBg + (t.img ? ';background-image:url(\'' + t.img + '\');background-size:cover;background-position:center' : '') + '"><i style="background:' + L.menuBg2 + '"></i><em class="tm-tt">' + esc((P && P.title) || 'کتاب شما') + '</em></span>' +
      '<span class="tm-p" style="background:' + L.contentBg + ';border-color:' + L.menuBg2 + '">' +
      '<i style="background:' + L.textColor + ';width:72%"></i><i style="background:' + L.textColor + ';opacity:.55;width:54%"></i><i style="background:' + L.textColor + ';opacity:.3;width:63%"></i></span>' +
      '</span><b>' + t.n + '</b></button>';
  }
  function tab3() {
    var L = P.look;
    function col(l, k) {
      return '<div class="crow"><span>' + l + '</span><input type="color" data-look="' + k + '" value="' + L[k] + '"></div>';
    }
    return '<div class="card"><h3>قالب های آماده ی کامل</h3>' +
'<div class="tpls">' + TEMPLATES.map(tplCard).join('') + '</div></div>' +
      '<div class="card"><h3>رنگ زمینه منوی کتاب</h3>' + col('زمینه منو (بالا)', 'menuBg') + col('زمینه منو (پایین)', 'menuBg2') + col('متن منو', 'menuText') + '</div>' +
      '<div class="card"><h3>رنگ های عمومی</h3>' + col('نوار عنوان', 'headerBg') + col('متن نوار عنوان', 'headerText') +
      col('زمینه صفحات', 'pageBg') + col('زمینه متن', 'contentBg') + col('رنگ متن', 'textColor') + '</div>' +
      '<div class="card"><h3>قلم و شکل</h3>' +
      fld('فونت', '<select data-lookv="font">' + BUILTIN_FONTS.concat((P.fonts || []).map(function (f) { return f.n; })).map(function (f) {
        return '<option' + (L.font === f ? ' selected' : '') + '>' + f + '</option>';
      }).join('') + '</select>') +
      '<div style="margin:-4px 0 10px"><button type="button" class="btn sm" onclick="app.fontsSheet()">' + ic('font', 15) + ' مدیریت فونت های شخصی</button></div>' +
      fld('اندازه قلم', '<input type="number" min="10" max="26" data-lookv="fontSize" value="' + L.fontSize + '">') +
      fld('گردی گوشه ها', '<input type="number" min="0" max="30" data-lookv="radius" value="' + L.radius + '">') +
      fld('انیمیشن ورود صفحات', '<select data-lookv="animation">' + ANIMS.map(function (a) {
        return '<option value="' + a[0] + '"' + (L.animation === a[0] ? ' selected' : '') + '>' + a[1] + '</option>';
      }).join('') + '</select>', 'نحوه ظاهر شدن متن هنگام باز شدن هر بخش کتاب') + '</div>' +
      '<div class="card"><h3>صفحه ی خوش آمدگویی</h3>' +
      chk('نمایش صفحه ی خوش آمد (Splash)', 'id="s_on"', P.look2.splash) +
      fld('متن خوش آمد', '<input id="s_txt" value="' + esc(P.look2.splashText) + '">') + '</div>' +
      '<div class="card"><h3>تصویر زمینه کتابچه</h3><div class="rowx">' +
      '<div id="bgbox" class="thumb wide" style="background-image:url(' + (P.look2.bgImage || '') + ')"></div>' +
      '<div><button class="btn" onclick="app.pickBg()">انتخاب</button><button class="btn danger" onclick="app.rmBg()">حذف</button></div></div></div>';
  }
  function w3() {
    document.querySelectorAll('[data-look]').forEach(function (n) { n.oninput = function () { P.look[n.dataset.look] = n.value; save(); }; });
    document.querySelectorAll('[data-lookv]').forEach(function (n) {
      n.oninput = n.onchange = function () { P.look[n.dataset.lookv] = n.type === 'number' ? +n.value : n.value; save(); };
    });
    var so = document.getElementById('s_on');
    if (so) so.onchange = function () { P.look2.splash = this.checked; save(); };
    var st = document.getElementById('s_txt');
    if (st) st.oninput = function () { P.look2.splashText = this.value; save(); };
  }

  function setGrp(iconKey, title, bodyHtml, open) {
    return '<details class="setgrp"' + (open ? ' open' : '') + '><summary>' + ic(iconKey, 18) + '<span>' + title + '</span>' +
      '<b class="chev">' + ic('back', 15) + '</b></summary><div class="setbody">' + bodyHtml + '</div></details>';
  }
  function tab6() {
    var M = P.misc;
    var th = themeMode();
    var uif = pref('uifont', 'md');
    var pinSet = !!storeGet('bm.pin', '');

    var gLook = setGrp('brush', 'ظاهر برنامه',
      fld('حالت نمایش', '<div class="seg" id="themeseg">' +
        [['light', 'روشن'], ['dark', 'تاریک'], ['system', 'مطابق سیستم']].map(function (o) {
          return '<button data-th="' + o[0] + '" class="' + (th === o[0] ? 'on' : '') + '">' + o[1] + '</button>';
        }).join('') + '</div>', 'انتخاب شما ذخیره می شود و پس از بستن و باز کردن برنامه حفظ می گردد') +
      fld('اندازه ی متن رابط کاربری', '<div class="seg" id="uifseg">' +
        [['sm', 'جمع و جور'], ['md', 'استاندارد'], ['lg', 'بزرگ']].map(function (o) {
          return '<button data-uif="' + o[0] + '" class="' + (uif === o[0] ? 'on' : '') + '">' + o[1] + '</button>';
        }).join('') + '</div>', 'برای چشم راحت تر یا نمایش بیشتر مطالب') +
      fld('حالت فونت درشت (دسترس‌پذیری)', '<div class="seg" id="bfseg">' +
        [['', 'عادی'], ['1', 'درشت (۱۱۲٪)']].map(function (o) {
          return '<button data-bf="' + o[0] + '" class="' + (pref('bigfont', '') === o[0] ? 'on' : '') + '">' + o[1] + '</button>';
        }).join('') + '</div>', 'برای کم‌بینایان و نمایش راحت‌تر'));

    var gEdit = setGrp('pen', 'ویرایشگر و اشکال',
      fld('هدف روزانه ی نوشتن (کلمه)', '<input type="number" min="0" id="goal_in" value="' + (pref('goal', '') || '') + '" placeholder="مثلا 500">', 'در حالت تمرکز و زیر ویرایشگر نشان داده می شود؛ ۰ = خاموش') +
      chk('نمایش راهنمای نام اشکال زیر نوار ابزار', 'data-pref="tbhint"', pref('tbhint', true)) +
      chk('تایید پیش از حذف های مهم (سرفصل، پروژه، محتوا)', 'data-pref="confirmDel"', pref('confirmDel', true)) +
      '<p class="hint">نام هر شکل ویرایشگر با نگه داشتن انگشت روی آن نمایش داده می شود؛ فهرست کامل در دکمه ی «؟» داخل ویرایشگر.</p>');

    var gSec = setGrp('key', 'امنیت و قفل',
      '<div class="crow"><span>' + ic('key', 16) + ' قفل برنامه با رمز (PIN)</span>' +
      (pinSet
        ? '<span class="rowx"><button class="btn sm" onclick="app.pinChange()">تغییر</button><button class="btn sm danger" onclick="app.pinRemove()">حذف قفل</button></span>'
        : '<button class="btn sm accent" onclick="app.pinSet()">فعال کردن</button>') + '</div>' +
      fld('قفل خودکار پس از', '<select id="autolock">' + [['0', 'هرگز'], ['1', '۱ دقیقه'], ['5', '۵ دقیقه'], ['15', '۱۵ دقیقه'], ['60', '۱ ساعت']].map(function (o) {
        return '<option value="' + o[0] + '"' + (pref('autolock', '0') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select>', 'اگر برنامه به پس زمینه رود و بیش از این مدت برگردد، رمز پرسیده می شود (نیازمند PIN فعال)') +
      fld('قفل نمایشی کل کتاب (خروجی)', '<input data-misc="globalPass" value="' + esc(M.globalPass) + '">', 'خالی = بدون قفل. توجه: این قفل نمایشی است؛ رمز داخل فایل کتاب دیده می‌شود و فقط جلوی بازشدن اتفاقی را می‌گیرد. برای حفاظت واقعی از «رمزنگاری واقعی سرفصل» یا پشتیبان رمزدار AES-GCM استفاده کنید.') +
      chk('تایید هنگام خروج از کتاب', 'data-miscc="exitConfirm"', M.exitConfirm) +
      '<p class="hint">رمز PIN فقط به صورت درهم (SHA-256) ذخیره می شود و هرگز جایی ارسال نمی گردد؛ اما PIN کوتاه (۴ تا ۸ رقم) و بدون نمک است و فقط قفل محلیِ بازدارنده محسوب می شود — در برابر دسترسی فیزیکی به داده های گوشی حفاظت جدی نیست. برای داده های حساس از پشتیبان رمزدار AES-GCM استفاده کنید.</p>');

    var gData = setGrp('backup', 'داده ها و پشتیبان',
      '<button class="btn primary block" onclick="app.backupAll()">' + ic('backup', 16) + ' پشتیبان گیری</button>' +
      '<button class="btn block" onclick="app.restore()">' + ic('restore', 16) + ' بازیابی از حافظه</button>');
    var gPrint = setGrp('print', 'چاپ و PDF',
      '<button class="btn primary block" onclick="app.printPdf()">' + ic('print', 16) + ' چاپ / ذخیره ی PDF کتاب</button>' +
      '<p class="hint">در اندروید، صفحه ی چاپ سیستم باز می شود؛ گزینه ی «ذخیره به PDF» فایل PDF می سازد (متن قابل جستجو، مناسب چاپخانه).</p>');

    return gLook + gEdit + gSec + gData + gPrint;
  }
  function w6() {
    document.querySelectorAll('[data-misc]').forEach(function (n) { n.oninput = n.onchange = function () { P.misc[n.dataset.misc] = n.value; save(); }; });
    document.querySelectorAll('[data-miscc]').forEach(function (n) { n.onchange = function () { P.misc[n.dataset.miscc] = n.checked; save(); }; });
    document.querySelectorAll('[data-pref]').forEach(function (n) {
      n.onchange = function () {
        setPref(n.dataset.pref, n.checked);
        if (n.dataset.pref === 'tbhint') { var h = document.getElementById('tbhint'); if (h) h.style.display = n.checked ? '' : 'none'; }
      };
    });
    var al = document.getElementById('autolock');
    if (al) al.onchange = function () { setPref('autolock', this.value); };
    var gi = document.getElementById('goal_in');
    if (gi) gi.oninput = function () { setPref('goal', String(Math.max(0, +this.value || 0))); };
    document.querySelectorAll('#bfseg [data-bf]').forEach(function (b) {
      b.onclick = function () {
        setPref('bigfont', b.dataset.bf); applyBigFont();
        document.querySelectorAll('#bfseg [data-bf]').forEach(function (x) { x.classList.toggle('on', x === b); });
      };
    });
    document.querySelectorAll('#themeseg [data-th]').forEach(function (b) {
      b.onclick = function () {
        setTheme(b.dataset.th);
        document.querySelectorAll('#themeseg [data-th]').forEach(function (x) { x.classList.toggle('on', x === b); });
      };
    });
    document.querySelectorAll('#uifseg [data-uif]').forEach(function (b) {
      b.onclick = function () {
        setPref('uifont', b.dataset.uif); applyUIFont();
        document.querySelectorAll('#uifseg [data-uif]').forEach(function (x) { x.classList.toggle('on', x === b); });
      };
    });
  }

  /* ===== ۷ امکانات ===== */
  var FEAT = [
    ['search', 'جستجو در متن کتاب'], ['copy', 'امکان کپی کردن متن'], ['night', 'حالت مطالعه ی شب'],
    ['bookmark', 'نشان گذاری مطالب'], ['share', 'اشتراک گذاری مطلب'], ['zoom', 'بزرگنمایی صفحه'],
    ['fontBtn', 'تغییر اندازه ی قلم'], ['clickSound', 'صدای کلیک'], ['offline', 'اجرای کاملاً آفلاین'],
    ['responsive', 'واکنش گرا در همه ی اندازه ها'], ['lock', 'قفل سرفصل‌ها (نمایشی یا رمزنگاری واقعی)'], ['media', 'تصویر و فیلم و موزیک در کتابچه'],
    ['userNotes', 'نوشتن یادداشت توسط خواننده'],
    ['marks', 'هایلایت رنگی و یادداشت روی متن'],
    ['flip', 'ورق زدن صفحه ای کتاب'],
    ['noimg', 'حالت بدون عکس (سرعت بالا و حجم کم)'],
    ['swipe', 'ورق زدن فصل ها با کشیدن انگشت'],
    ['printc', 'چاپ فصل توسط خواننده'],
    /* ۶.۱۱.۰ — ۲۵ قابلیت جدید کتاب خروجی */
    ['fontFamily', 'انتخاب قلم متن توسط خواننده'],
    ['lineH', 'تنظیم فاصله ی سطرها توسط خواننده'],
    ['justify', 'متن با حاشینه (انتخاب خواننده)'],
    ['pageW', 'انتخاب عرض صفحه ی متن'],
    ['animOff', 'خاموش کردن انیمیشن توسط خواننده'],
    ['autoscroll', 'پیمایش خودکار متن'],
    ['brightness', 'تنظیم روشنایی صفحه'],
    ['keepAwake', 'روشن ماندن صفحه هنگام مطالعه'],
    ['immersive', 'مخفی شدن خودکار نوار بالا'],
    ['fullscreen', 'حالت تمام صفحه'],
    ['vibrate', 'بازخورد لرزشی لمس'],
    ['nightAuto', 'همگام شدن حالت شب با سیستم'],
    ['wordCount', 'شمارش واژه های هر فصل'],
    ['readTimer', 'زمان شمار مطالعه'],
    ['statsCard', 'کارت پیشرفت مطالعه در صفحه ی اصلی'],
    ['hdrProgress', 'درصد مطالعه کنار عنوان فصل'],
    ['resetRead', 'بازنشانی پیشرفت مطالعه'],
    ['finishPage', 'صفحه ی پایان کتاب'],
    ['tocSearch', 'جستجو در فهرست کشویی'],
    ['tocNum', 'شماره گذاری درختی فصل ها'],
    ['kbdNav', 'ناوبری با صفحه کلید (وب/ویندوز)'],
    ['randomBtn', 'دکمه ی مطالعه ی تصادفی'],
    ['exportNotes', 'خروجی نشان ها و یادداشت های خواننده'],
    ['printAll', 'چاپ کل کتاب یکجا'],
    ['searchNav', 'شمارش نتایج جستجو و پرش بین آن ها']
  ];
  function tab7() {
    return '<div class="card"><h3>قابلیت های کتاب خروجی</h3>' +
      FEAT.map(function (f) { return chk(f[1], 'data-feat="' + f[0] + '"', P.features[f[0]]); }).join('') + '</div>';
  }
  function w7() {
    document.querySelectorAll('[data-feat]').forEach(function (n) { n.onchange = function () { P.features[n.dataset.feat] = n.checked; save(); }; });
  }

  /* ===== ۸ خروجی ===== */
  function tab8() {
    var outs = JSON.parse(localStorage.getItem('bm.outputs') || '[]');
    return '<div class="card"><h3>خروجی نصبی اندروید</h3><div class="grid">' +
      '<button class="tile hot" onclick="app.exportApk()"><span class="badge">کامپایل واقعی</span>' +
      '<i>' + ic('install', 30) + '</i><b>ساخت فایل APK نصب شدنی</b>' +
      '<small>کتاب شما همین جا کامپایل و امضا می شود و مستقیماً روی گوشی نصب می گردد</small></button></div></div>' +
      '<div class="card"><h3>خروجی برای پلتفرم ها</h3>' +
      '<div class="grid">' +
      out('ios', ic('apple', 26), 'iOS', 'Cordova / Capacitor / نصب از Safari') +
      out('windows', ic('windows', 26), 'ویندوز', 'Electron EXE + فایل HTA + HTML') +
      out('pwa', ic('globe', 26), 'PWA', 'نصب روی همه ی سیستم عامل ها') +
      '</div></div>' +
      '<div class="card"><h3>خروجی با فرمت های استاندارد</h3><div class="grid">' +
      out('epub', ic('epub', 26), 'EPUB 3', 'کتابخوان های اندروید، iOS و ویندوز') +
      out('chm', ic('chm', 26), 'CHM', 'پروژه ی HTML Help ویندوز (hhp/hhc/hhk)') +
      out('html', ic('html', 26), 'HTML', 'سایت چند صفحه ای + کتاب تک فایل') +
      out('text', ic('text', 26), 'متن / Markdown', 'خروجی TXT و MD') +
      out('docx', ic('text', 26), 'DOCX (وورد)', 'متن و عنوان ها؛ سازگار با Word و Writer') +
      '</div></div>' +
      (outs.length ? '<div class="card"><h3>خروجی های اخیر</h3>' + outs.map(function (o) {
        return '<div class="lib"><span>' + ic('box', 20) + '</span><b>' + esc(o.name) + '</b><small>' + Math.round(o.size / 1024) + ' KB</small></div>';
      }).join('') + '</div>' : '');
    function out(k, i, t, d) {
      return '<button class="tile" onclick="app.exportOne(\'' + k + '\')"><i>' + i + '</i><b>' + t + '</b><small>' + d + '</small></button>';
    }
  }
  function w8() { }

  /* ===== ۹ درباره ===== */
  var ACCENTS = {
    blue:   { n: 'آبی',       c: '#2563eb', c2: '#1d4ed8', soft: '#e8f0ff' },
    teal:   { n: 'فیروزه ای', c: '#0d9488', c2: '#0f766e', soft: '#e0f4f2' },
    violet: { n: 'بنفش',      c: '#7c3aed', c2: '#6d28d9', soft: '#f1eaff' },
    rose:   { n: 'آلبالویی',  c: '#dc2626', c2: '#b91c1c', soft: '#fdecec' },
    amber:  { n: 'کهربایی',   c: '#d97706', c2: '#b45309', soft: '#fcf0dd' },
    green:  { n: 'سبز',       c: '#16a34a', c2: '#15803d', soft: '#e8f7ee' }
  };
  function applyAccent() {
    var a = ACCENTS[pref('accent', 'blue')] || ACCENTS.blue;
    var st = document.documentElement.style;
    st.setProperty('--pri', a.c);
    st.setProperty('--pri2', a.c2);
    st.setProperty('--pri-soft', a.soft);
  }
  function applyBigFont() {
    try { document.body.classList.toggle('bigfont', pref('bigfont', '') === '1'); } catch (e) { }
  }
  /* ===== پشتیبان خودکار هفتگی ===== */
  function autoBackupWeekly() {
    try {
      var last = +storeGet('bm.lastautobak', '0') || 0;
      var now = Date.now();
      if (now - last < 7 * 24 * 3600 * 1000) return;
      flush();
      var data = { app: 'bookmaker', ver: APP_VER, at: now, current: P.name, projects: all() };
      var js = JSON.stringify(data);
      if (NATIVE && AndroidBridge.saveFile) {
        var slot = Math.floor(now / (7 * 24 * 3600 * 1000)) % 3;   /* چرخه: سه فایل آخر */
        var fname = 'bookmaker-auto-' + slot + '.json';
        var path = AndroidBridge.saveFileXfer ? (xferSend(b64of(js)), AndroidBridge.saveFileXfer(fname)) : AndroidBridge.saveFile(fname, b64of(js));
        if (path && String(path).indexOf('ERR') !== 0) toast('پشتیبان خودکار هفتگی ذخیره شد: ' + fname);
      }
      storeSet('bm.lastautobak', String(now));
    } catch (e) { }
  }
  /* ===== تور آشنایی اولین اجرا ===== */
  function maybeTour() {
    if (storeGet('bm.tour', '')) return;
    var steps = [
      { t: '۱ — پروژه تازه', d: 'از منوی همبرگری «پروژه جدید» را بزنید و نام کتاب‌تان را بنویسید.', e: '📖' },
      { t: '۲ — نوشتن محتوا', d: 'در تب «محتوا» سرفصل بسازید؛ متن، عکس، فیلم، PDF، جدول، آزمون و بلوک‌های آموزشی در نوار بالا آماده‌اند. دکمه 🎯 حالت تمرکز را فراموش نکنید!', e: '✍️' },
      { t: '۳ — خروجی کتاب', d: 'در تب «خروجی» فایل نصبی APK کتاب‌تان ساخته می‌شود؛ EPUB، HTML و چاپ PDF هم هست.', e: '📦' }
    ];
    var i = 0;
    function draw() {
      document.querySelectorAll('.tourmask').forEach(function (x) { x.remove(); });
      var st = steps[i];
      var m = el('<div class="tourmask"><div class="tour">' +
        '<div class="tour-e">' + st.e + '</div><h3>' + st.t + '</h3><p>' + st.d + '</p>' +
        '<div class="rowx"><button class="btn" data-a="skip">رد کردن</button><span class="sp"></span>' +
        '<button class="btn" data-a="prev">قبلی</button><button class="btn primary" data-a="next">' + (i === steps.length - 1 ? 'شروع کنیم!' : 'بعدی') + '</button></div></div></div>');
      m.addEventListener('click', function (e) {
        var a = e.target.getAttribute && e.target.getAttribute('data-a');
        if (a === 'skip') { storeSet('bm.tour', '1'); m.remove(); }
        else if (a === 'prev') { i = Math.max(0, i - 1); draw(); }
        else if (a === 'next') { if (i === steps.length - 1) { storeSet('bm.tour', '1'); m.remove(); } else { i++; draw(); } }
      });
      document.body.appendChild(m);
    }
    draw();
  }

  function diagHTML() {
    var ua = navigator.userAgent || '';
    var chr = (/Chrome\/([\d.]+)/.exec(ua) || [])[1] || 'نامشخص';
    var eng = (window.pdfjsLib && pdfjsLib.version) || 'خیر';
    var sql = (window.SqlStore && SqlStore.ready && SqlStore.ready() === '1') ? 'فعال' : 'غیرفعال';
    var kb = 0;
    try { kb = Math.round(((localStorage.getItem(KEY) || '').length * 0.75) / 1024); } catch (e) { }
    return '<ul class="diag"><li>نسخه ی برنامه: <b>' + APP_VER + '</b></li>' +
      '<li>موتور وب (کرومیوم): <b dir="ltr">' + esc(chr) + '</b></li>' +
      '<li>موتور PDF: <b dir="ltr">' + esc(eng) + '</b></li>' +
      '<li>پایگاه داده SQLite: <b>' + sql + '</b></li>' +
      '<li>حجم داده های برنامه: <b>' + faNum(kb) + ' کیلوبایت</b></li></ul>';
  }
  function tab9() {
    return '<div class="card center">' +
      '<div class="about-logo"><svg viewBox="0 0 24 24"><path d="M4 5a2 2 0 012-2h12v18H6a2 2 0 01-2-2z"/><path d="M8 3v18"/><path d="M12 8h4M12 12h4"/></svg></div>' +
      '<h2 style="margin:6px 0">کتاب ساز اندروید</h2>' +
      '<div class="maker">سازنده: حمید عزیزی</div>' +
      '<p class="hint">نرم افزاری برای ساخت کتاب فارسی روی گوشی؛ از نوشتن متن و افزودن تصویر و صدا ' +
      'تا کامپایل و ساخت فایل نصبی APK، همه در یک برنامه.</p>' +
      '<ul class="feat">' +
      '<li>ویرایشگر متن با تصویر، فیلم و موزیک</li>' +
      '<li>ساخت خروجی APK نصب شدنی روی گوشی</li>' +
      '<li>خروجی EPUB، CHM، HTML، PWA و متن</li>' +
      '<li>قفل نمایشی یا رمزنگاری واقعی (AES-GCM) سرفصل‌ها</li>' +
      '</ul>' +
      '<div class="card" style="text-align:right"><h3>تشخیص خودکار</h3>' + diagHTML() + '</div>' +
      '<p class="muted" style="font-size:11.5px">نسخه ' + APP_VER + '</p></div>';
  }
  function w9() { }

  function rebuildFns() {
    var c = chap(selChapter); if (!c) return;
    var t = document.createElement('div'); t.innerHTML = c.html || '';
    var sups = [].slice.call(t.querySelectorAll('sup.fn'));
    var box = t.querySelector('.fnlist');
    if (box) box.remove();
    if (sups.length) {
      var h = '<div class="fnlist"><b>پاورقی ها</b>';
      sups.forEach(function (sp, i) {
        sp.textContent = '[' + faNum(i + 1) + ']';
        h += '<p>' + faNum(i + 1) + '. ' + esc(sp.getAttribute('data-txt') || '') + '</p>';
      });
      h += '</div>';
      var tmp2 = document.createElement('div'); tmp2.innerHTML = h;
      t.appendChild(tmp2.firstChild);
    }
    c.html = t.innerHTML;
    var r = document.getElementById('rich');
    if (r && chap(selChapter)) r.innerHTML = c.html;
    save();
  }
  function registerUserFonts() {
    (P && P.fonts || []).forEach(function (f) {
      try {
        var ff = new FontFace('uf-' + f.n, 'url(' + f.d + ')');
        ff.load().then(function (x) { document.fonts.add(x); }).catch(function () { });
      } catch (e) { }
    });
  }
  /* ---------- API ---------- */
  var api;
  api = {
    go: go, toast: toast, cmd: cmd,
    expandAll: expandAll,
    drawer: function (on) { document.getElementById('drawer').classList.toggle('open', on); },
    skinSheet: function () {
      var cur = pref('skin', '');
      var ac = pref('accent', 'blue');
      var af = pref('appfont', '');
      sheet('پوسته ی برنامه',
        fld('رنگ بندی برنامه', '<div class="seg accseg">' + Object.keys(ACCENTS).map(function (k) {
          return '<button data-ac="' + k + '" class="' + (ac === k ? 'on' : '') + '" style="--sw:' + ACCENTS[k].c + '"><i></i>' + ACCENTS[k].n + '</button>';
        }).join('') + '</div>', 'رنگ دکمه ها و لینک های برنامه') +
        fld('فونت برنامه', '<div class="seg" id="afseg">' + [['', 'فونت سیستم'], ['vazir', 'وزیرمتن (داخلی)']].map(function (o) {
          return '<button data-af="' + o[0] + '" class="' + (af === o[0] ? 'on' : '') + '">' + o[1] + '</button>';
        }).join('') + '</div>', 'فونت رابط کاربری برنامه (قلم متن کتاب جداگانه است)') +
        '<p class="hint" style="margin-top:0">پوسته ی خود برنامه (ویرایشگر) — تصویر پس زمینه ی برنامه را عوض می کند؛ روی کتاب خروجی اثری ندارد.</p>' +
        '<div class="tpls">' +
        '<button class="tplcard' + (cur === '' ? ' cur' : '') + '" onclick="app.setSkin(-1)"><span class="tplmoke"><span class="tm-p" style="background:#fff"><i style="background:#94a3b8;width:60%"></i><i style="background:#cbd5e1;width:44%"></i></span></span><b>بدون پوسته</b></button>' +
        APP_SKINS.map(function (k, i) {
          return '<button class="tplcard' + (cur === String(i) ? ' cur' : '') + '" onclick="app.setSkin(' + i + ')">' +
            '<span class="tplmoke"><span class="tm-b" style="background-image:url(\'' + TEMPLATES[k.t].img + '\');background-size:cover;background-position:center"><i style="background:transparent"></i></span></span><b>' + k.n + '</b></button>';
        }).join('') + '</div>');
      document.querySelectorAll('.accseg [data-ac]').forEach(function (b) {
        b.onclick = function () {
          setPref('accent', b.dataset.ac); applyAccent(); api.skinSheet();
          toast('رنگ بندی «' + ACCENTS[b.dataset.ac].n + '» اعمال شد');
        };
      });
      document.querySelectorAll('#afseg [data-af]').forEach(function (b) {
        b.onclick = function () {
          setPref('appfont', b.dataset.af); applyUIFont(); api.skinSheet();
          toast(b.dataset.af ? 'فونت وزیرمتن (داخلی) فعال شد' : 'فونت سیستم فعال شد');
        };
      });
    },
    setSkin: function (i) {
      storeSet('bm.skin', i < 0 ? '' : String(i));
      applySkin();
      api.skinSheet();
      toast(i < 0 ? 'پوسته حذف شد' : 'پوسته «' + APP_SKINS[i].n + '» اعمال شد');
    },
    pickIcon: function () {
      pickFile('image/png,image/jpeg,image/webp', function (d) {
        processIcon(d, function (out) {
          if (!out) { toast('خواندن عکس ممکن نشد'); return; }
          P.icon = out; save();
          var ib = document.getElementById('iconbox'); if (ib) ib.style.backgroundImage = 'url(' + out + ')';
          toast('آیکون ساخته شد؛ جهت و مربع بودن آن درست شد');
        });
      });
    },
    rmIcon: function () {
      P.icon = ''; save();
      var ib = document.getElementById('iconbox'); if (ib) ib.style.backgroundImage = 'none';
      toast('عکس آیکون حذف شد');
    },
    pickClick: function () {
      stopClickSnd();
      pickFile('audio/*', function (d) { P.clickSound = d; save(); toast('صدای کلیک انتخاب شد؛ برای شنیدن ▶ پخش را بزنید'); });
    },
    rmClick: function () { stopClickSnd(); P.clickSound = ''; save(); toast('صدا حذف شد'); },
    playClick: function () {
      if (clickSnd) { stopClickSnd(); return; }
      if (!P.clickSound) return toast('صدایی انتخاب نشده');
      var a = new Audio(P.clickSound), b = document.getElementById('sndbtn');
      clickSnd = a;
      if (b) b.textContent = '⏸ توقف';
      a.onended = a.onerror = function () {
        if (clickSnd === a) clickSnd = null;
        var x = document.getElementById('sndbtn');
        if (x) x.textContent = '▶ پخش';
      };
      var pr = a.play();
      if (pr && pr.catch) pr.catch(function () { stopClickSnd(); toast('پخش صدا ممکن نشد'); });
    },
    pickBg: function () { pickFile('image/*', function (d) { P.look2.bgImage = d; save(); document.getElementById('bgbox').style.backgroundImage = 'url(' + d + ')'; }); },
    rmBg: function () { P.look2.bgImage = ''; save(); go('look'); },

    addSub: function (id) { selChapter = id; openNodes[id] = true; api.addChapter(true); },
    addChapter: function (sub) {
      ask(sub ? 'عنوان زیر سرفصل' : 'عنوان سرفصل جدید', 'سرفصل جدید', function (t) {
        var ubc = chapsSnap();
        var sel = chap(selChapter);
        /* حداکثر دو سطح: اگر خودِ انتخابی زیرفصل است، زیرفصل تازه خواهر/برادرش می شود */
        var parent = sub ? (sel && sel.parent != null ? sel.parent : (sel ? sel.id : null)) : null;
        var c = { id: uid++, parent: parent, title: t, html: '<p></p>', locked: false, password: '', enc: null };
        P.chapters.push(c); selChapter = c.id;
        if (parent) openNodes[parent] = true;        /* والد به صورت خودکار باز شود */
        save(); curTab === tabIndex('content') ? w2() : go('content'); toast('سرفصل افزوده شد');
        pushChapsUndo(ubc);
      });
    },
    renChapter: function () {
      var c = chap(selChapter); if (!c) return;
      ask('تغییر نام سرفصل', c.title, function (t) { var ubc = chapsSnap(); c.title = t; save(); w2(); pushChapsUndo(ubc); });
    },
    delChapter: function () {
      var c = chap(selChapter); if (!c) return;
      var kidsCount = descendants(c.id).length;
      maybeConfirm('حذف سرفصل', '«' + c.title + '»' + (kidsCount ? ' با ' + faNum(kidsCount) + ' زیرفصل' : '') + ' حذف شود؟', function () {
        var ubc = chapsSnap();
        var kill = [c.id].concat(descendants(c.id));
        P.chapters = P.chapters.filter(function (x) { return kill.indexOf(x.id) < 0; });
        selChapter = P.chapters.length ? P.chapters[0].id : null; save(true); w2();
        toast('حذف شد (' + faNum(kill.length) + ' سرفصل)');
        pushChapsUndo(ubc);
      }, true);
    },
    moveChapter: function (d) {
      var c = chap(selChapter); if (!c) return;
      /* جابه جایی فقط میان خواهر و برادرهای هم سطح؛ زیرمجموعه ها خودبه خود همراه می مانند */
      var sib = P.chapters.filter(function (x) { return x.parent === c.parent || (x.parent == null && c.parent == null); });
      var si = sib.indexOf(c), ni = si + d;
      if (ni < 0 || ni >= sib.length) return;
      var ubc = chapsSnap();
      var other = sib[ni];
      var ci = P.chapters.indexOf(c), oi = P.chapters.indexOf(other);
      P.chapters[ci] = other; P.chapters[oi] = c;
      save(true); w2(); pushChapsUndo(ubc);
    },
    lockChapter: function () {
      var c = chap(selChapter); if (!c) return;
      if (c.locked && c.enc) {
        ask('قفل سرفصل رمزنگاری‌شده', '', function (p) {
          if (!wcrypto()) { alertBox('رمزگشایی ممکن نیست', 'این نسخه ی اندروید WebCrypto ندارد؛ این پروژه را روی نسخه ی جدیدتر باز کنید.'); return; }
          busy(true, 'در حال رمزگشایی سرفصل...');
          decBackup(c.enc, p).then(function (plain) {
            c.html = plain; c.enc = null; c.locked = false; c.password = '';
            save(true); busy(false); w2(); toast('قفل واقعی برداشته شد؛ سرفصل رمزگشایی شد');
          }).catch(function () { busy(false); toast('رمز سرفصل نادرست است'); });
        }, 'برای ویرایش دوباره، رمز همین سرفصل را وارد کنید. متن سرفصل در فایل پروژه به‌صورت رمزنگاری‌شده ذخیره شده است.');
        return;
      }
      if (c.locked) { c.locked = false; c.password = ''; c.enc = null; save(); w2(); toast('قفل نمایشی سرفصل برداشته شد'); return; }
      dialog('قفل سرفصل',
        '<p class="hint">نوع قفل را انتخاب کنید:<br><b>رمزنگاری واقعی (پیشنهادی):</b> متن سرفصل با AES-GCM و رمز شما رمزنگاری می‌شود و رمز در هیچ فایلی ذخیره نمی‌شود. فقط در خروجی کتاب (APK/HTML تکی/PWA/iOS/Windows) باز می‌شود و در EPUB/DOCX/متن خالی می‌ماند. برای ویرایش دوباره باید همین رمز را وارد کنید.<br><b>قفل نمایشی:</b> فقط هنگام باز کردن سرفصل در کتاب رمز پرسیده می‌شود؛ اما رمز و متن داخل فایل کتاب قابل مشاهده‌اند و با مشاهده‌ی سورس کتاب دور زده می‌شود. با همه‌ی خروجی‌ها سازگار است.</p>' +
        '<div class="fwrap"><label><input type="radio" name="lockmode" value="real" checked> رمزنگاری واقعی (پیشنهادی)</label><br><label><input type="radio" name="lockmode" value="visual"> قفل نمایشی (سازگار با همه خروجی‌ها)</label>' +
        '<input id="chappw" type="password" placeholder="رمز این سرفصل (حداقل ۴ نویسه)"><small class="ferr" id="chappwerr"></small></div>', [
        { t: 'انصراف' },
        { t: 'اعمال قفل', cls: 'primary', fn: function (mk) {
            var inp = mk.querySelector('#chappw'), pw = (inp.value || '').trim(), er = mk.querySelector('#chappwerr');
            var modeEl = mk.querySelector('input[name="lockmode"]:checked'), mode = modeEl ? modeEl.value : 'real';
            if (pw.length < 4) { er.textContent = 'رمز باید دست‌کم ۴ نویسه باشد'; inp.classList.add('shake'); setTimeout(function () { inp.classList.remove('shake'); }, 400); return false; }
            if (mode === 'real') {
              if (!wcrypto()) { er.textContent = 'در این نسخه WebCrypto در دسترس نیست؛ قفل نمایشی انتخاب کنید.'; return false; }
              busy(true, 'در حال رمزنگاری سرفصل...');
              encBackup(c.html || '', pw).then(function (enc) {
                c.enc = enc; c.html = ''; c.password = ''; c.locked = true;
                save(true); busy(false); w2(); toast('سرفصل با رمزنگاری واقعی قفل شد');
              }).catch(function () { busy(false); alertBox('خطا در رمزنگاری', 'رمزنگاری این سرفصل انجام نشد.'); });
            } else {
              c.enc = null; c.locked = true; c.password = pw; save(); w2(); toast('قفل نمایشی سرفصل اعمال شد');
            }
          } }
      ]);
    },
    clearFmt: function () { cmd('removeFormat'); },
    /* اعمال قالب کامل آماده؛ stay=view یعنی در همان تب پیش نمایش تازه شود */
    applyTemplate: function (i) {
      var t = TEMPLATES[i]; if (!t) return;
      Object.keys(t.look).forEach(function (k) { P.look[k] = t.look[k]; });
      P.menuStyle = t.menuStyle;
      P.look2.bgImage = t.img || ''; /* قالب تصویری: زمینه تصویر؛ قالب رنگی: بدون تصویر */
      save(true); go('look');
      toast('قالب «' + t.n + '» اعمال شد');
    },
    /* حذف دستی بخش انتخاب شده ی ویرایشگر (عکس/فیلم/صدا/PDF/پیوست) — فقط همان بخش، نه کل صفحه */
    deleteBlock: function () {
      if (!selBlk) { toast('اول روی عکس یا رسانه مورد نظر بزنید'); return; }
      var rich = document.getElementById('rich');
      if (!rich || !rich.contains(selBlk) || selBlk === rich) { blkBarHide(); toast('این بخش دیگر در متن نیست'); return; }
      var ub = snapChap();
      lastRemoved = { node: selBlk, parent: selBlk.parentNode, next: selBlk.nextSibling, rich: rich };
      selBlk.classList.remove('selblk');
      selBlk.remove();
      selBlk = null;
      sync();
      pushHtmlUndo(ub);
      blkBar('undo');
      toast('حذف شد؛ در صورت پشیمانی «بازگردانی» را بزنید');
    },
    undoBlock: function () {
      if (!lastRemoved || !lastRemoved.node) { blkBarHide(); return; }
      try {
        if (lastRemoved.parent && lastRemoved.parent.parentNode) lastRemoved.parent.insertBefore(lastRemoved.node, lastRemoved.next);
        else lastRemoved.rich.appendChild(lastRemoved.node);
        sync();
        toast('بازگردانی شد');
      } catch (e) { toast('بازگردانی ممکن نشد'); }
      lastRemoved = null;
      blkBarHide();
    },
    /* ویرایش رسانه ی انتخاب شده: عرض/تراز تصویر و فیلم، تکرار/پخش خودکار صدا، عنوان PDF و پیوست */
    editBlock: function () {
      if (!selBlk) { toast('اول روی رسانه مورد نظر بزنید'); return; }
      var b = selBlk, tag = (b.tagName || '').toUpperCase();
      if (b.classList && b.classList.contains('bk-item')) {
        var inner = b.querySelector('img, video, audio, iframe');
        if (inner) { b = inner; tag = (b.tagName || '').toUpperCase(); }
      }
      function segW(cur) {
        return '<select id="ed_w">' + [100, 75, 50, 35, 25].map(function (v) {
          return '<option value="' + v + '"' + (cur === v ? ' selected' : '') + '>' + v + '٪</option>';
        }).join('') + '</select>';
      }
      function segAl(cur) {
        return '<select id="ed_al">' + [['c', 'وسط چین'], ['r', 'راست چین'], ['l', 'چپ چین']].map(function (o) {
          var on = (o[0] === 'c' && (!cur || cur === 'c')) || o[0] === cur;
          return '<option value="' + o[0] + '"' + (on ? ' selected' : '') + '>' + o[1] + '</option>';
        }).join('') + '</select>';
      }
      function applySize(el, pct, al) {
        el.style.maxWidth = '100%';
        el.style.width = pct + '%';
        el.style.height = '';
        el.style.display = 'block';
        el.style.margin = '10px auto';
        if (al === 'r') el.style.margin = '10px 0 6px auto';
        if (al === 'l') el.style.margin = '10px auto 6px 0';
      }
      function curW(el) { return parseInt(el.style.width, 10) || 100; }
      function curAl(el) {
        if ((el.style.marginRight || 'auto') === '0') return 'r';
        if ((el.style.marginLeft || 'auto') === '0') return 'l';
        return 'c';
      }

      if (tag === 'IMG' || tag === 'VIDEO') {
        var isImg = tag === 'IMG';
        dialog('ویرایش ' + (isImg ? 'تصویر' : 'فیلم'),
          fld('عرض', segW(curW(b))) +
          fld('ترازبندی', segAl(curAl(b))) +
          (isImg
            ? fld('متن جایگزین (توضیح تصویر)', '<input id="ed_alt" value="' + esc(b.alt || '') + '">')
            : chk('پخش خودکار', 'id="ed_ap"', b.hasAttribute('autoplay')) +
              chk('تکرار شونده', 'id="ed_lp"', b.hasAttribute('loop'))) +
          '<p class="hint">پیش نمایش تغییرات همان لحظه در متن دیده می شود.</p>',
          [
            { t: 'انصراف' },
            {
              t: 'ذخیره', cls: 'primary', fn: function (mk) {
                applySize(b, +mk.querySelector('#ed_w').value, mk.querySelector('#ed_al').value);
                if (isImg) b.alt = mk.querySelector('#ed_alt').value;
                else {
                  if (mk.querySelector('#ed_ap').checked) b.setAttribute('autoplay', ''); else b.removeAttribute('autoplay');
                  if (mk.querySelector('#ed_lp').checked) b.setAttribute('loop', ''); else b.removeAttribute('loop');
                }
                sync(); blkBarHide(); toast('ذخیره شد');
              }
            }
          ]);
      } else if (tag === 'AUDIO') {
        dialog('ویرایش موزیک',
          fld('عنوان نمایشی', '<input id="ed_ti" value="' + esc(b.title || '') + '">', 'هنگام نگه داشتن انگشت روی پخش کننده نمایش داده می شود') +
          chk('پخش خودکار', 'id="ed_ap"', b.hasAttribute('autoplay')) +
          chk('تکرار شونده', 'id="ed_lp"', b.hasAttribute('loop')),
          [
            { t: 'انصراف' },
            {
              t: 'ذخیره', cls: 'primary', fn: function (mk) {
                b.title = mk.querySelector('#ed_ti').value;
                if (mk.querySelector('#ed_ap').checked) b.setAttribute('autoplay', ''); else b.removeAttribute('autoplay');
                if (mk.querySelector('#ed_lp').checked) b.setAttribute('loop', ''); else b.removeAttribute('loop');
                sync(); blkBarHide(); toast('ذخیره شد');
              }
            }
          ]);
      } else if (b.classList && b.classList.contains('bk-pdf')) {
        var hd = b.querySelector('.bk-pdf-h');
        dialog('ویرایش بلوک PDF',
          fld('عنوان بلوک', '<input id="ed_ti" value="' + esc(hd ? hd.textContent.replace(/ — \d+ صفحه$/, '') : '') + '">'),
          [
            { t: 'انصراف' },
            {
              t: 'ذخیره', cls: 'primary', fn: function (mk) {
                if (hd) hd.textContent = mk.querySelector('#ed_ti').value + ' — ' + b.querySelectorAll('.bk-pdf-p').length + ' صفحه';
                sync(); blkBarHide(); toast('ذخیره شد');
              }
            }
          ]);
      } else if (tag === 'A' || (b.classList && b.classList.contains('bk-file'))) {
        var sm = b.querySelector('small');
        dialog('ویرایش پیوست',
          fld('نام نمایشی فایل', '<input id="ed_ti" value="' + esc(b.textContent.replace(/^📎\s*/, '').replace(/\s*\(.*\)$/, '').trim()) + '">'),
          [
            { t: 'انصراف' },
            {
              t: 'ذخیره', cls: 'primary', fn: function (mk) {
                b.innerHTML = '📎 ' + esc(mk.querySelector('#ed_ti').value) + (sm ? ' ' + sm.outerHTML : '');
                sync(); blkBarHide(); toast('ذخیره شد');
              }
            }
          ]);
      } else if (tag === 'TABLE') {
        dialog('ویرایش جدول',
          '<p class="hint" style="margin-top:0">عملیات روی همان جدول انتخاب شده؛ دیالوگ باز می ماند تا همه را انجام دهید.</p>' +
          '<div class="rowx" style="flex-wrap:wrap;gap:6px">' +
          '<button class="btn sm" onclick="app.tableOp(\'r+\')">+ سطر</button>' +
          '<button class="btn sm" onclick="app.tableOp(\'r-\')">- سطر</button>' +
          '<button class="btn sm" onclick="app.tableOp(\'c+\')">+ ستون</button>' +
          '<button class="btn sm" onclick="app.tableOp(\'c-\')">- ستون</button>' +
          '<button class="btn sm" onclick="app.tableOp(\'mg\')" title="ادغام خانه ی انتخابی با خانه ی کنارش">ادغام</button>' +
          '<button class="btn sm" onclick="app.tableOp(\'sp\')" title="تفکیک خانه ی ادغام شده">تفکیک</button>' +
          '<button class="btn sm" onclick="app.tableOp(\'hd\')">سربرگ روشن/خاموش</button>' +
          '<button class="btn sm" onclick="app.tableOp(\'hbg\')">رنگ سربرگ</button>' +
          '</div><p class="hint">متن خانه ها مستقیم در جدول نوشته می شود.</p>',
          [{ t: 'پایان', cls: 'primary', fn: function () { blkBarHide(); } }]);
      } else if (b.classList && b.classList.contains('bk-quiz')) {
        var ty2 = b.getAttribute('data-ty'), a2 = b.getAttribute('data-a') || '';
        try { a2 = decodeURIComponent(a2); } catch (e) { }
        var qEl2 = b.querySelector('.qq');
        dialog('ویرایش آزمون',
          fld('سؤال', '<input id="eq_q" value="' + esc(qEl2 ? qEl2.textContent : '') + '">') +
          fld('پاسخ درست' + (ty2 === 'mc' ? ' (شماره ی گزینه: ۰ تا ۳)' : ty2 === 'tf' ? ' (۱=درست، ۰=غلط)' : ty2 === 'cloze' ? ' (با | جدا شود)' : ''), '<input id="eq_a" value="' + esc(a2) + '">') +
          (ty2 === 'mc' ? '<p class="hint">گزینه ها را در خود متن ویرایشگر تغییر دهید.</p>' : ''),
          [{ t: 'انصراف' }, { t: 'ذخیره', cls: 'primary', fn: function (mk) {
            if (qEl2) qEl2.textContent = mk.querySelector('#eq_q').value;
            var va = mk.querySelector('#eq_a').value;
            if (ty2 !== 'mc' && ty2 !== 'tf') va = encodeURIComponent(va);
            b.setAttribute('data-a', va);
            sync(); blkBarHide(); toast('آزمون به روز شد');
          } }]);
      } else {
        toast('این بخش فقط قابل حذف است');
      }
    },
    /* ===== جدول ===== */
    insTable: function () {
      dialog('درج جدول',
        fld('تعداد سطر', '<input id="t_r" type="number" min="1" value="3">') +
        fld('تعداد ستون', '<input id="t_c" type="number" min="1" value="3">') +
        chk('سطر سربرگ داشته باشد', 'id="t_h"', true) +
        '<p class="hint">پس از درج، داخل خانه ها بنویسید؛ برای عملیات روی جدول (سطر/ستون/سربرگ) لبه ی جدول را لمس کنید و «ویرایش» را بزنید.</p>',
        [{ t: 'انصراف' }, { t: 'درج', cls: 'primary', fn: function (mk) {
          var r = Math.max(1, +mk.querySelector('#t_r').value || 3);
          var c = Math.max(1, +mk.querySelector('#t_c').value || 3);
          var hd = mk.querySelector('#t_h').checked;
          var h = '<table class="bk-table">';
          if (hd) { h += '<thead><tr>'; for (var j = 0; j < c; j++) h += '<th>سربرگ ' + faNum(j + 1) + '</th>'; h += '</tr></thead>'; }
          h += '<tbody>';
          for (var i = 0; i < r; i++) { h += '<tr>'; for (var k = 0; k < c; k++) h += '<td>&nbsp;</td>'; h += '</tr>'; }
          h += '</tbody></table><p><br></p>';
          insHTML(h);
          toast('جدول درج شد');
        } }]);
    },
    tableOp: function (op) {
      if (!selBlk || (selBlk.tagName || '').toUpperCase() !== 'TABLE') { toast('اول لبه ی جدول را لمس کنید'); return false; }
      var tb = selBlk, rows = [].slice.call(tb.rows);
      function cellsOf(r) { return [].slice.call(r.cells); }
      if (op === 'r+' && rows.length) {
        var r2 = document.createElement('tr');
        cellsOf(rows[rows.length - 1]).forEach(function () { var td = document.createElement(rows[rows.length - 1].parentNode.tagName === 'THEAD' ? 'th' : 'td'); td.innerHTML = '&nbsp;'; r2.appendChild(td); });
        (tb.tBodies[0] || tb).appendChild(r2);
      } else if (op === 'r-' && rows.length > 1) { rows[rows.length - 1].remove(); }
      else if (op === 'c+' && rows.length) {
        rows.forEach(function (r3) { var td = document.createElement(r3.parentNode && r3.parentNode.tagName === 'THEAD' ? 'th' : 'td'); td.innerHTML = '&nbsp;'; r3.appendChild(td); });
      } else if (op === 'c-') {
        var width = cellsOf(rows[0]).length;
        if (width > 1) rows.forEach(function (r4) { if (r4.cells.length > 1) r4.cells[r4.cells.length - 1].remove(); });
      } else if (op === 'hd') {
        if (tb.tHead) tb.removeChild(tb.tHead);
        else {
          var th = document.createElement('thead'), tr = rows[0].cloneNode(true);
          tr.querySelectorAll('td').forEach(function (td) { var nh = document.createElement('th'); nh.innerHTML = td.innerHTML; td.parentNode.replaceChild(nh, td); });
          th.appendChild(tr); rows[0].remove(); tb.insertBefore(th, tb.firstChild);
        }
      } else if (op === 'hbg') { tb.querySelectorAll('th').forEach(function (th2) { th2.style.background = '#dbe6f5'; }); }
      else if (op === 'mg') {
        if (!tblSelCell) { toast('اول داخل خانه ی جدول لمس کنید'); return false; }
        var row = tblSelCell.parentNode, cells = [].slice.call(row.cells), ix = cells.indexOf(tblSelCell);
        var nxt = cells[ix + 1];
        if (!nxt) { toast('خانه ی بعدی برای ادغام نیست'); return false; }
        tblSelCell.innerHTML += ' ' + nxt.innerHTML;
        tblSelCell.colSpan = (tblSelCell.colSpan || 1) + (nxt.colSpan || 1);
        nxt.remove(); sync();
      } else if (op === 'sp') {
        if (!tblSelCell || (tblSelCell.colSpan || 1) < 2) { toast('خانه ی ادغام شده ای انتخاب نشده'); return false; }
        var cs2 = tblSelCell.colSpan || 1; tblSelCell.colSpan = 1;
        for (var q = 1; q < cs2; q++) { var nt = document.createElement('td'); nt.innerHTML = '&nbsp;'; tblSelCell.parentNode.insertBefore(nt, tblSelCell.nextSibling); }
        sync();
      }
      sync(); toast('انجام شد');
      return false; /* دیالوگ باز بماند */
    },
    /* ===== پاورقی ===== */
    insFootnote: function () {
      ask('متن پاورقی', '', function (t) {
        if (!t.trim()) return;
        var c = chap(selChapter); if (!c) return;
        var tmp = document.createElement('div'); tmp.innerHTML = c.html || '';
        var n = tmp.querySelectorAll('sup.fn').length + 1;
        cmd('insertHTML', '<sup class="fn" data-txt="' + esc(t) + '" id="fnx-' + n + '">[' + faNum(n) + ']</sup>&nbsp;');
        rebuildFns();
        toast('پاورقی ' + faNum(n) + ' اضافه شد');
      }, 'شماره گذاری و فهرست پاورقی ها خودکار در انتهای سرفصل ساخته می شود');
    },
    /* ===== بلوک های آموزشی ===== */
    eduSheet: function () {
      sheet('بلوک های آموزشی و تعاملی',
        '<p class="hint" style="margin-top:0">این بلوک ها در ویرایشگر متن می مانند و در کتاب خروجی تعاملی می شوند (آزمون ها در کتاب خوان قابل پاسخ اند).</p>' +
        '<div class="grid">' +
        '<button class="tile" onclick="app.eduNote(\'tip\')"><i>💡</i><b>کادر نکته</b></button>' +
        '<button class="tile" onclick="app.eduNote(\'imp\')"><i>❗</i><b>کادر مهم</b></button>' +
        '<button class="tile" onclick="app.eduNote(\'ex\')"><i>📖</i><b>کادر مثال</b></button>' +
        '<button class="tile" onclick="app.eduNote(\'act\')"><i>🎯</i><b>فعالیت</b></button>' +
        '<button class="tile" onclick="app.eduQuiz(\'mc\')"><i>🔢</i><b>چهارگزینه ای</b></button>' +
        '<button class="tile" onclick="app.eduQuiz(\'tf\')"><i>✅</i><b>درست / غلط</b></button>' +
        '<button class="tile" onclick="app.eduQuiz(\'cloze\')"><i>✏️</i><b>جای خالی</b></button>' +
        '<button class="tile" onclick="app.eduQuiz(\'short\')"><i>💬</i><b>پاسخ کوتاه</b></button>' +
        '<button class="tile" onclick="app.eduFlash()"><i>🃏</i><b>فلش کارت</b></button>' +
        '<button class="tile" onclick="app.eduTimeline()"><i>🕐</i><b>خط زمانی</b></button>' +
        '<button class="tile" onclick="app.eduProgress()"><i>📊</i><b>نوار پیشرفت فصل</b></button>' +
        '<button class="tile" onclick="app.qrSheet()"><i>' + ic('qr', 22) + '</i><b>درج QR</b></button>' +
        '</div>');
    },
    eduNote: function (kind) {
      var names = { tip: 'نکته', imp: 'مهم', ex: 'مثال', act: 'فعالیت' };
      document.querySelectorAll('.mask').forEach(function (x) { x.remove(); });
      ask('متن ' + names[kind], '', function (t) {
        if (!t.trim()) return;
        insHTML('<div class="bk-note ' + kind + '"><b>' + names[kind] + '</b><p>' + esc(t) + '</p></div><p><br></p>');
      });
    },
    eduQuiz: function (ty) {
      document.querySelectorAll('.mask').forEach(function (x) { x.remove(); });
      if (ty === 'mc') {
        dialog('آزمون چهارگزینه ای',
          fld('سؤال', '<input id="q_q">') +
          [1, 2, 3, 4].map(function (i) { return fld('گزینه ی ' + faNum(i), '<input id="q_o' + i + '">'); }).join('') +
          fld('گزینه ی درست', '<div class="seg" id="q_ok">' + [1, 2, 3, 4].map(function (i) { return '<button data-k="' + (i - 1) + '"' + (i === 1 ? ' class="on"' : '') + '>' + faNum(i) + '</button>'; }).join('') + '</div>'),
          [{ t: 'انصراف' }, { t: 'درج', cls: 'primary', fn: function (mk) {
            var q = mk.querySelector('#q_q').value.trim(); if (!q) { toast('سؤال خالی است'); return false; }
            var ok = +(mk.querySelector('#q_ok .on') || mk.querySelector('#q_ok button')).dataset.k;
            var opts = [1, 2, 3, 4].map(function (i) { return mk.querySelector('#q_o' + i).value.trim(); });
            if (opts.some(function (o2) { return !o2; })) { toast('هر چهار گزینه را پر کنید'); return false; }
            insHTML('<div class="bk-quiz" data-ty="mc" data-a="' + ok + '"><p class="qq">' + esc(q) + '</p><ol>' + opts.map(function (o3) { return '<li>' + esc(o3) + '</li>'; }).join('') + '</ol></div><p><br></p>');
            toast('آزمون درج شد؛ پاسخ برای کتاب خروجی ذخیره شد');
          } }]);
        document.querySelectorAll('#q_ok button').forEach(function (b) {
          b.onclick = function () { document.querySelectorAll('#q_ok button').forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); };
        });
      } else if (ty === 'tf') {
        dialog('سؤال درست / غلط',
          fld('جمله', '<input id="q_q">') +
          fld('پاسخ درست', '<div class="seg" id="q_ok"><button data-k="1" class="on">درست</button><button data-k="0">غلط</button></div>'),
          [{ t: 'انصراف' }, { t: 'درج', cls: 'primary', fn: function (mk) {
            var q = mk.querySelector('#q_q').value.trim(); if (!q) { toast('جمله خالی است'); return false; }
            var ok = mk.querySelector('#q_ok .on').dataset.k;
            insHTML('<div class="bk-quiz" data-ty="tf" data-a="' + ok + '"><p class="qq">' + esc(q) + '</p><ol><li>درست</li><li>غلط</li></ol></div><p><br></p>');
          } }]);
        document.querySelectorAll('#q_ok button').forEach(function (b) {
          b.onclick = function () { document.querySelectorAll('#q_ok button').forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); };
        });
      } else if (ty === 'cloze') {
        dialog('آزمون جای خالی',
          fld('متن با جای خالی', '<textarea id="q_q" rows="4" placeholder="مثال: پایتخت ایران [تهران] است."></textarea>', 'جای خالی ها را داخل کروشه [پاسخ] بگذارید') ,
          [{ t: 'انصراف' }, { t: 'درج', cls: 'primary', fn: function (mk) {
            var q = mk.querySelector('#q_q').value; if (!q.trim()) { toast('متن خالی است'); return false; }
            var answers = [];
            var m, re = /\[([^\]]+)\]/g, parts = [], last = 0;
            while ((m = re.exec(q))) { parts.push(q.slice(last, m.index)); answers.push(m[1]); last = m.index + m[0].length; }
            parts.push(q.slice(last));
            if (!answers.length) { toast('حداقل یک [پاسخ] داخل کروشه بگذارید'); return false; }
            var h = '<div class="bk-quiz" data-ty="cloze" data-a="' + esc(encodeURIComponent(answers.join('|'))) + '"><p class="qq">' +
              parts.map(function (p2, i2) { return esc(p2) + (i2 < answers.length ? ' <input class="clz" placeholder="؟"> ' : ''); }).join('') + '</p></div><p><br></p>';
            insHTML(h);
          } }]);
      } else {
        dialog('پاسخ کوتاه',
          fld('سؤال', '<input id="q_q">') + fld('پاسخ درست', '<input id="q_a">'),
          [{ t: 'انصراف' }, { t: 'درج', cls: 'primary', fn: function (mk) {
            var q = mk.querySelector('#q_q').value.trim(), a = mk.querySelector('#q_a').value.trim();
            if (!q || !a) { toast('سؤال و پاسخ را پر کنید'); return false; }
            insHTML('<div class="bk-quiz" data-ty="short" data-a="' + esc(encodeURIComponent(a)) + '"><p class="qq">' + esc(q) + '</p><p class="shz-w"><input class="shz" placeholder="پاسخ شما"></p></div><p><br></p>');
          } }]);
      }
    },
    eduFlash: function () {
      document.querySelectorAll('.mask').forEach(function (x) { x.remove(); });
      dialog('فلش کارت',
        fld('روی کار (پرسش)', '<input id="f_a">') + fld('پشت کار (پاسخ)', '<input id="f_b">') +
        '<p class="hint">در کتاب خروجی، با هر لمس کار برمی گردد و پاسخ پیدا می شود.</p>',
        [{ t: 'انصراف' }, { t: 'درج', cls: 'primary', fn: function (mk) {
          var a = mk.querySelector('#f_a').value.trim(), b = mk.querySelector('#f_b').value.trim();
          if (!a || !b) { toast('هر دو سمت را پر کنید'); return false; }
          insHTML('<div class="bk-cardq"><div class="f">' + esc(a) + '</div><div class="b">' + esc(b) + '</div></div><p><br></p>');
        } }]);
    },
    /* ===== QR ===== */
    qrSheet: function () {
      sheet('درج کد QR (کاملاً آفلاین)',
        fld('متن یا نشانی', '<textarea id="qr_t" rows="3" placeholder="https://... یا هر متن کوتاه"></textarea>', 'حداکثر حدود ۱۰۰ نویسه فارسی یا ۱۰۶ نویسه لاتین') +
        '<div class="rowx" style="margin:10px 0"><button class="btn primary" id="qr_mk">ساخت کد</button><button class="btn" id="qr_ins" disabled>درج در متن</button><button class="btn" id="qr_dl" disabled>ذخیره PNG</button></div>' +
        '<div id="qr_pv" style="text-align:center;padding:10px;min-height:80px"></div>');
      var last = null;
      document.getElementById('qr_mk').onclick = function () {
        var t = document.getElementById('qr_t').value.trim();
        var png = qrPng(t, 7);
        if (!png) { toast('متن برای QR طولانی است'); return; }
        last = png;
        document.getElementById('qr_pv').innerHTML = '<img src="' + png + '" style="width:170px;height:170px;image-rendering:pixelated">';
        document.getElementById('qr_ins').disabled = false;
        document.getElementById('qr_dl').disabled = false;
      };
      document.getElementById('qr_ins').onclick = function () {
        if (!last) return;
        insHTML('<figure class="bk-item"><img src="' + last + '" style="max-width:45%;margin:0 auto" alt="کد QR"></figure>');
        document.querySelectorAll('.mask').forEach(function (x) { x.remove(); });
        toast('کد QR درج شد');
      };
      document.getElementById('qr_dl').onclick = function () {
        if (!last) return;
        dl(dataURLtoBlob(last), 'qr.png');
      };
    },
    /* ===== مدیریت رسانه ها ===== */
    fontsSheet: function () {
      function render() {
        var box = document.getElementById('fn_list'); if (!box) return;
        box.innerHTML = (P.fonts || []).length ? P.fonts.map(function (f, i) {
          return '<div class="lib"><span style="font-family:\'uf-' + esc(f.n) + '\';font-size:18px">الف</span><div style="flex:1"><b>' + esc(f.n) + '</b><small>' + faNum(Math.round(f.d.length * 0.75 / 1024)) + ' کیلوبایت</small></div>' +
            '<span class="rowx"><button class="btn sm danger" data-i="' + i + '">حذف</button></span></div>';
        }).join('') : '<div class="empty">' + ic('font', 30) + '<p>فونتی اضافه نشده؛ فایل TTF یا OTF را از پوشه ی فونت های گوشی انتخاب کنید</p></div>';
        box.querySelectorAll('[data-i]').forEach(function (b) {
          b.onclick = function () {
            var f = P.fonts[+b.dataset.i];
            maybeConfirm('حذف فونت', 'فونت «' + f.n + '» حذف شود؟ (اگر همین حالا در تنظیمات ظاهر انتخاب شده، فونت به Tahoma برمی گردد)', function () {
              P.fonts.splice(+b.dataset.i, 1);
              if (P.look.font === f.n) P.look.font = 'Tahoma';
              save(); render();
              if (curTab === tabIndex('look')) go('look');
            }, true);
          };
        });
      }
      sheet('فونت های کتاب',
        '<p class="hint" style="margin-top:0">بدون محدودیت تعداد؛ در تنظیمات «ظاهر» قابل انتخاب اند و در کتاب خروجی و چاپ/PDF همراه کتاب می آیند. فقط از فونت هایی استفاده کنید که مجوز استفاده دارند.</p>' +
        '<button class="btn primary block" onclick="app.addFont()" style="margin-bottom:10px">' + ic('font', 16) + ' افزودن فونت (TTF/OTF)</button><div id="fn_list"></div>');
      render();
    },
    addFont: function () {
      pickFile('.ttf,.otf,font/ttf,font/otf', function (d, f) {
        /* بدون سقف حجم — فونت هر اندازه ای پذیرفته می شود */
        var n = String(f.name || 'فونت').replace(/\.(ttf|otf)$/i, '');
        if (P.fonts.some(function (x) { return x.n === n; })) n = n + '-۲';
        P.fonts.push({ n: n, d: d }); save();
        registerUserFonts();
        var box = document.getElementById('fn_list');
        if (box) api.fontsSheet2();
        toast('فونت «' + n + '» اضافه شد؛ از تنظیمات ظاهر انتخابش کنید');
      });
    },
    fontsSheet2: function () { var b2 = document.querySelector('.mask .sh'); if (b2) { document.querySelectorAll('.mask').forEach(function (x) { x.remove(); }); api.fontsSheet(); } },
    /* ===== صفحه بندی و چاپ ===== */
    pageSheet: function () {
      var pg = P.page || (P.page = { size: 'a4', w: 210, h: 297, mt: 20, mr: 15, mb: 20, ml: 15, header: '', footer: '', pnum: true }), st = P.styles || (P.styles = { h1: 26, h2: 20, body: 15, bodyLH: 1.9 });
      sheet('صفحه آرایی و چاپ',
        '<div class="frow"><div class="fc">' +
        fld('قطع صفحه', '<select id="pg_s">' + PAGE_SIZES.map(function (x) { return '<option value="' + x[0] + '"' + (pg.size === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select>') +
        fld('عرض سفارشی (میلی متر)', '<input id="pg_w" type="number" value="' + pg.w + '">') +
        fld('ارتفاع سفارشی (میلی متر)', '<input id="pg_h" type="number" value="' + pg.h + '">') +
        fld('حاشیه بالا', '<input id="pg_mt" type="number" value="' + pg.mt + '">') +
        fld('حاشیه پایین', '<input id="pg_mb" type="number" value="' + pg.mb + '">') +
        fld('حاشیه راست', '<input id="pg_mr" type="number" value="' + pg.mr + '">') +
        fld('حاشیه چپ', '<input id="pg_ml" type="number" value="' + pg.ml + '">') +
        fld('سربرگ صفحات', '<input id="pg_hd" value="' + esc(pg.header) + '" placeholder="خالی = عنوان کتاب">') +
        fld('پابرگ صفحات', '<input id="pg_ft" value="' + esc(pg.footer) + '">') +
        chk('شماره گذاری صفحات', 'id="pg_pn"', pg.pnum) +
        '</div><div class="fc">' +
        '<h4 style="margin:4px 0 6px">اندازه های متن (چاپ)</h4>' +
        fld('متن بدنه (px)', '<input id="st_b" type="number" value="' + st.body + '">') +
        fld('فاصله خطوط', '<input id="st_lh" type="number" step="0.1" value="' + st.bodyLH + '">') +
        fld('عنوان فصل (px)', '<input id="st_h1" type="number" value="' + st.h1 + '">') +
        fld('عنوان بخش (px)', '<input id="st_h2" type="number" value="' + st.h2 + '">') +
        fld('زیرعنوان (px)', '<input id="st_h3" type="number" value="' + st.h3 + '">') +
        fld('نقل قول (px)', '<input id="st_q" type="number" value="' + st.quote + '">') +
        fld('زیرنویس تصویر (px)', '<input id="st_c" type="number" value="' + st.caption + '">') +
        fld('پاورقی (px)', '<input id="st_f" type="number" value="' + st.footnote + '">') +
        '</div></div>' +
        '<div class="rowx" style="margin-top:10px">' +
        '<button class="btn primary" onclick="app.previewPrint()">پیش نمایش چاپی</button>' +
        '<button class="btn" onclick="app.printBook()">چاپ / ذخیره PDF</button></div>');
      function bind(id, set) {
        var n = document.getElementById(id); if (!n) return;
        n.onchange = n.oninput = function () { set(this.value); save(); };
      }
      bind('pg_s', function (v) { pg.size = v; });
      bind('pg_w', function (v) { pg.w = +v || 210; });
      bind('pg_h', function (v) { pg.h = +v || 297; });
      bind('pg_mt', function (v) { pg.mt = +v || 0; });
      bind('pg_mb', function (v) { pg.mb = +v || 0; });
      bind('pg_mr', function (v) { pg.mr = +v || 0; });
      bind('pg_ml', function (v) { pg.ml = +v || 0; });
      bind('pg_hd', function (v) { pg.header = v; });
      bind('pg_ft', function (v) { pg.footer = v; });
      var pn = document.getElementById('pg_pn'); if (pn) pn.onchange = function () { pg.pnum = this.checked; save(); };
      bind('st_b', function (v) { st.body = +v || 15; });
      bind('st_lh', function (v) { st.bodyLH = +v || 1.9; });
      bind('st_h1', function (v) { st.h1 = +v || 24; });
      bind('st_h2', function (v) { st.h2 = +v || 19; });
      bind('st_h3', function (v) { st.h3 = +v || 16; });
      bind('st_q', function (v) { st.quote = +v || 14; });
      bind('st_c', function (v) { st.caption = +v || 12; });
      bind('st_f', function (v) { st.footnote = +v || 11; });
    },
    previewPrint: function () {
      busy(true, 'در حال صفحه بندی ...');
      setTimeout(function () {
        var r;
        try { r = buildPrintDoc(P); } catch (e) { busy(false); alertBox('خطا در صفحه بندی', e.message); return; }
        busy(false);
        sheet('پیش نمایش چاپی — ' + faNum(r.pages) + ' صفحه',
          '<p class="hint" style="margin-top:0">فهرست مطالب و شماره صفحات خودکار ساخته شده اند. برای PDF، «چاپ / ذخیره PDF» را بزنید و چاپگر «Save as PDF» را انتخاب کنید.</p>' +
          '<iframe id="prv_fr" sandbox="allow-scripts allow-modals" style="width:100%;height:64vh;border:1px solid var(--line);border-radius:10px;background:#fff"></iframe>');
        var fr = document.getElementById('prv_fr');
        if (fr) fr.srcdoc = r.html;
      }, 60);
    },
    printBook: function () {
      validateSheet(function () {
        busy(true, 'در حال آماده سازی چاپ ...');
        setTimeout(function () {
          var r;
          try { r = buildPrintDoc(P); } catch (e) { busy(false); alertBox('خطا در صفحه بندی', e.message); return; }
          busy(false);
          if (window.AndroidBridge && (AndroidBridge.printHtmlXfer || AndroidBridge.printHtml)) {
            if (AndroidBridge.printHtmlXfer) { xferSend(r.html); AndroidBridge.printHtmlXfer(String(P.title || P.name || 'کتاب')); }
            else AndroidBridge.printHtml(r.html, P.title || P.name || 'کتاب');
            toast('پنجره ی چاپ باز شد؛ برای PDF گزینه ی «Save as PDF» را انتخاب کنید');
          } else {
            dl(new Blob([r.html], { type: 'text/html' }), 'print-' + String(P.name).replace(/[^\w\u0600-\u06FF]+/g, '-') + '.html');
            toast('پرونده ی چاپی ذخیره شد (در اندروید، پنجره ی چاپ باز می شود)');
          }
        }, 60);
      });
    },
    /* ===== طراحی جلد ===== */
    coverSheet: function () {
      var cv = P.cover || (P.cover = { on: false, tpl: 0, bg: '', color: '#123a5e', ov: 0.35, title: '', sub: '', author: '', publisher: '' });
      function pv() {
        var box = document.getElementById('cov_pv'); if (!box) return;
        try {
        var d = pageDims(P.page);
        box.innerHTML = '<div style="position:relative;width:100%;aspect-ratio:' + d.w + '/' + d.h + ';overflow:hidden;border-radius:10px;box-shadow:var(--sh);' +
          (cv.bg ? 'background-image:url(\'' + cv.bg + '\');background-size:cover;background-position:center;' : 'background:' + cv.color + ';') + '">' +
          (cv.bg ? '<div style="position:absolute;inset:0;background:' + cv.color + ';opacity:' + (+cv.ov || 0) + '"></div>' : '') +
          coverInner(cv, 1123, 'px', P) + '</div>';
        } catch (e) { }
        box.classList.remove('pved'); void box.offsetWidth; box.classList.add('pved');
      }
      sheet('طراحی جلد کتاب',
        '<div id="cov_pv" style="max-width:230px;margin:2px auto 12px"></div>' +
        fld('قالب جلد', '<div class="seg" id="cv_t">' + ['کلاسیک', 'خط تزیینی', 'بالا چین', 'پایین چین', 'قاب دور', 'نوار پایین'].map(function (t, i) { return '<button data-t="' + i + '"' + (cv.tpl === i ? ' class="on"' : '') + '>' + t + '</button>'; }).join('') + '</div>') +
        fld('عنوان روی جلد', '<input id="cv_ti" value="' + esc(cv.title) + '" placeholder="خالی = عنوان کتاب">') +
        fld('زیرعنوان', '<input id="cv_su" value="' + esc(cv.sub) + '">') +
        fld('نویسنده روی جلد', '<input id="cv_au" value="' + esc(cv.author) + '" placeholder="خالی = تهیه کننده کتاب">') +
        fld('ناشر / متن پایین', '<input id="cv_pb" value="' + esc(cv.publisher) + '">') +
        fld('تصویر پس زمینه', '<div class="rowx"><button class="btn sm" id="cv_bg">انتخاب تصویر</button><button class="btn sm danger" id="cv_rmbg">حذف تصویر</button></div>') +
        fld('رنگ پوشش', '<input id="cv_cl" type="color" value="' + cv.color + '">') +
        fld('میزان پوشش رنگ', '<input id="cv_ov" type="range" min="0" max="0.9" step="0.05" value="' + (+cv.ov || 0.35) + '">') +
        chk('جلد در چاپ/PDF بیاید', 'id="cv_on"', cv.on) +
        '<div class="rowx"><button class="btn primary" id="cv_png">ذخیره ی تصویر جلد (PNG)</button></div>');
      function bind(id, fn) {
        var n = document.getElementById(id); if (!n) return;
        n.oninput = n.onchange = function () { fn(this.value); save(); pv(); };
      }
      document.querySelectorAll('#cv_t button').forEach(function (b) {
        b.onclick = function () { document.querySelectorAll('#cv_t button').forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); cv.tpl = +b.dataset.t; save(); pv(); };
      });
      bind('cv_ti', function (v) { cv.title = v; });
      bind('cv_su', function (v) { cv.sub = v; });
      bind('cv_au', function (v) { cv.author = v; });
      bind('cv_pb', function (v) { cv.publisher = v; });
      bind('cv_cl', function (v) { cv.color = v; });
      bind('cv_ov', function (v) { cv.ov = +v; });
      var on2 = document.getElementById('cv_on'); if (on2) on2.onchange = function () { cv.on = this.checked; save(); };
      document.getElementById('cv_bg').onclick = function () { pickFile('image/*', function (d) { cv.bg = d; save(); pv(); }); };
      document.getElementById('cv_rmbg').onclick = function () { cv.bg = ''; save(); pv(); };
      document.getElementById('cv_png').onclick = function () { coverPNG(cv, function (png) { dl(dataURLtoBlob(png), 'cover-' + String(P.name).replace(/[^\w\u0600-\u06FF]+/g, '-') + '.png'); }); };
      pv();
    },
    eduTimeline: function () {
      document.querySelectorAll('.mask').forEach(function (x) { x.remove(); });
      dialog('خط زمانی (زمان بندی رویدادها)',
        fld('عنوان خط زمانی', '<input id="tl_t" value="رویدادهای مهم">') +
        fld('رویدادها — هر خط: «سال | شرح»', '<textarea id="tl_l" rows="5" placeholder="۱۳۹۰ | آغاز پروژه\n۱۳۹۵ | انتشار نخستین کتاب"></textarea>'),
        [{ t: 'انصراف' }, { t: 'درج', cls: 'primary', fn: function (mk) {
          var tt = mk.querySelector('#tl_t').value || 'خط زمانی';
          var items = String(mk.querySelector('#tl_l').value || '').split('\n').map(function (ln) { return ln.trim(); }).filter(Boolean)
            .map(function (ln) { var p = ln.split('|'); return '<li><b>' + esc((p[0] || '').trim()) + '</b><span>' + esc((p[1] || '').trim()) + '</span></li>'; });
          if (!items.length) { toast('رویدادی ننوشتید'); return false; }
          insHTML('<div class="bk-tl"><b>' + esc(tt) + '</b><ol>' + items.join('') + '</ol></div><p><br></p>');
          toast('خط زمانی درج شد');
        } }]);
    },
    eduProgress: function () {
      document.querySelectorAll('.mask').forEach(function (x) { x.remove(); });
      dialog('نوار پیشرفت فصل',
        fld('عنوان/برچسب', '<input id="pg_t" value="پیشرفت این فصل">') +
        fld('درصد (۰ تا ۱۰۰)', '<input id="pg_v" type="number" min="0" max="100" value="50">'),
        [{ t: 'انصراف' }, { t: 'درج', cls: 'primary', fn: function (mk) {
          var t = mk.querySelector('#pg_t').value || 'پیشرفت';
          var v = Math.max(0, Math.min(100, +mk.querySelector('#pg_v').value || 0));
          insHTML('<div class="bk-prog" data-v="' + v + '"><i style="width:' + v + '%"></i><span>' + esc(t) + ' — ' + faNum(v) + '٪</span></div><p><br></p>');
          toast('نوار پیشرفت درج شد');
        } }]);
    },
    /* حالت تمرکز */
    focusMode: function () {
      var on = !document.body.classList.contains('focusmode');
      document.body.classList.toggle('focusmode', on);
      var old = document.getElementById('focbar');
      if (old) old.remove();
      if (on) {
        var bar = el('<div id="focbar">🎯 حالت تمرکز <b id="focbar-n"></b><span class="sp"></span><button class="btn sm">خروج</button></div>');
        bar.querySelector('button').onclick = function () { app.focusMode(); };
        document.body.appendChild(bar);
        toast('حالت تمرکز روشن شد — همه چیز به جز متن پنهان است');
      } else toast('حالت تمرکز خاموش شد');
      var rch = document.getElementById('rich'); if (rch && rch.oninput) { try { rch.oninput(); } catch (e) { } }
    },
    /* بررسی املا و نگارش فارسی */
    spellSheet: function () {
      var c = chap(selChapter);
      if (!c) { toast('سرفصلی انتخاب نشده'); return; }
      var txt = String(c.html || '');
      var plain = txt.replace(/<[^>]+>/g, ' ');
      var WRONG = {
        'بطور': 'به‌طور', 'بصورت': 'به‌صورت', 'بدونیش': 'بدونِ', 'حتی اگر': 'حتا', 'بسته به': 'بسته‌به',
        'میتوان': 'می‌توان', 'میتواند': 'می‌تواند', 'میکند': 'می‌کند', 'میشود': 'می‌شود', 'میاد': 'می‌آید',
        'نمیشود': 'نمی‌شود', 'نمیکند': 'نمی‌کند', 'بیشتر': 'بیش‌تر', 'کمتر': 'کم‌تر', 'بعضی': 'برخی',
        'چونکه': 'چون', 'در صورتی که': 'در صورتی که', 'شاید': 'شاید', 'معذالخواه': 'معذرت',
        'متاسفانه': 'متأسفانه', 'اساسا': 'اساساً', 'مثلا': 'مثلاً', 'قطعا': 'قطعاً', 'حتما': 'حتماً',
        'رسمی ها': 'رسمی‌ها', 'دوستان': 'دوستان', 'جمع بندی': 'جمع‌بندی', 'باز خوانی': 'بازخوانی',
        'نظر سنجی': 'نظرسنجی', 'سر مسیر': 'سرمسیر', 'به کمک': 'به‌کمک', 'هر چند': 'هرچند', 'هم چنین': 'همچنین',
        'با این حال': 'بااین‌حال', 'به علاوه': 'به‌علاوه', 'در ضمن': 'درضمن', 'گاهی اوقات': 'گاهی‌اوقات'
      };
      var findings = [];
      function cnt(re) { return (plain.match(re) || []).length; }
      var arY = cnt(/ي/g), arK = cnt(/ك/g);
      if (arY) findings.push(faNum(arY) + ' مورد حرف «ي» عربی (باید «ی» فارسی شود)');
      if (arK) findings.push(faNum(arK) + ' مورد حرف «ك» عربی (باید «ک» فارسی شود)');
      var dbl = cnt(/  +/g);
      if (dbl) findings.push(faNum(dbl) + ' مورد دو فاصله ی پشت سر هم');
      var spc = cnt(/ [,،؛؟!]/g);
      if (spc) findings.push(faNum(spc) + ' مورد فاصله ی اضافه پیش از نقطه/ویرگول');
      var mi = cnt(/می\s+[ا-ی]/g);
      if (mi) findings.push(faNum(mi) + ' مورد «می» جدا از فعل (احتمال نیاز به نیم‌فاصله)');
      var ha = cnt(/\sها\s|\sهای\s/g);
      if (ha) findings.push(faNum(ha) + ' مورد «ها/های» جدا (احتمال نیاز به نیم‌فاصله)');
      Object.keys(WRONG).forEach(function (w) {
        var n = plain.split(w).length - 1;
        if (n > 0 && w !== WRONG[w]) findings.push(faNum(n) + ' مورد «' + w + '» → «' + WRONG[w] + '»');
      });
      sheet('بررسی املا و نگارش — ' + (c.title || ''),
        (findings.length
          ? '<p class="hint" style="margin-top:0">یافته‌های این سرفصل:</p><ul class="spellist">' + findings.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul>'
          : '<div class="empty">' + ic('star', 30) + '<p>مورد نکته‌داری در این سرفصل یافت نشد 🎉</p></div>') +
        '<div class="rowx" style="margin-top:10px">' +
        '<button class="btn primary" id="sp_fix">اصلاح خودکار موارد امن</button>' +
        '<button class="btn" id="sp_mark">نشانه گذاری موارد مشکوک</button></div>' +
        '<p class="hint">اصلاح خودکار فقط موارد قطعی (حروف عربی، دو فاصله، «می» جدا) را درست می‌کند؛ نشانه‌گذاری صرفاً برای دیدن موارد است و هنگام ذخیره پاک می‌شود.</p>');
      document.getElementById('sp_fix').onclick = function () {
        var h = String(c.html || '');
        h = h.replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/  +/g, ' ');
        h = h.replace(/می\s+([ا-ی])/g, 'می‌$1');
        c.html = h; save(true); w2();
        document.querySelectorAll('.mask').forEach(function (x) { x.remove(); });
        toast('اصلاح خودکار انجام شد');
      };
      document.getElementById('sp_mark').onclick = function () {
        var h = String(c.html || '');
        Object.keys(WRONG).forEach(function (w) { h = h.split(w).join('<span class="spell-err">' + w + '</span>'); });
        var rch = document.getElementById('rich');
        if (rch) { rch.innerHTML = h; toast('موارد مشکوک علامت خوردند؛ با ذخیره، نشانه‌ها پاک می‌شوند'); }
      };
    },
    /* واردات Word / Markdown */
    importSheet: function () {
      sheet('واردات متن آماده',
        '<p class="hint" style="margin-top:0">متن یا کتاب آماده ی خود را بیاورید: Word (docx) با متن، تیتر، جدول و عکس — یا Markdown (md) — یا کتاب EPUB که به‌صورت پروژه‌ای تازه با سرفصل‌های خودش وارد می‌شود.</p>' +
        '<div class="rowx">' +
        '<button class="btn primary" onclick="app.importDocx()">📄 Word (docx)</button>' +
        '<button class="btn" onclick="app.importMd()">📝 Markdown</button></div>' +
        '<div class="rowx"><button class="btn" onclick="app.importEpub()">📚 کتاب EPUB (پروژه تازه)</button></div>');
    },
    importDocx: function () {
      if (!window.pako || !pako.inflateRaw) { toast('موتور باز کردن Word بارگذاری نشده'); return; }
      pickFileBin('application/vnd.openxmlformats-officedocument.wordprocessingml.document,.docx', function (buf) {
        busy(true, 'در حال خواندن فایل Word ...');
        setTimeout(function () {
          try {
            var html = sanitizeHtml(docxToHtmlFull(new Uint8Array(buf))); /* پاک‌سازی هنگام Import */
            if (!html) throw new Error('empty');
            var ch = { id: uid++, parent: null, title: 'وارد‌شده از Word', html: html };
            P.chapters.push(ch); selChapter = ch.id; save(true);
            busy(false); go('content'); w2();
            toast('متن Word در سرفصل تازه درج شد');
          } catch (e) {
            busy(false);
            alertBox('خطا در باز کردن Word', 'این فایل docx قابل خواندن نیست یا محتوای متنی ندارد. فایل را در Word با فرمت docx ذخیره و دوباره امتحان کنید.');
          }
        }, 60);
      });
    },
    importMd: function () {
      pickFile('.md,.markdown,text/plain,text/markdown', function (d) {
        try {
          var txt = new TextDecoder().decode(dataURLtoU8(d));
          if (!txt.trim()) { toast('فایل خالی است'); return; }
          var html = sanitizeHtml(mdToHtml(txt)); /* پاک‌سازی هنگام Import */
          var ch = { id: uid++, parent: null, title: 'وارد‌شده از Markdown', html: html };
          P.chapters.push(ch); selChapter = ch.id; save(true);
          go('content'); w2();
          toast('متن Markdown در سرفصل تازه درج شد');
        } catch (e) { alertBox('خطا', 'فایل Markdown خوانده نشد'); }
      });
    },
    importEpub: function () {
      if (!window.pako || !pako.inflateRaw) { toast('موتور باز کردن EPUB بارگذاری نشده'); return; }
      pickFileBin('.epub,application/epub+zip', function (buf) {
        busy(true, 'در حال خواندن کتاب EPUB ...');
        setTimeout(function () {
          try {
            var res = epubToChapters(new Uint8Array(buf));
            flush();
            var a = all(), base = String(res.title || 'کتاب EPUB').slice(0, 60), nm = base, k = 2;
            while (a[nm]) { nm = base + ' (' + k + ')'; k++; }
            var proj = blank(nm);
            proj.title = res.title || nm;
            if (res.author) proj.author = res.author;
            proj.desc = 'واردشده از فایل EPUB';
            proj.chapters = res.chapters.map(function (c, idx) {
              return { id: idx + 1, parent: null, title: c.title || ('فصل ' + (idx + 1)), html: c.html };
            });
            proj.created = proj.updated = Date.now();
            proj.misc.bookPkg = newBookPkg();
            proj.misc.bookVer = 1;
            projMergeSave(proj);
            P = proj;
            uid = proj.chapters.length + 1;
            selChapter = proj.chapters.length ? 1 : null;
            save(true); busy(false); go('content'); w2();
            toast('کتاب EPUB وارد شد: ' + faNum(proj.chapters.length) + ' سرفصل');
          } catch (e) {
            busy(false);
            alertBox('خطا در باز کردن EPUB', 'این فایل EPUB قابل خواندن نیست یا محتوای متنی ندارد. یک فایل EPUB استاندارد را دوباره امتحان کنید.');
          }
        }, 60);
      });
    },
    /* چاپ / ذخیره ی PDF */
    printPdf: function () {
      flush();
      var d = buildPrintDoc(P);
      var html = d && d.html ? d.html : String(d || '');
      if (window.AndroidBridge && AndroidBridge.print) {
        var r = AndroidBridge.print(b64of(html), String(P.title || P.name || 'book'));
        toast(r === 'ok' ? 'صفحه ی چاپ باز شد — «ذخیره به PDF» را انتخاب کنید' : 'چاپ باز نشد');
      } else {
        var wn = window.open('', '_blank');
        if (!wn) { toast('پنجره ی چاپ باز نشد'); return; }
        wn.document.write(html); wn.document.close();
        setTimeout(function () { try { wn.print(); } catch (e) { } }, 500);
      }
    },
    /* واگرد/ازنو */
    undo: function () {
      if (!undoStack.length) return toast('کاری برای واگرد نیست');
      var en = undoStack.pop();
      if (applyEntry(en, 'before')) { redoStack.push(en); toast('واگرد شد'); }
      updUndoBtns();
    },
    redo: function () {
      if (!redoStack.length) return toast('عملی برای انجام دوباره نیست');
      var en = redoStack.pop();
      if (applyEntry(en, 'after')) { undoStack.push(en); toast('انجام شد'); }
      updUndoBtns();
    },
    /* جستجو و جایگزینی */
    findReplace: function () {
      dialog('جستجو و جایگزینی',
        fld('متن جستجو', '<input id="fr_q">') +
        fld('جایگزینی با', '<input id="fr_r">') +
        chk('مطابقت دقیق بزرگی/کوچکی حروف', 'id="fr_cs"', false) +
        fld('دامنه', '<div class="seg" id="fr_sc"><button data-s="ch" class="on">فصل جاری</button><button data-s="book">کل کتاب</button></div>', 'فقط متن ها جایگزین می شوند؛ رسانه ها و قالب ها دست نمی خورند. نتیجه با ↶ واگرد برمی گردد.') +
        '<p class="hint" id="fr_cnt">عبارت را وارد کنید ...</p>',
        [{ t: 'انصراف' }, { t: 'جایگزینی همه', cls: 'primary', fn: function (mk) {
          var q = mk.querySelector('#fr_q').value, r = mk.querySelector('#fr_r').value;
          if (!q) { toast('متن جستجو خالی است'); return; }
          var cs = mk.querySelector('#fr_cs').checked;
          var sc = mk.querySelector('#fr_sc [data-s].on') ? mk.querySelector('#fr_sc [data-s].on').dataset.s : 'ch';
          var n = 0;
          if (sc === 'ch') {
            var rich = document.getElementById('rich'), b = snapChap();
            n = replaceInDOM(rich, q, r, cs); sync(); if (b) pushHtmlUndo(b);
          } else {
            P.chapters.forEach(function (c) {
              var dv = document.createElement('div'); dv.innerHTML = c.html || '';
              var k = replaceInDOM(dv, q, r, cs);
              if (k) { c.html = dv.innerHTML; n += k; }
            });
            save();
          }
          toast(n ? faNum(n) + ' مورد جایگزین شد' : 'موردی پیدا نشد');
        } }]);
      var qi = document.getElementById('fr_q');
      function recount() {
        var el = document.getElementById('fr_cnt'); if (!el) return;
        var q = qi.value;
        if (!q) { el.textContent = 'عبارت را وارد کنید ...'; return; }
        var cs = document.getElementById('fr_cs').checked;
        var onb = document.querySelector('#fr_sc [data-s].on');
        var sc = onb ? onb.dataset.s : 'ch', n = 0;
        if (sc === 'ch') n = countInDOM(document.getElementById('rich'), q, cs);
        else P.chapters.forEach(function (c) { var dv = document.createElement('div'); dv.innerHTML = c.html || ''; n += countInDOM(dv, q, cs); });
        el.textContent = n ? faNum(n) + ' مورد پیدا شد' : 'موردی پیدا نشد';
      }
      if (qi) qi.oninput = recount;
      var csI = document.getElementById('fr_cs'); if (csI) csI.onchange = recount;
      document.querySelectorAll('#fr_sc [data-s]').forEach(function (b) {
        b.onclick = function () {
          document.querySelectorAll('#fr_sc [data-s]').forEach(function (x) { x.classList.remove('on'); });
          b.classList.add('on'); recount();
        };
      });
      recount();
    },
    /* اصلاح نگارش فارسی */
    fixScript: function () {
      dialog('اصلاح نگارش فارسی',
        chk('تبدیل «ي» عربی به «ی» فارسی', 'id="fs_y"', true) +
        chk('تبدیل «ك» عربی به «ک» فارسی', 'id="fs_k"', true) +
        chk('تبدیل ارقام انگلیسی به ارقام فارسی', 'id="fs_d"', false) +
        fld('دامنه', '<div class="seg" id="fs_sc"><button data-s="ch" class="on">فصل جاری</button><button data-s="book">کل کتاب</button></div>', 'هیچ حرف دیگری تغییر نمی کند؛ نتیجه با ↶ واگرد برمی گردد.') +
        '<p class="hint" id="fs_cnt">گزینه ها را انتخاب کنید ...</p>',
        [{ t: 'انصراف' }, { t: 'اصلاح کن', cls: 'primary', fn: function (mk) {
          var pairs = [];
          if (mk.querySelector('#fs_y').checked) pairs.push(['ي', 'ی']);
          if (mk.querySelector('#fs_k').checked) pairs.push(['ك', 'ک']);
          if (mk.querySelector('#fs_d').checked) '0123456789'.split('').forEach(function (d, i) { pairs.push([d, '۰۱۲۳۴۵۶۷۸۹'[i]]); });
          if (!pairs.length) { toast('گزینه ای انتخاب نشده'); return; }
          var sc = mk.querySelector('#fs_sc [data-s].on') ? mk.querySelector('#fs_sc [data-s].on').dataset.s : 'ch';
          var n = 0;
          if (sc === 'ch') {
            var rich = document.getElementById('rich'), b = snapChap();
            n = applyPairsDOM(rich, pairs); sync(); if (b) pushHtmlUndo(b);
          } else {
            P.chapters.forEach(function (c) {
              var dv = document.createElement('div'); dv.innerHTML = c.html || '';
              var k = applyPairsDOM(dv, pairs);
              if (k) { c.html = dv.innerHTML; n += k; }
            });
            save();
          }
          toast(n ? faNum(n) + ' مورد اصلاح شد' : 'موردی برای اصلاح نبود');
        } }]);
      function recount() {
        var el = document.getElementById('fs_cnt'); if (!el) return;
        var pairs = [];
        if (document.getElementById('fs_y').checked) pairs.push(['ي', 'ی']);
        if (document.getElementById('fs_k').checked) pairs.push(['ك', 'ک']);
        if (document.getElementById('fs_d').checked) '0123456789'.split('').forEach(function (d, i) { pairs.push([d, '۰۱۲۳۴۵۶۷۸۹'[i]]); });
        if (!pairs.length) { el.textContent = 'گزینه ای انتخاب نشده'; return; }
        var onb = document.querySelector('#fs_sc [data-s].on');
        var sc = onb ? onb.dataset.s : 'ch', n = 0;
        if (sc === 'ch') n = applyPairsDOM.countOnly(document.getElementById('rich'), pairs);
        else P.chapters.forEach(function (c) { var dv = document.createElement('div'); dv.innerHTML = c.html || ''; n += applyPairsDOM.countOnly(dv, pairs); });
        el.textContent = n ? faNum(n) + ' مورد نیازمند اصلاح پیدا شد' : 'نگارش همین حالا درست است ✓';
      }
      ['fs_y', 'fs_k', 'fs_d'].forEach(function (id) { var x = document.getElementById(id); if (x) x.onchange = recount; });
      document.querySelectorAll('#fs_sc [data-s]').forEach(function (b) {
        b.onclick = function () {
          document.querySelectorAll('#fs_sc [data-s]').forEach(function (x) { x.classList.remove('on'); });
          b.classList.add('on'); recount();
        };
      });
      recount();
    },
    duplicateProject: function (n) {
      var a = all(); if (!a[n]) { toast('پروژه پیدا نشد'); return; }
      var nm = n + ' (نسخه)', k = 2;
      while (a[nm]) { nm = n + ' (نسخه ' + k + ')'; k++; }
      var pj = normalizeProject(JSON.parse(JSON.stringify(a[n])));
      pj.name = nm; pj.created = pj.updated = Date.now(); pj.fav = 0; pj.arch = 0;
      pj.misc.bookPkg = newBookPkg(); /* نسخه ی کپی، کتاب مستقلی است و پکیج خروجی تازه می‌گیرد */
      a[nm] = pj; projMergeSave(pj);
      toast('نسخه ی تازه ساخته شد: ' + nm);
      return nm;
    },
    closeBar: function () { blkBarHide(); },
    /* پاک کردن کل محتوای سرفصل جاری */
    clearChapter: function () {
      var c = chap(selChapter); if (!c) return;
      maybeConfirm('پاک کردن محتوا', 'تمام متن و رسانه های «' + c.title + '» پاک شود؟ (خود سرفصل باقی می ماند)', function () {
        var ub = snapChap();
        var r = document.getElementById('rich');
        if (r) r.innerHTML = '<p></p>';
        c.html = '<p></p>'; save(true); w2();
        toast('محتوای سرفصل پاک شد');
        pushHtmlUndo(ub);
      }, true);
    },
    /* راهنمای کامل اشکال ویرایشگر */
    toolGuide: function () {
      sheet('راهنمای اشکال ویرایشگر',
        '<p class="hint" style="margin-top:0">نام هر شکل با نگه داشتن انگشت روی آن، در نوار زیر ابزارها هم نمایش داده می شود. هر عکس، فیلم، صدا یا بلوک PDF داخل یک قاب نقطه چین است؛ با لمس قاب آن، دکمه های «ویرایش» و «حذف» در پایین صفحه ظاهر می شود و فقط همان رسانه را تغییر می دهد.</p>' +
        TOOLS.map(function (t) {
          return '<div class="toolrow">' + ic(t[0], 19) + '<div><b>' + esc(t[1]) + '</b><small>' + esc(t[2]) + '</small></div></div>';
        }).join(''));
    },
    applyUIFont: function () { applyUIFont(); },
    insImage: function () {
      pickFile('image/*', function (d) {
        processImgFile(d, function (out) {
          insHTML('<figure class="bk-item"><img loading="lazy" src="' + out + '" style="max-width:100%"></figure>');
        });
      });
    },
    insVideo: function () { pickFile('video/*', function (d) { insHTML('<figure class="bk-item"><video controls src="' + d + '" style="max-width:100%"></video></figure>'); }); },
    insAudio: function () { pickFile('audio/*', function (d) { insHTML('<figure class="bk-item"><audio controls src="' + d + '"></audio></figure>'); }); },
    insLink: function () { ask('آدرس پیوند', 'https://', function (u) { cmd('createLink', u); }); },
    insBook: function () {
      pickFile('.pdf,.epub,application/pdf', function (d, f) {
        P.library.push({ name: f.name, type: f.type || 'application/pdf', data: d }); save();
        insHTML('<p><a href="' + d + '" download="' + f.name + '">📚 کتاب الکترونیکی: ' + f.name + '</a></p>');
        toast('کتاب الکترونیکی درج شد');
      });
    },
    insPdf: function () { pickFileBin('application/pdf,.pdf', function (buf, f) { pdfIntoEditor(buf, f); }); },
    insFile: function () {
      pickFileBin('', function (buf, f) {
        var t = f.type || '';
        var h;
        if (t.indexOf('pdf') > -1 || /\.pdf$/i.test(f.name)) { pdfIntoEditor(buf, f); return; }
        var d = (function (u) { var b = ''; for (var i = 0; i < u.length; i += 0x8000) b += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return 'data:' + (t || 'application/octet-stream') + ';base64,' + btoa(b); })(new Uint8Array(buf));
        if (t.indexOf('image') === 0) { processImgFile(d, function (out) { insHTML('<figure class="bk-item"><img loading="lazy" src="' + out + '" style="max-width:100%"></figure>'); }); toast('فایل داخل ویرایشگر درج شد'); return; }
        else if (t.indexOf('video') === 0) h = '<figure class="bk-item"><video controls src="' + d + '" style="max-width:100%"></video></figure>';
        else if (t.indexOf('audio') === 0) h = '<figure class="bk-item"><audio controls src="' + d + '"></audio></figure>';
        else h = '<p><a class="bk-file" href="' + d + '" download="' + esc(f.name) + '">📎 ' + esc(f.name) +
          ' <small>(' + Math.round(f.size / 1024) + ' KB)</small></a></p>';
        insHTML(h);
        toast('فایل داخل ویرایشگر درج شد');
      });
    },
    starterSheet: function () {
      sheet('شروع سریع با قالب آماده',
        '<p class="hint" style="margin-top:0">یکی از قالب‌ها را انتخاب کنید؛ پروژه‌ای تازه با ساختار، ظاهر و متن نمونه ساخته می‌شود و بعد همه‌چیز قابل ویرایش است.</p>' +
        STARTERS.map(function (d, i) {
          return '<button class="btn block" style="text-align:right;margin:6px 0" onclick="app.createStarter(' + i + ')"><b>' + esc(d.name) + '</b><br><small>' + esc(d.desc) + ' (' + faNum(d.chapters.length) + ' سرفصل آماده)</small></button>';
        }).join(''));
    },
    createStarter: function (i) {
      var d = STARTERS[i];
      if (!d) return;
      document.querySelectorAll('.mask').forEach(function (m) { m.remove(); }); /* بستن شیت قالب‌ها پیش از دیالوگ نام */
      ask('نام پروژه', d.defName, function (n) {
        var a = all();
        if (a[n]) { alertBox('نام تکراری', 'پروژه‌ای با این نام وجود دارد؛ نام دیگری انتخاب کنید.'); return; }
        flush();
        P = makeStarter(i, n);
        uid = P.chapters.length + 1;
        selChapter = P.chapters.length ? P.chapters[0].id : null;
        save(true); go('content'); w2();
        toast('قالب «' + d.name + '» ساخته شد؛ متن‌های نمونه را ویرایش کنید');
      });
    },
    newProject: function () {
      ask('نام پروژه ی جدید', 'کتاب من', function (n) {
        var a = all();
        if (a[n]) { alertBox('نام تکراری', 'پروژه ای با این نام وجود دارد؛ نام دیگری انتخاب کنید.'); return; }
        flush();
        P = blank(n); P.created = Date.now(); P.updated = Date.now();
        uid = 1; selChapter = null; save(true); go('book'); toast('پروژه ساخته شد');
      });
    },
    saveProjectFile: function () {
      flush();
      var pj = normalizeProject(P);
      var wrap = { app: 'bookmaker', kind: 'project', ver: APP_VER, at: Date.now(), p: pj };
      var fname = 'bmkz-' + String(pj.name || 'book').replace(/[^\w\u0600-\u06FF]+/g, '-') + '.json';
      dl(new Blob([JSON.stringify(wrap)], { type: 'application/json' }), fname);
      toast('پروژه ی «' + pj.name + '» در حافظه ذخیره شد (فایل ' + fname + ')');
    },
    openProjectFile: function () {
      pickFile('.json,.bmkz,application/json', function (d, f) {
        busy(true, 'در حال باز کردن پروژه ...');
        setTimeout(function () {
          try {
            var txt = new TextDecoder().decode(dataURLtoU8(d));
            var obj = JSON.parse(txt), pj = null;
            if (obj && obj.app === 'bookmaker' && obj.kind === 'project' && obj.p && Array.isArray(obj.p.chapters)) pj = obj.p;
            else if (obj && Array.isArray(obj.chapters) && obj.name) pj = obj;
            if (!pj) {
              busy(false);
              if (obj && obj.app === 'bookmaker' && obj.projects)
                alertBox('این فایل پشتیبان کامل است', 'این گزینه فقط «فایل ذخیره ی یک پروژه» را باز می کند. برای پشتیبان کامل از تنظیمات ← «بازیابی از حافظه» استفاده کنید.');
              else alertBox('فایل پروژه معتبر نیست', 'فایل «' + (f && f.name || 'انتخابی') + '» پروژه ی کتاب ساز نیست یا آسیب دیده است.');
              return;
            }
            pj = normalizeProject(pj);
            projMergeSave(pj);   /* فقط همین پروژه؛ بقیه دست نمی خورند */
            P = pj;
            uid = P.chapters.reduce(function (m, c) { return Math.max(m, c.id || 0); }, 0) + 1;
            selChapter = P.chapters.length ? P.chapters[0].id : null;
            save(true); busy(false); go('book');
            toast('پروژه ی «' + pj.name + '» از حافظه باز شد (سایر پروژه ها دست نخوردند)');
          } catch (e) {
            busy(false);
            alertBox('خطا در باز کردن', 'فایل پروژه خوانده نشد؛ دوباره تلاش کنید.');
          }
        }, 60);
      });
    },
    openProjectDlg: function () {
      var a = all();
      var names = Object.keys(a).filter(function (n) { return a[n] && Array.isArray(a[n].chapters); });
      sheet('باز کردن پروژه',
        '<div class="chfilter">' + ic('magnify', 16) + '<input id="pj_q" placeholder="جستجوی پروژه ..."></div>' +
        '<div class="seg" style="margin:10px 0" id="pjfilter">' +
        '<button data-f="on" class="on">فعال ها</button><button data-f="fav">علاقه مندی ها</button><button data-f="arch">بایگانی</button></div>' +
        '<div class="seg" style="margin:10px 0" id="pjsort">' +
        '<button data-s="new" class="on">جدیدترین</button><button data-s="old">قدیمی ترین</button><button data-s="alpha">الفبایی</button><button data-s="fav">علاقه مندی</button></div>' +
        '<div id="pj_list"></div>');
      var sortBy = 'new', query = '', filterBy = 'on';
      function render() {
        var list = names.slice();
        if (filterBy === 'on') list = list.filter(function (n) { return !a[n].arch; });
        else if (filterBy === 'fav') list = list.filter(function (n) { return a[n].fav && !a[n].arch; });
        else list = list.filter(function (n) { return a[n].arch; });
        if (query) list = list.filter(function (n) { return norm(n).indexOf(query) > -1 || norm(a[n].title || '').indexOf(query) > -1; });
        list.sort(function (x, y) {
          if (sortBy === 'fav') return (a[y].fav ? 1 : 0) - (a[x].fav ? 1 : 0) || ((a[y].updated || 0) - (a[x].updated || 0));
          if (sortBy === 'alpha') return x.localeCompare(y, 'fa');
          var dx = a[x].updated || a[x].created || 0, dy = a[y].updated || a[y].created || 0;
          return sortBy === 'new' ? dy - dx : dx - dy;
        });
        var box = document.getElementById('pj_list'); if (!box) return;
        box.innerHTML = list.length ? list.map(function (n) {
          var pr = a[n], ch = pr.chapters.length;
          var w = 0; pr.chapters.forEach(function (c) { w += ((String(c.html || '').replace(/<[^>]+>/g, ' ').match(/[^\s]+/g) || []).length); });
          return '<div class="pjrow2" data-n="' + esc(n).replace(/"/g, '&quot;') + '">' +
            '<button class="btn block pjrow" data-n="' + esc(n).replace(/"/g, '&quot;') + '">' +
            '<span class="pjr-t">' + esc(n) + (n === P.name ? ' <small class="pillcur">فعال</small>' : '') + '</span>' +
            '<small>' + faNum(ch) + ' سرفصل • ' + faNum(w) + ' کلمه • ' + jStr(pr.updated || pr.created || 0) + '</small></button>' +
            '<span class="pjmini">' +
            '<button class="btn sm" data-act="fav" data-n="' + esc(n).replace(/"/g, '&quot;') + '" title="علاقه مندی">' + (pr.fav ? '★' : '☆') + '</button>' +
            '<button class="btn sm" data-act="dup" data-n="' + esc(n).replace(/"/g, '&quot;') + '" title="ساخت نسخه ی تازه از این پروژه">⧉</button>' +
            '<button class="btn sm" data-act="arch" data-n="' + esc(n).replace(/"/g, '&quot;') + '" title="بایگانی">' + (pr.arch ? '📂' : '🗄') + '</button>' +
            '<button class="btn sm danger" data-act="del" data-n="' + esc(n).replace(/"/g, '&quot;') + '" title="حذف پروژه">🗑</button></span></div>';
        }).join('') : '<div class="empty">' + ic('magnify', 30) + '<p>پروژه ای یافت نشد</p></div>';
        box.querySelectorAll('.pjrow').forEach(function (b) {
          b.onclick = function () { api.openProject(b.dataset.n); };
        });
        box.querySelectorAll('[data-act]').forEach(function (b) {
          b.onclick = function () {
            var n = b.dataset.n;
            if (b.dataset.act === 'fav') { a[n].fav = a[n].fav ? 0 : 1; projMergeSave(a[n]); render(); }
            else if (b.dataset.act === 'arch') { a[n].arch = a[n].arch ? 0 : 1; projMergeSave(a[n]); render(); toast(a[n].arch ? 'به بایگانی رفت' : 'از بایگانی بیرون آمد'); }
            else if (b.dataset.act === 'dup') { var nm2 = api.duplicateProject(n); if (nm2) { names.push(nm2); a = all(); render(); } }
            else if (b.dataset.act === 'del') {
              maybeConfirm('حذف پروژه', 'پروژه ی «' + n + '» برای همیشه حذف شود؟', function () {
                api.deleteProject(n, true);
                a = all();
                names.length = 0;
                Object.keys(a).filter(function (k) { return a[k] && Array.isArray(a[k].chapters); }).forEach(function (k) { names.push(k); });
                render();
              }, true);
            }
          };
        });
      }
      render();
      document.querySelectorAll('#pjfilter [data-f]').forEach(function (b) {
        b.onclick = function () {
          document.querySelectorAll('#pjfilter [data-f]').forEach(function (x) { x.classList.remove('on'); });
          b.classList.add('on'); filterBy = b.dataset.f; render();
        };
      });
      var qi = document.getElementById('pj_q');
      if (qi) qi.oninput = function () { query = norm(this.value); render(); };
      document.querySelectorAll('#pjsort [data-s]').forEach(function (b) {
        b.onclick = function () {
          sortBy = b.dataset.s;
          document.querySelectorAll('#pjsort [data-s]').forEach(function (x) { x.classList.remove('on'); });
          b.classList.add('on'); render();
        };
      });
    },
    openProject: function (n) {
      try {
        var a = all(); if (!a[n] || !Array.isArray(a[n].chapters)) { toast('این پروژه معتبر نیست'); return; }
        flush();
        /* بدون کلون دوچندان JSON — روی پروژه های حجیم (PDF) حافظه را دوبرابر و گوشی را کم‌حافظه می کرد */
        P = normalizeProject(a[n]);
        uid = P.chapters.reduce(function (m, c) { return Math.max(m, c.id || 0); }, 0) + 1;
        selChapter = P.chapters.length ? P.chapters[0].id : null; save(true); go('book'); toast('پروژه باز شد');
      } catch (e) { toast('باز کردن کتاب ممکن نشد (حافظه کم است) — کتاب را در دو فصل سبک تر کنید', 7000); }
    },
    deleteProject: function (name, skipConfirm) {
      var target = (name === undefined || name === null) ? P.name : String(name);
      var run = function () {
        if (saveT) clearTimeout(saveT);
        /* پیش از حذف، پشتیبان خودکار داخلی برای امکان بازگردانی */
        try { storeSet('bm.autosnap', localStorage.getItem(KEY) || '{}'); } catch (e) { }

        var a = all(); delete a[target];
        var rest = Object.keys(a).filter(function (n) { return a[n] && Array.isArray(a[n].chapters); });
        if (target === P.name) {
          if (rest.length) {
            projDeletePersist(target, a);
            P = normalizeProject(a[rest[0]]);
            uid = P.chapters.reduce(function (m, c) { return Math.max(m, c.id || 0); }, 0) + 1;
            selChapter = P.chapters.length ? P.chapters[0].id : null;
            storeSet(CUR, P.name);
            go('book');
            toast('حذف شد؛ پروژه ی «' + P.name + '» باز شد');
          } else {
            projDeletePersist(target, a);
            storeDel(CUR);
            P = blank(); uid = 1; selChapter = null; dirty = false;
            go('book');
            toast('حذف شد؛ پروژه ای باقی نمانده است');
          }
        } else {
          projDeletePersist(target, a);
          toast('پروژه ی «' + target + '» حذف شد');
        }
      };
      if (skipConfirm) run();
      else maybeConfirm('حذف پروژه', 'پروژه ی «' + target + '» و همه ی سرفصل هایش حذف شود؟', run, true);
    },
    /* پشتیبان فقط از پروژه ی جاری — نام فایل با تاریخ شمسی */
    /* پشتیبان کامل از همه ی پروژه ها */
    backupAll: function () {
      flush();
      dialog('پشتیبان گیری کامل',
        '<p class="hint" style="margin-top:0">همه ی پروژه ها در یک فایل JSON ذخیره می شوند.' +
        (wcrypto() ? ' اگر رمز بگذارید، فایل با AES-GCM قفل می شود و فقط با همین رمز باز می گردد.' : '') + '</p>' +
        fld('رمز فایل پشتیبان (اختیاری)', '<input id="bk_p" type="password" placeholder="خالی = بدون رمز">'),
        [{ t: 'انصراف' }, { t: 'پشتیبان گیری', cls: 'primary', fn: function (mk) {
          var pass = mk.querySelector('#bk_p') ? mk.querySelector('#bk_p').value : '';
          var fname = 'backup_' + jFileDate(Date.now()) + '.json';
          var data = { app: 'bookmaker', ver: APP_VER, at: Date.now(), current: P.name, projects: all() };
          function done() { storeSet('bm.lastbak', String(Date.now())); toast('پشتیبان کامل ذخیره شد: ' + fname); }
          if (pass && wcrypto()) {
            encBackup(JSON.stringify(data), pass).then(function (enc) {
              dl(new Blob([JSON.stringify(enc)], { type: 'application/json' }), fname); done();
            }).catch(function () {
              dl(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }), fname); done();
              toast('رمزگذاری ممکن نشد؛ پشتیبان بدون رمز ذخیره شد');
            });
          } else {
            dl(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }), fname); done();
          }
        } }]);
    },
    restore: function () {
      confirmBox('بازیابی پشتیبان', 'اطلاعات فعلی با محتوای فایل پشتیبان جایگزین می شود. پیش از جایگزینی، یک پشتیبان خودکار از وضعیت فعلی داخل خود برنامه نگه داشته می شود. ادامه می دهید؟', function () {
        pickFile('.json,application/json', function (d) {
          busy(true, 'در حال بازیابی پشتیبان ...');
          var wdT = setTimeout(function () { busy(false); toast('بازیابی بیش از حد طول کشید؛ لطفاً دوباره تلاش کنید'); }, 25000);
          setTimeout(function () {
            try {
              var txt = new TextDecoder().decode(dataURLtoU8(d));
              var obj = JSON.parse(txt);
              if (obj && obj.enc === 'AES-GCM-1') {
                if (!wcrypto()) { clearTimeout(wdT); busy(false); alertBox('رمزگذاری پشتیبانی نمی شود', 'این فایل رمزدار است اما این نسخه ی اندروید امکان بازکردنش را ندارد.'); return; }
                busy(false);  /* دیالوگ رمز باید روی همه ی لایه ها دیده شود، نه زیر چرخنده ی انتظار */
                ask('رمز فایل پشتیبان', '', function (pw) {
                  if (!pw) { toast('رمز وارد نشد؛ بازیابی لغو شد'); return; }
                  busy(true, 'در حال رمزگشایی و بازیابی ...');
                  var wdT2 = setTimeout(function () { busy(false); toast('بازیابی بیش از حد طول کشید؛ لطفاً دوباره تلاش کنید'); }, 25000);
                  decBackup(obj, pw).then(function (json) {
                    try { applyRestoreObj(JSON.parse(json)); clearTimeout(wdT2); } catch (e) { clearTimeout(wdT2); busy(false); alertBox('خطا در بازیابی', 'رمز درست نیست یا فایل خراب است.'); }
                  }, function () { clearTimeout(wdT2); busy(false); toast('رمز درست نیست یا فایل خراب است'); });
                }, 'این فایل با رمز محافظت شده است');
                return;
              }
              applyRestoreObj(obj);
              function applyRestoreObj(obj) {
              var snapshot = localStorage.getItem(KEY) || '{}';
              var n = 0;
              if (obj && obj.app === 'bookmaker' && obj.projects && typeof obj.projects === 'object') {
                Object.keys(obj.projects).forEach(function (k) {
                  if (!obj.projects[k] || !Array.isArray(obj.projects[k].chapters)) delete obj.projects[k];
                  else { obj.projects[k] = normalizeProject(obj.projects[k]); n++; }
                });
                if (!n) throw new Error('empty');
                storeSet('bm.autosnap', snapshot);
                var rjs = JSON.stringify(obj.projects);
                var okW = false;
                if (rjs.length > 900000 && SQLB && SQLB.mergePut) {
                  /* نوشتن تکه تکه (هر پروژه جدا) تا رشته ی غول پیکر برنامه را قفل نکند */
                  okW = true;
                  Object.keys(obj.projects).forEach(function (k) { var one = {}; one[k] = obj.projects[k]; if (!sqlbMergePut(JSON.stringify(one))) okW = false; });
                  try { localStorage.setItem(KEY, rjs); } catch (e) { }
                } else okW = projSave(obj.projects);
                storeSet(CUR, obj.current && obj.projects[obj.current] ? obj.current : Object.keys(obj.projects)[0]);
                load();
              } else if (obj && Array.isArray(obj.chapters)) {
                obj = normalizeProject(obj); n = 1;
                storeSet('bm.autosnap', snapshot);
                var a = all(); a[obj.name] = obj;
                projSave(a);
                P = obj; uid = P.chapters.reduce(function (m, c) { return Math.max(m, c.id || 0); }, 0) + 1;
                selChapter = P.chapters.length ? P.chapters[0].id : null;
              } else throw new Error('bad');
              save(true); clearTimeout(wdT); busy(false); go('book');
              toast('بازیابی انجام شد (' + faNum(n) + ' پروژه)');
              }
            } catch (e) {
              clearTimeout(wdT); busy(false);
              alertBox('خطا در بازیابی', 'فایل پشتیبان معتبر نیست یا ساختارش آسیب دیده است. هیچ اطلاعاتی تغییر نکرد.');
            }
          }, 60);
        });
      });
    },
    fabPreview: function () {
      flush();
      var m = sheet('پیش نمایش زنده ی پروژه',
        '<div class="phone big"><div class="screen"><iframe id="fabpv" sandbox="allow-scripts allow-modals"></iframe></div></div>' +
        '<button class="btn primary block" style="margin-top:12px" onclick="app.fabRefresh()">به روزرسانی پیش نمایش</button>');
      m.querySelector('#fabpv').srcdoc = generateBookHTML(P, 'final');
    },
    fabRefresh: function () {
      flush();
      var f = document.getElementById('fabpv');
      if (f) { f.srcdoc = generateBookHTML(P, 'final'); toast('پیش نمایش به روز شد'); }
    },
    exportOne: function (k) {
      var hasEnc = (P.chapters || []).some(function (c) { return !!c.enc; });
      if (hasEnc && ['epub', 'chm', 'html', 'text', 'docx'].indexOf(k) > -1) {
        alertBox('سرفصل رمزنگاری‌شده در این خروجی خوانده نمی‌شود', 'در پروژه سرفصل‌هایی با رمزنگاری واقعی (AES-GCM) هست. این سرفصل‌ها فقط در خروجی کتاب (APK/HTML تکی/PWA/iOS/Windows) باز می‌شوند و در EPUB/CHM/HTML چندصفحه‌ای/متن/DOCX خالی می‌مانند. برای این خروجی‌ها اول قفل سرفصل را بردارید، یا خروجی کتاب بسازید.');
        return;
      }
      validateSheet(function () {
        busy(true, 'در حال ساخت خروجی...');
        setTimeout(function () {
          try { saveOut(EXPORT[k](P)); }
          catch (e) { alertBox('خطا در ساخت خروجی', e.message); }
          busy(false); go('export');
        }, 60);
      });
    },
    jump: function (id) { selChapter = id; document.querySelectorAll('.mask').forEach(function (x) { x.remove(); }); go('content'); },
    darkUI: function () {
      var on = !document.body.classList.contains('dark');
      setTheme(on ? 'dark' : 'light');
      toast(on ? 'حالت تاریک روشن شد (انتخاب کامل در تنظیمات)' : 'حالت روشن فعال شد');
    },
    pinSet: function () {
      pinDialog('تعیین رمز برنامه', function (v) {
        storeSet('bm.pin', sha256(v));
        ask('سؤال بازیابی (اختیاری)', '', function (q) {
          if (!q || !q.trim()) { storeDel('bm.lockq'); storeDel('bm.locka'); toast('قفل فعال شد (بدون سؤال بازیابی)'); go('settings'); return; }
          ask('پاسخ سؤال بازیابی', '', function (a) {
            if (!a || !a.trim()) { toast('پاسخ خالی — سؤال بازیابی ذخیره نشد'); go('settings'); return; }
            storeSet('bm.lockq', q.trim()); storeSet('bm.locka', sha256(a.trim()));
            toast('قفل + سؤال بازیابی ذخیره شد'); go('settings');
          }, 'اگر روزی رمز را فراموش کردید، با همین پاسخ وارد می شوید');
        }, 'مثلا: نام اولین معلم من؟ — خالی بگذارید تا سؤال نداشته باشید');
      }, true);
    },
    pinChange: function () {
      pinDialog('رمز فعلی برنامه', function (cur) {
        if (sha256(cur) !== storeGet('bm.pin', '')) { toast('رمز فعلی درست نیست'); return; }
        pinDialog('رمز جدید برنامه', function (v) {
          storeSet('bm.locka', ''); /* پس از تغییر رمز، پاسخ تازه پرسیده می شود */
          storeSet('bm.pin', sha256(v));
          toast('رمز برنامه تغییر کرد');
          go('settings');
        }, true);
      });
    },
    pinRemove: function () {
      pinDialog('برای حذف قفل، رمز فعلی را وارد کنید', function (cur) {
        if (sha256(cur) !== storeGet('bm.pin', '')) { toast('رمز فعلی درست نیست'); return; }
        storeDel('bm.pin'); storeDel('bm.lockq'); storeDel('bm.locka');
        toast('قفل برنامه حذف شد');
        go('settings');
      });
    },
    tab: function () { return curTab; },
    saveNow: function () { flush(); },
    setTheme: setTheme,
    /* ابزارهای عمومی (برای تست و استفاده ی داخلی) */
    utils: {
      norm: norm, jDate: jDate, jStr: jStr, jStrFull: jStrFull, jFileDate: jFileDate, encBackup: encBackup, decBackup: decBackup, mdToHtml: mdToHtml, docxXml: docxXml, docxToHtml: docxToHtml, docxToHtmlFull: docxToHtmlFull, epubToChapters: epubToChapters, bookPkgOf: bookPkgOf, bookVerOf: bookVerOf, newBookPkg: newBookPkg, starterList: starterList, makeStarter: makeStarter,
      qrGen: qrGen, qrPng: qrPng, buildPrintDoc: buildPrintDoc, validateBook: validateBook, pageDims: pageDims, paginateContent: paginateContent, pdfIntoEditor: pdfIntoEditor,
      sha256: sha256, faNum: faNum, sanitizeHtml: sanitizeHtml,
      backupFName: function (kind, name) {
        var d = jFileDate(Date.now());
        if (kind === 'all') return 'backup_' + d + '.json';
        return 'backup_' + d + '_' + String(name || P.name).replace(/[\\/:*?"<>|\s]+/g, '-') + '.json';
      }
    },
    exportApk: function () {
      busy(true, 'در حال کامپایل فایل APK...');
      var html = generateBookHTML(P, 'final');
      var title = P.title || P.name;
      var name = (P.name || 'book').replace(/[\\/:*?"<>|\s]+/g, '-') + '.apk';
      var pkgSuffix = bookPkgOf(P), bver = bookVerOf(P);
      setTimeout(function () {
        /* مسیر بومی: کامپایل و امضا در جاوا */
        if (window.AndroidBridge && (AndroidBridge.buildApkXfer || AndroidBridge.buildApk)) {
          try {
            var res;
            if (AndroidBridge.buildApkXfer) {
              xferSend(b64of(html));
              res = JSON.parse(AndroidBridge.buildApkXfer(title, P.icon ? P.icon.split(',')[1] : '', name, pkgSuffix, bver));
            } else {
              res = JSON.parse(AndroidBridge.buildApk(
                b64of(html), title, P.icon ? P.icon.split(',')[1] : '', name, pkgSuffix, bver));
            }
            busy(false);
            if (res.error) { alertBox('خطا در ساخت APK', res.error); return; }
            apkDone(res.path, res.pkg, res.size, name, bver);
          } catch (e) { busy(false); alertBox('خطا', e.message); }
          return;
        }
        /* مسیر مرورگر: کامپایل و امضا با WebCrypto */
        var icon = null;
        if (P.icon) { try { icon = dataURLtoU8(P.icon); } catch (e) { } }
        APKMAKER.build(html, title, icon, { pkgSuffix: pkgSuffix, versionCode: bver }).then(function (r) {
          busy(false);
          dl(r.blob, name);
          saveHist(name, r.blob.size);
          sheet('فایل APK ساخته شد', '<p>بستهٔ نصبی کتاب شما آماده شد و دانلود گردید.</p>' +
            '<div class="lib"><span>' + ic('box', 20) + '</span><b>' + esc(name) + '</b><small>' + Math.round(r.blob.size / 1024) + ' KB</small></div>' +
            '<p class="hint">نام بسته: <span dir="ltr">' + r.pkg + '</span><br>کد نسخه کتاب: ' + bver + '<br>' +
            'این فایل امضا شده است؛ آن را روی گوشی کپی کنید و با فعال کردن «نصب از منابع ناشناس» نصب نمایید.</p>');
        }).catch(function (e) { busy(false); alertBox('خطا در ساخت APK', e.message); });
      }, 60);
    },
    installApk: function (path) { if (window.AndroidBridge) AndroidBridge.installApk(path); },
    help: function () {
      sheet('راهنمای کامل نرم افزار',
        '<div class="gsec">🚀 شروع سریع در ۵ قدم</div>' +
        '<ol class="feat">' +
        '<li><b>تب «کتاب»:</b> عنوان، تهیه کننده، توضیح و آیکون برنامه را وارد کنید.</li>' +
        '<li><b>تب «محتوا»:</b> سرفصل بسازید، متن بنویسید و عکس، فیلم، صدا و PDF اضافه کنید.</li>' +
        '<li><b>تب «ظاهر»:</b> یکی از قالب های آماده ی کامل را لمس کنید و جزئیات را دلخواه تنظیم کنید.</li>' +
        '<li><b>پیش نمایش:</b> با دکمه ی شناور چپ پایین کتاب را از هر جای برنامه زنده ببینید.</li>' +
        '<li><b>تب «خروجی»:</b> فایل نصبی APK یا EPUB و HTML و سایر فرمت ها را بسازید.</li>' +
        '</ol>' +
        '<div class="gsec">📖 تب کتاب</div>' +
        '<p class="hint">مشخصات کتاب (عنوان، تهیه کننده، توضیح، نسخه)، منوی صفحه ی اصلی (جدولی یا لیستی)، آیکون و صدای کلیک، راه های ارتباطی و مشخصات برنامه ی خروجی (نام بسته، نام نمایشی، حداقل اندروید، جهت صفحه و معرفی محصولات). کارت بالای صفحه آمار زنده ی پروژه (سرفصل، کلمه، رسانه، حجم) را نشان می دهد.</p>' +
        '<div class="gsec">🎨 تب ظاهر</div>' +
        '<p class="hint">۱۲ قالب آماده ی کامل (رنگ ها + قلم + گردی گوشه + انیمیشن ورود + چیدمان منو) با یک لمس اعمال می شوند؛ سپس هر جزء جداگانه قابل تغییر است: رنگ زمینه ی منو، نوار عنوان، صفحه و متن، فونت و اندازه و گردی، انیمیشن ورود (۱۰ حالت)، صفحه ی خوش آمدگویی و تصویر زمینه. برای دیدن نتیجه، دکمه ی شناور پیش نمایش (چپ پایین) را بزنید.</p>' +
        '<div class="gsec">✏️ تب محتوا — سرفصل ها</div>' +
        '<p class="hint">با «+ سرفصل» بخش تازه بسازید؛ با «+ زیرفصل» یا دکمه ی ➕ روی هر ردیف، زیرفصل تو در تو و بی نهایت اضافه کنید. کلیک روی سرفصل دارای فرزند، شاخه را باز و بسته می کند. جابه جایی با ▲▼ فقط بین هم سطح ها است و زیرمجموعه ها همراه می مانند. با 🔒 روی سرفصل قفل بگذارید (قفل نمایشی، یا رمزنگاری واقعی AES-GCM که در آن رمز و متن خام در فایل نیست و برای ویرایش دوباره رمز لازم است). باکس بالای درخت، سرفصل ها را فوری فیلتر می کند.</p>' +
        '<div class="gsec">✏️ تب محتوا — ویرایشگر</div>' +
        '<p class="hint">ابزارها در دو ردیف کامل نمایش داده می شوند: ردیف بالا قالب بندی متن (درشت، کج، زیرخط، قلم بزرگ و کوچک، راست/وسط/چپ چین، فهرست، رنگ متن) و ردیف پایین رسانه و ابزارها (تصویر، فیلم، موزیک، PDF، فایل، پیوند، کتاب الکترونیکی، پاک کردن قالب، پاک کردن کل محتوا، راهنما). نام هر شکل با لمس یا نگه داشتن انگشت روی آن، در نوار زیر ابزارها نوشته می شود.</p>' +
        '<p class="hint">حذف و ویرایش دستی: روی هر عکس، فیلم، صدا، بلوک PDF یا پیوست داخل متن بزنید تا با قاب انتخاب شود؛ سپس «ویرایش» (عرض و تراز تصویر و فیلم، تکرار و پخش خودکار صدا، عنوان PDF و پیوست) یا «حذف» را لمس کنید — فقط همان رسانه حذف می شود و با «بازگردانی» برمی گردد. فایل PDF به صورت تمام صفحه های تصویری داخل متن قرار می گیرد. شمارنده ی کلمات و زمان مطالعه پایین ویرایشگر است و ذخیره خودکار انجام می شود.</p>' +
        '<div class="gsec">⭐ تب امکانات</div>' +
        '<p class="hint">قابلیت های کتاب خروجی را روشن یا خاموش کنید: جستجو با هایلایت کلمه، کپی متن، حالت شب، نشان گذاری، اشتراک گذاری، بزرگنمایی، تغییر قلم، صدای کلیک، اجرای آفلاین، قفل سرفصل‌ها (نمایشی یا رمزنگاری واقعی) و رسانه ها.</p>' +
        '<div class="gsec">📦 تب خروجی</div>' +
        '<p class="hint">ساخت فایل APK نصب شدنی (کامپایل و امضای واقعی روی همین گوشی + نصب مستقیم)، EPUB 3 برای کتابخوان ها، CHM ویندوز، HTML چندصفحه ای، PWA، متن ساده، بسته ی iOS و ویندوز و «ساخت همه در یک فایل». خروجی ها در پوشه ی Download ذخیره و فهرست آخرین آن ها نمایش داده می شود.</p>' +
        '<div class="gsec">⚙️ تب تنظیمات</div>' +
        '<p class="hint">ظاهر برنامه (روشن/تاریک/مطابق سیستم و اندازه ی متن رابط)، ویرایشگر (راهنمای اشکال و تایید پیش از حذف)، امنیت (قفل PIN، قفل خودکار، رمز کل کتاب و تایید خروج) و داده ها (دو کار: پشتیبان گیری و بازیابی از حافظه).</p>' +
        '<div class="gsec">☰ منوی کناری</div>' +
        '<p class="hint">مدیریت پروژه ها: پروژه جدید، باز کردن (با جستجو و مرتب سازی newest/الفبایی)، تغییر نام و حذف پروژه ی جاری. چند کتاب را همزمان و مستقل نگه دارید.</p>' +
        '<div class="gsec">👁 دکمه ی شناور پیش نمایش</div>' +
        '<p class="hint">دکمه ی گرد چپ پایین در همه ی صفحات دیده می شود؛ کتاب را همان لحظه با تنظیمات فعلی نشان می دهد و تنها گزینه ی آن «به روزرسانی پیش نمایش» است.</p>' +
        '<div class="gsec">💾 پشتیبان گیری و امنیت</div>' +
        '<p class="hint">نام فایل پشتیبان با تاریخ شمسی است (مانند backup_1405_06_07.json). پیش از حذف پروژه یا بازیابی، یک پشتیبان خودکار داخلی گرفته می شود که از «تنظیمات ← داده ها» قابل بازگردانی است. رمز PIN فقط به صورت درهم (SHA-256) ذخیره می شود؛ همه ی داده ها فقط روی گوشی شما می مانند و هیچ چیز به اینترنت ارسال نمی شود.</p>');
    }
  };

  /* ===== مدیریت حالت نمایش (روشن / تاریک / مطابق سیستم) ===== */
  function themeMode() {
    var t = storeGet('bm.theme', '');
    if (t !== 'light' && t !== 'dark' && t !== 'system') t = storeGet('bm.dark', '') ? 'dark' : 'light';
    return t;
  }
  function applyTheme() {
    var t = themeMode();
    var sysDark = false;
    try { sysDark = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches; } catch (e) { }
    var on = t === 'dark' || (t === 'system' && sysDark);
    document.body.classList.toggle('dark', on);
    var m = document.querySelector('meta[name=theme-color]');
    if (m) m.setAttribute('content', on ? '#101820' : '#1e7fc4');
    if (window.AndroidBridge && AndroidBridge.statusBar) { try { AndroidBridge.statusBar(on ? '#101820' : '#14567f'); } catch (e) { } }
  }
  function applyUIFont() {
    var u = pref('uifont', 'md');
    document.body.classList.remove('ui-sm', 'ui-lg');
    if (u === 'sm') document.body.classList.add('ui-sm');
    if (u === 'lg') document.body.classList.add('ui-lg');
    var vaz = pref('appfont', '') === 'vazir';
    document.body.classList.toggle('appvazir', vaz);
    var old = document.getElementById('vazirface');
    if (vaz && !old) {
      document.head.appendChild(el('<style id="vazirface">@font-face{font-family:VazirApp;src:url(fonts/vazir-r.woff2) format("woff2");font-weight:400;font-display:swap}@font-face{font-family:VazirApp;src:url(fonts/vazir-b.woff2) format("woff2");font-weight:700;font-display:swap}</style>'));
    } else if (!vaz && old) old.remove();
  }
  function setTheme(t) {
    storeSet('bm.theme', t);
    storeDel('bm.dark');
    applyTheme();
  }

  /* ===== قفل برنامه با PIN ===== */
  function lockUI(show) {
    var lk = document.getElementById('lock');
    if (!lk) return;
    lk.classList.toggle('on', !!show);
    if (show) { var i = lk.querySelector('#lkn'); if (i) setTimeout(function () { try { i.focus(); } catch (e) { } }, 100); }
  }
  function pinDialog(title, cb, confirmTwice) {
    var stage = confirmTwice ? 1 : 0, first = '';
    function openDlg(err, second) {
      dialog(title,
        '<div class="fwrap"><input id="pinin" type="password" inputmode="numeric" maxlength="8" placeholder="رمز (۴ تا ۸ رقم)">' +
        '<small class="ferr" id="pinerr">' + (err ? esc(err) : '') + '</small></div>' +
        (second ? '' : '<p class="hint">رمز باید ۴ تا ۸ رقم انگلیسی باشد.' + (confirmTwice ? ' در مرحله ی بعد تکرار آن پرسیده می شود.' : '') + '</p>'),
        [
          { t: 'انصراف' },
          {
            t: 'تأیید', cls: 'primary', fn: function (mk) {
              var inp = mk.querySelector('#pinin'), v = inp.value.trim();
              var er = mk.querySelector('#pinerr');
              if (!/^\d{4,8}$/.test(v)) {
                er.textContent = 'رمز باید ۴ تا ۸ رقم باشد';
                inp.classList.add('shake'); setTimeout(function () { inp.classList.remove('shake'); }, 400);
                return false;
              }
              if (confirmTwice) {
                if (stage === 1) { first = v; stage = 2; setTimeout(function () { openDlg('رمز را دوباره وارد کنید', true); }, 30); return; }
                if (v !== first) { stage = 1; setTimeout(function () { openDlg('رمزها یکسان نبود؛ از نو شروع کنید'); }, 30); return; }
              }
              cb(v);
            }
          }
        ]);
    }
    openDlg('', false);
  }

  /* ===== راه اندازی ===== */
  dbMigrate();
  load();
  registerUserFonts();
  applyTheme();
  applyAccent();
  applySkin();
  applyBigFont();
  autoBackupWeekly();
  if (!storeGet('bm.pin', '')) maybeTour();
  applyUIFont();
  (function () {
    var dv = document.getElementById('dver');
    if (dv) dv.textContent = 'نسخه ' + faNum(APP_VER) + ' — حمید عزیزی';
  })();
  drawNav(); go('book');
  try { localStorage.removeItem('bookmaker.trash'); } catch (e) { } /* سطل بازیافت حذف شده؛ داده ی قدیمی پاک شود */
  (function recoveryDlg() {
    var rec = storeGet('bm.editing', '');
    if (rec && rec !== P.name) {
      confirmBox('بازیابی پس از بسته شدن غیرمنتظره', 'به نظر می رسد برنامه ی قبل هنگام ویرایش «' + rec + '» ناگهان بسته شده است؛ آخرین تغییرات ذخیره شده اند. همان کتاب باز شود؟', function () { api.openProject(rec); });
    }
    if (rec) storeDel('bm.editing');
  })();
  if (storeGet('bm.pin', '')) lockUI(true);
  (function bindLock() {
    var lk = document.getElementById('lock');
    if (!lk) return;
    var b = lk.querySelector('#lkb'), i = lk.querySelector('#lkn'), e = lk.querySelector('#lke');
    if (!b || !i) return;
    function tryUnlock() {
      var v = (i.value || '').trim();
      if (!v) { e.textContent = 'رمز را وارد کنید'; return; }
      if (sha256(v) === storeGet('bm.pin', '')) { i.value = ''; e.textContent = ''; lockUI(false); maybeTour(); }
      else {
        e.textContent = 'رمز درست نیست';
        i.value = '';
        i.classList.add('shake'); setTimeout(function () { i.classList.remove('shake'); }, 400);
      }
    }
    b.onclick = tryUnlock;
    i.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') tryUnlock(); });
    var box = lk.querySelector('.lk');
    if (box && !document.getElementById('lkf')) {
      var fg = el('<button id="lkf" style="background:none;border:0;color:#cfe2ff;font-size:12px;margin-top:8px">رمز را فراموش کرده‌ام</button>');
      fg.onclick = function () {
        var q2 = storeGet('bm.lockq', '');
        if (!q2) { e.textContent = 'سؤال بازیابی تعیین نشده است'; return; }
        ask(q2, '', function (a2) {
          if (a2 && sha256(a2.trim()) === storeGet('bm.locka', '')) {
            lockUI(false); maybeTour();
            toast('باز شد — از تنظیمات، رمز تازه تعیین کنید');
          } else { e.textContent = 'پاسخ درست نیست'; }
        }, 'پاسخ سؤال بازیابی را بنویسید');
      };
      box.appendChild(fg);
    }
  })();
  (function () {
    var mq = null;
    try { mq = window.matchMedia('(prefers-color-scheme: dark)'); } catch (e) { }
    if (mq && mq.addEventListener) mq.addEventListener('change', function () { if (themeMode() === 'system') applyTheme(); });
  })();
  /* ذخیره ی حیاتی هنگام خروج یا مخفی شدن برنامه + قفل خودکار */
  window.addEventListener('beforeunload', function () { try { flush(); } catch (e) { } });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { try { flush(); } catch (e) { } setPref('hidts', String(Date.now())); return; }
    var mins = (Date.now() - (+storeGet('bm.hidts', '0') || Date.now())) / 60000;
    var al = +(pref('autolock', '0') || 0);
    if (al > 0 && mins >= al && storeGet('bm.pin', '')) lockUI(true);
  });
  /* نوار حذف و ویرایش دستی رسانه های ویرایشگر */
  (function bindBlkBar() {
    var bar = document.getElementById('blkbar'); if (!bar) return;
    var d = bar.querySelector('#bbd'), u = bar.querySelector('#bbu'), c = bar.querySelector('#bbc'), e = bar.querySelector('#bbe');
    if (d) d.onclick = function () { api.deleteBlock(); };
    if (u) u.onclick = function () { api.undoBlock(); };
    if (c) c.onclick = function () { api.closeBar(); };
    if (e) e.onclick = function () { api.editBlock(); };
  })();
  window.addEventListener('pagehide', function () { try { flush(); } catch (e) { } });
  /* خطاهای غیرمنتظره: اطلاعات ذخیره بماند و کاربر پیام فارسی ببیند */
  var lastErrT = 0;
  window.addEventListener('error', function () {
    var now = Date.now();
    try { flush(); } catch (e) { }
    if (now - lastErrT > 5000) { lastErrT = now; toast('خطایی رخ داد؛ تغییرات شما ذخیره شد'); }
  });
  document.addEventListener('backbutton', function () { if (curTab !== 0) go('book'); }, false);
  return api;
})();
