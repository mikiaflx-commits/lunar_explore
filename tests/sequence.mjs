import assert from 'node:assert/strict'
import {advanceSequence,closeAt,contact,duration,restoreSequence,sequenceView,shotTime} from '../sequence.js'
import {advanceDock,canDepart,door,gateOpening,platform,railParking,railStart,railState,returnStage,wallTime} from '../rail.js'
import {makeRailLandscape} from '../railLandscape.js'
import {plants} from '../plants.js'
import {stations} from '../sites.js'
import {gateXs,stops,trackZ,zoneAt} from '../zones.js'
import {saveBank} from '../saves.js'

const storage=new Map()
globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}
const landscape=makeRailLandscape().userData
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' differs from '+b)
function start(kind,zone){
  const rail=kind==='rail'
  const train={...railState(),zone,fixed:rail||!!zone}
  if(rail)Object.assign(train,{seal:1,unlock:0})
  return {slot:zone,train,stage:rail?(zone?returnStage:railStart):(zone?railStart:0),
    power:[true,!!zone],restarted:[rail||!!zone,rail&&!!zone],sequence:{kind,zone,elapsed:0}}
}
function viewAt(g,seconds){
  const c=g.sequence
  assert.ok(seconds>=c.elapsed)
  const done=advanceSequence(c,g.train,seconds-c.elapsed)
  assert.equal(done,seconds>=duration(c))
  near(c.elapsed,Math.min(seconds,duration(c)))
  for(const aspect of [16/9,9/16]){
    const v=sequenceView(c,aspect)
    assert.ok([...v.eye,...v.aim,v.fov].every(Number.isFinite))
    assert.ok(v.fov>0&&v.fov<180)
    assert.equal(v.zone,c.zone)
  }
  return sequenceView(c,16/9)
}
function reload(g){
  const {zone,kind}=g.sequence
  const {x,z}=kind==='grid'?plants[zone]:platform(zone)
  assert.ok(saveBank().save(g,{x,z,yaw:0,pitch:0,body:0},railParking(zone)))
  const loaded={slot:g.slot}
  saveBank().load(loaded,{},{})
  assert.deepEqual(loaded.power,g.power)
  assert.deepEqual(loaded.restarted,g.restarted)
  assert.deepEqual(loaded.sequence,g.sequence)
  assert.deepEqual(sequenceView(loaded.sequence,16/9),sequenceView(g.sequence,16/9))
  assert.equal(loaded.train.seal,g.train.seal)
  assert.equal(loaded.train.unlock,g.train.unlock)
  return loaded
}

for(const zone of [0,1]){
  for(const kind of ['grid','rail']){
    const g=start(kind,zone),c=g.sequence
    for(const elapsed of [0,duration(c)-.001]){
      const valid={...c,elapsed}
      assert.deepEqual(restoreSequence(valid,g),valid)
    }
    for(const elapsed of [-.001,NaN,Infinity,null,duration(c),duration(c)+1])
      assert.equal(restoreSequence({...c,elapsed},g),null)
    for(const bad of [null,{...c,zone:1-zone},{...c,kind:'other'}])
      assert.equal(restoreSequence(bad,g),null)
    assert.equal(restoreSequence(c,{...g,train:{...g.train,aboard:true}}),null)
    assert.equal(restoreSequence(c,{...g,power:[false,false]}),null)
    assert.equal(restoreSequence(c,start(kind==='rail'?'grid':'rail',zone)),null)
  }

  // Generator first, every local building exactly once, platform last.
  const grid=start('grid',zone)
  const list=stations.filter(s=>zoneAt(s.x,s.z)===zone)
  const count=list.length+2
  near(duration(grid.sequence),count*shotTime)
  const illuminated=[]
  for(let i=0;i<count;i++){
    const at=i*shotTime+contact
    const before=viewAt(grid,at-.01),after=viewAt(grid,at+.12)
    assert.equal(before.lit,i)
    assert.equal(after.lit,i+1)
    assert.equal(before.site,after.site)
    assert.equal(after.index,i)
    assert.equal(after.shot,'grid')
    assert.equal(zoneAt(after.site.x,after.site.z),zone)
    assert.ok(after.pulse>.99)
    illuminated.push(after.site)
    assert.deepEqual(after.list.slice(0,after.lit),illuminated)
    if(i===1)reload(grid)
  }
  assert.equal(illuminated[0],plants[zone])
  assert.deepEqual(new Set(illuminated.slice(1,-1)),new Set(list))
  assert.equal(illuminated.at(-1).type,'platform')
  assert.equal(illuminated.at(-1).x,stops[zone])
  assert.equal(viewAt(grid,100).lit,count)
  assert.deepEqual(grid.train,start('grid',zone).train)

  // The wave must finish before either leaf moves. The far gate stays
  // dark and open on the outbound journey and locked on the return.
  let rail=start('rail',zone),progress=0
  const shots=new Set()
  for(let i=0;i<80;i++){
    const v=viewAt(rail,closeAt*i/80)
    shots.add(v.shot)
    assert.equal(v.wave.zone,zone)
    assert.ok(v.wave.progress>=progress&&v.wave.progress<=1)
    progress=v.wave.progress
    assert.equal(gateOpening(rail.train,zone,rail.restarted),1)
    assert.equal(door(rail.train),0)
    assert.ok(!canDepart(rail))
    if(i===30)rail=reload(rail)
  }
  assert.deepEqual([...shots],['wall','basin'])
  assert.equal(progress,1)
  // Cross the cut in a single long frame. Only time past closeAt counts.
  for(const fraction of [.04,.25,.5,.75,1]){
    const v=viewAt(rail,closeAt+fraction*wallTime)
    assert.equal(v.shot,'gate')
    assert.equal(v.aim[0],gateXs[zone])
    assert.equal(v.aim[2],trackZ)
    landscape.update(rail.train,rail.sequence.elapsed,rail.power,rail.restarted)
    near(landscape.gates[zone].open,1-fraction*fraction*(3-2*fraction))
    assert.equal(landscape.gates[1-zone].open,zone?0:1)
    assert.equal(canDepart(rail),fraction===1)
    if(fraction===.5){
      rail=reload(rail)
      const skipped=structuredClone(rail)
      advanceDock(skipped.train,wallTime)
      assert.equal(gateOpening(skipped.train,zone,skipped.restarted),0)
      assert.ok(canDepart(skipped))
    }
  }
  viewAt(rail,100)
  assert.equal(door(rail.train),1)
  assert.ok(canDepart(rail))
}
console.log('Both power sequences, camera cuts, save recovery, wall sweeps and independent rail interlocks passed.')
