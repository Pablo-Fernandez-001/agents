import {createInterface} from 'node:readline/promises';
export const ids=['codex','claude','gemini','copilot'];
export function parseChoice(text,previous){
 const raw=text.trim().toLowerCase();
 if(!raw&&previous?.length)return parseChoice(previous.join(','));
 if(['todos','todos los proveedores','all','*'].includes(raw))return [...ids];
 if(['ninguno','none','0'].includes(raw))return [];
 const selected=raw.split(/[ ,;+]+/).map(x=>/^[1-4]$/.test(x)?ids[Number(x)-1]:x);
 if(!selected.length||selected.some(x=>!ids.includes(x)))throw Error('Seleccion invalida. Usa 1,3 o TODOS o 0.');
 return ids.filter(id=>selected.includes(id));
}
export async function menu(previous={}){
 const rl=createInterface({input:process.stdin,output:process.stdout});
 try{
  console.log('\n1 Codex    2 Claude Code    3 Gemini    4 GitHub Copilot');
  console.log('Se detendran y ocultaran los proveedores no seleccionados. Se conservan sesiones y flujos.');
  if(previous.active?.length)console.log('Enter conserva la seleccion anterior: '+previous.active.join(', '));
  let active;
  while(!active){
   const line=await rl.question('Activos (ej. 1,3 o TODOS o 0 para desactivar todos): ');
   try{active=parseChoice(line,previous.active)}catch(e){console.log(e.message)}
  }
  console.log('P - Personal: conexion automatica para TODOS los usuarios y flujos de esta instancia.');
  console.log('    Quien pueda ejecutar el nodo podra consumir la cuota. Solo para uso personal.');
  console.log('C - Compartido: n8n controla el acceso por credencial. Puede pedir elegirla de una lista.');
  let mode='c';
  if(active.length){do{mode=(await rl.question('Modo P o C: ')).trim().toLowerCase()}while(!['p','c'].includes(mode))}
  const config={active,personal:mode==='p'};
  console.log('Activos: '+(active.join(', ')||'ninguno')+'. Modo: '+(config.personal?'personal':'compartido'));
  if((await rl.question('Aplicar y reiniciar n8n si cambia la extension? [S/N] ')).trim().toUpperCase()!=='S')return null;
  return config;
 }finally{rl.close()}
}
