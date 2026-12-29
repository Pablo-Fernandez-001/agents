import {spawnSync} from 'node:child_process';
import {readFileSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {ids} from './opciones.mjs';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const undo=process.argv.includes('--restaurar');
const desired=undo?'anterior.mjs':'bridge.mjs';
const normalize=f=>readFileSync(f,'utf8').replace(/\r\n/g,'\n');
const wanted=normalize(desired);
const known=normalize(undo?'bridge.mjs':'anterior.mjs');
function docker(...args){
 const r=spawnSync('docker',args,{encoding:'utf8',timeout:90000,windowsHide:true});
 if(r.status!==0)throw Error('Docker '+args[0]+': '+(r.error?.message||r.stderr?.trim()||'comprueba Docker Desktop.'));
 return r.stdout.trim();
}
const inspect=(id,fmt)=>docker('inspect','--format',fmt,id);
const place=id=>id+':/opt/bridge.mjs';
const probe="fetch('http://127.0.0.1:8787/health',{signal:AbortSignal.timeout(2000)}).then(r=>r.json()).then(j=>console.log(j.ok?(j.fifo?'fifo':'base'):'error')).catch(()=>process.exit(1))";
async function healthy(id,version){
 for(let i=0;i<15;i++){
  try{if(docker('exec',id,'node','-e',probe)===version)return}catch{}
  await sleep(750);
 }
 throw Error('No se pudo verificar /health de '+id);
}
function idle(id){
 // Refuse an update if a CLI or another task is still running.
 const list=docker('top',id,'-eo','pid,comm').split(/\r?\n/).slice(1);
 if(list.length>2||!list.some(l=>/\bnode\s*$/.test(l)))throw Error('Procesos activos en '+id+'. Espera a que terminen las tareas y vuelve a ejecutar el BAT.');
}
async function install(entry,source,version){
 const {id,running}=entry;
 docker('cp',source,place(id));
 const tmp=mkdtempSync('verificar-');
 try{
  const check=join(tmp,'check.mjs');
  docker('cp',place(id),check);
  if(normalize(check)!==normalize(source))throw Error('La copia no coincide en '+id);
 }finally{rmSync(tmp,{recursive:true,force:true})}
 if(running){
  docker('restart','--time','30',id);
  await healthy(id,version);
 }
}
async function main(){
 if(spawnSync(process.execPath,['--check',desired]).status!==0)throw Error('Paquete incompleto o dañado.');
 docker('info','--format','{{.ServerVersion}}');
 const all=docker('ps','-a','--filter','label=com.docker.compose.project=docker-agents-connections','--format','{{.ID}} {{.Label "com.docker.compose.service"}}');
 const candidates=all.split(/\r?\n/).map(l=>l.split(' ')).filter(([,s])=>ids.includes(s));
 if(!candidates.length){
  if(undo)throw Error('No hay conectores para restaurar.');
  console.log('Sin conectores actuales. Se abre el asistente original de configuracion.');
  await import('./instalar.mjs');return;
 }
 const changes=[],seen=new Set();
 const dir=join('respaldos',new Date().toISOString().replace(/[:.]/g,'-'));
 mkdirSync(dir,{recursive:true});
 for(const [id,s] of candidates){
  if(!/^[a-f0-9]{12,64}$/.test(id)||seen.has(s))throw Error('Contenedores duplicados o inesperados para '+s);
  seen.add(s);
  const state=inspect(id,'{{.State.Status}}');
  if(!['running','exited','created'].includes(state))throw Error(s+' en estado '+state+'. Se cancela.');
  const running=state==='running';
  const mounts=JSON.parse(inspect(id,'{{json .Mounts}}'));
  if(mounts.some(m=>['/','/opt','/opt/bridge.mjs'].includes(m.Destination)))throw Error('Montaje de codigo personalizado en '+s);
  const file=join(dir,s+'-'+id+'.mjs');
  docker('cp',place(id),file);
  const src=normalize(file);
  if(src===wanted){
   if(running)try{await healthy(id,undo?'base':'fifo')}catch(e){if(undo)throw e;console.error(s+' | Salud pendiente, se revisaran los otros servicios.');process.exitCode=2;continue}
   console.log(s+' ya actualizado.');continue;
  }
  if(src!==known)throw Error(s+' tiene otra version o cambios locales. No se sobrescribio.');
  if(running)idle(id);
  changes.push({s,id,running,file});
 }
 for(const s of ids)if(!seen.has(s))console.log(s+': sin contenedor, se conserva la seleccion.');
 if(!changes.length)return true;
 console.log('Respaldo del codigo: '+dir);
 const applied=[];
 try{
  for(const e of changes){
   if(inspect(e.id,'{{.State.Running}}')!==String(e.running))throw Error('Cambio el estado de '+e.s);
   if(e.running)idle(e.id);
   applied.push(e);
   await install(e,desired,undo?'base':'fifo');
   console.log(e.s+' OK '+(e.running?'(salud verificada)':'(conservado detenido)'));
  }
 }catch(err){
  for(const e of applied.reverse()){
   try{await install(e,e.file,undo?'fifo':'base');console.log(e.s+' restaurado.')}
   catch(ex){console.error('Revisa '+e.s+' manualmente. Respaldo '+e.file+'. '+ex.message)}
  }
  throw err;
 }
 console.log(undo?'Version previa restaurada.':'FIFO instalada. n8n y sus credenciales se conservaron.');
 return true;
}
main().then(async existing=>{if(existing&&!undo)(await import("./reparar.mjs")).repair()}).catch(e=>{console.error(e.message);process.exitCode=1});
