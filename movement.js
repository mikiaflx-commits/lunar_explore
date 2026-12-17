import {t,isEN} from './locale.js'
import {player as p,rover as r,stations,range,heading,clamp,delta,resetPitch} from './world.js'
import {exitDamage,roomGoal} from './systems.js'
import {insideDeck,deckRoute,deckFor,canUse,canReach} from './deck.js'
import {free,atGate,tickGates,getRoute} from './drive.js'
import {driveable,yard,radius,iceSite,breach,inBreach,breachRoute} from './sites.js'
import {lockControl,lockSpace} from './airlock.js'
const PI=Math.PI
export function movement(g,sound,toast,onDismount){
  const keys=new Set(),stick={x:0,z:0},lock=lockControl(g,p,sound,toast)
  let jumpSpeed=0,arrival
  function release(){keys.clear();stick.x=stick.z=0;document.querySelector('#stick i').style.transform='none'}
  function stop(){g.path=null;g.speed=g.steer=0;jumpSpeed=p.dy=0;release()}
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
    if(g.cycling||!g.indoor&&!stations[g.stage]&&id!=='passage')return
    if(g.drive&&atGate(p.x,p.z)){toast(t('请手动驶离门区，再使用辅助驾驶。','Drive clear of the gate before using autopilot.'));return}
    stop()
    if(g.indoor){
      const dest=id||roomGoal(g.indoor,stations[g.stage])
      if(!canReach(g.indoor,p,dest)){toast(t('屏蔽门已锁闭','Bulkhead sealed'));return}
      arrival=deckRoute(p,g.indoor,dest)
    }else arrival=getRoute(g,id==='passage'?iceSite:undefined)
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
      if(s===iceSite){
        const z=p.z-s.z
        if(inBreach(p.x,p.z)&&z> -5.4)return passage(stations[g.stage]===s)
        if(Math.abs(p.x-s.x-breach.x)<.94&&z>=-6.68&&z<=-4.92&&Math.cos(p.yaw)<-.28)return passage(false)
        if(target==='out')return null
        if(p.z>s.z-2.5&&Math.abs(p.x-s.x)<1.22)
          return {label:t('气闸锁死 · 引导至检修通道','Lock sealed · Guide to passage'),do:()=>guide('out')}
      }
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
      if(dz>=breach.lip&&dz<2.65&&Math.abs(p.x-iceSite.x-breach.x)<1.06)return passage(true)
      for(const s of stations){
        const dz=p.z-s.z
        if(s===iceSite){
          if(dz>=4.1&&dz<7.5&&Math.abs(p.x-s.x)<3.1)
            return {label:t('气闸锁死 · 引导至检修通道','Lock sealed · Guide to passage'),do:()=>guide('passage')}
          continue
        }
        if(dz>=4.1&&dz<7.1&&Math.abs(p.x-s.x)<2.93)return {label:t('开启外门 · 进入','Open outer door · Enter ')+s.name,do:()=>lock.start(s,true)}
      }
      if(nearCar)return {label:t('驾驶月球车','Board rover'),do:board}
    }
    return null
  }
  function follow(dt){
    const b=g.path[0],dist=range(p,b),speed=g.indoor||arrival.entering||arrival.exiting?3.1:g.drive?11:5.6
    if(dist>.001){
      const h=heading(p,b),q=Math.min(1,speed*dt/dist)
      const x=p.x+(b.x-p.x)*q,z=p.z+(b.z-p.z)*q
      // Plan against the eventual opening, but never walk through a moving panel.
      if(g.indoor&&!arrival.entering&&!arrival.exiting&&!insideDeck(x-g.indoor.x,z-g.indoor.z,false,g.indoor)){
        g.speed=0
        return
      }
      if(g.drive){
        if(!driveable(x,z)||atGate(x,z)){stop();toast(t('安全制动，请手动驶离障碍。','Safety brake. Steer clear of the obstacle.'));return}
        r.x=x;r.z=z;r.yaw=h
      }
      p.x=x;p.z=z;p.body=h;p.yaw+=delta(h,p.yaw)*Math.min(1,dt*7)
      p.pitch+=(resetPitch-p.pitch)*Math.min(1,dt*5)
    }
    g.speed=speed
    if(dist<=speed*dt+.001)g.path.shift()
    if(!g.path.length){
      stop();p.yaw=p.body=arrival.yaw
      if(g.drive)r.yaw=arrival.yaw
      p.pitch=resetPitch;sound('enter')
      if(arrival.passage){toast(t('通道塌方 · 沿橙色箭头绕行，或按 E','Cave-in · Follow the amber arrows or press E'),3);return}
      if(arrival.exiting||arrival.entering)return
      if(g.indoor===iceSite&&Math.abs(p.z-iceSite.z-breach.inside)<.01&&Math.abs(p.x-iceSite.x-breach.x)<.01){toast('',0);return}
      toast(arrival.gate?t('车载除尘联锁已响应　·　按住 W 穿过南门，用空格刹车。','Decontamination link ready. Hold W through the gate. Space to brake.'):g.drive?t('已到停车区　·　点击左键下车','Parked · Click to dismount'):t('已到达　·　左键或 E 交互','Arrived · Click or press E'),3)
    }
  }
  function crossThreshold(){
    if(g.indoor===iceSite&&p.z-iceSite.z>=breach.lip){
      g.indoor=null
      toast(t('已回到月面 · 月球车可补氧','Outside · Refill at the rover'),3)
    }else if(!g.indoor&&p.z-iceSite.z<breach.lip&&inBreach(p.x,p.z)){
      g.indoor=iceSite
      toast(t('舱压 0 kPa · 仅靠宇航服供氧。按 M 查找应急氧瓶。','0 kPa · Suit oxygen only. Press M to find emergency O₂.'),4)
    }
  }
  function move(dt){
    tickGates(g,dt,sound)
    if(g.cycling)lock.step(dt)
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
      r.yaw+=d;p.yaw+=d
      if(g.speed&&!g.lookTime&&!lr)p.yaw+=delta(r.yaw,p.yaw)*Math.min(1,dt*3)
      const ax=r.x+Math.sin(r.yaw)*dt*g.speed,az=r.z-Math.cos(r.yaw)*dt*g.speed
      if(driveable(ax,az)){p.x=r.x=ax;p.z=r.z=az}
      else if(g.speed){g.speed=0;toast(t('安全制动　·　请倒车或下车步行','Safety brake · Reverse or exit'),1.4)}
      return
    }
    const run=keys.has('ShiftLeft')||keys.has('ShiftRight')
    const factor=(g.cycling?3.1:g.indoor?(run?4.7:3.1):run?6.1:3.55)/Math.max(1,Math.hypot(x,z))
    const dx=(Math.sin(p.yaw)*z+Math.cos(p.yaw)*x)*factor*dt
    const dz=(-Math.cos(p.yaw)*z+Math.sin(p.yaw)*x)*factor*dt
    const before={x:p.x,z:p.z},s=g.indoor
    const clear=g.cycling?(x,z)=>lockSpace(g.cycling,x,z):s?(x,z)=>insideDeck(x-s.x,z-s.z,false,s):(x,z)=>free(x,z)||inBreach(x,z)
    if(clear(p.x+dx,p.z))p.x+=dx
    if(clear(p.x,p.z+dz))p.z+=dz
    if(!g.cycling)crossThreshold()
    if((dx||dz)&&Math.hypot(p.x,p.z)>radius-.4)toast(t('已到达基地安全边界，请返回。','Perimeter limit. Turn back.'),2)
    if(!s&&!g.cycling&&(dx||dz)&&atGate(p.x,p.z)&&g.speed===0)toast(t('南门仅响应车载除尘联锁　·　按 R 召回月球车。','Rover access only. Press R to call the rover.'))
    g.speed=range(before,p)/dt
    if(p.dy||jumpSpeed){
      jumpSpeed-=1.62*dt;p.dy=Math.max(0,p.dy+jumpSpeed*dt)
      if(p.dy===0)jumpSpeed=0
    }
    const desired=g.speed>.01&&!g.first?Math.atan2(dx,-dz):p.yaw
    p.body+=delta(desired,p.body)*Math.min(1,dt*11)
  }
  function jump(){if(!g.drive&&!g.cycling&&!g.indoor&&!p.dy&&!(Math.abs(p.x-iceSite.x-breach.x)<1.5&&Math.abs(p.z-iceSite.z)<5)){g.path=null;jumpSpeed=1.64}}
  return {keys,stick,release,jump,guide,getAction,move,stop}
}
