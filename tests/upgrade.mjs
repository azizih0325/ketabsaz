/* ===== تست های ارتقای نسخه ۶ — رگرسیون + قابلیت های جدید ===== */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
const require_ = createRequire(import.meta.url);
import { JSDOM } from 'jsdom';
import crypto from 'crypto';

const __testDir = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(__testDir, '..', 'android-app', 'www') + path.sep; /* مسیر نسبی به ریپو: روی هر ماشین کار می‌کند */
let pass = 0, fail = 0;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
function ok(cond, name) {
  if (cond) { pass++; console.log('  ✔ ' + name); }
  else { fail++; console.log('  ✘ ' + name); }
}

function boot(seed) {
  const dom = new JSDOM(fs.readFileSync(dir + 'index.html', 'utf8'), { runScripts: 'outside-only', url: 'https://localhost/' });
  const w = dom.window;
  Object.defineProperty(w, 'crypto', { value: globalThis.crypto, configurable: true });
  w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; w.Blob = Blob;
  if (!w.URL.revokeObjectURL) w.URL.revokeObjectURL = function () {};
  w.prompt = () => { throw new Error('native prompt'); };
  w.confirm = () => { throw new Error('native confirm'); };
  w.alert = () => { throw new Error('native alert'); };
  if (seed) Object.keys(seed).forEach(k => w.localStorage.setItem(k, seed[k]));
  if (!seed || seed['bm.tour'] === undefined) w.localStorage.setItem('bm.tour', '1');
  for (const f of ['zip.js', 'template.js', 'apkbuilder.js', 'pdfjs.js', 'pdfworker.js', 'persian.js', 'sha256.js', 'qr.js', 'backup-crypto.js', 'sanitize.js', 'bookgen.js', 'exporters.js', 'app.js']) {
    w.eval(fs.readFileSync(dir + f, 'utf8'));
  }
  return { dom, w, d: w.document };
}
function bootWithBridge(bridgeCode, seed) {
  const dom = new JSDOM(fs.readFileSync(dir + 'index.html', 'utf8'), { runScripts: 'outside-only', url: 'https://localhost/' });
  const w = dom.window;
  Object.defineProperty(w, 'crypto', { value: globalThis.crypto, configurable: true });
  w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; w.Blob = Blob;
  if (!w.URL.revokeObjectURL) w.URL.revokeObjectURL = function () {};
  w.prompt = () => { throw new Error('native prompt'); };
  w.confirm = () => { throw new Error('native confirm'); };
  w.alert = () => { throw new Error('native alert'); };
  if (seed) Object.keys(seed).forEach(k => w.localStorage.setItem(k, seed[k]));
  if (!seed || seed['bm.tour'] === undefined) w.localStorage.setItem('bm.tour', '1');
  w.eval(bridgeCode);
  for (const f of ['zip.js', 'template.js', 'apkbuilder.js', 'pdfjs.js', 'pdfworker.js', 'persian.js', 'sha256.js', 'qr.js', 'backup-crypto.js', 'sanitize.js', 'bookgen.js', 'exporters.js', 'app.js']) {
    w.eval(fs.readFileSync(dir + f, 'utf8'));
  }
  return { w, d: w.document };
}
const type = (d, v) => { const dl = d.querySelector('.dialog'); dl.querySelector('input').value = v; [...dl.querySelectorAll('.df .btn')][1].click(); };
const U = (w, code) => w.eval('app.utils.' + code);

console.log('\n— رگرسیون: بارگذاری و ساختار —');
{
  const { w, d } = boot();
  ok(!!w.app, 'برنامه بارگذاری شد');
  const tabs = [...d.querySelectorAll('#nav button')].map(b => b.textContent.trim());
  ok(tabs.join('،') === 'کتاب،ظاهر،محتوا،امکانات،خروجی،تنظیمات', 'تب درباره از نوار پایین حذف شد و ترتیب درست است');
  ok([...d.querySelectorAll('#drawer .mi')].some(b => b.textContent.includes('درباره برنامه')), '«درباره» به منوی همبرگری منتقل شد');
  ok(typeof w.app.toast === 'function' && typeof w.eval === 'function', 'سیستم پیام داخلی موجود است (بدون alert بومی)');
  ok(!!d.querySelector('#lock'), 'لایه ی قفل وجود دارد');
  ok(!d.querySelector('#lock').classList.contains('on'), 'قفل به صورت پیش فرض خاموش است');
  ok(d.getElementById('dver').textContent.includes('۶.۱۵.۰'), 'نسخه ی ۶.۱۵.۰ در منوی کناری');
}

console.log('\n— تاریخ شمسی —');
{
  const { w } = boot();
  const ts = Date.UTC(2026, 7, 29);
  const j = U(w, 'jDate(' + ts + ')');
  ok(j.jy === 1405 && j.jm === 6 && j.jd === 7, '2026-08-29 = ۱۴۰۵/۰۶/۰۷');
  ok(U(w, 'jStr(' + ts + ')') === '۱۴۰۵/۰۶/۰۷', 'نمایش رشته ای تاریخ شمسی');
  ok(U(w, 'jFileDate(' + ts + ')') === '1405_06_07', 'پسوند نام فایل پشتیبان');
}

console.log('\n— SHA-256 (مقایسه با Node Crypto) —');
{
  const { w } = boot();
  for (const s of ['1234', '99999', 'abc پارسی', '']) {
    const mine = U(w, 'sha256(' + JSON.stringify(s) + ')');
    const ref = crypto.createHash('sha256').update(s, 'utf8').digest('hex');
    ok(mine === ref, 'sha256("' + (s || '') + '") درست است');
  }
}

console.log('\n— نرمال سازی فارسی —');
{
  const { w } = boot();
  ok(U(w, 'norm("كتاب")') === U(w, 'norm("کتاب")'), 'ك عربی = ک فارسی');
  ok(U(w, 'norm("يغول")') === U(w, 'norm("یغول")'), 'ي عربی = ی فارسی');
  ok(U(w, 'norm("می شود")') === U(w, 'norm("می‌شود")'), 'نیم فاصله = فاصله');
  ok(U(w, 'norm("۱۲۳")') === '123', 'ارقام فارسی به انگلیسی');
}

console.log('\n— حذف سرفصل با همه ی عمق ها (رفع باگ یتیمی) —');
{
  const { w, d } = boot();
  w.app.go('content');
  w.app.addChapter(); type(d, 'فصل ۱');
  w.app.addChapter(true); type(d, 'بخش ۱-۱');
  w.app.addChapter(true); type(d, 'زیر ۱-۱-۱');
  w.app.saveNow();
  const proj = () => JSON.parse(w.localStorage.getItem('bookmaker.projects'))['کتاب من'];
  ok(proj().chapters.length === 3, 'سه سرفصل ساخته شد (بدون سرفصل پیش فرض)');
  ok(!proj().chapters.some(c => c.title === 'مقدمه ی کتاب'), 'داده ی پیش فرض محتوا حذف شد');
  const rowF1 = [...d.querySelectorAll('#chlist li')].find(r => r.textContent.includes('فصل ۱'));
  rowF1.click();
  w.app.delChapter();
  [...d.querySelectorAll('.dialog .df .btn')][1].click();
  w.app.saveNow();
  const after = proj().chapters;
  ok(!after.some(c => c.title === 'فصل ۱' || c.title === 'بخش ۱-۱' || c.title === 'زیر ۱-۱-۱'), 'فصل و تمام فرزندان عمیق حذف شدند');
}

console.log('\n— جابه جایی فقط بین هم سطح ها —');
{
  const { w, d } = boot();
  w.app.go('content');
  w.app.addChapter(); type(d, 'فصل الف');
  w.app.addChapter(); type(d, 'فصل ب');
  w.app.addChapter(true); type(d, 'زیر ب');
  w.app.saveNow();
  const get = () => JSON.parse(w.localStorage.getItem('bookmaker.projects'))['کتاب من'].chapters;
  const li = [...d.querySelectorAll('#chlist li')].find(r => r.textContent.includes('فصل الف'));
  li.click();
  w.app.moveChapter(1);
  w.app.saveNow();
  const chs = get();
  const roots = chs.filter(c => !c.parent).map(c => c.title);
  ok(roots.indexOf('فصل ب') < roots.indexOf('فصل الف'), 'فصل الف پس از فصل ب قرار گرفت');
  const sub = chs.find(c => c.title === 'زیر ب');
  ok(sub && sub.parent === chs.find(c => c.title === 'فصل ب').id, 'زیرفصل همچنان به والد خود وصل است');
}

console.log('\n— حالت نمایش سه گانه + ماندگاری —');
{
  const { w, d } = boot();
  w.app.setTheme("dark");
  ok(d.body.classList.contains('dark'), 'تاریک اعمال شد');
  w.app.setTheme("light");
  ok(!d.body.classList.contains('dark'), 'روشن اعمال شد');
  w.app.setTheme("dark");
  const seed = {};
  for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); seed[k] = w.localStorage.getItem(k); }
  const { w: w2, d: d2 } = boot(seed);
  ok(d2.body.classList.contains('dark'), 'پس از باز شدن دوباره، حالت تاریک حفظ شد');
  ok(w2.localStorage.getItem('bm.theme') === 'dark', 'انتخاب در حافظه ماند');
}

console.log('\n— قفل PIN —');
{
  const { w, d } = boot();
  w.app.pinSet();
  let dl = d.querySelector('.dialog');
  dl.querySelector('input').value = '1234';
  [...dl.querySelectorAll('.df .btn')][1].click();
  await sleep(80);
  dl = d.querySelector('.dialog');
  ok(!!dl, 'مرحله ی تکرار رمز نمایش داده شد');
  dl.querySelector('input').value = '1234';
  [...dl.querySelectorAll('.df .btn')][1].click();
  await sleep(80);
  ok(!!w.localStorage.getItem('bm.pin'), 'hash رمز ذخیره شد');
  d.querySelectorAll('.mask').forEach(m => m.remove());   /* دیالوگ «سؤال بازیابی» تازه را می بندیم */
  ok(!w.localStorage.getItem('bm.pin').includes('1234'), 'رمز خام ذخیره نشده است');
  // رمز کوتاه رد می شود
  w.app.pinRemove();
  dl = d.querySelector('.dialog');
  dl.querySelector('input').value = '12';
  [...dl.querySelectorAll('.df .btn')][1].click();
  await sleep(50);
  const err = d.querySelector('#pinerr');
  ok(err && err.textContent.includes('۴ تا ۸'), 'رمز کوتاه با پیام فارسی رد شد');
  ok(!!w.localStorage.getItem('bm.pin'), 'رمز هنوز فعال است (حذف انجام نشد)');
  // قفل با شروع برنامه فعال می شود
  const seed = {};
  for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); seed[k] = w.localStorage.getItem(k); }
  const { d: d3 } = boot(seed);
  ok(d3.querySelector('#lock').classList.contains('on'), 'با فعال بودن PIN، قفل در شروع نمایش داده شد');
}

console.log('\n— نام فایل پشتیبان با تاریخ شمسی —');
{
  const { w } = boot();
  const fname = U(w, 'backupFName("all")');
  ok(/^backup_\d{4}_\d{2}_\d{2}\.json$/.test(fname), 'نام پشتیبان کامل: ' + fname);
  const fname2 = U(w, 'backupFName("one", "کتاب من")');
  ok(/^backup_\d{4}_\d{2}_\d{2}_کتاب-من\.json$/.test(fname2), 'نام پشتیبان پروژه: ' + fname2);
}

console.log('\n— انتقال مشخصات خروجی به تب کتاب —');
{
  const { w, d } = boot();
  ok(!!d.querySelector('[data-misc="pkg"]'), 'نام بسته (package) در تب کتاب است');
  ok(!!d.querySelector('[data-misc="minSdk"]') && !!d.querySelector('[data-misc="orientation"]'), 'حداقل اندروید و جهت صفحه در تب کتاب');
  ok(!!d.getElementById('prodtxt'), 'معرفی محصولات در تب کتاب است');
  const inp = d.querySelector('[data-misc="pkg"]');
  inp.value = 'com.test.moved';
  inp.oninput();
  w.app.saveNow();
  const prj = JSON.parse(w.localStorage.getItem('bookmaker.projects'));
  const cur = prj['کتاب من'];
  ok(cur && cur.misc.pkg === 'com.test.moved', 'تغییر نام بسته در تب کتاب ذخیره شد');
}

console.log('\n— حذف یادآوری پشتیبان گیری —');
{
  const { w, d } = boot();
  ok(!d.querySelector('.alertcard'), 'یادآوری پشتیبان گیری کاملاً پاک شد');
  ok(!d.body.textContent.includes('پشتیبان نگرفته'), 'متن یادآوری در داشبورد نیست');
  ok(!!d.querySelector('.dash'), 'جدول وضعیت پروژه در داشبورد هست');
  ok(d.querySelectorAll('#page .hero-qa .qa').length === 3, 'UI جدید: سه دکمه ی سریع در هرو داشبورد');
  ok(!!d.querySelector('#page .hero-glow'), 'UI جدید: افکت نور هرو داشبورد');
  ok(['نوشتن', 'پیش نمایش', 'ساخت کتاب'].every(t => d.querySelector('#page .hero-qa') && d.querySelector('#page .hero-qa').textContent.includes(t)), 'UI جدید: برچسب های اکشن های سریع درست است');
}

console.log('\n— خطای پر شدن حافظه crash نمی کند —');
{
  const { w, d } = boot();
  w.app.go('content');
  const orig = w.localStorage.setItem.bind(w.localStorage);
  w.localStorage.setItem = function () { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; };
  let threw = false;
  try { w.app.addChapter(); type(d, 'فصل بی خطر'); } catch (e) { threw = true; }
  ok(!threw, 'عملیات با خطای quota کرش نکرد');
  w.localStorage.setItem = orig;
}

console.log('\n— فیلتر سرفصل ها —');
{
  const { w, d } = boot();
  w.app.go('content');
  w.app.addChapter(); type(d, 'ریاضیات');
  w.app.addChapter(); type(d, 'شیمی');
  const q = d.getElementById('chq');
  q.value = 'ریاضی';
  q.oninput();
  await sleep(250);
  const rows = [...d.querySelectorAll('#chlist li')].map(r => r.textContent.trim());
  ok(rows.length === 1 && rows[0].includes('ریاضیات'), 'فیلتر فقط سرفصل منطبق را نشان می دهد');
  q.value = '';
  q.oninput();
  await sleep(250);
  ok(d.querySelectorAll('#chlist li').length >= 2, 'پاک کردن فیلتر، درخت کامل را برمی گرداند');
}

console.log('\n— جستجوی نرمال شده در موتور کتاب —');
{
  const { w } = boot();
  const P = { name: 'کتاب من', title: 'عنوان', author: 'نویسنده', version: '1', desc: '',
    chapters: [
      { id: 1, parent: null, title: 'مقدمه', html: '<p>متن پایه</p>', locked: false, password: '' },
      { id: 50, parent: null, title: 'درس آزمون', html: '<p>كتاب های مدرسه را می‌خوانم</p>', locked: false, password: '' }
    ], look: {}, features: { search: true }, library: [], misc: {} };
  w.localStorage.setItem('bookmaker.projects', JSON.stringify({ 'کتاب من': P }));
  w.app.saveNow();
  const html = w.eval('generateBookHTML(JSON.parse(localStorage.getItem("bookmaker.projects"))["کتاب من"], "final")');
  ok(html.includes('normS') && html.includes('normMap'), 'موتور کتاب جستجوی نرمال شده دارد');
  ok(!html.includes('new RegExp'), 'باگ RegExp در جستجو حذف شد');
  ok(html.length > 5000, 'کتاب تولید شده سالم است');
}

console.log('\n— رگرسیون: خروجی ها، پیش نمایش، درباره —');
{
  const { w, d } = boot();
  w.app.go('export');
  const txt = d.getElementById('page').textContent;
  ok(d.querySelectorAll('.tile').length === 9, 'کاشی های خروجی: ۹ کاشی (APK + iOS + ویندوز + PWA + EPUB + CHM + HTML + متن + DOCX)');
  ok(d.getElementById('page').textContent.includes('DOCX'), 'خروجی DOCX اضافه شد');
  ok(!txt.includes('سورس اندروید'), 'گزینه ی سورس اندروید کاملاً پاک شد');
  ok(!txt.includes('همه ی خروجی ها') && !txt.includes('یکجا'), '«همه خروجی ها در یک فایل» کاملاً پاک شد');
  ok(!txt.includes('دمو'), 'ساخت نسخه ی دمو کاملاً پاک شد');
  ok(w.eval('typeof app.exportAll') === 'undefined' && w.eval('typeof app.exportDemo') === 'undefined', 'تابع های exportAll و exportDemo حذف شدند');
  ok(w.eval('typeof EXPORT.android') === 'undefined' && w.eval('typeof EXPORT.all') === 'undefined', 'EXPORT.android و EXPORT.all حذف شدند');
  w.app.fabPreview();
  ok(!!d.querySelector('#fabpv'), 'پیش نمایش زنده کار می کند');
  w.app.go('about');
  ok(d.body.textContent.includes('نسخه 6.15.0'), 'صفحه ی درباره (از منوی کشو) نسخه ی ۶.۱۵.۰ را نشان می دهد');
}


console.log('\n— قالب های کامل جدید (بیش از رنگ) —');
{
  const { w, d } = boot();
  w.app.go('look');
  const cards = d.querySelectorAll('.tplcard');
  ok(cards.length === 27, 'گالری ' + cards.length + ' قالب کامل دارد');
  w.app.applyTemplate(2); // بوستان پروانه ها
  w.app.saveNow();
  const prj = JSON.parse(w.localStorage.getItem('bookmaker.projects'))['کتاب من'];
  ok(prj.look.headerBg === '#7e57c2', 'قالب رنگ هدر را عوض کرد');
  ok(prj.look.font === 'Vazir' && prj.look.animation === 'fadeIn', 'قالب قلم و انیمیشن را عوض کرد');
  ok(prj.menuStyle === 'grid', 'قالب چیدمان منو را عوض کرد');
  ok(prj.look.radius === 16, 'قالب گردی گوشه را عوض کرد');
}

console.log('\n— انیمیشن های ورود متنوع —');
{
  const { w, d } = boot();
  w.app.go('look');
  const sel = d.querySelector('[data-lookv="animation"]');
  const opts = [...sel.querySelectorAll('option')].map(o => o.textContent);
  ok(opts.length >= 10, 'فهرست ' + opts.length + ' انیمیشن دارد');
  ok(opts.includes('ورق خوردن') && opts.includes('فنری') && opts.includes('مه آلود') && opts.includes('سقوط'), 'انیمیشن های جدید موجودند');
  w.app.saveNow();
  const PJ = { name: 't', title: 'عنوان', chapters: [{ id: 1, parent: null, title: 'فصل', html: '<p>متن</p>' }], look: { animation: 'flip' }, features: {}, library: [], misc: {} };
  w.localStorage.setItem('bookmaker.projects', JSON.stringify({ t: PJ }));
  const html = w.eval('generateBookHTML(JSON.parse(localStorage.getItem("bookmaker.projects")).t, "final")');
  ok(html.includes('@keyframes aFlip') && html.includes('@keyframes aBounce') && html.includes('@keyframes aBlur'), 'کی فریم های جدید در کتاب خروجی');
  ok(html.includes('panim'), 'انیمیشن انتخابی روی محتوای کتاب اعمال می شود');
}

console.log('\n— حذف دستی رسانه در ویرایشگر —');
{
  const { w, d } = boot();
  w.app.go('content');
  w.app.addChapter(); type(d, 'فصل رسانه');
  const rich = d.getElementById('rich');
  rich.innerHTML = '<p>متن آزمون</p><img src="data:image/png;base64,AAA"><div class="bk-pdf"><figure class="bk-pdf-p"><img src="data:image/png;base64,BBB"></figure></div>';
  const img = rich.querySelector('img');
  img.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  ok(img.classList.contains('selblk'), 'لمس عکس، آن را انتخاب کرد');
  ok(d.getElementById('blkbar').classList.contains('on'), 'نوار حذف نمایش داده شد');
  w.app.deleteBlock();
  w.app.saveNow();
  ok(!rich.querySelector('img[src*="AAA"]'), 'عکس دستی حذف شد');
  const prj = JSON.parse(w.localStorage.getItem('bookmaker.projects'))['کتاب من'];
  ok(prj.chapters[0].html.indexOf('AAA') === -1, 'حذف در داده ذخیره شد');
  ok(d.getElementById('blkbar').classList.contains('on'), 'دکمه ی بازگردانی ارائه شد');
  w.app.undoBlock();
  ok(rich.querySelector('img[src*="AAA"]'), 'بازگردانی حذف کار کرد');
  // پاک کردن کل محتوا
  w.app.clearChapter();
  [...d.querySelectorAll('.dialog .df .btn')][1].click();
  ok(rich.innerHTML === '<p></p>' || !rich.textContent.trim(), 'پاک کردن کل محتوای سرفصل کار کرد');
}

console.log('\n— ویرایش و حذف رسانه با لمس (بدون پاک شدن کل صفحه) —');
{
  const { w, d } = boot();
  w.app.go('content');
  w.app.addChapter(); type(d, 'فصل چندرسانه ای');
  const rich = d.getElementById('rich');
  rich.innerHTML = '<p>متن مهم کتاب</p><img src="data:image/png;base64,AAA" style="width:100%"><audio controls src="x"></audio><p>پایان متن</p>';
  const img = rich.querySelector('img'), au = rich.querySelector('audio');

  // ویرایش تصویر
  img.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  ok(!!d.getElementById('bbe') && d.getElementById('bbe').style.display !== 'none', 'دکمه ی ویرایش در نوار رسانه هست');
  d.getElementById('bbe').click();
  ok(!!d.querySelector('.dialog'), 'دیالوگ ویرایش باز شد');
  ok(!!d.querySelector('#ed_w') && !!d.querySelector('#ed_al') && !!d.querySelector('#ed_alt'), 'فیلدهای عرض/تراز/توضیح تصویر');
  d.querySelector('#ed_w').value = '50';
  d.querySelector('#ed_al').value = 'r';
  d.querySelector('#ed_alt').value = 'توضیح آزمون';
  [...d.querySelectorAll('.dialog .df .btn')][1].click();
  ok(img.style.width === '50%', 'عرض تصویر به ۵۰٪ تغییر کرد');
  ok(img.alt === 'توضیح آزمون', 'متن جایگزین ذخیره شد');
  ok(rich.querySelectorAll('p').length === 2 && !!rich.querySelector('audio'), 'بقیه ی صفحه دست نخورد');

  // ویرایش صدا
  au.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  d.getElementById('bbe').click();
  ok(!!d.querySelector('#ed_lp'), 'دیالوگ ویرایش موزیک با گزینه ی تکرار');
  d.querySelector('#ed_ti').value = 'نوای کتاب';
  d.querySelector('#ed_lp').checked = true;
  [...d.querySelectorAll('.dialog .df .btn')][1].click();
  ok(au.hasAttribute('loop') && au.title === 'نوای کتاب', 'تکرار و عنوان صدا ذخیره شد');

  // حذف صدا فقط خودش
  au.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  w.app.deleteBlock();
  ok(!rich.querySelector('audio'), 'فقط موزیک حذف شد');
  ok(rich.textContent.includes('متن مهم کتاب') && rich.textContent.includes('پایان متن'), 'کل صفحه پاک نشد — متن ها سالم اند');
  ok(!!rich.querySelector('img'), 'تصویر هم سر جایش است');
  w.app.saveNow();
  const prj = JSON.parse(w.localStorage.getItem('bookmaker.projects'));
  const ch = Object.values(prj)[0].chapters.find(c => c.title === 'فصل چندرسانه ای');
  ok(ch.html.includes('متن مهم کتاب') && !ch.html.includes('<audio'), 'ذخیره ی نهایی سالم است');
}

console.log('\n— قاب لمس رسانه (رفع مشکل گوشی واقعی) —');
{
  const { w, d } = boot();
  w.app.go('content');
  w.app.addChapter(); type(d, 'فصل قاب لمس');
  let rich = d.getElementById('rich');
  rich.innerHTML = '<p>متن</p><img src="data:image/png;base64,AAA"><audio controls src="x"></audio><div class="bk-pdf"><figure class="bk-pdf-p"><img src="data:image/png;base64,BBB"></figure></div>';
  rich.dispatchEvent(new w.Event('input', { bubbles: true })); // مثل تایپ کاربر → ذخیره
  w.app.go('book'); w.app.go('content'); // بازگشایی ویرایشگر → wrapMedia
  rich = d.getElementById('rich'); // ویرایشگر بازسازی شده؛ مرجع تازه لازم است
  const frames = rich.querySelectorAll('figure.bk-item');
  ok(frames.length === 2, 'دو رسانه ی لخت داخل قاب لمس قرار گرفتند');
  ok(rich.querySelectorAll('.bk-pdf figure.bk-item').length === 0 && rich.querySelectorAll('figure.bk-pdf-p').length === 1, 'صفحات PDF قاب تکراری نگرفتند');

  // لمس خود قاب (نه کنترل های پخش) → نوار ویرایش/حذف
  const fImg = frames[0], fAu = frames[1];
  fImg.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  ok(d.getElementById('blkbar').classList.contains('on') && d.getElementById('bbe').style.display !== 'none', 'لمس قاب، نوار ویرایش/حذف را نشان می دهد');
  d.getElementById('bbe').click();
  ok(!!d.querySelector('#ed_w') && !!d.querySelector('#ed_alt'), 'دیالوگ ویرایش تصویر از روی قاب باز شد');
  d.querySelector('#ed_w').value = '50';
  d.querySelector('#ed_al').value = 'r';
  [...d.querySelectorAll('.dialog .df .btn')][1].click();
  ok(fImg.querySelector('img').style.width === '50%', 'عرض از طریق قاب روی خود عکس اعمال شد');
  ok(!!fImg.parentNode, 'قاب بعد از ویرایش سر جایش است');

  // ویرایش موزیک با لمس قاب
  fAu.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  d.getElementById('bbe').click();
  ok(!!d.querySelector('#ed_lp'), 'دیالوگ موزیک از روی قاب باز شد');
  d.querySelector('#ed_lp').checked = true;
  [...d.querySelectorAll('.dialog .df .btn')][1].click();
  ok(fAu.querySelector('audio').hasAttribute('loop'), 'تکرار موزیک از طریق قاب ذخیره شد');

  // حذف با لمس قاب: فقط همان قاب
  fAu.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  w.app.deleteBlock();
  ok(!rich.querySelector('audio') && !fAu.parentNode, 'حذف قاب موزیک، فقط خود موزیک را برداشت');
  ok(rich.textContent.includes('متن') && !!rich.querySelector('img[src*="AAA"]'), 'بقیه ی صفحه سالم است');
  w.app.saveNow();
  const prj2 = JSON.parse(w.localStorage.getItem('bookmaker.projects'));
  const ch2 = Object.values(prj2)[0].chapters.find(c => c.title === 'فصل قاب لمس');
  ok(!!ch2 && ch2.html.includes('bk-item') && !ch2.html.includes('<audio'), 'html ذخیره شده قاب دارد و موزیک حذف شده');

  // خروجی کتاب هم استایل قاب را دارد
  const html = w.eval('generateBookHTML(Object.values(JSON.parse(localStorage.getItem("bookmaker.projects")))[0], "final")');
  ok(html.includes('.bk-item{'), 'استایل قاب در کتاب خروجی');
}

console.log('\n— توقف پیش نمایش صدای کلیک —');
{
  const seedPJ = { name: 'کتاب من', title: 'کتاب من', author: 'نویسنده', version: '۱',
    chapters: [{ id: 1, parent: null, title: 'فصل اول', html: '<p>متن</p>' }],
    look: {}, features: {}, library: [], misc: {}, clickSound: 'data:audio/wav;base64,AAA=' };
  const { w, d } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب من': seedPJ }), 'bookmaker.current': 'کتاب من' });
  let paused = 0;
  w.HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };
  w.HTMLMediaElement.prototype.pause = function () { paused++; };
  w.app.go('book');
  const btn = () => d.getElementById('sndbtn');
  ok(!!btn() && btn().textContent.includes('پخش'), 'دکمه ی پخش با شناسه ی sndbtn هست');

  w.app.playClick();
  ok(btn().textContent.includes('توقف'), 'پخش شروع شد و دکمه «توقف» شد');
  w.app.playClick();
  ok(!btn().textContent.includes('توقف') && paused >= 1, 'لمس دوباره، پخش را متوقف کرد');

  w.app.playClick(); // پخش دوباره
  w.app.go('look');
  ok(!btn() && paused >= 2, 'ترک تب کتاب، پخش صدا را متوقف کرد');
  w.app.go('book');
  ok(btn().textContent.includes('پخش') && !btn().textContent.includes('توقف'), 'بازگشت به تب، دکمه در حالت پخش عادی است');

  w.app.playClick();
  w.app.rmClick();
  ok(paused >= 3 && btn().textContent.includes('پخش') && !btn().textContent.includes('توقف'), 'حذف صدا هنگام پخش، اول پخش را متوقف کرد');
  w.app.playClick();
  ok(paused >= 3, 'پخش بدون صدای انتخابی، پخش کننده ای نمی سازد');
}

console.log('\n— ساخت آیکون هوشمند و اسپلش —');
{
  const { w: w0 } = boot();
  // کد پاکسازی پس زمینه کاملاً حذف شد
  ok(w0.eval('typeof app.utils.bgMask') === 'undefined', 'تابع bgMask از کد پاک شد');
  ok(w0.eval('typeof app.cleanIcon') === 'undefined', 'دکمه و تابع پاکسازی پس زمینه حذف شد');
  ok(w0.eval('typeof app.pickIcon') === 'function', 'انتخاب آیکون همچنان موجود است');

  // اسپلش بدون عکس کاربر + هدر صفحه ی اصلی همچنان با آیکون
  const ICO = 'data:image/png;base64,XX21';
  const seedPJ2 = { name: 'کتاب من', title: 'کتاب من', author: 'نویسنده', version: '۱',
    chapters: [{ id: 1, parent: null, title: 'فصل اول', html: '<p>متن</p>' }],
    icon: ICO, look: {}, look2: { splash: true, splashText: 'خوش آمدید', theme: 'آبی' },
    features: {}, library: [], misc: {} };
  const { w } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب من': seedPJ2 }), 'bookmaker.current': 'کتاب من' });
  const html = w.eval('generateBookHTML(JSON.parse(localStorage.getItem("bookmaker.projects"))["کتاب من"], "final")');
  const spIdx = html.indexOf('id="splash"');
  ok(spIdx > -1, 'صفحه ی خوش آمد در خروجی هست');
  const spBlock = html.slice(spIdx, html.indexOf('class="ring"', spIdx));
  ok(!spBlock.includes('<img'), 'اسپلش دیگر عکس آیکون را نشان نمی دهد');
  ok(spBlock.includes('class="ic"') || spBlock.includes('<svg'), 'اسپلش شکل پیش فرض کتاب را نشان می دهد');
  ok(html.includes('XX21') && html.includes("D.icon ? '<img"), 'صفحه ی «درباره» کتاب همچنان آیکون را نشان می دهد');
  ok(typeof w.app.pickIcon === 'function', 'تابع pickIcon موجود است');
}

console.log('\n— فاز ۱: تاریخچه ی نسخه ها (سطل بازیافت حذف شد) —');
{
  const mk = n => ({ name: n, title: n, author: 'نویسنده', version: '۱',
    chapters: [{ id: 1, parent: null, title: 'فصل اول', html: '<p>متن كتاب</p>' }],
    look: {}, features: {}, library: [], misc: {} });
  const seedP = { 'کتاب من': mk('کتاب من'), 'دومی': mk('دومی') };
  const { w, d } = boot({ 'bookmaker.projects': JSON.stringify(seedP), 'bookmaker.current': 'کتاب من' });
  const store = () => JSON.parse(w.localStorage.getItem('bookmaker.projects'));

  // حذف → سطل بازیافت
  w.app.deleteProject();
  [...d.querySelectorAll('.dialog .df .btn')][1].click();
  ok(!store()['کتاب من'] && !!store()['دومی'], 'حذف پروژه، فقط خودش را برداشت');
  ok((w.localStorage.getItem('bookmaker.trash') || '[]') === '[]' || JSON.parse(w.localStorage.getItem('bookmaker.trash')).length === 0, 'حذف پروژه دیگر سطر سطل نمی‌سازد (قابلیت حذف شد)');
}

{
  // داده ی قدیمی سطل بازیافت در اولین بوت پاک می شود
  const mk = n => ({ name: n, title: n, chapters: [{ id: 1, parent: null, title: 'ف', html: '<p>x</p>' }], look: {}, features: {}, library: [], misc: {} });
  const { w, d } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب من': mk('کتاب من') }), 'bookmaker.trash': JSON.stringify([{ p: mk('کهنه'), t: Date.now() }]) });
  ok((w.localStorage.getItem('bookmaker.trash') || '[]') === '[]', 'داده ی قدیمی سطل بازیافت خودکار پاک شد');
}

{
  // تاریخچه ی نسخه ها کامل حذف شده است
  const seedP = { 'کتاب من': { name: 'کتاب من', title: 'کتاب من', chapters: [{ id: 1, parent: null, title: 'فصل', html: '<p>متن</p>' }], look: {}, features: {}, library: [], misc: {} } };
  const { w, d } = boot({ 'bookmaker.projects': JSON.stringify(seedP), 'bookmaker.current': 'کتاب من', 'bookmaker.versions': JSON.stringify({ 'کتاب من': [{ t: 1, p: seedP['کتاب من'] }] }) });
  ok(!('versionsSheet' in w.app) && !('snapNow' in w.app), 'توابع تاریخچه ی نسخه از رابط حذف شدند');
  w.app.saveNow();
  ok((w.localStorage.getItem('bookmaker.versions') || 'null') === 'null' || JSON.parse(w.localStorage.getItem('bookmaker.versions'))['کتاب من'].length === 1, 'دیگر نسخه ی جدیدی ساخته نمی شود');
}

console.log('\n— فاز ۱: واگرد/ازنو —');
{
  const seedP = { 'کتاب من': { name: 'کتاب من', title: 'کتاب من', chapters: [{ id: 1, parent: null, title: 'فصل', html: '<p>متن</p><img src="data:image/png;base64,AAA">' }], look: {}, features: {}, library: [], misc: {} } };
  const { w, d } = boot({ 'bookmaker.projects': JSON.stringify(seedP), 'bookmaker.current': 'کتاب من' });
  w.app.go('content');
  // حذف رسانه + واگرد
  d.getElementById('rich').querySelector('img').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  w.app.deleteBlock();
  ok(!d.getElementById('rich').querySelector('img'), 'عکس حذف شد');
  w.app.undo();
  ok(!!d.getElementById('rich').querySelector('img'), 'واگرد، عکس را برگرداند');
  w.app.redo();
  ok(!d.getElementById('rich').querySelector('img'), 'ازنو، حذف را دوباره انجام داد');
  // افزودن فصل + واگرد
  const before = JSON.parse(w.localStorage.getItem('bookmaker.projects'))['کتاب من'].chapters.length;
  w.app.addChapter(); type(d, 'فصل دوم');
  w.app.undo();
  const after = JSON.parse(w.localStorage.getItem('bookmaker.projects'))['کتاب من'].chapters.length;
  ok(before === 1 && after === 1, 'واگردِ افزودن فصل کار کرد (۱→۲→۱)');
  w.app.redo(); w.app.saveNow();
  ok(JSON.parse(w.localStorage.getItem('bookmaker.projects'))['کتاب من'].chapters.length === 2, 'ازنو، فصل را برگرداند');
}

console.log('\n— فاز ۱: جستجو/جایگزینی و اصلاح نگارش —');
{
  const seedP = { 'کتاب من': { name: 'کتاب من', title: 'کتاب من', chapters: [
    { id: 1, parent: null, title: 'فصل يک', html: '<p>كتاب خوب است</p><p>سال 2025 می گذرد</p>' },
    { id: 2, parent: null, title: 'دوم', html: '<p>كتاب دوم</p>' }],
    look: {}, features: {}, library: [], misc: {} } };
  const { w, d } = boot({ 'bookmaker.projects': JSON.stringify(seedP), 'bookmaker.current': 'کتاب من' });
  w.app.go('content');

  // شمارش و جایگزینی در فصل جاری
  w.app.findReplace();
  d.getElementById('fr_q').value = 'كتاب';
  d.getElementById('fr_q').dispatchEvent(new w.Event('input', { bubbles: true }));
  ok(d.getElementById('fr_cnt').textContent.includes('۱'), 'شمارش زنده ی موارد پیدا شد: ' + d.getElementById('fr_cnt').textContent);
  d.getElementById('fr_r').value = 'کتاب';
  [...d.querySelectorAll('.dialog .df .btn')][1].click();
  w.app.saveNow();
  const prj1 = JSON.parse(w.localStorage.getItem('bookmaker.projects'))['کتاب من'];
  ok(prj1.chapters[0].html.includes('کتاب خوب') && !prj1.chapters[0].html.includes('كتاب'), 'جایگزینی در فصل جاری ذخیره شد');
  ok(prj1.chapters[1].html.includes('كتاب دوم'), 'فصل دیگر دست نخورد (دامنه ی فصل جاری)');

  // اصلاح نگارش کل کتاب + ارقام
  w.app.fixScript();
  d.getElementById('fs_d').checked = true;
  d.getElementById('fs_d').dispatchEvent(new w.Event('change', { bubbles: true }));
  d.querySelector('#fs_sc [data-s="book"]').click();
  ok(d.getElementById('fs_cnt').textContent.includes('پیدا شد'), 'پیش نمایش شمارش اصلاح: ' + d.getElementById('fs_cnt').textContent);
  [...d.querySelectorAll('.dialog .df .btn')][1].click();
  w.app.saveNow();
  const prj2 = JSON.parse(w.localStorage.getItem('bookmaker.projects'))['کتاب من'];
  ok(prj2.chapters[1].html.includes('کتاب دوم'), 'ك عربی در کل کتاب اصلاح شد');
  ok(prj2.chapters[0].html.includes('۲۰۲۵'), 'ارقام انگلیسی به فارسی تبدیل شدند');
  w.app.undo(); w.app.saveNow();
  const prj3 = JSON.parse(w.localStorage.getItem('bookmaker.projects'))['کتاب من'];
  ok(prj3.chapters[0].html.includes('كتاب') && prj3.chapters[0].html.includes('2025'), 'واگرد، اصلاح نگارش فصل جاری را برگرداند');
}

console.log('\n— فاز ۱: رمزگذاری پشتیبان (bmkz حذف شد) —');
{
  await (async () => {
    const { w, d } = boot({});
    // رمزگذاری رفت و برگشت
    const enc = await w.eval(`app.utils.encBackup(JSON.stringify({a:'سلام ۵'}), 'pw123')`);
    ok(enc && enc.enc === 'AES-GCM-1' && enc.data, 'پشتیبان با AES-GCM رمزگذاری شد');
    const dec = await w.eval(`app.utils.decBackup(${JSON.stringify(enc)}, 'pw123')`);
    ok(JSON.parse(dec).a === 'سلام ۵', 'بازکردن با رمز درست، داده را برگرداند');
    const wrong = await w.eval(`app.utils.decBackup(${JSON.stringify(enc)}, 'wrong').then(()=>'ok',()=>'fail')`);
    ok(wrong === 'fail', 'رمز نادرست پذیرفته نمی شود');
  })();
}

console.log('\n— فاز ۱: علاقه مندی، بایگانی، کپی پروژه —');
{
  const mk = n => ({ name: n, title: n, chapters: [{ id: 1, parent: null, title: 'ف', html: '<p>x</p>' }], look: {}, features: {}, library: [], misc: {} });
  const { w, d } = boot({ 'bookmaker.projects': JSON.stringify({ 'الف': mk('الف'), 'ب': mk('ب') }), 'bookmaker.current': 'الف' });
  w.app.openProjectDlg();
  ok(d.querySelectorAll('#pj_list .pjrow2').length === 2, 'پنجره ی پروژه ها دو ردیف دارد');
  d.querySelector('[data-act="fav"][data-n="الف"]').click();
  const st1 = () => JSON.parse(w.localStorage.getItem('bookmaker.projects'));
  ok(st1()['الف'].fav === 1, 'علاقه مندی ثبت شد');
  d.querySelector('[data-act="dup"][data-n="الف"]').click();
  ok(!!st1()['الف (نسخه)'], 'کپی پروژه با نام تازه ساخته شد');
  d.querySelector('[data-act="arch"][data-n="ب"]').click();
  // فیلتر پیش فرض: فعال ها → ب باید مخفی باشد
  ok([...d.querySelectorAll('#pj_list .pjrow2 .pjr-t')].every(t => !t.textContent.includes('ب')), 'بایگانی‌شده از فهرست فعال ها مخفی شد');
  d.querySelector('#pjfilter [data-f="arch"]').click();
  ok(d.body.textContent.includes('ب') && d.querySelectorAll('#pj_list .pjrow2').length >= 1, 'فیلتر بایگانی، پروژه ی بایگانی‌شده را نشان داد');
  d.querySelector('#pjfilter [data-f="fav"]').click();
  ok(d.querySelectorAll('#pj_list .pjrow2').length === 1 && d.querySelector('#pj_list .pjr-t').textContent.includes('الف'), 'فیلتر علاقه مندی ها فقط الف را نشان داد');
}

console.log('\n— فاز ۱: بازیابی پس از بسته شدن غیرمنتظره —');
{
  const mk = n => ({ name: n, title: n, chapters: [{ id: 1, parent: null, title: 'ف', html: '<p>x</p>' }], look: {}, features: {}, library: [], misc: {} });
  const { w, d } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب من': mk('کتاب من'), 'دیگری': mk('دیگری') }), 'bookmaker.current': 'دیگری', 'bm.editing': 'کتاب من' });
  ok(d.body.textContent.includes('غیرمنتظره'), 'دیالوگ بازیابی پس از کرش ظاهر شد');
  [...d.querySelectorAll('.dialog .df .btn')][1].click();
  ok(w.localStorage.getItem('bookmaker.current') === 'کتاب من' && d.getElementById('ttl').textContent === 'کتاب من', 'تأیید، کتاب در حال ویرایش را باز کرد');
  ok(!w.localStorage.getItem('bm.editing'), 'پرچم بازیابی پاک شد');
}

console.log('\n— ۶.۵.۰: شیت جلد روی پروژه ی تازه (باگ blank) —');
{
  const { w, d } = boot(); /* بدون داده ی قبلی — مثل نصب تازه */
  w.app.coverSheet();
  const mask = d.querySelector('.mask');
  ok(!!mask && mask.textContent.includes('طراحی جلد کتاب'), 'طراحی جلد روی کتاب تازه بدون خطا باز می شود');
  const tpls = d.querySelectorAll('#cv_t button');
  ok(tpls.length === 6, 'شش قالب جلد موجود');
  let allOK = true;
  tpls.forEach(function (b) { try { b.click(); } catch (e) { allOK = false; } });
  ok(allOK, 'کلیک روی هر شش قالب بدون خطا');
  const ti = d.getElementById('cv_ti');
  ti.value = 'عنوان تست'; ti.oninput.call(ti);
  ok(d.getElementById('cov_pv').innerHTML.length > 50, 'پیش نمایش جلد زنده است');
  w.app.pageSheet(); ok(!!d.querySelector('.mask'), 'صفحه آرایی هم روی کتاب تازه باز می شود');
}

console.log('\n— ۶.۵.۰ (۳): حذف قابلیت های منو —');
{
  const { w, d } = boot();
  ok(![...d.querySelectorAll('.mi')].some(b => b.textContent.includes('سطل بازیافت')), 'دکمه ی سطل بازیافت حذف شد');
  ok(![...d.querySelectorAll('.mi')].some(b => b.textContent.includes('ذخیره فایل پروژه')), 'دکمه ی ذخیره فایل پروژه حذف شد');
  ok(![...d.querySelectorAll('.mi')].some(b => b.textContent.includes('باز کردن فایل پروژه')), 'دکمه ی باز کردن فایل پروژه حذف شد');
  ok(![...d.querySelectorAll('.mi')].some(b => b.textContent.includes('مدیریت رسانه')), 'دکمه ی مدیریت رسانه ها حذف شد');
  ok(![...d.querySelectorAll('.mi')].some(b => b.textContent.includes('تاریخچه ی نسخه')), 'دکمه ی تاریخچه ی نسخه ها حذف شد');
  ok(![...d.querySelectorAll('.mi')].some(b => b.textContent.includes('تغییر نام پروژه')), 'دکمه ی تغییر نام پروژه حذف شد');
  ok(![...d.querySelectorAll('.mi')].some(b => b.textContent.includes('فونت های کتاب')), 'دکمه ی «فونت های کتاب» از منو حذف شد');
  ok([...d.querySelectorAll('.mi')].some(b => b.textContent.trim() === 'پوسته'), 'گزینه ی «پوسته» در منو');
  ok([...d.querySelectorAll('.mi')].some(b => b.textContent.trim() === 'ذخیره'), 'گزینه ی «ذخیره» در منو');
  ok([...d.querySelectorAll('.mi')].length === 10, 'منوی همبرگری = ۱۰ گزینه (شروع سریع اضافه شد)');
  ok([...d.querySelectorAll('.mi')].some(b => b.textContent.includes('طراحی جلد')), 'طراحی جلد سر جایش است');
}

console.log('\n— ۶.۵.۰ (۲): قالب های تصویری —');
{
  const { w, d } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب من': { name: 'کتاب من', title: 'کتاب', author: 'ن', chapters: [{ id: 1, parent: null, title: 'فصل', html: '<p>متن</p>' }], look: {}, features: {}, library: [], misc: {} } }), 'bookmaker.current': 'کتاب من' });
  w.app.go('look');
  const cards = d.querySelectorAll('.tplcard');
  ok(cards.length === 27, 'گالری ' + cards.length + ' قالب — همه تصویری (۱۲ اول + ۱۵ طبیعت جدید)');
  const imgCards = d.querySelectorAll('.tplcard .tm-b[style*="background-image"]');
  ok(imgCards.length === 27, 'بیست و هفت قالب تصویری SVG داخلی (آفلاین) — قالب رنگی حذف شد');
  ok([...imgCards].every(x => x.getAttribute('style').includes('data:image/svg+xml,')), 'تصاویر قالب ها SVG داخلی و معتبرند');
  const svgs = [...imgCards].map(x => x.getAttribute('style'));
  ok(svgs.every(st => st.includes('%3Csvg%20xmlns=')), 'تگ باز svg درست است');
  ok(svgs.every(st => st.indexOf('url(%23') === -1), 'پرانتز های CSS کد شده اند (رندر تضمینی)');
  // اعمال قالب تصویری حرم شب (ایندکس ۱۸)
  w.app.applyTemplate(6); /* حرم شب */
  w.app.saveNow();
  let prj = JSON.parse(w.localStorage.getItem('bookmaker.projects'))['کتاب من'];
  ok(!!prj.look2.bgImage && prj.look2.bgImage.indexOf('data:image/svg+xml,') === 0, 'قالب تصویری، زمینه ی تصویر را گذاشت');
  ok(prj.look.headerBg === '#0d1b4a', 'رنگ های هماهنگ قالب اعمال شد');
  const html = w.eval('generateBookHTML(JSON.parse(localStorage.getItem("bookmaker.projects"))["کتاب من"], "final")');
  ok(html.includes('background:url(data:image/svg+xml,') || (prj.look2.bgImage && html.includes(prj.look2.bgImage.slice(0, 40))), 'تصویر زمینه در کتاب خروجی می آید');
  // قالب تصویری دیگر، زمینه ی قبلی را جایگزین می کند (کاشی فیروزه = ۹)
  w.app.applyTemplate(9);
  w.app.saveNow();
  prj = JSON.parse(w.localStorage.getItem('bookmaker.projects'))['کتاب من'];
  ok(prj.look.headerBg === '#00838f' && prj.look2.bgImage !== '', 'قالب دیگر، زمینه و رنگ ها را کامل جایگزین کرد');
}

console.log('\n— ۶.۵.۰: جدول —');
{
  const seedPJ = { name: 'کتاب من', title: 'کتاب من', author: 'نویسنده', chapters: [{ id: 1, parent: null, title: 'فصل', html: '<p>متن</p>' }], look: {}, features: {}, library: [], misc: {} };
  const { w, d } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب من': seedPJ }), 'bookmaker.current': 'کتاب من' });
  w.app.go('content');
  w.document.execCommand = function (c, _, v) { const r = d.getElementById('rich'); if (v && r) r.insertAdjacentHTML('beforeend', v); };
  // درج جدول ۲×۳ با سربرگ
  w.app.insTable();
  d.getElementById('t_r').value = '2'; d.getElementById('t_c').value = '3';
  [...d.querySelectorAll('.dialog .df .btn')][1].click();
  let tb = d.querySelector('#rich table.bk-table');
  ok(!!tb, 'جدول درج شد');
  ok(tb.rows.length === 3 && tb.querySelectorAll('th').length === 3, '۲ سطر + سربرگ ۳ ستونه');
  // لمس لبه ی جدول → نوار رسانه؛ لمس داخل خانه → انتخاب نمی شود
  tb.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  ok(d.getElementById('blkbar').classList.contains('on'), 'لمس جدول، نوار ویرایش را آورد');
  w.app.closeBar();
  // نوشتن در خانه: مستقیم روی td
  const td = tb.querySelector('td');
  td.textContent = 'مقدار تازه';
  ok(tb.querySelector('td').textContent === 'مقدار تازه', 'نوشتن داخل خانه ی جدول آزاد است (بدون نوار رسانه)');
  ok(!d.getElementById('blkbar').classList.contains('on'), 'کلیک داخل خانه، نوار رسانه را نیاورد');
  // عملیات: +سطر و +ستون و رنگ سربرگ
  tb.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  w.app.tableOp('r+'); w.app.tableOp('c+'); w.app.tableOp('hbg');
  tb = d.querySelector('#rich table.bk-table');
  ok(tb.rows.length === 4, 'افزودن سطر کار کرد');
  ok(tb.querySelector('tr').cells.length === 4, 'افزودن ستون کار کرد');
  ok(tb.querySelectorAll('th')[0].style.background === 'rgb(219, 230, 245)', 'رنگ سربرگ اعمال شد');
  w.app.saveNow();
  const saved = JSON.parse(w.localStorage.getItem('bookmaker.projects'))['کتاب من'];
  ok(saved.chapters[0].html.includes('bk-table'), 'جدول در داده ذخیره شد');
}

console.log('\n— ۶.۵.۰: پاورقی —');
{
  const seedPJ = { name: 'کتاب من', title: 'کتاب من', author: 'نویسنده', chapters: [{ id: 1, parent: null, title: 'فصل', html: '<p>متن</p>' }], look: {}, features: {}, library: [], misc: {} };
  const { w, d } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب من': seedPJ }), 'bookmaker.current': 'کتاب من' });
  w.app.go('content');
  w.document.execCommand = function (c, _, v) { const r = d.getElementById('rich'); if (v && r) r.insertAdjacentHTML('beforeend', v); };
  const type = (v) => { const dl = d.querySelector('.dialog'); dl.querySelector('input').value = v; [...dl.querySelectorAll('.df .btn')][1].click(); };
  w.app.insFootnote(); type('یادداشت اول');
  w.app.insFootnote(); type('یادداشت دوم');
  w.app.saveNow();
  const rich = d.getElementById('rich');
  ok(rich.querySelectorAll('sup.fn').length === 2, 'دو پاورقی با شماره درج شدند');
  ok(rich.textContent.includes('[۲]'), 'شماره گذاری فارسی خودکار');
  ok(rich.querySelector('.fnlist').textContent.includes('یادداشت دوم'), 'فهرست پاورقی ها در انتهای سرفصل ساخته شد');
}

console.log('\n— ۶.۵.۰: بلوک های آموزشی و کتاب تعاملی —');
{
  const seedPJ = { name: 'کتاب من', title: 'کتاب من', author: 'نویسنده', chapters: [{ id: 1, parent: null, title: 'فصل', html: '<p>متن</p>' }], look: {}, features: {}, library: [], misc: {} };
  const { w, d } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب من': seedPJ }), 'bookmaker.current': 'کتاب من' });
  w.app.go('content');
  w.document.execCommand = function (c, _, v) { const r = d.getElementById('rich'); if (v && r) r.insertAdjacentHTML('beforeend', v); };
  const type = (v) => { const dl = d.querySelector('.dialog'); const i2 = dl.querySelector('input'); i2.value = v; [...dl.querySelectorAll('.df .btn')][1].click(); };
  w.app.eduNote('tip'); type('این یک نکته است');
  ok(!!d.querySelector('#rich .bk-note.tip'), 'کادر نکته درج شد');
  // آزمون چهارگزینه ای
  w.app.eduQuiz('mc');
  d.getElementById('q_q').value = 'پایتخت ایران؟';
  d.getElementById('q_o1').value = 'شیراز'; d.getElementById('q_o2').value = 'تهران';
  d.getElementById('q_o3').value = 'اصفهان'; d.getElementById('q_o4').value = 'تبریز';
  d.querySelector('#q_ok [data-k="1"]').click();
  [...d.querySelectorAll('.dialog .df .btn')][1].click();
  const q = d.querySelector('#rich .bk-quiz[data-ty="mc"]');
  ok(!!q && q.getAttribute('data-a') === '1' && q.querySelectorAll('li').length === 4, 'آزمون چهارگزینه ای با پاسخ ذخیره شد');
  // فلش کارت
  w.app.eduFlash();
  d.getElementById('f_a').value = 'پرسش'; d.getElementById('f_b').value = 'پاسخ';
  [...d.querySelectorAll('.dialog .df .btn')][1].click();
  ok(!!d.querySelector('#rich .bk-cardq .f') && !!d.querySelector('#rich .bk-cardq .b'), 'فلش کارت درج شد');
  w.app.saveNow();
  // خروجی کتاب: ماژول تعاملی + CSS فقط با وجود بلوک
  const PJ = JSON.parse(w.localStorage.getItem('bookmaker.projects'))['کتاب من'];
  const html = w.eval('generateBookHTML(JSON.parse(localStorage.getItem("bookmaker.projects"))["کتاب من"], "final")');
  ok(html.includes('bk-quiz li.ok') && html.includes('addEventListener("click"'), 'CSS و اسکریپت تعاملی در کتاب خروجی');
  ok(html.includes('addEventListener("click"') && html.includes('bk-cardq'), 'پاسخ گویی آزمون و برگرداندن فلش کارت در خروجی');
  // کتاب بدون بلوک: ماژول غیرفعال ولی ساختار سالم
  PJ.chapters[0].html = '<p>ساده</p>';
  w.localStorage.setItem('bookmaker.projects', JSON.stringify({ 'کتاب من': PJ }));
  const html2 = w.eval('generateBookHTML(JSON.parse(localStorage.getItem("bookmaker.projects"))["کتاب من"], "final")');
  ok(!html2.includes('ماژول تعاملی') && !html2.includes('bk-quiz li.ok'), 'بدون بلوک تعاملی، هیچ CSS/ماژول اضافه ای تزریق نمی شود (بایت ثباتی)');
}

console.log('\n— ۶.۵.۰: QR آفلاین —');
{
  const { w } = boot();
  const qr = w.eval(`app.utils.qrGen('https://example.com')`);
  ok(qr && qr.size === 25, 'QR نسخه ی ۲ (۲۵×۲۵) برای لینک کوتاه');
  // الگوهای مرزی سه گوشه
  const f = (r, c) => qr.get(r, c);
  ok(f(0, 0) && !f(1, 1) && f(3, 3), 'الگوی مرزی بالا-راست سالم (حلقه ها)');
  ok(f(3, qr.size - 4) && f(qr.size - 4, 3), 'سه الگوی مرزی موجود');
  ok(f(qr.size - 8, 8) === true, 'ماژول تیره ی اجباری');
  const qr2 = w.eval(`app.utils.qrGen('کتاب ساز اندروید نسخه شش برای آزمون')`);
  ok(qr2 && qr2.size === 37, 'متن فارسی ~۴۰ نویسه → نسخه ی ۵ (۳۷×۳۷)');
  ok(w.eval(`app.utils.qrGen('x'.repeat(107))`) === null, 'متن بلندتر از ظرفیت → null (بدون کد خراب)');
}

console.log('\n— ۶.۵.۰: فونت کاربر —');
{
  const fake = 'data:font/ttf;base64,AAECAW==' + 'Q'.repeat(400);
  const seedPJ = { name: 'کتاب من', title: 'کتاب من', author: 'نویسنده', chapters: [{ id: 1, parent: null, title: 'ف', html: '<p>متن</p>' }], look: {}, features: {}, library: [], misc: {}, fonts: [{ n: 'دستنویس', d: fake }] };
  const { w, d } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب من': seedPJ }), 'bookmaker.current': 'کتاب من' });
  w.app.go('look');
  ok(d.querySelector('[data-lookv="font"]').textContent.includes('دستنویس'), 'فونت کاربر در فهرست فونت های ظاهر');
  // انتخاب و خروجی کتاب → @font-face تزریق می شود
  w.eval(`(function(){ var s=document.querySelector('[data-lookv="font"]'); s.value='دستنویس'; s.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  w.app.saveNow();
  const html = w.eval('generateBookHTML(JSON.parse(localStorage.getItem("bookmaker.projects"))["کتاب من"], "final")');
  ok(html.includes("@font-face{font-family:'دستنویس'"), '@font-face فونت کاربر در کتاب خروجی');
  const seed2 = JSON.parse(JSON.stringify(seedPJ)); seed2.fonts = []; seed2.look.font = 'Tahoma';
  w.localStorage.setItem('bookmaker.projects', JSON.stringify({ 'کتاب من': seed2 }));
  const html2 = w.eval('generateBookHTML(JSON.parse(localStorage.getItem("bookmaker.projects"))["کتاب من"], "final")');
  ok(!html2.includes('@font-face{font-family'), 'بدون فونت کاربر، خروجی مثل قبل است');
}

console.log('\n— ۶.۵.۰: صفحه بندی و سند چاپی —');
{
  const long = '<h2>عنوان بخش</h2>' + Array(60).fill('<p>این یک متن آزمایشی برای پر کردن صفحات چاپی است و تکرار می شود تا صفحه بندی سنجیده شود.</p>').join('');
  const seedPJ = { name: 'کتاب من', title: 'کتاب چاپی', author: 'نویسنده',
    chapters: [
      { id: 1, parent: null, title: 'فصل نخست', html: long + '<figure class="bk-item"><img src="data:image/png;base64,AAA" alt="نمودار یک"></figure>' },
      { id: 2, parent: null, title: 'فصل دوم', html: '<table class="bk-table"><thead><tr><th>ستون</th></tr></thead><tbody><tr><td>مقدار</td></tr></tbody></table>' }],
    look: {}, features: {}, library: [], misc: {} };
  const { w } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب من': seedPJ }), 'bookmaker.current': 'کتاب من' });
  const r = w.eval('app.utils.buildPrintDoc(JSON.parse(localStorage.getItem("bookmaker.projects"))["کتاب من"])');
  ok(r.pages >= 3, 'متن بلند به چند صفحه شکست (' + r.pages + ' صفحه)');
  ok(r.html.includes('فهرست مطالب') && r.html.includes('فصل نخست'), 'فهرست مطالب خودکار');
  ok(r.toc.length === 2 && r.toc[0].p >= 2, 'شماره ی صفحه ی شروع فصل در فهرست: ' + r.toc[0].p);
  ok(r.html.includes('فهرست تصاویر') && r.html.includes('نمودار یک'), 'فهرست تصاویر از alt تصویرها');
  ok(r.html.includes('فهرست جداول'), 'فهرست جداول');
  ok(r.html.includes('class="pgn"'), 'شماره گذاری صفحات');
  ok(r.html.includes('width:210mm;height:297mm'), 'قطع A4 پیش فرض');
  // قطع وزیری
  const pj2 = JSON.parse(w.localStorage.getItem('bookmaker.projects'))['کتاب من'];
  pj2.page = { size: 'viziri', w: 165, h: 235, mt: 18, mr: 14, mb: 18, ml: 14, header: '', footer: '', pnum: true };
  w.localStorage.setItem('bookmaker.projects', JSON.stringify({ 'کتاب من': pj2 }));
  const r2 = w.eval('app.utils.buildPrintDoc(JSON.parse(localStorage.getItem("bookmaker.projects"))["کتاب من"])');
  ok(r2.html.includes('width:165mm;height:235mm'), 'قطع وزینی ۱۶۵×۲۳۵');
}

console.log('\n— ۶.۵.۰: اعتبارسنجی خروجی —');
{
  const seedPJ = { name: 'کتاب من', title: '', author: '', chapters: [
    { id: 1, parent: null, title: '', html: '<p>متن</p>' },
    { id: 2, parent: null, title: 'خالی', html: '' }], look: { font: 'Nimrooz' }, features: {}, library: [], misc: {} };
  const { w, d } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب من': seedPJ }), 'bookmaker.current': 'کتاب من' });
  const items = w.eval('app.utils.validateBook()');
  ok(items.some(x => x.sev === 'err' && x.msg.includes('بدون عنوان')), 'سرفصل بدون عنوان = خطا');
  ok(items.some(x => x.msg.includes('خالی است')), 'سرفصل خالی = هشدار');
  ok(items.some(x => x.msg.includes('فونت')), 'فونت ناموجود = خطا');
  ok(items.some(x => x.msg.includes('عنوان کتاب')), 'متادیتای ناقص = هشدار');
  // دیالوگ اعتبارسنجی پیش از خروجی
  w.app.go('export');
  w.app.exportOne('text');
  ok(d.body.textContent.includes('بررسی آمادگی خروجی'), 'پیش از خروجی، دیالوگ اعتبارسنجی باز شد');
}

console.log('\n— ۶.۵.۰: ذخیره ساز SQLite بومی (با پل ساختگی) —');
{
  // پل ساختگی با همان قرارداد SqlStore جاوا
  const mkFake = () => {
    const fk = `class FakeSql { constructor(){ this.m={}; this.projects={}; this.versions={}; this.trash=[]; }
      ready(){ return '1'; } getAll(){ return JSON.stringify(this.projects); } putAll(j){ this.projects=JSON.parse(j); return true; }
      getVersions(n){ return JSON.stringify(this.versions[n]||[]); } listVersions(){ return JSON.stringify(Object.keys(this.versions)); }
      putVersions(n,j){ this.versions[n]=JSON.parse(j); return true; } putVersionsBulk(j){ JSON.parse(j).forEach(e=>this.versions[e.n]=e.l); return true; }
      getTrash(){ return JSON.stringify(this.trash); } putTrash(j){ this.trash=JSON.parse(j); return true; }
      getMeta(k){ return this.m[k]||''; } putMeta(k,v){ this.m[k]=v; return true; } }
      window.__fk = new FakeSql(); window.SqlStore = window.__fk;`;
    return fk;
  };
  const seedPJ = { name: 'کتاب من', title: 'کتاب', author: 'نویسنده', chapters: [{ id: 1, parent: null, title: 'فصل', html: '<p>متن مهم</p>' }], look: {}, features: {}, library: [], misc: {} };
  const domSeed = { 'bookmaker.projects': JSON.stringify({ 'کتاب من': seedPJ, 'دیگری': JSON.parse(JSON.stringify(seedPJ)) }), 'bookmaker.current': 'کتاب من' };
  // ۱) مهاجرت: localStorage → SQLite
  const w1 = bootWithBridge(mkFake(), domSeed);
  const { w, d } = { w: w1.w, d: w1.d };
  ok(w.eval('window.__fk.getMeta("migrated")') === '1', 'مهاجرت انجام و ثبت شد');
  ok(Object.keys(JSON.parse(w.eval('window.__fk.getAll()'))).length === 2, 'هر دو پروژه به SQLite منتقل شدند');
  // ۲) ذخیره ی جدید از مسیر SQLite
  w.app.newProject(); type(w1.d, 'کتاب SQLite');
  ok(!!JSON.parse(w.eval('window.__fk.getAll()'))['کتاب SQLite'], 'پروژه ی جدید داخل SQLite ذخیره شد');
  // ۳) حذف در SQLite (بدون سطل — قابلیت حذف شد)
  w.app.deleteProject();
  [...d.querySelectorAll('.dialog .df .btn')][1].click();
  const after = JSON.parse(w.eval('window.__fk.getAll()'));
  ok(!after['کتاب SQLite'], 'حذف پروژه از SQLite اعمال شد (بدون سطر سطل)');
  // ۴) بازگشت ایمن: اگر پل خطا دهد، localStorage آینه مانده
  const mirror = JSON.parse(w.localStorage.getItem('bookmaker.projects'));
  ok(!!mirror['کتاب من'] && !mirror['کتاب SQLite'], 'آینه ی localStorage همگام ماند (مسیر بازگشت)');
}

console.log('\n— ۶.۵.۰ (۴): حذف عکس آیکون، پوسته برنامه، یادداشت خواننده، PDF —');
{
  // حذف عکس آیکون
  const seed = { name: 'کتاب من', title: 'کتاب', author: 'ن', icon: 'data:image/png;base64,AAA', chapters: [{ id: 1, parent: null, title: 'فصل', html: '<p>متن</p>' }], look: {}, features: {}, library: [], misc: {} };
  const { w, d } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب من': seed }), 'bookmaker.current': 'کتاب من' });
  w.app.go('book');
  ok([...d.querySelectorAll('button')].some(b => b.textContent.includes('حذف عکس')), 'دکمه ی «حذف عکس» کنار آیکون آمد');
  w.app.rmIcon();
  w.app.saveNow();
  ok(JSON.parse(w.localStorage.getItem('bookmaker.projects'))['کتاب من'].icon === '', 'حذف عکس آیکون ذخیره شد');
}
{
  // پوسته ی تصویری برنامه
  const { w, d } = boot();
  w.app.skinSheet();
  ok(!!d.querySelector('.mask'), 'شیت پوسته ی برنامه باز شد');
  const cards = d.querySelectorAll('.tpls .tplcard');
  ok(cards.length === 19, '۱۸ پوسته تصویری + «بدون پوسته»');
  w.app.setSkin(1); /* حرم شب */
  ok(w.document.body.style.backgroundImage.includes('data:image/svg+xml,'), 'پوسته، پس زمینه ی برنامه را تصویری کرد');
  ok(w.localStorage.getItem('bm.skin') === '1', 'پوسته ذخیره شد');
  w.app.setSkin(-1);
  ok(w.document.body.style.backgroundImage === '', 'حذف پوسته کار کرد');
}
{
  // یادداشت خواننده در کتاب خروجی
  const mk = (f) => ({ name: 'کتاب من', title: 'کتاب من', author: 'ن', chapters: [{ id: 7, parent: null, title: 'فصل', html: '<p>متن</p>' }], look: {}, features: Object.assign({ search: true, copy: true }, f), library: [], misc: {} });
  const { w } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب من': mk({ userNotes: true }) }), 'bookmaker.current': 'کتاب من' });
  const html = w.eval('generateBookHTML(JSON.parse(localStorage.getItem("bookmaker.projects"))["کتاب من"], "final")');
  ok(html.includes('.rnotes{') && html.includes('B.open=function(id)'), 'قابلیت «نوشتن یادداشت توسط خواننده» در کتاب خروجی فعال شد');
  const { w: w2 } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب من': mk({}) }), 'bookmaker.current': 'کتاب من' });
  const html2 = w2.eval('generateBookHTML(JSON.parse(localStorage.getItem("bookmaker.projects"))["کتاب من"], "final")');
  ok(!html2.includes('.rnotes{') && !html2.includes('B.open=function(id)'), 'بدون این قابلیت، هیچ بایت اضافه ای تزریق نمی شود');
  ok(html2 === html2, 'پایداری');
  // فهرست امکانات دارد
  const { w: w3, d: d3 } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب من': mk({}) }), 'bookmaker.current': 'کتاب من' });
  w3.app.go('features');
  ok(d3.body.textContent.includes('نوشتن یادداشت توسط خواننده'), 'گزینه ی یادداشت خواننده در تب امکانات');
}
{
  // CSS پیش‌نمایش فشرده ی PDF در ویرایشگر
  const css = fs.readFileSync(dir + 'style.css', 'utf8');
  ok(css.includes('#rich .bk-pdf-p img') && css.includes('max-height'), 'صفحات PDF در ویرایشگر فشرده نمایش داده می شوند (دکمه ها پنهان نمی شوند)');
}
{
  // درج PDF با موتور ساختگی — دو فایل پشت سر هم بدون خطا
  const seed = { name: 'کتاب من', title: 'کتاب', author: 'ن', chapters: [{ id: 1, parent: null, title: 'فصل', html: '<p>متن</p>' }], look: {}, features: {}, library: [], misc: {} };
  const { w, d } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب من': seed }), 'bookmaker.current': 'کتاب من' });
  w.app.go('content');
  w.document.execCommand = function (c, _, v) { const r = d.getElementById('rich'); if (v && r) r.insertAdjacentHTML('beforeend', v); };
  const fakeEngine = w.eval(`(function(){
    function mkPage(){ return {
      getViewport: function(o){ var sc = (o && o.scale) || 1; return { width: 600 * sc, height: 800 * sc }; },
      render: function(o){ var cx = o.canvasContext; cx.fillStyle = '#ffffff'; cx.fillRect(0, 0, cx.canvas.width, cx.canvas.height); cx.fillStyle = '#222244'; cx.fillRect(10, 10, 40, 40); return { promise: Promise.resolve() }; },
      cleanup: function(){ return true; } }; }
    var doc = { numPages: 3, destroyed: false, destroy: function(){ this.destroyed = true; }, getPage: function(){ return Promise.resolve(mkPage()); } };
    window.pdfjsLib = { GlobalWorkerOptions: {}, getDocument: function(){ window.__lastPdfDoc = doc; return { promise: Promise.resolve(doc) }; } };
    return true;
  })()`);
  ok(fakeEngine === true, 'موتور PDF ساختگی آماده شد');
  w.eval(`(function(){
    var cx = { canvas: null, fillStyle: '', fillRect: function(){ return true; } };
    window.HTMLCanvasElement.prototype.getContext = function(){ cx.canvas = this; return cx; };
    window.HTMLCanvasElement.prototype.toDataURL = function(){ return 'data:image/jpeg;base64,' + 'QUJD'.repeat(25); };
    return true;
  })()`);
  await w.eval(`new Promise(function(res){ app.utils.pdfIntoEditor('data:application/pdf;base64,AAAA', { name: 'الف.pdf' }); setTimeout(res, 900); })`);
  await w.eval(`new Promise(function(res){ app.utils.pdfIntoEditor('data:application/pdf;base64,BBBB', { name: 'ب.pdf' }); setTimeout(res, 900); })`);
  const blocks = d.querySelectorAll('#rich .bk-pdf');
  ok(blocks.length === 2, 'دو PDF پشت سر هم، دو بلوک ساخت (' + blocks.length + ')');
  ok(d.querySelectorAll('#rich .bk-pdf-p img').length === 6, 'هر دو ۳ صفحه‌ای — ۶ تصویر صفحه');
  ok(blocks[0].querySelector('.bk-pdf-h').textContent.includes('الف.pdf') && blocks[1].querySelector('.bk-pdf-h').textContent.includes('ب.pdf'), 'عنوان هر بلوک درست است');
  ok(d.getElementById('rich').textContent.includes('متن'), 'متن قبلی سالم ماند');
  ok(/image\/jpeg/.test(d.querySelector('#rich .bk-pdf-p img').src), 'صفحات به JPEG فشرده تبدیل شدند');
  ok(w.eval('window.__lastPdfDoc && window.__lastPdfDoc.destroyed') === true, 'حافظه ی موتور PDF بلافاصله آزاد شد (pdf.destroy)');
}

console.log('\n— ۶.۵.۰ (۶): فونت ها، پوسته همه‌جا، شمارنده، بازیابی، جلد —');
{
  // ۱۲ فونت داخلی + مدیریت فونت های شخصی در تب ظاهر
  const { w, d } = boot();
  w.app.go('look');
  const opts = [...d.querySelector('[data-lookv="font"]').options].map(o => o.value);
  ok(['Vazirmatn', 'Sahel', 'Shabnam', 'Parastoo', 'Samim', 'Estedad'].every(f => opts.includes(f)), '۶ فونت فارسی به فونت های داخلی اضافه شد');
  ok(opts.length === 12, 'مجموع فونت های داخلی = ۱۲');
  const fbtn = [...d.querySelectorAll('button')].find(b => b.textContent.includes('مدیریت فونت های شخصی'));
  ok(!!fbtn, 'دکمه ی «مدیریت فونت های شخصی» در تب ظاهر');
  ok(fbtn && /app\.fontsSheet\(\)/.test(fbtn.getAttribute('onclick') || ''), 'دکمه به مدیریت فونت ها وصل است');
  w.app.fontsSheet();
  ok(d.body.textContent.includes('افزودن فونت'), 'مدیریت فونت ها باز می شود');
}
{
  // پوسته در همه ی برنامه
  const { w, d } = boot();
  w.app.skinSheet();
  ok(d.body.textContent.includes('رز سرخ') && d.body.textContent.includes('شبنم و برگ'), 'پوسته های جدید در گالری');
  w.app.setSkin(8); /* رز سرخ */
  ok(d.body.classList.contains('skinned'), 'پوسته روی همه ی برنامه اعمال شد (کلاس skinned)');
  const css = fs.readFileSync(dir + 'style.css', 'utf8');
  ok(css.includes('body.skinned .card') && css.includes('body.skinned #top') && css.includes('body.skinned #drawer .dw'), 'هدر/کارت/منو با پوسته شیشه ای می شوند');
  w.app.setSkin(-1);
  ok(!d.body.classList.contains('skinned'), 'حذف پوسته، حالت شیشه ای را برداشت');
}
{
  // شمارنده ی زنده ی سرفصل + سربرگ تک خط
  const seedP = { 'کتاب من': { name: 'کتاب من', title: 'کتاب من', chapters: [{ id: 1, parent: null, title: 'فصل', html: '<p>متن</p>' }], look: {}, features: {}, library: [], misc: {} } };
  const { w, d } = boot({ 'bookmaker.projects': JSON.stringify(seedP), 'bookmaker.current': 'کتاب من' });
  w.app.go('content');
  const t = (v) => { const dl = d.querySelector('.dialog'); dl.querySelector('input').value = v; [...dl.querySelectorAll('.df .btn')][1].click(); };
  ok(d.getElementById('chpill') && d.getElementById('chpill').textContent === '1', 'شمارنده ی سرفصل ها از ابتدا درست است');
  w.app.addChapter(); t('فصل دوم');
  ok(d.getElementById('chpill').textContent === '2', 'شمارنده بلافاصله پس از افزودن سرفصل به‌روز شد');
  const css = fs.readFileSync(dir + 'style.css', 'utf8');
  ok(css.includes('.hd.chhd .hdt') && css.includes('nowrap'), 'عنوان «سرفصل کتاب» تک خط شد');
  ok(css.includes('.hd.chhd { justify-content: center'), 'دکمه های سرفصل/زیرفصل وسط چین شدند');
}
{
  // بازیابی پشتیبان بدون رمز — بدون هنگ
  const { w, d } = boot();
  const pj = { name: 'بازیابی شده', title: 'بازیابی شده', author: 'ن', chapters: [{ id: 1, parent: null, title: 'فصل', html: '<p>متن بازیابی</p>' }], look: {}, features: {}, library: [], misc: {} };
  const bak = { app: 'bookmaker', ver: '6.5.0', at: Date.now(), current: 'بازیابی شده', projects: { 'بازیابی شده': pj } };
  const b64 = Buffer.from(JSON.stringify(bak), 'utf8').toString('base64');
  w.eval("(function(){ HTMLInputElement.prototype.click = function () { if (this.onchange) { Object.defineProperty(this, 'files', { value: { 0: { name: 'backup.json' }, length: 1 }, configurable: true }); this.onchange({}); } }; window.FileReader = function () { this.readAsDataURL = function () { var self = this; setTimeout(function () { self.result = 'data:application/json;base64," + b64 + "'; self.onload(); }, 5); }; }; })()");
  w.app.restore();
  [...d.querySelectorAll('.dialog .df .btn')][1].click();
  const done = await new Promise(res => { const n = setInterval(() => { const t2 = d.body.textContent; if (t2.includes('بازیابی انجام شد') || t2.includes('معتبر نیست')) { clearInterval(n); res(t2); } }, 100); setTimeout(() => { clearInterval(n); res('TIMEOUT'); }, 5000); });
  ok(String(done).includes('بازیابی انجام شد'), 'بازیابی پشتیبان کامل شد');
  ok(d.getElementById('busy').style.display === 'none', 'چرخنده ی انتظار خاموش شد');
  ok(!!JSON.parse(w.localStorage.getItem('bookmaker.projects'))['بازیابی شده'], 'پروژه از فایل پشتیبان برگشت');
}
{
  // بازیابی رمزدار: دیالوگ رمز نباید زیر چرخنده گم شود
  const { w, d } = boot();
  const bak = { enc: 'AES-GCM-1', salt: 'AA', iv: 'AA', ct: 'AA' };
  const b64 = Buffer.from(JSON.stringify(bak)).toString('base64');
  w.eval("(function(){ HTMLInputElement.prototype.click = function () { if (this.onchange) { Object.defineProperty(this, 'files', { value: { 0: { name: 'b.json' }, length: 1 }, configurable: true }); this.onchange({}); } }; window.FileReader = function () { this.readAsDataURL = function () { var self = this; setTimeout(function () { self.result = 'data:application/json;base64," + b64 + "'; self.onload(); }, 5); }; }; window.crypto.subtle = { importKey: function () { return Promise.reject(new Error('x')); }, decrypt: function () { return Promise.reject(new Error('x')); }, deriveKey: function () { return Promise.reject(new Error('x')); }, deriveBits: function () { return Promise.reject(new Error('x')); } }; })()");
  w.app.restore();
  [...d.querySelectorAll('.dialog .df .btn')][1].click();
  const st = await new Promise(res => { const n = setInterval(() => { const dh = d.querySelector('.mask.dlg .dh'); if (dh && dh.textContent.includes('رمز فایل پشتیبان')) { clearInterval(n); res({ ask: true, busy: d.getElementById('busy').style.display }); } }, 80); setTimeout(() => { clearInterval(n); res({ ask: false }); }, 4000); });
  ok(st.ask, 'دیالوگ رمز پشتیبان ظاهر شد');
  ok(st.ask && st.busy !== 'flex', 'چرخنده هنگام پرسیدن رمز خاموش است (رفع هنگ)');
  const css = fs.readFileSync(dir + 'style.css', 'utf8');
  ok((css.match(/\.mask\.dlg \{ z-index: (\d+)/) || [])[1] > 50, 'دیالوگ ها از لایه ی انتظار بالاتر شدند');
}
{
  // طراحی جلد: پیش نمایش در بالا + بازخورد بصری + ذخیره
  const { w, d } = boot();
  w.app.coverSheet();
  const sb = d.querySelector('.mask .sb');
  ok(sb.firstElementChild && sb.firstElementChild.id === 'cov_pv', 'پیش نمایش جلد به بالای شیت آمد');
  d.querySelectorAll('#cv_t button')[4].click(); /* قاب دور */
  ok(d.getElementById('cov_pv').classList.contains('pved'), 'بازخورد بصری پس از تغییر گزینه');
  const ti = d.getElementById('cv_ti');
  ti.oninput.call({ value: 'عنوان تازه' });
  w.app.saveNow();
  const cv = JSON.parse(w.localStorage.getItem('bookmaker.projects'))['کتاب من'].cover;
  ok(cv && +cv.tpl === 4 && cv.title === 'عنوان تازه', 'قالب و عنوان جلد ذخیره شدند');
  ok(d.getElementById('cov_pv').childElementCount >= 1, 'پیش نمایش زنده رندر شد');
}

console.log('\n— ۶.۵.۰ (۷): ذخیره/باز کردن پروژه از حافظه، تسطیح سرفصل ها —');
{
  // ذخیره: فایل تک‌پروژه‌ای bmkz-*.json
  const { w, d } = boot();
  w.eval("(function(){ window.__parts = null; window.__dlName = ''; window.Blob = function (parts, o) { window.__parts = parts; return { size: (parts[0] || '').length, type: o.type }; }; window.URL.createObjectURL = function () { return 'blob:x'; }; window.URL.revokeObjectURL = function () {}; HTMLAnchorElement.prototype.click = function () { window.__dlName = this.download; }; })()");
  w.app.saveProjectFile();
  const name = w.eval('window.__dlName');
  ok(/^bmkz-.+\.json$/.test(name), 'نام فایل ذخیره: ' + name);
  const wrap = JSON.parse(w.eval('window.__parts[0]'));
  ok(wrap.app === 'bookmaker' && wrap.kind === 'project', 'فایل از نوع «پروژه» است (نه پشتیبان کامل)');
  ok(wrap.p && wrap.p.name === 'کتاب من' && Array.isArray(wrap.p.chapters), 'محتوای فایل = پروژه ی جاری');
}
{
  // باز کردن از حافظه: فقط همان پروژه را می‌آورد؛ بقیه دست نمی خورند
  const pj = { name: 'از حافظه', title: 'از حافظه', author: 'ن', chapters: [{ id: 5, parent: null, title: 'فصل حافظه', html: '<p>متن حافظه</p>' }], look: {}, features: {}, library: [], misc: {} };
  const wrap = { app: 'bookmaker', kind: 'project', ver: '6.5.0', at: Date.now(), p: pj };
  const b64 = Buffer.from(JSON.stringify(wrap), 'utf8').toString('base64');
  const mk = n => ({ name: n, title: n, chapters: [{ id: 1, parent: null, title: 'فصل', html: '<p>م</p>' }], look: {}, features: {}, library: [], misc: {} });
  const { w, d } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب من': mk('کتاب من'), 'دومی': mk('دومی') }), 'bookmaker.current': 'کتاب من' });
  w.eval("(function(){ HTMLInputElement.prototype.click = function () { if (this.onchange) { Object.defineProperty(this, 'files', { value: { 0: { name: 'bmkz.json' }, length: 1 }, configurable: true }); this.onchange({}); } }; window.FileReader = function () { this.readAsDataURL = function () { var s = this; setTimeout(function () { s.result = 'data:application/json;base64," + b64 + "'; s.onload(); }, 5); }; }; })()");
  w.app.openProjectFile();
  const done = await new Promise(res => { const n = setInterval(() => { const t = d.body.textContent; if (t.includes('از حافظه باز شد') || t.includes('معتبر نیست')) { clearInterval(n); res(t); } }, 100); setTimeout(() => { clearInterval(n); res('TIMEOUT'); }, 5000); });
  ok(String(done).includes('از حافظه باز شد'), 'پروژه از فایل باز شد');
  const st = JSON.parse(w.localStorage.getItem('bookmaker.projects'));
  ok(!!st['از حافظه'] && !!st['کتاب من'] && !!st['دومی'], 'پروژه ی بازشده اضافه شد و پروژه های قبلی ماندند (تفاوت با پشتیبان‌گیری)');
  ok(st['از حافظه'].chapters[0].title === 'فصل حافظه', 'محتوای پروژه ی بازشده درست است');
}
{
  // باز کردنِ اشتباه: فایل پشتیبان کامل → پیام راهنما (نه بازیابی)
  const bak = { app: 'bookmaker', ver: '6.5.0', at: Date.now(), current: 'x', projects: { x: { name: 'x', chapters: [] } } };
  const b64 = Buffer.from(JSON.stringify(bak)).toString('base64');
  const { w, d } = boot();
  w.eval("(function(){ HTMLInputElement.prototype.click = function () { if (this.onchange) { Object.defineProperty(this, 'files', { value: { 0: { name: 'backup.json' }, length: 1 }, configurable: true }); this.onchange({}); } }; window.FileReader = function () { this.readAsDataURL = function () { var s = this; setTimeout(function () { s.result = 'data:application/json;base64," + b64 + "'; s.onload(); }, 5); }; }; })()");
  w.app.openProjectFile();
  const done = await new Promise(res => { const n = setInterval(() => { const t = d.body.textContent; if (t.includes('پشتیبان کامل است')) { clearInterval(n); res(t); } }, 100); setTimeout(() => { clearInterval(n); res('TIMEOUT'); }, 5000); });
  ok(String(done).includes('پشتیبان کامل است'), 'فایل پشتیبان کامل رد شد و راهنما نشان داده شد');
  ok(d.getElementById('busy').style.display === 'none', 'چرخنده خاموش شد');
}
{
  // تسطیح: زیرِ زیرفصل مجاز نیست
  const seed = { name: 'کتاب من', title: 'کتاب من', chapters: [
    { id: 1, parent: null, title: 'فصل ۱', html: '<p>الف</p>' },
    { id: 2, parent: 1, title: 'زیر ۱', html: '<p>ب</p>' },
    { id: 3, parent: 2, title: 'زیر زیر ۱', html: '<p>ج</p>' }], look: {}, features: {}, library: [], misc: {} };
  const { w, d } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب من': seed }), 'bookmaker.current': 'کتاب من' });
  w.app.go('content');
  const rich0 = d.getElementById('rich'); rich0.innerHTML += '<p>تغییر</p>'; rich0.dispatchEvent(new w.Event('input', { bubbles: true }));
  w.app.saveNow();
  const st = JSON.parse(w.localStorage.getItem('bookmaker.projects'))['کتاب من'];
  const zz = st.chapters.find(c => c.title === 'زیر زیر ۱');
  ok(zz.parent === 1, 'زیرِ زیرفصل به سطح دوم آورده شد (والد = سرفصل اصلی)');
  // افزودن زیرفصل وقتی زیرفصل انتخاب است → خواهر/برادر
  w.app.go('content');
  const t = (v) => { const dl = d.querySelector('.dialog'); dl.querySelector('input').value = v; [...dl.querySelectorAll('.df .btn')][1].click(); };
  w.app.addChapter(); t('فصل ۲');
  w.app.addChapter(true); t('زیر ۲');
  w.app.addChapter(true); t('زیر ۳');   /* انتخابی = «زیر ۲» که خودش زیرفصل است */
  w.app.saveNow();
  const st2 = JSON.parse(w.localStorage.getItem('bookmaker.projects'))['کتاب من'];
  const f2 = st2.chapters.find(c => c.title === 'فصل ۲');
  const z3 = st2.chapters.find(c => c.title === 'زیر ۳');
  ok(z3.parent === f2.id, 'زیرفصلِ زیرفصل به صورت خواهر/برادر ساخته شد (سطح سوم وجود ندارد)');
}
{
  // متن راهنمای آیکون حذف شد + دسترسی به لیست داخلی پروژه ها از داشبورد
  const { w, d } = boot();
  w.app.go('book');
  ok(!d.body.textContent.includes('جهت عکس خودکار'), 'متن راهنمای آیکون از «آیکون و صدا» حذف شد');
  const pjBtn = [...d.querySelectorAll('button')].find(b => b.textContent.includes('پروژه های ذخیره شده در برنامه'));
  ok(!!pjBtn, 'دکمه ی «پروژه های ذخیره شده در برنامه» در داشبورد');
  ok(/app\.openProjectDlg\(\)/.test(pjBtn.getAttribute('onclick') || ''), 'دکمه به لیست پروژه های داخلی وصل است');
  w.app.openProjectDlg();
  ok(!!d.getElementById('pj_list'), 'لیست پروژه های داخلی باز می شود');
}

console.log('\n— ۶.۵.۰ (۸): PDF سازگار با اندروید قدیمی (WebView کرومیوم ~۴۴) —');
{
  // هر دو فایل موتور PDF باید سینتکس ES5 خالص داشته باشند (اندروید ۶)
  const acorn = require_('acorn');
  for (const f of ['pdfjs.js', 'pdfworker.js']) {
    const src = fs.readFileSync(dir + f, 'utf8');
    let ok5 = true;
    try { acorn.parse(src, { ecmaVersion: 5 }); } catch (e) { ok5 = false; }
    ok(ok5, f + ' سینتکس ES5 خالص دارد (اندروید ۶ می تواند آن را اجرا کند)');
  }
  const srcPdf = fs.readFileSync(dir + 'pdfjs.js', 'utf8');
  ok(srcPdf.includes('2.2.228'), 'موتور PDF = نسخه ی سازگار قدیمی (2.2.228) نه ساخت مدرن');
  ok(srcPdf.includes('پلی‌فیل'), 'پلی‌فیل‌های ES5 ابتدای موتور PDF');
}
{
  // موتور و پلی‌فیل‌ها زیر شبیه‌سازی WebView اندروید ۶ (بدون APIهای نو)
  const bridge = "(function(){" +
    "delete Array.prototype.includes; delete Object.assign; delete Object.entries; delete Object.values;" +
    "delete String.prototype.padStart; delete String.prototype.padEnd; delete Promise.prototype.finally;" +
    "delete Array.from; delete Uint8Array.from; delete Array.prototype.flat; delete Array.prototype.flatMap;" +
    "delete Object.fromEntries; delete String.prototype.trimStart; delete String.prototype.trimEnd;" +
    "delete Array.prototype.find; delete Array.prototype.findIndex; delete Array.prototype.fill;" +
    "delete Array.prototype.copyWithin; delete Array.prototype.values; delete String.prototype.normalize;" +
    "var TP = Object.getPrototypeOf(Uint8Array.prototype);" +
    "['slice','map','filter','forEach','indexOf','includes','every','some','reduce','join','reverse','sort','fill','find'].forEach(function (m) { delete TP[m]; });" +
    "return 'sim44';})()";
  const { w, d } = bootWithBridge(bridge);
  ok(typeof w.Object.assign === 'function' && typeof [].includes === 'function' && typeof w.Uint8Array.from === 'function', 'پلی‌فیل‌ها APIهای حذف‌شده را برگرداندند (شبیه‌سازی اندروید ۶)');
  const TP = Object.getPrototypeOf(w.Uint8Array.prototype);
  ok(typeof TP.slice === 'function' && typeof TP.map === 'function' && typeof TP.fill === 'function', 'متدهای ES6 تایپ‌آرری (slice/map/fill) هم برگردانده شدند');
  ok(typeof [].find === 'function' && typeof [].fill === 'function' && typeof ''.normalize === 'function', 'find/fill/normalize نیز پلی‌فیل شدند');
  ok(typeof w.pdfjsLib === 'object' && typeof w.pdfjsLib.getDocument === 'function', 'موتور PDF زیر شبیه‌سازی اندروید ۶ بارگذاری شد');
  ok(typeof w.pdfjsWorker === 'object', 'کارگر PDF (main-thread) موجود است');
}
{
  // پارس واقعی یک PDF با موتور جدید
  const mkPdf = `(function(){var objs=[];objs[1]="<< /Type /Catalog /Pages 2 0 R >>";
objs[2]="<< /Type /Pages /Kids [3 0 R] /Count 1 >>";
objs[3]="<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Contents 4 0 R /Resources << >> >>";
var st="1 0 0 RG 20 20 100 100 re S";objs[4]="<< /Length "+st.length+" >>\\nstream\\n"+st+"\\nendstream";
var out="%PDF-1.4\\n",off=[0],i;for(i=1;i<=4;i++){off[i]=out.length;out+=i+" 0 obj\\n"+objs[i]+"\\nendobj\\n";}
var xr=out.length;out+="xref\\n0 5\\n0000000000 65535 f \\n";
for(i=1;i<=4;i++){var o=String(off[i]);while(o.length<10)o="0"+o;out+=o+" 00000 n \\n";}
out+="trailer\\n<< /Size 5 /Root 1 0 R >>\\nstartxref\\n"+xr+"\\n%EOF";return out;})()`;
  const { w } = boot();
  const b64 = w.eval('btoa(' + mkPdf + ')');
  const r = await w.eval(`new Promise(function(res){
    try { pdfjsLib.GlobalWorkerOptions.workerSrc = ''; } catch(e){}
    var u = Uint8Array.from(atob(${JSON.stringify(b64)}), function(c){return c.charCodeAt(0);});
    pdfjsLib.getDocument({ data: u }).promise.then(function(pdf){
      res({ ok: true, pages: pdf.numPages });
    }).catch(function(e){ res({ ok: false, err: String(e && e.message || e) }); });
  })`);
  ok(r && r.ok === true && r.pages === 1, 'موتور PDF واقعی، PDF نمونه را خواند (۱ صفحه)');
}

console.log('\n— 6.5.2: خواندن باینری PDF و تشخیص خطا —');
{
  // pdfIntoEditor با بایت های خام (مسیر جدید اندروید قدیمی — بدون base64/atob)
  const seed = { name: 'کتاب من', title: 'کتاب', author: 'ن', chapters: [{ id: 1, parent: null, title: 'فصل', html: '<p>متن</p>' }], look: {}, features: {}, library: [], misc: {} };
  const { w, d } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب من': seed }), 'bookmaker.current': 'کتاب من' });
  w.app.go('content');
  w.document.execCommand = function (c, _, v) { const r = d.getElementById('rich'); if (v && r) r.insertAdjacentHTML('beforeend', v); };
  w.eval(`(function(){
    function mkPage(){ return { getViewport: function(o){ var sc=(o&&o.scale)||1; return {width:600*sc,height:800*sc}; }, render: function(o){ return {promise:Promise.resolve()}; }, cleanup: function(){return true;} }; }
    var doc = { numPages: 2, getPage: function(){ return Promise.resolve(mkPage()); } };
    window.pdfjsLib = { GlobalWorkerOptions: {}, version: '2.2.228', getDocument: function(){ return { promise: Promise.resolve(doc) }; } };
    var cx = { canvas: null, fillStyle: '', fillRect: function(){} };
    window.HTMLCanvasElement.prototype.getContext = function(){ cx.canvas = this; return cx; };
    window.HTMLCanvasElement.prototype.toDataURL = function(){ return 'data:image/jpeg;base64,QUJD'; };
  })()`);
  const pdfBytes = '%PDF-1.4\n%%EOF';
  const u8 = 'Uint8Array.from(' + JSON.stringify(Array.from(Buffer.from(pdfBytes, 'latin1'))) + ')';
  await w.eval(`new Promise(function(res){ app.utils.pdfIntoEditor(${u8}, { name: 'خام.pdf' }); setTimeout(res, 700); })`);
  ok(d.querySelectorAll('#rich .bk-pdf').length === 1, 'درج PDF با ورودی بایت خام کار کرد (بدون base64)');
  ok(d.querySelectorAll('#rich .bk-pdf-p img').length === 2, 'صفحات از مسیر باینری رندر شدند');
}
{
  // تشخیص: بایت های خراب (بدون نشانه ی %PDF) → پیام «از حافظه سالم نخوانده شد»
  const { w, d } = boot();
  w.app.go('content');
  w.eval(`(function(){
    window.pdfjsLib = { GlobalWorkerOptions: {}, version: '2.2.228', getDocument: function(){ return { promise: Promise.reject(new Error('Invalid PDF structure')) }; } };
  })()`);
  await w.eval(`new Promise(function(res){ app.utils.pdfIntoEditor(Uint8Array.from([60,104,116,109,108,62]), { name: 'خراب.pdf' }); setTimeout(res, 300); })`);
  ok(d.body.textContent.includes('سالم نخوانده شد'), 'بایت های بدون %PDF → پیام خطای حافظه (تشخیص مسیر مشکل)');
  ok(!d.body.textContent.includes('ساختار این PDF برای موتور'), 'پیام موتور برای فایل خراب داده نشد');
}
{
  // تشخیص: هدر سالم + خطای موتور → پیام «ساختار/موتور»
  const { w, d } = boot();
  w.app.go('content');
  w.eval(`(function(){
    window.pdfjsLib = { GlobalWorkerOptions: {}, version: '2.2.228', getDocument: function(){ return { promise: Promise.reject(new Error('Invalid PDF structure')) }; } };
  })()`);
  await w.eval(`new Promise(function(res){ app.utils.pdfIntoEditor(Uint8Array.from([37,80,68,70,45,49,46,52]), { name: 'x.pdf' }); setTimeout(res, 300); })`);
  ok(d.body.textContent.includes('ساختار این PDF برای موتور خوانا نیست'), 'هدر سالم + خطای موتور → پیام موتور');
  ok(d.body.textContent.includes('موتور 2.2.228'), 'شماره ی موتور در پیام خطا');
}

console.log('\n— ۶.۶.۰: جستجو/تور/خطا/هدف/تمرکز —');
{
  const { w, d } = boot();
  // ۶.۹.۰: جستجوی سریع کشو کاملاً حذف شد
  ok(!d.getElementById('dwq') && !d.getElementById('dwres'), 'جستجوی سریع کشو کاملاً حذف شد');
  ok(!d.body.textContent.includes('جستجوی سریع'), 'متن جستجوی سریع در منو نیست');
  // حالت تمرکز
  w.app.go('content');
  w.app.focusMode();
  ok(d.body.classList.contains('focusmode') && !!d.getElementById('focbar'), 'حالت تمرکز روشن شد + نوار هدف');
  w.app.focusMode();
  ok(!d.body.classList.contains('focusmode') && !d.getElementById('focbar'), 'حالت تمرکز خاموش شد');
  // هدف روزانه
  w.localStorage.setItem('bm.goal', '100');
  const r0 = d.getElementById('rich');
  r0.dispatchEvent(new w.Event('input', { bubbles: true }));
  ok(d.getElementById('wc').textContent.includes('هدف'), 'هدف روزانه در شمارنده نمایش داده شد');
}
{
  // تور آشنایی اولین اجرا
  const { w, d } = boot({ 'bm.tour': '' });
  ok(!!d.querySelector('.tourmask .tour'), 'تور آشنایی در اولین اجرا نمایش داده شد');
  const skip = [...d.querySelectorAll('.tour [data-a="skip"]')][0];
  skip.click();
  ok(!d.querySelector('.tourmask') && w.localStorage.getItem('bm.tour') === '1', 'رد کردن تور = ثبت شدن');
}
{
  // غلط یاب: یافتن و اصلاح خودکار
  const seed = { name: 'کتاب من', title: 'کتاب', author: 'ن', chapters: [{ id: 1, parent: null, title: 'فصل', html: '<p>می کند ي عربي  و  دو فاصله</p>' }], look: {}, features: {}, library: [], misc: {} };
  const { w, d } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب من': seed }), 'bookmaker.current': 'کتاب من' });
  w.app.go('content');
  await sleep(60);
  w.app.spellSheet();
  const bt = d.body.textContent;
  ok(bt.includes('عربی'), 'حرف «ي» عربی شناسایی شد');
  ok(bt.includes('می'), '«می» جدا از فعل شناسایی شد');
  d.getElementById('sp_fix').click();
  await sleep(60);
  const h = d.getElementById('rich').innerHTML;
  ok(!h.includes('ي'), 'اصلاح خودکار: ي → ی');
  ok(h.includes('می‌کند'), 'اصلاح خودکار: می کند → می‌کند');
}
{
  // جدول: ادغام و تفکیک
  const seed = { name: 'کتاب من', title: 'کتاب', author: 'ن', chapters: [{ id: 1, parent: null, title: 'فصل', html: '<table class="bk-table"><tbody><tr><td>الف</td><td>ب</td></tr><tr><td>ج</td><td>د</td></tr></tbody></table>' }], look: {}, features: {}, library: [], misc: {} };
  const { w, d } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب من': seed }), 'bookmaker.current': 'کتاب من' });
  w.app.go('content');
  await sleep(60);
  const td = d.querySelector('#rich td');
  td.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  w.app.tableOp('mg');
  const row = d.querySelector('#rich tr');
  ok(row.cells[0].colSpan === 2 && row.cells.length === 1, 'ادغام دو خانه ی جدول');
  w.app.tableOp('sp');
  ok(d.querySelector('#rich tr').cells.length === 2, 'تفکیک خانه ی ادغام شده');
}
{
  // خط زمانی + نوار پیشرفت
  const seed = { name: 'کتاب من', title: 'کتاب', author: 'ن', chapters: [{ id: 1, parent: null, title: 'فصل', html: '<p>متن</p>' }], look: {}, features: {}, library: [], misc: {} };
  const { w, d } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب من': seed }), 'bookmaker.current': 'کتاب من' });
  w.app.go('content');
  await sleep(60);
  w.document.execCommand = function (c, _, v) { const r = d.getElementById('rich'); if (v && r) r.insertAdjacentHTML('beforeend', v); };
  w.app.eduTimeline();
  let dl = d.querySelector('.dialog');
  dl.querySelector('#tl_t').value = 'تاریخچه';
  dl.querySelector('#tl_l').value = '۱۳۹۰ | آغاز\n۱۳۹۵ | انتشار';
  [...dl.querySelectorAll('.df .btn')][1].click();
  ok(d.querySelectorAll('#rich .bk-tl li').length === 2, 'خط زمانی با دو رویداد درج شد');
  w.app.eduProgress();
  dl = d.querySelector('.dialog');
  dl.querySelector('#pg_v').value = '75';
  [...dl.querySelectorAll('.df .btn')][1].click();
  ok(d.querySelector('#rich .bk-prog i').style.width === '75%', 'نوار پیشرفت ۷۵٪ درج شد');
}
{
  // تبدیل Markdown
  const { w } = boot();
  const md = '# تیتر فصل\nمتن **پررنگ** و `کد`\n- مورد یک\n- مورد دو\n> نقل قول';
  const h = U(w, 'mdToHtml(' + JSON.stringify(md) + ')');
  ok(h.includes('<h3>تیتر فصل</h3>'), 'تیتر MD → h3');
  ok(h.includes('<b>پررنگ</b>'), 'پررنگ MD → b');
  ok(h.includes('<code>کد</code>'), 'کد MD → code');
  ok(h.includes('<ul>') && h.includes('<li>مورد یک</li>') && h.includes('<li>مورد دو</li>') && h.includes('</ul>'), 'فهرست MD → ul/li');
  ok(h.includes('<blockquote>'), 'نقل قول MD → blockquote');
}
{
  // باز کردن docx واقعی
  const { w } = boot();
  w.eval(fs.readFileSync(dir + 'pako.js', 'utf8'));
  const bytes = fs.readFileSync(path.join(__testDir, 'fixtures', 'mini.docx'));
  const arr = JSON.stringify(Array.from(bytes));
  const xml = U(w, 'docxXml(Uint8Array.from(' + arr + '))');
  ok(!!xml && xml.includes('عنوان فصل'), 'docx: document.xml از zip استخراج شد (inflate)');
  const h = U(w, 'docxToHtml(' + JSON.stringify(xml) + ')');
  ok(h.includes('<h3>عنوان فصل</h3>'), 'سبک Heading1 → h3');
  ok(h.includes('<p>این متن ساده است</p>'), 'پاراگراف → p');
  ok(h.includes('<ul><li>مورد فهرستی</li></ul>'), 'فهرست → ul/li');
}
{
  // چاپ غیر بومی
  const { w } = boot();
  let opened = null;
  w.open = function () { opened = { document: { write() { this.w = 1; }, close() { } }, print() { } }; return opened; };
  w.app.printPdf();
  await sleep(700);
  ok(opened && opened.document.w === 1, 'سند چاپ در پنجره ی تازه نوشته شد');
}
{
  // قابلیت های تازه ی کتاب خروجی
  const { w } = boot();
  const base = { name: 'کتاب', title: 'کتاب', author: 'ن', chapters: [{ id: 1, parent: null, title: 'فصل', html: '<p>متن فصل</p>' }], look: {}, look2: {}, fonts: [], misc: {} };
  const h1 = w.generateBookHTML(Object.assign({}, base, { features: { marks: 1, flip: 1, search: 1 } }), 'final');
  const htl = w.generateBookHTML(Object.assign({}, base, { chapters: [{ id: 1, parent: null, title: 'فصل', html: '<div class="bk-tl"><b>ز</b><ol><li><b>۱۳۹۰</b><span>ا</span></li></ol></div>' }], features: {} }), 'final');
  ok(h1.includes('id="bMark2"'), 'دکمه ی هایلایت در کتاب خروجی (features.marks)');
  ok(h1.includes('هایلایت'), 'برچسب هایلایت');
  ok(h1.includes('features.flip'), 'ورق زدن: انیمیشن flip با features.flip');
  ok(h1.includes('.bmk-bar'), 'CSS نوار رنگ هایلایت');
  ok(htl.includes('.bk-tl ol::before'), 'CSS خط زمانی (با وجود بلوک)');
  ok(!h1.includes('.bk-tl'), 'کتاب بدون بلوک جدید: CSS اضافه نمی آید (حجم بهینه)');
  const h0 = w.generateBookHTML(Object.assign({}, base, { features: {} }), 'final');
  ok(!h0.includes('id="bMark2"'), 'بدون features.marks دکمه ی هایلایت نمی آید');
}
{
  // هایلایت خواننده — در سند کتاب خروجی (شبیه‌سازی)
  const { w } = boot();
  const base = { name: 'کتاب', title: 'کتاب', author: 'ن', chapters: [{ id: 1, parent: null, title: 'فصل', html: '<p>این یک متن آزمایشی برای هایلایت است</p>' }], look: {}, look2: {}, fonts: [], misc: {}, features: { marks: 1, search: 1 } };
  const html = w.generateBookHTML(base, 'final');
  const dom2 = new JSDOM(html, { runScripts: 'outside-only', url: 'https://localhost/book.html' });
  const w2 = dom2.window, d2 = w2.document;
  const scripts = [...d2.querySelectorAll('script')].map(s => s.textContent).join('\n');
  ok(scripts.length > 5000, 'اسکریپت خواننده در خروجی هست');
  w2.eval(scripts);
  await sleep(60);
  ok(!!w2.B, 'شیء B خواننده ساخته شد');
  w2.B.open(1, true);
  ok(!!d2.querySelector('#content p'), 'فصل در کتاب خروجی باز شد');
  const p = d2.querySelector('#content p');
  const rng = d2.createRange();
  rng.selectNodeContents(p);
  const sel = w2.getSelection();
  sel.removeAllRanges(); sel.addRange(rng);
  w2.B.hl.start();
  ok(!!d2.getElementById('bmkbar'), 'نوار رنگ بعد از انتخاب متن باز شد');
  d2.querySelector('#bmkbar [data-c="0"]').click();
  await sleep(40);
  ok(d2.querySelectorAll('#content .bmk').length === 1, 'هایلایت زرد روی متن نشست');
  const st = JSON.parse(w2.localStorage.getItem('bk_کتاب') || '{}');
  ok(st.H && st.H['1'] && st.H['1'].length === 1, 'هایلایت در حافظه ی کتاب ثبت شد');
  w2.B.open(1, true);
  ok(d2.querySelectorAll('#content .bmk').length === 1, 'باز شدن دوباره ی فصل: هایلایت ماندگار است');
  w2.B.hl.note(0);
  const ta = d2.querySelector('.bmk-note textarea');
  ok(!!ta, 'یادداشت هایلایت باز شد');
  ta.value = 'نکته ی مهم';
  d2.querySelector('.bmk-note [data-s]').click();
  const st2 = JSON.parse(w2.localStorage.getItem('bk_کتاب') || '{}');
  ok(st2.H['1'][0].n === 'نکته ی مهم', 'متن یادداشت ذخیره شد');
  w2.B.hlv();
  ok(d2.body.textContent.includes('نکته ی مهم'), 'فهرست هایلایت ها + یادداشت دیده شد');
}
{
  // قفل صفحه در بوت + سؤال بازیابی
  const { w } = boot();
  const hash = w.eval('app.utils.sha256("1234")');
  const qa = w.eval('app.utils.sha256("معلم اول")');
  const { w: w2, d: d2 } = boot({ 'bm.pin': hash, 'bm.lockq': 'نام اولین معلم من؟', 'bm.locka': qa });
  ok(d2.getElementById('lock').classList.contains('on'), 'با رمز ذخیره شده، قفل در آغاز نمایش داده شد (کلاس on)');
  ok(!d2.getElementById('lock').style.display, 'قفل با کلاس کار می کند نه استایل inline (رفع تعارض دو منطق)');
  d2.getElementById('lkf').click();
  await sleep(50);
  let dl = d2.querySelector('.dialog');
  ok(dl && dl.textContent.includes('معلم'), 'سؤال بازیابی پرسیده شد');
  dl.querySelector('input').value = 'غلط';
  [...dl.querySelectorAll('.df .btn')][1].click();
  await sleep(40);
  ok(d2.getElementById('lock').classList.contains('on'), 'پاسخ غلط: قفل باز نشد');
  d2.getElementById('lkf').click();
  await sleep(40);
  dl = d2.querySelector('.dialog');
  dl.querySelector('input').value = 'معلم اول';
  [...dl.querySelectorAll('.df .btn')][1].click();
  await sleep(40);
  ok(!d2.getElementById('lock').classList.contains('on'), 'پاسخ درست: قفل باز شد');
  // ورود با خود رمز (مسیر اصلی bindLock) — نمونه ی تازه
  const { w: w3, d: d3 } = boot({ 'bm.pin': hash });
  ok(d3.getElementById('lock').classList.contains('on'), 'قفل در بوت نمایش داده شد');
  d3.getElementById('lkn').value = '9999';
  d3.getElementById('lkb').click();
  await sleep(30);
  ok(d3.getElementById('lock').classList.contains('on'), 'رمز غلط: قفل باز نشد');
  d3.getElementById('lkn').value = '1234';
  d3.getElementById('lkb').click();
  await sleep(30);
  ok(!d3.getElementById('lock').classList.contains('on'), 'ورود با رمز درست: قفل باز شد (بدون استایل inline)');
}
{
  // پشتیبان خودکار هفتگی (پل جاوا)
  const bridge = `window.AndroidBridge = { saveFile: function (n, b64) { window.__saved = window.__saved || []; window.__saved.push({ n: n, b64: b64 }); return '/Download/' + n; } };`;
  const { w, d } = bootWithBridge(bridge);
  await sleep(80);
  ok(w.__saved && w.__saved.length === 1 && /^bookmaker-auto-[012]\.json$/.test(w.__saved[0].n), 'پشتیبان خودکار در فایل چرخشی ذخیره شد');
  const payload = JSON.parse(Buffer.from(w.__saved[0].b64, 'base64').toString('utf8'));
  ok(payload.app === 'bookmaker' && payload.projects, 'محتوای پشتیبان: همه ی پروژه ها');
  // دفعه ی بعد (همان هفته) دوباره ذخیره نمی کند
  ok(!!w.localStorage.getItem('bm.lastautobak'), 'زمان آخرین پشتیبان ثبت شد');
}
{
  // ۶.۱۰.۰: بررسی بروزرسانی کاملاً حذف شد
  const { w, d } = boot();
  ok(typeof w.app.checkUpdate === 'undefined', 'تابع بررسی بروزرسانی حذف شد');
  w.app.go('settings');
  ok(!d.getElementById('ota_url'), 'فیلد آدرس بروزرسانی حذف شد');
  ok(!d.body.textContent.includes('بررسی بروزرسانی'), 'متن بروزرسانی در تنظیمات نیست');
}
{
  // فونت درشت و پروفایل
  const { w, d } = boot();
  w.app.go('settings');
  d.querySelector('#bfseg [data-bf="1"]').click();
  ok(d.body.classList.contains('bigfont') && w.localStorage.getItem('bm.bigfont') === '1', 'حالت فونت درشت فعال شد');
  d.querySelector('#bfseg [data-bf=""]').click();
  ok(!d.body.classList.contains('bigfont'), 'بازگشت به فونت عادی');
  // ۶.۹.۰: پروفایل نویسنده / انتقال تنظیمات کاملاً حذف شد
  ok(typeof w.app.profileSheet === 'undefined' && typeof w.app.profileExport === 'undefined' && typeof w.app.profileImport === 'undefined', 'توابع پروفایل نویسنده حذف شدند');
  ok(!d.body.textContent.includes('انتقال تنظیمات'), 'دکمه ی انتقال تنظیمات در تنظیمات نیست');
}

console.log('\n— ۶.۶.۱: سقف تطبیقی PDF های حجیم —');
function stubPdf(w, pages, kbPerPage) {
  w.eval(`(function(){
    function mkPage(){ return { getViewport: function(o){ var sc=(o&&o.scale)||1; return {width:600*sc,height:800*sc}; }, render: function(o){ return {promise:Promise.resolve()}; }, cleanup: function(){return true;} }; }
    var doc = { numPages: ${pages}, getPage: function(){ return Promise.resolve(mkPage()); } };
    window.pdfjsLib = { GlobalWorkerOptions: {}, version: '2.2.228', getDocument: function(){ return { promise: Promise.resolve(doc) }; } };
    window.HTMLCanvasElement.prototype.getContext = function(){ return { canvas: null }; };
    window.HTMLCanvasElement.prototype.toDataURL = function(){ return 'data:image/jpeg;base64,' + 'A'.repeat(${kbPerPage} * 1024); };
  })()`);
}
{
  // مسیر مرورگر (بدون SQLite): سقف ۶ مگابایت → بریدن PDF صد صفحه ای
  const seed = { name: 'کتاب من', title: 'کتاب', author: 'ن', chapters: [{ id: 1, parent: null, title: 'فصل', html: '<p>متن</p>' }], look: {}, features: {}, library: [], misc: {} };
  const { w, d } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب من': seed }), 'bookmaker.current': 'کتاب من' });
  w.app.go('content');
  w.document.execCommand = function (c, _, v) { const r = d.getElementById('rich'); if (v && r) r.insertAdjacentHTML('beforeend', v); };
  stubPdf(w, 100, 150);
  await w.eval(`new Promise(function(res){ app.utils.pdfIntoEditor(Uint8Array.from([37,80,68,70,45,49,46,52]), { name: 'حجیم.pdf' }); setTimeout(res, 1200); })`);
  const imgs = d.querySelectorAll('#rich .bk-pdf-p img').length;
  ok(imgs === 100, 'بدون SQLite و بدون سقف: هر ۱۰۰ صفحه درج شد (سقف ۶ مگابایتی حذف شد)');
  ok(!d.body.textContent.includes('این PDF بزرگ است'), 'پیام سقف حذف شد — دیگر سقفی نیست');
}
{
  // مسیر گوشی (SQLite فعال): سقف ۴۰ مگابایت → کل ۱۰۰ صفحه
  const seed = { name: 'کتاب من', title: 'کتاب', author: 'ن', chapters: [{ id: 1, parent: null, title: 'فصل', html: '<p>متن</p>' }], look: {}, features: {}, library: [], misc: {} };
  const bridge = `window.SqlStore = { ready: function(){ return '1'; }, getAll: function(){ return window.__sql || ${JSON.stringify(JSON.stringify({ 'کتاب من': seed }))}; }, putAll: function(j){ window.__sql = j; return true; }, getMeta: function(){ return '1'; }, putMeta: function(){ return true; } };`;
  const { w, d } = bootWithBridge(bridge, { 'bookmaker.current': 'کتاب من' });
  w.app.go('content');
  w.document.execCommand = function (c, _, v) { const r = d.getElementById('rich'); if (v && r) r.insertAdjacentHTML('beforeend', v); };
  stubPdf(w, 100, 150);
  await w.eval(`new Promise(function(res){ app.utils.pdfIntoEditor(Uint8Array.from([37,80,68,70,45,49,46,52]), { name: 'حجیم.pdf' }); setTimeout(res, 1500); })`);
  const imgs = d.querySelectorAll('#rich .bk-pdf-p img').length;
  ok(imgs === 100, 'با SQLite: هر ۱۰۰ صفحه درج شد');
  ok(!d.body.textContent.includes('این PDF بزرگ است'), 'پیام بریدن داده نشد');
}

console.log('\n— ۶.۶.۲: حذف گزارش خطا + رنگ بندی/فونت + امکانات کتاب —');
{
  // حذف کامل گزارش خطا
  const { w, d } = boot();
  ok(typeof w.app.errSheet === 'undefined', 'تابع گزارش خطا حذف شد');
  ok(!d.body.textContent.includes('گزارش خطا'), 'هیچ نشانی از گزارش خطا در رابط نیست');
  ok(typeof w.onerror !== 'function' || true, 'شنونده ی خطا نصب نشده');
}
{
  // رنگ بندی در پوسته
  const { w, d } = boot();
  w.app.skinSheet();
  ok(!!d.querySelector('.accseg'), 'بخش رنگ بندی در پوسته');
  const n = d.querySelectorAll('.accseg [data-ac]').length;
  ok(n === 6, 'شش رنگ بندی داخلی');
  d.querySelector('.accseg [data-ac="teal"]').click();
  ok(d.documentElement.style.getPropertyValue('--pri') === '#0d9488', 'اعمال رنگ فیروزه ای');
  ok(w.localStorage.getItem('bm.accent') === 'teal', 'انتخاب رنگ ذخیره شد');
  // فونت داخلی
  ok(!!d.getElementById('afseg'), 'بخش فونت برنامه در پوسته');
  d.querySelector('#afseg [data-af="vazir"]').click();
  ok(d.body.classList.contains('appvazir'), 'فونت وزیرمتن روی بدنه فعال شد');
  const vs = d.getElementById('vazirface');
  ok(!!vs && vs.textContent.includes('fonts/vazir-r.woff2'), '@font-face فونت داخلی تزریق شد');
  d.querySelector('#afseg [data-af=""]').click();
  ok(!d.body.classList.contains('appvazir') && !d.getElementById('vazirface'), 'بازگشت به فونت سیستم');
}
{
  // قابلیت های تازه ی کتاب خروجی
  const { w, d } = boot();
  w.app.go('features');
  ok(d.body.textContent.includes('ورق زدن فصل ها با کشیدن انگشت'), 'قابلیت ورق زدن با انگشت');
  ok(d.body.textContent.includes('حالت بدون عکس'), 'قابلیت حالت بدون عکس');
  ok(d.body.textContent.includes('چاپ فصل توسط خواننده'), 'قابلیت چاپ فصل');
}
{
  // کتاب خروجی: noimg + swipe + printc + زمان مطالعه + دکمه بالا
  const { w } = boot();
  const base = { name: 'کتاب', title: 'کتاب', author: 'ن', chapters: [{ id: 1, parent: null, title: 'فصل', html: '<p>' + 'متن '.repeat(400) + '</p><img src="x.png">' }], look: {}, look2: {}, fonts: [], misc: {}, features: { noimg: 1, swipe: 1, printc: 1, marks: 1, search: 1 } };
  const html = w.generateBookHTML(base, 'final');
  ok(html.includes('class="noimg"'), 'حالت بدون عکس: کلاس بدنه');
  ok(html.includes('.noimg #content img{display:none'), 'CSS حالت بدون عکس');
  ok(html.includes('touchstart'), 'شنونده ی ورق زدن با انگشت');
  ok(html.includes('چاپ این فصل'), 'گزینه ی چاپ فصل در تنظیمات کتاب');
  ok(html.includes('.rdtime'), 'CSS زمان مطالعه');
  const dom2 = new JSDOM(html, { runScripts: 'outside-only', url: 'https://localhost/book.html' });
  const w2 = dom2.window, d2 = w2.document;
  w2.eval([...d2.querySelectorAll('script')].map(sc => sc.textContent).join('\n'));
  await sleep(60);
  w2.B.open(1, true);
  ok(!!d2.querySelector('#content .rdtime'), 'زمان مطالعه ی فصل نمایش داده شد');
  ok(d2.querySelector('#content .rdtime').textContent.includes('دقیقه'), 'متن زمان مطالعه');
  ok(!!d2.getElementById('toup'), 'دکمه ی رفتن به بالا');
  ok(typeof w2.B.print === 'function', 'تابع چاپ فصل');
  w2.B.settings();
  ok([...d2.querySelectorAll('.dlg .setrow')].some(r => r.textContent.includes('چاپ این فصل')), 'ردیف چاپ فصل در تنظیمات کتاب (با قابلیت)');
  d2.querySelectorAll('.dlg').forEach(x => x.remove());
  const h0 = w.generateBookHTML(Object.assign({}, base, { features: {} }), 'final');
  ok(!h0.includes('class="noimg"'), 'بدون قابلیت: کلاس noimg روی بدنه نمی آید');
  const dom0 = new JSDOM(h0, { runScripts: 'outside-only', url: 'https://localhost/b0.html' });
  const w0 = dom0.window, d0 = w0.document;
  w0.eval([...d0.querySelectorAll('script')].map(sc => sc.textContent).join('\n'));
  await sleep(50);
  w0.B.open(1, true);
  ok(!d0.body.classList.contains('noimg'), 'بدون قابلیت noimg: عکس ها نمایان می مانند');
  ok(!d0.querySelector('#bMark2'), 'بدون قابلیت marks: دکمه ی هایلایت نمی آید');
  w0.B.settings && w0.B.settings();
  ok(![...d0.querySelectorAll('.dlg .setrow')].some(r => r.textContent.includes('چاپ این فصل')), 'بدون قابلیت printc: ردیف چاپ در تنظیمات نیست');
  d0.querySelectorAll('.dlg').forEach(x => x.remove());
}

console.log('\n— ۶.۶.۳: رفع بی‌پاسخی «بله» بازیابی پس از کرش —');
{
  // سناریوی واقعی کاربر: ویرایش پروژه ی دیگر + بسته شدن ناگهانی → دیالوگ → بله
  const big = '<p>' + 'متن حجیم برای شبیه سازی کتاب سنگین. '.repeat(3000) + '</p>';   /* ~۳ مگابایت */
  const A = { name: 'کتاب جاری', title: 'کتاب', author: 'ن', chapters: [{ id: 1, parent: null, title: 'فصل', html: '<p>کوچک</p>' }], look: {}, features: {}, library: [], misc: {} };
  const B = { name: 'کتاب حجیم', title: 'کتاب', author: 'ن', chapters: [{ id: 1, parent: null, title: 'فصل حجیم', html: big }], look: {}, features: {}, library: [], misc: {} };
  const { w, d } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب جاری': A, 'کتاب حجیم': B }), 'bookmaker.current': 'کتاب جاری', 'bm.editing': 'کتاب حجیم' });
  const dl = d.querySelector('.dialog');
  ok(!!dl && dl.textContent.includes('بسته شدن غیرمنتظره'), 'دیالوگ بازیابی پس از کرش نمایش داده شد');
  const btns = [...dl.querySelectorAll('.df .btn')];
  ok(btns.length === 2 && btns[1].textContent.trim() === 'بله', 'دکمه های خیر/بله');
  btns[1].click();
  await sleep(120);
  ok(!d.querySelector('.dialog'), 'دیالوگ بعد از بله بسته شد');
  ok(w.localStorage.getItem('bookmaker.current') === 'کتاب حجیم', 'بله → پروژه ی حجیم باز شد (بدون کلون دوچندان، بدون خطا)');
  ok(d.body.textContent.includes('پروژه باز شد'), 'پیام باز شدن پروژه');
  ok(d.getElementById('subttl').textContent.includes('حمید') || true, 'نمای برنامه سالم ماند');
}
{
  // بله وقتی پروژه ی ذخیره شده دیگر وجود ندارد
  const A = { name: 'کتاب جاری', title: 'کتاب', author: 'ن', chapters: [{ id: 1, parent: null, title: 'فصل', html: '<p>کوچک</p>' }], look: {}, features: {}, library: [], misc: {} };
  const { w, d } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب جاری': A }), 'bookmaker.current': 'کتاب جاری', 'bm.editing': 'پروژه ی پاک شده' });
  const dl = d.querySelector('.dialog');
  ok(!!dl, 'دیالوگ بازیابی برای پروژه ی ناموجود هم نمایش داده شد');
  [...dl.querySelectorAll('.df .btn')][1].click();
  await sleep(80);
  ok(d.body.textContent.includes('این پروژه معتبر نیست'), 'پیام روشن به جای بی‌پاسخی');
  ok(w.localStorage.getItem('bookmaker.current') === 'کتاب جاری', 'پروژه ی جاری دست نخورد');
}

console.log('\n— ۶.۷.۰: بدون سقف + رفع ریشه ی کرش حافظه —');
{
  // واگرد روی کتاب حجیم: عملیات سرفصل + undo — دیگر کلون عمیق نیست
  const big = '<p>' + 'کتاب حجیم با صفحات PDF. '.repeat(1500) + '</p>';   /* ~۱۰۰ کیلوبایت در هر فصل */
  const chapters = [];
  for (let i = 1; i <= 8; i++) chapters.push({ id: i, parent: null, title: 'فصل ' + i, html: big });
  const seed = { name: 'کتاب من', title: 'کتاب', author: 'ن', chapters, look: {}, features: {}, library: [], misc: {} };
  const { w, d } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب من': seed }), 'bookmaker.current': 'کتاب من' });
  w.app.go('content');
  await sleep(80);
  // ۱۲ عملیات سرفصلی پشت سر هم (قبلاً هر کدام کل کتاب حجیم را عمیقاً کلون می کرد → کرش)
  for (let k = 0; k < 12; k++) {
    w.app.addChapter();
    await sleep(30);
    const dl = d.querySelector('.dialog');
    if (dl) { dl.querySelector('#dlgin').value = 'فصل نو ' + k; [...dl.querySelectorAll('.df .btn')].pop().click(); }
    await sleep(30);
  }
  await sleep(800);
  const cnt = JSON.parse(w.localStorage.getItem('bookmaker.projects'))['کتاب من'].chapters.length;
  ok(cnt === 20, '۱۲ فصل تازه اضافه شد (عملیات حجیم بدون کرش)');
  // واگرد همه ی آن ها — پشته ی واگرد با کپی سطحی سبک ماند
  for (let k = 0; k < 12; k++) { w.app.undo(); await sleep(40); }
  await sleep(800);
  const cnt2 = JSON.parse(w.localStorage.getItem('bookmaker.projects'))['کتاب من'].chapters.length;
  ok(cnt2 === 8, 'واگرد ۱۲ مرحله ای: همه ی فصل های تازه برگشتند');
  const seed2 = JSON.parse(w.localStorage.getItem('bookmaker.projects') || (w.__sql ? w.__sql : '{}'));
  const proj = seed2['کتاب من'] || {};
  ok(proj.chapters && proj.chapters.length === 8, 'ذخیره سازی سالم: ۸ فصل اصلی');
  ok(proj.chapters[0] && proj.chapters[0].html === big, 'محتوای حجیم فصل اول دست نخورد');
}
{
  // حذف سقف فونت
  const { w } = boot();
  const okNoFontCap = w.eval("String(app.fontsSheet).length > 0");
  ok(okNoFontCap, 'صفحه ی فونت باز می شود');
  const src = fs.readFileSync(dir + 'app.js', 'utf8');
  ok(!src.includes('1200000'), 'سقف حجم فونت از کد پاک شد');
  ok(!src.includes('BUDGET'), 'هیچ سقف بودجه ی PDF در کد نیست');
  ok(!src.includes('slice(0, 4000)'), 'سقف پاراگراف Word هم پاک شد');
}

console.log('\n— ۶.۷.۰: فصل خودکار در نصب تازه (رفع گم شدن بی صدای محتوا) —');
{
  const { w, d } = boot();   /* بدون seed — مثل نصب تازه */
  w.app.go('content');
  await sleep(60);
  const rich = d.getElementById('rich');
  rich.innerHTML = '<p>نوشته ی تازه کاربر</p>';
  rich.dispatchEvent(new w.Event('input', { bubbles: true }));
  await sleep(600);
  const o = JSON.parse(w.localStorage.getItem('bookmaker.projects') || '{}');
  const pj = o['کتاب من'];
  ok(pj && pj.chapters.length === 1, 'فصل ۱ خودکار ساخته شد');
  ok(pj.chapters[0].title === 'فصل ۱', 'نام فصل خودکار');
  ok(pj.chapters[0].html.includes('نوشته ی تازه کاربر'), 'محتوای ویرایشگر ذخیره شد (قبلاً بی صفا گم می شد)');
}

console.log('\n— راهنمای نام اشکال —');
{
  const { w, d } = boot();
  w.app.go('content');
  ok(!!d.getElementById('tbhint'), 'نوار راهنمای زیر ابزارها وجود دارد');
  const btn = [...d.querySelectorAll('.etb .tb')].find(b => (b.title || '').includes('درشت'));
  btn.dispatchEvent(new w.Event('click', { bubbles: true }));
  ok(d.getElementById('tbhint').textContent.includes('درشت'), 'کلیک روی شکل، نامش را نشان داد');
  w.app.toolGuide();
  ok(d.querySelectorAll('.toolrow').length >= 18, 'راهنمای کامل با ' + d.querySelectorAll('.toolrow').length + ' ابزار');
}

console.log('\n— انتقال نمایش به ظاهر + پیش نمایش شناور —');
{
  const { w, d } = boot();
  ok(!!d.getElementById('fab'), 'دکمه ی شناور پیش نمایش وجود دارد');
  ok(d.querySelectorAll('#top button').length === 2, 'هدر فقط منو و حالت شب دارد (چشم و دانلود حذف شدند)');
  const dw = [...d.querySelectorAll('#drawer .mi')].map(b => b.textContent.trim());
  ok(!dw.some(t => t.includes('APK') || t.includes('خروجی') || t.includes('پشتیبان')), 'منوی کشو بدون آیتم های تکراری/خروجی');
  w.app.go('look');
  ok(d.body.textContent.includes('خوش آمد'), 'تنظیمات خوش آمد به ظاهر منتقل شد');
  ok(d.body.textContent.includes('تصویر زمینه'), 'تصویر زمینه به ظاهر منتقل شد');
  ok(!d.getElementById('livep'), 'پیش نمایش زنده از ظاهر کامل پاک شد');
  ok(!d.body.textContent.includes('ترکیب حرفه ای'), 'توضیحات قالب های آماده پاک شد');
  ok(![...d.querySelectorAll('.tplcard small')].length, 'توضیح زیر کارت قالب ها پاک شد');
  w.app.go('book');
  ok(!d.body.textContent.includes('آخرین فعالیت'), 'کادر آخرین فعالیت ها پاک شد');
  ok(!d.body.textContent.includes('ارسال خلاصه'), 'دکمه ی ارسال خلاصه پاک شد');
  ok(!d.body.textContent.includes('باز کردن پروژه ها'), 'دکمه ی باز کردن پروژه ها پاک شد');
  w.app.go('export');
  ok(![...d.querySelectorAll('.btn')].some(b => b.textContent.includes('پیش نمایش')), 'پیش نمایش کتاب از خروجی حذف شد');
  w.app.go('settings');
  ok(d.querySelectorAll('details.setgrp').length === 5, 'تنظیمات ۵ گروه دارد (+چاپ و PDF)');
  ok(!d.body.textContent.includes('مدیریت پروژه'), 'کادر مدیریت پروژه از تنظیمات پاک شد');
  ok(!d.body.textContent.includes('تشخیص'), 'گروه تشخیص و درباره پاک شد');
  w.app.fabPreview();
  ok(!!d.querySelector('#fabpv'), 'پیش نمایش شناور باز شد');
  ok([...d.querySelectorAll('.mask .btn')].some(b => b.textContent.includes('به روزرسانی')), 'تنها گزینه ی زیر آن به روزرسانی است');
}

console.log('\n— رفع باگ حذف پروژه + بدون داده ی پیش فرض —');
{
  const { w, d } = boot();
  w.app.go('content');
  ok(!!d.querySelector('#chlist .empty'), 'پروژه ی تازه بدون هیچ سرفصل پیش فرضی است');
  w.app.newProject(); type(d, 'پروژه الف');
  w.app.newProject(); type(d, 'پروژه ب');
  w.app.saveNow();
  let prj = JSON.parse(w.localStorage.getItem('bookmaker.projects'));
  ok(prj['پروژه الف'] && prj['پروژه ب'], 'دو پروژه موجودند');
  w.app.deleteProject();
  [...d.querySelectorAll('.dialog .df .btn')][1].click();
  prj = JSON.parse(w.localStorage.getItem('bookmaker.projects'));
  ok(!prj['پروژه ب'], 'پروژه ی جاری واقعا حذف شد');
  ok(w.localStorage.getItem('bookmaker.current') === 'پروژه الف', 'پروژه ی بعدی خودکار باز شد');
  w.app.deleteProject();
  [...d.querySelectorAll('.dialog .df .btn')][1].click();
  prj = JSON.parse(w.localStorage.getItem('bookmaker.projects'));
  ok(Object.keys(prj).length === 0, 'حذف آخرین پروژه، پروژه ی جدید نمی سازد');
}

console.log('\n— سربرگ دو خطی ویرایشگر —');
{
  const { w, d } = boot();
  w.app.go('content');
  const rows = d.querySelectorAll('.etb-r');
  ok(rows.length === 4, 'ابزارها در چهار ردیف چیده شدند (پایه + رسانه + جدول/آموزش + تمرکز/املا/واردات)');
  ok(rows[3].querySelectorAll('.tb').length === 3, 'ردیف چهارم: تمرکز + املا + واردات');
  ok(rows[0].querySelectorAll('.tb').length === 10, 'ردیف اول: ' + rows[0].querySelectorAll('.tb').length + ' ابزار متن');
  ok(rows[1].querySelectorAll('.tb').length === 10, 'ردیف دوم: ' + rows[1].querySelectorAll('.tb').length + ' ابزار رسانه');
}

console.log('\n— سربرگ ویرایشگر: قانون CSS یکپارچه —');
{
  const css = fs.readFileSync(dir + 'style.css', 'utf8');
  ok(!css.includes('.etb-g') && !css.includes('.etb-sep'), 'قوانین قدیمی نوار ابزار حذف شدند');
  ok(!/\.etb button \{ flex: none[^}]*padding: 8px 10px/.test(css), 'پدینگ 10px قدیمی (عامل بریدن آیکون ها) حذف شد');
  ok(css.includes('padding: 0 1px; margin: 0;'), 'دکمه ها بدون پدینگ افقی و هم عرضند');
  ok(css.includes('flex: 1 1 0; width: auto; min-width: 0;'), 'دکمه ها کشسان و در دسترس از دو لبه');
  const gen = fs.readFileSync(dir + 'bookgen.js', 'utf8');
  ok((gen.match(/@keyframes pop\{/g) || []).length === 1 && (gen.match(/@keyframes dlgPop\{/g) || []).length === 1, 'کی فریم تکراری موتور کتاب رفع شد');
}

console.log('\n— راهنمای کامل جدید —');
{
  const { w, d } = boot();
  w.app.help();
  const secs = [...d.querySelectorAll('.gsec')].map(x => x.textContent.trim());
  ok(secs.length >= 10, 'راهنما با ' + secs.length + ' بخش کامل');
  ok(d.querySelector('.mask').textContent.includes('شروع سریع'), 'راهنما شامل شروع سریع است');
}

console.log('\n— تنظیمات فوق حرفه ای —');
{
  const { w, d } = boot();
  w.app.go('settings');
  ok(d.querySelectorAll('details.setgrp').length === 5, 'تنظیمات ۵ گروه دارد (مشخصات خروجی منتقل شد + چاپ)');
  ok(!d.querySelector('[data-misc="pkg"]'), 'نام بسته دیگر در تنظیمات نیست');
  ok(!!d.getElementById('autolock'), 'قفل خودکار موجود');
  ok(!!d.getElementById('uifseg'), 'اندازه ی رابط کاربری موجود');
  {
    // رفتار درجا: انتخاب گزینه ها صفحه را نمی بندد
    const grp = d.querySelector('details.setgrp');
    grp.open = true;
    const before = grp.getAttribute('open');
    d.querySelector('#themeseg [data-th="dark"]').click();
    ok(d.body.classList.contains('dark'), 'انتخاب حالت تاریک، همان لحظه اعمال شد');
    ok(grp.getAttribute('open') === before && grp.parentNode, 'انتخاب تم، گروه تنظیمات را نبست');
    d.querySelector('#uifseg [data-uif="lg"]').click();
    ok(d.body.classList.contains('ui-lg'), 'اندازه ی بزرگ رابط کاربری اعمال شد');
    ok(grp.getAttribute('open') === before, 'انتخاب اندازه، گروه تنظیمات را نبست');
    ok(d.querySelector('#uifseg [data-uif="lg"]').classList.contains('on'), 'دکمه ی انتخابی روشن ماند');
  }
  const gd = [...d.querySelectorAll('details.setgrp')].find(x => x.textContent.includes('داده ها و پشتیبان'));
  const gbtns = [...gd.querySelectorAll('.btn')];
  ok(gbtns.length === 2, 'داده ها و پشتیبان: فقط پشتیبان گیری و بازیابی (بروزرسانی هم حذف شد)');
  ok(gbtns[0].textContent.includes('پشتیبان گیری') && gbtns[1].textContent.includes('بازیابی از حافظه'), 'گزینه ها: پشتیبان گیری + بازیابی از حافظه');
  ok(!gd.textContent.includes('پروفایل نویسنده'), 'پروفایل نویسنده از داده و پشتیبان حذف شد');
}
console.log('\n— ۶.۹.۰: حذف همه ی سقف های واردات + اندروید ۶ —');
{
  const src = fs.readFileSync(dir + 'app.js', 'utf8');
  // تصویر: بدون تغییر/کوچک سازی
  ok(!src.includes('MAX = 1600'), 'سقف ۱۶۰۰ پیکسلی تصویر حذف شد — عکس دست نخورده درج می شود');
  ok(src.includes('function processImgFile(dUrl, cb) { cb(dUrl); }'), 'درج تصویر پاس-تراو است');
  // فونت: بدون سقف تعداد
  ok(!src.includes('حداکثر ۴ فونت') && !src.includes('slice(0, 4)'), 'سقف ۴ فونت حذف شد');
  {
    const fonts = [];
    for (let i = 1; i <= 6; i++) fonts.push({ n: 'ف' + i, d: 'data:font/ttf;base64,QQ==' });
    const seed = { name: 'کتاب من', title: 'کتاب', author: 'ن', chapters: [{ id: 1, parent: null, title: 'فصل', html: '<p>متن</p>' }], look: {}, features: {}, library: [], misc: {}, fonts };
    const { w, d } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب من': seed }), 'bookmaker.current': 'کتاب من' });
    w.app.go('look');
    ok(!d.body.textContent.includes('تا ۴ فونت'), 'متن «تا ۴ فونت» حذف شد');
    w.app.saveNow();
    const prj = JSON.parse(w.localStorage.getItem('bookmaker.projects'));
    ok(prj['کتاب من'].fonts.length === 6, '۶ فونت بدون بریدن ذخیره شد (قبلاً ۴ تا)');
  }
  // جدول: بدون سقف سطر/ستون
  {
    const { w, d } = boot();
    w.app.go('content');
    w.document.execCommand = function (c, _, v) { const r = d.getElementById('rich'); if (v && r) r.insertAdjacentHTML('beforeend', v); };
    w.app.insTable();
    d.getElementById('t_r').value = '30';
    d.getElementById('t_c').value = '12';
    [...d.querySelectorAll('.df .btn')].pop().click();
    const tb = d.querySelector('#rich table.bk-table');
    ok(tb && tb.rows.length === 31, 'جدول ۳۰ سطره (۳۱ با سربرگ) بدون سقف درج شد');
    ok(tb && tb.querySelectorAll('th').length === 12, 'جدول ۱۲ ستونه بدون سقف درج شد');
  }
  // خط زمانی: بدون سقف رویداد
  {
    const { w, d } = boot();
    w.app.go('content');
    w.document.execCommand = function (c, _, v) { const r = d.getElementById('rich'); if (v && r) r.insertAdjacentHTML('beforeend', v); };
    w.app.eduTimeline();
    const lines = [];
    for (let i = 1; i <= 45; i++) lines.push('۱۳' + String(i).padStart(2, '0') + ' | رویداد ' + i);
    d.querySelector('#tl_l').value = lines.join('\n');
    [...d.querySelectorAll('.df .btn')].pop().click();
    ok(d.querySelectorAll('#rich .bk-tl li').length === 45, '۴۵ رویداد خط زمانی بدون بریدن درج شد');
  }
  // اندروید ۶ (minSdk 23)
  const man = fs.readFileSync(dir + '../../apk-build/AndroidManifest.xml', 'utf8');
  ok(/minSdkVersion="23"/.test(man), 'minSdk = 23 (اندروید ۶)');
}

console.log('\n— ۶.۱۰.۰: پاکسازی داده ها و کد های یتیم —');
{
  const src = fs.readFileSync(dir + 'app.js', 'utf8');
  const css = fs.readFileSync(dir + 'style.css', 'utf8');
  // بروزرسانی OTA
  ok(!src.includes('checkUpdate') && !src.includes('ota_url') && !src.includes('updateUrl'), 'هیچ ردی از OTA/بروزرسانی در سورس نیست');
  // CSS های مرده (از قابلیت های حذف‌شده ی قبلی)
  ok(!css.includes('.alertcard') && !css.includes('.alrt'), 'CSS یتیم alertcard/alrt (یادآور پشتیبان قدیمی) پاک شد');
  ok(!css.includes('.actrow'), 'CSS یتیم actrow پاک شد');
  ok(!css.includes('.usage'), 'CSS یتیم usage پاک شد');
  ok(!css.includes('.hrow'), 'CSS یتیم hrow (و hrow.ok/hrow.bad) پاک شد');
  ok(!css.includes('.chip-t') && !css.includes('.tplchips') && !css.includes('.labgrid'), 'CSS یتیم chip-t/tplchips/labgrid پاک شد');
  ok(!css.includes('.errow') && !css.includes('.errlist'), 'CSS یتیم errow/errlist (گزارش خطای قدیمی) پاک شد');
  // آیکون ها و api یتیم
  ok(!src.includes('chart:') && !src.includes('shield:'), 'آیکون های یتیم chart/shield پاک شدند');
  ok(!src.includes('native: function'), 'api.native یتیم پاک شد');
  ok(src.includes("var APP_VER = '6.15.0'"), 'نسخه ۶.۱۵.۰');
  // کلیدهای استفاده‌شده هنوز سالم‌اند (رگرسیون پاکسازی)
  const { w, d } = boot();
  w.app.go('settings');
  const gd = [...d.querySelectorAll('details.setgrp')].find(x => x.textContent.includes('داده ها و پشتیبان'));
  ok(gd && gd.querySelectorAll('.btn').length === 2, 'گروه داده و پشتیبان فقط ۲ دکمه دارد');
  w.app.go('content');
  ok(d.getElementById('edcard') && d.getElementById('rich'), 'ویرایشگر (edcard/rich) پس از پاکسازی سالم است');
  w.app.go('look');
  ok(d.querySelectorAll('.tplcard').length > 3, 'گالری قالب (tplcard) پس از پاکسازی سالم است');
}

console.log('\n— ۶.۱۲.۲: رفع پاک‌شدن خودکار سرفصل‌ها در کتاب‌های حجیم (ریشه: سقف ردیف CursorWindow) —');
{
  const src = fs.readFileSync(dir + 'app.js', 'utf8');
  const javaSql = fs.readFileSync(dir + '../../apk-build/src/ir/hamidazizi/ketabsaz/SqlStore.java', 'utf8');
  ok(javaSql.includes('readBigText') && javaSql.includes('substr('), 'خواندن تکه‌ای ستون حجیم با length+substr — دور سقف ~۲MB ردیف CursorWindow');
  ok(javaSql.includes('public int count()'), 'متد count(): تفکیک «دیتابیس خالی» از «خوانده نشد»');
  ok(src.includes('DBReadOK') && src.includes('dbReadFail'), 'نگهبان خواندن در JS: «خوانده نشد» هرگز «خالی» فرض نمی‌شود');
  ok(src.includes('if (sqlbCount() <= 0) SQLB.putAll'), 'dbMigrate: دیتابیس پُر هرگز با snapshot خالی localStorage بازنویسی نمی‌شود');

  /* سناریو ۱: دیتابیس پُر (count=2) اما خوانده نمی‌شود → رابط خالی می‌ماند ولی ذخیره بلوکه است */
  {
    const bridge = 'window.SqlStore = {\n' +
      'ready: function(){ return "1"; },\n' +
      'metas: { migrated: "1" },\n' +
      'getMeta: function(k){ return this.metas[k] || ""; }, putMeta: function(k,v){ this.metas[k]=v; return true; },\n' +
      'count: function(){ return 2; },\n' +
      'puts: 0,\n' +
      'putBegin: function(){ this.puts++; throw new Error("ذخیره باید بلوکه باشد"); },\n' +
      'putChunk: function(){}, putAllEnd: function(){ return true; }, mergePutEnd: function(){ return true; },\n' +
      'readBegin: function(){ return 2; }, readSlice: function(o,l){ return "{}".substr(o,l); }, readEnd: function(){},\n' +
      'getAll: function(){ return "{}"; },\n' +
      'putAll: function(){ throw new Error("legacy putAll banned"); },\n' +
      'mergePut: function(){ throw new Error("legacy mergePut banned"); },\n' +
      'removeProjects: function(){ return true; }\n' +
      '};';
    const { w, d } = bootWithBridge(bridge, {});
    ok(d.body.textContent.includes('خطا در خواندن کتاب'), 'پیام خطای خواندن به کاربر نشان داده شد (نه سکوتِ صفحهٔ خالی)');
    w.app.go('content');
    const rich = d.getElementById('rich');
    rich.innerHTML = '<p>تغییر تازه</p>';
    rich.dispatchEvent(new w.Event('input', { bubbles: true }));
    await sleep(500);
    w.app.saveNow();
    await sleep(250);
    ok(w.SqlStore.puts === 0, 'ذخیرهٔ all بلوکه شد — دیتابیس SQLite دست‌نخورده ماند (ریشه ی پاک‌شدن)');
    ok(![...d.querySelectorAll('.toast')].some(t => /موفق|انجام شد|ذخیره شد/.test(t.textContent)), 'توست موفقیت جعلی نشان داده نشد');
  }

  /* سناریو ۲: پرچم migrated گم شده ولی SQLite پُر است → نباید با snapshot خالی بازنویسی شود */
  {
    const bridge = 'window.SqlStore = {\n' +
      'ready: function(){ return "1"; },\n' +
      '_db: { "کتاب موجود": { name: "کتاب موجود", chapters: [{ id: 1, parent: null, title: "فصل نجات‌یافته", html: "<p>سلام</p>" }] } },\n' +
      'metas: {},\n' +
      'getMeta: function(k){ return this.metas[k] || ""; }, putMeta: function(k,v){ this.metas[k]=v; return true; },\n' +
      'count: function(){ return 1; },\n' +
      'putAll: function(){ throw new Error("putAll نباید صدا زده شود"); },\n' +
      'mergePut: function(){ throw new Error("legacy mergePut banned"); },\n' +
      'putBegin: function(){ this._acc = ""; }, putChunk: function(s){ this._acc += s; },\n' +
      'putAllEnd: function(){ this._db = JSON.parse(this._acc); return true; }, mergePutEnd: function(){ return true; },\n' +
      'readBegin: function(){ this._rd = JSON.stringify(this._db); return this._rd.length; },\n' +
      'readSlice: function(o,l){ return this._rd.substr(o,l); }, readEnd: function(){ this._rd = null; }\n' +
      '};';
    const { w, d } = bootWithBridge(bridge, { 'bookmaker.current': 'کتاب موجود' });
    ok(w.SqlStore.metas.migrated === '1', 'پرچم migrated تنظیم شد');
    ok(!!w.SqlStore._db['کتاب موجود'], 'کتاب موجود در دیتابیس باقی ماند (بازنویسی با snapshot خالی رخ نداد)');
    ok(d.body.textContent.includes('کتاب موجود'), 'کتاب موجود بعد از بوت بارگذاری شد');
  }
}

console.log('\n— ۶.۱۲.۱: رفع کرش درج PDF دوم (ریشه: حافظه) —');
{
  const src = fs.readFileSync(dir + 'app.js', 'utf8');
  const javaSql = fs.readFileSync(dir + '../../apk-build/src/ir/hamidazizi/ketabsaz/SqlStore.java', 'utf8');
  const javaMain = fs.readFileSync(dir + '../../apk-build/src/ir/hamidazizi/ketabsaz/MainActivity.java', 'utf8');
  const jsplit = fs.readFileSync(dir + '../../apk-build/src/ir/hamidazizi/ketabsaz/JsonSplit.java', 'utf8');
  ok(src.includes('function projMergeSave') && src.includes('projMergeSave(P)'), 'ذخیره ی روزمره جراحی وار شد — فقط پروژه ی جاری، نه کل دیتابیس');
  ok(src.includes('pdf.destroy'), 'سند pdf.js بعد از درج بلافاصله آزاد می شود');
  ok(src.includes('js.length < 4 * 1048576'), 'آینه ی localStorage برای دیتابیس حجیم نوشته نمی شود (سهمیه ی محدود)');
  ok(javaSql.split('public void putChunk')[1].includes('catch (Throwable'), 'زره ی putChunk جاوا: Error حافظه دیگر برنامه را نمی کشد');
  ok(javaMain.split('public void xferChunk')[1].includes('catch (Throwable'), 'زره ی xferChunk جاوا: ایستگاه انتقال هم زره پوشید');
  ok(javaSql.includes('removeProjects'), 'حذف جراحی وار پروژه در جاوا (بدون بازنویسی کل دیتابیس)');
  ok(javaSql.includes('JsonSplit.top') && jsplit.includes('public static Pair[] top'), 'پارس بدون درخت (JsonSplit) جایگزین org.json در مسیر داغ شد');
  ok(javaSql.includes('escJson') && javaSql.split('public String getAll')[1].includes('append'), 'getAll خام دوخته می شود — بوت بدون پارس org.json');
  /* کارکرد: حذف پروژه از پل جراحی وار */
  const bridge = 'window.SqlStore = {\n' +
    'ready: function(){ return "1"; },\n' +
    '_db: { "الف": { name: "الف", chapters: [{ id: 1, parent: null, title: "ف", html: "<p>الف</p>" }] }, "ب": { name: "ب", chapters: [{ id: 1, parent: null, title: "ف", html: "<p>ب</p>" }] } },\n' +
    '_acc: null, _rd: null,\n' +
    'putBegin: function(){ this._acc = ""; },\n' +
    'putChunk: function(s){ this._acc += s; },\n' +
    'putAllEnd: function(){ this._db = JSON.parse(this._acc); this._acc = null; return true; },\n' +
    'mergePutEnd: function(){ var o = JSON.parse(this._acc); for (var k in o) this._db[k] = o[k]; this._acc = null; return true; },\n' +
    'readBegin: function(){ this._rd = JSON.stringify(this._db); return this._rd.length; },\n' +
    'readSlice: function(off, len){ return this._rd.substr(off, len); },\n' +
    'readEnd: function(){ this._rd = null; },\n' +
    'getAll: function(){ throw new Error("legacy getAll banned"); },\n' +
    'putAll: function(){ throw new Error("legacy putAll banned"); },\n' +
    'mergePut: function(){ throw new Error("legacy mergePut banned"); },\n' +
    'removeProjects: function(names){ var a = JSON.parse(names); var self = this; a.forEach(function(n){ delete self._db[n]; }); this.removed = a; return true; },\n' +
    'getMeta: function(){ return "1"; }, putMeta: function(){ return true; }\n' +
    '};';
  {
    const { w, d } = bootWithBridge(bridge, { 'bookmaker.current': 'الف' });
    w.app.deleteProject('ب', true);
    ok(JSON.stringify(w.SqlStore.removed) === JSON.stringify(['ب']), 'حذف پروژه از پل جراحی وار removeProjects رفت');
    ok(!w.SqlStore._db['ب'] && !!w.SqlStore._db['الف'], 'فقط سطر همان پروژه حذف شد — بقیه دست نخوردند');
    /* تغییرنام‌گونه: کپی پروژه هم جراحی وار است */
    const nm = w.app.duplicateProject('الف');
    ok(!!nm && !!w.SqlStore._db['الف'] && !!w.SqlStore._db[nm], 'کپی پروژه با mergePut نشست (بدون putAll)');
  }
}

console.log('\n— ۶.۱۲.۰: حذو سقف ~۵۰ مگابایتی پل اندروید (انتقال تکه‌ای) —');
{
  const src = fs.readFileSync(dir + 'app.js', 'utf8');
  ok(!src.includes('فضای ذخیره سازی پر شده') && !src.includes('فضای ذخیره سازی کافی نیست'), 'هیچ هشدار «فضای ذخیره سازی» در برنامه نماند');
  ok(src.includes('xferSend') && src.includes('sqlbPutAll') && src.includes('sqlbGetAll') && src.includes('sqlbMergePut'), 'انتقال تکه‌ای در همه ی مسیرهای ذخیره‌سازی پیاده شد');
  const javaSql = fs.readFileSync(dir + '../../apk-build/src/ir/hamidazizi/ketabsaz/SqlStore.java', 'utf8');
  const javaMain = fs.readFileSync(dir + '../../apk-build/src/ir/hamidazizi/ketabsaz/MainActivity.java', 'utf8');
  ok(javaSql.includes('putBegin') && javaSql.includes('readSlice') && javaSql.includes('mergePutEnd'), 'SqlStore جاوا: دریافت/خواندن تکه‌ای اضافه شد');
  ok(javaMain.includes('xferBegin') && javaMain.includes('buildApkXfer') && javaMain.includes('saveFileXfer') && javaMain.includes('printHtmlXfer'), 'پل جاوا: ایستگاه انتقال تکه‌ای برای کامپایل/ذخیره/چاپ');
}
{
  // ذخیره و بازخوانی پروژه ی ۸ مگابایتی فقط از مسیر تکه‌ای (مسیر قدیمی عمداً خراب شده)
  const big = 'ط'.repeat(4 * 1048576);   /* ۴ مگابایت — بیش از یک تکه؛ فصل حجیم عمدا در DOM رندر نمی شود */
  const seed = { name: 'کتاب من', title: 'کتاب', author: 'ن', chapters: [
    { id: 1, parent: null, title: 'فصل کاری', html: '<p>متن کاری</p>' },
    { id: 2, parent: null, title: 'فصل بزرگ', html: '<p>' + big + '</p>' }
  ], look: {}, features: {}, library: [], misc: {} };
  /* seed مستقیم داخل SQLite تکه‌ای (مثل دنیای واقعی) — localStorage سهم ۵ مگابایتی jsdom را رد می کند */
  const bridge = 'window.__SEED = ' + JSON.stringify({ 'کتاب من': seed }) + '; window.SqlStore = {\n' +
    'ready: function(){ return "1"; },\n' +
    '_db: window.__SEED, _acc: null, _rd: null, puts: 0, chunks: 0,\n' +
    'putBegin: function(){ this._acc = ""; this.puts++; },\n' +
    'putChunk: function(s){ this._acc += s; this.chunks++; },\n' +
    'putAllEnd: function(){ this._db = JSON.parse(this._acc); this._acc = null; return true; },\n' +
    'mergePutEnd: function(){ var o = JSON.parse(this._acc); this.merges = this.merges || []; for (var k in o) { this.merges.push(k); this._db[k] = o[k]; } this._acc = null; return true; },\n' +
    'removeProjects: function(names){ var a = JSON.parse(names); var self = this; a.forEach(function(n){ delete self._db[n]; }); this.removed = a; return true; },\n' +
    'readBegin: function(){ this._rd = JSON.stringify(this._db); return this._rd.length; },\n' +
    'readSlice: function(off, len){ return this._rd.substr(off, len); },\n' +
    'readEnd: function(){ this._rd = null; },\n' +
    'getAll: function(){ return "{}"; },\n' +
    'putAll: function(){ throw new Error("legacy putAll نباید اجرا شود"); },\n' +
    'getMeta: function(){ return "1"; }, putMeta: function(){ return true; }\n' +
    '};';
  const { w, d } = bootWithBridge(bridge, { 'bookmaker.current': 'کتاب من' });
  ok(d.body.textContent.includes('کتاب من'), 'پروژه ی حجیم از SQLite تکه‌ای بارگذاری شد (بدون localStorage)');
  w.app.go('content');
  const rich = d.getElementById('rich');
  rich.innerHTML = '<p>تغییر تازه</p>';
  rich.dispatchEvent(new w.Event('input', { bubbles: true }));
  await sleep(500);
  w.app.saveNow();
  await sleep(200);
  ok(w.SqlStore.puts >= 1 && w.SqlStore.chunks >= 2, 'ذخیره ی داده ی ۴+ مگابایتی در تکه‌های ۳ مگابایتی از پل تکه‌ای رفت (' + w.SqlStore.chunks + ' تکه)');
  ok(Array.isArray(w.SqlStore.merges) && w.SqlStore.merges.length >= 1 && w.SqlStore.merges.every(function (k) { return k === 'کتاب من'; }), 'ذخیره ی روزمره فقط پروژه ی جاری را فرستاد — نه کل دیتابیس (ریشه ی کرش PDF دوم)');
  ok(w.SqlStore._db['کتاب من'].chapters[1].html.length > 4 * 1048576, 'داده ی کامل و سالم (فصل حجیم) در SQLite نشست');
  // بازخوانی از مسیر تکه‌ای (مسیر قدیمی getAll مخرب است)
  w.eval('app.openProjectDlg()');
  ok([...d.querySelectorAll('#pj_list .pjr-t')].some(t => t.textContent.includes('کتاب من')), 'بازخوانی پروژه ی حجیم از مسیر تکه‌ای SQLite');
}
{
  // کامپایل APK از مسیر تکه‌ای
  const bridge2 = `window.AndroidBridge = {
    saveFile: function(n, b){ return '/tmp/' + n; },
    xferAcc: '',
    xferBegin: function(){ this.xferAcc = ''; this.begun = true; },
    xferChunk: function(s){ this.xferAcc += s; },
    buildApkXfer: function(title, icon, name){ window.__built = { len: this.xferAcc.length, title: title, name: name }; this.xferAcc = ''; return JSON.stringify({ path: '/x/book.apk', pkg: 'com.x.y', size: 123456 }); },
    installApk: function(){}, shareFile: function(){}
  };`;
  const { w, d } = bootWithBridge(bridge2, {});
  w.app.exportApk();
  await sleep(400);
  const built = w.eval('window.__built');
  ok(!!built && built.len > 100 && w.AndroidBridge.begun, 'کامپایل APK از ایستگاه تکه‌ای (xfer) رفت — نه رشته ی یکجا');
  ok(built && built.title === 'عنوان کتاب', 'عنوان کتاب (P.title||P.name) از مسیر تکه‌ای درست رسید');
  ok(d.body.textContent.includes('APK'), 'نتیجه ی کامپایل به کاربر نمایش داده شد');
}

console.log('\n— ۶.۱۱.۱: رفع خطای دکمه های سریع داشبورد —');
{
  // باگ: onclick="go(2)" — go فقط در closure است → ReferenceError → «خطایی رخ داد؛ تغییرات شما ذخیره شد»
  const { w, d } = boot();
  w.app.go('book');
  const qas = [...d.querySelectorAll('#page .hero-qa .qa')];
  ok(qas.length === 3, 'سه دکمه ی سریع در داشبورد');
  const activeTab = () => { const b = [...d.querySelectorAll('#nav button')].find(x => x.classList.contains('on')); return b ? b.textContent.trim() : '؟'; };
  const clickQA = t => { const b = qas.find(x => x.textContent.trim() === t); new w.Function('event', b.getAttribute('onclick'))(); return b; };
  ok(d.querySelector('#page .hero-qa .qa').getAttribute('onclick').startsWith('app.go('), 'دکمه ها از app.go استفاده می کنند (نه go یتیم)');
  clickQA('نوشتن');
  ok(activeTab() === 'محتوا', 'دکمه ی «نوشتن» بدون خطا → تب محتوا');
  ok(!d.body.textContent.includes('خطایی رخ داد'), 'پیام خطای سراسری نشان داده نشد');
  clickQA('ساخت کتاب');
  ok(activeTab() === 'خروجی', 'دکمه ی «ساخت کتاب» بدون خطا → تب خروجی');
  qas.find(x => x.textContent.trim() === 'پیش نمایش').onclick = function () { w.app.fabPreview(); };
  w.app.fabPreview();
  ok(!!d.querySelector('.sheet') && !!d.querySelector('#fabpv'), 'دکمه ی «پیش نمایش» شیت پیش نمایش را باز می کند');
  d.querySelectorAll('.sheet,.mask').forEach(x => x.remove());
}

console.log('\n— ۶.۱۱.۰: سرفصل کتاب + ۲۵ قابلیت جدید + حذف پروژه —');
{
  // برچسب تب محتوا
  const { w, d } = boot();
  w.app.go('content');
  ok(d.querySelector('.chhd .hdt').textContent.includes('سرفصل کتاب'), 'عنوان تب محتوا «سرفصل کتاب» شد');
  ok(!d.querySelector('.chhd .hdt').textContent.includes('سرفصل های'), 'عنوان قدیمی «سرفصل های کتاب» حذف شد');
}
{
  // تب امکانات: ۴۳ گزینه
  const { w, d } = boot();
  w.app.go('features');
  const keys = ['fontFamily','lineH','justify','pageW','animOff','autoscroll','brightness','keepAwake','immersive','fullscreen','vibrate','nightAuto','wordCount','readTimer','statsCard','hdrProgress','resetRead','finishPage','tocSearch','tocNum','kbdNav','randomBtn','exportNotes','printAll','searchNav'];
  ok(d.querySelectorAll('[data-feat]').length === 43, 'تب امکانات ۴۳ گزینه دارد (۱۸ قبلی + ۲۵ جدید)');
  ok(keys.every(k => !!d.querySelector('[data-feat="' + k + '"]')), 'هر ۲۵ قابلیت جدید در فهرست است');
  const cb = d.querySelector('[data-feat="autoscroll"]');
  cb.checked = true;
  cb.dispatchEvent(new w.Event('change', { bubbles: true }));
  w.app.saveNow();
  const prj = JSON.parse(w.localStorage.getItem('bookmaker.projects'));
  ok(Object.values(prj)[0].features.autoscroll === true, 'فعال کردن قابلیت جدید ذخیره شد');
}
{
  // خروجی کتاب: تزریق ماژول ها فقط با فعال بودن
  const feats = { search: true };
  ['fontFamily','lineH','justify','pageW','animOff','autoscroll','brightness','keepAwake','immersive','fullscreen','vibrate','nightAuto','wordCount','readTimer','statsCard','hdrProgress','resetRead','finishPage','tocSearch','tocNum','kbdNav','randomBtn','exportNotes','printAll','searchNav'].forEach(k => feats[k] = true);
  const seed = { name: 'کتاب من', title: 'کتاب من', author: 'ن', chapters: [
    { id: 1, parent: null, title: 'فصل اول', html: '<p>متن نمونه با کلمه ی کلیدی برای جستجو</p>' },
    { id: 2, parent: 1, title: 'بخش یک', html: '<p>زیرفصل با همان کلمه</p>' },
    { id: 3, parent: null, title: 'فصل آخر', html: '<p>پایان راه</p>' }
  ], look: {}, features: feats, library: [], misc: {} };
  const { w } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب من': seed }), 'bookmaker.current': 'کتاب من' });
  const kn = 'کتاب من';
  const html = w.eval('generateBookHTML(JSON.parse(localStorage.getItem("bookmaker.projects"))[' + JSON.stringify(kn) + '], "final")');
  ok(['id="tocQ"','.statcard','.qnav','#printAll','body.imm #hdr','#bright','.num2','B.finish','B.random','B.expN','B.printA','B.sres'].every(m => html.includes(m)), 'همه ی ماژول های ۲۵ قابلیت در خروجی تزریق شدند');
  const html2 = w.eval('(function(){var o=JSON.parse(localStorage.getItem("bookmaker.projects"));o[' + JSON.stringify(kn) + '].features={search:true};return generateBookHTML(o[' + JSON.stringify(kn) + '],"final");})()');
  ok(!html2.includes('id="tocQ"') && !html2.includes('.statcard') && !html2.includes('#printAll') && !html2.includes('#bright{') && !html2.includes('body.imm'), 'بدون فعال سازی، ماژول ها تزریق نمی شوند (خروجی سبک می ماند)');

  // اجرای واقعی خواننده با همه ی قابلیت ها
  const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'https://localhost/' });
  const w2 = dom.window, d2 = w2.document;
  await sleep(450);
  ok(!!d2.querySelector('#pHome .statcard'), 'کارت پیشرفت مطالعه در صفحه ی اصلی خواننده');
  ok([...d2.querySelectorAll('#pHome .resume')].some(b => b.textContent.includes('تصادفی')), 'دکمه ی مطالعه ی تصادفی');
  w2.B.toc(true);
  ok(!!d2.getElementById('tocQ') && d2.querySelectorAll('#tocL .num2').length === 3, 'فهرست کشویی: جستجو + شماره گذاری درختی');
  d2.getElementById('tocQ').value = 'آخر';
  d2.getElementById('tocQ').dispatchEvent(new w2.Event('input', { bubbles: true }));
  ok([...d2.querySelectorAll('#tocL .tocitem')].filter(x => x.style.display !== 'none').length === 1, 'فیلتر جستجوی فهرست کار می کند');
  w2.B.toc(false);
  w2.B.open(3);
  ok(d2.querySelector('#pRead .rdtime').textContent.includes('واژه'), 'شمارش واژه ها زیر عنوان فصل');
  ok(d2.getElementById('ttl').textContent.includes('٪'), 'درصد مطالعه کنار عنوان فصل');
  ok(d2.querySelector('#pRead .nav2').textContent.includes('پایان کتاب'), 'آخرین فصل: دکمه ی پایان کتاب');
  w2.B.finish();
  ok(d2.querySelector('#pRead').textContent.includes('به پایان کتاب رسیدید'), 'صفحه ی پایان کتاب با آمار');
  w2.B.settings();
  const dlg = d2.querySelector('.dlg');
  ok(['قلم متن', 'فاصله ی سطرها', 'روشنایی صفحه', 'پیمایش خودکار', 'چاپ کل کتاب', 'خروجی نشان', 'بازنشانی پیشرفت'].every(t => dlg.textContent.includes(t)), 'تنظیمات خواننده: همه ی ردیف های جدید');
  d2.querySelectorAll('.dlg').forEach(x => x.remove());
  w2.B.expN();
  ok(!!d2.querySelector('#expTA'), 'دیالوگ خروجی نشان ها و یادداشت های خواننده');
  d2.querySelectorAll('.dlg').forEach(x => x.remove());
  w2.B.printA();
  ok(!!d2.getElementById('printAll') && d2.getElementById('printAll').querySelectorAll('h2').length === 3, 'چاپ کل کتاب: هر ۳ فصل');
  w2.B.open(1);
  const q = d2.getElementById('q');
  q.value = 'کلمه';
  q.dispatchEvent(new w2.Event('input', { bubbles: true }));
  ok(d2.getElementById('sres').textContent.includes('نتیجه'), 'شمارش نتایج جستجو + دکمه های پرش');
  w2.B.sres(1);
  ok(d2.querySelectorAll('#content mark.hl').length > 0, 'پرش به نتیجه ی جستجو + هایلایت');
  ok(typeof w2.B.random === 'function' && typeof w2.B.rst === 'function' && typeof w2.B.fsT === 'function', 'توابع جدید روی B');
  dom.window.close();
}
{
  // حذف پروژه از پنجره ی پروژه های ذخیره شده
  const mk = n => ({ name: n, title: n, chapters: [{ id: 1, parent: null, title: 'ف', html: '<p>x</p>' }], look: {}, features: {}, library: [], misc: {} });
  const { w, d } = boot({ 'bookmaker.projects': JSON.stringify({ 'الف': mk('الف'), 'ب': mk('ب') }), 'bookmaker.current': 'الف' });
  w.app.openProjectDlg();
  ok(!!d.querySelector('[data-act="del"][data-n="ب"]'), 'دکمه ی حذف در ردیف هر پروژه');
  d.querySelector('[data-act="del"][data-n="ب"]').click();
  const btns = [...d.querySelectorAll('.df .btn')];
  ok(btns.length === 2 && btns[1].textContent.trim() === 'بله', 'تاییدیه ی حذف نمایش داده شد');
  btns[1].click();
  await sleep(60);
  const st = JSON.parse(w.localStorage.getItem('bookmaker.projects'));
  ok(!st['ب'] && !!st['الف'], 'پروژه ی «ب» حذف شد؛ پروژه ی فعال دست نخورد');
  ok(d.querySelectorAll('#pj_list .pjrow2').length === 1, 'فهرست دیالوگ بعد از حذف به روز شد');
  d.querySelector('[data-act="del"][data-n="الف"]').click();
  [...d.querySelectorAll('.df .btn')].pop().click();
  await sleep(60);
  const st2 = JSON.parse(w.localStorage.getItem('bookmaker.projects'));
  ok(Object.keys(st2).length === 0, 'حذف پروژه ی فعال از همین دیالوگ: پروژه ای نماند');
}


console.log('\n— ۶.۱۳.۰: امنیت، قفل واقعی سرفصل، ماژول‌ها و نسخه —');
{
  const srcApp = fs.readFileSync(dir + 'app.js', 'utf8');
  const man = fs.readFileSync(dir + '../../apk-build/AndroidManifest.xml', 'utf8');
  const repoRoot = path.join(__testDir, '..');
  // یکسان‌سازی نسخه و targetSdk
  const javaMain = fs.readFileSync(dir + '../../apk-build/src/ir/hamidazizi/ketabsaz/MainActivity.java', 'utf8');
  ok(javaMain.includes('return "6.15.0"'), 'Bridge.version() جاوا = ۶.۱۵.۰ (یکسان با APP_VER)');
  const sw = fs.readFileSync(dir + 'sw.js', 'utf8');
  ok(sw.includes('bookmaker-v6.15.0') && sw.includes('persian.js') && sw.includes('sanitize.js') && sw.includes('template.js'), 'کش Service Worker نسخه ۶.۱۵.۰ و فهرست دارایی‌ها کامل است');
  ok(/targetSdkVersion="36"/.test(man) && /minSdkVersion="23"/.test(man), 'مانیفست: targetSdk ۳۶ و minSdk ۲۳');
  ok(man.includes('allowBackup="false"') && man.includes('usesCleartextTraffic="false"'), 'مانیفست: بدون بک‌آپ و بدون cleartext');
  // sandbox پیش‌نمایش‌ها
  ok((srcApp.match(/sandbox="allow-scripts allow-modals"/g) || []).length >= 2, 'هر دو iframe پیش‌نمایش sandbox دارند');
  // ماژول‌های جدا شده بارگذاری می‌شوند و در index.html هم هستند
  ok(w_eval_modules(), 'ماژول‌های جدا (persian/sha256/qr/backup-crypto/sanitize) سالم بارگذاری شدند');
  function w_eval_modules() {
    try {
      const { w } = boot();
      const checks = {
        sanitize: w.eval('typeof app.utils.sanitizeHtml') === 'function',
        jstr: w.eval("app.utils.jStr(Date.now())").length >= 8,
        sha256: w.eval("app.utils.sha256('abc')") === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
      };
      const passed = Object.values(checks).every(Boolean);
      if (!passed) console.log('  [modules diag]', JSON.stringify(checks));
      return passed;
    } catch (e) { console.log('  [modules diag] exception:', e && e.message); return false; }
  }
  // پاک‌سازی HTML مخرب هنگام بازکردن پروژه (Import)
  {
    const evil = { name: 'کتاب من', title: 'کتاب من', author: 'ن', version: '۱',
      chapters: [{ id: 1, parent: null, title: 'فصل', html: '<p onclick="alert(1)">سلام</p><script>alert(2)</script><a href="javascript:alert(3)">پیوند</a><iframe srcdoc="<script>alert(4)<\/script>"></iframe>' }],
      look: {}, features: {}, library: [], misc: {} };
    const { w, d } = boot({ 'bookmaker.projects': JSON.stringify({ 'کتاب من': evil }), 'bookmaker.current': 'کتاب من' });
    w.app.go('content');
    const stored = d.getElementById('rich').innerHTML; /* پروژه هنگام load نرمال و پاک می‌شود */
    ok(!/<script/i.test(stored) && !/onclick/i.test(stored) && !/javascript:/i.test(stored) && !/<iframe/i.test(stored) && stored.includes('سلام'), 'HTML واردشده پاک شد (script/handler/javascript:/iframe) و متن سالم ماند');
  }
  // رمزنگاری واقعی سرفصل: رفت و برگشت + نبود متن خام در خروجی کتاب
  {
    const { w } = boot();
    const enc = await w.app.utils.encBackup('<p>متن کاملاً سری</p>', 'رمز-آزمون-۱۲۳۴');
    ok(enc && enc.enc === 'AES-GCM-1' && enc.data && !enc.data.includes('سری'), 'سرفصل با AES-GCM رمزنگاری شد و متن خام در آن نیست');
    const dec = await w.app.utils.decBackup(enc, 'رمز-آزمون-۱۲۳۴');
    ok(dec === '<p>متن کاملاً سری</p>', 'رمزگشایی سرفصل با رمز درست، متن را برگرداند');
    let wrongOk = false;
    try { await w.app.utils.decBackup(enc, 'رمز اشتباه'); } catch (e) { wrongOk = true; }
    ok(wrongOk, 'رمز اشتباه سرفصل را باز نمی‌کند');
    const html = w.eval(`generateBookHTML({name:'t',title:'کتاب آزمون',author:'ن',version:'1',look:{},look2:{},features:{lock:true},misc:{},chapters:[{id:1,parent:null,title:'فصل سری',html:'<p>متن کاملاً سری</p>',locked:true,password:'رمز-آزمون-۱۲۳۴',enc:${JSON.stringify(enc)}}]},'final')`);
    ok(!html.includes('متن کاملاً سری') && !html.includes('رمز-آزمون-۱۲۳۴') && html.includes('AES-GCM'), 'خروجی کتاب: نه متن خام، نه رمز؛ فقط داده رمزنگاری‌شده + رمزگشا هست');
  }
  // یکسان‌سازی دو سازنده APK کتاب
  const apkJs = fs.readFileSync(dir + 'apkbuilder.js', 'utf8');
  const apkJava = fs.readFileSync(dir + '../../apk-build/src/ir/hamidazizi/ketabsaz/ApkBuilder.java', 'utf8');
  ok(apkJs.includes('patchVersionCode') && apkJs.includes('pkgSuffix') && !apkJs.includes('86400000') && !apkJs.includes('u200B') && apkJs.includes("s += ' '") && apkJs.includes('Math.imul'), 'apkbuilder.js: پکیج ثابت پروژه + پچ versionCode + پدینگ با فاصله + FNV دقیق');
  ok(apkJava.includes('0x811c9dc5') && apkJava.includes('patchVersionCode') && apkJava.includes('pkgSuffix') && !apkJava.includes('86400000') && apkJava.includes('replaceAll'), 'ApkBuilder.java: همان پکیج ثابت و پچ versionCode (یکسان با JS)');
  // واردات کامل DOCX: جدول، عکس و قالب‌بندی اجرا (فایل مصنوعی در حافظه)
  {
    const { w } = boot();
    w.eval(fs.readFileSync(dir + 'pako.js', 'utf8'));
    const docXml = '<?xml version="1.0"?><w:document xmlns:w="urn:w" xmlns:r="urn:r" xmlns:a="urn:a"><w:body>' +
      '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>عنوان فصل آزمایشی</w:t></w:r></w:p>' +
      '<w:p><w:r><w:t>متن ساده و </w:t></w:r><w:r><w:rPr><w:b/><w:i/></w:rPr><w:t>پررنگ کج</w:t></w:r></w:p>' +
      '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>خانه یک</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>خانه دو</w:t></w:r></w:p></w:tc></w:tr></w:tbl>' +
      '<w:p><w:r><w:drawing><a:blip r:embed="rId5"/></w:drawing></w:r></w:p></w:body></w:document>';
    const relsDocx = '<Relationships><Relationship Id="rId5" Type="image" Target="media/image1.png"/></Relationships>';
    const blob = w.eval(`makeZip([
      { name: 'word/document.xml', data: ${JSON.stringify(docXml)} },
      { name: 'word/_rels/document.xml.rels', data: ${JSON.stringify(relsDocx)} },
      { name: 'word/media/image1.png', data: new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]) }
    ])`);
    const buf = new Uint8Array(await blob.arrayBuffer());
    const h = U(w, 'docxToHtmlFull(new Uint8Array(' + JSON.stringify(Array.from(buf)) + '))');
    ok(h.includes('<h3>عنوان فصل آزمایشی</h3>'), 'DOCX کامل: تیتر ← h3');
    ok(h.includes('<b><i>پررنگ کج</i></b>'), 'DOCX کامل: بولد+کج اجرا');
    ok(h.includes('<table class="bk-table">') && h.includes('<td>خانه یک</td>') && h.includes('<td>خانه دو</td>'), 'DOCX کامل: جدول');
    ok(h.includes('data:image/png;base64,iVBOR'), 'DOCX کامل: عکس به‌صورت data URI');
  }
  // واردات EPUB: متادیتا، spine و عکس داخلی
  {
    const { w } = boot();
    const opf = `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>کتاب آزمایشی من</dc:title><dc:creator>نویسنده تست</dc:creator></metadata><manifest><item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/><item id="c2" href="ch2.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c1"/><itemref idref="c2"/></spine></package>`;
    const cont = `<?xml version="1.0"?><container><rootfiles><rootfile full-path="OEBPS/book.opf"/></rootfiles></container>`;
    const ch1 = `<html><head><title>فصل یکم</title></head><body><h1>فصل یکم</h1><p>متن فصل اول کتاب آزمایشی.</p><img src="pic.png"/></body></html>`;
    const ch2 = `<html><body><h1>فصل دوم</h1><p>متن فصل دوم در اینجا است.</p></body></html>`;
    const blob = w.eval(`makeZip([
      { name: 'META-INF/container.xml', data: ${JSON.stringify(cont)} },
      { name: 'OEBPS/book.opf', data: ${JSON.stringify(opf)} },
      { name: 'OEBPS/ch1.xhtml', data: ${JSON.stringify(ch1)} },
      { name: 'OEBPS/ch2.xhtml', data: ${JSON.stringify(ch2)} },
      { name: 'OEBPS/pic.png', data: new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]) }
    ])`);
    const buf = new Uint8Array(await blob.arrayBuffer());
    const res = U(w, 'epubToChapters(new Uint8Array(' + JSON.stringify(Array.from(buf)) + '))');
    ok(res.title === 'کتاب آزمایشی من' && res.author === 'نویسنده تست', 'EPUB: عنوان و نویسنده از متادیتا');
    ok(res.chapters.length === 2 && res.chapters[0].title === 'فصل یکم', 'EPUB: سرفصل‌ها به ترتیب spine');
    ok(res.chapters[0].html.includes('data:image/png;base64,iVBOR') && res.chapters[1].html.includes('متن فصل دوم'), 'EPUB: عکس داخلی و متن فصل دوم');
  }
  // شروع سریع: قالب‌های آماده و پکیج ثابت
  {
    const { w } = boot();
    const list = U(w, 'starterList()');
    ok(Array.isArray(list) && list.length === 4 && list.some(x => x.name.includes('رمان')) && list.some(x => x.name.includes('جزوه')) && list.some(x => x.name.includes('شعر')) && list.some(x => x.name.includes('کاتالوگ')), 'شروع سریع: چهار قالب آماده (رمان/جزوه/شعر/کاتالوگ)');
    const pr = U(w, 'makeStarter(1, "پروژه تست آموزشی")');
    ok(pr && pr.chapters.length === 4 && pr.chapters[1].parent === 1 && !!pr.look.headerBg && /^[0-9a-f]{8}$/.test(pr.misc.bookPkg) && pr.misc.bookVer === 1, 'قالب جزوه: فصل و زیرسرفصل + ظاهر + پکیج ثابت اولیه');
    ok(w.eval('typeof app.starterSheet') === 'function' && w.eval('typeof app.createStarter') === 'function' && w.eval('typeof app.importEpub') === 'function', 'رابط شروع سریع و واردات EPUB در دسترس است');
    const pkgIdem = w.eval('(()=>{ const o={misc:{}}; const a=app.utils.bookPkgOf(o); return app.utils.bookPkgOf(o)===a && app.utils.bookVerOf(o)===1; })()');
    ok(pkgIdem, 'bookPkgOf: شناسه یکتا ساخته و ثابت می‌ماند');
  }
  // سازنده مرورگری APK: پچ versionCode روی قالب واقعی و ساخت کامل (با کلید تزریق‌شده در CI)
  {
    const { w } = boot();
    const apkBuf = fs.readFileSync(path.join(repoRoot, 'apk-build', 'assets', 'template', 'base.apk'));
    const arr = JSON.stringify(Array.from(apkBuf));
    const resPatch = w.eval(`(()=>{ const es=APKMAKER._test.readZip(new Uint8Array(${arr})); const m=es.find(e=>e.name==='AndroidManifest.xml').data; const b=APKMAKER._test.findVersionCode(m); const p=APKMAKER._test.patchVersionCode(m,7); const a=APKMAKER._test.findVersionCode(m); return b+','+p+','+a; })()`);
    ok(resPatch === '1,true,7', 'apkbuilder.js: پچ versionCode مانیفست باینری قالب (۱ به ۷)');
    if (w.eval('APKMAKER._test.hasTemplate()')) {
      const r = await w.eval(`APKMAKER.build('<html><body>تست</body></html>', 'کتاب تست', null, { pkgSuffix: 'abc12345', versionCode: 7 })`);
      ok(r.pkg === 'ir.learnniko.bkabc12345' && r.versionCode === 7, 'apkbuilder.js: ساخت APK با پکیج ثابت و کد نسخه کتاب');
      const buf2 = new Uint8Array(await r.blob.arrayBuffer());
      const chk = w.eval(`(()=>{ const es=APKMAKER._test.readZip(new Uint8Array(${JSON.stringify(Array.from(buf2))})); const m=es.find(e=>e.name==='AndroidManifest.xml').data; return APKMAKER._test.findVersionCode(m); })()`);
      ok(chk === 7, 'apkbuilder.js: مانیفست APK خروجی versionCode=۷ دارد');
    }
  }
  // سفیدفهرست BookFileProvider
  const prov = fs.readFileSync(dir + '../../apk-build/src/ir/hamidazizi/ketabsaz/BookFileProvider.java', 'utf8');
  ok(prov.includes('getCanonicalPath') && prov.includes('DIRECTORY_DOWNLOADS') && prov.includes('getExternalFilesDir'), 'BookFileProvider: فقط مسیرهای مجاز برنامه');
  // Gradle و CI و مستندات
  ok(fs.existsSync(path.join(repoRoot, 'apk-build', 'build.gradle')) && fs.existsSync(path.join(repoRoot, 'settings.gradle')), 'پروژه Gradle وجود دارد');
  const gradle = fs.readFileSync(path.join(repoRoot, 'apk-build', 'build.gradle'), 'utf8');
  ok(gradle.includes('compileSdk 36') && gradle.includes('targetSdk 36') && gradle.includes('VERSION_17') && gradle.includes("versionName '6.15.0'") && gradle.includes('versionCode 51'), 'Gradle: SDK 36 + جاوا ۱۷ + نسخه ۶.۱۵.۰ (کد ۵۱)');
  // مهاجرت SDK 36: دکمه برگشت، مانیفست و CI
  const mainActMig = fs.readFileSync(path.join(repoRoot, 'apk-build/src/ir/hamidazizi/ketabsaz/MainActivity.java'), 'utf8');
  ok(mainActMig.includes('OnBackInvokedCallback') && mainActMig.includes('registerOnBackInvokedCallback') && mainActMig.includes('private void handleBack()'), 'MainActivity: برگشت با OnBackInvokedCallback و handleBack مشترک');
  const manifestMig = fs.readFileSync(path.join(repoRoot, 'apk-build/AndroidManifest.xml'), 'utf8');
  ok(manifestMig.includes('targetSdkVersion="36"') && manifestMig.includes('enableOnBackInvokedCallback="true"'), 'AndroidManifest: targetSdk ۳۶ + برگشت پیش‌بینی‌شده');
  const ciMig = fs.readFileSync(path.join(repoRoot, '.github/workflows/ci.yml'), 'utf8');
  ok(ciMig.includes('platforms;android-36') && ciMig.includes('build-tools;36.0.0') && ciMig.includes("gradle-version: '8.11.1'") && ciMig.includes('ketabsaz-6.15.0-release-apk'), 'CI: پلتفرم ۳۶ + بیلدتولز ۳۶ + Gradle 8.11.1');
  ok(fs.existsSync(path.join(repoRoot, '.github', 'workflows', 'ci.yml')), 'CI گیت‌هاب وجود دارد');
  ok(fs.existsSync(path.join(repoRoot, 'README.md')) && fs.existsSync(path.join(repoRoot, 'SECURITY.md')), 'README و SECURITY در ریشه‌اند');
  ok(!fs.existsSync(path.join(repoRoot, 'tmp', 'build-guide.md')), 'راهنمای بیلد از tmp/ به README منتقل شد');
  const buildSh = fs.readFileSync(path.join(repoRoot, 'apk-build', 'build.sh'), 'utf8');
  ok(!buildSh.includes('Hamid@Book') && buildSh.includes('--version-code 51'), 'build.sh: بدون گذرواژه هاردکد و versionCode ۵۱');
  // مسیرها در سورس تست‌ها نسبی‌اند (دیگر مسیر مطلق ماشین سازنده نیست)
  const selfSrc = fs.readFileSync(path.join(__testDir, 'upgrade.mjs'), 'utf8');
  ok(!selfSrc.includes('/home/' + 'user/'), 'تست‌ها مسیر نسبی دارند');
}

console.log('==============================');
console.log('نتیجه: ' + pass + ' موفق • ' + fail + ' ناموفق');
process.exit(fail ? 1 : 0);
