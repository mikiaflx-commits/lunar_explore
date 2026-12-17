import * as THREE from 'three'

// A seamless packed tile. The red channel models dust, green holds stripping
// and tool marks, blue is the brushed grain, alpha has small impact pits.
function metalTexture(){
  const n=512,size=n*n,field=new Float32Array(size)
  let seed=5987
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for(let freq=4;freq<=n;freq*=2){
    const samples=Float32Array.from({length:freq*freq},()=>random()-.5)
    const f=freq/n, k=(4/freq)**.43
    for(let j=0;j<n;j++){
      const y=j*f,b=Math.floor(y),v=y-b
      const y0=b*freq,y1=((b+1)%freq)*freq
      for(let i=0;i<n;i++){
        const x=i*f,a=Math.floor(x),u=x-a,c=(a+1)%freq
        field[j*n+i]+=k*((1-v)*(samples[y0+a]*(1-u)+samples[y0+c]*u)+
                            v*(samples[y1+a]*(1-u)+samples[y1+c]*u))
      }
    }
  }
  const data=new Uint8ClampedArray(size*4)
  const index=(x,y)=>4*(((y&511)<<9)|(x&511))
  for(let j=0;j<n;j++){
    const line=random()
    for(let i=0;i<n;i++){
      const p=j*n+i,k=p*4
      data[k]=132+143*field[p]
      data[k+1]=128
      data[k+2]=67+random()*89+line*31
      data[k+3]=126
    }
  }
  for(let i=0;i<2950;i++){
    const x=random()*n,y=random()*n,slope=random()*Math.PI
    const dx=Math.cos(slope),dy=Math.sin(slope)
    const length=2+55*random()**8,t=(random()-.46)*123
    for(let j=0;j<length;j++){
      const k=index(Math.floor(x+j*dx),Math.floor(y+j*dy))
      data[k+1]+=t*(.3+.7*random())*Math.sin(j*Math.PI/length)
    }
  }
  for(let i=0;i<4600;i++){
    const x=random()*n,y=random()*n,r=.38+2.1*random()**5
    for(let j=-3;j<=3;j++)for(let k=-3;k<=3;k++){
      const d=Math.hypot(k,j)/r
      if(d<1.45)data[index((x|0)+k,(y|0)+j)+3]+=d>1?24:-83*(1-d)
    }
  }
  const map=new THREE.DataTexture(new Uint8Array(data.buffer),n,n)
  map.wrapS=map.wrapT=THREE.RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=THREE.LinearMipmapLinearFilter
  map.magFilter=THREE.LinearFilter
  map.anisotropy=4
  map.needsUpdate=true
  return map
}

export function cladding(){
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.66,metalness:.17})
  const metal=metalTexture()
  // Face UVs are stored in metres. A machined groove stays the same width on
  // small panels and large bulkheads. Below a pixel we fade the relief away.
  material.onBeforeCompile=shader=>{
    shader.uniforms.scrapes={value:metal}
    shader.vertexShader='attribute vec4 faceSpan; varying vec4 metric; varying vec3 shellPt; varying vec3 localN;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      metric=faceSpan;
      shellPt=(modelMatrix*vec4(position,1.)).xyz;
      localN=mat3(modelMatrix)*normal;
    `)
    shader.fragmentShader='uniform sampler2D scrapes; varying vec4 metric; varying vec3 shellPt; varying vec3 localN;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 n0=abs(normalize(localN));
      vec2 uv=(n0.y>.67 ? shellPt.xz : n0.x>.707 ? shellPt.zy : shellPt.xy);
      vec4 micro=texture2D(scrapes,uv*.779)-.5;
      vec4 film=texture2D(scrapes,uv*vec2(.304,.181)+.393)-.5;
      vec2 inset=metric.zw-abs(metric.xy);
      float dist=min(inset.x,inset.y);
      float minor=min(metric.z,metric.w);
      float bevel=clamp(minor*.37,.002,.022);
      float pix=max(.0001,fwidth(dist));
      float weight=step(.001,minor)*(1.-smoothstep(bevel*.5,bevel*4.,pix));
      float rim=weight*(1.-smoothstep(0.,bevel+pix,dist));
      float gap=weight*smoothstep(.125,.35,minor)*(1.-smoothstep(.001,.004+pix,abs(dist-.023)));
      float eroded=clamp(abs(micro.g)*2.+rim*(.67+micro.b*1.4),0.,1.);
      float dust=1.-smoothstep(-.23,1.52,shellPt.y+film.r*.68+micro.r*.16);
      float shade=1.-.24*max(0.,-localN.y);
      float grain=1.+micro.r*.133+micro.b*.148+micro.g*1.35+micro.a*.85+film.r*.16;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.215,.222,.217),eroded*.43);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.19,.172,.151),dust*.42);
      diffuseColor.rgb*=grain*shade*(1.-.61*dust)*(1.-gap*.49);
      float relief=.0017*(micro.a+micro.g)+.00047*micro.r-.33*bevel*rim*rim-.0024*gap;
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+.19*dust-.24*eroded+film.r*.24,.32,.94);
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 dxs=-dFdx(vViewPosition),dys=-dFdy(vViewPosition);
      vec3 tx=cross(dys,normal),ty=cross(normal,dxs);
      float detS=dot(dxs,tx);
      vec3 tilt=tx*dFdx(relief)+ty*dFdy(relief);
      normal=normalize(normal-clamp(tilt*sign(detS)/max(abs(detS),1.e-8),-.42,.42));
    `)
  }
  return material
}

// Convex cut corners for the larger structural members. Twenty-six planar
// facets (44 triangles) preserve highlights and silhouette without tessellating
// the broad flat surfaces as a subdivided rounded cube would.
const forms=new Map()
export function castBox(w,h,d){
  const key=w+'|'+h+'|'+d
  if(forms.has(key))return forms.get(key)
  const sizes=[w,h,d], cut=Math.min(.069,.232*Math.min(w,h,d))
  const inside=sizes.map(size=>.5-cut/size)
  const signs=[-1,1],vertices=[],spans=[]
  const temp=new THREE.Vector3()
  function face(points,axis=-1){
    const dirs=points.map(p=>new THREE.Vector3(...p))
    const a=dirs[0]
    const n=temp.subVectors(dirs[1],a).cross(dirs[2].clone().sub(a))
    if(n.dot(a)<0)points.reverse()
    for(let i=2;i<points.length;i++)for(const p of [points[0],points[i-1],points[i]]){
      vertices.push(...p)
      if(axis<0)spans.push(0,0,0,0)
      else{
        const x=(axis+1)%3,y=(axis+2)%3
        spans.push(p[x]*sizes[x],p[y]*sizes[y],inside[x]*sizes[x],inside[y]*sizes[y])
      }
    }
  }
  for(let i=0;i<3;i++){
    const u=(i+1)%3,v=(i+2)%3
    function point(a,b,c){const p=[];p[i]=a;p[u]=b;p[v]=c;return p}
    for(const s of signs){
      face([point(s*.5,-inside[u],-inside[v]),point(s*.5,inside[u],-inside[v]),
        point(s*.5,inside[u],inside[v]),point(s*.5,-inside[u],inside[v])],i)
      for(const k of signs)face([
        point(s*.5,k*inside[u],-inside[v]),point(s*.5,k*inside[u],inside[v]),
        point(s*inside[i],k*.5,inside[v]),point(s*inside[i],k*.5,-inside[v])])
    }
  }
  for(const x of signs)for(const y of signs)for(const z of signs){
    face([[x*.5,y*inside[1],z*inside[2]],[x*inside[0],y*.5,z*inside[2]],[x*inside[0],y*inside[1],z*.5]])
  }
  const g=new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
  g.setAttribute('faceSpan',new THREE.Float32BufferAttribute(spans,4))
  g.computeVertexNormals()
  forms.set(key,g)
  return g
}
