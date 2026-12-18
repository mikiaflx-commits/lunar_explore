import * as T from 'three'

export const eastTypes=new Set(['seismic','pump','refuge'])
const pi=Math.PI,tau=2*pi,sides=[-1,1]
const black=0x0a1420,slate=0x263442,steel=0x697c88,silver=0xadb8bf,ivory=0xdfded1,copper=0xa76e3c
const warm=0xffcd8c,mint=0x87ffde,cold=0xb0ecff
const q=(x=0,y=0,z=0)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z))

// Both displays share the habitat atlas. These are the labels on the
// instrument gantries, separate from the interactive diagnostic screens.
export function eastDecal(type,{c,text,circle}){
  const [name,eng,subtitle,col]={
    seismic:['月震观测阵列','SEISMIC  ARRAY','P   /   S     •     GROUND   MOTION','#ffd185'],
    pump:['空气循环系统','PUMP  HOUSE','SUPPLY    /    RETURN','#82fadd'],
    refuge:['深层控制站','DEEP  CONTROL','I/O    /    TELEMETRY','#ffb292']
  }[type]
  c.fillStyle='#0b1923';c.fillRect(0,0,2048,512)
  c.fillStyle=col;c.fillRect(32,36,14,438);c.fillRect(96,145,928,3)
  text(eng,90,111,59,col);text(name,90,318,131);text(subtitle,91,439,43,col)
  for(const x of [1290,1792]){
    c.save();c.translate(x,256)
    for(const r of [192,202])circle(0,0,r,col,4)
    for(let j=0;j<60;j++){
      c.rotate(tau/60);c.fillStyle=col;c.fillRect(-2,-185,4,j%5?8:21)
    }
    if(type==='pump'){
      for(let j=0;j<6;j++){
        c.rotate(tau/6)
        c.beginPath();c.moveTo(0,-25);c.lineTo(0,-118);c.lineTo(50,-146);c.lineTo(35,-39)
        c.fillStyle=col;c.fill()
      }
      circle(0,0,22,col,9)
    }else if(type==='refuge'){
      c.strokeStyle=col;c.lineWidth=34
      for(const y of [-89,16]){
        c.beginPath();c.moveTo(-101,y);c.lineTo(0,y+59);c.lineTo(101,y);c.stroke()
      }
    }else{
      c.beginPath()
      for(let j=0;j<=310;j++){
        const v=(j-155)/155
        c.lineTo(j-155,-112*Math.exp(-v*v*8)*(Math.sin(v*31)+.23*Math.cos(v*67)))
      }
      c.lineWidth=7;c.strokeStyle=col;c.stroke()
    }
    c.restore()
  }
}

export function eastInterior(type,a){
  const {box,bar,tube,run,sign,light,trim}=a
  const [gate,span]=type==='seismic'?[-6.04,3.37]:type==='pump'?[-5.49,4.66]:[-7.56,3.93]
  sign(0,gate,0,span)
  // Cable tray and floor markings of the entry bay leave the wall
  // mounted maintenance screen and the two airlock leaves unobstructed.
  for(const s of sides){
    run(1.43*s,-.49,1.43*s,gate+.24,light,.061)
    for(let j=0;j<4;j++){
      const z=gate*(.15+.196*j)
      box(s*1.53,.046,z,.096,.009,.49,steel)
      bar([s*(span-.16),3.92,z],[s*(span-1.25),4.87,z],.19,.19,trim)
    }
    tube([s*1.39,4.66,gate+.21],[s*1.39,4.66,-.23],.093,silver)
  }
  if(type==='seismic')survey(a)
  if(type==='pump')compressors(a)
  if(type==='refuge')refuge(a)
}

// A three-axis suspended sensor over a flat calibration plate. All load
// bearing parts end above the suit. There is no invisible centre obstacle.
function survey({box,lamp,panel,tube,bar,roll,drum,ring,run,board,pipeBank,halo,light,metal,trim}){
  const z=-12.44
  for(const r of [1.32,2.76,3.11,4.47,4.53]){
    ring(0,.057,z,r,.012,r<2?cold:light)
    if(r<4)ring(0,4.54,z,r,.066,silver,false)
  }
  for(let j=0;j<72;j++)roll(0,z,j*tau/72,()=>{
    const major=j%6===0
    lamp(0,.057,3.34,major?.096:.032,.009,major?.44:.19,major?cold:light)
    if(!major)return
    bar([0,4.23,1.28],[0,4.81,4.82],.232,.208,metal)
    lamp(0,4.435,3.09,.043,.04,2.78,light,q(-.156))
    box(0,4.514,4.44,.227,.597,.369,trim)
  })
  for(let j=0;j<3;j++)roll(0,z,tau*j/3,()=>{
    const d=3.72
    for(const s of sides){
      tube([s*.45,4.59,d],[s*.18,3.08,.42],.042,silver)
      bar([s*.44,4.811,d],[0,3.59,d],.128,.197,slate)
    }
    box(0,3.754,d,.75,.64,.43,slate)
    lamp(0,3.655,d,.499,.146,.45,light)
    run(0,.83,0,d-.37,light,.051)
    for(const y of [.061,4.458])ring(0,y,d,.494,.018,cold)
  })
  drum(0,4.54,z,1.03,.31,slate)
  drum(0,4.28,z,.71,.23,copper)
  drum(0,3.47,z,.12,1.62,silver)
  for(let j=0;j<8;j++)drum(0,3.52+.083*j,z,.25,.04,j%2?silver:copper)
  for(const [y,r,h,col,on] of [[3.28,.55,.086,light,true],[3.1,.624,.28,copper],[2.89,.56,.173,steel],
    [2.78,.43,.062,cold,true],[2.69,.16,.13,black]])drum(0,y,z,r,h,col,on)
  for(const s of sides){
    pipeBank(7.8*s,-12.36,11.1,0)
    board(7.7*s,2.55,-18.29,0,3.88,'panorama',1.31)
    board(7.7*s,2.45,-6.54,pi,3.94,'panorama',1.37)
    board(4.23*s,2.4,-24.12,0,2.11,'applique',2.11)
    run(1.76*s,-16.9,1.76*s,-21.58,light)
    halo(6.52*s,-12.25,7,6.34,0x98b2ff)
    for(let j=0;j<3;j++){
      const x=s*(6.64+j*.845)
      box(x,1.053,-18.19,.779,1.76,.411,slate)
      panel('rack',x,1.325,-17.96,.698,.472,undefined,cold,true)
      panel('vent',x,.621,-17.96,.712,.534)
    }
  }
}

// Through-bolted axial pump bodies are mounted on the non-traversable
// islands between the centre passage and the two service aisles.
function compressors({box,lamp,panel,tube,bar,hose,roll,curved,ring,run,board,pipeBank,shade,halo,light,metal,trim}){
  const disc=(x,y,z,r,d,col)=>curved('compressor',()=>new T.CylinderGeometry(1,1,1,48),x,y,z,r,d,r,col,q(pi/2))
  for(const s of sides){
    const x=s*5.89,z=-13.18
    shade(x,z,5.43,6.27,'halo')
    box(x,.233,z,4.93,.399,5.41,slate)
    box(x,.498,z,4.46,.189,5.14,steel)
    disc(x,2.14,z,1.659,4.14,metal)
    for(let j=-2;j<=2;j++){
      disc(x,2.14,z+j*.941,1.761,.175,silver)
      ring(x,2.14,z+j*.941+.106,1.739,.027,light,true,q())
    }
    for(const d of sides){
      const u=x+d*1.85
      for(const y of [1.27,1.67,2.08]){
        tube([u,y,z-2.24],[u,y,z+2.24],.138,y<1.4?trim:steel)
        for(const p of [-1.96,0,1.96])tube([u,y,z+p-.08],[u,y,z+p+.08],.185,slate)
      }
      box(u,.716,z,.38,.55,4.79,trim)
      for(const p of [-1.93,1.93])bar([x+d*.87,1.94,z+p],[u,.536,z+p],.31,.39,steel)
      roll(x,z,d<0?pi:0,()=>{
        disc(0,2.14,2.052,1.58,.289,black)
        disc(0,2.14,2.257,.453,.227,silver)
        ring(0,2.14,2.29,1.631,.124,trim,false,q())
        ring(0,2.14,2.42,1.631,.027,light,true,q())
        for(let j=0;j<18;j++){
          const u=j*tau/18,cs=Math.cos(u),sn=Math.sin(u)
          box(cs*.94,2.14+sn*.94,2.243,1.092,.215,.092,steel,q(.3,0,u+.27))
          disc(cs*1.643,2.14+sn*1.643,2.429,.067,.084,slate)
        }
        for(const r of [.623,.934,1.242,1.474])ring(0,2.14,2.433,r,.031,silver,false,q())
        for(let j=0;j<6;j++){
          const u=j*tau/6
          tube([0,2.14,2.443],[1.51*Math.cos(u),2.14+1.51*Math.sin(u),2.443],.041,steel)
        }
        disc(0,2.14,2.489,.307,.19,slate)
        panel('applique',0,2.14,2.601,.493,.493,undefined,mint,true)
        panel('caution',0,.248,2.722,3.18,.192)
      })
    }
    for(const p of [-1.04,1.04]){
      hose([[x,3.37,z+p],[x,4.08,z+p],[x+s*.45,4.385,z+p],[x+1.59*s,4.385,z+p]],.263,trim)
      tube([x+1.58*s,4.385,z+p],[14.88*s,4.385,z+p],.265,trim)
      for(const d of [1.61,4.13,6.99])tube([x+(d-.1)*s,4.385,z+p],[x+(d+.1)*s,4.385,z+p],.317,silver)
    }
    pipeBank(1.99*s,-13.16,13.98,0)
    board(s*8.8,2.549,-20.85,0,6.08,'panorama',2.04)
    board(s*9.88,2.549,-6.06,pi,6.08,'panorama',2.04)
    for(const [a,b,c,d] of [[1.76,-6.44,1.76,-18.4],[2.84,-8.34,11.52,-8.34],[11.52,-8.34,11.52,-17.99]])
      run(a*s,b,c*s,d,light,.082)
    halo(s*5.9,-9.73,5.28,3.37)
  }
}

// Two triads of life-support status panels face each other across the
// dogleg. Their umbilicals lead to the sealed shaft in the instrument pit.
function refuge({box,lamp,panel,tube,bar,roll,drum,ring,run,board,pipeBank,halo,light,metal,trim}){
  function bank(x,z,yaw){
    roll(x,z,yaw,()=>{
      for(let j=-1;j<=1;j++){
        const u=j*2.546
        box(u,2.16,0,2.416,4.26,.87,slate)
        box(u,2.06,.43,2.145,3.622,.173,ivory)
        box(u,2.11,.568,1.788,2.964,.166,metal)
        panel('applique',u,2.899,.663,1.014,1.014,undefined,ivory,true)
        panel('rack',u,1.76,.669,1.741,.863,undefined,mint,true)
        panel('vent',u,.976,.668,1.61,.397)
        lamp(u,3.756,.544,1.455,.101,.051,light)
        for(const s of sides){
          const a=u+s*1.11
          tube([a,.113,.603],[a,4.54,.603],.082,silver)
          for(const y of [.312,1.99,3.67])tube([a,y,.603],[a,y+.125,.603],.126,slate)
          box(u+s*.576,.502,.574,.36,.153,.157,trim)
        }
      }
      for(const y of [4.138,4.42])tube([-4.221,y,.47],[4.221,y,.47],.124,y>4.4?trim:steel)
    })
  }
  bank(4.94,-12.135,-pi/2)
  bank(-5.834,-21.925,pi/2)
  const z=-17.333
  for(const r of [1.988,2.216,2.631]){
    ring(0,.059,z,r,.013,r===2.216?cold:light)
    ring(0,4.261,z,r,.081,silver,false)
  }
  drum(0,.049,z,1.961,.014,slate)
  for(let j=0;j<14;j++)roll(0,z,j*tau/14,()=>{
    box(0,.058,1.025,.177,.011,1.572,metal)
    lamp(0,.068,1.809,.079,.012,.22,light)
    box(0,4.533,2.416,.239,.78,.433,trim)
    lamp(0,4.068,2.416,.194,.154,.239,warm)
  })
  drum(0,.077,z,.644,.022,steel)
  ring(0,.101,z,.573,.015,light)
  for(const s of sides){
    run(s*.967,-7.94,s*.967,-14.373,light,.082)
    run(s*.967,-20.27,s*.967,-24.55,light,.082)
    pipeBank(s*2.676,-16.838,16.91,0)
    halo(s*3.987,-16.574,5.06,7.19,0xff9776)
    for(const d of [9.03,14.967,18.216,24.71]){
      bar([s*3.181,3.364,-d],[s*1.59,4.688,-d],.241,.174,ivory)
      bar([s*3.111,3.307,-d],[s*1.519,4.631,-d],.058,.147,light,false,true)
    }
  }
  board(-6.71,2.54,-8.124,pi,4.322,'panorama',1.466)
  board(7.459,2.54,-17.17,pi,5.547,'panorama',1.854)
}
