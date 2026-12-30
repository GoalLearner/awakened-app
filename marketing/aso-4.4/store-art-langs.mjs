import { chromium } from '@playwright/test';import http from 'http';import fs from 'fs';import path from 'path';
const R=path.resolve('../..'),T={'.html':'text/html','.png':'image/png','.jpg':'image/jpeg'};
const sv=http.createServer((q,r)=>{const f=path.join(R,q.url.split('?')[0]);fs.readFile(f,(e,d)=>{r.writeHead(e?404:200,{'content-type':T[path.extname(f)]||'text/plain'});r.end(d||'');});}).listen(8196);
const b=await chromium.launch();
await Promise.all((process.env.ONLY?process.env.ONLY.split(','):['en','es','fr','de','ja','ko','pt','it']).map(async l=>{for(const [s,w,h] of [['header',3840,1646],['search',3840,2560]]){const p=await b.newPage({viewport:{width:w,height:h}});await p.goto('http://localhost:8196/marketing/aso-4.4/store-art.html?shape='+s+'&lang='+l);await p.waitForSelector('body[data-ready]',{timeout:30000});await p.waitForTimeout(400);await p.screenshot({path:'out/store-'+s+'-'+l+'.png'});}}));
await b.close();sv.close();
