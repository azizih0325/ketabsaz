/* ===== نرمال‌سازی فارسی و تاریخ شمسی (ماژول جدا از app.js — نسخه ۶.۱۳.۰) ===== */
/* ---------- نرمال سازی متن فارسی برای جستجو ---------- */
var NMAP = {
  'ي': 'ی', 'ك': 'ک', 'إ': 'ا', 'أ': 'ا', 'ٱ': 'ا', 'ة': 'ه', 'ؤ': 'و', 'ئ': 'ی', 'ٔ': '',
  'ً': '', 'ٌ': '', 'ٍ': '', 'َ': '', 'ُ': '', 'ِ': '', 'ّ': '', 'ْ': '', 'ـ': '', '\u200c': ' ',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9'
};
function norm(s) {
  s = String(s == null ? '' : s).toLowerCase();
  var o = '';
  for (var i = 0; i < s.length; i++) {
    var c = s[i];
    o += (c in NMAP) ? NMAP[c] : c;
  }
  return o.replace(/\s+/g, ' ').trim();
}

/* ---------- تاریخ شمسی ---------- */
var JBREAKS = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
function _div(a, b) { return ~~(a / b); }
function _mod(a, b) { return a - ~~(a / b) * b; }
function _jalCal(jy) {
  var bl = JBREAKS.length, gy = jy + 621, leapJ = -14, jp = JBREAKS[0], jm, jump, leap, leapG, march, n, i;
  for (i = 1; i < bl; i += 1) { jm = JBREAKS[i]; jump = jm - jp; if (jy < jm) break; leapJ = leapJ + _div(jump, 33) * 8 + _div(_mod(jump, 33), 4); jp = jm; }
  n = jy - jp;
  leapJ = leapJ + _div(n, 33) * 8 + _div(_mod(n, 33) + 3, 4);
  if (_mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
  leapG = _div(gy, 4) - _div((_div(gy, 100) + 1) * 3, 4) - 150;
  march = 20 + leapJ - leapG;
  if (jump - n < 6) n = n - jump + _div(jump + 4, 33) * 33;
  leap = _mod(_mod(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;
  return { leap: leap, gy: gy, march: march };
}
function _g2d(gy, gm, gd) {
  var d = _div((gy + _div(gm - 8, 6) + 100100) * 1461, 4) + _div(153 * _mod(gm + 9, 12) + 2, 5) + gd - 34840408;
  return d - _div(_div(gy + 100100 + _div(gm - 8, 6), 100) * 3, 4) + 752;
}
function _d2j(jdn) {
  var gy = _d2g(jdn).gy, jy = gy - 621, r = _jalCal(jy), jdn1f = _g2d(gy, 3, r.march), k, jm, jd;
  k = jdn - jdn1f;
  if (k >= 0) {
    if (k <= 185) { jm = 1 + _div(k, 31); jd = _mod(k, 31) + 1; return { jy: jy, jm: jm, jd: jd }; }
    else k -= 186;
  } else { jy -= 1; k += 179; if (r.leap === 1) k += 1; }
  jm = 7 + _div(k, 30); jd = _mod(k, 30) + 1;
  return { jy: jy, jm: jm, jd: jd };
}
function _d2g(jdn) {
  var j = 4 * jdn + 139361631;
  j = j + _div(_div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  var i = _div(_mod(j, 1461), 4) * 5 + 308;
  return {
    gd: _div(_mod(i, 153), 5) + 1,
    gm: _mod(_div(i, 153), 12) + 1,
    gy: _div(j, 1461) - 100100 + _div(8 - _mod(_div(i, 153), 12) + 1, 6)
  };
}
function faNum(n) { return String(n).replace(/\d/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[+d]; }); }
function jDate(ts) {
  var d = new Date(ts);
  return _d2j(_g2d(d.getFullYear(), d.getMonth() + 1, d.getDate()));
}
function jStr(ts) { var j = jDate(ts); return faNum(j.jy + '/' + (j.jm < 10 ? '0' : '') + j.jm + '/' + (j.jd < 10 ? '0' : '') + j.jd); }
function jStrFull(ts) {
  var d = new Date(ts), hh = d.getHours(), mm = d.getMinutes();
  return jStr(ts) + ' — ' + faNum((hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm);
}
function jFileDate(ts) { var j = jDate(ts); return j.jy + '_' + (j.jm < 10 ? '0' : '') + j.jm + '_' + (j.jd < 10 ? '0' : '') + j.jd; }
