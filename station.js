import * as THREE from 'three';
import {cladding,castBox} from './station-metal.js';
import {breachPath} from './sites.js';
import {doorTime,doorTravel,warningColor,wallLight} from './doorMotion.js';

// All geometry is in local metres. The walking surface is Y=.04, the lock
// extends from Z=0 to Z=4. The main antenna rotates on two independent shafts.
const IVORY = 0xd6d4ca, SNOW = 0xeae6da, STEEL = 0x7f878b, ALLOY = 0xaaafae;
const DARK = 0x394248, BLACK = 0x1b2228, SEAL = 0x11171a, ORANGE = 0xcc642a;
const GOLD = 0xf4b84f, BLUE = 0x82efff;
const Y = new THREE.Vector3(0,1,0);
const PI = Math.PI, sides = [-1,1];
const cube = new THREE.BoxGeometry(), square = new THREE.PlaneGeometry();
const tankCap = new THREE.SphereGeometry(1,16,4,0,2*PI,0,PI/2);
const rods = new Map();
const V = (x,y,z) => new THREE.Vector3(x,y,z);
const rotation = (x=0,y=0,z=0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x,y,z));
const identity = new THREE.Quaternion();
const transform = (pos,q,scale) => new THREE.Matrix4().compose(pos,q,scale);
const hull=cladding();
const lining = new THREE.MeshStandardMaterial({vertexColors:true, roughness:.78, metalness:.08});
const unlitLining=lining.clone();
// Simulate bounced light from the overhead strips without adding scene lights.
lining.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
    '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * vec3(.16, .20, .23);');
};
const lights = new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false});
const glass = new THREE.MeshPhongMaterial({vertexColors:true,side:THREE.DoubleSide,
  transparent:true, opacity:.38, depthWrite:false, specular:0xb7e5ff, shininess:85});

// Light reflected by the metal under the eaves and by the dusty entrance
// apron. The two falloffs share an alpha map across all eight stations.
function spillMap(){
  const n=128,data=new Uint8Array(n*n*2*4);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=Math.abs((i+.5)*2/n-1),y=Math.abs((j+.5)*2/n-1);
    const k=(j*n+i)*4+1;
    data[k]=Math.round(170*Math.max(0,1-x*x-y*y)**3);
    data[k+n*n*4]=Math.round(255*(1-x**8)*(.64*Math.exp(-y*7)+.36*(1-y)**2));
  }
  const texture=new THREE.DataTexture(data,n,n*2);
  texture.magFilter=THREE.LinearFilter;
  texture.generateMipmaps=true;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.needsUpdate=true;
  return texture;
}
const spill=spillMap();
const stripUV=[0,0,2048,1024],poolUV=[0,1024,2048,1024];

// One indexed buffer per surface type. A static assembly can contain thousands
// of struts and panels without issuing a draw call for each individual part.
function assembly(parent) {
  const batches = new Map();
  let basis = new THREE.Matrix4();
  function local(pos, q, build) {
    const base = basis;
    basis = base.clone().multiply(transform(V(...pos),q,V(1,1,1)));
    build();
    basis = base;
  }
  const vertex = new THREE.Vector3(), tint = new THREE.Color(), normal = new THREE.Matrix3();
  function put(geo, localMatrix, color, mat=hull, rect=null, size=null) {
    if (!batches.has(mat)) batches.set(mat,{p:[],n:[],c:[],u:[],i:[],span:[]});
    const b=batches.get(mat), off=b.p.length/3;
    const world=localMatrix.premultiply(basis);
    const {position,normal:n,uv}=geo.attributes;
    normal.getNormalMatrix(world);
    tint.setHex(color);
    for(let i=0;i<position.count;i++) {
      vertex.fromBufferAttribute(position,i).applyMatrix4(world);
      b.p.push(vertex.x,vertex.y,vertex.z);
      vertex.fromBufferAttribute(n,i).applyMatrix3(normal).normalize();
      b.n.push(vertex.x,vertex.y,vertex.z);
      if(geo.attributes.color)tint.fromBufferAttribute(geo.attributes.color,i);
      b.c.push(tint.r,tint.g,tint.b);
      if(mat===hull) {
        if(geo.attributes.faceSpan){
          const f=geo.attributes.faceSpan.array;
          b.span.push(f[i*4],f[i*4+1],f[i*4+2],f[i*4+3]);
        }else if(geo===cube&&size){
          const halfW=(i<8?size.z:size.x)*.5,halfH=(i<8||i>=16?size.y:size.z)*.5;
          b.span.push(halfW*(2*uv.getX(i)-1),halfH*(2*uv.getY(i)-1),halfW,halfH);
        }else b.span.push(0,0,0,0);
      }
      if(rect) {
        const [x,y,w,h]=rect;
        b.u.push((x+2+(w-4)*uv.getX(i))/2048,1-(y+2+(h-4)*(1-uv.getY(i)))/2048);
      }
    }
    if(geo.index) for(const i of geo.index.array) b.i.push(off+i);
    else for(let i=0;i<position.count;i++) b.i.push(off+i);
  }
  function box(x,y,z,w,h,d,c,mat=hull,q=identity){
    const size=V(w,h,d);
    const g=mat===hull && Math.min(w,h,d)>.151 && Math.max(w,h,d)<7.6 && w*h*d>.129 ? castBox(w,h,d) : cube;
    put(g,transform(V(x,y,z),q,size),c,mat,null,size);
  }
  function panel(x,y,z,w,h,rect,mat,q=identity) {
    // Stencilled safety signs remain readable by suit light during an outage.
    if(mat.paint && rect!==rects.board && rect!==rects.iceBoard)mat=mat.paint;
    put(square,transform(V(x,y,z),q,V(w,h,1)),0xffffff,mat,rect);
  }
  function strut(a,b,w,d,c,mat=hull,segments=0) {
    let g=cube;
    if(segments) {
      if(!rods.has(segments)) rods.set(segments,new THREE.CylinderGeometry(1,1,1,segments));
      g=rods.get(segments);
    }
    const u=V(...a), v=V(...b), delta=v.clone().sub(u);
    const len=delta.length();
    if(len<.0001)return;
    const q=new THREE.Quaternion().setFromUnitVectors(Y,delta.normalize());
    const size=V(w,len,d);
    put(g,transform(u.lerp(v,.5),q,size),c,mat,null,size);
  }
  const pipe=(a,b,r,c,mat=hull,n=8)=>strut(a,b,r,r,c,mat,n);
  function profile(points,z,depth,c,mat=hull){
    const shape=new THREE.Shape(points.map(p=>new THREE.Vector2(...p)));
    const extrusion=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false});
    put(extrusion,new THREE.Matrix4().makeTranslation(0,0,z),c,mat);
    extrusion.dispose();
  }
  function finish(){
    for(const [material,b] of batches){
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(b.p,3));
      geo.setAttribute('color',new THREE.Float32BufferAttribute(b.c,3));
      geo.setAttribute('normal',new THREE.Float32BufferAttribute(b.n,3));
      if(b.u.length)geo.setAttribute('uv',new THREE.Float32BufferAttribute(b.u,2));
      if(b.span.length)geo.setAttribute('faceSpan',new THREE.Float32BufferAttribute(b.span,4));
      geo.setIndex(b.i);
      const mesh=new THREE.Mesh(geo,material);
      mesh.castShadow=material===hull||material===lining||material===goldFoil;
      mesh.receiveShadow=mesh.castShadow||material.isMeshLambertMaterial===true;
      parent.add(mesh);
    }
    batches.clear();
  }
  return {put,box,strut,pipe,panel,profile,local,finish};
}

const rects={
  floor:[1280,1152,768,192],gate:[0,0,1280,280], exit:[0,280,1280,93], badge:[0,373,1280,155], ventCode:[0,528,1280,240], plate:[1280,0,768,768], station:[0,768,1280,192],
  lock:[0,960,1280,192], caution:[0,1152,1280,192], board:[1280,768,768,384],
  // In the Ice Well the readouts share this tile with the gallery signs.
  iceBoard:[1280,768,768,192],
  towardsRoom:[1280,960,768,48],roomLeft:[1280,1008,768,48],
  towardsYard:[1280,1056,768,48],yardRight:[1280,1104,768,48],
  pv:[0,1344,1280,704], vent:[1280,1344,768,384], stripe:[1280,1728,768,160],
  label:[1280,1888,768,160]
};

function signage(type, name, en) {
  if(typeof document==='undefined'){
    const atlas=new THREE.MeshBasicMaterial();
    atlas.paint=new THREE.MeshLambertMaterial();
    return atlas;
  }
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=2048;
  const c=canvas.getContext('2d');
  const white='#f1f4ef', cyan='#78efff', orange='#ff922b', dim='#346174', ink='#172129';
  const fill=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  const text=(t,x,y,size,color=white,weight=700)=>{
    c.fillStyle=color;
    c.font=weight+' '+size+'px "Arial", "Noto Sans CJK SC", sans-serif';
    c.fillText(t,x,y);
  };
  const block=(name,color,paint)=>{
    const [x,y,w,h]=rects[name];
    c.save(); c.translate(x,y); c.beginPath(); c.rect(0,0,w,h); c.clip();
    fill(0,0,w,h,color);
    paint(w,h); c.restore();
  };
  // Stencilled service access, not a floating station identifier.
  const circle=(x,y,r,color)=>{
    c.beginPath();c.arc(x,y,r,0,2*PI);c.fillStyle=color;c.fill();
  };
  function screw(x,y){
    circle(x,y,11,'#3a4244');circle(x,y,8,'#b4babc');circle(x,y,4,'#343839');
    fill(x-4,y-2,8,4,ink);
  }
  block('plate','#41464b',()=>{
    for(const [d,col] of [[10,'#a4a9a8'],[22,'#747b7f'],[25,'#bcbeb8'],[54,'#9b9d98'],[60,'#c9cbc5']]){
      fill(d,d,768-2*d,768-2*d,col);
    }
    for(let i=0;i<4;i++){
      c.translate(384,384);c.rotate(PI/2);c.translate(-384,-384);
      for(const v of [49,184,322,446,584,719])screw(v,39);
      for(const d of [124,513]){
        fill(d,60,130,23,'#676d6e');fill(d+5,63,120,8,'#d6d6d1');
      }
      for(let k=0;k<12;k++){
        const x=100+6*k;
        fill(x,168-6*k,4,4,'#606661');
      }
    }
    fill(254,617,260,44,ink);text('SERVICE   ACCESS',276,646,24);
    fill(304,664,160,4,ink);
    for(let i=0;i<22;i++)fill(86+i*4,218,2+i%2,36,ink);
    for(let i=0;i<6;i++)fill(545,536+i*7,123,3,'#4b504f');
    for(const x of [136,632]){
      fill(x-20,313,40,123,ink);fill(x-7,326,14,96,'#848f97');
      screw(x,287);screw(x,462);
    }
  });
  block('station','#293036',()=>{
    fill(27,37,13,118,orange);text(name,105,132,name.length>5?86:98);
    text(en,699,123,Math.min(78,Math.floor(735/en.length)),'#c6cbc8',600);
    for(const x of [66,1226])for(const y of [29,163])screw(x,y);
  });
  block('lock',ink,()=>{
    circle(96,96,59,'#acbabd');circle(96,96,49,ink);circle(96,96,14,'#acbabd');
    text('气 闸',244,134,107);text('AIRLOCK',602,129,94,'#d6e0dc');
  });
  block('caution','#d5ac58',()=>{
    if(type==='ice')text('检修通道    /    SERVICE    →',58,130,89,ink);
    else text('▲   CAUTION    /    气 闸 互 锁',40,127,85,ink);
  });
  block('stripe',ink,(w,h)=>{
    c.fillStyle='#fab440';
    for(let x=-h;x<w+h;x+=144){
      c.beginPath(); c.moveTo(x,0); c.lineTo(x+70,0); c.lineTo(x-50,h); c.lineTo(x-120,h); c.fill();
    }
  });
  block('label','#d7dbd7',()=>{
    text('PRESSURE   SEAL',26,79,64,ink,900);
    for(let i=0;i<90;i++)fill(25+i*8,99,2+(i%5),33,ink);
  });
  block('pv','#101d31',(w,h)=>{
    for(let j=0;j<8;j++)for(let i=0;i<14;i++){
      const x=i*91+5,y=j*87+5;
      fill(x,y,86,82,((i*5+j*3)%7)<2?'#344e71':'#263e60');
      for(let n=2;n<82;n+=5)fill(x,y+n,86,1,'#698297');
      for(let n of [21,64])fill(x+n,y,2,82,'#a2aeac');
    }
    for(let i=0;i<5;i++)fill(0,174*i,1280,3,'#c4c1a8');
    fill(637,0,6,704,'#c4c1a8');
  });
  block('vent','#263039',(w,h)=>{
    for(let i=0;i<15;i++){
      fill(10,10+i*25,w-20,16,'#101a20');fill(10,10+i*25,w-20,4,'#748187');
    }
    for(let i=1;i<4;i++)fill(w*i/4,0,14,h,'#5f696e');
  });
  block('floor','#3c444a',()=>{
    for(let j=0;j<11;j++)for(let i=0;i<25;i++){
      const x=i*30+9,y=j*16+10;
      fill(x,y,24,11,'#111921');fill(x,y+8,23,3,'#758086');
      fill(x+2,y+1,2,8,'#4c565e');
    }
    for(const x of [4,376,754])fill(x,3,6,186,'#798085');
  });
  if(type==='ice'){
    for(const key of ['towardsRoom','roomLeft','towardsYard','yardRight'])block(key,'#07171e',()=>{
      c.scale(1,.5);
      const right=key==='towardsRoom'||key==='yardRight';
      const inbound=key==='towardsRoom'||key==='roomLeft';
      const tint=inbound?'#ffbd61':'#72ffd4';
      fill(0,0,768,4,tint);fill(0,92,768,4,tint);
      text(inbound?'内舱   /   LAB':'出口   /   EXIT',right?57:278,72,63,tint);
      c.save();c.translate(right?663:105,48);c.scale(right?1:-1,1);
      c.beginPath();c.moveTo(-77,-8);c.lineTo(7,-8);c.lineTo(7,-34);
      c.lineTo(78,0);c.lineTo(7,34);c.lineTo(7,8);c.lineTo(-77,8);c.closePath();c.fillStyle=tint;c.fill();
      c.restore();
    });
  }
  block(type==='ice'?'iceBoard':'board','#0a1920',()=>{
    c.scale(1,type==='ice' ? .33 : .66);
    text('PRESSURE    /    气压',24,62,42,cyan);
    fill(20,85,728,3,dim);
    for(let i=0;i<10;i++) {
      const y=109+i*45;
      text(['CABIN','LOCK','VENT','SEAL','FLOW','PURGE','LATCH','TEMP','VALVE','CHECK'][i],24,y+27,24,'#dfe7d3');
      for(let j=0;j<15;j++)fill(189+j*30,y,23,28,j<4+(i*7)%10?'#77d9ed':'#1c4450');
      fill(680,y,57,28,i%4===0?orange:cyan);
    }
  });
  block('gate',ink,()=>{
    // Side view of the six-wheel vehicle.
    fill(58,131,241,49,white);fill(114,84,112,49,white);fill(45,161,19,15,white);
    fill(145,98,65,27,ink);fill(77,59,5,75,white);
    for(const x of [97,175,253]){circle(x,188,32,ink);circle(x,188,24,white);circle(x,188,12,ink);}
    text('仅限月球车',376,131,108,'#e5decc');text('ROVER   ACCESS   ONLY',381,218,56,'#e9b455',600);
  });
  block('exit','#152b2c',()=>{
    text('检修入口    /    SERVICE   ENTRY',188,70,63,'#9ee0cb');
  });
  block('badge','#d1d1c6',()=>{
    c.scale(1,.63);
    fill(25,19,126,207,'#353b3d');
    text('!',73,177,141,'#d8ae5b');
    const notice={seismic:'P/S   /   月震阵列',pump:'O₂    /    循环供气',refuge:'I/O   /   通道遥测'};
    text(notice[type]||(type==='ice'?'O₂    /    低温储罐':type==='clock'?'Cs    /    原子授时':type==='relay'?'RX    /    中继阵列':'DS    /    深空通信'),231,163,96,ink);
    for(const y of [33,218])screw(1243,y);
  });
  block('ventCode','#bcbfb6',()=>{
    fill(37,26,68,189,ink);
    for(let i=0;i<79;i++)fill(133+5*i,49,1+(i%3),126,ink);
    text('KEEP  CLEAR',616,154,87,ink,800);
    for(const v of [23,1252])for(const y of [28,211])screw(v,y);
  });
  const t=new THREE.CanvasTexture(canvas); t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy=4;
  const atlas=new THREE.MeshBasicMaterial({map:t,toneMapped:false});
  atlas.paint=new THREE.MeshLambertMaterial({map:t});
  return atlas;
}

// The inhabited volume is a clear 19.6 × 22.5 m rectangle. All exterior
// equipment sits outboard of the pressure shell, including the roof ribs.
function buildHull(a,atlas,status,type){
  const {box,pipe,strut,profile,panel,local}=a;
  const power=type==='power', relay=type==='relay', control=type==='control';
  const accent=power?0xe59319:relay?0xc64d26:0x317b8c;
  const pale=0xd0d0c8, nickel=0x737e84, navy=0x28303a;
  const span=23.78;
  // Recess the antenna turntable so the low rim still clears the deck
  // when pointing only five degrees above the local horizon.
  box(0,5.539,-11.86,19.93,.186,23.88,STEEL);
  for(let j=0;j<6;j++)for(let k=0;k<5;k++){
    const low=control && j<3 && k>0 && k<4;
    box(3.96*(k-2),low?5.642:5.747,-1.943-j*3.946,3.93,low?.06:.284,3.913,(j+k)%3?IVORY:ALLOY);
  }
  const cap=[[-11.01,-.48],[11.01,-.48],[11.01,4.27],[9.78,5.766],[-9.78,5.766],[-11.01,4.27]];
  profile(cap,-23.767,1.188,DARK);
  profile([[-11,3.04],[11,3.04],[11,4.27],[9.78,5.766],[-9.78,5.766],[-11,4.27]],.008,.089,ALLOY);
  box(0,5.495,.135,19.917,.329,.196,DARK);
  box(0,5.639,.189,19.966,.084,.184,SNOW);
  box(0,4.551,.135,2.829,.561,.139,BLACK);
  panel(0,4.551,.211,2.748,.413,rects.station,atlas);
  for(const sign of sides){
    box(3.2*sign,4.647,.21,.118,1.102,.168,0xffffff,status);
    box(6.218*sign,1.291,.052,9.562,3.565,.1,navy);
    // Sloped pressure shoulders blend into sacrificial armor skirts.
    const outline=[[9.883,-.485],[11.384,-.485],[11.384,.87],[10.97,1.45],
      [10.97,4.26],[9.773,5.735],[9.773,5.452],[9.883,5.45]];
    profile(outline.map(([x,y])=>[x*sign,y]),-span,span,navy);
    local([10.947*sign,0,-11.868],rotation(0,sign*PI/2),()=>{
      for(let i=0;i<6;i++){
        const x=(i-2.5)*3.876;
        const utility=(i+(power?1:0))%3===1;
        box(x,2.79,.093,3.765,2.94,.195,i%2?pale:IVORY);
        box(x,4.97,-.48,3.786,1.936,.197,IVORY,hull,rotation(-.677));
        box(x,3.879,.213,3.746,.132,.107,accent);
        box(x,4.264,.342,2.87,.122,.053,0xe9f6ff,lights);
        a.wash(x,4.264,.371,3.51,3.44);
        box(x,1.465,.229,3.627,.236,.115,STEEL);
        box(x,2.772,.222,2.755,1.484,.117,utility?BLACK:ALLOY);
        if(utility){
          panel(x,2.78,.289,2.592,1.295,rects.vent,atlas);
        }else{
          box(x,2.794,.286,2.622,1.324,.096,pale);
          panel(x,2.944,.339,2.159,.449,rects.label,atlas);
          for(const q of sides)box(x+q*.894,2.409,.353,.418,.1,.051,BLACK);
        }
        // Each knee brace is a pair of box sections with web stiffeners.
        const bx=x-1.796;
        strut([bx,.054,1.029],[bx,4.331,.167],.488,.485,DARK);
        strut([bx,.173,1.209],[bx,4.351,.341],.411,.249,SNOW);
        strut([bx,4.224,.284],[bx,5.831,-1.027],.457,.346,ALLOY);
        box(bx,.146,.881,.84,.83,.973,nickel);
        box(bx,.24,1.349,.631,.226,.061,BLACK);
        box(bx,3.477,.588,.519,.443,.252,accent,hull,rotation(-.194));
        box(bx,2.848,.799,.36,.099,.05,0xe1f6ff,lights);
        for(const side of sides)
          strut([bx+.193*side,.351,.947],[bx+.717*side,1.456,.24],.114,.121,STEEL);
      }
      for(const y of [.632,.972])pipe([-11.777,y,.502],[11.731,y,.502],.142,y<.8?STEEL:ORANGE);
      box(0,4.288,.199,23.775,.191,.257,BLACK);
      // Maintenance catwalk with toe plate and two rail heights.
      box(0,5.893,-1.959,21.821,.212,1.39,DARK);
      for(const y of [6.439,6.918])box(0,y,-1.32,21.512,.058,.057,0xe3a542);
      for(let i=-5;i<=5;i++)box(i*2.149,6.45,-1.32,.065,.969,.064,ALLOY);
      for(const end of sides){
        box(10.763*end,6.265,-1.32,.268,.919,.269,BLACK);
        pipe([10.763*end,6.684,-1.32],[10.763*end,7.079,-1.32],.144,0xff6f31,lights);
      }
      for(let j=0;j<3;j++){
        const x=(j-1)*7.31;
        box(x,6.03,-1.93,6.639,.105,.942,nickel);
        panel(x,6.09,-1.93,6.49,.873,rects.vent,atlas,rotation(-PI/2));
      }
    });
    // Front access panels and launch restraints, with recessed cooling banks.
    for(let j=0;j<2;j++){
      const x=sign*(4.231+j*3.913);
      const w=j?3.426:3.512;
      const mx=w*.5;
      profile([[-mx+x,.84],[mx+x,.84],[mx+x,4.698],[mx-.46+x,5.227],[-mx+.46+x,5.227],[-mx+x,4.698]],.107,.082,pale);
      box(x,.347,.189,w,.94,.131,DARK);
      box(x,.947,.207,w,.165,.109,accent);
      for(let n=-2;n<=2;n++)box(x+n*.654,.395,.245,.607,.542,.113,nickel);
      for(const f of sides){
        const sx=x+f*(mx+.079);
        box(sx,2.276,.205,.208,4.646,.212,STEEL);
        box(sx,2.247,.306,.093,4.364,.073,IVORY);
        box(sx,3.979,.321,.215,.431,.091,accent);
        box(sx,.276,.29,.32,.804,.167,BLACK);
      }
      box(x,4.118,.233,w-.156,.22,.147,DARK);
      box(x,4.079,.321,w-.703,.104,.035,0xe9f6ff,lights);
      a.wash(x,4.079,.346,w+.24,3.71);
      if(j===0 && sign===-1){
        box(x,2.571,.223,2.826,2.828,.087,STEEL);
        panel(x,2.569,.27,2.747,2.747,rects.plate,atlas);
        serviceValve(a,x,2.569,.27);
      }else if(j===0){
        box(x,2.726,.231,3.21,1.989,.106,BLACK);
        for(let n=-1;n<=1;n++){
          box(x+n*1.015,2.796,.294,.939,1.529,.061,0x122838);
          box(x+n*1.015,3.448,.328,.791,.036,.035,0x8daebc,lights);
          box(x+n*1.015,1.919,.296,.769,.074,.051,0xffffff,status);
        }
        panel(x,1.363,.2,2.643,.396,rects.caution,atlas);
      }else{
        box(x,2.813,.238,3.074,1.691,.14,BLACK);
        panel(x,2.799,.313,2.892,1.447,rects.vent,atlas);
        panel(x,1.489,.204,2.271,.466,rects.label,atlas);
        panel(x,4.61,.199,1.771,.369,rects.stripe,atlas);
      }
    }
    for(let n=0;n<3;n++){
      const x=sign*(10.218+n*.269);
      pipe([x,.081,.231],[x,3.992,.231],.113,n===1?accent:ALLOY);
      for(const y of [.68,2.12,3.72])pipe([x,y,.231],[x,y+.139,.231],.137,BLACK);
    }
    // Lock collar and external guide bars, kept clear of the actual opening.
    strut([sign*2.319,3.182,.251],[sign*1.669,3.955,.251],.211,.22,ORANGE);
    pipe([sign*2.386,1.21,.268],[sign*2.386,1.21,4.109],.046,GOLD);
    for(const z of [.466,2.009,3.839]){
      pipe([2.386*sign,.56,z],[2.386*sign,1.212,z],.042,ALLOY);
      box(2.325*sign,.573,z,.166,.201,.158,BLACK);
    }
    box(2.016*sign,3.054,4.274,.342,.077,.041,0xffc478,lights);
  }
  // Heat exchangers, externally strapped pressure bottles and cargo pallets.
  local([0,0,-23.761],rotation(0,PI),()=>{
    box(0,.331,.263,22.615,1.391,.49,nickel);
    for(let j=-2;j<=2;j++){
      const x=j*4.238;
      box(x,2.981,.17,4.091,3.774,.315,IVORY);
      box(x,3.816,.411,3.661,1.466,.261,DARK);
      panel(x,3.811,.549,3.485,1.318,rects.vent,atlas);
      box(x,2.691,.381,3.909,.103,.147,accent);
      panel(x,1.828,.334,1.336,.253,rects.ventCode,atlas);
    }
    for(const y of [1.161,4.755])pipe([-10.87,y,.408],[10.87,y,.408],.138,STEEL);
  });
  for(const sign of sides){
    const x=sign*7.149;
    for(let i=0;i<2;i++){
      const xx=x+i*.958*sign,z=control?-15.73:-11.668;
      box(xx,6.109,z,.886,.466,7.56,DARK);
      pipe([xx,6.697,z-3.428],[xx,6.697,z+3.428],.432,i?ALLOY:IVORY,hull,14);
      for(const dz of [-3.18,-1.61,1.61,3.18])pipe([xx,6.697,z+dz],[xx,6.697,z+dz+.137],.47,Math.abs(dz)>3?accent:BLACK,hull,12);
    }
    for(const z of [-2.196,-20.747]){
      box(x,6.345,z,2.821,1.056,1.794,STEEL);
      box(x,6.927,z,2.942,.144,1.903,IVORY);
      panel(x,6.343,z+.905,2.57,.719,rects.vent,atlas);
      for(let i=-1;i<=1;i++)box(x+i*.983,6.984,z,.117,.199,2.061,DARK);
    }
    for(let n=0;n<2;n++){
      const x1=sign*(4.908-1.55*n),z=-21.286;
      box(x1,6.361,z,1.429,1.069,2.42,n?nickel:accent);
      for(const dx of sides)box(x1+dx*.477,6.392,z,.086,1.145,2.465,BLACK);
      panel(x1,6.344,z+1.225,.744,.163,rects.label,atlas);
    }
  }
  if(control){
    // Radiator wings and a far-side weather mast stay out of the dish sweep.
    local([0,0,-16.897],identity,()=>{
      for(let i=-2;i<=2;i++){
        const x=i*2.414;
        box(x,6.506,0,.275,1.284,.34,STEEL);
        box(x,7.32,0,2.359,2.941,.132,IVORY,hull,rotation(-.915));
        for(const f of sides)panel(x,7.389+f*.433,.058-f*.567,2.252,1.279,rects.pv,atlas,rotation(-.915));
      }
    });
    pipe([-8.408,5.741,-11.821],[-8.408,12.045,-11.821],.105,IVORY);
    for(let i=0;i<3;i++)box(-8.408,9.112+i*.842,-11.821,2.056-i*.543,.076,.107,BLACK);
    pipe([-8.408,11.871,-11.821],[-8.408,12.208,-11.821],.12,0xff6431,lights);
  }
  if(power){
    for(let i=-3;i<=3;i++){
      const x=i*1.737,z=-16.613;
      box(x,6.103,z,1.705,.583,4.015,DARK);
      pipe([x,6.339,z],[x,9.827,z],.763,IVORY,hull,16);
      for(const y of [6.663,8.799,9.692])pipe([x,y,z],[x,y+.21,z],.811,y===8.799?accent:STEEL,hull,16);
      a.put(tankCap,transform(V(x,9.89,z),identity,V(.776,.347,.776)),ALLOY);
      pipe([x,9.941,z],[x,10.39,z],.262,DARK);
    }
    pipe([-5.692,10.361,-16.613],[5.692,10.361,-16.613],.211,ORANGE);
  }
}

function buildLock(root,a,atlas,status,board){
  lockMachinery(a,atlas);
  const {box,pipe,strut,panel,profile}=a;
  box(0,-.111,2.37,4.42,.26,4.95,DARK);
  for(let j=0;j<11;j++){
    const z=.211+j*.425;
    box(0,.017,z,3.91,.046,.404,0x56616a,lining);
    for(const s of sides)box(s*1.259,.042,z,.061,.008,.403,GOLD,lights);
  }
  box(0,3.463,2.02,3.85,.236,4.04,IVORY);
  for(const s of sides){
    box(2.083*s,1.43,2,.322,3.5,4,IVORY);
    strut([s*2.08,3.03,2],[s*1.643,3.467,2],.32,4,IVORY);
    for(const z of [.18,1.99,3.805]){
      box(s*2.19,1.536,z,.245,3.079,.178,DARK);
      strut([s*2.19,3,z],[s*1.633,3.555,z],.239,.18,DARK);
      box(s*.831,3.556,z,1.688,.23,.178,DARK);
    }
    for(const z of [1.063,2.912]){
      box(s*2.24,1.733,z,.053,2.09,1.45,ALLOY);
      box(s*2.284,2.382,z,.071,.39,1.455,ORANGE);
      panel(2.278*s,1.61,z,.98,.49,rects.vent,atlas,rotation(0,s*PI/2));
      box(s*1.916,1.62,z,.076,2.68,1.683,0x9aa2a5,lining);
      box(s*1.856,2.261,z,.091,.843,1.499,DARK,lining);
      panel(1.8*s,2.26,z,.998,.75,board,atlas,rotation(0,-s*PI/2));
    }
    for(const y of [.33,.56])pipe([2.275*s,y,.11],[2.275*s,y,4],.089,DARK);
    // Lit handrails and guides in the pressure chamber.
    pipe([s*1.692,1,.47],[s*1.692,1,3.425],.045,ORANGE,lights);
    for(const z of [.47,1.99,3.425])pipe([s*1.692,1,z],[s*1.94,1,z],.045,BLACK);
    box(s*1.66,.234,2,.153,.069,3.28,0x8cc9d2,lights);
    box(s*1.049,3.312,2,.218,.071,3.22,0xd6dfd6,lights);
  }
  const leafSets=[],signals=[],collar=spillMaterial('Airlock light spill');
  for(const z of [4,0]){
    // Each pair of leaves has an independent motor lamp on both faces.
    const lamp=status.clone();
    lamp.name=z?'Airlock outer signal':'Airlock inner signal';
    signals.push({lamp,progress:0});
    if(z){
      // Reflections on the collar track the actual outer lock lamp, even
      // when the Ice Well crew has white work lights but no pressure.
      collar.color=lamp.color;
      collar.opacity=.72;
      for(const s of sides){
        panel(s*1.491,1.679,4.277,3.29,1.46,stripUV,collar,rotation(0,0,PI/2));
        panel(s*1.478,.056,4.694,4.46,6.75,poolUV,collar,rotation(-PI/2));
        panel(s*2.326,2.348,2,3.9,3.28,stripUV,collar,rotation(0,s*PI/2));
      }
      panel(0,3.037,4.299,3.38,1.76,stripUV,collar);
    }
    const leaves=[];
    leafSets.push(leaves);
    for(const s of sides){
      // Socket into which the two telescoping insulated leaves retract.
      box(s*1.849,1.443,z-.101,.82,3.21,.501,DARK);
      box(s*1.905,1.49,z+.153,.616,3.07,.095,IVORY);
      box(s*1.58,1.514,z+.161,.154,3.047,.126,ORANGE);
      box(s*1.47,1.522,z+.174,.055,2.98,.101,SEAL);
      for(const y of [.223,2.782])box(s*1.925,y,z+.201,.55,.25,.083,ORANGE);
      box(s*1.919,1.69,z+.22,.375,.68,.096,BLACK);
      panel(s*1.918,1.743,z+.271,.29,.221,board,atlas);
      box(s*1.923,1.51,z+.278,.266,.047,.039,0xffffff,lamp);
      for(const y of [1.173,2.428]){
        box(s*1.479,y,z+.232,.092,.951,.042,0xffffff,lamp);
        box(s*1.492,y,z-.367,.054,.931,.04,0xffffff,lamp);
      }
      // Each moving door has a physical vision port, with glass on both sides.
      const leaf=new THREE.Group();
      root.add(leaf); leaves.push(leaf);
      const l=assembly(leaf);
      porthole(l,0,1.745);
      l.box(0,.7,0,1.437,1.39,.134,ALLOY);
      l.box(0,2.553,0,1.437,.91,.134,IVORY);
      for(const f of sides){
        l.box(.533*f,1.751,0,.371,.716,.133,ALLOY);
        l.box(.572*f,1.657,0,.062,1.177,.161,STEEL);
        l.box(.576*f,1.561,0,.021,.922,.167,BLACK);
        l.box(.693*s,1.52,.069*f,.046,2.934,.041,DARK);
        l.box(-.688*s,1.5,.069*f,.057,3,.044,SEAL);
        l.box(0,.797,.079*f,1.302,.72,.047,IVORY);
        l.box(0,.269,.076*f,1.302,.182,.036,DARK);
        l.panel(0,.268,.099*f,1.26,.15,rects.stripe,atlas,rotation(0,f<0?PI:0));
        l.box(0,2.444,.079*f,1.306,.208,.037,ORANGE);
        l.box(0,2.601,.079*f,1.297,.049,.036,STEEL);
        l.panel(0,2.797,.081*f,.535,.111,rects.label,atlas,rotation(0,f<0?PI:0));
        for(const n of sides){
          l.strut([-.105*s,.798+.132*n,.113*f],[.092*s,.798,.113*f],.045,.014,DARK);
          l.box(n*.481,.8,.109*f,.102,.453,.043,STEEL);
          l.box(n*.481,.8,.137*f,.057,.302,.039,BLACK);
          for(const y of [.57,1.034,2.721,2.913])stud(l,n*.566,y,.11*f,.024,DARK,f<0);
        }
      }
      l.box(0,1.745,0,.711,.71,.021,0x346275,glass);
      l.finish();
      leaf.position.z=z-.11;
    }
    profile([[-2.26,3],[2.26,3],[2.26,3.14],[1.72,3.68],[-1.72,3.68],[-2.26,3.14]],z-.361,.58,DARK);
    box(0,3.343,z+.225,3.149,.51,.064,BLACK);
    panel(0,3.345,z+.265,1.977,.306,rects.lock,atlas);
    panel(0,3.355,z-.369,2.134,.324,rects.lock,atlas,rotation(0,PI));
    box(0,3.03,z+.248,1.57,.093,.094,0xffffff,lamp);
    box(0,3.03,z-.375,1.57,.066,.092,0xffffff,lamp);
  }
  const gauges=[];
  let powered=true,pressurized=true;
  for(const s of sides){
    box(1.849*s,1.424,2,.099,.19,2.87,BLACK);
    const gauge=new THREE.Mesh(new THREE.BoxGeometry(.062,.094,2.661),new THREE.MeshBasicMaterial({color:BLUE,toneMapped:false}));
    gauge.material.name='Lock pressure gauge';
    gauge.position.set(1.794*s,1.423,2);
    gauges.push(gauge); root.add(gauge);
  }
  root.userData.setPressure=ratio=>{
    const level=THREE.MathUtils.clamp(ratio,.005,1);
    for(const gauge of gauges){
      gauge.scale.z=level;
      gauge.position.z=3.33-1.33*level;
      gauge.material.color.setHex(!powered?0:!pressurized?0xff432d:level<.96?GOLD:BLUE);
    }
  };
  const refreshSignals=()=>{
    for(const {lamp,progress} of signals){
      // Both leaves can be held open while the room is vented. A fully
      // retracted leaf alone is not sufficient for a green signal.
      if(!powered)lamp.color.setHex(0);
      else if(!pressurized&&(progress===0||progress===1))lamp.color.setHex(0xff432d);
      else if(!progress)lamp.color.copy(status.color);
      else lamp.color.setHex(progress===1?0x65ffe0:warningColor(progress,doorTime.airlock));
    }
  };
  root.userData.setDoors=(outer,inner)=>{
    for(let i=0;i<2;i++){
      signals[i].progress=i===0?outer:inner;
      const t=doorTravel(signals[i].progress);
      leafSets[i].forEach((leaf,j)=>{
        leaf.position.x=sides[j]*(.718+1.083*t);
        leaf.scale.x=1-.529*t;
      });
    }
    refreshSignals();
  };
  root.userData.setPressure(0);
  root.userData.setDoors(0,0);
  return (live,ready)=>{
    powered=live;pressurized=ready;
    collar.visible=powered;
    root.userData.setPressure(gauges[0].scale.z);
    refreshSignals();
  };
}

const metadata={
  power:['能源站','POWER BUS'],relay:['中继站','RELAY'],control:['通信中心','COMMS'],
  ice:['冰井站','ICE WELL'],clock:['授时站','TIMING'],
  seismic:['地震观测站','SEISMIC ARRAY'],pump:['循环泵站','PUMP HOUSE'],refuge:['深层控制站','DEEP CONTROL']
};
const atlases=new Map();
function markings(type){
  if(!atlases.has(type))atlases.set(type,signage(type,...metadata[type]));
  return atlases.get(type);
}

function spillMaterial(name){
  const mat=new THREE.MeshBasicMaterial({alphaMap:spill,blending:THREE.AdditiveBlending,
    transparent:true,depthWrite:false,toneMapped:false});
  mat.name=name;
  return mat;
}

export function makeStation(type='power'){
  const root=new THREE.Group();
  root.name='Station / '+type;
  const status=new THREE.MeshBasicMaterial({color:0xff432d,toneMapped:false});
  status.name='Station circuit';
  const source=markings(type),atlas=source.clone();
  atlas.name='Pressure displays';
  atlas.paint=source.paint;
  const a=assembly(root);
  const bounce=spillMaterial('Exterior light spill');
  a.wash=(x,y,z,w,h,q=identity)=>a.panel(x,y,z,w,h,stripUV,bounce,q);
  if(type==='power')buildHull(a,atlas,status,type);
  else pressureHull(a,atlas,status,type);
  const refreshLock=buildLock(root,a,atlas,status,type==='ice'?rects.iceBoard:rects.board);
  if(type==='power')a.local([0,.86,-1.54],identity,()=>buildArray(a,atlas));

  if(type==='control')buildAntenna(root,a);
  a.finish();
  // Share the painted geometry, never the live switch. Each circuit covers
  // the facade, high mast beacons, antenna and service tunnel of one site.
  const strips=[],liners=[];
  root.traverse(mesh=>{
    if(mesh.material===lights)strips.push(mesh);
    if(mesh.material===lining)liners.push(mesh);
  });
  let repaired=false,powered=true,pressurized=true,override=null;
  const refresh=()=>{
    const ink=pressurized||type==='ice'?override:null;
    status.color.set(!powered?0:ink??(repaired?0x6effc0:0xff432d));
    bounce.color.copy(status.color);
    bounce.visible=powered;
    bounce.opacity=repaired ? .26 : status.color.getHex()===0xff432d ? .84 : .42;
    for(const mesh of strips)mesh.material=powered&&repaired&&!override?lights:status;
    for(const mesh of liners)mesh.material=powered?lining:unlitLining;
    atlas.color.setHex(!powered?0:pressurized?0xffffff:0xff6449);
    refreshLock(powered,pressurized);
  };
  root.userData.setPowered=(fixed,live=true,ready=true)=>{
    if(repaired===fixed&&powered===live&&pressurized===ready)return;
    repaired=fixed;powered=live;pressurized=ready;
    refresh();
  };
  root.userData.setLampColor=ink=>{
    if(ink!==override){override=ink;refresh()}
  };
  refresh();
  return root;
}

function buildArray(a,atlas){
  const {local,box,strut,pipe,panel}=a;
  for(const s of sides){
    const x=s*5.498;
    box(x,5.37,-5.03,1.948,.25,3.71,DARK);
    for(const z of [-6.57,-3.51]){
      strut([x,5.46,z],[x,8.29,-5.03],.46,.489,ALLOY);
      strut([x+.64,5.52,z],[x+.15,7.5,-5.03],.187,.156,STEEL);
      strut([x-.64,5.52,z],[x-.15,7.5,-5.03],.187,.156,STEEL);
    }
    pipe([x-.742,8.271,-5.032],[x+.742,8.271,-5.032],.404,ORANGE,hull,16);
    local([x,8.463,-4.661],rotation(-.524,0,.024*s),()=>{
      box(0,0,-.266,7.95,.316,.24,DARK);
      for(let j=-1;j<=1;j++){
        box(j*2.643,0,-.203,.155,5.675,.163,STEEL);
        strut([0,0,-.57],[j*2.58,2.59,-.115],.078,.08,ALLOY);
        strut([0,0,-.57],[j*2.58,-2.59,-.115],.078,.08,ALLOY);
        for(const t of sides){
          const px=j*2.664,py=t*1.423;
          box(px,py,0,2.616,2.794,.139,ALLOY);
          box(px,py,.071,2.546,2.711,.025,BLACK);
          for(const k of sides)panel(px,py+k*.671,.089,2.431,1.298,rects.pv,atlas);
          box(px,py,.092,2.491,.042,.036,STEEL);
        }
      }
      for(const t of sides) {
        box(3.996*t,0,.004,.095,5.64,.208,ORANGE);
        box(0,2.848*t,0,8.053,.088,.19,IVORY);
      }
    });
  }
  pipe([0,5.12,-6.011],[0,12.03,-6.011],.064,ALLOY);
  for(let i=0;i<4;i++)pipe([0,7.23+i,-6.011],[0,7.69+i,-6.011],.103,ORANGE);
  pipe([0,11.882,-6.011],[0,12.175,-6.011],.105,0xff692c,lights);
}

function buildMast(a){
  const {box,strut,pipe,local}=a;
  const at=(j,h)=>[(2.24-.134*h)*Math.sin(PI*.5*j+PI*.25),h,(2.24-.134*h)*Math.cos(PI*.5*j+PI*.25)];
  // Wider four-legged pylon, transfer platform and opposed guy stays.
  local([0,5.868,-12.516],identity,()=>{
    const drum=(y,h,r,c)=>pipe([0,y,0],[0,y+h,0],r,c,hull,24);
    drum(0,.691,4.361,DARK);
    drum(.681,.437,4.139,ALLOY);
    drum(1.11,6.568,1.612,BLACK);
    drum(6.849,.56,3.216,STEEL);
    drum(7.401,.292,3.623,ORANGE);
    drum(7.693,2.287,3.444,IVORY);
    drum(9.149,.401,3.484,BLACK);
    drum(9.953,.338,3.633,ALLOY);
    drum(10.264,.491,3.177,DARK);
    for(let i=0;i<16;i++){
      local([0,0,0],rotation(0,i*PI/8),()=>{
        box(0,8.821,3.428,.088,2.217,.139,STEEL);
        box(0,9.352,3.506,.957,.042,.051,BLUE,lights);
        if(i%2===0){
          box(0,4.168,1.631,.641,6.045,.372,STEEL);
          box(0,4.252,1.871,.262,5.734,.12,ORANGE);
          box(0,8.549,3.486,.527,.727,.165,ALLOY);
        }
      });
    }
    for(const sx of sides)for(const sz of sides){
      const foot=[sx*2.967,1.039,sz*2.967],top=[sx*1.727,7.129,sz*1.727];
      box(foot[0],.671,foot[2],1.556,1.412,1.572,DARK);
      strut(foot,top,.947,.971,IVORY);
      strut([sx*3.262,1.038,sz*3.262],[sx*2.024,7.136,sz*2.024],.414,.411,STEEL);
      strut([sx*2.998,1.141,sz*2.998],[sx*2.797,2.12,sz*2.797],1.073,1.058,ORANGE);
      const cable=(t)=>[sx*(10.431-9.881*t),.37+22.587*t,sz*(9.59-9.04*t)];
      box(sx*10.431,.034,sz*9.59,1.31,.826,1.342,DARK);
      pipe(cable(0),cable(1),.043,STEEL,hull,5);
      pipe(cable(.001),cable(.063),.159,ALLOY);
      pipe(cable(.061),cable(.083),.106,ORANGE);
      const far=(t)=>[sx*(9.905-7.733*t),.32+10.146*t,sz*(9.071-6.901*t)];
      pipe(far(0),far(1),.032,BLACK,hull,5);
      for(const u of [.2,.45,.72])pipe(cable(u),cable(u+.011),.094,ORANGE,hull,6);
    }
  });
  local([0,16.492,-12.516],identity,()=>{
    box(0,.466,0,4.623,.932,4.601,STEEL);
    box(0,.866,0,4.737,.288,4.782,ORANGE);
    for(let i=0;i<4;i++){
      for(let j=0;j<6;j++){
        const bottom= j*2.046, top=bottom+2.046;
        const c=j%2?IVORY:ORANGE;
        pipe(at(i,bottom),at(i,top),.142,c);
        pipe(at(i,top),at(i+1,top),.082,IVORY);
        pipe(at(i,bottom),at(i+1,top),.055,ALLOY);
        pipe(at(i+1,bottom),at(i,top),.055,ALLOY);
      }
      local([0,0,0],rotation(0,i*PI/2),()=>{
        strut([0,9,.495],[0,11,1.854],.142,.142,BLACK);
        strut([0,11,.495],[0,11,1.854],.162,.172,BLACK);
        box(0,10.976,1.87,.847,3.669,.294,IVORY);
        box(0,10.05,1.881,.872,.35,.326,ORANGE);
        box(0,11.369,2.04,.665,1.863,.048,ALLOY);
        pipe([-.424,2.342,1.236],[-.424,7.31,1.236],.129,STEEL);
        pipe([.424,2.342,1.236],[.424,7.31,1.236],.129,STEEL);
      });
    }
    pipe([0,6.63,0],[0,7.084,0],1.51,DARK,hull,16);
    pipe([0,12.162,0],[0,12.522,0],1.035,ALLOY,hull,16);
    pipe([0,11.276,0],[0,14.055,0],.27,ORANGE);
    pipe([0,14.032,0],[0,16.484,0],.086,SNOW);
    pipe([0,16.471,0],[0,16.79,0],.149,0xff632d,lights);
    for(const s of sides){
      pipe([s*.8,4.8,0],[2.98*s,4.8,0],.184,DARK);
      pipe([s*.99,2.47,0],[2.98*s,4.8,0],.136,ALLOY);
      local([2.88*s,4.822,.18],new THREE.Quaternion().setFromUnitVectors(Y,V(s*.558,.234,.795).normalize()),()=>{
        reflector(a,1.843,24);
      });
    }
  });
}

function buildAntenna(root,base){
  // Two real joints. The lower race is welded to the station, the upper
  // race and yoke turn in azimuth, and the dish tilts about the cross shaft.
  const pivot=V(0,11.08,-5.491), axisHeight=pivot.y-5.225;
  const azimuth=new THREE.Group(), elevation=new THREE.Group();
  azimuth.name='Azimuth bearing';
  elevation.name='Elevation shaft';
  azimuth.position.set(0,5.225,pivot.z);
  elevation.position.y=axisHeight;
  root.add(azimuth);
  azimuth.add(elevation);
  root.userData.dishPivot=pivot;
  root.userData.setAim=(yaw,elev)=>{
    azimuth.rotation.y=-yaw;
    elevation.rotation.x=elev-PI/2;
  };
  const initial=V(-.526,.506,.746).normalize();
  const homeYaw=Math.atan2(initial.x,-initial.z);
  root.userData.setAim(homeYaw,Math.asin(initial.y));
  const ring=(a,low,high,r,c)=>a.pipe([0,low,0],[0,high,0],r,c,hull,32);
  base.local([0,5.225,pivot.z],identity,()=>{
    ring(base,.223,.584,2.744,DARK);
    ring(base,.576,.85,2.824,IVORY);
    ring(base,.85,1.008,2.504,ORANGE);
    ring(base,1.008,1.13,2.351,BLACK);
    for(let i=0;i<32;i++){
      const ang=i*PI/16;
      base.local([0,0,0],rotation(0,ang),()=>{
        base.box(0,.413,2.743,.135,.295,.11,STEEL);
        base.box(0,.925,2.501,i%4?.06:.123,.112,.036,BLACK);
      });
    }
  });
  const yoke=assembly(azimuth), t=axisHeight;
  ring(yoke,1.123,1.34,2.382,STEEL);
  ring(yoke,1.34,1.49,2.204,IVORY);
  yoke.box(0,1.985,0,2.641,1.073,2.402,DARK);
  for(const s of sides){
    for(const k of sides){
      yoke.strut([1.43*s,1.472,1.28*k],[1.247*s,t,0],.393,.396,IVORY);
      yoke.strut([1.395*s,1.498,.991*k],[1.266*s,t-.12,0],.139,.14,STEEL);
      yoke.strut([1.431*s,1.507,1.28*k],[1.387*s,2.12,1.11*k],.425,.417,ORANGE);
      yoke.pipe([1.666*s,1.645,1.031*k],[1.52*s,3.594,.52*k],.127,DARK);
      yoke.pipe([1.52*s,3.594,.52*k],[1.427*s,t,.094*k],.072,ALLOY);
      yoke.pipe([1.528*s,3.47,.55*k],[1.513*s,3.64,.508*k],.146,ORANGE);
      yoke.strut([1.379*s,2.264,1.025*k],[1.316*s,3.342,-.724*k],.121,.145,STEEL);
      yoke.strut([1.316*s,3.342,-.724*k],[1.27*s,4.584,.392*k],.109,.134,ALLOY);
    }
    yoke.box(1.25*s,t-.629,0,.49,1.53,.935,STEEL);
    for(const [x1,x2,r,c] of [[1.01,1.5,.805,DARK],[1.49,1.77,.745,IVORY],
      [1.766,1.819,.62,ORANGE],[1.818,1.859,.484,BLACK]]){
      yoke.pipe([s*x1,t,0],[s*x2,t,0],r,c,hull,24);
    }
    for(let i=0;i<12;i++){
      const ang=i*PI/6, y=t+.67*Math.sin(ang), z=.67*Math.cos(ang);
      yoke.pipe([s*1.765,y,z],[s*1.805,y,z],.036,STEEL,hull,6);
    }
    yoke.box(0,2.03,1.223*s,2.286,.789,.137,STEEL);
    for(let j=0;j<5;j++)yoke.box(0,1.803+j*.119,1.298*s,1.908,.073,.09,BLACK);
    yoke.box(0,2.379,1.311*s,1.221,.043,.042,BLUE,lights);
  }
  yoke.finish();

  const dish=assembly(elevation);
  dish.pipe([-1.951,0,0],[1.951,0,0],.435,DARK,hull,24);
  for(const s of sides){
    dish.pipe([1.911*s,0,0],[2.025*s,0,0],.349,STEEL,hull,16);
    dish.box(2.033*s,.106,0,.037,.406,.089,ORANGE);
    dish.strut([.909*s,.069,0],[1.626*s,.913,0],.252,.255,IVORY);
  }
  ring(dish,-.354,.386,.819,STEEL);
  ring(dish,.376,.488,.897,ORANGE);
  ring(dish,.492,.685,.982,DARK);
  for(let i=0;i<12;i++){
    dish.local([0,0,0],rotation(0,i*PI/6),()=>{
      dish.box(0,.229,.806,.159,.472,.109,ALLOY);
    });
  }
  // Rear radial trusses carry the reflector's weight back to the hub.
  // The axial offset also clears the yoke at the lowest pointing angle.
  dish.local([0,1.526,0],rotation(0,homeYaw),()=>{
    reflector(dish,5.42,48);
    const node=(i,r,h)=>[Math.sin(i*PI/12)*r,h,Math.cos(i*PI/12)*r];
    for(let i=0;i<24;i++){
      const hub=node(i,.859,-.939), knee=node(i,3.28,-.284), rim=node(i,5.28,1.291);
      dish.pipe(hub,knee,.074,IVORY,hull,6);
      dish.pipe(knee,rim,.062,ALLOY,hull,6);
      dish.pipe(knee,node(i+1,3.28,-.284),.074,DARK,hull,6);
      dish.pipe(knee,node(i,3.28,.471),.046,IVORY,hull,6);
      dish.pipe(knee,node(i+1,3.28,.471),.035,STEEL,hull,5);
      dish.pipe(knee,node(i+1,4.327,.487),.038,IVORY,hull,5);
      dish.pipe(hub,node(i+1,3.28,-.284),.044,STEEL,hull,5);
      dish.pipe(node(i,2.149,-.588),node(i+1,2.149,-.588),.045,i%6===0?ORANGE:ALLOY,hull,6);
    }
  });
  dish.finish();
}

// Tessellated metallic parabolic skin, exposed rear truss and feed support.
// The parabola's axis is local Y. Its focus lies at r²/(4h).
function reflector(a,r,n){
  const {put,pipe}=a;
  const h=.291*r, focus=r*r/(4*h);
  const ring=(j,t,offset=0)=>[Math.sin(2*PI*j/n)*r*t,h*t*t+offset,Math.cos(2*PI*j/n)*r*t];
  const profile=[];
  for(let i=0;i<=10;i++)profile.push(new THREE.Vector2(r*i/10,h*(i/10)**2));
  const rear=new THREE.LatheGeometry(profile,n);
  const face=new THREE.LatheGeometry(profile.reverse(),n);
  put(rear,new THREE.Matrix4().makeTranslation(0,-r*.018,0),STEEL);
  put(face,new THREE.Matrix4(),SNOW);
  rear.dispose();face.dispose();
  for(let j=0;j<n;j++){
    pipe(ring(j,1,-.008*r),ring(j+1,1,-.008*r),.021*r,j%(n/4)<2?ORANGE:ALLOY,hull,6);
    if(j%2===0){
      pipe(ring(j,.974,-.029*r),ring(j+2,.974,-.029*r),.018*r,DARK,hull,6);
      pipe(ring(j,.11,-.151*r),ring(j,.974,-.029*r),r*.013,IVORY,hull,5);
      pipe(ring(j,.606,-.094*r),ring(j+2,.606,-.094*r),r*.012,IVORY,hull,5);
      for(let k=0;k<4;k++)pipe(ring(j,k/4,.002*r),ring(j,(k+1)/4,.002*r),r*.0027,ALLOY,hull,4);
    }
    if(j%(n/4)===0){
      pipe(ring(j,.897),[0,focus,0],.015*r,BLACK);
      pipe(ring(j,.881),ring(j,1,.004*r),.028*r,ORANGE);
    }
  }
  pipe([0,-.212*r,0],[0,.036*r,0],.14*r,DARK,hull,16);
  pipe([0,.034*r,0],[0,.069*r,0],.082*r,STEEL,hull,16);
  pipe([0,focus-.17*r,0],[0,focus+.11*r,0],.076*r,IVORY,hull,16);
  pipe([0,focus-.117*r,0],[0,focus-.057*r,0],.08*r,ORANGE,hull,16);
  pipe([0,focus-.207*r,0],[0,focus-.147*r,0],.095*r,BLACK,hull,16);
  pipe([0,focus+.11*r,0],[0,focus+.146*r,0],.033*r,0xff6726,lights);
}

// Interlocking regolith shields with an outward-facing sliding carriage.
// Gate leaves move on the outer rail. The posts are outside the 12 m lane.
export function makePerimeter(type){
  const root=new THREE.Group(), a=assembly(root), atlas=markings(type);
  const {box,local,pipe,panel,strut,profile}=a;
  const stripe=type==='clock'?0xe0a34a:0x4289ad;
  const lamps=new THREE.MeshBasicMaterial({color:ORANGE,toneMapped:false});
  const beacons=new THREE.MeshBasicMaterial({toneMapped:false});
  beacons.name='Yard perimeter beacons';
  lamps.name='Vehicle gate signal';
  root.name='Dust shield / '+type;
  function run(x,z,angle,span,count){
    local([x,0,z],rotation(0,angle),()=>{
      const w=span/count;
      box(0,1.956,0,span,4.58,.336,DARK);
      box(0,.359,0,span,1.089,.623,STEEL);
      box(0,4.261,0,span,.183,.654,BLACK);
      box(0,4.407,0,span,.124,.522,IVORY);
      for(let i=0;i<count;i++){
        const m=(i+.5)*w-span/2;
        box(m,2.41,0,w-.189,3.344,.416,i%3?ALLOY:IVORY);
        box(m,3.853,0,w-.174,.218,.462,stripe);
        for(const face of sides){
          box(m,1.12,.227*face,w-.322,.23,.063,DARK);
          box(m,2.861,.217*face,w-.812,.067,.062,STEEL);
          for(const d of sides){
            const px=m+(w*.5-.49)*d;
            strut([px,.991,.285*face],[px-d*.84,3.749,.241*face],.135,.141,STEEL);
          }
          if(i%2===0)panel(m,2.178,.232*face,1.05,.197,rects.ventCode,atlas,rotation(0,face<0?PI:0));
        }
      }
      for(let i=0;i<=count;i++){
        if(z===31 && i===(x>0?0:count))continue;
        const px=i*w-span/2;
        box(px,2.058,0,.331,4.718,.619,BLACK);
        box(px,.36,0,.764,1.246,.767,STEEL);
        box(px,3.859,0,.38,.526,.724,ORANGE);
        if(i%2===0){
          box(px,4.524,0,.431,.283,.442,STEEL);
          box(px,4.729,0,.263,.194,.282,0xffffff,beacons);
        }
      }
    });
  }
  run(0,-43,PI,66,10);
  for(const s of sides){
    run(s*33,-6,s*PI/2,74,11);
    run(s*19.5,31,0,27,4);
  }

  const moving=[];
  for(const s of sides){
    const x=s*6.694;
    box(x,2.538,31.11,1.281,5.66,1.756,DARK);
    box(x,2.673,32.08,1.152,5.521,.228,IVORY);
    box(x,2.673,30.12,1.152,5.521,.228,IVORY);
    for(const face of sides){
      const z=31.106+face*1.14;
      box(x,1.594,z,.968,2.841,.102,BLACK);
      panel(x,1.588,z+face*.062,2.611,.612,rects.stripe,atlas,
        rotation(0,face<0?PI:0,PI/2));
      box(x,3.671,z,.876,.807,.157,BLACK);
      for(let i=-1;i<=1;i++){
        box(x,3.671+.193*i,z+face*.098,.689,.108,.053,0xffffff,lamps);
        box(x,3.735+.193*i,z+face*.154,.706,.033,.176,STEEL);
      }
      box(x,4.824,z,.692,.653,.184,STEEL);
      panel(x,4.824,z+face*.105,.608,.308,rects.vent,atlas,rotation(0,face<0?PI:0));
      for(const q of sides){
        const u=x+q*.493;
        box(u,3.71,z,.103,1.201,.177,STEEL);
        for(const y of [3.218,3.703,4.166])stud(a,u,y,z+face*.091,.041,BLACK,face<0);
      }
      const mx=x+s*.518, mz=31+face*1.298;
      // Outboard drive motor, two dust caps and a flexible supply line.
      pipe([mx,5.544,mz-face*.236],[mx,5.544,mz+face*.063],.462,STEEL,hull,14);
      pipe([mx,5.544,mz+face*.052],[mx,5.544,mz+face*.133],.357,DARK,hull,12);
      pipe([mx,5.544,mz+face*.121],[mx,5.544,mz+face*.208],.195,ALLOY,hull,10);
      hose(a,[[mx,5.391,mz],[mx+s*.427,4.895,mz],[mx+s*.516,4.222,mz],[mx+s*.301,3.751,mz],[mx,3.911,mz]],.069,BLACK);
    }
    pipe([x,6.825,31],[x,6.864,31],.156,BLACK);
    pipe([x,5.447,31],[x,7.193,31],.083,STEEL);
    pipe([x,7.152,31],[x,7.652,31],.152,0xffffff,lamps);
    box(x,5.543,31,1.626,.757,2.468,BLACK);
    // The rails in front of each side wall hold a retracted gate leaf.
    box(s*9.445,.156,31.674,6.398,.317,.543,DARK);
    box(s*9.445,4.402,31.66,6.398,.355,.575,STEEL);
    const leaf=new THREE.Group();
    root.add(leaf); moving.push(leaf);
    const l=assembly(leaf);
    leaf.position.z=31.69;
    l.box(0,2.193,0,6.19,4.401,.202,BLACK);
    for(let i=0;i<3;i++){
      const px=2.018*(i-1);
      l.box(px,2.21,0,1.946,3.948,.251,i===1?ALLOY:IVORY);
      l.box(px,2.32,0,1.938,1.466,.273,DARK);
      l.box(px,3.681,0,1.945,.283,.276,stripe);
      for(const face of sides){
        l.panel(px,.65,.15*face,1.852,.38,rects.stripe,atlas,rotation(0,face<0?PI:0));
        for(const v of sides){
          l.box(px-s*.022,2.321+v*.159,.151*face,.551,.083,.021,ORANGE,hull,rotation(0,0,-s*v*.741));
          const u=px+v*.812;
          l.box(u,2.319,.153*face,.147,1.223,.05,STEEL);
          l.box(u,2.319,.182*face,.077,.733,.013,BLACK);
          for(const y of [1.814,2.814])stud(l,u,y,.181*face,.046,BLACK,face<0);
          for(const y of [1.311,3.243,3.974])stud(l,u,y,.128*face,.042,STEEL,face<0);
        }
        l.box(px,1.146,.137*face,1.852,.063,.039,STEEL);
        l.panel(px,3.291,.132*face,.785,.164,rects.ventCode,atlas,rotation(0,face<0?PI:0));
      }
      for(const q of sides){
        l.box(px+q*.71,4.541,0,.225,.546,.139,STEEL);
        l.pipe([px+q*.71,4.833,-.134],[px+q*.71,4.833,.134],.189,DARK,hull,12);
        l.pipe([px+q*.71,4.833,-.15],[px+q*.71,4.833,.15],.103,ALLOY,hull,8);
      }
    }
    l.box(-s*2.985,2.175,0,.18,4.351,.388,BLACK);
    l.box(-s*2.983,2.168,0,.064,3.888,.408,0xffffff,lamps);
    l.finish();
  }
  box(0,5.578,31,12.48,.593,1.54,STEEL);
  box(0,4.587,31.693,24.874,.172,.412,STEEL);
  box(0,5.114,31.693,24.874,.221,.434,DARK);
  for(const s of sides){
    for(let i=0;i<3;i++)box(s*(4.177+i*.498),5.259,30.867,.342,.046,.723,0xffffff,lamps);
    for(const x of [8.669,11.92]){
      box(s*x,4.715,31.445,.294,1.136,.496,DARK);
      strut([x*s,4.985,31.681],[(x-.684)*s,4.167,31.313],.133,.144,STEEL);
    }
  }
  // Braced overhead drive rail, with a small vehicle clearance placard.
  for(const s of sides){
    const z=31+s*.528;
    box(0,6.591,z,12.841,.148,.147,STEEL);
    for(let j=0;j<14;j++){
      const x=(j-7)*.907;
      strut([x,j%2?6.59:5.855,z],[x+.907,j%2?5.855:6.59,z],.091,.083,DARK);
    }
    box(0,5.827,31+s*.816,2.91,.713,.156,BLACK);
    panel(0,5.83,31+s*.901,2.774,.606,rects.gate,atlas,rotation(0,s<0?PI:0));
  }
  a.finish();
  let powered=true,restarted=true,progress=0;
  wallLight(beacons.color,powered,restarted,0);
  const refresh=()=>{
    if(!powered)lamps.color.setHex(0);
    else if(progress>0&&progress<1)lamps.color.setHex(warningColor(progress,doorTime.yardGate));
    else if(!restarted)lamps.color.copy(beacons.color);
    else lamps.color.setHex(progress===1?0x64ffd5:0xff6328);
  };
  root.userData.setPower=(live=true,normal=true,t=0)=>{
    if(powered===live&&restarted===normal&&(!live||normal))return;
    powered=live;restarted=normal;
    wallLight(beacons.color,live,normal,t);
    refresh();
  };
  root.userData.setOpen=fraction=>{
    progress=fraction;
    const q=doorTravel(fraction);
    moving.forEach((leaf,i)=>{leaf.position.x=sides[i]*(3.09+6.111*q);});
    refresh();
  };
  root.userData.setOpen(0);
  return root;
}

// The outlying stations have different plans. These X/Z outlines run from
// the front port clockwise. A shared pressure joint fits the same EVA lock.
const plans={
  seismic:{h:5.95,paint:0xce8031,skin:0x87859a,line:0xffcf71,
    path:[[-6.44,0],[6.44,0],[13.05,-5.21],[13.05,-19.37],[7.35,-25.91],[-7.35,-25.91],[-13.05,-19.37],[-13.05,-5.21]]},
  pump:{h:6.43,paint:0x107f77,skin:0xbbd0ca,line:0x6fffd9,
    path:[[-10.2,0],[10.2,0],[16.23,-4.68],[16.23,-21.15],[14.26,-22.68],[-14.26,-22.68],[-16.23,-21.15],[-16.23,-4.68]]},
  refuge:{h:6.22,paint:0xb4382a,skin:0xe9decb,line:0xffb98e,
    path:[[-6.93,0],[6.93,0],[6.93,-11.21],[12.26,-15.88],[12.26,-26.63],[10.03,-28.88],[-7.5,-28.88],[-7.5,-21.98],[-12.26,-17.19],[-12.26,-6.45]]},
  relay:{h:6.68,paint:0xb34526,skin:0xd0cbbd,line:0xffa56a,
    path:[[-9.52,0],[9.52,0],[14.23,-4.5],[14.23,-24.653],[12.754,-26.73],[-12.754,-26.73],[-14.23,-24.653],[-14.23,-4.5]]},
  control:{h:5.627,paint:0x226986,skin:0x9baeb4,line:0x69ebff,
    path:[[-8.5,0],[8.5,0],[17.718,-5.62],[17.718,-19.66],[15.71,-21.718],[-15.71,-21.718],[-17.718,-19.66],[-17.718,-5.62]]},
  ice:{h:6.24,paint:0x247cbe,skin:0xdee6e7,line:0x89e4ff,
    path:[[-11.2,0],[11.2,0],[12.704,-1.856],[12.704,-30.717],[-12.704,-30.717],[-12.704,-1.856]]},
  clock:{h:6.107,paint:0xbd8730,skin:0xe4dfcc,line:0xffdd8b,
    path:[[-6.426,0],[6.426,0],[10.707,-4.314],[10.707,-14.013],[5.25,-18.719],[-5.25,-18.719],[-10.707,-14.013],[-10.707,-4.314]]}
};
export const stationOutline=type=>plans[type]?.path;
function plate(a,points,y,thickness,color){
  a.local([0,y,0],rotation(-PI/2),()=>a.profile(points.map(([x,z])=>[x,-z]),0,thickness,color));
}
function facets(a,path,fn){
  for(let i=0;i<path.length;i++){
    const [x,z]=path[i],[u,v]=path[(i+1)%path.length];
    const length=Math.hypot(u-x,v-z);
    a.local([(x+u)/2,0,(v+z)/2],rotation(0,-Math.atan2(v-z,u-x)),()=>fn(length,i));
  }
}
function pressureHull(a,atlas,status,type){
  const {box,strut,pipe,local,panel,profile}=a;
  const {path,h,skin,paint,line}=plans[type], bridge=type==='control', cryo=type==='ice', timing=type==='clock';
  plate(a,path,h-.182,.182,skin);
  facets(a,path,(w,index)=>{
    if(index===0)return;
    box(0,h*.5-.142,0,w+.041,h+.351,.134,DARK);
    box(0,.132,.021,w,.949,.34,STEEL);
    box(0,h-.344,.051,w,.322,.331,BLACK);
    box(0,h-.135,.091,w,.162,.322,skin);
    const count=Math.max(1,Math.round(w/(timing?3.19:3.98))),bay=w/count;
    for(let j=0;j<count;j++){
      const x=(j+.5)*bay-w/2;
      box(x,h*.504,.081,bay-.108,h-1.092,.108,bridge?0x253944:skin);
      box(x,1.084,.151,bay-.133,.461,.112,paint);
      box(x,1.58,.152,bay-.161,.169,.115,STEEL);
      const mid=h*.569;
      const recess=cryo || !bridge && (j+index)%3===0;
      if(recess){
        box(x,mid,.153,bay*.854,1.79,.101,BLACK);
        panel(x,mid,.209,bay*.798,1.653,rects.vent,atlas);
      }else{
        box(x,mid,.154,bay-.31,1.81,.117,bridge?0x0d1f2a:DARK);
        box(x,mid+.633,.219,bay-.549,.101,.035,line,lights);
        a.wash(x,mid+.633,.239,bay-.228,2.51);
        box(x,mid+.369,.215,bay-.666,.176,.012,0x385565);
        box(x,mid-.11,.229,.111,1.624,.057,STEEL);
      }
      if(j%2===0 && bay>2.43)panel(x,h-1.051,.152,bay*.291,.207,rects.ventCode,atlas);
      const r=x-bay/2+.102;
      if(bridge || !timing && j%2===1){
        strut([r,.699,.173],[r+bay*.34,h-.566,.173],.286,.185,skin);
        strut([r+bay*.34,h-.566,.173],[r+bay*.576,h-.549,.173],.31,.186,ALLOY);
      }else{
        box(r,h*.49,.154,.249,h-.603,.203,STEEL);
        box(r,h*.56,.244,.143,h-.978,.077,skin);
        box(r,h-.943,.221,.279,.225,.126,paint);
      }
    }
    box(0,h-.529,.196,w-.139,.131,.081,line,lights);
    a.wash(0,h-.529,.239,w+.41,3.71);
  });
  const width=path[1][0], wing=width-2.402;
  const lintel=cryo?3.397:3;
  box(0,(h+lintel)/2,.083,width*2,h-lintel,.153,BLACK);
  if(cryo)box((5.05-width)/2,3.2,.078,width+5.05,.404,.144,STEEL);
  const signY=4.54;
  box(0,signY,.182,2.712,.544,.126,0x101920);
  panel(0,signY,.255,2.596,.391,rects.station,atlas);
  box(0,5.026,.188,.784,.041,.181,0xffffff,status);
  box(0,h-.136,.168,width*2,.328,.318,skin);
  for(const s of sides){
    if(cryo && s===1){
      serviceBreach(a,atlas);
      continue;
    }
    const x=(width+2.382)/2*s;
    box((width+1.44)*.5*s,1.374,.078,width-1.44,3.277,.144,DARK);
    box(x,.468,.161,wing,1.343,.243,STEEL);
    box(x,.876,.292,wing,.292,.127,paint);
    for(let k=-2;k<=2;k++)box(x+k*wing*.184,.366,.304,wing*.142,.492,.088,DARK);
    const dx=(wing-.141)*.5;
    profile([[x-dx,1.07],[x+dx,1.07],[x+dx,h-.773],[x+dx-.524,h-.334],[x-dx+.48,h-.334],[x-dx,h-.765]],.166,.076,skin);
    box(x,4.486,.261,wing-.164,.209,.128,DARK);
    box(x,4.478,.338,wing-.648,.121,.048,line,lights);
    a.wash(x,4.478,.364,wing+.25,4.46);
    box(width*s,2.078,.163,.219,4.667,.241,BLACK);
    box(width*s,3.094,.306,.218,.753,.087,paint);
    if(s<0){
      box(x,2.771,.262,2.883,2.876,.081,STEEL);
      panel(x,2.765,.312,2.749,2.749,rects.plate,atlas);
      serviceValve(a,x,2.765,.312);
      if(wing>5.13)for(const f of sides)for(let i=0;i<3;i++){
        const px=x+f*(1.727+i*.286);
        pipe([px,1.182,.321],[px,4.164,.321],.106,i===1?paint:STEEL);
        for(const y of [1.431,3.774])box(px,y,.324,.225,.144,.239,BLACK);
      }
    }else{
      const ww=wing-.416;
      box(x,2.69,.276,ww,2.966,.11,BLACK);
      panel(x,3.676,.344,Math.min(2.177,ww-.215),.421,rects.badge,atlas);
      for(const k of sides){
        panel(x+ww*.242*k,2.328,.339,ww*.454,1.191,rects.vent,atlas);
        box(x+ww*.242*k,1.524,.341,ww*.403,.091,.042,0xffffff,status);
        a.wash(x+ww*.242*k,1.524,.364,ww*.49,2.39);
      }
    }
    strut([2.36*s,3.177,.275],[3.213*s,4.116,.275],.26,.273,paint);
    pipe([2.39*s,1.048,.158],[2.39*s,1.048,4.098],.048,GOLD);
    for(const z of [.412,1.965,3.881])box(2.353*s,.892,z,.151,.436,.116,BLACK);
    box(2.156*s,3.014,4.25,.231,.098,.065,cryo?0xff4229:line,lights);
  }
  if(type==='relay')relayDecks(a,atlas);
  if(bridge)commandWings(a,atlas);
  if(cryo)iceRig(a,atlas);
  if(timing)clockDome(a,atlas);
  if(type==='seismic')surveyLattice(a,atlas);
  if(type==='pump')airRecycling(a,atlas);
  if(type==='refuge')shaftHead(a,atlas);
}

// Three optical survey heads sight the outlying geophones. The masts
// sit over the broad part of the hexagonal deck, outside its isolation pit.
function surveyLattice(a,atlas){
  const {box,panel,strut,pipe,local}=a,paint=0xd58a2e;
  const core=[0,6.37,-12.43];
  pipe([0,5.81,core[2]],core,3.94,DARK,hull,32);
  pipe(core,[0,6.66,core[2]],3.56,paint,hull,32);
  pipe([0,6.66,core[2]],[0,7.87,core[2]],2.74,STEEL,hull,32);
  for(let k=0;k<16;k++)local(core,rotation(0,k*PI/8),()=>{
    box(0,.69,2.77,.72,1.03,.32,IVORY);
    box(0,1.26,2.74,.66,.081,.38,0xffcb67,lights);
  });
  for(const [x,z,height] of [[-8.44,-8.63,7.42],[8.44,-8.63,7.42],[0,-21.27,13.44]]){
    strut(core,[x,6.36,z],.92,.57,DARK);
    strut([0,6.71,-12.43],[x,6.7,z],.38,.19,paint);
    local([x,5.95,z],identity,()=>{
      const rise=height-.56;
      for(const [y,r,d,color] of [[.11,2.7,.38,DARK],[.45,2.34,.29,paint],[.81,1.97,.55,STEEL],
        [rise,.84,.45,BLACK],[rise+.38,1.211,.32,paint],[rise+.74,1.07,.46,SNOW]]){
        pipe([0,y-.5*d,0],[0,y+.5*d,0],r,color,hull,24);
      }
      for(let i=0;i<3;i++)local([0,0,0],rotation(0,i*PI*2/3),()=>{
        const count=Math.round(rise/1.65);
        const point=(j,s)=>{
          const h=j/count,d=1.48-h*.84;
          return [d*s*.86,1+(rise-1)*h,d*.5];
        };
        pipe(point(0,1),point(count,1),.151,IVORY);
        for(let j=0;j<count;j++){
          strut(point(j,-1),point(j,1),.107,.13,paint);
          pipe(point(j,j%2?1:-1),point(j+1,j%2?-1:1),.084,j%2?ALLOY:paint);
        }
        pipe([0,.15,2.415],[0,rise-.154,.54],.031,STEEL);
        box(0,.87,1.54,1.67,.76,.212,DARK);
        panel(0,.883,1.655,1.375,.388,rects.stripe,atlas);
      });
      local([0,rise+1.46,0],rotation(-.135,Math.sign(x)*.503),()=>{
        box(0,.09,0,1.55,1.23,1.95,STEEL);
        box(0,.74,0,1.75,.183,2.07,SNOW);
        for(const [p,r,d,col] of [[.93,.63,.48,DARK],[1.39,.66,.21,paint],[1.59,.56,.18,BLACK],[1.75,.38,.041,BLUE]]){
          pipe([0,.04,p],[0,.04,p+d],r,col,col===BLUE?lights:hull,20);
        }
        for(const s of sides){
          box(.94*s,0,0,.34,1.33,1.64,paint);
          pipe([s*.78,.01,0],[s*1.23,.01,0],.41,ALLOY,hull,12);
        }
      });
      pipe([0,rise+2.21,0],[0,rise+3.15,0],.069,ALLOY);
      pipe([0,rise+3.01,0],[0,rise+3.32,0],.137,0xff6944,lights);
    });
    for(const s of sides)pipe([x,5.95+height,z],[s*5.82,6.84,-13],.044,ALLOY);
  }
  for(const s of sides){
    local([s*3.9,6.08,-3.31],rotation(0,0,.217*s),()=>{
      box(0,.92,0,6.2,.28,4.51,DARK);
      panel(0,1.071,0,6.11,4.39,rects.pv,atlas,rotation(-PI/2));
      for(const d of sides)box(2.15*d,.27,0,.24,1.15,3.92,ALLOY);
    });
  }
}

// Three pressure vessels with dished end caps and a shared supply manifold.
function airRecycling(a,atlas){
  const {box,panel,strut,pipe,put}=a,green=0x12766f;
  for(let j=-1;j<=1;j++){
    const x=j*8.85,y=j?9.54:10.68,r=j?2.59:3.21;
    pipe([x,y,-18.64],[x,y,-5.17],r,IVORY,hull,36);
    for(const s of sides){
      const end=s>0?-5.17:-18.64;
      put(tankCap,transform(V(x,y,end),rotation(s*PI/2),V(r,1.69,r)),SNOW);
      pipe([x,y,end-.151],[x,y,end+.151],r+.115,green,hull,36);
      pipe([x,y,end+1.32*s],[x,y,end+1.94*s],.848,DARK,hull,20);
      pipe([x,y,end+1.95*s],[x,y,end+2.054*s],.677,green,hull,20);
      pipe([x,y,end+2.05*s],[x,y,end+2.08*s],.413,STEEL,hull,16);
      for(let i=0;i<8;i++){
        const u=x+.545*Math.cos(i*PI/4),v=y+.545*Math.sin(i*PI/4);
        pipe([u,v,end+1.98*s],[u,v,end+2.163*s],.092,IVORY,hull,6);
      }
    }
    for(const z of [-6.99,-11.93,-16.9]){
      box(x,6.66,z,r*2.29,.51,1.16,BLACK);
      pipe([x,y,z-.22],[x,y,z+.22],r+.132,STEEL,hull,36);
      pipe([x,y,z-.092],[x,y,z+.092],r+.151,green,hull,36);
      for(const s of sides){
        strut([x+s*r*.93,6.75,z],[x+s*r*.77,y-r*.44,z],.45,.64,DARK);
        box(x+s*r*.99,7.14,z,.26,.197,.74,0x7effe8,lights);
      }
    }
    hose(a,[[x,y,-3.14],[x,y,-2.71],[x,y-.54,-2.09],[x,7.28,-2.09],[x,6.98,-1.43]],.233,green);
    for(const s of sides){
      const h=y+r+.18;
      pipe([x+s*.554,h,-5.08],[x+s*.554,h,-18.575],.075,ALLOY);
      for(const z of [-5.14,-10,-14,-18.5])box(x+s*.554,h-.176,z,.129,.411,.215,DARK);
    }
  }
  pipe([-9.41,6.99,-1.342],[9.41,6.99,-1.342],.361,green,hull,16);
  for(let i=-5;i<=5;i++)pipe([i*1.778-.096,6.99,-1.342],[i*1.778+.096,6.99,-1.342],.441,ALLOY);
  for(const s of sides){
    const x=s*13.77;
    for(let j=0;j<6;j++){
      const z=-5.94-j*2.842;
      box(x,7.422,z,3.077,2.146,2.611,STEEL);
      box(x,8.576,z,3.2,.19,2.68,IVORY);
      panel(x,8.684,z,2.92,2.31,rects.vent,atlas,rotation(-PI/2));
      panel(x+1.552*s,7.43,z,2.379,1.812,rects.vent,atlas,rotation(0,s*PI/2));
    }
    hose(a,[[s*9,11.2,-8.4],[s*7.8,12.51,-8.4],[s*4,12.51,-8.4],[s*1.93,11.57,-8.4]],.359,STEEL);
  }
}

// The lift headframe stands over a circular receiver. Paired sheaves and
// descending cables explain the otherwise enclosed underground connection.
function shaftHead(a,atlas){
  const {box,panel,strut,pipe,put}=a,red=0xa83928;
  const z=-17.91;
  for(const [base,r,h,col] of [[6.16,5.38,.54,DARK],[6.65,4.76,2.83,IVORY],[6.87,4.91,.34,red],
    [8.061,4.799,.683,BLACK],[9.401,4.938,.31,red],[9.69,4.22,.21,ALLOY],[9.901,2.63,.18,SEAL]]){
    pipe([0,base,z],[0,base+h,z],r,col,hull,36);
  }
  for(let j=0;j<24;j++)a.local([0,0,z],rotation(0,j*PI/12),()=>{
    box(0,8.04,4.792,.213,2.753,.34,STEEL);
    box(.653,8.4,4.791,.817,.089,.118,j%3?BLUE:0xffa16d,lights,rotation(0,.134));
  });
  const rim=new THREE.TorusGeometry(1.874,.169,6,36);
  for(const s of sides){
    const x=s*1.64,y=17.94;
    for(const v of sides){
      const a=[5.69*s,6.19,z+v*6.37],b=[2.82*s,17.91,z+v*1.41];
      strut(a,b,.66,.74,red);
      strut([5.232*s,6.26,z+v*6.37],[2.37*s,17.91,z+v*1.41],.23,.46,IVORY);
      strut(b,[-b[0],b[1],b[2]],.39,.413,STEEL);
      for(let j=0;j<4;j++){
        const t=j/4,u=t+.25;
        const point=(w,f)=>[s*(5.69-2.87*w),6.19+11.72*w,z+f*(6.37-4.96*w)];
        strut(point(t,v),point(u,-v),.177,.196,ALLOY);
        strut(point(u,v),point(u,-v),.187,.203,DARK);
      }
    }
    for(const d of [-.29,.29])put(rim,transform(V(x+d,y,z),rotation(0,PI/2),V(1,1,1)),red);
    for(let j=0;j<10;j++)strut([x,y,z],[x,y+1.93*Math.sin(j*PI/5),z+1.93*Math.cos(j*PI/5)],.232,.127,STEEL);
    for(const v of sides)pipe([x,y,z+v*1.876],[x,9.776,z+v*1.876],.079,BLACK);
    pipe([x-.53,y,z],[x+.53,y,z],.42,IVORY,hull,16);
    box(s*2.73,18.24,z,1.393,1.487,3.613,IVORY);
    box(s*2.73,18.07,z+1.795,1.212,.562,.097,red);
    pipe([s*2.91,18.91,z],[s*2.91,20.51,z],.078,DARK);
    pipe([s*2.91,20.47,z],[s*2.91,20.81,z],.14,0xff5c41,lights);
  }
  pipe([-3.94,17.94,z],[3.94,17.94,z],.301,STEEL,hull,16);
  box(0,7.551,-5.69,9.89,2.96,7.78,IVORY);
  box(0,8.928,-5.69,10.13,.33,7.91,red);
  for(const s of sides){
    panel(s*3.109,7.503,-1.778,2.784,1.71,rects.vent,atlas);
    box(s*3.109,8.532,-1.75,2.731,.095,.12,0xffb390,lights);
    a.wash(s*3.109,8.532,-1.686,3.28,2.43);
  }
  box(0,7.546,-1.734,2.62,2.341,.235,BLACK);
  for(const y of [7.01,7.69])for(const s of sides)
    strut([0,y,-1.559],[s*.854,y+.466,-1.559],.25,.198,SNOW,lights);
}

function relayDecks(a,atlas){
  const {box,pipe,local,strut,panel}=a;
  // Two polygonal transfer decks below the lattice transmitter. The upper
  // deck carries the cable anchors and the mast revolves about the yard axis.
  local([0,0,-14],identity,()=>{
    const ring=(y,top,r,c,n=24)=>pipe([0,y,0],[0,top,0],r,c,hull,n);
    ring(6.631,7.192,12.278,DARK,12);
    ring(7.183,7.471,12.371,ORANGE,12);
    ring(7.453,10.134,11.636,BLACK,12);
    ring(10.11,10.419,12.103,IVORY,12);
    ring(10.39,11.144,10.446,STEEL,16);
    ring(11.134,11.606,9.113,IVORY,16);
    ring(11.576,12.042,8.621,DARK,16);
    for(let j=0;j<12;j++){
      local([0,0,0],rotation(0,(j+.5)*PI/6),()=>{
        box(0,7.832,11.176,5.73,.826,.514,IVORY);
        box(0,8.911,11.263,5.682,1.252,.165,0x202f3b);
        box(0,9.491,11.341,5.474,.072,.061,0xfddba9,lights);
        a.wash(0,9.491,11.379,5.98,2.71);
        box(0,9.851,11.151,5.846,.517,.708,ALLOY);
        for(let k=-1;k<=1;k++)box(k*1.433,8.914,11.386,.126,1.446,.133,STEEL);
        for(const s of sides){
          strut([s*2.855,7.208,11.811],[s*2.528,10.337,11.469],.364,.474,IVORY);
          box(2.716*s,8.137,11.724,.413,.427,.526,0xb64d2f);
          box(s*2.265,10.997,9.736,.085,1.276,.096,STEEL);
        }
        box(0,11.557,9.736,4.725,.079,.089,ORANGE);
        if(j%3===1)panel(0,7.828,11.452,1.317,.244,rects.ventCode,atlas);
      });
    }
    for(const x of sides)for(const z of sides){
      const px=10.431*x,pz=9.59*z;
      box(px,8.115,pz,1.558,3.098,1.656,STEEL);
      box(px,9.644,pz,1.814,.368,1.885,ORANGE);
      strut([px,8.138,pz],[x*6.341,11.911,z*5.773],.989,1.011,IVORY);
      strut([px,9.514,pz],[px,11.886,pz],.74,.741,DARK);
    }
  });
  local([0,6.115,-1.484],identity,()=>buildMast(a));
}

function commandWings(a,atlas){
  const {box,local,panel,strut,pipe}=a;
  const bridge=[[-8.681,-13.039],[8.681,-13.039],[12.628,-15.319],[12.628,-18.642],
    [10.015,-20.281],[-10.015,-20.281],[-12.628,-18.642],[-12.628,-15.319]];
  plate(a,bridge,5.551,.878,DARK);
  plate(a,bridge,6.409,1.964,0x112433);
  plate(a,bridge.map(([x,z])=>[x*1.047,(z+16.66)*1.094-16.66]),8.369,.459,IVORY);
  facets(a,bridge,w=>{
    const n=Math.max(1,Math.round(w/2.213));
    for(let i=0;i<n;i++){
      const x=(i+.5)*w/n-w*.5;
      box(x,7.429,.062,w/n-.12,1.72,.114,0x284558);
      box(x,8.044,.153,w/n-.291,.08,.062,BLUE,lights);
      a.wash(x,8.044,.189,w/n-.037,2.42);
      strut([x-w/n*.5,6.382,.159],[x-w/n*.5,8.409,.407],.141,.272,STEEL);
    }
    box(0,6.333,.179,w,.178,.285,0x4194ac);
  });
  for(const s of sides){
    // Outrigger beams taper towards the front corners. The dish sweep and
    // camera's line of sight on the centerline stay clear.
    const x=s*15.871;
    box(x,5.981,-12.276,2.826,.802,12.897,STEEL);
    box(x,6.466,-12.319,2.784,.184,13.062,IVORY);
    for(let i=0;i<4;i++){
      const z=-7.727-i*3.028;
      panel(x,6.574,z,2.363,2.656,rects.vent,atlas,rotation(-PI/2));
      box(x,6.581,z+1.367,2.602,.128,.173,DARK);
    }
    for(let j=0;j<3;j++){
      const px=s*(10.245+j*2.886),z=-1.167-j*1.762;
      strut([px,.133,-.041],[px,5.548,z],.725,.681,STEEL);
      strut([px,.183,.218],[px,5.573,z+.229],.596,.412,IVORY);
      strut([px,1.182,.08],[px,1.791,z+.104],.278,.262,DARK);
      box(px,.152,-.202,1.453,.781,1.391,BLACK);
      box(px,.351,.471,.985,.117,.063,BLUE,lights);
      box(px,5.727,z-.258,1.053,.532,1.846,0x20657c);
      panel(px,5.744,z+.676,.854,.18,rects.stripe,atlas);
    }
    const ax=s*13.865;
    pipe([ax,5.514,-19.491],[ax,s===1?10.342:14.119,-19.491],.119,ALLOY);
    for(let i=0;i<4;i++)box(ax,8.082+i*.527,-19.491,2.324-i*.475,.097,.126,DARK);
    const y=s===1?10.22:13.98;
    pipe([ax,y,-19.491],[ax,y+.347,-19.491],.144,0xff7422,lights);
    for(let k=0;k<4;k++){
      const px=(k*1.099+4.141)*s;
      box(px,9.213,-17.168,.97,.821,4.226,k%2?ALLOY:STEEL);
      box(px,9.563,-17.222,.995,.207,4.343,IVORY);
      panel(px,9.215,-15.046,.742,.388,rects.vent,atlas);
    }
  }
}

function iceRig(a,atlas){
  const {box,strut,pipe,local,panel}=a;
  const cold=0x459add, fault=0xff6236;
  // Pressurized cryogenic vessels and the paired return manifold.
  for(const s of sides){
    for(let j=0;j<4;j++){
      const x=9.311*s,z=-4.984-j*6.648;
      box(x,6.479,z,4.759,.631,4.736,DARK);
      pipe([x,6.713,z],[x,11.614,z],1.891,IVORY,hull,20);
      for(const [y,r,c] of [[7.32,1.956,STEEL],[8.384,1.963,cold],[10.912,1.952,cold],[11.616,1.937,ALLOY]])
        pipe([x,y,z],[x,y+.371,z],r,c,hull,20);
      a.put(tankCap,transform(V(x,11.963,z),identity,V(1.891,.461,1.891)),ALLOY);
      pipe([x,12.223,z],[x,12.602,z],.612,DARK,hull,14);
      box(x,9.744,z+1.828,2.282,.913,.238,BLACK);
      panel(x,9.749,z+1.961,2.186,.483,rects.badge,atlas);
      pipe([x,12.42,z],[x-s*3.132,12.42,z],.261,cold,hull,10);
      for(const v of sides)pipe([x+v*1.447,6.754,z+1.465],[x+v*1.447,11.609,z+1.465],.103,STEEL);
    }
    const rx=s*6.184;
    pipe([rx,12.419,-4.75],[rx,12.419,-26.032],.351,STEEL,hull,10);
    for(const z of [-5.936,-12.186,-18.848,-25.467]){
      box(rx,9.123,z,.286,5.981,.439,DARK);
      pipe([rx,12.419,z-.15],[rx,12.419,z+.15],.431,ORANGE,hull,10);
    }
    pipe([rx,6.218,-25.684],[rx,12.419,-25.684],.338,IVORY);
    box(8.766*s,6.721,-1.751,1.29,1.342,1.131,BLACK);
    box(8.766*s,7.467,-1.751,1.048,.297,.851,fault,lights);
  }
  // A-frame wellhead, cable sheaves and travelling hoist.
  local([0,6.187,-15.5],identity,()=>{
    box(0,.345,0,10.824,.722,11.697,DARK);
    const leg=(sx,sz,y)=>[sx*(4.561-.172*y),y,sz*(4.63-.176*y)];
    for(const sx of sides)for(const sz of sides){
      strut(leg(sx,sz,.51),leg(sx,sz,18.38),.569,.561,IVORY);
      for(let i=0;i<5;i++){
        const low=i*3.475+.836,high=low+3.475;
        strut(leg(sx,sz,low),leg(-sx,sz,high),.177,.188,STEEL);
        strut(leg(sx,sz,low),leg(sx,-sz,high),.177,.188,STEEL);
        if(sz===1)strut(leg(sx,sz,high),leg(sx,-sz,high),.296,.33,cold);
        if(sx===1)strut(leg(sx,sz,high),leg(-sx,sz,high),.296,.329,cold);
        strut(leg(sx,sz,low),leg(sx,sz,low+.799),.609,.606,ORANGE);
      }
    }
    pipe([0,.518,0],[0,16.137,0],.768,DARK,hull,16);
    for(let i=0;i<8;i++)pipe([0,1.06+i*1.805,0],[0,1.477+i*1.805,0],.949,ORANGE,hull,12);
    box(0,18.689,0,5.234,1.07,4.574,cold);
    box(0,19.794,0,4.003,1.662,3.25,IVORY);
    panel(0,19.852,1.646,3.664,.731,rects.ventCode,atlas);
    for(const s of sides){
      pipe([1.328*s,19.754,0],[2.744*s,19.754,0],1.021,STEEL,hull,18);
      pipe([2.719*s,19.754,0],[2.861*s,19.754,0],.535,ORANGE,hull,14);
      pipe([1.13*s,19.212,0],[1.13*s,21.514,0],.092,BLACK);
      pipe([1.13*s,21.498,0],[1.13*s,21.918,0],.148,fault,lights);
      pipe([2.083*s,19.618,1.017],[3.428*s,.344,4.664],.047,DARK);
      pipe([2.083*s,19.618,-1.017],[3.428*s,.344,-4.664],.047,DARK);
    }
  });
  for(let i=-1;i<=1;i++){
    const x=i*2.647;
    box(x,7.019,-3.238,2.496,1.671,4.395,STEEL);
    panel(x,7.111,-1.028,2.059,1.037,rects.vent,atlas);
    box(x,7.957,-3.239,2.594,.236,4.469,IVORY);
  }
}

const goldFoil=new THREE.MeshStandardMaterial({vertexColors:true,metalness:.36,roughness:.39,flatShading:true,emissive:0x361f06});
function clockDome(a,atlas){
  const {box,pipe,local,panel,put}=a;
  const brass=0xd8a455;
  local([0,0,-9.526],identity,()=>{
    const ring=(y,h,r,c)=>pipe([0,y,0],[0,y+h,0],r,c,hull,36);
    ring(6.076,.496,8.628,DARK);
    ring(6.557,.212,8.811,brass);
    ring(6.757,1.648,8.019,IVORY);
    ring(7.146,.839,8.085,BLACK);
    ring(8.383,.561,8.388,ALLOY);
    ring(8.906,.285,7.961,brass);
    for(let j=0;j<24;j++){
      local([0,0,0],rotation(0,j*PI/12),()=>{
        box(0,7.602,8.107,.234,1.824,.313,IVORY);
        box(1.006,7.669,8.081,1.468,.059,.075,0xffde82,lights,rotation(0,.131));
        a.wash(1.006,7.669,8.125,1.91,1.64,rotation(0,.131));
        if(j%3===0){
          box(0,7.692,8.288,.466,.65,.242,brass);
          box(0,7.643,8.439,.236,.313,.119,0xffdc88,lights);
        }
      });
    }
    // Stagger adjacent latitude rings. Individual foil panels stop short
    // of each joint to reveal the continuous dark backing radome beneath.
    const backing=new THREE.SphereGeometry(7.584,48,14,0,PI*2,0,PI*.5);
    put(backing,new THREE.Matrix4().makeTranslation(0,9.125,0),0x5c3d1b);
    const slices=24,rows=7;
    const vertex=(i,j)=>{
      const az=(i+(j%2)*.5)*PI*2/slices,e=j*PI*.5/rows;
      return V(Math.sin(az)*Math.cos(e)*7.731,9.125+Math.sin(e)*7.731,Math.cos(az)*Math.cos(e)*7.731);
    };
    const positions=[],colors=[];
    function face(a,b,c,shade){
      const center=a.clone().add(b).add(c).multiplyScalar(1/3);
      const color=new THREE.Color([0xfac366,0xe4a548,0xd99d41,0xffcd74,0xecad50][shade%5]);
      for(const p of [a,b,c]){
        const v=p.clone().lerp(center,.027);
        positions.push(v.x,v.y,v.z);
        colors.push(color.r,color.g,color.b);
      }
    }
    for(let j=0;j<rows;j++)for(let i=0;i<slices;i++){
      const u=i+j%2;
      face(vertex(i,j),vertex(i+1,j),vertex(u,j+1),i*2+j*3);
      if(j<rows-1)face(vertex(i+1,j),vertex(u+1,j+1),vertex(u,j+1),i*3+j);
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.computeVertexNormals();
    // The foil has its own vertex colors rather than the batch tint.
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    put(geo,new THREE.Matrix4(),0xffffff,goldFoil);
    for(const s of sides){
      const x=s*9.371;
      box(x,6.597,0,1.227,1.37,5.334,DARK);
      for(let j=0;j<3;j++){
        const z=(j-1)*1.663;
        pipe([x,7.277,z],[x,9.056,z],.57,IVORY,hull,12);
        pipe([x,8.588,z],[x,8.901,z],.603,brass,hull,12);
        pipe([x,9.048,z],[x,11.392-j*.489,z],.071,STEEL);
      }
      panel(x,6.67,2.698,1.077,.514,rects.vent,atlas);
    }
  });
}

// Smooth pipe bends and cable slack. Geometry is baked into the hull batch,
// including the fittings at either end, so individual hoses cost no draws.
function hose(a,points,r,color,segments=12,material=hull){
  const path=new THREE.CatmullRomCurve3(points.map(p=>V(...p)));
  const tube=new THREE.TubeGeometry(path,segments,r,r>.07?8:5,false);
  a.put(tube,new THREE.Matrix4(),color,material);
  tube.dispose();
}

// The east service deck was exposed to vacuum when its roller shutter tore
// off the rails. No pressure cycle or keyed interaction is possible here.
function serviceBreach(a,atlas){
  const {box,panel,profile,local,strut,pipe}=a;
  const blue=0x507d98, emitter=0x7ce3ce, amber=0xff9143;
  box(3.245,1.292,.074,3.61,3.421,.147,DARK);
  box(9.475,1.483,.074,3.45,3.857,.149,STEEL);
  // A buckled shutter housing on the east cheek of the opening.
  box(9.63,2.721,.199,2.91,5.166,.104,DARK);
  for(let j=0;j<5;j++){
    const y=.664+j*.94;
    box(9.671,y,.284,2.727,.899,.103,j===2?blue:ALLOY,lining,rotation(0,0,j===1?.041:-.012));
    for(const x of [8.57,10.76])pipe([x,y,.299],[x,y,.396],.059,BLACK,hull,6);
  }
  for(const x of [8.41,10.94])strut([x,.339,.306],[x-.092,5.11,.311],.115,.085,DARK);
  for(const x of [9.034,9.856,10.658])panel(x,3.483,.344,.738,.704,rects.vent,atlas);
  panel(9.68,2.522,.365,2.194,.293,rects.stripe,atlas);
  profile([[8.57,4.922],[9.45,4.34],[9.66,4.412],[10.116,4.254],[9.72,4.06],[10.49,3.897],[9.818,3.965],[10.039,4.336],[9.228,4.546]],.35,.026,SEAL);
  hose(a,[[8.32,4.87,.316],[8.522,3.298,.502],[9.785,2.958,.48],[10.628,1.735,.489],[10.374,1.349,.47]],.061,BLACK);
  hose(a,[[8.382,4.812,.352],[8.99,3.582,.449],[9.744,3.52,.441],[10.398,3.032,.439]],.032,ORANGE);
  profile([[2.389,.294],[4.978,.294],[4.978,5.704],[4.57,5.911],[2.389,5.911]],.147,.094,ALLOY);
  box(3.464,2.426,.257,1.795,2.758,.066,BLACK);
  panel(3.461,2.572,.296,1.621,1.167,rects.vent,atlas);
  panel(3.461,1.513,.298,1.496,.23,rects.caution,atlas);
  pipe([2.396,1.048,.148],[2.396,1.048,4.114],.044,STEEL);
  for(const z of [.399,1.97,3.81])box(2.35,.883,z,.154,.399,.124,BLACK);
  collapsedGallery(a,atlas);
  local([6.4,0,0],identity,()=>{
    for(const s of sides){
      box(s*1.563,1.662,.225,.403,3.469,.428,DARK);
      box(s*1.468,1.601,.43,.216,3.323,.102,STEEL);
      for(const y of [.572,1.574,2.592]){
        box(s*1.51,y,.477,.2,.884,.015,BLACK);
        box(s*1.501,y,.492,.074,.811,.029,emitter,lights);
      }
      for(const y of [.676,2.61])panel(1.703*s,y,.446,.902,.121,rects.stripe,atlas,rotation(0,0,PI/2));
      box(s*1.72,3.591,.326,.476,.714,.359,STEEL);
      box(s*1.72,3.761,.517,.313,.136,.049,amber,lights);
    }
    // The torn lower lip and a dislodged spindle remain above head height.
    const lip=[[-1.371,3.71],[-1.35,3.432],[-.988,3.35],[-.733,3.496],[-.68,3.318],
      [-.515,3.541],[-.174,3.573],[.123,3.419],[.509,3.514],[.948,3.338],[1.374,3.429],[1.391,3.71]];
    profile(lip,.283,.147,ALLOY);
    pipe([-1.42,3.896,.311],[1.412,3.742,.311],.181,STEEL,hull,14);
    for(let i=-3;i<=3;i++){
      const x=i*.383,y=3.821-x*.054;
      pipe([x,y,.311],[x+.092,y-.005,.311],.202,i%2?BLACK:blue,hull,10);
    }
    box(0,4.302,.198,2.707,.51,.218,BLACK);
    panel(0,4.314,.315,2.59,.313,rects.exit,atlas);
    // Kinked flex lines stop outside the walking clearance on both sides.
    hose(a,[[-2.839,5.12,.334],[-1.73,4.892,.429],[-1.941,3.916,.476],[-1.968,2.331,.467],[-2.114,2.091,.482]],.052,BLACK);
    hose(a,[[-2.628,4.988,.303],[-1.834,4.821,.353],[-2.191,3.309,.49],[-1.99,2.886,.482]],.028,0xb46f31);
    hose(a,[[1.887,3.997,.269],[2.07,3.166,.413],[1.925,1.612,.436],[2.036,.861,.464]],.058,BLACK);
    pipe([-2.115,2.08,.475],[-2.052,2.259,.475],.062,STEEL);
    strut([-2.748,.071,.204],[-1.887,1.903,.371],.263,.153,STEEL);
    box(-2.037,.146,.235,.374,.234,.491,BLACK);
  });
}

// Metered escape strips run along both sides of the detour. Orange points
// toward the lab and green toward the yard. The broken rack blocks the old
// line of sight but leaves a continuous walkable path around its east end.
function collapsedGallery(a,atlas){
  const {box,panel,local,strut,pipe,profile}=a;
  const mint=0x6cf2cb,amber=0xffb454,red=0xff5935,navy=0x265e79;
  const tilted=(x,y,z,w,h,d,col,r)=>box(x,y,z,w,h,d,col,lining,rotation(0,0,r));
  box(7.947,-.098,-2,5.92,.212,4,SEAL);
  box(6.4,-.098,.282,2.787,.212,.568,SEAL);
  box(7.947,3.497,-1.993,5.92,.164,4.06,BLACK);
  for(let i=0;i<4;i++)for(let j=0;j<9;j++){
    const x=5.745+i*1.466,z=-(j+.5)*4/9;
    box(x,.021,z,1.45,.036,.436,(i+j)%2===0?STEEL:DARK,lining);
    panel(x,.04,z,1.438,.413,rects.floor,atlas,rotation(-PI/2));
    if(j%3===0){
      box(x,3.381,z-.434,1.451,.085,1.287,(i+j)%2===0?DARK:STEEL,lining);
      box(x,3.264,z-.99,1.456,.139,.102,BLACK);
    }
  }
  for(let i=0;i<2;i++){
    const z=.138+i*.28;
    box(6.4,.021,z,2.728,.036,.264,DARK,lining);
    panel(6.4,.041,z,2.698,.236,rects.floor,atlas,rotation(-PI/2));
  }
  // Recessed wall kits sit behind the navigable bounds. Keep the liner
  // flush at the two corners where the diversion meets the main bulkhead.
  function liner(x,z,yaw,len,count){
    local([x,0,z],rotation(0,yaw),()=>{
      const w=len/count;
      box(0,1.72,-.116,len,3.47,.186,SEAL);
      for(let i=0;i<count;i++){
        const u=(i+.5)*w-len*.5;
        box(u,1.674,-.001,w-.025,3.316,.042,i%2===0?STEEL:ALLOY,lining);
        box(u,.67,.026,w-.035,.778,.025,DARK,lining);
        panel(u,.633,.04,w*.859,.447,rects.vent,atlas);
        panel(u,1.753,.023,w*.916,1.121,rects.plate,atlas);
        box(u,2.511,.025,w-.026,.139,.022,navy,lining);
        box(u,2.796,.061,w-.134,.165,.104,BLACK);
        box(u,2.794,.118,w-.207,.042,.018,0xd5f1fb,lights);
        for(const v of [-1,1]){
          box(u+v*(w*.5-.04),1.547,.027,.036,2.942,.061,BLACK,lining);
          box(u+v*(w*.5-.04),1.21,.067,.037,.129,.042,ORANGE,lining);
        }
      }
      for(const y of [3.029,3.133])pipe([-len*.5,y,.088],[len*.5,y,.088],.042,STEEL);
      box(0,1.095,.065,len,.046,.027,0x845336,lining);
    });
  }
  liner(5.031,-2,PI/2,4,4);
  liner(10.89,-2,-PI/2,4,4);
  liner(9.326,.045,PI,3.126,3);
  liner(9.326,-3.861,0,3.126,3);
  // Flattened distribution cabinet, fractured skin, severed power harness
  // and the remains of the folded floor grille. All geometry is static.
  box(6.692,1.587,-2,3.342,3.37,.502,SEAL);
  box(8.564,1.558,-2,.396,3.209,.797,DARK,lining);
  for(const s of sides){
    const inbound=s>0;
    local([6.888,0,-2],rotation(0,inbound?0:PI),()=>{
      const broken=[[-1.79,.43],[-1.79,3.26],[-.934,3.24],[-1.142,2.773],[-.76,2.68],
        [-.459,2.893],[-.589,2.357],[-.028,2.53],[.04,2.246],[.599,2.316],[.531,2.049],
        [1.035,1.698],[1.387,2.209],[1.69,1.414],[1.683,.317]];
      profile(broken,.249,.043,0x657582,lining);
      for(let j=0;j<8;j++){
        const x=-1.554+j*.427;
        const y=2.569+.368*Math.sin(j*11.1);
        hose(a,[[x+.121,3.41,.327],[x+.155,3.13,.379],[x-.057,y+.072,.326],[x-.026,y-.024,.381]],.027,j%3?BLACK:ORANGE,8,lining);
        pipe([x-.027,y-.024,.381],[x-.012,y-.096,.407],.017,GOLD,lining);
      }
      // Twisted grille fragments and split insulation stay in the dead
      // space of the collapsed tray, including in the third-person view.
      profile([[-1.807,.038],[-1.762,.49],[-1.481,.302],[-1.042,.813],
        [-.699,.561],[-.422,.676],[-.267,.413],[.226,.549],[.612,.283],
        [.78,.417],[.969,.373],[1.291,.833],[1.449,.64],[1.697,.741],[1.737,.038]],.301,.096,0x455056,lining);
      for(const [x,y,w,h,r] of [[-1.219,.357,.655,.559,.33],[-.342,.315,.864,.277,-.19],[.935,.364,1.034,.474,.213]]){
        local([x,y,.408],rotation(0,0,r),()=>{
          box(0,0,0,w,h,.041,BLACK,lining);
          panel(0,0,.028,w-.056,h-.051,rects.vent,atlas);
          for(const e of sides)box(0,h*e*.48,.022,w,.03,.048,STEEL,lining);
        });
      }
      for(let j=0;j<34;j++){
        const u=1.616*Math.sin(j*22.917),h=.064+.123*(1+Math.cos(j*4.112));
        const d=.42+.058*(.5+.5*Math.cos(j*16.27));
        profile([[u-.117,.042],[u-.086,h*.77],[u,h],[u+.11,h*.63],[u+.157,.041]],
          d,.024,[0x26333c,0x686f70,0x97988e,0x2a353c,0x64615b][j%5],lining);
        strut([u-.086,h*.77,d+.026],[u,h,d+.026],.011,.009,ALLOY,lining);
      }
      for(const [x,y,u,v] of [[-1.6,.158,.79,3.211],[-.82,3.243,1.672,.414],[-1.69,2.747,-.36,1.387]]){
        strut([x,y,.334],[u,v,.334],.204,.094,DARK,lining);
        strut([x,y,.394],[u,v,.394],.089,.024,ALLOY,lining);
      }
      tilted(.651,1.573,.339,.751,1.321,.101,navy,.39);
      panel(.658,1.584,.393,.654,1.225,rects.vent,atlas,rotation(0,0,.39));
      hose(a,[[-1.19,3.207,.254],[-1.216,1.005,.364],[-.753,.557,.407],[.492,.942,.404],[1.615,3.125,.348]],.046,SEAL,18,lining);
      hose(a,[[-1.36,2.282,.334],[-1.165,.948,.396],[.071,.547,.414],[.784,.876,.399],[1.476,2.524,.352]],.028,ORANGE,16,lining);
      for(const j of [-1,1]){
        const x=j*1.513;
        tilted(x,1.58,.393,.219,2.656,.055,SEAL,.092*j);
        for(let i=0;i<5;i++)box(x+.091*j*(.917-i*.47),.635+i*.466,.437,.057,.262,.041,red,lights);
      }
      tilted(-.371,1.092,.409,1.432,.178,.051,BLACK,-.127);
      panel(-.37,1.093,.439,1.38,.142,rects.stripe,atlas,rotation(0,0,-.127));
      // Torn heat shield folds over the tray. A gap reveals the split pipe.
      profile([[-1.853,3.349],[1.867,3.349],[1.68,2.89],[1.3,3.062],[1.021,2.661],
        [.311,2.746],[.431,2.449],[-.28,2.684],[-.445,2.51],[-1.22,2.983],[-1.77,2.831]],.386,.051,ALLOY,lining);
    });
  }
  for(const z of [-.682,-3.316]){
    box(8.611,3.272,z,3.934,.101,.436,SEAL);
    for(let j=0;j<4;j++)box(7.204+j*.942,3.216,z,.791,.032,.126,j===1?0xd25d38:0xcbe3ea,lights);
  }
  for(const y of [.388,.935,2.413,2.977]){
    box(8.769,y,-2,.11,.199,.839,BLACK);
    box(8.831,y,-2,.019,.042,.771,ORANGE,lining);
  }
  panel(8.776,1.694,-2,.729,1.068,rects.vent,atlas,rotation(0,PI/2));
  function waymark(x,z,yaw,key,w){
    local([x,1.71,z],rotation(0,yaw),()=>{
      box(0,0,-.04,w+.071,w/8+.094,.074,BLACK);
      panel(0,0,.001,w,w/8,rects[key],atlas);
      for(const s of sides)box(s*(w/2+.019),0,.003,.017,w/8+.039,.021,STEEL,lining);
    });
  }
  waymark(6.4,-1.507,0,'towardsRoom',1.872);
  waymark(6.4,-2.493,PI,'towardsYard',1.872);
  waymark(10.801,-.733,-PI/2,'roomLeft',1.258);
  waymark(10.801,-3.267,-PI/2,'yardRight',1.258);
  waymark(9.804,-3.776,0,'roomLeft',1.584);
  waymark(9.804,-.057,PI,'yardRight',1.584);
  waymark(5.126,-3.238,PI/2,'towardsRoom',1.291);
  waymark(5.126,-.751,PI/2,'towardsYard',1.291);
  // A pair of luminous traces with opposing chevrons stays visible at boot
  // height even when the suit, the rack or a sharp corner hides a placard.
  for(const s of sides){
    const ink=s===1?amber:mint;
    const u=.163*s;
    const path=breachPath.map(([x,z],i)=>[x+u,i===0?.513:i===5?-3.993:z+(i<3?u:-u)]);
    if(s<0)path.reverse();
    for(let i=1;i<path.length;i++){
      const [x,z]=path[i-1],[u,v]=path[i],d=Math.hypot(u-x,v-z);
      const yaw=-Math.atan2(v-z,u-x);
      local([(x+u)*.5,0,(z+v)*.5],rotation(0,yaw),()=>{
        box(0,.043,0,d+.045,.005,.105,BLACK,lining);
        box(0,.048,0,d+.046,.005,.046,ink,lights);
        const n=Math.max(1,Math.round(d/.805));
        for(let k=0;k<n;k++)for(const dir of sides){
          const a=((k+.5)/n-.5)*d;
          strut([a-.072,.052,.09*dir],[a+.05,.052,0],.032,.029,ink,lights);
        }
      });
    }
  }
}

// Molded pressure windows. The outer flange pierces the door instead of
// projecting an opaque decal where the vision port should be.
function flange(){
  const c=.447,d=.341;
  const pts=[[-c,d],[-d,c],[d,c],[c,d],[c,-d],[d,-c],[-d,-c],[-c,-d]];
  const shape=new THREE.Shape(pts.map(p=>new THREE.Vector2(...p)));
  const hole=new THREE.Path();
  hole.absarc(0,0,.301,0,PI*2,false);
  shape.holes.push(hole);
  return new THREE.ExtrudeGeometry(shape,{depth:.204,bevelEnabled:false,curveSegments:10});
}
const windowSeat=flange();
const gasket=new THREE.RingGeometry(.264,.305,24);
const bezel=new THREE.RingGeometry(.301,.357,24);
const head=new THREE.CircleGeometry(1,6);
const vUnit=V(1,1,1);
function stud(a,x,y,z,r,c=BLACK,reverse=false){
  a.put(head,transform(V(x,y,z),reverse?rotation(0,PI):identity,V(r,r,1)),c);
}
function porthole(a,x,y){
  a.put(windowSeat,transform(V(x,y,-.102),identity,vUnit),STEEL);
  for(const f of sides){
    const q=f===-1?rotation(0,PI):identity;
    a.put(bezel,transform(V(x,y,f*.104),q,vUnit),ALLOY);
    a.put(gasket,transform(V(x,y,f*.099),q,vUnit),SEAL);
    for(let i=0;i<12;i++){
      const u=i*PI/6,v=x+.39*Math.cos(u),w=y+.39*Math.sin(u);
      stud(a,v,w,.104*f,.025,BLACK,f<0);
      stud(a,v,w,.106*f,.0155,ALLOY,f<0);
    }
  }
}

function lockMachinery(a,atlas){
  const {box,pipe,strut,local,panel}=a;
  // Flanged collar, flexible umbilicals, handholds and cam latches.
  for(const s of sides){
    const x=s*2.166;
    box(x,1.531,4.236,.118,2.969,.092,STEEL);
    box(x,1.516,4.287,.072,2.914,.043,BLACK);
    for(let i=0;i<9;i++)stud(a,x,.191+i*.339,4.312,.025,IVORY);
    for(const y of [.396,2.589]){
      box(1.871*s,y,4.231,.411,.187,.096,STEEL);
      for(const k of sides)stud(a,1.866*s+k*.118,y,4.282,.034,BLACK);
      pipe([1.871*s,y-.079,4.317],[1.871*s,y+.075,4.317],.052,ALLOY);
    }
    hose(a,[[1.85*s,.787,4.183],[1.908*s,.821,4.341],[1.921*s,1.182,4.333],[1.931*s,1.226,4.179]],.036,0xb6823a);
    for(const y of [.793,1.217])box(1.899*s,y,4.234,.165,.129,.095,DARK);
    for(const v of sides){
      const x=s*(1.726+.12*v);
      pipe([x,.214,4.243],[x,.309,4.243],.037,BLACK);
      pipe([x,2.799,4.243],[x,2.969,4.243],.036,BLACK);
    }
    const signal=0xf6e1bb;
    box(s*1.905,3.145,4.235,.387,.154,.193,STEEL);
    box(s*1.905,3.145,4.338,.225,.073,.022,signal,lights);
    strut([s*2.181,3.047,4.278],[s*1.672,3.622,4.278],.095,.102,ALLOY);
    for(const y of [3.21,3.51])stud(a,s*1.532,y,4.265,.029,ALLOY);
    // Transfer lines climb to the upper plenum, turn the corner and
    // disappear into the seal blocks on the door's blind side.
    for(let j=0;j<2;j++){
      const xx=s*(1.276+j*.204),y=3.866+j*.027;
      hose(a,[[xx,4.767,.107],[xx,4.563,.402],[xx,y+.08,.478],[xx,y,1.109],
        [xx,y,3.029],[xx,y-.113,3.481],[xx,3.529,3.563]],.075,j?ALLOY:DARK,12);
      for(const z of [.975,2.792])pipe([xx,y,z],[xx,y,z+.08],.096,j?BLACK:ALLOY);
    }
    pipe([1.297*s,4.477,.318],[1.297*s,4.763,.318],.109,0xb3854b);
    for(const z of [1.012,2.809])box(s*1.404,3.729,z,.523,.168,.181,STEEL);
    for(const z of [.573,2.295]){
      hose(a,[[s*2.22,2.813,z],[s*2.316,2.615,z+.028],[s*2.337,2.636,z+.858],[s*2.223,2.778,z+1.067]],
        .042,BLACK,7);
    }
    // A pressure-transfer manifold on top of each jamb.
    pipe([s*1.707,4.263,.333],[s*2.471,4.263,.333],.142,ALLOY,hull,10);
    for(const k of [1.869,2.328])pipe([s*k,4.263,.333],[s*(k+.061),4.263,.333],.168,STEEL,hull,10);
    hose(a,[[s*2.491,4.268,.333],[s*2.956,4.291,.407],[s*3.056,4.877,.394],[s*3.483,4.906,.194]],.069,BLACK);
  }
  for(const z of [.756,2.345]){
    box(0,3.693,z,1.938,.157,1.289,DARK);
    panel(0,3.779,z,1.735,1.124,rects.vent,atlas,rotation(-PI/2));
    box(0,3.236,z+.321,.754,.144,.958,STEEL,lining);
    panel(0,3.158,z+.321,.61,.872,rects.vent,atlas,rotation(PI/2));
  }
  // Low-profile perforated grate under the boots, not a raised step.
  for(let i=0;i<11;i++){
    const z=.211+i*.425;
    panel(0,.042,z,2.197,.371,rects.floor,atlas,rotation(-PI/2));
    for(const s of sides)panel(s*1.63,.042,z,.559,.363,rects.vent,atlas,rotation(-PI/2));
  }
}

function serviceValve(a,x,y,z){
  const {local,box,pipe,strut,put}=a;
  local([x,y,z],identity,()=>{
    pipe([0,0,-.034],[0,0,.053],.744,BLACK,hull,18);
    pipe([0,0,.048],[0,0,.096],.694,STEEL,hull,18);
    pipe([0,0,.094],[0,0,.137],.554,IVORY,hull,18);
    pipe([0,0,.127],[0,0,.205],.175,BLACK,hull,10);
    for(let i=0;i<12;i++){
      const theta=i*PI/6;
      stud(a,.625*Math.cos(theta),.625*Math.sin(theta),.099,.043);
      stud(a,.625*Math.cos(theta),.625*Math.sin(theta),.102,.026,ALLOY);
    }
    for(let i=0;i<5;i++)strut([0,0,.199],[.442*Math.cos(i*PI*.4),.442*Math.sin(i*PI*.4),.199],.047,.038,0xab4d26);
    const wheel=new THREE.TorusGeometry(.44,.036,6,20);
    put(wheel,transform(V(0,0,.199),identity,vUnit),0xb75527);
    wheel.dispose();
    pipe([0,0,.191],[0,0,.248],.084,STEEL,hull,6);
    stud(a,0,0,.25,.0335,BLACK);
    for(const s of sides){
      const r=s*1.251;
      box(r,.9,.031,.15,.351,.082,DARK);
      pipe([r,.793,.092],[r,1.055,.092],.065,ALLOY);
      pipe([r,.827,.092],[r,.871,.092],.073,BLACK);
    }
  });
}
