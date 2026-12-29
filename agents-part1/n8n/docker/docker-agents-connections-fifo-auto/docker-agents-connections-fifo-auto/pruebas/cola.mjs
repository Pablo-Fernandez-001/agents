import {spawn} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,copyFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,delimiter} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {ids} from '../opciones.mjs';
const code=readFileSync(new URL('../bridge.mjs',import.meta.url),'utf8');
const mock=`#!/usr/bin/env node
const fs=require('node:fs');
const raw=fs.readFileSync(0,'utf8');
const prompt=process.env.PROVIDER?JSON.parse(raw).prompt:raw;
const answer=JSON.parse(prompt.split('\\n').at(-1)).messages[0].content;
fs.appendFileSync('trace','start '+answer+'\\n');
setTimeout(()=>{
 fs.appendFileSync('trace','end '+answer+'\\n');
 if(answer==='bad')process.exit(1);
 console.log(JSON.stringify({answer}));
},answer==='hold'?350:35);`;
async function test(id){
 const dir=mkdtempSync(join(tmpdir(),'fifo-'));
 const file=f=>join(dir,f);
 writeFileSync(file('bridge.mjs'),code.replace("8787,'0.0.0.0'","0,'127.0.0.1',function(){console.log(this.address().port)}"));
 copyFileSync(new URL('../catalog.mjs',import.meta.url),file('catalog.mjs'));
 writeFileSync(file('codex'),mock,{mode:0o755});
 writeFileSync(file('vendor.mjs'),mock.replace("const fs=require('node:fs');","import fs from 'node:fs';"));
 const srv=spawn(process.execPath,['bridge.mjs'],{cwd:dir,env:{...process.env,CODEX_HOME:dir,PROVIDER:id==='codex'?'':id,PATH:dir+delimiter+process.env.PATH},stdio:['ignore','pipe','inherit']});
 try{
 const port=(await once(srv.stdout,'data'))[0].toString().trim();
 const base='http://127.0.0.1:'+port;
 const health=async()=>await (await fetch(base+'/health')).json();
 const ask=async(content,signal)=>{const r=await fetch(base+'/v1/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+readFileSync(file('bridge.key'),'utf8'),'Content-Type':'application/json'},body:JSON.stringify({model:'local-chat',messages:[{role:'user',content}]}),signal});return r.ok?(await r.json()).choices[0].message.content:r.status};
 const order=['hold','2','3','4','5','6'];
 const jobs=[];
 for(const item of order){
  jobs.push(ask(item));
  await delay(8);
 }
 assert.deepEqual(await Promise.all(jobs),order);
 assert.deepEqual(readFileSync(file('trace'),'utf8').trim().split('\n'),order.flatMap(x=>['start '+x,'end '+x]));
 assert.deepEqual(await Promise.all([ask('bad'),ask('ok')]),[502,'ok']);
 const first=ask('hold');await delay(40);
 const ac=new AbortController();
 const aborted=ask('cancel',ac.signal).catch(e=>e.name);
 await delay(40);assert.equal((await health()).waiting,1);
 ac.abort();assert.equal(await aborted,'AbortError');
 assert.equal(await first,'hold');assert.equal(await ask('last'),'last');
 assert(!readFileSync(file('trace'),'utf8').includes('cancel'));
 assert.deepEqual(await health(),{ok:true,fifo:1,running:false,waiting:0});
 console.log(id,'OK: seis en orden, fallo, cancelacion y recuperacion');
 }finally{srv.kill();rmSync(dir,{recursive:true,force:true})}
}
await Promise.all(ids.map(test));
