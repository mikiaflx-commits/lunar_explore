import {t,isEN} from './locale.js'
import {breach,iceSite,stations,depots,driveable,walkable,gatePoint,yard,route,routeBlocks,clipSegment} from './sites.js'
import {rover as car,player as p} from './world.js'
import {advanceDoor,doorTime} from './doorMotion.js'

import {zoneAt,stops,trackZ} from './zones.js'
import {plants,plantParking,plantCorners} from './plants.js'
import {platform} from './rail.js'

import {halfWidth,halfLength,roverContact} from './roverCollision.js'

const padding=.32
const gateWidth=9,gateDepth=5.7
export function nearRover(x,z,pad=padding){
  const a=x-car.x,b=z-car.z,c=Math.cos(car.yaw),s=Math.sin(car.yaw)
  return Math.abs(a*c+b*s)<halfWidth+pad&&Math.abs(a*s-b*c)<halfLength+pad
}
export const free=(x,z)=>walkable(x,z)&&!nearRover(x,z)
export const atGate=(x,z)=>depots.find(s=>Math.abs(x-s.x)<gateWidth&&Math.abs(z-s.z-31)<gateDepth)
export function tickGates(g,dt,sound){
  for(const st of depots){
    const dz=p.z-st.z-31,u=Math.abs(p.x-st.x)
    // The yard interlock belongs to the facility, independent of the railway.
    const on=!st.repaired||g.drive&&u<14&&Math.abs(dz)<18
    if(st.on!==on){
      if(st.powered!==false&&(on?st.gate<1:st.gate>0))sound('yardGate')
      st.on=on
    }
    const next=advanceDoor(st.gate,dt,doorTime.yardGate,on)
    if(st.gate!==next){
      st.gate=next;st.perimeter?.userData.setOpen(next)
      if(next===1&&st.powered!==false)sound('gateReady')
    }
  }
}
export function callRover(g,toast,sound){
  if(g.train?.aboard||g.indoor||g.drive||g.cycling){toast(t('请先在月面步行区呼叫月球车。','Call the rover while on foot outside.'));return}
  const site=yard(p.x,p.z)
  for(const d of [4.6,6,8,11,15,19,24,30,45])for(let k=0;k<24;k++){
    const yaw=p.yaw+Math.PI*k/12,x=p.x+d*Math.sin(yaw),z=p.z-d*Math.cos(yaw)
    if(!driveable(x,z)||atGate(x,z)||yard(x,z)!==site)continue
    g.path=null
    Object.assign(car,{x,z,yaw:yaw+Math.PI*.64})
    sound('radio');toast(t('月球车已抵达　·　靠近后点击左键上车。','Rover arrived · Approach and click to board.'))
    return true
  }
  toast(t('这里没有停车空间，走到空地后再试。','No room to park. Try an open area.'))
}
export function travelGoal(g,dest){
  const zone=zoneAt(p.x,p.z)
  dest??=g.power?.[zone]===false?plants[zone]:stations[g.stage]
  if(!dest||g.train?.aboard)return null
  if(dest===car)return {x:car.x,z:car.z,name:t('驾驶月球车','Board rover'),car:true}
  const here=yard(p.x,p.z)
  if(!here&&(zone!==zoneAt(dest.x,dest.z)||dest.rail))return platform(zone)
  if(here&&here!==dest||dest.remote&&here!==dest){
    if(!g.drive)return {x:car.x,z:car.z,name:t('驾驶月球车','Board rover'),car:true}
    const s=here||dest
    return {x:s.x,z:s.z+31,name:s.name+(here?t('出口',' exit'):t('南门',' S gate')),gate:s,leaving:!!here}
  }
  if(dest.plant)return dest
  if(dest===iceSite&&!dest.pressurized&&!g.drive)return {x:dest.x+breach.x,z:dest.z,name:t('检修通道','Service passage'),station:dest,passage:true}
  return {x:dest.x,z:dest.z+4,name:dest.name,station:dest}
}
export function assistName(g){
  const goal=travelGoal(g)
  if(g.train?.aboard)return t('返回车厢','Back to cabin')
  if(g.cycling)return t('返回气闸','Back to airlock')
  if(g.indoor?.powered===false)return t('引导至出口','Guide to exit')
  if(g.indoor===stations[g.stage]&&g.indoor?.maintenance===false)return t('引导至走廊终端','Guide to corridor console')
  if(g.indoor)return g.indoor===stations[g.stage]?t('引导至终端','Guide to console'):t('引导至出口','Guide to exit')
  if(goal?.car)return t('引导至月球车','Guide to rover')
  if(g.drive)return goal?.gate?t('辅助驾驶至门前','Drive to gate'):t('辅助驾驶至停车区','Drive to parking')
  if(goal?.plant)return t('引导至发电站','Guide to generator')
  if(goal?.rail)return t('引导至站台','Guide to platform')
  if(goal?.passage)return t('引导至检修通道','Guide to passage')
  return t('引导至气闸','Guide to airlock')
}
export function getRoute(g,destination){
  const goal=travelGoal(g,destination)
  if(!goal)return
  const v=g.drive,site=yard(p.x,p.z)
  const zone=zoneAt(p.x,p.z)
  const clear=(x,z)=>zoneAt(x,z)===zone&&yard(x,z)===site&&(v?driveable(x,z)&&!atGate(x,z):free(x,z))
  const blocks=routeBlocks(site,v)
  if(v)for(const s of depots)blocks.push([s.x-gateWidth,s.x+gateWidth,s.z+31-gateDepth,s.z+31+gateDepth])
  const c=Math.cos(car.yaw),s=Math.sin(car.yaw)
  const local=q=>({x:(q.x-car.x)*c+(q.z-car.z)*s,z:(q.z-car.z)*c-(q.x-car.x)*s})
  const chassis=[-halfWidth-padding,halfWidth+padding,-halfLength-padding,halfLength+padding]
  function segmentClear(a,b){
    if(!v&&clipSegment(local(a),local(b),chassis))return false
    for(const box of blocks)if(clipSegment(a,b,box))return false
    return true
  }
  const pts=[],dest=[]
  function corners(x,z,w,d,rot=0){
    for(const i of [-1,1])for(const j of [-1,1]){
      pts.push({x:x+w*i*Math.cos(rot)-d*j*Math.sin(rot),z:z+d*j*Math.cos(rot)+w*i*Math.sin(rot)})
    }
  }
  for(const s of stations){
    if(s.remote&&s!==site){corners(s.x,s.z-6,v?38:35,v?42:39);continue}
    const m=v?3.5:1
    corners(s.x,s.z-s.d/2,s.w+m,s.d/2+m+.65)
    corners(s.x,s.z+6,v?6.4:3.5,v?6.1:1.1)
  }
  if(zone>=0)pts.push(...plantCorners(zone,v))
  corners(stops[zone],trackZ+3,v?22:19,v?11:8.3)
  if(v)corners(stops[zone],trackZ+9,6.5,7.4)
  if(!v)corners(car.x,car.z,2.16,2.88,car.yaw)
  let yaw=0
  if(goal.car){
    const a=Math.atan2(p.x-car.x,p.z-car.z)
    for(let k=0;k<20;k++){
      const b=a+Math.PI*k/10
      dest.push({x:car.x+3.38*Math.sin(b),z:car.z+3.38*Math.cos(b)})
    }
  }else if(goal.plant){
    const spot=v?plantParking(zone):goal
    for(const dx of [0,1,-1])dest.push({x:spot.x+dx,z:spot.z})
  }else if(goal.rail){
    for(const dx of [0,1.4,-1.4])dest.push({x:goal.x+dx,z:v?trackZ+17:goal.z})
  }else if(goal.gate){
    dest.push(gatePoint(goal.gate,goal.leaving))
    if(goal.leaving)yaw=Math.PI
  }else{
    if(goal.passage)dest.push({x:goal.x,z:goal.z+breach.outside})
    else for(const dx of [0,-1.4,1.4,-2.2,2.2])dest.push({x:goal.x+dx,z:goal.z+(v?9:1.7)})
  }
  // A manually parked rover can be closer than the planner's turning circle.
  // Pull straight out before letting the route change its heading.
  let start=p
  if(v&&!clear(p.x,p.z)){
    for(const sign of [-1,1]){
      for(let k=1;k<=120;k++){
        const x=p.x+s*sign*k*.15,z=p.z-c*sign*k*.15
        if(atGate(x,z)||yard(x,z)!==site||roverContact(x,z,car.yaw))break
        if(clear(x,z)){start={x,z,pullOut:sign};break}
      }
      if(start!==p)break
    }
  }
  for(const d of dest){
    if(!clear(d.x,d.z))continue
    const points=route(start,d,pts,clear,segmentClear)
    if(points.length){
      if(start!==p)points.unshift(start)
      if(goal.car)yaw=Math.atan2(car.x-d.x,d.z-car.z)
      return {points,yaw,gate:goal.gate,passage:goal.passage}
    }
  }
}
