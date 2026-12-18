import {stations} from './sites.js'
import {plants,plantBounds} from './plants.js'
import {radius as zoneRadius,eastX,stops,trackZ} from './zones.js'
import * as THREE from 'three';

// All procedural detail is tied to lunar coordinates, so a map, the rover and
// the camera can query the same surface before or after the meshes are made.
const midpoint=eastX/2
// On the coarse grid the sensor footings fall between z=75 and z=112.5.
// Keep those entire triangles level, not only the rails themselves.
const ballast=21
const pads=stations.map(s=>[s.x,s.z,s.remote?43:s.w+5,s.remote?53:s.d+5,s.remote?41:11])
const equipment=plants.flatMap(p=>plantBounds(p.zone,0))
for(const {x,z,perimeter:[w,e,n,s]} of plants)
  pads.push([x+(w+e)/2,z,(e-w)/2+3,3-n,s+8])
const mix = (a, b, t) => a + (b - a) * t;
const clamp = t => Math.max(0, Math.min(1, t));
const ease = t => t * t * (3 - 2 * t);
const smooth = (a, b, t) => ease(clamp((t - a) / (b - a)));
function generator(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const seed = generator(19239);
const field = Float32Array.from({length: 65536}, () => seed() * 2 - 1);

function noise(x, z) {
  const X = Math.floor(x), Z = Math.floor(z);
  const dx = ease(x - X), dz = ease(z - Z);
  const i = ((Z & 255) << 8), j = (((Z + 1) & 255) << 8);
  const l = X & 255, r = (X + 1) & 255;
  return mix(mix(field[i + l], field[i + r], dx), mix(field[j + l], field[j + r], dx), dz);
}

function padDistance(x, z) {
  // Leave a full ring of samples level around each apron. Even the largest
  // triangles crossed by the train must sit completely below the sleepers.
  let d=Math.max(stops[0]-20-x,x-stops[1]-20,Math.abs(z-trackZ)-ballast)
  for(const stop of stops)d=Math.min(d,Math.max(Math.abs(x-stop)-25,Math.abs(z-trackZ-3)-14))
  for (const p of pads) {
    d = Math.min(d, Math.max(Math.abs(x-p[0])-p[2],z-p[1]-p[4],p[1]-z-p[3]));
  }
  return d;
}

function shadowAtBase(x, z) {
  let d = Infinity;
  for(const [w,e,n,s] of equipment)d=Math.min(d,Math.max(w-x,x-e,n-z,z-s))
  for (const p of stations) {
    const u = Math.abs(x-p.x), v=z-p.z;
    const hall=Math.max(u-p.w,Math.abs(v+p.d/2)-p.d/2);
    const lock = Math.max(u - 2.3, Math.abs(v - 2) - 2);
    d = Math.min(d, hall, lock);
  }
  return 0.36 + 0.64 * smooth(-0.15, 2.45, d);
}

// A small spatial index keeps the cost of each height query independent of
// the total impact count. Each crater has a depressed bowl and a raised lip.
const bins = new Map();
function impact(x, z, radius) {
  const crater = {x, z, radius, inv: 1 / radius, depth: 0.105 + seed() * 0.083};
  const s = radius * 1.6;
  for (let j = Math.floor((z - s) / 16); j <= (z + s) / 16; j++) {
    for (let i = Math.floor((x - s) / 16); i <= (x + s) / 16; i++) {
      const id = i + 256 * j;
      if (!bins.has(id)) bins.set(id, []);
      bins.get(id).push(crater);
    }
  }
}

for (let i = 0; i < 275; i++) {
  impact(seed() * 330 - 165, seed() * 330 - 165, 1.6 + 13 * Math.pow(seed(), 3));
}
impact(-11, -12, 4.7);
impact(7.8, -4.1, 2.8);
impact(-1.8, -8, 1.45);
impact(22, -39, 9.2);
impact(-48, -6, 12);
impact(42, 0, 14);

for(let i=0;i<480;i++){
  const a=seed()*6.283,d=175+seed()*221
  impact(d*Math.cos(a),d*Math.sin(a),3+15*seed()**2)
}
// A secondary ejecta fan and a string of larger impacts scar the east basin.
for(let i=0;i<760;i++){
  const theta=seed()*Math.PI*2,d=390*Math.sqrt(seed())
  impact(eastX+d*Math.cos(theta),d*Math.sin(theta),2+seed()**3*16)
}
for(let i=0;i<13;i++){
  const u=i/12
  impact(eastX-225+u*462,141-u*250+Math.cos(i*1.59)*22,10+14*seed())
}
impact(eastX-156,52,37)
impact(eastX+109,106,49)
impact(eastX+193,-101,36)
impact(eastX-69,-146,43)
function basin(x, z) {
  const centre=x<midpoint?0:eastX
  const r=Math.sqrt((x-centre)**2+z*z)
  const distance=Math.min(padDistance(x,z),Math.abs(r-zoneRadius)-9,Math.max(Math.abs(x)-6,Math.abs(z-4)-8))
  if (distance <= 0.65) return 0;
  let y = 0.84 * noise(x / 44, z / 44)
        + 0.58 * noise(x / 19, z / 19)
        + 0.26 * noise(x / 8, z / 8)
        + 0.083 * noise(x / 3, z / 3)
        + 0.035 * noise(x / 1.25, z / 1.25)
        + 0.016 * noise(x / 0.5, z / 0.5);
  if(x>midpoint){
    const fold=(x-eastX)*.029+z*.019+.81*noise(x/32,z/32)
    y+=smooth(midpoint,midpoint+140,x)*(1.18*Math.sin(fold)+.39*Math.cos(fold*2.38)+.52*noise(x/11,z/15))
  }
  const list = bins.get(Math.floor(x / 16) + 256 * Math.floor(z / 16));
  if (list) {
    const ripple = 0.057 * noise(x / 3.8, z / 3.8) + 0.023 * noise(x, z);
    for (const c of list) {
      const dx = x - c.x, dz = z - c.z;
      const d = Math.sqrt(dx * dx + dz * dz) * c.inv + ripple;
      if (d < 1.5) {
        y += c.radius * (0.038 * (1 - smooth(0.88, 1.5, d)) -
          (c.depth + 0.038) * (1 - smooth(0.15, 0.94, d)));
      }
    }
  }
  return y * smooth(0.65, 6.6, distance);
}

// Eroded ridges at three distances. Angular coordinates follow the basin,
// with domain warping to break up circular outlines and radiating gullies.
function mountains(x, z, r) {
  const u = x / r, v = z / r;
  const a = x + 18 * noise(x / 87, z / 87), b = z + 16 * noise(x / 65, z / 65);
  const rim1 = 219 + 35 * noise(u * 9, v * 9);
  const rim2 = 391 + 74 * noise(u * 8 + 16, v * 8);
  const rim3 = 687 + 65 * noise(u * 10 - 21, v * 10);
  const first  = (1 - smooth(0, 91, Math.abs(r - rim1))) *
                 (18 + 12 * noise(a / 65, b / 65));
  const second = (1 - smooth(0, 144, Math.abs(r - rim2))) *
                 (50 + 22 * noise(a / 94, b / 94));
  const third  = (1 - smooth(0, 249, Math.abs(r - rim3))) *
                 (83 + 23 * noise(a / 121, b / 121));
  const envelope = 0.6 + Math.min(1, (first + second + third) / 50);
  const f = 1 + r / 290;
  const p = a / f, q = b / f;
  const crags = (0.53 - Math.abs(noise(p / 24, q / 24))) * 10
              + (0.41 - Math.abs(noise(p / 9, q / 9))) * 5.1
              + (0.35 - Math.abs(noise(p / 5, q / 5))) * 2.7
              + noise(a / 6, b / 6) * 1.4
              + noise(x / 2.7, z / 2.7) * 0.65;
  return Math.max(first, second, third) + (crags + noise(a / 32, b / 32) * 6.7) * envelope;
}

function terrainHeight(x,z) {
  const q=x<midpoint?x:x-eastX, r=Math.sqrt(q*q+z*z)
  if(r<382)return basin(x,z)
  const ridge=u=>mountains(u/2.55,z/2.55,Math.sqrt(u*u+z*z)/2.55)*2.55
  const weight=smooth(midpoint-44,midpoint+44,x)
  const west=weight<1?ridge(x):0
  const east=weight>0?1.17*ridge(x-eastX):0
  let h=mix(west,east,weight)
  // Cut the whole interbasin right of way, including both portal approaches.
  // A pair of offset impacts opens up the view on alternate sides of the car.
  const d=Math.abs(z-trackZ)
  if(x>=stops[0]&&x<=stops[1]&&d<320){
    if(d<=ballast)return 0
    const south=z>trackZ
    const rubble=noise(x/17,z/21)
    const width=50+16*noise(x/56,z/79)+7*rubble
    const bank=Math.max(h,29+10*noise(x/28,z/21)+6*rubble)
    h=mix(h,bank*smooth(ballast,width,d),1-smooth(60,130,d))
    const dx=(x-midpoint+(south?103:-106))/(south?145:97)
    const dz=(d-(south?121:88))/(south?108:76)
    const bowl=Math.hypot(dx,dz)+rubble*.055
    const floor=(south?-16:-9)+rubble*4+3*noise(x/31,z/36)
    const rim=(south?15:10)*(1-smooth(.95,1.47,bowl))
    h=mix(h,mix(floor,h+rim,smooth(.37,1,bowl)),smooth(ballast,42,d))
  }
  return r>=443?h:mix(basin(x,z),h,smooth(382,443,r))
}

// Before construction we can answer analytical queries. Once the paired
// grids exist, traces, rover suspension and props use the rendered triangles.
let surface
export function heightAt(x,z){return surface?surface(x,z):terrainHeight(x,z)}

// Pack periodic fine relief gradients, grain albedo and dust into one tile.
// At runtime three rotated/scaled layers suppress repetition at low angles.
function regolithMap() {
  const n = 1024, mask = n - 1, rand = generator(819);
  const heights = new Float32Array(n * n), pixels = new Uint8ClampedArray(n * n * 4);
  for (let cells = 8; cells <= n; cells *= 2) {
    const values = Float32Array.from({length: cells * cells}, () => rand() - 0.5);
    const weight = Math.pow(n / cells, 0.44);
    for (let z = 0, k = 0; z < n; z++) {
      const v = z * cells / n, row = v | 0;
      const j = row * cells, l = ((row + 1) % cells) * cells, dz = ease(v - row);
      for (let x = 0; x < n; x++, k++) {
        const u = x * cells / n, a = u | 0, b = (a + 1) % cells, dx = ease(u - a);
        const d = mix(mix(values[j + a], values[j + b], dx),
                      mix(values[l + a], values[l + b], dx), dz);
        heights[k] += weight * (d - 0.75 * Math.abs(d) + 0.156);
      }
    }
  }
  // A low lip, worn ejecta and a tilted ellipse for secondary impacts.
  // Modulating the rim with existing relief keeps the craters irregular.
  for (let i = 0; i < 4200; i++) {
    const cx = rand() * n, cz = rand() * n;
    const radius = 1.4 + 25 * Math.pow(rand(), 11);
    const squash = 1 + .39 * rand() ** 2, angle = rand() * Math.PI;
    const cs = Math.cos(angle), sn = Math.sin(angle);
    const s = radius * 1.56, strength = (rand() < 0.67 ? 1 : -0.48) * radius * 0.61;
    for (let z = Math.floor(cz - s); z < cz + s; z++) {
      for (let x = Math.floor(cx - s); x < cx + s; x++) {
        const k = (z & mask) * n + (x & mask);
        const u = (x - cx) * cs - (z - cz) * sn, v = (z - cz) * cs + (x - cx) * sn;
        const d = Math.sqrt(u * u + (squash * v) ** 2) / radius * (1 + 0.009 * heights[k]);
        if (d >= 1.4) continue;
        const lip = 0.22 + Math.min(0.055, 0.008 * Math.abs(heights[k]));
        const amount = smooth(0.17, 0.87, d) - 1 + lip * (1 - smooth(0.87, 1.4, d));
        heights[k] += amount * strength;
      }
    }
  }
  for (let z = 0, i = 0; z < n; z++) {
    const row = z * n, up = ((z - 1) & mask) * n, down = ((z + 1) & mask) * n;
    for (let x = 0; x < n; x++, i++) {
      const l = heights[row + ((x - 1) & mask)], r = heights[row + ((x + 1) & mask)];
      const t = heights[up + x], b = heights[down + x];
      const pit = heights[i] - (l + r + t + b) * 0.25;
      pixels[i * 4] = 128 + 55 * (l - r);
      pixels[i * 4 + 1] = 128 + 55 * (t - b);
      pixels[i * 4 + 2] = 129 + 6 * heights[i] + 42 * pit + 55 * (rand() - 0.5);
      pixels[i * 4 + 3] = 128 + 9 * heights[i];
    }
  }
  const map = new THREE.DataTexture(new Uint8Array(pixels.buffer), n, n);
  map.generateMipmaps = true;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

function surfaceMaterial(map) {
  const material = new THREE.MeshStandardMaterial({roughness: 1, vertexColors: true});
  material.defines.USE_UV = '';
  material.onBeforeCompile = shader => {
    shader.uniforms.regolith = {value: map};
    shader.fragmentShader = 'uniform sampler2D regolith;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `
      mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
      vec4 grit = texture2D(regolith, vUv * 0.24) - 0.5;
      vec4 dust = texture2D(regolith, rot * vUv * 0.041 + 0.237) - 0.5;
      vec4 rock = texture2D(regolith, vUv * 0.0068 + 0.682) - 0.5;
      float fresher = smoothstep(-.12, .15, dust.a + .62 * rock.a);
      float relief = grit.b * (1.35 - .29 * fresher) + dust.b * 1.03 + rock.a * .65;
      diffuseColor.rgb *= clamp(1.0 + relief, 0.28, 1.7);
      diffuseColor.rgb *= mix(vec3(.94,.965,1.), vec3(1.044,1.,.95), fresher);
      `)
      .replace('#include <normal_fragment_maps>', `
      vec2 slope = grit.rg * (1.3 - .36 * fresher) + dust.rg * rot * .86 + rock.rg * .56;
      normal = normalize(normal + (viewMatrix * vec4(slope.x, 0.0, slope.y, 0.0)).xyz);
      `);
  };
  return material;
}

// Nest square grids with two-to-one spacing. Odd boundary vertices lie
// directly on the neighbouring coarse edge, so the joins have no cracks.
function horizon(group,material,lite,centre) {
  // Add a far ring for the longer line instead of stretching the local
  // landing and rover meshes. Ring 5 ends exactly at the shared seam.
  const half=lite?56:80,width=2*half+3,seamLevel=5,maxLevel=seamLevel+2
  const index = (x, z) => (z + half + 1) * width + x + half + 1;
  const levels = [];
  for (let level = 0; level <= maxLevel; level++) {
    const seam=half*2**(seamLevel-level)
    const step=midpoint/seam,hole=level?half/2:0
    const grid = new Float32Array(width * width);
    levels.push({step, grid});
    for (let j = -half - 1; j <= half + 1; j++) {
      for (let i = -half - 1; i <= half + 1; i++) {
        if (Math.max(Math.abs(i), Math.abs(j)) < hole - 1) continue;
        if((centre?-i:i)>seam+1)continue;
        grid[index(i,j)]=terrainHeight(centre+i*step,j*step)
      }
    }
    if (level < maxLevel) {
      for (let i = -half + 1; i < half; i += 2) {
        for (const e of [-half, half]) {
          grid[index(i, e)] = (grid[index(i - 1, e)] + grid[index(i + 1, e)]) / 2;
          // Across the track seam the neighbour is the other basin's
          // same-resolution grid. Keep its full set of height samples.
          if(level!==seamLevel||(centre?-e:e)!==half)
            grid[index(e, i)] = (grid[index(e, i - 1)] + grid[index(e, i + 1)]) / 2;
        }
      }
    }
    function strip(x0, z0, x1, z1) {
      const cols = x1 - x0 + 1, count = cols * (z1 - z0 + 1);
      const positions = new Float32Array(3 * count), colors = new Float32Array(3 * count);
      const normals = new Float32Array(3 * count), uv = new Float32Array(2 * count);
      const elements = new Uint16Array(6 * (x1 - x0) * (z1 - z0));
      let k = 0, e = 0;
      for (let j = z0; j <= z1; j++) {
        for (let i = x0; i <= x1; i++, k++) {
          const s=index(i,j),x=centre+i*step,z=j*step,y=grid[s]
          const nx = (grid[s - 1] - grid[s + 1]) / (2 * step);
          const nz = (grid[s - width] - grid[s + width]) / (2 * step);
          const inv = 1 / Math.sqrt(1 + nx * nx + nz * nz);
          const cavity = (grid[s - 1] + grid[s + 1] + grid[s - width] + grid[s + width] - 4 * y) / step;
          const r=Math.sqrt((x-centre)**2+z*z)
          const ridge=smooth(130,240,r)
          const feldspar=centre?smooth(0,145,x-midpoint):0
          const basalt=feldspar*smooth(-.65,.59,noise(x/64,z/62)+.43*noise(x/25,z/24))
          const dust=1-.51*basalt+.22*feldspar*noise(x/99,z/41)
          const shade=1-.37*(1-smooth(0,6,Math.abs(r-zoneRadius)))
          const albedo = (0.348 + 0.056 * noise(x / 25, z / 25) + 0.037 * noise(x / 7, z / 7)
                          + 0.03 * noise(x / 2, z / 2) + 0.027 * noise(x * 1.77, z * 1.77)) *
                          (1 - 0.32 * clamp(cavity) - 0.33 * ridge * clamp(nx * 1.6 - nz * 0.4)) *
                          shadowAtBase(x, z)*dust*shade;
          positions[3 * k] = uv[2 * k] = x;
          positions[3 * k + 1] = y;
          positions[3 * k + 2] = uv[2 * k + 1] = z;
          normals[k * 3] = nx * inv;
          normals[k * 3 + 1] = inv;
          normals[k * 3 + 2] = nz * inv;
          colors[k * 3] = albedo * (0.996-ridge*.054-.092*basalt);
          colors[k * 3 + 1] = albedo * 0.993;
          colors[k * 3 + 2] = albedo * (.994+ridge*.071+.147*basalt);
          if (i === x1 || j === z1) continue;
          const a = k, b = k + cols, c = b + 1, d = k + 1;
          // Alternate diagonals to avoid the appearance of parallel folds.
          if ((i + j) & 1) {
            elements[e++] = a; elements[e++] = b; elements[e++] = c;
            elements[e++] = a; elements[e++] = c; elements[e++] = d;
          } else {
            elements[e++] = a; elements[e++] = b; elements[e++] = d;
            elements[e++] = b; elements[e++] = c; elements[e++] = d;
          }
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setIndex(new THREE.BufferAttribute(elements, 1));
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      const mesh = new THREE.Mesh(geometry, material);
      mesh.receiveShadow=level<=4;
      mesh.name=(centre?'East':'West')+' basin L'+level;
      group.add(mesh);
    }
    // Separate chunks allow sections behind the camera to be culled.
    const span = half / 2;
    for (let j = -half; j < half; j += span) {
      for (let i = -half; i < half; i += span) {
        if (Math.abs(i + span / 2) < hole && Math.abs(j + span / 2) < hole) continue;
        const lo=centre?Math.max(i,-seam):i
        const hi=centre?i+span:Math.min(i+span,seam)
        if(hi>lo)strip(lo,j,hi,j+span)
      }
    }
  }
  // Sample the exact rendered triangles when embedding surface details.
  return (x, z) => {
    x-=centre
    const radius = Math.max(Math.abs(x), Math.abs(z));
    const layer=levels.find(layer=>layer.step*half>=radius)
    if(!layer)return terrainHeight(x+centre,z)
    const {grid,step}=layer
    const i = Math.floor(x / step), j = Math.floor(z / step);
    const u = x / step - i, v = z / step - j, s = index(i, j);
    const a = grid[s], b = grid[s + width], c = grid[s + width + 1], d = grid[s + 1];
    if ((i + j) & 1) {
      return u < v ? a + (b - a) * v + (c - b) * u : a + (d - a) * u + (c - d) * v;
    }
    return u + v < 1 ? a + (d - a) * u + (b - a) * v : c + (d - c) * (1 - v) + (b - c) * (1 - u);
  };
}

// Chip the same base polyhedron in several ways. Weather the edges while
// preserving the sharp fracture planes of the upper surfaces.
function brecciaShape(detail, variant) {
  const geometry = new THREE.IcosahedronGeometry(1, detail);
  geometry.rotateZ(variant * 1.2 + 0.15);
  geometry.rotateX(variant * 0.3 + 0.8);
  const p = geometry.getAttribute('position');
  const colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const f = noise(2 * x + y * 0.5, 3 * z + variant * 3);
    const scale = 1 + 0.21 * f + 0.08 * noise(x * 5 - z, y * 6 - variant);
    const bevel = Math.min(x * scale + 0.17 * y, .85 - z * .27);
    const py = Math.min(y * scale, 0.81 - 0.23 * x + 0.13 * z);
    p.setXYZ(i, bevel, py, z * scale);
    const light = (0.45 + 0.55 * smooth(-0.16, 0.46, py)) * (1 + f * 0.27);
    colors.set([light, light, light * 1.02], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const normals = geometry.attributes.normal;
  const normal = new THREE.Vector3(), radial = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    radial.fromBufferAttribute(p, i).normalize();
    normal.fromBufferAttribute(normals, i).lerp(radial, p.getY(i) > .65 ? .08 : .42).normalize();
    normals.setXYZ(i, normal.x, normal.y, normal.z);
  }
  return geometry;
}

// Project the shared grit map onto the fragments. The two projections
// use the instance translation so every stone has a distinct texture.
function fragmentMaterial(map) {
  const material = new THREE.MeshStandardMaterial({vertexColors: true, roughness: .96});
  material.onBeforeCompile = shader => {
    shader.uniforms.regolith = {value: map};
    shader.vertexShader = 'varying vec3 fragmentCoord;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        fragmentCoord = position * .84 + mod(instanceMatrix[3].xyz, 19.);
      `);
    shader.fragmentShader = 'varying vec3 fragmentCoord; uniform sampler2D regolith;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec3 p = fragmentCoord;
        vec4 vein = texture2D(regolith, vec2(p.x + .43*p.z, p.y - .27*p.z) * .23) - .5;
        vec4 grit = texture2D(regolith, vec2(p.z - .42*p.y, p.x + .58*p.y) * .97) - .5;
        diffuseColor.rgb *= clamp(1.0 + 1.25*grit.b + 1.58*vein.b, .28, 1.88);
      `)
      .replace('#include <normal_fragment_maps>', `
        vec3 chip = vec3(vein.r+grit.g, vein.g-.4*grit.r, grit.r-.27*vein.g);
        normal = normalize(normal + (viewMatrix * vec4(chip * .73, 0.)).xyz);
      `);
  };
  return material;
}

function scatter(group,ground,lite,material,centre) {
  const rand=generator(8963+centre),clusters=Array.from({length:9},()=>[])
  const groups=[]
  const tau = Math.PI * 2;
  function stone(x, z, r) {
    const d=Math.sqrt(x*x+z*z)
    if((centre?-x:x)>midpoint||Math.abs(d-zoneRadius)<r*1.6+5)return
    x+=centre
    if (padDistance(x, z) < r*1.6 + 0.08 || x*x+z*z<.45) return;
    const start = Math.abs(x) < 6.1 && z > -4.2 && z < 6.1;
    if (start) r = Math.min(r, 0.018 + 0.085 * rand());
    const detailed=d<(lite?30:48)&&r>.078;
    const shape=Math.floor(rand()*3)+(detailed?3:d>145?6:0);
    clusters[shape].push({ x, z, r, y: ground(x, z) });
  }

  // Disperse small rocks densely near the landing zone and on impact ejecta.
  for (const [count, span, low, high] of [
    [2000, 13, 0.011, 0.104], [1750, 34, 0.028, 0.24],
    [2100, 76, 0.054, 0.33], [2500, 142, 0.09, 0.36], [7500,376,0.055,0.44]
  ]) {
    for (let i = 0; i < count * (lite ? .35 : .94)*(centre?.72:1); i++) {
      const a=rand()*tau,radius=(centre?Math.max(46,span):span)*Math.sqrt(rand());
      const x = Math.cos(a) * radius, z = Math.sin(a) * radius;
      if (noise(x * 0.36, z * 0.36) + rand() < 0.28) continue;
      stone(x, z, low + (high - low) * rand() ** 3.1);
    }
  }
  for (let i = 0; i < (lite ? 110 : 360); i++) {
    const span = i < 50 ? 15 : i < 155 ? 58 : 140;
    const x = (rand() * 2 - 1) * span, z = (rand() * 2 - 1) * span;
    const size = 0.06 + 0.30 * rand();
    stone(x, z, size);
    for (let j = 0; j < 6; j++) {
      const a = rand() * tau, d = size * (1 + rand() * 6);
      stone(x + Math.cos(a) * d, z + Math.sin(a) * d, size * (0.09 + 0.53 * rand() ** 2));
    }
  }
  for (let i = 0; i < (lite ? 230 : 660); i++) {
    const a = tau * rand(), d = 382 + rand() * 180;
    stone(Math.cos(a) * d, Math.sin(a) * d, 0.41 + 3.7 * rand() ** 3);
  }
  // Slabs from the blasted cutting lie on either side of the ballast.
  const cutting=midpoint-zoneRadius
  for(let i=0;i<cutting*(lite?1.15:2.4);i++){
    const x=(centre?-1:1)*(zoneRadius+rand()*cutting)
    const z=trackZ+(rand()>.5?1:-1)*(ballast+rand()**1.35*36)
    stone(x,z,.61+rand()**2*4.23)
  }

  const dummy = new THREE.Object3D(), color = new THREE.Color();
  for (let variant = 0; variant < clusters.length; variant++) {
    const stones = clusters[variant];
    if (!stones.length) continue;
    const mesh = new THREE.InstancedMesh(brecciaShape(variant>=3&&variant<6?1:0,variant),material,stones.length);
    mesh.name = 'Impact ejecta ' + variant;
    mesh.castShadow = mesh.receiveShadow = true;
    stones.forEach(({x, y, z, r}, i) => {
      dummy.position.set(x, y - r * 0.06, z);
      dummy.rotation.set(0.24 * (rand() - 0.5), rand() * tau, 0.3 * (rand() - 0.5));
      dummy.scale.set(r * (0.92 + rand() * 0.57), r * (0.36 + rand() * 0.59), r * (0.66 + rand() * 0.42));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      const brightness = 0.095 + 0.31 * rand();
      mesh.setColorAt(i,centre?color.setRGB(brightness*.79,brightness*.87,brightness*.938):
        color.setRGB(brightness, brightness*.98, brightness*.965));
    });
    group.add(mesh);
    groups.push([mesh,variant<3?315:variant<6?174:midpoint+245])
  }
  return (x,z)=>{
    const d2=(x-centre)**2+z*z
    for(const [mesh,range] of groups)mesh.visible=d2<range*range
  }
}

export function makeTerrain({ lite = false } = {}) {
  const group = new THREE.Group();
  group.name = 'Lunar surface';
  const map = regolithMap();
  const surfaceMat=surfaceMaterial(map),rocks=fragmentMaterial(map)
  const west=horizon(group,surfaceMat,lite,0),east=horizon(group,surfaceMat,lite,eastX)
  surface=(x,z)=>x<midpoint?west(x,z):east(x,z)
  group.userData.sample=surface
  const showWest=scatter(group,surface,lite,rocks,0)
  const showEast=scatter(group,surface,lite,rocks,eastX)
  group.userData.update=(x,z)=>{showWest(x,z);showEast(x,z)}
  return group;
}
