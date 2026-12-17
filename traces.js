import * as THREE from 'three'
import {heightAt} from './terrain.js'

// Alpha-only marks retain the detail of the underlying regolith. The tread
// repeat is two of the 28 lugs around a 45 cm radius wheel.
const treadLength = 4 * Math.PI * .45 / 28
const clamp = x => Math.min(1, Math.max(0, x))
function imprint(type) {
  const n = 128, pixels = new Uint8Array(n*n*4).fill(255)
  let seed = 1934
  const random = () => ((seed = Math.imul(1664525,seed)+1013904223 >>> 0) / 4294967296) - .5
  for(let j=0;j<n;j++) for(let i=0;i<n;i++) {
    const x = Math.abs(2*(i+.5)/n-1), y = 2*(j+.5)/n-1
    const grit = random()
    let alpha
    if(type==='contact') {
      const r2 = x*x+y*y
      alpha = (.66*Math.exp(-8*r2)+.27*Math.exp(-3*r2))*clamp(4-4*r2)
    } else if(type==='tire') {
      const u = x+grit*.053
      const ridge = Math.cos(2*Math.PI*(y-u*.57+random()*.06))
      const edge = clamp((.78-u)*9)
      const bevel = clamp(1-Math.abs(u-.684)*24)
      alpha = edge*(.124+.158*clamp(.5+ridge*2.2)+.075*bevel)+.049*clamp((.97-u)*4)
      alpha *= 1+.56*grit
    } else {
      const r = Math.pow((x/.72)**6+(y/.8)**6,1/6)+.037*grit
      const bar = clamp(.48+1.9*Math.sin(11*Math.PI*y))
      alpha = clamp((1.04-r)*15)*(.15+.25*bar)*(1+grit*.57)+.047*clamp(5.8-5*r)
    }
    pixels[(j*n+i)*4+3] = Math.round(255*clamp(alpha))
  }
  const texture = new THREE.DataTexture(pixels,n,n)
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

// One bounded, indexed mesh for each material. New patches reuse the oldest
// entries. The terrain sampler also works on non-planar crater rims.
function patches(root,type,count,nx,nz,sample) {
  const vertices = (nx+1)*(nz+1), triangles = nx*nz*2
  const geometry = new THREE.BufferGeometry()
  const points = new THREE.BufferAttribute(new Float32Array(count*vertices*3),3)
  const uv = new THREE.BufferAttribute(new Float32Array(count*vertices*2),2)
  const indices = new Uint16Array(count*triangles*3)
  points.setUsage(THREE.DynamicDrawUsage)
  let ix=0
  for(let patch=0;patch<count;patch++) {
    for(let j=0;j<=nz;j++) for(let i=0;i<=nx;i++) {
      const a = patch*vertices+j*(nx+1)+i
      uv.setXY(a,i/nx,j/nz)
      if(i===nx||j===nz) continue
      const b = a+nx+1
      indices[ix++]=a; indices[ix++]=a+1; indices[ix++]=b
      indices[ix++]=b; indices[ix++]=a+1; indices[ix++]=b+1
    }
  }
  geometry.setAttribute('position',points)
  geometry.setAttribute('uv',uv)
  geometry.setIndex(new THREE.BufferAttribute(indices,1))
  geometry.setDrawRange(0,0)
  const material = new THREE.MeshBasicMaterial({
    color:0x080b10,map:imprint(type),transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-.6,polygonOffsetUnits:-1,
    side:THREE.DoubleSide,forceSinglePass:true,toneMapped:false
  })
  const mesh = new THREE.Mesh(geometry,material)
  mesh.name = 'Regolith / '+type
  mesh.frustumCulled = false
  mesh.renderOrder = type==='contact'?2:1
  root.add(mesh)
  const lift = sample===heightAt?.014:.007
  let cursor=0, used=0
  function segment(ax,az,ac,as,bx,bz,bc,bs,width,offset=0) {
    const base = cursor*vertices
    let k = base
    for(let j=0;j<=nz;j++) {
      const t = j/nz
      const xx = ax+(bx-ax)*t, zz = az+(bz-az)*t
      const c = ac+(bc-ac)*t, s = as+(bs-as)*t
      for(let i=0;i<=nx;i++) {
        const side = (i/nx-.5)*width+offset
        const x = xx+c*side, z = zz+s*side
        points.setXYZ(k++,x,sample(x,z)+lift,z)
      }
    }
    points.addUpdateRange(base*3,vertices*3)
    points.needsUpdate=true
    cursor=(cursor+1)%count
    if(used<count) geometry.setDrawRange(0,++used*triangles*3)
  }
  function stamp(x,z,c,s,side,forward,w,h) {
    x += side*c+forward*s
    z += side*s-forward*c
    const dx = .5*h*s, dz = -.5*h*c
    segment(x-dx,z-dz,c,s,x+dx,z+dz,c,s,w)
  }
  function reset() {
    used=cursor=0
    points.clearUpdateRanges()
    geometry.setDrawRange(0,0)
  }
  return {segment,stamp,reset}
}

export function makeTraces(player,rover,sample=heightAt) {
  const root = new THREE.Group()
  root.name = 'Surface traces'
  const tires = patches(root,'tire',1600,3,1,sample)
  const soles = patches(root,'sole',120,2,2,sample)
  const contact = patches(root,'contact',8,4,4,sample)
  const start = {x:rover.x,z:rover.z}
  let tx=rover.x,tz=rover.z,tc=Math.cos(rover.yaw),ts=Math.sin(rover.yaw)
  let px=player.x,pz=player.z,foot=-1
  function lay(x,z,c,s) {
    for(const side of [-1.052,1.052])
      tires.segment(tx,tz,tc,ts,x,z,c,s,.535,side)
    tx=x; tz=z; tc=c; ts=s
  }
  function seedTracks() {
    tires.reset()
    soles.reset()
    const c=tc, s=ts, x=tx, z=tz
    // Start at the last axle minus seven metres and run under the chassis.
    tx=x-42*treadLength*s
    tz=z+42*treadLength*c
    for(let i=41;i>=0;i--)lay(x-i*treadLength*s,z+i*treadLength*c,c,s)
  }
  seedTracks()
  function update(actor,car,walking,driving) {
    const c=Math.cos(car.yaw),s=Math.sin(car.yaw)
    let d=Math.hypot(car.x-tx,car.z-tz)
    if(d>3 || !driving && d>treadLength) {
      tx=car.x; tz=car.z; tc=c; ts=s
      if(d>3 && Math.hypot(tx-start.x,tz-start.z)<.1) seedTracks()
    } else if(driving) {
      // Interpolate between samples so frame rate cannot stretch the tread.
      while(d>=treadLength) {
        const f=treadLength/d
        const u=tc+(c-tc)*f, v=ts+(s-ts)*f, len=Math.hypot(u,v)||1
        lay(tx+(car.x-tx)*f,tz+(car.z-tz)*f,u/len,v/len)
        d-=treadLength
      }
    }
    const a=Math.cos(actor.body),b=Math.sin(actor.body)
    const stride=.85
    let distance=Math.hypot(actor.x-px,actor.z-pz)
    if(!walking||driving||actor.dy>.04||distance>2.7) {
      px=actor.x; pz=actor.z; distance=0
    } else {
      while(distance>=stride) {
        px+=(actor.x-px)*stride/distance
        pz+=(actor.z-pz)*stride/distance
        foot*=-1
        soles.stamp(px,pz,a,b,foot*.141,.06,.305,.435)
        distance-=stride
      }
    }
    // Contact occlusion stays close to the soles and the six tire patches.
    contact.reset()
    for(const side of [-1.052,1.052])for(const axle of [-1.49,0,1.49])
      contact.stamp(car.x,car.z,c,s,side,axle,1.12,1.25)
    if(!driving && !(actor.dy>.1)) {
      const swing=.165*Math.sin(Math.PI*distance/stride)*foot
      for(const side of [-1,1])
        contact.stamp(actor.x,actor.z,a,b,.143*side,.068-side*swing,.56,.846)
    }
  }
  root.userData.update=update
  update(player,rover,false,false)
  return root
}
