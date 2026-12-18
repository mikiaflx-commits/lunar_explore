import {t,isEN,setLanguage} from './locale.js'
import {createLobby} from './lobby.js'
import {saveBank} from './saves.js'
import {treasures} from './treasures.js'
import {yard,depots,inBreach} from './sites.js'
import {playback} from './sequence.js'
import {openingFilm} from './intro.js'
import {lockMessage} from './airlock.js'
import {callRover,travelGoal,atGate} from './drive.js'
import {plants} from './plants.js'
import {newGrid,openLock,requestPressure,fillCabin,sealTime,fillTime,airLevel,canService} from './systems.js'
import {exitDamage,oxygenRate,stepSuit,onSupply,roomGoal,syncStations,validLamp} from './systems.js'
import {deckMap,deckFor,safeDeckPosition,canUse,lifting} from './deck.js'
import {presets} from './lighting.js'
import {createAntenna} from './antenna.js'
import {startScene,player as p,rover as r,stations,range,heading,clamp,delta,resetPitch} from './world.js'
import {heightAt} from './terrain.js'
import {movement} from './movement.js'
import {mouseLook} from './mouse.js'
import {fullscreen} from './fullscreen.js'
import {drawCompass,drawRadar} from './navigation.js'
import {dialogs,$,icon,key} from './dialogs.js'
import {railState,railObjective,railParking,trainSpeed,trainX,advanceTrain,advanceDock,wallTime,depart,disembark,nearExit,platformNear,transitTime,railPhase,door,gateProgress} from './rail.js'
import {zoneAt,stops,trackZ} from './zones.js'
import {AudioSystem} from './audio.js'
import {createRadio} from './radio.js'

setLanguage(isEN()?'en':'zh')
const bank=saveBank(),audio=new AudioSystem(),world=$('world')
const sound=name=>audio.play(name)
const radio=createRadio(audio)
const spawn={...p},parking={...r}
const defaults=()=>({...newGrid(),here:p,train:railState(),found:[],puzzles:{},extras:{},heard:[],taken:[],read:[],cans:2,lookTime:0,tank:false,health:100,failure:'',exitSpeed:0,maintenance:[],lamps:{},aimReady:false,stage:0,elapsed:0,active:false,first:false,sequence:null,indoor:null,cycling:null,sealing:null,speed:0,steer:0,drive:false,oxygen:100,path:null,drag:false})
const g={...defaults(),slot:null,menu:'',muted:false,music:true}
let scene,antenna,film,restartFilm,time=0,toastEnd=0,nextAuto=15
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
    s.obj.userData.setPowered(s.repaired,s.powered,s.pressurized)
    const open=s.pumping?Math.max(0,1-g.filling/sealTime):Number(openLock(s))
    s.obj.userData.setDoors(open,open)
    s.obj.userData.setPressure(s.pumping?airLevel(g.filling):Number(s.pressurized&&g.indoor===s))
  })
  if(g.cycling){
    const c=g.cycling
    c.s.obj.userData.setDoors(c.outer,c.inner)
    c.s.obj.userData.setPressure(c.pressure)
  }
  for(const s of depots){
    if(!s.repaired){s.gate=1;s.on=true}
    s.perimeter.userData.setOpen(s.gate)
  }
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
function solved(type){
  const zone=g.train.zone
  if(type===plants[zone].id){
    if(g.drive||g.indoor||g.train.aboard||range(p,plants[zone])>2.8)return
    g.power[zone]=true
    return startSequence('grid')
  }
  if(type==='train'||type==='eastRail'){
    if(!g.power[zone]||g.restarted[zone]||!platformNear(p,zone))return
    g.restarted[zone]=true
    g.train.fixed=true;g.train.unlock=0;g.train.seal=1
    return startSequence('rail')
  }
  if(!g.indoor?.maintenance||g.indoor!==stations[g.stage]||type!==g.indoor.type)return
  // Old guidance messages must not reappear when the console closes.
  toast('',0)
  g.stage++;save();updateStations(true);sound('lift')
  if(g.stage<stations.length){sound('solved');return}
  sound('victory')
}
function showSequence(){
  ctrl.stop()
  radio.stop()
  g.menu='sequence'
  $('modal').hidden=true
  $('hud').hidden=true
  $('loading').hidden=true
  restartFilm.start(g)
}
function startSequence(kind){
  g.sequence={kind,zone:g.train.zone,elapsed:0}
  updateStations()
  save()
  sound('solved')
  showSequence()
  return true
}
function finishSequence(){
  if(!g.sequence)return
  const rail=g.sequence.kind==='rail'
  if(rail)advanceDock(g.train,wallTime)
  audio.stopDoor()
  $('sequence').hidden=true
  g.sequence=null
  updateStations()
  save()
  $('hud').hidden=false
  toast('',0)
  scene.render(0,time,g)
  hud()
  if(rail){
    ui.open('dispatch')
    sound('enter')
  }else{
    ui.close()
    toast(plants[g.train.zone].name+t(' · 已接入应急供电',' · Emergency grid online'),3)
  }
}
function storyAudio(){
  if(g.stage!==stations.length)return
  radio.play('story',{id:'saved',gap:.46},{id:'reply',gap:.65,after:'seventh'},{id:'last',gap:4.45},{id:'receipt',gap:1.6})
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
  applyImpact('fall',speed,exitDamage(speed))
}
function crashed(speed,damage){
  sound('crash')
  if(damage>0)applyImpact('crash',speed,damage)
}
function applyImpact(cause,speed,loss){
  g.exitSpeed=speed
  g.health=Math.max(0,g.health-loss)
  if(!g.health){fail(cause);return}
  if(cause==='fall')sound('impact')
  $('injury').classList.remove('hit')
  void $('injury').offsetWidth
  $('injury').classList.add('hit')
  const label=cause==='crash'?t('月球车碰撞','Rover collision')+' · '+Math.round(speed*3.6)+' km/h':t('跳车受伤','Hard landing')
  toast(label+'   −'+loss+' HP',2.2)
  save()
}
function rescue(revive=false){
  if(g.train.aboard)return
  const east=zoneAt(p.x,p.z)===1
  radio.stop()
  ctrl.stop()
  Object.assign(p,spawn);Object.assign(r,parking)
  if(east){
    Object.assign(p,{x:stops[1],z:trackZ+13})
    Object.assign(r,railParking(1))
  }
  Object.assign(g,{cycling:null,sealing:null,filling:null,indoor:null,drive:false,oxygen:100,lookTime:0})
  if(revive){
    g.health=100;g.failure='';g.exitSpeed=0;g.active=false
    $('hud').hidden=false
    $('injury').className=''
  }
  updateStations();save()
  if(east){
    toast(t('回声谷站 · 氧气已补满，进度已保留','Echo Basin · Oxygen restored, progress kept'));sound('enter');return
  }
  if(revive){toast(t('已在着陆点复活 · 调查进度已保留','Revived at the landing site · Progress kept'));sound('enter');return}
  toast(t('应急救援已将你和月球车送回着陆点，氧气补满，任务进度保留。','Rescued with your rover. Oxygen restored and progress kept.'),6);sound('radio')
}
function reset(){launch(g.slot,true)}
const ctrl=movement(g,sound,toast,dismounted,crashed)
const mouse=mouseLook(world,g,look)
const toggleFullscreen=fullscreen()
const ui=dialogs(g,{release:ctrl.release,resume:mouse.resume,solved,sound,reset,save,storyAudio,voice:(scene,id)=>radio.play(scene,id),stopVoice:radio.stop})
const lobby=createLobby(g,bank,audio,launch,radio,mouse.resume)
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
  if(newGame)p.body=p.yaw=heading(p,plants[0])
  else bank.load(g,p,r)
  if(!newGame&&!g.heard.includes('call'))g.heard.push('call')
  toastEnd=0;nextAuto=time+15
  updateStations()
  if(g.indoor&&!g.cycling)Object.assign(p,safeDeckPosition(g.indoor,p))
  if(!antenna)antenna=createAntenna(g,scene,audio,onAim)
  if(g.sequence){showSequence();return}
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
  if(!g.menu)mouse.resume()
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
  mouse.resume()
}
function nearItem(limit){
  if(g.train.aboard||g.indoor||g.cycling)return
  let next
  for(const item of treasures){
    if(g.found.includes(item.id)||yard(item.x,item.z)!==yard(p.x,p.z))continue
    const d=range(p,item)
    if(d<limit){next=item;limit=d}
  }
  return next
}
function getAction(){
  const q=g.train
  if(q.aboard){
    if(nearExit(p,q))return {label:g.power[q.zone]?t('经接驳舱下车','Exit via transfer lock'):t('备用电池 · 接驳舱下车','Battery · Emergency exit'),do(){
      if(!disembark(q,p))return
      ctrl.stop();sound('pressure');save()
    }}
    if(!g.restarted[q.zone])return null
    const offset=p.x-trainX(q)
    if(Math.abs(offset)>6)return offset>0?{label:t('查看队员名册','Crew register'),device:'crew'}:
      {label:t('读取黑匣子','Black box'),device:'recorder'}
    return null
  }
  if(!g.drive&&!g.path&&!g.indoor&&!g.cycling&&platformNear(p,q.zone)){
    return {label:!g.power[q.zone]?t('车站 · 无电源','Depot · No power'):g.restarted[q.zone]?t('列车调度','Rail dispatch'):t('列车检修台','Train diagnostics'),device:'dispatch'}
  }
  const plant=plants[q.zone]
  if(!g.drive&&!g.path&&!g.indoor&&!g.cycling&&range(p,plant)<2.8){
    return {label:plant.name+(g.power[q.zone]?t(' · 已并网',' · Online'):t(' · 手动启动',' · Manual start')),do(){
      if(!g.power[q.zone])ui.open('puzzle',plant.id)
      else toast(t('本区已供电','Local grid online'))
    }}
  }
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
    if(g.train.aboard)return
    if(g.indoor?.type==='ice'&&openLock(g.indoor)&&p.x-g.indoor.x>4&&p.z-g.indoor.z>-5)toast(t('橙色箭头通往内舱，青色箭头通往出口。','Amber arrows lead inside. Cyan arrows lead out.'))
    else if(!g.cycling)toast(t('靠近月球车、气闸或终端后，点击左键或按 E 交互。','Click or press E near an airlock, console or rover.'),2.4)
    return
  }
  if(a.device){
    if(a.device==='dispatch'&&!g.power[g.train.zone]||a.device==='lights'&&!g.indoor.powered){
      toast(t('电源离线 · ','Power offline · ')+plants[g.train.zone].name)
      return
    }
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
    else{sound('error');toast(t('终端未就绪，请先','First, complete this objective — ')+(railObjective(g)||stations[g.stage].mission)+t('。','.'))}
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
  if(a==='fixTrain'&&g.menu==='dispatch'&&g.power[g.train.zone]&&!g.restarted[g.train.zone]){
    ui.open('puzzle',g.train.zone?'eastRail':'train');return
  }
  if(a==='depart'&&g.menu==='dispatch'){
    if(depart(g,p,r)){
      ctrl.stop();ui.close();toast('',0);sound('platform');g.active=true
      const cue=g.train.zone?'inbound':'outbound'
      if(!g.heard.includes(cue)){g.heard.push(cue);radio.play('',{id:cue,gap:1.5})}
      save()
    }
    return
  }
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
    if(!g.indoor?.pressurized||g.indoor.type==='ice')return
    if(a==='bottle'){
      g.taken=[...g.taken,g.indoor.id];g.tank=true;save()
    }
    g.oxygen=100;ui.close();sound('pressure')
    toast(a==='refill'?t('主氧罐已补满','Oxygen refilled'):t('已携带备用瓶，按 B 使用。','Spare bottle acquired. Press B to use.'),3);return
  }
  if(a==='pressurize'){
    const s=g.indoor
    if(g.menu!=='lights'||!s||!canUse(s,p,'lights')||!requestPressure(g))return
    ctrl.stop()
    syncStations(g,stations);save();sound(s.iceFault?'error':'airlock');ui.open('lights')
    return
  }
  if(a==='maintenance'||a.startsWith('lamp')){
    const s=g.indoor
    if(g.menu!=='lights'||!s)return
    const atPanel=canUse(s,p,'lights')
    if(a==='maintenance'){
      if(!atPanel||!canService(s))return
      g.maintenance.push(s.id)
      sound('hatch')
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
  const display=e.target.closest('button[data-fullscreen]')
  if(display){toggleFullscreen();display.blur();return}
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
  const code=e.code==='KeyP'?'Escape':e.code
  if(code==='Escape')e.preventDefault()
  if(code==='KeyF'&&!e.shiftKey&&!e.isComposing&&e.target.tagName!=='INPUT'){
    e.preventDefault()
    if(!e.repeat)toggleFullscreen()
    return
  }
  if(g.menu==='home'||g.menu==='collection'){
    if(!e.repeat)lobby.keydown(e,code)
    return
  }
  if(g.menu==='sequence'){
    e.preventDefault()
    if(!e.repeat&&['Escape','Space','Enter'].includes(code)){audio.unlock();finishSequence()}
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
    e.preventDefault();antenna.keydown(e,code);return
  }
  if(g.menu){
    if(e.repeat)return
    if(code==='Escape'){e.preventDefault();ui.close();return}
    if(code==='KeyT'&&g.menu==='pause'){action('practice');return}
    if(g.menu==='puzzle'&&code==='KeyH')action('answer')
    else if(g.menu==='puzzle'&&code==='Enter'&&e.target.tagName!=='BUTTON')action('submit')
    else if(g.menu==='puzzle'&&stations[g.stage]?.type==='control'){
      if(/^[0-9]$/.test(e.key))action('num'+e.key)
      if(code==='Backspace')action('erase')
    }else if(aliases[code]===g.menu||code==='KeyM'&&g.menu==='region')ui.close()
    return
  }
  if(code==='Tab'){
    e.preventDefault()
    if(!e.repeat)mouse.toggle()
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
    if(!e.repeat&&e.isTrusted)mouse.capture()
    if(!e.repeat&&code==='Space')ctrl.jump()
    ctrl.keys.add(code)
  }
})
addEventListener('keyup',e=>ctrl.keys.delete(e.code))
// Touch users can still look with a swipe and operate equipment with a tap.
let pointer,px,py,swiped=false
function look(dx,dy,sensitivity){
  if(g.menu||g.path||(!dx&&!dy))return
  p.yaw+=dx*sensitivity
  p.pitch=clamp(p.pitch-dy*sensitivity,-1.19,1.22)
  g.lookTime=1.7
}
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
  useScene()
  if(!g.menu&&e.isTrusted)mouse.resume()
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
// Switching tabs or windows can drop pointer lock before visibility changes.
// Resume via the pause screen so the browser has a fresh user gesture.
function pauseIfPlaying(){
  if(g.slot!==null&&!g.menu)ui.open('pause')
}
addEventListener('blur',()=>{ctrl.release();g.drag=false;pauseIfPlaying()})
addEventListener('pagehide',e=>{
  save()
  radio.stop()
  if(!e.persisted){scene?.dispose();audio.ctx?.close().catch(()=>{})}
})
document.addEventListener('visibilitychange',()=>{
  radio.sync(g.menu,document.hidden)
  if(document.hidden)save()
  if(document.hidden)pauseIfPlaying()
  if(document.hidden){audio.stopDoor();audio.update(.1,{paused:true});audio.setAntenna(0,-1)}
})

// Keep field dialogue brief and local. It never names a route or a solution.
function fieldVoice(){
  if(!g.active||g.cycling||radio.busy||g.oxygen<35||g.stage>=stations.length)return
  const here=g.indoor
  if(g.train.aboard)return
  if(here&&!here.pressurized&&!here.maintenance)return
  const cue=here?(here===stations[g.stage]?here.type:null):g.drive?'rover':g.stage===0&&g.elapsed>1?'call':null
  if(!cue||g.heard.includes(cue))return
  g.heard.push(cue)
  if(cue==='control')radio.play('',cue,{id:'answer',gap:1.3})
  else radio.play('',cue)
}
function update(dt){
  time+=dt
  if(g.active&&g.stage<stations.length)g.elapsed+=dt
  if(advanceTrain(g.train,dt,p,r,sound,g.restarted)){sound('enter');sound('pressure');save()}
  ctrl.move(dt)
  if(g.menu==='failed')return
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
  vehicle.hidden=g.train.aboard||!!goal?.car||g.drive||!!g.indoor||!!g.cycling||dist<3.95||dist>35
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
  const s=stations[g.stage],inside=g.indoor,q=g.train
  const inPassage=inside?.type==='ice'&&inBreach(p.x,p.z)&&p.z-inside.z> -4.2
  let goal=travelGoal(g)
  if(inPassage)goal=null
  else if(inside&&s){
    const device=deckFor(inside)[roomGoal(inside,s)]
    goal={x:inside.x+device.x,z:inside.z+device.z,y:2.2,name:device.label}
  }else if(goal)goal.y=goal.plant?1.7:goal.car?2.12:goal.gate?4.8:goal.passage?2.25:3.65
  const dir=goal?heading(p,goal):null
  drawCompass($('compass'),p.yaw,dir)
  if(inside&&!g.cycling)deckMap($('radar'),inside,p,roomGoal(inside,s),g.read.includes(inside.id),inside.type==='ice'?g.cans===0:g.taken.includes(inside.id),true)
  else drawRadar($('radar'),p,q.aboard?null:r,stations,g.stage,q,g)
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
  $('actionRow').classList.toggle('inlock',!!g.cycling||q.moving)
  $('actionRow').classList.toggle('driving',g.drive)
  const stage='0'+Math.min(g.stage+1,stations.length)+' <b>/ 0'+stations.length+'</b>'
  if($('stage').innerHTML!==stage)$('stage').innerHTML=stage
  setText('objective',railObjective(g)||(s?s.mission:t('地月通信已恢复','Link to Earth restored')))
  const gate=g.drive&&atGate(p.x,p.z)
  const vacuum=inside&&!inside.pressurized
  const meters=Math.round(Math.abs(stops[1-q.zone]-trainX(q)))
  setText('subtask',q.aboard?q.moving?meters+' m　·　'+Math.round(trainSpeed(q)*3.6)+' km/h':
    t('中部接驳舱 · 下车','Exit at the center door'):g.cycling?lockMessage(g.cycling,p):gate?t('门区内请继续行驶','Drive clear of the gate'):
    lifting(inside)?t('屏蔽门上升中','Bulkhead rising'):!s?t('任务完成 · 自由探索','Free exploration'):
    inPassage?t('检修通道 · 失压','Passage · Vacuum'):
    inside?.pumping?t('正在加压','Pressurizing')+' · '+Math.round(airLevel(g.filling)*101.3)+' kPa':
    inside?.iceFault?inside.maintenance?t('真空检修 · 0 kPa','Vacuum service · 0 kPa'):t('加压失败 · 走廊终端','Pressure fault · Corridor console'):
    vacuum?!inside.powered?t('无电源 · 0 kPa','No power · 0 kPa'):t('0 kPa · 走廊终端恢复加压','0 kPa · Restore at corridor console'):
    inside===s&&!s.maintenance?t('走廊终端 · 进入维修模式','Corridor console · Maintenance'):
    inside===s?t('前往主控台 · M 舱内地图','Console · M for deck map'):
    goal?.plant?t('本区断电 · 手动并网','Grid off · Manual start'):
    inside?t('通过气闸离开','Exit via airlock · ')+inside.name:goal.car?t('前往月球车 · R 召回','Find rover · R to recall'):goal.gate?t('驾车穿过','Drive through ')+goal.name:
    !g.drive&&range(p,goal)>130?t('长距离 · R 召回月球车','Long trip · R for rover'):
    goal.rail?g.drive?t('驶至车站南侧停车区','Park south of the platform'):goal.name+t(' · 南侧接驳口',' · South entrance'):
    s.type==='ice'&&!s.pressurized?g.drive?t('驶往停车区','Park rover'):t('东侧检修通道 · 绕过塌方','East passage · Detour'):
    g.drive&&range(p,goal)<15?t('下车步行至南侧气闸','Exit rover at south lock'):t('前往','Go to ')+s.name)
  setText('suitLabel',q.aboard?t('列车供氧','Cabin O₂'):!g.oxygen?t('缺氧','Hypoxia'):g.cycling?t('密封','Sealed'):vacuum?t('独立供氧','Suit only'):inside?t('舱内补氧','Refilling'):g.drive?t('车载供氧','Rover O₂'):g.oxygen<25?t('氧气不足','Low O₂'):t('正常','Nominal'))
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
  setText('mouseMode',document.pointerLockElement===world?t('鼠标转向 · 左键交互','Mouse look · Click to use'):
    world.classList.contains('released')?t('Tab 锁定鼠标','Tab to lock cursor'):
    t('按移动键或点击锁定','Move or click to lock'))
  const a=getAction(),button=$('interact')
  if(button.dataset.label!==(a?.label||'')){
    button.dataset.label=a?.label||''
    button.innerHTML=a?key(t('左键 / E','Click / E'))+a.label:''
  }
  setText('speed',g.drive?(g.speed?Math.max(1,Math.round(Math.abs(g.speed)*3.6)):0)+' km/h':'')
  $('cycle').style.display=g.cycling||q.aboard&&q.moving?'block':'none'
  if(q.aboard&&q.moving){
    setText('cycleName',railPhase(q,g.restarted))
    setText('cycleVal',Math.ceil(transitTime-q.seconds)+' s')
    document.querySelector('#cycle i').style.width=q.seconds*100/transitTime+'%'
  }
  if(g.cycling){
    const {pressure}=g.cycling
    setText('cycleName',lockMessage(g.cycling,p))
    setText('cycleVal',(pressure*101.3).toFixed(1)+' kPa')
    document.querySelector('#cycle i').style.width=pressure*100+'%'
  }
}
let last=performance.now(),initial=true,paused=false
const inMotion=f=>f>0&&f<1
function syncDoorSound(){
  const q=g.train
  if(q.moving||q.unlock!=null){
    const dock=door(q)
    if(inMotion(dock))return audio.setDoor('platform',dock)
    for(let i=0;i<2;i++){
      const progress=gateProgress(q,i,g.restarted)
      if(inMotion(progress))return audio.setDoor('railGate',progress)
    }
  }
  if(g.filling!=null&&g.filling<sealTime)return audio.setDoor('airlock',1-g.filling/sealTime)
  const shield=g.indoor?.shield?.userData
  if(inMotion(shield?.lift))return audio.setDoor('lift',shield.lift)
  if(inMotion(shield?.progress))return audio.setDoor('hatch',shield.progress)
  const lock=g.cycling||g.sealing
  if(lock){
    const progress=Math.max(lock.inner,lock.outer)
    if(inMotion(progress))return audio.setDoor('airlock',progress)
  }
  for(const yard of depots)if(inMotion(yard.gate))return audio.setDoor('yardGate',yard.gate)
  audio.stopDoor(true)
}
function frame(timestamp){
  radio.sync(g.menu,document.hidden)
  const dt=clamp((timestamp-last)/1000,.0001,.29)
  last=timestamp
  if(g.menu==='sequence'){
    if(document.hidden)audio.stopDoor()
    else restartFilm.update(g,dt)
    paused=false;requestAnimationFrame(frame);return
  }
  const dockActive=g.train.unlock!=null&&(!g.menu||g.menu==='dispatch')
  const liftActive=(g.menu==='end'||g.menu==='message'||g.menu==='story')&&lifting(g.indoor)
  const airActive=g.filling!=null&&(!g.menu||g.menu==='lights')
  const doorsActive=!document.hidden&&(!g.menu||dockActive||liftActive||airActive)
  if(!doorsActive)audio.stopDoor()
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
  if(airActive&&!document.hidden){
    const ready=fillCabin(g,dt,sound)
    if(ready){updateStations();sound('gateReady');save()}
    if(g.menu==='lights'){
      scene.render(dt,time,g)
      if(ready)ui.open('lights')
      else{
        const percent=Math.round(100*g.filling/(sealTime+fillTime))
        $('fillBar').value=percent
        setText('fillStatus',g.filling<sealTime?t('气闸密封中','Sealing doors'):t('舱压','Pressure')+'　'+(101.3*airLevel(g.filling)).toFixed(1)+' kPa')
      }
    }
  }
  if(dockActive&&!document.hidden){
    const ready=advanceDock(g.train,dt)
    if(g.menu==='dispatch'){
      scene.render(dt,time,g)
      if(ready)ui.open('dispatch')
    }
    if(ready){sound('enter');save()}
  }
  if(!g.menu&&!document.hidden){
    let left=dt
    while(left>0&&!g.menu){const h=Math.min(.025,left);update(h);left-=h}
    if(!g.menu){fieldVoice();scene.render(dt,time,g);hud()}
    if(initial){$('loading').hidden=true;initial=false}
    paused=false
  }
  // The final repair opens the shield even with the ending log on screen.
  if(!document.hidden&&liftActive)scene.render(dt,time,g)
  if(doorsActive)syncDoorSound()
  if(!paused)audio.update(dt,{moving:!!g.speed,driving:g.drive,railSpeed:trainSpeed(g.train),speed:g.speed,indoors:!!g.indoor||g.train.aboard,oxygen:g.oxygen,paused:!!g.menu})
  if(g.menu)paused=true
  requestAnimationFrame(frame)
}
try{
  scene=startScene(world)
  // Resizing clears the WebGL buffer. Paused screens need a fresh backdrop
  // without advancing the simulation, the airlock or the train.
  addEventListener('resize',()=>{
    if(g.menu==='sequence'){restartFilm.draw(g);return}
    if(!g.menu||['home','aim','intro'].includes(g.menu))return
    if(g.slot===null)scene.titleFrame(time,true)
    else scene.render(0,time,g)
  })
  film=openingFilm(scene,audio,endIntro,radio)
  restartFilm=playback(scene,audio,finishSequence)
  home()
  requestAnimationFrame(frame)
}catch(e){
  console.error(e)
  $('loading').innerHTML='<h1>LUNAR ECHO</h1><p>'+t('无法启动 3D 画面，请在启用硬件加速和 WebGL 2 的浏览器中打开。','Use a browser with hardware acceleration and WebGL 2 enabled.')+'</p>'
}
