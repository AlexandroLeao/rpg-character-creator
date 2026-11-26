const { defineConfig } = require('cypress');
const fs = require('node:fs');
const path = require('node:path');
const { checkpoints } = require('./diagnostics.cjs');
const { randomUUID } = require('node:crypto');
const AUTH='http://127.0.0.1:54321';
if(process.env.AF06_DISPOSABLE!=='YES_DISPOSABLE_ONLY'||process.env.AF06_LOCAL_AUTH!==AUTH||!process.env.AF06_LOCAL_ADMIN_KEY)throw Error('Disposable local configuration required');
const key=process.env.AF06_LOCAL_ADMIN_KEY;
async function admin(method,suffix='',body){
 const r=await fetch(AUTH+'/auth/v1/admin/users'+suffix,{method,redirect:'error',signal:AbortSignal.timeout(10000),headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
 if(!r.ok)throw Error('Local account operation failed: HTTP '+r.status);
 if(method==='POST')return r.json();
}
module.exports=defineConfig({video:false,screenshotOnRunFailure:false,retries:0,defaultCommandTimeout:15000,requestTimeout:15000,responseTimeout:30000,viewportWidth:1280,viewportHeight:900,allowCypressEnv:false,e2e:{baseUrl:'http://127.0.0.1:5173',supportFile:false,specPattern:'cypress/e2e/application.cy.js',testIsolation:true,setupNodeEvents(on,config){
 const owned=[];
 on('task', {checkpoint(value){if(!checkpoints.includes(value))throw Error('Invalid diagnostic checkpoint');fs.appendFileSync(path.join(__dirname,'checkpoints.txt'),value+'\n',{mode:0o600});return null;},async newLocalAccount(){const email='adventure-cypress-'+randomUUID()+'@example.com',password='LocalOnly-'+randomUUID()+'-Aa1!';const result=await admin('POST','',{email,password,email_confirm:true});const id=result.id??result.user?.id;if(!id)throw Error('Missing local account ID');owned.push(id);return {email,password};}});
 on('after:run',async()=>{let failures=0;for(const id of owned){try{await admin('DELETE','/'+encodeURIComponent(id));}catch{failures++;}}if(failures)throw Error('Disposable account cleanup failed');});
 return config;
}}});
