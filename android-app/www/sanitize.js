/* ===== پاک‌سازی HTML واردشده (ماژول جدا — نسخه ۶.۱۳.۰) =====
   هنگام Import پروژه/پشتیبان/Word/Markdown اجرا می‌شود:
   تگ‌های اجرایی، هندلرهای on*، پیوندهای javascript:/vbscript:/data:text/html
   و iframeها حذف می‌شوند تا فایل دستکاری‌شده نتواند اسکریپت اجرا کند یا
   به پل‌های AndroidBridge/SqlStore دسترسی بگیرد. */
function sanitizeHtml(html) {
  var input = String(html || '');
  try {
    var box = document.createElement('div');
    box.innerHTML = input;
    box.querySelectorAll('script,style,iframe,object,embed,form,base,link,meta,title,frame,frameset,noscript').forEach(function (el) { el.remove(); });
    box.querySelectorAll('*').forEach(function (el) {
      for (var i = el.attributes.length - 1; i >= 0; i--) {
        var a = el.attributes[i], n = String(a.name || '').toLowerCase(), v = String(a.value || '').trim().toLowerCase();
        if (n.indexOf('on') === 0) { el.removeAttribute(a.name); continue; }
        if ((n === 'href' || n === 'src' || n === 'action' || n === 'formaction' || n === 'xlink:href') &&
            (v.indexOf('javascript:') === 0 || v.indexOf('vbscript:') === 0 || v.indexOf('data:text/html') === 0)) {
          el.removeAttribute(a.name);
        }
        if (n === 'srcdoc') el.removeAttribute(a.name);
      }
    });
    return box.innerHTML;
  } catch (e) {
    return input
      .replace(/<(script|style|iframe|object|embed|form|base|link|meta|title|frame|frameset|noscript)[\s\S]*?<\/\1\s*>/gi, '')
      .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/(href|src)\s*=\s*("|')\s*(javascript|vbscript|data:text\/html)[\s\S]*?\2/gi, '$1="#"');
  }
}
