import {isEN,t as tr} from './locale.js'
import * as T from 'three'
import {feeders} from './puzzles.js'
import {surfaceFinish} from './lighting.js'
import {RoundedBoxGeometry} from "three/addons/geometries/RoundedBoxGeometry.js"

// All cabinets are modelled facing +Z, with dimensions in metres.
const specs={
  power:['DC','能源站','POWER DISTRIBUTION','电力母线','POWER BUS','#ffb85a',0xffad43],
  relay:['RF','中继站','RELAY OPERATIONS','载波同步','CARRIER SYNC','#75e9ff',0x70dfff],
  control:['TX','通信中心','EARTH COMMUNICATIONS','地月链路','DEEP SPACE LINK','#74ffd5',0x65ffd8],
  ice:['ICE','冰井站','ICE WELL','冷却管路','THERMAL LOOP','#8bccff',0x69b5ff],
  clock:['Cs','授时站','TIME LAB','脉冲校时','TIME STANDARD','#ffda81',0xffcf62],
  seismic:['P/S','地震观测站','SEISMIC ARRAY','到时差','ARRIVAL DELAY','#ffc373',0xffbe67],
  pump:['O₂','循环泵站','PUMP HOUSE','供气压差','AIR PRESSURE','#7affe0',0x76ffce],
  refuge:['I/O','深层控制站','DEEP CONTROL','通道遥测','TELEMETRY','#ffa694',0xff9379]
}
const ink=0x0d131b, seal=0x202831, iron=0x37434e, blue=0x415971, nickel=0x88969e,
  silver=0xb6c0c7, pearl=0xd0d5d2, orange=0xe76b23, gold=0xd6a061, cyan=0x7de6ff,
  white=0xe6f8ff, copper=0xa46137
const PI=Math.PI, signs=[-1,1], V=(...a)=>new T.Vector3(...a)
const bright=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
const body=new T.MeshStandardMaterial({roughness:.54,metalness:.31,vertexColors:true})
const rects={
  main:[0,0,1536,768],rack:[1536,0,512,768],
  header:[0,768,2048,212],oxygen:[0,980,2048,212],log:[0,1192,2048,212],
  gauge:[0,1404,704,644],archive:[704,1404,1000,644],
  tank:[1704,1404,344,184],port:[1704,1588,344,112],patch:[1704,1700,344,176],warning:[1704,1876,344,172]
}
function diagnostics(type,existing) {
  if (typeof document==='undefined') return new T.MeshBasicMaterial()
  const [id,title,en,channel,sub,accent]=specs[type]
  const stationName={power:'POWER',relay:'RELAY',control:'CONTROL',ice:'ICE WELL',clock:'TIME LAB',seismic:'SEISMIC',pump:'PUMPS',refuge:'DEEP'}[type]
  const sheet=existing?.map?.image||document.createElement('canvas')
  sheet.width=sheet.height=2048
  const c=sheet.getContext('2d')
  const pale='#e3f8ff', teal='#6de4ff', faded='#88afbf', amber='#ffbe60', voidColor='#081820'
  function fill(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
  function print(t,x,y,sz,color=pale,weight=600,align='left'){
    c.font=weight+' '+sz+'px Arial, "Noto Sans CJK SC", sans-serif'
    c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';c.fillText(t,x,y)
  }
  function path(points,color,width=3,dash=[]){
    c.strokeStyle=color;c.lineWidth=width;c.setLineDash(dash);c.beginPath()
    points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y))
    c.stroke();c.setLineDash([])
  }
  function arc(x,y,r,color,width=3,a=0,b=2*PI){
    c.beginPath();c.arc(x,y,r,a,b);c.lineWidth=width;c.strokeStyle=color;c.stroke()
  }
  function draw(key,fn){
    const [x,y,w,h]=rects[key]
    c.save();c.translate(x,y);c.beginPath();c.rect(0,0,w,h);c.clip()
    const background=c.createLinearGradient(0,0,0,h)
    background.addColorStop(0,'#193143');background.addColorStop(.38,'#0c1c26');background.addColorStop(1,'#08151e')
    fill(0,0,w,h,background)
    fn(w,h)
    for(let y=0;y<h;y+=5)fill(0,y,w,1,'rgba(18,50,60,.15)')
    c.restore()
  }
  function graph(x,y,w,h,fn,color){
    const pts=[]
    for(let i=0;i<=w;i+=2)pts.push([x+i,y-fn(i/w)*h])
    path(pts,color,4)
  }
  function grid(x,y,w,h,n=12,m=6){
    fill(x,y,w,h,'#06141f')
    for(let j=0;j<=n;j++)fill(x+w*j/n,y,2,h,'#1c3b4a')
    for(let j=0;j<=m;j++)fill(x,y+h*j/m,w,2,'#1c3b4a')
  }
  function bars(x,y,width,height,n,color,seed){
    for(let i=0;i<n;i++){
      const t=i/n,h=height*(.27+.47*Math.abs(Math.sin(6*t+seed))+.19*Math.sin(i*133))
      fill(x+width*t,y-h,width/n*.62,h,color)
    }
  }
  for(const [key,cn,english,color,num] of [
    ['header',title,en,accent,id],type==='ice'?['oxygen','应急氧瓶','RESERVE ONLY',amber,'O₂']:
      ['oxygen','O₂ 补给站','LIFE SUPPORT   /   OXYGEN',teal,'O₂'],
    ['log','基地日志','STATION ARCHIVES',amber,'LOG']
  ]) draw(key,(w,h)=>{
    fill(0,0,w,h,'#0a131e');fill(25,17,239,178,color)
    const dark='#0c1a22'
    if(key==='log'){
      for(const s of signs){
        path([[145,163],[145,65],[145+s*18,54],[145+s*69,54],[145+s*69,152],[145+s*18,152],[145,163]],dark,8)
        for(let j=0;j<3;j++)path([[145+s*15,81+j*22],[145+s*56,81+j*22]],dark,6)
      }
    }else if(key==='header'&&type==='power'){
      path([[160,37],[102,117],[173,107],[128,176]],dark,17)
    }else if(key==='header'&&type==='clock'){
      arc(145,105,64,dark,10);path([[145,60],[145,105],[183,129]],dark,11)
    }else if(key==='header'&&type==='ice'){
      for(let i=0;i<6;i++){
        c.save();c.translate(145,106);c.rotate(PI*i/3)
        path([[0,0],[0,72]],dark,9);path([[-20,60],[0,39],[20,60]],dark,8);c.restore()
      }
    }else if(key==='header'&&type==='refuge'){
      for(const y of [58,114])path([[87,y],[145,y+34],[203,y]],dark,20)
    }else if(key==='header'&&type==='seismic'){
      path([[49,108],[92,108],[104,84],[122,131],[146,40],[166,169],[180,82],[191,108],[238,108]],dark,10)
    }else if(key==='header'&&type==='pump'){
      arc(145,105,63,dark,10)
      for(let i=0;i<5;i++){
        c.save();c.translate(145,105);c.rotate(i*2*PI/5)
        path([[0,0],[18,-47]],dark,14);c.restore()
      }
    }else if(key==='header'){
      arc(145,105,9,dark,11)
      for(const s of [0,PI])for(const r of [39,70])arc(145,105,r,dark,10,s-.84,s+.84)
    }else print(num,145,111,92,dark,800,'center')
    const label=key==='header'?stationName:key==='log'?'CREW LOG':type==='ice'?'RESERVE O₂':'OXYGEN'
    print(tr(cn,label),322,105,tr(108,94),'#f2f9fb',800)
    print(english,1872,106,49,color,600,'right')
    for(let j=0;j<3;j++)path([[1904+j*34,150],[1930+j*34,62]],color,13)
    fill(2,h-5,w-4,4,color)
  })
  draw('main',()=>{
    fill(44,37,8,88,accent)
    print(tr(channel,sub),81,85,tr(73,60));print(tr(sub,'MONITOR'),tr(481,800),86,35,accent)
    print('LOCAL  /  '+id,1486,85,47,pale,600,'right')
    fill(40,156,1450,2,'#506e80')
    grid(47,203,980,404)
    if(type==='power'){
      for(const [i,[kw]] of feeders.entries()){
        const x=148+i%4*187,row=i<4?0:1,y=254+row*148
        const color=row===0?accent:teal
        path([[x,y+39],[x,y+77],[855,y+77]],color,5)
        fill(x-80,y-38,160,78,'#203846')
        print('ABCDEFGH'[i]+'   '+kw+' kW',x,y,28,pale,700,'center')
        if(i%4===0){
          fill(834,y-21,164,126,color)
          print('BUS '+'AB'[row],916,y+18,32,'#132431',800,'center')
          print('12 kW',916,y+66,26,'#132431',700,'center')
        }
      }
      graph(54,534,970,48,t=>.68*Math.sin(t*PI*8)+.2*Math.sin(t*73)+.09*Math.sin(t*208),teal)
    } else if(type==='seismic'){
      for(let j=0;j<3;j++){
        const y=274+128*j
        print('XYZ'[j],82,y,36,accent,700)
        graph(132,y,859,52,u=>{
          const d=u-.26-.07*j
          return .08*Math.sin(119*d)+Math.sin(240*d)*Math.exp(-Math.abs(d)*12)+.25*Math.sin(174*d)*Math.exp(-Math.abs(d-.29)*19)
        },[teal,accent,pale][j])
        const x=132+859*(.26+.07*j)
        path([[x,y-54],[x,y+54]],amber,3,[9,7])
      }
    } else if(type==='pump'){
      for(let j=0;j<3;j++){
        const x=223+j*321
        arc(x,378,114,'#294a59',24,PI*.76,PI*2.24)
        arc(x,378,114,[teal,accent,amber][j],24,PI*.76,PI*(1.68+j*.16))
        print('ABC'[j],x,378,66,pale,600,'center')
        print('ΔP  /  kPa',x,552,34,accent,600,'center')
      }
    } else if(type==='refuge'){
      for(let i=0;i<6;i++){
        const x=61+i%2*482,y=270+Math.floor(i/2)*120
        const a=12+i*4,b=62+i*3
        const line=[[0,-25],[a,-25],[a,25],[a+17,25],[a+17,-25],[b,-25],[b,25],[b+9,25],[b+9,-25],[100,-25]]
        path(line.map(([u,v])=>[x+u*4.48,y-v]),i%2?accent:teal,5)
      }
      path([[51,580],[1016,580]],pale,3,[15,11])
    } else if(type==='relay'){
      graph(49,406,976,167,t=>Math.cos(t*PI*8),amber)
      graph(49,406,976,167,t=>.81*Math.sin(t*PI*6),teal)
      for(let i=0;i<9;i++)fill(47+122*i,399,4,15,pale)
    } else if(type==='ice'){
      print('HEAT LOOP',89,251,32,teal)
      print(tr('制氧离线','O₂ OFFLINE'),971,251,31,'#ff937b',700,'right')
      path([[93,318],[680,318],[680,397],[258,397],[258,476],[951,476]],'#24466a',22)
      path([[93,318],[680,318],[680,397],[258,397],[258,476],[951,476]],teal,7)
      for(const [x,y] of [[93,318],[680,318],[680,397],[258,397],[258,476],[951,476]]){
        arc(x,y,17,pale,6)
      }
      graph(52,553,964,33,t=>.22*Math.sin(72*t)+.71*Math.sin(13*t)*Math.cos(24*t),accent)
    } else if(type==='clock'){
      for(let j=0;j<3;j++){
        const x=211+j*325
        arc(x,385,130,accent,4)
        arc(x,385,83,'#395369',2)
        for(let i=0;i<32;i++){
          const a=i*PI/16
          path([123,i%4===0?95:112].map(r=>[x+r*Math.sin(a),385-r*Math.cos(a)]),i%4===0?accent:faded,3)
        }
        const a=[6,3,4][j]*PI/4
        path([[x,385],[x+101*Math.sin(a),385-101*Math.cos(a)]],accent,7)
        arc(x,385,10,pale,5)
        print('REF   /   '+'ABC'[j],x,565,30,pale,600,'center')
      }
    } else {
      const globe=(x,y,r,color)=>{
        arc(x,y,r,color,6)
        for(let j=1;j<4;j++){
          c.beginPath();c.ellipse(x,y,r*j/4,r,0,0,2*PI);c.strokeStyle=color;c.lineWidth=2;c.stroke()
          path([[x-r*.86,y+r*(j-2)/2],[x+r*.86,y+r*(j-2)/2]],color,2)
        }
      }
      globe(271,410,139,teal);globe(844,419,74,pale)
      path([[413,398],[768,398]],accent,5,[11,9])
      path([[413,431],[768,431]],amber,3,[8,18])
      print('EARTH',271,574,30,teal,600,'center')
      print('LUNA',844,574,30,pale,600,'center')
      print('RX   /   TX',593,343,30,accent,600,'center')
    }
    for(let i=0;i<3;i++){
      const y=218+i*144
      print(['AUX','SENSOR','DATA'][i],1081,y,27,faded)
      bars(1082,y+93,401,73,32,i===1?teal:accent,i*.76)
    }
    print(tr('遥测诊断     /     TELEMETRY','SYSTEM TELEMETRY'),48,681,30,faded)
    for(let j=0;j<8;j++)fill(1058+j*55,666,44,20,j<6?accent:'#37444b')
  })
  draw('rack',()=>{
    print('MONITOR    /   '+id,33,57,37,accent)
    for(let i=0;i<4;i++){
      print('CH   '+'ABCD'[i],30,126+i*159,22,faded)
      grid(28,159+i*159,449,93,15,3)
      graph(30,202+i*159,446,33,t=>Math.sin(14*t+i)*Math.cos(38*t)*.73+.16*Math.cos(t*125),i===1?amber:teal)
    }
  })
  draw('gauge',()=>{
    if(type==='ice'){
      print(tr('制氧机故障','O₂ FAULT'),352,90,71,'#ff937b',700,'center')
      print('OXYGEN  GENERATOR   /   OFFLINE',352,172,29,amber,600,'center')
      path([[352,228],[225,424],[479,424],[352,228]],amber,12)
      path([[352,286],[352,354]],amber,14);arc(352,386,9,amber,8)
      print(tr('仅限备用氧瓶','RESERVE ONLY'),352,523,54,pale,700,'center')
      print('RESERVE   /   O₂',352,601,29,faded,600,'center')
      return
    }
    print(tr('氧气补给','FILL STATION'),352,71,59,pale,700,'center');print('OXYGEN   /   SERVICE',352,142,28,teal,600,'center')
    arc(352,371,168,'#325267',25,PI*.79,PI*2.21)
    arc(352,371,168,teal,25,PI*.79,PI*2.08)
    for(let j=0;j<31;j++){
      const a=PI*(.79+j*1.42/30)
      path([145,128].map(r=>[352+r*Math.cos(a),371+r*Math.sin(a)]),pale,3)
    }
    print('O₂',352,366,115,teal,700,'center')
    print(tr('供氧接口','SUIT PORT'),352,534,42,pale,600,'center');print('SUIT   /   PLSS',352,598,24,faded,600,'center')
  })
  draw('archive',()=>{
    print(tr(title+'  /  本地记录',stationName+'  /  RECORDS'),44,77,53)
    fill(40,129,920,3,amber)
    const [entry,stamp,author]={
      power:[tr('表盘','Meter'),'02:48:16',tr('许照','Xu Zhao')],
      relay:[tr('底噪','Noise Floor'),'03:02:40',tr('周祺','Zhou Qi')],
      control:[tr('晨光','Daybreak'),'03:24:06',tr('陆航','Lu Hang')],
      ice:[tr('白霜','Frost'),'03:06:11',tr('宋仪','Song Yi')],
      clock:[tr('偏差','Drift'),'03:09:52',tr('周祺','Zhou Qi')],
      seismic:[tr('余振','Ringdown'),'03:14:27',tr('周祺','Zhou Qi')],
      pump:[tr('刻度','Scale'),'03:17:09',tr('宋仪','Song Yi')],
      refuge:[tr('空白行','Blank Row'),'03:19:42',tr('许照','Xu Zhao')]
    }[type]
    ;[entry,tr('记录人','Operator'),tr('维护附录','Maintenance notes')].forEach((line,j)=>{
      fill(40,164+117*j,916,98,j?'#162c38':'#274354')
      fill(40,164+117*j,8,98,j?faded:amber)
      print('ABC'[j],76,214+117*j,36,amber)
      print(line,185,214+117*j,tr(43,32),pale)
      print([stamp,author,'NOTES'][j],919,216+117*j,34,faded,500,'right')
    })
    print('LOCAL   STORAGE   //   '+en,41,576,28,amber)
  })
  draw('tank',()=>{print(tr('备用氧瓶','O₂'),172,61,61,teal,700,'center');print('RESERVE',172,136,33,pale,700,'center')})
  draw('port',()=>print('O₂    /    OUT',172,57,43,pale,700,'center'))
  draw('patch',()=>{print(id+'   /   AUX',172,54,43,accent,700,'center');bars(36,144,276,51,38,pale,.7)})
  draw('warning',()=>{print(tr('高压气体','DANGER'),172,58,54,amber,700,'center');print('HIGH  PRESSURE',172,124,29,pale,600,'center')})
  if(existing){existing.map.needsUpdate=true;return existing}
  const map=new T.CanvasTexture(sheet)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return new T.MeshBasicMaterial({map,toneMapped:false})
}

const cube=new T.BoxGeometry(),face=new T.PlaneGeometry(),units=new Map()
const RX=[PI/2,0,0],RZ=[0,0,PI/2]
const rot=(r=[0,0,0])=>new T.Quaternion().setFromEuler(new T.Euler(...r))
function cached(key,make){
  if(!units.has(key)) units.set(key,make())
  return units.get(key)
}

// Bake each physically separate equipment bank to a few indexed buffers.
// The removable bottle gets its own draw calls so its mounts stay in place.
function workshop(parent,atlas,lamp,casing,diodes) {
  const batches=new Map(),u=V(0,0,0),tint=new T.Color(),normal=new T.Matrix3()
  let basis=new T.Matrix4()
  function local(p,r,fn) {
    const previous=basis
    basis=previous.clone().multiply(new T.Matrix4().compose(V(...p),rot(r),V(1,1,1)))
    fn();basis=previous
  }
  function add(geo,p,s,c,mat=body,q=rot(),rect=null) {
    if(!batches.has(mat))batches.set(mat,{pos:[],norm:[],col:[],uv:[],idx:[]})
    const b=batches.get(mat),offset=b.pos.length/3
    const m=new T.Matrix4().compose(V(...p),q,V(...s)).premultiply(basis)
    normal.getNormalMatrix(m);tint.setHex(c)
    const {position,uv}=geo.attributes
    for(let i=0;i<position.count;i++){
      u.fromBufferAttribute(position,i).applyMatrix4(m)
      b.pos.push(u.x,u.y,u.z)
      if(mat===body){
        u.fromBufferAttribute(geo.attributes.normal,i).applyMatrix3(normal).normalize()
        b.norm.push(u.x,u.y,u.z)
      }
      if(mat.vertexColors)b.col.push(tint.r,tint.g,tint.b)
      if(rect){
        const [x,y,w,h]=rect
        b.uv.push((x+3+(w-6)*uv.getX(i))/2048,1-(y+3+(h-6)*(1-uv.getY(i)))/2048)
      }
    }
    if(geo.index)for(const id of geo.index.array)b.idx.push(offset+id)
    else for(let i=0;i<position.count;i++)b.idx.push(offset+i)
  }
  function box(x,y,z,w,h,d,c,r=0,mat=body,a){
    if(r){
      const geo=cached([w,h,d,r].join(),()=>new RoundedBoxGeometry(w,h,d,1,r))
      add(geo,[x,y,z],[1,1,1],c,mat,rot(a))
    }else add(cube,[x,y,z],[w,h,d],c,mat,rot(a))
  }
  const led=(x,y,z,w,h,c=white,mat=bright)=>box(x,y,z,w,h,.014,c,0,mat)
  const dial=(x,y,z,r,d,c,a=RX,mat=body,n=18)=>{
    const tube=cached('round'+n,()=>new T.CylinderGeometry(1,1,1,n))
    add(tube,[x,y,z],[r,d,r],c,mat,rot(a))
  }
  const hose=(points,r,c)=>{
    const line=new T.CatmullRomCurve3(points.map(v=>V(...v)))
    add(new T.TubeGeometry(line,26,r,8,false),[0,0,0],[1,1,1],c)
  }
  const panel=(key,x,y,z,w,h)=>{
    box(x,y,z-.039,w+.09,h+.09,.068,ink,.023)
    add(face,[x,y,z],[w,h,1],0xffffff,atlas,rot(),rects[key])
    if(h>.39){
      for(const s of signs){
        box(x,y+s*(h/2+.017),z-.005,w+.056,.014,.021,s>0?nickel:iron)
        for(const f of signs){
          box(x+f*(w/2+.022),y+s*(h*.5-.058),z-.006,.028,.113,.034,iron)
          dial(x+f*(w/2+.022),y+s*(h*.5-.058),z+.012,.009,.008,pearl,RX,body,6)
        }
      }
    }
  }
  const vent=(x,y,z,w,h,n)=>{
    box(x,y,z,w,h,.044,ink)
    for(let i=0;i<n;i++)box(x,y-h/2+(i+.5)*h/n,z+.027,w-.046,.44*h/n,.047,iron,0,body,[.18,0,0])
  }
  function screws(x,y,z,w,h){
    for(const a of signs)for(const b of signs)dial(x+a*w/2,y+b*h/2,z,.018,.012,nickel,RX,body,6)
  }
  function finish(){
    for(const [material,b] of batches){
      const geom=new T.BufferGeometry()
      geom.setAttribute('position',new T.Float32BufferAttribute(b.pos,3))
      if(b.norm.length)geom.setAttribute('normal',new T.Float32BufferAttribute(b.norm,3))
      if(b.col.length)geom.setAttribute('color',new T.Float32BufferAttribute(b.col,3))
      if(b.uv.length)geom.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2))
      geom.setIndex(b.idx)
      const obj=new T.Mesh(geom,material===bright?diodes:material===body?casing:material)
      obj.receiveShadow=material===body
      parent.add(obj)
    }
    batches.clear()
  }
  return {local,box,panel,led,dial,hose,vent,screws,finish,lamp}
}

function frame(a,key,w,base,color) {
  const {box,panel,led,vent,screws,dial,hose}=a
  const z=base
  box(0,1.903,z-.235,w,3.72,.41,ink,.089)
  box(0,1.967,z-.041,w-.12,3.39,.148,iron,.059)
  box(0,.133,z+.22,w-.031,.186,.785,seal,.046)
  box(0,.254,z+.24,w-.175,.065,.666,nickel)
  box(0,3.58,z+.132,w-.021,.64,.43,iron,.075)
  panel(key,0,3.582,z+.357,4.56,.475)
  box(0,3.958,z+.13,w-.292,.128,.502,nickel,.039)
  box(0,4.06,z+.005,w-.552,.117,.216,seal)
  for(const s of signs){
    const x=s*(w*.5-.114)
    // Braided harnesses run through bolted cable glands above the hood.
    for(let j=0;j<3;j++){
      const x0=x-s*(.08+j*.093),x1=x-s*(.92+j*.132)
      hose([[x0,3.86,z+.1],[x0,4.136,z+.1],[x0-s*.24,4.317+j*.055,z+.103],
        [x1+s*.14,4.276+j*.043,z+.083],[x1,4.146,z+.04],[x1,4.02,z+.04]],.038,[ink,iron,key==='oxygen'?blue:copper][j])
      for(const y of [3.999,4.067])dial(x0,y,z+.1,.049,.038,y>4?seal:nickel,[0,0,0],body,9)
    }
    box(x-s*.148,4,z+.103,.362,.116,.266,seal,.013)
    box(x,1.811,z+.173,.228,3.173,.362,seal,.043)
    for(let i=0;i<3;i++){
      const y=.743+i*1.006
      box(x,y,z+.323,.198,.94,.126,i===1?iron:nickel,.025)
      box(x,y,z+.392,.093,.756,.018,ink)
      if(i===1)led(x,y,z+.406,.043,.661,color)
      else for(let j=0;j<6;j++)box(x,y-.27+j*.101,z+.409,.084,.037,.025,iron)
    }
    for(const y of [.353,3.197,3.811])dial(x,y,z+.394,.035,.034,silver,RX,body,6)
    box(s*(w/2-.28),3.177,z+.267,.261,.121,.316,iron,.025)
    box(s*1.37,3.235,z+.444,1.712,.067,.291,seal,.023)
    led(s*1.37,3.22,z+.594,1.53,.026,white)
  }
  for(let i=0;i<6;i++){
    const x=(i-2.5)*(w-.59)/6
    box(x,.411,z+.26,(w-.65)/6,.254,.429,iron,.019)
    vent(x,.4,z+.48,(w-.9)/6,.161,4)
    screws(x,.412,z+.469,(w-.91)/6,.211)
  }
}

// A shallow inclined desk, with a recessed input deck and two grip rails.
function desk(a,width,z,color,withKeys=true){
  const {box,led,vent,dial,hose,local,screws}=a
  for(const s of signs){
    const x=s*(width*.5-.195)
    box(x,.598,z-.183,.296,.985,.59,iron,.055)
    box(x,.623,z+.102,.177,.711,.076,seal,.013)
    led(x,.625,z+.154,.031,.457,color)
    box(x,.129,z-.065,.39,.163,.61,nickel,.031)
  }
  box(0,.943,z-.152,width,.165,.686,ink,.046)
  local([0,1.093,z-.146],[-.197,0,0],()=>{
    box(0,0,0,width,.13,.699,iron,.037)
    box(0,.065,0,width-.152,.033,.585,seal,.012)
    if(withKeys){
      box(0,.083,0,1.083,.026,.448,ink)
      for(let j=0;j<5;j++){
        for(let i=0;i<13;i++) {
          if(j===4&&i>=3&&i<=9)continue
          box((i-6)*.078,.109,(j-2)*.081,.068,.032,.065,(j===0&&i<2)?orange:(i===12?pearl:j===0?nickel:blue))
        }
      }
      box(0,.108,.162,.532,.033,.065,nickel)
    }
    for(const s of signs){
      const x=s*(width*.5-.35)
      for(let j=0;j<3;j++){
        dial(x+.12*s,.103,(j-1)*.162,.062,.044,nickel,[0,0,0],body,12)
        dial(x+.12*s,.131,(j-1)*.162,.044,.023,ink,[0,0,0],body,12)
        box(x+.12*s,.145,(j-1)*.162,.008,.005,.07,color,0,bright)
        for(let i=0;i<2;i++)box(x-i*.093*s,.114,(j-1)*.162,.074,.039,.085,j===1?color:pearl,0,j===1?bright:body)
      }
      if(width>3){
        for(let i=0;i<5;i++){
          const ix=s*(.717+i*.108)
          box(ix,.091,0,.03,.008,.341,ink)
          box(ix,.11,.12*Math.cos(i*3.8),.076,.038,.05,i===0?orange:silver)
        }
      }
      const sx=s*(width/2-.057)
      hose([[sx,.047,.285],[sx,.133,.25],[sx,.133,-.26],[sx,.047,-.296]],.022,nickel)
    }
  })
  box(0,.967,z+.208,width-.334,.063,.042,ink)
  led(0,.967,z+.236,width-.427,.015,color)
  screws(0,.94,z+.193,width-.108,.083)
}

function rack(a,x,y,z,rows,w,color){
  const {box,led,dial,vent,screws}=a
  box(x,y,z,w+.06,rows*.238+.082,.142,ink,.029)
  for(let i=0;i<rows;i++){
    const iy=y+(i-(rows-1)*.5)*.238
    box(x,iy,z+.095,w,.221,.127,i%2?iron:seal)
    box(x-w*.108,iy,z+.166,w*.474,.116,.025,ink)
    for(let k=0;k<5;k++)led(x-w*(.268-.079*k),iy,z+.19,.033,.025,k>2?color:cyan)
    dial(x+w*.259,iy,z+.18,.066,.038,nickel,RX,body,12)
    dial(x+w*.259,iy,z+.21,.049,.033,ink,RX,body,12)
    for(const s of signs)box(x+s*(w/2-.036),iy,z+.185,.029,.18,.09,nickel)
  }
  vent(x,y-rows*.119-.149,z+.137,w,.138,4)
}

// An exposed precision instrument, with an engraved brass vernier, index
// markers and a separate outer isolation collar.
function chronometer(a,x,y,z,r,phase){
  const {dial,box}=a
  for(const [radius,distance,c] of [[1,0,seal],[.93,.034,gold],[.875,.057,copper],[.838,.076,ink],[.571,.088,gold],[.54,.098,iron]]){
    dial(x,y,z+distance,radius*r,.05,c,RX,body,32)
  }
  for(let i=0;i<32;i++){
    const t=i*PI/16
    box(x+.71*r*Math.sin(t),y+.71*r*Math.cos(t),z+.112,.014,(i%4===0?.229:.103)*r,.012,
      i%4===0?0xffcd73:pearl,0,i%4===0?bright:body,[0,0,-t])
  }
  const theta=phase*PI*.25
  box(x+.279*r*Math.sin(theta),y+.279*r*Math.cos(theta),z+.144,.022,.856*r,.02,0xffe491,0,bright,[0,0,-theta])
  dial(x,y,z+.155,.14*r,.043,gold)
  dial(x,y,z+.187,.067*r,.031,ink,RX,body,6)
}

function cryogenic(a,x,y,z,h){
  const {box,dial,led,hose}=a
  const up=[0,0,0]
  dial(x,y,z,.213,h,blue,up)
  for(const side of signs){
    const yy=y+side*(h*.5-.16)
    dial(x,yy,z,.269,.193,silver,up,body,12)
    dial(x,yy,z,.272,.056,ink,up,body,12)
    dial(x,yy+side*.128,z,.219,.105,nickel,up)
    hose([[x+.204*side,yy,z+.05],[x+.305*side,yy-side*.032,z+.082],
      [x+.319*side,yy-side*.158,z+.131],[x+.319*side,y,z+.131]],.033,nickel)
    box(x+.318*side,y,z+.061,.059,.175,.156,ink,.013)
  }
  for(let i=0;i<12;i++){
    const yy=y+(i-5.5)*(h-.56)/12
    dial(x,yy,z,.239,(h-.56)/22,i%3?nickel:pearl,up,body,12)
  }
  box(x,y,z+.237,.135,h-.531,.068,seal,.013)
  led(x,y,z+.282,.062,h-.654,0x8bd6ff)
}

function terminal(a,type,color){
  const {box,led,dial,panel,hose,vent,screws,lamp}=a
  frame(a,'header',5.94,-.372,color)
  box(0,2.112,-.134,3.867,2.117,.447,type==='clock'?copper:blue,.078)
  box(0,2.159,.059,3.773,1.976,.12,type==='clock'?gold:nickel,.042)
  panel('main',0,2.171,.147,3.577,1.789)
  box(0,.822,-.044,3.814,.784,.538,iron,.033)
  for(const s of signs){
    box(s*1.263,.759,.226,1.095,.412,.092,seal,.017)
    vent(s*1.263,.769,.283,.92,.326,8)
    screws(s*1.263,.779,.28,1.018,.334)
    for(let j=0;j<3;j++){
      const x=s*(.114+j*.131)
      hose([[x,.98,.304],[x,.56,.381],[x*1.65,.44,.536],[x*1.77,.105,.622]],.023,j===0?orange:ink)
    }
    const x=s*2.319
    box(x,1.834,-.165,.729,2.598,.285,seal,.044)
    led(s*1.888,2.202,.127,.021,1.556,white,lamp)
    if(type==='seismic'){
      // Damped moving-mass pickups with a separate trace for each axis.
      panel('rack',x,2.654,.042,.597,.791)
      box(x,1.473,.018,.661,1.399,.083,ink,.022)
      for(const v of signs){
        dial(x+v*.256,1.474,.166,.041,1.234,nickel,[0,0,0])
        for(const y of [.859,2.089])dial(x+v*.256,y,.166,.063,.117,gold,[0,0,0])
      }
      dial(x,1.479,.155,.032,1.137,nickel,[0,0,0])
      for(let i=0;i<8;i++)dial(x,1.728+i*.042,.155,.131,.02,i%2?copper:gold,[0,0,0])
      box(x,1.491,.164,.558,.351,.22,iron,.026)
      led(x,1.493,.282,.358,.086,color)
      for(const y of [.91,2.105])box(x,y,.168,.683,.081,.167,silver)
    }else if(type==='pump'){
      for(let i=0;i<3;i++){
        const y=.989+i*.812
        dial(x,y,.041,.319,.117,nickel)
        dial(x,y,.112,.274,.038,seal)
        for(let j=-4;j<=4;j++){
          const z=j*.509
          box(x+.207*Math.sin(z),y+.207*Math.cos(z),.136,.019,.055,.009,
            j===4?orange:white,0,bright,[0,0,-z])
        }
        const angle=s*(i-1.31)*.78
        box(x+.084*Math.sin(angle),y+.084*Math.cos(angle),.151,.027,.191,.026,color,0,bright,[0,0,-angle])
        dial(x,y,.167,.049,.047,orange)
        for(const v of signs)dial(x+.26*v,y+.297,.074,.037,.162,gold,[0,0,0])
      }
    }else if(type==='refuge'){
      for(let i=0;i<3;i++){
        const y=1.119+i*.805
        box(x,y,.034,.663,.711,.112,blue,.025)
        box(x,y,.117,.558,.563,.094,seal,.014)
        for(const v of signs){
          led(x+v*.225,y,.171,.028,.426,color,lamp)
          dial(x+v*.097,y-.092,.199,.056,.103,nickel)
          dial(x+v*.097,y-.092,.248,.041,.05,ink)
        }
        led(x,y+.128,.173,.219,.038,white)
        led(x,y+.128,.174,.037,.163,white)
      }
      for(const v of signs)hose([[x+v*.097,1.021,.251],[x+v*.097,.934,.396],[x+v*.176,.723,.383],[x+v*.192,.537,.132]],.024,v<0?ink:orange)
    }else if(type==='ice'){
      cryogenic(a,x,2.026,.109,1.98)
      for(const j of [0,1,2]){
        const xx=x+.188*(j-1)
        hose([[xx,1.035,.088],[xx,.719,.281],[xx-s*.03,.443,.483],[xx-s*.124,.123,.608]],.054,j===1?blue:nickel)
      }
      for(let j=0;j<3;j++){
        const xx=s*(1.718+j*.347)
        hose([[xx,3.854,-.193],[xx,4.28,-.097],[xx-.253*s,4.372,.008],
          [xx-.511*s,4.213,.014],[xx-.57*s,3.421,.015]],.073,j===1?blue:silver)
      }
    }else if(type==='clock'){
      for(let j=0;j<3;j++)chronometer(a,x,1.149+.762*j,.026,.338,s===1?[1,5,3][j]:[6,3,4][j])
      for(let j=0;j<3;j++){
        const xx=s*(.64+j*.45)
        dial(xx,4.183,-.172,.161,.326,gold,[0,0,0],body,16)
        dial(xx,4.325,-.172,.133,.128,ink,[0,0,0])
        dial(xx,4.397,-.172,.102,.019,0xffcd61,[0,0,0],bright)
      }
      box(s*1.096,4.194,.008,1.3,.095,.055,nickel)
      led(s*1.096,4.194,.044,1.19,.016,0xffcd61)
    }else if(type==='power'){
      box(x,2.421,-.013,.66,1.313,.128,ink)
      for(let i=0;i<3;i++){
        const xx=x+.197*(i-1)
        dial(xx,2.414,.101,.062,1.139,i===1?copper:nickel,[0,0,0])
        for(let k=0;k<7;k++)dial(xx,2.284+k*.079,.101,.089,.045,k%2?gold:copper,[0,0,0],body,10)
        for(const y of [1.931,2.948])dial(xx,y,.101,.081,.146,seal,[0,0,0],body,12)
      }
      rack(a,x,1.223,-.031,3,.655,color)
    }else if(type==='relay'){
      rack(a,x,1.248,-.026,4,.646,color)
      panel('rack',x,2.542,.075,.595,.904)
      for(let j=0;j<3;j++){
        const xx=x+(j-1)*.184
        dial(xx,1.921,.067,.067,.119,gold)
        dial(xx,1.921,.142,.042,.076,ink)
        hose([[xx,1.921,.156],[xx,1.812,.301],[xx-.102*s,1.683,.264],[xx-.088*s,1.491,.18]],.013,j===0?orange:ink)
      }
    }else{
      panel('rack',x,1.178,.079,.59,.911)
      for(let j=0;j<2;j++){
        const y=2.13+j*.647
        dial(x,y,.041,.294,.132,nickel)
        dial(x,y,.121,.26,.054,ink)
        for(let i=0;i<12;i++){
          const angle=i*PI/6
          box(x+Math.cos(angle)*.185,y+Math.sin(angle)*.185,.152,.114,.033,.017,blue,0,body,[0,0,angle+.4])
        }
        dial(x,y,.179,.104,.097,iron)
        dial(x,y,.233,.038,.014,color,RX,bright)
      }
    }
    box(x,.62,.086,.706,.092,.217,nickel)
    led(x,.62,.199,.515,.029,white,lamp)
  }
  desk(a,3.583,.755,color)
  for(let i=-2;i<=2;i++){
    box(i*.293,1.239,.191,.24,.071,.117,ink)
    led(i*.293,1.239,.254,.196,.029,white,lamp)
  }
}

function bottle(a,x,y,z,r,h,paint){
  const {box,dial,led}=a
  const up=[0,0,0]
  dial(x,y,z,r,h,paint,up,body,26)
  for(const s of signs){
    const end=y+s*h*.5
    dial(x,end+s*.036,z,r*.956,.078,nickel,up)
    dial(x,end+s*.111,z,r*.75,.082,iron,up)
    dial(x,end+s*.171,z,r*.39,.054,silver,up)
    dial(x,y+s*h*.306,z,r+.013,.088,seal,up)
    dial(x,y+s*h*.406,z,r+.008,.041,blue,up)
    box(x,y+s*h*.306,z+r+.024,r*.54,.105,.055,nickel,.011)
  }
  const top=y+h*.5
  dial(x,top+.262,z,r*.238,.175,gold,up)
  box(x,top+.295,z,r*1.04,.083,.107,gold,.012)
  dial(x,top+.391,z,r*.36,.047,orange,up)
  dial(x,top+.267,z+.082,.092,.064,seal)
  dial(x,top+.267,z+.118,.074,.012,pearl)
  box(x,top+.267,z+.127,.008,.103,.007,ink,0,body,[0,0,.8])
  led(x,top+.267,z+.136,.017,.014,cyan)
}

function supply(a,reserve,type){
  const {box,panel,led,hose,dial,vent,screws}=a
  frame(a,'oxygen',5.112,-.192,type==='clock'?0xffd77c:cyan)
  for(const x of [-1.847,-1.123]){
    box(x,1.78,.003,.674,2.682,.283,ink,.066)
    box(x,.496,.201,.694,.309,.735,nickel,.037)
    bottle(a,x,1.669,.261,.283,1.711,type==='clock'?gold:pearl)
    hose([[x,2.812,.23],[x,3.031,.19],[x+.22,3.09,.16],[-.548,3.026,.098]],.034,blue)
    panel('warning',x,1.654,.552,.325,.16)
    for(const y of [1.14,2.19])box(x,y,.014,.757,.123,.097,nickel)
  }
  box(.094,1.826,.069,1.475,2.568,.406,type==='clock'?copper:iron,.057)
  box(.094,2.415,.261,1.371,1.302,.127,nickel,.036)
  panel('gauge',.094,2.412,.349,1.205,1.102)
  box(.094,1.299,.283,1.323,.837,.205,seal,.03)
  screws(.094,1.299,.391,1.223,.738)
  panel('port',-.166,1.553,.404,.456,.141)
  for(const [r,z,c] of [[.254,.396,nickel],[.216,.434,ink],[.189,.466,cyan],[.166,.482,seal],[.132,.514,ink]]){
    dial(-.17,1.211,z,r,.058,c,RX,c===cyan?bright:body,24)
  }
  for(let i=0;i<8;i++){
    const t=i*.7854
    dial(-.17+Math.cos(t)*.1,1.211+Math.sin(t)*.1,.545,.016,.029,gold,RX,body,8)
  }
  for(const x of [.305,.489]){
    dial(x,1.451,.41,.069,.055,nickel)
    dial(x,1.451,.443,.045,.022,cyan,RX,bright)
    led(x,1.316,.397,.12,.017,cyan)
  }
  dial(.404,1.085,.427,.117,.124,gold)
  hose([[.404,1.085,.46],[.418,.901,.616],[.737,.408,.655],[1.015,.647,.519],[1.28,2.203,.227]],.044,ink)
  vent(.094,.719,.278,1.147,.236,6)
  box(1.59,1.845,.043,1.324,2.612,.334,blue,.071)
  panel('tank',1.578,2.771,.241,.97,.471)
  box(1.59,1.53,.211,1.104,1.84,.108,ink,.04)
  for(const y of [.724,1.763]){
    box(1.589,y,.303,.675,.104,.159,nickel,.014)
    for(const s of signs)box(1.59+s*.281,y,.425,.071,.18,.342,nickel,.033)
  }
  for(const s of signs)led(1.59+s*.465,1.51,.275,.022,1.59,cyan)
  bottle(reserve,1.59,1.389,.484,.228,.992,silver)
  reserve.panel('port',1.59,1.39,.731,.316,.105)
}

function damagedGenerator(a,cans){
  // The ice well has no usable hose coupling. The capped line and the two
  // independent bottle brackets stay visible even after both cans are taken.
  const {box,led,hose,dial,panel,vent,screws}=a
  frame(a,'oxygen',5.112,-.192,0xff8a58)
  box(-.742,1.814,.028,1.868,2.545,.397,blue,.051)
  panel('gauge',-.742,2.314,.277,1.481,1.351)
  box(-.742,1.078,.214,1.638,.917,.218,seal,.036)
  screws(-.742,1.078,.33,1.512,.8)
  dial(-1.131,1.104,.368,.289,.108,nickel)
  dial(-1.131,1.104,.439,.254,.085,ink)
  for(const s of signs)
    box(-1.131,1.104,.492,.053,.439,.014,0xff7756,0,bright,[0,0,s*.785])
  vent(-.404,1.142,.341,.512,.373,9)
  led(-.404,.821,.377,.45,.024,0xff7756)
  for(let i=0;i<3;i++){
    const x=-1.811-i*.169
    hose([[x,3.23,.069],[x,2.3,.255],[x,1.39,.312],[x+.03,.55,.321],[x+.08,.241,.21]],.059,i===1?orange:nickel)
    for(const y of [.708,1.751,2.692])box(x,y,.313,.16,.09,.146,iron)
  }
  box(1.244,1.83,.006,2.008,2.622,.362,iron,.066)
  panel('tank',1.249,2.783,.224,.883,.458)
  for(let i=0;i<2;i++){
    const x=.819+i*.853
    box(x,1.508,.19,.795,1.882,.164,ink,.034)
    for(const y of [.753,1.771]){
      box(x,y,.31,.632,.099,.103,nickel,.011)
      for(const s of signs)box(x+s*.274,y,.409,.078,.161,.288,nickel,.024)
    }
    led(x,2.311,.288,.326,.016,0xffb15d)
    bottle(cans[i],x,1.406,.464,.226,.982,pearl)
    cans[i].panel('port',x,1.406,.711,.314,.103)
  }
}

function archive(a,type){
  const {box,led,panel,vent,dial,hose,screws}=a
  frame(a,'log',5.118,-.192,0xffb754)
  box(0,1.497,.094,2.652,1.851,.436,seal,.053)
  box(0,2.091,.116,2.782,1.881,.492,blue,.066)
  box(0,2.104,.318,2.685,1.774,.131,nickel,.033)
  panel('archive',0,2.107,.416,2.483,1.597)
  desk(a,2.529,.525,0xffb854)
  for(const s of signs){
    const x=1.869*s
    box(x,1.864,.038,.812,2.62,.347,iron,.051)
    panel('patch',x,2.881,.231,.642,.321)
    if(type==='clock'){
      chronometer(a,x,2.161,.289,.369,s>0?1:6)
      for(let i=0;i<4;i++){
        const xx=x+(i-1.5)*.162
        dial(xx,1.131,.31,.059,1.015,gold,[0,0,0])
        for(const y of [.737,1.53])dial(xx,y,.31,.077,.129,copper,[0,0,0])
        led(xx,1.144,.381,.015,.563,0xffd474)
      }
    }else if(type==='seismic'){
      panel('rack',x,2.038,.251,.636,.936)
      rack(a,x,1.073,.237,3,.702,0xffba5a)
    }else if(type==='pump'){
      for(const v of signs){
        const p=x+v*.173
        dial(p,1.644,.384,.124,1.798,silver,[0,0,0])
        for(const y of [.764,1.029,2.182,2.521])dial(p,y,.384,.146,.105,seal,[0,0,0])
        led(p,1.519,.511,.029,.819,0x64fbce)
      }
    }else if(type==='refuge'){
      for(let j=0;j<3;j++){
        const y=.967+.574*j
        box(x,y,.242,.677,.476,.099,seal,.017)
        for(const s of signs)led(x-.175,y+.052*s,.306,.201,.044,0xff9f80)
        for(let k=-1;k<=1;k++)led(x+.152,y+.075*k,.303,.177,.029,k?nickel:cyan)
      }
    }else if(type==='ice'){
      cryogenic(a,x,1.55,.318,1.83)
    }else if(type==='power'){
      for(let i=0;i<4;i++){
        const y=.847+i*.502
        box(x,y,.233,.737,.446,.188,seal,.023)
        box(x,y,.322,.659,.351,.072,iron,.017)
        screws(x,y,.366,.59,.278)
        led(x,y+.114,.369,.351,.018,0xffbb77)
        box(x,y-.052,.395,.309,.08,.09,nickel)
        box(x,y-.039,.439,.195,.036,.018,orange)
      }
    }else if(type==='relay'){
      for(let i=0;i<2;i++){
        const y=1.092+i*.903
        dial(x,y,.237,.348,.117,ink)
        dial(x,y,.293,.313,.148,nickel)
        dial(x,y,.374,.268,.037,seal)
        for(let j=0;j<3;j++){
          const a=j*2*PI/3
          box(x+.135*Math.cos(a),y+.135*Math.sin(a),.418,.294,.072,.033,nickel,0,body,[0,0,a])
        }
        dial(x,y,.453,.093,.066,gold)
      }
      led(x,2.522,.231,.588,.043,cyan)
    }else{
      rack(a,x,1.631,.224,7,.702,0xffba5a)
      hose([[x-.22,.762,.246],[x-.21,.497,.486],[x+.251,.467,.476],[x+.281,.856,.211]],.025,ink)
    }
    vent(s*.707,.718,.314,.879,.265,6)
  }
}

export function makeFacilities(type='power',devices){
  const root=new T.Group(),reserve=new T.Group(),spare=new T.Group()
  const atlas=diagnostics(type),color=specs[type][6]
  const lamp=new T.MeshBasicMaterial({color:0xff9951,toneMapped:false})
  const illumination={value:1},diodes=bright.clone()
  const casing=surfaceFinish(body.clone(),illumination)
  let english=isEN()
  root.userData.refreshLanguage=()=>{
    if(english===isEN())return
    diagnostics(type,atlas)
    english=isEN()
  }
  const [bank,extra,second]=[root,reserve,spare].map(group=>workshop(group,atlas,lamp,casing,diodes))
  root.name='Station equipment / '+type
  reserve.name='Removable oxygen reserve'
  root.add(reserve)
  if(type==='ice'){
    spare.name='Ice well second oxygen reserve'
    root.add(spare)
  }
  const original={terminal:[0,-20.5,0],tank:[-8.3,-16,PI/2],journal:[8.28,-16,-PI/2]}
  function position(key,depth,builders,fn){
    const [x,z,yaw]=devices?.[key]||original[key]
    const anchor=[x-Math.sin(yaw)*depth,0,z-Math.cos(yaw)*depth]
    const place=i=>i===builders.length?fn():builders[i].local(anchor,[0,yaw,0],()=>place(i+1))
    place(0)
  }
  position('terminal',1,[bank],()=>terminal(bank,type,color))
  position('tank',.75,[bank,extra,second],()=>{
    if(type==='ice')damagedGenerator(bank,[extra,second])
    else supply(bank,extra,type)
  })
  position('journal',.77,[bank],()=>archive(bank,type))
  bank.finish();extra.finish();second.finish()
  root.userData.setPowered=(repaired,powered=true)=>{
    illumination.value=+powered
    lamp.color.setHex(!powered?0:repaired?0x6dffbc:0xff432d)
    atlas.color.setHex(powered?0xffffff:0)
    diodes.color.setHex(powered?0xffffff:0)
  }
  let explicitCount=false
  root.userData.setTank=taken=>{
    if(!explicitCount)reserve.visible=!taken
  }
  root.userData.setCans=count=>{
    if(type!=='ice')return
    explicitCount=true
    reserve.visible=count>1
    spare.visible=count>0
  }
  return root
}
