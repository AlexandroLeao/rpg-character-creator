// Separate, manually invoked review entrypoint. Never use in the normal start command.
import 'dotenv/config'
import { createApp } from './app.js'
import { createOAuthReleaseReviewRuntime } from './lib/oauthReleaseRuntime.js'
import { reviewServerConfig } from './lib/reviewServerConfig.js'
function start(){
 const config=reviewServerConfig(process.env)
 const port=Number(process.env.PORT??3000)
 if(!Number.isInteger(port)||port<1||port>65535)throw Error('OAuth review configuration rejected')
 const runtime=createOAuthReleaseReviewRuntime(config)
 const server=createApp({oauthLab:runtime.handler}).listen(port,'0.0.0.0')
 server.requestTimeout=20000;server.headersTimeout=10000;server.keepAliveTimeout=5000
 let sweep:ReturnType<typeof runtime.startSweep>|undefined,health:ReturnType<typeof runtime.startHealth>|undefined,stopping=false
 const stopBackground=async()=>{await Promise.all([sweep?.stop(),health?.stop()])}
 server.once('listening',()=>{sweep=runtime.startSweep(result=>{if(result.quarantined||result.errors)console.warn('[oauth-review] sweep',JSON.stringify(result))});health=runtime.startHealth(result=>{if('unavailable' in result||result.warning||result.cleanup>0)console.warn('[oauth-review] capacity',JSON.stringify(result));else console.log('[oauth-review] capacity',JSON.stringify(result))});console.log('[oauth-review] listening')})
 server.once('error',()=>{console.error('[oauth-review] listener_failed');process.exitCode=1;void stopBackground()})
 const stop=()=>{if(stopping)return;stopping=true;const deadline=setTimeout(()=>{console.error('[oauth-review] shutdown_timeout');process.exit(1)},30000);deadline.unref();server.close(()=>{void stopBackground().then(()=>clearTimeout(deadline)).catch(()=>{process.exitCode=1;clearTimeout(deadline)})})}
 process.once('SIGTERM',stop);process.once('SIGINT',stop)
}
try{start()}catch{console.error('[oauth-review] configuration_rejected');process.exitCode=1}
