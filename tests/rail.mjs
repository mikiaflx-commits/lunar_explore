import assert from 'node:assert/strict'
import {zoneAt,stops,trackZ,railLength,eastX,gateXs} from '../zones.js'
import {walkable,driveable,stations} from '../sites.js'
import {saveBank} from '../saves.js'
import {stepSuit} from '../systems.js'
import {railState,railStart,returnStage,depart,canDepart,disembark,trainX,trainSpeed,door,advanceTrain,transitTime,inCar,platform,gateOpening,advanceDock} from '../rail.js'

const storage=new Map()
globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}
const crew={slot:0,stage:railStart,train:railState(),oxygen:10,health:82,active:true,speed:0}
const player={...platform(0),yaw:0,pitch:0,body:0},rover={x:125,z:116,yaw:1}
const bank=saveBank(),q=crew.train
assert.equal(stations[returnStage].type,'control')
assert.equal(stations[railStart].type,'seismic')
assert.equal(depart(crew,player,rover),false)
q.fixed=true
q.unlock=0
advanceDock(q,1.25)
assert.equal(door(q),.5)
assert.ok(!canDepart(crew))
advanceDock(q,1.25)
assert.ok(canDepart(crew))
crew.drive=true
assert.equal(depart(crew,player,rover),false)
crew.drive=false
assert.equal(depart(crew,player,rover),true)
assert.equal(depart(crew,player,rover),false)
assert.equal(door(q),1)
const local=5.7
player.x+=local
for(let i=1;i<=transitTime*10;i++){
  assert.equal(disembark(q,player),false)
  assert.equal(advanceTrain(q,.1,player,rover),i===transitTime*10)
  stepSuit(crew,.1)
  assert.ok(inCar(q,player.x,player.z))
  assert.ok(Math.abs(player.x-trainX(q)-local)<1e-8)
  assert.ok(!inCar(q,trainX(q)+8.3,player.z))
  assert.ok(!inCar(q,trainX(q),trackZ-1.4))
  if(trainSpeed(q)>0)assert.equal(door(q),0)
  if(i===190||i===400||i===580){
    if(i===400)assert.equal(zoneAt(player.x,player.z),-1)
    else assert.equal(trainSpeed(q),0)
    bank.save(crew,player,rover)
    const copy={slot:0},p={},r={}
    saveBank().load(copy,p,r)
    assert.equal(copy.train.seconds,q.seconds)
    assert.deepEqual([p.x,p.z],[player.x,player.z])
    assert.equal(copy.train.moving,true)
    assert.equal(copy.train.aboard,true)
    assert.equal(copy.drive,false)
    assert.equal(gateOpening(copy.train,0),gateOpening(q,0))
    assert.equal(gateOpening(copy.train,1),gateOpening(q,1))
    assert.equal(advanceTrain(copy.train,transitTime,p,r),true)
    assert.equal(zoneAt(p.x,p.z),1)
  }
}
assert.equal(crew.oxygen,100)
assert.equal(crew.health,82)
assert.equal(door(q),1)
assert.equal(disembark(q,player),false)
player.x=trainX(q)
assert.equal(disembark(q,player),true)
assert.ok(walkable(player.x,player.z)&&driveable(rover.x,rover.z))
for(let i=railStart;i<returnStage;i++){
  crew.stage=i
  assert.equal(canDepart(crew),false)
}
crew.stage=returnStage
const eastCar={...rover}
assert.ok(depart(crew,player,rover))
assert.ok(advanceTrain(q,transitTime,player,rover))
assert.deepEqual(rover,{x:125,z:116,yaw:1})
assert.ok(disembark(q,player))
assert.equal(player.x,stops[0])
crew.stage=stations.length
assert.ok(depart(crew,player,rover))
assert.ok(advanceTrain(q,transitTime,player,rover))
assert.deepEqual(rover,eastCar)

assert.equal(railLength,1120)
assert.equal(eastX,1400)
for(const zone of [0,1]){
  const trip={...railState(),moving:true,fixed:true,zone}
  const opened=[0,0],closed=[0,0],pass=[false,false]
  const direction=zone?-1:1
  const prev=[0,0]
  let x=stops[zone],v=0
  for(let tick=1;tick<=transitTime*50;tick++){
    trip.seconds=tick/50
    const pos=trainX(trip),speed=trainSpeed(trip)
    assert.ok((pos-x)*direction>=-1e-8)
    assert.ok(Math.abs((pos-x)*50*direction-(v+speed)/2)<.001)
    assert.ok(Math.abs(speed-v)*50<6.1,'bounded braking')
    if(speed>0)assert.equal(door(trip),0)
    for(const [i,gx] of gateXs.entries()){
      const d=direction*(gx-pos),f=gateOpening(trip,i)
      if(d<=18&&d>=-18){assert.equal(f,1);pass[i]=true}
      if(f>prev[i]){
        opened[i]++
        assert.equal(speed,0)
        assert.equal(x,pos)
        assert.ok(Math.abs(d-24)<1e-8)
      }else if(f<prev[i]){
        closed[i]++
        assert.ok(d<=-21)
      }
      prev[i]=f
    }
    x=pos;v=speed
  }
  assert.ok(opened.every(n=>n>=250&&n<=251))
  assert.ok(closed.every(n=>n>=250&&n<=251))
  assert.deepEqual(pass,[true,true])
  assert.deepEqual(prev,[0,0])
  assert.equal(x,stops[1-zone])
}

// Preserve east-basin positions and cabin offsets from the shorter line.
const loadShort=(x,seconds)=>{
  const g={slot:2},pos={},car={}
  const train={fixed:true,zone:1,aboard:!!seconds,moving:!!seconds,seconds,garages:[null,{x:707,z:113,yaw:0}]}
  storage.set('lunar-echo.4.slot3',JSON.stringify({version:4,stage:6,train,
    position:{x,z:seconds?trackZ:14,pitch:0,body:0,yaw:0},car:{x:710,z:114,yaw:0}}))
  const b=saveBank()
  b.load(g,pos,car)
  assert.equal(car.x,1270)
  assert.equal(g.train.garages[1].x,1267)
  b.save(g,pos,car)
  const fresh={}
  saveBank().load({slot:2},fresh,{})
  assert.equal(fresh.x,pos.x)
  return pos.x-trainX(g.train)
}
assert.equal(loadShort(918,0),stations[5].x-stops[1])
assert.equal(loadShort(424,12),4)

// A completed 1.2 game can play the new chapter in an independent copy.
const old={version:3,stage:5,health:59,oxygen:84,elapsed:361,puzzles:{clock:{ok:true},control:{digits:'26187'}},
  found:['seed'],read:['01','03'],position:{x:140,z:100,pitch:0,yaw:0,body:0},car:{x:140,z:96,yaw:0}}
const previous='lunar-echo.3.slot2'
storage.set(previous,JSON.stringify(old))
const next={slot:1},p={},r={}
const fresh=saveBank()
fresh.load(next,p,r)
assert.equal(next.stage,railStart)
assert.equal(next.health,59)
assert.deepEqual(next.puzzles,{clock:{ok:true}})
assert.deepEqual(next.found,['seed'])
assert.ok(walkable(p.x,p.z)&&driveable(r.x,r.z))
fresh.save(next,p,r)
assert.deepEqual(JSON.parse(storage.get(previous)),old)
console.log('Rail access, full stops, two 5s interlocks in both directions, onboard saves, local rovers, return lock and save migrations passed.')
