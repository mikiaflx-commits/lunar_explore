import assert from 'node:assert/strict'
import {Scene,Raycaster,Vector3,AdditiveBlending} from 'three'
import {stations,depots} from '../sites.js'
import {makeStation,makePerimeter} from '../station.js'
import {makeFacilities} from '../facilities.js'
import {makeLayout,plans} from '../floorplans.js'
import {makeShield} from '../bulkheads.js'
import {cabinLighting} from '../lighting.js'
import {powerGrid} from '../grid.js'
import {doorTime,warningColor} from '../doorMotion.js'

const scene=new Scene(),illuminate=cabinLighting(scene)
function lamp(group,name){
  const mesh=group.children.find(child=>child.material?.name===name)
  assert.ok(mesh,name)
  return mesh.material.color.getHex()
}
function blackout(group){
  group.traverse(obj=>{
    const m=obj.material
    // The one normal-blended transparent surface is a contact shadow.
    if(m?.isMeshBasicMaterial&&m.visible&&(!m.transparent||m.blending===AdditiveBlending))
      assert.equal(m.color.getHex(),0,group.name+' left '+(m.name||obj.parent.name)+' lit')
  })
}
const grid=powerGrid([stations[0],stations[1],stations.at(-1)],()=>0)
grid.userData.power(false,false)
blackout(grid)
grid.userData.power(false,true)
assert.equal(lamp(grid,'Cable guide lights'),0xff432d)
grid.userData.power(true,true)
assert.equal(lamp(grid,'Cable guide lights'),0x82fbff)

const spills=new Set()
for(const site of stations){
  const type=site.type,station=makeStation(type),room=makeLayout(type)
  const washes=station.children.filter(child=>child.material?.name.endsWith('light spill'))
  assert.equal(washes.length,2)
  for(const {material} of washes){
    assert.ok(!spills.has(material),'Independent station light circuits')
    spills.add(material)
    assert.equal(material.depthWrite,false)
  }
  const machinery=makeFacilities(type,plans[type]?.devices),shield=makeShield(type,room.userData.atlas)
  station.add(room,machinery,shield)
  function setPower(live){
    station.userData.setPowered(false,live,false)
    room.userData.setLightColor('#ff432d')
    room.userData.setPower(live)
    machinery.userData.setPowered(false,live)
    shield.userData.setPower(live)
    shield.userData.update(false,0,false,false,true)
    illuminate({...site,powered:live},2,plans[type]?.lamps)
    assert.equal(scene.children.some(light=>light.visible),live)
    station.userData.setDoors(1,1)
    station.userData.setPressure(0)
    station.updateMatrixWorld(true)
  }
  setPower(false)
  blackout(station)
  assert.ok(washes.every(m=>!m.material.visible))
  // Test real geometry on both sides of the suit at knee and head height.
  // In particular the old Ice Well hydraulic braces must no longer block it.
  for(const x of [-.63,0,.63])for(const y of [.5,1.7]){
    const ray=new Raycaster(new Vector3(x,y,5),new Vector3(0,0,-1),0,6.5)
    assert.ok(!ray.intersectObject(station,true).length,type+' primary airlock obstructed')
  }
  assert.equal(shield.userData.progress,0)
  assert.equal(shield.userData.lift,0)
  setPower(true)
  for(const name of ['Airlock outer signal','Airlock inner signal','Lock pressure gauge','Station circuit','Exterior light spill','Airlock light spill'])
    assert.equal(lamp(station,name),0xff432d)
  assert.ok(washes.every(m=>m.material.visible))
  if(type==='ice'){
    station.userData.setLampColor('#f8fbff')
    assert.equal(lamp(station,'Exterior light spill'),0xf8fbff)
    assert.equal(lamp(station,'Airlock light spill'),0xff432d)
    station.userData.setPowered(true,true,false)
    station.userData.setLampColor('#55caff')
    assert.equal(lamp(station,'Exterior light spill'),0x55caff)
    assert.equal(lamp(station,'Airlock light spill'),0xff432d)
    station.userData.setPowered(false,true,false)
    station.userData.setLampColor(null)
  }
  station.userData.setDoors(.4,0)
  assert.equal(lamp(station,'Airlock outer signal'),warningColor(.4,doorTime.airlock))
  assert.equal(lamp(station,'Airlock light spill'),warningColor(.4,doorTime.airlock))
  station.userData.setDoors(0,0)
  station.userData.setPowered(false,true,true)
  station.userData.setPressure(1)
  station.userData.setDoors(0,1)
  assert.equal(lamp(station,'Airlock inner signal'),0x65ffe0)
  station.userData.setPowered(true,true,true)
  station.userData.setLampColor('#90dbfa')
  assert.equal(lamp(station,'Station circuit'),0x90dbfa)
  assert.equal(lamp(station,'Exterior light spill'),0x90dbfa)
  setPower(false)
  blackout(station)
}
for(const {type} of depots){
  const wall=makePerimeter(type),signal=()=>lamp(wall,'Yard perimeter beacons')
  wall.userData.setPower(false,false,0)
  wall.userData.setOpen(1)
  blackout(wall)
  wall.userData.setPower(true,false,0)
  const peak=signal()
  assert.equal(lamp(wall,'Vehicle gate signal'),peak)
  wall.userData.setPower(true,false,.45)
  assert.ok(peak>signal()&&peak===0xff3624)
  assert.equal(lamp(wall,'Vehicle gate signal'),signal())
  wall.userData.setPower(true,true,1)
  assert.equal(signal(),0x4bc9ff)
  wall.userData.setOpen(.5)
  assert.equal(lamp(wall,'Vehicle gate signal'),warningColor(.5,doorTime.yardGate))
  wall.userData.setPower(false,false,3)
  blackout(wall)
}
console.log('Verified cold starts, eight clear lock passages, emergency and restored lighting, power loss and vehicle gates.')
