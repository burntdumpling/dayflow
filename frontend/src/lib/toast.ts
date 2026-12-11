import { useSyncExternalStore } from 'react'

export interface ToastData {
  id: number
  text: string
  /** Кнопка «Отменить». */
  undo?: () => void
  link?: { to: string; label: string }
}

let current: ToastData | null = null
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function toast(text: string, options: Omit<ToastData, 'id' | 'text'> = {}) {
  clearTimeout(timer)
  current = { id: Date.now(), text, ...options }
  emit()
  timer = setTimeout(dismissToast, options.undo || options.link ? 6000 : 5000)
}

export function dismissToast() {
  clearTimeout(timer)
  current = null
  emit()
}

export function useToast() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => current,
  )
}
