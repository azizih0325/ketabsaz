/* ===== موتور خروجی چند سکویی و چند فرمتی =====
   EPUB 3 | CHM (پروژه HTML Help) | HTML | TXT/Markdown | Android | iOS | Windows */
var EXPORT = (function () {

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c];
    });
  }
  function slug(s, i) { return 'ch' + (i + 1); }
  function stripTags(h) {
    return String(h || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n\n')
      .replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\n{3,}/g, '\n\n').trim();
  }
  function ext(mime) {
    return ({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp',
      'video/mp4': 'mp4', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/ogg': 'ogg',
      'application/pdf': 'pdf' })[mime] || (mime.split('/')[1] || 'bin').replace(/[^a-z0-9]/gi, '');
  }
  /* استخراج رسانه های جاسازی شده (data:) به فایل های مستقل */
  function extractMedia(html, files, dir, state) {
    return String(html || '').replace(/(src|href)="(data:([^;]+);base64,[^"]+)"/g, function (m, at, durl, mime) {
      state.n++;
      var name = 'media/m' + state.n + '.' + ext(mime);
      files.push({ name: dir + name, data: dataURLtoU8(durl) });
      return at + '="' + name + '"';
    });
  }
  function tree(p, pid) {
    return p.chapters.filter(function (c) { return (c.parent || null) === (pid || null); });
  }
  function flat(p) {
    var out = [];
    (function walk(pid) {
      tree(p, pid).forEach(function (c) { out.push(c); walk(c.id); });
    })(null);
    return out;
  }
  function css(p) {
    var L = p.look;
    return 'body{font-family:' + L.font + ',Tahoma,sans-serif;direction:rtl;text-align:right;line-height:2;' +
      'color:' + L.textColor + ';background:' + L.contentBg + ';font-size:' + L.fontSize + 'px;margin:1em}\n' +
      'h1,h2,h3{color:' + L.headerBg + '}\nimg,video{max-width:100%;height:auto;border-radius:6px}\n' +
      'a{color:#0a63b8}\nnav ul{list-style:none;padding-right:0}\nnav li{padding:6px;border-bottom:1px dotted #ccc}\n' +
      '.card{background:linear-gradient(' + L.menuBg + ',' + L.menuBg2 + ');color:' + L.menuText +
      ';border-radius:' + L.radius + 'px;padding:12px;margin:6px 0;display:block;text-decoration:none}\n' +
      '.bk-tl{border:1.5px solid rgba(128,145,165,.4);border-radius:12px;padding:12px;margin:14px 0}\n' +
      '.bk-tl>b{display:block;margin-bottom:8px}\n.bk-tl ol{list-style:none;margin:0;padding:0;position:relative}\n' +
      '.bk-tl ol::before{content:"";position:absolute;top:6px;bottom:6px;right:7px;width:2px;background:rgba(128,145,165,.35)}\n' +
      '.bk-tl li{position:relative;padding:6px 16px 2px 0}\n' +
      '.bk-tl li::before{content:"";position:absolute;right:2px;top:11px;width:10px;height:10px;border-radius:50%;background:' + L.headerBg + ';border:2px solid #fff}\n' +
      '.bk-prog{position:relative;height:22px;border-radius:11px;background:rgba(128,145,165,.25);overflow:hidden;margin:12px 0}\n' +
      '.bk-prog i{display:block;height:100%;background:#27ae60}\n' +
      '.bk-prog span{position:absolute;top:0;left:0;right:0;bottom:0;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700}\n';
  }

  /* ---------------- EPUB 3 ---------------- */
  function epub(p) {
    var files = [], st = { n: 0 }, ch = flat(p), now = new Date().toISOString().split('.')[0] + 'Z';
    files.push({ name: 'mimetype', data: 'application/epub+zip' });
    files.push({ name: 'META-INF/container.xml',
      data: '<?xml version="1.0" encoding="UTF-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">\n' +
        '<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>' });
    files.push({ name: 'OEBPS/style.css', data: css(p) });

    var items = [], spine = [], navlis = [];
    ch.forEach(function (c, i) {
      var id = slug(c, i);
      var body = extractMedia(c.html || '', files, 'OEBPS/', st);
      var x = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n' +
        '<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="fa" lang="fa" dir="rtl"><head>' +
        '<meta charset="utf-8"/><title>' + esc(c.title) + '</title><link rel="stylesheet" href="style.css"/></head>' +
        '<body><h2>' + esc(c.title) + '</h2>' + sanitizeXHTML(body) + '</body></html>';
      files.push({ name: 'OEBPS/' + id + '.xhtml', data: x });
      items.push('<item id="' + id + '" href="' + id + '.xhtml" media-type="application/xhtml+xml"/>');
      spine.push('<itemref idref="' + id + '"/>');
      navlis.push('<li style="margin-right:' + (c.parent ? 20 : 0) + 'px"><a href="' + id + '.xhtml">' + esc(c.title) + '</a></li>');
    });
    // رسانه ها در manifest
    var mediaItems = files.filter(function (f) { return f.name.indexOf('OEBPS/media/') === 0; })
      .map(function (f, i) {
        var e = f.name.split('.').pop();
        var mt = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', mp4: 'video/mp4', mp3: 'audio/mpeg', ogg: 'audio/ogg', pdf: 'application/pdf' }[e] || 'application/octet-stream';
        return '<item id="med' + i + '" href="' + f.name.replace('OEBPS/', '') + '" media-type="' + mt + '"/>';
      });
    var coverItem = '';
    if (p.icon) {
      files.push({ name: 'OEBPS/cover.png', data: dataURLtoU8(p.icon) });
      coverItem = '<item id="cover" href="cover.png" media-type="image/png" properties="cover-image"/>';
    }
    files.push({ name: 'OEBPS/nav.xhtml',
      data: '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" ' +
        'xmlns:epub="http://www.idpf.org/2007/ops" lang="fa" dir="rtl"><head><meta charset="utf-8"/><title>فهرست</title></head>' +
        '<body><nav epub:type="toc" id="toc"><h2>فهرست مطالب</h2><ol>' +
        navlis.join('').replace(/<li[^>]*>/g, '<li>') + '</ol></nav></body></html>' });
    files.push({ name: 'OEBPS/toc.ncx',
      data: '<?xml version="1.0" encoding="UTF-8"?>\n<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">' +
        '<head><meta name="dtb:uid" content="urn:uuid:' + uuid(p) + '"/></head><docTitle><text>' + esc(p.title) + '</text></docTitle><navMap>' +
        ch.map(function (c, i) {
          return '<navPoint id="np' + i + '" playOrder="' + (i + 1) + '"><navLabel><text>' + esc(c.title) +
            '</text></navLabel><content src="' + slug(c, i) + '.xhtml"/></navPoint>';
        }).join('') + '</navMap></ncx>' });
    files.push({ name: 'OEBPS/content.opf',
      data: '<?xml version="1.0" encoding="UTF-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="fa" dir="rtl">' +
        '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">' +
        '<dc:identifier id="bookid">urn:uuid:' + uuid(p) + '</dc:identifier>' +
        '<dc:title>' + esc(p.title) + '</dc:title><dc:language>fa</dc:language>' +
        '<dc:creator>' + esc(p.author) + '</dc:creator><dc:description>' + esc(p.desc) + '</dc:description>' +
        '<dc:publisher>' + esc(p.site) + '</dc:publisher><meta property="dcterms:modified">' + now + '</meta>' +
        '</metadata><manifest>' +
        '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>' +
        '<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>' +
        '<item id="css" href="style.css" media-type="text/css"/>' + coverItem +
        items.join('') + mediaItems.join('') +
        '</manifest><spine toc="ncx" page-progression-direction="rtl">' + spine.join('') + '</spine></package>' });
    return { blob: makeZip(files), name: safe(p.name) + '.epub' };
  }
  function sanitizeXHTML(h) {
    return String(h || '')
      .replace(/<br\s*>/gi, '<br/>').replace(/<hr\s*>/gi, '<hr/>')
      .replace(/<img([^>]*?)\/?>/gi, function (m, a) { return '<img' + a.replace(/\/$/, '') + '/>'; })
      .replace(/&nbsp;/g, '&#160;')
      .replace(/<(input|meta)([^>]*?)\/?>/gi, '<$1$2/>');
  }
  function uuid(p) {
    var s = (p.name + p.title + p.version), h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    var x = ('00000000' + h.toString(16)).slice(-8);
    return x + '-0000-4000-8000-' + x + '0000';
  }
  function safe(s) { return String(s || 'book').replace(/[\\/:*?"<>|\s]+/g, '-'); }

  /* ---------------- CHM (پروژه ی HTML Help) ---------------- */
  function chm(p) {
    var files = [], st = { n: 0 }, ch = flat(p);
    ch.forEach(function (c, i) {
      var body = extractMedia(c.html || '', files, '', st);
      files.push({ name: slug(c, i) + '.htm',
        data: '<html dir="rtl"><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8">' +
          '<title>' + esc(c.title) + '</title><link rel="stylesheet" href="style.css"></head><body>' +
          '<h2>' + esc(c.title) + '</h2>' + body + '<hr><p><a href="index.htm">فهرست مطالب</a></p></body></html>' });
    });
    files.push({ name: 'style.css', data: css(p) });
    files.push({ name: 'index.htm',
      data: '<html dir="rtl"><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"><title>' + esc(p.title) +
        '</title><link rel="stylesheet" href="style.css"></head><body><h1>' + esc(p.title) + '</h1><p>' + esc(p.desc) +
        '</p><nav><ul>' + ch.map(function (c, i) {
          return '<li style="margin-right:' + (c.parent ? 22 : 0) + 'px"><a href="' + slug(c, i) + '.htm">' + esc(c.title) + '</a></li>';
        }).join('') + '</ul></nav><p><small>' + esc(p.author) + ' — ' + esc(p.version) + '</small></p></body></html>' });

    var hhc = '<!DOCTYPE HTML PUBLIC "-//IETF//DTD HTML//EN">\n<HTML><BODY><UL>\n' +
      '<LI><OBJECT type="text/sitemap"><param name="Name" value="' + esc(p.title) + '"><param name="Local" value="index.htm"></OBJECT>\n' +
      (function () {
        var out = '';
        function walk(pid, depth) {
          tree(p, pid).forEach(function (c) {
            var i = ch.indexOf(c);
            out += '<UL>\n<LI><OBJECT type="text/sitemap"><param name="Name" value="' + esc(c.title) +
              '"><param name="Local" value="' + slug(c, i) + '.htm"></OBJECT>\n';
            walk(c.id, depth + 1);
            out += '</UL>\n';
          });
        }
        walk(null, 0); return out;
      })() + '</UL></BODY></HTML>';
    files.push({ name: 'toc.hhc', data: hhc });
    files.push({ name: 'index.hhk',
      data: '<!DOCTYPE HTML PUBLIC "-//IETF//DTD HTML//EN">\n<HTML><BODY><UL>\n' +
        ch.map(function (c, i) {
          return '<LI><OBJECT type="text/sitemap"><param name="Name" value="' + esc(c.title) +
            '"><param name="Local" value="' + slug(c, i) + '.htm"></OBJECT>';
        }).join('\n') + '\n</UL></BODY></HTML>' });
    files.push({ name: safe(p.name) + '.hhp',
      data: '[OPTIONS]\nCompatibility=1.1 or later\nCompiled file=' + safe(p.name) + '.chm\n' +
        'Contents file=toc.hhc\nIndex file=index.hhk\nDefault topic=index.htm\nDisplay compile progress=No\n' +
        'Full-text search=Yes\nLanguage=0x429 Persian\nTitle=' + p.title + '\n\n[FILES]\nindex.htm\n' +
        ch.map(function (c, i) { return slug(c, i) + '.htm'; }).join('\n') + '\nstyle.css\n' +
        files.filter(function (f) { return f.name.indexOf('media/') === 0; }).map(function (f) { return f.name; }).join('\n') +
        '\n\n[INFOTYPES]\n' });
    files.push({ name: 'ساخت-chm.bat',
      data: '@echo off\r\nrem برای کامپایل نیاز به HTML Help Workshop (hhc.exe) دارید\r\n' +
        '"%ProgramFiles(x86)%\\HTML Help Workshop\\hhc.exe" ' + safe(p.name) + '.hhp\r\npause\r\n' });
    files.push({ name: 'راهنما.txt',
      data: 'خروجی CHM\n=========\nاین پوشه، پروژه ی کامل HTML Help است (hhp/hhc/hhk + صفحات htm).\n' +
        'برای تولید فایل نهایی ' + safe(p.name) + '.chm:\n' +
        '۱) نرم افزار رایگان Microsoft HTML Help Workshop را نصب کنید.\n' +
        '۲) فایل ساخت-chm.bat را اجرا کنید یا فایل .hhp را در Workshop باز کرده و Compile بزنید.\n' +
        'خروجی .chm در همین پوشه ساخته می شود و روی ویندوز مستقیماً اجرا می شود.\n' });
    return { blob: makeZip(files), name: safe(p.name) + '-chm-project.zip' };
  }

  /* ---------------- HTML (سایت چند صفحه ای + تک فایل) ---------------- */
  function htmlSite(p) {
    var files = [], st = { n: 0 }, ch = flat(p);
    files.push({ name: 'style.css', data: css(p) });
    ch.forEach(function (c, i) {
      var body = extractMedia(c.html || '', files, '', st);
      files.push({ name: slug(c, i) + '.html',
        data: '<!DOCTYPE html><html lang="fa" dir="rtl"><head><meta charset="utf-8">' +
          '<meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(c.title) +
          '</title><link rel="stylesheet" href="style.css"></head><body><h2>' + esc(c.title) + '</h2>' + body +
          '<hr><p><a href="index.html">بازگشت به فهرست</a></p></body></html>' });
    });
    files.push({ name: 'index.html',
      data: '<!DOCTYPE html><html lang="fa" dir="rtl"><head><meta charset="utf-8">' +
        '<meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(p.title) +
        '</title><link rel="stylesheet" href="style.css"></head><body><h1>' + esc(p.title) + '</h1><p>' + esc(p.desc) + '</p>' +
        ch.map(function (c, i) { return '<a class="card" href="' + slug(c, i) + '.html">' + esc(c.title) + '</a>'; }).join('') +
        '<p><small>' + esc(p.author) + ' | نسخه ' + esc(p.version) + ' | ' + esc(p.site) + '</small></p></body></html>' });
    files.push({ name: 'book-single-file.html', data: generateBookHTML(p, 'final') });
    return { blob: makeZip(files), name: safe(p.name) + '-html.zip' };
  }

  /* ---------------- متن ساده و Markdown ---------------- */
  function text(p) {
    var ch = flat(p), line = '\n' + Array(41).join('=') + '\n';
    var t = p.title + line + 'تهیه کننده: ' + p.author + '\nنسخه: ' + p.version + '\n' + (p.desc || '') + line + '\n';
    ch.forEach(function (c) { t += '\n### ' + c.title + '\n\n' + stripTags(c.html) + '\n' + line; });
    t += '\n' + (p.site || '') + '\n';
    var md = '# ' + p.title + '\n\n> ' + (p.desc || '') + '\n\n**تهیه کننده:** ' + p.author + ' — **نسخه:** ' + p.version + '\n\n---\n\n' +
      ch.map(function (c) { return (c.parent ? '### ' : '## ') + c.title + '\n\n' + stripTags(c.html) + '\n'; }).join('\n');
    return { blob: makeZip([
      { name: safe(p.name) + '.txt', data: t },
      { name: safe(p.name) + '.md', data: md }
    ]), name: safe(p.name) + '-text.zip' };
  }

  /* ---------------- DOCX (Word-ML ساده؛ فقط متن و عنوان ها) ---------------- */
  function docx(p) {
    var ch = flat(p);
    function ex(t) { return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function para(t, o) {
      o = o || {};
      return '<w:p><w:pPr><w:bidi/><w:jc w:val="both"/></w:pPr><w:r><w:rPr><w:rtl/>' +
        (o.b ? '<w:b/><w:bCs/>' : '') +
        (o.sz ? '<w:sz w:val="' + o.sz + '"/><w:szCs w:val="' + o.sz + '"/>' : '') +
        '</w:rPr><w:t xml:space="preserve">' + ex(t) + '</w:t></w:r></w:p>';
    }
    function pageBreak() { return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'; }
    var body = para(p.title || p.name, { b: 1, sz: 44 });
    if (p.author) body += para('تهیه کننده: ' + p.author, { sz: 26 });
    if (p.desc) body += para(p.desc, { sz: 22 });
    ch.forEach(function (c) {
      body += pageBreak() + para(c.title || '', { b: 1, sz: c.parent ? 30 : 36 });
      var h = String(c.html || '')
        .replace(/<\/(p|div|h[1-6]|li|tr|blockquote)>/gi, '\n')
        .replace(/<br[^>]*>/gi, '\n');
      var lines = stripTags(h).split('\n');
      lines.forEach(function (ln) {
        ln = ln.trim();
        if (ln) body += para(ln, { sz: 24 });
      });
    });
    var document = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body +
      '<w:sectPr><w:bidi/><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>';
    var ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>';
    var rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rDoc" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
    return { blob: makeZip([
      { name: '[Content_Types].xml', data: ct },
      { name: '_rels/.rels', data: rels },
      { name: 'word/document.xml', data: document }
    ]), name: safe(p.name) + '.docx' };
  }

  /* ---------------- iOS ---------------- */
  function ios(p) {
    var html = generateBookHTML(p, 'final'), files = [];
    html = html.replace('</head>',
      '<meta name="apple-mobile-web-app-capable" content="yes">\n' +
      '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">\n' +
      '<meta name="apple-mobile-web-app-title" content="' + esc(p.misc.appName) + '">\n' +
      (p.icon ? '<link rel="apple-touch-icon" href="icon.png">\n' : '') +
      '<style>body{padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}</style>\n</head>');
    files.push({ name: 'www/index.html', data: html });
    files.push({ name: 'www/manifest.json', data: manifest(p) });
    if (p.icon) files.push({ name: 'www/icon.png', data: dataURLtoU8(p.icon) });
    files.push({ name: 'config.xml', data: cordovaConfig(p, 'ios') });
    files.push({ name: 'capacitor.config.json', data: JSON.stringify({
      appId: p.misc.pkg, appName: p.misc.appName, webDir: 'www',
      ios: { contentInset: 'always', scrollEnabled: true },
      server: { iosScheme: 'ionic' }
    }, null, 2) });
    files.push({ name: 'ساخت-ios.txt', data:
      'ساخت نسخه ی iOS\n===============\nنیاز به macOS و Xcode دارید.\n\nروش ۱ - Cordova:\n' +
      '  cordova platform add ios\n  cordova build ios\n  سپس پروژه را در Xcode باز و روی دستگاه/App Store منتشر کنید.\n\n' +
      'روش ۲ - Capacitor:\n  npm i @capacitor/core @capacitor/cli @capacitor/ios\n  npx cap add ios\n  npx cap sync\n  npx cap open ios\n\n' +
      'روش ۳ - بدون مک: فایل www/index.html را روی یک آدرس اینترنتی (HTTPS) بگذارید؛\n' +
      'کاربر iOS با Safari آن را باز کرده و از منوی Share گزینه ی «Add to Home Screen» را می زند.\n' +
      'کتاب به صورت تمام صفحه و آفلاین مانند یک برنامه ی بومی اجرا می شود.\n' });
    return { blob: makeZip(files), name: safe(p.name) + '-ios.zip' };
  }

  /* ---------------- ویندوز (Electron + HTA + EXE ساز) ---------------- */
  function windows(p) {
    var html = generateBookHTML(p, 'final'), files = [];
    files.push({ name: 'app/index.html', data: html });
    if (p.icon) files.push({ name: 'app/icon.png', data: dataURLtoU8(p.icon) });
    files.push({ name: 'app/main.js', data:
      "const { app, BrowserWindow } = require('electron');\n" +
      "function win(){\n  const w = new BrowserWindow({ width: 900, height: 700, title: " + JSON.stringify(p.misc.appName) +
      ", icon: __dirname + '/icon.png', autoHideMenuBar: true });\n  w.loadFile('index.html');\n}\n" +
      "app.whenReady().then(win);\napp.on('window-all-closed', () => app.quit());\n" });
    files.push({ name: 'app/package.json', data: JSON.stringify({
      name: safe(p.name).toLowerCase(), version: p.version, description: p.desc, author: p.author,
      main: 'main.js', scripts: { start: 'electron .', dist: 'electron-builder --win portable' },
      build: { appId: p.misc.pkg, productName: p.misc.appName, win: { target: 'nsis', icon: 'icon.png' } },
      devDependencies: { electron: '^31.0.0', 'electron-builder': '^24.13.3' }
    }, null, 2) });
    files.push({ name: safe(p.name) + '.hta', data:
      html.replace('<head>', '<head>\n<hta:application id="bk" applicationname="' + esc(p.misc.appName) +
        '" border="thin" caption="yes" maximizebutton="yes" scroll="auto" singleinstance="yes" icon="icon.png"/>') });
    files.push({ name: 'book-standalone.html', data: html });
    files.push({ name: 'ساخت-exe.txt', data:
      'خروجی ویندوز\n============\n۱) اجرای سریع بدون نصب: فایل ' + safe(p.name) + '.hta را دابل کلیک کنید\n' +
      '   (روی همه ی ویندوزها بدون نصب هیچ چیزی اجرا می شود).\n' +
      '۲) فایل book-standalone.html در هر مرورگری باز می شود.\n' +
      '۳) ساخت فایل EXE با Electron:\n   cd app\n   npm install\n   npm start        (اجرا)\n   npm run dist     (ساخت نصاب EXE در پوشه ی dist)\n' });
    return { blob: makeZip(files), name: safe(p.name) + '-windows.zip' };
  }

  /* ---------------- PWA (همه ی پلتفرم ها) ---------------- */
  function pwa(p) {
    var html = generateBookHTML(p, 'final'), files = [];
    html = html.replace('</head>', '<link rel="manifest" href="manifest.json">\n' +
      '<script>if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js")<\/script>\n</head>');
    files.push({ name: 'index.html', data: html });
    files.push({ name: 'manifest.json', data: manifest(p) });
    files.push({ name: 'sw.js', data:
      "const C='book-v" + p.version + "';\n" +
      "self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(['index.html','manifest.json'])));self.skipWaiting()});\n" +
      "self.addEventListener('fetch',e=>{e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)))});\n" });
    if (p.icon) files.push({ name: 'icon.png', data: dataURLtoU8(p.icon) });
    files.push({ name: 'راهنما.txt', data:
      'نسخه ی PWA\n=========\nاین پوشه را روی هر هاست HTTPS آپلود کنید. کتاب روی اندروید، iOS، ویندوز، مک و لینوکس\n' +
      'قابل «نصب» است (Add to Home Screen / Install App) و کاملاً آفلاین کار می کند.\n' });
    return { blob: makeZip(files), name: safe(p.name) + '-pwa.zip' };
  }

  function manifest(p) {
    return JSON.stringify({
      name: p.title, short_name: p.misc.appName, description: p.desc, lang: 'fa', dir: 'rtl',
      start_url: 'index.html', display: 'standalone',
      orientation: p.misc.orientation === 'auto' ? 'any' : p.misc.orientation,
      background_color: p.look.pageBg, theme_color: p.look.headerBg,
      icons: p.icon ? [{ src: 'icon.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' }] : []
    }, null, 2);
  }
  function cordovaConfig(p, plat) {
    return '<?xml version="1.0" encoding="utf-8"?>\n<widget id="' + p.misc.pkg + '" version="' + p.version +
      '" xmlns="http://www.w3.org/ns/widgets" xmlns:cdv="http://cordova.apache.org/ns/1.0">\n' +
      '  <name>' + esc(p.misc.appName) + '</name>\n  <description>' + esc(p.desc) + '</description>\n' +
      '  <author email="' + esc(p.email) + '" href="' + esc(p.site) + '">' + esc(p.author) + '</author>\n' +
      '  <content src="index.html" />\n  <access origin="*" />\n' +
      '  <preference name="Orientation" value="' + p.misc.orientation + '" />\n' +
      '  <preference name="Fullscreen" value="false" />\n' +
      (plat === 'android'
        ? '  <preference name="android-minSdkVersion" value="' + p.misc.minSdk + '" />\n' +
          '  <preference name="AndroidWindowSplashScreenBackground" value="' + p.look.headerBg + '" />\n' +
          '  <platform name="android">\n    <icon src="www/icon.png" density="xxhdpi" />\n  </platform>\n'
        : '  <preference name="deployment-target" value="13.0" />\n' +
          '  <platform name="ios">\n    <icon src="www/icon.png" width="1024" height="1024" />\n  </platform>\n') +
      '</widget>\n';
  }
  function ciWorkflow(p) {
    return 'name: Build APK\non: [push, workflow_dispatch]\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n' +
      '      - uses: actions/checkout@v4\n      - uses: actions/setup-java@v4\n        with:\n          distribution: temurin\n          java-version: "17"\n' +
      '      - uses: android-actions/setup-android@v3\n      - run: npm install -g cordova\n' +
      '      - run: cordova platform add android\n      - run: cordova build android\n' +
      '      - uses: actions/upload-artifact@v4\n        with:\n          name: ' + safe(p.name) + '-apk\n' +
      '          path: platforms/android/app/build/outputs/apk/**/*.apk\n';
  }

  return { epub: epub, chm: chm, html: htmlSite, text: text, docx: docx, ios: ios, windows: windows, pwa: pwa };
})();
