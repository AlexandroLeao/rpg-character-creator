// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { LocalOAuthCallback } from './LocalOAuthCallback'
const mocks = vi.hoisted(() => ({ reject: vi.fn() }))
vi.mock('./lib/oauthLocal', () => ({ rejectUnapprovedOAuthCallback: mocks.reject }))
beforeEach(() => {
  vi.resetAllMocks()
  window.localStorage.clear()
  window.history.replaceState(null, '', '/auth/callback?code=synthetic-test')
})
afterEach(() => { cleanup(); window.localStorage.clear(); window.history.replaceState(null, '', '/') })
it('rejects the callback and uses the existing English authentication shell', () => {
  const { container } = render(<LocalOAuthCallback />)
  expect(mocks.reject).toHaveBeenCalledExactlyOnceWith(window.location.href)
  expect(screen.getByRole('alert').textContent).toBe('Callback not authorized.')
  expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy()
  expect(container.querySelector('.auth-shell .auth-window .auth-content')).toBeTruthy()
})
it('respects the saved Portuguese language and supports switching', () => {
  window.localStorage.setItem('adventure-files-language', 'pt')
  render(<LocalOAuthCallback />)
  expect(screen.getByRole('alert').textContent).toBe('Callback não autorizado.')
  expect(document.documentElement.lang).toBe('pt-BR')
  fireEvent.click(screen.getByRole('button', { name: 'English' }))
  expect(screen.getByRole('alert').textContent).toBe('Callback not authorized.')
  expect(window.localStorage.getItem('adventure-files-language')).toBe('en')
  expect(mocks.reject).toHaveBeenCalledTimes(1)
})
it('shows only generic failure feedback even when rejection throws', () => {
  mocks.reject.mockImplementation(() => { throw Error('synthetic private detail') })
  render(<LocalOAuthCallback />)
  expect(screen.getByRole('alert').textContent).toBe('Callback not authorized.')
  expect(screen.queryByText('synthetic private detail')).toBeNull()
})
