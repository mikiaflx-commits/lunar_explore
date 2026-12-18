import {zoneAt} from './zones.js'
import {doorTime} from './doorMotion.js'

// The suit and rover carry their own reserves. Facility oxygen only comes
// online at the end of a successful seal and pressure test.
export const newGrid=()=>({power:[false,false],restarted:[false,false],air:[],filling:null,iceFault:false})
export const sealTime=doorTime.airlock,fillTime=3.4
export const airLevel=seconds=>seconds>=sealTime+fillTime?1:Math.max(0,(seconds-sealTime)/fillTime)
export const openLock=s=>s?.pressurized===false&&!s.pumping
export function canService(s){
  return !!(s?.powered&&(s.type==='ice'?s.iceFault:s.pressurized)&&!s.maintenance)
}
// The Ice Well fails its oxygen supply check before either motor engages.
export function requestPressure(g){
  const s=g.indoor
  if(!s?.powered||s.pressurized||g.filling!=null||s.maintenance)return false
  if(s.type==='ice')g.iceFault=true
  else g.filling=0
  return true
}
export function fillCabin(g,dt,sound){
  const s=g.indoor
  if(g.filling==null||!s?.powered||s.pressurized||s.type==='ice')return false
  const last=g.filling
  g.filling=Math.min(sealTime+fillTime,last+dt)
  if(last<sealTime&&g.filling>=sealTime)sound('pressure')
  const opening=Math.max(0,1-g.filling/sealTime)
  s.obj.userData.setDoors(opening,opening)
  s.obj.userData.setPressure(airLevel(g.filling))
  if(g.filling<sealTime+fillTime)return false
  g.air.push(s.id)
  g.filling=null
  return true
}

// Health and oxygen are separate suit resources. Speeds are in metres per second.
export const hypoxiaRate=8
export const onSupply=g=>g.drive||!!g.train?.aboard||!!(g.indoor?.powered&&g.indoor.type!=='ice'&&g.indoor.pressurized&&!g.cycling)
export const oxygenRate=g=>(g.indoor?.type==='ice'&&!g.indoor.pressurized?2.32:1.6)+Math.abs(g.speed)*.2
export const exitDamage=speed=>Math.min(100,Math.ceil(.85*speed*speed))

export function stepSuit(g,dt){
  if(onSupply(g)){
    g.oxygen=Math.min(100,g.oxygen+dt*12)
    return
  }
  if(!g.active)return
  const rate=oxygenRate(g),oxygen=g.oxygen
  g.oxygen=Math.max(0,oxygen-rate*dt)
  if(g.tank&&g.oxygen<=15){
    g.tank=false
    g.oxygen+=50
    return 'reserve'
  }
  if(!g.oxygen){
    // Charge only the part of the tick after the tank ran dry.
    g.health=Math.max(0,g.health-hypoxiaRate*Math.max(0,dt-oxygen/rate))
    if(g.health<1e-7)g.health=0
    return oxygen?'empty':null
  }
  if(oxygen>35&&g.oxygen<=35||oxygen>15&&g.oxygen<=15)return 'warning'
}

export const validColor=color=>typeof color==='string'&&/^#[0-9a-f]{6}$/i.test(color)
export const validLamp=mode=>validColor(mode)||Number.isInteger(mode)&&mode>=0&&mode<=6

// Slots own the state. Scene objects are shared between slots, so always
// derive both the passage and the lighting together on load or mode changes.
export function syncStations(g,stations){
  stations.forEach((s,i)=>{
    const z=zoneAt(s.x,s.z)
    s.powered=!!g.power?.[z]
    const ice=s.type==='ice'
    s.iceFault=ice&&s.powered&&!!(g.iceFault||i<g.stage||g.maintenance.includes(s.id))
    s.pressurized=!ice&&s.powered&&!!g.air?.includes(s.id)
    s.pumping=!ice&&g.indoor===s&&g.filling!=null
    const access=s.pressurized||s.iceFault
    s.repaired=access&&i<g.stage
    s.maintenance=access&&(s.repaired||g.maintenance.includes(s.id))
    const selected=g.lamps[s.id]
    s.lightMode=s.repaired?(validLamp(selected)?selected:0):s.maintenance?1:2
  })
}
export const roomGoal=(s,current)=>s!==current||s.powered===false?'out':s.maintenance===false?'lights':'terminal'
