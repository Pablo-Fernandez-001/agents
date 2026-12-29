'use strict';
class GeminiLocalApi {
 constructor(){
   this.name='geminiLocalApi';
   this.displayName='Gemini Local';
   this.icon='file:gemini-local.svg';
   this.properties=[{displayName:'Clave local del puente',name:'apiKey',type:'string',typeOptions:{password:true},default:'',required:true,description:'Clave local que registra instalar.bat. Nunca uses tu contraseña del proveedor.'}];
 }
}
module.exports={GeminiLocalApi};
