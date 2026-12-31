import fs from 'fs'; import path from 'path'; import {fileURLToPath} from 'url'; import {JSDOM} from 'jsdom';
const __testDir=path.dirname(fileURLToPath(import.meta.url));
const w0=new JSDOM('<body>',{runScripts:'outside-only'}).window;
w0.TextEncoder=TextEncoder; Object.defineProperty(w0,'crypto',{value:globalThis.crypto,configurable:true});
w0.eval(fs.readFileSync(path.join(__testDir,'..','android-app','www','bookgen.js'),'utf8'));
const p={name:'t',title:'کتاب نمونه ی حرفه ای',author:'حمید عزیزی',version:'1.0',desc:'توضیح کتاب',
 chapters:[{id:1,parent:null,title:'فصل اول',html:'<h3>عنوان فرعی</h3><p>متن نمونه با کلمه ی کلیدی برای آزمایش هایلایت.</p><blockquote>نقل قول</blockquote>'},
 {id:2,parent:1,title:'بخش ۱-۱',html:'<p>زیرفصل</p>'},
 {id:3,parent:2,title:'بخش ۱-۱-۱',html:'<p>عمق سه</p>'},
 {id:4,parent:null,title:'فصل دوم',html:'<p>متن دوم با کلمه دیگر</p>'}],
 look:{},features:{search:true,copy:true,bookmark:true,share:true},library:[],misc:{}};
const html=w0.generateBookHTML(p,'final'); fs.writeFileSync(path.join(__testDir,'نمونه-کتاب-خروجی.html'),html);
const dom=new JSDOM(html,{runScripts:'dangerously'}); const w=dom.window,d=w.document;
await new Promise(r=>setTimeout(r,300));
console.log('خانه — کارت ها:', [...d.querySelectorAll('#pHome .card .t')].map(x=>x.textContent.trim()), '| شماره ها:', [...d.querySelectorAll('#pHome .card .num')].map(x=>x.textContent));
console.log('هیرو/بخش های دیگر/کتابخانه:', !!d.querySelector('#pHome .hero'), d.getElementById('pHome').textContent.includes('بخش های دیگر'), html.includes('B.lib('));
w.B.open(1); console.log('زیرفصل ها:', [...d.querySelectorAll('.sub-item b')].map(x=>x.textContent));
w.B.open(2); console.log('عمق سه:', [...d.querySelectorAll('.sub-item b')].map(x=>x.textContent));
w.B.open(1,false,'کلمه'); console.log('هایلایت:', d.querySelectorAll('#content mark.hl').length);
w.B.about(); w.B.back(); console.log('بازگشت →', d.getElementById('ttl').textContent);
console.log('اندازه ی خروجی:', html.length, 'کاراکتر');
