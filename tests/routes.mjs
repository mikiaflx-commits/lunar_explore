import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {doorTime,doorTravel,warningColor} from '../doorMotion.js'

// Bundle as in the application so drive.js shares the real player, rover
// and site objects. The only non-JavaScript dependency is the sky texture.
const result=await build({
  stdin:{resolveDir:fileURLToPath(new URL('../',import.meta.url)),contents:`
    export * from './sites.js'
    export {syncStations} from './systems.js'
    export {makeStation,makePerimeter} from './station.js'
    export {Raycaster,Vector3} from 'three'
    export {saveBank} from './saves.js'
    export {lockControl,lockSpace} from './airlock.js'
    export {eastX,zoneAt,stops,trackZ} from './zones.js'
    export {platform,platformNear,railParking,railStart,returnStage} from './rail.js'
    export * from './drive.js'
    export * from './deck.js'
    export {player,rover,range} from './world.js'`},
  format:'esm',bundle:true,platform:'node',loader:{'.jpg':'empty'},write:false
})
const {
  syncStations,stations,depots,breach,inBreach,radius,iceSite,lockControl,lockSpace,saveBank,walkable,driveable,yard,gatePoint,route,
  breachRooms,breachPath,breachRoute,restoreBreach,makeStation,makePerimeter,Raycaster,Vector3,
  player:p,rover:r,range,nearRover,free,atGate,tickGates,callRover,travelGoal,getRoute,
  insideDeck,planFor,deckFor,deckRoute,eastX,zoneAt,stops,trackZ,
  platform,platformNear,railParking,railStart,returnStage
}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))

// Loading a save taken inside the former ice lock must never resurrect
// a pressure cycle. Test both approaches and the new mid-passage save.
const storage=new Map()
globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}
for(const enter of [true,false]){
  const bank=saveBank()
  const car={x:iceSite.x,z:iceSite.z+13,yaw:0}
  const old={slot:0,stage:2,elapsed:45,cans:0,oxygen:65,puzzles:{ice:{tiles:[1,1,1,1,1,1,1,1,1]}},
    indoor:enter?null:iceSite,cycling:{s:iceSite,phase:'adjust',enter,pressure:.5}}
  bank.save(old,{x:iceSite.x,z:iceSite.z+2,yaw:0,body:0,pitch:0},car)
  const g={slot:0},pos={}
  saveBank().load(g,pos,{})
  assert.equal(g.cycling,null)
  assert.equal(g.indoor,enter?null:iceSite)
  assert.ok(Math.abs(pos.x-iceSite.x-breach.x)<.001)
  assert.ok(Math.abs(pos.z-iceSite.z-(enter?breach.outside:breach.inside))<.001)
  lockControl(g,pos,()=>{},()=>{}).start(iceSite,enter)
  assert.equal(g.cycling,null)
  g.indoor=iceSite;pos.z=iceSite.z-2
  bank.save(g,pos,car)
  const resumed={slot:0},at={}
  saveBank().load(resumed,at,{})
  assert.equal(resumed.indoor,iceSite)
  assert.ok(inBreach(at.x,at.z))
  assert.equal(resumed.oxygen,65)
  assert.equal(resumed.cans,0)
  assert.deepEqual(resumed.puzzles,old.puzzles)
  assert.ok(deckRoute(at,iceSite,'terminal').points.length)
}
console.log('Legacy ice airlock saves resume on the safe side. Open gallery saves retain oxygen and puzzle progress.')

let seed=51317
const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
const between=(a,b)=>a+(b-a)*rand()
const idle=()=>{}
assert.ok(doorTime.airlock>=1.5&&doorTime.yardGate>=3)
assert.ok(doorTravel(.25)<.25&&doorTravel(.75)>.75,'A door should ease at both ends')
for(const enter of [true,false]){
  let outer,inner
  const s={...stations[0],powered:true,pressurized:true,obj:{userData:{setDoors(a,b){
    assert.ok(a===0||b===0,'Interlock prevents simultaneous openings')
    outer=a;inner=b
  },setPressure(f){
    if(f>0&&f<1)assert.ok(outer===0&&inner===0,'Pressure changes only when sealed')
  }}}}
  const g={indoor:enter?null:s},pos={x:s.x,z:s.z+(enter?5.7:-1.7),yaw:enter?0:Math.PI}
  const lock=lockControl(g,pos,idle,idle)
  const side=enter?'outer':'inner',opposite=enter?'inner':'outer'
  const threshold=()=>lockSpace(g.cycling,pos.x,s.z+(enter?4:0))
  lock.start(s,enter)
  lock.step(doorTime.airlock-.02)
  assert.equal(g.cycling.phase,'opening')
  assert.ok(!threshold())
  lock.step(.02)
  assert.ok(threshold())
  pos.z=s.z+2
  lock.action().do()
  lock.step(doorTime.airlock/2)
  assert.equal(g.cycling[side],.5)
  assert.ok(!threshold())
  assert.ok(lockSpace(g.cycling,pos.x+.5,pos.z),'Free movement inside the chamber')
  lock.step(doorTime.airlock/2)
  assert.equal(g.cycling.phase,'adjust')
  lock.step(1.2)
  assert.equal(g.cycling.pressure,.5)
  lock.step(1.2)
  lock.step(doorTime.airlock)
  assert.equal(g.cycling.phase,'pass')
  pos.z=s.z+(enter?-1.2:5.25)
  lock.step(.025)
  assert.equal(g.cycling,null)
  assert.equal(g.indoor,enter?s:null)
  lock.step(doorTime.airlock/2)
  assert.equal(g.sealing[opposite],.5,'The last leaf closes behind the player')
  lock.start(s,!enter)
  assert.equal(g.cycling[opposite],.5,'An immediate return reverses without a jump')
  lock.step(doorTime.airlock/2)
  assert.equal(g.cycling.phase,'ready')
  pos.z=s.z+2;lock.step(.025)
  pos.z=s.z+(enter?-1.2:5.25);lock.step(.025)
  lock.step(doorTime.airlock)
  assert.equal(g.sealing,null)
  assert.equal(outer+inner,0)
}
console.log('Both airlock directions, interlocks, slow closure and partial reopening passed.')

// Inspect the materials actually used by the scene, including the locked
// opposite leaf while the selected motor is flashing.
const lamp=(model,name)=>model.children.find(m=>m.material?.name===name)?.material.color.getHex()
const bright=.74,dim=.37
assert.ok(warningColor(bright/doorTime.airlock,doorTime.airlock)>warningColor(dim/doorTime.airlock,doorTime.airlock))
const lockMesh=makeStation('power')
for(const outer of [true,false]){
  const moving=outer?'Airlock outer signal':'Airlock inner signal'
  const idleLamp=outer?'Airlock inner signal':'Airlock outer signal'
  lockMesh.userData.setLampColor('#42aaff')
  for(const t of [bright,dim,bright]){
    const q=t/doorTime.airlock
    lockMesh.userData.setDoors(outer?q:0,outer?0:q)
    lockMesh.userData.setLampColor(t===bright?'#e16232':'#42aaff')
    assert.equal(lamp(lockMesh,moving),warningColor(q,doorTime.airlock))
    assert.equal(lamp(lockMesh,idleLamp),t===bright?0xe16232:0x42aaff)
  }
  lockMesh.userData.setDoors(+outer,+!outer)
  assert.equal(lamp(lockMesh,moving),0x65ffe0)
  lockMesh.userData.setDoors(0,0)
  assert.equal(lamp(lockMesh,moving),0xe16232)
}
const stages=stations.map(s=>s.type)
assert.deepEqual(stages,['power','relay','ice','clock','seismic','pump','refuge','control'])
assert.deepEqual(stations.map(s=>zoneAt(s.x,s.z)),[0,0,0,0,1,1,1,0])
assert.equal(railStart,stages.indexOf('seismic'))
assert.equal(returnStage,stages.indexOf('control'))
assert.deepEqual(depots.map(s=>s.type),['ice','clock'])
assert.equal(new Set(stations.map(s=>JSON.stringify(planFor(s).rooms))).size,stations.length)
const failures=[]
const check=(valid,label,context)=>{
  if(!valid)failures.push(label+' '+JSON.stringify(context))
  return valid
}
function follows(start,path,clear,label,step=.05){
  let a=start
  for(const b of path){
    const n=Math.max(1,Math.ceil(range(a,b)/step))
    for(let i=0;i<=n;i++){
      const x=a.x+(b.x-a.x)*i/n,z=a.z+(b.z-a.z)*i/n
      if(!check(clear(x,z),label,{a,b,x,z}))return false
    }
    a=b
  }
  return true
}

// Every interaction has to be both reachable and facing the user, including
// the return airlock. Check each starting room as well as random positions.
let indoors=0
for(const site of stations){
  const deck=deckFor(site),rooms=planFor(site).rooms
  assert.deepEqual(Object.keys(deck).sort(),['journal','lights','out','tank','terminal'])
  const inside=(x,z)=>insideDeck(x-site.x,z-site.z,false,site)
  for(const [id,target] of Object.entries(deck)){
    for(let j=0;j<Math.max(12,rooms.length*2);j++){
      const [a,b,c,d]=rooms[j%rooms.length]
      const pos={x:site.x+between(a,b),z:site.z+between(c,d)}
      assert.ok(inside(pos.x,pos.z))
      const {points,yaw}=deckRoute(pos,site,id)
      const tag=site.type+' '+id
      if(!check(points.length,tag+' unreachable',pos))continue
      follows(pos,points,inside,tag+' crosses bulkhead',.012)
      const stop=points.at(-1),lx=stop.x-site.x,lz=stop.z-site.z
      const dx=target.x-lx,dz=target.z-lz
      assert.ok(Math.hypot(dx,dz)<target.reach,tag+' out of reach')
      assert.ok((Math.sin(yaw)*dx-Math.cos(yaw)*dz)/Math.hypot(dx,dz)>.999,tag+' faces away')
      indoors++
    }
  }
}
console.log(indoors+' interior routes sampled across '+stations.length+' decks and all five interactions.')

// The two small gates recover independently even if the depot was reset
// early. A coolant repair also enables the Ice Well gate in vacuum.
const fixtures=stations.map(s=>({...s}))
for(const restart of [false,true])for(const stage of [2,3,4]){
  const g={stage,power:[true,false],restarted:[restart,false],air:stations.map(s=>s.id),iceFault:true,maintenance:[],lamps:{},drive:false}
  syncStations(g,fixtures)
  for(const yard of depots){
    yard.gate=1
    yard.on=true
    yard.repaired=fixtures.find(s=>s.type===yard.type).repaired
  }
  tickGates(g,doorTime.yardGate/2,idle)
  assert.deepEqual(depots.map(s=>s.gate),[stage>2?.5:1,stage>3?.5:1])
  tickGates(g,doorTime.yardGate/2,idle)
  assert.deepEqual(depots.map(s=>s.gate),[Number(stage<3),Number(stage<4)])
  assert.equal(g.restarted[0],restart)
}
console.log('Yard gates follow individual repairs, with and without rail service.')

// A person cannot trigger or walk through the vehicle gate even if it is
// fully open. A rover must approach the gate, wait, and cross at the opening.
for(const site of depots){
  const portal=makePerimeter(site.type)
  for(const t of [bright,dim]){
    const fraction=t/doorTime.yardGate
    portal.userData.setOpen(fraction)
    assert.equal(lamp(portal,'Vehicle gate signal'),warningColor(fraction,doorTime.yardGate))
  }
  portal.userData.setOpen(1)
  assert.equal(lamp(portal,'Vehicle gate signal'),0x64ffd5)
  portal.userData.setOpen(0)
  assert.equal(lamp(portal,'Vehicle gate signal'),0xff6328)
  const exterior=gatePoint(site),interior=gatePoint(site,true)
  const mid={x:site.x,z:site.z+31}
  const across=()=>route(exterior,interior,[],driveable)
  Object.assign(p,exterior)
  site.gate=0
  assert.equal(atGate(mid.x,mid.z),site)
  tickGates({drive:false},2,idle)
  assert.equal(site.gate,0)
  assert.equal(across().length,0)
  const cues=[]
  const record=name=>cues.push(name)
  tickGates({drive:true},doorTime.yardGate/2,record)
  assert.equal(site.gate,.5)
  assert.equal(across().length,0)
  tickGates({drive:true},doorTime.yardGate/2-.01,record)
  assert.equal(across().length,0)
  assert.deepEqual(cues,['yardGate'])
  tickGates({drive:true},.01,record)
  assert.deepEqual(cues,['yardGate','gateReady'])
  assert.equal(site.gate,1)
  assert.equal(route(exterior,interior,[],walkable).length,0)
  assert.ok(!walkable(mid.x,mid.z))
  assert.ok(driveable(mid.x,mid.z))
  assert.equal(across().length,1)
  follows(exterior,[interior],driveable,site.type+' gate entry')
  follows(interior,[exterior],driveable,site.type+' gate exit')
  for(const [x,z] of [[7,31],[-7,31],[33,-6],[-33,-6],[0,-43]]){
    assert.ok(!driveable(site.x+x,site.z+z))
    assert.ok(!walkable(site.x+x,site.z+z))
  }
  p.z+=42
  tickGates({drive:true},doorTime.yardGate/2,idle)
  assert.equal(site.gate,.5)
  tickGates({drive:true},doorTime.yardGate/2,idle)
  assert.equal(site.gate,0)
}
console.log('Both remote gates verified for closed, moving, open and vehicle-only passage.')

function sample(site,driving,zone){
  for(let i=0;i<10000;i++){
    const x=site?site.x+between(-31,31):between(-radius,radius)+(zone?eastX:0)
    const z=site?site.z+between(-41,29):between(-radius,radius)
    if(zoneAt(x,z)!==zone||yard(x,z)!==site||atGate(x,z))continue
    if(driving?driveable(x,z):walkable(x,z))return {x,z,yaw:between(-Math.PI,Math.PI)}
  }
  throw Error('No valid starting point')
}
let walks=0,drives=0,platformWalks=0,platformDrives=0
function testPath(stage,drive,destination){
  const target=destination??stations[stage]
  const zone=zoneAt(p.x,p.z),g={stage,drive,train:{zone,aboard:false}}
  const site=yard(p.x,p.z)
  const goal=travelGoal(g,destination),path=getRoute(g,destination)
  const context={stage,drive,zone,target:target.type||target.name,p:{...p},r:{...r},site:site?.type}
  if(!check(path?.points?.length,'No route',context))return
  const {points,yaw,gate}=path
  if(drive)drives++;else walks++
  const staysClear=(x,z)=>zoneAt(x,z)===zone&&yard(x,z)===site&&(drive?driveable(x,z)&&!atGate(x,z):free(x,z))
  follows(p,points,staysClear,'Outdoor path intersects obstacle '+JSON.stringify(context))
  const stop=points.at(-1)
  const change=zoneAt(target.x,target.z)!==zone
  const crossing=site!==target&&(site||!change&&target.remote)
  if(crossing&&drive){
    const depot=site||target
    assert.equal(goal.gate,depot)
    assert.equal(gate,depot)
    assert.ok(range(stop,gatePoint(depot,!!site))<.001)
    assert.equal(yaw,site?Math.PI:0)
  }else if(crossing){
    assert.equal(goal.car,true)
    assert.ok(range(stop,r)<3.5&&!nearRover(stop.x,stop.z))
    assert.ok(Math.abs(Math.sin(yaw)-(r.x-stop.x)/range(stop,r))<1e-6)
  }else if(change||target.rail){
    assert.deepEqual(goal,platform(zone))
    assert.equal(gate,undefined)
    assert.equal(yaw,0)
    assert.ok(Math.abs(stop.x-stops[zone])<=1.401)
    if(drive){
      platformDrives++
      assert.equal(stop.z,trackZ+17)
      assert.ok(!platformNear(stop,zone),'Vehicle must park outside the boarding area')
    }else{
      platformWalks++
      assert.ok(platformNear(stop,zone),'Walking guidance must reach the platform')
    }
  }else{
    assert.equal(goal.station,target)
    if(target.type==='ice'&&!drive){
      assert.ok(goal.passage)
      assert.ok(Math.abs(stop.x-target.x-breach.x)<.001)
      assert.ok(Math.abs(stop.z-target.z-breach.outside)<.001)
      return stop
    }
    assert.ok(Math.abs(stop.x-target.x)<2.3)
    assert.ok(Math.abs(stop.z-target.z-(drive?13:5.7))<.01)
  }
  return stop
}

// Follow the actual mission order from the spawn point. The change from
// ice to clock requires exiting one enclosure and then entering the other.
Object.assign(p,{x:0,z:8.6,yaw:0})
const crossings=[],transfers=[],garages=[]
for(const [stage,station] of stations.entries()){
  if(travelGoal({stage,drive:false}).car){
    const board=testPath(stage,false)
    assert.ok(range(board,r)<3.95)
    Object.assign(p,r)
    for(let k=0;k<3;k++){
      const goal=travelGoal({stage,drive:true})
      const stop=testPath(stage,true)
      Object.assign(p,stop)
      Object.assign(r,stop)
      if(!goal.gate)break
      const destination=gatePoint(goal.gate,!goal.leaving)
      tickGates({drive:true},doorTime.yardGate,idle)
      assert.equal(goal.gate.gate,1)
      follows(p,[destination],driveable,'Blocked manual crossing')
      Object.assign(p,destination)
      Object.assign(r,destination)
      crossings.push(goal.gate.type+(goal.leaving?' out':' in'))
    }
    r.yaw=0
    assert.equal(yard(r.x,r.z),station.remote?station:undefined)
    p.x+=2.35
    assert.ok(free(p.x,p.z))
    tickGates({drive:false},doorTime.yardGate,idle)
  }
  // The train test covers departure and travel. Here we verify both
  // approaches to the platform and the first route after disembarking.
  if(travelGoal({stage,drive:false}).rail){
    const zone=zoneAt(p.x,p.z),next=1-zone
    assert.equal(zoneAt(station.x,station.z),next)
    const start={...p}
    assert.equal(zoneAt(r.x,r.z),zone)
    Object.assign(p,r)
    const parking=testPath(stage,true)
    assert.ok(parking&&driveable(parking.x,parking.z))
    Object.assign(p,start)
    const entry=testPath(stage,false)
    assert.ok(entry&&platformNear(entry,zone))
    garages[zone]={...r}
    transfers.push([stage,zone,next])
    Object.assign(r,garages[next]||railParking(next))
    const {x,z}=platform(next)
    Object.assign(p,{x,z,yaw:Math.PI})
    assert.ok(free(x,z)&&driveable(r.x,r.z))
    assert.equal(travelGoal({stage,drive:false}).station,station)
  }
  const stop=testPath(stage,false)
  Object.assign(p,stop)
  if(station.type==='ice'){
    const world=([x,z])=>({x:station.x+x,z:station.z+z})
    const clear=(x,z)=>z-station.z>=breach.lip?free(x,z):
      insideDeck(x-station.x,z-station.z,false,station)
    const waypoints=breachPath.map(world)
    assert.deepEqual(waypoints[0],stop)
    assert.ok(range(waypoints.at(-1),world(deckFor(station).out.at))<1e-6)
    assert.ok(!insideDeck(breach.x,-2,false,station),'the old route must hit debris')
    assert.ok(!inBreach(p.x,station.z-2,true),'camera crosses the collapsed rack')
    assert.ok(!inBreach(p.x,station.z-2))
    for(const enter of [true,false]){
      const path=enter?waypoints:[...waypoints].reverse()
      const target=path.at(-1)
      const checkCrossing=start=>{
        const guided=breachRoute(start,enter)
        assert.equal(guided.entering,enter)
        assert.equal(guided.exiting,!enter)
        assert.ok(guided.points.length&&range(guided.points.at(-1),target)<1e-6)
        assert.ok(follows(start,guided.points,clear,'assisted breach crossing',.01))
      }
      assert.ok(follows(path[0],path.slice(1),clear,'manual bend in gallery',.01))
      checkCrossing(path[0])
      // Resuming an old save inside the obstruction must retain its side.
      for(const depth of [-1.3,-2.7]){
        const pos=world([breach.x,depth])
        restoreBreach(pos)
        assert.ok(inBreach(pos.x,pos.z))
        assert.equal(pos.z>station.z-2,depth> -2)
        checkCrossing(pos)
      }
      for(const [l,r,a,b] of breachRooms){
        for(const x of [l,(l+r)/2,r])for(const z of [a,(a+b)/2,b]){
          const pos=world([x,z])
          assert.ok(inBreach(pos.x,pos.z))
          const resumed={...pos}
          restoreBreach(resumed)
          assert.deepEqual(resumed,pos)
          checkCrossing(pos)
        }
      }
    }
    // Test the visible wreckage as well as the collision data. The old
    // corridor is physically blocked at the boots, visor and PLSS heights.
    const mesh=makeStation('ice')
    mesh.userData.setDoors(.5,.5)
    assert.equal(lamp(mesh,'Airlock outer signal'),warningColor(.5,doorTime.airlock))
    assert.equal(lamp(mesh,'Airlock inner signal'),warningColor(.5,doorTime.airlock))
    mesh.updateMatrixWorld(true)
    function occluded([x,z],[u,v],height,offset){
      const dir=new Vector3(u-x,0,v-z)
      const length=dir.length()
      dir.normalize()
      const start=new Vector3(x-dir.z*offset,height,z+dir.x*offset)
      return new Raycaster(start,dir,0,length).intersectObject(mesh,true).length>0
    }
    for(const y of [.18,1.65,2.23])for(const offset of [-.27,0,.27]){
      assert.ok(occluded(breachPath[0],breachPath.at(-1),y,offset),'missing collapse')
      for(let k=1;k<breachPath.length;k++)
        assert.ok(!occluded(breachPath[k-1],breachPath[k],y,offset),'model blocks the marked passage')
    }
    assert.ok(!free(station.x,station.z+4))
    assert.ok(!insideDeck(0,0,false,station))
  }else assert.ok(Math.abs(p.x-station.x)<2.93&&p.z-station.z>=4.1&&p.z-station.z<7.1)
}
assert.deepEqual(crossings,['ice in','ice out','clock in','clock out'])
assert.deepEqual(transfers,[[railStart,0,1],[returnStage,1,0]])

// Put a parked rover directly on each straight walking line. The planner
// must add a turn rather than simply aiming through the chassis.
for(const [stage,station] of stations.entries()){
  Object.assign(p,{x:station.x,z:station.z+23})
  Object.assign(r,{x:station.x+(station.type==='ice'?2.7:0),z:station.z+14,yaw:.72})
  assert.ok(driveable(r.x,r.z))
  assert.ok(getRoute({stage,drive:false})?.points.length>=2)
  testPath(stage,false)
}

// Sample all stage / current yard / travel mode combinations. Summoning a
// rover from the other side of a wall must find a safe space in this yard.
for(const [zone,site] of [[0,undefined],[1,undefined],...depots.map(d=>[0,d])]){
  for(let stage=0;stage<stations.length;stage++){
    for(let n=0;n<10;n++){
      Object.assign(p,sample(site,false,zone))
      if(n===0){
        assert.ok(callRover({drive:false},idle,idle),'Rover summon failed in '+site?.type)
        assert.equal(yard(r.x,r.z),site)
        assert.equal(zoneAt(r.x,r.z),zone)
        assert.ok(driveable(r.x,r.z)&&!atGate(r.x,r.z))
      }else{
        do{Object.assign(r,sample(site,true,zone))}while(range(p,r)<4)
      }
      assert.ok(free(p.x,p.z))
      testPath(stage,false)
      if(n<3)testPath(stage,false,platform(zone))
      Object.assign(p,r)
      testPath(stage,true)
      if(n<3)testPath(stage,true,platform(zone))
    }
  }
}
assert.equal(getRoute({stage:stations.length,drive:false}),undefined)
console.log(walks+' walking routes and '+drives+' driving routes sampled across all mission stages.')
assert.ok(platformWalks>0&&platformDrives>0)
console.log(platformWalks+' walking approaches and '+platformDrives+' parking approaches across both platforms.')
if(failures.length){
  for(const line of failures.slice(0,10))console.error(line)
  assert.fail(failures.length+' route checks failed')
}
