/* ===== سازنده ی APK درون مرورگری =====
   قالب APK از پیش کامپایل شده را می گیرد، محتوای کتاب/آیکون/نام بسته/عنوان را تزریق
   و خروجی را با کلید RSA (امضای JAR v1) امضا می کند → یک APK کاملاً نصب شدنی.
   کتاب ساز اندروید — حمید عزیزی */
var APKMAKER = (function () {

  var PKG_PH = 'ir.learnniko.bkXXXXXXXX';
  var LBL_PH = 'کتابXXXXXXXXXXXXXXXXXXXX';   /* ۲۴ کاراکتر */

  function b64d(s) {
    var bin = atob(s), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  function b64e(u) {
    var s = '', C = 0x8000;
    for (var i = 0; i < u.length; i += C) s += String.fromCharCode.apply(null, u.subarray(i, i + C));
    return btoa(s);
  }
  function u8(str) { return new TextEncoder().encode(str); }
  function cat() {
    var a = [].slice.call(arguments), n = a.reduce(function (s, x) { return s + x.length; }, 0);
    var o = new Uint8Array(n), p = 0;
    a.forEach(function (x) { o.set(x, p); p += x.length; });
    return o;
  }
  function sha256(data) { return crypto.subtle.digest('SHA-256', data).then(function (b) { return new Uint8Array(b); }); }

  /* ---------- خواندن ZIP (فقط entryهای Stored) ---------- */
  function readZip(buf) {
    var dv = new DataView(buf.buffer, buf.byteOffset, buf.length), i, eocd = -1;
    for (i = buf.length - 22; i >= 0; i--) { if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; } }
    if (eocd < 0) throw new Error('قالب APK معتبر نیست');
    var count = dv.getUint16(eocd + 10, true), cdOff = dv.getUint32(eocd + 16, true), p = cdOff, out = [];
    for (var k = 0; k < count; k++) {
      var method = dv.getUint16(p + 10, true);
      var csize = dv.getUint32(p + 20, true);
      var nameLen = dv.getUint16(p + 28, true), extraLen = dv.getUint16(p + 30, true), cmtLen = dv.getUint16(p + 32, true);
      var lho = dv.getUint32(p + 42, true);
      var name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nameLen));
      var lNameLen = dv.getUint16(lho + 26, true), lExtraLen = dv.getUint16(lho + 28, true);
      var dataOff = lho + 30 + lNameLen + lExtraLen;
      if (method !== 0) throw new Error('قالب باید بدون فشرده سازی باشد: ' + name);
      if (!/\/$/.test(name)) out.push({ name: name, data: buf.subarray(dataOff, dataOff + csize) });
      p += 46 + nameLen + extraLen + cmtLen;
    }
    return out;
  }

  /* ---------- جایگزینی رشته ی UTF-16LE با طول یکسان ---------- */
  function replaceU16(data, from, to) {
    var f = [], t = [], i, c;
    for (i = 0; i < from.length; i++) { c = from.charCodeAt(i); f.push(c & 255, c >> 8); }
    for (i = 0; i < to.length; i++) { c = to.charCodeAt(i); t.push(c & 255, c >> 8); }
    if (f.length !== t.length) throw new Error('طول جانگهدار برابر نیست');
    outer:
    for (i = 0; i + f.length <= data.length; i++) {
      for (var j = 0; j < f.length; j++) if (data[i + j] !== f[j]) continue outer;
      for (j = 0; j < t.length; j++) data[i + j] = t[j];
    }
    return data;
  }
  function pad(s, n) {
    /* یکسان با ApkBuilder.java: برش و پدینگ با فاصله تا طول ثابت */
    s = String(s || 'کتاب').replace(/\s+/g, ' ').trim();
    if (s.length > n) s = s.substring(0, n);
    while (s.length < n) s += ' ';
    return s;
  }
  function hash8(s) {
    /* یکسان با ApkBuilder.java: FNV-1a سی‌ودوبیتی دقیق (Math.imul = سرریز int در جاوا) */
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul ? Math.imul(h, 16777619) : (h * 16777619);
      h = h >>> 0;
    }
    return ('0000000' + h.toString(16)).slice(-8);
  }

  /* ---------- پچ versionCode در AndroidManifest باینری ---------- */
  function manifestVcOffset(data) {
    var dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
    function u16(o) { return dv.getUint16(o, true); }
    function u32(o) { return dv.getUint32(o, true); }
    function u8var(p) { return (data[p] & 0x80) ? [((data[p] & 0x7f) << 8) | data[p + 1], p + 2] : [data[p], p + 1]; }
    var strings = [], vcIdx = -1, off = 8;
    if (data.length < 8) return -1;
    while (off + 8 <= data.length) {
      var type = u16(off), size = u32(off + 4);
      if (size < 8 || off + size > data.length) break;
      if (type === 1) {
        var count = u32(off + 8), flags = u32(off + 16), stringsStart = u32(off + 20);
        var utf8 = (flags & 0x100) !== 0, base = off + stringsStart;
        for (var i = 0; i < count; i++) {
          var p = base + u32(off + 28 + i * 4), str = '';
          if (utf8) {
            var r2 = u8var(u8var(p)[1]);
            str = new TextDecoder('utf-8').decode(data.subarray(r2[1], r2[1] + r2[0]));
          } else {
            var len = u16(p); p += 2;
            if (len & 0x8000) { len = ((len & 0x7fff) << 16) | u16(p); p += 2; }
            for (var j = 0; j < len; j++) str += String.fromCharCode(u16(p + j * 2));
          }
          strings.push(str);
          if (str === 'versionCode') vcIdx = i;
        }
      } else if (type === 0x0102 && vcIdx > -1) {
        if (strings[u32(off + 20)] === 'manifest') {
          var attrStart = u16(off + 24), attrSize = u16(off + 26), attrCount = u16(off + 28);
          var aBase = off + 16 + attrStart;
          for (var a = 0; a < attrCount; a++) {
            var ao = aBase + a * attrSize;
            if (ao + 20 > data.length) break;
            if (u32(ao + 4) === vcIdx) return ao + 16;
          }
        }
      }
      off += size;
    }
    return -1;
  }
  function patchVersionCode(data, vc) {
    var loc = manifestVcOffset(data);
    if (loc < 0) return false;
    new DataView(data.buffer, data.byteOffset, data.byteLength).setUint32(loc, vc >>> 0, true);
    return true;
  }
  function findVersionCode(data) {
    var loc = manifestVcOffset(data);
    return loc < 0 ? -1 : new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(loc, true);
  }

  /* ---------- DER / PKCS#7 ---------- */
  function der(tag, content) {
    var len = content.length, head;
    if (len < 128) head = [tag, len];
    else {
      var bytes = [];
      var v = len;
      while (v > 0) { bytes.unshift(v & 255); v >>= 8; }
      head = [tag, 0x80 | bytes.length].concat(bytes);
    }
    return cat(new Uint8Array(head), content);
  }
  function oid(bytes) { return der(0x06, new Uint8Array(bytes)); }
  var OID_SHA256 = [0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x02, 0x01];
  var OID_RSA = [0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01];
  var OID_DATA = [0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x07, 0x01];
  var OID_SIGNED = [0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x07, 0x02];
  function algId(o) { return der(0x30, cat(oid(o), new Uint8Array([5, 0]))); }
  function intDer(bytes) {
    var b = bytes;
    if (b[0] & 0x80) b = cat(new Uint8Array([0]), b);
    return der(0x02, b);
  }
  function pkcs7(certDer, issuerDer, serialBytes, signature) {
    var signerInfo = der(0x30, cat(
      der(0x02, new Uint8Array([1])),
      der(0x30, cat(issuerDer, intDer(serialBytes))),
      algId(OID_SHA256), algId(OID_RSA),
      der(0x04, signature)));
    var signedData = der(0x30, cat(
      der(0x02, new Uint8Array([1])),
      der(0x31, algId(OID_SHA256)),
      der(0x30, oid(OID_DATA)),
      der(0xA0, certDer),
      der(0x31, signerInfo)));
    return der(0x30, cat(oid(OID_SIGNED), der(0xA0, signedData)));
  }

  /* ---------- ساخت APK ---------- */
  function build(bookHtml, title, iconU8, opts) {
    if (!APKTPL || !APKTPL.key || !APKTPL.cert) return Promise.reject(new Error('کلید امضای قالب کتاب در این نسخه وجود ندارد (بیلد بدون تزریق Secret ساخته شده است)'));
    var tpl = readZip(b64d(APKTPL.apk));
    opts = opts || {};
    var suffix = /^[0-9a-f]{8}$/.test(opts.pkgSuffix || '') ? opts.pkgSuffix : hash8(title || 'book'); /* پکیج ثابت پروژه (یکسان با جاوا) */
    var pkg = 'ir.learnniko.bk' + suffix;
    var vc = parseInt(opts.versionCode, 10) >= 1 ? parseInt(opts.versionCode, 10) : 1;
    var files = tpl.map(function (f) {
      var data = new Uint8Array(f.data);   /* کپی */
      if (f.name === 'AndroidManifest.xml') {
        data = replaceU16(data, PKG_PH, pkg);
        data = replaceU16(data, LBL_PH, pad(title, LBL_PH.length));
        if (!patchVersionCode(data, vc)) throw new Error('قالب APK از تنظیم نسخه کتاب پشتیبانی نمی‌کند');
      } else if (f.name === 'assets/book.html') {
        data = u8(bookHtml);
      } else if (iconU8 && /^res\/mipmap.*ic_launcher\.png$/.test(f.name)) {
        data = iconU8;
      }
      return { name: f.name, data: data };
    });
    if (!files.some(function (f) { return f.name === 'assets/book.html'; }))
      files.push({ name: 'assets/book.html', data: u8(bookHtml) });

    /* MANIFEST.MF */
    return Promise.all(files.map(function (f) { return sha256(f.data); })).then(function (digs) {
      var mf = 'Manifest-Version: 1.0\r\nCreated-By: BookMaker 5.0 (Hamid Azizi)\r\n\r\n';
      var sections = files.map(function (f, i) {
        return 'Name: ' + f.name + '\r\nSHA-256-Digest: ' + b64e(digs[i]) + '\r\n\r\n';
      });
      mf += sections.join('');
      var mfU8 = u8(mf);
      var mainAttr = u8(mf.substring(0, mf.indexOf('\r\n\r\n') + 4));
      return Promise.all([sha256(mfU8), sha256(mainAttr)].concat(sections.map(function (s) { return sha256(u8(s)); })))
        .then(function (d2) {
          var sf = 'Signature-Version: 1.0\r\nCreated-By: BookMaker 5.0 (Hamid Azizi)\r\n' +
            'SHA-256-Digest-Manifest: ' + b64e(d2[0]) + '\r\n' +
            'SHA-256-Digest-Manifest-Main-Attributes: ' + b64e(d2[1]) + '\r\n\r\n';
          files.forEach(function (f, i) {
            sf += 'Name: ' + f.name + '\r\nSHA-256-Digest: ' + b64e(d2[i + 2]) + '\r\n\r\n';
          });
          var sfU8 = u8(sf);
          return crypto.subtle.importKey('pkcs8', b64d(APKTPL.key),
            { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
            .then(function (key) { return crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, sfU8); })
            .then(function (sigBuf) {
              var p7 = pkcs7(b64d(APKTPL.cert), b64d(APKTPL.issuer), b64d(APKTPL.serial), new Uint8Array(sigBuf));
              var out = [
                { name: 'META-INF/MANIFEST.MF', data: mfU8 },
                { name: 'META-INF/CERT.SF', data: sfU8 },
                { name: 'META-INF/CERT.RSA', data: p7 }
              ].concat(files);
              return { blob: makeZip(out), pkg: pkg, versionCode: vc };
            });
        });
    });
  }

  return {
    build: build,
    _test: {
      patchVersionCode: patchVersionCode, findVersionCode: findVersionCode,
      readZip: readZip, hash8: hash8,
      hasTemplate: function () { return !!(APKTPL && APKTPL.key && APKTPL.cert && APKTPL.apk); }
    }
  };
})();
