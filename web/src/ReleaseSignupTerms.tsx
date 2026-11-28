import { useRef, useState } from 'react'
import type { Language } from './lib/authTranslations'
import './SignupTerms.css'
const notices = {
  "pt": [
    {
      "heading": "Termos de uso"
    },
    {
      "paragraph": "Adventure Files é uma demonstração gratuita e não comercial de portfólio full stack para criar personagens fictícios de RPG. Não é um jogo jogável."
    },
    {
      "paragraph": "Use um e-mail ao qual você tenha acesso, proteja suas credenciais e não utilize o serviço de forma abusiva ou para conteúdo ilícito."
    },
    {
      "paragraph": "A demonstração utiliza hospedagem e serviços de e-mail gratuitos. A disponibilidade e o tempo de entrega de mensagens podem variar, e o projeto pode receber atualizações. O login Google pode ficar temporariamente indisponível por razões de segurança ou capacidade."
    },
    {
      "heading": "Aviso de privacidade"
    },
    {
      "paragraph": "Conta e autenticação. Você pode usar uma conta com e-mail e senha ou, quando disponível, entrar com sua conta Google. Utilizamos o e-mail, o identificador da conta e dados de autenticação para identificar a conta, verificar o acesso e manter a sessão. O Supabase Auth gerencia as senhas; a aplicação não armazena senhas legíveis. Na autenticação Google, o provedor pode retornar dados básicos de perfil, como nome, imagem de perfil e e-mail, além de identificadores e tokens necessários à autenticação. Não solicitamos acesso ao Gmail, ao Google Drive ou a outros conteúdos da sua conta Google."
    },
    {
      "paragraph": "Segurança. Utilizamos verificações da Cloudflare Turnstile para proteger a autenticação. Dados temporários necessários à transação Google são armazenados de forma criptografada no servidor e a transação tem prazo de validade. O sistema solicita a revogação da autorização temporária Google antes de liberar a sessão; não disponibiliza tokens de acesso Google à interface. O navegador recebe dados da sessão do Adventure Files, mantida pelo Supabase. Em caso de falha ou resultado incerto, dados necessários à reconciliação e à proteção da conta podem permanecer em quarentena até que sua limpeza segura seja possível. O vencimento de uma transação não garante a exclusão imediata desses dados."
    },
    {
      "paragraph": "Registro de aceite. No fluxo Google, registramos o identificador da conta, a versão dos termos e do aviso de privacidade apresentados e a data e hora do primeiro registro de aceite dessa versão. O registro documenta a versão apresentada e é usado no controle de acesso. O aceite dos termos e a ciência deste aviso não substituem autorizações específicas exigidas para outras finalidades."
    },
    {
      "paragraph": "Personagem e exportação. Cada conta pode salvar um personagem fictício e suas escolhas no Supabase. As regras de autenticação e acesso por proprietário protegem a ficha. Os PNGs são gerados no navegador."
    },
    {
      "paragraph": "Provedores. O Supabase fornece autenticação e banco de dados, o Render hospeda a API, a Vercel hospeda o site e um provedor de e-mail envia mensagens de verificação e recuperação. O Google fornece autenticação quando escolhida e a Cloudflare Turnstile realiza verificações de segurança. Esses serviços podem processar dados técnicos necessários à prestação dos serviços e manter registros de acesso e segurança conforme suas próprias políticas. Consulte as políticas de privacidade dos provedores."
    },
    {
      "paragraph": "Recuperação e exclusão. Você pode solicitar recuperação de acesso pelo e-mail verificado da conta. Se criou a conta pelo Google e ainda não tem senha no Adventure Files, utilize o fluxo de recuperação para defini-la antes de solicitar a exclusão. Para excluir a conta, acesse a área autenticada do personagem, confirme a senha e a frase de exclusão e conclua a verificação de segurança quando solicitada. A conta ativa, o personagem vinculado e os registros de aceite associados são removidos do banco de dados da aplicação. Dados temporários necessários à reconciliação, cópias de segurança e registros técnicos dos provedores podem seguir processos de limpeza ou prazos próprios. Não se promete exclusão imediata de todos os dados de terceiros."
    },
    {
      "heading": "Suporte"
    },
    {
      "paragraph": "Para dúvidas ou solicitações sobre sua conta ou seus dados: adventurefiles.suporte@gmail.com."
    }
  ],
  "en": [
    {
      "heading": "Terms of use"
    },
    {
      "paragraph": "Adventure Files is a free, non-commercial full-stack portfolio demonstration for creating fictional RPG characters. It is not a playable game."
    },
    {
      "paragraph": "Use an email address you control, keep your credentials secure, and do not misuse the service or enter unlawful content."
    },
    {
      "paragraph": "The demo uses free hosting and email services. Availability and delivery times may vary, and the project may be updated. Google sign-in may be temporarily unavailable for security or capacity reasons."
    },
    {
      "heading": "Privacy notice"
    },
    {
      "paragraph": "Account and authentication. You may use an email and password account or, when available, sign in with your Google account. We use your email address, account identifier and authentication data to identify your account, verify access and maintain your session. Supabase Auth manages passwords; the application does not store readable passwords. During Google authentication, the provider may return basic profile data, such as your name, profile picture and email address, together with identifiers and tokens needed for authentication. We do not request access to Gmail, Google Drive or other contents of your Google account."
    },
    {
      "paragraph": "Security. We use Cloudflare Turnstile checks to protect authentication. Temporary data needed for the Google transaction is stored encrypted on the server, and the transaction has an expiration period. The system requests revocation of temporary Google authorization before releasing the session; Google access tokens are not exposed to the interface. The browser receives Adventure Files session data, maintained by Supabase. In the event of failure or uncertainty, data needed for reconciliation and account protection may remain quarantined until it can be safely cleared. Transaction expiration does not guarantee immediate deletion of this data."
    },
    {
      "paragraph": "Acknowledgement record. For the Google flow, we record the account identifier, the version of the terms and privacy notice presented, and the date and time of the first recorded acknowledgement of that version. The record documents the version presented and is used for access control. Acceptance of the terms and acknowledgement of this notice do not replace any specific permission required for other purposes."
    },
    {
      "paragraph": "Character and export. One fictional character and its selections may be saved per account in Supabase. Authenticated owner-only rules protect character access. PNG sheets are generated in the browser."
    },
    {
      "paragraph": "Providers. Supabase provides authentication and storage, Render hosts the API, Vercel hosts the website, and an email provider sends verification and recovery messages. Google provides authentication when selected, and Cloudflare Turnstile performs security checks. These services may process technical data needed to provide their services and retain access and security logs under their own policies. Consult the providers' privacy policies."
    },
    {
      "paragraph": "Recovery and deletion. You may request access recovery using your account's verified email address. If you created your account with Google and do not yet have an Adventure Files password, use password recovery to set one before requesting deletion. To delete your account, open the authenticated character area, confirm your password and the deletion phrase, and complete the security verification when requested. The active account, linked character and associated acknowledgement records are removed from the application database. Temporary data needed for reconciliation, provider backups and technical logs may follow separate cleanup processes or retention schedules. Immediate deletion of all third-party data is not promised."
    },
    {
      "heading": "Support"
    },
    {
      "paragraph": "For questions or requests about your account or data: adventurefiles.suporte@gmail.com."
    }
  ]
} as const
function NoticeText({language,privacyOnly=false}:{language:Language;privacyOnly?:boolean}){
 const parts=privacyOnly?notices[language].slice(4):notices[language]
 return <>{parts.map((part,i)=>'heading' in part?<h3 key={i}>{part.heading}</h3>:<p key={i}>{part.paragraph.includes("adventurefiles.suporte@gmail.com")?<>{part.paragraph.split("adventurefiles.suporte@gmail.com")[0]}<a href="mailto:adventurefiles.suporte@gmail.com">adventurefiles.suporte@gmail.com</a>.</>:part.paragraph}</p>)}<p>{import.meta.env.VITE_AF10_PUBLIC_RELEASE==='true'&&import.meta.env.VITE_AF10_PUBLIC_TERMS_VERSION==='af10-terms-v1'?(language==='pt'?'Versão 1 — vigência a partir da publicação.':'Version 1 — effective upon publication.'):(language==='pt'?'Versão candidata — vigência a confirmar.':'Candidate version — effective date to be confirmed.')}</p></>
}
export function ReleasePrivacyPage(){
 const [language,setLanguage]=useState<Language>(()=>['/privacidade','/termos','/sobre'].includes(window.location.pathname)?'pt':'en'),pt=language==='pt'
 const about=['/sobre','/about'].includes(window.location.pathname),allTerms=['/termos','/terms'].includes(window.location.pathname)
 const title=about?(pt?'Sobre Adventure Files':'About Adventure Files'):allTerms?(pt?'Termos de uso e privacidade':'Terms of use and privacy'):(pt?'Privacidade':'Privacy')
 const reader=useRef<HTMLDivElement>(null)
 function changeLanguage(next:Language){setLanguage(next);if(reader.current)reader.current.scrollTop=0}
 return <main className="auth-shell release-public-privacy" lang={pt?'pt-BR':'en'}><section className="auth-window">
 <header className="auth-titlebar"><h1 className="auth-titlebar__heading">{title}</h1><nav className="auth-language" aria-label={pt?'Idioma':'Language'}><button type="button" aria-pressed={pt} onClick={()=>changeLanguage('pt')}>PT</button><button type="button" aria-pressed={!pt} onClick={()=>changeLanguage('en')}>EN</button></nav></header>
 <div ref={reader} className="auth-content release-terms-body" tabIndex={0} role="region" aria-label={title}>
 {about?<><h3>Adventure Files</h3><p>{pt?'Demonstração gratuita de portfólio para criar, personalizar e exportar personagens fictícios de RPG.':'Free portfolio demonstration for creating, customizing and exporting fictional RPG characters.'}</p><p><a href={pt?'/termos':'/terms'}>{pt?'Termos de uso':'Terms of use'}</a></p><p><a href={pt?'/privacidade':'/privacy'}>{pt?'Política de privacidade':'Privacy policy'}</a></p></>:<NoticeText language={language} privacyOnly={!allTerms}/>}
 </div><footer className="release-reader-footer"><a className="release-dialog-action" href="/">{pt?'Voltar ao início':'Back to home'}</a></footer>
 </section></main>
}
export function ReleaseSignupTerms({language,accepted,onAcceptedChange}:{language:Language;accepted:boolean;onAcceptedChange:(v:boolean)=>void}){
 const modal=useRef<HTMLDialogElement>(null),pt=language==='pt'
 const title=pt?'Termos de uso e privacidade':'Terms of use and privacy'
 return <section className="signup-terms release-signup-terms" aria-label={title}>
  <button type="button" className="release-terms-link" onClick={()=>modal.current?.showModal()}>{pt?'Ler termos e privacidade':'Read terms & privacy'}</button>
  <label className="signup-terms__accept"><input type="checkbox" required checked={accepted} onChange={e=>onAcceptedChange(e.target.checked)}/><span>{pt?'Aceito os Termos de Uso e estou ciente do Aviso de Privacidade.':'I accept the Terms of Use and acknowledge the Privacy Notice.'}</span></label>
  <dialog ref={modal} className="release-dialog release-terms-dialog" aria-label={title}>
   <header><strong>{title}</strong><button type="button" onClick={()=>modal.current?.close()} aria-label={pt?'Fechar':'Close'}>×</button></header>
   <div className="release-terms-body" tabIndex={0}><NoticeText language={language}/></div>
   <button type="button" className="release-dialog-action" onClick={()=>modal.current?.close()}>{pt?'Voltar ao cadastro':'Back to sign-up'}</button>
  </dialog>
 </section>
}
