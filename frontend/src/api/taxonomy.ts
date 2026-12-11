import { http } from './client'
import type { Category, ID, Tag, TagColor } from './types'

export const categoriesApi = {
  list: (signal?: AbortSignal) => http<Category[]>('/categories', { signal }),
  create: (input: { name: string; color?: TagColor }) => http<Category>('/categories', { method: 'POST', body: input }),
  update: (id: ID, patch: Partial<Pick<Category, 'name' | 'color'>>) =>
    http<Category>(`/categories/${id}`, { method: 'PATCH', body: patch }),
  remove: (id: ID) => http<void>(`/categories/${id}`, { method: 'DELETE' }),
}

export const tagsApi = {
  list: (signal?: AbortSignal) => http<Tag[]>('/tags', { signal }),
  create: (input: { name: string; color?: TagColor }) => http<Tag>('/tags', { method: 'POST', body: input }),
  remove: (id: ID) => http<void>(`/tags/${id}`, { method: 'DELETE' }),
}
