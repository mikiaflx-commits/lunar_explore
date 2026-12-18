import {eastX} from './zones.js'
import {t} from './locale.js'

// The origin is a standing position in front of the manual controls, not
// the building centre. Local equipment skids use [west,east,north,south].
// These courtyards operate in vacuum even after the grid comes online.
export const plants=[
  {id:'westGrid',plant:true,type:'plant',zone:0,x:-21,z:22,
    get name(){return t('静海光伏发电站','Tranquility Solar Plant')},
    pads:[[-10.4,-3.35,-5.4,8.6],[3.35,10.4,-5.4,8.6],[-3.35,3.35,-5.4,-1.45]],
    perimeter:[-10.4,10.4,-5.4,8.6]},
  {id:'eastGrid',plant:true,type:'plant',zone:1,x:eastX-110,z:65,
    get name(){return t('回声谷燃料电池站','Echo Fuel Cell Plant')},
    pads:[[-12.6,-4,-8.5,4],[3.4,8.6,-8.5,10.4],[-4,3.4,-8.5,-1.45],[-11,-7,7,10.4]],
    perimeter:[-12.6,8.6,-8.5,10.4]}
]

export function plantParking(i){
  const p=plants[i]
  return {x:p.x+2.4,z:p.z+p.perimeter[3]+5.5}
}

// The rover cannot straddle the cable trenches. A pedestrian can walk
// between the skids, including through the side aisle at the fuel plant.
export function plantBounds(i,r){
  const {x,z,pads,perimeter}=plants[i]
  return (r>=2.65?[perimeter]:pads).map(([w,e,n,s])=>[x+w-r,x+e+r,z+n-r,z+s+r])
}
export function plantCorners(i,vehicle){
  const points=[]
  for(const [w,e,n,s] of plantBounds(i,vehicle?3.5:.95))
    for(const x of [w,e])for(const z of [n,s])points.push({x,z})
  return points
}

// Relocate only suits or rovers from older saves that now overlap a skid.
export function recoverPlantPosition(point,vehicle=false){
  if(!point)return
  for(const p of plants){
    if(plantBounds(p.zone,vehicle?2.65:.41).some(([w,e,n,s])=>
      point.x>w&&point.x<e&&point.z>n&&point.z<s)){
      const {x,z}=vehicle?plantParking(p.zone):p
      Object.assign(point,{x,z})
      return
    }
  }
}
