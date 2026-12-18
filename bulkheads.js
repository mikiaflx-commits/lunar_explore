import * as T from 'three'
import {kit} from './interior.js'
import {advanceDoor,doorTime,doorTravel,warningColor} from './doorMotion.js'

// The shield is opaque to movement even through the armoured observation port.
// All dimensions are station-local metres.
export const bulkheads={
  power:  {z:-10,    x: 1.35,half:1.09,left:-2.78,right:2.78,windowX:-.90},
  relay:  {z:-4.44,  x:-1.22,half:1.04,left:-3.08,right:3.08,windowX: .93},
  ice:    {z:-11.083,x: 7.86,half:1.16,left: 1.50,right:11.45,windowX:5.50},
  clock:  {z:-4.921, x: 2.34,half:1.38,left:-5.26,right:5.26,windowX:-.74},
  control:{z:-3.927, x: 2.12,half:1.27,left:-4.56,right:4.56,windowX:-.78},
  seismic:{z:-6.04,  x:-1.68,half:1.14,left:-3.65,right:3.65,windowX: .95},
  pump:   {z:-5.49,  x: 2.11,half:1.32,left:-4.95,right:4.95,windowX:-.86},
  refuge: {z:-7.56,  x:-1.91,half:1.24,left:-4.22,right:4.22,windowX: .80}
}
export const shieldMargin=.97
export const suitMargin=.43

const sides=[-1,1],black=0x101923,seal=0x1b2936,gun=0x374759,metal=0x778792,
  alloy=0xa8b8bf,ivory=0xd3d7d5,gold=0xeb9e38
const q=(x=0,y=0,z=0)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z))
const reverse=q(0,Math.PI)

export const raisedClearance=3.53
const portY=1.689,portH=.642

function observationGlass(carriage,width,illumination){
  // The silvered inner face catches the long overhead lamps. Their position
  // moves with the reflected sight line, including the fainter second pane.
  const material=new T.MeshPhongMaterial({
    color:0x8bd6e9,specular:0xb7f3ff,shininess:112,side:T.DoubleSide,
    transparent:true,depthWrite:false,opacity:.17
  })
  material.onBeforeCompile=shader=>{
    shader.uniforms.uStrips=illumination
    shader.fragmentShader='uniform float uStrips;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 eyeRay=normalize(vViewPosition);
      vec3 r=inverseTransformDirection(reflect(-eyeRay,normal),viewMatrix);
      float grazing=pow(clamp(1.0-abs(dot(eyeRay,normal)),0.,1.),3.);
      vec2 ray=r.xy/(.38+abs(r.z));
      float strip=abs(ray.y-.047-.22*ray.x);
      float lights=(1.-smoothstep(.003,.013,strip))+.35*(1.-smoothstep(.002,.005,abs(strip-.026)));
      float haze=(1.-smoothstep(.0,.119,strip))*.39;
      diffuseColor.a+=.47*grazing+uStrips*(.145*lights+.11*haze);
      outgoingLight+=vec3(.41,.71,.89)*(.19+grazing+uStrips*(lights+.65*haze));
      #include <opaque_fragment>
    `)
  }
  const pane=new T.Mesh(new T.PlaneGeometry(2*width,2*portH),material)
  pane.name='Laminated observation port'
  pane.userData.glass=true
  pane.renderOrder=1
  carriage.add(pane)
  return pane
}

export function makeShield(type,texture){
  const {x,z,half,left,right,windowX:px}=bulkheads[type],w=half*2
  const direction=Math.sign(x-px),near=x-direction*half
  const windowHalf=Math.min(1.225,Math.abs(px-near)-.315)
  const root=new T.Group(),frame=kit(root,texture)
  root.name='Radiation shield • '+type
  root.position.z=z
  const carriage=new T.Group(),leaf=new T.Group(),signals=new T.Group(),guides=new T.Group()
  root.add(carriage,guides)
  carriage.add(leaf,signals)
  carriage.name='Retractable armoured wall'
  leaf.name='Pocket hatch'
  signals.name='Hatch signals'
  guides.name='Lift signals'
  const {box,tube,bar,panel,finish,local}=kit(carriage,texture)
  const door=kit(leaf,texture),status=kit(signals,texture),liftLights=kit(guides,texture)
  const length=right-left,mid=(left+right)*.5,lintel=2.99

  // The receiving cassette and its vertical guides remain on the building.
  // Neither the floor plates nor the contact shadows travel with the shield.
  frame.box(mid,4.406,0,length,1.58,.158,gun)
  frame.box(mid,3.621,0,length,.182,.814,black)
  for(const f of sides){
    frame.box(mid,3.60,.41*f,length,.101,.048,metal)
    frame.box(mid,3.552,.432*f,length,.038,.037,seal)
    for(let i=0,n=Math.ceil(length/.61);i<n;i++){
      const u=left+(i+.5)*length/n
      frame.box(u,3.607,.441*f,.202,.029,.022,i%3?seal:gold)
      if(i%2===0)liftLights.lamp(u,3.555,.457*f,.352,.032,.024,0xffffff)
    }
  }
  for(const s of sides){
    const u=s<0?left+.058:right-.058
    frame.box(u,1.857,0,.108,3.716,.633,black)
    frame.box(u,1.852,0,.045,3.705,.698,metal)
    frame.shade(u,0,.743,1.382,'halo')
    for(const y of [.221,1.204,2.302,3.299]){
      frame.box(u,y,0,.16,.216,.746,gun)
      for(const f of sides)frame.tube([u,y,.369*f],[u,y,.39*f],.044,alloy)
    }
    for(const f of sides){
      for(const y of [.712,1.744,2.792])liftLights.lamp(u,y,.365*f,.054,.629,.032,0xffffff)
      frame.box(x+s*(half-.093),.065,.356*f,.116,.021,.68,black)
      frame.lamp(x+s*(half-.093),.079,.356*f,.039,.008,.64,0xffffff)
    }
  }

  // Split the steel skins around an actual hole, including on the far side.
  function armour(l,r){
    if(r-l<.01)return
    const span=r-l,center=(l+r)*.5,count=Math.ceil(span/1.28),pitch=span/count
    box(center,1.775,0,span,3.55,.338,seal)
    for(const f of sides)local(center,0,0,f<0?reverse:q(),()=>{
      for(let i=0;i<count;i++){
        const u=(i+.5)*pitch-span/2
        box(u,1.768,.184,pitch-.016,3.502,.048,metal)
        if(pitch>.43){
          panel('shieldSkin',u,1.702,.215,pitch-.144,2.133,q(),alloy)
          panel('vent',u,.339,.218,pitch-.132,.362)
          panel('filter',u,3.12,.216,pitch-.134,.406)
        }
        for(const d of sides){
          const post=u+d*(pitch/2-.046)
          box(post,1.755,.236,.074,3.432,.057,gun)
          for(const y of [.239,.798,2.572,3.271])
            tube([post,y,.264],[post,y,.286],.025,alloy)
        }
      }
    })
  }
  for(const [l,r] of [[left,x-half],[x+half,right]]){
    if(px<l||px>r)armour(l,r)
    else{
      armour(l,px-windowHalf);armour(px+windowHalf,r)
      const lower=portY-portH,upper=portY+portH
      box(px,lower/2,0,windowHalf*2,lower,.368,gun)
      box(px,(upper+3.55)/2,0,windowHalf*2,3.55-upper,.368,gun)
    }
    for(const f of sides)for(const y of [.57,2.896]){
      box((l+r)*.5,y,.254*f,r-l,.108,.047,black)
      box((l+r)*.5,y,.281*f,r-l,.054,.016,alloy)
    }
  }
  const illumination={value:1}
  const pane=observationGlass(carriage,windowHalf,illumination)
  pane.position.set(px,portY,0)
  for(const f of sides)local(px,portY,0,f<0?reverse:q(),()=>{
    const hw=windowHalf
    // Chamfered, bolted metal flange over two concentric rubber gaskets.
    function surround(d,depth,wide,col,clip){
      const a=hw+d,b=portH+d
      for(const s of sides){
        box(0,s*b,depth,2*(a-clip)+wide*.41,wide,wide,col)
        box(s*a,0,depth,wide,2*(b-clip)+wide*.41,wide,col)
        for(const k of sides)bar([s*(a-clip),k*b,depth],[s*a,k*(b-clip),depth],wide,wide,col)
      }
    }
    surround(.015,.083,.192,black,.199)
    surround(-.044,.154,.054,seal,.156)
    surround(.024,.205,.141,alloy,.177)
    surround(-.033,.271,.038,gun,.137)
    surround(.095,.262,.046,seal,.209)
    for(const s of sides){
      panel('vent',0,s<0?-1.35:1.446,.19,hw*1.75,.305)
      box(0,s*.881,.211,hw*1.977,.179,.067,metal)
      for(let k=-2;k<=2;k++){
        const v=k*(hw-.197)*.5
        tube([v,s*.881,.244],[v,s*.881,.266],.029,seal)
      }
      for(const u of [-.73,-.36,0,.36,.73]){
        tube([u*hw,s*(portH+.028),.27],[u*hw,s*(portH+.028),.294],.027,gun)
        tube([u*hw,s*(portH+.028),.293],[u*hw,s*(portH+.028),.299],.015,ivory)
      }
      for(const y of [-.391,0,.391])tube([s*(hw+.026),y,.27],[s*(hw+.026),y,.294],.026,seal)
      // Frosted collision stripes and amber corner fiducials on the glass.
      for(const k of sides){
        const u=s*(hw-.241),y=k*.434
        box(u-s*.064,y,.004,.155,.018,.003,ivory)
        box(u,y-k*.057,.004,.018,.134,.003,ivory)
        box(u-s*.061,y-k*.062,.005,.046,.046,.003,gold)
      }
      for(let j=0;j<5;j++)box(s*(hw-.197-.071*j),-.264,.005,.049,.019,.004,ivory,q(0,0,.66))
    }
  })

  // Sliding side hatch, its jambs and both sets of coupling indicators.
  box(x,(lintel+3.556)*.5,0,w+.016,3.556-lintel,.29,seal)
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
      for(let j=0;j<5;j++)status.lamp(post,.661+j*.392,f*.298,.057,.329,.024,0xffffff)
    }
  }
  for(const f of sides)local(x,0,0,f<0?reverse:q(),()=>{
    box(0,3.26,.197,w+.432,.526,.159,gun)
    box(0,3.251,.262,w+.16,.431,.127,black)
    panel('sideDoor',0,3.251,.332,1.717,.334,q(),0xffffff,true)
    for(const s of sides){
      box((half+.133)*s,3.25,.271,.231,.448,.168,metal)
      for(const y of [3.142,3.365])tube([(half+.133)*s,y,.343],[(half+.133)*s,y,.383],.052,gun)
    }
  })
  for(const f of sides)status.lamp(x,3.01,f*.281,w-.06,.038,.111,0xffffff)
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
  frame.finish();finish();door.finish();status.finish();liftLights.finish()
  const circuits=[root,carriage,leaf,signals,guides].map(group=>group.userData.setPower)
  root.userData.setPower=(powered=true)=>{
    if(illumination.value===+powered)return
    illumination.value=+powered
    for(const setPower of circuits)setPower(powered)
  }

  // Trim hidden stock inside the receiver rather than projecting it above
  // the hull or across the window. All visible trim moves with the carriage.
  const parts=[]
  carriage.traverse(mesh=>{
    if(!mesh.isMesh)return
    const position=mesh.geometry.attributes.position
    parts.push({mesh,position,rest:position.array.slice(),hatch:mesh.parent===leaf})
  })
  let progress,lift
  root.userData.update=(open,dt,atThreshold=false,repaired=false,snap=false)=>{
    const direct=snap||progress===undefined
    const next=open||repaired?(direct||atThreshold?1:advanceDoor(progress,dt,doorTime.hatch)):0
    const raised=repaired?(direct?1:advanceDoor(lift,dt,doorTime.lift)):0
    if(next===progress&&raised===lift)return
    progress=next;lift=raised
    const travel=doorTravel(progress)*(w+.097)
    leaf.position.x=x-direction*travel
    leaf.visible=progress<1
    carriage.position.y=(raisedClearance+.032)*doorTravel(lift)
    carriage.visible=lift<1
    const limit=travel-half-.079
    for(const {mesh,position,rest,hatch} of parts){
      const top=raisedClearance+.078-carriage.position.y-mesh.position.y
      for(let i=0;i<rest.length;i+=3){
        if(hatch)position.array[i]=direction*Math.max(limit,rest[i]*direction)
        position.array[i+1]=Math.min(rest[i+1],top)
      }
      position.needsUpdate=true
      mesh.geometry.boundingBox=mesh.geometry.boundingSphere=null
    }
    // Keep the main opening red while only the side passage is available.
    // Its stationary guides stay visible even after the wall retracts.
    const liftColor=lift===1?0x65ffe0:lift===0?0xff472d:warningColor(lift,doorTime.lift)
    const sideColor=lift>0?liftColor:progress===1?0x65ffe0:progress===0?0xff472d:warningColor(progress,doorTime.hatch)
    guides.userData.setLightColor(liftColor)
    signals.userData.setLightColor(sideColor)
    leaf.userData.setLightColor(progress>0?sideColor:null)
    root.userData.setLightColor(sideColor)
    root.userData.progress=progress
    root.userData.lift=lift
  }
  return root
}
