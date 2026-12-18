import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'

// Exercise the same shared actors, steering and controls as the offline game.
const result=await build({
  stdin:{resolveDir:fileURLToPath(new URL('../',import.meta.url)),contents:`
    export * from './roverCollision.js'
    export {movement} from './movement.js'
    export {stations,iceSite,driveable} from './sites.js'
    export {plants} from './plants.js'
    export {stops,trackZ} from './zones.js'
    export {player,rover} from './world.js'
    export {saveBank} from './saves.js'`},
  format:'esm',bundle:true,platform:'node',loader:{'.jpg':'empty'},write:false
})
const {crashDamage,roverContact,halfLength,halfWidth,movement,stations,iceSite,driveable,plants,stops,trackZ,player:p,rover:r,saveBank}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))
const noop=()=>{}
globalThis.document={querySelector:()=>({style:{}})}
function driver(x,z,yaw=0,stage=0){
  const state={drive:true,speed:0,steer:0,active:true,lookTime:0,stage,health:100}
  const hits=[]
  Object.assign(p,{x,z,yaw})
  Object.assign(r,{x,z,yaw})
  assert.ok(!roverContact(x,z,yaw),'Valid starting position')
  const ctrl=movement(state,noop,noop,noop,(speed,loss)=>{
    assert.equal(state.speed,0)
    hits.push({speed,loss})
    state.health-=loss
  })
  function run(key,seconds){
    if(key)ctrl.keys.add(key)
    for(let i=0;i<seconds*40;i++){
      ctrl.move(.025)
      assert.equal(r.x,p.x)
      assert.equal(r.z,p.z)
      assert.ok(!roverContact(r.x,r.z,r.yaw),'Rover must remain on the clear side of the hull')
    }
    ctrl.keys.clear()
  }
  return {state,hits,run,ctrl}
}
function close(a,b){assert.ok(Math.abs(a-b)<.001,'Expected '+b+' received '+a)}
assert.equal(crashDamage(.75),0)
assert.equal(crashDamage(-5),crashDamage(5))
assert.ok(crashDamage(11)>crashDamage(5))
assert.ok(crashDamage(11,.3)<crashDamage(5))
for(const [stage,site] of stations.entries()){
  const {x,z}=site
  // Cross the former exclusion zone, hit the actual airlock, keep pressing W.
  const {state,hits,run,ctrl}=driver(x,z+18,0,stage)
  assert.ok(driveable(x,z+8))
  run('KeyW',5)
  assert.equal(hits.length,1)
  assert.ok(hits[0].speed>9&&state.health<50)
  close(r.z,z+4.35+halfLength)
  run('KeyS',.9)
  assert.ok(r.z>z+8)
  run('KeyW',2)
  assert.equal(hits.length,2)
  assert.ok(hits[1].loss<hits[0].loss)
  ctrl.guide()
  assert.ok(state.path?.[0]?.pullOut,'Assistance starts by reversing away from the entrance')
  run(null,2)
  assert.equal(hits.length,2)
  close(r.z,z+13)
  ctrl.getAction().do()
  assert.equal(state.drive,false)
}
for(const plant of plants){
  const {x,z}=plant
  // The centre aisle is wider than the vehicle. Let it reach the cabinet.
  const {state,hits,run,ctrl}=driver(x,z+16)
  state.power=[false,false]
  run('KeyW',5)
  close(r.z,z-1.45+halfLength)
  assert.equal(hits.length,1)
  ctrl.guide()
  run(null,10)
  assert.equal(state.path,null)
  assert.ok(r.z>z+13)
  assert.equal(hits.length,1)
}
for(const x of stops){
  const {hits,run}=driver(x,trackZ+29)
  assert.ok(driveable(x,trackZ+13))
  run('KeyW',4)
  close(r.z,trackZ+10+halfLength)
  assert.equal(hits.length,1)
}
const {x,z}=stations[0]
const straight=driver(x,z+11)
straight.run('KeyW',3)
const backward=driver(x,z+11,Math.PI)
backward.run('KeyS',3)
close(r.z,z+4.35+halfLength)
assert.ok(backward.hits[0].speed<5&&backward.hits[0].loss>0&&backward.hits[0].loss<straight.hits[0].loss)
const angle=.6
const diagonal=driver(x-1.2,z+8.5,angle)
diagonal.run('KeyW',3)
const [{speed,loss}]=diagonal.hits
assert.equal(loss,crashDamage(speed,Math.cos(angle)))
assert.ok(loss<crashDamage(speed))
close(r.z,z+4.35+halfLength*Math.cos(angle)+halfWidth*Math.sin(angle))

// Preserve close parking at the Ice Well on reload. This used to be an
// invalid location for the rover in saves from the previous gallery.
const store=new Map()
globalThis.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}
const ice=driver(iceSite.x+6.4,iceSite.z+12,0,2)
ice.run('KeyW',4)
close(r.z,iceSite.z+.5+halfLength)
saveBank().save({...ice.state,power:[true,false],slot:0},p,r)
const loaded={}
saveBank().load({slot:0},{},loaded)
close(loaded.z,r.z)
assert.equal(loaded.x,r.x)

// Neither the closed vehicle gate nor railroad safety line is a building.
iceSite.gate=0
iceSite.repaired=true
const gate=driver(iceSite.x,iceSite.z+38)
gate.run('KeyW',1.6)
assert.ok(r.z>iceSite.z+31&&gate.hits.length===0)
iceSite.gate=1
gate.run('KeyW',1.3)
assert.ok(r.z<iceSite.z+31&&gate.hits.length===0)
const rail=driver(stops[0]+65,trackZ+20)
rail.run('KeyW',4)
assert.ok(r.z>trackZ+4&&rail.hits.length===0)
console.log('Rover clearance, real building contact, one-hit damage, reversing, glancing blows, recovery and interlocks passed.')
