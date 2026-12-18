import assert from 'node:assert/strict'
import {exitDamage,hypoxiaRate,oxygenRate,stepSuit,syncStations,roomGoal} from '../systems.js'
import {saveBank} from '../saves.js'
import {newGrid,requestPressure,fillCabin,canService,sealTime,fillTime,openLock,onSupply} from '../systems.js'
import {lockControl} from '../airlock.js'
import {zoneAt} from '../zones.js'
import {stations} from '../sites.js'
import {safeDeckPosition,insideDeck,deckRoute} from '../deck.js'

const suit=()=>({speed:0,active:true,oxygen:100,health:100})
let g=suit()
assert.equal(exitDamage(0),0)
assert.equal(exitDamage(1),1)
assert.equal(exitDamage(5),exitDamage(-5))
assert.ok(exitDamage(4)<exitDamage(8))
assert.equal(exitDamage(11),100)
assert.equal(oxygenRate(g),1.6)
assert.equal(oxygenRate({...g,indoor:stations[2]}),2.32)
assert.ok(oxygenRate({...g,speed:3})>oxygenRate(g))
stepSuit(g,62.5)
assert.equal(g.oxygen,0)
assert.equal(g.health,100)
stepSuit(g,1)
assert.equal(g.health,100-hypoxiaRate)
g.drive=true
stepSuit(g,10)
assert.equal(g.oxygen,100)
assert.equal(g.health,92)
Object.assign(g,{drive:false,indoor:stations[2],oxygen:1.16})
assert.equal(stepSuit(g,1),'empty')
assert.equal(g.health,88)
stepSuit(g,11)
assert.equal(g.health,0)
g={...suit(),tank:true,oxygen:15.2}
assert.equal(stepSuit(g,.125),'reserve')
assert.equal(g.oxygen,65)
assert.equal(g.health,100)
assert.equal(g.tank,false)

const rooms=stations.map(({id,x,z,type})=>({id,x,z,type}))
const pressurized={power:[true,true],air:rooms.filter(s=>s.type!=='ice').map(s=>s.id)}
const [a,b]=rooms
g={...pressurized,stage:0,maintenance:[],lamps:{}}
syncStations(g,rooms)
assert.ok(rooms.every(s=>s.lightMode===2&&!s.maintenance))
assert.equal(roomGoal(a,a),'lights')
g.maintenance.push(a.id)
syncStations(g,rooms)
assert.equal(a.lightMode,1)
assert.equal(roomGoal(a,a),'terminal')
g.stage++
syncStations(g,rooms)
assert.equal(a.lightMode,0)
assert.equal(roomGoal(a,b),'out')
g.lamps[a.id]='#5abcc8'
syncStations(g,rooms)
assert.equal(a.lightMode,'#5abcc8')
assert.equal(b.lightMode,2)
syncStations({...pressurized,stage:0,maintenance:[],lamps:{}},rooms)
assert.ok(rooms.every(s=>!s.maintenance&&s.lightMode===2))

const storage=new Map()
globalThis.localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}
const p={x:0,z:0,body:0,yaw:0,pitch:0}
saveBank().save({...g,slot:1,health:37,oxygen:26},p,p)
const next={slot:1}
saveBank().load(next,{},{})
assert.equal(next.health,37)
assert.equal(next.oxygen,26)
assert.deepEqual(next.maintenance,[a.id])
assert.deepEqual(next.lamps,g.lamps)
storage.set('lunar-echo.3.slot1',JSON.stringify({stage:0,room:a.id,position:p,car:p}))
const legacy={slot:0}
saveBank().load(legacy,{},{})
assert.equal(legacy.health,100)
assert.deepEqual(legacy.maintenance,[a.id])
console.log('Suit supply, hypoxia, dismount damage, lighting states, saves and legacy cabin passed.')

function assertVacuum(g){
  const s=g.indoor
  assert.equal(s.type,'ice')
  assert.ok(openLock(s)&&!s.pumping&&!s.pressurized)
  assert.ok(!g.air.includes(s.id)&&!onSupply(g))
  assert.equal(g.filling,null)
  for(const z of [0,2,4])assert.ok(insideDeck(0,z,false,s))
  const lock=lockControl(g,p,assert.fail,assert.fail)
  for(const enter of [true,false]){
    lock.start(s,enter)
    assert.ok(!g.cycling)
  }
  const before=g.oxygen
  stepSuit(g,1)
  assert.equal(g.oxygen,before-2.32)
}

for(const [i,original] of stations.entries()){
  const copy=stations.map(({id,x,z,type})=>({id,x,z,type}))
  const s=copy[i],zone=zoneAt(s.x,s.z)
  const state={...newGrid(),...suit(),maintenance:[],stage:0,lamps:{},indoor:s}
  syncStations(state,copy)
  assert.ok(copy.every(b=>!b.powered&&!b.maintenance&&openLock(b)))
  assert.ok(!canService(s)&&!onSupply(state))
  assert.equal(requestPressure(state),false)
  assert.equal(state.iceFault,false)
  state.power[zone]=true
  syncStations(state,copy)
  assert.ok(copy.every(b=>b.powered===(zoneAt(b.x,b.z)===zone)&&openLock(b)))
  assert.ok(!canService(s)&&!onSupply(state))
  let position=1,pressure=0
  s.obj={userData:{setDoors(a,b){assert.equal(a,b);position=a},setPressure(v){pressure=v}}}
  assert.equal(requestPressure(state),true)
  syncStations(state,copy)
  if(s.type==='ice'){
    // The oxygen check fails before any door moves. Coolant repair never fixes the leak.
    assert.ok(state.iceFault&&s.iceFault&&canService(s))
    assert.equal(fillCabin(state,sealTime+fillTime,assert.fail),false)
    assert.equal(position,1)
    assert.equal(pressure,0)
    assertVacuum(state)
    state.maintenance.push(s.id)
    syncStations(state,copy)
    assert.ok(s.maintenance&&!s.repaired&&!canService(s))
    assert.equal(s.lightMode,1)
    assert.equal(roomGoal(s,s),'terminal')
    assertVacuum(state)
    state.stage=i+1
    syncStations(state,copy)
    assert.ok(s.repaired&&s.maintenance)
    assert.equal(s.lightMode,0)
    assert.equal(requestPressure(state),false)
    assertVacuum(state)
    continue
  }
  assert.ok(!openLock(s))
  for(const t of [.1,sealTime-.1,fillTime-.01]){
    assert.equal(fillCabin(state,t,()=>{}),false)
    if(position>0)assert.equal(pressure,0)
    stepSuit(state,t)
    assert.ok(!canService(s)&&!onSupply(state))
  }
  assert.ok(state.oxygen<95)
  assert.ok(fillCabin(state,.03,()=>{}))
  syncStations(state,copy)
  assert.equal(position,0)
  assert.equal(pressure,1)
  assert.ok(canService(s)&&onSupply(state))
  assert.equal(requestPressure(state),false)
  assert.ok(!insideDeck(0,2,false,s))
  stepSuit(state,1)
  assert.equal(state.oxygen,100)
  assert.deepEqual(state.air,[original.id])
  assert.ok(copy.filter(b=>b!==s).every(openLock))
  state.maintenance.push(s.id);syncStations(state,copy)
  assert.equal(s.lightMode,1)
  assert.ok(s.maintenance&&!s.repaired)
}
console.log('Independent grids, seven pressure cycles and Ice Well vacuum servicing passed.')

// A legacy slot can be midway through the collapsed service gallery.
const ice=stations[2],oldGallery={slot:2,speed:0},pos={}
const gallery={
  stage:2,version:4,railLength:1120,maintenance:[],room:ice.id,
  position:{x:ice.x+9.8,z:ice.z-2,yaw:0,body:0,pitch:0},car:{x:ice.x,z:ice.z+13,yaw:0},oxygen:72
}
storage.set('lunar-echo.4.slot3',JSON.stringify(gallery))
saveBank().load(oldGallery,pos,{})
syncStations(oldGallery,stations)
const moved=safeDeckPosition(ice,pos)
assertVacuum(oldGallery)
assert.ok(!ice.maintenance&&!canService(ice))
assert.ok(insideDeck(moved.x-ice.x,moved.z-ice.z,false,ice))
assert.ok(deckRoute(moved,ice,'lights').points.length)

// Drop stale 2.0 pressure and transfer states without losing progress or other stations' air.
function resumeIce(data){
  const v={...gallery,power:[true,false],air:[a.id,ice.id],...data}
  storage.set('lunar-echo.4.slot3',JSON.stringify(v))
  const g={slot:2,speed:0}
  saveBank().load(g,{},{})
  syncStations(g,stations)
  assert.deepEqual(g.air,[a.id])
  assertVacuum(g)
  return g
}
const failed=resumeIce({filling:sealTime+1,air:[a.id]})
assert.ok(failed.iceFault&&canService(ice)&&!ice.maintenance)
saveBank().save(failed,gallery.position,gallery.car)
const resumed={slot:2,speed:0}
saveBank().load(resumed,{},{})
syncStations(resumed,stations)
assertVacuum(resumed)
assert.ok(canService(ice)&&!ice.maintenance)
resumeIce({airlock:{s:ice.id,phase:'adjust',enter:true},position:{...gallery.position,x:ice.x,z:ice.z+2}})
assert.ok(!ice.iceFault&&!canService(ice))
resumeIce({stage:3,maintenance:[ice.id]})
assert.ok(ice.repaired&&ice.maintenance)
console.log('Legacy Ice Well saves retain vacuum access through the gallery and open airlock.')
