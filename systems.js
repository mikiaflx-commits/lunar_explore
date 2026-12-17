// Health and oxygen are separate suit resources. Speeds are in metres per second.
export const hypoxiaRate=8
export const onSupply=g=>g.drive||!!(g.indoor&&!g.cycling&&g.indoor.type!=='ice')
export const oxygenRate=g=>(g.indoor?.type==='ice'?2.32:1.6)+Math.abs(g.speed)*.2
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
    s.repaired=i<g.stage
    s.maintenance=s.repaired||g.maintenance.includes(s.id)
    const selected=g.lamps[s.id]
    s.lightMode=s.repaired?(validLamp(selected)?selected:0):s.maintenance?1:2
  })
}
export const roomGoal=(s,current)=>s!==current?'out':s.maintenance===false?'lights':'terminal'
