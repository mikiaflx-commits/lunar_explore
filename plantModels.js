import * as T from 'three'
import {kit} from './interior.js'
import {plants} from './plants.js'

const pi=Math.PI,both=[-1,1]
const rot=(x=0,y=0,z=0)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,'YXZ'))
const white=0xe4e6dd,silver=0xabb4b8,steel=0x707f8c,iron=0x3d4852,slate=0x28343e
const rubber=0x121922,amber=0xf1b344,orange=0xcd5326,blue=0x257697,ice=0x9adef0

// The black-start cabinet is purely mechanical. The lettering, gauge faces,
// conductivity diagram and hazard paint remain readable under the sun.
function markings(east){
  if(typeof document==='undefined')return null
  const sheet=document.createElement('canvas')
  sheet.width=2048;sheet.height=1024
  const c=sheet.getContext('2d')
  const paper='#e1e5db',ink='#152435',stripe=east?'#59b3d1':'#f6af37'
  const fill=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)}
  const text=(str,x,y,size,col=paper)=>{
    c.font='bold '+size+'px Arial, "Noto Sans CJK SC", sans-serif'
    c.fillStyle=col;c.fillText(str,x,y)
  }
  const line=(x,y,a,b,w,col)=>{
    c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.strokeStyle=col;c.lineWidth=w;c.stroke()
  }
  const dot=(x,y,r,col)=>{c.beginPath();c.arc(x,y,r,0,pi*2);c.fillStyle=col;c.fill()}
  // The solar laminate and the radiator fins share a place on the equipment atlas.
  fill(0,0,512,512,'#8ca5b7')
  for(let i=0;i<16;i++)for(let j=0;j<16;j++){
    const x=32*i,y=32*j
    const lum=(i*17+j*13)%14
    fill(x+1,y+1,31,31,'rgb('+(22+lum)+','+(40+lum)+','+(72+lum)+')')
    fill(x+15,y+1,1,31,'#8cb6d9')
    for(let k=0;k<6;k++)fill(x+1,y+4+k*5,30,1,'#5684ac63')
  }
  for(let i=1;i<4;i++){
    fill(i*128-1,0,3,512,'#283542')
    fill(0,i*128-1,512,3,'#283542')
  }
  fill(512,0,512,512,ink)
  dot(768,256,254,'#454d50');dot(768,256,239,paper)
  for(let j=0;j<=40;j++){
    const a=(j/40-.5)*pi*1.46,x=Math.sin(a),y=-Math.cos(a)
    const r=j%5?188:165
    line(768+x*r,256+y*r,768+x*214,256+y*214,j%5?4:9,j>34?'#a62d19':ink)
  }
  text(east?'MPa':'V DC',701,157,47,ink)
  text(east?'INLET':'BUS',711,373,33,ink)
  fill(1024,0,512,256,'#45505a')
  for(let j=0;j<10;j++){
    fill(1033,8+24*j,494,15,'#0d141d');fill(1035,21+24*j,490,4,'#a0acb3')
  }
  fill(1024,256,512,128,paper)
  text(east?'BYPASS':'PV    A   B   C',1061,348,65,ink)
  fill(1024,384,512,128,'#efa82a')
  c.save();c.beginPath();c.rect(1024,384,512,128);c.clip()
  for(let i=0;i<8;i++)line(1000+i*76,512,1062+i*76,384,34,ink)
  c.restore()
  fill(1536,0,512,512,'#25313b')
  for(let i=0;i<6;i++){
    fill(1542,6+i*84,500,79,'#707780')
    for(let j=0;j<16;j++)fill(1556,8+i*84+j*4.8,472,3,'#15232d')
  }
  fill(0,512,1536,256,ink)
  fill(14,525,14,230,stripe)
  text(east?'回声谷燃料电池站':'静海光伏发电站',75,651,117)
  text(east?'ECHO BASIN     /     FUEL CELL PLANT':'TRANQUILITY     /     SOLAR PLANT',80,729,52,stripe)
  // Stencil on the manual release cover.
  fill(0,768,1024,256,'#d8dfd7')
  text('手动启动',46,927,105,ink)
  text('MANUAL',560,881,58,ink);text('START',560,943,58,ink)
  fill(1024,768,512,256,ink)
  for(let k=0;k<3;k++){
    const x=1114+165*k
    line(x,18+768,x,66+768,6,paper);dot(x,69+768,11,paper)
    line(x,161+768,x+47,83+768,7,stripe);dot(x,164+768,11,paper)
    line(x,164+768,x,212+768,6,paper)
  }
  line(1054,980,1504,980,7,paper)
  const map=new T.CanvasTexture(sheet)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  return map
}

function foundation(a,plant){
  const {box,bar,lamp}=a
  const end=plant.perimeter[3]
  for(const [w,e,n,s] of plant.pads){
    const x=(w+e)*.5,z=(n+s)*.5
    box(x,.093,z,e-w,.26,s-n,slate)
    box(x,.224,z,e-w-.13,.108,s-n-.16,steel)
    for(const u of [w+.105,e-.105])box(u,.318,z,.14,.106,s-n-.12,iron)
    for(const z0 of [n+.07,s-.07]){
      box(x,.172,z0,e-w,.084,.146,orange)
      for(const u of [w+.6,e-.6])box(u,.189,z0,.63,.174,.175,iron)
    }
  }
  // Recessed service walkway, cable trunk covers, lines and corner lamps.
  const edge=Math.ceil(end)+2
  for(let j=-1;j<edge;j++){
    box(0,.006,j+.5,3.56,.049,.98,iron)
    box(0,.031,j+.5,2.82,.012,.927,steel)
    for(const s of both){
      box(1.362*s,.042,j+.5,.043,.008,.89,amber)
      box(1.588*s,.037,j+.5,.273,.005,.84,slate)
      for(let i=0;i<6;i++)box(1.588*s,.043,j+.15+.14*i,.249,.009,.024,silver)
    }
    if(!(j%3))for(const s of both)bar([0,.045,j+.34],[s*.33,.045,j+.58],.064,.008,white)
  }
  for(const s of both)for(let j=0;j<3;j++){
    const x=s*1.585,z=edge-.5-j
    box(x,.046,z,.213,.01,.806,rubber)
    lamp(x,.053,z,.147,.011,.677,white)
  }
}

// A pair of exposed valve wheels at the cryogenic plant, or a row of
// three pull-out array isolators at the photovoltaic yard.
function cabinet(a,east){
  const {box,bar,tube,lamp,curved,panel}=a
  const accent=east?blue:orange
  box(0,1.43,-2.495,3.62,2.36,1.078,iron)
  box(0,1.48,-1.969,3.36,2.14,.146,white)
  for(const s of both){
    box(s*1.668,1.5,-1.877,.14,2.26,.157,steel)
    for(let i=0;i<4;i++)tube([s*1.668,.59+i*.594,-1.88],[s*1.668,.59+i*.594,-1.766],.043,rubber)
    box(s*.846,.62,-1.869,1.447,.405,.084,slate)
    panel('vent',s*.846,.62,-1.822,1.393,.36)
    box(s*1.491,1.579,-1.803,.073,1.227,.078,rubber)
    lamp(s*1.491,1.579,-1.759,.047,1.18,.019,white)
  }
  box(0,2.591,-1.946,3.88,.171,.76,slate)
  box(0,2.675,-1.946,3.96,.038,.804,accent)
  box(0,2.257,-1.879,2.82,.275,.056,rubber)
  panel('exit',0,2.257,-1.845,1.029,.248)
  for(const s of both)panel('caution',.94*s,2.257,-1.845,.806,.23)
  box(0,1.48,-1.879,2.758,1.196,.086,slate)
  const positions=east?[-.7,.7]:[-.88,0,.88]
  for(const [j,x] of positions.entries()){
    const y=1.807
    curved('dial',()=>new T.CylinderGeometry(1,1,1,32),x,y,-1.819,.27,.13,.27,iron,rot(pi/2))
    panel('quilt',x,y,-1.746,.496,.496)
    tube([x,y,-1.753],[x,y,-1.722],.025,rubber)
    if(east){
      tube([x,1.199,-1.873],[x,1.199,-1.586],.071,silver)
      const col=j?blue:orange
      for(let i=0;i<4;i++){
        const ang=i*pi*.5
        tube([x,1.199,-1.594],[x+.212*Math.sin(ang),1.199+.212*Math.cos(ang),-1.594],.033,col)
      }
      curved('wheel',()=>new T.TorusGeometry(.215,.033,7,24),x,1.199,-1.594,1,1,1,col)
    }else{
      box(x,1.183,-1.78,.645,.472,.118,steel)
      box(x,1.189,-1.701,.447,.413,.087,rubber)
      for(const s of both)bar([x+s*.137,1.149,-1.672],[x+s*.137,1.314,-1.512],.052,.057,silver)
      box(x,1.315,-1.5,.443,.083,.083,orange)
    }
  }
  if(east){
    panel('label',0,1.021,-1.718,.563,.14)
    tube([0,1.307,-1.845],[0,1.307,-1.648],.159,steel)
    box(0,1.307,-1.623,.075,.297,.147,amber,rot(0,0,.49))
  }
  return positions
}

function instrumentNeedles(root,positions){
  // The independent supply gauges are driven by the live bus or inlet
  // pressure. Copying a save updates them without replaying a start event.
  const pointer=new T.BoxGeometry(.017,.185,.014)
  pointer.translate(0,.084,0)
  const needles=new T.InstancedMesh(pointer,new T.MeshStandardMaterial({color:rubber}),positions.length)
  needles.name='Plant instrument needles'
  needles.boundingSphere=new T.Sphere(new T.Vector3(0,1.807,-1.733),1.2)
  root.add(needles)
  let last
  return live=>{
    if(last===live)return
    last=live
    positions.forEach((x,i)=>{
      const matrix=new T.Matrix4().makeRotationZ(live?-.73+i*.082:2.29)
      needles.setMatrixAt(i,matrix.setPosition(x,1.807,-1.733))
    })
    needles.instanceMatrix.needsUpdate=true
  }
}

// A player arriving from the landing site first sees the tracking motors
// behind the cells. Mark the service entrance with paint, not powered lamps.
function wayfinding(a,x,z,side){
  const {box,local,bar,panel}=a
  local(x,0,z,rot(0,side*pi/2),()=>{
    for(const s of both){
      box(s*2.652,1.232,0,.146,1.929,.163,steel)
      box(s*2.652,.463,0,.513,.336,.311,slate)
      bar([s*2.977,.593,0],[s*2.652,1.091,0],.098,.113,silver)
    }
    box(0,1.619,0,6.436,1.103,.162,iron)
    panel('welcome',.542*side,1.619,.096,5.384,.917)
    box(-2.661*side,1.619,.092,.938,.923,.032,rubber)
    for(const s of both){
      bar([-2.962*side,1.619,.124],[-2.649*side,1.619+s*.317,.124],.082,.026,amber)
      bar([-2.619*side,1.619,.124],[-2.306*side,1.619+s*.317,.124],.082,.026,amber)
    }
  })
}

function solarArray(a){
  const {box,tube,hose,local,panel,bar,lamp}=a
  for(const s of both){
    const x=s*6.862
    wayfinding(a,10.219*s,1.59,s)
    for(let j=0;j<3;j++){
      const z=-2.98+4.6*j
      box(x,.457,z,2.39,.37,2.67,slate)
      box(x,.705,z,1.163,.262,1.236,silver)
      tube([x,.741,z],[x,3.98,z],.319,white)
      for(const y of [1.01,2.06,3.25,3.725])tube([x,y,z],[x,y+.121,z],.367,iron)
      for(const k of both){
        bar([x+.916*k,.602,z],[x,2.617,z],.161,.157,steel)
        bar([x,.602,z+1.07*k],[x,2.617,z],.137,.154,steel)
      }
      box(x,4.067,z,.902,.884,.884,steel)
      tube([x,4.091,z],[x+.54,4.091,z],.322,iron)
      tube([x+.54,4.091,z],[x+.587,4.091,z],.252,orange)
      tube([x+.587,4.091,z],[x+.603,4.091,z],.106,silver)
      // The array normals follow the same low west sun as the lunar scene.
      // Joints, rear bracing and the two feeder cables stay behind the cells.
      local(x,4.144,z,rot(-.428,-1.34),()=>{
        box(0,0,.585,4.009,5.6,.152,silver)
        for(const k of both){
          box(k*1.488,0,.448,.12,5.59,.175,iron)
          box(0,k*2.352,.451,3.91,.126,.15,iron)
          for(const t of both)bar([0,0,.12],[1.528*t,2.346*k,.468],.126,.117,steel)
          for(const t of both)panel('floor',.997*k,1.394*t,.666,1.956,2.748)
        }
        box(0,0,.41,3.88,.142,.194,slate)
        box(0,-1.631,.422,.683,.432,.24,rubber)
        for(const t of both){
          box(1.498*t,2.482,.39,.234,.231,.099,orange)
          box(1.498*t,-2.482,.39,.234,.231,.099,orange)
          box(.782*t,0,.289,.736,.074,.087,silver)
        }
        for(const t of both)hose([[.236*t,-1.63,.31],[.36*t,-1.875,.02],[.342*t,-1.429,-.352],[.22*t,-.155,-.096]],.032,t===1?orange:rubber)
      })
      const u=s*3.982
      box(u,1.033,z,1.232,1.522,2.64,iron)
      box(u,1.792,z,1.262,.108,2.726,silver)
      local(u,0,z,rot(0,-s*pi/2),()=>{
        for(const k of both){
          box(k*.654,1.055,.625,1.208,1.33,.058,white)
          panel('vent',k*.654,.71,.661,1.107,.421)
          box(k*.654,1.426,.678,.9,.136,.078,slate)
          lamp(k*.654,1.426,.722,.741,.054,.013,white)
          box(k*1.028,1.127,.695,.065,.243,.088,rubber)
        }
      })
      hose([[x,2.4,z],[x+.078,1.273,z+.844],[x-.145,.53,z+.738],[u,.516,z]],.073,orange)
    }
    for(const z of [-4.957,-1.706,1.538,4.778,8.029]){
      box(10.156*s,.793,z,.106,1.028,.108,steel)
      box(10.156*s,1.278,z,.123,.118,.144,orange)
    }
    for(const y of [.824,1.277])tube([10.156*s,y,-4.977],[10.156*s,y,8.157],.042,amber)
    for(const t of both)tube([s*4.98,.46+t*.12,-4.63],[s*4.98,.46+t*.12,8.21],.078,t>0?rubber:orange)
    box(s*6.86,.874,8.196,6.824,1.214,.421,steel)
    box(s*6.86,.892,8.424,6.57,.777,.06,slate)
    panel('caution',s*6.86,.89,8.463,2.48,.577)
    panel('label',s*4.672,.89,8.463,1.39,.38)
    box(s*6.86,1.553,8.199,6.978,.141,.621,silver)
  }
  box(0,1.801,-4.118,6.482,3.06,2.424,slate)
  for(let j=-2;j<=2;j++){
    const x=1.272*j
    box(x,1.823,-4.118,1.194,2.777,2.474,white)
    panel('vent',x,2.677,-2.86,1.066,.474)
    box(x,3.313,-4.118,1.194,.173,2.495,steel)
    for(let i=0;i<4;i++)box(x,3.483,-4.972+i*.574,.892,.189,.273,iron)
  }
  for(const s of both){
    box(2.33*s,1.618,-2.308,.927,2.666,1.17,silver)
    panel('rack',2.33*s,1.84,-1.711,.796,.443)
    panel('vent',2.33*s,.867,-1.711,.769,.46)
    tube([2.922*s,1.96,-2.732],[2.922*s,5.667,-2.732],.099,white)
  }
  box(0,3.566,-2.752,6.047,.999,.355,iron)
  panel('welcome',0,3.574,-2.561,5.421,.907)
  panel('welcome',0,3.574,-5.378,5.421,.907,rot(0,pi))
  box(0,3.566,-5.189,6.047,.999,.355,iron)
  for(const s of both){
    tube([2.922*s,5.619,-2.732],[2.922*s,5.784,-2.732],.129,slate)
    lamp(2.922*s,5.854,-2.732,.169,.21,.173,white)
  }
}

function fuelPlant(a){
  const {box,tube,curved,hose,local,panel,bar,lamp}=a
  wayfinding(a,-12.414,-1.009,-1)
  // Double-walled dewars. The manifold runs above the pads so no pipes
  // cross the open footpath between the tanks and the recovery barrel.
  function tank(x,z,r,h,color){
    const y=1.08
    const cylinder=(name,y,len,radius,tint)=>curved(name,()=>new T.CylinderGeometry(1,1,1,24),x,y,z,radius,len,radius,tint)
    cylinder('shell',y+h/2,h,r,white)
    for(const side of both){
      const top=y+(side>0?h:0)
      curved('shell cap',()=>new T.SphereGeometry(1,24,6,0,pi*2,0,pi/2),x,top,z,r,r*.405,r,silver,rot(side>0?0:pi))
      cylinder('shell',top,.177,r+.057,iron)
      cylinder('shell',top-side*.338,.181,r+.021,color)
      for(const k of both){
        const u=x+.622*r*side,v=z+.617*r*k
        box(u,.881,v,.292,1.221,.299,steel)
        box(u,.456,v,.67,.281,.683,slate)
      }
    }
    for(let j=1;j<4;j++)cylinder('shell',y+j*h/4,.089,r+.031,steel)
    cylinder('shell',y+h+.405*r,.24,.39,iron)
    for(let j=0;j<10;j++){
      const t=j*.2*pi
      const u=x+(r+.016)*Math.cos(t),v=z+(r+.016)*Math.sin(t)
      tube([u,y,v],[u,y+h,v],.034,steel)
    }
    const y1=y+h+r*.405+.116
    tube([x,y1,z],[x,y1+.476,z],.112,white)
    tube([x,y1+.476,z],[x+.87*r,y1+.476,z],.112,white)
    tube([x+.87*r,y1+.476,z],[x+.87*r,y1+.766,z],.112,color)
    tube([x+.87*r,y1+.766,z],[x+.87*r,y1+.809,z],.176,slate)
  }
  for(const s of both){
    const z=-2.28+s*2.93
    const tone=s>0?blue:orange
    tank(-9.423,z,2.344,s>0?5.49:7.97,tone)
    const y=s>0?1.165:1.821
    hose([[-7.357,y+1.28,z],[-6.066,y+1.28,z],[-5.815,y+.913,z],[-5.814,y,z-.62],[-5.814,y,z-1.217]],.148,silver)
    tube([-5.814,y,z-.934],[-5.814,y,-7.307],.153,tone)
    tube([-5.814,y,-7.307],[5.19,y,-7.307],.147,tone)
    for(let j=0;j<5;j++)tube([-5.814,y,-7.105+j*.592],[-5.814,y,-6.99+j*.592],.21,slate)
    for(let j=0;j<5;j++)tube([-4.651+j*2.33,y,-7.307],[-4.437+j*2.33,y,-7.307],.194,iron)
    box(-4.516,1.009,z,.913,1.488,2.49,slate)
    box(-4.516,1.831,z,.996,.165,2.48,tone)
    local(-4.516,0,z,rot(0,pi/2),()=>{
      panel('vent',0,1.053,.467,2.279,.921)
      tube([-1.01,2.16,0],[1.02,2.16,0],.081,white)
      for(const k of both)tube([k*.971,1.707,0],[k*.971,2.164,0],.057,steel)
    })
  }
  tank(-9,8.703,1.285,2.541,amber)
  for(const z of [3.688,7.368]){
    for(const x of [-10.551,-7.378]){
      box(x,2.467,z,.211,4.571,.211,slate)
      box(x,1.637,z,.234,.32,.234,amber)
    }
  }
  for(const x of [-10.551,-7.378]){
    box(x,4.73,5.516,.223,.379,4.24,steel)
    for(let j=0;j<4;j++)bar([x,4.532,3.52+j],[x,4.911,4.52+j],.132,.093,iron)
  }
  for(let j=0;j<=8;j++)box(-8.927,4.668,3.561+j*.48,3.566,.136,.183,iron)
  hose([[-9.4,4.93,2.704],[-9.4,5.189,3.107],[-9.4,5.189,6.37],[-9.4,4.691,7.159],[-9.4,3.537,7.673]],.117,white)
  // Two banks of heat exchangers above the fuel cell stacks.
  const base=6.012
  for(let j=0;j<5;j++){
    const z=-6.42+j*3.711
    box(base,1.44,z,4.93,2.341,3.578,slate)
    box(base,2.676,z,5.121,.174,3.626,steel)
    box(base,.436,z,5.03,.251,3.623,white)
    for(const k of both){
      local(base+k*2.426,0,z,rot(0,k*pi/2),()=>{
        box(0,1.515,0,3.421,1.83,.191,white)
        for(const s of both){
          panel('panel',s*.828,1.528,.104,1.521,1.524)
          box(s*1.578,1.35,.141,.086,.67,.078,steel)
        }
        box(0,2.243,.105,2.833,.141,.065,iron)
        lamp(0,2.243,.152,1.909,.064,.036,white)
      })
      local(base+.957*k,3.09,z,rot(0,k*pi/2,-.25),()=>{
        box(0,2.223,0,3.481,4.817,.126,silver)
        for(const s of both){
          box(1.682*s,2.173,0,.136,4.91,.22,steel)
          box(0,4.538,.097*s,3.236,.079,.092,blue)
          for(let l=0;l<6;l++)box(0,.222+.695*l,.081*s,3.191,.051,.06,steel)
        }
        tube([-1.651,.037,.12],[1.647,.037,.12],.09,iron)
      })
      bar([base+1.96*k,2.739,z],[base+1.31*k,3.907,z],.122,.139,iron)
    }
    tube([base,2.74,z],[base,4.058,z],.17,steel)
    tube([base-.964,3.136,z],[base+.964,3.136,z],.103,slate)
  }
  for(let j=0;j<2;j++)tube([base,2.986+j*.369,-7.687],[base,2.986+j*.369,10.188],.146,j?orange:blue)
  for(const s of both){
    const x=base+1.157*s
    box(x,1.504,10.237,2.177,1.793,.204,steel)
    panel('vent',x,1.218,10.345,1.967,.984)
    panel('caution',x,2.037,10.345,1.967,.391)
  }
  // Crossfeed and service gantry. The controls are open to the sky.
  for(const s of both){
    const x=2.755*s
    box(x,2.182,-3.993,1.026,3.788,4.57,iron)
    for(let j=0;j<5;j++){
      box(x,1.104+j*.518,-1.707,.916,.447,.186,silver)
      panel('vent',x,1.104+j*.518,-1.603,.814,.371)
    }
    for(let j=0;j<3;j++){
      tube([x+(j-1)*.287,4.012,-3.127],[x+(j-1)*.287,5.141,-3.127],.118,j===1?orange:white)
      tube([x+(j-1)*.287,5.141,-3.127],[x+(j-1)*.287,5.141,-6.886],.121,j===1?orange:white)
      tube([x+(j-1)*.287,5.141,-6.886],[x+(j-1)*.287,1.127,-6.886],.121,j===1?orange:white)
    }
    lamp(x,4.161,-1.939,.677,.17,.132,white)
    for(const z of [-3.87,-5.87])bar([x,3.71,z],[x,5.074,z],.21,.21,steel)
  }
  box(0,2.219,-4.411,4.731,3.886,2.719,steel)
  box(0,3.462,-2.821,4.336,1.556,.46,slate)
  box(0,4.327,-3.816,5.071,.178,2.491,blue)
  panel('welcome',0,3.475,-2.581,4.18,.76)
  panel('caution',0,2.934,-2.581,1.737,.217)
}

export function makePlant(i){
  const root=new T.Group(),plant=plants[i]
  root.name=plant.id
  root.position.set(plant.x,0,plant.z)
  const a=kit(root,markings(i))
  foundation(a,plant)
  if(i)fuelPlant(a)
  else solarArray(a)
  const positions=cabinet(a,i)
  a.finish()
  for(const mesh of root.children){
    if(mesh.material.isMeshBasicMaterial)mesh.name='Black-start indicators'
    else{
      mesh.receiveShadow=true
      mesh.castShadow=!mesh.material.map
    }
  }
  const indicators=root.getObjectByName('Black-start indicators')
  const gauges=instrumentNeedles(root,positions)
  root.userData.setPowered=(on,normal=false)=>{
    gauges(!!on)
    indicators.visible=!!on
    if(on)indicators.material.color.setHex(normal?0x64d8ff:0xff3521)
  }
  root.userData.setPowered(false)
  return root
}
