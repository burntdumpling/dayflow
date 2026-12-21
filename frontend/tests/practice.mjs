import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'

function read(file) {
  return readFileSync(new URL('../src/' + file, import.meta.url), 'utf8')
}
function part(file, start, end) {
  const src = read(file)
  const a = src.indexOf(start), b = src.indexOf(end, a)
  assert.ok(a >= 0 && b > a)
  return src.slice(a, b)
}
function compile(code, args = []) {
  const body = code.replaceAll('export ', '')
  const js = stripTypeScriptTypes(
    'function run(' + args.join(',') + '){\n' + body + '\n}')
  return Function(js + ';return run')()
}
function storage() {
  const m = new Map()
  return { getItem: k => m.get(k) ?? null,
    setItem: (k,v) => m.set(k,v), removeItem: k => m.delete(k) }
}

for (const remember of [true,false]) {
  test(remember ? 'S01' : 'S02', () => {
    const l = storage(), s = storage()
    const init = compile(read('api/session.ts') + '\nreturn session',
      ['localStorage','sessionStorage'])
    const auth = init(l,s)
    auth.setToken('x', remember)
    assert.equal(auth.getToken(), 'x')
    assert.equal(init(l,storage()).getToken(), remember ? 'x' : null)
    auth.clear()
    assert.equal(auth.getToken(), null)
  })
}

const overdue = compile(part('lib/entries.ts','export const isOverdue',
  '/** Краткая') + 'return isOverdue', ['todayISO'])(()=>'2026-12-18')
for (const [id,dueDate,done,expected] of [
  ['L01',null,false,false], ['L02','2026-12-17',false,true],
  ['L03','2026-12-18',false,false], ['L04','2026-12-19',false,false],
  ['L05','2026-12-17',true,false]
]) test(id, () => assert.equal(overdue({done,dueDate}),expected))

const page = 'features/calendar/CalendarPage.tsx'
const period = compile(read('lib/dates.ts') + '\n' +
  part(page,'const monthGridStart','const events = useEntries') +
  part(page,'const shift =', '\n\n') +
  ';shift(dir); return [range.dateFrom,range.dateTo]',
  ['view','date','dir','go'])
for (const [id,view,from,to,forward,back] of [
  ['P','day','2026-12-31','2026-12-31','2027-01-01','2026-12-30'],
  ['W','week','2026-12-28','2027-01-03','2027-01-07','2026-12-24'],
  ['Y','month','2026-11-30','2027-01-10','2027-01-01','2026-11-01']
]) {
  for (const dir of [1,-1]) test(id+(dir===1?'01':'02'), () => {
    let next
    const dates = period(view,'2026-12-31',dir,x=>next=x.date)
    assert.deepEqual(dates,[from,to])
    assert.equal(next,dir===1 ? forward : back)
  })
}

const check = compile(part('components/shared/Reminders.tsx',
  "const key = 'dayflow:delivered:",'const timer ='),
  ['user','schedule','localStorage','window','Notification','toast',
   'setAlerts','Date'])
for (const [id,permission,delta,native] of [
  ['J01','granted',-1,0], ['J02','granted',0,1],
  ['J03','denied',0,0], ['J04','default',0,0],
  ['J05','missing',1,0], ['J06','error',0,0]
]) test(id, () => {
  const mem = storage(), popups = [], messages = []
  let alerts = []
  class Notice {
    static permission = permission==='error' ? 'granted' : permission
    constructor(_,options) {
      if (permission==='error') throw Error()
      popups.push(options.body)
    }
  }
  const win = permission==='missing' ? {} : {Notification:Notice}
  const time = new Date(10000).toISOString()
  const data = [{id:'a',title:'План',reminders:[time]}]
  for (let i=0;i<2;i++) check({id:'u'},{data},mem,win,Notice,
    t=>messages.push(t), f=>alerts=f(alerts),
    {now:()=>10000+delta,parse:Date.parse})
  assert.deepEqual(popups,native ? ['План'] : [])
  assert.deepEqual(alerts,delta<0 ? [] : ['План'])
  assert.deepEqual(messages,delta<0 ? [] : ['Напоминание: План'])
})
