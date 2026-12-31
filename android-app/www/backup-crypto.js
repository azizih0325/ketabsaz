/* ===== رمزنگاری آفلاین AES-GCM + PBKDF2 (ماژول جدا از app.js — نسخه ۶.۱۳.۰) =====
   برای پشتیبان رمزدار و رمزنگاری واقعی سرفصل‌ها (enc) استفاده می‌شود */
/* رمزگذاری آفلاین پشتیبان (AES-GCM + PBKDF2) */
function wcrypto() { return !!(window.crypto && crypto.subtle && crypto.subtle.importKey); }
function b64U8(u) { var s = ''; for (var i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
function uB64(s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
function encBackup(json, pass) {
  var salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), te = new TextEncoder();
  return crypto.subtle.importKey('raw', te.encode(pass), 'PBKDF2', false, ['deriveKey']).then(function (k) {
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: 120000, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  }).then(function (key) {
    return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, te.encode(json));
  }).then(function (buf) {
    return { app: 'bookmaker', enc: 'AES-GCM-1', salt: b64U8(salt), iv: b64U8(iv), data: b64U8(new Uint8Array(buf)) };
  });
}
function decBackup(obj, pass) {
  var salt = uB64(obj.salt), iv = uB64(obj.iv), data = uB64(obj.data), te = new TextEncoder();
  return crypto.subtle.importKey('raw', te.encode(pass), 'PBKDF2', false, ['deriveKey']).then(function (k) {
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: 120000, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  }).then(function (key) {
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, key, data);
  }).then(function (buf) {
    return new TextDecoder().decode(buf);
  });
}
