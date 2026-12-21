const {test} = require('node:test')
const assert = require('node:assert/strict')
const {chromium} = require('playwright')
const base = process.env.BASE || 'https://localhost:8443'
test('P1 and P4 in Chrome', async t => {
  const b = await chromium.launch({channel:'chrome',headless:true})
  t.after(()=>b.close())
  console.log(new Date().toISOString(),b.version())
  const p = await b.newPage({ignoreHTTPSErrors: base === 'https://localhost:8443',locale:'ru-RU',timezoneId:'Europe/Moscow'})
  p.setDefaultTimeout(7500)
  const logins=[], dialogs=[]
  p.on('request',r=>{
    if(r.url().endsWith('/auth/login')) logins.push(r.method())
  })
  let move=false
  p.on('dialog',async d=>{
    dialogs.push(d.message())
    if(move) await d.accept()
    else await d.dismiss()
  })
  await p.goto(base+'/register')
  const submit=p.locator('form button[type=submit]')
  await p.fill('#r-email',`practice-${Date.now()}@example.com`)
  await p.fill('#r-pw','Example01')
  await p.fill('#r-pw2','Example02')
  assert.ok(await submit.isDisabled())
  await p.fill('#r-pw2','Example01')
  const response=p.waitForResponse('**/api/auth/register')
  await submit.click()
  const reg=await response
  assert.equal(reg.status(),201)
  assert.ok((await reg.json()).token)
  await p.waitForURL('**/today')
  await p.reload()
  await p.waitForURL('**/today')
  assert.equal(logins.length,0)
  console.log('P1: mismatch blocked, 201, /today, no login')
  async function create(title,start,end,edit){
    await p.goto(base+'/events/new?date=2027-01-15')
    await p.fill('#e-title',title)
    await p.fill('#e-s',start)
    await p.fill('#e-e',end)
    move=edit
    const saved=p.waitForResponse(r=>r.request().method()==='POST'
      &&r.url().endsWith('/api/entries'))
    await submit.click()
    const result=await saved
    assert.equal(result.status(),201)
    const data=await result.json()
    await p.waitForURL(base+'/events/'+data.id+(edit?'/edit':''))
    return data
  }
  await create('Семинар','10:00','11:00',false)
  assert.equal(dialogs.length,0)
  const second=await create('Встреча','10:15','10:45',false)
  assert.equal(second.overlaps.length,1)
  assert.match(dialogs[0],/Семинар/)
  const third=await create('Доклад','10:30','11:30',true)
  assert.equal(third.overlaps.length,2)
  assert.match(dialogs[1],/Семинар/)
  assert.match(dialogs[1],/Встреча/)
  await p.fill('#e-s','12:00')
  await p.fill('#e-e','13:00')
  const patched=p.waitForResponse(r=>r.request().method()==='PATCH'
    &&r.url().endsWith('/events/'+third.id))
  await submit.click()
  const after=await (await patched).json()
  assert.equal(after.id,third.id)
  assert.deepEqual(after.overlaps,[])
  await p.waitForURL(base+'/events/'+third.id)
  assert.equal(dialogs.length,2)
  console.log('P4: 0/1/2 overlaps, keep, move by PATCH, same id, 0 overlaps')
})
