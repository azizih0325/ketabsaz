import fs from 'fs'; import path from 'path'; import {fileURLToPath} from 'url'; import {JSDOM} from 'jsdom';
const dir=path.join(path.dirname(fileURLToPath(import.meta.url)),'..','android-app','www')+path.sep;
const dom=new JSDOM(fs.readFileSync(dir+'index.html','utf8'),{runScripts:'outside-only',url:'https://localhost/'});
const w=dom.window; Object.defineProperty(w,'crypto',{value:globalThis.crypto,configurable:true});
w.TextEncoder=TextEncoder; w.TextDecoder=TextDecoder; w.Blob=Blob;
w.prompt=()=>{throw new Error('native prompt')}; w.confirm=()=>{throw new Error('native confirm')}; w.alert=()=>{throw new Error('native alert')};
const errs=[];
for (const f of ['zip.js','template.js','apkbuilder.js','pdfjs.js','pdfworker.js','persian.js','sha256.js','qr.js','backup-crypto.js','sanitize.js','bookgen.js','exporters.js','app.js']) {
  try { w.eval(fs.readFileSync(dir+f,'utf8')); } catch(e){ errs.push(f+': '+e.message); }
}
console.log('خطای بارگذاری:', errs.length?errs:'ندارد');
const d=w.document;
console.log('تب ها:', [...d.querySelectorAll('#nav button')].map(b=>b.textContent.trim()).join(' ← '));
w.app.go('content');
const type=(v)=>{const dl=d.querySelector('.dialog'); dl.querySelector('input').value=v; [...dl.querySelectorAll('.df .btn')][1].click();};
w.app.addChapter(); type('فصل ۱');
w.app.addChapter(true); type('بخش ۱-۱');
w.app.addChapter(true); type('بخش ۱-۱-۱');
w.app.addChapter(true); type('بخش ۱-۱-۱-۱');
let rows=[...d.querySelectorAll('#chlist li')];
console.log('درخت:', rows.map(r=>r.textContent.replace(/\s+/g,' ').trim()));
console.log('تورفتگی:', rows.map(r=>r.style.marginRight).join(' | '));
rows[1].querySelector('.rowadd').onclick({stopPropagation(){}}); type('از دکمه ی ردیف');
console.log('پس از + ردیف:', [...d.querySelectorAll('#chlist li')].map(r=>r.textContent.replace(/\s+/g,' ').trim()));
w.app.go('export'); console.log('کاشی خروجی:', d.querySelectorAll('.tile').length);
