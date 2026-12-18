import {stops,trackZ,zoneAt,gateXs,railLength} from './zones.js'
import {t} from './locale.js'
import {doorTime,doorTravel} from './doorMotion.js'

// The train is one persistent moving room. Only the station's sealed
// transfer sleeve changes the player's frame of reference.
export const railStart=4,returnStage=7
export const railName=i=>i?t('回声谷站','Echo Basin'):t('静海站','Tranquility')
export const platform=i=>({rail:true,x:stops[i],z:trackZ+11.7,name:railName(i)})
export const railState=()=>({fixed:false,zone:0,aboard:false,moving:false,seconds:0,garages:[]})
export const railTarget=g=>g.train?.moving?1-g.train.zone:g.train?.zone||0
export const inCar=(train,x,z)=>Math.abs(x-trainX(train))<=8&&Math.abs(z-trackZ)<=1.3
// Distances are measured forward from the origin station. The shared clock
// drives carriage motion, wall interlocks, signals and both docking sleeves.
const dockTime=doorTime.platform,verify=.75
export const wallTime=doorTime.railGate
const hold=wallTime+2*verify,standOff=24
const firstMark=gateXs[0]-stops[0]-standOff
const nextMark=gateXs[1]-stops[0]-standOff
function leg(start,duration,from,to){
  return {start,duration,from,to,end:start+duration}
}
const approach=leg(dockTime,14,0,firstMark)
const crossing=leg(approach.end+hold,32,firstMark,nextMark)
const arrival=leg(crossing.end+hold,16,nextMark,railLength)
export const transitTime=arrival.end+dockTime
// Snap floating-point clock drift at endpoints before testing interlocks.
const unit=n=>n>1-1e-9?1:n<1e-9?0:n
// Zero velocity and acceleration at both ends, including intermediate stops.
function travel(u){return u*u*u*(10+u*(-15+6*u))}
function distance(run,time){
  const u=unit((time-run.start)/run.duration)
  return run.from+(run.to-run.from)*travel(u)
}
const runAt=time=>time<crossing.start?approach:time<arrival.start?crossing:arrival
function interlock(stop,run){
  // Wait for the rear bogie and the entire car to clear the threshold.
  let a=run.start,b=run.end
  for(let i=0;i<32;i++){
    const m=(a+b)/2
    if(distance(run,m)<stop.to+standOff+21)a=m
    else b=m
  }
  return {stop:stop.end,open:stop.end+verify,depart:run.start,close:b}
}
const gates=[interlock(approach,crossing),interlock(crossing,arrival)]
// Linear motor position drives the warning lamps and sound. Only the leaf
// displacement is eased, so a slow start does not slow down the flash.
export function gateProgress(q,zone,restarted){
  // Loss of control power leaves a clear route for an inbound rescue car.
  // Each station must prove it can close its own gate before dispatching.
  if(restarted?.[zone]===false)return 1
  if(!q?.moving&&q?.zone===zone&&q.seal!=null)return unit(q.seal)
  if(!q?.moving)return 0
  const gate=gates[zone===q.zone?0:1]
  return unit(Math.min(q.seconds-gate.open,gate.close+wallTime-q.seconds)/wallTime)
}
export const gateOpening=(q,zone,restarted)=>doorTravel(gateProgress(q,zone,restarted))
export function trainX(q){
  const d=q.moving?distance(runAt(q.seconds),q.seconds):0
  return stops[q.zone]+(q.zone?-d:d)
}
export function trainSpeed(q){
  if(!q.moving)return 0
  const run=runAt(q.seconds)
  const u=unit((q.seconds-run.start)/run.duration)
  return (run.to-run.from)/run.duration*30*u*u*(1-u)*(1-u)
}
export function door(q){
  if(!q.fixed)return 0
  if(!q.moving)return q.unlock??1
  return 1-unit(Math.min(q.seconds,transitTime-q.seconds)/dockTime)
}
export function railPhase(q,restarted){
  if(!q?.moving&&q?.seal>0)return t('联锁自检 · 墙门关闭中','Interlock test · Closing gate')
  if(!q?.moving)return q?.unlock!=null?t('接驳门开启中','Opening doors'):t('已停靠','Docked')
  const sec=q.seconds
  if(sec<dockTime)return t('接驳门关闭中','Sealing doors')
  for(const [index,gate] of gates.entries()){
    if(sec>=gate.stop&&sec<gate.depart){
      if(restarted?.[index?1-q.zone:q.zone]===false)return t('墙门常开 · 车载扫描净空','Gate open · Checking clearance')
      if(sec<gate.open)return t('已停车 · 联锁确认','Stopped · Interlock')
      if(sec<gate.open+wallTime)return t('已停车 · 墙门开启中','Stopped · Gate opening')
      return t('允许通行','Clear to proceed')
    }
    if(sec>=gate.depart&&sec<gate.close)return t('通过墙门','Passing gate')
  }
  if(sec>=arrival.end)return t('接驳门开启中','Opening doors')
  const run=runAt(sec)
  if(sec>run.start+run.duration*.6)return run===arrival?t('进站减速','Docking approach'):t('墙前减速','Braking for gate')
  return t('自动行驶','Automatic transit')
}
export function advanceDock(q,dt){
  if(q.unlock==null&&q.seal==null)return false
  q.unlock=unit((q.unlock??1)+dt/dockTime)
  if(q.seal!=null)q.seal=unit(q.seal-dt/wallTime)
  if(q.unlock<1||q.seal>0)return false
  delete q.unlock
  delete q.seal
  return true
}
export function railObjective(g){
  const q=g.train
  if(q?.aboard)return q.moving?t('自动行驶 · ','In transit · ')+railName(railTarget(g)):railName(q.zone)+t(' · 已到站',' · Arrived')
  if(g.power?.[q?.zone||0]===false)return q?.zone?t('启动回声谷燃料电池站','Start the Echo fuel cells'):t('恢复静海光伏供电','Restore solar power')
  if(g.stage===returnStage&&q?.zone&&g.restarted?.[1]===false)return t('重启回声谷站','Restart Echo Basin Station')
  if(g.stage===railStart&&!q?.zone)return q?.fixed?t('乘车前往回声谷','Ride to Echo Basin'):t('修复静海站列车','Repair the train')
  if(g.stage===returnStage&&q?.zone)return t('乘车返回静海','Return to Tranquility')
}
export function platformNear(p,i){
  return Math.abs(p.x-stops[i])<2.75&&p.z>trackZ+10&&p.z<=trackZ+13.8
}
export function canDepart(g){
  const {zone,seal}=g.train
  return !seal&&g.power?.[zone]!==false&&g.restarted?.[zone]!==false&&g.train.fixed&&door(g.train)===1&&!g.train.aboard&&(g.stage>=returnStage||!g.train.zone&&g.stage>=railStart)
}
export function depart(g,p,r){
  const q=g.train
  if(!canDepart(g)||g.drive||g.indoor||g.cycling||!platformNear(p,q.zone))return false
  q.garages[q.zone]={x:r.x,z:r.z,yaw:r.yaw}
  Object.assign(q,{moving:true,aboard:true,seconds:0})
  const yaw=(1-2*q.zone)*Math.PI/2
  Object.assign(p,{x:stops[q.zone],z:trackZ+.42,yaw,body:yaw,pitch:-.045,dy:0})
  return true
}
export function advanceTrain(q,dt,p,r,sound,restarted){
  if(!q.moving)return false
  const localX=p.x-trainX(q),before=q.seconds
  q.seconds=Math.min(transitTime,q.seconds+dt)
  if(sound){
    for(const [i,g] of gates.entries()){
      if(restarted?.[i?1-q.zone:q.zone]===false)continue
      if(before<g.open&&q.seconds>=g.open)sound('railGate')
      if(before<g.open+wallTime&&q.seconds>=g.open+wallTime)sound('gateReady')
    }
    if(before<arrival.end&&q.seconds>=arrival.end)sound('platform')
  }
  p.x=trainX(q)+localX
  if(q.seconds<transitTime-1e-8)return false
  q.seconds=transitTime
  q.moving=false
  q.zone=1-q.zone
  Object.assign(r,q.garages[q.zone]||railParking(q.zone))
  return true
}
export const railParking=i=>({x:stops[i]+7,z:trackZ+17,yaw:Math.PI*.5})
export const nearExit=(p,q)=>!q.moving&&Math.abs(p.x-stops[q.zone])<=1.8
export function disembark(q,p){
  if(!q.aboard||!nearExit(p,q))return false
  q.aboard=false
  Object.assign(p,{x:stops[q.zone],z:trackZ+11.7,yaw:Math.PI,body:Math.PI,pitch:-.05})
  return true
}
export function restoreTrain(value,stage,p){
  const q=railState()
  q.fixed=stage>railStart||!!value?.fixed
  if(!q.fixed)return q
  if(Number.isFinite(value?.unlock))q.unlock=unit(value.unlock)
  q.zone=value?.zone===1?1:0
  q.aboard=!!value?.aboard
  q.moving=q.aboard&&!!value?.moving
  if(!q.moving&&Number.isFinite(value?.seal)){
    q.seal=unit(value.seal)
    q.unlock??=1
  }
  q.seconds=Number.isFinite(value?.seconds)?Math.min(transitTime,Math.max(0,value.seconds)):0
  q.garages=stops.map((_,i)=>{
    const car=value?.garages?.[i]
    return car&&zoneAt(car.x,car.z)===i&&Number.isFinite(car.yaw)?car:null
  })
  if(q.aboard&&!inCar(q,p.x,p.z))Object.assign(p,{x:trainX(q),z:trackZ})
  if(!q.aboard)q.zone=zoneAt(p.x,p.z)===1?1:0
  return q
}
