/* ===== درهم‌سازی SHA-256 خالص JS (ماژول جدا از app.js — نسخه ۶.۱۳.۰) =====
   برای هش PIN برنامه و پاسخ سؤال بازیابی. توجه: ورودی کوتاه (PIN) بدون نمک هش می‌شود؛ قفل محلی است، نه حفاظت کامل. */
/* ---------- درهم سازی SHA-256 برای رمز برنامه ---------- */
var K256 = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
function sha256(str) {
  var s = unescape(encodeURIComponent(String(str))), l = s.length, words = [], i, j;
  for (i = 0; i < l; i++) words[i >> 2] = (words[i >> 2] || 0) | (s.charCodeAt(i) << (24 - (i % 4) * 8));
  words[l >> 2] = (words[l >> 2] || 0) | (0x80 << (24 - (l % 4) * 8));
  var nb = (((l + 8) >> 6) + 1) << 4;
  for (i = 0; i < nb; i++) words[i] = words[i] | 0;
  words[nb - 1] = l * 8;
  var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  function rotr(x, n) { return ((x >>> n) | (x << (32 - n))) >>> 0; }
  for (i = 0; i < nb; i += 16) {
    var w = words.slice(i, i + 16), a = H.slice(), t1, t2;
    for (j = 0; j < 64; j++) {
      if (j >= 16) {
        var s0 = rotr(w[j - 15], 7) ^ rotr(w[j - 15], 18) ^ (w[j - 15] >>> 3);
        var s1 = rotr(w[j - 2], 17) ^ rotr(w[j - 2], 19) ^ (w[j - 2] >>> 10);
        w[j] = (w[j - 16] + s0 + w[j - 7] + s1) | 0;
      }
      var S1 = rotr(a[4], 6) ^ rotr(a[4], 11) ^ rotr(a[4], 25);
      var ch = ((a[4] & a[5]) ^ (~a[4] & a[6])) >>> 0;
      t1 = (a[7] + S1 + ch + (K256[j] >>> 0) + (w[j] >>> 0)) | 0;
      var S0 = rotr(a[0], 2) ^ rotr(a[0], 13) ^ rotr(a[0], 22);
      var maj = ((a[0] & a[1]) ^ (a[0] & a[2]) ^ (a[1] & a[2])) >>> 0;
      t2 = (S0 + maj) | 0;
      a[7] = a[6]; a[6] = a[5]; a[5] = a[4]; a[4] = (a[3] + t1) | 0;
      a[3] = a[2]; a[2] = a[1]; a[1] = a[0]; a[0] = (t1 + t2) | 0;
    }
    for (j = 0; j < 8; j++) H[j] = (H[j] + a[j]) | 0;
  }
  var out = '';
  for (i = 0; i < 8; i++) { out += ('00000000' + ((H[i] >>> 0).toString(16))).slice(-8); }
  return out;
}
