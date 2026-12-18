import * as T from 'three'

// Armored supply conduits follow the sampled terrain and meet the utility
// cabinets on each station, so a route stays visible after power is restored.
export function powerGrid(stations,height){
  const [a,b,c]=stations
  const net=new T.Group()
  const positions=[],indices=[],rgb=[]
  const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,metalness:.31,roughness:.64})
  const color=new T.Color(),yAxis=new T.Vector3(0,1,0)
  function cable(route){
    const curve=new T.CatmullRomCurve3(route.map(([x,z])=>new T.Vector3(x,0,z)))
    const points=curve.getSpacedPoints(Math.ceil(curve.getLength()/.22))
    const v=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3(),pt=new T.Vector3()
    points.forEach(p=>p.y=height(p.x,p.z)+.054)
    points.forEach((p,i)=>{
      v.subVectors(points[Math.min(points.length-1,i+1)],points[Math.max(0,i-1)]).normalize()
      right.crossVectors(yAxis,v).normalize();up.crossVectors(v,right)
      const clamp=i%15===0
      for(const side of [-1,1]){
        const base=positions.length/3
        const radius=clamp?.113:.083
        for(let j=0;j<9;j++){
          const t=(j/8-.5)*Math.PI*1.4
          pt.copy(p).addScaledVector(right,.115*side+Math.sin(t)*radius).addScaledVector(up,radius*Math.cos(t))
          positions.push(pt.x,pt.y,pt.z)
          color.setHex(clamp?0xaeb2ae:side>0?0x2d3841:j===4?0xe8843a:0x88432b)
          rgb.push(color.r,color.g,color.b)
          if(i>0&&j<8){
            const q=base+j
            indices.push(q-18,q,q+1,q-18,q+1,q-17)
          }
        }
      }
    })
  }
  cable([[a.x+11,a.z-5],[-14,-48],[-7,-44],[.2,-34],[c.x-11,c.z-8]])
  cable([[a.x+8,a.z-23],[a.x+8,a.z-28],[b.x-12,b.z+4],[b.x-9,b.z-.8]])
  cable([[c.x+6,c.z-23],[c.x+6,c.z-30],[b.x+13,b.z+8],[b.x+9,b.z-.6]])
  const geo=new T.BufferGeometry()
  geo.setIndex(indices)
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geo.computeVertexNormals()
  const lines=new T.Mesh(geo,material)
  lines.receiveShadow=lines.castShadow=true;net.add(lines)
  const guide=new T.MeshBasicMaterial({color:0,toneMapped:false,name:'Cable guide lights'})
  const bases=new T.InstancedMesh(new T.BoxGeometry(.29,.125,.89),new T.MeshStandardMaterial({color:0x313a49,roughness:.65}),36)
  const lights=new T.InstancedMesh(new T.BoxGeometry(.088,.045,.61),guide,36)
  const mat=new T.Matrix4();let i=0
  for(const st of stations) for(const s of [-1,1])for(let j=0;j<6;j++){
    const x=st.x+s*(2.56+j*.13),z=st.z+5.85+j*2.25,y=height(x,z)
    bases.setMatrixAt(i,mat.makeTranslation(x,y+.02,z))
    lights.setMatrixAt(i++,mat.makeTranslation(x,y+.093,z))
  }
  bases.castShadow=bases.receiveShadow=true
  net.add(bases,lights)
  net.userData.power=(repaired,powered=true)=>guide.color.setHex(!powered?0:repaired?0x82fbff:0xff432d)
  return net
}
