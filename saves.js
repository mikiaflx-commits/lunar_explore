import {stations,depots,iceSite,breach,driveable,restoreBreach} from './sites.js'
import {validLamp} from './systems.js'
import {deckFor} from './deck.js'

// One atomic record per investigation. Keep the previous editions' keys intact.
const prefix='lunar-echo.3.'
const valid=i=>Number.isInteger(i)&&i>=0&&i<3
const key=i=>prefix+'slot'+(i+1)
const stageOK=v=>v&&Number.isInteger(v.stage)&&v.stage>=0&&v.stage<=5
const identifiers=values=>Array.isArray(values)?[...new Set(values.filter(s=>typeof s==='string'))]:[]
const clamp=(v,a,b,fallback)=>Number.isFinite(v)?Math.min(b,Math.max(a,v)):fallback
const station=id=>stations.find(s=>s.id===id)||null
export function saveBank(){
  const session=[null,null,null]
  let persistent=true,chosen=0
  function read(k){try{return JSON.parse(localStorage.getItem(k))}catch{return null}}
  function write(k,value){
    try{localStorage.setItem(k,JSON.stringify(value))}
    catch{persistent=false}
  }
  for(let i=0;i<3;i++){
    const record=read(key(i))
    if(stageOK(record))session[i]=record
  }
  if(!session[0]){
    const old=read('lunar-echo.2'),original=read('lunar-echo.1')
    const legacy=stageOK(old)?old:stageOK(original)?{...original,stage:Math.min(2,original.stage)}:null
    if(legacy){
      session[0]={...legacy,legacy:true,found:[]}
      write(key(0),session[0])
    }
  }
  const last=read(prefix+'current')
  if(valid(last))chosen=last
  write(prefix+'current',chosen)
  function select(i){
    if(!valid(i))return
    chosen=i;write(prefix+'current',i)
  }
  function save(g,p,r){
    if(!valid(g.slot))return false
    const record={
      version:3,updated:Date.now(),stage:g.stage,elapsed:g.elapsed,
      taken:g.taken,tank:g.tank,read:g.read,heard:g.heard,cans:g.cans,found:g.found,
      extras:g.extras,puzzles:g.puzzles,oxygen:g.oxygen,first:g.first,
      health:g.health,failure:g.failure,exitSpeed:g.exitSpeed,
      maintenance:g.maintenance,lamps:g.lamps,aimReady:g.aimReady,
      position:{x:p.x,z:p.z,yaw:p.yaw,pitch:p.pitch,body:p.body},
      car:{x:r.x,z:r.z,yaw:r.yaw},drive:g.drive,room:g.indoor?.id,
      gates:depots.map(s=>s.gate),
      airlock:g.cycling?{...g.cycling,s:g.cycling.s.id}:null
    }
    session[g.slot]=structuredClone(record)
    write(key(g.slot),record)
    return persistent
  }
  function load(g,p,r){
    const data=session[g.slot]
    if(!data)return
    const v=structuredClone(data)
    Object.assign(g,{
      stage:v.stage,elapsed:clamp(v.elapsed,0,1e9,0),taken:identifiers(v.taken),read:identifiers(v.read),heard:identifiers(v.heard),
      found:identifiers(v.found),extras:v.extras||{},puzzles:v.puzzles||{},cans:clamp(v.cans,0,2,2),
      tank:!!v.tank,aimReady:!!v.aimReady,health:clamp(v.health,0,100,100),failure:v.failure==='fall'?'fall':'oxygen',exitSpeed:clamp(v.exitSpeed,0,11,0),
      maintenance:identifiers(v.maintenance).filter(station),
      lamps:Object.fromEntries(stations.filter(s=>validLamp(v.lamps?.[s.id])).map(s=>[s.id,v.lamps[s.id]])),
      first:!!v.first,
      oxygen:clamp(v.oxygen,0,100,100),active:true
    })
    if(v.legacy){
      if(!g.stage)return
      const s=g.indoor=stations[g.stage-1]
      const [x,z,yaw]=deckFor(s).terminal.at
      Object.assign(p,{x:s.x+x,z:s.z+z,yaw,body:yaw})
      if(s.remote)Object.assign(r,{x:s.x,z:s.z+13,yaw:Math.PI})
      return
    }
    const coordinates=[v.position?.x,v.position?.z,v.position?.yaw,v.position?.body,v.position?.pitch,v.car?.x,v.car?.z,v.car?.yaw]
    if(!coordinates.every(Number.isFinite))return
    Object.assign(p,v.position);Object.assign(r,v.car)
    g.drive=!!v.drive
    g.indoor=station(v.room)
    const c=v.airlock
    // A pre-breach save may be mid-cycle in the now welded-shut lock.
    // Restore to the same side of the hull, facing the open gallery.
    if(c&&station(c.s)===iceSite){
      g.indoor=c.enter?null:iceSite
      const yaw=c.enter?0:Math.PI
      Object.assign(p,{x:iceSite.x+breach.x,z:iceSite.z+(c.enter?breach.outside:breach.inside),yaw,body:yaw})
      g.cycling=null
    }else if(c&&station(c.s))g.cycling={...c,s:station(c.s)}
    if(g.indoor===iceSite)restoreBreach(p)
    // Players already inside a pre-bulkhead save can leave either way.
    if(!Array.isArray(v.maintenance)&&g.indoor&&!g.cycling)g.maintenance.push(g.indoor.id)
    if(Math.abs(r.x-iceSite.x-breach.x)<4&&Math.abs(r.z-iceSite.z)<11&&!driveable(r.x,r.z)){
      Object.assign(r,{x:iceSite.x,z:iceSite.z+13,yaw:0})
      if(g.drive)Object.assign(p,r)
    }
    depots.forEach((s,i)=>s.gate=clamp(v.gates?.[i],0,1,0))
  }
  return {save,load,select,get selected(){return chosen},get persistent(){return persistent},get records(){return session}}
}
