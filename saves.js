import {stations,depots,iceSite,breach,driveable,restoreBreach} from './sites.js'
import {zoneClear,stops,trackZ,railLength} from './zones.js'
import {restoreTrain,railStart,trainX,transitTime} from './rail.js'
import {recoverPlantPosition} from './plants.js'
import {restoreSequence} from './sequence.js'
import {validLamp,sealTime,fillTime} from './systems.js'
import {deckFor} from './deck.js'

// One atomic record per investigation. Keep the previous editions' keys intact.
const prefix='lunar-echo.4.'
const valid=i=>Number.isInteger(i)&&i>=0&&i<3
const key=i=>prefix+'slot'+(i+1)
const stageOK=v=>v&&Number.isInteger(v.stage)&&v.stage>=0&&v.stage<=stations.length
const identifiers=values=>Array.isArray(values)?[...new Set(values.filter(s=>typeof s==='string'))]:[]
const clamp=(v,a,b,fallback)=>Number.isFinite(v)?Math.min(b,Math.max(a,v)):fallback
const station=id=>stations.find(s=>s.id===id)||null
// The first two-basin preview had a 560 m line with a 24 second cubic
// trajectory. Keep local deck, garage and cabin coordinates in those saves.
function extendLine(v){
  if(v.version!==4||v.railLength!=null)return
  const q=v.train
  const shift=point=>{
    if(point?.x>420)point.x+=railLength-560
  }
  shift(v.car)
  shift(q?.garages?.[1])
  if(q?.moving&&v.position){
    const sec=clamp(q.seconds,0,24,0)
    const u=clamp((sec-1.5)/21,0,1,0)
    const oldX=(q.zone?700:140)+(q.zone?-560:560)*u*u*(3-2*u)
    q.seconds=transitTime*sec/24
    v.position.x=trainX(q)+(v.position.x-oldX)
  }else shift(v.position)
}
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
    if(stageOK(record)){session[i]=record;continue}
    const old=read('lunar-echo.3.slot'+(i+1))
    if(stageOK(old)){
      // Fork completed cases at the last common chapter. Preserve the
      // released game's untouched slot, finds, journals and lamp choices.
      if(old.stage>railStart){
        old.stage=railStart
        if(old.puzzles)delete old.puzzles.control
        old.heard=identifiers(old.heard).filter(id=>id!=='control')
      }
      session[i]=old
    }
  }
  if(!session[0]){
    const old=read('lunar-echo.2'),original=read('lunar-echo.1')
    const legacy=stageOK(old)?old:stageOK(original)?{...original,stage:Math.min(2,original.stage)}:null
    if(legacy){
      session[0]={...legacy,legacy:true,found:[]}
      write(key(0),session[0])
    }
  }
  const last=read(prefix+'current')??read('lunar-echo.3.current')
  if(valid(last))chosen=last
  write(prefix+'current',chosen)
  function select(i){
    if(!valid(i))return
    chosen=i;write(prefix+'current',i)
  }
  function save(g,p,r){
    if(!valid(g.slot))return false
    const record={
      version:4,railLength,train:g.train,updated:Date.now(),stage:g.stage,elapsed:g.elapsed,
      taken:g.taken,tank:g.tank,read:g.read,heard:g.heard,cans:g.cans,found:g.found,
      extras:g.extras,puzzles:g.puzzles,oxygen:g.oxygen,first:g.first,
      health:g.health,failure:g.failure,exitSpeed:g.exitSpeed,
      power:g.power,restarted:g.restarted,air:g.air,filling:g.filling,sequence:g.sequence,iceFault:g.iceFault,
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
    extendLine(v)
    g.train=restoreTrain(v.train,v.stage,v.position||p)
    Object.assign(g,{
      stage:v.stage,elapsed:clamp(v.elapsed,0,1e9,0),taken:identifiers(v.taken),read:identifiers(v.read),heard:identifiers(v.heard),
      found:identifiers(v.found),extras:v.extras||{},puzzles:v.puzzles||{},cans:clamp(v.cans,0,2,2),
      tank:!!v.tank,aimReady:!!v.aimReady,health:clamp(v.health,0,100,100),failure:['fall','crash'].includes(v.failure)?v.failure:'oxygen',exitSpeed:clamp(v.exitSpeed,0,11,0),
      maintenance:identifiers(v.maintenance).filter(station),
      lamps:Object.fromEntries(stations.filter(s=>validLamp(v.lamps?.[s.id])).map(s=>[s.id,v.lamps[s.id]])),
      first:!!v.first,
      oxygen:clamp(v.oxygen,0,100,100),active:true
    })
    // Earlier playthroughs already had pressure in visited rooms. Preserve
    // them, including a crew member who saved halfway through an airlock.
    const old=!Array.isArray(v.power)
    const visited=s=>g.maintenance.includes(s.id)||v.room===s.id||v.airlock?.s===s.id
    const already=s=>stations.indexOf(s)<g.stage||visited(s)
    g.power=stops.map((x,i)=>old?stations.some(s=>(s.x>420?1:0)===i&&already(s))||i===0&&g.train.fixed:!!v.power[i])
    g.restarted=stops.map((x,i)=>g.power[i]&&(old?i===0?g.train.fixed:g.stage>=7:!!v.restarted?.[i]))
    const aired=identifiers(v.air)
    g.air=stations.filter(s=>s!==iceSite&&(old?already(s):aired.includes(s.id))).map(s=>s.id)
    g.iceFault=!!v.iceFault||g.maintenance.includes(iceSite.id)||g.stage>stations.indexOf(iceSite)
    g.filling=null
    g.sequence=g.health&&!v.room&&!v.airlock&&!v.drive?restoreSequence(v.sequence,g):null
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
    if(old){
      recoverPlantPosition(r,true)
      for(const garage of g.train.garages)recoverPlantPosition(garage,true)
      if(!v.room&&!v.airlock&&!v.train?.aboard)recoverPlantPosition(p)
      if(v.drive)Object.assign(p,{x:r.x,z:r.z})
    }
    if(g.train.aboard){g.drive=false;g.indoor=g.cycling=null;return}
    if(v.version!==4){
      // Earlier saves could be on the newly built track bed or ring wall.
      const moved=(a,margin)=>{
        if(!zoneClear(a.x,a.z,margin+1.8)){
          const k=(360-margin)/Math.hypot(a.x,a.z)
          a.x*=k;a.z*=k
        }
        if(a.x>=stops[0]-18-margin&&a.z>=trackZ-4-margin&&a.z<=trackZ+15+margin){
          a.z=a.z<trackZ?trackZ-5-margin:trackZ+16+margin
        }
      }
      moved(p,.41);moved(r,2.65)
      if(v.drive)Object.assign(p,{x:r.x,z:r.z})
    }
    g.drive=!!v.drive
    g.indoor=station(v.room)
    const c=v.airlock
    // Legacy builds placed players on different sides of the collapsed gallery.
    if(old&&c&&station(c.s)===iceSite){
      g.indoor=c.enter?null:iceSite
      const yaw=c.enter?0:Math.PI
      Object.assign(p,{x:iceSite.x+breach.x,z:iceSite.z+(c.enter?breach.outside:breach.inside),yaw,body:yaw})
      g.cycling=null
    }else if(c&&station(c.s)===iceSite){
      // A 2.0 transfer can now continue on foot through the open chamber.
      g.cycling=null
      g.indoor=p.z-iceSite.z<4.63?iceSite:null
    }else if(c&&station(c.s))g.cycling={...c,s:station(c.s)}
    if(g.indoor===iceSite)restoreBreach(p)
    if(g.indoor===iceSite&&Number.isFinite(v.filling))g.iceFault=true
    if(g.indoor&&g.indoor!==iceSite&&!g.cycling&&!g.air.includes(g.indoor.id)&&Number.isFinite(v.filling))
      g.filling=clamp(v.filling,0,sealTime+fillTime,0)
    // Players already inside a pre-bulkhead save can leave either way.
    if(!Array.isArray(v.maintenance)&&g.indoor&&!g.cycling)g.maintenance.push(g.indoor.id)
    if(old&&Math.abs(r.x-iceSite.x-breach.x)<4&&Math.abs(r.z-iceSite.z)<11&&!driveable(r.x,r.z)){
      Object.assign(r,{x:iceSite.x,z:iceSite.z+13,yaw:0})
      if(g.drive)Object.assign(p,r)
    }
    depots.forEach((s,i)=>s.gate=clamp(v.gates?.[i],0,1,0))
  }
  return {save,load,select,get selected(){return chosen},get persistent(){return persistent},get records(){return session}}
}
