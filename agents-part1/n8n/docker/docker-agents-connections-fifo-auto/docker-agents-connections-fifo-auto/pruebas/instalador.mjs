import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,copyFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,delimiter} from 'node:path';
import assert from 'node:assert/strict';
const dir=mkdtempSync(join(tmpdir(),'setup-'));
const file=f=>join(dir,f);
const src=f=>new URL('../'+f,import.meta.url);
const read=f=>readFileSync(file(f),'utf8');
try{
 for(const f of ['actualizar.mjs','anterior.mjs','bridge.mjs','opciones.mjs'])copyFileSync(src(f),file(f));
 writeFileSync(file('reparar.mjs'),"export function repair(){console.log('revision')}");
 const ids=['111111111111','222222222222','333333333333','444444444444'];
 for(const id of ids)copyFileSync(file('anterior.mjs'),file(id));
 writeFileSync(file('docker'),`#!/usr/bin/env node
const fs=require('node:fs');
const [op,...a]=process.argv.slice(2);
const running=id=>id[0]!=='3';
const id=a.at(-1);
switch(op){
 case 'info':break;
 case 'ps':console.log('111111111111 codex\\n222222222222 claude\\n333333333333 gemini\\n444444444444 copilot');break;
 case 'inspect':console.log(a[1].includes('Mounts')?'[]':a[1].includes('Status')?(running(id)?'running':'exited'):String(running(id)));break;
 case 'top':console.log('PID COMMAND\\n1 docker-init\\n2 node');break;
 case 'cp':
  if(process.env.FAIL && a[0]==='bridge.mjs'&&a[1].startsWith('222'))process.exit(3);
  fs.copyFileSync(...a.map(s=>s.split(':')[0]));break;
 case 'restart':if(!running(id))process.exit(4);fs.appendFileSync('log',id+'\\n');break;
 case 'exec':console.log(fs.readFileSync(a[0],'utf8').includes('fifo:1')?'fifo':'base');break;
 default:process.exit(5)
}`,{mode:0o755});
 const run=(fail='',...args)=>{
 const r=spawnSync(process.execPath,['actualizar.mjs',...args],{cwd:dir,encoding:'utf8',env:{...process.env,FAIL:fail,PATH:dir+delimiter+process.env.PATH}});
 assert.equal(r.status,fail?1:0,r.stderr);};
 run('yes');
 for(const id of ids)assert.equal(read(id),read('anterior.mjs'));
 writeFileSync(file('log'),'');
 run();run();
 for(const id of ids)assert.equal(read(id),read('bridge.mjs'));
 assert.deepEqual(read('log').trim().split('\n'),ids.filter(s=>s[0]!=='3'));
 run('','--restaurar');
 for(const id of ids)assert.equal(read(id),read('anterior.mjs'));
 writeFileSync(file(ids[3]),'modificado');run('unknown');
 assert.equal(read(ids[3]),'modificado');
 console.log('OK Docker simulado: rollback, actualizacion, detenido, idempotencia, restauracion, codigo desconocido.');
}finally{rmSync(dir,{recursive:true,force:true})}
