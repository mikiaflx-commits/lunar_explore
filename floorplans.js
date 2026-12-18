import * as T from 'three';
import {panelAt} from './corridor.js';
import {eastInterior,eastDecal,eastTypes} from './eastDecks.js';

const PI=Math.PI, L=PI/2, R=-L;
// Traversable rectangles are already inset for an EVA suit. Machine positions
// mark their interaction faces, with +Z facing the room before Y rotation.
export const plans={
  seismic:{
    rooms:[[-2.84,2.84,-7.64,-.76],[-9.18,9.18,-17.4,-7.02],[-5.08,5.08,-21.86,-16.8]],
    devices:{tank:[9.84,-12.18,R],journal:[-9.84,-12.18,L],terminal:[0,-22.51,0],lights:panelAt('seismic')},
    lamps:[[0,3.51,-3.39],[0,3.78,-8.58],[-7.96,3.74,-12.2],[7.96,3.74,-12.2],[0,3.55,-16.8],[0,3.44,-20.4]]
  },
  pump:{
    // Two parallel pump skids divide the hall into three service aisles.
    rooms:[[-4.05,4.05,-7.32,-.76],[-12.79,12.79,-9.82,-6.46],
      [-12.79,-8.81,-17.21,-9.25],[-3.02,3.02,-18.62,-9.25],[8.81,12.79,-17.21,-9.25],
      [-12.79,12.79,-18.62,-16.54]],
    devices:{tank:[-13.48,-13.2,L],journal:[13.48,-13.2,R],terminal:[0,-19.25,0],lights:panelAt('pump')},
    lamps:[[0,3.38,-2.98],[0,3.81,-7.78],[-10.91,3.82,-12.6],[10.91,3.82,-12.6],[0,3.47,-12.1],[0,3.66,-17.2]]
  },
  refuge:{
    rooms:[[-3.32,3.32,-9.36,-.76],[-8.58,3.38,-15.56,-8.53],
      [-4.44,3.38,-18.14,-14.79],[-4.44,8.56,-24.93,-17.51]],
    devices:{tank:[9.2,-22,R],journal:[-9.24,-12.15,L],terminal:[0,-25.62,0],lights:panelAt('refuge')},
    lamps:[[0,3.54,-4.21],[.85,3.8,-10.2],[-7.01,3.74,-12.13],[0,3.6,-16.9],[7.35,3.71,-22],[0,3.61,-23.53]]
  },
  relay:{
    rooms:[[-1.98,1.98,-7,-.76],[-10.14,10.14,-9.65,-5.4],
      [-10.14,-4.35,-22.6,-5.4],[4.35,10.14,-22.6,-5.4],[-10.14,10.14,-22.6,-18.35]],
    devices:{tank:[-10.8,-11.5,L],journal:[0,-23.3,0],terminal:[10.8,-14,R],lights:panelAt('relay')},
    lamps:[[0,3.6,-2.9],[0,3.7,-7.5],[-7.7,3.6,-12.6],[7.7,3.6,-14],[0,3.6,-20.5],[-7,3.7,-20]]
  },
  control:{
    rooms:[[-3.38,3.38,-6,-.76],[-8.05,8.05,-10,-4.85],[-15.5,13.75,-17.68,-8.8]],
    devices:{tank:[14.4,-13.35,R],journal:[-9.75,-18.3,0],terminal:[0,-18.3,0],lights:panelAt('control')},
    lamps:[[0,3.55,-2.6],[0,3.8,-8.2],[-11.4,3.68,-13.65],[11.4,3.74,-13.65],[0,3.64,-15.57],[6,3.5,-10]]
  },
  ice:{
    rooms:[[-2.03,2.03,-7.5,-.76],[-2.03,8.64,-10,-4.92],[4.17,8.64,-20.6,-5],
      [-8.64,8.64,-21.1,-17.92],[-8.64,.55,-26.65,-17.92]],
    devices:{tank:[9.35,-8.45,R],journal:[-9.35,-20.4,L],terminal:[-4.65,-27.35,0],lights:panelAt('ice')},
    lamps:[[0,3.44,-3.45],[6.3,3.85,-7.47],[6.1,3.67,-14.03],[5,3.7,-19.25],[-6.59,3.6,-20.2],[-4.43,3.81,-25.2]]
  },
  clock:{
    rooms:[[-3.85,3.85,-8,-.76],[-6.77,6.77,-12.11,-5.89],[-4.32,4.32,-14.7,-10.5]],
    devices:{tank:[0,-15.4,0],journal:[7.45,-9,R],terminal:[-7.45,-9,L],lights:panelAt('clock')},
    lamps:[[0,3.41,-3.5],[-4.91,3.56,-8.95],[4.91,3.56,-8.95],[0,3.56,-13.1],[0,3.83,-9]]
  }
};

import {atlas,kit,makeInterior} from './interior.js';

const pairs=[-1,1], tau=2*PI;
const rotation=(x=0,y=0,z=0)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z));
const floor=rotation(-L), top=rotation(L);
const black=0x0b121c, gun=0x283648, steel=0x697b8c, pearl=0xb2c1ce, white=0xe9f8ff, fire=0xff5a37;
// Each band runs from its near bulkhead to its far bulkhead. Only changes
// in width need a return wall. The floor and ceiling follow the same outline.
const shells={
  seismic:{bands:[[-3.65,3.65,0,-6.04],[-11.94,11.94,-6.04,-18.8],[-6.2,6.2,-18.8,-24.65]],
    light:0xffc65b,metal:0x55526b,paint:0xb2b0bf,trim:0xcf8731},
  pump:{bands:[[-4.95,4.95,0,-5.49],[-15.6,15.6,-5.49,-21.4]],
    light:0x61ffd8,metal:0x2a555e,paint:0xa7c4be,trim:0x129a94},
  refuge:{bands:[[-4.22,4.22,0,-7.56],[-11.36,5.5,-7.56,-16.6],[-6.45,11.36,-16.6,-27.8]],
    light:0xff9c84,metal:0x745365,paint:0xe0d8cd,trim:0xba4438},
  relay:{bands:[[-3.08,3.08,0,-4.5],[-12.9,12.9,-4.5,-25.4]],light:0x53e4ff,metal:0x435c78,paint:0x87a3c3,trim:0x71deef},
  control:{bands:[[-4.56,4.56,0,-4],[-9,9,-4,-8],[-16.5,16.5,-8,-20.4]],light:0xffad58,metal:0xa4b3bf,paint:0xe4ded4,trim:0xec8834},
  ice:{bands:[[-3.25,3.25,0,-4],[-3.25,11.45,-4,-11],[1.5,11.45,-11,-17],
    [-11.45,11.45,-17,-22],[-11.45,1.5,-22,-29.45]],light:0x78dbff,metal:0x6391ae,paint:0xbadcf7,trim:0xb4eaff},
  clock:{bands:[[-5.26,5.26,0,-5],[-9.55,9.55,-5,-13],[-5.26,5.26,-13,-17.5]],
    light:0xffcd71,metal:0x795747,paint:0xad988b,trim:0xd09a4a}
};

function decals(c,type){
  let seed=222;
  const rnd=()=>((seed=Math.imul(seed,48271)>>>0)/4294967296);
  const text=(s,x,y,n,col='#ecf7ff')=>{
    c.fillStyle=col;c.font='bold '+n+'px "Arial","Noto Sans CJK SC",sans-serif';c.fillText(s,x,y);
  };
  function circle(x,y,r,col,w=3){
    c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.arc(x,y,r,0,tau);c.stroke();
  }
  c.fillStyle='#040e1a';c.fillRect(0,0,2048,512);
  if(eastTypes.has(type))return eastDecal(type,{c,text,circle});
  if(type==='control'){
    const glow=c.createRadialGradient(728,1192,728,728,1192,1250);
    for(const [p,col] of [[0,'#102f50'],[.38,'#285885'],[.54,'#4690c4'],[.58,'#abebff'],[.59,'#1979aa'],[.66,'#062036'],[1,'#040711']])glow.addColorStop(p,col);
    c.fillStyle=glow;c.fillRect(0,0,1536,512);
    for(let i=0;i<1200;i++){
      const x=rnd()*1536,y=rnd()*512;
      if(Math.hypot(x-728,y-1192)<1035)continue;
      c.fillStyle='rgba(205,232,255,'+rnd()+')';c.fillRect(x,y,rnd()*3+1,2);
    }
    circle(728,1192,1082,'#6acaee90');
    for(let i=0;i<25;i++){
      c.fillStyle='#b5e4fa77';c.fillRect(i*64,41,2,16);
    }
    text('LSC   /   ORBITAL  TRACK',65,102,30,'#99dcf9');
    text('RX  •  LINK',1248,102,34,'#9ad9eb');
  }else{
    const alert=type==='ice';
    const ink=alert?'#ff6f52':type==='clock'?'#ffce76':'#68ecff';
    c.fillStyle=alert?'#270e14':type==='clock'?'#201719':'#05192a';c.fillRect(0,0,1536,512);
    c.fillStyle=ink;c.fillRect(28,35,21,442);c.fillRect(93,151,1364,4);
    text(alert?'CRYOGENIC  PLANT':type==='relay'?'SIGNAL  RELAY':'ATOMIC  CLOCK',91,113,52,ink);
    text(alert?'制氧机故障':type==='relay'?'中继塔核心':'原子钟实验室',86,329,128);
    text(alert?'O₂   GENERATOR   /   FAULT':type==='relay'?'RF    /    ANTENNA    ARRAY':'Cs   133    /    9 192 631 770 Hz',94,447,48,ink);
    for(let i=0;i<3;i++)circle(1287,307,70+i*37,ink,4);
    text(alert?'!':type==='relay'?'RF':'Cs',alert?1265:1232,339,84,ink);
  }
  c.save();c.translate(1536,0);
  if(type==='ice'){
    const gradient=c.createLinearGradient(0,0,0,512);
    gradient.addColorStop(0,'#d8f6ff');gradient.addColorStop(.63,'#44769e');gradient.addColorStop(1,'#83bbde');
    c.fillStyle=gradient;c.fillRect(0,0,512,512);
    for(let j=0;j<3700;j++){
      let x=rnd()*512,y=rnd()**2*512;
      c.strokeStyle='rgba(214,245,255,'+(rnd()*.38)+')';c.beginPath();c.moveTo(x,y);
      for(let k=0;k<5;k++){x+=rnd()*18-9;y+=rnd()*19;c.lineTo(x,y)}
      c.stroke();
    }
  }else if(type==='control'){
    // Ground station coverage in polar projection for the narrow side displays.
    c.fillStyle='#081928';c.fillRect(0,0,512,512);
    text('UPLINK    /    AZ  •  EL',24,43,23,'#cff5ff');
    c.fillStyle='#6191a3';c.fillRect(23,62,466,2);
    c.save();c.translate(256,267);
    for(const r of [31,75,119,163])circle(0,0,r,'#50778e',2);
    for(let i=0;i<72;i++){
      c.rotate(tau/72);
      c.fillStyle=i%9?'#588697':'#9bd5de';
      c.fillRect(-1,169,2,i%9?7:15);
      if(i%6===0)c.fillRect(-1,0,2,163);
    }
    c.beginPath();c.ellipse(12,7,145,55,-.372,0,tau);
    c.strokeStyle='#a8efff';c.lineWidth=3;c.stroke();
    circle(147,-46,11,'#ffbf61',6);
    c.fillStyle='#ffbf61';c.fillRect(144,-49,6,6);
    c.restore();
    text('N',248,101,20);text('E',450,273,20);text('W',38,273,20);
    text('CARRIER   /   TRACK',26,486,22,'#78c4e1');
    c.fillStyle='#ffbf61';for(let i=0;i<9;i++)c.fillRect(343+i*16,471,11,13);
  }else{
    const gold=type==='clock', color=gold?'#ffd386':'#99deed';
    for(let i=0;i<60;i++){
      c.save();c.translate(256,256);c.rotate(i*tau/60);c.fillStyle=color;
      c.fillRect(-3,-231,6,i%5?15:37);c.restore();
    }
    for(const r of [163,178,236])circle(256,256,r,color,3);
    c.translate(256,256);
    for(let i=0;i<3;i++){
      c.beginPath();c.ellipse(0,0,142,48,PI*i/3+.26,0,tau);c.strokeStyle=color;c.lineWidth=5;c.stroke();
    }
    c.beginPath();c.arc(0,0,15,0,tau);c.fillStyle=color;c.fill();
  }
  c.restore();
}

export function makeLayout(type){
  if(type==='power')return makeInterior(type);
  const root=new T.Group();
  root.name='Pressure deck / '+type;
  const {bands,light,metal,paint,trim}=shells[type];
  const {devices}=plans[type];
  const {box,lamp,panel,local,tube,bar,hose,shade,curved,finish}=kit(root,atlas(type,c=>decals(c,type)));
  const roll=(x,z,yaw,fn)=>local(x,0,z,rotation(0,yaw),fn);
  const drum=(x,y,z,r,h,col,emit=false)=>curved('cylinder',()=>new T.CylinderGeometry(1,1,1,48),x,y,z,r,h,r,col,undefined,emit);
  const ring=(x,y,z,r,d,col,emit=true,q=floor)=>curved('torus'+d/r,()=>new T.TorusGeometry(1,d/r,5,64),x,y,z,r,r,r,col,q,emit);
  const ice=type==='ice',clock=type==='clock',bridge=type==='control';
  const ambient=clock?0xffac49:ice?0x61aaff:0x7dcaff;
  const ceiling=5.22;
  let state=8934;
  const rnd=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
  function run(x,z,x2,z2,color,width=.055,y=.049){
    lamp((x+x2)/2,y,(z+z2)/2,Math.hypot(x2-x,z2-z),.008,width,color,rotation(0,-Math.atan2(z2-z,x2-x)));
  }
  for(const [key,[x,z,yaw]] of Object.entries(devices))if(key!=='lights')roll(x,z,yaw,()=>{
    const w=key==='terminal'?6.2:5.42;
    shade(0,.19,w,1.69);
    shade(0,.075,w*1.37,2.46,'halo');
  });
  function wall(x0,z0,x1,z1,style=''){
    const len=Math.hypot(x1-x0,z1-z0);
    if(len<.01)return;
    const x=(x0+x1)/2,z=(z0+z1)/2,yaw=-Math.atan2(z1-z0,x1-x0);
    const [px,pz,facing]=devices.lights;
    const along=(px-x)*Math.cos(yaw)-(pz-z)*Math.sin(yaw);
    const depth=(px-x)*Math.sin(yaw)+(pz-z)*Math.cos(yaw);
    const mounted=Math.cos(facing-yaw)>.999&&Math.abs(along)<len*.5&&Math.abs(depth-.36)<.01;
    roll(x,z,yaw,()=>{
      shade(0,.798,len,1.596);
      box(0,2.64,-.064,len+.054,5.33,.13,black);
      const parts=Math.max(1,Math.round(len/2.55)),w=len/parts;
      box(0,4.84,.205,len,.835,.59,gun,rotation(-PI/4));
      box(0,4.53,.483,len,.17,.125,metal);
      lamp(0,4.485,.558,len,.042,.024,light);
      if(mounted){
        // Reserve the centre of the liner for the side-mounted controls.
        // The air return, terminal and flanking service doors are separate.
        box(0,2.134,.028,len-.016,4.211,.056,metal);
        box(along,1.758,.045,1.378,2.261,.026,gun);
        for(const sign of pairs){
          if(len<1.7)continue;
          const a=along+sign*.712;
          box(a,1.771,.08,.044,2.269,.052,steel);
          for(const v of [1.026,2.50])lamp(a,v,.11,.026,.351,.013,light);
          const end=(len/2-.108)*sign,span=Math.abs(end-a);
          if(span>.41){
            const n=Math.ceil(span/1.63);
            for(let i=0;i<n;i++){
              const u=a+(end-a)*(i+.5)/n;
              box(u,1.894,.095,span/n-.03,2.375,.06,black);
              panel('hatch',u,1.894,.129,span/n-.058,2.338,undefined,paint);
            }
          }
        }
        for(let i=0;i<parts;i++){
          const u=-len/2+(i+.5)*w;
          box(u,.333,.166,w-.054,.538,.236,gun);
          panel('vent',u,.344,.289,w-.169,.371);
          lamp(u,.579,.287,w-.182,.029,.012,light);
          panel('panel',u,3.708,.064,w-.091,1.026,undefined,paint);
          for(const sign of pairs){
            const v=3.061+sign*.044;
            tube([u-w/2,v,.135],[u+w/2,v,.135],.033,sign>0?trim:gun);
            box(u+sign*w*.31,3.064,.138,.084,.242,.169,steel);
          }
        }
        return;
      }
      for(let j=0;j<parts;j++){
        const u=-len/2+(j+.5)*w;
        const gx=x+u*Math.cos(yaw),gz=z-u*Math.sin(yaw);
        const busy=['journal','terminal','tank'].some(k=>{
          const [a,b,t]=devices[k];
          return Math.cos(yaw-t)>.99 && Math.hypot(a-gx,b-gz)<3.96+w/2;
        });
        if(busy)continue;
        local(u,0,0,rotation(),()=>{
          box(0,2.14,.059,w-.052,4.192,.106,metal);
          box(0,.38,.165,w-.065,.699,.226,gun);
          panel('vent',0,.396,.287,w-.22,.444);
          box(0,.78,.187,w-.081,.114,.191,black);
          lamp(0,.812,.286,w-.23,.038,.021,ice?fire:light);
          panel('halo',0,.818,.312,w,.88,undefined,ice?fire:light);
          panel('panel',0,3.839,.124,w-.24,.71,undefined,paint);
          if(w>1.42){
            for(const k of [0,1]){
              const v=w/2-.235,y=3.629+k*.121;
              hose([[-v,y,.136],[-v+.134,y-.098,.257],[0,y-.125-k*.064,.271],[v-.132,y-.106,.255],[v,y,.15]],.038,k===1?trim:seal);
            }
            for(const s of pairs){
              const a=s*(w/2-.307);
              box(a,3.62,.237,.105,.416,.192,gun);
              box(a,3.628,.336,.058,.32,.023,steel);
              for(const y of [3.52,3.731])tube([a,y,.331],[a,y,.363],.019,alloy);
            }
          }
          if(style==='panorama'||bridge&&j%3===0){
            box(0,2.14,.129,w-.096,2.446,.156,black);
            panel('applique',0,2.14,.215,w-.217,2.209,undefined,0xcce7ff,true);
            for(const y of [.95,3.33])box(0,y,.239,w-.12,.1,.1,steel);
          }else if((j+(x0===x1?1:0))%3===1){
            box(0,2.178,.119,w-.256,2.48,.139,black);
            for(let i=0;i<6;i++){
              const a=(i-2.5)*(w-.47)/6;
              tube([a,.979,.228],[a,3.373,.228],Math.min(.097,w*.062),[alloy,gun,trim][i%3]);
              for(const y of [1.24,3.011])tube([a,y,.228],[a,y+.095,.228],.11,seal);
            }
            box(0,2.039,.34,w*.668,.766,.101,gun);
            panel('rack',0,2.05,.402,w*.617,.65,undefined,0xb2d0dd,true);
          }else if(j%4===2&&w>1.74){
            panel('hatch',0,2.16,.127,w-.254,2.5,undefined,paint);
            for(const s of pairs){
              const a=s*w*.285;
              tube([a,1.722,.288],[a,2.45,.288],.034,alloy);
              for(const y of [1.722,2.45])tube([a,y,.125],[a,y,.291],.048,gun);
            }
          }else{
            panel(ice?'applique':clock?'panel':'quilt',0,2.16,.127,w-.254,2.5,undefined,paint);
            box(0,2.223,.159,w*.63,.439,.081,gun);
            panel('label',0,2.224,.208,w*.58,.334,undefined,0xe5eff9,true);
          }
          for(const s of pairs){
            box(s*(w*.5-.07),2.308,.178,.123,4.54,.292,steel);
            lamp(s*(w*.5-.076),3.875,.33,.042,.594,.035,white);
            box(s*(w*.5-.208),1.698,.194,.067,1.105,.12,trim);
          }
          if(ice){
            for(let i=0;i<13;i++){
              const h=.11+rnd()**2*.68;
              curved('ice',()=>new T.ConeGeometry(1,1,5),(.5-rnd())*(w-.12),4.45-h*.5,.466,.035+rnd()*.045,h,.078,0xbdeeff,rotation(PI));
            }
          }
        });
      }
    });
  }
  const alloy=0x8899a7,seal=0x162434;
  for(let j=0;j<bands.length;j++){
    const [lo,hi,a,b]=bands[j],w=hi-lo,d=a-b,x=(lo+hi)/2,z=(a+b)/2;
    const nx=Math.round(w/1.55),nz=Math.round(d/1.55);
    box(x,-.037,z,w,.14,d,black);
    box(x,ceiling+.064,z,w,.128,d,gun);
    for(let k=0;k<nx;k++)for(let n=0;n<nz;n++){
      const u=lo+(k+.5)*w/nx,v=a-(n+.5)*d/nz;
      panel((k===0||k===nx-1)&&n%2?'filter':'floor',u,.04,v,w/nx-.01,d/nz-.012,floor,paint);
      panel((n+2*k)%7===0?'vent':'panel',u,ceiling-.015,v,w/nx-.029,d/nz-.034,top,paint);
    }
    wall(lo,a,lo,b);wall(hi,b,hi,a);
    if(j<bands.length-1){
      const [nl,nh]=bands[j+1];
      wall(lo,b,nl,b);
      if(ice&&j===0){
        // The south wall meets the service tunnel. Leave the entire aperture
        // (5.05..7.75, sill .04, head 3.30) free, including the door trim.
        wall(nh,b,8.03,b);wall(4.77,b,hi,b);
        roll(6.4,-4,PI,()=>{
          box(0,4.321,0,3.42,2.012,.279,gun);
          box(0,3.434,.063,3.294,.229,.51,steel);
          lamp(0,3.333,.307,2.74,.041,.076,0xbbffee);
          panel('halo',0,3.34,.359,4.14,1.146,undefined,0x7fffd7);
          board(0,3.921,.167,0,2.93,'escape',.589);
          for(const s of pairs){
            box(s*1.54,1.686,.031,.332,3.363,.422,black);
            box(s*1.535,1.684,.187,.301,3.316,.202,steel);
            lamp(s*1.437,1.682,.303,.061,3.21,.026,0x77ffd3);
            panel('halo',s*1.465,1.667,.322,.642,5.034,undefined,0x46dfa9);
            for(const y of [.409,1.711,3.024]){
              box(s*1.583,y,.289,.19,.386,.072,gun);
              panel('caution',s*1.584,y,.33,.136,.327);
            }
          }
        });
      }else wall(nh,b,hi,b);
    }else wall(lo,b,hi,b);
    const count=Math.max(1,Math.ceil(w/5.2));
    for(let k=0;k<count;k++){
      const u=lo+(k+.5)*w/count;
      box(u,5.041,z,.762,.26,d-.08,black);
      lamp(u,4.897,z,.269,.051,d-.33,ice?0xadddff:clock?0xffebc7:white);
      panel('halo',u,4.852,z,1.75,d,top,ambient);
      for(const s of pairs)tube([u+s*.312,4.903,a-.11],[u+s*.312,4.903,b+.11],.063,s<0?trim:steel);
    }
  }
  const width=bands[0][1];
  for(const s of pairs){
    box((width+1.43)/2*s,2.57,-.094,width-1.43,5.23,.192,metal);
    box(s*2.403,2.047,-.165,.282,4.18,.303,gun);
    lamp(s*2.393,1.941,-.328,.06,3.436,.02,ice?fire:light);
    if(width>4)panel('vent',s*(width+2.65)*.5,2.16,-.208,width-2.88,2.455,rotation(0,PI));
  }
  box(0,4.19,-.153,4.113,1.78,.309,gun);
  panel('exit',0,4.06,-.326,2.65,.655,rotation(0,PI),white,true);
  function board(x,y,z,yaw,w,key='welcome',h=w/6){
    roll(x,z,yaw,()=>{
      box(0,y,0,w+.18,h+.19,.169,gun);
      box(0,y,.084,w+.079,h+.096,.049,black);
      panel(key,0,y,.119,w,h,undefined,0xffffff,true);
      for(const s of pairs)lamp(s*(w/2+.061),y,.111,.028,h-.012,.028,key==='escape'?0x7effcf:light);
    });
  }
  function gantry(x,z,yaw,span){
    roll(x,z,yaw,()=>{
      for(const s of pairs){
        box(s*span,2.27,0,.275,4.474,.422,gun);
        box(s*(span-.121),2.173,0,.127,4.275,.354,trim);
        for(const side of pairs)lamp(s*span,2.112,side*.216,.047,3.512,.027,light);
        for(const y of [.433,3.46]){
          box(s*span,y,0,.374,.336,.461,steel);
          box(s*span,y,0,.38,.082,.47,black);
        }
        bar([s*span,3.984,0],[s*(span-.677),4.708,0],.291,.489,metal);
      }
      box(0,4.684,0,2*span+.27,.357,.571,gun);
      lamp(0,4.481,0,2*span-1.12,.081,.239,white);
    });
  }
  function sign(x,z,yaw,span){
    gantry(x,z,yaw,span);
    board(x,4.089,z+.183,yaw,Math.min(4.66,span*1.49));
  }
  function pipeBank(x,z,span,dir){
    roll(x,z,dir,()=>{
      for(let i=0;i<4;i++){
        const d=(i-1.5)*.38;
        tube([d,4.551,-span*.5],[d,4.551,span*.5],.144,i===2?trim:steel);
        for(let k=-1;k<=1;k++){
          const v=span*k*.39;
          tube([d,4.551,v-.074],[d,4.551,v+.074],.181,gun);
        }
      }
      for(let k=-1;k<=1;k++){
        const v=span*k*.39;
        box(0,4.331,v,1.722,.096,.091,metal);
        for(const s of pairs)box(s*.804,4.724,v,.094,.825,.084,steel);
      }
    });
  }
  const halo=(x,z,w,h,color=light)=>panel('halo',x,.064,z,w,h,floor,color);
  if(eastTypes.has(type)){
    eastInterior(type,{box,lamp,panel,tube,bar,hose,shade,curved,roll,drum,ring,run,board,pipeBank,sign,halo,light,metal,paint,trim});
  }else if(type==='relay'){
    const m=-14;
    shade(0,m,12.6,12.6,'halo');
    sign(0,-4.44,0,2.818);
    // Tower foot, porcelain insulators, split waveguide, and four service faces.
    for(const [y,r,h,col] of [[.243,3.93,.4,black],[.511,3.652,.182,steel],[.694,3.45,.182,metal],
      [2.611,2.106,4.091,black],[4.316,3.281,.233,gun],[4.641,3.674,.327,steel],[4.955,3.94,.262,gun]]){
      drum(0,y,m,r,h,col);
    }
    for(let j=0;j<16;j++){
      roll(0,m,j*tau/16,()=>{
        tube([0,.803,2.324],[0,4.22,2.324],.207,metal);
        for(let k=0;k<7;k++)tube([0,1.08+k*.455,2.324],[0,1.129+k*.455,2.324],.266,pearl);
        bar([0,.728,3.317],[0,4.228,2.991],.201,.25,gun);
        lamp(0,2.48,2.71,.111,3.124,.113,j%4?light:white);
        box(0,.56,3.553,.292,.83,.39,metal);
        lamp(0,.596,3.764,.169,.103,.055,light);
        box(0,4.332,3.179,.303,.973,.334,gun);
        if(j%4===0){
          board(0,2.336,3.284,0,3.479,'panorama',1.167);
          for(const s of pairs)box(s*1.58,2.49,3.068,.158,3.51,.38,steel);
        }
      });
    }
    for(const y of [.433,1.006,3.746,4.231])ring(0,y,m,y<.6?3.75:3.403,.073,light);
    for(const r of [4.617,4.81,7.739])ring(0,.06,m,r,.022,r<4.8?white:light);
    for(let j=0;j<64;j++)roll(0,m,j*tau/64,()=>{
      lamp(0,.055,5.07,j%4?.046:.087,.014,j%4?.154:.41,j%4?steel:light);
      if(j%8===0){
        box(0,4.83,6.178,.337,.363,5.205,metal);
        lamp(0,4.634,6.178,.086,.043,4.983,light);
      }
    });
    for(const s of pairs){
      pipeBank(5.66*s,m,17.99,0);
      run(s*1.67,-.551,s*1.67,-4.704,light);
      halo(3.981*s,m,5.657,9.233);
    }
  }else if(bridge){
    // A fan of roof girders converges above the flight deck. Orbital ribbons
    // surround the crew, paired with a second tier of raised display racks.
    sign(0,-3.927,0,4.237);
    for(const s of pairs){
      for(const d of [3.5,7.67,11.8,15.7]){
        bar([s*1.32,4.511,-4.26],[s*d,4.511,-19.89],.307,.224,steel);
        bar([s*1.32,4.379,-4.26],[s*d,4.379,-19.89],.106,.041,d<8?white:light,false,true);
      }
      board(s*12.56,2.951,-8.614,PI,5.51,'panorama',1.807);
      board(s*6.553,2.587,-4.571,PI,3.951,'rack',1.313);
      for(const x of [4.627,6.495,8.335]){
        box(s*x,4.588,-8.513,1.788,.436,.775,gun);
        lamp(s*x,4.349,-8.513,1.43,.071,.384,white);
      }
      for(const [a,b,c,d] of [[1.613,-.798,1.613,-4.73],[1.613,-4.73,6.604,-9.79],
        [6.604,-9.79,11.874,-9.79],[1.918,-8.625,1.918,-17.726],[2.785,-12.021,10.925,-12.021]]){
        run(s*a,b,s*c,d,light,.063);run(s*(a+.206),b,s*(c+.206),d,0x818e98,.038);
      }
      halo(s*6.27,-10.23,8,5.044,0x5bb9ee);
    }
    // Long displays inset into inactive rear niches, clear of the console backs.
    for(const [x,w] of [[-13.824,3.472],[-5.011,3.127],[9.274,11.014]]){
      board(x,2.854,-19.695,0,w,w>5?'panorama':'applique',2.33);
      box(x,.884,-19.776,w+.055,1.688,1.081,gun);
      const count=Math.ceil(w/2.3);
      for(let k=0;k<count;k++){
        const u=x-w/2+(k+.5)*w/count;
        board(u,1.18,-19.107,0,w/count-.313,'rack',.754);
        panel('vent',u,.448,-19.221,w/count-.26,.392);
      }
    }
    for(let i=0;i<4;i++)board(-15.861,2.29,-9.7-i*2.694,L,2.43,i%2?'rack':'applique',1.461);
  }else if(ice){
    // Low-pressure cryogenic line: overhead manifold, frost and fault beacons.
    // The primary lock is intact. The emergency oxygen bank supplies the room.
    halo(0,-1.06,4.88,2.09,light);
    for(let i=0;i<4;i++){
      const v=-4.479-i*.842;
      for(const s of pairs)run(6.4,v+.183,6.4+.35*s,v-.102,0x98ffde,.078,.045);
    }
    for(const s of pairs)run(6.4+1.147*s,-4.069,6.4+1.147*s,-7.481,0x76ffcd,.043,.045);
    halo(6.4,-4.801,4.14,3.342,0x65eeca);
    board(-.796,2.328,-10.367,0,3.896,'panorama',1.311);
    board(6.337,2.404,-21.365,0,4.086,'panorama',1.346);
    pipeBank(6.233,-7.855,9.34,L);
    pipeBank(4.661,-13.014,9.708,0);
    pipeBank(-.872,-19.476,15.419,L);
    gantry(6.26,-11.083,0,4.43);
    gantry(1.55,-19.55,L,2.287);
    gantry(-4.932,-22.122,0,6.201);
    for(const [x,z] of [[10.1,-13.09],[10.11,-15.669],[-10.04,-25.142],[2.731,-15.318],[2.73,-12.536]]){
      shade(x,z,3.87,3.87,'halo');
      drum(x,2.117,z,.881,4.14,0xa6cbe1);
      for(const y of [.297,.76,2.789,3.89])drum(x,y,z,.943,.188,gun);
      for(const y of [1.01,3.009])drum(x,y,z,.917,.082,y<2?light:fire,true);
      drum(x,4.56,z,.268,.966,alloy);
      for(let j=0;j<9;j++)roll(x,z,tau*j/9,()=>{
        panel('applique',0,1.904,.872,.544,1.658);
        if(j%3===0){
          panel('caution',0,3.435,.891,.527,.251);
          // Insulated return tube and a manual cutoff wheel on a flanged stem.
          tube([0,.271,.941],[0,2.755,.941],.053,steel);
          for(const y of [.771,1.317,1.65,2.77])tube([0,y,.941],[0,y+.073,.941],.081,seal);
          tube([0,1.523,.856],[0,1.523,1.094],.069,gun);
          curved('valve',()=>new T.TorusGeometry(.147,.024,5,16),0,1.523,1.105,1,1,1,0xd76138);
          for(const s of pairs)bar([-.101,1.523+s*.101,1.105],[.101,1.523-s*.101,1.105],.029,.031,0xbb6832);
        }else{
          for(const y of [.75,2.785,3.891])tube([0,y,.926],[0,y,.974],.034,alloy);
        }
      });
      halo(x,z,4.983,4.983,0x56bbff);
    }
    const route=[[6.4,-7.641],[6.4,-19.492],[-4.667,-19.492],[-4.667,-26.747]];
    for(let j=1;j<route.length;j++){
      const [x,z]=route[j-1],[a,b]=route[j],dist=Math.hypot(a-x,b-z);
      for(let k=0;k<dist/.718;k++){
        const r=k*.718/dist,t=Math.min(1,r+.448/dist);
        run(x+(a-x)*r,z+(b-z)*r,x+(a-x)*t,z+(b-z)*t,k%5===0?fire:light,.123);
      }
    }
    for(const [x,z] of [[-2.62,-9.7],[1.978,-17.25],[10.66,-12.676],[-10.79,-23.95],[-.168,-27.425]]){
      for(let j=0;j<17;j++){
        const h=.07+rnd()*.516;
        curved('frost',()=>new T.ConeGeometry(1,1,5),x+.951*(rnd()-.5),h*.5,z+1.52*(rnd()-.5),.153,h,.136,0xc0edff,rotation(.622*rnd(),0,rnd()-.5));
      }
      halo(x,z,3.592,3.592);
    }
  }else{
    // The clock chamber wraps a flush instrument rose. The cesium reference
    // assembly hangs above head level; the entire centre stays walkable.
    sign(0,-4.921,0,4.986);
    const z=-9;
    for(const r of [1.719,2.983,3.251,3.886,4.02]){
      ring(0,.061,z,r,.022,r===2.983?white:light);
      ring(0,4.669,z,r,.066,trim,false);
    }
    for(let i=0;i<60;i++)roll(0,z,tau*i/60,()=>{
      const big=i%5===0;
      lamp(0,.061,3.568,big?.088:.045,.012,big?.539:.225,big?white:light);
      if(!big)return;
      box(0,4.761,2.464,.166,.255,3.632,metal);
      lamp(0,4.616,2.464,.075,.04,3.5,light);
      box(0,4.435,3.97,.244,.89,.164,trim);
      lamp(0,3.951,3.97,.23,.088,.175,white);
    });
    drum(0,4.722,z,1.082,.495,metal);
    drum(0,4.44,z,.937,.123,light,true);
    drum(0,4.159,z,.08,.572,trim);
    curved('sphere',()=>new T.SphereGeometry(1,24,12),0,3.824,z,.313,.313,.313,0xffde93,undefined,true);
    for(let i=0;i<3;i++){
      const q=rotation(.607,i*PI/3);
      ring(0,3.824,z,1.154,.041,trim,false,q);
      ring(0,3.824,z,1.102,.015,light,true,q);
    }
    halo(0,z,5.23,5.23);
    for(const s of pairs){
      board(s*3.347,2.731,-16.975,0,2.759,'applique',2.759);
      for(const zz of [-5.465,-12.521]){
        const yaw=zz<-9?0:PI;
        board(s*6.992,2.346,zz,yaw,3.167,'panorama',1.108);
        for(let j=0;j<5;j++)roll(s*(5.8+.569*j),zz,yaw,()=>{
          tube([0,.212,0],[0,1.728,0],.131,trim);
          lamp(0,1.354,.152,.04,.536,.028,light);
        });
      }
      for(let j=0;j<3;j++){
        const zz=-.738-j*1.753;
        bar([s*4.92,3.56,zz],[s*3.29,4.67,zz],.243,.231,trim);
        bar([s*3.29,4.67,zz],[0,4.97,zz],.246,.247,trim);
      }
      run(s*1.103,-.812,s*1.103,-4.97,light);
    }
  }
  finish();
  return root;
}
