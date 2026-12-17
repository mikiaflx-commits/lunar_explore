import assert from 'node:assert/strict'
import {exitDamage,hypoxiaRate,oxygenRate,stepSuit,syncStations,roomGoal} from '../systems.js'
import {saveBank} from '../saves.js'
import {stations} from '../sites.js'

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

const rooms=stations.map(({id})=>({id}))
const [a,b]=rooms
g={stage:0,maintenance:[],lamps:{}}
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
syncStations({stage:0,maintenance:[],lamps:{}},rooms)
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
