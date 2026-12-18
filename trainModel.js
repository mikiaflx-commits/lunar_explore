import * as T from 'three'
import {surfaceFinish} from './lighting.js'
import {castBox} from './station-metal.js'
import {doorTime,warningColor} from './doorMotion.js'

// Train and dock share a local datum: rails at ±1.05, contact Y=.50,
// pressure deck Y=1.30, and the south boarding seal centred on X=0.
const pi=Math.PI,half=pi/2,sides=[-1,1]
const nearBlack=0x101821,rubber=0x1e2933,iron=0x384651,slate=0x526271,steel=0x82939e,
  alloy=0xb4c2c8,white=0xe3e3d9,enamel=0xc6ccc8,orange=0xdc622a,brass=0xd69b48,
  gold=0xffbb54,ice=0x9befff,light=0xfff2d8,navy=0x254960,mint=0x60ffd3,red=0xff4827
const vec=(x,y,z)=>new T.Vector3(x,y,z)
const rot=(x=0,y=0,z=0)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z))
const plain=rot(),back=rot(0,pi),flat=rot(-half),down=rot(half),up=vec(0,1,0)
const cube=new T.BoxGeometry(),rect=new T.PlaneGeometry(),cylinders=new Map()
const glow=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
const glass=new T.MeshPhongMaterial({color:0x8cc9df,transparent:true,opacity:.126,depthWrite:false,
  specular:0xbde5f3,shininess:103,side:T.DoubleSide})
glass.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 eyeRay=normalize(vViewPosition);
    float glancing=pow(1.-abs(dot(eyeRay,normal)),3.);
    vec3 rim=inverseTransformDirection(reflect(-eyeRay,normal),viewMatrix);
    float stripe=1.-smoothstep(.001,.024,abs(rim.y-.317));
    outgoingLight+=vec3(.36,.65,.76)*(.28+glancing+stripe);
    diffuseColor.a+=.32*glancing+.12*stripe;
    #include <opaque_fragment>
  `)
}
function paintedMaterial(fill,map=null){
  const m=surfaceFinish(new T.MeshStandardMaterial({vertexColors:true,metalness:.29,roughness:.56,map}))
  if(fill){
    // Cabin bounce is tinted by the active light circuit, on top of the
    // passive metal reflections supplied by surfaceFinish.
    const grain=m.onBeforeCompile
    m.onBeforeCompile=shader=>{
      grain(shader)
      shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        totalEmissiveRadiance *= diffuseColor.rgb;
      `)
    }
  }
  return m
}
const skin=paintedMaterial(false),cabin=paintedMaterial(true)
const elements={
  west:[0,0,1024,242],east:[1024,0,1024,242],
  recorder:[0,244,1024,440],crew:[1024,244,1024,440],
  floor:[0,686,512,512],vent:[512,686,512,246],grid:[512,934,512,264],
  paint:[1024,686,512,512],fabric:[1536,686,512,512],
  hazard:[0,1200,1024,108],plate:[1024,1200,1024,108],
  fault:[0,1310,768,512],ready:[768,1310,768,512],
  icon:[1536,1310,512,512],
  auto:[0,1824,1024,224],seal:[1024,1824,1024,224]
}
let printed,instruments
function texture(canvas){
  const map=new T.CanvasTexture(canvas)
  map.anisotropy=4;map.colorSpace=T.SRGBColorSpace
  return map
}
function labels(){
  if(printed)return
  let map=null
  if(typeof document!=='undefined'){
    const sheet=document.createElement('canvas')
    sheet.width=sheet.height=2048
    const c=sheet.getContext('2d')
    const ink='#081521',pale='#e8f4f3',cool='#88e9ff',amber='#ffb459'
    const fill=(x,y,w,h,tint)=>{c.fillStyle=tint;c.fillRect(x,y,w,h)}
    const text=(s,x,y,n,color=pale,max=2048)=>{
      c.fillStyle=color;c.font='bold '+n+'px Arial,"Microsoft YaHei","Noto Sans CJK SC",sans-serif';c.fillText(s,x,y,max)
    }
    const region=(id,color,draw)=>{
      const [x,y,w,h]=elements[id]
      c.save();c.translate(x,y);c.beginPath();c.rect(0,0,w,h);c.clip()
      fill(0,0,w,h,color);draw(w,h);c.restore()
    }
    const circle=(x,y,r,col)=>{c.beginPath();c.arc(x,y,r,0,pi*2);c.fillStyle=col;c.fill()}
    function symbol(x,y,size,col){
      c.save();c.translate(x,y);c.scale(size/120,size/120)
      c.strokeStyle=col;c.lineWidth=7;c.lineJoin='round'
      c.beginPath();c.roundRect(-42,-50,84,83,16);c.stroke()
      fill(-31,-35,62,29,col)
      for(const s of sides){
        circle(s*24,16,7,col)
        c.beginPath();c.moveTo(19*s,31);c.lineTo(41*s,56);c.stroke()
      }
      fill(-33,41,66,6,col);c.restore()
    }
    for(const [i,id] of ['west','east'].entries())region(id,ink,()=>{
      const col=i?cool:amber
      fill(12,12,8,218,col);symbol(124,118,172,col)
      text(i?'回声谷站':'静海站',235,126,104,pale,706)
      text(i?'Echo Basin':'Tranquility',239,207,63,col)
      fill(785,185,187,5,'#476070');circle(i?965:789,187,12,col)
    })
    for(const [i,id] of ['recorder','crew'].entries())region(id,ink,()=>{
      const col=i?cool:amber
      fill(0,0,1024,13,col);fill(35,49,12,108,col)
      text(i?'队员名册':'黑匣子',72,135,93,pale,398)
      text(i?'CREW':'RECORDER',505,127,62,col,466)
      fill(38,188,944,3,'#345976')
      if(i){
        for(let j=0;j<6;j++){
          const x=38+j*158
          fill(x,214,141,129,'#153449');circle(x+70,256,23,'#93b7c6')
          circle(x+70,333,47,'#93b7c6');fill(x,322,141,32,'#153449')
          fill(x+15,324,111,5,col)
        }
      }else{
        for(let j=0;j<139;j++){
          const h=(.1+.9*Math.abs(Math.cos(j*.087)*Math.sin(j*3.72)))*70
          fill(40+j*6.75,277-h,4,2*h,col)
        }
      }
      text(i?'CREW MANIFEST    /    ACCESS LOG':'CABIN AUDIO    /    FLIGHT LOG',40,406,34,'#afcad9')
      for(let j=0;j<19;j++)fill(780+10*j,376,3+j%3,34,col)
    })
    let seed=47
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
    for(const id of ['floor','paint','fabric'])region(id,id==='floor'?'#586874':id==='paint'?'#b7c4c3':'#335068',()=>{
      for(let i=0;i<17000;i++)fill(rand()*512,rand()*512,rand()*6,1+rand()*3,rand()<.5?'#f7faf91c':'#07091327')
      if(id==='fabric'){
        for(let i=14;i<512;i+=42){fill(6,i,500,8,'#15223899');fill(6,i+7,500,3,'#99c4df66')}
        for(let i=0;i<512;i+=4)fill(i,0,1,512,'#091c2838')
        return
      }
      for(const col of ['#101d2880','#ecf5f760']){
        c.strokeStyle=col;c.lineWidth=4;c.beginPath();c.roundRect(14,14,484,484,20);c.stroke();c.translate(2,2)
      }
      for(let y=28;y<512;y+=452)for(let x=28;x<512;x+=452){
        circle(x,y,12,'#42515a');circle(x,y,8,'#b7c9d0');fill(x-5,y,10,3,'#233243')
      }
      if(id==='floor')for(let j=0;j<15;j++)for(let i=0;i<14;i++){
        const x=37+31*i+10*(j%2),y=46+30*j
        fill(x,y,22,6,'#2d3c47');fill(x,y+6,23,2,'#acbcca')
      }
      else{
        fill(66,69,129,34,'#374857')
        for(let k=0;k<24;k++)fill(72+k*5,74,2+k%2,23,'#d7e3e5')
        for(let k=0;k<5;k++)fill(325,345+11*k,113,6,'#344354')
      }
    })
    region('vent','#14202a',()=>{
      for(let k=0;k<14;k++){fill(6,6+k*17,500,7,'#65717a');fill(6,6+k*17,500,2,'#a3b6be')}
      for(let i=1;i<4;i++)fill(i*128,0,9,246,'#3a4652')
    })
    region('grid','#061422',()=>{
      for(let i=0;i<8;i++){
        for(let j=0;j<16;j++)fill(24+j*19,16+i*31,15,18,j<6+(i*7)%10?cool:'#17384b')
        fill(359,17+i*31,113,16,i%4?cool:amber)
      }
    })
    region('hazard','#1b252e',()=>{
      c.strokeStyle='#eeb053';c.lineWidth=41
      for(let x=0;x<=1190;x+=108){c.beginPath();c.moveTo(x,0);c.lineTo(x-98,108);c.stroke()}
    })
    region('plate','#202c36',()=>{
      fill(28,17,14,74,amber);text('PRESSURE SEAL   /   KEEP CLEAR',74,80,63,pale,910)
    })
    for(const [i,id] of ['fault','ready'].entries())region(id,i?'#061e29':'#240d10',()=>{
      const col=i?'#80ffd7':'#ff7947'
      fill(21,23,15,457,col);text('MRT   /   '+(i?'ONLINE':'STANDBY'),64,79,49,col)
      text(i?'系统在线':'等待重启',56,229,111,pale,616)
      text(i?'RAIL ONLINE':'RESET REQUIRED',65,310,54,col,625)
      fill(64,348,627,5,col)
      for(let j=0;j<14;j++)fill(65+j*45,395,34,71,i||j<3?col:'#573439')
    })
    region('icon',ink,()=>symbol(256,256,410,pale))
    for(const [i,id] of ['auto','seal'].entries())region(id,ink,()=>{
      const col=i?amber:cool
      symbol(99,111,139,col)
      text(i?'密封接驳':'自动驾驶',208,106,81)
      text(i?'PRESSURIZED LINK':'AUTOMATIC TRANSIT',213,184,54,col)
      fill(948,24,18,179,col)
    })
    map=texture(sheet)
  }
  printed=paintedMaterial(true,map)
  instruments=new T.MeshBasicMaterial({map,vertexColors:true,toneMapped:false})
}

// One indexed mesh per material and rigid body. Instanced details share the
// same geometry cache, including the chamfered pressure castings.
function batch(root){
  const batches=new Map()
  const normal=new T.Matrix3(),v=new T.Vector3(),colour=new T.Color()
  let basis=new T.Matrix4()
  function local(x,y,z,Q,fn){
    const saved=basis
    basis=basis.clone().multiply(new T.Matrix4().compose(vec(x,y,z),Q,vec(1,1,1)))
    fn()
    basis=saved
  }
  function part(g,x,y,z,w,h,d,col,Q=plain,mat=skin,key){
    const m=new T.Matrix4().compose(vec(x,y,z),Q,vec(w,h,d)).premultiply(basis)
    normal.getNormalMatrix(m);colour.set(col)
    if(!batches.has(mat))batches.set(mat,{p:[],n:[],i:[],c:[],uv:[]})
    const b=batches.get(mat),base=b.p.length/3
    const {position,normal:N,uv}=g.attributes
    for(let i=0;i<position.count;i++){
      v.fromBufferAttribute(position,i).applyMatrix4(m);b.p.push(v.x,v.y,v.z)
      v.fromBufferAttribute(N,i).applyMatrix3(normal).normalize();b.n.push(v.x,v.y,v.z)
      b.c.push(colour.r,colour.g,colour.b)
      if(uv&&key){
        const [a,t,W,H]=elements[key]||[0,0,2048,2048]
        b.uv.push((a+1+(W-2)*uv.getX(i))/2048,1-(t+1+(H-2)*(1-uv.getY(i)))/2048)
      }
    }
    if(g.index)for(const i of g.index.array)b.i.push(base+i)
    else for(let i=0;i<position.count;i++)b.i.push(base+i)
  }
  function box(x,y,z,w,h,d,col,Q=plain,mat=skin){
    part(Math.min(w,h,d)>.105&&w*h*d>.096?castBox(w,h,d):cube,x,y,z,w,h,d,col,Q,mat)
  }
  function panel(key,x,y,z,w,h,Q=plain,mat=printed,col=0xffffff){part(rect,x,y,z,w,h,1,col,Q,mat,key)}
  function bar(a,b,w,d,col,n=0,mat=skin){
    const start=vec(...a),end=vec(...b),delta=end.clone().sub(start),len=delta.length()
    if(n&&!cylinders.has(n))cylinders.set(n,new T.CylinderGeometry(1,1,1,n))
    part(n?cylinders.get(n):cube,...start.lerp(end,.5).toArray(),w,len,d,col,new T.Quaternion().setFromUnitVectors(up,delta.normalize()),mat)
  }
  const pipe=(a,b,r,col,n=8,mat=skin)=>bar(a,b,r,r,col,n,mat)
  function hose(points,r,col){
    const tube=new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>vec(...p))),11,r,5,false)
    part(tube,0,0,0,1,1,1,col);tube.dispose()
  }
  function finish(){
    for(const [mat,b] of batches){
      const g=new T.BufferGeometry()
      for(const [key,list,n] of [['position',b.p,3],['normal',b.n,3],['color',b.c,3],['uv',b.uv,2]])
        if(list.length)g.setAttribute(key,new T.Float32BufferAttribute(list,n))
      g.setIndex(b.i)
      const mesh=new T.Mesh(g,mat)
      mesh.castShadow=mat===skin
      mesh.receiveShadow=mat===skin||mat===printed||mat===cabin
      if(mat===glass)mesh.userData.glass=true
      root.add(mesh)
    }
    batches.clear()
  }
  return {local,box,bar,pipe,hose,panel,finish}
}

const group=(parent,x=0,y=0,z=0)=>{
  const out=new T.Group()
  out.position.set(x,y,z)
  parent?.add(out)
  return out
}
const signal=()=>new T.MeshBasicMaterial({name:'Docking signal',toneMapped:false,vertexColors:true})
function dockingSignal(powered,restarted,progress,standby){
  if(!powered)return nearBlack
  if(!restarted)return red
  if(progress===1)return mint
  return progress>0?warningColor(progress,doorTime.platform):standby
}

// Mesh batches share the atlas, but the car and each terminal have separate
// electrical feeds. Never tint a material still used by the other station.
function electricalFeed(root,ticker){
  const strips=glow.clone(),screens=instruments.clone()
  const metal=paintedMaterial(true),panels=paintedMaterial(true,printed.map)
  strips.name='Rail lighting'
  screens.name='Rail displays'
  root.traverse(mesh=>{
    if(mesh.material===glow)mesh.material=strips
    else if(mesh.material===instruments)mesh.material=screens
    else if(mesh.material===cabin)mesh.material=metal
    else if(mesh.material===printed)mesh.material=panels
  })
  let last
  return (powered,online)=>{
    const mode=!powered?0:online?2:1
    if(mode===last)return
    last=mode
    if(strips.vertexColors!==online){
      strips.vertexColors=online
      strips.needsUpdate=true
    }
    strips.color.setHex(!powered?nearBlack:online?0xffffff:red)
    screens.color.setHex(!powered?0:online?0xffffff:0xff5848)
    if(ticker&&ticker!==instruments)ticker.color.copy(screens.color)
    if(!powered)metal.emissive.setRGB(0,0,0)
    else if(online)metal.emissive.setRGB(.23,.284,.326)
    else metal.emissive.setRGB(.57,.023,.012)
    panels.emissive.copy(metal.emissive)
  }
}
const ease=v=>{const q=T.MathUtils.clamp(v,0,1);return q*q*(3-2*q)}

// Paired plug doors retract along the exterior tracks. The small panes are
// transparent through both skins; the frame seals stay on the doorway.
function plugDoors(root,a,base,z,lamps,train=false){
  const leaves=[]
  for(const s of sides){
    const leaf=group(root,0,base,z)
    const d=batch(leaf)
    d.box(0,.527,0,1.238,1.049,.087,enamel)
    d.box(0,2.397,0,1.238,.72,.087,enamel)
    for(const k of sides)d.box(k*.464,1.547,0,.316,1.02,.087,white)
    for(const k of sides){
      const face=k>0?plain:back
      d.box(0,.575,k*.048,1.073,.68,.027,iron)
      d.panel('paint',0,.579,k*.065,.939,.545,face)
      d.panel('hazard',0,.142,k*.052,1.099,.12,face)
      d.box(0,2.296,.057*k,1.217,.118,.042,train?orange:brass)
      d.panel('plate',0,2.535,k*.049,.886,.094,face)
      d.box(-s*.586,1.367,.051*k,.067,2.719,.049,nearBlack)
      for(const f of sides){
        d.box(f*.338,1.551,k*.036,.087,1.13,.065,rubber)
        d.box(0,1.551+f*.533,k*.03,.726,.083,.066,rubber)
        d.box(f*.34,1.549,.069*k,.026,1.072,.018,steel)
      }
    }
    d.panel('glass',0,1.551,0,.63,1.043,plain,glass)
    d.finish()
    leaves.push(leaf)
    const post=s*1.342
    a.box(post,base+1.383,z-.126,.213,2.784,.214,rubber)
    for(const y of [.43,1.397,2.356])a.box(post,base+y,z-.239,.047,.697,.021,0xffffff,plain,lamps)
  }
  a.box(0,base+2.826,z-.065,5.061,.142,.212,iron)
  return fraction=>{
    const q=ease(fraction)
    leaves.forEach((leaf,i)=>{leaf.position.x=sides[i]*(.619+1.276*q)})
  }
}

function bogies(root,a){
  const wheels=[]
  for(const s of sides){
    const center=s*6.64
    a.box(center,.954,0,4.269,.38,1.858,nearBlack)
    for(const k of sides){
      const x=center+1.372*k
      const wheel=group(root,x,.858,0),b=batch(wheel)
      wheels.push(wheel)
      b.pipe([0,0,-1.194],[0,0,1.194],.124,iron,10)
      for(const f of sides){
        for(const [near,far,r,c] of [[.92,.973,.392,rubber],[.968,1.15,.358,steel],[1.146,1.187,.299,iron],[1.184,1.216,.17,alloy],[1.212,1.263,.104,orange]])
          b.pipe([0,0,f*near],[0,0,f*far],r,c,20)
        for(let i=0;i<6;i++){
          const v=i*pi/3
          b.box(Math.sin(v)*.217,Math.cos(v)*.217,f*1.197,.055,.084,.026,rubber,rot(0,0,-v))
        }
        a.box(x,.855,f*1.392,.407,.291,.156,iron)
        a.pipe([x,.857,f*1.269],[x,.857,f*1.518],.128,steel,10)
        a.box(x+.258*k,.87,f*1.364,.22,.332,.175,rubber)
      }
      b.finish()
    }
    for(const f of sides){
      a.box(center,1.028,f*1.396,3.956,.184,.221,rubber)
      for(const k of sides){
        const x=center+.703*k
        a.pipe([x,.661,f*1.358],[x,1.098,f*1.358],.12,iron)
        for(let i=0;i<4;i++)a.pipe([x,.712+i*.073,f*1.358],[x,.75+i*.073,f*1.358],.169,steel)
        a.bar([x*1.018,.762,f*1.405],[x+.608*k,1.107,f*1.407],.083,.093,brass)
      }
      a.box(center,.83,f*1.333,1.344,.303,.289,iron)
      a.panel('vent',center,.852,1.482*f,1.142,.212,f>0?plain:back)
    }
  }
  return wheels
}

// Both ends carry the same autonomous controls, with a different archive
// at each end. Local +Z points out of the train through the driving glass.
function cab(a,s,lamps){
  const {box,panel,bar,pipe,local}=a
  local(0,0,0,rot(0,s*half),()=>{
    box(0,1.533,9.745,3.731,.689,2.015,enamel)
    box(0,2.033,9.897,3.683,.472,1.717,white)
    box(0,1.835,10.733,3.51,.228,.241,orange)
    box(0,1.34,10.756,3.519,.386,.293,rubber)
    box(0,1.044,10.453,3.046,.332,.537,iron)
    box(0,1.127,10.867,1.019,.414,.252,nearBlack)
    panel('hazard',0,1.11,10.997,.86,.152)
    box(0,2.253,10.351,3.552,.134,.867,nearBlack)
    // Raked windscreen and broad visor, with no solid cap behind the glass.
    const slant=-.35
    panel('glass',0,3.136,10.386,3.311,1.844,rot(slant),glass)
    box(0,4.098,9.754,3.667,.434,1.058,iron)
    box(0,4.352,9.63,3.397,.263,1.241,white)
    box(0,4.047,10.303,2.003,.29,.082,nearBlack)
    panel('auto',0,4.061,10.352,1.473,.245,plain,instruments)
    for(const [y,z] of [[2.296,10.707],[3.943,10.068]]){
      box(0,y,z,3.489,.141,.184,rubber,rot(slant))
      box(0,y,z+.082,3.388,.067,.082,steel,rot(slant))
    }
    for(const k of sides){
      const u=k*1.664
      box(u,3.111,10.399,.19,1.884,.26,rubber,rot(slant))
      box(u+k*.082,3.11,10.416,.067,1.889,.27,alloy,rot(slant))
      box(k*1.793,3.093,9.621,.179,1.85,.822,iron)
      // Sealed cheek plates taper towards the windscreen.
      for(let j=0;j<6;j++){
        const y=2.395+j*.278,d=(3.949-y)*.365+.124
        box(k*1.751,y,9.964+d*.5,.113,.284,d,j===0?orange:steel)
      }
      box(k*1.214,2.041,10.8,.912,.322,.194,nearBlack)
      for(let j=0;j<3;j++){
        const v=k*(.997+j*.223)
        pipe([v,2.031,10.885],[v,2.031,10.926],.094,steel,12)
        pipe([v,2.031,10.924],[v,2.031,10.949],.075,j===2?gold:light,12,glow)
      }
      box(k*1.404,1.364,10.904,.493,.138,.066,0xffffff,plain,lamps)
      box(k*1.33,4.307,10.224,.563,.087,.051,ice,plain,glow)
      box(k*1.563,1.473,9.676,.495,.856,2.023,steel)
      panel('vent',k*1.816,1.636,9.79,1.013,.3,rot(0,k*half))
      bar([k*1.688,2.157,9.529],[k*1.402,2.495,10.473],.077,.073,rubber)
    }
    // Sloping control desk below eye level, with flush readers and handrails.
    box(0,1.668,8.922,3.383,.753,.686,rubber,plain,cabin)
    box(0,2.012,8.911,3.581,.171,.835,slate,plain,cabin)
    box(0,2.136,9.177,3.27,.21,.392,iron,plain,cabin)
    for(const k of sides){
      panel('vent',k*.947,1.685,8.573,1.085,.385,back)
      pipe([k*1.496,1.446,8.485],[k*1.496,2.182,8.485],.048,brass)
      for(const y of [1.465,2.146])pipe([k*1.497,y,8.437],[k*1.497,y,8.726],.057,iron)
      local(k*1.104,2.164,8.791,rot(.52,pi,0),()=>{
        box(0,0,0,.737,.407,.123,rubber,plain,cabin)
        panel('grid',0,0,.067,.631,.315,plain,instruments)
      })
      for(let j=0;j<6;j++)box(k*(.819+j*.112),2.052,8.512,.067,.043,.034,j<2?orange:ice,plain,glow)
    }
    local(0,2.258,8.659,rot(.19,pi,0),()=>{
      box(0,0,0,1.52,.712,.155,nearBlack,plain,cabin)
      box(0,0,.079,1.471,.659,.036,steel,plain,cabin)
      box(0,0,.101,1.42,.629,.024,nearBlack,plain,cabin)
      panel(s>0?'crew':'recorder',0,0,.118,1.369,.588,plain,instruments)
      for(const k of sides)box(k*.733,0,.132,.026,.375,.027,s>0?ice:gold,plain,glow)
    })
  })
}

function ticker(){
  if(typeof document==='undefined')return {mat:instruments,draw(){}}
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=148
  const map=texture(canvas),c=canvas.getContext('2d')
  const mat=new T.MeshBasicMaterial({map,toneMapped:false})
  let prior
  function draw(zone,speed,online){
    const kph=Math.round(Math.abs(speed)*3.6),key=[zone,kph,online].join('/')
    if(key===prior)return
    prior=key
    const col=online?'#82ffe3':'#ff9858'
    c.fillStyle='#04101c';c.fillRect(0,0,1024,148)
    c.fillStyle=col;c.fillRect(14,14,8,119)
    c.font='bold 58px "Noto Sans CJK SC",sans-serif'
    c.fillText(!online?'等待重启':zone?'回声谷站':'静海站',42,74)
    c.font='bold 32px Arial,sans-serif'
    c.fillText(!online?'RESET REQUIRED':zone?'ECHO BASIN':'TRANQUILITY',45,122)
    c.fillStyle='#cfd9e2';c.fillRect(416,73,234,4)
    for(const x of [416,650]){c.beginPath();c.arc(x,75,11,0,pi*2);c.fill()}
    c.fillStyle=col;c.beginPath();c.arc(zone?650:416,75,17,0,pi*2);c.fill()
    c.font='bold 71px monospace';c.textAlign='right';c.fillText(kph+' km/h',991,100)
    c.textAlign='left';map.needsUpdate=true
  }
  return {mat,draw}
}

// Recessed passenger bays. Jump seats stay folded against the pressure hull
// so that a suited passenger has a continuous 2.6 m wide walking space.
function windowBay(a,x,w,index){
  const {box,panel,pipe,bar}=a
  box(x,1.662,1.81,w,1.137,.247,white)
  box(x,2.013,1.943,w,.213,.069,orange)
  box(x,2.201,1.835,w,.136,.261,nearBlack)
  box(x,3.895,1.825,w,.403,.248,iron)
  box(x,4.127,1.779,w,.154,.265,enamel)
  box(x,3.818,1.963,w,.064,.045,ice,plain,glow)
  panel('glass',x,2.999,1.801,w-.116,1.547,plain,glass)
  // Interior and exterior neoprene frame, with clipped corners.
  for(const k of sides)box(x,2.981+.735*k,1.779,w-.224,.069,.175,rubber)
  for(const d of sides){
    const u=x+(w/2-.122)*d
    box(u,2.994,1.831,.124,1.537,.192,rubber)
    box(u-d*.06,2.994,1.79,.051,1.481,.102,steel)
    for(const k of sides){
      const y=2.988+.734*k
      bar([u, y-.177*k,1.792],[u-d*.208,y,1.792],.115,.162,nearBlack)
    }
    pipe([u,2.208,1.609],[u,2.206,1.747],.038,steel)
    box(u,2.193,1.591,.048,.115,.132,brass)
    box(u,3.682,1.736,.049,.148,.021,gold,plain,glow)
  }
  box(x,2.173,1.701,w-.141,.096,.259,steel,plain,cabin)
  pipe([x-w/2+.1,2.263,1.563],[x+w/2-.1,2.263,1.563],.033,brass)
  box(x,3.893,1.671,w-.07,.241,.138,rubber,plain,cabin)
  panel('vent',x,3.886,1.596,w-.294,.141,back)
  box(x,1.691,1.687,w-.106,.764,.123,iron,plain,cabin)
  if(index===1){
    for(let k=-1;k<=1;k++){
      const u=x+k*.673
      box(u,1.739,1.6,.622,.709,.14,rubber,plain,cabin)
      box(u,1.787,1.502,.539,.539,.093,navy,plain,cabin)
      panel('fabric',u,1.786,1.451,.506,.479,back)
      box(u-.109,1.782,1.434,.081,.509,.019,orange,plain,cabin)
      box(u-.109,1.557,1.409,.127,.112,.032,steel,plain,cabin)
      pipe([u-.27,1.444,1.49],[u+.27,1.444,1.49],.055,alloy)
    }
    panel('hazard',x,1.307,1.941,w-.24,.189)
  }else{
    for(const d of sides){
      const u=x+d*.538
      box(u,1.734,1.623,1.039,.642,.083,slate,plain,cabin)
      panel('paint',u,1.774,1.573,.938,.486,back)
      box(u,1.866,1.56,.372,.082,.042,rubber,plain,cabin)
      pipe([u-.136,1.867,1.527],[u+.136,1.867,1.527],.017,alloy)
    }
    panel(index===0?'auto':'vent',x,1.57,1.941,w-.444,.412,plain,index===0?instruments:printed)
  }
  box(x,1.355,1.619,w-.118,.07,.076,ice,plain,glow)
}

export function makeTrain(){
  labels()
  const root=group(),a=batch(root),lamp=signal(),info=ticker()
  root.name='Automatic lunar train'
  const {box,pipe,bar,panel,local,hose}=a
  const wheels=bogies(root,a)
  box(0,1.199,0,18.67,.173,3.749,rubber)
  box(0,1.289,0,18.19,.019,3.542,iron,plain,cabin)
  for(let j=-8;j<=8;j++){
    for(let k=-1;k<=1;k++)panel('floor',j*1.018,1.30,k*1.119,1.012,1.113,flat)
    if(j%2===0)for(const f of sides){
      box(j*1.018,1.302,.955*f,.245,.003,.061,nearBlack)
      box(j*1.018,1.305,.955*f,.132,.002,.038,ice,plain,glow)
    }
  }
  for(const s of sides){
    box(0,1.302,1.107*s,17.359,.004,.042,brass,plain,cabin)
    box(0,1.303,1.154*s,17.359,.004,.036,rubber,plain,cabin)
    box(0,.945,1.043*s,8.52,.358,.868,iron)
    box(0,.914,1.463*s,8.271,.1,.098,brass)
    for(let j=-3;j<=3;j++)box(j*1.179,.934,1.503*s,.13,.396,.115,nearBlack)
    pipe([-4.122,.797,.355*s],[4.122,.797,.355*s],.092,alloy)
    cab(a,s,lamp)
  }
  const pitch=2.60
  for(const f of sides)local(0,0,0,f>0?plain:back,()=>{
    for(const s of sides){
      for(let i=0;i<3;i++)windowBay(a,s*(1.445+pitch*(i+.5)),pitch,i)
      for(let i=0;i<=3;i++){
        const x=s*(1.445+pitch*i)
        box(x,2.949,1.822,.163,2.4,.266,enamel)
        box(x,2.918,1.936,.092,2.425,.106,rubber)
        box(x,2.916,1.675,.194,1.882,.145,iron,plain,cabin)
        box(x,3.682,1.574,.126,.203,.1,steel,plain,cabin)
        box(x,2.252,1.574,.128,.182,.115,steel,plain,cabin)
        pipe([x,2.218,1.504],[x,3.697,1.504],.037,brass)
        for(const y of [2.287,3.66])pipe([x,y-.066,1.509],[x,y+.064,1.509],.056,rubber)
        box(x,3.798,1.548,.085,.086,.047,0xffffff,plain,lamp)
        bar([x,3.807,1.74],[x,4.339,1.196],.184,.156,alloy,0,cabin)
      }
    }
    if(f<0)windowBay(a,0,2.89,0)
    else{
      box(0,4.143,1.84,3.018,.24,.212,white)
      panel('plate',0,4.135,1.955,1.852,.163,plain,instruments)
      box(0,1.195,1.758,2.967,.188,.476,steel)
      panel('hazard',0,1.298,1.754,2.411,.426,flat)
    }
    // A compact passenger display at each end and above the plug doors.
    for(const x of [-6.682,0,6.682]){
      box(x,4.086,1.539,2.571,.454,.119,rubber,plain,cabin)
      panel('ticker',x,4.084,1.469,2.46,.349,back,info.mat)
    }
    box(0,4.305,1.478,18.923,.147,.751,iron,rot(.565))
    box(0,4.217,1.269,18.732,.068,.433,enamel,rot(.565),cabin)
    for(let k=-3;k<=3;k++){
      box(k*2.594,4.173,1.188,2.343,.034,.09,light,rot(.565),glow)
      box(k*2.594,4.331,.628,2.432,.062,.138,ice,plain,glow)
      panel('vent',k*2.594,4.302,.936,2.125,.182,down)
    }
    pipe([-8.685,4.068,1.143],[8.685,4.068,1.143],.036,brass)
    for(let k=-4;k<=4;k++){
      const x=k*2.068
      pipe([x,4.073,1.143],[x,4.42,1.143],.045,rubber)
      pipe([x-.087,4.071,1.143],[x+.087,4.071,1.143],.056,alloy)
    }
    box(0,4.249,1.826,18.293,.416,.188,enamel,rot(-.596))
    box(0,4.507,1.555,18.353,.104,.642,steel,rot(.513))
    for(let k=-4;k<=4;k++){
      const x=k*1.982
      box(x,4.484,1.642,.128,.147,.529,rubber,rot(.513))
      box(x,4.415,1.792,.079,.078,.322,orange,rot(.513))
    }
  })
  box(0,4.472,0,19.41,.205,2.702,enamel)
  for(let i=-4;i<=4;i++){
    panel('paint',i*2.02,4.363,0,2.007,1.247,down)
    box(i*2.02,4.327,0,.141,.076,2.165,iron,plain,cabin)
    if(i%2===0)panel('vent',i*2.02,4.278,0,.842,.527,down)
  }
  for(const x of [-7.316,0,7.316]){
    box(x,4.669,0,3.739,.267,2.437,iron)
    box(x,4.897,0,3.403,.289,2.21,white)
    for(const d of sides){
      const u=x+.822*d
      pipe([u,5.026,0],[u,5.089,0],.727,steel,20)
      pipe([u,5.084,0],[u,5.104,0],.647,rubber,20)
      for(let j=-3;j<=3;j++)box(u,5.121,j*.156,1.211-.05*j*j,.039,.086,steel)
      for(const s of sides)panel('vent',u,4.892,s*1.111,1.429,.198,s>0?plain:back)
    }
  }
  for(const s of sides){
    const x=3.588*s
    box(x,4.723,0,2.907,.281,1.652,slate)
    for(let i=-2;i<=2;i++)box(x,4.892,i*.28,2.48,.115,.164,alloy)
    for(const f of sides){
      hose([[x-1.879,4.647,f*.86],[x-1.351,4.846,f*1.035],[x+1.354,4.846,f*1.039],[x+1.897,4.656,f*.866]],.081,f>0?brass:iron)
      for(const y of [-.982,.982])box(x+y,4.777,f*1.002,.107,.453,.312,nearBlack)
      box(s*9.048,4.683,f*.95,.392,.244,.27,iron)
      box(s*9.048,4.856,f*.95,.296,.13,.203,gold,plain,glow)
    }
  }
  const doors=plugDoors(root,a,1.30,1.918,lamp,true)
  a.finish()
  const feed=electricalFeed(root,info.mat)
  // Use displacement when available to avoid accumulating phase error on
  // low frame rates. Integrating speed is also supported in isolated scenes.
  let last,lastX,angle=0
  root.userData.update=({door=0,repaired=false,powered=true,restarted=repaired,speed=0,time=0,zone=0,arrived=true}={})=>{
    const dt=last==null?0:T.MathUtils.clamp(time-last,0,.35)
    const dx=lastX==null?0:root.position.x-lastX
    last=time
    lastX=root.position.x
    angle=(angle-(dx||speed*dt)/.358)%(pi*2)
    for(const wheel of wheels)wheel.rotation.z=angle
    doors(door)
    feed(powered,powered&&restarted)
    lamp.color.setHex(dockingSignal(powered,restarted,door,arrived?red:ice))
    if(powered)info.draw(zone,speed,restarted)
  }
  root.userData.update({powered:false})
  return root
}

// Service case on the apron. Offline the cabinet hangs open and the severed
// supply pair dangles below it. Repairs replace the cartridge and close it.
function serviceCase(root,a){
  const x=-1.983
  a.box(x,1.568,9.69,1.16,1.493,.415,rubber)
  a.box(x,1.79,9.895,1.096,.823,.124,alloy)
  a.box(x,1.793,9.948,1.017,.716,.083,nearBlack)
  a.box(x,1.098,9.851,.967,.473,.153,iron)
  for(const sign of sides)a.pipe([x+sign*.548,.875,9.801],[x+sign*.548,2.321,9.801],.031,brass)
  for(let j=-2;j<=2;j++)a.box(x+j*.179,1.122,9.933,.136,.266,.039,j===1?orange:steel)
  const variants=[false,true].map(repaired=>{
    const section=group(root),b=batch(section)
    b.panel(repaired?'ready':'fault',x,1.791,9.994,.964,.644,plain,instruments)
    if(repaired){
      b.box(x,1.121,9.94,1.011,.403,.085,enamel)
      b.panel('plate',x,1.146,9.991,.879,.118)
      b.box(x,.927,9.929,.719,.041,.052,mint,plain,glow)
    }else{
      const split=x-.862
      b.box(split,1.006,9.846,.53,.883,.094,slate,rot(.009,.055,.31))
      b.panel('hazard',split,1.016,9.912,.429,.102,rot(0,0,.31))
      for(let k=0;k<3;k++){
        const u=x+(k-1)*.218,h=.826-.139*k
        b.hose([[u,1.147,9.963],[u+.083,.943,9.953],[u-.055,h,9.93],[u-.149,h-.191,9.949]],.026,k===1?orange:nearBlack)
        b.pipe([u-.149,h-.191,9.949],[u-.186,h-.277,9.971],.016,brass)
      }
      b.box(x+.134,1.071,9.976,.21,.063,.034,red,plain,glow)
    }
    b.finish()
    return section
  })
  return repaired=>{variants[0].visible=!repaired;variants[1].visible=repaired}
}

function connector(root,a,name,col,lamps){
  const {box,pipe,bar,panel,hose}=a
  // Outside at ground height, inside at railcar height. Stairs rise inside
  // the pressurized vestibule, with paired stainless grab rails.
  box(0,.001,8.952,3.617,.057,2.054,iron)
  for(let i=0;i<10;i++){
    const h=.029+(i+1)*.1271,z=9.414-i*.342
    box(0,h/2,z,2.815,h,.351,iron)
    panel('floor',0,h+.002,z,2.706,.329,flat)
    box(0,h-.016,z+.172,2.74,.034,.018,brass)
    for(const s of sides)box(s*1.168,h+.006,z+.06,.064,.012,.15,ice,plain,glow)
  }
  box(0,1.192,4.111,2.811,.207,4.175,steel)
  for(let j=0;j<4;j++)panel('floor',0,1.3,2.559+1.038*j,2.687,1.021,flat)
  box(0,4.482,5.903,3.577,.391,7.68,iron)
  for(const s of sides){
    const x=s*1.606
    box(x,1.025,5.889,.341,2.069,7.307,enamel)
    box(x,4.066,5.889,.331,.6,7.308,white)
    panel('glass',x,2.889,5.891,7.273,1.799,rot(0,s*half),glass)
    for(const z of [2.333,4.046,5.761,7.477,9.23]){
      box(x,2.785,z,.453,2.311,.191,rubber)
      box(s*1.386,2.728,z,.079,1.485,.069,steel)
      bar([s*1.533,3.856,z],[s*1.031,4.36,z],.181,.166,steel)
      box(s*1.132,4.242,z,.13,.064,1.533,light,plain,glow)
    }
    for(const y of [2.112,3.723])box(x,y,5.889,.329,.119,7.306,rubber)
    pipe([1.301*s,1.019,9.426],[1.301*s,2.246,6.224],.035,brass)
    pipe([1.301*s,2.246,6.224],[1.301*s,2.246,2.46],.036,brass)
    for(const z of [6.199,7.866,9.292]){
      const y=2.25-(z-6.188)*.386
      pipe([s*1.301,y,z],[s*1.576,y,z],.039,iron)
    }
    for(let j=0;j<4;j++){
      const z=2.205+j*.114
      box(1.552*s,2.857,z,.369,3.169,.073,j%2?steel:rubber)
      box(.79*s,4.385,z,1.599,.274,.077,j%2?rubber:alloy)
    }
    // Forecourt door jambs and illuminated seal witnesses.
    box(1.995*s,1.623,9.437,1.428,3.413,.546,iron)
    box(2.586*s,1.532,9.711,.243,3.218,.357,enamel)
    box(2.604*s,1.516,9.906,.087,2.768,.051,0xffffff,plain,lamps)
    box(1.332*s,1.384,9.788,.139,2.789,.294,steel)
    box(1.323*s,1.367,9.944,.062,2.333,.039,0xffffff,plain,lamps)
    for(const y of [.231,2.599])box(1.973*s,y,9.734,1.153,.171,.159,col)
    box(2.743*s,.347,9.414,.647,.873,.799,rubber)
    bar([2.709*s,.351,9.476],[2.179*s,3.396,8.741],.293,.277,steel)
    box(2.375*s,3.912,9.398,.765,1.613,.479,col)
    for(const y of [3.029,3.495,3.964])box(2.582*s,y,9.739,.166,.237,.318,light,plain,glow)
    hose([[s*2.307,4.608,9.406],[s*2.644,4.679,8.611],[s*1.96,4.346,6.144],[s*1.611,4.269,3.674]],.098,iron)
  }
  box(0,3.738,9.385,5.213,1.767,.644,slate)
  box(0,3.639,9.715,4.697,1.284,.268,nearBlack)
  panel(name,0,3.641,9.855,4.472,1.066,plain,instruments)
  box(0,2.923,9.789,2.456,.062,.132,0xffffff,plain,lamps)
  box(0,4.394,9.362,5.62,.226,1.035,enamel)
  box(0,4.547,9.358,5.758,.099,1.062,col)
  box(2.028,1.666,9.821,.947,1.294,.203,nearBlack)
  panel('icon',2.029,1.813,9.931,.775,.762,plain,instruments)
  panel('seal',2.029,1.21,9.937,.921,.216,plain,instruments)
  for(let i=0;i<4;i++){
    const z=3.188+i*1.608
    box(0,4.216,z,2.681,.132,.367,iron)
    box(0,4.151,z,1.723,.042,.146,light,plain,glow)
    box(0,4.779,z,3.806,.243,.202,steel)
    panel('vent',0,4.697,z+.75,2.428,1.119,flat)
  }
  return plugDoors(root,a,.024,9.823,lamps)
}

export function makePlatform(zone=0){
  labels()
  const root=group(),a=batch(root),lamps=signal()
  const name=zone?'east':'west',col=zone?0x339db5:orange
  root.name=zone?'Echo Basin • 回声谷站':'Tranquility • 静海站'
  const {box,bar,pipe,hose,panel}=a
  const door=connector(root,a,name,col,lamps)
  const service=serviceCase(root,a)
  for(const s of sides){
    const mid=9.741*s
    // Open service platform. Keep the pressure car visible between the
    // stanchions instead of hiding the entire train behind a terminal wall.
    box(mid,.987,4.454,16.376,.564,4.434,iron)
    box(mid,1.198,4.448,16.383,.196,4.597,steel)
    box(mid,1.266,2.203,16.361,.115,.138,col)
    box(mid,1.257,6.743,16.34,.099,.077,ice,plain,glow)
    for(let j=0;j<10;j++){
      const x=s*(2.374+j*1.635)
      for(const f of sides)panel('floor',x,1.301,4.439+f*1.124,1.614,2.227,flat)
      panel('hazard',x,1.306,2.483,1.608,.196,flat)
      box(x,.868,6.682,1.57,.478,.166,enamel)
      panel('vent',x,.868,6.78,1.316,.276)
      pipe([x,1.287,6.619],[x,2.43,6.619],.046,steel)
      pipe([x,2.31,6.619],[x,2.451,6.619],.058,brass)
    }
    for(const y of [1.795,2.409])pipe([s*1.838,y,6.621],[s*17.811,y,6.621],.041,y>2?brass:steel)
    for(const x of [3.632,7.826,11.959,16.284]){
      box(s*x,.257,4.526,.53,.987,3.803,slate)
      box(s*x,.137,4.537,1.429,.319,4.109,rubber)
      bar([s*x,.195,6.242],[s*(x-1.303),.827,6.242],.17,.26,alloy)
      bar([s*x,.195,6.242],[s*(x+1.303),.827,6.242],.17,.26,alloy)
    }
    // Two utility boxes at the stairs, with insulated plugs and a hose loom.
    for(let j=0;j<2;j++){
      const x=s*(4.211+j*1.424)
      box(x,.869,7.341,1.264,1.854,1.123,iron)
      box(x,.915,7.914,1.079,1.31,.099,enamel)
      panel('vent',x,1.218,7.971,.866,.461)
      panel('plate',x,.684,7.975,.849,.121)
      box(x,1.835,7.345,1.342,.115,1.137,col)
      hose([[x,1.678,7.942],[x-s*.546,1.467,8.143],[x-s*.793,.315,8.264],[x-s*1.074,.143,8.734]],.055,rubber)
    }
    for(let k=0;k<3;k++){
      const x=s*(6.761+.318*k)
      pipe([x,.316,7.283],[x,1.294,7.283],.122,alloy)
      pipe([x,1.183,7.279],[x,1.266,7.279],.144,col)
    }
    // A slim backboard at window height can be read from the moving cab.
    box(8.027*s,2.997,-3.457,5.379,1.32,.233,iron)
    panel(name,8.027*s,3.002,-3.333,5.115,1.16,plain,instruments)
    for(const d of sides){
      box(8.027*s+1.941*d,1.247,-3.461,.257,2.76,.392,steel)
      box(8.027*s+1.941*d,.274,-3.461,.566,.659,.66,rubber)
    }
    // Triangulated overhead service gantries. Lowest structure over a rail
    // is 5.91 m, leaving the roof radiators clear in either travel direction.
    for(const distance of [4.47,11.79,16.91]){
      const x=distance*s
      for(const f of sides){
        const z=f<0?-3.293:5.819
        box(x,3.391,z,.438,6.966,.467,steel)
        box(x,3.484,z+.261,.287,5.543,.079,rubber)
        box(x,3.578,z+.309,.073,5.186,.037,ice,plain,glow)
        box(x,1.407,z,.671,2.806,.732,iron)
        box(x,2.835,z,.724,.347,.783,col)
        box(x,.283,z,.976,.813,1.018,iron)
        for(const d of sides)bar([x+d*.645,1.438,z],[x,3.117,z],.159,.163,steel)
        bar([x,4.511,z],[x,6.237,z-f*.947],.203,.246,alloy)
        box(x,6.982,z,.709,.487,.754,iron)
        box(x,7.274,z,.276,.183,.282,0xffffff,plain,lamps)
      }
      box(x,6.284,1.283,.394,.313,9.613,iron)
      box(x,6.981,1.278,.279,.192,9.654,alloy)
      for(let j=0;j<13;j++){
        const z=-3.336+j*.711
        bar([x,j%2?6.98:6.293,z],[x,j%2?6.293:6.98,z+.711],.112,.118,j%2?steel:enamel)
      }
      for(const z of [-2.015,1.711,4.328])box(x,6.067,z,.396,.111,1.652,light,plain,glow)
    }
    box(mid,6.972,5.89,16.308,.373,.556,enamel)
    box(mid,6.878,6.214,16.308,.231,.153,col)
    box(mid,6.711,6.111,16.259,.076,.243,light,plain,glow)
    for(let i=0;i<5;i++){
      const x=s*(3.277+i*3.252)
      box(x,6.934,4.427,3.196,.162,2.713,slate,rot(.16))
      panel('vent',x,7.042,4.403,3.059,2.331,rot(-half+.16))
    }
    for(const z of [-3.351,3.013]){
      pipe([s*1.582,6.928,z],[s*17.748,6.928,z],.095,steel)
      pipe([s*1.582,6.644,z],[s*17.748,6.644,z],.066,col)
    }
  }
  box(0,6.96,5.871,3.218,.401,.569,iron)
  for(const z of [-3.351,3.013])box(0,6.749,z,3.398,.466,.253,iron)
  // A tower at the outer end of each terminus marks the approach in vacuum.
  const tower=zone?15.638:-15.638
  box(tower,4.225,4.214,.663,8.643,.851,iron)
  box(tower,8.469,4.286,3.418,3.511,.763,slate)
  for(const s of sides)panel('icon',tower,8.46,4.68+(s<0?-.793:0),3.13,3.116,s>0?plain:back,instruments)
  for(const s of sides){
    box(tower+s*1.812,8.485,4.271,.221,3.692,.78,col)
    pipe([tower+s*1.192,10.143,4.22],[tower+s*1.192,10.87,4.22],.091,steel)
    pipe([tower+s*1.192,10.824,4.22],[tower+s*1.192,11.232,4.22],.132,red,12,glow)
  }
  a.finish()
  const feed=electricalFeed(root)
  root.userData.update=({door:open=0,repaired=false,powered=true,restarted=repaired,arrived=true}={})=>{
    door(arrived?open:0)
    feed(powered,powered&&restarted)
    service(powered&&restarted)
    lamps.color.setHex(dockingSignal(powered,restarted,arrived?open:0,arrived?red:gold))
  }
  root.userData.update({powered:false})
  return root
}
