import {t,isEN} from './locale.js'
// World coordinates use metres and north points along −Z. Station IDs follow
// construction dates. Array order is the order in which the network recovers.
export const stations=[
 {x:-34,z:-44,w:12.4,d:24.4,get name(){return t('能源站','Power')},id:'01',type:'power',get mission(){return t('恢复能源站供电','Restore the power grid')}},
 {x:-3,z:-82,w:14.6,d:27.2,get name(){return t('中继站','Relay')},id:'02',type:'relay',get mission(){return t('校准中继信号','Trace the signal')}},
 {x:-192,z:-142,w:13.2,d:31.2,get name(){return t('冰井站','Ice Well')},id:'04',type:'ice',remote:true,gate:0,get mission(){return t('解冻冷却管路','Thaw the coolant lines')}},
 {x:207,z:-124,w:11.2,d:19.2,get name(){return t('授时站','Time Lab')},id:'05',type:'clock',remote:true,gate:0,get mission(){return t('修正月面时钟','Sync the clocks')}},
 {x:18,z:-26,w:18.2,d:22.2,get name(){return t('通信中心','Control')},id:'03',type:'control',get mission(){return t('重建地月通信','Contact Earth')}}
]
// The ice well has a torn service gallery open to vacuum on its east side.
// Keep this in station-local metres, including the overlap with the yard.
export const iceSite=stations.find(s=>s.type==='ice')
export const breach={x:6.4,half:.94,lip:1,inside:-6.3,outside:1.7}
export const inBreach=(x,z,cam=false)=>Math.abs(x-iceSite.x-breach.x)<breach.half+(cam?.13:0)&&
  z-iceSite.z>=-5.95&&z-iceSite.z<=breach.lip+.1
export const radius=365
export const depots=stations.filter(s=>s.remote)
export const yard=(x,z)=>depots.find(s=>Math.abs(x-s.x)<33&&z-s.z> -43&&z-s.z<31)
export const gatePoint=(s,inside=false)=>({x:s.x,z:s.z+(inside?19:44)})
export function wallsClear(x,z,margin,vehicle=false){
  for(const s of depots){
    const u=Math.abs(x-s.x),v=z-s.z,t=margin+.52
    if(u>33+t||v< -43-t||v>31+t)continue
    if(u>=33-t||v<=-43+t)return false
    if(v>=31-t&&!(vehicle&&u<6-margin-.12&&s.gate>.94))return false
  }
  return true
}
function footprints(r){
  return stations.flatMap(({x,z,w,d})=>[
    [x-w-r,x+w+r,z-d-r,z+.58+r],
    [x-2.55-r,x+2.55+r,z,z+4.22+r]
  ])
}
// Movement, the airlock, and the camera probe these same margins each frame.
const bounds=new Map([.18,.22,.36,.41,2.65].map(r=>[r,footprints(r)]))
const walking=bounds.get(.41),driving=bounds.get(2.65)
const aprons=stations.map(({x,z,type})=>[x-5.2,x+(type==='ice'?9.8:5.2),z,z+10.55])
export function outside(x,z,r=.41){
  const blocks=bounds.get(r)||footprints(r)
  return !blocks.some(b=>x>b[0]&&x<b[1]&&z>b[2]&&z<b[3])
}
export const walkable=(x,z)=>Math.hypot(x,z)<radius&&outside(x,z)&&wallsClear(x,z,.42)
export function driveable(x,z){
  return Math.hypot(x,z)<radius-3&&outside(x,z,2.65)&&wallsClear(x,z,2.65,true)&&
    aprons.every(b=>x<b[0]||x>b[1]||z<b[2]||z>b[3])
}

// Guidance stops before a manual gate crossing. The current yard and world
// boundary are convex, so endpoint checks suffice for those outer limits.
export function routeBlocks(site,vehicle){
  const t=.52+(vehicle?2.65:.42)
  const blocks=vehicle?[...driving,...aprons]:[...walking]
  for(const s of depots){
    if(s!==site)blocks.push([s.x-33-t,s.x+33+t,s.z-43-t,s.z+31+t])
  }
  return blocks
}

// Clip a segment to an axis-aligned rectangle. Return the interval along
// the segment, from zero to one, or null if it never enters the rectangle.
export function clipSegment(a,b,[x0,x1,z0,z1]){
  let lo=0,hi=1
  const dx=b.x-a.x,dz=b.z-a.z
  if(dx===0){
    if(a.x<x0||a.x>x1)return null
  }else{
    lo=Math.max(lo,((dx>0?x0:x1)-a.x)/dx)
    hi=Math.min(hi,((dx>0?x1:x0)-a.x)/dx)
    if(lo>hi)return null
  }
  if(dz===0){
    if(a.z<z0||a.z>z1)return null
  }else{
    lo=Math.max(lo,((dz>0?z0:z1)-a.z)/dz)
    hi=Math.min(hi,((dz>0?z1:z0)-a.z)/dz)
  }
  return lo>hi?null:[lo,hi]
}

// Visibility graph. Both outdoor and deck planners provide continuous
// segment tests so even the shortest corner crossings are rejected.
export function route(start,end,candidates,clear,edgeClear){
  if(!clear(start.x,start.z)||!clear(end.x,end.z))return []
  const pts=[start,end,...candidates.filter(q=>clear(q.x,q.z))]
  const dist=pts.map(()=>Infinity),prev=[],seen=[]
  dist[0]=0
  for(let i=0;i<pts.length;i++){
    let n=-1
    for(let j=0;j<pts.length;j++)if(!seen[j]&&(n<0||dist[j]<dist[n]))n=j
    if(n===1||!isFinite(dist[n]))break
    seen[n]=true
    for(let j=1;j<pts.length;j++){
      if(seen[j])continue
      const a=pts[n],b=pts[j],d=Math.hypot(b.x-a.x,b.z-a.z)
      if(dist[n]+d>=dist[j])continue
      let ok
      if(typeof edgeClear==='function')ok=edgeClear(a,b)
      else{
        // Point-only callers can still check a short manual approach.
        const count=Math.max(1,Math.ceil(d/(edgeClear||.22)))
        ok=true
        for(let k=1;k<=count;k++){
          const f=k/count
          if(!clear(a.x*(1-f)+b.x*f,a.z*(1-f)+b.z*f)){ok=false;break}
        }
      }
      if(ok){dist[j]=dist[n]+d;prev[j]=n}
    }
  }
  const path=[]
  if(isFinite(dist[1]))for(let j=1;j>0;j=prev[j])path.unshift(pts[j])
  return path
}
