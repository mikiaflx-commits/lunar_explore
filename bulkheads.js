import * as T from 'three'
import {kit} from './interior.js'

// All distances are in station-local metres. The shield is a solid wall
// across the entrance gallery. Only the off-centre service leaf retracts.
export const bulkheads={
  power:  {z:-10,    x: 1.35,half:1.09,left:-2.78,right:2.78,panel:-.90},
  relay:  {z:-4.44,  x:-1.22,half:1.04,left:-3.08,right:3.08,panel: .93},
  ice:    {z:-11.083,x: 7.86,half:1.16,left: 1.50,right:11.45,panel:5.50},
  clock:  {z:-4.921, x: 2.34,half:1.38,left:-5.26,right:5.26,panel:-.74},
  control:{z:-3.927, x: 2.12,half:1.27,left:-4.56,right:4.56,panel:-.78}
}
export const panelAt=type=>[bulkheads[type].panel,bulkheads[type].z+.397,0]
export const shieldMargin=.97
export const suitMargin=.43

const sides=[-1,1],black=0x101923,seal=0x1b2936,gun=0x374759,metal=0x778792,
  alloy=0xa8b8bf,ivory=0xd3d7d5,gold=0xeb9e38
const q=(x=0,y=0,z=0)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z))
const reverse=q(0,Math.PI)

// Each insulated sliding leaf runs in the pocket between two steel skins.
// The hatches have the same clear dimensions in the lobby and on the deck.
export function makeShield(type,texture){
  const {x,z,half,left,right,panel:px}=bulkheads[type],w=half*2
  const root=new T.Group()
  root.name='Radiation shield • '+type
  root.position.z=z
  const {box,tube,hose,panel,shade,finish,local}=kit(root,texture)
  const direction=Math.sign(x-px)
  const lintel=2.99
  const leaf=new T.Group(),signals=new T.Group()
  leaf.name='Pocket hatch'
  root.add(leaf,signals)
  const door=kit(leaf,texture),status=kit(signals,texture)
  // Reinforced mullions and flush inspection covers on the fixed wings.
  for(const [l,r] of [[left,x-half],[x+half,right]]){
    const length=r-l,mid=(l+r)/2,count=Math.max(1,Math.round(length/1.27)),bay=length/count
    shade(mid,0,length,2.3,'halo')
    for(const side of sides)local(mid,0,0,side<0?reverse:q(),()=>{
      box(0,2.35,.147,length,4.7,.094,seal)
      for(let i=0;i<count;i++){
        const u=(i+.5)*bay-length/2
        box(u,1.651,.212,bay-.026,3.242,.038,metal)
        if(bay>.7){
          panel('shieldSkin',u,1.732,.239,bay-.124,2.337,q(),alloy)
          panel('vent',u,.337,.244,bay-.166,.374)
          panel('filter',u,3.13,.244,bay-.123,.267)
        }
        for(const d of sides){
          box(u+d*(bay/2-.057),1.655,.246,.085,3.165,.041,gun)
          if(bay>.68)for(const y of [.23,.84,2.617,3.052])
            tube([u+d*(bay/2-.056),y,.266],[u+d*(bay/2-.056),y,.285],.029,alloy)
        }
      }
      for(const y of [.57,2.896]){
        box(0,y,.26,length,.109,.047,black)
        box(0,y,.29,length,.056,.016,alloy)
      }
      if(length>1.36){
        for(const d of sides){
          const xx=d*(length*.5-.311)
          box(xx,1.763,.258,.177,1.942,.063,black)
          for(const y of [1.092,1.78,2.468]){
            box(xx,y,.306,.251,.297,.051,gun)
            tube([xx,y,.326],[xx,y,.36],.076,metal)
          }
          tube([xx,.925,.337],[xx,2.61,.337],.047,alloy)
        }
      }
    })
  }
  // Full-height lintel behind the signs and two independent track guides.
  box(x,(lintel+4.72)*.5,0,w+.016,4.72-lintel,.29,seal)
  box((left+right)/2,4.954,0,right-left,.524,.144,gun)
  for(const side of sides){
    const post=x+(half+.09)*side
    box(post,1.568,0,.182,3.136,.427,black)
    box(post,1.565,0,.067,3.13,.545,metal)
    box(post,1.32,0,.033,1.12,.578,black)
    for(const f of sides){
      for(const y of [.277,2.688]){
        box(post,y,f*.262,.204,.344,.092,gun)
        panel('caution',post,y,f*.316,.291,.154,q(0,f<0?Math.PI:0,Math.PI/2))
      }
      for(let j=0;j<5;j++)status.lamp(post, .661+j*.392,f*.298,.057,.329,.024,0xffffff)
      // Threshold inlays show exactly where to step on both sides.
      box(x+side*(half-.093),.065,.356*f,.116,.021,.68,black)
      status.lamp(x+side*(half-.093),.079,.356*f,.039,.008,.64,0xffffff)
    }
  }
  for(const f of sides)local(x,0,0,f<0?reverse:q(),()=>{
    box(0,3.286,.197,w+.432,.575,.159,gun)
    box(0,3.297,.262,w+.16,.467,.127,black)
    panel('sideDoor',0,3.3,.332,1.717,.334,q(),0xffffff,true)
    for(const s of sides){
      box((half+.133)*s,3.306,.271,.231,.448,.168,metal)
      for(const y of [3.184,3.416])tube([(half+.133)*s,y,.343],[(half+.133)*s,y,.383],.052,gun)
    }
  })
  for(const f of sides)status.lamp(x,3.01,f*.281,w-.06,.038,.111,0xffffff)
  // The maintenance terminal mounts on the near side of the shield.
  box(px,1.636,.259,1.582,1.642,.161,black)
  box(px,1.635,.333,1.454,1.54,.086,alloy)
  for(const s of sides){
    const u=px+.73*s
    box(u,1.655,.387,.062,1.534,.063,gun)
    for(const y of [1.066,1.532,2.052])tube([u,y,.393],[u,y,.439],.042,metal)
    hose([[px+s*.338,2.29,.297],[px+s*.332,2.685,.422],[px+s*.197,2.762,.414],[px+s*.183,3.117,.206]],.037,s<0?black:gold)
  }
  box(px,2.942,.379,.746,.109,.192,gun)
  status.lamp(px,2.943,.482,.618,.036,.024,0xffffff)
  // A two-faced sliding plate, entirely inside the pocket when open.
  door.box(0,1.525,0,w+.06,3.049,.088,gun)
  for(const f of sides){
    const face=f<0?reverse:q()
    for(const s of sides){
      door.box(s*w*.246,1.586,f*.053,w*.468,2.794,.023,ivory)
      door.panel('shieldSkin',s*w*.246,1.767,f*.069,w*.424,1.881,face,ivory)
      door.panel('vent',s*w*.246,.645,f*.068,w*.436,.217,face)
      door.box(s*(half-.063),1.521,f*.072,.085,2.987,.027,metal)
      for(const y of [1.11,2.393]){
        door.box(s*w*.373,y,f*.081,.208,.304,.03,gun)
        door.tube([s*w*.373,y,.073*f],[s*w*.373,y,.105*f],.072,metal)
      }
    }
    door.box(0,.298,f*.065,w-.282,.236,.022,black)
    door.panel('caution',0,.299,f*.084,w-.319,.167,face)
    door.box(0,1.688,f*.078,w*.526,.561,.038,black)
    door.box(0,1.688,f*.103,w*.482,.447,.012,0xb03823)
    door.lamp(0,1.689,f*.114,w*.345,.083,.009,0xffd7b0)
    door.box(0,2.842,f*.071,w-.272,.104,.025,gold)
  }
  finish();door.finish();status.finish()
  let progress
  root.userData.update=(open,dt,atThreshold=false)=>{
    const value=open?1:0
    if(progress===undefined||atThreshold||!open)progress=value
    else progress=Math.min(value,progress+dt/.49)
    const t=progress*progress*(3-2*progress)
    leaf.position.x=x-direction*t*(w+.061)
    leaf.visible=progress<1
    signals.userData.setLightColor(open?'#65ffe0':'#ff472d')
    root.userData.progress=progress
  }
  return root
}
