@echo off
setlocal
echo Diagnostico local de Codex y n8n. Espera hasta que aparezca el resultado.
node.exe -e "eval(require('fs').readFileSync(process.argv[1],'utf8').split('// INICIO_JS').pop())" "%~f0"
pause
exit /b
// INICIO_JS
const {spawnSync}=require('node:child_process');
function docker(...args){
 const r=spawnSync('docker',args,{encoding:'utf8',timeout:36000,windowsHide:true});
 return r.status===0?r.stdout.trim():null;
}
async function probe(local){
 const fs=require('node:fs'),path=require('node:path');
 const base=local?'http://127.0.0.1:8787':'http://codex-agents:8787';
 const get=(suffix,headers={})=>fetch(base+suffix,{headers,redirect:'error',signal:AbortSignal.timeout(28000)});
 try{
 const r=await get('/health');
 if(!r.ok)return console.log('Salud HTTP '+r.status);
 const h=await r.json();
 console.log('Salud OK. FIFO '+(h.fifo||0)+', ocupado '+!!h.running+', en espera '+(h.waiting||0));
 let key;
 if(local)key=fs.readFileSync(path.join(process.env.CODEX_HOME,'bridge.key'),'utf8');
 else{
 const root=path.join(process.env.N8N_USER_FOLDER||require('node:os').homedir(),'.n8n');
 const ext=path.join(root,'custom','codex-chat-model-local');
 const cfg=JSON.parse(fs.readFileSync(path.join(ext,'selection.json'),'utf8'));
 if(!cfg.active.includes('codex'))return console.log('Codex desactivado');
 if(!cfg.personal)return console.log('Modo compartido. Revisa la credencial elegida en n8n.');
 const link=require(path.join(ext,'connection.js')).connection('codex');
 key=(await link.key({})).apiKey;
 }
 const cat=await get('/v1/codex/catalog',{Authorization:'Bearer '+key});
 console.log('Catalogo HTTP '+cat.status+(cat.ok?' | Modelos '+(await cat.json()).models.length:''));
 }catch(e){console.log('Fallo '+(e.cause?.code||e.code||e.name)+(e.message.startsWith('Falta autorizar')?' | Falta conexion local':' '))}
}
const list=docker('ps','-a','--format','{{.ID}}|{{.Names}}|{{.Image}}|{{.State}}|{{.Label "com.docker.compose.project"}}|{{.Label "com.docker.compose.service"}}');
if(list===null){console.log('Docker no disponible. Revisa Docker Desktop.');process.exit(1)}
let found=false,n=0;
for(const line of list.split(/\r?\n/)){
 const [id,name,img,state,project,svc]=line.split('|');
 if(project!=='docker-agents-connections'||svc!=='codex')continue;
 found=true;console.log('Contenedor Codex: '+state);
 if(state!=='running')continue;
 console.log('Sesion CLI: '+(docker('exec',id,'codex','login','status')===null?'no confirmada':'OK'));
 console.log(docker('exec',id,'node','-e','('+probe.toString()+')(true)')||'No responde el proceso local');
}
if(!found)console.log('No se encontro el servicio Codex del proyecto.');
for(const line of list.split(/\r?\n/)){
 const [id,name,img,state,project,svc]=line.split('|');
 if(state!=='running'||!/n8n/i.test([name,img,svc].join(' '))||/runners/.test(img))continue;
 if(!docker('exec',id,'n8n','--version'))continue;
 console.log('Desde n8n #'+(++n));
 console.log(docker('exec',id,'node','-e','('+probe.toString()+')(false)')||'No responde la prueba de n8n');
}
if(!n)console.log('No se detecto n8n activo con nombre o imagen habitual.');
console.log('Fin del diagnostico. No se modificaron configuraciones.');
