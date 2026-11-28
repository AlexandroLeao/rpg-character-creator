import { useRef, useState } from 'react'
import type { Language } from './lib/authTranslations'
import googleLogo from './af10-google-g.png'
import { TurnstileChallenge } from './TurnstileChallenge'
import { releaseReviewEnabled, startReleaseReview } from './lib/releaseReviewRuntime'
export function ReleaseGoogleReview({language,working,beginWork,endWork,signup,accepted}:{language:Language;working:boolean;beginWork:()=>boolean;endWork:()=>void;signup:boolean;accepted:boolean}){
 const modal=useRef<HTMLDialogElement>(null)
 const [open,setOpen]=useState(false),[token,setToken]=useState<string|null>(null),[reset,setReset]=useState(0),[failed,setFailed]=useState(false)
 if(!releaseReviewEnabled())return null
 const publicMode=import.meta.env.VITE_AF10_PUBLIC_RELEASE==='true',pt=language==='pt',siteKey=import.meta.env.VITE_AF10_OAUTH_CAPTCHA_SITE_KEY as string
 const label=signup?(pt?'Cadastrar com o Google':'Sign up with Google'):(pt?'Entrar com o Google':'Sign in with Google')
 function close(){if(working)return;modal.current?.close();setOpen(false);setToken(null);setFailed(false)}
 async function start(){
  if((signup&&!accepted)||!token||working||!beginWork())return
  const captcha=token;setToken(null);setFailed(false)
  let navigating=false
  try{await startReleaseReview(signup&&accepted,captcha);navigating=true}catch{setFailed(true)}finally{if(!navigating){setReset(n=>n+1);endWork()}}
 }
 return <section className="release-google" aria-label={pt?'Autenticação Google':'Google authentication'}>
  <button className={publicMode?"release-google-button release-google-button--public":"release-google-button"} type="button" disabled={working||(signup&&!accepted)} onClick={()=>{setOpen(true);modal.current?.showModal()}}><img src={googleLogo} width="18" height="18" alt=""/><span>{label}</span></button>
  <dialog ref={modal} className="release-dialog" aria-label={pt?'Verificação Google':'Google verification'} onCancel={e=>{e.preventDefault();close()}} onClose={()=>{setOpen(false);setToken(null)}}>
   <header><strong>{pt?'Verificação de segurança':'Security verification'}</strong><button type="button" disabled={working} onClick={close} aria-label={pt?'Fechar':'Close'}>×</button></header>
   <p className="release-review-note">{publicMode?(pt?'Conclua a verificação de segurança para continuar com o Google.':'Complete the security verification to continue with Google.'):(pt?'Ambiente de revisão. Use somente uma conta de teste autorizada.':'Review environment. Use only an authorized test account.')}{!signup&&(pt?' Use uma conta já cadastrada.':' Use an already registered account.')}</p>
   {open&&<TurnstileChallenge siteKey={siteKey} language={language} action="adventure-google-oauth" resetSignal={reset} onTokenChange={setToken} verified={Boolean(token)}/>}
   <button className="release-dialog-action" type="button" disabled={working||!token||(signup&&!accepted)} onClick={()=>{void start()}}>{pt?'Continuar':'Continue'}</button>
   {failed&&<p role="alert">{pt?'Não foi possível iniciar.':'Unable to start.'}</p>}
  </dialog>
 </section>
}
