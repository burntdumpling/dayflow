import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import {
  authApi, categoriesApi, entriesApi, quickNotesApi, session, settingsApi, sharedApi, tagsApi,
  type Category, type Entry, type EntryInputByType, type EntryListParams, type EntryPatch,
  type EntryType, type ID, type Permission, type QuickNote, type Settings, type ShareInput, type Tag,
} from '@/api'
import { toast } from '@/lib/toast'

export const qk = {
  me: ['me'] as const,
  categories: ['categories'] as const,
  tags: ['tags'] as const,
  quickNotes: ['quick-notes'] as const,
  shared: ['shared'] as const,
  settings: ['settings'] as const,
  entries: ['entries'] as const,
  list: (params: EntryListParams) => ['entries', 'list', params] as const,
  detail: (id: ID) => ['entries', 'detail', id] as const,
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Не удалось выполнить действие')

/* ---------- Пользователь и настройки ---------- */

export function useMe() {
  return useQuery({ queryKey: qk.me, queryFn: ({ signal }) => authApi.me(signal), enabled: !!session.getToken(), staleTime: Infinity })
}

export function useSettings() {
  return useQuery({ queryKey: qk.settings, queryFn: ({ signal }) => settingsApi.get(signal), staleTime: Infinity })
}

export function useUpdateSettings() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (patch: Partial<Settings>) => settingsApi.update(patch),
    onMutate: (patch) => qc.setQueryData<Settings>(qk.settings, (s) => (s ? { ...s, ...patch } : s)),
    onError: (e) => {
      toast(errorText(e))
      void qc.invalidateQueries({ queryKey: qk.settings })
    },
  })
}

/* ---------- Категории и теги ---------- */

export function useCategories() {
  return useQuery({ queryKey: qk.categories, queryFn: ({ signal }) => categoriesApi.list(signal), staleTime: 60_000 })
}

export function useTags() {
  return useQuery({ queryKey: qk.tags, queryFn: ({ signal }) => tagsApi.list(signal), staleTime: 60_000 })
}

/** Справочники с быстрым поиском по идентификатору. */
export function useTaxonomy() {
  const categories = useCategories()
  const tags = useTags()
  return useMemo(() => {
    const cats = categories.data ?? []
    const tgs = tags.data ?? []
    const catMap = new Map(cats.map((c) => [c.id, c]))
    const tagMap = new Map(tgs.map((t) => [t.id, t]))
    return {
      categories: cats,
      tags: tgs,
      isLoading: categories.isLoading || tags.isLoading,
      categoryName: (id: ID | null) => (id ? (catMap.get(id)?.name ?? '') : ''),
      tagsOf: (ids: ID[]) => ids.map((id) => tagMap.get(id)).filter((t): t is Tag => !!t),
    }
  }, [categories.data, tags.data, categories.isLoading, tags.isLoading])
}

export function useCategoryMutations() {
  const qc = useQueryClient()
  const refresh = () => qc.invalidateQueries({ queryKey: qk.categories })
  const create = useMutation({ mutationFn: categoriesApi.create, onSuccess: refresh })
  const update = useMutation({
    mutationFn: ({ id, ...patch }: { id: ID } & Partial<Pick<Category, 'name' | 'color'>>) => categoriesApi.update(id, patch),
    onMutate: ({ id, ...patch }) =>
      qc.setQueryData<Category[]>(qk.categories, (list) => list?.map((c) => (c.id === id ? { ...c, ...patch } : c))),
    onError: (e) => {
      toast(errorText(e))
      void refresh()
    },
  })
  const remove = useMutation({
    mutationFn: (id: ID) => categoriesApi.remove(id),
    onSuccess: () => {
      void refresh()
      void qc.invalidateQueries({ queryKey: qk.entries })
    },
    onError: (e) => toast(errorText(e)),
  })
  return { create, update, remove }
}

export function useTagMutations() {
  const qc = useQueryClient()
  const refresh = () => qc.invalidateQueries({ queryKey: qk.tags })
  const create = useMutation({ mutationFn: tagsApi.create, onSuccess: refresh })
  const remove = useMutation({
    mutationFn: (id: ID) => tagsApi.remove(id),
    onSuccess: () => {
      void refresh()
      void qc.invalidateQueries({ queryKey: qk.entries })
    },
    onError: (e) => toast(errorText(e)),
  })
  return { create, remove }
}

/* ---------- Записи ---------- */

/** Активные (или с иным статусом) записи одного типа. */
export function useEntries<T extends EntryType>(
  type: T,
  params: Omit<EntryListParams, 'type'> = {},
  options: { keepPrevious?: boolean } = {},
) {
  const full: EntryListParams = { status: 'active', ...params }
  return useQuery({
    queryKey: qk.list({ ...full, type }),
    queryFn: ({ signal }) => entriesApi.listOf(type, full, signal),
    placeholderData: options.keepPrevious ? (prev) => prev : undefined,
  })
}

/** Записи всех типов: поиск, категория, архив, корзина. */
export function useAllEntries(params: EntryListParams = {}, options: { keepPrevious?: boolean } = {}) {
  const full: EntryListParams = { status: 'active', ...params }
  return useQuery({
    queryKey: qk.list(full),
    queryFn: ({ signal }) => entriesApi.list(full, signal),
    placeholderData: options.keepPrevious ? (prev) => prev : undefined,
  })
}

export function useEntry<T extends EntryType>(type: T, id: ID | undefined) {
  return useQuery({
    queryKey: qk.detail(id ?? ''),
    queryFn: ({ signal }) => entriesApi.get(type, id as ID, signal),
    enabled: !!id,
    retry: (count, error) => !(error instanceof Error && 'status' in error && error.status === 404) && count < 2,
  })
}

/** Применяет изменение ко всем закешированным спискам и карточкам записи. */
export function patchEntryCache(qc: QueryClient, id: ID, patch: Partial<Entry>) {
  qc.setQueriesData<Entry[] | Entry>({ queryKey: qk.entries }, (data) => {
    if (!data) return data
    if (Array.isArray(data)) {
      if (!data.some((e) => e.id === id)) return data
      if (patch.status) return data.filter((e) => e.id !== id)
      return data.map((e) => (e.id === id ? ({ ...e, ...patch } as Entry) : e))
    }
    return data.id === id ? ({ ...data, ...patch } as Entry) : data
  })
}

type CreateVars = { [T in EntryType]: { type: T; input: EntryInputByType[T] } }[EntryType]

export function useCreateEntry() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (vars: CreateVars): Promise<Entry> => entriesApi.create(vars.type, vars.input as never),
    onSuccess: (entry) => {
      void qc.invalidateQueries({queryKey: ['reminders']})
      qc.setQueryData(qk.detail(entry.id), entry)
      return qc.invalidateQueries({ queryKey: ['entries', 'list'] })
    },
    onError: (e) => toast(errorText(e)),
  })
}

interface UpdateVars {
  type: EntryType
  id: ID
  patch: EntryPatch
}

/** Мгновенное (оптимистичное) изменение записи. */
export function useUpdateEntry() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ type, id, patch }: UpdateVars) => entriesApi.update(type, id, patch),
    onMutate: async ({ id, patch }) => {
      await qc.cancelQueries({ queryKey: qk.entries })
      patchEntryCache(qc, id, patch as Partial<Entry>)
    },
    onSuccess: (entry, { patch }) => {
      void qc.invalidateQueries({queryKey: ['reminders']})
      if ('date' in patch || 'dueDate' in patch || 'status' in patch || 'noteId' in patch) return qc.invalidateQueries({ queryKey: qk.entries })
      qc.setQueryData(qk.detail(entry.id), entry)
    },
    onError: (e) => {
      toast(errorText(e))
      void qc.invalidateQueries({ queryKey: qk.entries })
    },
  })
}

export function useDeleteEntry() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ type, id }: { type: EntryType; id: ID }) => entriesApi.remove(type, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.entries }),
    onError: (e) => toast(errorText(e)),
  })
}

export function useEmptyTrash() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => entriesApi.emptyTrash(),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.entries }),
    onError: (e) => toast(errorText(e)),
  })
}

export type SaveState = 'saved' | 'saving' | 'offline'

/**
 * Автосохранение: правка сразу попадает в кеш, а на сервер уходит одним
 * PATCH-запросом после паузы во вводе.
 */
export function useAutosave<T extends EntryType>(type: T, id: ID | undefined, delayMs = 600) {
  const qc = useQueryClient()
  const [state, setState] = useState<SaveState>('saved')
  const pending = useRef<EntryPatch<T>>({})
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const target = useRef({ type, id })
  target.current = { type, id }

  const flush = useCallback(async () => {
    clearTimeout(timer.current)
    const { type: t, id: entryId } = target.current
    const patch = pending.current
    if (!entryId || Object.keys(patch).length === 0) return
    pending.current = {}
    try {
      await entriesApi.update(t, entryId, patch)
      void qc.invalidateQueries({queryKey: ['reminders']})
      if (Object.keys(pending.current).length === 0) setState('saved')
    } catch {
      pending.current = { ...patch, ...pending.current }
      setState('offline')
    }
  }, [])

  const save = useCallback(
    (patch: EntryPatch<T>) => {
      if (!id) return
      void qc.cancelQueries({ queryKey: qk.entries })
      patchEntryCache(qc, id, { ...patch, updatedAt: new Date().toISOString() } as Partial<Entry>)
      pending.current = { ...pending.current, ...patch }
      setState('saving')
      clearTimeout(timer.current)
      timer.current = setTimeout(() => void flush(), delayMs)
    },
    [qc, id, delayMs, flush],
  )

  // При смене записи или уходе со страницы досылаем несохранённое.
  useEffect(() => {
    setState('saved')
    return () => {
      const patch = pending.current
      clearTimeout(timer.current)
      if (id && Object.keys(patch).length) {
        pending.current = {}
        void entriesApi.update(type, id, patch).then(() => qc.invalidateQueries({queryKey: ['reminders']})).catch(() => undefined)
      }
    }
  }, [type, id])

  return { save, flush, state }
}

/* ---------- Связи между записями ---------- */

export function useLinkMutations(entryId: ID) {
  const qc = useQueryClient()
  const options = {
    onSuccess: (links: Entry['links']) => {
      patchEntryCache(qc, entryId, { links })
      // У связанной записи связь тоже появилась или исчезла.
      void qc.invalidateQueries({ queryKey: qk.entries })
    },
    onError: (e: unknown) => toast(errorText(e)),
  }
  const add = useMutation({ mutationFn: (targetId: ID) => entriesApi.addLink(entryId, targetId), ...options })
  const remove = useMutation({ mutationFn: (targetId: ID) => entriesApi.removeLink(entryId, targetId), ...options })
  return { add, remove }
}

/* ---------- Совместный доступ ---------- */

export function useShareMutations(entryId: ID) {
  const qc = useQueryClient()
  const apply = (shares: Entry['shares']) => patchEntryCache(qc, entryId, { shares })
  const add = useMutation({ mutationFn: (input: ShareInput) => entriesApi.addShare(entryId, input), onSuccess: apply })
  const update = useMutation({
    mutationFn: ({ email, permission }: { email: string; permission: Permission }) =>
      entriesApi.updateShare(entryId, email, permission),
    onSuccess: apply,
    onError: (e) => toast(errorText(e)),
  })
  const remove = useMutation({
    mutationFn: (email: string) => entriesApi.removeShare(entryId, email),
    onSuccess: apply,
    onError: (e) => toast(errorText(e)),
  })
  return { add, update, remove }
}

/* ---------- Быстрые заметки и «Доступные мне» ---------- */

export function useQuickNotes() {
  return useQuery({ queryKey: qk.quickNotes, queryFn: ({ signal }) => quickNotesApi.list(signal) })
}

export function useQuickNoteMutations() {
  const qc = useQueryClient()
  const refresh = () => qc.invalidateQueries({ queryKey: qk.quickNotes })
  const onError = (e: unknown) => toast(errorText(e))
  const create = useMutation({ mutationFn: (text: string) => quickNotesApi.create({ text }), onSuccess: refresh, onError })
  const update = useMutation({
    mutationFn: ({ id, ...patch }: { id: ID } & Partial<Pick<QuickNote, 'categoryId' | 'tagId' | 'date'>>) =>
      quickNotesApi.update(id, patch),
    onMutate: ({ id, ...patch }) =>
      qc.setQueryData<QuickNote[]>(qk.quickNotes, (list) => list?.map((q) => (q.id === id ? { ...q, ...patch } : q))),
    onError,
  })
  const remove = useMutation({ mutationFn: (id: ID) => quickNotesApi.remove(id), onSuccess: refresh, onError })
  const convert = useMutation({
    mutationFn: ({ id, type }: { id: ID; type: EntryType }) => quickNotesApi.convert(id, { type }),
    onSuccess: () => {
      void refresh()
      void qc.invalidateQueries({ queryKey: qk.entries })
    },
    onError,
  })
  return { create, update, remove, convert }
}

export function useShared() {
  return useQuery({ queryKey: qk.shared, queryFn: ({ signal }) => sharedApi.list(signal) })
}
