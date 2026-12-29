import {repair} from '../reparar.mjs';
import {ids} from '../opciones.mjs';
import {spawnSync} from 'node:child_process';
import {createHash,randomBytes} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import assert from 'node:assert/strict';
const root=fs.mkdtempSync(os.tmpdir()+'/enlaces-');
const base=root+'/.n8n',ext=base+'/custom/codex-chat-model-local',dir=base+'/.docker-agents-connections';
const keys=Object.fromEntries(ids.map(p=>[p,randomBytes(32).toString('hex')]));
const file=p=>dir+'/'+p+'.key';
const select=(personal=true,active=ids)=>fs.writeFileSync(ext+'/selection.json',JSON.stringify({personal,active}));
let connected=false,requests=0;
const mock=(a,input)=>{
 if(a[0]==='ps')return ['abc|n8n|n8n|local|n8n',...ids.map(p=>p+'|img|'+p+'|docker-agents-connections|'+p)].join('\n');
 if(a[0]==='inspect')return JSON.stringify(a.at(-1)==='abc'&&!connected?{}:{'docker-agents-connections-net':{NetworkID:'same',IPAddress:'127.0.0.1'}});
 if(a[0]==='network'){connected=true;return ''}
 assert.equal(a[0],'exec');
 if(a[2]==='cat')return keys[a[1]];
 if(input)requests++;
 assert(!a.join(' ').includes(keys.codex));
 const r=spawnSync(process.execPath,['-e',"require('dns').promises.lookup=async()=>[{address:'127.0.0.1'}];global.fetch=async url=>({ok:true,json:async()=>({models:[1,2],data:[1]})});"+a.at(-1)],{env:{...process.env,N8N_USER_FOLDER:root},input,encoding:'utf8'});
 assert.equal(r.status,0,r.stderr);
 return r.stdout.trim();
};
try{
 fs.mkdirSync(ext,{recursive:true});
 fs.copyFileSync(new URL('../extension/connection.js',import.meta.url),ext+'/connection.js');
 select();
 for(const p of ids)fs.writeFileSync(base+'/.'+p+'-subnode-v1.json',JSON.stringify({fingerprint:createHash('sha256').update(keys[p]).digest('hex')}));
 repair(mock);assert(connected);assert.equal(requests,4);
 for(const p of ids){assert.equal(fs.readFileSync(file(p),'utf8'),keys[p]);fs.chmodSync(file(p),0o644)}
 repair(mock);
 for(const p of ids)assert.equal(fs.statSync(file(p)).mode&511,384);
 const st=fs.statSync(file('codex'));repair(mock);assert.equal(st.ino,fs.statSync(file('codex')).ino);
 fs.writeFileSync(file('claude'),'different');fs.unlinkSync(file('copilot'));repair(mock);
 assert.equal(process.exitCode,2);process.exitCode=0;
 assert.equal(fs.readFileSync(file('claude'),'utf8'),'different');assert(fs.existsSync(file('copilot')));
 fs.unlinkSync(file('gemini'));select(false);repair(mock);assert(!fs.existsSync(file('gemini')));
 select(true,['codex']);repair(mock);assert(!fs.existsSync(file('gemini')));
 assert.equal(process.exitCode,0);console.log('OK cuatro proveedores, permisos, red, idempotencia, conflicto, compartido y desactivado.');
}finally{fs.rmSync(root,{recursive:true,force:true})}
