import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'
import {Raycaster,Vector3} from 'three'
import {plants,plantParking,recoverPlantPosition} from '../plants.js'
import {makePlant} from '../plantModels.js'
import {makeTerrain} from '../terrain.js'
import {driveable,walkable} from '../sites.js'
import {zoneAt} from '../zones.js'

// Real assisted travel shares the player's and rover's collision probes.
const bundle=await build({stdin:{resolveDir:fileURLToPath(new URL('..',import.meta.url)),contents:`
  export {getRoute,travelGoal,free} from './drive.js'
  export {player,rover} from './world.js'
  export {platform,railParking} from './rail.js'
`},bundle:true,write:false,platform:'node',format:'esm',loader:{'.jpg':'empty'}})
const {getRoute,travelGoal,free,player,rover,platform,railParking}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))

assert.notDeepEqual(plants[0].pads,plants[1].pads)
for(const {zone:i,x,z,pads,perimeter:[w,e,n,s],id} of plants){
  const model=makePlant(i)
  assert.equal(model.name,id)
  model.updateMatrixWorld(true)
  const lamp=model.getObjectByName('Black-start indicators')
  const needles=model.getObjectByName('Plant instrument needles')
  const cold=needles.instanceMatrix.array.slice()
  assert.equal(lamp.visible,false)
  model.userData.setPowered(true)
  assert.equal(lamp.visible,true)
  assert.equal(lamp.material.color.getHex(),0xff3521)
  assert.notDeepEqual(needles.instanceMatrix.array,cold)
  model.userData.setPowered(true,true)
  assert.equal(lamp.material.color.getHex(),0x64d8ff)
  model.userData.setPowered(false)
  assert.deepEqual(needles.instanceMatrix.array,cold)
  assert.equal(lamp.visible,false)
  // Walk straight up the centre line. No visible parts may cross it at
  // knee or visor height before the panel, even with the articulated pipes.
  for(const h of [.57,1.62]){
    const ray=new Raycaster(new Vector3(x,h,z+s+4),new Vector3(0,0,-1),0,s+8)
    const nose=ray.intersectObject(model,true)[0].point.z-z
    assert.ok(nose< -1.39&&nose> -2,'console within reach')
  }
  assert.equal(zoneAt(x,z),i)
  assert.ok(walkable(x,z)&&!driveable(x,z))
  const parking=plantParking(i)
  assert.ok(driveable(parking.x,parking.z))
  for(const [l,r,a,b] of pads){
    const blocked={x:x+(l+r)/2,z:z+(a+b)/2}
    assert.ok(!walkable(blocked.x,blocked.z))
    const vehicle={...blocked}
    recoverPlantPosition(blocked)
    recoverPlantPosition(vehicle,true)
    assert.deepEqual(blocked,{x,z})
    assert.deepEqual(vehicle,parking)
  }
  const spawn=i?platform(i):{x:0,z:8.6}
  const car=i?railParking(i):{x:-4.74,z:4.24,yaw:2.22}
  for(const drive of [false,true]){
    const g={power:[!!i,false],stage:i?4:0,drive}
    for(const from of [drive?car:spawn,...[w-6,e+6].flatMap(dx=>[n-6,s+6].map(dz=>({x:x+dx,z:z+dz})))]){
      Object.assign(player,from)
      Object.assign(rover,drive?from:car)
      assert.equal(travelGoal(g).id,id)
      const path=getRoute(g)
      assert.ok(path?.points.length,'Can reach '+id+' from '+JSON.stringify(from))
      const end=path.points.at(-1)
      assert.equal(path.yaw,0)
      assert.equal(end.z,drive?parking.z:z)
      assert.ok(Math.abs(end.x-(drive?parking.x:x))<1.1)
      let a=from,dist=0
      for(const b of path.points){
        const d=Math.hypot(a.x-b.x,a.z-b.z),steps=Math.ceil(d*20)
        for(let k=0;k<steps;k++){
          const f=k/steps
          assert.ok((drive?driveable:free)(a.x+(b.x-a.x)*f,a.z+(b.z-a.z)*f))
        }
        a=b;dist+=d
      }
      if(!drive&&from===spawn)assert.ok(dist*(1.6/5.6+.2)<55,'Oxygen margin for approaching the plant')
    }
  }
}
for(const lite of [false,true]){
  const {sample}=makeTerrain({lite}).userData
  for(const {x,z,perimeter:[w,e,n,s]} of plants)
    for(let a=w;a<=e;a+=1)for(let b=n;b<s+5.6;b+=1)
      assert.ok(Math.abs(sample(x+a,z+b))<1e-7,'Equipment plinth or apron not level')
}
console.log('Both generator yards, indicators, manual controls, legacy placement and assisted approach routes passed.')
