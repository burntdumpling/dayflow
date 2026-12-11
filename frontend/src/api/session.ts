/** Клиентское хранение JWT, полученного от POST /auth/login. */
const KEY = 'organizer:token'

export const session = {
  getToken(): string | null {
    try {
      return localStorage.getItem(KEY) ?? sessionStorage.getItem(KEY)
    } catch {
      return null
    }
  },
  setToken(token: string, remember: boolean) {
    this.clear()
    try {
      ;(remember ? localStorage : sessionStorage).setItem(KEY, token)
    } catch {
      /* хранилище недоступно */
    }
  },
  /** Заменяет токен, сохраняя выбор «запомнить меня» (после смены пароля). */
  replaceToken(token: string) {
    let remembered = true
    try {
      remembered = localStorage.getItem(KEY) !== null
    } catch {
      /* хранилище недоступно */
    }
    this.setToken(token, remembered)
  },
  clear() {
    try {
      localStorage.removeItem(KEY)
      sessionStorage.removeItem(KEY)
    } catch {
      /* хранилище недоступно */
    }
  },
}
