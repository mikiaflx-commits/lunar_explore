import {t,isEN} from './locale.js'
import {panelAt} from './corridor.js'
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// One tile for every cabin. R carries brushed grain, G carries the film
// left by repeated handling, B and A are the gradients of the metal surface.
let enamel
function finishMap(){
  if(enamel)return enamel
  let state=22231
  const rnd=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
  const n=256,buf=new Uint8ClampedArray(n*n*4),grain=new Float32Array(n*n)
  const runoff=new Float32Array(n*n)
  for(let scale=2;scale<=128;scale*=2){
    const cells=Float32Array.from({length:scale*scale},()=>rnd()-.5)
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const a=x*scale/n,b=y*scale/n,ix=a|0,iy=b|0
      const j=(ix+1)%scale,k=(iy+1)%scale,dx=a-ix,dy=b-iy
      runoff[x+n*y]+=((cells[ix+iy*scale]*(1-dx)+cells[j+iy*scale]*dx)*(1-dy)+
        (cells[ix+k*scale]*(1-dx)+cells[j+k*scale]*dx)*dy)*Math.pow(2/scale,.18)
    }
  }
  for(let y=0;y<n;y++){
    const lathe=rnd()-.5
    for(let x=0;x<n;x++)grain[x+n*y]=(rnd()-.5)*.71+lathe*.29
  }
  for(let i=0;i<162;i++){
    const x=rnd()*n,y=rnd()*n,run=rnd()*36+2,m=rnd()*.8-.4
    for(let v=0;v<run;v++){
      const j=((x+v)&255)+n*((y+m*v)&255)
      grain[j]-=.56;runoff[j]+=.81
    }
  }
  for(let y=0,i=0;y<n;y++)for(let x=0;x<n;x++,i++){
    buf[4*i]=128+190*grain[i]
    buf[4*i+1]=128+88*runoff[i]
    buf[4*i+2]=128+(grain[i]-grain[(x+1)%n+n*y])*148
    buf[4*i+3]=128+(grain[i]-grain[x+(y+1)%n*n])*148
  }
  enamel=new T.DataTexture(new Uint8Array(buf.buffer),n,n)
  enamel.generateMipmaps=true
  enamel.magFilter=T.LinearFilter
  enamel.minFilter=T.LinearMipmapLinearFilter
  enamel.wrapS=enamel.wrapT=T.RepeatWrapping
  enamel.anisotropy=2
  enamel.needsUpdate=true
  return enamel
}

// Use local coordinates baked into the merged buffers. Different surfaces
// share a program and keep their original atlas UVs and vertex paint.
export function surfaceFinish(material,illumination={value:1}){
  material.onBeforeCompile=shader=>{
    shader.uniforms.uEnamel={value:finishMap()}
    shader.uniforms.uIllumination=illumination
    shader.vertexShader='varying vec4 vCabin;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 faceAxes=abs(normal);
      vCabin=vec4(position,1.0-max(max(faceAxes.x,faceAxes.y),faceAxes.z));
    `)
    shader.fragmentShader='uniform sampler2D uEnamel;\nuniform float uIllumination;\nvarying vec4 vCabin;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 deckUV=vCabin.xy + vCabin.z*vec2(.6941,-.866);
        vec4 grain=texture2D(uEnamel,deckUV*1.74)-.5;
        vec4 oxid=texture2D(uEnamel,deckUV*.29)-.5;
        float wear=clamp(.105*grain.x+.115*grain.y+.14*oxid.y,-.19,.18);
        float bevel=smoothstep(.02,.29,vCabin.w);
        float base=.77+.23*smoothstep(.04,.5,vCabin.y);
        #ifdef USE_MAP
          base=.97;
        #endif
        diffuseColor.rgb*=base*(1.+wear);
        diffuseColor.rgb+=vec3(.032,.035,.038)*bevel*(.9+oxid.y);
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+.21*grain.x+.22*oxid.y-.14*bevel,.27,.86);
      `)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec2 burrs=.13*grain.ba+.043*oxid.ba;
        normal=normalize(normal+mat3(viewMatrix)*vec3(burrs.x,burrs.y,burrs.x*.7-burrs.y*.86));
      `)
      .replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        vec3 reflection=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
        float overhead=pow(max(0.0,reflection.y),4.);
        float lens=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
        totalEmissiveRadiance+=uIllumination*diffuseColor.rgb*vec3(.047,.061,.08);
        totalEmissiveRadiance+=uIllumination*vec3(.065,.09,.112)*(overhead*.5+bevel*.42+lens*.1)*(1.-roughnessFactor);
      `)
  }
  return material
}
export const lampColors=['#90dbfa','#f8fbff','#ff432d','#55caff','#ffaf48','#54ffa7','#bb8bff']
export const presets=['标准照明','检修白光','应急红光','冰蓝','琥珀','薄荷绿','星云紫']
presets.forEach((zh,i)=>Object.defineProperty(presets,i,{get:()=>t(zh,['Standard','Inspection','Emergency','Ice blue','Amber','Mint','Violet'][i])}))
export const lightColor=mode=>lampColors[mode]||(/^#[0-9a-f]{6}$/i.test(mode)?mode:lampColors[0])
export function makePanel(type){
  const g=new T.Group()
  const [x,z,yaw]=panelAt(type)
  g.position.set(x,1.62,z)
  g.rotation.y=yaw
  // The physical rocker cage and fasteners share a single painted mesh.
  const paint=0x94a1a8,rim=0x202932,edge=0x445565
  const pieces=[],diodes=[]
  function append(geometry,ink){
    const part=geometry.index?geometry.toNonIndexed():geometry
    if(ink===null){diodes.push(part);return}
    const col=new T.Color(ink),colors=new Float32Array(part.attributes.position.count*3)
    for(let i=0;i<colors.length;i+=3)col.toArray(colors,i)
    part.setAttribute('color',new T.BufferAttribute(colors,3))
    pieces.push(part)
  }
  function box(w,h,d,x,y,z,ink=paint,radius=0){
    const part=radius?new RoundedBoxGeometry(w,h,d,1,radius):new T.BoxGeometry(w,h,d)
    append(part.translate(x,y,z),ink)
  }
  function cable(points,r,ink){
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
    append(new T.TubeGeometry(curve,14,r,7,false),ink)
  }
  function bolt(x,y,z,r){
    append(new T.CylinderGeometry(r,r,.017,6).rotateX(Math.PI/2).translate(x,y,z),0xc1ccd2)
    box(r*1.21,r*.32,.003,x,y,z+.009,rim)
  }
  // A shallow enclosure straddles two standoff rails. The flanges sit
  // directly on the recessed pressure liner behind the console.
  const dark=0x0d1822,orange=0xe59342
  box(1.34,1.67,.046,0,.035,-.279,rim,.021)
  box(1.289,1.61,.038,0,.037,-.247,edge,.012)
  for(const s of [-1,1]){
    box(.128,1.626,.12,.544*s,.033,-.192,paint,.015)
    box(.071,1.431,.014,.544*s,.033,-.129,rim)
    for(const y of [-.723,.79])bolt(.544*s,y,-.127,.032)
    for(const y of [-.5,.49]){
      box(.269,.099,.151,.542*s,y,-.146,rim,.016)
      box(.07,.128,.079,.648*s,y,-.071,paint,.012)
      bolt(.649*s,y,-.026,.02)
    }
    box(.18,.162,.131,.264*s,.828,-.198,dark,.012)
    box(.127,.105,.102,.264*s,.815,-.132,paint,.014)
    cable([[.264*s,.822,-.136],[.318*s,.972,-.118],[.358*s,1.136,-.193],[.319*s,1.181,-.306]],.028,rim)
    cable([[.222*s,.822,-.131],[.264*s,.971,-.097],[.302*s,1.127,-.179],[.28*s,1.19,-.306]],.013,s<0?orange:0x5b9eb7)
    box(.224,.122,.067,.296*s,1.161,-.269,edge,.018)
    box(.112,.047,.079,.284*s,.955,-.128,paint,.011)
    box(.144,.116,.131,.4*s,-.685,-.116,edge,.016)
    cable([[.399*s,-.682,-.105],[.396*s,-.84,-.106],[.332*s,-.913,-.134],[.163*s,-.909,-.181],[.14*s,-.833,-.307]],.029,dark)
    box(.137,.112,.074,.14*s,-.836,-.265,edge,.015)
  }
  box(.902,.228,.067,0,.761,-.191,rim,.016)
  for(let j=0;j<23;j++)box(.021,.122,.024,(j-11)*.036,.764,-.151,edge)
  box(1.27,1.32,.206,0,0,-.103,rim,.049)
  for(const s of [-1,1]){
    box(1.204,.038,.237,0,s*.642,-.042,edge,.012)
    box(.581,.018,.032,.302*s,s*.638,.068,orange)
  }
  box(1.23,1.28,.056,0,0,-.004,paint,.025)
  box(1.134,.81,.048,0,.11,.031,edge,.019)
  box(1.077,.749,.024,0,.11,.048,rim,.01)
  for(const j of [-1,1]){
    box(.05,.96,.08,.605*j,0,.065,edge,.019)
    for(const k of [-1,1]){
      box(.099,.108,.097,.544*j,.54*k,.051,rim,.023)
      box(.056,.056,.015,.544*j,.54*k,.103,paint,.011)
      box(.031,.009,.006,.544*j,.54*k,.113,rim)
    }
  }
  const canvas=document.createElement('canvas')
  canvas.width=640;canvas.height=420
  const c=canvas.getContext('2d')
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const screen=new T.Mesh(new T.PlaneGeometry(1.04,.701),new T.MeshBasicMaterial({map}))
  screen.position.set(0,.11,.061);g.add(screen)
  const lamp=new T.MeshBasicMaterial()
  box(.899,.079,.062,0,.573,.043,rim,.017)
  box(.86,.038,.068,0,.573,.048,null)
  for(let i=-1;i<=1;i++){
    box(.319,.204,.072,i*.339,-.462,.05,rim,.026)
    box(.24,.145,.054,i*.339,-.46,.088,edge,.018)
    box(.167,.022,.014,i*.339,-.427,.114,null)
    for(let k=0;k<3;k++)box(.144,.006,.009,i*.339,-.472-k*.016,.116,paint)
    for(const side of [-1,1])box(.015,.214,.079,i*.339+side*.148,-.463,.086,paint,.007)
  }
  const illumination={value:1}
  const coating=surfaceFinish(new T.MeshStandardMaterial({vertexColors:true,roughness:.5,metalness:.41}),illumination)
  g.add(new T.Mesh(mergeGeometries(pieces),coating),new T.Mesh(mergeGeometries(diodes),lamp))
  let prev
  g.userData.setMode=(mode,open=true,repaired=true,powered=true,pressurized=true,pumping=false,fault=false)=>{
    const key=[mode,open,repaired,powered,pressurized,pumping,fault,isEN()].join('/')
    if(prev===key)return
    prev=key
    illumination.value=powered?1:0
    screen.material.color.setHex(powered?0xffffff:0)
    const ink=!powered?'#000000':repaired?lightColor(mode):!pressurized?'#ff4935':open?'#68efc6':'#ffb65f'
    lamp.color.set(ink)
    if(!powered)return
    const gradient=c.createLinearGradient(0,0,640,420)
    gradient.addColorStop(0,'#112c3a');gradient.addColorStop(1,'#040f19')
    c.fillStyle=gradient;c.fillRect(0,0,640,420)
    c.fillStyle=repaired?'#7cd5ee':ink
    c.font='bold 28px monospace'
    const header=repaired?'CABIN   /   LIGHTING':pumping?'ECLSS   /   STARTING':
      !pressurized?'ECLSS   /   VACUUM':'ACCESS   /   '+(open?'HATCH OPEN':'SEALED')
    c.fillText(header,32,52)
    for(let i=0;i<5;i++)c.fillRect(514+i*20,49-i*5,12,7+i*5)
    c.fillRect(32,77,575,3)
    c.fillStyle='#edfbff';c.font='bold 82px sans-serif'
    c.fillText(repaired?t('照明控制','LIGHTING'):t('走廊终端','CORRIDOR'),32,186,572)
    c.fillStyle='#c2e5ee';c.font='bold 40px sans-serif'
    const state=pumping?t('正在密封与加压','Sealing and pressurizing'):
      fault?(open?t('真空检修 · 侧门已开','EVA · Hatch open'):t('加压失败 · 真空检修','Pressure fault · EVA')):
      !pressurized?t('恢复加压与供氧','Restore cabin pressure'):
      open?t('维修模式 · 侧门已开','Maintenance · Hatch open'):t('进入维修模式','Enter maintenance mode')
    c.fillText(repaired?(presets[mode]||String(mode).toUpperCase()):state,36,270,568)
    if(repaired){
      for(let i=0;i<16;i++){c.fillStyle=i<([11,16,6][mode]??16)?ink:'#153448';c.fillRect(36+i*36,323,27,44)}
    }else{
      c.fillStyle=ink
      c.fillRect(34,313,572,67)
      c.fillStyle='#0d242e';c.font='bold 30px sans-serif'
      const access=pumping?t('侧门锁闭','HATCH LOCKED'):fault&&open?t('舱压 0 kPa','PRESSURE 0 kPa'):!pressurized?t('真空 · 侧门锁闭','VACUUM · HATCH LOCKED'):
        open?t('通行许可','ACCESS GRANTED'):t('屏蔽门锁闭','BULKHEAD SEALED')
      c.fillText(access,52,358,443)
      for(let j=0;j<4;j++)c.fillRect(514+j*21,329,10,36)
    }
    map.needsUpdate=true
  }
  g.userData.setMode(0,false,false)
  return g
}

export function cabinLighting(scene){
  const lamps=[[0,3.35,-2.8],[0,3.4,-7.7],[-5.6,3.8,-15.8],[5.6,3.8,-15.8],[0,3.7,-19.3]]
  const palette={
    power:[0xc9deff,0xffd4a2,0x94cbff,0xffbe89,0xc4e0ff],
    relay:[0xcae8ff,0xaae9ff,0x8cc6ec,0xdbe7ff,0xffca93,0xaadffb],
    control:[0xc0caff,0xd2e6ff,0xffcfa7,0x9fdfff,0xb8e5fe,0x86cdfb],
    ice:[0xff593f,0x98fbe4,0x94d2ff,0xc6e0ff,0xb4daff,0xffbe9e],
    clock:[0xffd399,0xffddba,0x9cd2fd,0xc2d8ec,0xffca7f],
    seismic:[0xf6d8b9,0xcebaff,0xb8ceff,0xffcc99,0xffca82,0xe3dbff],
    pump:[0xcbfbf2,0x8cfbe9,0xa2d2ef,0x95f9d2,0xffcc99,0xbefff4],
    refuge:[0xf1ddc6,0xffc3ac,0xd3eaff,0xffbbad,0x8efce4,0xfdd6af]
  }
  const points=[...lamps,lamps[0]].map((v,i)=>{
    const light=new T.PointLight(0xc4e6ff,0,i<2?8.3:12,i<2?1.62:1.67)
    light.visible=false;scene.add(light);return light
  })
  return function illuminate(station,mode=0,list=lamps){
    for(let i=0;i<points.length;i++){
      const o=points[i]
      o.visible=!!station&&station.powered!==false&&!!list[i]
      if(!o.visible)continue
      const [x,y,z]=list[i]
      o.position.set(station.x+x,y,station.z+z)
      o.intensity=(i<2?16:26)*([.75,1.38,1.56][mode]??1.27)
      o.color.set(mode?lightColor(mode):(palette[station.type]||palette.power)[i]||0xc4e6ff)
    }
  }
}

export function shadowPatch(){
  const c=document.createElement('canvas');c.width=c.height=96
  const ctx=c.getContext('2d')
  const grd=ctx.createRadialGradient(48,48,0,48,48,48)
  grd.addColorStop(0,'#000a');grd.addColorStop(.32,'#0006');grd.addColorStop(1,'#0000')
  ctx.fillStyle=grd;ctx.fillRect(0,0,96,96)
  const plane=new T.Mesh(new T.PlaneGeometry(1.72,1.43),new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false}))
  plane.rotation.x=-Math.PI/2
  return plane
}
