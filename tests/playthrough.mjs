import {stops} from '../zones.js'
import {transitTime} from '../rail.js'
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
  if(inward){
    const before=parseInt(await text('oxygen'))
    if(i===2){
      await check('subtask','检修通道')
      await screen('breach')
      await hold('w',.5);await check('subtask','检修通道');await screen('breach-bend')
      await press('e');await arrive(10)
    }else if(i===0){
      // No interaction is required to cross an unpowered lock.
      await hold('w',2.14);await go(.1)
    }else{
      await check('interact','走进')
      await press('e');await arrive(8)
    }
    assert.equal(await page.locator('#cycle').isVisible(),false)
    await check('suitLabel','独立')
    assert.ok(parseInt(await text('oxygen'))<before)
    return
  }
  await check('interact','离开')
  await press('e');await go(2)
  await check('cycleName','走进')
  await hold('w',i===3?2.8:1.2)
  await check('interact',inward?'加压':'泄压')
  await press('e')
  await go(2)
  await check('cycleName',inward?'加压':'回收')
  // Move sideways between the sealed doors.
  await hold('a',.15);await hold('d',.15)
  if(i===0)await screen('lock')
  await go(4)
  await check('cycleName','走过')
  await hold('w',inward?1.48:1.6)
  await go(.1)
  assert.equal(await page.locator('#cycle').isVisible(),false)
  await check('suitLabel',inward?'舱内':'正常')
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
  await press('e');await check('panel','恢复加压')
  assert.equal(await page.locator('[data-act=maintenance]').count(),0)
  await click('pressurize');await go(2.6)
  if(i===2){
    await check('panel','加压失败');await check('panel','制氧机故障');await check('panel','0 kPa')
    await screen('ice-vacuum')
    await click('close');await go(.4);await check('suitLabel','独立')
    const before=await text('oxygen')
    await go(1.3);assert.ok(parseInt(await text('oxygen'))<parseInt(before))
    await press('e');await check('panel','真空检修')
  }else{
    assert.equal(await page.locator('[data-act=maintenance]').count(),0)
    await check('panel','kPa')
    if(!i)await screen('pressurize')
    await go(2.7);await check('panel','101.3 kPa')
    await check('panel','进入维修模式')
  }
  assert.equal(await page.locator('.bulkIcon').evaluate(el=>el.classList.contains('left')),[1,4,6].includes(i))
  assert.equal(await page.locator('[data-act="lamp0"]').count(),0)
  if(!i)await screen('interlock')
  await click('maintenance');await go(1.95)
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
    await press('e');await check('panel','2 / 2')
    await check('panel','主电解槽损坏')
    await click('iceCan');await go(.3)
    await check('suitLabel','独立')
    await press('m');await check('panel','检修通道');await press('m')
  }
  await walk('journal');await check('interact','日志')
  if(i===0)await screen('archive')
  await press('e');await check('panel','基地日志');assert.doesNotMatch(await text('panel'),/维护附录|避难舱|生命曲线|电磁锤/)
  await click('extra-'+['power','relay','ice','clock','seismic','pump','refuge','control'][i])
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
  if(i===2){
    await walk('tank');await press('e');await check('panel','1 / 2')
    await click('iceCan');await go(.1)
    await check('suitLabel','独立')
    await press('Escape');await click('save')
    await page.reload();await go(.1);await launch()
    await check('suitLabel','独立');await check('subtask','0 kPa')
  }
  if(i%2===0)await guide(20)
  else await walk('out')

  await press('m');await check('panel','照明控制');await press('m')
  if(i===2){
    await check('interact','沿检修通道走出')
    await press('e');await arrive(9);await check('suitLabel','正常')
    assert.ok(await page.locator('#cycle').isHidden())
  }else await passLock(false,i)
}
const board=async()=>{
  await press('r');await go(.1);await guide(6)
  await check('interact','驾驶')
  await press('e');await go(.1);await check('moveMode','驾驶')
}
const gate=async(name)=>{
  await guide(55);await check('interact','下车')
  await check('toast',name.endsWith('exit')?'等南门亮绿灯':'车辆通道常开')
  await go(3.8);await screen(name)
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
await hold('ArrowRight',Math.atan2(21,-13.4)/1.83)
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
const generate=async east=>{
  await guide(35);await check('interact','手动启动')
  await screen(east?'east-generator':'west-generator')
  await press('e');await click('submit');await check('feedback','自检')
  await click('answer');await check('panel','终端答案');await click('answer')
  if(east){
    for(const i of '0000011112')await click('feed'+i+'+')
  }else for(const i of '0012222')await click('turn'+i)
  const fits=await page.locator('.coldStart').evaluate(d=>{
    const dial=d.querySelector('svg')
    return (!dial||dial.getBoundingClientRect().height>80)&&
      [...d.children].every(el=>el.scrollWidth<=el.clientWidth+1)
  })
  assert.ok(fits,'Generator controls should be legible inside each panel')
  await screen(east?'fuel-panel':'solar-panel')
  await click('submit');await go(.15)
  assert.ok(await page.locator('#sequence').isVisible())
  const air=await text('oxygen')
  await go(2.6);await check('sequenceTitle',east?'地震观测站':'能源站')
  await go(.8);await screen(east?'east-red':'west-red')
  assert.equal(await text('oxygen'),air)
  await go(east?7.35:11.6)
  assert.ok(await page.locator('#sequence').isHidden())
  assert.equal(await text('oxygen'),air)
  const save=await page.evaluate(()=>JSON.parse(localStorage.getItem('lunar-echo.4.slot1')))
  assert.deepEqual(save.power,[true,east])
  assert.deepEqual(save.restarted,[east,false])
  console.log('Black start passed:',east?'Echo':'Tranquility')
}
await generate(false)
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
const current=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('lunar-echo.4.slot1')))
const trainTrip=async east=>{
  await guide(12)
  await screen(east?'rail-depot':'echo-platform')
  await press('e')
  if(east){
    await check('panel','牵引断路')
    await click('fixTrain');await click('submit');await check('feedback','断点')
    await click('answer');await check('panel','终端答案');await click('answer')
    await screen('rail-repair')
    for(const k of 'DBEAC')await click('wire'+k)
  }else{
    await check('panel','返程联锁离线')
    await click('fixTrain');await click('submit');await check('feedback','自检')
    for(const k of '2031')await click('span'+k)
    assert.ok(await page.locator('.coldStart .tracker').evaluateAll(buttons=>
      buttons.length===4&&buttons.every(el=>el.scrollWidth<=el.clientWidth+1)))
    await screen('echo-dispatch')
  }
  await click('submit');await go(1.5);await check('sequenceTitle','防护墙')
  assert.ok(await page.locator('#modal').isHidden())
  await go(1.8);await screen(east?'west-wave':'east-wave')
  await go(3.6);await check('sequenceTitle','闭合中')
  await screen(east?'west-seal':'east-seal')
  if(east){
    await page.reload();await go(.1);await launch()
    await check('sequenceTitle','闭合中')
    await go(3.4)
  }else await page.locator('#sequenceSkip').evaluate(b=>b.click())
  assert.ok(await page.locator('#sequence').isHidden())
  await check('panel','自动驾驶')
  await click('depart');await go(1.5)
  await check('suitLabel','列车供氧')
  await screen(east?'rail-cabin':'rail-return')
  await press('v');await hold('w',2.85)
  await check('interact',east?'名册':'黑匣子')
  await press('e');await check('panel',east?'夜班名册':'黑匣子')
  await click('close')
  if(east){
    await go(15)
    await check('cycleName','已停车 · 墙门开启中');await check('subtask','0 km/h')
    const clear=await page.evaluate(()=>{
      const a=document.querySelector('#interact').getBoundingClientRect()
      const b=document.querySelector('#cycle').getBoundingClientRect()
      return a.bottom<=b.top||a.top>=b.bottom
    })
    assert.ok(clear,'Train controls overlap progress')
    await screen('rail-window')
    await press('m');await check('panel','双区铁路地图');await screen('rail-map');await press('m')
    await press('m');await click('caseFile');await check('panel','录音存档')
    assert.doesNotMatch(await text('panel'),/完整背景故事|避难舱|生命曲线|电磁锤|空车/)
    assert.equal(await page.locator('#panel [data-act="story"]').count(),0)
    await click('play-outbound');await go(.1);await click('close')
    await press('r');await go(.1);await check('suitLabel','列车供氧')
    await press('Escape');await click('save')
    const now=await current()
    assert.ok(now.train.moving&&now.train.aboard&&now.train.fixed&&now.position.x>250)
    await page.reload();await go(.1);await launch()
    await check('interact','名册')
    await check('suitLabel','列车供氧')
    await check('cycleName','墙门开启中');await check('subtask','0 km/h')
    await go(19.5);await screen('rail-cut')
    await hold('s',5.8);await check('interact','黑匣子')
    await hold('w',2.9)
  }else await hold('s',2.85)
  await press('v');await go(transitTime);await check('interact','接驳舱')
  await press('e');await go(.1)
  const at=await current()
  assert.equal(at.train.aboard,false)
  assert.equal(at.train.zone,Number(east))
  assert.equal(at.position.x,stops[Number(east)])
  await press('m');await screen(east?'echo-map':'west-map');await press('m')
  if(east){
    await press('e');await check('toast','电源离线')
    assert.equal(await page.locator('[data-act="depart"]').count(),0)
    assert.deepEqual(at.power,[true,false])
  }
  console.log('Rail journey passed:',east?'east with reload':'west')
}
await trainTrip(true)
await waitDeath();await revive()
assert.equal((await current()).position.x,stops[1],'Revival must stay on the east side')
assert.equal((await current()).train.fixed,true)
const carToNext=async()=>{
  await hold('w',1.3)
  await press('r');await go(.2);await hold('w',.45)
  await check('interact','驾驶')
  await press('e');await go(.1)
  await check('moveMode','驾驶');await guide(55);await dismount()
}
await generate(true)
await enter(4);await screen('array-phase')
for(const k of ['0-','0-','0-','1+','1+','2-','2-','2-','2-'])await click('pad'+k)
await click('submit');await leave(4)
await carToNext()
await enter(5);await screen('pump-flow')
for(const pair of ['01','12','20','12','20','12','01','12','20'])await click('pour'+pair)
await click('submit');await leave(5)
await carToNext()
await enter(6);await screen('monitor-panel')
for(const k of '0235')await click('med'+k)
await click('submit');await leave(6)
// This return leg exceeds the suit range. Guidance should stop at the rover.
await guide(12);await check('interact','驾驶')
await press('e');await go(.12);await guide(55);await dismount()
await trainTrip(false)
await carToNext()
await enter(7)
await screen('panel3')
for(const k of '2618')await press(k)
await press('Enter');await check('feedback','校验');await press('7')
await press('Enter');await check('dialogTitle','地球收到了')
await screen('win')
assert.doesNotMatch(await text('panel'),/避难舱|生命曲线|电磁锤/)
await click('story');await check('panel','第七声');await check('panel','B-6');await check('panel','电磁锤')
await screen('full-story');await click('storyBack')
await click('message');await check('dialogTitle','来自家')
await click('close');await go(.1);await check('link','已连接')
await press('m');await click('region');await click('story')
await check('panel','完整背景故事');await check('panel','两道墙')
await click('storyBack');await click('caseFile')
await check('panel','录音存档');await screen('case-file')
await click('close')
await page.reload();await go(.1);await launch();await check('link','已连接')
await press('Escape');await click('story');await check('panel','第七声');await click('storyBack');await press('Escape')
assert.ok(await page.locator('#film').isHidden())
await press('Escape');await click('intro');await go(1)
await page.locator('#filmSkip').evaluate(el=>el.click());await go(.1)
assert.ok(await page.locator('#film').isHidden())
await check('link','已连接')
assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('lunar-echo.4.slot1')).cans),0)
console.log('Reload from checkpoint, spent ice stock and button skip passed.')
await press('Escape');await click('restart');await click('reset');await go(.2)
assert.equal(await page.locator('#film').isVisible(),true)
await press('Space');await go(.1)
assert.equal(await page.locator('#film').isVisible(),false)
await check('link','失联');await check('objective','供电')
assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('lunar-echo.4.slot1')).cans),2)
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
