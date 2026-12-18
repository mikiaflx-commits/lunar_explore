import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'

const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
  const page=await browser.newPage({viewport:{width:1152,height:720}})
  page.setDefaultTimeout(5000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{
    // CDP keypresses alone can leave fullscreen active even without a lock.
    // Observe the real API as well as checking the game's menu transitions.
    window.escLocks=[]
    if(navigator.keyboard?.lock){
      const kb=navigator.keyboard,lock=kb.lock.bind(kb),unlock=kb.unlock.bind(kb)
      kb.lock=async keys=>{
        if(window.denyKeys)throw new DOMException('Blocked','NotAllowedError')
        await lock(keys)
        window.escLocks.push(keys)
      }
      kb.unlock=()=>{window.escLocks.push('released');unlock()}
    }
    const queue=[]
    window.requestAnimationFrame=cb=>queue.push(cb)
    let now=performance.now()
    window.tick=()=>{
      now+=40
      for(const cb of queue.splice(0))cb(now)
    }
    for(const name of ['drawElements','drawArrays','drawArraysInstanced','drawElementsInstanced','clear'])
      WebGL2RenderingContext.prototype[name]=()=>{}
  })
  const tick=()=>page.evaluate(()=>window.tick())
  const key=k=>page.keyboard.press(k)
  const click=sel=>page.locator(sel).click()
  const button=id=>'#'+id+' [data-fullscreen]'
  const lock=active=>page.waitForFunction(want=>document.pointerLockElement===(want?document.querySelector('#world'):null),active,{polling:25})
  const state=async(id,active,title)=>{
    await page.waitForFunction(([sel,want])=>
      document.fullscreenElement===(want?document.querySelector('#game'):null)&&
      document.querySelector(sel)?.getAttribute('aria-pressed')===String(want),
      [button(id),active],{polling:25})
    assert.match(await page.getAttribute(button(id),'title'),title)
  }
  const canPlay=async()=>{
    const before=await page.textContent('#viewMode')
    await key('v');await tick()
    assert.notEqual(await page.textContent('#viewMode'),before)
    assert.equal(await page.evaluate(()=>!!document.fullscreenElement),false)
  }
  await page.goto(pathToFileURL(resolve(process.argv[2]||'dist/月面回声.html')).href)
  await tick();await click('[data-lang="zh"]');await state('lobby',false,/全屏/)
  await click(button('lobby'));await state('lobby',true,/退出|窗口/)
  const keyboard=await page.evaluate(()=>!!navigator.keyboard?.lock)
  if(keyboard){
    await page.waitForFunction(()=>window.escLocks.length>0,null,{polling:25})
    assert.deepEqual(await page.evaluate(()=>window.escLocks),[['Escape']])
  }
  await click('[data-lang="en"]');await state('lobby',true,/exit|leave|window/i)
  await page.evaluate(()=>document.exitFullscreen())
  await state('lobby',false,/full.?screen/i)
  if(keyboard)assert.deepEqual(await page.evaluate(()=>window.escLocks),[['Escape'],'released'])

  await click('#launch');await tick();await key('Space');await tick();await lock(true)
  await key('f');await state('hud',true,/exit|leave|window/i);await lock(true)
  for(const k of ['m','h','Escape']){
    await key(k);await lock(false)
    assert.ok(await page.locator('#modal').isVisible())
    await key('Escape');await lock(true)
    assert.ok(await page.locator('#modal').isHidden())
    await state('hud',true,/exit/i)
  }
  await key('j');await key('Escape');await lock(true)
  assert.ok(await page.locator('#gallery').isHidden())
  await state('hud',true,/exit/i)
  await key('f');await state('hud',false,/full.?screen/i);await lock(true)
  await page.evaluate(()=>{window.denyKeys=true})
  await key('Tab');await lock(false)
  await click(button('hud'));await state('hud',true,/exit|leave|window/i)
  await key('m');await key('p');await lock(true)
  assert.ok(await page.locator('#modal').isHidden())
  await state('hud',true,/exit/i)
  await key('Tab');await lock(false)
  await click('.topRight [data-act="pause"]')
  await state('panel',true,/exit|leave|window/i)
  await click(button('panel'));await state('panel',false,/full.?screen/i)
  assert.ok(await page.locator('#modal').isVisible())
  await click('#panel .btn[data-act="close"]');await lock(true)

  await page.evaluate(()=>{
    window.requests=0
    document.querySelector('#game').requestFullscreen=()=>{
      window.requests++
      return Promise.reject(new DOMException('Blocked','NotAllowedError'))
    }
  })
  await key('f');await tick()
  assert.equal(await page.evaluate(()=>window.requests),1)
  await state('hud',false,/full.?screen/i)
  await canPlay()

  // Test a browser without any fullscreen API, including during initial setup.
  await page.addInitScript(()=>{
    Object.defineProperty(document,'fullscreenEnabled',{value:false})
    for(const name of ['requestFullscreen','webkitRequestFullscreen'])
      Object.defineProperty(Element.prototype,name,{value:undefined})
  })
  await page.reload();await tick();await click('#launch');await tick()
  if(await page.isVisible('#film')){await key('Space');await tick()}
  await key('f');await canPlay()
  assert.deepEqual(errors,[])
  console.log('Native fullscreen, external exit, language, HUD, pointer lock, pause, denial and unsupported browsers passed.')
}finally{await browser.close()}
