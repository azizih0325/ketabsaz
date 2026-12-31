/* ===== سازنده QR آفلاین (ماژول جدا از app.js — نسخه ۶.۱۳.۰) =====
   حالت بایت، UTF-8، نسخه ۱ تا ۶، خطای M، انتخاب ماسک خودکار */
/* ===== QR ساز کامل آفلاین (حالت بایت، UTF-8، نسخه ۱ تا ۶، خطای M، انتخاب ماسک خودکار) ===== */
function qrGen(text) {
  var bytes;
  try { bytes = new TextEncoder().encode(String(text)); } catch (e) { return null; }
  var CAPS = [14, 26, 42, 62, 84, 106], ECCLEN = [10, 16, 26, 18, 24, 16],
      BLOCKS = [[16], [28], [44], [32, 32], [43, 43], [27, 27, 27, 27]],
      TOTAL = [26, 44, 70, 100, 134, 172];
  var vi = -1;
  for (var i = 0; i < 6; i++) { if (bytes.length <= CAPS[i]) { vi = i; break; } }
  if (vi < 0) return null;
  var nB = BLOCKS[vi], eccLen = ECCLEN[vi], total = TOTAL[vi], dataCap = 0;
  nB.forEach(function (b) { dataCap += b; });
  /* میدان متناهی GF(256) */
  var EXP = new Uint8Array(512), LOG = new Uint8Array(256), x = 1;
  for (var g = 0; g < 255; g++) { EXP[g] = x; LOG[x] = g; x <<= 1; if (x & 0x100) x ^= 0x11d; }
  for (var g2 = 255; g2 < 512; g2++) EXP[g2] = EXP[g2 - 255];
  function gmul(a, b) { return (a && b) ? EXP[LOG[a] + LOG[b]] : 0; }
  function genPoly(n) {
    var poly = [1];
    for (var k = 0; k < n; k++) {
      var np = new Array(poly.length + 1);
      for (var j = 0; j < np.length; j++) np[j] = 0;
      for (var j2 = 0; j2 < poly.length; j2++) {
        np[j2] ^= gmul(poly[j2], 1);
        np[j2 + 1] ^= gmul(poly[j2], EXP[k]);
      }
      poly = np;
    }
    return poly;
  }
  /* داده: مود بایت + شمارنده + بایت ها + پایان + لایه */
  var bits = '0100';
  var cnt = bytes.length.toString(2);
  while (cnt.length < 8) cnt = '0' + cnt;
  bits += cnt;
  for (var b2 = 0; b2 < bytes.length; b2++) { var bb = bytes[b2].toString(2); while (bb.length < 8) bb = '0' + bb; bits += bb; }
  var capBits = dataCap * 8;
  var term = Math.min(4, capBits - bits.length);
  for (var t = 0; t < term; t++) bits += '0';
  while (bits.length % 8) bits += '0';
  var dataCW = [];
  for (var p2 = 0; p2 < bits.length; p2 += 8) dataCW.push(parseInt(bits.substr(p2, 8), 2));
  var padB = [0xec, 0x11], pi = 0;
  while (dataCW.length < dataCap) dataCW.push(padB[pi++ % 2]);
  /* تقسیم به بلوک + رید-سولومون */
  var gP = genPoly(eccLen), blocks = [], pos = 0;
  nB.forEach(function (bn) { blocks.push(dataCW.slice(pos, pos + bn)); pos += bn; });
  var eccs = blocks.map(function (bk) {
    var rem = bk.slice();
    for (var m2 = 0; m2 < bk.length; m2++) {
      var fac = rem[m2];
      if (fac) for (var n2 = 0; n2 < gP.length; n2++) rem[m2 + n2] ^= gmul(gP[n2], fac);
    }
    return rem.slice(bk.length);
  });
  var inter = [];
  var maxLen = 0; blocks.forEach(function (bk) { maxLen = Math.max(maxLen, bk.length); });
  for (var q2 = 0; q2 < maxLen; q2++) blocks.forEach(function (bk) { if (q2 < bk.length) inter.push(bk[q2]); });
  for (var q3 = 0; q3 < eccLen; q3++) eccs.forEach(function (ec) { inter.push(ec[q3]); });
  /* ماتریس */
  var ver = vi + 1, size = 17 + 4 * ver, M = [], RES = [];
  for (var r2 = 0; r2 < size; r2++) { M.push(new Uint8Array(size)); RES.push(new Uint8Array(size)); }
  function finder(r, c) {
    for (var dr = -1; dr <= 7; dr++) for (var dc = -1; dc <= 7; dc++) {
      var rr = r + dr, cc = c + dc; if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
      var on = (dr >= 0 && dr <= 6 && (dc === 0 || dc === 6)) || (dc >= 0 && dc <= 6 && (dr === 0 || dr === 6)) || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
      M[rr][cc] = on ? 1 : 0; RES[rr][cc] = 1;
    }
  }
  finder(0, 0); finder(0, size - 7); finder(size - 7, 0);
  for (var tm = 8; tm < size - 8; tm++) { M[6][tm] = (tm + 1) % 2; M[tm][6] = (tm + 1) % 2; RES[6][tm] = 1; RES[tm][6] = 1; }
  if (ver >= 2) {
    var ar = size - 7;
    for (var dr2 = -2; dr2 <= 2; dr2++) for (var dc2 = -2; dc2 <= 2; dc2++) {
      M[ar + dr2][ar + dc2] = (Math.max(Math.abs(dr2), Math.abs(dc2)) !== 1) ? 1 : 0;
      RES[ar + dr2][ar + dc2] = 1;
    }
  }
  /* نواحی اطلاعات قالب رزرو شوند */
  for (var fr = 0; fr <= 8; fr++) { RES[fr][8] = 1; RES[8][fr] = 1; }
  for (var fr2 = 1; fr2 <= 8; fr2++) { RES[8][size - fr2] = 1; RES[size - fr2][8] = 1; }
  M[size - 8][8] = 1; /* ماژول تیرک */
  /* زیگزاگ */
  var dirUp = true, cwI = 0;
  for (var col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (var st = 0; st < size; st++) {
      var row = dirUp ? size - 1 - st : st;
      for (var cso = 0; cso < 2; cso++) {
        var cc2 = col - cso;
        if (M[row][cc2] || RES[row][cc2]) continue;
        var bit = 0;
        if (cwI < inter.length * 8) bit = (inter[cwI >> 3] >> (7 - (cwI & 7))) & 1;
        cwI++;
        M[row][cc2] = bit ? 2 : 3; /* موقت: مقدار + قابل ماسک */
      }
    }
    dirUp = !dirUp;
  }
  /* ماسک و قالب */
  function maskFn(k, r, c) {
    switch (k) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return ((r >> 1) + Math.floor(c / 3)) % 2 === 0;
      case 5: return (r * c) % 2 + (r * c) % 3 === 0;
      case 6: return ((r * c) % 2 + (r * c) % 3) % 2 === 0;
      default: return ((r * c) % 3 + (r + c) % 2) % 2 === 0;
    }
  }
  function bch15(d5) {
    var v = d5 << 10;
    for (var b3 = 14; b3 >= 10; b3--) { if (v & (1 << b3)) v ^= 0x537 << (b3 - 10); }
    return ((d5 << 10) | v) ^ 0x5412;
  }
  function placeFmt(k) {
    var f = bch15(k); /* سطح M = ۰۰ */
    for (var i2 = 0; i2 < 15; i2++) {
      var bitv = (f >> i2) & 1 ? 1 : 0;
      if (i2 < 6) M[i2][8] = bitv;                 /* ستون ۸، سطر های ۰..۵ */
      else if (i2 === 6) M[7][8] = bitv;           /* ستون ۸، سطر ۷ */
      else if (i2 === 7) M[8][8] = bitv;           /* مرکز */
      else if (i2 === 8) M[8][7] = bitv;           /* ردیف ۸، ستون ۷ */
      else M[8][14 - i2] = bitv;                   /* ردیف ۸، ستون های ۶..۰ */
      if (i2 < 8) M[8][size - 1 - i2] = bitv;      /* ردیف ۸، سمت چپ پایین */
      else M[size - 15 + i2][8] = bitv;            /* ستون ۸، سمت پایین */
    }
  }
  /* باید ناحیه قالب از ماسک مستثنا باشد: جایگذاری ماسک فقط روی ۲/۳ */
  function applyMask(k) {
    for (var r3 = 0; r3 < size; r3++) for (var c3 = 0; c3 < size; c3++) {
      var v = M[r3][c3];
      if (v === 2 || v === 3) {
        var mv = maskFn(k, r3, c3);
        var bit2 = v === 2 ? 1 : 0;
        M[r3][c3] = (mv ? 1 - bit2 : bit2);
      }
    }
  }
  function penalty() {
    var pen = 0, dark = 0;
    for (var r4 = 0; r4 < size; r4++) for (var c4 = 0; c4 < size; c4++) if (M[r4][c4] === 1) dark++;
    /* ردیف/ستون های پشت سر هم */
    for (var r5 = 0; r5 < size; r5++) {
      var run = 1;
      for (var c5 = 1; c5 < size; c5++) {
        if (M[r5][c5] === M[r5][c5 - 1]) { run++; if (run === 5) pen += 3; else if (run > 5) pen += 1; }
        else run = 1;
      }
    }
    for (var c6 = 0; c6 < size; c6++) {
      var run2 = 1;
      for (var r6 = 1; r6 < size; r6++) {
        if (M[r6][c6] === M[r6 - 1][c6]) { run2++; if (run2 === 5) pen += 3; else if (run2 > 5) pen += 1; }
        else run2 = 1;
      }
    }
    /* بلوک های ۲×۲ یکسان */
    for (var r7 = 0; r7 < size - 1; r7++) for (var c7 = 0; c7 < size - 1; c7++) {
      var v0 = M[r7][c7];
      if (M[r7][c7 + 1] === v0 && M[r7 + 1][c7] === v0 && M[r7 + 1][c7 + 1] === v0) pen += 3;
    }
    /* الگوهای شبیه یابنده (قاعده ی ۳) */
    var P1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0], P2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
    function seqAt(r, c, dr, dc, seq) {
      for (var z = 0; z < 11; z++) { var vr = r + dr * z, vc = c + dc * z; if (vr < 0 || vc < 0 || vr >= size || vc >= size) return false; if ((M[vr][vc] === 1 ? 1 : 0) !== seq[z]) return false; }
      return true;
    }
    for (var r8 = 0; r8 < size; r8++) for (var c8 = 0; c8 < size; c8++) {
      if (seqAt(r8, c8, 0, 1, P1) || seqAt(r8, c8, 0, 1, P2)) pen += 40;
      if (seqAt(r8, c8, 1, 0, P1) || seqAt(r8, c8, 1, 0, P2)) pen += 40;
    }
    /* نسبت تیرکی (قاعده ی ۴) */
    var ratio = Math.abs(dark * 100 / (size * size) - 50) / 5;
    pen += Math.floor(ratio) * 10;
    return pen;
  }
  var RAW = M.map(function (row) { return Uint8Array.from(row); });
  var bestK = 0, bestP = Infinity;
  for (var k2 = 0; k2 < 8; k2++) {
    M = RAW.map(function (row) { return Uint8Array.from(row); });
    applyMask(k2); placeFmt(k2);
    var pp = penalty();
    if (pp < bestP) { bestP = pp; bestK = k2; }
  }
  M = RAW.map(function (row) { return Uint8Array.from(row); });
  applyMask(bestK); placeFmt(bestK);
  return { size: size, get: function (r, c) { return M[r][c] === 1; } };
}
function qrPng(text, scale) {
  var qr = qrGen(text);
  if (!qr) return null;
  var sc = scale || 8, q = 4, w = (qr.size + q * 2) * sc;
  var cv = document.createElement('canvas'); cv.width = w; cv.height = w;
  var c = cv.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, w, w);
  c.fillStyle = '#000';
  for (var r = 0; r < qr.size; r++) for (var col = 0; col < qr.size; col++)
    if (qr.get(r, col)) c.fillRect((col + q) * sc, (r + q) * sc, sc, sc);
  return cv.toDataURL('image/png');
}
