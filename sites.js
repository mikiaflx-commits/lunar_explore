import {zoneClear,radius,trackZ,stops,eastX} from './zones.js'
import {plants,plantBounds} from './plants.js'
import {t,isEN} from './locale.js'
// World coordinates use metres and north points along −Z. Station IDs follow
// construction dates. Array order is the order in which the network recovers.
export const stations=[
 {x:-34,z:-44,w:12.4,d:24.4,get name(){return t('能源站','Power Bus')},id:'01',type:'power',get mission(){return t('修复能源站配电母线','Restore the distribution bus')}},
 {x:-3,z:-82,w:14.6,d:27.2,get name(){return t('中继站','Relay')},id:'02',type:'relay',get mission(){return t('校准中继信号','Trace the signal')}},
 {x:-192,z:-142,w:13.2,d:31.2,get name(){return t('冰井站','Ice Well')},id:'04',type:'ice',remote:true,gate:0,get mission(){return t('解冻冷却管路','Thaw the coolant lines')}},
 {x:207,z:-124,w:11.2,d:19.2,get name(){return t('授时站','Time Lab')},id:'05',type:'clock',remote:true,gate:0,get mission(){return t('修正月面时钟','Sync the clocks')}},
 {x:eastX-72,z:28,w:13.6,d:26.4,get name(){return t('地震观测站','Seismic Array')},id:'06',type:'seismic',get mission(){return t('校准检波阵列','Calibrate geophones')}},
 {x:eastX+78,z:14,w:16.8,d:23.2,get name(){return t('循环泵站','Pump House')},id:'07',type:'pump',get mission(){return t('重启循环泵','Restart circulation')}},
 {x:eastX+2,z:-108,w:12.8,d:29.4,get name(){return t('深层控制站','Deep Control')},id:'08',type:'refuge',get mission(){return t('接通遥测线路','Restore telemetry')}},
 {x:18,z:-26,w:18.2,d:22.2,get name(){return t('通信中心','Control')},id:'03',type:'control',get mission(){return t('重建地月通信','Contact Earth')}}
]
// The ice well has a torn service gallery open to vacuum on its east side.
// Keep this in station-local metres, including the overlap with the yard.
export const iceSite=stations.find(s=>s.type==='ice')
export const breach={x:6.4,half:.94,lip:1,inside:-6.3,outside:1.7}
// The collapsed cable tray blocks the old straight line. These are suit-centre
// bounds, inset from the steel liner. Each elbow belongs to both adjoining legs.
export const breachRooms=[
  [5.46,7.34,-1.11,1.1],
  [5.46,10.42,-1.11,-.43],
  [9.18,10.42,-3.43,-.43],
  [5.46,10.42,-3.43,-2.89],
  [5.46,7.34,-5.95,-2.89]
]
export const breachPath=[[6.4,1.7],[6.4,-.74],[9.8,-.74],[9.8,-3.26],[6.4,-3.26],[6.4,-6.3]]
const contains=(room,x,z,pad=.0001)=>x>=room[0]-pad&&x<=room[1]+pad&&z>=room[2]-pad&&z<=room[3]+pad
export const inBreach=(x,z,cam=false)=>breachRooms.some(r=>contains(r,x-iceSite.x,z-iceSite.z,cam?.13:.0001))

// Rejoin the centreline from either end or anywhere along the detour after
// cancelling guidance. Only join an elbow in the same convex walking area.
export function breachRoute(p,enter=true){
  const x=p.x-iceSite.x,z=p.z-iceSite.z
  const points=[],leg=enter?1:-1
  const add=([u,v])=>points.push({x:iceSite.x+u,z:iceSite.z+v})
  let i=enter?0:breachRooms.length-1
  while(breachRooms[i]&&!contains(breachRooms[i],x,z))i+=leg
  if(!breachRooms[i]){
    if(enter&&z>=breach.lip){
      add([breach.x,Math.max(z,breach.lip+.06)])
      i=0
    }else if(!enter&&z<=-4.92){
      add([breach.x,-5.66])
      i=breachRooms.length-1
    }
  }
  for(;breachRooms[i];i+=leg)add(breachPath[enter?i+1:i])
  return {points,yaw:enter?0:Math.PI,entering:enter,exiting:!enter}
}

// A v1.1 save may be in the newly collapsed section. Move only those
// positions to the closest clear side and face the visible detour.
export function restoreBreach(p){
  const x=p.x-iceSite.x,z=p.z-iceSite.z
  if(Math.abs(x-breach.x)>breach.half+.001||z< -4||z>0||inBreach(p.x,p.z))return
  p.z=iceSite.z+(z>=-2?-.74:-3.26)
  p.yaw=p.body=Math.PI/2
}

export function drawBreach(c,scale,small){
  c.save()
  c.lineWidth=small?4:3
  c.lineJoin=c.lineCap='round'
  c.strokeStyle='#69ffdb'
  c.beginPath()
  for(const [x,z] of breachPath)c.lineTo(x*scale,z*scale)
  c.stroke()
  c.fillStyle='#421f21'
  c.fillRect(5.44*scale,-2.65*scale,3.36*scale,1.3*scale)
  c.lineWidth=small?2:1.5
  c.strokeStyle='#ff8158'
  for(let i=0;i<5;i++){
    const x=5.58+i*.61
    c.beginPath();c.moveTo(x*scale,-1.56*scale);c.lineTo((x+.46)*scale,-2.45*scale);c.stroke()
  }
  c.restore()
}
export {radius}
export const depots=stations.filter(s=>s.remote)
export const yard=(x,z)=>depots.find(s=>Math.abs(x-s.x)<33&&z-s.z> -43&&z-s.z<31)
export const gatePoint=(s,inside=false)=>({x:s.x,z:s.z+(inside?19:44)})
export function wallsClear(x,z,margin,vehicle=false){
  for(const s of depots){
    const u=Math.abs(x-s.x),v=z-s.z,t=margin+.52
    if(u>33+t||v< -43-t||v>31+t)continue
    if(u>=33-t||v<=-43+t)return false
    if(v>=31-t&&!(vehicle&&u<6-margin-.12&&s.gate===1))return false
  }
  return true
}
function footprints(r){
  return [
    ...plants.flatMap(p=>plantBounds(p.zone,r)),
    [stops[0]-18-r,stops[1]+18+r,trackZ-4-r,trackZ+4+r],
    ...stops.map(x=>[x-18-r,x+18+r,trackZ+3,trackZ+10+r]),
    ...stations.flatMap(({x,z,w,d})=>[
    [x-w-r,x+w+r,z-d-r,z+.58+r],
    [x-2.55-r,x+2.55+r,z,z+4.22+r]
  ])]
}
// Movement, the airlock, and the camera probe these same margins each frame.
const bounds=new Map([.18,.22,.36,.41,2.65].map(r=>[r,footprints(r)]))
const walking=bounds.get(.41),driving=bounds.get(2.65)
const aprons=stations.map(({x,z,type})=>[x-5.2,x+(type==='ice'?9.8:5.2),z,z+10.55])
export function outside(x,z,r=.41){
  const blocks=bounds.get(r)||footprints(r)
  return !blocks.some(b=>x>b[0]&&x<b[1]&&z>b[2]&&z<b[3])
}
export const walkable=(x,z)=>zoneClear(x,z,1.8)&&outside(x,z)&&wallsClear(x,z,.42)
export function driveable(x,z){
  return zoneClear(x,z,4.4)&&outside(x,z,2.65)&&wallsClear(x,z,2.65,true)&&
    stops.every(s=>Math.abs(x-s)>5||z<trackZ||z>trackZ+15)&&aprons.every(b=>x<b[0]||x>b[1]||z<b[2]||z>b[3])
}

// Guidance stops before a manual gate crossing. The current yard and world
// boundary are convex, so endpoint checks suffice for those outer limits.
export function routeBlocks(site,vehicle){
  const t=.52+(vehicle?2.65:.42)
  const blocks=vehicle?[...driving,...aprons,...stops.map(x=>[x-5,x+5,trackZ,trackZ+15])]:[...walking]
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
