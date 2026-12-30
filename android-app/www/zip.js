/* mini ZIP writer (store method) - بدون نیاز به کتابخانه بیرونی */
(function (g) {
  var T = (function () {
    var t = new Uint32Array(256), c, n, k;
    for (n = 0; n < 256; n++) {
      c = n;
      for (k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(u8) {
    var c = 0xffffffff;
    for (var i = 0; i < u8.length; i++) c = T[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  function enc(s) { return new TextEncoder().encode(s); }
  function dosTime(d) {
    return ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() / 2)) & 0xffff;
  }
  function dosDate(d) {
    return (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xffff;
  }
  function W(arr) {
    var len = arr.reduce(function (a, b) { return a + b.length; }, 0);
    var out = new Uint8Array(len), o = 0;
    arr.forEach(function (a) { out.set(a, o); o += a.length; });
    return out;
  }
  function u16(v) { return new Uint8Array([v & 255, (v >> 8) & 255]); }
  function u32(v) { return new Uint8Array([v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255]); }

  // files: [{name:'a/b.txt', data: Uint8Array|string}]
  g.makeZip = function (files) {
    var now = new Date(), parts = [], central = [], offset = 0;
    files.forEach(function (f) {
      var name = enc(f.name);
      var data = typeof f.data === 'string' ? enc(f.data) : f.data;
      var crc = crc32(data);
      var lh = W([u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(dosTime(now)), u16(dosDate(now)),
        u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), name]);
      parts.push(lh, data);
      central.push(W([u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(dosTime(now)), u16(dosDate(now)),
        u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0),
        u32(0), u32(offset), name]));
      offset += lh.length + data.length;
    });
    var cd = W(central);
    var end = W([u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(cd.length), u32(offset), u16(0)]);
    return new Blob([W(parts), cd, end], { type: 'application/zip' });
  };

  g.dataURLtoU8 = function (durl) {
    var b = atob(durl.split(',')[1]), u = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return u;
  };
})(window);
