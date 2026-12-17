import * as T from 'three'

// One repeatable tile holds the regolith dust, micro-scratches and woven
// fibres shared by the moving equipment. Channel packing keeps it under 1 MB.
function finishTile(){
  let state=0x1546c3
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
  const w=512,count=w*w
  const grain=new Uint8ClampedArray(4*count), field=new Float32Array(count)
  for(let n=4;n<=w;n*=2){
    const layer=Float32Array.from({length:n*n},()=>random()-.5)
    const amount=Math.pow(4/n,.26)
    for(let y=0;y<w;y++){
      const j=y*n/w,fy=j%1,a=(j|0)*n,b=((a+n)%(n*n))
      for(let x=0;x<w;x++){
        const i=x*n/w,fx=i%1,l=i|0,r=(l+1)%n
        field[x+y*w]+=amount*((layer[a+l]*(1-fx)+layer[a+r]*fx)*(1-fy)+
          (layer[b+l]*(1-fx)+layer[b+r]*fx)*fy)
      }
    }
  }
  for(let i=0;i<count;i++){
    const x=i%w,y=i>>9
    const cross=(((x>>3)+(y>>3))&1)
    const warp=Math.cos(x*Math.PI/4),weft=Math.cos(y*Math.PI/4)
    grain[i*4]=127+field[i]*104
    grain[i*4+1]=random()*255
    grain[i*4+2]=134+54*(cross?warp:weft)+32*(cross?weft:warp)+46*(random()-.5)
    grain[i*4+3]=0
  }
  for(let i=0;i<425;i++){
    const x=w*random(),y=w*random(),a=random()*6.28
    const n=4+Math.floor(54*random()**4),strength=75+160*random()
    for(let j=0;j<n;j++){
      const px=Math.floor(x+j*Math.cos(a))&511,py=Math.floor(y+j*Math.sin(a))&511
      grain[4*(py*w+px)+3]=strength*Math.sin(Math.PI*j/n)
    }
  }
  const tex=new T.DataTexture(new Uint8Array(grain.buffer),w,w)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.generateMipmaps=true
  tex.magFilter=T.LinearFilter
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.anisotropy=2
  tex.needsUpdate=true
  return tex
}
const finish=finishTile()

// Finish coordinates are evaluated in joint space. They stay attached to
// the material when a wheel turns, the astronaut walks or the visor moves.
function compound(metal,cloth){
  const mat=new T.MeshStandardMaterial({
    vertexColors:true,
    roughness:cloth?.92:metal?.38:.57,
    metalness:cloth?.015:metal?.53:.1
  })
  mat.customProgramCacheKey=()=>cloth?'eva-weave':metal?'eva-metal':'eva-enamel'
  mat.onBeforeCompile=shader=>{
    shader.uniforms.finishMap={value:finish}
    const varying='varying vec3 evaPosition; varying vec3 evaNormal;\n'
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      evaPosition=position;
      evaNormal=normal;`)
    shader.fragmentShader=varying+'uniform sampler2D finishMap;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        vec3 coord=evaPosition*${cloth?'6.3':'3.8'};
        vec3 blend=abs(evaNormal);
        blend*=blend; blend*=blend;
        blend/=max(dot(blend,vec3(1.)),.001);
        vec4 finish=texture2D(finishMap,coord.zy)*blend.x+
                    texture2D(finishMap,coord.xz)*blend.y+
                    texture2D(finishMap,coord.xy)*blend.z;
        vec3 micro=finish.rgb-.5;
        float grit=finish.a;
        diffuseColor.rgb*=1.+micro.r*.19+micro.g*.128+micro.b*${cloth?'.72':'.056'};
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.44,.43,.415),grit*${cloth?'.12':'.35'});
        `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+micro.r*.225+micro.g*.09-grit*.26,.125,.99);
        `)
      .replace('#include <opaque_fragment>',`
        vec3 v=normalize(vViewPosition);
        float fr=pow(clamp(1.-dot(v,normal),0.,1.),3.);
        ${cloth?`
          outgoingLight+=fr*diffuseColor.rgb*.18;
        `:`
          vec3 rr=inverseTransformDirection(reflect(-v,normal),viewMatrix);
          vec3 cold=vec3(.24,.28,.34)*(1.-smoothstep(-.19,.09,rr.y));
          float sheen=pow(max(dot(rr,normalize(vec3(-.82,.51,.21))),0.),15.);
          float glint=pow(max(1.-abs(rr.y-.044),0.),55.);
          vec3 reflected=cold+vec3(.8,.74,.6)*sheen+vec3(.5,.6,.72)*glint;
          outgoingLight+=reflected*(fr*.27+${metal?'.28':'.036'});
          outgoingLight+=vec3(.305,.385,.46)*fr*${metal?'.35':'.147'};
        `}
        #include <opaque_fragment>`)
  }
  return mat
}
export const painted=compound(false,false)
export const metal=compound(true,false)
export const textile=compound(false,true)

// A wide-angle reflection evaluated from the view ray. The spectral tint
// belongs to the inner gold film. The clear outer shell adds a second,
// untinted grazing reflection, with tiny abrasions in the top coat.
export const visor=new T.ShaderMaterial({
  uniforms:{finishMap:{value:finish}},
  vertexShader:`
    varying vec3 n;
    varying vec3 eye;
    varying vec3 local;
    varying float rim;
    void main(){
      vec4 pos=modelMatrix*vec4(position,1.);
      eye=pos.xyz-cameraPosition;
      n=vec3(vec4(normalMatrix*normal,0.)*viewMatrix);
      local=position;
      rim=uv.y;
      gl_Position=projectionMatrix*viewMatrix*pos;
    }`,
  fragmentShader:`
    varying vec3 n;
    varying vec3 eye;
    varying vec3 local;
    varying float rim;
    uniform sampler2D finishMap;
    float fleck(vec2 p){return texture2D(finishMap,p).r-.5;}
    void main(){
      vec3 V=normalize(eye),N=normalize(n);
      vec3 ray=reflect(V,N);
      vec3 sun=normalize(vec3(-.826,.55,.163));
      float grazing=1.-clamp(dot(-V,N),0.,1.);
      float fresnel=pow(grazing,3.);
      float az=atan(ray.x,ray.z)*.15915494;
      vec2 radial=vec2(sin(6.28318*az),cos(6.28318*az));
      float mountains=.082+fleck(radial*1.83)*.112+fleck(radial*5.7)*.056;
      float h=ray.y-mountains;
      float roll=max(.0015,fwidth(h)*.6);
      float exposure=max(dot(sun,ray),0.);
      vec3 top=vec3(.012,.016,.024)+vec3(.046,.026,.008)*pow(max(0.,1.-abs(ray.y)),5.);
      top+=vec3(.166,.073,.018)*pow(exposure,6.);
      vec2 grit=ray.xz/max(.071,.079-ray.y);
      float soil=.65+fleck(grit*.53)*.45+fleck(grit*2.8)*.48+fleck(grit*13.9)*.22;
      vec2 slope=vec2(az*10.,ray.y*.84);
      float face=.15+.54*smoothstep(-.15,.11,fleck(slope)+fleck(slope*3.)*.42);
      float visible=smoothstep(-.024,.037,ray.y+.036*fleck(radial*6.));
      soil=mix(soil,face,visible);
      float lower=clamp(-ray.y*.95,0.,1.);
      vec3 terrain=mix(vec3(1.13,.559,.098),vec3(.47,.153,.026),lower)*max(.08,soil);
      vec3 coating=mix(terrain,top,smoothstep(-roll,roll,h));
      coating+=vec3(.64,.272,.034)*exp(-abs(h)*22.)*(.25+exposure);
      float spot=length(ray-sun);
      coating+=vec3(1.,.49,.11)*(.052/max(.027,spot)-.026);
      coating+=vec3(3.8,2.9,1.74)*exp(-spot*spot*590.);
      coating+=vec3(1.12,.61,.2)*exp(-spot*spot*66.);
      // A very faint secondary reflection in the protective polycarbonate.
      float ghost=length(ray-sun+vec3(.037,-.068,.095));
      coating+=vec3(.3,.28,.21)*exp(-ghost*ghost*750.);
      float flare=exp(-abs(ray.y-sun.y)*194.)*exp(-5.*spot);
      coating+=vec3(.92,.58,.25)*flare;
      vec2 coatUv=(local.xy+vec2(.265,.019))*2.62;
      vec4 dust=texture2D(finishMap,coatUv);
      coating+=vec3(.97,.61,.26)*dust.a*(.023+.35*pow(exposure,4.));
      coating*=.984+.032*dust.g;
      coating=mix(coating,vec3(.42,.53,.64),fresnel*.7);
      float seal=1.-smoothstep(.87,1.,rim)*.87;
      coating*=seal;
      coating+=vec3(.85,.5,.14)*exp(-abs(rim-.952)*112.)*(.06+.24*exposure);
      gl_FragColor=vec4(max(coating,vec3(0.)),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
})
