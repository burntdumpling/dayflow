import { http } from './client'
import type {
  Entry,
  EntryByType,
  EntryRef,
  EntryInputByType,
  EntryListParams,
  EntryPatch,
  EntryType,
  ID,
  Permission,
  Share,
  ShareInput,
} from './types'

const PATH: Record<EntryType, string> = { note: '/notes', task: '/tasks', event: '/events' }

type ListParams = Omit<EntryListParams, 'type'>

/** Типизированный CRUD одного вида записей: /notes, /tasks, /events. */
function resource<T extends EntryType>(type: T) {
  const base = PATH[type]
  return {
    list: (params: ListParams = {}, signal?: AbortSignal) =>
      http<EntryByType[T][]>(base, { query: { ...params }, signal }),
    get: (id: ID, signal?: AbortSignal) => http<EntryByType[T]>(`${base}/${id}`, { signal }),
    create: (input: EntryInputByType[T]) => http<EntryByType[T]>('/entries', { method: 'POST', body: { ...input, type } }),
    update: (id: ID, patch: EntryPatch<T>) => http<EntryByType[T]>(`${base}/${id}`, { method: 'PATCH', body: patch }),
    remove: (id: ID) => http<void>(`${base}/${id}`, { method: 'DELETE' }),
  }
}

export const notesApi = resource('note')
export const tasksApi = resource('task')
export const eventsApi = resource('event')

const byType = { note: notesApi, task: tasksApi, event: eventsApi }

/** Операции над записями любого типа: общий поиск, архив, корзина, совместный доступ. */
export const entriesApi = {
  list: (params: EntryListParams = {}, signal?: AbortSignal) =>
    http<Entry[]>('/entries', { query: { ...params }, signal }),
  listOf: <T extends EntryType>(type: T, params: ListParams = {}, signal?: AbortSignal) =>
    byType[type].list(params, signal) as Promise<EntryByType[T][]>,
  get: <T extends EntryType>(type: T, id: ID, signal?: AbortSignal) =>
    byType[type].get(id, signal) as Promise<EntryByType[T]>,
  create: <T extends EntryType>(type: T, input: EntryInputByType[T]) =>
    (byType[type].create as (i: EntryInputByType[T]) => Promise<EntryByType[T]>)(input),
  update: <T extends EntryType>(type: T, id: ID, patch: EntryPatch<T>) =>
    (byType[type].update as (id: ID, p: EntryPatch<T>) => Promise<EntryByType[T]>)(id, patch),
  remove: (type: EntryType, id: ID) => byType[type].remove(id),
  emptyTrash: () => http<void>('/entries/trash', { method: 'DELETE' }),

  addLink: (id: ID, targetId: ID) => http<EntryRef[]>(`/entries/${id}/links`, { method: 'POST', body: { targetId } }),
  removeLink: (id: ID, targetId: ID) => http<EntryRef[]>(`/entries/${id}/links/${targetId}`, { method: 'DELETE' }),
  /** Запись по публичной ссылке — без авторизации, только чтение. */
  getPublic: (id: ID, signal?: AbortSignal) => http<Entry>(`/public/${id}`, { signal }),

  addShare: (id: ID, input: ShareInput) => http<Share[]>(`/entries/${id}/shares`, { method: 'POST', body: input }),
  updateShare: (id: ID, email: string, permission: Permission) =>
    http<Share[]>(`/entries/${id}/shares/${encodeURIComponent(email)}`, { method: 'PATCH', body: { permission } }),
  removeShare: (id: ID, email: string) =>
    http<Share[]>(`/entries/${id}/shares/${encodeURIComponent(email)}`, { method: 'DELETE' }),
}
