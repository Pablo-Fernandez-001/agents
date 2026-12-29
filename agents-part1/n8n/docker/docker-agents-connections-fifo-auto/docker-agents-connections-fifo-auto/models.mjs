const valid=x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._:+/\[\]-]{0,139}$/.test(x);
export function normalize(rows){
 const models=new Map();
 for(const {value,name,efforts=[]} of rows){
  if(!valid(value)||value==='default')continue;
  models.set(value,{value,name:name||value,efforts:[...new Set(efforts.filter(valid))]});
 }
 if(!models.size)throw Error('Sin modelos reconocidos');
 return {models:[...models.values()],defaultModel:null};
}
export function geminiModels(text){
 const map=new Map();
 function add(id,efforts=[]){
  if(!/^gemini[-.]/i.test(id))return;
  const suffix=id.match(/-(minimal|low|medium|high|xhigh|max)$/i);
  const base=suffix?id.slice(0,-suffix[0].length):id;
  const row=map.get(base)||{value:base,efforts:[]};
  if(!/orchestrator/i.test(base))row.efforts.push(...efforts,...(suffix?[suffix[1].toLowerCase()]:[]));
  map.set(base,row);
 }
 let parsed;try{parsed=JSON.parse(text)}catch{}
 const list=parsed?.models||parsed?.data||parsed;
 if(Array.isArray(list))for(const row of list){
   const levels=row.supportedReasoningEfforts||row.efforts||row.effortLevels||[];
   add(typeof row==='string'?row:row.id||row.modelId||row.model||row.name||'',Array.isArray(levels)?levels.map(v=>v?.reasoningEffort||v):[]);
 }
 if(!map.size)for(const line of text.replace(/\x1b\[[0-9;]*m/g,'').split('\n')){
   const ids=line.match(/\bgemini-[a-z0-9]+(?:[.\-][a-z0-9]+)*/gi)||[];
   for(const id of ids)add(id,ids.length===1&&!/-(minimal|low|medium|high|xhigh|max)$/i.test(id)?(line.toLowerCase().match(/\b(low|medium|high|xhigh|max|minimal)\b/g)||[]):[]);
 }
 return normalize(map.values());
}
