@echo off
setlocal
echo Verificando conexion personal de Codex con n8n...
node.exe -e "eval(require('fs').readFileSync(process.argv[1],'utf8').split('// INICIO_JS').pop())" "%~f0"
pause
exit /b
// INICIO_JS
const {spawnSync}=require('node:child_process');
function docker(args,input){
 const r=spawnSync('docker',args,{input,encoding:'utf8',timeout:45000,windowsHide:true});
 if(r.status!==0)throw Error('Fallo Docker en '+args[0]+'. Revisa Docker Desktop y los contenedores.');
 return r.stdout.trim();
}
async function repair(ip){
 const fs=require('fs'),path=require('path'),dns=require('dns').promises;
 const base=path.join(process.env.N8N_USER_FOLDER||require('os').homedir(),'.n8n');
 const folder=path.join(base,'.docker-agents-connections'),f=path.join(folder,'codex.key');
 const plugin=path.join(base,'custom','codex-chat-model-local');
 const cfg=JSON.parse(fs.readFileSync(path.join(plugin,'selection.json'),'utf8'));
 if(cfg.personal!==true||!cfg.active.includes('codex'))throw Error('Se requiere Codex activo en modo personal.');
 const addresses=await dns.lookup('codex-agents',{all:true});
 if(!addresses.length||addresses.some(a=>a.address!==ip))throw Error('El destino codex-agents no coincide con el contenedor.');
 const key=fs.readFileSync(0,'utf8');
 if(!/^[0-9a-f]{64}$/.test(key))throw Error('Formato de conexion no valido.');
 const r=await fetch('http://'+ip+':8787/v1/codex/catalog',{headers:{Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(30000)});
 if(!r.ok)throw Error('Catalogo HTTP '+r.status);
 const models=(await r.json()).models;
 if(!Array.isArray(models)||!models.length)throw Error('Catalogo vacio.');
 if(!fs.lstatSync(base).isDirectory())throw Error('Carpeta n8n no estandar.');
 fs.mkdirSync(folder,{mode:0o700,recursive:true});
 const st=fs.lstatSync(folder);
 if(!st.isDirectory()||st.uid!==process.getuid())throw Error('Revisa propietario de la carpeta privada.');
 if((st.mode&511)!==448)fs.chmodSync(folder,0o700);
 if(fs.statSync(folder).mode&63)throw Error('El volumen no conserva permisos privados. No se escribio ninguna clave.');
 const old=fs.lstatSync(f,{throwIfNoEntry:false});
 if(old){
 if(!old.isFile()||old.nlink!==1||old.uid!==process.getuid())throw Error('Archivo no estandar. Se conserva.');
 if((old.mode&511)!==384)fs.chmodSync(f,0o600);
 if(fs.readFileSync(f,'utf8').trim()!==key)throw Error('Clave existente distinta o danada. Se conserva para revision.');
 }else{
 const tmp=f+'.'+require('crypto').randomUUID();
 try{
 fs.writeFileSync(tmp,key,{flag:'wx',mode:0o600});
 if(fs.statSync(tmp).mode&63)throw Error('El volumen no admite permisos privados.');
 fs.linkSync(tmp,f);
 }finally{fs.rmSync(tmp,{force:true})}
 }
 const link=require(path.join(plugin,'connection.js')).connection('codex');
 if((await link.key({})).apiKey!==key)throw Error('No se pudo verificar el enlace.');
 console.log('OK | '+(old?'Archivo y permisos verificados':'Conexion local restaurada')+' | Catalogo HTTP 200 | Modelos '+models.length);
}
try{
const rows=docker(['ps','--format','{{.ID}}|{{.Image}}|{{.Names}}|{{.Label "com.docker.compose.project"}}|{{.Label "com.docker.compose.service"}}']).split(/\r?\n/).map(s=>s.split('|'));
const cod=rows.filter(a=>a[3]==='docker-agents-connections'&&a[4]==='codex');
const n=rows.filter(a=>/n8n/i.test([a[1],a[2],a[4]].join(' '))&&!/runner/i.test(a[1]));
if(cod.length!==1||n.length!==1)throw Error('Se necesita un unico Codex y un unico n8n identificables.');
const id=cod[0][0],target=n[0][0];
const network=x=>JSON.parse(docker(['inspect','--format','{{json .NetworkSettings.Networks}}',x]))['docker-agents-connections-net'];
const addr=network(id),dest=network(target);
if(!addr?.NetworkID||dest?.NetworkID!==addr.NetworkID||!/^([0-9]{1,3}\.){3}[0-9]{1,3}$/.test(addr.IPAddress))throw Error('No se pudo confirmar la red privada compartida.');
const key=docker(['exec',id,'cat','/home/node/.codex/bridge.key']);
if(!/^[0-9a-f]{64}$/.test(key))throw Error('Clave local invalida.');
const result=docker(['exec','-i',target,'node','-e','('+repair.toString()+')('+JSON.stringify(addr.IPAddress)+').catch(e=>console.log("ERROR | "+(e.code||e.message)))'],key);
if(!result.startsWith('OK |'))throw Error(result||'Sin respuesta de n8n.');
console.log(result);
console.log('Actualiza n8n con Ctrl+F5 y abre Codex Chat Model.');
}catch(e){console.error(e.message);process.exitCode=1}
