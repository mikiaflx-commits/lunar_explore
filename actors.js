import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import {painted,metal,textile,visor} from './evaMaterials.js'

const PI = Math.PI, X = [PI/2,0,0], Z = [0,0,PI/2], vec = (x,y,z) => new T.Vector3(x,y,z)
const chalk = 0xedece3, ivory = 0xe1dfd5, canvas = 0xc9c8c0, alloy = 0x97a1a7, grey = 0x616b74
const basalt = 0x303943, charcoal = 0x1b232c, rubber = 0x14191e, orange = 0xf76717, rust = 0xc1430d
const light = 0x87fcff, copper = 0xc0884f
const glow = new T.MeshBasicMaterial({vertexColors:true, toneMapped:false})

// Rigid parts attached to the same joint are baked together. The vertex
// colors keep insignia, seams and mechanical details in the same draw.
function group(parent,x=0,y=0,z=0) {
  const g = new T.Group()
  g.position.set(x,y,z)
  parent?.add(g)
  return g
}
function part(parent,geometry,color,x,y,z,rotation,material=painted) {
  const o = new T.Mesh(geometry,material)
  o.position.set(x,y,z)
  if (rotation) o.rotation.set(...rotation)
  o.userData.tint = color
  parent.add(o)
  return o
}
function box(g,c,x,y,z,w,h,d,r=0,rotation,mat) {
  return part(g, r ? new RoundedBoxGeometry(w,h,d,r>.02&&w<.6?2:1,r) : new T.BoxGeometry(w,h,d),c,x,y,z,rotation,mat)
}
function cyl(g,c,x,y,z,r,h,rotation,mat,n=20,base=r) {
  return part(g,new T.CylinderGeometry(r,base,h,n),c,x,y,z,rotation,mat)
}
function ball(g,c,x,y,z,rx,ry,rz,mat,n=18) {
  return part(g,new T.SphereGeometry(1,n,Math.ceil(n*.7)),c,x,y,z,null,mat).scale.set(rx,ry,rz)
}
function ring(g,c,x,y,z,r,t,rot,mat,n=28) {
  return part(g,new T.TorusGeometry(r,t,7,n),c,x,y,z,rot,mat)
}
function rod(g,c,a,b,r,m=painted,n=10) {
  const p = vec(...a), q = vec(...b), v = q.clone().sub(p)
  const o = cyl(g,c,...p.lerp(q,.5).toArray(),r,v.length(),null,m,n)
  o.quaternion.setFromUnitVectors(vec(0,1,0),v.normalize())
}
function tube(g,c,points,r,mat,steps=24) {
  const path = new T.CatmullRomCurve3(points.map(p=>vec(...p)),false,'centripetal')
  part(g,new T.TubeGeometry(path,steps,r,8,false),c,0,0,0,null,mat)
}
function bake(g) {
  const buckets = new Map()
  for (const o of g.children.slice()) {
    if (o.isGroup) { bake(o); continue }
    if (!o.isMesh) continue
    o.updateMatrix()
    const geom = o.geometry
    if (!geom.index) {
      const indices=new Uint16Array(geom.attributes.position.count)
      for(let i=0;i<indices.length;i++) indices[i]=i
      geom.setIndex(new T.BufferAttribute(indices,1))
    }
    geom.applyMatrix4(o.matrix)
    if (o.material.vertexColors&&!geom.attributes.color) {
      const tint = new T.Color(o.userData.tint)
      const arr = new Float32Array(geom.attributes.position.count*3)
      for(let i=0;i<arr.length;i+=3) tint.toArray(arr,i)
      geom.setAttribute('color', new T.BufferAttribute(arr,3))
    }
    if (!buckets.has(o.material)) buckets.set(o.material,[])
    buckets.get(o.material).push(geom)
    g.remove(o)
  }
  for (const [mat,geoms] of buckets) {
    const baked = new T.Mesh(geoms.length===1 ? geoms[0] : mergeGeometries(geoms),mat)
    baked.castShadow = mat !== glow
    baked.receiveShadow = true
    g.add(baked)
  }
}

// Elliptical cross-sections with circumferential creases in the fabric.
// Profile rows are [height, half width, half depth, front/back offset].
function fabric(g,c,profile,wrinkle=.004,phase=0,n=32,bands=[]) {
  const p=[],uv=[],idx=[],rgb=[],base=new T.Color(c)
  const stripes=bands.map(([a,b,color])=>[a,b,new T.Color(color)])
  const tint=new T.Color()
  let row = 0
  for(let k=1;k<profile.length;k++) {
    const a=profile[k-1], b=profile[k], count=Math.max(2,Math.ceil((b[0]-a[0])/.008))
    for(let j=(k===1?0:1);j<=count;j++) {
      const t=j/count
      const mix=i=>(a[i]||0)*(1-t)+(b[i]||0)*t
      const y=mix(0)
      for(let i=0;i<n;i++) {
        const q=i/n*2*PI
        const fold = wrinkle * (.49*Math.sin(99*y + 2.5*Math.cos(q+phase+9*y)) +
          .26*Math.cos(149*y + 2.9*Math.cos(2*q+5*y)) + .25*Math.sin(8*q+phase+8*y))
        const sewing=Math.max(0,1-7*Math.abs(Math.sin(q)))
        const seam=1-.197*sewing
        const occlusion=seam*(.935+.17*fold/Math.max(.001,wrinkle))
        tint.copy(base)
        for(const [low,high,band] of stripes)if(y>=low&&y<=high)tint.copy(band)
        tint.multiplyScalar(occlusion)
        rgb.push(tint.r,tint.g,tint.b)
        p.push((mix(1)+fold)*Math.cos(q),y,(mix(2)+fold)*Math.sin(q)+mix(3))
        uv.push(i/n,y)
        if (row) {
          const u=(row-1)*n+i,v=(row-1)*n+(i+1)%n
          idx.push(u,u+n,v,v,u+n,v+n)
        }
      }
      row++
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  part(g,geo,c,0,0,0,null,textile)
}

// Flexible bellows on the rotating seals. The raised ridges share vertices
// with the valleys so they remain closed under the moving fabric.
function bellows(g,y,r,h,count,c){
  const profile=[]
  const step=h/count
  for(let j=0;j<count;j++){
    const t=y-h/2+j*step
    profile.push([r*.89,t],[r,t+.26*step],[r,t+.56*step],[r*.89,t+.87*step])
  }
  const geo=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),32)
  part(g,geo,c,0,0,0)
}

function screw(g,x,y,z,size,side=0){
  const rot=side?Z:X
  cyl(g,alloy,x,y,z,size,size*.55,rot,metal,8)
  cyl(g,rubber,x+side*size*.25,y,z+(side?0:Math.sign(z))*size*.25,size*.47,size*.22,rot,painted,6)
}

const decals = new Map()
function label(g,text,x,y,z,w,h,rot,fg='#192029',bg='#e7e7df') {
  if (typeof document === 'undefined') return
  const key = [text,w/h,fg,bg].join()
  if (!decals.has(key)) {
    const cv = document.createElement('canvas')
    cv.width=512; cv.height=Math.round(cv.width*h/w)
    const ctx = cv.getContext('2d')
    ctx.fillStyle=bg; ctx.fillRect(0,0,cv.width,cv.height)
    ctx.font='900 '+Math.floor(cv.height*.91)+'px Arial,sans-serif'
    ctx.textBaseline='middle'; ctx.textAlign='center'; ctx.fillStyle=fg
    ctx.fillText(text,cv.width*.5,cv.height*.55,cv.width*.93)
    const map = new T.CanvasTexture(cv)
    map.anisotropy = 4; map.colorSpace = T.SRGBColorSpace
    decals.set(key,new T.MeshStandardMaterial({map,roughness:.65}))
  }
  part(g,new T.PlaneGeometry(w,h),0xffffff,x,y,z,rot,decals.get(key))
}

// The visor, seal and retaining rim share boundary rings, so they stay
// concentric in a close-up as well as in the chase camera.
function visorRings(neck,sections,color,material){
  const vertices=[],uv=[],indices=[],segments=96
  sections.forEach(([rx,ry,z],j)=>{
    for(let i=0;i<segments;i++){
      const a=i*2*PI/segments
      vertices.push(rx*Math.cos(a),.194+ry*Math.sin(a),z)
      uv.push(i/segments,j/(sections.length-1))
      if(j){
        const k=j*segments+i,m=j*segments+(i+1)%segments
        indices.push(k-segments,m,k,k-segments,m-segments,m)
      }
    }
  })
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices);geometry.computeVertexNormals()
  if(material===visor){
    // Analytic ellipsoid normals keep even the pole of the lens seamless.
    const p=geometry.attributes.position,n=geometry.attributes.normal,v=vec(0,0,0)
    for(let i=0;i<p.count;i++){
      v.set(p.getX(i)/(.235*.235),(p.getY(i)-.194)/(.195*.195),(p.getZ(i)+.096)/(.222*.222)).normalize()
      n.setXYZ(i,v.x,v.y,v.z)
    }
  }
  part(neck,geometry,color,0,0,0,null,material)
}
function helmet(neck) {
  ball(neck,chalk,0,.202,0,.243,.246,.238,painted,64)
  const dome=[]
  for(let i=0;i<=30;i++){
    const a=i*1.11/30
    dome.push([.235*Math.sin(a),.195*Math.sin(a),-.096-.222*Math.cos(a)])
  }
  visorRings(neck,dome,0xffffff,visor)
  const gasket=[.217,.181,-.196],rim=[.228,.191,-.181]
  visorRings(neck,[dome.at(-1),[.211,.176,-.199],[.213,.177,-.201],[.216,.18,-.199],gasket],rubber,painted)
  visorRings(neck,[gasket,[.219,.183,-.195],[.22,.184,-.192]],alloy,metal)
  visorRings(neck,[[.22,.184,-.192],[.224,.188,-.189],rim],charcoal,painted)
  visorRings(neck,[rim,[.232,.195,-.176],[.234,.197,-.169]],grey,metal)
  visorRings(neck,[[.234,.197,-.169],[.233,.197,-.167],[.231,.196,-.157]],rubber,painted)
  visorRings(neck,[[.231,.196,-.157],[.238,.203,-.156],[.242,.207,-.14],[.247,.214,-.106],[.238,.215,-.058],[.202,.185,.003]],basalt,painted)
  // Curved seam in the two-piece helmet shell.
  const arc=[]
  for(let j=0;j<=24;j++){
    const q=j*PI/24
    arc.push([.2435*Math.cos(q),.202+.2465*Math.sin(q),.009])
  }
  tube(neck,grey,arc,.00185,metal,36)
  tube(neck,ivory,arc.map(([x,y,z])=>[x,y,z-.005]),.003,painted,36)
  for (const s of [-1,1]) {
    const y=.191,z=.01
    // Visor pivot with a recessed bearing, retaining lugs and safety catch.
    cyl(neck,charcoal,s*.225,y,z,.11,.052,Z,painted,52)
    cyl(neck,grey,s*.246,y,z,.102,.031,Z,metal,48)
    cyl(neck,ivory,s*.256,y,z,.094,.024,Z,painted,48)
    cyl(neck,alloy,s*.268,y,z,.071,.011,Z,metal,44)
    cyl(neck,charcoal,s*.272,y,z,.062,.01,Z,painted,44)
    cyl(neck,grey,s*.277,y,z,.052,.01,Z,metal,44)
    cyl(neck,basalt,s*.281,y,z,.039,.01,Z,metal,32)
    cyl(neck,alloy,s*.284,y,z,.029,.008,Z,metal,12)
    cyl(neck,rubber,s*.288,y,z,.019,.004,Z,painted,8)
    box(neck,orange,s*.291,y,z,.004,.01,.03,0,[.2,0,0])
    for(let j=0;j<8;j++){
      const a=PI/4*j
      screw(neck,.269*s,y+.082*Math.cos(a),z+.082*Math.sin(a),.005,s)
      box(neck,j<3?orange:alloy,s*.279,y+.056*Math.cos(a),z+.056*Math.sin(a),.005,.012,.006,0,[a,0,0])
    }
    // Forward work lights in a low profile hinged rail.
    box(neck,basalt,s*.219,.298,-.055,.059,.064,.19,.021)
    box(neck,chalk,s*.226,.312,-.069,.062,.058,.171,.018)
    box(neck,grey,s*.257,.314,-.076,.005,.039,.108,.002)
    for(let i=-3;i<=3;i++)box(neck,rubber,s*.26,.314,i*.013-.074,.003,.026,.006,0,[-.24,0,0])
    screw(neck,s*.257,.316,-.139,.005,s)
    screw(neck,s*.257,.316,-.008,.005,s)
    cyl(neck,alloy,s*.228,.312,-.155,.028,.019,X,metal,32)
    cyl(neck,charcoal,s*.228,.312,-.164,.026,.02,X,painted,32)
    cyl(neck,grey,s*.228,.312,-.174,.022,.005,X,metal,28)
    cyl(neck,0xf2fbff,s*.228,.312,-.177,.017,.004,X,glow,24)
    tube(neck,basalt,[[s*.221,.302,.026],[s*.21,.303,.072],[s*.196,.276,.121],[s*.181,.225,.141]],.011)
    box(neck,rust,s*.205,.236,.116,.037,.106,.045,.01)
    box(neck,orange,s*.219,.242,.117,.018,.065,.035,.006)
    for(const y1 of [.23,.241,.252])box(neck,basalt,s*.229,y1,.117,.004,.004,.026)
    box(neck,orange,s*.141,.20,.188,.041,.104,.023,.008,[0,s*.57,0])
    box(neck,alloy,s*.091,.23,.222,.028,.035,.019,.006,[0,s*.42,0])
    tube(neck,alloy,[[s*.223,.117,.031],[s*.211,.091,.064],[s*.16,.088,.14],[s*.075,.101,.195]],.006,metal)
  }
  box(neck,ivory,0,.152,.225,.181,.084,.033,.013)
  for(let i=-3;i<=3;i++) box(neck,grey,i*.019,.151,.243,.009,.037,.005)
  box(neck,basalt,0,.088,.22,.147,.022,.019,.005)
  box(neck,light,0,.089,.231,.091,.009,.004,0,null,glow)
}

function backpack(g) {
  box(g,basalt,0,1.211,.187,.47,.62,.192,.054)
  box(g,ivory,0,1.234,.25,.485,.588,.205,.04)
  box(g,grey,0,1.245,.344,.436,.526,.061,.027)
  box(g,charcoal,0,1.229,.375,.397,.482,.032,.022)
  box(g,chalk,0,1.302,.39,.372,.308,.048,.026)
  box(g,orange,0,1.425,.407,.369,.055,.022,.008)
  box(g,basalt,0,1.338,.414,.301,.073,.02,.011)
  for (let j=0;j<11;j++) box(g,light,(j-5)*.024,1.338,.426,.019,.033,.005,0,null,glow)
  label(g,'EVA  07',0,1.245,.415,.23,.078)
  box(g,basalt,0,1.180,.415,.205,.009,.004)
  for(let i=0;i<5;i++) box(g,i%2?grey:basalt,0,1.047+i*.017,.407,.246,.011,.022,.002)
  box(g,canvas,0,1.006,.393,.361,.042,.047,.009)
  box(g,basalt,0,.95,.247,.396,.083,.229,.025)
  for(const s of [-1,1]) {
    for(const y of [1.213,1.397])screw(g,s*.159,y,.418,.009)
    for(const y of [1.46,1.018])screw(g,s*.131,y,.42,.0075)
    box(g,charcoal,s*.207,1.251,.364,.019,.367,.036,.006)
    for(let i=0;i<7;i++)box(g,alloy,s*.207,1.151+i*.035,.386,.017,.009,.014)
    tube(g,charcoal,[[.189*s,1.501,.303],[.263*s,1.499,.268],[.279*s,1.412,.218],
      [.27*s,1.335,.223],[.254*s,1.016,.22],[.191*s,.955,.281]],.011)
    cyl(g,alloy,.226*s,1.208,.283,.047,.451,null,metal)
    cyl(g,canvas,.226*s,1.247,.283,.05,.293)
    for (const y of [1.073,1.375]) {
      cyl(g,basalt,.226*s,y,.283,.052,.044)
      cyl(g,orange,.226*s,y+.002,.283,.054,.024)
    }
    box(g,alloy,s*.155,1.079,.407,.039,.087,.029,.008)
    box(g,orange,s*.159,1.077,.424,.021,.042,.008,.003)
    for(const y of [1.47,1.006]) box(g,basalt,.184*s,y,.378,.035,.027,.045,.007)
    cyl(g,grey,.147*s,.96,.31,.044,.081,null,metal)
    tube(g,s<0?charcoal:rust,[[.147*s,.98,.31],[.16*s,.888,.284],[.241*s,.865,.116],[.226*s,.94,-.05],[.175*s,.995,-.159]],.021)
    cyl(g,grey,.175*s,.998,-.154,.035,.062,X,metal)
    cyl(g,basalt,.175*s,.998,-.191,.026,.021,X)
  }
  cyl(g,basalt,-.197,1.542,.276,.02,.106)
  cyl(g,grey,-.197,1.662,.276,.007,.168)
  cyl(g,orange,-.197,1.754,.276,.009,.017)
}

function chest(g){
  box(g,basalt,0,1.262,-.151,.322,.239,.1,.033)
  box(g,canvas,0,1.267,-.183,.315,.245,.074,.029)
  box(g,ivory,0,1.273,-.199,.304,.224,.058,.024)
  box(g,grey,0,1.31,-.23,.264,.102,.018,.009)
  box(g,charcoal,0,1.31,-.239,.257,.093,.012,.005)
  box(g,rubber,0,1.31,-.245,.237,.076,.009,.004)
  box(g,0x06252d,0,1.31,-.25,.223,.064,.004,0,null,glow)
  // Helmet telemetry has discrete channels and a luminous pulse trace.
  for(let j=0;j<3;j++){
    box(g,0x2a6470,-.052,1.286+.024*j,-.253,.11,.001,.001,0,null,glow)
    box(g,j===0?0xffb648:light,.053,1.293+.017*j,-.254,.053-.011*j,.004,.002,0,null,glow)
    for(let i=0;i<3;i++)box(g,j===0?0xfeaf4c:light,.078+i*.011,1.293+.017*j,-.255,.008,.006,.002,0,null,glow)
  }
  const chart=[[-.105,0],[-.09,0],[-.08,.004],[-.074,0],[-.066,0],[-.061,-.008],
    [-.055,.023],[-.05,-.014],[-.046,0],[-.035,0],[-.029,.006],[-.024,0],[-.001,0]]
  tube(g,light,chart.map(([x,y])=>[x,y+1.309,-.255]),.0014,glow,35)
  for(const s of [-1,1]){
    for(const y of [1.344,1.19])screw(g,.137*s,y,-.229,.007)
    box(g,basalt,s*.153,1.277,-.202,.017,.087,.038,.006)
    box(g,alloy,s*.153,1.279,-.224,.013,.057,.025,.004)
    for(let i=0;i<5;i++)box(g,basalt,s*.102,1.185+i*.013,-.229,.029,.007,.006)
    tube(g,alloy,[[s*.077,1.242,-.222],[s*.077,1.239,-.257],
      [s*.077,1.19,-.257],[s*.077,1.186,-.222]],.004,metal)
  }
  box(g,grey,0,1.212,-.228,.139,.062,.009,.004)
  for(let j=-1;j<=1;j++){
    const x=j*.044
    cyl(g,charcoal,x,1.215,-.234,.02,.011,X)
    cyl(g,alloy,x,1.215,-.241,.017,.007,X,metal,10)
    cyl(g,j===-1?orange:basalt,x,1.215,-.25,.012,.017,X,painted,12)
    box(g,chalk,x,1.215,-.259,.003,.016,.002,0,[0,0,.23+.42*j])
  }
  box(g,orange,0,1.179,-.229,.056,.006,.006)
}

function neckRing(g) {
  for(const [y,r,h,c] of [[1.412,.206,.019,charcoal],[1.427,.22,.013,alloy],
    [1.44,.218,.014,basalt],[1.452,.219,.011,grey],[1.464,.216,.016,charcoal],
    [1.478,.212,.012,alloy],[1.49,.207,.014,basalt]]){
    cyl(g,c,0,y,0,r,h,null,metal,56)
  }
  ring(g,0xb8c6ca,0,1.458,0,.216,.003,X,metal,52)
  for(let i=0;i<20;i++){
    const a=i*PI/10,c=Math.cos(a),s=Math.sin(a)
    box(g,i%5===0?orange:alloy,.219*s,1.441,.219*c,.023,.022,.009,.002,[0,a,0],metal)
    box(g,rubber,.225*s,1.441,.225*c,.009,.014,.003,0,[0,a,0])
  }
}

function arm(g,s) {
  const shoulder=group(g,s*.281,1.34,0)
  // The pressure bladder and the dyed identification stripe form a single
  // surface. Separate rigid bands used to cut through the moving sleeve.
  fabric(shoulder,ivory,[[-.282,.076,.082],[-.25,.091,.093],[-.204,.096,.096],
    [-.175,.094,.1],[-.152,.099,.105],[-.146,.099,.106],[-.143,.098,.106],
    [-.088,.107,.113],[-.085,.108,.113],[-.067,.108,.112],[-.045,.114,.121],
    [.002,.116,.125],[.044,.107,.117],[.069,.088,.096],[.088,.064,.072],
    [.101,.032,.04],[.105,.002,.002]],.0037,s,44,
    [[-.172,-.157,grey],[-.146,-.087,orange],[-.115,-.11,rust],[-.057,-.048,canvas]])
  // The piping of the mission patch sits above the folded sleeve.
  const badge=group(shoulder,s*.113,.007,0)
  badge.rotation.y=s*PI/2
  badge.rotation.z=-s*.064
  cyl(badge,basalt,0,0,-.002,.049,.018,X,textile,36)
  cyl(badge,0x172d40,0,0,.007,.042,.004,X,textile,36)
  ring(badge,canvas,0,0,.009,.044,.0017,null,textile,32)
  const orbital=[]
  for(let j=0;j<=20;j++){
    const q=j*PI/10,x=.039*Math.cos(q),y=.011*Math.sin(q)
    orbital.push([x*.84-y*.54,x*.54+y*.84,.011])
  }
  tube(badge,orange,orbital,.0024,textile)
  cyl(badge,chalk,-.005,.003,.012,.014,.004,X,textile,24)
  cyl(badge,0x172d40,.001,.008,.014,.012,.004,X,textile,24)
  box(badge,chalk,.014,.019,.014,.015,.003,.003)
  box(badge,chalk,.014,.019,.014,.003,.015,.003)
  const elbow = group(shoulder,0,-.316,0)
  ball(elbow,charcoal,0,0,0,.079,.092,.081)
  bellows(elbow,0,.09,.121,6,grey)
  fabric(elbow,chalk,[[-.241,.072,.068],[-.19,.084,.08],[-.093,.093,.088],[-.05,.085,.084]],.004,s)
  box(elbow,s<0?grey:canvas,s*.067,-.142,0,.053,.126,.128,.016)
  if(s<0) {
    box(elbow,charcoal,s*.095,-.142,0,.009,.103,.101)
    box(elbow,0x13465c,s*.1,-.141,0,.004,.074,.069,0,null,glow)
    for(let i=0;i<4;i++)box(elbow,light,s*.103,-.162+i*.014,0,.002,.004,.051-.007*i,0,null,glow)
  }
  cyl(elbow,basalt,0,-.24,0,.083,.045)
  cyl(elbow,orange,0,-.252,0,.084,.022)
  cyl(elbow,alloy,0,-.27,0,.076,.014,null,metal)
  ball(elbow,canvas,0,-.317,0,.067,.079,.075,textile)
  box(elbow,basalt,s*.044,-.318,0,.034,.078,.104,.014)
  for(let j=0;j<4;j++) {
    const len=.083-.004*Math.abs(j-1)
    box(elbow,rubber,0,-.374,j*.031-.046,.073,len,.029,.012,[0,0,-.35*s])
  }
  ball(elbow,grey,-.039*s,-.335,-.064,.028,.044,.029)
  return {shoulder,elbow}
}

function leg(g,s) {
  const hip=group(g,s*.121,.91,0)
  fabric(hip,ivory,[[-.327,.091,.092],[-.287,.108,.107],[-.188,.115,.116],[-.173,.112,.116],
    [-.148,.112,.117],[-.14,.116,.12],[-.047,.113,.12],[.025,.105,.104],[.088,.08,.09]],.0054,s,32,
    [[-.175,-.147,basalt],[-.319,-.297,grey]])
  box(hip,canvas,s*.105,-.165,-.01,.069,.167,.174,.022)
  box(hip,chalk,s*.129,-.116,-.01,.037,.065,.179,.011)
  box(hip,grey,s*.147,-.14,-.01,.012,.042,.047,.004)
  const knee=group(hip,0,-.375,0)
  ball(knee,charcoal,0,0,0,.093,.107,.093)
  bellows(knee,0,.106,.139,6,grey)
  box(knee,canvas,0,-.012,-.089,.167,.172,.059,.027)
  box(knee,alloy,0,-.018,-.117,.129,.12,.022,.016)
  fabric(knee,ivory,[[-.323,.089,.09],[-.279,.094,.108],[-.207,.102,.112,.008],
    [-.188,.103,.113,.008],[-.144,.106,.116,.009],[-.074,.104,.102],[-.054,.091,.09]],
    .0056,s,32,[[-.189,-.143,orange],[-.211,-.201,grey]])
  bellows(knee,-.333,.102,.074,3,basalt)
  const foot=group(knee,0,-.38,0)
  box(foot,grey,0,-.04,-.044,.207,.164,.304,.045)
  box(foot,basalt,0,-.076,-.116,.209,.095,.213,.043)
  box(foot,canvas,0,.001,-.029,.197,.084,.198,.02)
  box(foot,rubber,0,-.119,-.062,.222,.047,.334,.013)
  for(let i=0;i<9;i++) box(foot,charcoal,0,-.145,-.203+i*.036,.215,.02,.023,.003)
  box(foot,orange,0,-.07,.108,.134,.028,.012,.004)
  return {hip,knee,foot}
}

export function createAstronaut() {
  const actor = group(), body=group(actor), spine=group(body,0,.93,0)
  const upper=group(spine,0,-.93,0)
  actor.name = 'EVA 07'
  ball(body,basalt,0,.95,0,.232,.15,.157)
  fabric(upper,ivory,[[.92,.201,.152],[1.05,.208,.159],[1.14,.216,.17],[1.27,.245,.174],[1.364,.243,.174],[1.413,.223,.16],[1.448,.171,.149]],.004,0,56)
  box(upper,basalt,0,1.006,0,.443,.087,.335,.035)
  box(upper,alloy,0,1.009,-.17,.124,.073,.028,.012)
  box(upper,orange,0,1.009,-.186,.068,.041,.014,.006)
  neckRing(upper)
  const neck=group(upper,0,1.473,-.023)
  helmet(neck)
  backpack(upper)
  chest(upper)
  const limbs = [-1,1].map(s=>{
    tube(upper,basalt,[[s*.207,1.37,.13],[s*.212,1.406,-.04],[s*.192,1.35,-.156],[s*.184,1.17,-.162],[s*.16,1.045,-.094]],.019)
    box(upper,orange,s*.184,1.264,-.179,.035,.055,.018,.003)
    for(const y of [1.216,1.3])cyl(upper,alloy,s*.189,y,-.164,.023,.019,null,metal)
    for(let j=0;j<6;j++)cyl(upper,grey,s*(.182+j*.001),1.143+j*.01,-.156-j*.0012,.021,.003)
    return {s,...arm(upper,s),...leg(body,s)}
  })
  bake(actor)
  // Mirror suit oxygen on the segmented PLSS indicator without extra meshes.
  const leds=upper.children.find(child=>child.material===glow).geometry.attributes
  const ranges=[]
  for (let i=0;i<leds.position.count;i++) {
    if (leds.position.getZ(i)>.42) ranges.push([i,Math.round(leds.position.getX(i)/.024)+5])
  }
  const on=new T.Color(light), low=new T.Color(0xff6419), off=new T.Color(0x263440)
  let previous=11
  actor.userData.setOxygen = percent=>{
    const count=T.MathUtils.clamp(Math.ceil(percent*.11),0,11)
    if (previous===count) return
    previous=count
    for (const [i,segment] of ranges) {
      const color=segment>=count ? off : count<=3 ? low : on
      leds.color.setXYZ(i,color.r,color.g,color.b)
    }
    leds.color.needsUpdate=true
  }
  let step=0,last,pace=0
  actor.userData.animate = (time,speed=0,airborne=false,seated=false)=>{
    const dt=last===undefined ? 1/60 : T.MathUtils.clamp(time-last,0,.1)
    last=time
    const target=Math.min(1,Math.abs(speed)*.36)
    pace=seated ? 0 : T.MathUtils.damp(pace,target,13,dt)
    step+=(5.6+Math.min(4,Math.abs(speed)))*dt*Math.sign(speed||1)
    const phase=Math.sin(step), bounce=Math.cos(step*2)
    const air=airborne&&!seated, idle=seated ? 0 : Math.sin(time*1.9)*(1-pace)
    body.position.y=seated ? 0 : -.003+pace*(.012+.028*bounce)
    spine.rotation.set(seated ? -.052 : -.089*pace, -.091*phase*pace, .023*phase*pace)
    upper.position.y = -.93+.005*idle
    neck.rotation.set(seated?.047:.008*idle+.057*pace,.024*idle+.065*phase*pace,0)
    for (const {s,shoulder,elbow,hip,knee,foot} of limbs) {
      const swing=phase*s, lift=Math.max(0,Math.cos(step)*s)
      hip.rotation.set(seated?1.45:air?.49+s*.25:.052+pace*(.47*swing+.217*lift),0,s*(seated?.075:.028))
      knee.rotation.x=seated?-1.18:air?-.81+s*.22:-.092-pace*(.61*lift+.069)
      foot.rotation.x=seated?-.31:air?.12:.04+.14*pace*lift
      shoulder.rotation.set(seated?.56:air?.43-.16*s:-.105-.48*swing*pace+.013*idle,0,s*(seated?.032:air?.48:.157+.019*idle))
      elbow.rotation.x=seated?1.02:air?.53:.31+.41*pace
      elbow.rotation.z=-s*(seated?.13:.087)
    }
  }
  actor.userData.animate(0)
  return actor
}

const wheelRadius=.45
// The outer tread and bead are cast in one piece, including the chamfered
// shoulder. Metal cleats sit on the high points of the chevrons.
function tread(tire) {
  const section=[[-.166,.313],[-.188,.354],[-.189,.383],[-.176,.405],
    [-.142,.415],[-.111,.418],[0,.419],[.111,.418],[.142,.415],
    [.176,.405],[.189,.383],[.188,.354],[.166,.313]]
  const profile=section.map(([x,r])=>new T.Vector2(r,x))
  part(tire, new T.LatheGeometry(profile,40),0x24292e,0,0,0,Z)
  for(let j=0;j<30;j++) {
    const a=j*PI/15
    for (const v of [-1,1]){
      const y=Math.cos(a),z=Math.sin(a),tint=j%2?0x34393d:0x313539
      box(tire,tint,v*.087,y*.425,z*.425,.199,.043,.048,0,[a,.29*v,0])
      box(tire,0x606467,v*.088,y*.446,z*.446,.178,.005,.021,0,[a,.29*v,0],metal)
      box(tire,tint,v*.186,Math.cos(a-.063)*.398,Math.sin(a-.063)*.398,
        .029,.067,.043,0,[a-.063,0,-.36*v])
    }
  }
}

function wheel(parent,s,z) {
  const pivot=group(parent,s*1.052,wheelRadius,z), tire=group(pivot)
  tread(tire)
  for (const side of [-1,1]) {
    cyl(tire,rubber,.159*side,0,0,.388,.022,Z,painted,40)
    ring(tire,basalt,.169*side,0,0,.349,.014,[0,PI/2,0],painted,36)
    cyl(tire,grey,.172*side,0,0,.281,.024,Z,metal,28)
    cyl(tire,basalt,.187*side,0,0,.236,.025,Z,painted,28)
    ring(tire,alloy,.193*side,0,0,.258,.025,[0,PI/2,0],metal)
  }
  ring(tire,0x51575a,s*.184,0,0,.342,.007,[0,PI/2,0],painted,40)
  ring(tire,basalt,s*.188,0,0,.305,.016,[0,PI/2,0],painted,40)
  ring(tire,ivory,s*.207,0,0,.275,.009,[0,PI/2,0],metal,40)
  for(let j=0;j<8;j++) {
    const a=j*PI/4
    box(tire,alloy,s*.191,.165*Math.cos(a),.165*Math.sin(a),.05,.136,.054,0,[a,0,0],metal)
    cyl(tire,basalt,s*.222,.219*Math.cos(a),.219*Math.sin(a),.014,.017,Z,painted,6)
    cyl(tire,alloy,s*.234,.219*Math.cos(a),.219*Math.sin(a),.009,.011,Z,metal,6)
    cyl(tire,charcoal,s*.249,.105*Math.cos(a),.105*Math.sin(a),.012,.011,Z,painted,6)
  }
  cyl(tire,orange,s*.214,0,0,.126,.065,Z,painted,12)
  cyl(tire,basalt,s*.25,0,0,.093,.024,Z,metal,12)
  cyl(tire,alloy,s*.265,0,0,.051,.022,Z,metal,8)

  // Twin A-arms with a bright damper.
  for (const v of [-1,1]) {
    rod(parent,grey,[.43*s,.44,z+.34*v],[s*.967,.378,z],.044,metal)
    rod(parent,alloy,[.48*s,.63,z+.31*v],[s*.939,.538,z],.031,metal)
  }
  rod(parent,basalt,[.52*s,.79,z],[.83*s,.56,z],.049)
  const coil=[]
  for(let j=0;j<=60;j++) {
    const q=j*PI/5,t=.08+.86*j/60
    coil.push([s*(.52+.31*t+.04*Math.cos(q)),.79-.23*t+.054*Math.cos(q),z+.067*Math.sin(q)])
  }
  tube(parent,orange,coil,.012,painted,60)
  rod(parent,grey,[.5*s,.804,z],[.545*s,.771,z],.08,metal)
  rod(parent,grey,[.806*s,.578,z],[.852*s,.544,z],.08,metal)
  rod(parent,alloy,[.78*s,.598,z],[.928*s,.48,z],.036,metal)
  rod(parent,basalt,[s*.712,.45,z],[s*.949,.45,z],.094)
  return {tire,pivot,z}
}

function deck(g) {
  box(g,basalt,0,.433,0,1.32,.231,3.61,.057)
  box(g,grey,0,.493,0,1.58,.127,3.92,.028)
  box(g,basalt,0,.573,-.05,1.45,.106,3.75,.036)
  for(const s of [-1,1]) {
    tube(g,alloy,[[.64*s,.46,-1.89],[.69*s,.445,-1.075],[.769*s,.403,-.84],[.769*s,.403,-.421],[.677*s,.49,-.112],[.71*s,.47,1.94]],.038,metal)
    box(g,orange,s*.836,.39,-.737,.253,.052,.416,.007)
    for(let j=0;j<5;j++) box(g,basalt,s*.856,.419,-.88+j*.073,.175,.014,.031)
    box(g,canvas,s*.638,.679,.039,.186,.206,1.788,.04)
    box(g,basalt,s*.646,.789,.039,.21,.06,1.781,.009)
    for(const z of [-1.49,1.49]) {
      box(g,ivory,s*1.002,.984,z,.466,.062,.683,.012)
      box(g,orange,s*1.208,.984,z,.059,.066,.688,.008)
      for(const x of [.87,.978,1.086]){
        box(g,canvas,s*x,1.016,z,.029,.015,.564,.006)
      }
      for(const v of [-1,1]) {
        screw(g,s*1.236,.984,z+v*.282,.018,s)
        cyl(g,grey,s*.824,1.015,z+v*.274,.021,.012,null,metal,8)
        cyl(g,grey,s*1.149,1.015,z+v*.274,.021,.012,null,metal,8)
        box(g,grey,s*1.002,.915,z+.428*v,.465,.044,.243,.008,[-.56*v,0,0])
        rod(g,grey,[s*.69,.554,z+.54*v],[s*.945,.956,z+.248*v],.022,metal)
      }
    }
    box(g,ivory,s*1.002,.995,0,.433,.049,.547,.011)
    box(g,orange,s*1.177,.996,0,.068,.053,.539)
    rod(g,alloy,[s*.677,.679,0],[s*.97,.967,0],.039,metal)
    for(let j=0;j<5;j++) box(g,charcoal,s*.939,.023+1,j*.082-.164,.198,.006,.027)
  }
}

function cabin(g) {
  // The seat leaves a recess behind the astronaut for the life support pack.
  box(g,grey,0,.695,.206,.685,.235,.635,.042)
  box(g,charcoal,0,.807,.171,.69,.113,.602,.045)
  for(const s of [-1,1]) {
    box(g,basalt,s*.299,.863,.19,.074,.147,.597,.031)
    box(g,basalt,s*.309,1.146,.45,.106,.662,.132,.041,[.136,0,0])
    box(g,orange,s*.311,1.343,.475,.111,.067,.14,.013,[.136,0,0])
    rod(g,grey,[.305*s,.647,.538],[.305*s,1.44,.62],.033,metal)
    box(g,grey,s*.149,.658,-.497,.219,.069,.211,.014,[.26,0,0])
    // Roll-over protection, slightly angled A-pillars and bare metal couplings.
    const shell=[
      [s*.65,.734,-1.034],[s*.65,1.319,-.969],[s*.611,1.985,-.667],
      [s*.588,2.084,-.484],[s*.577,2.112,.512],[s*.599,2.038,.7],
      [s*.653,1.648,.777],[s*.682,.711,.897]]
    tube(g,basalt,shell,.043,painted,38)
    rod(g,orange,[s*.631,1.603,-.845],[s*.613,1.92,-.706],.048)
    rod(g,alloy,[s*.65,.8,-1.018],[s*.65,1.225,-.986],.056,metal)
    rod(g,ivory,[s*.609,1.905,.734],[s*.671,.83,1.57],.042)
    rod(g,basalt,[s*.65,1.055,.842],[s*.65,1.22,1.358],.033)
    rod(g,grey,[s*.59,2.12,.52],[s*.579,2.078,-.517],.051,metal)
    for(const z of [-.421,.425]) {
      rod(g,basalt,[s*.59,2.1,z-.044],[s*.59,2.1,z+.044],.069)
      screw(g,s*.655,2.105,z,.019,s)
    }
    tube(g,orange,[[s*.652,1.281,-.944],[s*.672,1.31,-.693],[s*.668,1.245,-.648],
      [s*.66,1.102,-.654],[s*.645,1.074,-.992]],.017,metal)
    tube(g,grey,[[s*.624,.767,.848],[s*.641,1.157,.778],[s*.625,1.508,.813],
      [s*.607,1.521,.907],[s*.582,1.426,1.124]],.017)
    rod(g,alloy,[s*.615,1.235,-.897],[s*.817,1.416,-.897],.019,metal)
    box(g,charcoal,s*.837,1.461,-.886,.166,.198,.066,.019,[0,-s*.18,0])
    box(g,alloy,s*.833,1.46,-.855,.142,.173,.014,.004,[0,-s*.18,0],metal)
  }
  for(const z of [-.51,.512]) rod(g,basalt,[-.59,2.098,z],[.59,2.098,z],.04)
  rod(g,grey,[-.636,1.528,.813],[.636,1.528,.813],.033,metal)
  rod(g,grey,[-.623,.863,.801],[.623,1.52,.794],.027,metal)
  box(g,ivory,0,2.125,-.502,1.197,.087,.197,.017)
  box(g,basalt,0,2.143,-.591,.824,.081,.065,.011)
  for (let j=-6;j<=6;j++) box(g,0xf3ffff,j*.062,2.144,-.626,.05,.047,.012,0,null,glow)
  box(g,basalt,0,1.123,-.846,1.181,.203,.349,.044)
  box(g,grey,0,1.223,-.776,.883,.268,.145,.018,[-.516,0,0],metal)
  box(g,charcoal,0,1.269,-.712,.844,.239,.027,.012,[-.516,0,0])
  for(const s of [-1,1]) {
    box(g,0x106075,.241*s,1.272,-.697,.283,.165,.012,.003,[-.516,0,0],glow)
    for(let j=0;j<4;j++) box(g,light,s*.241,1.225+j*.031,-.663-j*.017,.208-j*.021,.007,.006,0,[-.516,0,0],glow)
    rod(g,basalt,[.13*s,1.054,-.706],[.246*s,1.177,-.406],.024)
    rod(g,charcoal,[.246*s,1.182,-.406],[.317*s,1.15,-.406],.041)
    box(g,orange,.307*s,1.188,-.403,.029,.024,.027)
  }
  cyl(g,alloy,0,1.275,-.693,.076,.041,[PI/2-.516,0,0],metal)
  cyl(g,charcoal,0,1.287,-.673,.058,.017,[PI/2-.516,0,0])
}

function hood(g) {
  box(g,basalt,0,.786,-1.469,1.456,.488,1.005,.078)
  box(g,ivory,0,.976,-1.42,1.48,.236,1.004,.046,[-.222,0,0])
  box(g,orange,0,.992,-1.427,.726,.234,1.006,.027,[-.222,0,0])
  box(g,basalt,0,.769,-1.966,.674,.264,.092,.023)
  for(let j=0;j<6;j++) box(g,grey,0,.689+j*.035,-2.017,.592,.012,.021)
  for(let j=-2;j<=2;j++) box(g,basalt,j*.117,.777,-2.021,.012,.211,.021)
  box(g,alloy,0,.486,-1.968,1.513,.143,.239,.028,null,metal)
  box(g,basalt,0,.553,-2.067,.758,.168,.051,.024)
  label(g,'LRV   /   07',0,.561,-2.094,.541,.113,[0,PI,0],'#f7f7ee','#151a21')
  for (const s of [-1,1]) {
    box(g,alloy,s*.52,.793,-1.986,.361,.231,.094,.024,null,metal)
    box(g,basalt,s*.52,.797,-2.032,.333,.189,.047,.019)
    for (const v of [-1,1]) {
      screw(g,s*.669,.797+v*.073,-2.057,.012)
      screw(g,s*.371,.797+v*.073,-2.057,.012)
    }
    for (const d of [-1,1]) {
      cyl(g,grey,s*.519+d*.078,.798,-2.063,.073,.037,X,metal,16)
      cyl(g,0xeaffff,s*.519+d*.078,.798,-2.085,.057,.022,X,glow,16)
      ring(g,alloy,s*.519+d*.078,.798,-2.087,.061,.007,null,metal,20)
      box(g,alloy,s*.519+d*.078,.798,-2.1,.121,.008,.008,0,null,metal)
    }
    box(g,orange,s*.639,.51,-2.09,.121,.164,.093,.012)
    rod(g,basalt,[s*.663,.544,-2.127],[s*.773,.962,-1.836],.034)
    box(g,basalt,s*.539,1.122,-1.34,.231,.042,.386,.009,[-.222,0,0])
    for(let j=0;j<6;j++) box(g,grey,s*.539,1.114+j*.012,-1.475+j*.053,.196,.026,.025,0,[-.222,0,0])
    box(g,chalk,s*.306,1.129,-1.429,.036,.007,.903,0,[-.222,0,0])
    for(const z of [-1.786,-1.083]){
      box(g,basalt,s*.59,1.122+(z+1.34)*.226,z,.158,.027,.083,.009,[-.222,0,0])
      for(const x of [.539,.641])cyl(g,alloy,s*x,1.141+(z+1.34)*.226,z,.019,.01,[-.222,0,0],metal,8)
    }
  }
  label(g,'07',0,1.118,-1.436,.486,.333,[-PI/2-.222,0,PI],'#1c2021','#ff7417')
}

function cargo(g) {
  box(g,ivory,0,.754,1.451,1.484,.298,1.126,.041)
  box(g,charcoal,0,.76,2.014,1.377,.209,.07,.012)
  box(g,grey,0,.539,2.001,1.542,.089,.211,.019,null,metal)
  label(g,'LRV   /   07',0,.756,2.051,.531,.131,null,'#eff1ed','#171d22')
  for (const s of [-1,1]) {
    box(g,orange,s*.622,.518,2.073,.131,.117,.089,.016)
    for (let j=0;j<2;j++) {
      box(g,0xff411b,s*(.598-j*.134),.765,2.053,.109,.087,.028,.006,null,glow)
    }
    box(g,grey,s*.39,1.089,1.481,.648,.389,.967,.046)
    box(g,s>0?ivory:orange,s*.39,1.128,1.477,.622,.334,.947,.031)
    box(g,basalt,s*.39,1.282,1.478,.652,.046,.988,.008)
    box(g,s>0?ivory:orange,s*.39,1.338,1.477,.65,.092,.988,.014)
    for(let j=0;j<2;j++) {
      const x=(.195+j*.413)*s
      box(g,charcoal,x,1.388,1.479,.059,.013,.976)
      box(g,charcoal,x,1.171,1.969,.061,.423,.028)
      box(g,alloy,x,1.233,1.991,.082,.094,.03,.006,null,metal)
      box(g,charcoal,x,1.233,2.01,.056,.043,.009)
    }
    box(g,basalt,s*.392,1.178,1.954,.223,.097,.026,.009)
    box(g,alloy,s*.392,1.205,1.972,.17,.023,.023,.005,null,metal)
    const signX=s*.715
    box(g,ivory,signX,1.115,1.464,.021,.243,.779,.01)
    for(const v of [-1,1]){
      box(g,basalt,s*.717,1.166,1.473+.415*v,.037,.413,.068,.007)
      screw(g,s*.737,1.315,1.473+.415*v,.019,s)
      screw(g,s*.737,1.042,1.473+.415*v,.019,s)
      box(g,alloy,s*.389,1.383,1.473+.443*v,.312,.029,.041,.006,null,metal)
    }
    label(g,'LRV  /  07',s*.727,1.124,1.462,.64,.175,[0,s*PI/2,0])
  }
  // Long whip antenna on the right, parabolic high-gain unit on the left.
  cyl(g,basalt,.596,1.442,1.725,.081,.124)
  cyl(g,alloy,.596,1.629,1.725,.032,.331,null,metal)
  cyl(g,basalt,.596,2.274,1.725,.011,1.109)
  cyl(g,orange,.596,2.852,1.725,.022,.068)
  cyl(g,0xfc551b,.596,2.897,1.725,.018,.028,null,glow)
  cyl(g,basalt,-.48,1.478,1.451,.189,.193)
  cyl(g,alloy,-.48,1.784,1.451,.052,.582,null,metal)
  cyl(g,orange,-.48,1.882,1.451,.069,.094)
  const dish=group(g,-.48,2.038,1.451)
  const profile=[]
  for(let j=0;j<=9;j++) {
    const r=.392*j/9
    profile.push(new T.Vector2(r,.832*r*r))
  }
  const geo=new T.LatheGeometry(profile,36)
  const dishMat=new T.MeshStandardMaterial({color:ivory,roughness:.6,side:T.DoubleSide})
  part(dish,geo,ivory,0,0,0,null,dishMat)
  ring(dish,alloy,0,.128,0,.392,.014,X,metal,36)
  cyl(dish,grey,0,-.035,0,.094,.099,null,metal)
  for(let j=0;j<3;j++) {
    const a=2*PI*j/3
    rod(dish,grey,[Math.cos(a)*.334,.087,Math.sin(a)*.334],[0,.333,0],.011,metal,6)
  }
  cyl(dish,orange,0,.356,0,.047,.09)
  cyl(dish,basalt,0,.404,0,.034,.033)
  dish.rotation.set(.125,.14,.977)
}

export function createRover() {
  const rover=group()
  rover.name='LRV 07'
  deck(rover)
  cabin(rover)
  hood(rover)
  cargo(rover)
  // Reuse baked wheel geometry for all three axles on each side.
  const wheels=[]
  for(const s of [-1,1]) {
    const front=wheel(rover,s,-1.49)
    wheels.push(front)
    for (const z of [0,1.49]) wheels.push(wheel(rover,s,z))
  }
  bake(rover)
  for(let j=0;j<6;j++) {
    if(j%3===0) continue
    const local=wheels[j].tire.children, prototype=wheels[j-j%3].tire.children
    for(let k=0;k<local.length;k++) local[k].geometry=prototype[k].geometry
  }
  rover.userData.seat=vec(0,.071,.122)
  rover.userData.eye=vec(0,1.749,.015)
  rover.userData.animate=(time,speed=0,steer=0,dt=1/60)=>{
    for(const {tire,pivot,z} of wheels) {
      tire.rotation.x=(tire.rotation.x-speed*dt/wheelRadius)%(2*PI)
      pivot.rotation.y=z<0?-.42*steer:z>0?.17*steer:0
    }
  }
  return rover
}
