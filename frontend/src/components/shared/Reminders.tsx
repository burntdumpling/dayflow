import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { http } from '@/api/client'
import { useMe } from '@/hooks/queries'
import { toast } from '@/lib/toast'

export function ReminderEditor({ values, onChange }: { values: string[]; onChange: (times: string[]) => void }) {
  const [draft, setDraft] = useState('')
  return <fieldset className="my-2 flex flex-wrap items-center gap-2"><legend>Напоминания</legend>
    {values.map(time => <button key={time} type="button" onClick={() => onChange(values.filter(t => t !== time))} aria-label={`Удалить напоминание ${new Date(time).toLocaleString('ru')}`}>{new Date(time).toLocaleString('ru')} ×</button>)}
    <input type="datetime-local" aria-label="Время напоминания" value={draft} onChange={e => setDraft(e.target.value)} />
    <button type="button" disabled={!draft} onClick={() => {
      const moment = new Date(draft).getTime()
      if (!Number.isFinite(moment) || moment < Date.now()) {
        toast('Укажите будущее время напоминания')
        return
      }
      onChange([...new Set([...values, new Date(draft).toISOString()])].sort())
      setDraft('')
    }}>Добавить напоминание</button>
    {'Notification' in window && Notification.permission === 'denied' &&
      <span>Напоминания будут показаны только в приложении</span>}
    {'Notification' in window && Notification.permission === 'default' && <button type="button" onClick={() => void Notification.requestPermission()}>Разрешить уведомления браузера</button>}
  </fieldset>
}

interface Schedule { id: string; title: string; reminders: string[] }

export function ReminderDelivery() {
  const user = useMe().data
  const schedule = useQuery({queryKey: ['reminders', user?.id], enabled: !!user, queryFn: () => http<Schedule[]>('/reminders'), refetchInterval: 30000})
  const [alerts, setAlerts] = useState<string[]>([])
  useEffect(() => {
    if (!user || !schedule.data) return
    const key = 'dayflow:delivered:' + user.id
    const check = () => {
      const now = Date.now()
      const seen = new Set<string>(JSON.parse(localStorage.getItem(key) || '[]'))
      const titles: string[] = []
      for (const entry of schedule.data) for (const time of entry.reminders) {
        const id = entry.id + '/' + time
        if (Date.parse(time) > now || seen.has(id)) continue
        seen.add(id)
        titles.push(entry.title || 'Без названия')
        if ('Notification' in window && Notification.permission === 'granted') {
          try { new Notification('Dayflow', {body: entry.title, tag: id}) } catch { /* Уведомление остаётся в приложении. */ }
        }
      }
      if (titles.length) {
        localStorage.setItem(key, JSON.stringify([...seen]))
        setAlerts(previous => [...previous, ...titles])
        toast('Напоминание: ' + titles.join(', '))
      }
    }
    check()
    const timer = window.setInterval(check, 500)
    return () => clearInterval(timer)
  }, [schedule.data, user])
  return alerts.length ? <div role="status" className="fixed bottom-4 right-4 z-50 max-w-xs rounded border bg-bg p-3">Напоминания: {alerts.join(', ')} <button onClick={() => setAlerts([])}>Закрыть</button></div> : null
}
