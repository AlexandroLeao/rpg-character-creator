import { useEffect, useRef, useState } from 'react'
import type { Language } from './lib/authTranslations'
import { completeBrokerFlow, returnToApp } from './lib/brokerRuntime'
import './App.css'
export function BrokerCompletion() {
  const [language, setLanguage] = useState<Language>(()=>{try{return window.localStorage.getItem('adventure-files-language')==='pt'?'pt':'en'}catch{return 'en'}})
  const [failed,setFailed]=useState(false)
  const completion=useRef<Promise<string>|null>(null)
  const pt=language==='pt'
  useEffect(()=>{document.documentElement.lang=pt?'pt-BR':'en'},[pt])
  useEffect(()=>{
    let active=true
    completion.current ??= completeBrokerFlow()
    void completion.current.then(()=>{if(active)returnToApp()}).catch(()=>{if(active)setFailed(true)})
    return ()=>{active=false}
  },[])
  function change(next:Language){setLanguage(next);try{window.localStorage.setItem('adventure-files-language',next)}catch{/* keep language available */}}
  return <main className="auth-shell"><section className="auth-window"><header className="auth-titlebar"><h1 className="auth-titlebar__heading">OAuth — experimental</h1><nav className="auth-language" aria-label={pt?'Idioma':'Language'}><button type="button" aria-label="Português" aria-pressed={pt} onClick={()=>change('pt')}>PT</button><span aria-hidden="true">/</span><button type="button" aria-label="English" aria-pressed={!pt} onClick={()=>change('en')}>EN</button></nav></header><div className="auth-content"><div className="auth-success">{failed?<><p role="alert">{pt?'Não foi possível concluir a autenticação de teste.':'Unable to complete test authentication.'}</p><button type="button" onClick={returnToApp}>{pt?'Voltar':'Back'}</button></>:<p role="status">{pt?'Verificando sessão de teste...':'Verifying test session...'}</p>}</div></div></section></main>
}
