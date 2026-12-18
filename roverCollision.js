import {stationOutline} from './station.js'
import {stations,wallsClear} from './sites.js'
import {plants} from './plants.js'
import {stops,trackZ,zoneClear} from './zones.js'

// Wheel shoulders and bumpers in the local frame of the six-wheel rover.
export const halfWidth=1.36,halfLength=2.15

// The suit is protected from parking nudges. Only the velocity perpendicular
// to the struck face contributes energy, including when driving in reverse.
export function crashDamage(speed,incidence=1){
  const normal=Math.abs(speed)*incidence
  return normal<1?0:Math.min(100,Math.round(.6*normal*normal))
}

function interval(points,x,z){
  let lo=Infinity,hi=-Infinity
  for(const [u,v] of points){
    const dot=u*x+v*z
    lo=Math.min(lo,dot);hi=Math.max(hi,dot)
  }
  return [lo,hi]
}

// Cache the outward projections of each convex section. The last two axes
// needed for the separating-axis test rotate with the vehicle.
const hulls=[]
function hull(site,path,skin=0){
  const points=path.map(([x,z])=>[site.x+x,site.z+z])
  const axes=[]
  for(const [i,[x,z]] of points.entries()){
    const [a,b]=points[(i+1)%points.length]
    const len=Math.hypot(a-x,b-z),u=(b-z)/len,v=(x-a)/len
    if(!axes.some(axis=>Math.abs(axis.u*u+axis.v*v)>.999999))
      axes.push({u,v,span:interval(points,u,v)})
  }
  const [left,right]=interval(points,1,0),[north,south]=interval(points,0,1)
  hulls.push({points,axes,skin,left,right,north,south})
}
function box(origin,[w,e,n,s]){
  hull(origin,[[w,n],[e,n],[e,s],[w,s]])
}
for(const site of stations){
  const path=stationOutline(site.type)
  // Deep Control's dogleg has two concave corners. Split at the shared
  // diagonal so the rover can drive up either recessed wall.
  if(site.type==='refuge'){
    hull(site,[...path.slice(0,3),...path.slice(7)],.37)
    hull(site,path.slice(2,8),.37)
  }else if(path)hull(site,path,site.type==='ice'?.5:.37)
  else box(site,[-12.3,12.3,-23.8,.25])
  box(site,[-2.46,2.46,0,4.35])
}
for(const plant of plants)for(const pad of plant.pads)box(plant,pad)
for(const x of stops){
  const platform={x,z:trackZ}
  box(platform,[-18,18,-3.87,6.8])
  box(platform,[-6.4,6.4,6.8,8])
  box(platform,[-3.1,3.1,8,10])
}

function overlap(h,x,z,c,s){
  let depth=Infinity,incidence=0
  function intersects(u,v,span){
    const center=u*x+v*z
    const normal=Math.abs(s*u-c*v)
    const extent=halfWidth*Math.abs(c*u+s*v)+halfLength*normal+h.skin
    const penetration=Math.min(center-span[0],span[1]-center)+extent
    if(penetration<=0)return false
    if(penetration<depth){depth=penetration;incidence=normal}
    return true
  }
  for(const {u,v,span} of h.axes)if(!intersects(u,v,span))return null
  if(!intersects(c,s,interval(h.points,c,s))||!intersects(s,-c,interval(h.points,s,-c)))return null
  return {incidence}
}

export function roverContact(x,z,yaw){
  const c=Math.cos(yaw),s=Math.sin(yaw)
  const dx=halfWidth*Math.abs(c)+halfLength*Math.abs(s)
  const dz=halfWidth*Math.abs(s)+halfLength*Math.abs(c)
  for(const h of hulls){
    if(x+dx+h.skin<h.left||x-dx-h.skin>h.right||z+dz+h.skin<h.north||z-dz-h.skin>h.south)continue
    const hit=overlap(h,x,z,c,s)
    if(hit)return hit
  }
  // Keep rail safety and wall interlocks separate from building impacts.
  if(!zoneClear(x,z,4.4)||!wallsClear(x,z,2.65,true)||
    (x>stops[0]&&x<stops[1]&&Math.abs(z-trackZ)<4+dz))return {barrier:true}
  return null
}

// The physics tick is at most 25 ms (0.275 m). Resolve first contact within
// that tick, leaving the vehicle on the free side so it can always back out.
export function advanceRover(car,distance,turn){
  const yaw=car.yaw+turn
  const dx=distance*Math.sin(yaw),dz=-distance*Math.cos(yaw)
  const probe=f=>roverContact(car.x+dx*f,car.z+dz*f,car.yaw+turn*f)
  let hit=probe(1),f=1
  if(hit){
    // At parking speed a turned corner may be pinned. Straighten the
    // wheels if doing so lets the driver pull clear of the obstacle.
    if(turn&&distance&&Math.abs(distance)<.05&&
      !roverContact(car.x+distance*Math.sin(car.yaw),car.z-distance*Math.cos(car.yaw),car.yaw))
      return advanceRover(car,distance,0)
    let hi=1
    f=0
    for(let i=0;i<10;i++){
      const mid=(hi+f)*.5,contact=probe(mid)
      if(contact){hit=contact;hi=mid}else f=mid
    }
  }
  car.x+=dx*f;car.z+=dz*f;car.yaw+=turn*f
  return hit
}
