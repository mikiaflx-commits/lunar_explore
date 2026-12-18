import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
const page=await browser.newPage({viewport:{width:1152,height:720}})
const errors=[]
page.on('pageerror',e=>{console.error(e);errors.push(e.message)})
page.on('console',e=>{if(e.type()==='error'){console.error(e.text());errors.push(e.text())}})
// Advance the real game loop deterministically. Only suppress GPU draws on
// intermediate frames. Game physics, interactions and HUD updates still run.
await page.addInitScript(()=>{
  let next=[],now=0,skip=false
  const raf=window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame=fn=>next.push(fn)
  for(const method of ['drawElements','drawArrays','drawArraysInstanced','drawElementsInstanced','clear']){
    const saved=WebGL2RenderingContext.prototype[method]
    WebGL2RenderingContext.prototype[method]=function(...args){if(!skip)return saved.apply(this,args)}
  }
  window.runFrame=async(seconds,paint)=>{
    if(!now)now=performance.now()
    let n=Math.max(1,Math.ceil(seconds/.25)),ms=seconds*1000/n
    for(let i=0;i<n;i++){
      skip=!paint||i<n-1
      const queue=next;next=[];now+=ms
      for(const cb of queue)cb(now)
    }
    if(paint)await new Promise(resolve=>raf(()=>raf(resolve)))
  }
})
const go=async(t=0.02,paint=false)=>page.evaluate(([t,s])=>window.runFrame(t,s),[t,paint])
const screen=async(name)=>{if(process.env.SCREENSHOTS!=='0'&&!process.argv.includes('--fast')){await page.evaluate(()=>{if(document.querySelector('#modal').hidden)dispatchEvent(new Event('resize'))});await go(0,true);await page.screenshot({path:'/tmp/'+name+'.png',timeout:20000})}}
const press=key=>page.keyboard.press(key)
const hold=async(key,t)=>{await page.keyboard.down(key);await go(t);await page.keyboard.up(key)}
const click=act=>page.evaluate(a=>{const el=document.querySelector('#panel [data-act="'+a+'"]');if(!el)throw Error('Could not find '+a+' in '+document.querySelector('#panel').innerText);el.click()},act)
const text=async(id)=>page.locator('#'+id).innerText()
const check=async(id,word)=>{const value=await text(id);assert.ok(value.includes(word),id+' '+JSON.stringify(value)+' should include '+word)}
const guide=async(t)=>{await press('h');await click('guide');await go(t)}
const lmb=()=>page.mouse.click(578,365)
const walk=async(id,t=20)=>{await press('m');await click('walk-'+id);await go(t)}
const select=selector=>page.locator(selector).first().evaluate(el=>el.click())
const slot=n=>select('[data-slot="'+(n-1)+'"]')
const start=async()=>{await select('#launch');await go(.12)}
const home=async()=>{await press('Escape');await go(0,true);await click('home');await go(.15,true)}
const record=i=>page.evaluate(i=>JSON.parse(localStorage.getItem('lunar-echo.4.slot'+i)),i)
const language=value=>select('[data-lang="'+value+'"]')
const reload=async()=>{await page.reload();await go(.12,true)}
await page.goto(pathToFileURL(resolve('dist/月面回声.html')).href)
await go(.12,true)
assert.equal(await page.locator('#lobby [data-slot]').count(),3)
await language('en')
await slot(2);await start();await press('Space')
await go(.1)
await check('objective','Restore')
await hold('ArrowRight',Math.atan2(21,-13.4)/1.83);await hold('w',3);await hold('ArrowLeft',.421);await hold('w',5.45)
await check('interact','Recover')
await screen('treasure-hunt')
await press('e');await go(.1)
await check('gallery','Foil Crane')
await press('Escape');await go(.1)
await press('Escape');await click('save');await go(.1)
await check('toast','Saved to slot 02')
const a=await record(2)
assert.deepEqual(a.found,['crane'])
assert.ok(a.oxygen<97&&a.oxygen>75)
await home()
await language('zh')
await select('#lobby [data-item="0"]')
await check('gallery','金箔鹤')
await screen('treasure-found')
await press('Escape')
await slot(1);await start();await press('Escape');await go(.04)
await check('objective','供电')
await press('j');await check('gallery','未识别');await press('j')
await home();await slot(3);await start()
await press('Space');await go(.04);await guide(9)
await press('e')
for(const i of '0012222')await click('turn'+i)
await click('submit');await go(.2)
assert.ok(await page.locator('#sequence').isVisible())
await check('sequenceInfo','应急供电')
const gridStart=await record(3)
assert.equal(gridStart.sequence.kind,'grid')
assert.deepEqual(gridStart.power,[true,false])
await go(2.2);await check('sequenceTitle','能源站')
await press('Space')
assert.ok(await page.locator('#sequence').isHidden())
const gridEnd=await record(3)
assert.equal(gridEnd.sequence,null)
assert.equal(gridEnd.oxygen,gridStart.oxygen)
await go(.1)
await guide(20);await press('e');await go(3)
await guide(3);await press('e');await click('pressurize');await go(2.3)
await click('close');await home()
const filling=await record(3)
assert.ok(filling.filling>2&&filling.air.length===0)
await reload();await start();await go(3.6)
await check('suitLabel','舱内')
await walk('out',6);await press('e');await go(1.9);await hold('w',1.15);await press('e');await go(2.5)
await check('cycleName','回收')
await home()
const c=await record(3)
assert.ok(c.airlock.pressure>0&&c.airlock.pressure<1)
assert.equal((await record(1)).found.length,0)
assert.equal((await record(3)).found.length,0)
await screen('three-saves')
await reload()
await start();await check('cycleName','回收')
await go(3.6);await hold('w',1.45);await go(.1)
await check('suitLabel','正常')
await guide(3);await press('e');await go(2);await hold('w',1.17);await press('e');await go(6.3);await hold('w',1.45)
await check('suitLabel','舱内')
await guide(10);await press('e');await check('panel','进入维修模式')
await click('maintenance');await go(1.9)
assert.equal((await record(3)).maintenance.length,1)
await guide(14);await press('e');await click('line0')
await click('close');await home()
await slot(2);await start()
await press('j');await check('gallery','金箔鹤');await press('j')
await home()
assert.deepEqual((await record(2)).position,a.position)
await slot(3);await language('en');await start();await screen('power-station-en');await press('e')
await check('panel','Restart the power bus')
await click('line3');await click('line5');await click('line6');await click('submit')
assert.equal((await record(3)).stage,1)
assert.ok(await page.locator('#modal').isHidden())
await home()
await slot(2);await select('[data-lobby="confirm"]');await select('[data-lobby="cancel"]')
assert.deepEqual((await record(2)).found,['crane'])
await select('[data-lobby="confirm"]');await select('[data-lobby="replace"]');await go(.1)
await press('Escape');await go(.1)
assert.deepEqual((await record(2)).found,[])
assert.equal((await record(3)).stage,1)
await home()
await page.evaluate(()=>{localStorage.removeItem('lunar-echo.4.slot1');localStorage.setItem('lunar-echo.2',JSON.stringify({stage:2,cans:1,elapsed:201,read:['02']}))})
await reload();await slot(1);await start();await go(.1)
await check('objective','Thaw')
assert.ok(await page.evaluate(()=>!!localStorage.getItem('lunar-echo.2')))
await press('t');await go(3)
await press('h')
await check('aimHelp','Azimuth')
assert.ok(!/[\u4e00-\u9fff]/.test(await text('antenna')))
await screen('dish-en')
// Leave the active slot before installing a fixture. pagehide saves it.
await press('Escape');await press('Escape');await home()
// Walk into the completely dark station using WASD before starting its grid.
// The suit map works without power. Neither pressure nor the hatch can start.
await page.evaluate(()=>{
  const slot={version:4,railLength:1120,stage:0,oxygen:100,health:100,air:[],power:[false,false],restarted:[false,false],
    car:{x:-4.74,z:4.24,yaw:2.22},position:{x:-34,z:-38.3,yaw:0,body:0,pitch:0},first:true}
  localStorage.setItem('lunar-echo.4.slot1',JSON.stringify(slot))
})
await reload();await slot(1);await language('zh');await start()
await hold('w',2.14);await go(.05)
await check('suitLabel','独立')
await screen('blackout')
await walk('lights',4);await check('interact','无电源')
const initial=parseInt(await text('oxygen'))
await press('e');await go(.5);await check('toast','电源离线')
assert.ok(await page.locator('#modal').isHidden())
await go(2)
assert.ok(parseInt(await text('oxygen'))<initial)
await press('m')
assert.ok(await page.locator('[data-act="walk-terminal"]').isDisabled())
await click('walk-out');await go(4);await press('e');await go(3.6)
await check('suitLabel','正常')
await home()
const cold=await record(1)
assert.ok(!cold.room&&!cold.maintenance.length&&!cold.air.length)
assert.deepEqual(cold.power,[false,false])
// Aim at the Power Bus airlock and take a full-speed hit. Holding W after
// impact must not cost extra HP. Backing away arms the next impact.
await page.evaluate(slot=>{
  const car={x:-34,z:-18,yaw:0}
  localStorage.setItem('lunar-echo.4.slot1',JSON.stringify({...slot,drive:true,car,
    position:{...car,body:0,pitch:0},health:100,oxygen:100,found:['crane']}))
},cold)
await reload();await slot(1);await start()
await page.keyboard.down('w');await go(2.7)
await check('toast','月球车碰撞')
const hit=await record(1)
assert.ok(hit.drive&&hit.exitSpeed>10&&hit.health>0&&hit.health<50)
assert.ok(Math.abs(hit.car.z+37.5)<.001)
assert.equal(parseInt(await text('health')),hit.health)
await go(3);await page.keyboard.up('w')
assert.equal(parseInt(await text('health')),hit.health)
await hold('s',3.5);await hold('w',3.5)
await check('dialogTitle','任务失败');await check('panel','月球车碰撞')
const failed=await record(1)
assert.equal(failed.health,0)
assert.equal(failed.failure,'crash')
await reload();await start();await check('panel','月球车碰撞')
await click('respawn');await go(.1)
await check('health','100');await check('oxygen','100')
const revived=await record(1)
assert.ok(!revived.drive&&revived.health===100&&revived.oxygen===100)
assert.deepEqual(revived.found,['crane'])
assert.deepEqual(errors,[])
console.log('Three saves, languages, collectible, overwrite and cancel, grid sequence skip, mid-airlock and puzzle saves, legacy migration, dish localization, rover collisions and revival passed.')
}finally{await browser.close()}
