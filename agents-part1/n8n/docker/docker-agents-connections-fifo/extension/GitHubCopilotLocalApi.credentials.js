'use strict';
class GitHubCopilotLocalApi {
 constructor(){
   this.name='copilotLocalApi';
   this.displayName='GitHub Copilot Local';
   this.icon='file:copilot-local.svg';
   this.properties=[{displayName:'Clave local del puente',name:'apiKey',type:'string',typeOptions:{password:true},default:'',required:true,description:'Clave local que registra instalar.bat. Nunca uses tu contraseña del proveedor.'}];
 }
}
module.exports={GitHubCopilotLocalApi};
