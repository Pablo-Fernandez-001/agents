import fs from 'node:fs';
import {execFile} from 'node:child_process';
import {normalize,geminiModels} from './models.mjs';
const provider=process.env.PROVIDER;
const schema=JSON.parse(fs.readFileSync(new URL('schema.json',import.meta.url)));
const call=async (cmd,args,input='')=>new Promise((resolve,reject)=>{
 const proc=execFile(cmd,args,{timeout:580000,maxBuffer:3000000},(e,out)=>e?reject(Error(cmd)):resolve(out));
 proc.stdin.on('error',()=>{});proc.stdin.end(input);
});
async function copilot(fn){
 const {CopilotClient}=await import('@github/copilot-sdk');
 const c=new CopilotClient({useLoggedInUser:true});
 try{await c.start();return await fn(c)}finally{await c.stop().catch(()=>{})}
}
async function list(){
 if(provider==='copilot')return copilot(async c=>{
   if(!(await c.getAuthStatus()).isAuthenticated)throw Error('Login');
   return normalize((await c.listModels()).filter(m=>m.policy?.state!=='disabled').map(m=>({value:m.id,name:m.name,efforts:m.supportedReasoningEfforts||[]})));
 });
 if(provider==='claude'){
   await call('claude',['auth','status']);
   const {query}=await import('@anthropic-ai/claude-agent-sdk');
   let finish;const gate=new Promise(r=>finish=r);
   async function* empty(){await gate}
   const session=query({prompt:empty(),options:{pathToClaudeCodeExecutable:'/opt/node_modules/.bin/claude',tools:[],persistSession:false,settingSources:[]}});
   try{return normalize((await session.supportedModels()).map(m=>({value:m.value,name:m.displayName,efforts:m.supportedEffortLevels||[]})))}
   finally{finish();session.close()}
 }
 if(provider==='gemini'){
   await call('agy',['login','--status']);
   try{return geminiModels(await call('agy',['models','--json']))}catch{return geminiModels(await call('agy',['models']))}
 }
 throw Error('Provider');
}
async function run(input){
 const {prompt,model,effort}=input;
 const args=[...(model?['--model',model]:[]),...(effort?['--effort',effort]:[])];
 if(provider==='claude'){
  const r=JSON.parse(await call('claude',['-p','--no-session-persistence','--tools','','--output-format','json','--json-schema',JSON.stringify(schema),...args],prompt));
  if(r.is_error)throw Error('Claude');
  return r.structured_output||JSON.parse(r.result);
 }
 if(provider==='gemini'){
   const opts=['--input-format','stream-json','--output-format','stream-json','--disable-slash-commands','--json-schema',JSON.stringify(schema),...args];
   const out=await call('agy',opts,JSON.stringify({event:'user',message:{content:prompt}})+'\n');
   const event=out.trim().split('\n').map(x=>JSON.parse(x)).findLast(o=>o.event==='result'||o.type==='result');
   const r=event?.result||event;
   return r?.structured_output||event?.structured_output||JSON.parse(typeof r==='string'?r:r?.response);
 }
 if(provider==='copilot')return copilot(async c=>{
   const s=await c.createSession({...(model?{model}:{}),...(effort?{reasoningEffort:effort}:{}),availableTools:[],excludedTools:['builtin:*','mcp:*'],onPermissionRequest:()=>({kind:'reject'})});
   try{
    const reply=await s.sendAndWait({prompt,responseSchema:schema},570000);
    return JSON.parse(reply.data.content);
   }finally{await s.disconnect().catch(()=>{})}
 });
 throw Error('Provider');
}
async function setup(){
 if(provider!=='gemini')return;
 const dir=process.env.HOME+'/.gemini/antigravity-cli';
 fs.mkdirSync(dir,{recursive:true});const path=dir+'/settings.json';
 const s=fs.existsSync(path)?JSON.parse(fs.readFileSync(path)):{};
 s.permissions??={};
 s.permissions.deny=[...new Set([...(s.permissions.deny||[]),...['command','read_file','write_file','mcp','read_url','execute_url','unsandboxed'].map(k=>k+'(*)')])];
 fs.writeFileSync(path,JSON.stringify(s,null,2),{mode:0o600});
}
try{
 if(process.argv[2]==='setup')await setup();
 else if(process.argv[2]==='status'){
   if(provider==='copilot'&&!(await copilot(c=>c.getAuthStatus())).isAuthenticated)throw Error('login');
   if(provider==='claude')await call('claude',['auth','status']);
   if(provider==='gemini')await call('agy',['login','--status']);
   console.log('READY');
 }else{
   const result=process.argv[2]==='models'?await list():await run(JSON.parse(fs.readFileSync(0,'utf8')));
   console.log(JSON.stringify(result));
 }
}catch{console.error('Revisa la sesión de '+provider+', el catálogo y la cuota.');process.exitCode=1}
