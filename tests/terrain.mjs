import assert from 'node:assert/strict'
import {Color,Vector3,Matrix4,Raycaster} from 'three'
import {heightAt,makeTerrain} from '../terrain.js'
import {makeRailLandscape} from '../railLandscape.js'
import {makeTrain,makePlatform} from '../trainModel.js'
import {doorTime,warningColor} from '../doorMotion.js'
import {radius,eastX,trackZ,stops,zoneAt,zoneClear,railLength,gateXs} from '../zones.js'
import {trainX,trainSpeed,transitTime,wallTime,gateProgress,advanceDock,advanceTrain,restoreTrain,railState,canDepart} from '../rail.js'
import {stations,walkable,driveable} from '../sites.js'

const approx=(a,b,eps=.0001)=>assert.ok(Math.abs(a-b)<eps,`${a} differs from ${b}`)
for(const [i,x] of [0,eastX].entries()){
  assert.equal(zoneAt(x,0),i)
  assert.equal(zoneAt(x,radius),i)
  assert.equal(zoneAt(x,radius+.01),-1)
  assert.equal(zoneClear(x,radius-2,2),true)
  assert.equal(zoneClear(x,radius-2,2.1),false)
  assert.equal(zoneClear(x,0,radius+1),false)
  assert.equal(zoneAt(stops[i],trackZ),i)
}
assert.equal(zoneAt(eastX/2,trackZ),-1)
assert.equal(zoneClear(eastX/2,trackZ),false)
assert.equal(railLength,1120)
assert.equal(stops[1]-stops[0],railLength)

const vec=(...xyz)=>new Vector3(...xyz)
const down=vec(0,-1,0)
const matrix=new Matrix4()
for(const lite of [true,false]){
  const ground=makeTerrain({lite})
  const {sample,update}=ground.userData
  ground.updateMatrixWorld(true)
  const chunks=ground.children.filter(m=>!m.isInstancedMesh)
  for(const m of chunks){
    assert.ok(m.geometry.attributes.position.array.every(Number.isFinite))
    m.geometry.computeBoundingBox()
  }
  // Probe the rail alignment, including the entire platform beneath each stop.
  for(let x=stops[0]-18;x<=stops[1]+18;x+=.5){
    const pass=x>=gateXs[0]&&x<=gateXs[1]
    const south=pass?14:stops.some(s=>Math.abs(s-x)<=18)?10:4
    for(let z=trackZ-(pass?14:4);z<=trackZ+south;z+=.25){
      approx(sample(x,z),0,.000001)
      assert.equal(heightAt(x,z),sample(x,z))
    }
    assert.equal(walkable(x,trackZ),false)
    assert.equal(driveable(x,trackZ),false)
  }
  for(const {x,z,w,d} of stations){
    for(let u=-w;u<=w;u+=1.5)for(let v=-d;v<5;v+=1.5)approx(sample(x+u,z+v),0)
  }
  for(const m of ground.children.filter(m=>m.isInstancedMesh)){
    for(let i=0;i<m.count;i++){
      m.getMatrixAt(i,matrix)
      const {x,z}=new Vector3().setFromMatrixPosition(matrix)
      if(x>=stops[0]-18&&x<=stops[1]+18)assert.ok(Math.abs(z-trackZ)>10)
    }
  }
  for(let z=-370;z<=370;z+=2.3){
    approx(sample(eastX/2-.0001,z),sample(eastX/2+.0001,z),.001)
  }
  // Verify the suspension sampler against the actual drawn triangles on
  // both sides of the terrain seam, above craters and at each grid level.
  const mid=eastX/2
  const samples=[[0,.15],[26.25,-3.12],[52.5,41.2],[210,-65],[356,99],
    [mid-.016,76],[mid,93],[mid+.02,140],[mid-93,211],[mid+102,12],
    [eastX-322,-51],[eastX-164,64],[eastX+12,73],[eastX+134,164],[eastX+390,-289]]
  for(const [x,z] of samples){
    const ray=new Raycaster(vec(x,500,z),down)
    const hits=ray.intersectObjects(chunks.filter(m=>ray.ray.intersectsBox(m.geometry.boundingBox)),false)
    assert.ok(hits.length,'no rendered surface at '+x+','+z)
    approx(hits[0].point.y,sample(x,z),.0002)
  }
  assert.ok(Math.abs(sample(eastX+109,106)-sample(109,106))>1)
  // The line crosses the mountain rim, with opposing impact bowls on the
  // two flanks. The cut must stay open while the scenery changes outside.
  assert.ok(sample(mid-103,trackZ+121)<-5&&sample(mid+106,trackZ-88)<-4)
  for(const side of [-1,1])assert.ok(sample(mid,trackZ+side*67)>8)
  for(const x of stops){
    update(x,trackZ)
    assert.ok(ground.children.some(m=>m.isInstancedMesh&&m.visible))
    assert.ok(ground.children.some(m=>m.isInstancedMesh&&!m.visible))
  }
}

const landscape=makeRailLandscape()
const {gates,update}=landscape.userData
function signal(root,name){
  let lamp
  root.traverse(mesh=>{if(mesh.material?.name===name)lamp=mesh.material})
  assert.ok(lamp,name)
  return lamp.color
}
const car=makeTrain(),docks=[makePlatform(0),makePlatform(1)]
for(const model of [car,...docks]){
  const color=signal(model,'Docking signal')
  for(const seconds of [.37,.74,.74,1.11,1.48]){
    const door=seconds/doorTime.platform
    model.userData.update({door,repaired:true,arrived:true})
    assert.equal(color.getHex(),warningColor(door,doorTime.platform))
  }
  model.userData.update({door:1,repaired:true,arrived:true})
  assert.equal(color.getHex(),0x60ffd3)
}
const signals=gates.map(state=>signal(landscape.children.find(child=>child.userData===state),'Route signal'))
const rings=['Tranquility','Echo'].map(name=>signal(landscape.getObjectByName(name+' containment ring'),'Beacons'))
const lamp=model=>signal(model,'Rail lighting').getHex()
const screen=model=>signal(model,'Rail displays').getHex()
// Sample the actual colors sent to the GPU. A bright leading edge travels
// along both branches, leaving the normal blue behind it.
const rings3d=['Tranquility','Echo'].map(name=>landscape.getObjectByName(name+' containment ring'))
function wallColors(zone){
  const colors=[],color=new Color()
  for(const mesh of rings3d[zone].children){
    if(mesh.material?.name!=='Beacons')continue
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix)
      if(Math.abs(matrix.elements[13]-9.94)>.01)continue
      mesh.getColorAt(i,color)
      colors.push(color.multiply(mesh.material.color).getHex())
    }
  }
  assert.equal(colors.length,176)
  return colors
}
for(const zone of [0,1]){
  const other=1-zone,online=[false,false]
  online[zone]=true
  const q={zone,fixed:true,seal:.5}
  const spill=rings3d[zone].getObjectByName('Wall light spill')
  const blue=0x4bc9ff,red=0xff3624
  for(const progress of [0,.25,.5,.75,1]){
    update(q,0,[true,true],online,{zone,progress})
    const colors=wallColors(zone)
    assert.deepEqual(colors,colors.slice().reverse())
    const completed=88*progress
    for(let i=0;i<88;i++){
      if(i>=completed)assert.equal(colors[i],red)
      else if(i<completed-4||progress===1)assert.equal(colors[i],blue)
      else assert.ok(colors[i]!==blue&&colors[i]!==red)
    }
    assert.ok(spill.visible)
    assert.ok(wallColors(other).every(c=>c===red))
    approx(gates[zone].open,.5)
    assert.equal(signals[zone].getHex(),warningColor(.5,wallTime))
  }
  update(q,0,[true,true],online,{zone,progress:.31})
  update(q,0,[true,true],online)
  assert.ok(wallColors(zone).every(c=>c===blue))
  assert.ok(spill.instanceColor.array.every(c=>c===1))
  update(q,0,[false,false],online,{zone,progress:.67})
  assert.ok(!spill.visible&&wallColors(zone).every(c=>c===0))
}
// An incoming train must not light, reset or close the far side. Repeat
// with the halves exchanged to detect shared materials or a wrong zone.
for(const zone of [0,1]){
  const other=1-zone,power=[false,false],restarted=[false,false]
  let q={...railState(),zone}
  update(q,0,power,restarted)
  assert.deepEqual(gates.map(g=>g.open),[1,1])
  for(const light of [...signals,...rings])assert.ok(Math.max(light.r,light.g,light.b)<.01)
  for(const model of [car,...docks]){
    model.userData.update({powered:false,restarted:false,repaired:true})
    assert.equal(screen(model),0)
    assert.equal(lamp(model),0x101821)
  }
  power[zone]=true
  update(q,0,power,restarted)
  const bright=signals[zone].r
  assert.ok(bright>.95&&signals[zone].b<.05)
  assert.equal(rings[zone].getHex(),signals[zone].getHex())
  update(q,.5,power,restarted)
  assert.ok(signals[zone].r<bright*.2)
  assert.ok(signals[other].r<.01&&rings[other].r<.01)
  for(const model of [car,docks[zone]]){
    model.userData.update({powered:true,restarted:false,repaired:true})
    assert.equal(lamp(model),0xff4827)
    assert.equal(signal(model,'Docking signal').getHex(),0xff4827)
    assert.ok(screen(model)>0)
  }
  restarted[zone]=true
  Object.assign(q,{fixed:true,unlock:0,seal:1})
  assert.equal(advanceDock(q,wallTime/2),false)
  update(q,1,power,restarted)
  approx(gates[zone].open,.5)
  assert.equal(gates[other].open,1)
  assert.equal(signals[zone].getHex(),warningColor(.5,wallTime))
  assert.ok(rings[zone].b>.95&&rings[zone].r<.2)
  q=restoreTrain(q,7,{x:stops[zone],z:trackZ+12})
  assert.equal(q.seal,.5)
  const g={stage:7,train:q,power,restarted}
  assert.equal(canDepart(g),false)
  assert.equal(advanceDock(q,wallTime/2),true)
  assert.equal(canDepart(g),true)
  update(q,2,power,restarted)
  assert.equal(gates[zone].open,0)
  docks[zone].userData.update({powered:true,restarted:true,door:1})
  assert.equal(lamp(docks[other]),0x101821)
  assert.equal(screen(docks[other]),0)
  const cues=[],p={x:stops[zone],z:trackZ}
  q.moving=q.aboard=true
  for(let i=0;i<transitTime*4;i++){
    advanceTrain(q,.25,p,{},cue=>cues.push(cue),restarted)
    update(q,i*.25,power,restarted)
    assert.equal(gates[other].open,1)
    assert.ok(signals[other].r<.01)
  }
  assert.deepEqual(cues,['railGate','gateReady','platform'])
  assert.equal(q.zone,other)
  q.aboard=false
  assert.equal(canDepart(g),false)
}
const move=q=>{update(q);landscape.updateMatrixWorld(true)}
const track=landscape.getObjectByName('Continuous rail')
move({zone:0,moving:false})
// Keep clear of the camera probe, even at the oblique jambs where a
// rectangular frame meets the two circular walking limits.
for(const g of landscape.children.filter(g=>/seal|ring/.test(g.name))){
  const p=new Vector3()
  g.traverse(m=>{
    if(!m.isInstancedMesh)return
    const corners=m.geometry.attributes.position
    for(let i=0;i<m.count;i++){
      m.getMatrixAt(i,matrix)
      for(let j=0;j<corners.count;j++){
        p.fromBufferAttribute(corners,j).applyMatrix4(matrix).applyMatrix4(m.matrixWorld)
        if(p.y<4 && p.y>-.9)assert.ok(!zoneClear(p.x,p.z,1.35),'wall crosses camera boundary')
      }
    }
  })
}
for(const x of [stops[0]-10,...stops,...gateXs,eastX/2,stops[1]+10,
  ...Array.from({length:12},(_,i)=>stops[0]+railLength*(i+.39)/12)]){
  for(const side of [-1,1]){
    const z=trackZ+side*1.05
    const hits=new Raycaster(vec(x,.91,z),down).intersectObject(track,true)
    assert.ok(hits.length)
    approx(hits[0].point.y,.50)
  }
}
// Both walls are closed around their full circumference, including the rail
// portals when no vehicle is present. Only the opening moves during transit.
for(const cx of [0,eastX]){
  for(let i=0;i<72;i++){
    const a=i*Math.PI/36
    const d=vec(Math.cos(a),0,Math.sin(a))
    const origin=vec(cx,3.5,0).addScaledVector(d,radius-12)
    const hits=new Raycaster(origin,d,0,24).intersectObject(landscape,true)
    assert.ok(hits.length,'missing wall at '+cx+', angle '+a)
    assert.ok(hits[0].distance>10.2,'wall projects into walking zone')
  }
}
assert.equal(gates.length,2)
const passages=[]
for(const zone of [0,1]){
  const q={zone,moving:true,seconds:0}
  const opened=[0,0],closed=[0,0],previous=[0,0],passed=[]
  for(;q.seconds<=transitTime;q.seconds+=1/40){
    const x=trainX(q)
    update(q)
    gates.forEach(({x:gate,open},i)=>{
      const d=Math.abs(x-gate)
      assert.equal(gate,gateXs[i])
      assert.equal(signals[i].getHex(),open===0?0xff5036:open===1?0x68ffbb:warningColor(gateProgress(q,i),wallTime))
      if(d<=18){
        assert.equal(open,1)
        if(!passed.includes(i))passed.push(i)
        if(i===zone&&d<1)passages[i]={...q}
      }
      if(open>previous[i]){
        assert.equal(trainSpeed(q),0)
        assert.ok(d>18)
        opened[i]++
      }
      if(open<previous[i]){
        assert.ok(passed.includes(i)&&d>18)
        closed[i]++
      }
      previous[i]=open
    })
  }
  assert.deepEqual(passed,[zone,1-zone])
  assert.deepEqual(previous,[0,0])
  for(const n of [...opened,...closed])approx(n/40,wallTime,.026)
}
for(const [i,gate] of gates.entries()){
  move({zone:i,moving:false})
  const approach=new Raycaster(vec(gate.x-10,3,trackZ),vec(1,0,0),0,20)
  assert.ok(approach.intersectObject(landscape,true).length)
  assert.ok(passages[i],'train must cross the portal center')
  move(passages[i])
  assert.equal(approach.intersectObject(landscape,true).length,0)
  const start=i?eastX/2:stops[0]-12
  const end=i?stops[1]+12:eastX/2
  for(const z of [-2.2,0,2.2])for(const y of [.53,1.3,3.25,5.55]){
    const clearance=new Raycaster(vec(start,y,trackZ+z),vec(1,0,0),0,end-start)
    const hits=clearance.intersectObject(landscape,true)
    assert.equal(hits.length,0,'obstructed route at '+JSON.stringify(hits[0]?.point))
  }
}
console.log('Terrain, rail gauge, independent power, emergency signals, saved interlocks and both train directions verified.')
