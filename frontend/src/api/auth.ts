import { http, httpBlob } from './client'
import type { AuthResponse, ChangePasswordInput, LoginInput, RegisterInput, User } from './types'

export const authApi = {
  login: (input: LoginInput) => http<AuthResponse>('/auth/login', { method: 'POST', body: input }),
  register: (input: RegisterInput) => http<{ email: string; token: string | null; user: User | null }>('/auth/register', { method: 'POST', body: input }),
  resendConfirmation: (email: string) => http<void>('/auth/resend-confirmation', { method: 'POST', body: { email } }),
  confirmEmail: (token: string) => http<User>('/auth/confirm-email', { method: 'POST', body: { token } }),
  requestPasswordReset: (email: string) => http<void>('/auth/password-reset', { method: 'POST', body: { email } }),
  resetPassword: (token: string, newPassword: string) =>
    http<void>('/auth/password-reset/confirm', { method: 'POST', body: { token, newPassword } }),
  me: (signal?: AbortSignal) => http<User>('/auth/me', { signal }),
  logout: () => http<void>('/auth/logout', { method: 'POST' }),
  /** Возвращает новый токен: прежние после смены пароля недействительны. */
  changePassword: (input: ChangePasswordInput) => http<AuthResponse>('/auth/change-password', { method: 'POST', body: input }),
  changeEmail: (email: string, password: string) => http<User>('/auth/change-email', { method: 'POST', body: { email, password } }),
  deleteAccount: (password: string) => http<void>('/auth/delete-account', { method: 'POST', body: { password } }),
  exportData: () => httpBlob('/export'),
}
