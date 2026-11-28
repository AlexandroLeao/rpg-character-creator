import { useEffect, useRef, useState } from 'react'
import type { Language } from './lib/authTranslations'
import { finishReleaseReview, leaveReleaseReview } from './lib/releaseReviewRuntime'
import './App.css'
export function ReleaseReviewCompletion() {
  const [language, setLanguage] = useState<Language>(()=>{try{return window.localStorage.getItem('adventure-files-language')==='pt'?'pt':'en'}catch{return 'en'}})
  const [failed,setFailed]=useState(false)
  const completion=useRef<Promise<string>|null>(null)
  const pt=language==='pt'
  useEffect(()=>{document.documentElement.lang=pt?'pt-BR':'en'},[pt])
  useEffect(()=>{
    let active=true
    completion.current ??= finishReleaseReview()
    void completion.current.then(()=>{if(active)leaveReleaseReview()}).catch(()=>{if(active)setFailed(true)})
    return ()=>{active=false}
  },[])
  function change(next:Language){setLanguage(next);try{window.localStorage.setItem('adventure-files-language',next)}catch{/* keep language available */}}
  return <main className="auth-shell"><section className="auth-window"><header className="auth-titlebar"><h1 className="auth-titlebar__heading">{import.meta.env.VITE_AF10_PUBLIC_RELEASE==='true'?(pt?'Autenticação Google':'Google authentication'):'OAuth — review'}</h1><nav className="auth-language" aria-label={pt?'Idioma':'Language'}><button type="button" aria-label="Português" aria-pressed={pt} onClick={()=>change('pt')}>PT</button><span aria-hidden="true">/</span><button type="button" aria-label="English" aria-pressed={!pt} onClick={()=>change('en')}>EN</button></nav></header><div className="auth-content"><div className="auth-success">{failed?<><p role="alert">{pt?'Não foi possível concluir. Se ainda não cadastrou esta conta Google, volte e use Criar conta.':'Unable to complete. If you have not registered this Google account, go back and use Create account.'}</p><button type="button" onClick={leaveReleaseReview}>{pt?'Voltar':'Back'}</button></>:<p role="status">{import.meta.env.VITE_AF10_PUBLIC_RELEASE==='true'?(pt?'Verificando sessão...':'Verifying session...'):(pt?'Verificando sessão de revisão...':'Verifying review session...')}</p>}</div></div></section></main>
}
