'use strict';
const path=require('node:path'),fs=require('node:fs');
function modelConstructor(){
 const roots=['/usr/local/lib/node_modules/n8n','/usr/lib/node_modules/n8n','/opt/n8n',process.cwd()];
 for(const candidate of [process.argv[1],'/usr/local/bin/n8n','/usr/bin/n8n']){
   if(candidate&&fs.existsSync(candidate))roots.unshift(path.resolve(path.dirname(fs.realpathSync(candidate)),'..'));
 }
 for(const root of roots){
   const pkg=path.join(root,'node_modules','@n8n','n8n-nodes-langchain');
   const from=fs.existsSync(pkg)?fs.realpathSync(pkg):root;
   let file;
   try{file=require.resolve('@langchain/openai',{paths:[from,root]})}catch{continue}
   const {ChatOpenAI}=require(file);
   if(typeof ChatOpenAI==='function')return ChatOpenAI;
 }
 throw Error('No se encuentra @langchain/openai en la instalacion de n8n.');
}
const link=require('./connection.js').connection('copilot');
async function getCatalog(ctx){
 const {apiKey}=await link.key(ctx);
 const res=await fetch('http://copilot-agents:8787/v1/copilot/catalog',{
  headers:{Authorization:'Bearer '+apiKey},signal:AbortSignal.timeout(28000),redirect:'error'
 });
 if(!res.ok)throw Error('No se pudo leer el catálogo del proveedor. Comprueba la credencial, la sesión y el servicio local.');
 return res.json();
}
const methods={loadOptions:{
 async listCodexModels(){
  const info=await getCatalog(this);
  return [{name:'Default',value:'default',description:'Usar el modelo de GitHub Copilot en Docker'},...info.models.map(m=>({
    name:m.name===m.value?m.value:m.name+' ('+m.value+')',value:m.value,
    description:m.value===info.defaultModel?'Predeterminado actual de GitHub Copilot':m.value
  }))];
 },
 async listCodexEfforts(){
  const current=this.getCurrentNodeParameter('codexModel')||'default';
  const info=await getCatalog(this);
  const selected=info.models.find(m=>m.value===(current==='default'?info.defaultModel:current));
  const labels={none:'None',minimal:'Minimal',low:'Low',medium:'Medium',high:'High',xhigh:'XHigh'};
  return [{name:'Default',value:'default',description:'No cambiar el razonamiento configurado en GitHub Copilot'},
   ...(selected?.efforts||[]).map(e=>({name:labels[e]||e,value:e}))];
 }
}};

class GitHubCopilotChatModel {
 constructor(){
   this.methods=methods;
   this.description={
     displayName:'GitHub Copilot Chat Model',name:'lmChatGitHubCopilot',version:1,
     icon:'file:copilot-local.svg',group:['transform'],
     description:'Conecta el agente con GitHub Copilot mediante tu sesión del proveedor en Docker',
     defaults:{name:'GitHub Copilot Chat Model'},
     codex:{categories:['AI'],subcategories:{AI:['Language Models'],'Language Models':['Chat Models']},alias:['GitHub Copilot']},
     inputs:[],outputs:['ai_languageModel'],outputNames:['Model'],
     hidden:link.hidden,credentials:link.credentials,
     properties:[
       {displayName:'Model',name:'codexModel',type:'options',typeOptions:{loadOptionsMethod:'listCodexModels'},default:'default',noDataExpression:true,description:'Modelo visible en la sesión del proveedor del contenedor'},
       {displayName:'Reasoning Effort',name:'codexEffort',type:'options',typeOptions:{loadOptionsMethod:'listCodexEfforts',loadOptionsDependsOn:['codexModel']},default:'default',noDataExpression:true,description:'Nivel admitido por el modelo seleccionado'},
       {displayName:'Default conserva la configuración del contenedor. Si cambias de modelo, revisa el nivel de razonamiento.',name:'info',type:'notice',default:''}
     ]
   };
 }
 async supplyData(itemIndex=0){
   const model=this.getNodeParameter('codexModel',itemIndex,'default')||'default';
   const effort=this.getNodeParameter('codexEffort',itemIndex,'default')||'default';
   const {apiKey}=await link.key(this);
   if(!/^[a-f0-9]{64}$/.test(apiKey))throw Error('Selecciona la credencial GitHub Copilot Local creada por el instalador.');
   const ChatOpenAI=modelConstructor();
   const response=new ChatOpenAI({
      model:'local-chat',modelName:'local-chat',apiKey,openAIApiKey:apiKey,
      timeout:650000,maxRetries:0,useResponsesApi:false,supportsStrictToolCalling:false,
      configuration:{baseURL:'http://copilot-agents:8787/v1',maxRetries:0,
       fetch:async (url,opts)=>{
         const u=new URL(typeof url==='string'?url:url.url||url.href);
         if(u.origin!=='http://copilot-agents:8787'||u.pathname!=='/v1/chat/completions')throw Error('Destino inesperado para GitHub Copilot Local');
         if(typeof opts?.body!=='string')throw Error('Formato de solicitud incompatible con GitHub Copilot Local');
         const body=JSON.stringify({...JSON.parse(opts.body),codex_model:model,codex_effort:effort});
         return globalThis.fetch(url,{...opts,body,redirect:'error'});
       }}
   });
   if(typeof response.bindTools!=='function')throw Error('Version de LangChain incompatible con herramientas.');
   return {response};
 }
}
module.exports={GitHubCopilotChatModel};
