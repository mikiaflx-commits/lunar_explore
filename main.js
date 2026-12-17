import {t,isEN,setLanguage} from './locale.js'
import {createLobby} from './lobby.js'
import {saveBank} from './saves.js'
import {treasures} from './treasures.js'
import {yard,depots,inBreach} from './sites.js'
import {openingFilm} from './intro.js'
import {lockMessage} from './airlock.js'
import {callRover,travelGoal,atGate} from './drive.js'
import {exitDamage,oxygenRate,stepSuit,onSupply,roomGoal,syncStations,validLamp} from './systems.js'
import {deckMap,deckFor,safeDeckPosition,canUse,lifting} from './deck.js'
import {presets} from './lighting.js'
import {createAntenna} from './antenna.js'
import {startScene,player as p,rover as r,stations,range,heading,clamp,delta,resetPitch} from './world.js'
import {heightAt} from './terrain.js'
import {movement} from './movement.js'
import {drawCompass,drawRadar} from './navigation.js'
import {dialogs,$,icon,key} from './dialogs.js'
import {AudioSystem} from './audio.js'
import {createRadio} from './radio.js'

setLanguage(isEN()?'en':'zh')
const bank=saveBank(),audio=new AudioSystem(),world=$('world')
const sound=name=>audio.play(name)
const radio=createRadio(audio)
const spawn={...p},parking={...r}
const defaults=()=>({here:p,found:[],puzzles:{},extras:{},heard:[],taken:[],read:[],cans:2,lookTime:0,tank:false,health:100,failure:'',exitSpeed:0,maintenance:[],lamps:{},aimReady:false,stage:0,elapsed:0,active:false,first:false,indoor:null,cycling:null,speed:0,steer:0,drive:false,oxygen:100,path:null,drag:false})
const g={...defaults(),slot:null,menu:'',muted:false,music:true}
let scene,antenna,film,time=0,toastEnd=0,nextAuto=15
Object.defineProperty(g,'captions',{get:()=>radio.captions})
Object.defineProperty(g,'voices',{get:()=>radio.enabled})
Object.defineProperty(g,'track',{get:()=>audio.trackName()})
function toast(text,seconds=3){
  $('toast').textContent=text;toastEnd=time+seconds
}
function updateStations(animateRepair=false){
  syncStations(g,stations)
  scene.parkDish(g.aimReady||g.stage>=2)
  stations.forEach((s,i)=>{
    if(!animateRepair)s.shield?.userData.update(s.maintenance,0,false,s.repaired,true)
    s.obj.userData.setPowered(i<g.stage)
    s.obj.userData.setDoors(0,0)
    s.obj.userData.setPressure(g.indoor===s&&s.type!=='ice'?1:0)
  })
  if(g.cycling){
    const c=g.cycling
    c.s.obj.userData.setDoors(c.outer,c.inner)
    c.s.obj.userData.setPressure(c.pressure)
  }
  for(const s of depots)s.perimeter.userData.setOpen(s.gate)
  const linked=g.stage===stations.length
  $('link').innerHTML=icon(linked?'linkOn':'linkOff')+'<span>'+(linked?t('已连接地球','Earth online'):t('地球失联','Link lost'))+'</span>'
  $('link').style.color=linked?'var(--ice)':''
  document.querySelector('.topRight [data-act="sound"]').innerHTML=icon(g.muted?'audioOff':'audioOn')
}
function save(){
  if(g.slot===null)return false
  nextAuto=time+15
  return bank.save(g,p,r)
}
function solved(){
  // Old guidance messages must not reappear when the console closes.
  toast('',0)
  g.stage++;save();updateStations(true);sound('lift')
  if(g.stage<stations.length){sound('solved');return}
  sound('victory')
  radio.play('end',{id:'saved',gap:.46},{id:'reply',gap:.65,after:'seventh'},{id:'last',gap:4.45})
  if(!radio.busy)sound('seventh')
}
function fail(cause){
  if(g.menu==='failed')return
  radio.stop();ctrl.stop()
  g.health=0;g.failure=cause;g.drag=false
  toast('',0)
  $('hud').hidden=true
  $('injury').className=''
  ui.open('failed')
  sound('lost')
  save()
}
function dismounted(speed){
  const loss=exitDamage(speed)
  g.exitSpeed=speed
  g.health=Math.max(0,g.health-loss)
  if(!g.health){fail('fall');return}
  sound('impact')
  $('injury').classList.remove('hit')
  void $('injury').offsetWidth
  $('injury').classList.add('hit')
  toast(t('跳车受伤','Hard landing')+'   −'+loss+' HP',2.2)
  save()
}
function rescue(revive=false){
  radio.stop()
  ctrl.stop()
  Object.assign(p,spawn);Object.assign(r,parking)
  Object.assign(g,{cycling:null,indoor:null,drive:false,oxygen:100,lookTime:0})
  if(revive){
    g.health=100;g.failure='';g.exitSpeed=0;g.active=false
    $('hud').hidden=false
    $('injury').className=''
  }
  updateStations();save()
  if(revive){toast(t('已在着陆点复活 · 调查进度已保留','Revived at the landing site · Progress kept'));sound('enter');return}
  toast(t('应急救援已将你和月球车送回着陆点，氧气补满，任务进度保留。','Rescued with your rover. Oxygen restored and progress kept.'),6);sound('radio')
}
function reset(){launch(g.slot,true)}
const ctrl=movement(g,sound,toast,dismounted)
const ui=dialogs(g,{release:ctrl.release,solved,sound,reset,save,voice:(scene,id)=>radio.play(scene,id),stopVoice:radio.stop})
const lobby=createLobby(g,bank,audio,launch,radio)
function home(){
  $('injury').className=''
  radio.stop()
  if(document.pointerLockElement)document.exitPointerLock()
  if(g.slot!==null)save()
  ui.close();ctrl.stop()
  antenna?.dispose();antenna=null
  lobby.show()
  scene.titleFrame(time,true)
  $('loading').hidden=true
}
function launch(slot,newGame){
  radio.stop()
  ctrl.stop();ui.reset()
  Object.assign(p,spawn);Object.assign(r,parking);Object.assign(g,defaults(),{slot,menu:''})
  for(const s of depots){s.on=false;s.gate=0}
  if(!newGame)bank.load(g,p,r)
  if(!newGame&&!g.heard.includes('call'))g.heard.push('call')
  toastEnd=0;nextAuto=time+15
  updateStations()
  if(g.indoor&&!g.cycling)Object.assign(p,safeDeckPosition(g.indoor,p))
  if(!antenna)antenna=createAntenna(g,scene,audio,onAim)
  if(newGame){save();showIntro()}
  else{
    toast(t('已读取存档 ','Loaded save ')+String(slot+1).padStart(2,'0'))
    endIntro()
    if(!g.health)fail(g.failure)
  }
}
function onAim(mode,ok){
  ctrl.release()
  if(mode==='practice'){
    toast(ok?t('天线练习完成　·　已返回原任务','Training complete · Back to mission'):t('已退出天线练习','Training closed'),2.6)
  }else if(ok){save();ui.open('puzzle')}
  else toast(t('已退出校准，按 E 可重新连接远程天线。','Press E at the console to reconnect to the dish.'))
}
function showIntro(){
  radio.stop()
  if(document.pointerLockElement)document.exitPointerLock()
  ui.close();ctrl.release();g.menu='intro'
  $('hud').hidden=true
  film.start()
}
function endIntro(){
  g.menu=''
  $('hud').hidden=false
  scene.parkDish(g.aimReady||g.stage>=2)
  scene.render(.01,time,g);hud()
  $('loading').hidden=true;initial=false
  world.focus({preventScroll:true})
}
function nearItem(limit){
  if(g.indoor||g.cycling)return
  let next
  for(const item of treasures){
    if(g.found.includes(item.id)||yard(item.x,item.z)!==yard(p.x,p.z))continue
    const d=range(p,item)
    if(d<limit){next=item;limit=d}
  }
  return next
}
function getAction(){
  const item=!g.drive&&!g.path&&nearItem(2.8)
  if(!item)return ctrl.getAction()
  return {label:t('拾取遗失物','Recover object'),do(){
    g.found=[...g.found,item.id]
    sound('treasure');save();ctrl.release()
    lobby.openCollection(treasures.indexOf(item))
  }}
}
function interact(){
  const a=getAction()
  if(!a){
    if(g.indoor?.type==='ice'&&p.z-g.indoor.z>-5)toast(t('橙色箭头通往内舱，青色箭头通往出口。','Amber arrows lead inside. Cyan arrows lead out.'))
    else if(!g.cycling)toast(t('靠近月球车、气闸或终端后，点击左键或按 E 交互。','Click or press E near an airlock, console or rover.'),2.4)
    return
  }
  if(a.device){
    if(a.device==='journal'&&!g.read.includes(g.indoor.id)){
      g.read=[...g.read,g.indoor.id];save();sound(radio.enabled?'click':'radio')
    }else sound('enter')
    ui.open(a.device)
  }else if(a.terminal){
    const i=stations.indexOf(a.terminal)
    if(!a.terminal.maintenance){sound('error');return}
    if(i===1&&i===g.stage&&!g.aimReady){
      document.exitPointerLock?.();ctrl.release();antenna.enter(false)
    }else if(i===g.stage){ui.open('puzzle');sound('enter')}
    else{sound('error');toast(t('终端未就绪，请先','First, complete this objective — ')+stations[g.stage].mission+t('。','.'))}
  }else a.do()
}
function useTank(){
  if(!g.tank){toast(t('在制氧正常的站点可领取备用瓶。','Collect a spare bottle at a working oxygen station.'));return}
  if(g.oxygen>99){toast(t('主氧罐已满。','Oxygen tank full.'));return}
  g.tank=false;g.oxygen=Math.min(100,g.oxygen+50)
  save();sound('pressure');toast(t('备用瓶已接入，氧气余量 ','Spare attached · Oxygen ')+Math.ceil(g.oxygen)+t('%。','%.'),3)
}
function action(a){
  if(g.menu==='failed'&&a!=='respawn'&&a!=='home')return
  audio.unlock()
  if(a==='respawn'&&g.menu==='failed'){ui.close();rescue(true);return}
  if(a!=='sound')sound('click')
  if(a==='save'){
    const ok=save()
    ui.close()
    toast(ok?t('已保存到存档 ','Saved to slot ')+String(g.slot+1).padStart(2,'0'):t('本机存储不可用，仅在本次运行中保留。','Storage unavailable. This session only.'))
    return
  }
  if(a==='home'){home();return}
  if(a==='nextTrack'){
    g.music=true;audio.setMusic(true)
    if(g.muted)action('sound')
    audio.nextTrack();ui.open('pause');return
  }
  if(a==='collection'){ctrl.release();lobby.openCollection();return}
  if(a==='intro'){showIntro();return}
  if(a==='call'){if(g.menu)ui.close();callRover(g,toast,sound);return}
  if(a==='rescue'){ui.close();rescue();return}
  if(a==='iceCan'){
    if(g.indoor?.type!=='ice'||g.cans<=0||g.oxygen>=99)return
    g.cans--;g.oxygen=Math.min(100,g.oxygen+50)
    save();ui.close();sound('pressure');toast(t('已接入应急氧　·　柜内剩余 ','Emergency oxygen used · ')+g.cans+t(' 瓶。',' bottles left.'));return
  }
  if(a.startsWith('walk-')){ui.close();g.active=true;ctrl.guide(a.slice(5));return}
  if(a==='bottle'||a==='refill'){
    if(!g.indoor||g.indoor.type==='ice')return
    if(a==='bottle'){
      g.taken=[...g.taken,g.indoor.id];g.tank=true;save()
    }
    g.oxygen=100;ui.close();sound('pressure')
    toast(a==='refill'?t('主氧罐已补满','Oxygen refilled'):t('已携带备用瓶，按 B 使用。','Spare bottle acquired. Press B to use.'),3);return
  }
  if(a==='maintenance'||a.startsWith('lamp')){
    const s=g.indoor
    if(g.menu!=='lights'||!s)return
    const atPanel=canUse(s,p,'lights')
    if(a==='maintenance'){
      if(!atPanel||s.maintenance)return
      g.maintenance.push(s.id)
      sound('door')
    }else{
      if(!s.repaired||!atPanel&&!canUse(s,p,'terminal'))return
      const mode=a==='lampCustom'?$('lampColor').value:Number(a.slice(4))
      if(!validLamp(mode))return
      g.lamps[s.id]=mode
      sound('enter')
      toast(t('照明 · ','Lights · ')+(presets[mode]||mode.toUpperCase()),1.8)
    }
    syncStations(g,stations);save();ui.close()
    return
  }
  if(a==='practice'){
    document.exitPointerLock?.();ui.close();antenna.enter(true);return
  }
  if(a==='voices'){
    radio.toggle();ui.open('pause');return
  }
  if(a==='music'){
    g.music=!g.music;audio.setMusic(g.music)
    if(g.music&&g.muted)action('sound')
    ui.open('pause');return
  }
  if(g.menu&&ui.handle(a))return
  if(a==='pause')$('hud').hidden=false
  if(a==='sound'){
    g.muted=!g.muted;audio.setMuted(g.muted)
    document.querySelector('.topRight [data-act="sound"]').innerHTML=icon(g.muted?'audioOff':'audioOn')
    if(g.menu==='pause')ui.open('pause')
  }else if(a==='map'||a==='pause'||a==='help'){
    if(g.menu===a)ui.close();else ui.open(a)
  }else if(a==='guide'){
    ui.close();g.active=true;ctrl.guide()
  }else if(!g.menu){
    if(a==='useTank')useTank()
    if(a==='interact'){g.active=true;interact()}
    if(a==='view'){
      g.first=!g.first;p.pitch=resetPitch
      if(g.drive)p.yaw=r.yaw
    }
  }
}
document.addEventListener('click',e=>{
  const caption=e.target.closest('#panel button[data-caption]')
  if(caption&&g.menu==='pause'){
    radio.setCaptions(caption.dataset.caption)
    ui.open('pause');return
  }
  const el=e.target.closest('button[data-act]')
  if(el){action(el.dataset.act);el.blur()}
  else if(e.target===$('modal')&&g.menu!=='failed')ui.close()
})
const aliases={KeyJ:'collection',KeyR:'call',KeyB:'useTank',KeyT:'practice',KeyM:'map',KeyH:'help',KeyV:'view',KeyE:'interact',Escape:'pause'}
const movementKeys=['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','ShiftLeft','ShiftRight','Space']
addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return
  const code=e.code
  if(g.menu==='home'||g.menu==='collection'){
    if(!e.repeat)lobby.keydown(e)
    return
  }
  if(g.menu==='intro'){
    if(e.repeat){e.preventDefault();return}
    if(code==='Escape'||code==='Space'||code==='Enter'&&e.target.id!=='filmSound'){
      e.preventDefault();audio.unlock();film.finish()
    }else if(code==='KeyM'){e.preventDefault();film.toggle()}
    return
  }
  audio.unlock()
  if(g.menu==='failed'){
    if(!e.repeat&&code==='Enter'&&e.target.tagName!=='BUTTON'){e.preventDefault();action('respawn')}
    return
  }
  if(g.menu==='aim'){
    e.preventDefault();antenna.keydown(e);return
  }
  if(g.menu){
    if(e.repeat)return
    if(code==='Escape'){e.preventDefault();ui.close();return}
    if(code==='KeyT'&&g.menu==='pause'){action('practice');return}
    if(g.menu==='puzzle'&&code==='KeyH')action('answer')
    else if(g.menu==='puzzle'&&code==='Enter'&&e.target.tagName!=='BUTTON')action('submit')
    else if(g.menu==='puzzle'&&g.stage===4){
      if(/^[0-9]$/.test(e.key))action('num'+e.key)
      if(code==='Backspace')action('erase')
    }else if(aliases[code]===g.menu)ui.close()
    return
  }
  if(code==='Tab'){
    e.preventDefault()
    world.classList.add('released')
    document.exitPointerLock?.()
    return
  }
  if(code==='KeyC'&&!e.repeat){$('hud').hidden=!$('hud').hidden;return}
  if(aliases[code]){
    if(!e.repeat)action(aliases[code])
    e.preventDefault()
  }
  if(movementKeys.includes(code)){
    e.preventDefault();g.active=true
    if(e.repeat&&!ctrl.keys.has(code))return
    if(!e.repeat&&code==='Space')ctrl.jump()
    ctrl.keys.add(code)
  }
})
addEventListener('keyup',e=>ctrl.keys.delete(e.code))
// Ordinary mouse motion works immediately. Locking only removes screen edges.
// Touch users can still look with a swipe and operate equipment with a tap.
let pointer,px,py,swiped=false
function look(dx,dy,sensitivity){
  if(g.menu||g.path||(!dx&&!dy))return
  p.yaw+=dx*sensitivity
  p.pitch=clamp(p.pitch-dy*sensitivity,-1.19,1.22)
  g.lookTime=1.7
}
document.addEventListener('pointerlockchange',()=>{
  if(document.pointerLockElement===world&&(g.menu||world.classList.contains('released')))document.exitPointerLock()
})
// Listen across the whole scene, including the HUD. Keep the last unlocked
// position while a menu is open in case the first motion reports zero delta.
let mouseX,mouseY
document.addEventListener('mousemove',e=>{
  if(e.sourceCapabilities?.firesTouchEvents)return
  let dx=e.movementX,dy=e.movementY
  if(document.pointerLockElement!==world){
    if(!dx&&!dy&&mouseX!=null){dx=e.clientX-mouseX;dy=e.clientY-mouseY}
    mouseX=e.clientX;mouseY=e.clientY
  }
  look(dx,dy,.0036)
})
document.addEventListener('mouseleave',()=>{mouseX=mouseY=undefined})
world.addEventListener('pointerdown',e=>{
  if(g.menu||e.pointerType==='mouse'||g.drag)return
  audio.unlock();g.drag=true;swiped=false;pointer=e.pointerId;px=e.clientX;py=e.clientY
  world.setPointerCapture(pointer)
})
world.addEventListener('pointermove',e=>{
  if(!g.drag||e.pointerId!==pointer)return
  const dx=e.clientX-px,dy=e.clientY-py
  if(!swiped&&Math.abs(dx)+Math.abs(dy)<5)return
  swiped=true;look(dx,dy,.006)
  px=e.clientX;py=e.clientY
})
function useScene(){
  audio.unlock()
  if(getAction())action('interact')
  else g.active=true
}
// A tap immediately after a swipe may have no compatibility click.
world.addEventListener('pointerup',e=>{
  if(!g.drag||e.pointerId!==pointer)return
  g.drag=false
  if(!g.menu&&!swiped&&e.button===0&&Math.abs(e.clientX-px)+Math.abs(e.clientY-py)<5)useScene()
})
world.addEventListener('lostpointercapture',e=>{if(e.pointerId===pointer)g.drag=false})
world.addEventListener('touchend',e=>{if(e.cancelable)e.preventDefault()},{passive:false})
world.addEventListener('contextmenu',e=>e.preventDefault())
world.addEventListener('click',e=>{
  if(g.menu||e.button!==0||e.pointerType&&e.pointerType!=='mouse'||e.sourceCapabilities?.firesTouchEvents)return
  world.classList.remove('released')
  useScene()
  if(!g.menu&&e.isTrusted&&!document.pointerLockElement){
    try{world.requestPointerLock?.()?.catch(()=>{})}catch{}
  }
})
const stick=$('stick')
function joystick(e){
  const b=stick.getBoundingClientRect(),k=b.width*.34
  const x=e.clientX-b.x-b.width/2,y=e.clientY-b.y-b.height/2
  const len=Math.max(k,Math.hypot(x,y))
  ctrl.stick.x=x/len;ctrl.stick.z=-y/len
  stick.firstElementChild.style.transform='translate('+k*ctrl.stick.x+'px,'+(-k*ctrl.stick.z)+'px)'
}
stick.onpointerdown=e=>{audio.unlock();stick.setPointerCapture(e.pointerId);g.active=true;joystick(e)}
stick.onpointermove=e=>{if(stick.hasPointerCapture(e.pointerId))joystick(e)}
stick.onlostpointercapture=ctrl.release
addEventListener('blur',()=>{ctrl.release();g.drag=false})
addEventListener('pagehide',e=>{
  save()
  radio.stop()
  if(!e.persisted){scene?.dispose();audio.ctx?.close().catch(()=>{})}
})
document.addEventListener('visibilitychange',()=>{
  radio.sync(g.menu,document.hidden)
  if(document.hidden)save()
  if(document.hidden&&g.active&&!g.menu)ui.open('pause')
  if(document.hidden){audio.update(.1,{paused:true});audio.setAntenna(0,-1)}
})

// Keep field dialogue brief and local. It never names a route or a solution.
function fieldVoice(){
  if(!g.active||g.cycling||radio.busy||g.oxygen<35||g.stage>=stations.length)return
  const here=g.indoor
  const cue=here?(here===stations[g.stage]?here.type:null):g.drive?'rover':g.stage===0&&g.elapsed>1?'call':null
  if(!cue||g.heard.includes(cue))return
  g.heard.push(cue)
  if(cue==='control')radio.play('',cue,{id:'answer',gap:1.3})
  else radio.play('',cue)
}
function update(dt){
  time+=dt
  if(g.active&&g.stage<stations.length)g.elapsed+=dt
  ctrl.move(dt)
  const result=stepSuit(g,dt)
  if(!g.health){fail('oxygen');return}
  if(result==='empty'){
    sound('warning')
    toast(t('氧气耗尽 · 生命值下降','Oxygen depleted · Losing health'),4)
  }else if(result==='reserve'){
    sound('pressure')
    toast(t('备用瓶已自动接入 · O₂ +50%','Reserve connected · O₂ +50%'),2.4)
    save()
  }else if(result==='warning'){
    sound('warning')
    toast(g.indoor?.type==='ice'&&g.cans?t('低氧 · M 查看应急氧瓶','Low O₂ · M for emergency bottles'):t('氧气不足 · 返回月球车或按 H 求救','Low O₂ · Return to rover or press H for rescue'),4)
  }
  if(g.active&&time>=nextAuto)save()
}
function setText(id,text){const el=$(id);if(el.textContent!==text)el.textContent=text}
function marker(el,x,y,offset){
  el.style.transform='translate('+Math.round(x)+'px,'+Math.round(y)+'px) translate(-50%,'+offset+')'
}
function markers(goal,dir){
  const target=$('target'),vehicle=$('vehicle')
  const d=goal?range(p,goal):0
  target.hidden=!goal||!!g.cycling||d<2.85||goal.gate&&d<17||goal.car&&d<3.95
  let gx=-300,gy=-300
  if(!target.hidden){
    const pt=scene.project(goal.x,goal.y,goal.z)
    const edge=!pt.front||pt.x<80||pt.x>innerWidth-80||pt.y<120||pt.y>innerHeight*.85
    target.classList.toggle('edge',edge)
    const sign=delta(dir,p.yaw)<0?-1:1
    gx=edge?(sign<0?82:innerWidth-82):pt.x
    gy=edge?innerHeight*.51:pt.y
    const card=document.querySelector('.mission').getBoundingClientRect()
    if(gx<card.right+62&&gy-96<card.bottom)gy=card.bottom+98
    const tag=(edge&&sign<0?'◀ ':'')+goal.name+'<b>'+Math.round(d)+' m</b>'+(edge&&sign>0?' ▶':'')
    if($('tLabel').innerHTML!==tag)$('tLabel').innerHTML=tag
    marker(target,gx,gy,'-100%')
  }
  const dist=range(p,r)
  vehicle.hidden=!!goal?.car||g.drive||!!g.indoor||!!g.cycling||dist<3.95||dist>35
  if(!vehicle.hidden){
    const pos=scene.project(r.x,heightAt(r.x,r.z)+.1,r.z)
    let y=Math.min(innerHeight*.74,pos.y+clamp(840/dist,20,innerHeight*.14))
    if(!pos.front||pos.x<65||pos.x>innerWidth-65||Math.abs(pos.x-gx)<145&&Math.abs(y-gy)<95||y<100||pos.y>innerHeight*.83)vehicle.hidden=true
    else{
      const label=t('月球车<b>','Rover<b>')+Math.round(dist)+' m</b>'
      if($('vLabel').innerHTML!==label)$('vLabel').innerHTML=label
      marker(vehicle,pos.x,y,'-50%')
    }
  }
}
function hud(){
  const s=stations[g.stage],inside=g.indoor
  const inPassage=inside?.type==='ice'&&inBreach(p.x,p.z)&&p.z-inside.z> -4.2
  let goal=travelGoal(g)
  if(inPassage)goal=null
  else if(inside&&s){
    const device=deckFor(inside)[roomGoal(inside,s)]
    goal={x:inside.x+device.x,z:inside.z+device.z,y:2.2,name:device.label}
  }else if(goal)goal.y=goal.car?2.12:goal.gate?4.8:goal.passage?2.25:3.65
  const dir=goal?heading(p,goal):null
  drawCompass($('compass'),p.yaw,dir)
  if(inside&&!g.cycling)deckMap($('radar'),inside,p,roomGoal(inside,s),g.read.includes(inside.id),inside.type==='ice'?g.cans===0:g.taken.includes(inside.id),true)
  else drawRadar($('radar'),p,r,stations,g.stage)
  $('reserve').hidden=!g.tank
  $('hud').classList.toggle('indoors',!!inside&&!g.cycling)
  if(time>=toastEnd)setText('toast','')
  markers(goal,dir)
  const item=nearItem(26),ping=$('echoMarker')
  ping.hidden=true
  if(item&&range(p,item)>(g.drive?0:2.8)){
    const pt=scene.project(item.x,heightAt(item.x,item.z)+1.45,item.z)
    const onScreen=pt.front&&pt.x>60&&pt.x<innerWidth-60&&pt.y>104&&pt.y<innerHeight*.79
    const side=delta(heading(p,item),p.yaw)<0?-1:1
    const x=onScreen?pt.x:side===1?innerWidth-65:65
    ping.hidden=false
    const label=(!onScreen&&side===-1?'◀ ':'')+icon('archive')+Math.ceil(range(p,item))+' m'+(!onScreen&&side===1?' ▶':'')
    if(ping.dataset.label!==label){ping.dataset.label=label;ping.innerHTML=label}
    marker(ping,x,onScreen?pt.y:innerHeight*.62,'-100%')
  }
  $('actionRow').classList.toggle('inlock',!!g.cycling)
  $('actionRow').classList.toggle('driving',g.drive)
  const stage='0'+Math.min(g.stage+1,5)+' <b>/ 05</b>'
  if($('stage').innerHTML!==stage)$('stage').innerHTML=stage
  setText('objective',s?s.mission:t('地月通信已恢复','Link to Earth restored'))
  const gate=g.drive&&atGate(p.x,p.z)
  const failed=inside?.type==='ice'
  setText('subtask',g.cycling?lockMessage(g.cycling,p):gate?t('门区内请继续行驶','Drive clear of the gate'):
    lifting(inside)?t('屏蔽门上升中','Bulkhead rising'):!s?t('任务完成 · 自由探索','Free exploration'):
    inPassage?t('检修通道 · 失压','Passage · Vacuum'):
    inside===s&&!s.maintenance?t('走廊终端 · 进入维修模式','Corridor console · Maintenance'):
    inside===s?failed?t('0 kPa · M 查找应急氧','0 kPa · M for bottles'):t('前往主控台 · M 舱内地图','Console · M for deck map'):
    failed?t('沿东侧检修通道撤离','Exit via service passage'):
    inside?t('通过气闸离开','Exit via airlock · ')+inside.name:goal.car?t('前往月球车 · R 召回','Find rover · R to recall'):goal.gate?t('驾车穿过','Drive through ')+goal.name:
    s.type==='ice'?g.drive?t('气闸锁死 · 驶往停车区','Lock sealed · Park rover'):t('东侧检修通道 · 绕过塌方','East passage · Detour'):
    g.drive&&range(p,goal)<15?t('下车步行至南侧气闸','Exit rover at south lock'):t('前往','Go to ')+s.name)
  setText('suitLabel',!g.oxygen?t('缺氧','Hypoxia'):g.cycling?t('密封','Sealed'):failed?t('独立供氧','Suit only'):inside?t('舱内补氧','Refilling'):g.drive?t('车载供氧','Rover O₂'):g.oxygen<25?t('氧气不足','Low O₂'):t('正常','Nominal'))
  setText('o2Time',!onSupply(g)?'≈ '+Math.ceil(g.oxygen/oxygenRate(g))+' s':'')
  const low=g.health<=30
  $('health').firstChild.nodeValue=Math.ceil(g.health)
  $('healthBar').style.width=g.health+'%'
  $('hud').classList.toggle('critical',low||!g.oxygen)
  $('injury').classList.toggle('hypoxia',!g.oxygen&&!g.menu)
  $('oxygenBar').style.width=g.oxygen+'%'
  const color=g.oxygen<25?'var(--amber)':'var(--ice)'
  $('oxygenBar').style.background=color;$('suitLabel').parentElement.style.color=color
  $('oxygen').firstChild.nodeValue=Math.ceil(g.oxygen)
  setText('viewMode',g.first?t('第三人称','Third person'):t('第一人称','First person'))
  setText('moveMode',g.drive?t('驾驶','Drive'):t('移动','Move'))
  const a=getAction(),button=$('interact')
  if(button.dataset.label!==(a?.label||'')){
    button.dataset.label=a?.label||''
    button.innerHTML=a?key(t('左键 / E','Click / E'))+a.label:''
  }
  setText('speed',g.drive?(g.speed?Math.max(1,Math.round(Math.abs(g.speed)*3.6)):0)+' km/h':'')
  $('cycle').style.display=g.cycling?'block':'none'
  if(g.cycling){
    const {pressure}=g.cycling
    setText('cycleName',lockMessage(g.cycling,p))
    setText('cycleVal',(pressure*101.3).toFixed(1)+' kPa')
    document.querySelector('#cycle i').style.width=pressure*100+'%'
  }
}
let last=performance.now(),initial=true,paused=false
function frame(t){
  radio.sync(g.menu,document.hidden)
  const dt=clamp((t-last)/1000,.0001,.29)
  last=t
  if(g.menu==='home'){
    if(!document.hidden){time+=dt;scene.titleFrame(time);audio.update(dt,{paused:false,oxygen:100});lobby.update()}
    paused=false;requestAnimationFrame(frame);return
  }
  if(g.menu==='intro'){
    if(!document.hidden){
      film.update(dt)
      $('loading').hidden=true
    }
    paused=false;requestAnimationFrame(frame);return
  }
  if(g.menu==='aim'){
    if(!document.hidden){
      antenna.update(dt)
      audio.update(dt,{indoors:true,paused:false,oxygen:100})
    }
    paused=false;requestAnimationFrame(frame);return
  }
  if(!g.menu&&!document.hidden){
    let left=dt
    while(left>0&&!g.menu){const h=Math.min(.025,left);update(h);left-=h}
    if(!g.menu){fieldVoice();scene.render(dt,time,g);hud()}
    if(initial){$('loading').hidden=true;initial=false}
    paused=false
  }
  // The final repair opens the shield even with the ending log on screen.
  if(!document.hidden&&lifting(g.indoor)&&(g.menu==='end'||g.menu==='message'))scene.render(dt,time,g)
  if(!paused)audio.update(dt,{moving:!!g.speed,driving:g.drive,speed:g.speed,indoors:!!g.indoor,oxygen:g.oxygen,paused:!!g.menu})
  if(g.menu)paused=true
  requestAnimationFrame(frame)
}
try{
  scene=startScene(world)
  film=openingFilm(scene,audio,endIntro,radio)
  home()
  requestAnimationFrame(frame)
}catch(e){
  console.error(e)
  $('loading').innerHTML='<h1>LUNAR ECHO</h1><p>'+t('无法启动 3D 画面，请在启用硬件加速和 WebGL 2 的浏览器中打开。','Use a browser with hardware acceleration and WebGL 2 enabled.')+'</p>'
}
