import {makeTreasures} from './treasures.js'
import {lockSpace} from './airlock.js'
import {powerGrid} from './grid.js'
import {insideDeck} from './deck.js'
import {makeShield,bulkheads,shieldMargin,raisedClearance} from './bulkheads.js'
import {makeInterior} from './interior.js'
import {makeFacilities} from './facilities.js'
import {makePanel,cabinLighting,lightColor,shadowPatch} from './lighting.js'
import {makeTraces} from './traces.js'
import * as T from 'three'
import {makeStation,makePerimeter} from './station.js'
import {createAstronaut,createRover} from './actors.js'
import {heightAt,makeTerrain} from './terrain.js'
import {makeSky,earthVector,earthElevation,earthYaw} from './sky.js'

import {stations,outside,wallsClear,iceSite,inBreach,breach} from './sites.js'
import {plans,makeLayout} from './floorplans.js'
export {stations,outside}
export const rover={x:-4.74,z:4.24,yaw:2.22}
export const player={x:0,z:8.6,yaw:0,pitch:-.048,body:0,dy:0}
export const resetPitch=-.048
export const clamp=(x,a,b)=>Math.min(b,Math.max(x,a))
export const delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b))
export const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export const heading=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z)
export function startScene(canvas){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance'})
  if(!gl)throw Error('WebGL2')
  const debug=gl.getExtension('WEBGL_debug_renderer_info')
  const software=/SwiftShader|llvmpipe/i.test(debug&&gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))
  const lite=software||matchMedia('(pointer:coarse)').matches
  const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(55,1,.052,2300)
  let lobbyAspect=0,maxRatio=1, lastMoved=-1, lastSignature='', lastPaint=-1
  function resize(){
    const w=innerWidth,h=innerHeight
    camera.fov=w<h?69:60
    camera.aspect=w/h
    camera.updateProjectionMatrix()
    lastMoved=-1
    maxRatio=Math.min(lite?1:1.65,devicePixelRatio,Math.sqrt(3200000/(w*h)))
    lastSignature=''
    lobbyAspect=0
    lastPaint=-1
    renderer.setPixelRatio(maxRatio)
    renderer.setSize(w,h,false)
  }
  resize(); addEventListener('resize',resize)
  let items
  const sky=makeSky()
  const sun=new T.DirectionalLight(0xfff6e9,3.45)
  sun.castShadow=true
  const s=sun.shadow
  s.mapSize.setScalar(lite?2048:4096)
  Object.assign(s.camera,{near:2,far:162,left:-39,right:39,bottom:-39,top:39})
  s.normalBias=.021;s.bias=-.000145
  const hemi=new T.HemisphereLight(0xd4e6ff,0x858fa9,.66)
  const ground=makeTerrain({lite}),traces=makeTraces(player,rover,ground.userData.sample)
  const grid=powerGrid([stations[0],stations[1],stations[4]],ground.userData.sample)
  scene.add(hemi,sun,sun.target,sky,ground,traces,grid)
  const fill=new T.DirectionalLight(0xcfe2ff,.28)
  fill.position.set(0,2,-5);scene.add(fill)
  for(const st of stations){
    st.obj=makeStation(st.type)
    st.obj.position.set(st.x,0,st.z)
    if(st.remote){
      st.perimeter=makePerimeter(st.type)
      st.obj.add(st.perimeter)
    }
    scene.add(st.obj)
  }
  const patch=shadowPatch(),illuminate=cabinLighting(scene)
  scene.add(patch)
  // Construct only the room being entered. Hide enclosed machinery outdoors.
  function loadInterior(st){
    if(st.inside)return
    st.inside=new T.Group()
    const layout=plans[st.type]
    st.machines=makeFacilities(st.type,layout?.devices)
    st.panel=makePanel(st.type)
    st.shell=layout?makeLayout(st.type):makeInterior(st.type)
    st.shield=makeShield(st.type,st.shell.userData.atlas)
    st.shield.userData.update(st.maintenance!==false,0,false,st.repaired,true)
    st.inside.add(st.shell,st.shield,st.machines,st.panel)
    // With the broken hull, the sun stays active even indoors. Keep
    // directional light off surfaces behind the roof and outer shell.
    if(st===iceSite)st.inside.traverse(m=>{
      if(m.isMesh&&m.material?.isMeshStandardMaterial)m.receiveShadow=true
    })
    st.obj.add(st.inside)
  }
  function lighting(st=null,lock=false,level=0,taken=[],openHull=false){
    const visibleRoom=st||(openHull?iceSite:null)
    const mode=visibleRoom?.lightMode??(visibleRoom?.maintenance===false?2:0)
    if(items)items.visible=!st
    if(visibleRoom)loadInterior(visibleRoom)
    for(const s of stations){
      s.obj.userData.setLampColor(s.lightMode?lightColor(s.lightMode):null)
      if(s.inside)s.inside.visible=s===visibleRoom
      s.obj.visible=!st||s===st||lock||openHull
    }
    if(visibleRoom){
      const st=visibleRoom
      st.machines.userData.refreshLanguage()
      st.panel.userData.setMode(mode,st.maintenance!==false,st.repaired??level>stations.indexOf(st))
      st.shell.userData.setLightColor(mode?lightColor(mode):null)
      st.machines.userData.setPowered?.(level>stations.indexOf(st))
      st.machines.userData.setTank?.(taken.includes(st.id))
    }
    const inside=st&&!lock&&!openHull
    ground.visible=sky.visible=traces.visible=truck.visible=grid.visible=!inside
    grid.userData.power(level>0)
    sun.intensity=inside?0:3.73
    renderer.shadowMap.autoUpdate=!inside
    room.intensity=lock?13:openHull?4.5:0
    if(openHull)room.position.set(iceSite.x+8.85,2.84,iceSite.z-2)
    if(lock)room.position.set(st.x,3.48,st.z+2)
    hemi.intensity=inside?(mode===2 ? .18 : .36):.54
    fill.intensity=inside ? .045 : .21
    illuminate(visibleRoom,mode,plans[visibleRoom?.type]?.lamps)
    patch.visible=!!inside||openHull&&st===iceSite
    if(patch.visible)patch.position.set(player.x,.069,player.z)
  }
  const room=new T.PointLight(0xc2ecff,0,11,1.4)
  scene.add(room)
  const actor=createAstronaut(),truck=createRover()
  scene.add(actor,truck)
  function setRover(pos=rover){
    const {x,z,yaw}=pos
    const sx=Math.sin(yaw),cz=Math.cos(yaw)
    const sample=(a,b)=>heightAt(x+sx*a+cz*b,z-cz*a+sx*b)
    const front=sample(1.55,0),tail=sample(-1.55,0),left=sample(0,-1.08),right=sample(0,1.08)
    truck.rotation.set(Math.atan2(front-tail,3.1),-yaw,Math.atan2(right-left,2.16),'YXZ')
    truck.position.set(x,(front+tail+left+right)/4+.018,z)
  }
  setRover()
  const tmp=new T.Vector3(), eye=new T.Vector3()
  function render(dt,t,state){
    const {drive,indoor,cycling,first,speed,steer}=state
    if(!items){items=makeTreasures();scene.add(items)}
    items.userData.update(player,state.found,t)
    const {x,z,yaw,pitch,body,dy}=player
    const station=indoor||cycling?.s
    const openHull=!cycling&&(!indoor||indoor===iceSite)&&range(player,iceSite)<52
    const local=station||(openHull?iceSite:null)
    if(local){
      loadInterior(local)
      // A returning player may already be on the sill. Never sweep the
      // moving plate through the suit when loading a save or auto-walking.
      const onSill=Math.abs(z-local.z-bulkheads[local.type].z)<shieldMargin
      local.shield.userData.update(local.maintenance!==false,dt,onSill,local.repaired)
    }
    if(software&&dt>0){
      // Maintain crisp stationary frames, and trim fill cost only during motion.
      const signature=[x,z,yaw,pitch,body,dy,drive,first,state.stage,local?.lightMode,local?.shield.userData.progress,local?.shield.userData.lift,state.taken.join(),state.found.join(),state.cans,cycling?.t,stations[2].gate,stations[3].gate,rover.x,rover.z,rover.yaw].join('/')
      if(lastSignature&&lastSignature!==signature)lastMoved=t
      lastSignature=signature
      const moving=t-lastMoved<.32
      const scale=moving?Math.min(maxRatio,Math.sqrt(320000/(innerWidth*innerHeight))):maxRatio
      if(renderer.getPixelRatio()!==scale)renderer.setPixelRatio(scale)
      else if(!moving&&t-lastPaint<.65&&t>1.2)return
      lastPaint=t
    }
    // No scene cut at the torn bulkhead. Keep both sides rendered through
    // the opening and let the camera cross it before or after the player.
    setRover()
    traces.userData.update(player,rover,!indoor&&!cycling&&speed>0,drive)
    truck.userData.animate(t,drive?speed:0,steer,dt)
    const fp=first
    const height=(indoor||cycling&&z-cycling.s.z<4.5) ? .04 : ground.userData.sample(x,z)
    if(drive){
      if(actor.parent!==truck)truck.add(actor)
      actor.rotation.y=0;actor.position.copy(truck.userData.seat)
    }else{
      if(actor.parent!==scene)scene.add(actor)
      actor.rotation.y=-body;actor.position.set(x,height+dy+.012,z)
    }
    actor.visible=!fp
    actor.userData.animate(t,Math.abs(speed),dy>.03,drive)
    actor.userData.setOxygen(state.oxygen)
    if(drive) truck.localToWorld(eye.copy(truck.userData.eye))
    else eye.set(x,height+1.67+dy,z)
    if(fp){
      camera.position.copy(eye)
      if(!drive) camera.position.y+=Math.sin(t*10)*.012*Math.min(1,Math.abs(speed))
    }else{
      const dist=drive?8.4:cycling?2.6:indoor?3.25:4.53
      const anchor=drive ? 1.04 : indoor ? .61 : .30
      const al=Math.sin(yaw),co=Math.cos(yaw)
      const r=Math.cos(pitch)*dist
      const shoulder=cycling ? .28 : indoor ? .63 : 0
      let dx=-al*r+co*shoulder,dz=co*r+al*shoulder
      let dy=anchor-Math.sin(pitch)*dist
      // Keep the boom from crossing walls, the lunar surface or the ceiling.
      let m=1
      for(let j=1;j<=24;j++){
        const q=j/24, a=eye.x+dx*q,b=eye.z+dz*q
        const nearShield=station&&Math.abs(b-station.z-bulkheads[station.type].z)<.61
        const overhead=nearShield&&station.shield.userData.lift===1?raisedClearance-.15:2.82
        const blocked=nearShield&&(eye.y+dy*q>overhead||station.shield.userData.progress<1) ? true :
          cycling ? !lockSpace(cycling,a,b,true)||eye.y+dy*q>2.85 :
          openHull&&inBreach(a,b,true) ? eye.y+dy*q>3.12 :
          openHull&&b-iceSite.z>=breach.lip ? !outside(a,b,.22)||!wallsClear(a,b,.18,drive) :
          indoor ? !insideDeck(a-indoor.x,b-indoor.z,true,indoor)||eye.y+dy*q>3.86 :
          !outside(a,b,.22)||!wallsClear(a,b,.18,drive)
        if(blocked){
          m=(j-1)/24;break
        }
      }
      if(m*dist<1.52&&!drive){actor.visible=false;camera.position.copy(eye)}
      else{
        camera.position.set(eye.x+dx*m,eye.y+dy*m,eye.z+dz*m)
        camera.position.y=Math.max(camera.position.y,(indoor?.04:heightAt(camera.position.x,camera.position.z))+.31)
      }
    }
    camera.rotation.set(pitch,-yaw,0,'YXZ')
    sky.position.copy(camera.position)
    const lx=8*Math.round(x/8),lz=8*Math.round((z-9)/8)
    sun.target.position.set(lx,0,lz);sun.position.set(lx-60,28,lz+15)
    const sealed=cycling&&cycling.outer===0&&player.z-cycling.s.z<3.95
    lighting(station,!!cycling,state.stage,state.taken,openHull)
    if(sealed){sun.intensity=0;ground.visible=false;grid.visible=false}
    if(openHull||station===iceSite)iceSite.machines.userData.setCans?.(state.cans)
    renderer.render(scene,camera)
  }
  function project(x,y,z){
    tmp.set(x,y,z).project(camera)
    return {x:(.5+.5*tmp.x)*innerWidth,y:(.5-.5*tmp.y)*innerHeight,front:tmp.z<1}
  }
  const dish=stations[4].obj
  const remote=new T.PerspectiveCamera(52,1,.3,2300)
  const mount=new T.Vector3(),axis=new T.Vector3(),origin=new T.Vector3()
  const standBy=[Math.atan2(-.526,-.746),Math.atan2(.506,Math.hypot(.526,.746))]
  function parkDish(aligned){
    dish.userData.setAim(...(aligned?[earthYaw,earthElevation]:standBy))
    lastSignature=''
    lobbyAspect=0
    lastPaint=-1
  }
  // Use the roof camera for the whole tracking view. The crosshair is the
  // boresight projected at infinity, in the same coordinates as the Earth.
  function roof(yaw,elevation,moving){
    dish.userData.setAim(yaw,elevation)
    const scale=software&&moving?Math.min(maxRatio,Math.sqrt(480000/(innerWidth*innerHeight))):maxRatio
    if(renderer.getPixelRatio()!==scale)renderer.setPixelRatio(scale)
    const aspect=innerWidth/innerHeight,narrow=aspect<1.05
    remote.fov=narrow?69:52
    remote.aspect=aspect
    remote.updateProjectionMatrix()
    mount.copy(dish.userData.dishPivot).add(dish.position)
    const camYaw=earthYaw-(narrow ? .065 : .182),camPitch=narrow ? -.022 : .079
    remote.rotation.set(camPitch,-camYaw,0,'YXZ')
    const depth=narrow?Math.max(19,14/aspect):24.5
    const shift=narrow ? -.19*aspect : -.157*Math.min(aspect,1.85)
    remote.position.set(-shift*depth,(narrow?.11:.068)*depth,depth).applyQuaternion(remote.quaternion).add(mount)
    sky.position.copy(remote.position)
    lighting()
    sun.target.position.copy(mount)
    sun.position.copy(mount).add(tmp.set(-60,28,15))
    renderer.render(scene,remote)
    function pixel(v){
      tmp.copy(v).project(remote)
      return {x:(1+tmp.x)*innerWidth/2,y:(1-tmp.y)*innerHeight/2,front:tmp.z<1}
    }
    function infinity(v){return pixel(origin.copy(remote.position).addScaledVector(v,1310))}
    axis.set(Math.sin(yaw)*Math.cos(elevation),Math.sin(elevation),-Math.cos(yaw)*Math.cos(elevation))
    const axisPixel=infinity(axis),earthPixel=infinity(earthVector)
    const feedPixel=pixel(origin.copy(mount).addScaledVector(axis,6.98))
    return {earthPixel,axisPixel,feedPixel,angle:axis.angleTo(earthVector),
      radius:innerHeight*.0765/(2*Math.tan(remote.fov*Math.PI/360))*(narrow?1.03:1.045)}
  }
  function pickHeading(x,y){
    tmp.set(x/innerWidth*2-1,1-y/innerHeight*2,.25).unproject(remote).sub(remote.position).normalize()
    return [Math.atan2(tmp.x,-tmp.z),Math.asin(tmp.y)]
  }
  const landed={...rover}
  function filmFrame(n,f,t){
    const aspect=innerWidth/innerHeight,portrait=aspect<1.05
    const scale=software?Math.min(maxRatio,Math.sqrt(510000/(innerWidth*innerHeight))):maxRatio
    if(renderer.getPixelRatio()!==scale)renderer.setPixelRatio(scale)
    remote.aspect=aspect
    const s=f*f*(3-2*f),u=.6*f+.4*s
    lighting()
    if(items)items.visible=false
    traces.visible=false
    actor.visible=truck.visible=n===4
    if(n===4){
      if(actor.parent!==scene)scene.add(actor)
      actor.position.set(0,ground.userData.sample(0,8.6)+.012,8.6)
      actor.rotation.y=0
      actor.userData.animate(t,0,false,false)
      setRover(landed)
      truck.userData.animate(t,0,0,.016)
    }
    const cam=remote.position
    remote.rotation.order='YXZ'
    if(n===0){
      // A telephoto view of Earth, drifting above the rim of the basin.
      cam.set(113-23*f,12-8*u,66-10*f)
      remote.fov=portrait?38:25+3*f
      remote.rotation.set(portrait?.097:.194-.026*u,-earthYaw+(portrait?.015:.105*aspect+.018*f),0)
      mount.set(cam.x-18,0,cam.z-22)
      dish.userData.setAim(earthYaw,earthElevation)
    }else if(n===1){
      mount.copy(dish.userData.dishPivot).add(dish.position)
      const lost=clamp((f-.215)*1.59,0,1),spin=lost*lost*(3-2*lost)
      const shake=Math.sin(lost*Math.PI)*Math.exp(-lost*1.8)
      dish.userData.setAim(earthYaw+(standBy[0]-earthYaw)*spin,earthElevation+(standBy[1]-earthElevation)*spin)
      cam.copy(mount).add(tmp.set(17-21*u,4.4+1.4*f,16+4*Math.sin(f*2.2)))
      remote.fov=portrait?74:48
      remote.lookAt(tmp.copy(mount).add(axis.set(0,1.25,0)))
      remote.rotateZ(.026*shake*Math.sin(t*32))
      remote.rotateX(.014*shake*Math.cos(t*45))
    }else if(n===2||n===3){
      const st=stations[n],ice=n===2
      const a=ice?-.77+.45*u:.78-.55*u
      const d=(ice?86-23*u:72-20*u)*(portrait?1.16:1)
      cam.set(st.x+Math.sin(a)*d,ice?35-20*u:11+16*u,st.z+Math.cos(a)*d)
      mount.set(st.x,ice?7:6,st.z+(ice?4:-4))
      remote.fov=portrait?68:46
      remote.lookAt(mount)
    }else{
      // End at the exact third-person landing viewpoint.
      const e=1-(1-f)**2
      mount.set(0,0,0)
      cam.set(6.4*(1-e),2.19+1.2*(1-e),13.12+1.98*(1-e))
      remote.fov=portrait?69:60
      remote.rotation.set(-.048+.055*(1-e),.678*(1-e),0)
    }
    sky.position.copy(cam)
    remote.updateProjectionMatrix()
    sun.target.position.copy(mount)
    sun.position.copy(mount).add(tmp.set(-60,28,15))
    renderer.render(scene,remote)
  }
  // A low portrait shot using the EVA rig, the real lunar horizon and sky.
  function titleFrame(t,force=false){
    const aspect=innerWidth/innerHeight,portrait=aspect<1.02
    if(software&&!force&&lobbyAspect===aspect)return
    lobbyAspect=aspect
    if(renderer.getPixelRatio()!==maxRatio)renderer.setPixelRatio(maxRatio)
    remote.aspect=aspect;remote.fov=portrait?48:37
    remote.near=.06;remote.updateProjectionMatrix()
    const x=-53,z=6,y=ground.userData.sample(x,z)
    lighting();traces.visible=truck.visible=false
    if(actor.parent!==scene)scene.add(actor)
    actor.visible=true;actor.rotation.y=2.28
    actor.position.set(x,y+.014,z)
    actor.userData.animate(t,0,false,false);actor.userData.setOxygen(100)
    if(items)items.visible=false
    const yaw=-earthYaw+.011,dist=portrait?2.28:1.67
    const offset=(portrait?.76:.54)*Math.tan(remote.fov*Math.PI/360)*aspect*dist
    remote.rotation.set(portrait?.021:.063,yaw,0,'YXZ')
    remote.position.set(-offset,0,dist).applyAxisAngle(axis.set(0,1,0),yaw)
    remote.position.add(tmp.set(x,y+(portrait?1.57:1.42),z))
    sky.position.copy(remote.position)
    sun.target.position.copy(actor.position);sun.position.copy(actor.position).add(tmp.set(-36,24,7))
    sun.intensity=2.7;hemi.intensity=.68;fill.intensity=.29
    renderer.render(scene,remote)
    remote.near=.3
    lastSignature='';lastPaint=-1
  }
  function dispose(){
    renderer.dispose()
    renderer.forceContextLoss()
  }
  return {render,titleFrame,filmFrame,project,dispose,roof,parkDish,standBy,pickHeading}
}
