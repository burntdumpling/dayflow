import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'

test('calendar: display only server conflicts and edit saved id', () => {
  const read = name => readFileSync(new URL('../src/'+name,import.meta.url),'utf8')
  const src = read('features/calendar/CalendarPage.tsx')
  const start = src.indexOf('if (moveRequested(saved))')
  const stop = src.indexOf('else toast(', start)
  assert.ok(start > 0 && stop > start)
  const js = stripTypeScriptTypes(read('lib/conflicts.ts')
    .replace(/^import type .*$/m,'').replace('export ','') +
    '\nfunction run(saved){' + src.slice(start,stop) + '}')
  const overlaps = ['А','Б'].map(title=>({title,start:'09:00',end:'10:15'}))
  for (const answer of [true,false]) {
    const prompts = [], paths = []
    const run = Function('window','navigate',js+';return run')({
      confirm(text){ prompts.push(text); return answer }
    }, path=>paths.push(path))
    run({type:'event',id:'x',overlaps:[]})
    run({type:'event',id:'x',overlaps})
    assert.equal(prompts.length,1)
    assert.deepEqual(prompts[0].split('\n').slice(1,-1),
      ['09:00–10:15 А','09:00–10:15 Б'])
    assert.deepEqual(paths,answer?['/events/x/edit']:[])
  }
})
