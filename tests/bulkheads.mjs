import assert from 'node:assert/strict'
import * as T from 'three'
import {stations} from '../sites.js'
import {panelAt} from '../corridor.js'
import {makeShield,shieldMargin,suitMargin,raisedClearance} from '../bulkheads.js'
import {bulkheads,canReach,canUse,lifting,deckFor,deckRoute,insideDeck,isBeyond,safeDeckPosition} from '../deck.js'
import {makeLayout,plans} from '../floorplans.js'
import {cabinLighting,lightColor,lampColors} from '../lighting.js'
import {doorTime,warningColor} from '../doorMotion.js'

const scene=new T.Scene(),illuminate=cabinLighting(scene)
assert.ok(doorTime.hatch>=1.5&&doorTime.lift>=3)
for(const site of stations){
  const s={...site,maintenance:false}
  const gate=bulkheads[s.type],deck=deckFor(s)
  const global=(x,z)=>({x:x+s.x,z:z+s.z})
  const at=id=>global(...deck[id].at)
  const inside=p=>insideDeck(p.x-s.x,p.z-s.z,false,s)
  const repaired=safeDeckPosition(s,at('terminal'))
  assert.ok(!isBeyond(s,repaired)&&inside(repaired))
  const section=makeLayout(s.type),shield=makeShield(s.type,null)
  const signal=name=>{
    const attr=shield.getObjectByName(name).children[0].geometry.attributes.color
    return new T.Color().fromBufferAttribute(attr,0).getHex()
  }
  section.add(shield)
  s.shield=shield
  const [px,pz,yaw]=panelAt(s.type)
  assert.deepEqual([deck.lights.x,deck.lights.z,deck.lights.at[2]],[px,pz,-yaw])
  assert.ok(pz-gate.z>shieldMargin,'Control is in the entry corridor')
  assert.ok(!canUse(s,global(px-Math.sin(yaw)*.2,pz-Math.cos(yaw)*.2),'lights'))
  const ray=new T.Raycaster(undefined,new T.Vector3(0,0,-1),0,2.06)
  function hits(x,y){
    ray.ray.origin.set(x,y,gate.z+1.03)
    // Ceiling strip halos are additive billboards with no physical surface.
    return ray.intersectObject(section,true).filter(hit=>hit.object.material.blending!==T.AdditiveBlending)
  }
  const clear=(x,y)=>hits(x,y).length===0
  const view=()=>{
    const panes=hits(gate.windowX,1.7)
    assert.ok(panes.length>0&&panes.every(hit=>hit.object.userData.glass&&hit.object.material.transparent&&hit.object.material.opacity<.5),'Only glass at eye level')
    assert.ok(!insideDeck(gate.windowX,gate.z,false,s)&&!insideDeck(gate.windowX,gate.z,true,s))
  }
  const straight=s.type==='ice'?6.4:0
  for(const open of [false,true]){
    s.maintenance=open
    if(open){
      shield.userData.update(true,doorTime.hatch/2)
      section.updateMatrixWorld(true)
      assert.equal(shield.userData.progress,.5)
      assert.equal(signal('Hatch signals'),warningColor(.5,doorTime.hatch))
      assert.equal(signal('Lift signals'),0xff472d)
      assert.ok(!insideDeck(gate.x,gate.z,false,s),'Cannot step through moving side hatch')
      shield.userData.update(true,doorTime.hatch/2-.025)
      assert.ok(!insideDeck(gate.x,gate.z,false,s),'Wait for the side hatch to finish retracting')
      view()
    }
    shield.userData.update(open,.025)
    assert.equal(signal('Hatch signals'),open?0x65ffe0:0xff472d)
    section.updateMatrixWorld(true)
    view()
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
    assert.ok(!canUse(s,global(px,gate.z-shieldMargin),'lights'),'No access from behind')
    const safe=safeDeckPosition(s,global(straight,gate.z))
    assert.ok(inside(safe))
  }
  const through=()=>deckRoute(global(straight,gate.z-1.5),s,'out').points
  assert.ok(through().length>1,'Maintenance requires a detour')
  s.repaired=true
  shield.userData.update(true,doorTime.lift/2,false,true)
  section.updateMatrixWorld(true)
  assert.ok(lifting(s)&&shield.userData.lift===.5)
  assert.equal(signal('Lift signals'),warningColor(.5,doorTime.lift))
  shield.userData.update(true,0,false,true)
  assert.equal(signal('Lift signals'),warningColor(.5,doorTime.lift),'Pausing freezes the warning')
  assert.ok(clear(gate.windowX,.72)&&!clear(gate.windowX,2.46),'Shield is halfway into the overhead pocket')
  assert.ok(!insideDeck(gate.windowX,gate.z,false,s),'No crossing before the lift is complete')
  shield.userData.update(true,doorTime.lift/2,false,true)
  section.updateMatrixWorld(true)
  assert.ok(!lifting(s)&&shield.userData.lift===1)
  assert.equal(signal('Lift signals'),0x65ffe0)
  for(const x of [gate.windowX,straight,gate.x]){
    for(const camera of [false,true])assert.ok(insideDeck(x,gate.z,camera,s))
    for(const y of [.22,1.69,2.4,raisedClearance-.17])assert.ok(clear(x,y),s.type+' at '+x+','+y)
  }
  assert.equal(through().length,1,'The exit is a straight walk after repair')
  const crossing=global(straight,gate.z)
  assert.deepEqual(safeDeckPosition(s,crossing),crossing)
  // A cached interior must restore either state without replaying a lift.
  s.repaired=s.maintenance=false
  shield.userData.update(false,0,false,false,true)
  section.updateMatrixWorld(true)
  view()
  assert.equal(shield.userData.progress,0)
  s.repaired=s.maintenance=true
  shield.userData.update(true,0,false,true,true)
  assert.equal(shield.userData.lift,1)
  assert.ok(insideDeck(straight,gate.z,false,s))
  for(const mode of [2,1,0,3,4,5,6,'#bb74ac']){
    illuminate(s,mode,plans[s.type]?.lamps)
    for(const light of scene.children.filter(n=>n.visible)){
      assert.ok(Number.isFinite(light.intensity)&&light.intensity>0)
      if(mode)assert.equal('#'+light.color.getHexString(),lampColors[mode]||mode)
    }
    section.userData.setLightColor(mode?lightColor(mode):null)
  }
  console.log(s.type,'sealed window, corridor console, side door, lift, restored routes and lighting passed.')
}
