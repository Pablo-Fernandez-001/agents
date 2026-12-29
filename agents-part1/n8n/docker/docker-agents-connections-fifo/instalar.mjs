import {menu} from './opciones.mjs';
import {spawnSync} from 'node:child_process';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {project,prepare,launch} from './migracion.mjs';
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {createInterface} from 'node:readline/promises';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
function docker(args,{input,live=false,optional=false,privateData=false}={}){
 const r=spawnSync('docker',args,{encoding:'utf8',input,stdio:live?'inherit':'pipe',maxBuffer:20*1024*1024});
 if(r.status!==0){
   if(optional)return '';
   if(!privateData && r.stderr)console.error(r.stderr.slice(-900));
   throw Error(r.error?.code==='ENOENT'?'Instala Docker Desktop.':'Fallo Docker en '+args.slice(0,2).join(' ')+'. Revisa Docker Desktop y los permisos.');
 }
 return r.stdout?.trim()||'';
}
const compose=(args,opts)=>docker(['compose','-p',project,'-f','compose.yaml','-f','compose.override.yaml',...args],opts);
const run=(n,args,opts)=>docker(['exec','-i',n,...args],opts);
const node=(n,code,input='',opts={})=>run(n,['node','-e',code],{input,...opts});
const providers=[
 ['codex','Codex','Codex',['codex','login','--device-auth']],
 ['claude','ClaudeCode','Claude Code',['claude','auth','login']],
 ['gemini','Gemini','Gemini',['agy','login','--no-browser']],
 ['copilot','GitHubCopilot','GitHub Copilot',['copilot','login','--device-code']]
];
const getInfo=id=>JSON.parse(docker(['inspect','--format','{{json .Config}}',id]));
const rows=s=>s.split(/\r?\n/).filter(Boolean);
function detect(){
 const ids=rows(docker(['ps','--format','{{.ID}} {{.Names}} {{.Image}}']));
 const mains=[],workers=[];
 for(const line of ids){
   const [id,name,image]=line.split(' ');
   const info=getInfo(id);
   const labels=info.Labels||{},service=labels['com.docker.compose.service']||'';
   const args=[...info.Entrypoint||[],...info.Cmd||[]].join(' ');
   if(!/n8n/i.test([image,name,service,args].join(' '))&&!info.Env?.some(e=>e.startsWith('N8N_')))continue;
   if(/\b(webhook|runner|runners|task-runner)\b/i.test(args)||/n8nio\/runners/.test(image))continue;
   const version=run(id,['n8n','--version'],{optional:true}).match(/(?:^|\s)(\d+\.\d+\.\d+)(?:[-+][^\s]+)?\s*$/)?.[1];
   if(!version)continue;
   const rec={id,name,version,project:labels['com.docker.compose.project'],queue:info.Env?.includes('EXECUTIONS_MODE=queue')};
   if(/\bworker\b/i.test(args))workers.push(rec);else mains.push(rec);
 }
 return {mains,workers};
}
const stamp='codex-subnode-v1';
const marker="const fs=require('node:fs'),p=require('node:path').join(process.env.N8N_USER_FOLDER||require('node:os').homedir(),'.n8n','."+stamp+".json');";
function checkSaved(){
 const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
 const {id,type}=JSON.parse(fs.readFileSync(0,'utf8'));
 if(!/^[a-zA-Z0-9_-]+$/.test(id)){console.log('UNKNOWN');return}
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'check-n8n-'));
 try{
   const out=path.join(dir,'item.json');
   const r=require('node:child_process').spawnSync('n8n',['export:credentials','--id='+id,'--output='+out],{encoding:'utf8',timeout:90000});
   if(r.status!==0){console.log(/no credentials found|no matching credentials/i.test(r.stdout+' '+r.stderr)?'MISSING':'UNKNOWN');return}
   const items=JSON.parse(fs.readFileSync(out,'utf8'));
   console.log(Array.isArray(items)&&!items.length?'MISSING':items.some(x=>x.id===id&&x.type===type)?'OK':'UNKNOWN');
 }catch{console.log('UNKNOWN')}finally{fs.rmSync(dir,{recursive:true,force:true})}
}
function installInContainer(){
 const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
 const {spawnSync}=require('node:child_process');
 const data=JSON.parse(fs.readFileSync(0,'utf8'));
 if(!['codex','claude','gemini','copilot'].includes(data.provider))throw Error('Proveedor invalido');
 const p=path.join(process.env.N8N_USER_FOLDER||os.homedir(),'.n8n','.'+data.provider+'-subnode-v1.json');
 fs.accessSync(path.dirname(p),fs.constants.W_OK);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'n8n-codex-'));
 const save=()=>{fs.writeFileSync(p+'.tmp',JSON.stringify(data.state),{mode:0o600});fs.renameSync(p+'.tmp',p)};
 function load(type,items){
   const f=path.join(dir,type+'.json');
   fs.writeFileSync(f,JSON.stringify(items),{mode:0o600});
   const r=spawnSync('n8n',['import:'+type,'--input='+f],{encoding:'utf8',timeout:120000});
   fs.unlinkSync(f);
   if(r.status!==0){
     const log=(r.stderr+' '+r.stdout).replaceAll(data.credential.data.apiKey,'[oculto]');
     console.error('Error importando '+type+': '+log.slice(-600));process.exitCode=1;return false;
   }
   return true;
 }
 try{
   if(!data.state.credential){
     if(!load('credentials',[data.credential]))return;
     data.state.credential=data.credential.id;save();
   }
   if(!data.state.flows){
     if(!load('workflow',data.flows))return;
     data.state.flows=data.flows.map(w=>w.id);save();
   }
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
function setBinding(){
 const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
 const {provider,key}=JSON.parse(fs.readFileSync(0,'utf8'));
 if(!['codex','claude','gemini','copilot'].includes(provider))throw Error('Proveedor invalido');
 const dir=path.join(process.env.N8N_USER_FOLDER||os.homedir(),'.n8n','.docker-agents-connections');
 fs.mkdirSync(dir,{recursive:true,mode:0o700});
 if(!fs.lstatSync(dir).isDirectory())throw Error('Directorio privado invalido');
 fs.chmodSync(dir,0o700);
 const f=path.join(dir,provider+'.key');
 if(key===null){fs.rmSync(f,{force:true});return}
 if(!/^[a-f0-9]{64}$/.test(key))throw Error('Clave invalida');
 const tmp=f+'.'+require('node:crypto').randomUUID();
 try{
   fs.writeFileSync(tmp,key,{mode:0o600,flag:'wx'});
   if((fs.statSync(tmp).mode&0o077)!==0)throw Error('Se requiere un volumen con permisos privados');
   fs.renameSync(tmp,f);
 }finally{fs.rmSync(tmp,{force:true})}
}
function registerNode(){
 const fs=require('node:fs'),path=require('node:path');
 const home=process.env.N8N_USER_FOLDER||require('node:os').homedir();
 const base=path.join(home,'.n8n'),custom=path.join(base,'custom'),target=path.join(custom,'codex-chat-model-local');
 const files=JSON.parse(fs.readFileSync(0,'utf8'));
 const staged=fs.mkdtempSync(path.join(base,'codex-stage-'));
 (async()=>{
  try{
   for(const [name,source] of Object.entries(files))fs.writeFileSync(path.join(staged,name),source);
   const selection=JSON.parse(files['selection.json']);
   for(const [cl,id] of [['Codex','codex'],['ClaudeCode','claude'],['Gemini','gemini'],['GitHubCopilot','copilot']]){
    const Node=require(path.join(staged,cl+'ChatModel.node.js'))[cl+'ChatModel'];
    const sub=new Node();
    if(!selection.active.includes(id)){if(!sub.description.hidden)throw Error('Nodo activo inesperado');continue}
    if(selection.personal&&sub.description.credentials.length)throw Error('Conexion automatica no instalada');
    if(!selection.personal&&sub.description.credentials[0]?.name!==id+'LocalApi')throw Error('Credencial incompatible');
   }
   fs.mkdirSync(custom,{recursive:true});
   if(fs.existsSync(target)){
     if(!fs.existsSync(path.join(target,'.installed-by-codex-local')))throw Error('Carpeta de destino ya ocupada.');
     if(Object.entries(files).every(([name,src])=>fs.existsSync(path.join(target,name))&&fs.readFileSync(path.join(target,name),'utf8')===src)){console.log('SAME');return}
   }
   fs.writeFileSync(path.join(staged,'.installed-by-codex-local'),'1');
   const backup=path.join(base,'codex-backup-'+Date.now());
   if(fs.existsSync(target))fs.renameSync(target,backup);
   try{fs.renameSync(staged,target)}catch(e){if(fs.existsSync(backup))fs.renameSync(backup,target);throw e}
   console.log('NEW');
  }finally{fs.rmSync(staged,{recursive:true,force:true})}
 })().catch(e=>{console.error(e.message);process.exitCode=1});
}
function checkCatalog(){
 const cfg=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
 const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
 for(const base of [process.env.N8N_USER_FOLDER,os.homedir()].filter(Boolean)){
   try{
     const dir=path.join(base,'.cache/n8n/public/types');
     const read=name=>JSON.parse(fs.readFileSync(path.join(dir,name+'.json'),'utf8'));
     const nodes=read('nodes'),creds=read('credentials');
     const ok=[['Codex','codex'],['ClaudeCode','claude'],['Gemini','gemini'],['GitHubCopilot','copilot']].every(([cl,key])=>{
       const desc=nodes.find(d=>d.name==='CUSTOM.lmChat'+cl&&d.outputs?.includes('ai_languageModel'));
       if(!cfg.active.includes(key))return !desc||desc.hidden;
       return desc&&!desc.hidden&&(cfg.personal?!desc.credentials?.length:desc.credentials?.[0]?.name===key+'LocalApi')&&['codexModel','codexEffort'].every(k=>desc.properties.some(p=>p.name===k&&p.typeOptions?.loadOptionsMethod))&&creds.some(d=>d.name===key+'LocalApi');
     });
     if(ok){console.log('OK');return}
   }catch{}
 }
 console.log('WAIT');
}
async function setupExtension(targets,n,cfg){
 const files=Object.fromEntries(readdirSync('extension').filter(f=>/^[a-zA-Z0-9.-]+\.(js|json|svg)$/.test(f)).map(f=>[f,readFileSync('extension/'+f,'utf8')]));
 files['selection.json']=JSON.stringify(cfg);
 const catalog=()=>node(n.id,'('+checkCatalog.toString()+')()',JSON.stringify(cfg),{optional:true})==='OK';
 let changed=false;
 for(const t of targets){
   const result=node(t.id,'('+registerNode.toString()+')()',JSON.stringify(files));
   if(!['NEW','SAME'].includes(result))throw Error('No se pudo instalar el nodo en '+t.name);
   if(result==='NEW')changed=true;
 }
 if(changed||!catalog()){
   console.log('Reiniciando n8n para actualizar los Chat Models...');
   docker(['restart','--time','90',...targets.map(t=>t.id)],{live:true});
   await new Promise(r=>setTimeout(r,3500));
 }
 for(let i=0;i<60;i++){
   if(catalog()){console.log('Seleccion verificada en el catalogo del editor.');return}
   await new Promise(r=>setTimeout(r,2000));
 }
 throw Error('No se confirmo la seleccion en el catalogo. Revisa logs de n8n y README.md. No se han importado flujos nuevos.');
}

async function main(){
 if(Number(process.versions.node.split('.')[0])<18)throw Error('Actualiza Node.js a 18 o superior.');
 console.log('Buscando n8n en Docker Desktop...');
 const {mains,workers}=detect();
 if(!mains.length)throw Error('No se encontro n8n activo. Inicia tu contenedor de n8n en Docker Desktop.');
 let n=mains[0];
 if(mains.length>1){
   mains.forEach((m,i)=>console.log(i+1,m.name,m.version));
   const rl=createInterface({input:process.stdin,output:process.stdout});
   try{n=mains[Number(await rl.question('Hay varias instalaciones. Elige el numero de la principal: '))-1]}finally{rl.close()}
   if(!n)throw Error('Seleccion invalida.');
 }
 console.log('Detectado:',n.name,'n8n',n.version);
 const [major,minor]=n.version.split('.').map(Number);
 if(major<1||major===1&&minor<82)throw Error('Plantillas para n8n 1.82 o posterior. No se actualizo n8n.');
 const targets=[n];
 if(n.queue){
   const linked=workers.filter(w=>w.project&&w.project===n.project);
   if(!linked.length||mains.some(m=>m!==n&&m.project===n.project))throw Error('Modo cola sin grupo inequivoco de workers. No se modifico la red.');
   targets.push(...linked);
 }
 const prior=node(n.id,marker+"const f=require('node:path').join(require('node:path').dirname(p),'custom','codex-chat-model-local','selection.json');console.log(fs.existsSync(f)?fs.readFileSync(f,'utf8'):'{}')");
 const cfg=await menu(JSON.parse(prior));
 if(!cfg){console.log('Cancelado sin cambios.');return}
 const actions=prepare(docker,writeFileSync,cfg.active);
 const bind=(provider,key)=>{for(const t of targets)node(t.id,'('+setBinding.toString()+')()',JSON.stringify({provider,key}),{privateData:true})};

 const built=[],report=new Map();
 for(const entry of providers){
   const [key,,title]=entry;
   if(!cfg.active.includes(key)){
     for(const id of actions[key].running)docker(['stop','--time','90',id]);
     bind(key,null);
     report.set(title,'Desactivado');continue;
   }
   if(!cfg.personal)bind(key,null);
   try{
     console.log('Preparando '+title+'...');
     launch(docker,compose,key,actions[key]);
     if(key==='gemini')compose(['exec','-T',key,'node','/opt/vendor.mjs','setup']);
     built.push(entry);
   }catch(e){report.set(title,'Error preparando Docker: '+e.message)}
 }
 if(built.length){
 const members=rows(docker(['network','inspect','docker-agents-connections-net','--format','{{range .Containers}}{{println .Name}}{{end}}']));
 for(const t of targets)if(!members.includes(t.name))docker(['network','connect','docker-agents-connections-net',t.id]);
 }
 await setupExtension(targets,n,cfg);
 for(const provider of cfg.active)if(!built.some(b=>b[0]===provider))bind(provider,null);
 for(const [provider,cl,title,login] of built){
  try{
   if(cfg.personal)bind(provider,null);
   const status=()=>provider==='codex'?
    /logged in (?:using|with) chatgpt/i.test(compose(['exec','-T',provider,'sh','-c','codex login status 2>&1'],{optional:true})):
    compose(['exec','-T',provider,'node','/opt/vendor.mjs','status'],{optional:true}).endsWith('READY');
   if(!status()){
     console.log('Sesion pendiente: '+title+'. Sigue el proceso oficial en tu navegador.');
     if(process.argv.includes('--sin-login')){report.set(title,'Inicio de sesion pendiente');continue}
     compose(['exec',provider,...login],{live:true});
     if(!status())throw Error('Inicio de sesion sin confirmar. Repite instalar.bat.');
   }
   const stampCode=marker.replace('codex-subnode-v1',provider+'-subnode-v1');
   const state=JSON.parse(node(n.id,stampCode+"console.log(fs.existsSync(p)?fs.readFileSync(p,'utf8'):'{}')"));
   let checked=true;
   if(!cfg.personal&&state.credential){
     const check=node(n.id,'('+checkSaved.toString()+')()',JSON.stringify({id:state.credential,type:provider+'LocalApi'}));
     if(check==='MISSING'){
       console.log('Ya no existe la credencial de '+title+'. Se creara una nueva sin modificar los flujos existentes.');
       delete state.credential;
     }else if(check!=='OK'){checked=false;console.warn('No se pudo verificar la credencial nativa de '+title+'.');}
   }
   const keyId=()=>randomBytes(8).toString('hex');
   const credId=state.credential||keyId();
   const path=provider==='codex'?'/home/node/.codex/bridge.key':'/home/node/.bridge/bridge.key';
   const key=compose(['exec','-T',provider,'cat',path],{privateData:true});
   if(!/^[a-f0-9]{64}$/.test(key))throw Error('Clave local no disponible');
   const fingerprint=createHash('sha256').update(key).digest('hex');
   if(state.fingerprint&&state.fingerprint!==fingerprint)throw Error('La clave cambio. Se conserva la credencial anterior.');
   state.fingerprint=fingerprint;
   const url='http://'+provider+'-agents:8787/v1/';
   let count=0;
   for(const t of targets){
     const result=node(t.id,"const key=require('fs').readFileSync(0,'utf8');const call=async p=>{const r=await fetch('"+url+"'+p,{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(30000),redirect:'error'});return r.ok?await r.json():null};(async()=>{if(!(await call('models'))?.data?.length)process.exit(1);console.log((await call('"+provider+"/catalog'))?.models?.length||0)})().catch(()=>process.exit(1))",key,{privateData:true,optional:true});
     if(!result)throw Error('Sin conexion al puente desde '+t.name);
     count=Number(result);
   }
   if(cfg.personal){
     bind(provider,key);
     for(const t of targets){
       const verify=node(t.id,marker+"const mod=require(require('node:path').join(require('node:path').dirname(p),'custom','codex-chat-model-local','connection.js'));mod.connection('"+provider+"').key({}).then(({apiKey})=>console.log(require('node:crypto').createHash('sha256').update(apiKey).digest('hex'))).catch(()=>process.exit(1))",'',{privateData:true});
       if(verify!==fingerprint)throw Error('No se confirmo la conexion automatica en '+t.name);
     }
   }
   const name=title+(provider==='codex'?' Plus':'')+' Local (Chat Model)';
   const type=provider+'LocalApi',credential={id:credId,name,type,data:{apiKey:key}};
   const flows=(provider==='codex'?['Prueba','Chistes']:['Prueba']).map(file=>{
     const w=JSON.parse(readFileSync(file+'.json','utf8'));
     w.id=keyId();w.versionId=randomUUID();w.active=false;w.name=title+' Chat Model - '+file;
     for(const a of w.nodes){
       a.id=randomUUID();
       if(a.type.endsWith('.agent')&&major===1)a.typeVersion=1.7;
       if(a.type==='CUSTOM.lmChatCodex'){
         a.type='CUSTOM.lmChat'+cl;
         const old=a.name;a.name=title+' Chat Model';
         if(old!==a.name){w.connections[a.name]=w.connections[old];delete w.connections[old]}
         a.credentials={[type]:{id:credId,name}};
       }
     }
     return w;
   });
   if(!state.credential||!state.flows)node(n.id,'('+installInContainer.toString()+')()',JSON.stringify({provider,state,credential,flows}));
   const saved=JSON.parse(node(n.id,stampCode+"console.log(fs.readFileSync(p,'utf8'))"));
   if(saved.credential!==credId||saved.flows?.length!==flows.length)throw Error('Importacion incompleta.');
   report.set(title,!checked?'Registro anterior sin verificar. Comprueba la credencial en n8n.':count?'Configurado. Modelos visibles: '+count:'Credencial instalada. Sin catalogo, prueba Default.');
  }catch(e){report.set(title,'Pendiente: '+e.message)}
 }
 console.log('\nEstado de los proveedores');
 for(const [, ,title] of providers)console.log(title+' - '+report.get(title));
 console.log(cfg.personal?'Modo personal: los nodos autorizados usan la conexion local sin copiar claves.':'Modo compartido: selecciona la credencial del proyecto si n8n la solicita.');
 console.log(cfg.active.length?'Actualiza n8n con Ctrl+F5. AI Agent > Chat Model > +. Ejecuta los ejemplos y comprueba Calculator y 437.':'Los cuatro proveedores estan desactivados. Se conservaron las sesiones.');
 if([...report.values()].some(v=>v!=='Desactivado'&&!v.startsWith('Configurado')))process.exitCode=2;
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
