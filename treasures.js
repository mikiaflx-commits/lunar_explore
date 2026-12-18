import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {heightAt} from './terrain.js'
import {t} from './locale.js'

// Locations are independent of mission progress. Archive text follows the
// selected language even when that changes after a discovery.
function keepsake(id,x,z,name,hint,story,art){
  return {
    id,x,z,
    get name(){return t(...name)},
    get hint(){return t(...hint)},
    get story(){return t(...story)},
    icon:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">'+art+'</svg>'
  }
}

export const treasures=[
  keepsake('crane',-15,-17.5,
    ['金箔鹤','Foil Crane'],
    ['从出发点向北走 26 米，再往西 15 米。留意小撞击坑的西北缘。','From the starting point, head 26 m north and 15 m west. Check the northwest lip of the small crater.'],
    ['宋仪用隔热毯的边角料折了一排鹤。我的那只总是站不稳，她就把一颗小螺母藏进折痕里。翻开左翼，里面有她的字。「林遥，等你收工，一起回家。」',
     'Song Yi folded a row of cranes from scraps of thermal foil. Mine kept tipping over, so she tucked a tiny nut into a fold. Under the left wing, in her handwriting, “Lin Yao, I’ll wait for you to finish your shift. We’ll go home together.”'],
    '<path d="M4 18 25 30 16 7 38 28 49 10 60 20 51 18 42 43 27 51 21 38Z M25 30 42 43 38 28 21 38 M27 51 33 33 M21 38 8 44 18 33 M49 10 51 18"/>'),
  keepsake('lamp',-55,-55,
    ['许照的检修灯','Xu Zhao’s Work Light'],
    ['从 能源站南门向西 21 米，绕到建筑外侧，再向北 15 米。','From the south door of Power Station, walk 21 m west past the building, then 15 m north.'],
    ['灯罩的裂缝里塞着一张配电签。许照划掉了宿舍那一栏，从「备用」画出一支箭头。签条沿着折痕断了，箭头的尖端在另一半上。',
     'A power tag is wedged in the cracked housing. Xu Zhao crossed out the crew quarters and drew an arrow from “Reserve.” The tag tore along a fold. The arrowhead is on the missing half.'],
    '<path d="M13 19v-6q0-6 6-6h26q6 0 6 6v6 M9 26l7-8h32l7 8v21l-7 8H16l-7-8Z M18 55v3m28-3v3"/><circle cx="32" cy="36.5" r="14"/><circle cx="32" cy="36.5" r="9"/><path d="M28 35q1-3 4-3"/>'),
  keepsake('radio',30,-90,
    ['失频的对讲机','Stray Frequency'],
    ['从 中继站南门向东 33 米，再沿塔的东侧向北 12 米。','Walk 33 m east of the south door at Relay Station, then 12 m north along the east side of the tower.'],
    ['我把音量拧到最大。缓冲区里只剩半句「……别等电梯」。接着是一阵金属磕碰声。杂音里，有人按下了通话键，却没开口。',
     'I turn the volume all the way up. Half a sentence remains in the buffer. “…don’t wait for the lift.” Metal clatters. Through the static I hear the click of a talk button. No one speaks.'],
    '<rect x="15" y="17" width="34" height="41" rx="4"/><path d="M21 17V5h4v12m10 0v-5h8v5M21 24h22v11H21Z M24 30h3l2-3 4 6 3-4h4 M22 42h11m-11 5h11m-11 5h11m-18-18h-3v9h3"/><circle cx="41" cy="47" r="3.6"/>'),
  keepsake('core',-218,-156,
    ['第六层冰芯','Ice Core No. 6'],
    ['驾车进入 冰井站围墙。下车后从主气闸向西 26 米，再沿西墙向北 18 米。','Drive into the Ice Well yard. On foot, go 26 m west from the main airlock and 18 m north along the west wall.'],
    ['冰芯里冻着一串细小的气泡。宋仪把样管背面的深度标尺改成了一张剖面图。第六层的岩纹中间，她特意留了个空白的长方框。',
     'A string of bubbles runs through the ice. Song Yi turned the depth scale on the tube into a cross section. In the middle of the sixth layer, she left a neat rectangle blank.'],
    '<path d="M17 8h30v8H17z M17 48h30v8H17z M20 16v32m24-32v32M25 16v32m14-32v32 M25 39l5-9 4 5 5-10 M16 12h-3m35 0h3M16 52h-3m35 0h3"/><circle cx="30" cy="22" r="1.2"/><circle cx="35" cy="27" r=".9"/>'),
  keepsake('metronome',230,-134,
    ['周祺的节拍器','Zhou Qi’s Metronome'],
    ['驾车进 授时站院内。从气闸往东 23 米，再向北 14 米，在东墙内侧找。','Drive into the Time Lab yard. Walk 23 m east from the airlock and 14 m north, inside the east wall.'],
    ['周祺练琴时嫌它走得慢，偏偏每次值夜班都带着。底座刻着两排细痕。上排短短长，下排倒了过来。指尖顺着摸过去，刚好合拍。',
     'Zhou Qi said it ran slow during piano practice, yet it came along on every night shift. Two rows of scratches mark the base. Short, short, long on top. The reverse below. I trace them with my finger, right on the beat.'],
    '<path d="M10 50 21 7h22l11 43v6H10Z M10 50h44 M19 45l7-33h12l7 33Z M32 41 17 17 M17 24l6-4 5 8-6 4Z M31 17h5m-4 6h5m-3 6h4"/><circle cx="32" cy="41" r="2"/>'),
  keepsake('camera',120,-80,
    ['最后一帧','The Last Exposure'],
    ['从 中继站南门向东约 123 米。在前往授时站的半路，留意月尘里的反光。','Go about 123 m due east from the south door at Relay Station. Look for a glint in the dust on the way to the Time Lab.'],
    ['测绘相机的最后一帧歪了半边。远处，一条接缝透出细细的光。把画面转过来，我认出了那块钢板。每次巡检，我们都会从它上面开过去。',
     'The survey camera’s last frame is sideways. In the distance, a sliver of light shines through a seam. I turn the image upright and recognise the steel plate. We drove right over it on every inspection.'],
    '<path d="M7 22h12l5-8h16l5 8h12v29H7Z M11 22v-5h6v5 M46 27h6 M28 19h8 M7 32h10m30 0h10"/><circle cx="32" cy="36" r="13"/><circle cx="32" cy="36" r="8"/><path d="M28 36q0-4 4-4"/>'),
  keepsake('music',-120,40,
    ['少一音的八音盒','The Missing Note'],
    ['从 能源站南门向西南约 118 米。向西 86 米、向南 80 米处有一小片缓坡。','From the south door of Power Station, head southwest for 118 m. Search the gentle slope 86 m west and 80 m south of the door.'],
    ['小栩把八音盒交给我时，里面就缺了一齿。后来每次放到这里，大家都会替它哼一声。今天轮到那一拍，我竟然先等了一会儿。',
     'The comb was already missing a tooth when Xiaoxu gave me this music box. The crew always hummed the missing note. Today, when that beat comes around, I catch myself waiting.'],
    '<path d="M10 33V12h40v21 M6 34h49v19H6z M6 47h49 M12 37v7m5-7v7m5-7v3m5-3v7m5-7v7m5-7v7m5-7v7 M55 43h5v-9 M25 26v-7l12-3v8"/><ellipse cx="22" cy="27" rx="3" ry="2"/><ellipse cx="34" cy="25" rx="3" ry="2"/>'),
  keepsake('seed',154,114,
    ['一叶地球','One Leaf of Earth'],
    ['从通信中心南门先向南走 136 米，再向东走 136 米。绕过铁轨，在静海站台东南侧找。','From the south door of Communications, walk 136 m south, then 136 m east to avoid the tracks. Search southeast of Tranquility platform.'],
    ['微型温室里冒出了一片新叶。舱盖的水珠下是一行铅笔字。「大家轮流浇水，林遥负责把它带回地球。」我擦去外壳上的灰，把它放进背包。',
     'A fresh leaf has unfurled inside the miniature greenhouse. Beneath the condensation, a pencil note reads, “We take turns watering. Lin Yao takes it back to Earth.” I wipe the dust off and tuck it into my pack.'],
    '<path d="M13 47V25a19 19 0 0 1 38 0v22 M9 47h46v9H9Z M15 51h11m16 0h7 M32 46V31q0-12 11-12 0 10-11 12 M32 39q-12 0-12-12 12 0 12 12 M19 20q2-6 9-8"/>'),
  keepsake('tremor',0,240,
    ['纸带上的回纹','A Trace on Paper'],
    ['从出发点正南走 231 米。保持航向 180°，穿过南部平原。','Cross the southern plain, 231 m due south of the starting point. Hold a heading of 180°.'],
    ['地震仪的纸带卷在一起。我把它摊平，折回一段，对着灯看。两段波形的尖峰几乎重合。有人在纸边用铅笔打了个问号。',
     'The seismograph strip has curled up. I smooth it out, fold a section back and hold it up to the light. The peaks on the two traces almost line up. Someone pencilled a question mark in the margin.'],
    '<path d="M9 10h46v32H9Z M14 27h7l3-9 5 17 6-23 6 18 3-5h6 M16 42l-7 13h5l8-13 M48 42l7 13h-5l-8-13 M32 42v13 M25 48h14"/><circle cx="49" cy="36" r="1.5"/>')
]

const pi=Math.PI,half=pi/2,pair=[-1,1],front=[half,0,0]
const ink=0x141c26, rubber=0x313d4c, white=0xf3ead8, blue=0x467395, red=0xee5529,
  silver=0xa9c0cc, gold=0xf1aa46, brass=0xb77631, aqua=0x79ebff, teal=0x267080
const vec=(...xyz)=>new T.Vector3(...xyz)
const metal=new T.MeshStandardMaterial({vertexColors:true,metalness:.34,roughness:.4})
const matte=new T.MeshStandardMaterial({vertexColors:true,roughness:.75})
const diode=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
const glass=new T.MeshPhongMaterial({vertexColors:true,transparent:true,opacity:.23,depthWrite:false,
  side:T.DoubleSide,shininess:70,specular:0xe7faff})

// Construct at metre scale. Bake transforms into vertices once, independent
// of the locator, keeping each prop down to a few static draw calls.
function model(id){
  const batches=new Map(),p=vec(),n=vec(),tint=new T.Color()
  let base=new T.Matrix4()
  function transform(x,y,z,r){
    const q=r?.isQuaternion?r:new T.Quaternion().setFromEuler(new T.Euler(...(r||[0,0,0])))
    return new T.Matrix4().makeRotationFromQuaternion(q).setPosition(x,y,z)
  }
  function local(x,y,z,r,draw){
    const saved=base
    base=base.clone().multiply(transform(x,y,z,r));draw();base=saved
  }
  function put(g,x,y,z,c,r,m=metal){
    const matrix=base.clone().multiply(transform(x,y,z,r))
    if(!batches.has(m))batches.set(m,{p:[],n:[],c:[],i:[]})
    const b=batches.get(m),offset=b.p.length/3
    const {position,normal}=g.attributes
    tint.setHex(c)
    for(let k=0;k<position.count;k++){
      p.fromBufferAttribute(position,k).applyMatrix4(matrix)
      n.fromBufferAttribute(normal,k).transformDirection(matrix)
      b.p.push(p.x,p.y,p.z);b.n.push(n.x,n.y,n.z);b.c.push(tint.r,tint.g,tint.b)
    }
    if(g.index)for(const i of g.index.array)b.i.push(i+offset)
    else for(let i=0;i<position.count;i++)b.i.push(i+offset)
    g.dispose()
  }
  function box(x,y,z,w,h,d,c,bevel=0,m=metal,r){
    put(bevel?new RoundedBoxGeometry(w,h,d,1,bevel):new T.BoxGeometry(w,h,d),x,y,z,c,r,m)
  }
  function cyl(x,y,z,r,h,c,rot,m=metal,rt=r){
    put(new T.CylinderGeometry(rt,r,h,24),x,y,z,c,rot,m)
  }
  function ring(x,y,z,r,d,c,rot,m){
    put(new T.TorusGeometry(r,d,6,32),x,y,z,c,rot,m)
  }
  function rod(a,b,r,c,m){
    const a0=vec(...a),v=vec(...b).sub(a0)
    const mid=a0.clone().addScaledVector(v,.5)
    const q=new T.Quaternion().setFromUnitVectors(vec(0,1,0),v.clone().normalize())
    put(new T.CylinderGeometry(r,r,v.length(),9),mid.x,mid.y,mid.z,c,q,m)
  }
  function tri(a,b,c,color){
    // Both faces of the sheet remain visible as the player walks around it.
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c,...b,...a,...c],3))
    g.computeVertexNormals();put(g,0,0,0,color)
  }
  const dial=(x,y,z,r,c)=>{
    cyl(x,y,z,r,.039,ink,front)
    cyl(x,y,z+.024,r*.81,.019,c,front)
    box(x,y+r*.44,z+.034,.008,r*.64,.008,white,0,diode)
  }
  if(id==='crane'){
    const left=[-.182,.162,0],right=[.158,.157,0],peak=[-.019,.331,0]
    const bill=[.431,.376,.008],crown=[.301,.482,0],throat=[.286,.395,0],tail=[-.444,.436,.019]
    for(const side of pair){
      const chest=[.077,.071,.086*side],base=[-.089,.031,.063*side]
      const hinge=[.016,.192,.149*side],tip=[-.179,.436,.438*side]
      tri(hinge,left,peak,0xffdf80);tri(hinge,right,peak,0xffb42d)
      tri(hinge,left,tip,0xffc135);tri(hinge,right,tip,0xffe196)
      tri(left,base,hinge,0xd37417);tri(hinge,base,chest,0xef9e26)
      tri(hinge,chest,right,gold);tri(tail,left,base,0xff8f38)
      tri(crown,right,chest,0xffdf7a);tri(crown,chest,throat,0xb75e22)
      rod([.317,.446,.004*side],[.317,.446,.011*side],.009,ink)
    }
    tri(crown,throat,bill,0xe58c24)
    cyl(-.072,.039,0,.071,.063,brass);ring(-.072,.075,0,.049,.013,silver,front)
  }else if(id==='lamp'){
    box(0,.228,0,.529,.439,.246,gold,.047)
    box(0,.216,.11,.476,.385,.051,ink,.029)
    for(const s of pair){
      box(s*.212,.04,0,.103,.083,.284,rubber,.019,matte)
      box(s*.188,.483,0,.047,.172,.079,ink,.018)
      cyl(s*.26,.33,0,.057,.047,red,[0,0,half])
      for(const y of [.088,.35])cyl(s*.194,y,.141,.016,.025,silver,front)
    }
    box(0,.555,0,.426,.068,.092,rubber,.026,matte)
    for(let j=-3;j<=3;j++)box(j*.042,.551,0,.022,.078,.096,ink,.008)
    cyl(0,.22,.154,.18,.059,silver,front)
    cyl(0,.22,.188,.155,.025,0xffd475,front,diode)
    for(const r of [.071,.115,.155])ring(0,.22,.201,r,.007,brass)
    for(const s of pair)rod([s*.09,.068,.208],[s*.09,.372,.208],.009,ink)
    for(let j=0;j<6;j++)box(0,.102+j*.041,-.125,.317,.018,.021,rubber)
  }else if(id==='radio'){
    box(0,.248,0,.343,.483,.224,blue,.034)
    for(const s of pair){
      box(s*.127,.245,0,.071,.497,.236,ink,.022,matte)
      cyl(.101*s,.519,0,.044,.064,silver)
    }
    box(0,.361,.117,.291,.123,.046,rubber,.017)
    box(0,.363,.141,.242,.077,.014,teal)
    for(let i=0;i<13;i++)box(-.1+i*.016,.365,.15,.008,i%3===0?.053:.026,i===8?.01:.006,i===8?gold:aqua,0,diode)
    for(let j=0;j<7;j++)box(-.054,.068+j*.032,.131,.151,.019,.041,ink,.006)
    dial(.083,.121,.146,.049,red);dial(.083,.234,.146,.046,white)
    cyl(-.101,.606,0,.027,.142,ink)
    rod([-.103,.649,0],[-.128,.877,0],.009,silver)
    cyl(-.128,.877,0,.015,.023,red)
    box(.181,.352,0,.031,.154,.103,red,.014)
    box(0,.266,-.133,.116,.274,.046,silver,.012)
  }else if(id==='core'){
    cyl(0,.325,0,.164,.53,0x91dcff,undefined,glass)
    cyl(0,.329,0,.106,.48,0x9ee2ff,undefined,matte,.096)
    for(let j=0;j<7;j++){
      cyl(0,.162+j*.048,0,.108,.017,j===3?aqua:j%2?0x60a8ca:white,undefined,j===3?diode:metal)
    }
    for(const y of [.078,.589]){
      cyl(0,y,0,.19,.123,silver)
      cyl(0,y,0,.198,.068,ink)
      cyl(0,y,0,.203,.019,gold)
    }
    for(let j=0;j<4;j++)local(0,0,0,[0,pi*.5*j+.785,0],()=>{
      rod([0,.122,.161],[0,.54,.161],.021,rubber)
      for(const y of [.077,.591])box(0,y,.207,.044,.066,.027,silver,.004)
    })
    ring(0,.647,0,.142,.013,ink,front)
    cyl(0,.655,0,.108,.037,red)
  }else if(id==='metronome'){
    box(0,.068,0,.446,.111,.336,brass,.024)
    box(0,.113,0,.452,.018,.34,gold,.005)
    put(new T.CylinderGeometry(.148,.276,.467,4).rotateY(pi*.25),0,.344,0,0x8c452b)
    box(0,.594,0,.241,.043,.254,gold,.009)
    local(0,.344,.155,[-.191,0,0],()=>{
      box(0,0,0,.188,.465,.021,ink,.008)
      for(let i=0;i<12;i++)box(.048,-.179+i*.033,.016,i%3?.038:.068,.006,.008,white)
      rod([0,-.169,.041],[-.142,.232,.041],.013,gold)
      box(-.103,.117,.047,.108,.075,.054,gold,.009,metal,[0,0,.337])
      cyl(0,-.169,.047,.049,.062,brass,front)
      cyl(0,-.169,.084,.022,.022,silver,front)
    })
    for(const s of pair)box(s*.165,.032,0,.064,.064,.228,rubber,.013)
  }else if(id==='camera'){
    for(const s of pair)for(const q of pair)rod([s*.139,.168,q*.034],[s*.252,.004,q*.178],.024,ink)
    box(0,.278,0,.564,.291,.207,white,.031)
    box(0,.266,0,.574,.181,.223,rubber,.019,matte)
    box(-.19,.272,.098,.146,.232,.118,ink,.032)
    box(0,.429,-.019,.212,.11,.191,silver,.025)
    box(0,.446,-.123,.122,.055,.043,ink,.011)
    cyl(-.203,.444,0,.049,.046,red)
    cyl(.205,.444,-.021,.056,.048,ink)
    for(const [z,r,d,c] of [[.113,.162,.077,silver],[.173,.147,.06,ink],[.246,.159,.096,rubber],
      [.311,.154,.057,ink],[.343,.132,.023,silver],[.358,.113,.017,0x102b3e],[.37,.074,.012,0x164e61]]){
      cyl(.046,.271,z,r,d,c,front)
    }
    for(let j=0;j<26;j++)local(.046,.271,.248,[0,0,pi*2*j/26],()=>box(0,.159,0,.017,.015,.079,ink))
    ring(.046,.271,.329,.157,.008,red)
    cyl(.017,.302,.381,.023,.008,aqua,front,diode)
    box(.204,.375,.113,.086,.023,.021,gold)
  }else if(id==='music'){
    box(0,.109,0,.568,.197,.387,0x763923,.021)
    box(0,.205,0,.575,.029,.391,gold,.007)
    box(0,.221,0,.505,.024,.322,ink)
    local(0,.378,-.226,[-.276,0,0],()=>{
      box(0,0,0,.566,.371,.042,brass,.014)
      box(0,0,.024,.519,.321,.024,0x52304b,.016,matte)
      ring(0,0,.043,.113,.01,gold)
      for(let j=0;j<5;j++)local(0,0,.053,[0,0,pi*2*j/5],()=>rod([0,.084,0],[.051,-.066,0],.005,white))
    })
    cyl(0,.294,-.049,.076,.394,gold,[0,0,half])
    for(const s of pair){
      box(s*.205,.274,-.045,.036,.119,.167,silver,.014)
      box(s*.223,.114,.195,.048,.098,.017,brass,.003)
    }
    for(let i=0;i<15;i++){
      const x=(i-7)*.024
      if(i!==7)box(x,.268,.084,.015,.024,.124,silver)
      box(x,.366,-.049+Math.sin(i)*.034,.011,.019,.011,ink)
    }
    rod([.274,.143,0],[.367,.143,0],.019,gold)
    rod([.367,.143,0],[.367,.266,0],.013,brass)
    rod([.367,.266,0],[.431,.266,0],.022,white)
  }else if(id==='seed'){
    cyl(0,.097,0,.242,.151,white)
    cyl(0,.087,0,.254,.065,teal)
    cyl(0,.177,0,.227,.058,0x513a2b,undefined,matte)
    for(const y of [.039,.171])ring(0,y,0,.237,.014,silver,front)
    cyl(0,.313,0,.229,.285,0xc4eeff,undefined,glass)
    put(new T.SphereGeometry(.229,32,10,0,2*pi,0,half),0,.455,0,0xc4eeff,undefined,glass)
    for(const sign of pair)rod([.229*sign,.17,0],[.229*sign,.458,0],.012,silver)
    put(new T.TorusGeometry(.228,.012,6,24,pi),0,.458,0,silver)
    cyl(0,.686,0,.061,.032,silver)
    rod([0,.189,0],[0,.467,.016],.013,0x66ae4a,matte)
    for(const [s,y,c] of [[-1,.311,0x7ab94e],[1,.408,0xaee669],[-1,.483,0x9bdb56]]){
      const x=.078*s
      put(new T.SphereGeometry(1,12,7).scale(.106,.032,.056),x,y,.018,c,[0,0,s*.659],matte)
      rod([0,y-.049,.046],[x*1.63,y+.068,.044],.005,0xccf987,matte)
    }
    box(0,.089,.254,.086,.036,.018,aqua,.006,diode)
  }else if(id==='tremor'){
    for(const s of pair)for(const q of pair){
      rod([s*.153,.242,q*.071],[s*.286,.033,q*.173],.023,silver)
      cyl(s*.286,.024,q*.173,.064,.062,ink)
    }
    box(0,.218,0,.512,.078,.336,red,.012)
    local(0,.377,-.019,[-.23,0,0],()=>{
      box(0,0,0,.564,.327,.209,white,.029)
      box(0,0,.109,.49,.259,.019,ink,.011)
      box(-.053,0,.123,.344,.198,.014,0x12344a)
      for(let k=0;k<7;k++){
        const x=k*.048-.218,h=k===6?.079:.036
        rod([x,0,.138],[x+.014,h,.138],.004,k===6?red:aqua,diode)
        rod([x+.014,h,.138],[x+.031,-h,.138],.004,k===6?red:aqua,diode)
        rod([x+.031,-h,.138],[x+.048,0,.138],.004,k===6?red:aqua,diode)
      }
      for(const s of pair)dial(.177,.061*s,.138,.044,s>0?red:silver)
      for(let j=-3;j<=3;j++)box(j*.046,0,-.107,.019,.158,.011,ink)
    })
  }
  const group=new T.Group()
  for(const [material,b] of batches){
    const geometry=new T.BufferGeometry()
    for(const [key,values] of [['position',b.p],['normal',b.n],['color',b.c]]){
      geometry.setAttribute(key,new T.Float32BufferAttribute(values,3))
    }
    geometry.setIndex(b.i)
    const mesh=new T.Mesh(geometry,material)
    mesh.castShadow=!material.transparent&&material!==diode
    mesh.receiveShadow=mesh.castShadow
    group.add(mesh)
  }
  return group
}

// A depth-tested suit beacon fades into view at short range. Only this
// overlay moves. The actual keepsakes stay planted on the regolith.
function beaconTexture(contact=false){
  const size=96,rgba=new Uint8Array(size*size*4)
  for(let i=0;i<size*size;i++){
    const x=Math.abs((i%size+.5)/size*2-1),y=Math.abs((Math.floor(i/size)+.5)/size*2-1)
    const r=Math.hypot(x,y),a=Math.atan2(y,x)
    const spark=Math.max(0,1-(Math.sqrt(x)+Math.sqrt(y))/.74)
    const ring=r>.495&&r<.536&&a>.15&&a<1.42?1:0
    const glow=Math.max(0,1-r)**3
    const alpha=contact?Math.max(0,1-r*r)**3:Math.max(ring*.91,Math.min(1,spark*6+glow*.78))
    rgba.set(contact?[0,0,0,255*alpha]:[255,spark?249:191,spark?202:66,255*alpha],i*4)
  }
  const map=new T.DataTexture(rgba,size,size)
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.colorSpace=T.SRGBColorSpace
  map.needsUpdate=true
  return map
}

const bearings={crane:.55,lamp:1.01,radio:-1.12,core:.855,metronome:-.86,camera:-1.14,music:2.35,seed:-2.43,tremor:pi}
const heights={crane:1.04,lamp:1.15,radio:1.35,core:1.21,metronome:1.19,camera:1.04,music:1.11,seed:1.25,tremor:1.09}

export function makeTreasures(){
  const group=new T.Group()
  group.name='Crew keepsakes'
  const texture=beaconTexture(),spot=beaconTexture(true)
  const contactMaterial=new T.MeshBasicMaterial({map:spot,transparent:true,depthWrite:false,opacity:.7})
  const contactMesh=new T.PlaneGeometry(.98,.8)
  const pieces=treasures.map(({id,x,z})=>{
    const root=new T.Group(),prop=model(id)
    root.name=id
    root.position.set(x,heightAt(x,z),z)
    prop.rotation.y=bearings[id]
    prop.position.y=-.016
    prop.name='Keepsake'
    const shade=new T.Mesh(contactMesh,contactMaterial)
    shade.rotation.x=-half
    shade.position.set(.018,.033,-.01)
    shade.name='Contact shadow'
    const beacon=new T.Sprite(new T.SpriteMaterial({
      map:texture,depthWrite:false,depthTest:true,transparent:true,toneMapped:false
    }))
    beacon.name='Signal'
    root.add(prop,shade,beacon)
    root.visible=false
    group.add(root)
    return {id,x,z,root,beacon}
  })
  group.userData.update=(p,found=[],time=0)=>{
    for(let i=0;i<pieces.length;i++){
      const {id,x,z,root,beacon}=pieces[i]
      const distance=Math.hypot(p.x-x,p.z-z)
      root.visible=distance<64&&!found.includes(id)
      beacon.visible=root.visible&&distance<26
      if(!beacon.visible)continue
      const pulse=Math.sin(time*2.7+i*1.6)
      beacon.position.y=heights[id]+.04*pulse
      beacon.scale.setScalar((.478+distance*.052)*(1+.065*pulse))
      beacon.material.opacity=Math.min(1,(26-distance)/6)*(.89+.106*pulse)
    }
  }
  return group
}
