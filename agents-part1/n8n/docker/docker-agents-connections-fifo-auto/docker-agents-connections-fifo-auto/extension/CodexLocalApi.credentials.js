'use strict';
class CodexLocalApi {
 constructor(){
   this.name='codexLocalApi';
   this.displayName='Codex Local';
   this.icon='file:codex-local.svg';
   this.properties=[{displayName:'Clave local del puente',name:'apiKey',type:'string',typeOptions:{password:true},default:'',required:true,description:'Clave local que registra instalar.bat. Nunca uses tu contraseña de ChatGPT.'}];
 }
}
module.exports={CodexLocalApi};
