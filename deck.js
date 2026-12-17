import {t,isEN} from './locale.js'
import {plans} from './floorplans.js'
import {route,clipSegment,breach} from './sites.js'
// Local interaction and stopping positions share the floor plan used for collision.
export const deck={
  out:{get label(){return t('气闸出口','Airlock')},x:0,z:0,at:[0,-1.7,Math.PI],reach:3.05},
  lights:{get label(){return t('照明控制','Lighting')},x:2.54,z:-6.05,at:[1.15,-6.05,Math.PI/2],reach:2.05},
  tank:{get label(){return t('氧气补给','Oxygen')},x:-8.27,z:-16,at:[-6.25,-16,-Math.PI/2],reach:3.45},
  journal:{get label(){return t('基地日志','Crew log')},x:8.27,z:-16,at:[6.25,-16,Math.PI/2],reach:3.45},
  terminal:{get label(){return t('主控终端','Console')},x:0,z:-20.5,at:[0,-18.42,0],reach:3.7}
}

const power={rooms:[[-2.17,2.17,-12.5,-.76],[-7.76,7.76,-19.9,-10.78]]}
const epsilon=.0001
const icePlan={...plans.ice,rooms:[...plans.ice.rooms,
  [breach.x-breach.half,breach.x+breach.half,-5.95,breach.lip+.1]]}
export const planFor=s=>s.type==='ice'?icePlan:plans[s.type]||power
export function deckFor(s){
  if(!plans[s.type])return deck
  if(s.deck&&s.deckEN===isEN())return s.deck
  s.deckEN=isEN()
  const d={out:s.type==='ice'?{
    label:t('检修通道','Service passage'),x:breach.x,z:-4,at:[breach.x,breach.inside,Math.PI],reach:2.72
  }:{...deck.out}}
  for(const [key,[x,z,yaw]] of Object.entries(plans[s.type].devices)){
    const offset=key==='lights'?1.3:2.08
    d[key]={...deck[key],x,z,at:[x+Math.sin(yaw)*offset,z+Math.cos(yaw)*offset,-yaw]}
  }
  if(s.type==='ice')d.tank.label=t('应急氧瓶','Emergency O₂')
  return s.deck=d
}
export function insideDeck(x,z,cam=false,s={}){
  const w=cam?.13:epsilon
  return planFor(s).rooms.some(([a,b,c,d])=>x>=a-w&&x<=b+w&&z>=c-w&&z<=d+w)
}
export function deckRoute(pos,s,id){
  const [x,z,yaw]=deckFor(s)[id].at,waypoints=[]
  const rooms=planFor(s).rooms
  for(const [i,[a,b,c,d]] of rooms.entries()){
    waypoints.push({x:s.x+(a+b)/2,z:s.z+(c+d)/2})
    for(let j=i+1;j<rooms.length;j++){
      const [l,r,n,f]=rooms[j]
      const left=Math.max(a,l),right=Math.min(b,r),near=Math.max(c,n),far=Math.min(d,f)
      if(left<right&&near<far)waypoints.push({x:s.x+(left+right)/2,z:s.z+(near+far)/2})
    }
  }
  const bounds=rooms.map(([l,r,n,f])=>[l+s.x-epsilon,r+s.x+epsilon,n+s.z-epsilon,f+s.z+epsilon])
  // A straight line can cross several connected rooms. Their clipped
  // intervals must cover the entire line without a gap at a bulkhead.
  function covered(a,b){
    const spans=bounds.map(box=>clipSegment(a,b,box)).filter(Boolean).sort((u,v)=>u[0]-v[0])
    let through=0
    for(const [start,end] of spans){
      if(start>through)return false
      through=Math.max(through,end)
      if(through===1)return true
    }
    return false
  }
  const points=route(pos,{x:s.x+x,z:s.z+z},waypoints,(a,b)=>insideDeck(a-s.x,b-s.z,false,s),covered)
  return {points,yaw}
}
export function deckMap(canvas,s,p,goal,read,taken,small=false){
  const c=canvas.getContext('2d'),W=canvas.width
  c.setTransform(W/460,0,0,W/460,0,0)
  c.clearRect(0,0,460,460)
  c.save()
  c.fillStyle='#061523f0'
  if(small){
    c.beginPath();c.arc(230,230,219,0,2*Math.PI);c.fill();c.strokeStyle='#8ab7cfb3';c.lineWidth=3;c.stroke();c.clip()
  }else c.fillRect(0,0,460,460)
  c.beginPath()
  for(let n=10;n<460;n+=20){c.moveTo(0,n);c.lineTo(460,n);c.moveTo(n,0);c.lineTo(n,460)}
  c.strokeStyle='#90cef61a';c.lineWidth=1;c.stroke()
  const rooms=planFor(s).rooms
  const D=-Math.min(...rooms.map(r=>r[2]))+2.2,span=Math.max(D+1,2*Math.max(...rooms.map(r=>Math.max(-r[0],r[1])))+3)
  const scale=(small?302:377)/span
  c.translate(230,230+(D-1)*scale/2)
  function outline(coords,fill,stroke,w=1){
    c.beginPath()
    for(const [x,z] of coords)c.lineTo(x*scale,z*scale)
    c.closePath();c.fillStyle=fill;c.fill();c.strokeStyle=stroke;c.lineWidth=w;c.stroke()
  }
  for(const pass of [0,1])for(const [a,b,d,e] of rooms){
    const pad=pass?4:small?8:6
    c.fillStyle=pass?'#15334a':'#89bbd4'
    c.fillRect(a*scale-pad,d*scale-pad,(b-a)*scale+pad*2,(e-d)*scale+pad*2)
  }
  c.textAlign='center';c.textBaseline='middle'
  const color='#8ceefe',amber='#ffa353'
  for(const [id,b] of Object.entries(deckFor(s))){
    const x=b.x*scale,z=b.z*scale,main=goal===id
    const col=main?amber:(id==='journal'&&read||id==='tank'&&taken)?color:'#e5f3fa'
    c.save();c.translate(x,z)
    c.fillStyle=main?'#3d2918':'#05111f'
    c.lineWidth=small?4:2;c.strokeStyle=col
    c.beginPath();c.roundRect(-15,-15,30,30,4);c.fill();c.stroke()
    c.font='700 20px sans-serif';c.fillStyle=col
    c.fillText(({out:'↧',lights:'L',tank:'O₂',journal:'▤',terminal:'◇'})[id],0,0)
    if(!small){
      c.font='bold 14px "Noto Sans CJK SC", sans-serif'
      const side=s.type==='ice'?({lights:-58,out:75,tank:62})[id]:undefined
      const dx=side??(id==='out'?0:b.x>4?-52:b.x< -4?52:id==='lights'?Math.sign(b.x)*52:0)
      const dy=dx?0:id==='out'?26:32
      c.lineWidth=4;c.strokeStyle='#071727';c.strokeText(b.label,dx,dy);c.fillText(b.label,dx,dy)
    }
    c.restore()
  }
  c.translate((p.x-s.x)*scale,(p.z-s.z)*scale);c.rotate(p.yaw)
  c.beginPath();c.moveTo(0,0);c.arc(0,0,72,-2.15,-.99);c.closePath();c.fillStyle='#71edff40';c.fill()
  const w=small?1.4:1
  c.scale(w,w)
  c.shadowColor='#5feaff';c.shadowBlur=10
  outline([[0,-.99],[.65,.75],[0,.48],[-.65,.75]],color,'#000e19',1.6)
  c.restore()
}
