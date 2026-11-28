// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { LocalGoogleSignIn } from './LocalGoogleSignIn'
const mocks=vi.hoisted(()=>({enabled:vi.fn(),prepare:vi.fn()}))
vi.mock('./lib/oauthLocal',()=>({oauthPreviewEnabled:mocks.enabled,prepareGoogleOAuth:mocks.prepare}))
beforeEach(()=>{vi.resetAllMocks();mocks.prepare.mockResolvedValue('preview')})
afterEach(cleanup)
it('does not display the preview by default',()=>{
 mocks.enabled.mockReturnValue(false)
 render(<LocalGoogleSignIn language="en" working={false} setWorking={vi.fn()}/>);
 expect(screen.queryByRole('button',{name:/Google/i})).toBeNull()
})
it('requires terms and invokes only the local preview, with Portuguese feedback',async()=>{
 mocks.enabled.mockReturnValue(true)
 const setWorking=vi.fn()
 render(<LocalGoogleSignIn language="pt" working={false} setWorking={setWorking}/>);
 const button=screen.getByRole('button',{name:'Prévia: entrar com Google'}) as HTMLButtonElement
 expect(button.disabled).toBe(true)
 fireEvent.click(screen.getByRole('checkbox'))
 expect(button.disabled).toBe(false)
 fireEvent.click(button)
 expect(await screen.findByText('Solicitação PKCE preparada. Redirecionamento bloqueado.')).toBeTruthy()
 expect(mocks.prepare).toHaveBeenCalledExactlyOnceWith(true)
 expect(setWorking).toHaveBeenCalledWith(false)
})
it('signup shares existing acceptance, does not render a duplicate checkbox and uses the same preview',async()=>{
 mocks.enabled.mockReturnValue(true)
 const props={language:'pt' as const,working:false,setWorking:vi.fn()}
 const {rerender}=render(<LocalGoogleSignIn {...props} signupTermsAccepted={false}/>)
 const button=screen.getByRole('button',{name:'Prévia: criar conta com Google'}) as HTMLButtonElement
 expect(screen.queryByRole('checkbox')).toBeNull()
 expect(button.disabled).toBe(true)
 rerender(<LocalGoogleSignIn {...props} signupTermsAccepted={true}/>)
 expect(button.disabled).toBe(false)
 fireEvent.click(button)
 expect(await screen.findByText('Solicitação PKCE preparada. Redirecionamento bloqueado.')).toBeTruthy()
 expect(mocks.prepare).toHaveBeenCalledExactlyOnceWith(true)
})
it('signup English preview remains disabled during work',()=>{
 mocks.enabled.mockReturnValue(true)
 render(<LocalGoogleSignIn language="en" working={true} setWorking={vi.fn()} signupTermsAccepted={true}/>)
 const button=screen.getByRole('button',{name:'Preview: sign up with Google'}) as HTMLButtonElement
 expect(button.disabled).toBe(true)
 fireEvent.click(button)
 expect(mocks.prepare).not.toHaveBeenCalled()
})
it('signup preview remains absent when the feature is disabled',()=>{
 mocks.enabled.mockReturnValue(false)
 render(<LocalGoogleSignIn language="en" working={false} setWorking={vi.fn()} signupTermsAccepted={true}/>)
 expect(screen.queryByRole('button',{name:/Google/i})).toBeNull()
})
