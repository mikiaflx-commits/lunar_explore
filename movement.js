import {t,isEN} from './locale.js'
import {player as p,rover as r,stations,range,heading,clamp,delta,resetPitch} from './world.js'
import {exitDamage,roomGoal,openLock} from './systems.js'
import {insideDeck,deckRoute,deckFor,canUse,canReach} from './deck.js'
import {free,atGate,tickGates,getRoute,callRover} from './drive.js'
import {driveable,yard,iceSite,breach,inBreach,breachRoute} from './sites.js'
import {lockControl,lockSpace} from './airlock.js'
import {zoneAt,zoneClear} from './zones.js'
import {advanceRover,crashDamage,roverContact} from './roverCollision.js'
import {platform,inCar} from './rail.js'
const PI=Math.PI
export function movement(g,sound,toast,onDismount,onCrash){
  const keys=new Set(),stick={x:0,z:0},lock=lockControl(g,p,sound,toast)
  let jumpSpeed=0,arrival,contactPoint
  function release(){keys.clear();stick.x=stick.z=0;document.querySelector('#stick i').style.transform='none'}
  function stop(){contactPoint=null;g.path=null;g.speed=g.steer=0;jumpSpeed=p.dy=0;release()}
  function getOff(){
    if(atGate(r.x,r.z)){toast(t('请先驶离门区，再下车。','Clear the gate before getting out.'));return}
    for(const d of [2.35,3.1,4.2,5])for(const a of [PI/2,-PI/2,PI,0,PI*.75,-PI*.75,PI*.25,-PI*.25]){
      const x=r.x+d*Math.sin(r.yaw+a),z=r.z-d*Math.cos(r.yaw+a)
      if(!free(x,z)||yard(x,z)!==yard(r.x,r.z))continue
      const velocity=Math.abs(g.speed)
      stop();p.x=x;p.z=z;p.body=p.yaw;g.drive=false
      sound('door');toast('')
      if(velocity>0)onDismount?.(velocity)
      return
    }
    toast(t('空间不足，请将车开到开阔处。','No room to dismount. Drive into the open.'))
  }
  function board(){
    stop();g.drive=true;p.x=r.x;p.z=r.z;p.yaw=p.body=r.yaw;p.pitch=-.12
    toast(t('W / S 前进与倒车　 A / D 转向　 空格刹车　 左键下车','W / S Drive or reverse · A / D Steer · Space Brake · Click Exit'),4)
    sound('motor')
  }
  function guide(id){
    if(g.train?.aboard||g.cycling||!g.indoor&&!stations[g.stage]&&id!=='passage'&&id!=='rail')return
    if(g.indoor?.pumping){toast(t('舱压恢复中','Restoring pressure'));return}
    if(g.drive&&atGate(p.x,p.z)){toast(t('请手动驶离门区，再使用辅助驾驶。','Drive clear of the gate before using autopilot.'));return}
    stop()
    if(g.indoor){
      const dest=id||roomGoal(g.indoor,stations[g.stage])
      if(!canReach(g.indoor,p,dest)){toast(t('屏蔽门已锁闭','Bulkhead sealed'));return}
      arrival=deckRoute(p,g.indoor,dest)
    }else arrival=getRoute(g,id==='passage'?iceSite:id==='rail'?platform(zoneAt(p.x,p.z)):undefined)
    // Even a full tank may not cover the long walk back to the railway.
    // Account for corners, plus an oxygen margin for the next airlock.
    if(!g.indoor&&!g.drive&&arrival?.points.length){
      const metres=arrival.points.reduce((sum,b,i,list)=>sum+range(i?list[i-1]:p,b),0)
      const need=metres*(1.6/5.6+.2)+18
      if(metres>65&&need>g.oxygen+(g.tank?50:0)){
        const available=range(p,r)<14||callRover(g,toast,sound)
        arrival=available&&getRoute(g,r)
        if(arrival?.points.length){
          g.path=arrival.points
          toast(t('步行氧量不足 · 先引导至月球车','Too far on suit oxygen · Guiding to rover'),3)
          return
        }
      }
    }
    if(!arrival?.points.length){toast(t('路线受阻，请先移到空地。步行时可按 R 召回车辆。','Path blocked. Move into the open or press R on foot to recall the rover.'));return}
    g.path=arrival.points
    toast((g.drive?t('辅助驾驶','Autopilot'):t('步行引导','Guidance'))+t('已开启　·　方向键、WASD 或左键取消',' on · Use arrows, WASD or click to stop'),2)
  }
  function traverse(enter){
    stop()
    arrival=breachRoute(p,enter)
    g.path=arrival.points.length?arrival.points:null
  }
  function passage(enter){
    return {label:enter?t('穿过检修通道','Cross service passage'):t('沿检修通道走出','Exit via passage'),do:()=>traverse(enter)}
  }
  function openPassage(s,enter){
    return {label:enter?t('走进','Walk into ')+s.name:t('穿过气闸返回月面','Exit to the surface'),do(){
      stop()
      const yaw=enter?0:PI
      arrival={yaw,entering:enter,exiting:!enter}
      g.path=[{x:s.x,z:s.z+(enter?-1.6:5.25)}]
      // Only line up outside the chamber. Never backtrack through an open door.
      if(enter?p.z-s.z>=4.63:p.z-s.z<=-.76)g.path.unshift({x:s.x,z:s.z+(enter?5.05:-1.4)})
    }}
  }
  function getAction(){
    if(g.cycling)return lock.action()
    if(g.path)return {label:t('停止引导','Stop guidance'),do:stop}
    if(g.drive){
      const loss=exitDamage(g.speed)
      const risk=!loss?'':loss>=g.health?t(' · 致命',' · Fatal'):'  −'+loss+' HP'
      return {label:atGate(p.x,p.z)?t('门区禁止下车','Stay aboard at gate'):t('下车','Exit rover')+risk,do:getOff}
    }
    if(g.indoor){
      const s=g.indoor
      let closest=Infinity,target=null
      for(const [id,b] of Object.entries(deckFor(s))){
        const d=range(p,{x:s.x+b.x,z:s.z+b.z})
        if(d<closest&&canUse(s,p,id)){closest=d;target=id}
      }
      if(openLock(s)&&Math.abs(p.x-s.x)<1.9&&p.z-s.z> -2.6){
        if(p.z-s.z>-.76||Math.cos(p.yaw)<-.4)return openPassage(s,Math.cos(p.yaw)>0)
      }
      if(s===iceSite&&openLock(s)){
        const z=p.z-s.z
        if(inBreach(p.x,p.z)&&z> -5.4)return passage(stations[g.stage]===s)
        if(Math.abs(p.x-s.x-breach.x)<.94&&z>=-6.68&&z<=-4.92&&Math.cos(p.yaw)<-.28)return passage(false)
        if(target==='out'&&z< -4.89)return passage(false)

      }
      if(target==='lights'&&!s.powered)return {label:t('走廊终端 · 无电源','Console · No power'),device:'lights'}
      if(target==='out'&&s.pumping)return null
      if(target==='out'&&openLock(s))return openPassage(s,false)
      if(target==='terminal'){
        if(s.repaired)return {label:t('照明控制','Lighting'),device:'lights'}
        if(!s.maintenance)return null
        return {label:t('操作','Use ')+s.name+t('终端',' console'),terminal:s}
      }
      if(target==='lights')return {label:deckFor(s).lights.label,device:'lights'}
      if(target==='out')return {label:t('开启内门 · 离开','Open inner door · Exit ')+s.name,do:()=>lock.start(s,false)}
      if(target)return {label:deckFor(s)[target].label,device:target}
    }else{
      const dz=p.z-iceSite.z
      const nearCar=range(p,r)<3.95&&yard(p.x,p.z)===yard(r.x,r.z)
      // In the shared apron, face the opening to re-enter or the rover to board.
      if(nearCar&&Math.abs(delta(heading(p,r),p.yaw))<Math.PI/3)return {label:t('驾驶月球车','Board rover'),do:board}
      if(openLock(iceSite)&&dz>=breach.lip&&dz<2.65&&Math.abs(p.x-iceSite.x-breach.x)<1.06)return passage(true)
      for(const s of stations){
        const dz=p.z-s.z
        if(openLock(s)&&dz>=4.1&&dz<7.1&&Math.abs(p.x-s.x)<2.93)return openPassage(s,true)
        if(dz>=4.1&&dz<7.1&&Math.abs(p.x-s.x)<2.93)return {label:t('开启外门 · 进入','Open outer door · Enter ')+s.name,do:()=>lock.start(s,true)}
      }
      if(nearCar)return {label:t('驾驶月球车','Board rover'),do:board}
    }
    return null
  }
  function follow(dt){
    const b=g.path[0],dist=range(p,b),speed=b.pullOut?2:g.indoor||arrival.entering||arrival.exiting?3.1:g.drive?11:5.6
    if(dist>.001){
      const h=heading(p,b),q=Math.min(1,speed*dt/dist)
      const x=p.x+(b.x-p.x)*q,z=p.z+(b.z-p.z)*q
      // Plan against the eventual opening, but never walk through a moving panel.
      if(g.indoor&&!arrival.entering&&!arrival.exiting&&!insideDeck(x-g.indoor.x,z-g.indoor.z,false,g.indoor)){
        g.speed=0
        return
      }
      if(g.drive){
        if(atGate(x,z)||(b.pullOut?roverContact(x,z,r.yaw):!driveable(x,z))){stop();toast(t('安全制动，请手动驶离障碍。','Safety brake. Steer clear of the obstacle.'));return}
        r.x=x;r.z=z;if(!b.pullOut)r.yaw=h
      }
      p.x=x;p.z=z;p.body=h;p.yaw+=delta(h,p.yaw)*Math.min(1,dt*7)
      p.pitch+=(resetPitch-p.pitch)*Math.min(1,dt*5)
    }
    g.speed=b.pullOut<0?-speed:speed
    if(dist<=speed*dt+.001)g.path.shift()
    if(!g.path.length){
      stop();p.yaw=p.body=arrival.yaw
      if(g.drive)r.yaw=arrival.yaw
      p.pitch=resetPitch;sound('enter')
      if(arrival.passage){toast(t('通道塌方 · 沿橙色箭头绕行，或按 E','Cave-in · Follow the amber arrows or press E'),3);return}
      if(arrival.exiting||arrival.entering)return
      if(g.indoor===iceSite&&Math.abs(p.z-iceSite.z-breach.inside)<.01&&Math.abs(p.x-iceSite.x-breach.x)<.01){toast('',0);return}
      toast(arrival.gate&&!arrival.gate.repaired?t('车辆通道常开 · 按住 W 穿过，空格刹车','Vehicle lane open · W to cross, Space to brake'):arrival.gate?t('等南门亮绿灯，再按住 W 穿过，用空格刹车。','Wait for the green gate light, then hold W. Space to brake.'):g.drive?t('已到停车区　·　点击左键下车','Parked · Click to dismount'):t('已到达　·　左键或 E 交互','Arrived · Click or press E'),3)
    }
  }
  function openEntrance(x,z){
    return stations.find(s=>openLock(s)&&Math.abs(x-s.x)<=.94&&z-s.z>=-.76&&z-s.z<4.63)
  }
  function crossThreshold(){
    if(g.indoor&&openLock(g.indoor)&&p.z-g.indoor.z>=4.63){
      g.indoor=null
      return
    }
    if(!g.indoor){
      const s=openEntrance(p.x,p.z)
      if(s){g.indoor=s;return}
    }
    if(g.indoor===iceSite&&openLock(iceSite)&&p.z-iceSite.z>=breach.lip&&p.x-iceSite.x>4){
      g.indoor=null
      toast(t('已回到月面 · 月球车可补氧','Outside · Refill at the rover'),3)
    }else if(!g.indoor&&openLock(iceSite)&&p.z-iceSite.z<breach.lip&&inBreach(p.x,p.z)){
      g.indoor=iceSite
      toast(t('舱压 0 kPa · 仅靠宇航服供氧。按 M 查找应急氧瓶。','0 kPa · Suit oxygen only. Press M to find emergency O₂.'),4)
    }
  }
  function move(dt){
    tickGates(g,dt,sound)
    if(g.cycling||g.sealing)lock.step(dt)
    const has=a=>Number(keys.has(a))
    const x=has('KeyD')-has('KeyA')+stick.x,z=has('KeyW')-has('KeyS')+stick.z
    const lr=has('ArrowRight')-has('ArrowLeft'),ud=has('ArrowUp')-has('ArrowDown')
    if(x||z||lr||ud||has('Space'))g.path=null
    p.yaw+=lr*dt*1.83
    p.pitch=clamp(p.pitch+ud*dt*1.35,-1.19,1.22)
    g.lookTime=Math.max(0,(g.lookTime||0)-dt)
    if(g.path){follow(dt);if(!g.drive)crossThreshold();return}
    if(g.drive){
      g.steer=clamp(x,-1,1)
      const v=z>0?11*z:5*z,brake=keys.has('Space')
      g.speed+=(brake?0:v-g.speed)*Math.min(1,dt*(z?1.5:2.2))
      if(brake)g.speed*=Math.max(0,1-dt*10)
      if(Math.abs(g.speed)<.025)g.speed=0
      const d=g.steer*dt*(g.speed<-.3?-1:1)*(1.42-.052*Math.abs(g.speed))
      const yaw=r.yaw
      const hit=advanceRover(r,g.speed*dt,d)
      p.x=r.x;p.z=r.z;p.yaw+=r.yaw-yaw
      if(g.speed&&!g.lookTime&&!lr)p.yaw+=delta(r.yaw,p.yaw)*Math.min(1,dt*3)
      if(contactPoint&&range(r,contactPoint)>.4)contactPoint=null
      if(hit&&g.speed){
        const speed=Math.abs(g.speed)
        g.speed=0
        if(!contactPoint){
          contactPoint={x:r.x,z:r.z}
          if(hit.barrier)toast(t('安全制动 · 轨道或围墙边界','Safety brake · Rail or perimeter'),1.4)
          else{
            const damage=crashDamage(speed,hit.incidence)
            if(damage)onCrash?.(speed,damage)
          }
        }
      }
      return
    }
    const run=keys.has('ShiftLeft')||keys.has('ShiftRight')
    const aboard=g.train?.aboard
    const factor=(aboard?2.55:g.cycling?3.1:g.indoor?(run?4.7:3.1):run?6.1:3.55)/Math.max(1,Math.hypot(x,z))
    const dx=(Math.sin(p.yaw)*z+Math.cos(p.yaw)*x)*factor*dt
    const dz=(-Math.cos(p.yaw)*z+Math.sin(p.yaw)*x)*factor*dt
    const before={x:p.x,z:p.z},s=g.indoor
    const clear=aboard?(x,z)=>inCar(g.train,x,z):g.cycling?(x,z)=>lockSpace(g.cycling,x,z):s?(x,z)=>insideDeck(x-s.x,z-s.z,false,s)||openLock(s)&&z-s.z>=4.63&&free(x,z)
      :(x,z)=>free(x,z)||openEntrance(x,z)||openLock(iceSite)&&inBreach(x,z)
    if(clear(p.x+dx,p.z))p.x+=dx
    if(clear(p.x,p.z+dz))p.z+=dz
    if(!aboard&&!g.cycling)crossThreshold()
    if(!aboard&&(dx||dz)&&!zoneClear(p.x,p.z,2.4))toast(t('防护墙边界 · 仅限轨道列车通行','Perimeter · Rail traffic only'),2)
    if(!s&&!g.cycling&&(dx||dz)&&atGate(p.x,p.z)&&g.speed===0)toast(t('南门仅响应车载除尘联锁　·　按 R 召回月球车。','Rover access only. Press R to call the rover.'))
    g.speed=range(before,p)/dt
    if(p.dy||jumpSpeed){
      jumpSpeed-=1.62*dt;p.dy=Math.max(0,p.dy+jumpSpeed*dt)
      if(p.dy===0)jumpSpeed=0
    }
    const desired=g.speed>.01&&!g.first?Math.atan2(dx,-dz):p.yaw
    p.body+=delta(desired,p.body)*Math.min(1,dt*11)
  }
  function jump(){if(!g.train?.aboard&&!g.drive&&!g.cycling&&!g.indoor&&!p.dy&&!(Math.abs(p.x-iceSite.x-breach.x)<1.5&&Math.abs(p.z-iceSite.z)<5)){g.path=null;jumpSpeed=1.64}}
  return {keys,stick,release,jump,guide,getAction,move,stop}
}
