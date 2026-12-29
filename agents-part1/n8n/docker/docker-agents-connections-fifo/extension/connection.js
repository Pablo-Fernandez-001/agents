'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const config=require('./selection.json');
const root=path.join(process.env.N8N_USER_FOLDER||os.homedir(),'.n8n','.docker-agents-connections');
function localKey(id){
 const filename=path.join(root,id+'.key');
 try{
  const info=fs.lstatSync(filename);
  if(!info.isFile()||(info.mode&0o077)!==0)throw Error();
  const key=fs.readFileSync(filename,'utf8');
  if(/^[0-9a-f]{64}$/.test(key))return key;
 }catch{}
 throw Error('Falta autorizar '+id+'. Ejecuta instalar.bat y completa su inicio de sesión.');
}
function connection(id){
 if(!['codex','claude','gemini','copilot'].includes(id))throw Error('Proveedor inválido');
 const enabled=config.active.includes(id);
 const automatic=config.personal&&enabled;
 return {
   hidden:!enabled,
   credentials:automatic?[]:[{name:id+'LocalApi',required:true}],
   async key(ctx){
    if(!enabled)throw Error(id+' está desactivado. Actívalo con instalar.bat.');
    if(automatic)return {apiKey:localKey(id)};
    return ctx.getCredentials(id+'LocalApi');
   }
 };
}
module.exports={connection};
