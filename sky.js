import * as T from 'three'
import globe from './globe.jpg'

export const earthVector=new T.Vector3(-.196,.244,-1).normalize()
export const earthYaw=Math.atan2(earthVector.x,-earthVector.z)
export const earthElevation=Math.asin(earthVector.y)

// All sky geometry follows the camera translation, but never its rotation.
export function makeSky(){
  const sky=new T.Group()
  let seed=9847
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const size=256, a=Uint8Array.from({length:size*size},()=>rnd()*256)
  const random=new T.DataTexture(a,size,size,T.RedFormat)
  random.magFilter=random.minFilter=T.LinearFilter
  random.wrapS=random.wrapT=T.RepeatWrapping
  random.needsUpdate=true
  const skyMat=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{noiseTex:{value:random}},
    vertexShader:'varying vec3 vDir; void main(){vDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`
      uniform sampler2D noiseTex;
      varying vec3 vDir;
      void main(){
        vec3 d=normalize(vDir);
        float band=dot(d,normalize(vec3(-0.40,1.,0.29)));
        float haze=exp(-abs(band)*8.);
        float b=exp(-abs(band-0.03)*20.);
        vec2 st=d.xy+d.z*.3;
        float dust=texture2D(noiseTex,st*.06).r*.5+texture2D(noiseTex,st*.12).r*.30+texture2D(noiseTex,st*.4).r*.2;
        float grain=texture2D(noiseTex,st*2.).r-.5;
        float stars=texture2D(noiseTex,st*5.).r-.5;
        float amount=(dust*dust+.04)*haze*(.88+grain*.54+stars*.38);
        vec3 col=vec3(.012,.022,.042)+vec3(.029,.046,.07)*exp(-max(d.y,0.)*4.);
        col+=amount*vec3(.077,.122,.185)+b*dust*vec3(.04,.031,.027);
        float x=distance(d,normalize(vec3(-60.,28.,15.)));
        col+=vec3(1.,.86,.66)*(.005/(.012+x*x)+.11*exp(-x*9.)+smoothstep(.016,.012,x));
        gl_FragColor=vec4(col+stars*.012,1.);
      }`
  })
  const dome=new T.Mesh(new T.SphereGeometry(1800,48,24),skyMat)
  dome.renderOrder=-9;sky.add(dome)
  const pos=[],light=[]
  for(let i=0;i<12300;i++){
    const az=rnd()*Math.PI*2, y=rnd(), r=Math.sqrt(1-y*y)
    let d=new T.Vector3(Math.sin(az)*r,y,Math.cos(az)*r)
    const band=Math.abs(-d.x*.4+d.y+.29*d.z)
    if(rnd()>.46+.6*Math.exp(-band*10))continue
    pos.push(...d.multiplyScalar(1600).toArray())
    light.push(Math.pow(rnd(),4),rnd())
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('brightness',new T.Float32BufferAttribute(light,2))
  const sm=new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`attribute vec2 brightness;varying vec2 b;
      void main(){b=brightness;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=1.3+b.x*2.4;}`,
    fragmentShader:`varying vec2 b;void main(){float d=distance(gl_PointCoord,vec2(.5));
    vec3 c=mix(vec3(.65,.8,1.),vec3(1.,.963,.88),b.y);
    gl_FragColor=vec4(c,(.42+.55*b.x)*exp(-d*d*19.));}`
  })
  const points=new T.Points(g,sm);points.renderOrder=-8;sky.add(points)
  // Orthographic globe projection onto the NASA Blue Marble eastern hemisphere.
  const earthMat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{planet:{value:new T.TextureLoader().load(globe)},noiseTex:{value:random}},
    vertexShader:'varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`
    varying vec2 vUv;
    uniform sampler2D planet,noiseTex;
    float f(vec2 p) {return texture2D(noiseTex,p/256.).r;}
    float clouds(vec2 p) {
      float n=0.,k=.54;
      for(int i=0;i<7;i++){
        n+=k*f(p);
        p=mat2(1.69,1.24,-1.24,1.69)*p;
        k*=.558;
      }
      return n;
    }
    void main(){
      vec2 p=(vUv-.5)*3.4;
      float r=length(p);
      float z=sqrt(max(0.,1.-r*r));
      vec3 n=normalize(vec3(p,z));
      float l=dot(n,normalize(vec3(-.9,.52,.24)));
      float bright=smoothstep(-.12,.54,l);
      vec2 q=mat2(.96,.28,-.28,.96)*p;
      float lat=asin(clamp(q.y,-1.,1.));
      vec2 uv=vec2(.5+atan(q.x,z)/3.141593,.5+lat/3.141593);
      vec2 v=uv*vec2(20.,27.);
      vec2 w=vec2(clouds(v*.44),clouds(v*.38+41.));
      float fog=clouds(v+4.*w);
      vec3 color=texture2D(planet,uv).rgb;
      vec3 ocean=mix(vec3(.07,.26,.54),color*vec3(.77,.89,.97),smoothstep(.04,.28,color.g));
      ocean+=vec3(.04,.09,.16);
      float cloud=smoothstep(.525,.79,fog)*.94;
      color=mix(ocean,vec3(.93,.98,1.),cloud);
      color=mix(color,vec3(.32,.64,1.),pow(1.-z,2.)*.84);
      color*=smoothstep(-.12,.28,l)*(.67+.41*max(l,0.));
      color+=vec3(.008,.016,.041);
      float rim=exp(-abs(1.-r)*40.);
      color+=vec3(.35,.68,1.)*rim*(.17+.75*bright);
      float alpha=1.-smoothstep(.991,1.008,r);
      if(r>1.0){
        color=vec3(.31,.67,1.);
        alpha=(.17+.83*bright)*(rim+.20*exp(-abs(1.-r)*6.));
      }
      gl_FragColor=vec4(color,alpha);
    }`
  })
  const earth=new T.Mesh(new T.PlaneGeometry(341,341),earthMat)
  earth.position.copy(earthVector).multiplyScalar(1310)
  earth.lookAt(0,0,0);earth.renderOrder=-7;sky.add(earth)
  return sky
}
