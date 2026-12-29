// Windows host. Send bridge tokens only via stdin to the selected n8n container.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {ids} from './opciones.mjs';
const net='docker-agents-connections-net';
const sha=s=>createHash('sha256').update(s).digest('hex');
const expected=sha(readFileSync(new URL('./extension/connection.js',import.meta.url),'utf8').replace(/\r\n/g,'\n'));
function run(args,input){
 const r=spawnSync('docker',args,{input,encoding:'utf8',timeout:43000,windowsHide:true});
 if(r.status!==0)throw Error('Docker '+args[0]+' no disponible o tiempo agotado.');
 return r.stdout.trim();
}
function configuration(){
 const fs=require('fs'),path=require('path'),crypto=require('crypto');
 const base=path.join(process.env.N8N_USER_FOLDER||require('os').homedir(),'.n8n');
 const ext=path.join(base,'custom','codex-chat-model-local');
 const cfg=JSON.parse(fs.readFileSync(path.join(ext,'selection.json'),'utf8'));
 const digest=crypto.createHash('sha256').update(fs.readFileSync(path.join(ext,'connection.js'),'utf8').replace(/\r\n/g,'\n')).digest('hex');
 const fingerprints={};
 for(const id of ['codex','claude','gemini','copilot']){
  const f=path.join(base,'.'+id+'-subnode-v1.json');
  if(fs.existsSync(f))try{fingerprints[id]=JSON.parse(fs.readFileSync(f,'utf8')).fingerprint}catch{fingerprints[id]='invalid'}
 }
 return {active:cfg.active,personal:cfg.personal,digest,fingerprints};
}
export async function local(provider,ip,cfg,requireHash){
 const fs=require('fs'),path=require('path'),dns=require('dns').promises,crypto=require('crypto');
 const base=path.join(process.env.N8N_USER_FOLDER||require('os').homedir(),'.n8n');
 const ext=path.join(base,'custom','codex-chat-model-local');
 const dir=path.join(base,'.docker-agents-connections'),f=path.join(dir,provider+'.key');
 if(!cfg.active.includes(provider))throw Error('Proveedor inactivo');
 const addresses=await dns.lookup(provider+'-agents',{all:true});
 if(!addresses.length||addresses.some(a=>a.address!==ip))throw Error('Alias Docker ambiguo o equivocado');
 const key=fs.readFileSync(0,'utf8');
 if(!/^[0-9a-f]{64}$/.test(key))throw Error('Formato de clave incorrecto');
 const stamp=cfg.fingerprints[provider];
 if((stamp||requireHash)&&stamp!==crypto.createHash('sha256').update(key).digest('hex'))throw Error('Huella distinta o ausente. Se conserva la configuracion');
 const call=async route=>fetch('http://'+ip+':8787/v1/'+route,{headers:{Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(29000)});
 const auth=await call('models');
 if(!auth.ok||!(await auth.json()).data?.length)throw Error('El puente rechazo la conexion HTTP '+auth.status);
 let result='Puente comprobado en modo compartido. Credencial de proyecto sin modificar';
 if(cfg.personal===true){
  if(!fs.lstatSync(base).isDirectory())throw Error('Carpeta n8n no estandar');
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const d=fs.lstatSync(dir);
  if(!d.isDirectory()||d.uid!==process.getuid())throw Error('Verifica propietario de carpeta privada');
  const old=fs.lstatSync(f,{throwIfNoEntry:false});
  if(old&&(!old.isFile()||old.nlink!==1||old.uid!==process.getuid()))throw Error('Archivo de clave no estandar');
  const changed=(d.mode&511)!==448||old&&(old.mode&511)!==384;
  if((d.mode&511)!==448)fs.chmodSync(dir,0o700);
  if(fs.statSync(dir).mode&63)throw Error('Volumen sin permisos privados');
  if(old){
   if((old.mode&511)!==384)fs.chmodSync(f,0o600);
   if(fs.readFileSync(f,'utf8').trim()!==key)throw Error('Clave distinta o danada. Se conserva el archivo');
  }else{
   const tmp=f+'.'+crypto.randomUUID();
   try{
    fs.writeFileSync(tmp,key,{mode:0o600,flag:'wx'});
    if(fs.statSync(tmp).mode&63)throw Error('Se requiere un volumen con permisos privados');
    fs.linkSync(tmp,f);
   }finally{fs.rmSync(tmp,{force:true})}
  }
  const link=require(path.join(ext,'connection.js')).connection(provider);
  if((await link.key({})).apiKey!==key)throw Error('No se pudo confirmar la conexion local');
  result=old?(changed?'Permisos corregidos':'Conexion verificada'):'Conexion restaurada';
 }
 try{
  const r=await call(provider+'/catalog');
  const n=r.ok?(await r.json()).models?.length:0;
  if(n)return {ok:true,message:result+' | Modelos '+n};
 }catch{}
 return {ok:false,message:result+' | Catalogo pendiente. Comprueba sesion del proveedor.'};
}
const network=(id,exec)=>JSON.parse(exec(['inspect','--format','{{json .NetworkSettings.Networks}}',id]))[net];
const source=fn=>'('+fn.toString()+')';
function readConfig(id,exec){
 const cfg=JSON.parse(exec(['exec',id,'node','-e','console.log(JSON.stringify('+source(configuration)+'()))']));
 if(cfg.digest!==expected||!Array.isArray(cfg.active)||cfg.active.some(p=>!ids.includes(p))||typeof cfg.personal!=='boolean')throw Error('Extension incompatible o modificada');
 return cfg;
}
export function repair(exec=run){
 const rows=exec(['ps','--format','{{.ID}}|{{.Image}}|{{.Names}}|{{.Label "com.docker.compose.project"}}|{{.Label "com.docker.compose.service"}}']).split(/\r?\n/).map(x=>x.split('|'));
 const hosts=rows.filter(a=>/n8n/i.test([a[1],a[2],a[4]].join(' '))&&!/runner|webhook/i.test([a[1],a[2],a[4]].join(' '))&&a[3]!=='docker-agents-connections');
 const main=hosts.filter(a=>!/worker/i.test(a.slice(1).join(' ')));
 if(main.length!==1)throw Error('No se identifica una sola instancia principal activa de n8n. No se cambiaron claves.');
 const root=main[0],cfg=readConfig(root[0],exec);
 const targets=[root,...hosts.filter(a=>a!==root&&root[3]&&a[3]===root[3])];
 console.log('Revision de conexiones | '+(cfg.personal?'Personal':'Compartido'));
 for(const p of ids){
  if(!cfg.active.includes(p)){console.log(p+' | Desactivado, sin cambios');continue}
  const found=rows.filter(a=>a[3]==='docker-agents-connections'&&a[4]===p);
  for(const [id,,name] of targets)try{
   if(found.length!==1)throw Error('Servicio detenido, ausente o duplicado. Se conserva el estado.');
   const service=found[0][0],addr=network(service,exec),ip=addr?.IPAddress;
   if(!addr?.NetworkID||!/^([0-9]{1,3}\.){3}[0-9]{1,3}$/.test(ip))throw Error('Sin direccion en la red privada');
   const target=readConfig(id,exec);
   if(target.personal!==cfg.personal||!target.active.includes(p))throw Error('La seleccion del worker es diferente');
   const key=exec(['exec',service,'cat',p==='codex'?'/home/node/.codex/bridge.key':'/home/node/.bridge/bridge.key']);
   if(!/^[a-f0-9]{64}$/.test(key))throw Error('Clave de servicio invalida');
   const fp=sha(key);
   if(cfg.fingerprints[p]&&cfg.fingerprints[p]!==fp)throw Error('La huella registrada cambio. Se conserva la conexion.');
   const missing=!network(id,exec);
   if(missing){
    if(target.fingerprints[p]!==fp)throw Error('Sin red y sin huella coincidente. No se conecto.');
    exec(['network','connect',net,id]);
    console.log(name+' | Red privada reconectada');
   }
   if(network(id,exec)?.NetworkID!==addr.NetworkID)throw Error('Red privada distinta');
   const code='const cfg='+source(configuration)+'();if(cfg.digest!=='+JSON.stringify(expected)+'||cfg.personal!=='+cfg.personal+')process.exit(1);'+source(local)+'('+JSON.stringify(p)+','+JSON.stringify(ip)+',cfg,'+missing+').then(r=>console.log(JSON.stringify(r))).catch(e=>console.log(JSON.stringify({ok:false,message:e.code||e.message})))';
   const report=JSON.parse(exec(['exec','-i',id,'node','-e',code],key));
   console.log(p+' / '+name+' | '+report.message.replace(/[a-f0-9]{64}/gi,'[privado]'));
   if(!report.ok)process.exitCode=2;
  }catch(e){console.error(p+' / '+name+' | '+e.message);process.exitCode=2}
 }
}
