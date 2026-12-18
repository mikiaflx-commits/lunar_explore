import assert from 'node:assert/strict'
import {Box3} from 'three'
import {setLanguage} from '../locale.js'
import {treasures,makeTreasures} from '../treasures.js'
import {stations,walkable,yard,gatePoint,route,routeBlocks,clipSegment} from '../sites.js'
import {zoneAt} from '../zones.js'
import {heightAt,makeTerrain} from '../terrain.js'

assert.equal(treasures.length,9)
assert.equal(new Set(treasures.map(k=>k.id)).size,treasures.length)
assert.equal(new Set(treasures.map(k=>k.icon)).size,treasures.length)
assert.deepEqual(treasures.map(k=>yard(k.x,k.z)?.id).filter(Boolean).sort(),['04','05'])
for(const item of treasures){
  assert.match(item.id,/^[a-z][a-z0-9_-]+$/)
  assert.match(item.icon,/^<svg [^>]*viewBox="0 0 64 64"[^>]*stroke="currentColor".*<\/svg>$/s)
  setLanguage('zh')
  const fields=['name','hint','story']
  const zh=fields.map(k=>item[k])
  for(const value of zh)assert.match(value,/\p{Script=Han}/u)
  assert.match(item.hint,/\d+ 米/)
  setLanguage('en')
  fields.forEach((k,i)=>{
    assert.notEqual(item[k],zh[i])
    assert.match(item[k],/[A-Za-z]/)
    assert.doesNotMatch(item[k],/\p{Script=Han}/u)
  })
  assert.match(item.hint,/\d+ m/)
}
setLanguage('zh')
// Follow the two legs in the seed hint, starting just past the door apron.
// A diagonal from the communications building would cross the railway.
const control=stations.find(s=>s.type==='control')
const seed=treasures.find(o=>o.id==='seed')
assert.equal(seed.x-control.x,136)
assert.equal(seed.z-control.z-4,136)
for(let z=control.z+5;z<=seed.z;z+=.1)assert.ok(walkable(control.x,z))
for(let x=control.x;x<=seed.x;x+=.1)assert.ok(walkable(x,seed.z))

// Validate paths through the same station obstacles as the player. Inside a
// dust wall, start from where the player can dismount after driving through.
for(const item of treasures){
  const {x,z,id}=item
  const depot=yard(x,z)
  const start=depot?gatePoint(depot,true):{x:0,z:8.6}
  const blocks=routeBlocks(depot,false)
  const clear=(u,v)=>zoneAt(u,v)===zoneAt(start.x,start.z)&&yard(u,v)===depot&&walkable(u,v)
  const corners=blocks.flatMap(([l,r,n,s])=>[l-.38,r+.38].flatMap(x=>[n-.38,s+.38].map(z=>({x,z}))))
  const path=route(start,item,corners,clear,(a,b)=>blocks.every(box=>!clipSegment(a,b,box)))
  assert.ok(path.length,id+' not reachable on foot')
  let from=start
  for(const to of path){
    const count=Math.ceil(Math.hypot(to.x-from.x,to.z-from.z)/.05)
    for(let i=0;i<=count;i++){
      const u=from.x+(to.x-from.x)*i/count,v=from.z+(to.z-from.z)*i/count
      assert.ok(walkable(u,v),id+' crosses an obstacle')
      assert.equal(yard(u,v),depot,id+' crosses a wall')
    }
    from=to
  }
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12
    assert.ok(walkable(x+2*Math.cos(a),z+2*Math.sin(a)),id+' lacks room to approach')
  }
}
let group
for(const lite of [true,false]){
  const {sample}=makeTerrain({lite}).userData
  group=makeTreasures()
  group.updateMatrixWorld(true)
  for(const item of treasures){
    const {x,z,id}=item
    const object=group.getObjectByName(id)
    assert.equal(object.position.y,heightAt(x,z))
    const prop=object.getObjectByName('Keepsake')
    const bounds=new Box3().setFromObject(prop,true)
    assert.ok(Math.abs(bounds.min.y-sample(x,z))<.066,id+' detached from surface')
    assert.ok(bounds.max.y-sample(x,z)>.36,id+' buried')
    assert.ok(prop.children.some(mesh=>mesh.castShadow),id+' missing shadow')
    for(const mesh of prop.children){
      const {attributes,index}=mesh.geometry
      assert.ok(index.array.every(i=>i<attributes.position.count),id+' invalid geometry')
      for(const field of Object.values(attributes))assert.ok(field.array.every(Number.isFinite))
    }
  }
}
for(const item of treasures){
  const object=group.getObjectByName(item.id)
  const signal=object.getObjectByName('Signal')
  group.userData.update({x:item.x+72,z:item.z},[],0)
  assert.equal(object.visible,false)
  group.userData.update({x:item.x+32,z:item.z},[],0)
  assert.equal(object.visible,true);assert.equal(signal.visible,false)
  group.userData.update(item,[],0)
  const y=signal.position.y
  assert.equal(signal.visible,true)
  group.userData.update(item,[],.4)
  assert.notEqual(signal.position.y,y)
  group.userData.update(item,[item.id],1)
  assert.equal(object.visible,false);assert.equal(signal.visible,false)
}
console.log('Nine bilingual keepsakes verified on both terrain meshes, including collection and walkable approaches.')
