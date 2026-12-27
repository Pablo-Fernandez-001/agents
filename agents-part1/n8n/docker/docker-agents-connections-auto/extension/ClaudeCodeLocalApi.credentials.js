'use strict';
class ClaudeCodeLocalApi {
 constructor(){
   this.name='claudeLocalApi';
   this.displayName='Claude Code Local';
   this.icon='file:claude-local.svg';
   this.properties=[{displayName:'Clave local del puente',name:'apiKey',type:'string',typeOptions:{password:true},default:'',required:true,description:'Clave local que registra instalar.bat. Nunca uses tu contraseña del proveedor.'}];
 }
}
module.exports={ClaudeCodeLocalApi};
