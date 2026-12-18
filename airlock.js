import {t,isEN} from './locale.js'
import {insideDeck} from './deck.js'
import {outside} from './sites.js'
import {advanceDoor,doorTime} from './doorMotion.js'

// The controller owns the two interlocked doors and air pressure only.
// Player positions, movement, yaw, pitch and view mode always belong to input.
export function lockSpace(c,x,z,cam=false){
  const dx=x-c.s.x,dz=z-c.s.z,u=Math.abs(dx)
  if(dz>=4.62)return outside(x,z,cam?.18:.36)
  if(dz<=-.76)return insideDeck(dx,dz,cam,c.s)
  if(c.phase==="close"&&(dz>3.26||dz<.76))return false
  const w=cam?1.18:.96
  if(dz>3.26)return c.outer===1&&u<w
  if(dz<.76)return c.inner===1&&u<w
  return u<(cam?1.52:1.36)
}
export function inChamber(c,p){
  const dz=p.z-c.s.z
  return dz>=.76&&dz<=3.26
}
export function lockMessage(c,p){
  const ready=inChamber(c,p)
  if(['ready','pass'].includes(c.phase)&&!ready&&Math.abs(p.x-c.s.x)>=.96)return t('对准门洞中央再前进','Line up with the door')
  if(c.phase==='pass'&&Math.abs(p.x-c.s.x)>=.96)return t('移至中央，对准开启的舱门','Face the open door')
  return ({opening:c.enter?t('外门开启中','Outer door opening'):t('内门开启中','Inner door opening'),
    ready:ready?t('点击左键启动调压','Click to cycle airlock'):t('自行走进气闸中央','Walk into the chamber'),
    close:c.enter?t('外门关闭中','Outer door closing'):t('内门关闭中','Inner door closing'),
    adjust:c.enter?t('加压中','Pressurizing'):t('空气回收中','Venting'),
    other:c.enter?t('内门开启中','Inner door opening'):t('外门开启中','Outer door opening'),
    pass:c.enter?t('走过内门进入建筑','Walk through inner door'):t('走过外门返回月面','Walk through outer door')})[c.phase]
}
export function lockControl(g,p,sound,toast){
  const set=(c,next)=>{
    c.phase=next;c.time=0
    if(next==='adjust')sound('pressure')
    if(['close','other','opening'].includes(next))sound('airlock')
  }
  function start(s,enter){
    if(s.type==='ice'||!s.powered||!s.pressurized)return
    g.path=null
    const c=g.cycling={s,enter,inner:0,outer:0,t:0,pressure:enter?0:1,entered:false}
    // A person turning around can recall the same leaf while it is closing.
    if(g.sealing?.s===s){
      const side=enter?'outer':'inner'
      c[side]=g.sealing[side]
      g.sealing=null
    }
    set(c,'opening')
  }
  function finish(c,inside){
    // The person already cleared the threshold. Close behind them without
    // retaining the cycling HUD, its movement speed or its oxygen rules.
    g.sealing=c
    c.s.obj.userData.setPressure(inside?1:0)
    g.cycling=null;g.indoor=inside?c.s:null
    sound('airlock')
    sound('enter')
    toast(inside?c.s.name+t('　·　舱压稳定',' · Pressure stable'):t('已返回月面　·　气闸关闭中','Back on the surface · Airlock closing'),2)
  }
  function action(){
    const c=g.cycling
    if(c.phase==='ready'&&inChamber(c,p)){
      return {label:c.enter?t('关门并加压','Seal and pressurize'):t('关门并泄压','Seal and vent'),do:()=>set(c,'close')}
    }
    if(c.phase==='pass'&&inChamber(c,p)&&Math.cos(p.yaw)*(c.enter?1:-1)<-.4)return {label:t('反向调压 · 返回','Reverse cycle'),do:()=>{c.enter=!c.enter;set(c,'close')}}
    return null
  }
  function step(dt){
    const seal=g.sealing
    if(seal){
      seal.outer=advanceDoor(seal.outer,dt,doorTime.airlock,false)
      seal.inner=advanceDoor(seal.inner,dt,doorTime.airlock,false)
      seal.s.obj.userData.setDoors(seal.outer,seal.inner)
      if(!seal.outer&&!seal.inner)g.sealing=null
    }
    const c=g.cycling
    if(!c)return
    const first=c.enter?'outer':'inner',second=c.enter?'inner':'outer'
    c.t+=dt;c.time+=dt
    const dz=p.z-c.s.z
    if(c.phase==='opening'){
      c[first]=advanceDoor(c[first],dt,doorTime.airlock)
      if(c[first]===1)set(c,'ready')
    }else if(c.phase==='ready'){
      if(inChamber(c,p))c.entered=true
      if((c.enter?dz>=4.63:dz<=-.76)&&(c.entered||Math.hypot(p.x-c.s.x,dz-(c.enter?4:0))>4.5)){
        finish(c,!c.enter);return
      }
    }else if(c.phase==='close'){
      c[first]=advanceDoor(c[first],dt,doorTime.airlock,false)
      if(c[first]===0)set(c,'adjust')
    }else if(c.phase==='adjust'){
      const f=Math.min(1,c.time/2.4)
      c.pressure=c.enter?f:1-f
      if(f===1)set(c,'other')
    }else if(c.phase==='other'){
      c[second]=advanceDoor(c[second],dt,doorTime.airlock)
      if(c[second]===1)set(c,'pass')
    }else if(c.phase==='pass'&&(c.enter?dz<=-.86:dz>=4.7)){
      finish(c,c.enter);return
    }
    c.s.obj.userData.setDoors(c.outer,c.inner)
    c.s.obj.userData.setPressure(c.pressure)
  }
  return {start,action,step}
}
