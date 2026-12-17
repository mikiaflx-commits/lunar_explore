import assert from 'node:assert/strict'
import * as T from 'three'
import {stations} from '../sites.js'
import {makeShield,shieldMargin,suitMargin} from '../bulkheads.js'
import {bulkheads,canReach,canUse,deckFor,deckRoute,insideDeck,isBeyond,safeDeckPosition} from '../deck.js'
import {makeLayout,plans} from '../floorplans.js'
import {cabinLighting,lightColor,lampColors} from '../lighting.js'

const scene=new T.Scene(),illuminate=cabinLighting(scene)
for(const site of stations){
  const s={...site,maintenance:false}
  const gate=bulkheads[s.type],deck=deckFor(s)
  const global=(x,z)=>({x:x+s.x,z:z+s.z})
  const at=id=>global(...deck[id].at)
  const inside=p=>insideDeck(p.x-s.x,p.z-s.z,false,s)
  const repaired=safeDeckPosition(s,at('terminal'))
  assert.ok(!isBeyond(s,repaired)&&inside(repaired))
  const section=makeLayout(s.type),shield=makeShield(s.type,null)
  section.add(shield)
  const ray=new T.Raycaster(undefined,new T.Vector3(0,0,-1),0,2.06)
  function clear(x,y){
    ray.ray.origin.set(x,y,gate.z+1.03)
    return ray.intersectObject(section,true).length===0
  }
  const straight=s.type==='ice'?6.4:0
  for(const open of [false,true]){
    s.maintenance=open
    shield.userData.update(open,1)
    section.updateMatrixWorld(true)
    for(const cam of [false,true]){
      assert.ok(!insideDeck(straight,gate.z,cam,s))
      assert.equal(insideDeck(gate.x,gate.z,cam,s),open)
    }
    assert.ok(!clear(straight,1.4))
    for(const x of [gate.x-gate.half+suitMargin,gate.x,gate.x+gate.half-suitMargin])
      for(const y of [.2,.88,1.83,2.33])assert.equal(clear(x,y),open,[s.type,x,y,open].join(' '))
    for(const [id,d] of Object.entries(deck)){
      const destination=at(id)
      assert.ok(canUse(s,destination,id))
      const reachable=open||id==='out'||id==='lights'||s.type==='ice'&&id==='tank'
      assert.equal(canReach(s,at('out'),id),reachable)
      const {points}=deckRoute(at('out'),s,id)
      assert.equal(!!points.length,reachable)
      if(!reachable)continue
      assert.ok(canUse(s,points.at(-1),id))
      let prev=at('out')
      for(const next of points){
        for(let i=0;i<=300;i++)assert.ok(inside({x:prev.x+(next.x-prev.x)*i/300,z:prev.z+(next.z-prev.z)*i/300}))
        prev=next
      }
      assert.ok(deckRoute(destination,s,'out').points.length)
    }
    assert.ok(!canUse(s,global(gate.panel,gate.z-shieldMargin),'lights'),'No access from behind')
    const safe=safeDeckPosition(s,global(straight,gate.z))
    assert.ok(inside(safe))
  }
  for(const mode of [2,1,0,3,4,5,6,'#bb74ac']){
    illuminate(s,mode,plans[s.type]?.lamps)
    for(const light of scene.children.filter(n=>n.visible)){
      assert.ok(Number.isFinite(light.intensity)&&light.intensity>0)
      if(mode)assert.equal('#'+light.color.getHexString(),lampColors[mode]||mode)
    }
    section.userData.setLightColor(mode?lightColor(mode):null)
  }
  console.log(s.type,'shield, side passage, navigation, save placement and lighting passed.')
}
