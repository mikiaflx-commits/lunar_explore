import * as T from 'three'
import {radius,eastX,stops,trackZ,gateXs} from './zones.js'
import {gateProgress,wallTime} from './rail.js'
import {doorTravel,warningColor,wallLight} from './doorMotion.js'

// The pressure train is the only craft cleared to pass the two ring walls.
// The saved interlock clock keeps the gate moving even at a standstill.
const basalt=0x31383f, dark=0x171d25, steel=0x737f86, silver=0xb2bbbd
const white=0xd5d5ca, gold=0xf4ad46, ember=0xf5773d
const panelTints=[[0xb7c1c4,0x9faeb6,0xc2c7c5],[0xc1b7a6,0xa69e98,0xd1c9b9]]
const boxShape=new T.BoxGeometry()
const up=new T.Vector3(0,1,0)
const origin=new T.Quaternion()

function painted(width,height,draw){
  if(typeof document==='undefined')return null
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  draw(canvas.getContext('2d'))
  const texture=new T.CanvasTexture(canvas)
  texture.anisotropy=4
  texture.colorSpace=T.SRGBColorSpace
  return texture
}

// Worn cast panels use one shared texture. The cap, toe, buttresses and
// catwalks stand proud of the face so they catch light at grazing angles.
function cladding(){
  return painted(1024,1024,c=>{
    let seed=3475
    const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
    const rect=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)}
    rect(0,0,1024,1024,'#505255')
    for(let i=0;i<2;i++){
      const x=512*i
      for(let j=0;j<3;j++){
        const y=j*330+17
        const g=c.createLinearGradient(x,y,x+126,y+332)
        for(const [t,col] of [[0,'#85878a'],[.05,'#d2d3d4'],[.3,'#f4f4f4'],[.92,'#dddede'],[1,'#acadaf']])g.addColorStop(t,col)
        rect(x+3,y+3,506,323,g)
        rect(x+6,y+5,499,4,'#fcfcfa')
        for(const u of [x+38,x+474]){
          rect(u-8,y+9,16,306,'#24232624')
          for(const v of [y+26,y+168,y+302]){
            rect(u-5,v-4,11,11,'#494843')
            rect(u-3,v-2,7,6,'#bdbebf')
            rect(u-3,v-3,7,2,'#fff')
          }
        }
        for(let k=0;k<8;k++){
          const u=x+45+rand()*422
          rect(u,y+5,1+rand()*16,rand()*145,'#322b2611')
        }
      }
      for(const y of [177,817]){
        rect(x+64,y,384,52,'#2a2f32')
        for(let k=0;k<19;k++)rect(x+66+k*20,y+2,6,47,'#898d8e')
        rect(x+64,y+54,384,4,'#fafafa')
      }
      rect(x+74,399,358,4,'#5a585a')
      for(let j=0;j<24;j++)rect(x+75+j*15,411,10,9,'#62686b')
      rect(x+69,555,91,47,'#44484b')
      rect(x+75,563,79,7,'#fcfcfc')
      rect(x+75,577,48,7,'#fcfcfc')
    }
    for(let k=0;k<76000;k++){
      rect(rand()*1024,rand()*1024,rand()*4,rand()*2.8,rand()>.43?'#17161614':'#ffffff36')
    }
    const grime=c.createLinearGradient(0,730,0,1024)
    grime.addColorStop(0,'#231d1700')
    grime.addColorStop(1,'#231d17bb')
    rect(0,730,1024,294,grime)
  })
}

function placard(east){
  return painted(1024,208,c=>{
    c.fillStyle='#131f27'
    c.fillRect(0,0,1024,208)
    const ink=east?'#ffd394':'#93effa'
    c.fillStyle=ink
    c.fillRect(0,0,1024,5)
    c.fillRect(0,203,1024,5)
    c.save()
    c.translate(102,104)
    c.rotate(-Math.PI/5)
    c.strokeStyle=ink
    c.lineWidth=9
    c.beginPath()
    c.arc(0,0,55,0,Math.PI*2)
    c.stroke()
    c.beginPath()
    c.ellipse(0,0,86,19,0,.01,Math.PI*2)
    c.stroke()
    c.restore()
    c.font='700 80px Arial, sans-serif'
    c.fillStyle='#edf9fb'
    c.fillText(east?'ECHO BASIN':'TRANQUILITY',217,102,660)
    c.font='600 38px sans-serif'
    c.fillStyle=ink
    c.fillText(east?'回声谷   /   EAST':'静海   /   WEST',222,164)
    for(let i=0;i<3;i++){
      c.beginPath()
      c.moveTo(872+i*38,131)
      c.lineTo(892+i*38,153)
      c.lineTo(912+i*38,131)
      c.stroke()
    }
  })
}

// Emit one batch per material, per independently culled section. No scene
// nodes are needed for individual sleepers, arrestor clips or support beams.
function parts(parent,palette){
  let basis=new T.Matrix4()
  const batches=new Map(),scale=new T.Vector3()
  const part=(p,w,h,d,color,kind='metal',q=origin)=>{
    const m=new T.Matrix4().compose(p,q,scale.set(w,h,d)).premultiply(basis)
    // Trackside equipment and the cutting are fed from their nearest
    // rail terminal. Split the instanced fixtures only where feeds meet.
    const mat=kind==='lit'?palette.lit[parent.position.x+m.elements[12]<eastX/2?0:1]:palette[kind]
    if(!batches.has(mat))batches.set(mat,[])
    batches.get(mat).push([m,color])
  }
  const box=(x,y,z,w,h,d,color,kind)=>part(new T.Vector3(x,y,z),w,h,d,color,kind)
  const strut=(a,b,w,d,color,kind)=>{
    const p=new T.Vector3(...a),q=new T.Vector3(...b),axis=q.clone().sub(p)
    part(p.lerp(q,.5),w,axis.length(),d,color,kind,new T.Quaternion().setFromUnitVectors(up,axis.normalize()))
  }
  const at=(x,y,z,yaw,draw)=>{
    const saved=basis
    basis=new T.Matrix4().makeRotationY(yaw).setPosition(x,y,z).premultiply(saved)
    draw()
    basis=saved
  }
  function build(){
    for(const [mat,items] of batches){
      const mesh=new T.InstancedMesh(boxShape,mat,items.length)
      items.forEach(([matrix,color],i)=>{
        mesh.setMatrixAt(i,matrix)
        mesh.setColorAt(i,new T.Color(color))
      })
      mesh.castShadow=mesh.receiveShadow=!mat.isMeshBasicMaterial
      mesh.name=parent.name+' / '+mat.name
      mesh.computeBoundingSphere()
      parent.add(mesh)
    }
    batches.clear()
  }
  return {box,strut,at,build}
}

function group(parent,name,x=0,z=0){
  const obj=new T.Group()
  obj.name=name
  obj.position.set(x,0,z)
  parent.add(obj)
  return obj
}

// A shallow pool of light against each face of the wall. Both sides of
// every bay share one instanced draw, with no point lights in the scene.
function wallSpill(count){
  const map=painted(128,64,c=>{
    const falloff=c.createLinearGradient(0,0,0,64)
    for(const [y,a] of [[0,0],[.33,.25],[.5,1],[.67,.25],[1,0]])
      falloff.addColorStop(y,'rgba(255,255,255,'+a+')')
    c.fillStyle=falloff
    c.fillRect(0,0,128,64)
    const edge=c.createLinearGradient(0,0,128,0)
    for(const [x,a] of [[0,0],[.15,1],[.85,1],[1,0]])
      edge.addColorStop(x,'rgba(255,255,255,'+a+')')
    c.globalCompositeOperation='destination-in'
    c.fillStyle=edge
    c.fillRect(0,0,128,64)
  })
  const mat=new T.MeshBasicMaterial({map,transparent:true,opacity:.38,
    depthWrite:false,blending:T.AdditiveBlending,toneMapped:false})
  const planes=new T.InstancedMesh(new T.PlaneGeometry(),mat,count*3)
  planes.name='Wall light spill'
  planes.setColorAt(0,new T.Color())
  // From the orbital camera the cap strip shrinks below a pixel. Draw its
  // optical halo in the same batch, keeping ground-level views crisp.
  planes.onBeforeRender=(_renderer,_scene,camera)=>{
    const aerial=camera.position.y>150
    planes.count=count*(aerial?3:2)
    mat.opacity=aerial?.82:.38
  }
  return planes
}

// Sweep both ways from the train gate. Each fixture has a fixed angular
// distance from the portal, independent of the view or render frame rate.
function ringCircuit(ring,feed,spill,zone,start,finish,count){
  const lamps=feed.clone()
  const red=new T.Color(0xff3624),blue=new T.Color(0x4bc9ff),edge=new T.Color(0xacefff)
  const color=new T.Color()
  const batches=ring.children.filter(m=>m.material===feed)
  for(const m of batches)m.material=lamps
  batches.push(spill)
  const gap=(start+2*Math.PI-finish)/2,center=start-gap
  const lights=batches.map(mesh=>{
    const m=mesh.instanceMatrix.array
    const distance=Float32Array.from({length:mesh.count},(_,i)=>{
      const a=Math.atan2(m[i*16+14],(zone?-1:1)*m[i*16+12])
      const arc=Math.acos(Math.cos(a-center))
      return T.MathUtils.clamp((arc-gap)/(Math.PI-gap),1/count,1-1/count)
    })
    mesh.instanceColor.setUsage(T.DynamicDrawUsage)
    return {mesh,distance}
  })
  let sweeping=false
  return wave=>{
    if(wave?.zone!==zone){
      lamps.color.copy(feed.color)
      spill.material.color.copy(feed.color)
      spill.visible=feed.color.r>0
      if(!sweeping)return
      // A skip can interrupt any bay, including on a slot change.
      for(const {mesh} of lights){
        mesh.instanceColor.array.fill(1)
        mesh.instanceColor.needsUpdate=true
      }
      sweeping=false
      return
    }
    sweeping=true
    lamps.color.setScalar(1)
    spill.material.color.setScalar(1)
    spill.visible=true
    const p=T.MathUtils.clamp(wave.progress,0,1)
    const tail=T.MathUtils.smoothstep(1-p,0,.04)
    for(const {mesh,distance} of lights){
      for(let i=0;i<distance.length;i++){
        const bays=(p-distance[i])*count/2
        const on=T.MathUtils.smoothstep(bays,-.45,.45)
        const flare=tail*(1-T.MathUtils.smoothstep(bays,0,4))
        color.copy(blue).lerp(edge,flare).lerp(red,1-on)
        if(mesh===spill)color.multiplyScalar(1+on*flare*2)
        mesh.setColorAt(i,color)
      }
      mesh.instanceColor.needsUpdate=true
    }
  }
}

function barrier(root,palette,zone){
  const cx=zone?eastX:0
  const ring=group(root,zone?'Echo containment ring':'Tranquility containment ring',cx)
  const start=Math.asin((trackZ+7)/radius)
  const finish=Math.asin((trackZ-7)/radius)+2*Math.PI
  const count=176,step=(finish-start)/count,r=radius+.58
  const width=2*r*Math.sin(step/2),offset=r*Math.cos(step/2)
  const paint=zone?0xb97642:0x417681
  const spill=wallSpill(count)
  ring.add(spill)
  const size=new T.Vector3(width-.86,3.4,1)
  const cap=new T.Matrix4().makeRotationX(-Math.PI/2).scale(new T.Vector3(width*1.21,12,1))
  const transform=new T.Matrix4()
  // Each bay is a chord. The two short ends meet the train clearance
  // envelope at exactly the same heights regardless of angle around the ring.
  for(let chunk=0;chunk<8;chunk++){
    const {box,strut,at,build}=parts(ring,palette)
    for(let i=chunk*22;i<(chunk+1)*22;i++){
      const angle=start+(i+.5)*step
      const t=zone?Math.PI-angle:angle
      for(const side of [-1,1]){
        const d=offset+side*.754
        transform.makeRotationY(side*Math.PI/2-t).scale(size)
        transform.setPosition(Math.cos(t)*d,9.94,Math.sin(t)*d)
        spill.setMatrixAt(2*i+(side>0?1:0),transform)
      }
      transform.makeRotationY(Math.PI/2-t).multiply(cap)
      transform.setPosition(Math.cos(t)*offset,12.16,Math.sin(t)*offset)
      spill.setMatrixAt(2*count+i,transform)
      at(Math.cos(t)*offset,0,Math.sin(t)*offset,Math.PI/2-t,()=>{
        const u=width/2
        box(0,5.51,0,width+.038,11.9,1.18,panelTints[zone][(i*7+Math.floor(i/5))%3],'panels')
        box(0,.63,0,width+.06,1.55,2.07,basalt)
        box(0,1.53,0,width+.06,.25,1.72,steel)
        box(0,9.94,0,width+.06,.88,1.39,paint)
        box(0,9.94,0,width-2.34,.52,1.44,basalt)
        box(0,9.94,0,width-2.71,.42,1.49,0xffffff,'lit')
        box(0,10.47,0,width+.06,.095,1.44,white)
        box(0,11.52,0,width+.09,.49,2.05,dark)
        box(0,11.89,0,width+.06,.27,1.74,silver)
        // A recessed strip on the catwalk cap stays legible from above.
        box(0,12.05,0,width-1.94,.09,1.22,basalt)
        box(0,12.11,0,width-2.31,.06,.89,0xffffff,'lit')
        box(0,13.67,0,width+.02,.078,.078,steel)
        // The two jambs replace the boundary post at the rail opening.
        if(i===(zone?count-1:0))return
        box(u,5.86,0,1.19,12.22,2.22,basalt)
        box(u,5.76,0,.76,11.88,2.45,steel)
        box(u,2.65,0,1.38,5.61,3.42,steel)
        box(u,1.32,0,1.44,.41,3.51,paint)
        box(u,12.86,0,.17,1.91,.16,silver)
        if(i%2===0){
          box(u,11.17,0,1.31,.2,2.51,0xffffff,'lit')
          box(-u*.38,3.04,-.73,.11,2.89,.24,steel)
          box(-u*.38,3.65,-.89,.86,1.25,.52,basalt)
          box(-u*.38,3.74,-1.16,.62,.77,.09,silver)
        }
        if(i%11===4){
          // Buttressed telemetry towers break the silhouette.
          box(0,7.91,2.03,4.89,16.64,6.74,basalt)
          box(0,10.51,1.29,3.96,13.21,5.76,silver)
          box(0,14.91,1.51,6.38,1.48,6.57,paint)
          box(0,16.04,1.51,6.46,.76,6.64,dark)
          box(0,16.05,-1.85,4.71,.29,.13,0xffffff,'lit')
          box(0,16.64,1.52,6.62,.48,6.82,white)
          for(const side of [-1,1]){
            strut([2.31*side,13.84,-.97],[4.72*side,5.9,-.86],.45,.66,silver)
            strut([side,16.8,2.13],[0,20.42,2.13],.16,.16,steel)
          }
          box(0,19.81,2.13,.22,6.65,.22,steel)
          box(0,23.16,2.13,.26,.33,.26,0xffffff,'lit')
          box(0,19.16,2.13,3.73,.21,.25,steel)
          box(-1.58,19.87,2.13,.11,1.57,.12,steel)
          box(1.58,19.43,2.13,.11,1.41,.12,steel)
        }
      })
    }
    build()
  }
  return ringCircuit(ring,palette.lit[zone],spill,zone,start,finish,count)
}

function tracks(root,palette){
  const bed=group(root,'Continuous rail',0,trackZ)
  const start=stops[0]-16,end=stops[1]+16
  const sections=8,length=(end-start)/sections
  for(let j=0;j<sections;j++){
    const {box,build}=parts(bed,palette)
    const x0=start+length*j,x=x0+length/2
    box(x,.015,0,length,.25,3.83,0x343538)
    box(x,.127,0,length,.042,3.54,0x4c5054)
    for(const s of [-1,1]){
      // A separate foot, web and head give the polished tread a true top
      // elevation of .50. Wheel centres are 2.10 metres apart.
      const z=1.05*s
      box(x,.293,z,length,.044,.234,basalt)
      box(x,.375,z,length,.122,.084,steel)
      box(x,.468,z,length,.064,.144,0xb6bfc2)
      box(x,.192,s*1.84,length,.134,.18,basalt)
      box(x,.26,s*1.84,length,.028,.12,steel)
      box(x,.15,s*2.16,length,.21,.21,0x404852)
      box(x,.25,s*2.16,length,.045,.17,silver)
    }
    for(let i=0;i<80;i++){
      const u=x0+(i+.5)*length/80
      box(u,.206,0,.271,.13,3.22,i%3===0?0x777775:0x65686b)
      for(const s of [-1,1]){
        box(u,.292,1.05*s,.18,.07,.52,0x373c42)
        box(u,.329,1.25*s,.098,.048,.078,0xabb0ae)
        if(i%8===4){
          box(u,.251,1.85*s,.5,.16,.25,0x313941)
          box(u,.337,1.85*s,.37,.038,.18,0xffffff,'lit')
        }
        if(i%20===10){
          box(u,.283,s*2.16,.67,.292,.54,0x575e61)
          box(u,.454,s*2.16,.7,.063,.48,silver)
          box(u,.346,s*2.44,.45,.093,.03,gold)
        }
      }
    }
    build()
  }
  // Buffer stops sit beyond the longest car body at both terminals.
  const {box,strut,build}=parts(bed,palette)
  for(const s of [-1,1]){
    const x=s<0?start:end
    for(const side of [-1,1]){
      strut([x,.32,side*1.05],[x-s*1.84,1.33,side*1.05],.24,.27,steel)
      box(x-s*1.83,.75,side*1.05,.29,1.31,.25,basalt)
    }
    box(x-s*1.93,1.21,0,.36,.49,3.06,ember)
    for(let k=-2;k<=2;k++)box(x-s*2.12,1.21,k*.53,.04,.21,.28,white)
  }
  // Braking-loop sensors mark the transitions between fast and slow track.
  // Keep every support inside the four-metre track reserve on either side.
  const sensors=[171,201,239,284,319]
  for(let x=gateXs[0]+55;x<eastX/2-55;x+=48)sensors.push(x)
  const positions=[...sensors,...sensors.map(x=>eastX-x).reverse()]
  for(const [index,x] of positions.entries()){
    const zone=x>eastX/2?1:0
    const gantry=Math.min(index,positions.length-1-index)%2===1
    const h=gantry?8.34:3.71
    for(const side of [-1,1]){
      if(!gantry && side===(index%3?-1:1))continue
      const z=3.38*side
      box(x,.61,z,1.19,1.52,1.12,basalt)
      box(x,1.31,z,1.22,.3,1.18,steel)
      box(x,h/2,z,.48,h,.54,steel)
      box(x,h/2,z,.35,h,.6,dark)
      box(x,h*.73,z,.54,.64,.68,zone?gold:0x3d8094)
      if(!gantry){
        box(x,h,z,.81,1.42,.97,basalt)
        box(x,h+.78,z,.89,.16,1.07,silver)
        for(const f of [-1,1]){
          box(x+.43*f,h,z,.08,.87,.44,dark)
          box(x+.48*f,h,z,.046,.66,.23,0xffffff,'lit')
        }
        continue
      }
      strut([x,h-1.95,z],[x,h,side*1.54],.34,.31,silver)
      box(x,h-.47,z,.91,1.18,.79,basalt)
      box(x,h-.82,z,.96,.18,.85,0xffffff,'lit')
    }
    if(gantry){
      box(x,h,0,.83,.47,7.64,steel)
      box(x,h+.35,0,1.05,.24,7.85,white)
      box(x,h-.26,0,.65,.41,3.8,basalt)
      box(x,h-.49,0,.31,.083,3.27,0xffffff,'lit')
      for(let k=-2;k<=2;k++)box(x,h,1.41*k,.91,.51,.23,basalt)
    }
  }
  build()
}

function portal(root,palette,zone){
  const s=zone?-1:1
  const x=gateXs[zone]
  const gate=group(root,zone?'Echo rail seal':'Tranquility rail seal',x,trackZ)
  const signal=new T.MeshBasicMaterial({color:ember,toneMapped:false})
  signal.name='Route signal'
  const materials={...palette,signal}
  const {box,strut,build}=parts(gate,materials)
  const leaves=[]
  const stripe=zone?0xb27540:0x437785
  for(const side of [-1,1]){
    // The gate is square to the track but meets a slanted tangent. Extend
    // the southern jamb further back to fill the wedge at that interface.
    const extension=side>0?3.02:-.34
    const depth=5.64+extension
    const mid=s*(1.04-extension/2)
    const front=mid-s*depth/2
    box(mid,6.5,side*6.65,depth,13.93,4.71,basalt)
    box(mid,7.91,side*6.66,depth+.15,11.13,3.4,steel)
    box(mid,13.65,side*6.7,depth+.35,1.23,4.54,white)
    box(mid,14.45,side*6.7,depth+.16,.4,4.22,basalt)
    box(mid,16.31,side*7.35,.23,3.62,.23,silver)
    box(mid,18.05,side*7.35,.32,.38,.32,0xffffff,'lit')
    for(const u of [front,3.86*s]){
      const face=u===front?-s:s
      box(u+face*.16,5.89,side*6.41,.37,12.32,3.45,steel)
      box(u+face*.34,6.03,side*6.26,.21,11.26,2.52,white)
      box(u+face*.49,6.09,side*6.57,.13,10.91,1.13,basalt)
      box(u+face*.57,6.02,side*6.58,.05,6.8,.37,0xffffff,'lit')
      box(u+face*.48,10.68,side*6.48,.38,1.15,3.1,stripe)
      box(u+face*.56,3.83,side*5.47,.34,1.82,.69,dark)
      box(u+face*.77,3.83,side*5.47,.19,1.28,.32,0xffffff,'signal')
      box(u+face*.31,1.13,side*6.48,.55,2.64,3.69,basalt)
      for(let k=0;k<4;k++)strut([u+face*.63,.65,side*(5.19+k*.71)],[u+face*.63,1.83,side*(5.66+k*.71)],.07,.32,gold)
    }
    box(0,7.51,side*4.27,7.72,1.81,.11,steel)
    box(-.58,5.11,side*4.19,.11,7.39,.19,0xffffff,'lit')
    box(.58,5.11,side*4.19,.11,7.39,.19,0xffffff,'lit')
    for(const f of [-1,1]){
      const u=f*1.85
      box(u,4.07,side*4.274,1.65,4.84,.083,steel,'panels')
      box(u,2.64,side*4.18,1.65,.46,.16,stripe)
      box(u,5.71,side*4.18,1.15,.44,.14,basalt)
      box(u,5.71,side*4.08,.78,.097,.085,0xffffff,'lit')
    }
    // Reinforced split leaves retract into the two side housings.
    const leaf=group(gate,side>0?'South leaf':'North leaf')
    const p=parts(leaf,materials)
    p.box(0,4.52,side*2.19,.58,7.96,4.38,dark)
    p.box(0,4.45,side*2.26,.64,7.64,3.93,steel)
    p.box(0,4.45,side*2.27,.71,6.74,3.55,white,'panels')
    p.box(0,4.48,side*.26,.96,7.89,.34,basalt)
    p.box(0,4.52,side*.26,.99,7.33,.098,0xffffff,'signal')
    p.box(0,2.32,side*2.4,.83,.66,3.85,stripe)
    for(let j=0;j<3;j++){
      const a=side*(.66+j*.98)
      p.strut([0,3.93,a],[0,4.98,a+side*.75],.8,.24,dark)
      p.strut([0,6.03,a],[0,4.98,a+side*.75],.8,.24,dark)
    }
    p.build()
    leaves.push({side,leaf})
  }
  box(0,10.79,0,6.54,4.77,9.48,basalt)
  box(0,12.89,0,7.27,1.08,12.49,steel)
  box(0,13.58,0,7.83,.51,12.49,white)
  box(0,14.07,0,5.72,.31,9.56,dark)
  for(const side of [-1,1]){
    box(side*3.38,8.74,0,.39,.53,9.65,silver)
    box(side*3.57,8.76,0,.1,.17,7.28,0xffffff,'signal')
    box(side*3.49,10.74,0,.41,2.71,10.92,stripe)
    box(side*3.77,10.74,0,.22,2.26,9.66,dark)
    box(side*2.62,8.34,0,.19,.14,6.11,0xffffff,'lit')
    const sign=new T.Mesh(new T.PlaneGeometry(9.35,1.9),palette.signs[zone])
    sign.rotation.y=side*Math.PI/2
    sign.position.set(side*3.91,10.74,0)
    gate.add(sign)
  }
  build()
  const state={x,open:0}
  gate.userData=state
  const beacons=palette.lit[zone].color,sign=palette.signs[zone].color
  return {state,update(q,time,power,restarted){
    const live=power?.[zone]!==false,online=live&&restarted?.[zone]!==false
    const progress=online?gateProgress(q,zone,restarted):1
    state.open=doorTravel(progress)
    for(const {side,leaf} of leaves)leaf.position.z=side*4.48*state.open
    wallLight(beacons,live,online,time)
    if(!online){
      signal.color.copy(beacons)
      sign.copy(beacons)
      return
    }
    sign.setHex(0xffffff)
    signal.color.setHex(progress===1?0x68ffbb:progress>0?warningColor(progress,wallTime):0xff5036)
  }}
}

// Seismic receivers straddle the narrowest part of the cutting. Their
// cantilevers leave a clear sky between the gates for the roof camera.
function cutting(root,palette){
  const mid=group(root,'Ridge telemetry',eastX/2,trackZ)
  const {box,strut,build}=parts(mid,palette)
  for(const [x,s,h] of [[-39,-1,11],[-23,1,18],[9,-1,23],[34,1,14]]){
    const z=s*10.65
    box(x,1.21,z,5.81,3.08,3.87,basalt)
    box(x,2.69,z,6.03,.42,4.06,silver)
    for(const side of [-1,1]){
      box(x+side*1.56,h/2,z,.33,h,.54,steel)
      strut([x+side*2.34,2.85,z],[x+side*1.46,6.4,z],.32,.63,steel)
      box(x+side*1.56,h*.64,z,.39,h*.17,.56,ember)
      strut([x+side*1.57,h-4,z],[x+side*1.57,h-.19,s*4.8],.36,.29,silver)
      box(x+side*1.57,h,z-s*2.84,.41,.54,7.56,basalt)
    }
    const n=Math.floor((h-3)/2)
    for(let i=0;i<n;i++){
      const y=3+i*(h-3)/n,dx=i%2===0?1.56:-1.56
      strut([x+dx,y,z],[x-dx,y+(h-3)/n,z],.21,.18,silver)
    }
    box(x,h+.33,z-s*2.84,3.92,.24,7.56,silver)
    box(x,h-.04,s*4.26,3.97,.87,.87,basalt)
    box(x,h-.07,s*3.81,2.93,.23,.13,0xffffff,'lit')
    box(x,h-.71,s*4.26,1.24,.61,1.05,white)
    box(x,h-1.1,s*4.26,.86,.36,.79,dark)
    box(x,h+2.61,z,.14,4.42,.16,steel)
    box(x,h+4.82,z,.23,.23,.23,0xffffff,'lit')
    box(x,1.41,z-s*1.98,4.89,1.41,.14,steel)
    box(x,1.71,z-s*2.07,4.24,.13,.11,gold)
  }
  build()
}

export function makeRailLandscape(){
  const root=new T.Group()
  root.name='Basin interlink'
  const palette={
    metal:new T.MeshStandardMaterial({roughness:.72,metalness:.18}),
    panels:new T.MeshStandardMaterial({roughness:.89,map:cladding()}),
    lit:[0,1].map(()=>new T.MeshBasicMaterial({name:'Beacons',toneMapped:false})),
    signs:[0,1].map(i=>new T.MeshBasicMaterial({map:placard(i),toneMapped:false}))
  }
  palette.metal.name='Structure'
  palette.panels.name='Facing'
  tracks(root,palette)
  cutting(root,palette)
  const circuits=[0,1].map(i=>barrier(root,palette,i))
  const portals=[0,1].map(i=>portal(root,palette,i))
  root.userData.gates=portals.map(p=>p.state)
  root.userData.update=(q,time=0,power,restarted,wave)=>{
    for(let i=0;i<portals.length;i++){
      portals[i].update(q,time,power,restarted)
      circuits[i](power?.[i]===false?null:wave)
    }
  }
  root.userData.update(null,0,[false,false])
  return root
}
