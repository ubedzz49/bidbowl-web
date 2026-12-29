import { createRequire } from 'module';
const { chromium } = createRequire('/Users/ubed/Downloads/bidbowl-services/e2e/')('@playwright/test');
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=metal']});
for(const a of process.argv.slice(2)){const [out,w,h,qs]=a.split('|');const p=await b.newPage({viewport:{width:+w,height:+h}});p.on('pageerror',e=>console.log(out,e.message));await p.goto('http://localhost:5204/?'+(qs??''));await p.waitForSelector('[data-ready]',{timeout:20000,state:'attached'});await p.waitForTimeout(150);await p.screenshot({path:out});await p.close();}
await b.close();
