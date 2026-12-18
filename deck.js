import {t,isEN} from './locale.js'
import {openLock} from './systems.js'
import {plans} from './floorplans.js'
import {route,clipSegment,breach,breachRooms,drawBreach} from './sites.js'
import {panelAt} from './corridor.js'
import {bulkheads,shieldMargin,suitMargin} from './bulkheads.js'
export {bulkheads}
function deviceAt([x,z,yaw],offset){
  return {x,z,at:[x+Math.sin(yaw)*offset,z+Math.cos(yaw)*offset,-yaw]}
}
// Local interaction and stopping positions share the floor plan used for collision.
export const deck={
  out:{get label(){return t('气闸出口','Airlock')},x:0,z:0,at:[0,-1.7,Math.PI],reach:3.05},
  lights:{get label(){return t('走廊终端','Corridor console')},...deviceAt(panelAt('power'),1.3),reach:2.05},
  tank:{get label(){return t('氧气补给','Oxygen')},x:-8.27,z:-16,at:[-6.25,-16,-Math.PI/2],reach:3.45},
  journal:{get label(){return t('基地日志','Crew log')},x:8.27,z:-16,at:[6.25,-16,Math.PI/2],reach:3.45},
  terminal:{get label(){return t('主控终端','Console')},x:0,z:-20.5,at:[0,-18.42,0],reach:3.7}
}

const power={rooms:[[-2.17,2.17,-12.5,-.76],[-7.76,7.76,-19.9,-10.78]]}
const epsilon=.0001
// Fixed glass has the same collision as the steel. The only crossing
// during maintenance is the side hatch. Lifting restores the full deck.
function partition(type,breached=true){
  const base=plans[type]||power
  const {x,z,half}=bulkheads[type],front=[],rear=[],pass=[]
  const north=z-shieldMargin,south=z+shieldMargin
  const rooms=breached&&type==='ice'?[...base.rooms,...breachRooms]:base.rooms
  for(const [l,r,a,b] of rooms){
    if(b>south)front.push([l,r,Math.max(south,a),b])
    if(a<north)rear.push([l,r,a,Math.min(north,b)])
    const lo=Math.max(l,x-half+suitMargin),hi=Math.min(r,x+half-suitMargin)
    if(lo<hi&&a<south&&b>north)pass.push([lo,hi,Math.max(a,north-.26),Math.min(b,south+.26)])
  }
  const locked=[...front,...rear]
  // A depressurized entrance is a continuous walkable passage. The short
  // overlap at either end prevents tunnelling through a side jamb.
  return {vented:{...base,rooms:[...locked,[-.94,.94,-1.17,4.66]]},
    locked:{...base,rooms:locked},side:{...base,rooms:[...locked,...pass]},raised:{...base,rooms},
    front}
}
const sealedIce=partition('ice',false)
const sections=Object.fromEntries(Object.keys(bulkheads).map(key=>[key,partition(key)]))
// A guide can plan a route as soon as the drive starts. The suit and
// camera wait for actual clearance before crossing a moving door.
export function planFor(s,live=false){
  const layout=sections[s.type]||sections.power
  if(openLock(s))return layout.vented
  const parts=s.type==='ice'&&(s.pressurized||s.pumping)?sealedIce:layout
  const motor=live?s.shield?.userData:null
  if(s.repaired&&(!motor||motor.lift>=1))return parts.raised
  if(s.maintenance===false||motor?.progress<1)return parts.locked
  return parts.side
}
export const lifting=s=>!!s?.repaired&&s.shield?.userData.lift<1
export function deckFor(s){
  if(s.deck&&s.deckEN===isEN()&&s.deckRepaired===s.repaired&&s.deckPressure===s.pressurized)return s.deck
  s.deckEN=isEN()
  s.deckRepaired=s.repaired
  s.deckPressure=s.pressurized
  const d={...deck,out:s.type==='ice'&&!s.pressurized?{
    label:t('检修通道','Service passage'),x:breach.x,z:-4,at:[breach.x,breach.inside,Math.PI],reach:2.72
  }:{...deck.out}}
  for(const [key,pos] of Object.entries(plans[s.type]?.devices||{})){
    d[key]={...deck[key],...deviceAt(pos,key==='lights'?1.3:2.08)}
  }
  if(s.repaired)d.lights={...d.lights,label:t('照明控制','Lighting')}
  if(s.type==='ice')d.tank.label=t('应急氧瓶','Emergency O₂')
  return s.deck=d
}
export function insideDeck(x,z,cam=false,s={}){
  const w=cam?.13:epsilon
  return planFor(s,true).rooms.some(([a,b,c,d])=>x>=a-w&&x<=b+w&&z>=c-w&&z<=d+w)
}
// All public helpers below take world positions, as does deckRoute.
export function isBeyond(s,p){
  return p.z-s.z<bulkheads[s.type].z
}
export function canReach(s,p,id){
  const d=deckFor(s)[id]
  return !!d&&(s.maintenance!==false||isBeyond(s,p)===(d.at[1]<bulkheads[s.type].z))
}
export function canUse(s,p,id){
  const d=deckFor(s)[id],x=p.x-s.x,z=p.z-s.z
  if(!d||Math.hypot(d.x-x,d.z-z)>=d.reach)return false
  // The control panel and the oxygen cabinet face the foyer. Their reach
  // radius must never allow operating them through the back of a shield.
  if(!s.repaired&&(d.z<bulkheads[s.type].z)!==isBeyond(s,p))return false
  if(id==='lights'){
    const facing=d.at[2]
    if((z-d.z)*Math.cos(facing)-(x-d.x)*Math.sin(facing)<.1)return false
  }
  if(id==='out'&&s.type==='ice'&&!s.pressurized&&z>breachRooms.at(-1)[3])return false
  return true
}
export function safeDeckPosition(s,p){
  const x=p.x-s.x,z=p.z-s.z
  if(insideDeck(x,z,false,s)&&!(s.maintenance===false&&isBeyond(s,p)))return {x:p.x,z:p.z}
  const layout=s.type==='ice'&&(s.pressurized||s.pumping)?sealedIce:sections[s.type]
  const rooms=s.maintenance===false?layout.front:planFor(s).rooms
  let best,dist=Infinity
  for(const [l,r,a,b] of rooms){
    const u=Math.max(l+.02,Math.min(r-.02,x)),v=Math.max(a+.02,Math.min(b-.02,z)),d=Math.hypot(u-x,v-z)
    if(d<dist){best={x:s.x+u,z:s.z+v};dist=d}
  }
  return best
}
export function deckRoute(pos,s,id){
  if(!canReach(s,pos,id))return {points:[],yaw:pos.yaw||0}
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
  const rooms=planFor(s,true).rooms
  const gate=bulkheads[s.type],locked=s.maintenance===false,rising=lifting(s),raised=s.repaired&&!rising
  if(!small){
    c.fillStyle=locked?'#ff9484':'#74ffdb';c.font='bold 14px sans-serif'
    c.textAlign='left';c.textBaseline='middle'
    const state=raised?t('↑  屏蔽门已升起','↑  Bulkhead raised'):rising?t('↑  屏蔽门上升中','↑  Bulkhead rising'):
      locked?t('×  屏蔽门锁闭','×  Bulkhead sealed'):t('↕  仅侧门通行','↕  Side door only')
    c.fillText(state,14,21)
  }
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
  if(s.type==='ice'&&!s.pressurized)drawBreach(c,scale,small)
  if(locked&&goal&&!canReach(s,p,goal))goal='lights'
  drawShield(c,gate,scale,locked,raised,small)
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
    c.fillText(({out:'↧',lights:'⚙',tank:'O₂',journal:'▤',terminal:'◇'})[id],0,0)
    if(!small){
      c.font='bold 14px "Noto Sans CJK SC", sans-serif'
      const side=s.type==='ice'?({out:75,tank:-78,lights:-83})[id]:undefined
      const dx=side??(id==='lights'?Math.sign(b.x)*76:id==='out'?0:b.x>4?-52:b.x< -4?52:0)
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

function drawShield(c,gate,scale,locked,raised,small){
  const left=gate.left*scale,right=gate.right*scale
  c.save()
  c.translate(0,gate.z*scale)
  if(raised){
    // Mark only the two guides. No line through the walkable opening.
    c.fillStyle='#74ffdb'
    for(const x of [left,right])c.fillRect(x-2,-6,4,12)
  }else{
    const x=gate.x*scale,gap=gate.half*scale
    c.fillStyle='#040d19';c.fillRect(left,-5,right-left,10)
    c.fillStyle=locked?'#ff785f':'#adbac4';c.fillRect(left,-2.6,right-left,5.2)
    c.translate(x,0)
    c.fillStyle=locked?'#a43429':'#165558'
    c.fillRect(-gap,-9,2*gap,18)
    c.beginPath()
    if(locked){
      c.moveTo(-5,-5);c.lineTo(5,5);c.moveTo(-5,5);c.lineTo(5,-5)
    }else{
      for(const side of [-1,1]){
        c.moveTo(gap*side,-11);c.lineTo(gap*side,11)
        c.moveTo(-4,5*side);c.lineTo(0,9*side);c.lineTo(4,5*side)
      }
    }
    c.lineWidth=small?3:2.5;c.strokeStyle=locked?'#ffcab9':'#74ffdb';c.stroke()
  }
  c.restore()
}
