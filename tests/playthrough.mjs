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
const screen=async(name)=>{if(process.env.SCREENSHOTS!=='0'&&!process.argv.includes('--fast')){await page.evaluate(()=>{if(document.querySelector('#modal').hidden)dispatchEvent(new Event('resize'))});await go(0,true);await page.screenshot({path:'/tmp/'+name+'.png',animations:'disabled',timeout:20000})}}
const press=key=>page.keyboard.press(key)
const hold=async(key,t)=>{await page.keyboard.down(key);await go(t);await page.keyboard.up(key)}
const click=act=>page.evaluate(a=>{const el=document.querySelector('#panel [data-act="'+a+'"]');if(!el)throw Error('Could not find '+a+' in '+document.querySelector('#panel').innerText);el.click()},act)
const text=async(id)=>page.locator('#'+id).innerText()
const check=async(id,word)=>{const value=await text(id);assert.ok(value.includes(word),id+' '+JSON.stringify(value)+' should include '+word)}
const arrive=async t=>page.evaluate(async seconds=>{
  for(let n=0;n<seconds*4;n++){
    await window.runFrame(.25,false)
    if(!document.getElementById('interact').textContent.includes('停止引导'))return
  }
  throw Error('Guidance timed out')
},t)
const guide=async(t)=>{await press('h');await click('guide');await arrive(t)}
const waitDeath=async()=>{
  await page.evaluate(async()=>{
    for(let n=0;n<=190;n++){
      await window.runFrame(.5,false)
      if(parseInt(document.getElementById('health').textContent)<96)return
    }
    throw Error('No hypoxia damage')
  })
  assert.equal(parseInt(await text('oxygen')),0)
  assert.ok(parseInt(await text('health'))>80)
  await screen('hypoxia')
  await go(13);await check('dialogTitle','任务失败')
  await screen('fallen')
  await press('Escape')
  assert.ok(await page.locator('#modal').isVisible())
}
const revive=async()=>{
  await click('respawn');await go(.1)
  await check('health','100');await check('oxygen','100')
}
const lmb=()=>page.mouse.click(578,365)
const walk=async(id,t=20)=>{await press('m');await click('walk-'+id);await arrive(t)}
const passLock=async(inward,i)=>{
  if(i===2){
    // Ice is in hard vacuum. Walk freely in either direction without cycling.
    const before=parseInt(await text('oxygen'))
    if(inward){
      await check('subtask','检修通道')
      await screen('breach')
    }else{
      await check('interact','检修通道')
      await screen('ice-exit-route')
    }
    if(inward){
      await hold('w',.5)
      await check('suitLabel','独立')
      await check('subtask','检修通道');await screen('breach-bend')
    }
    await press('e');await arrive(10)
    assert.equal(await page.locator('#cycle').isVisible(),false)
    const remaining=parseInt(await text('oxygen'))
    assert.ok(remaining<before-4||remaining===0)
    if(!inward){
      console.log('Ice exit after depleting both cans:',remaining,'O2,',await text('health'),'HP')
      assert.ok(parseInt(await text('health'))>25,'allow time to re-board rover')
      await check('suitLabel',!remaining?'缺氧':remaining<25?'氧气不足':'正常')
    }else await check('suitLabel','独立')
    return
  }
  await check('interact',inward?'进入':'离开')
  if(inward&&i===0)await lmb()
  else await press('e')
  await go(5)
  await check('cycleName','走进')
  if(inward&&i===0){
    await press('v');await go(.1);await check('viewMode','第三人称')
    // Turning with no mouse buttons held must change the compass.
    await page.mouse.move(530,365);await go(.1)
    const readHeading=()=>page.evaluate(()=>document.querySelector('#compass').toDataURL())
    const a=await readHeading()
    await page.mouse.move(549,365);await go(.1)
    assert.ok(a!==await readHeading(),'mouse motion should change heading')
    await page.mouse.move(530,365);await go(.1)
    await press('v')
    await guideBackToDoor()
  }
  await hold('w',i===3?2.8:1.2)
  await check('interact',inward?'加压':'泄压')
  if(inward&&i===0)await lmb()
  else await press('e')
  await go(1)
  await check('cycleName',inward?'加压':'回收')
  // Move sideways between the sealed doors.
  await hold('a',.15);await hold('d',.15)
  if(inward&&i===0)await screen('lock')
  await go(4)
  await check('cycleName','走过')
  await hold('w',inward?1.48:1.6)
  await go(.1)
  assert.equal(await page.locator('#cycle').isVisible(),false)
  await check('suitLabel',inward?'舱内':'正常')
}
const guideBackToDoor=async()=>{
  // Back out and reapproach freely after opening, without starting a cycle.
  await hold('s',1.35);await go(.1)
  assert.equal(await page.locator('#cycle').isVisible(),false)
  await guide(5);await check('interact','进入')
  await press('e');await go(1)
}
const enter=async(i)=>{
  await guide(32)
  if(i===0)await screen('gate1')
  await passLock(true,i)
  if(i===0){
    await go(2.6);await screen('inside')
    await press('v');await screen('corridor');await press('v')
  }
  await press('m');await check('dialogTitle','舱内地图')
  assert.ok(await page.locator('[data-act="walk-terminal"]').isDisabled())
  await screen(i?'plan'+i:'deckplan')
  await click('walk-lights');await arrive(15)
  await check('interact','走廊终端')
  if(!i)await screen('redlights')
  await press('e');await check('panel','进入维修模式')
  assert.equal(await page.locator('.bulkIcon').evaluate(el=>el.classList.contains('left')),i===1)
  assert.equal(await page.locator('[data-act="lamp0"]').count(),0)
  if(!i)await screen('interlock')
  await click('maintenance');await go(.95)
  if(!i){
    await screen('white-lights')
    await press('e');await check('panel','侧通道已开启');await click('close')
    await walk('tank')
    await check('interact','氧气');await press('v');await go(3)
    await screen('oxygenservice');await press('v');await press('e')
    await click('bottle');await go(.5);assert.ok(await page.locator('#reserve').isVisible())
    await walk('terminal');await screen('opshall')
  }else{
    await press('v');await go(.1);await screen('hall'+i);await press('v')
  }
  if(i===2){
    await walk('tank');await press('v');await go(.1);await screen('reserves')
    await press('v')
    for(let cans=2;cans>0;cans--){
      const oxygen=parseInt(await text('oxygen'))
      assert.ok(oxygen<99)
      await press('e');await check('panel',cans+' / 2')
      if(cans===2)await screen('oxygenbreak')
      await click('iceCan');await go(.2)
      assert.ok(parseInt(await text('oxygen'))>oxygen)
      await go(5)
    }
    await press('e');await check('panel','0 / 2')
    assert.ok(await page.locator('[data-act="iceCan"]').isDisabled())
    await click('close')
    // Both supplies are gone. Let suit oxygen run out in the damaged habitat.
    // Reach it from the landing site again with the same unsolved task.
    await waitDeath();await revive()
    await check('suitLabel','正常')
    await check('objective','解冻冷却管路')
    assert.ok(parseInt(await text('oxygen'))>=95)
    await board();await gate('rescue-gate');await dismount()
    await guide(15);await passLock(true,2)
    await walk('tank');await press('e');await check('panel','0 / 2')
    assert.ok(await page.locator('[data-act="iceCan"]').isDisabled())
    await click('close')
    console.log('Exhaustion in ice station with zero bottles, rescue and manual re-entry passed.')
  }
  if(i===2){
    // The ice lock stays inactive even after solving or pressing E by it.
    await check('suitLabel','独立')
    await press('h');await check('panel','气闸锁死');await press('Escape')
  }
  await walk('journal');await check('interact','日志')
  if(i===0)await screen('archive')
  await press('e');await check('panel','维护附录')
  await click('extra-'+['power','relay','ice','clock','control'][i])
  if(i===1)await screen('knocks')
  await click('close')
  await guide(20)
  await check('interact','终端')
  await screen('terminal'+i)
  await press('e')
  if(i===1){
    await go(3.15);await check('antMode','中继站')
    await press('Enter');await go(.02);await check('aimText','还未对准')
    await press('h');await check('aimHelp','348.9°')
    await page.locator('[data-antenna="auto"]').evaluate(b=>b.click())
    await go(2);await check('aimStatus','已对准')
    await press('Enter');await go(2);await check('dialogTitle','同步中继载波')
    console.log('Antenna auto-alignment, confirmation and transition passed.')
  }
  const beforePuzzle=await text('oxygen')
  await go(11)
  assert.equal(await text('oxygen'),beforePuzzle)
  await click('submit');assert.ok((await text('feedback')).length>0)
  await click('hint');await check('panel','解谜提示')
  await click('answer');await check('panel','终端答案')
  await click('answer')
  console.log('Entered station',i+1,'and verified help and incorrect attempts.')
}
const leave=async(i)=>{
  // No result card or next-step modal. Walking help is requested manually.
  await go(.04)
  assert.ok(await page.locator('#modal').isHidden())
  await check('stage','0'+(i+2))
  await check('subtask','屏蔽门上升中')
  assert.doesNotMatch(await text('toast'),/下一站|引导至出口|恢复供电|回到车上|驾车穿过/)
  if(i===0){
    await press('e');await check('dialogTitle','照明控制')
    assert.equal(await page.locator('[data-act="lamp0"]').getAttribute('aria-pressed'),'true')
    await screen('lamp-picker')
    await click('lamp6');await go(.2);await press('e')
    await page.locator('#lampColor').evaluate(el=>{el.value='#3cc194'})
    await click('lampCustom');await go(.5)
    await press('e');assert.equal(await page.locator('#lampColor').inputValue(),'#3cc194')
    await click('close')
  }
  if(i===1)await screen('relay-return')
  if(i%2===0)await guide(20)
  else await walk('out')

  await press('m');await check('panel','照明控制');await press('m')
  await passLock(false,i)
}
const board=async()=>{
  await press('r');await go(.1);await guide(6)
  await check('interact','驾驶')
  await press('e');await go(.1);await check('moveMode','驾驶')
}
const gate=async(name)=>{
  await guide(55);await check('interact','下车')
  await screen(name)
  await hold('w',1.7)
  const health=await text('health')
  await check('interact','门区禁止')
  await press('e');await go(.02);await check('moveMode','驾驶')
  assert.equal(await text('health'),health)
  await hold('w',.94);await hold('Space',1)
  await check('interact','下车')
  assert.ok(!(await text('interact')).includes('禁止'))
  await screen(name+'-after')
}
const dismount=async()=>{await press('e');await go(.1);await check('moveMode','移动')}

await page.goto(pathToFileURL(resolve(process.argv[2]&&!process.argv[2].startsWith('--')?process.argv[2]:'dist/月面回声.html')).href)
const launch=async()=>{await page.locator('#launch').evaluate(b=>b.click());await go(.1)}
await go(.1,true)
await screen('launch-cn')
await launch()
await check('filmPlace','静海基地')
await go(2);await screen('intro1')
for(const [i,word] of ['通信中心','冰井','授时','着陆点'].entries()){
  await go(5);await check('filmPlace',word);await screen('intro'+(i+2))
}
await go(3.1)
assert.equal(await page.locator('#film').isVisible(),false)
await check('oxygen','100')
await press('Escape');await click('intro');await go(.3);await press('Escape');await go(.2)
assert.equal(await page.locator('#film').isVisible(),false)
console.log('Prologue shots, unassisted finish, replay and Esc skip passed.')
await check('objective','供电')
await screen('rebuilt')
await press('c');assert.ok(!await page.locator('#hud').isVisible())
await press('c');assert.ok(await page.locator('#hud').isVisible())
await press('Escape');await click('music');await check('panel','开启配乐')
await click('music');await check('panel','关闭配乐')
await screen('audio-controls')
await press('Escape');await press('t')
await go(1.2);await screen('sweep')
await go(2);await check('antMode','练习');await check('azimuth','008.9')
await screen('aim')
await press('ArrowLeft');await go(.5);await check('azimuth','007.9')
for(let i=0;i<19;i++)await press('a')
for(let i=0;i<7;i++)await press('s')
await go(.5)
await check('aimStatus','已对准');await check('aimPercent','100%')
await screen('locked')
await press('Enter');await go(2)
await check('objective','供电')
console.log('Manual dish azimuth, elevation and practice mode passed.')
await press('v');await go();await check('viewMode','第三人称')
await go(3) // let the training notification clear
await screen('first-person')
await press('v');await go();await check('viewMode','第一人称')
await press('m');await check('dialogTitle','地图')
await screen('lunar-map');await press('m')
await press('h');await click('answer');await check('panel','终端答案');await press('Escape')
await page.keyboard.down('a');await hold('w',1.17);await page.keyboard.up('a')
await check('interact','驾驶')
await press('e');await go(.1);await check('moveMode','驾驶')
await press('v');await screen('cockpit');await press('v')
await hold('w',1.65);assert.ok(parseFloat(await text('speed'))>10)
await screen('chase')
await hold('d',.5);await hold('Space',1)
await press('e');await go(.1);await check('moveMode','移动')
console.log('Map, camera, help, driving and braking passed.')
await check('health','100')
await enter(0)
await screen('panel1')
await click('line0');await click('line3');await click('line5');await click('line6');await click('submit')
await leave(0)
await go(12);await press('b');await go(.1)
assert.ok(!(await page.locator('#reserve').isVisible()))
await check('oxygen','100')
await enter(1)
await screen('panel2')
await click('freq+');await click('freq+');await click('phase-');await click('phase-');for(let n=0;n<10;n++)await click('gain+');await click('submit')
await leave(1)
await board();await gate('icegate');await dismount()
await screen('fault-yard')
await hold('w',3.03)
await press('v');await press('c')
await hold('ArrowUp',.12);await screen('service-entrance')
await hold('ArrowDown',.12);await press('c');await press('v')
// Walk straight up to the original lock. E can only guide to the breach.
await hold('w',1.57);await check('interact','气闸锁死')
await screen('fault-lock')
await press('e');await arrive(12)
assert.equal(await page.locator('#cycle').isVisible(),false)
await enter(2)
await screen('panel-ice')
await click('remoteI2');await click('answer');await check('panel','随操作更新')
await click('remoteReset')
for(const [j,n] of [1,0,2,3,1,3,1,0,1].entries())for(let k=0;k<n;k++)await click('remoteI'+j)
await check('panel','当前已经调好');await click('submit')
await leave(2)
await board();await gate('ice-exit');await gate('clockgate');await dismount()
await enter(3);await screen('panel-clock')
await click('remoteC1');await click('answer');await check('panel','随操作更新')
await click('remoteReset')
for(const k of '01112222222')await click('remoteC'+k)
await check('panel','当前已经调好');await click('submit')
await leave(3)
await board();await gate('clock-exit');await guide(50);await dismount()
await enter(4)
await screen('panel3')
for(const k of '2618')await press(k)
await press('Enter');await check('feedback','校验');await press('7')
await press('Enter');await check('dialogTitle','地球收到了')
await screen('win')
await click('message');await check('dialogTitle','来自家')
await click('close');await go(.1);await check('link','已连接')
await page.reload();await go(.1);await launch();await check('link','已连接')
assert.ok(await page.locator('#film').isHidden())
await press('Escape');await click('intro');await go(1)
await page.locator('#filmSkip').evaluate(el=>el.click());await go(.1)
assert.ok(await page.locator('#film').isHidden())
await check('link','已连接')
assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('lunar-echo.3.slot1')).cans),0)
console.log('Reload from checkpoint, depleted ice stock and button skip passed.')
await press('Escape');await click('restart');await click('reset');await go(.2)
assert.equal(await page.locator('#film').isVisible(),true)
await press('Space');await go(.1)
assert.equal(await page.locator('#film').isVisible(),false)
await check('link','失联');await check('objective','供电')
assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('lunar-echo.3.slot1')).cans),2)
await hold('w',1);await go(12)
assert.equal(parseInt(await text('oxygen')),79)
await check('o2Time','50 s')
await press('Escape')
const before=await text('oxygen')
await go(20)
assert.equal(await text('oxygen'),before)
await press('Escape');await waitDeath()
await page.reload();await go(.1);await launch();await check('dialogTitle','任务失败')
await revive()
await page.keyboard.down('a');await hold('w',1.17);await page.keyboard.up('a')
await press('e');await go(.1);await hold('w',.5)
await check('interact','HP');await dismount()
const hp=parseInt(await text('health'))
assert.ok(hp>0&&hp<100)
await screen('injury')
await press('e');await go(.1);await hold('w',1.7);await check('interact','致命')
await press('e');await go(.1);await check('panel','跳车撞击')
await revive()
console.log('Oxygen loss, persisted death, speed damage, fatal jump and respawn passed.')
assert.deepEqual(errors,[])
console.log('Full mission, airlocks, ending, saved progress, restart, oxygen, pause, and rescue passed.')
}finally{await browser.close()}
