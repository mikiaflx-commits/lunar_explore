import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'

const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
  const page=await browser.newPage({viewport:{width:1152,height:720},hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  // Keep input events native. Step only the game clock and skip GPU draws.
  await page.addInitScript(()=>{
    const queue=[]
    let now
    window.requestAnimationFrame=cb=>queue.push(cb)
    window.tick=dt=>{
      now=(now||performance.now())+dt*1000
      for(const cb of queue.splice(0))cb(now)
    }
    for(const name of ['drawElements','drawArrays','drawArraysInstanced','drawElementsInstanced','clear'])
      WebGL2RenderingContext.prototype[name]=()=>{}
  })
  await page.goto(pathToFileURL(resolve(process.argv[2]||'dist/月面回声.html')).href)
  const tick=(dt=.03)=>page.evaluate(t=>window.tick(t),dt)
  const key=k=>page.keyboard.press(k)
  const click=sel=>page.locator(sel).first().click()
  const heading=()=>page.evaluate(()=>document.querySelector('#compass').toDataURL())
  const cursor=sel=>page.locator(sel).first().evaluate(el=>getComputedStyle(el).cursor)
  const checkTurn=async(x,where)=>{
    const before=await heading()
    await page.mouse.move(x,353)
    await tick()
    assert.ok(await heading()!==before,'One mouse movement should turn the camera '+where)
  }
  const lock=async active=>{
    await page.waitForFunction(want=>(document.pointerLockElement===document.querySelector('#world'))===want,active,{polling:25,timeout:3000})
  }
  await tick()
  for(const lang of ['en','zh']){
    await click('[data-lang="'+lang+'"]')
    assert.equal(await page.getAttribute('#world','title'),null)
    assert.match(await page.getAttribute('#world','aria-label'),lang==='en'?/WASD to move/:/鼠标转向/)
  }
  await click('#launch');await tick();await key('Space');await tick()
  assert.equal(await cursor('#world'),'none')
  await checkTurn(570,'on entry')
  await key('v');await tick()
  assert.equal(await page.locator('#cross').count(),0)
  await key('Escape')
  assert.equal(await cursor('#panel button'),'pointer')
  const paused=await heading()
  await page.mouse.move(520,353);await key('Escape');await tick()
  assert.ok(await heading()===paused,'Moving the menu pointer should not turn the camera')
  await checkTurn(550,'after closing pause')
  await key('m');await click('#panel [data-act="close"]')
  await checkTurn(585,'after clicking map close')
  await key('t');await tick()
  assert.equal(await cursor('#scope'),'crosshair')
  await key('Escape');await checkTurn(617,'after leaving dish practice')

  await key('r');await page.keyboard.down('w');await tick(.27);await page.keyboard.up('w')
  assert.match(await page.innerText('#interact'),/驾驶月球车/)
  await page.mouse.click(617,353);await tick();await lock(true)
  assert.match(await page.innerText('#interact'),/下车/)
  await checkTurn(589,'with pointer lock')
  await page.mouse.click(589,353);await tick()
  assert.match(await page.innerText('#interact'),/驾驶月球车/)
  await key('Tab');await lock(false)
  assert.equal(await cursor('#world'),'default')
  await checkTurn(567,'immediately after Tab release')
  await click('.topRight [data-act="pause"]')
  assert.equal(await cursor('#panel button'),'pointer')
  await click('#panel [data-act="close"]')
  await page.mouse.click(565,353);await lock(true)
  await page.evaluate(()=>document.exitPointerLock());await lock(false)
  await checkTurn(597,'after unexpected loss of lock')
  await page.mouse.click(597,353);await lock(true)
  await key('m');await lock(false);await click('#panel [data-act="close"]')
  await checkTurn(561,'after a menu opened from locked mode')

  // Simulate a browser denying pointer lock. Click and motion must still work.
  await page.evaluate(()=>{document.querySelector('#world').requestPointerLock=()=>Promise.reject(new Error('Lock unavailable'))})
  await page.mouse.click(561,353);await tick()
  assert.match(await page.innerText('#interact'),/下车/)
  await checkTurn(583,'after lock was denied')
  const cdp=await page.context().newCDPSession(page)
  const touch=(type,x)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y:353}]:[]})
  const before=await heading()
  await touch('touchStart',550);await touch('touchMove',625);await touch('touchEnd');await tick()
  assert.ok(await heading()!==before,'A swipe should turn the camera')
  assert.match(await page.innerText('#interact'),/下车/)
  await page.touchscreen.tap(575,353);await tick()
  assert.match(await page.innerText('#interact'),/驾驶月球车/)
  assert.deepEqual(errors,[])
  console.log('Mouse look, menus, HUD, pointer lock, release, interaction, antenna and touch controls passed.')
}finally{await browser.close()}
