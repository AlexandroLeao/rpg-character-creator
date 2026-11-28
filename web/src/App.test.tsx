// @vitest-environment jsdom

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import {
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react'

import App from './App'

// Exercise the legacy interface independently of hosted QA build variables.
// The release suite below separately exercises CAPTCHA and release consent.
vi.hoisted(() => {
  vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '')
  vi.stubEnv('VITE_AF10_RELEASE_REVIEW', 'false')
  vi.stubEnv('VITE_AF10_GOOGLE_OAUTH', 'false')
  vi.stubEnv('VITE_AF10_BROKER_LAB', 'false')
  vi.stubEnv('VITE_AF10_PERSISTENT_LAB', 'false')
})

const mocks = vi.hoisted(() => ({
  onAuthStateChange: vi.fn(),
  signUpWithEmail: vi.fn(),
  signInWithEmail: vi.fn(),
  sendPasswordReset: vi.fn(),
  verifyPasswordRecoveryCode: vi.fn(),
  verifyPasswordRecoveryToken: vi.fn(),
  isRecoveryRateLimited: vi.fn(),
  updatePassword: vi.fn(),
  signOut: vi.fn(),
}))

vi.mock('./lib/supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: mocks.onAuthStateChange,
    },
  },
}))

vi.mock('./lib/auth', () => ({
  signUpWithEmail: mocks.signUpWithEmail,
  signInWithEmail: mocks.signInWithEmail,
  sendPasswordReset: mocks.sendPasswordReset,
  verifyPasswordRecoveryCode: mocks.verifyPasswordRecoveryCode,
  verifyPasswordRecoveryToken: mocks.verifyPasswordRecoveryToken,
  isRecoveryRateLimited: mocks.isRecoveryRateLimited,
  updatePassword: mocks.updatePassword,
  signOut: mocks.signOut,
}))

describe('Authentication interface', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    mocks.isRecoveryRateLimited.mockImplementation(
      (error: { status?: number }) => error?.status === 429,
    )

    window.localStorage.removeItem(
      'adventure-files-language',
    )

    vi.stubGlobal('matchMedia', () => ({
      matches: true,
    }))

    window.history.replaceState(null, '', '/')

    mocks.onAuthStateChange.mockImplementation(
      (
        callback: (
          event: string,
          session: null,
        ) => void,
      ) => {
        callback('INITIAL_SESSION', null)

        return {
          data: {
            subscription: {
              unsubscribe: vi.fn(),
            },
          },
        }
      },
    )
  })

  afterEach(() => {
    cleanup()

    vi.unstubAllGlobals()

    window.history.replaceState(null, '', '/')

    window.localStorage.removeItem(
      'adventure-files-language',
    )
  })

  /*
   * SIGN IN
   */

  it('shows the sign-in screen to guests', () => {
    render(<App />)

    expect(
      screen.getByRole('heading', {
        name: 'ADVENTURE FILES',
      }),
    ).toBeTruthy()

    fireEvent.click(
      screen.getByRole('button', {
        name: 'PRESS START',
      }),
    )

    expect(
      screen.getByRole('heading', {
        name: 'Sign In',
      }),
    ).toBeTruthy()

    expect(
      screen.getByLabelText('Email'),
    ).toBeTruthy()

    expect(
      screen.getByLabelText('Password'),
    ).toBeTruthy()

    expect(
      screen.getByRole('button', {
        name: 'Sign In',
      }),
    ).toBeTruthy()

    expect(
      screen.getByRole('button', {
        name: 'Create Account',
      }),
    ).toBeTruthy()
  })

  /*
   * REGISTRATION VALIDATION
   */

  it('asks only for email and password credentials in both languages', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'PRESS START' }))
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }))

    expect(screen.queryByLabelText('Display Name')).toBeNull()
    expect(screen.getByLabelText('Email')).toBeTruthy()
    expect(screen.getByLabelText('Password')).toBeTruthy()
    expect(screen.getByLabelText('Confirm Password')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Português' }))
    expect(screen.queryByLabelText('Nome de Exibição')).toBeNull()
    expect(screen.getByLabelText('Email')).toBeTruthy()
    expect(screen.getByLabelText('Senha')).toBeTruthy()
    expect(screen.getByLabelText('Confirmar Senha')).toBeTruthy()
  })

  it('prevents registration when passwords do not match', async () => {
    render(<App />)

    fireEvent.click(
      screen.getByRole('button', {
        name: 'PRESS START',
      }),
    )

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Create Account',
      }),
    )

    fireEvent.change(
      screen.getByLabelText('Email'),
      {
        target: {
          value: 'adventurer@example.com',
        },
      },
    )

    fireEvent.change(
      screen.getByLabelText('Password'),
      {
        target: {
          value: 'LongPassword123!',
        },
      },
    )

    fireEvent.change(
      screen.getByLabelText('Confirm Password'),
      {
        target: {
          value: 'DifferentPassword123!',
        },
      },
    )

    fireEvent.click(
      screen.getByRole('checkbox', {
        name: /I accept the Terms of Use/i,
      }),
    )

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Create Account',
      }),
    )

    expect(
      await screen.findByRole('alert'),
    ).toHaveProperty(
      'textContent',
      'Passwords do not match.',
    )

    expect(
      mocks.signUpWithEmail,
    ).not.toHaveBeenCalled()
  })


  it('matches the configured Supabase 15-character password minimum', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'PRESS START' }))
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }))
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'adventurer@example.com' },
    })
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'Password123456' },
    })
    fireEvent.change(screen.getByLabelText('Confirm Password'), {
      target: { value: 'Password123456' },
    })
    fireEvent.click(screen.getByRole('checkbox', {
      name: /I accept the Terms of Use/i,
    }))
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }))
    expect(screen.getByRole('alert').textContent).toBe(
      'Password must contain at least 15 characters.',
    )
    expect(mocks.signUpWithEmail).not.toHaveBeenCalled()
  })

  it('requires an explicit terms acceptance before account creation and resets it on navigation', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'PRESS START' }))
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }))

    const checkbox = screen.getByRole('checkbox', {
      name: /I accept the Terms of Use/i,
    }) as HTMLInputElement
    const submit = screen.getByRole('button', {
      name: 'Create Account',
    }) as HTMLButtonElement

    expect(checkbox.checked).toBe(false)
    expect(submit.disabled).toBe(true)
    expect(mocks.signUpWithEmail).not.toHaveBeenCalled()

    fireEvent.click(checkbox)
    expect(checkbox.checked).toBe(true)
    expect(submit.disabled).toBe(false)

    fireEvent.click(screen.getByRole('button', { name: 'Back to Sign In' }))
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }))

    expect((screen.getByRole('checkbox', {
      name: /I accept the Terms of Use/i,
    }) as HTMLInputElement).checked).toBe(false)
    expect((screen.getByRole('button', {
      name: 'Create Account',
    }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('rejects a programmatic signup submit without terms acceptance', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'PRESS START' }))
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }))

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'adventurer@example.com' },
    })
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'LongPassword123!' },
    })
    fireEvent.change(screen.getByLabelText('Confirm Password'), {
      target: { value: 'LongPassword123!' },
    })

    const form = screen.getByRole('button', {
      name: 'Create Account',
    }).closest('form')
    expect(form).toBeTruthy()
    fireEvent.submit(form!)

    expect(screen.getByRole('alert').textContent).toBe(
      'Accept the Terms of Use to create your account.',
    )
    expect(mocks.signUpWithEmail).not.toHaveBeenCalled()
  })

  it('makes the Portuguese terms and privacy notice readable within signup', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'PRESS START' }))
    fireEvent.click(screen.getByRole('button', { name: 'Português' }))
    expect(document.documentElement.lang).toBe('pt-BR')
    fireEvent.click(screen.getByRole('button', { name: 'Criar Conta' }))

    const summary = screen.getByText('LER TERMOS E PRIVACIDADE')
    const details = summary.closest('details') as HTMLDetailsElement
    expect(details).toBeTruthy()
    fireEvent.click(summary)
    expect(details.open).toBe(true)
    expect(screen.getByText('TERMOS DE USO')).toBeTruthy()
    expect(screen.getByText('AVISO DE PRIVACIDADE')).toBeTruthy()
    expect(screen.getByRole('link', {
      name: 'adventurefiles.suporte@gmail.com',
    }).getAttribute('href')).toBe('mailto:adventurefiles.suporte@gmail.com')

    const checkbox = screen.getByRole('checkbox', {
      name: /Aceito os Termos de Uso/i,
    }) as HTMLInputElement
    expect(checkbox.checked).toBe(false)
    fireEvent.click(checkbox)
    expect(checkbox.checked).toBe(true)
  })

  it('submits a valid signup after accepting terms', async () => {
    mocks.signUpWithEmail.mockResolvedValue({ error: null })
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'PRESS START' }))
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }))

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'adventurer@example.com' },
    })
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'LongPassword123!' },
    })
    fireEvent.change(screen.getByLabelText('Confirm Password'), {
      target: { value: 'LongPassword123!' },
    })
    fireEvent.click(screen.getByRole('checkbox', {
      name: /I accept the Terms of Use/i,
    }))
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }))

    expect(await screen.findByText(
      /If registration is available for this email/i,
    )).toBeTruthy()
    expect(mocks.signUpWithEmail).toHaveBeenCalledWith(
      'adventurer@example.com',
      'LongPassword123!',
      undefined,
    )
  })

  /*
   * PASSWORD RECOVERY
   */

  it('uses compact Portuguese recovery labels without changing other screens', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'PRESS START' }))
    fireEvent.click(screen.getByRole('button', { name: 'Português' }))
    fireEvent.click(screen.getByRole('button', { name: 'Esqueceu a Senha?' }))

    expect(screen.getByRole('button', { name: 'Voltar' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Conferir Código' })).toBeNull()
    expect(document.querySelector('.auth-window--recovery')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }))
    expect(screen.getByRole('heading', { name: 'Entrar' })).toBeTruthy()
    expect(document.querySelector('.auth-window--recovery')).toBeNull()
  })

  it('shows a neutral password recovery message', async () => {
    mocks.sendPasswordReset.mockResolvedValue({
      error: null,
    })

    render(<App />)

    fireEvent.click(
      screen.getByRole('button', {
        name: 'PRESS START',
      }),
    )

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Forgot Password?',
      }),
    )

    fireEvent.change(
      screen.getByLabelText('Email'),
      {
        target: {
          value: 'adventurer@example.com',
        },
      },
    )

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Send Recovery Email',
      }),
    )

    expect(
      await screen.findByText(
        /If registered, check your email and open the recovery link/i,
      ),
    ).toBeTruthy()

    expect(
      mocks.sendPasswordReset,
    ).toHaveBeenCalledWith(
      'adventurer@example.com',
      undefined,
    )

    expect(
      screen.getByRole('heading', {
        name: 'Check Your Email',
      }),
    ).toBeTruthy()
    expect(screen.queryByLabelText('Recovery Code')).toBeNull()
    expect(screen.queryByLabelText('New Password')).toBeNull()
  })

  it('shows a meaningful rate-limit error without revealing account existence', async () => {
    mocks.sendPasswordReset.mockResolvedValue({
      error: { status: 429, code: 'over_email_send_rate_limit' },
    })

    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'PRESS START' }))
    fireEvent.click(screen.getByRole('button', { name: 'Forgot Password?' }))
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'adventurer@example.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send Recovery Email' }))

    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      expect.stringContaining('Too many recovery attempts'),
    )
    expect(screen.getByRole('heading', { name: 'Recover Password' })).toBeTruthy()
  })

  it('opens the password form only after a single-use recovery link is verified', async () => {
    const verifiedSession = {
      access_token: 'verified-access-token',
      user: { id: 'account-a', email: 'adventurer@example.com' },
    }
    mocks.verifyPasswordRecoveryToken.mockResolvedValue({
      data: { session: verifiedSession, user: verifiedSession.user },
      error: null,
    })
    window.history.replaceState(null, '', '/reset-password?type=recovery&token_hash=proof')
    render(<App />)
    expect(await screen.findByLabelText('New Password')).toBeTruthy()
    expect(mocks.verifyPasswordRecoveryToken).toHaveBeenCalledExactlyOnceWith('proof')
    expect(window.location.search).toBe('')
    expect(screen.getByText('adventurer@example.com')).toBeTruthy()
    expect(screen.queryByLabelText('Recovery Code')).toBeNull()
    expect(mocks.updatePassword).not.toHaveBeenCalled()
  })

  it('rejects an invalid or expired recovery token', async () => {
    mocks.verifyPasswordRecoveryToken.mockResolvedValue({ data: { session: null }, error: new Error('expired') })
    window.history.replaceState(null, '', '/reset-password?type=recovery&token_hash=expired')
    render(<App />)
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', expect.stringContaining('Your recovery link could not be verified.'))
    expect(screen.queryByLabelText('New Password')).toBeNull()
    expect(mocks.updatePassword).not.toHaveBeenCalled()
  })

  it('rejects a direct recovery route without a verified link', async () => {
    window.history.replaceState(null, '', '/reset-password')
    render(<App />)
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', expect.stringContaining('Your recovery link could not be verified.'))
    expect(screen.queryByLabelText('Recovery Code')).toBeNull()
    expect(screen.queryByLabelText('New Password')).toBeNull()
    expect(mocks.updatePassword).not.toHaveBeenCalled()
  })

  it('still rejects unverified legacy recovery links', async () => {
    window.history.replaceState(
      null,
      '',
      '/reset-password?code=unverified-old-link',
    )

    render(<App />)

    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      expect.stringContaining('Your recovery link could not be verified.'),
    )
    expect(screen.getByRole('button', { name: 'Request a New Link' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'I Have a Recovery Code' })).toBeNull()
    expect(mocks.updatePassword).not.toHaveBeenCalled()
  })

  /*
   * LANGUAGE SELECTION
   */

  it('switches the authentication interface to Portuguese', () => {
    render(<App />)

    fireEvent.click(
      screen.getByRole('button', {
        name: 'PRESS START',
      }),
    )

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Português',
      }),
    )

    expect(
      screen.getByRole('heading', {
        name: 'Entrar',
      }),
    ).toBeTruthy()

    expect(
      screen.getByLabelText('Senha'),
    ).toBeTruthy()

    expect(
      screen.getByRole('button', {
        name: 'Criar Conta',
      }),
    ).toBeTruthy()

    expect(
      window.localStorage.getItem(
        'adventure-files-language',
      ),
    ).toBe('pt')

    expect(
      screen
        .getByRole('button', {
          name: 'Português',
        })
        .getAttribute('aria-pressed'),
    ).toBe('true')
  })

  /*
   * LANGUAGE PERSISTENCE
   */

  it('restores the saved language and allows switching back to English', () => {
    window.localStorage.setItem(
      'adventure-files-language',
      'pt',
    )

    render(<App />)

    fireEvent.click(
      screen.getByRole('button', {
        name: 'PRESS START',
      }),
    )

    expect(
      screen.getByRole('heading', {
        name: 'Entrar',
      }),
    ).toBeTruthy()

    fireEvent.click(
      screen.getByRole('button', {
        name: 'English',
      }),
    )

    expect(
      screen.getByRole('heading', {
        name: 'Sign In',
      }),
    ).toBeTruthy()

    expect(
      screen.getByLabelText('Password'),
    ).toBeTruthy()

    expect(
      window.localStorage.getItem(
        'adventure-files-language',
      ),
    ).toBe('en')

    expect(
      screen
        .getByRole('button', {
          name: 'English',
        })
        .getAttribute('aria-pressed'),
    ).toBe('true')
  })
})