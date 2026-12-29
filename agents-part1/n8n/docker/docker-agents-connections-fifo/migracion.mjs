export const project='docker-agents-connections';
const previous='pablo-codex';
const volumeKeys={codex:'session',claude:'claude_home',gemini:'gemini_home',copilot:'copilot_home'};
function lines(s){return s.split(/\r?\n/).filter(Boolean)}
export function plan(docker){
 const volumes=new Set(lines(docker(['volume','ls','--format','{{.Name}}'])));
 const actions={}, mapping={};
 for(const [service,key] of Object.entries(volumeKeys)){
  const dest=service==='codex'?'/home/node/.codex':'/home/node';
  const refs=[];
  for(const p of [project,previous]){
   const ids=lines(docker(['ps','-aq','--filter','label=com.docker.compose.project='+p,'--filter','label=com.docker.compose.service='+service]));
   if(ids.length>1)throw Error('Multiples contenedores para '+p+'/'+service+'. Se cancela antes de modificar datos.');
   if(!ids.length)continue;
   const id=ids[0];
   const mounts=JSON.parse(docker(['inspect','--format','{{json .Mounts}}',id]));
   const v=mounts.find(m=>m.Destination===dest);
   if(!v||v.Type!=='volume'||!volumes.has(v.Name))throw Error('Volumen desconocido para '+service+'. Se conserva el estado actual.');
   refs.push({p,id,volume:v.Name,running:docker(['inspect','--format','{{.State.Running}}',id])==='true'});
  }
  const found=[...new Set([...refs.map(r=>r.volume),...[previous+'_'+key,project+'_'+key].filter(x=>volumes.has(x))])];
  if(found.length>1)throw Error('Hay dos volumenes distintos para '+service+'. No se eligio ni elimino ninguno.');
  const name=found[0]||project+'_'+key;
  if(![previous+'_'+key,project+'_'+key].includes(name))throw Error('Volumen no estandar para '+service+'. Revisa la configuracion.');
  if(found.length){
   const labels=JSON.parse(docker(['volume','inspect','--format','{{json .Labels}}',name]))||{};
   if(labels['com.docker.compose.project']!==previous&&labels['com.docker.compose.project']!==project&&labels['docker-agents-connections.service']!==service)
    throw Error('No se pudo verificar el propietario del volumen '+name);
  }
  const old=refs.find(r=>r.p===previous&&r.running);
  if(old&&refs.some(r=>r.p===project&&r.running))throw Error('Se detectaron dos servicios activos para '+service+'. Deten el antiguo antes de continuar.');
  actions[service]={running:refs.filter(r=>r.running).map(r=>r.id),create:!found.length,name,old:old?.id};
  mapping[key]=name;
 }
 return {mapping,actions};
}
export function prepare(docker,write,active=Object.keys(volumeKeys)){
 const {mapping,actions}=plan(docker);
 for(const [svc,a] of Object.entries(actions)){
  if(!active.includes(svc))continue;
  if(a.create)docker(['volume','create','--label','docker-agents-connections.service='+svc,a.name]);
  console.log(svc+': '+(a.create?'creado ':'reutilizado ')+a.name);
 }
 const disabled=Object.keys(actions).filter(k=>!active.includes(k));
 const profiles=disabled.length?'services:\n'+disabled.map(k=>'  '+k+':\n    profiles: [desactivado]\n').join(''):'';
 write('compose.override.yaml',profiles+'volumes:\n'+Object.entries(mapping).map(([k,v])=>'  '+k+':\n    name: '+v+'\n    external: true\n').join(''));
 return actions;
}
export function launch(docker,compose,service,a){
 compose(['build',service],{live:true});
 if(a.old)docker(['stop','--time','90',a.old]);
 try{
  compose(['up','-d','--no-build','--no-deps',service],{live:true});
  const id=compose(['ps','-q',service]);
  if(!id||!JSON.parse(docker(['inspect','--format','{{json .Mounts}}',id])).some(v=>v.Name===a.name))throw Error('No se verifico el volumen de '+service);
 }catch(e){
  if(a.old){
   compose(['stop',service]);
   docker(['start',a.old]);
  }
  throw e;
 }
}
