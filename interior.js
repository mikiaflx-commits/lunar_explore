import * as T from 'three';
import {surfaceFinish} from './lighting.js';
import {panelAt} from './corridor.js';

const PI=Math.PI, both=[-1,1];
const black=0x0c111a, seal=0x171e28, rail=0x343e4f, alloy=0x748292, pale=0xb8bdc0, white=0xe1e3db;
const cyan=0xa2efff, amber=0xff874f, cold=0xe5f6ff;
const info={
  power:['DC','能源站','POWER BUS',0xff8d45],
  relay:['RF','中继站','SIGNAL RELAY',0x52cce6],
  control:['TX','通信中心','MISSION CONTROL',0xebac45],
  ice:['ICE','冰井站','ICE WELL',0x82cbff],
  clock:['Cs','授时站','TIME LAB',0xffbd57],
  seismic:['P/S','地震观测站','SEISMIC ARRAY',0xffbf5d],
  pump:['O₂','循环泵站','PUMP HOUSE',0x69f7ce],
  refuge:['I/O','深层控制站','DEEP CONTROL',0xff9d7e]
};
const cube=new T.BoxGeometry(), quad=new T.PlaneGeometry(), rod=new T.CylinderGeometry(1,1,1,9);
const vec=(...v)=>new T.Vector3(...v);
const rot=(a=0,b=0,c=0)=>new T.Quaternion().setFromEuler(new T.Euler(a,b,c));
const still=rot(), up=vec(0,1,0);
const rects={
  floor:[0,0,512,512], quilt:[512,0,512,512], vent:[1024,0,512,256], label:[1024,256,512,128],
  caution:[1024,384,512,128], panel:[1536,0,512,512], welcome:[0,512,1536,256],
  shieldSkin:[1536,143,512,369],
  exit:[0,768,1024,256], halo:[1536,512,512,512], rack:[1024,768,512,256],
  panorama:[0,1024,1536,512], applique:[1536,1024,512,512],
  escape:[0,1740,1024,208],wash:[0,1948,512,100],sideDoor:[512,1948,512,100],
  hatch:[1024,1536,512,512],filter:[1536,1536,512,512]
};
export function atlas(type,extra) {
  if(typeof document==='undefined')return null;
  const sheet=document.createElement('canvas');
  sheet.width=sheet.height=2048;
  const c=sheet.getContext('2d');
  const [system,cn,en]=info[type];
  const set=(r,fn)=>{
    const [x,y,w,h]=rects[r];
    c.save();c.translate(x,y);c.beginPath();c.rect(0,0,w,h);c.clip();fn(w,h);c.restore();
  };
  const box=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)};
  const write=(m,x,y,n,col='#e8eff6')=>{
    c.fillStyle=col;c.font='bold '+n+'px "Arial","Noto Sans CJK SC",sans-serif';c.fillText(m,x,y);
  };
  const line=(x,y,u,v,w,col)=>{
    c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=col;c.lineWidth=w;c.stroke();
  };
  let seed=17;
  const rnd=()=>((seed=Math.imul(seed,16807)>>>0)/4294967296);
  const bolt=(x,y)=>{
    for(const [r,col] of [[8,'#1c252e'],[5,'#9ca8ae'],[3,'#485260']]){
      c.beginPath();c.arc(x,y,r,0,PI*2);c.fillStyle=col;c.fill();
    }
  };
  for(const key of ['floor','panel'])set(key,()=>{
    const deck=key==='floor';
    box(0,0,512,512,'#1a2330');
    for(const [inset,col] of [[4,'#7e8a91'],[8,'#404953'],[11,deck?'#727b87':'#bcc0c1']]){
      box(inset,inset,512-2*inset,512-2*inset,col);
    }
    const vignette=c.createRadialGradient(246,232,39,256,256,362);
    vignette.addColorStop(0,'#f0f9ff1c');vignette.addColorStop(1,'#0009177c');
    box(0,0,512,512,vignette);
    for(let i=0;i<26000;i++)box(rnd()*512,rnd()*512,rnd()*3+1,rnd()*2+1,rnd()<.5?'#0511221a':'#e4f5ff1a');
    for(let i=0;i<550;i++){
      const x=rnd()*512,y=rnd()*512;
      line(x,y,x+rnd()*36,y+rnd()*12,1,'#e7eaea2a');
    }
    for(let j=0;j<4;j++){
      c.translate(256,256);c.rotate(PI/2);c.translate(-256,-256);
      bolt(26,26);
      for(const x of [86,394]){
        box(x,15,32,14,'#2b323b');box(x+3,18,26,4,'#bec5cf');
      }
      line(19,63,63,19,4,'#292f36');
      line(22,66,66,22,2,'#dae0ef');
      if(j%2===0) {
        box(193,20,126,21,'#242b33');box(199,21,114,7,'#acb7bc');box(216,29,80,6,'#0c141e');
      }
    }
    if(deck){
      for(let j=0;j<16;j++)for(let i=0;i<15;i++){
        const x=66+i*26+(j%2)*13,y=75+j*24;
        line(x,y,x+7,y+5,2,'#222e3966');line(x,y+3,x+7,y+8,2,'#f2f7ff33');
      }
    }else{
      box(57,84,203,48,'#303b44');write('SERVICE   BAY',69,118,24);
      for(let i=0;i<37;i++)box(66+i*4,140,1+i%3,23,'#202733');
      box(380,79,60,14,'#b75c25');
      for(let i=0;i<7;i++)box(351,380+i*9,90,6,'#313a43');
    }
  });
  set('quilt',()=>{
    box(0,0,512,512,'#27374a');
    c.translate(256,256);c.rotate(PI/4);
    for(let j=-3;j<3;j++)for(let i=-3;i<3;i++){
      const x=i*126,y=j*126;
      const g=c.createRadialGradient(x+46,y+34,4,x+64,y+64,91);
      g.addColorStop(0,'#93a9c3');g.addColorStop(.68,'#637c9d');g.addColorStop(.9,'#394c66');g.addColorStop(1,'#1a293e');
      box(x+2,y+2,123,123,g);
      line(x+3,y+3,x+121,y+3,2,'#a0afc8');line(x+3,y+3,x+3,y+121,2,'#9baac2');
      for(let n=0;n<36;n++)box(x+4+n*3.3,y+8,1.8,1.3,'#e7ebf0');
      bolt(x,y);
    }
    for(let i=0;i<42000;i++)box((rnd()-.5)*725,(rnd()-.5)*725,1.5,1.5,rnd()<.5?'#07142328':'#e8f6ff2b');
  });
  set('vent',()=>{
    box(0,0,512,256,'#0b1017');
    for(let i=0;i<12;i++){
      box(6,i*21+4,500,10,'#455060');box(6,i*21+4,500,3,'#9aa6b0');
    }
    for(let i=1;i<4;i++)box(i*128-4,0,8,256,'#27313d');
  });
  set('label',()=>{
    box(0,0,512,128,'#191e26');box(16,17,15,93,'#ff974c');
    write('ISOLATE  BEFORE  USE',48,61,34);write('SUPPLY    /    '+system,48,102,24,'#c6d7e2');
  });
  set('caution',()=>{
    box(0,0,512,128,'#141820');
    for(let i=0;i<12;i++)line(i*60,0,i*60-61,128,24,'#e1a242');
  });
  set('sideDoor',()=>{
    box(0,0,512,100,'#111c27')
    write('侧门',25,70,56,'#ecf7ff')
    box(168,16,3,68,'#657689')
    write('SIDE HATCH',200,64,45,'#cadedf')
  });
  set('welcome',()=>{
    box(0,0,1536,256,'#111920');box(31,38,180,180,'#efac67');
    const ink='#101d2a';
    c.lineJoin='round';c.lineCap='round';
    if(type==='power'){
      c.fillStyle=ink;c.beginPath();
      for(const [x,y] of [[144,55],[69,137],[113,137],[89,199],[175,108],[132,108]])c.lineTo(x,y);
      c.fill();
    }else if(type==='ice'){
      for(let j=0;j<6;j++){
        c.save();c.translate(121,128);c.rotate(j*PI/3);
        line(0,0,0,69,9,ink);line(0,41,18,55,7,ink);line(0,41,-18,55,7,ink);c.restore();
      }
    }else if(type==='seismic'){
      const pts=[[42,127],[72,127],[88,104],[101,150],[123,57],[138,183],[154,105],[166,127],[199,127]];
      pts.slice(1).forEach(([x,y],i)=>line(...pts[i],x,y,10,ink));
    }else if(type==='pump'){
      c.beginPath();c.arc(121,128,65,0,2*PI);c.strokeStyle=ink;c.lineWidth=11;c.stroke();
      for(let j=0;j<3;j++){
        c.save();c.translate(121,128);c.rotate(j*PI*2/3);line(0,0,22,-47,14,ink);c.restore();
      }
    }else if(type==='refuge'){
      for(const y of [85,139])for(const s of both)line(121,y+32,121+s*55,y,17,ink);
    }else if(type==='clock'){
      c.beginPath();c.arc(121,128,63,0,2*PI);c.strokeStyle=ink;c.lineWidth=11;c.stroke();
      line(121,128,121,84,10,ink);line(121,128,153,149,10,ink);
    }else{
      for(const s of both)for(const r of [46,69]){
        c.beginPath();c.arc(121,116,r,s*PI/2+PI/2-.7,s*PI/2+PI/2+.7);
        c.strokeStyle=ink;c.lineWidth=9;c.stroke();
      }
      line(121,104,121,183,11,ink);line(96,183,146,183,10,ink);
      c.beginPath();c.arc(121,109,17,0,2*PI);c.fillStyle=ink;c.fill();
    }
    write(cn,262,138,97,'#f4f4ef');
    write(en,268,211,48,'#9ad7ed');
    for(let i=0;i<2;i++){
      const x=1261+i*116;
      line(x,151,x+46,104,13,'#efac67');line(x+46,104,x+91,151,13,'#efac67');
    }
  });
  set('exit',()=>{
    box(0,0,1024,256,'#0b1521');
    write('气闸出口',53,164,117,'#bef5ff');write('AIRLOCK',603,153,78);
  });
  set('escape',(w,h)=>{
    box(0,0,w,h,'#06352f');box(17,15,184,178,'#c9f9ec');
    line(108,167,108,44,17,'#124e47');
    for(const s of both)line(108,48,108+s*49,98,16,'#124e47');
    write('检修通道',242,132,86);write('SERVICE',661,131,68,'#c3ffea');
  });
  set('wash',(w,h)=>{
    const g=c.createLinearGradient(0,0,0,h);
    for(const [a,b] of [[0,'#fffffffa'],[.25,'#ffffff94'],[.48,'#ffffff43'],[.8,'#ffffff0e'],[1,'#ffffff00']])g.addColorStop(a,b);
    box(0,0,w,h,g);
  });
  // Exchangeable service doors and slotted steel floor returns.
  set('hatch',(w,h)=>{
    box(0,0,w,h,'#191f24');box(10,10,492,492,'#99a0a3');
    box(14,14,484,484,'#555e66');box(28,28,456,456,'#21292e');
    box(39,39,434,434,'#a4acb2');
    const rim=c.createLinearGradient(0,38,0,474);
    rim.addColorStop(0,'#16252dcc');rim.addColorStop(.08,'#3f524707');rim.addColorStop(.7,'#0a172126');rim.addColorStop(1,'#111c27a0');
    box(39,39,434,434,rim);
    for(const y of [65,433])for(const x of [58,383]){
      box(x,y,70,19,'#293440');box(x+4,y+3,60,5,'#8b999e');bolt(x+35,y+10);
    }
    for(const x of [68,409])for(const y of [151,313]){
      box(x,y,35,69,'#1a242b');box(x+5,y+4,25,56,'#5c6972');box(x+8,y+5,19,17,'#bdc5cb');bolt(x+17,y+40);
    }
    box(154,85,204,61,'#27323e');write('CLOSE  •  SEAL',168,124,24);
    for(let j=0;j<10;j++){
      const y=215+16*j;
      line(139,y,373,y,11,'#27313b');line(139,y+5,373,y+5,2,'#bfccd3');
    }
    for(let j=0;j<480;j++){
      const x=rnd()*433+32,y=rnd()*437+34;
      line(x,y,x+rnd()*27,y+rnd()*3,1,'#d6e1e847');
    }
  });
  set('filter',(w,h)=>{
    box(0,0,w,h,'#1a2024');box(5,5,502,502,'#87939e');box(8,8,496,496,'#485562');
    for(let i=0;i<15;i++)for(let j=0;j<9;j++){
      const x=32+j*49+(i%2)*14,y=38+i*31;
      line(x,y,x+32,y,19,'#adb9c1');line(x,y-3,x+32,y-3,19,'#1c232a');line(x,y-5,x+32,y-5,11,'#0e141a');
    }
    for(const x of [19,493])for(const y of [19,256,493])bolt(x,y);
  });
  set('halo',()=>{
    const g=c.createRadialGradient(256,256,0,256,256,255);
    g.addColorStop(0,'#ffffff94');g.addColorStop(.24,'#ffffff38');g.addColorStop(1,'#ffffff00');
    box(0,0,512,512,g);
  });
  set('rack',()=>{
    box(0,0,512,256,'#07121a');
    for(let i=0;i<7;i++){
      const y=14+i*34;
      write('SYS '+(i+21),16,y+20,19,'#b2c0cb');
      for(let j=0;j<15;j++)box(122+j*21,y,16,18,j<(i*7)%13+1?'#80dff2':'#234054');
      box(455,y,39,17,i%3?'#7fe5f6':'#f89350');
    }
  });
  if(extra){c.save();c.translate(0,1024);extra(c);c.restore();}
  const tex=new T.CanvasTexture(sheet);
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  return tex;
}

// Combine static primitives directly into a few indexed draws per habitat.
export function kit(group,texture){
  group.userData.atlas=texture;
  const steel=new T.MeshStandardMaterial({vertexColors:true,roughness:.65,metalness:.26});
  const print=new T.MeshStandardMaterial({vertexColors:true,map:texture,roughness:.77,metalness:.16});
  const glow=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false});
  const lit=new T.MeshBasicMaterial({vertexColors:true,map:texture,toneMapped:false});
  const halo=new T.MeshBasicMaterial({vertexColors:true,map:texture,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false});
  const shadow=new T.MeshBasicMaterial({vertexColors:true,map:texture,transparent:true,depthWrite:false});
  const illumination={value:1};
  for(const mat of [steel,print])surfaceFinish(mat,illumination);
  let base=new T.Matrix4();
  const batches=new Map(),v=vec(),color=new T.Color(),nm=new T.Matrix3();
  function local(x,y,z,q,fn){
    const prev=base;
    base=base.clone().multiply(new T.Matrix4().compose(vec(x,y,z),q,vec(1,1,1)));
    fn();base=prev;
  }
  function part(geo,x,y,z,w,h,d,col,mat,q=still,key) {
    const world=new T.Matrix4().compose(vec(x,y,z),q,vec(w,h,d)).premultiply(base);
    if(!batches.has(mat))batches.set(mat,{p:[],n:[],u:[],c:[],i:[]});
    const b=batches.get(mat), off=b.p.length/3;
    const {position:p,normal:n,uv}=geo.attributes;
    color.setHex(col);nm.getNormalMatrix(world);
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).applyMatrix4(world);b.p.push(v.x,v.y,v.z);
      v.fromBufferAttribute(n,i).applyMatrix3(nm).normalize();b.n.push(v.x,v.y,v.z);
      b.c.push(color.r,color.g,color.b);
      if(key){
        const [l,t,width,height]=rects[key];
        b.u.push((l+2+(width-4)*uv.getX(i))/2048,1-(t+2+(height-4)*(1-uv.getY(i)))/(texture?.image?.height||1024));
      }
    }
    for(const i of geo.index.array)b.i.push(off+i);
  }
  const box=(x,y,z,w,h,d,c,q)=>part(cube,x,y,z,w,h,d,c,steel,q);
  const lamp=(x,y,z,w,h,d,c,q)=>part(cube,x,y,z,w,h,d,c,glow,q);
  const panel=(key,x,y,z,w,h,q=still,tint=0xffffff,bright=false)=>part(quad,x,y,z,w,h,1,tint,
    key==='halo'?halo:bright?lit:print,q,key);
  function bar(a,b,w,d,col,pipe=false,light=false) {
    const p=vec(...a),delta=vec(...b).sub(p),len=delta.length();
    p.addScaledVector(delta,.5);
    part(pipe?rod:cube,p.x,p.y,p.z,w,len,d,col,light?glow:steel,new T.Quaternion().setFromUnitVectors(up,delta.normalize()));
  }
  const tube=(a,b,r,c)=>bar(a,b,r,r,c,true);
  const shade=(x,z,w,d,kind='wash')=>part(quad,x,.043,z,w,d,1,0x01040a,shadow,rot(-PI/2),kind);
  function hose(points,r,c){
    const path=new T.CatmullRomCurve3(points.map(p=>vec(...p)));
    part(new T.TubeGeometry(path,14,r,6,false),0,0,0,1,1,1,c,steel);
  }
  function finish(){
    const strips=[];
    for(const [mat,b] of batches){
      const g=new T.BufferGeometry();
      for(const [key,array,size] of [['position',b.p,3],['normal',b.n,3],['color',b.c,3],['uv',b.u,2]]){
        if(array.length)g.setAttribute(key,new T.Float32BufferAttribute(array,size));
      }
      g.setIndex(b.i);
      if(mat===glow||mat===halo)strips.push([g.attributes.color,g.attributes.color.array.slice()]);
      const mesh=new T.Mesh(g,mat);
      mesh.receiveShadow=false;
      group.add(mesh);
    }
    let current;
    // Kill the monitor pixels, additive spill and painted reflections
    // separately so the light preset survives a change of save slot.
    group.userData.setPower=(powered=true)=>{
      if(illumination.value===+powered)return;
      illumination.value=+powered;
      lit.color.setHex(powered?0xffffff:0);
      glow.color.setHex(powered?0xffffff:0);
      halo.visible=powered;
    };
    // Repaint the emissive strips only when a lighting circuit switches.
    // Signs, instrument displays and safety pictograms retain their colours.
    group.userData.setLightColor=ink=>{
      if(current===ink)return;
      current=ink;
      const tint=ink?new T.Color(ink):null;
      for(const [attr,original] of strips){
        if(!tint)attr.array.set(original);
        else for(let i=0,j=0;i<attr.count;i++,j+=3){
          const brightness=Math.max(original[j],original[j+1],original[j+2]);
          attr.setXYZ(i,tint.r*brightness,tint.g*brightness,tint.b*brightness);
        }
        attr.needsUpdate=true;
      }
    };
  }
  const shapes=new Map();
  function curved(key,make,x,y,z,w,h,d,col,q=still,emitting=false){
    if(!shapes.has(key))shapes.set(key,make());
    part(shapes.get(key),x,y,z,w,h,d,col,emitting?glow:steel,q);
  }
  return {local,box,lamp,panel,bar,tube,hose,shade,curved,finish};
}

export function makeInterior(type='power') {
  const root=new T.Group();
  root.name='Pressurized habitat / '+type;
  const {box,lamp,panel,local,bar,tube,shade,hose,finish}=kit(root,atlas(type));
  const accent=info[type][3];
  const [panelX,panelZ]=panelAt('power');
  const deck=rot(-PI/2), overhead=rot(PI/2), back=rot(0,PI);
  for(const [x,z,a,w] of [[0,-20.5,0,6.2],[8.28,-16,-PI/2,5.5],[-8.3,-16,PI/2,5.5]]){
    local(x,0,z,rot(0,a),()=>{
      shade(0,.12,w,1.58);shade(0,.07,w*1.36,2.45,'halo');
    });
  }
  // A sealed continuous subfloor, removable panels and two guide rails.
  for(const [width,start,depth,nx,nz] of [[6.4,0,10,5,8],[19.6,-10,12.5,15,10]]){
    box(0,-.052,start-depth/2,width,.17,depth,black);
    for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
      const x=(i-(nx-1)/2)*width/nx,z=start-(j+.5)*depth/nz;
      const tint=Math.abs(x)<1.4?0xfffaf0:Math.abs(x)>5?0xa0b0bd:0xc4cfdb;
      panel(Math.abs(x)>width*.5-1.24&&j%2===0?'filter':'floor',x,.04,z,width/nx-.009,depth/nz-.01,deck,tint);
    }
  }
  for(const s of both){
    for(let i=0;i<16;i++){
      const z=-.625-i*1.25;
      box(1.6*s,.042,z,.19,.009,1.235,seal);
      lamp(1.56*s,.049,z,.038,.009,1.19,i<8?0xeaa071:0x82cada);
      box(1.67*s,.047,z,.028,.008,1.21,pale);
      if(i%2===0)lamp(1.66*s,.052,z,.055,.006,.3,cold);
    }
    for(const z of [-2.1,-5.85,-9.56,-13.35,-17.1]){
      lamp(s*.145,.052,z-.01,.385,.008,.068,0xadbecf,rot(0,-s*.691));
    }
    for(let i=0;i<5;i++){
      const x=s*(2.5+i*1.25);
      for(const z of [-14.6,-17.4])lamp(x,.045,z,1.16,.008,.035,0x648c9f);
    }
  }
  // Side frames use an octagonal profile with inset alloy and gasket layers.
  function rib(z,wide,high,span,thick) {
    for(const s of both){
      const points=[[wide-.359,.08],[wide,.63],[wide,high-1],[wide-.92,high-.09],[0,high-.09]];
      for(let i=1;i<points.length;i++){
        const [x,y]=points[i-1],[u,v]=points[i];
        for(const [d,t,col] of [[span+.05,thick,black],[span,thick+.055,alloy],[span-.075,thick+.085,pale]]){
          bar([s*x,y,z],[s*u,v,z],d,t,col);
        }
        for(const side of both){
          const f=z+side*(thick+.096)/2;
          bar([s*x,y,f],[s*u,v,f],.044,.012,rail);
        }
      }
      for(const y of [.8,high-1.32]){
        box(s*wide,y,z,span+.086,.24,thick+.115,rail);
        lamp(s*wide,y,z,span+.095,.05,thick+.122,cold);
      }
    }
  }

  function ceiling(x,y,z,length) {
    box(x,y,z,.55,.15,length,black);
    box(x,y-.077,z,.39,.073,length-.15,alloy);
    lamp(x,y-.129,z,.24,.045,length-.23,cold);
    panel('halo',x,y-.16,z,1.5,length*1.42,overhead,0x9dcfff);
    for(const s of both)box(x+s*.14,y-.132,z,.022,.035,length-.21,rail);
  }

  // Oriented service bays. Local +Z always points toward the walking area.
  function bay(width,height,mode,mounted){
    const w=width-.2, h=height-1.65;
    box(0,h/2+.58,0,w,h,.085,rail);
    for(const s of both){
      box(s*(w/2-.047),h/2+.58,.085,.083,h,.14,alloy);
      box(s*(w/2-.14),h/2+.58,.073,.038,h-.15,.12,black);
    }
    if(!mounted){
      box(0,.775,.1,w-.22,.42,.15,seal);
      panel('vent',0,.775,.18,w-.33,.34);
      box(0,1.053,.1,w-.21,.109,.17,black);
      lamp(0,1.069,.193,w-.34,.036,.025,amber);
      panel('halo',0,1.062,.212,w*1.1,.69,still,amber);
    }
    const hh=h-1.02,cy=1.13+hh/2;
    if(mounted){
      // The switch rail bolts directly to this flat bay. No redundant
      // telemetry screen, louvers or cable risers behind the moving parts.
      for(const s of both){
        box(s*.714,1.8,.077,.039,2.26,.068,alloy);
        for(const y of [1.003,2.503])lamp(s*.715,y,.114,.026,.371,.021,amber);
      }
      box(0,3.04,.08,1.46,.275,.062,seal);
      panel('vent',0,3.04,.116,1.31,.21);
    }else if(mode===0){
      panel('quilt',0,cy,.06,w-.34,hh);
      for(const s of both){
        box(s*.4,cy,.1,.049,hh,.061,rail);
        box(s*.4,cy-.12,.136,.082,.14,.019,pale);
      }
    }else if(mode===1){
      box(0,cy,.075,w-.34,hh,.084,seal);
      panel('panel',0,cy,.12,w-.39,hh-.05);
      panel('label',0,cy,.128,w*.56,w*.14);
      for(const s of both){
        tube([s*(w/2-.251),cy-.29,.192],[s*(w/2-.251),cy+.29,.192],.026,accent);
        for(const v of both)box(s*(w/2-.251),cy+v*.29,.163,.061,.081,.1,black);
      }
    }else{
      box(0,cy,.065,w-.38,hh,.082,black);
      for(let i=0;i<6;i++){
        const x=(i-2.5)*.21,col=[pale,rail,accent,rail,pale,black][i];
        tube([x,cy-hh/2,.16],[x,cy+hh/2,.16],.062,col);
        for(const s of both)tube([x,cy+s*hh*.36,.16],[x,cy+s*hh*.36+.089,.16],.077,seal);
      }
      box(0,cy-.1,.25,.96,.54,.099,alloy);
      panel('rack',0,cy-.1,.305,.89,.43,still,0xffffff,true);
      for(const s of both)lamp(s*.51,cy-.1,.273,.022,.34,.026,cyan);
    }
    box(0,h+.397,.08,w-.21,.26,.106,seal);
    if(mode===1)panel('label',0,h+.397,.14,.86,.219,still,0xffffff,true);
    else panel('vent',0,h+.397,.14,1.26,.214);
    for(const s of both)lamp(s*w*.37,h+.397,.138,.16,.039,.022,cold);
  }

  // The corridor and main equipment hall share a pressure liner, thermal
  // blanket, wiring tray and overhead light wells at different spacings.
  for(const [wide,high,start,bays] of [[3.2,4.6,0,4],[9.8,5.35,-10,5]]){
    const hall=wide>5,end=start-bays*2.5,mid=(start+end)/2;
    box(0,high+.07,mid,wide*2,.14,bays*2.5,seal);
    const nx=hall?13:3, tile=(wide-.88)*2/nx;
    for(const s of both){
      local(s*wide,0,mid,rot(0,-s*PI/2),()=>shade(0,.791,2.5*bays,1.582));
      box(s*(wide+.04),high/2,mid,.095,high,bays*2.5,seal);
      bar([s*(wide-.49),.057,mid],[s*wide,.63,mid],.14,bays*2.5,rail);
      bar([s*(wide-.98),high,mid],[s*wide,high-.98,mid],.114,bays*2.5,alloy);
      for(let i=0;i<3;i++){
        const x=s*(wide-.22-i*.11),h=high-.91+i*.113;
        tube([x,h,start],[x,h,end],.054,[rail,black,accent][i]);
      }
      for(const d of hall?[.6,4.3,8.5]:[.48]){
        tube([s*d,high-.115,start],[s*d,high-.115,end],.089,black);
        tube([s*(d+.135),high-.115,start],[s*(d+.135),high-.115,end],.044,alloy);
      }
    }
    for(let j=0;j<bays;j++){
      const z=start-(j+.5)*2.5;
      for(let i=0;i<nx;i++){
        const x=(i-(nx-1)*.5)*tile;
        for(const s of both)panel(i===nx>>1&&j%2?'vent':'panel',x,high-.008,z+s*.61,tile-.03,1.199,overhead,0xa5acb2);
      }
      for(const s of both){
        const reserved=hall&&j>0&&j<4;
        if(!reserved)local(s*(wide-.017),0,z,rot(0,-s*PI/2),()=>{
          const mounted=!hall&&s*panelX>0&&Math.abs(panelZ-z)<1.15;
          bay(2.46,high,(j+(s===1?0:1))%3,mounted);
          for(let k=0;k<3;k++){
            const h=high-.963-k*.064;
            hose([[-1.181,h,.15],[-.904,h-.097,.207],[.053,h-.18-.067*k,.267],[.964,h-.089,.211],[1.18,h,.15]],.031,[black,alloy,0xc67635][k]);
          }
          for(const a of both){
            box(a*1.038,high-1.087,.21,.086,.382,.181,rail);
            box(a*.84,1.636,.265,.098,.934,.076,seal);
            tube([a*.84,1.264,.35],[a*.84,2.009,.35],.034,pale);
            for(const h of [1.264,2.009])tube([a*.84,h,.23],[a*.84,h,.356],.046,alloy);
          }
        });
        if(!reserved){
          box(s*(wide-.39),.328,z,.119,.22,2.26,black,rot(0,0,-s*.708));
          lamp(s*(wide-.453),.347,z,.057,.066,2.07,cold);
          panel('halo',s*(wide-.47),.39,z,2.46,.69,rot(0,-s*PI/2),0x83acff);
        }
        for(const d of hall?[2.7,6.36]:[1.56])ceiling(d*s,high-.088,z,2.23);
        const x=s*(wide-.71), y=high-.482;
        local(x,y,z,rot(0,0,-s*PI/4),()=>{
          box(0,0,0,.52,.091,2.13,rail);
          panel('vent',0,-.05,.19,.43,1.24,overhead);
          lamp(0,-.047,-.79,.23,.025,.234,j%2?amber:cold);
        });
      }
    }
    for(let j=0;j<=bays;j++){
      const z=start-.21-(2.5*bays-.42)*j/bays;
      if(hall&&(j===2||j===3)){
        box(0,high-.164,z,18.2,.216,.236,rail);
        box(0,high-.282,z,18.17,.037,.144,alloy);
        continue;
      }
      rib(z,wide-.197,high-.116,.197,.217);
    }
  }

  // Rear face of the airlock, with clearance for the inner sliding leaves.
  box(0,3.915,-.077,6.4,1.69,.15,rail);
  box(0,3.987,-.192,3.69,.526,.172,black);
  panel('exit',0,3.974,-.285,2.215,.51,back,0xffffff,true);
  for(const s of both){
    box(s*2.336,1.56,-.077,1.786,3.12,.149,rail);
    box(s*2.53,1.55,-.286,.58,2.87,.177,alloy);
    panel('vent',s*2.54,1.65,-.385,.411,1.75,back);
    box(s*2.252,1.543,-.278,.153,3.023,.236,seal);
    lamp(s*2.252,1.536,-.409,.039,2.5,.034,amber);
  }

  // Heavy pressure bulkhead. The route remains open below the lintel.
  box(0,4.572,-10,19.7,1.69,.185,rail);
  for(const s of both){
    box(s*6.378,1.98,-10,6.876,3.96,.186,rail);
    box(s*2.93,1.887,-10,.375,3.815,.53,black);
    box(s*2.847,1.887,-10,.22,3.812,.62,alloy);
    for(const f of both){
      lamp(s*2.853,1.852,-10+.324*f,.044,3.392,.03,amber);
      panel('halo',s*2.85,1.9,-10+.343*f,.92,4.22,rot(0,f===1?0:PI),amber);
    }
    for(let j=0;j<3;j++){
      const x=s*(4.14+j*2.127);
      local(x,0,-10.13,back,()=>bay(2.14,5.17,(j+1)%3));
    }
    box(s*5.97,4.431,-10.203,5.78,.56,.23,seal);
    lamp(s*5.97,4.43,-10.339,5.43,.063,.044,amber);
    for(let j=0;j<3;j++)panel('vent',s*(4.12+1.87*j),4.872,-10.14,1.71,.39,back);
  }
  box(0,4.086,-10,5.88,.884,.498,black);
  panel('welcome',0,4.04,-9.744,4.63,.762,still,0xffffff,true);
  panel('exit',0,4.086,-10.257,3.17,.782,back,0xffffff,true);
  lamp(0,3.662,-10,5.421,.041,.545,amber);
  for(const f of both)panel('halo',0,3.641,-10+.304*f,6.2,.69,rot(0,f===1?0:PI),amber);

  // Rear equipment racks flank the operator's freestanding control station.
  box(0,2.727,-22.585,19.77,5.456,.17,seal);
  for(const s of both){
    for(const x of [3.35,6.253,8.77]){
      box(s*x,2.49,-22.21,.288,4.96,.44,rail);
      lamp(s*x,2.5,-21.966,.047,4.147,.063,cold);
      panel('halo',s*x,2.5,-21.912,1.1,4.87,still,0x9cceff);
    }
    for(let i=0;i<4;i++){
      const x=s*([4.13,5.43,6.98,8.14][i]);
      box(x,2.12,-22.051,1.156,4,.855,alloy);
      box(x,1.99,-21.58,1.054,3.54,.176,black);
      panel('panel',x,.845,-21.482,.94,1.03);
      panel('vent',x,3.321,-21.48,.936,.71);
      panel('label',x,3.907,-21.61,.96,.24,still,0xffffff,true);
      for(let k=0;k<7;k++){
        const y=1.51+k*.218;
        box(x,y,-21.447,.974,.188,.131,rail);
        box(x+.1,y,-21.365,.63,.089,.042,seal);
        lamp(x-.35,y,-21.371,.147,.043,.046,k%3?cyan:amber);
      }
      if(i%2)panel('rack',x,2.289,-21.334,.93,.475,still,0xffffff,true);
    }
    for(let j=0;j<3;j++){
      const h=4.53+j*.176;
      tube([s*3.26,h,-22.215],[s*8.87,h,-22.215],.076,j===1?accent:alloy);
      for(let k=0;k<3;k++){
        const x=s*(4.076+2.174*k);
        tube([x-.06,h,-22.215],[x+.06,h,-22.215],.098,black);
      }
    }
    // Stowage crates tied down at the corners of the rear service aisle.
    for(let j=0;j<2;j++){
      const x=s*(7.94-1.36*j),z=-20.992;
      box(x,.446,z,1.26,.792,1.035,rail);
      box(x,.896,z,1.31,.155,1.07,alloy);
      box(x,.48,z+.517,1.022,.58,.048,seal);
      panel('caution',x,.63,z+.548,.89,.111);
      panel('label',x,.36,z+.55,.706,.18);
      for(const f of both)box(x+f*.455,.53,z,.08,.976,1.091,black);
    }
  }
  finish();
  return root;
}
