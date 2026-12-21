/**
 * Модели предметной области. Совпадают со схемами Pydantic в backend/app/schemas
 * (там snake_case, в JSON — camelCase через alias-генератор).
 */

export type ID = string
/** Календарная дата YYYY-MM-DD. */
export type ISODate = string
/** Метка времени ISO 8601. */
export type ISODateTime = string
/** Время HH:MM. */
export type Time = string

export type EntryType = 'note' | 'task' | 'event'
export type EntryStatus = 'active' | 'archived' | 'trashed'
export type TagColor = 'gray' | 'brown' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple' | 'pink' | 'red'
export type Permission = 'view' | 'edit'
export type Priority = 'high' | 'medium' | 'low'
export type ParticipantStatus = 'organizer' | 'accepted' | 'pending' | 'declined'
export type CalendarView = 'day' | 'week' | 'month'
export type Access = 'owner' | Permission

export interface User {
  id: ID
  email: string
  name: string
  initials: string
  color: TagColor
  emailVerified: boolean
}

export interface Category {
  id: ID
  name: string
  color: TagColor
}

export interface Tag {
  id: ID
  name: string
  color: TagColor
}

/** Пользователь, которому открыт доступ к записи. */
export interface Share {
  email: string
  name: string
  initials: string
  color: TagColor
  permission: Permission
  since: ISODateTime
}

export interface Participant {
  email: string
  name: string
  initials: string
  color: TagColor
  status: ParticipantStatus
}

/** Краткая ссылка на связанную запись (вычисляется сервером). */
export interface EntryRef {
  id: ID
  type: EntryType
  title: string
  date: ISODate | null
  time: Time | null
}

/** Общие поля заметки, задачи и события. */
export interface EntryBase {
  id: ID
  type: EntryType
  title: string
  categoryId: ID | null
  tagIds: ID[]
  status: EntryStatus
  createdAt: ISODateTime
  updatedAt: ISODateTime
  archivedAt: ISODateTime | null
  trashedAt: ISODateTime | null
  shares: Share[]
  publicLink: boolean
  /** Идентификаторы связанных записей. */
  linkedIds: ID[]
  /** Развёрнутые связи — приходят только в детальном ответе. */
  links?: EntryRef[] | null
  /** Права текущего пользователя: владелец либо уровень совместного доступа. */
  access: Access
}

export interface Note extends EntryBase {
  date: ISODate | null
  type: 'note'
  /** HTML-содержимое редактора. */
  content: string
  /** Текстовый фрагмент для списков (вычисляется сервером). */
  excerpt: string
  pinned: boolean
}

export interface Task extends EntryBase {
  reminders: string[]
  type: 'task'
  done: boolean
  dueDate: ISODate | null
  priority: Priority
  description: string
  noteId: ID | null
}

export interface CalendarEvent extends EntryBase {
  overlaps?: {id: ID; title: string; start: Time; end: Time}[]
  reminders: string[]
  type: 'event'
  date: ISODate
  start: Time
  end: Time
  place: string
  description: string
  participants: Participant[]
}

/** Событие календаря. Псевдоним, чтобы не затенять глобальный DOM-тип Event при импорте по имени. */
export type Event = CalendarEvent

export type Entry = Note | Task | CalendarEvent

export interface EntryByType {
  note: Note
  task: Task
  event: CalendarEvent
}

/** Быстрая заметка из «входящих», ещё не превращённая в запись. */
export interface QuickNote {
  id: ID
  text: string
  createdAt: ISODateTime
  categoryId: ID | null
  tagId: ID | null
  date: ISODate | null
}

/** Запись другого пользователя, к которой открыт доступ. */
export interface SharedEntry {
  id: ID
  type: EntryType
  title: string
  ownerName: string
  ownerEmail: string
  permission: Permission
  sharedAt: ISODateTime
  /** Категория и теги владельца — приходят названиями, а не идентификаторами. */
  categoryName: string | null
  tags: Pick<Tag, 'name' | 'color'>[]
  dueDate: ISODate | null
  date: ISODate | null
  start: Time | null
  end: Time | null
}

export interface Settings {
  calendarView: CalendarView
}

/* ---------- Тела запросов ---------- */

export interface LoginInput {
  email: string
  password: string
  remember: boolean
}
export interface RegisterInput {
  email: string
  password: string
}
export interface ChangePasswordInput {
  currentPassword: string
  newPassword: string
}
export interface AuthResponse {
  token: string
  user: User
}

type Editable<T extends EntryBase, K extends keyof T> = Partial<Pick<T, K | 'title' | 'categoryId' | 'tagIds'>>

export type NoteInput = Editable<Note, 'date' | 'content' | 'pinned'>
export type TaskInput = Editable<Task, 'reminders' | 'done' | 'dueDate' | 'priority' | 'description' | 'noteId'>
export type EventInput = Editable<CalendarEvent, 'reminders' | 'date' | 'start' | 'end' | 'place' | 'description' | 'participants'>

export interface EntryInputByType {
  note: NoteInput
  task: TaskInput
  event: EventInput
}

export type EntryPatch<T extends EntryType = EntryType> = EntryInputByType[T] & {
  status?: EntryStatus
  publicLink?: boolean
}

export interface EntryListParams {
  priority?: Priority
  done?: boolean
  type?: EntryType
  status?: EntryStatus
  categoryId?: ID
  tagIds?: ID[]
  q?: string
  /** Диапазон дат календаря: дата события или срок задачи (включительно). */
  dateFrom?: ISODate
  dateTo?: ISODate
}

export interface ShareInput {
  email: string
  permission: Permission
}

export interface ConvertQuickNoteInput {
  type: EntryType
}
