import { http } from './client'
import type { ConvertQuickNoteInput, Entry, ID, QuickNote, Settings, SharedEntry } from './types'

export const quickNotesApi = {
  list: (signal?: AbortSignal) => http<QuickNote[]>('/quick-notes', { signal }),
  create: (input: { text: string }) => http<QuickNote>('/quick-notes', { method: 'POST', body: input }),
  update: (id: ID, patch: Partial<Pick<QuickNote, 'categoryId' | 'tagId' | 'date' | 'text'>>) =>
    http<QuickNote>(`/quick-notes/${id}`, { method: 'PATCH', body: patch }),
  remove: (id: ID) => http<void>(`/quick-notes/${id}`, { method: 'DELETE' }),
  /** Превращает быструю заметку в задачу, заметку или событие. */
  convert: (id: ID, input: ConvertQuickNoteInput) =>
    http<Entry>(`/quick-notes/${id}/convert`, { method: 'POST', body: input }),
}

export const sharedApi = {
  list: (signal?: AbortSignal) => http<SharedEntry[]>('/shared', { signal }),
}

export const settingsApi = {
  get: (signal?: AbortSignal) => http<Settings>('/settings', { signal }),
  update: (patch: Partial<Settings>) => http<Settings>('/settings', { method: 'PATCH', body: patch }),
}
