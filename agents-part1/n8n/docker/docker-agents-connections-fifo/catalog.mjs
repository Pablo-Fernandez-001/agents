import {spawn,execFile} from 'node:child_process';
import {createInterface} from 'node:readline';

const safeId=s=>typeof s==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:/+-]{0,159}$/.test(s);
export async function discover(){
 if(process.env.PROVIDER)return new Promise((resolve,reject)=>{
   execFile(process.execPath,[new URL('vendor.mjs',import.meta.url).pathname,'models'],{timeout:24000,maxBuffer:1000000},(err,out)=>{
     try{if(err)throw err;resolve(JSON.parse(out.trim().split('\n').at(-1)))}catch{reject(Error('No se pudo leer el catálogo de '+process.env.PROVIDER))}
   });
 });
 const child=spawn('codex',['app-server','--listen','stdio://'],{stdio:['pipe','pipe','ignore']});
 const reader=createInterface({input:child.stdout});
 let id=0,waiting,finished=false;
 function stop(){finished=true;waiting?.reject(Error('Codex app-server no disponible'));waiting=null}
 child.on('error',stop);child.on('close',stop);child.stdin.on('error',stop);
 const timer=setTimeout(()=>{stop();child.kill('SIGKILL')},22000);
 const send=obj=>child.stdin.write(JSON.stringify(obj)+'\n');
 reader.on('line',line=>{
   let msg;try{msg=JSON.parse(line)}catch{return}
   if(!waiting||waiting.id!==msg.id||msg.method)return;
   const active=waiting;waiting=null;
   if(msg.error)active.reject(Error('Codex no aceptó '+active.method));else active.resolve(msg.result);
 });
 const rpc=(method,params)=>new Promise((resolve,reject)=>{
   if(finished)return reject(Error('Codex no responde'));
   waiting={id:++id,method,resolve,reject};send({id,method,params});
 });
 try{
   await rpc('initialize',{clientInfo:{name:'n8n_codex_local',version:'2.0.0'},capabilities:null});
   send({method:'initialized'});
   const config=(await rpc('config/read',{includeLayers:false}).catch(()=>null))?.config;
   const models=new Map();
   let cursor=null;
   for(let page=0;page<50;page++){
     const result=await rpc('model/list',{limit:100,includeHidden:false,...(cursor?{cursor}:{})});
     for(const m of result.data){
       const value=m.model||m.id;
       if(m.hidden||!safeId(value))continue;
       const efforts=[...new Set((m.supportedReasoningEfforts||[]).map(e=>e.reasoningEffort).filter(safeId))];
       models.set(value,{value,name:m.displayName||value,efforts,isDefault:!!m.isDefault,id:m.id});
     }
     if(!result.nextCursor)break;
     if(cursor===result.nextCursor||page===49)throw Error('Catálogo incompleto');
     cursor=result.nextCursor;
   }
   if(!models.size)throw Error('Sin modelos visibles');
   const list=[...models.values()];
   const selected=config?.model?list.find(m=>m.value===config.model||m.id===config.model):list.find(m=>m.isDefault);
   return {models:list,defaultModel:selected?.value||null};
 }finally{
   clearTimeout(timer);reader.close();child.stdin.end();child.kill();
   setTimeout(()=>{if(child.exitCode===null&&!child.signalCode)child.kill('SIGKILL')},1000).unref();
 }
}
let last,expires=0,pending;
export async function catalog(){
 if(last&&Date.now()<expires)return last;
 if(!pending)pending=discover().then(data=>{last=data;expires=Date.now()+60000;return data}).finally(()=>{pending=null});
 return pending;
}
export async function selection(model='default',effort='default'){
 if(model==='default'&&effort==='default')return process.env.PROVIDER?{}:[];
 const info=await catalog();
 const chosen=info.models.find(m=>m.value===(model==='default'?info.defaultModel:model));
 if(!chosen)throw Error('Modelo no disponible. Actualiza Model o selecciona Default.');
 const args=model==='default'?[]:['--model',chosen.value];
 if(effort!=='default'){
   if(!chosen.efforts.includes(effort))throw Error('Reasoning Effort incompatible. Selecciona Default u otro nivel.');
   args.push('-c','model_reasoning_effort='+JSON.stringify(effort));
 }
 return process.env.PROVIDER?{model:chosen.value,...(effort!=='default'?{effort}:{})}:args;
}
