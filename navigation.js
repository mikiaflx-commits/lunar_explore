import {t,isEN} from './locale.js'
import {plants} from './plants.js'
import {radius,zoneAt,eastX,stops,trackZ,gateXs,railLength} from './zones.js'
import {platform,trainX,railName,railPhase,gateOpening} from './rail.js'
import { heightAt } from './terrain.js';

const TAU = Math.PI * 2, DEG = 180 / Math.PI;
const ice = '#7eeafa', amber = '#ff9a50', white = '#edf8ff', ink = '#071623';
const mono = '"SFMono-Regular",Consolas,"Liberation Mono",monospace';
const sans = '"Segoe UI","Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif';
const bearings = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const canvasState = new WeakMap();

function layer(size,height=size) {
  const paper = document.createElement('canvas');
  paper.width = size;
  paper.height = height;
  return paper.getContext('2d');
}
function frame(canvas, w, h = w) {
  const ctx = canvas.getContext('2d');
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  return ctx;
}
function stroke(c, color, width = 1) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}
function line(c, x1, y1, x2, y2, color, width) {
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  stroke(c, color, width);
}
function circle(c, x, y, radius, fill, color, width) {
  c.beginPath();
  c.arc(x, y, radius, 0, TAU);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (color) stroke(c, color, width);
}
function poly(c, points, fill, color, width) {
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (color) stroke(c, color, width);
}
function label(c, text, x, y, color, font, halo = 0) {
  c.fillStyle = color;
  c.font = font;
  if (halo) {
    c.strokeStyle = ink;
    c.lineWidth = halo;
    c.strokeText(text, x, y);
  }
  c.fillText(text, x, y);
}

export function drawCompass(canvas, yaw, goalYaw) {
  const heading = ((yaw * DEG % 360) + 360) % 360;
  const delta = Number.isFinite(goalYaw) ? Math.atan2(Math.sin(goalYaw - yaw), Math.cos(goalYaw - yaw)) * DEG : null;
  const key = Math.round(heading * 20) + '/' + (delta === null ? '' : Math.round(delta * 10));
  if (canvasState.get(canvas) === key) return;
  canvasState.set(canvas, key);
  const c = frame(canvas, 920, 132);
  c.save();
  c.translate(460, 0);
  const base = c.createLinearGradient(-460, 0, 460, 0);
  base.addColorStop(0, '#accde500');
  base.addColorStop(0.28, '#accde54d');
  base.addColorStop(0.72, '#accde54d');
  base.addColorStop(1, '#accde500');
  line(c, -460, 72, 460, 72, base, 1.2);
  const px = 5.55;
  for (let i = Math.floor(heading / 2.5) - 34; i < heading / 2.5 + 34; i++) {
    const x = (i * 2.5 - heading) * px;
    c.globalAlpha = clamp((465 - Math.abs(x)) / 176, 0, 1);
    const major = i % 18 === 0, medium = i % 6 === 0;
    const h = major ? 24 : medium ? 18 : i % 2 === 0 ? 12 : 6;
    line(c, x, 72 - h, x, 72, major ? white : medium ? '#d6e3ee' : '#b1c3cfb0', major ? 3.7 : 2);
    if (major) {
      const direction = bearings[((i / 18) % 8 + 8) % 8];
      label(c, direction, x, 23, direction.length === 1 ? white : '#c0d4e3',
        '600 ' + (direction.length === 1 ? 35 : 29) + 'px ' + mono);
    }
  }
  c.globalAlpha = 1;
  if (delta !== null) {
    const x = clamp(delta * px, -440, 440);
    c.save();
    c.shadowColor = amber;
    c.shadowBlur = 9;
    if (Math.abs(x) < 440) circle(c, x, 60, 6.8, amber, '#6b361f', 1.5);
    else {
      const d = Math.sign(x);
      poly(c, [x,60, x-12*d,51, x-12*d,69], amber);
    }
    c.restore();
  }
  poly(c, [-11,78, 0,91, 11,78], amber);
  label(c, String(Math.round(heading) % 360).padStart(3, '0') + '°', 1, 114, '#ffac6d', '600 29px ' + mono);
  c.restore();
}

// Trace terrain isolines once. Both displays then sample the same north-up
// chart, including the level landing pads and the depressions of the craters.
const relief = new Map();
const halfSpan = 450, density = 2;
// The car's radar needs only a narrow ribbon through the uninhabited pass.
// Reuse the basin resolution without allocating a third full-size chart.
const passCenter=eastX/2,passHalfHeight=90
function contours(center) {
  if (relief.has(center)) return relief.get(center);
  const pass=center===passCenter
  const extent=pass?passHalfHeight:halfSpan
  const c = layer(halfSpan*density*2,extent*density*2)
  const n = 420, stride = n + 1, step = c.canvas.width / n;
  const rows=Math.round(n*extent/halfSpan)
  const h = new Float32Array(stride * (rows+1));
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= n; i++) {
      const y = heightAt(center+(i / n * 2 - 1) * halfSpan, (pass?trackZ:0)+(j/rows*2-1)*extent);
      h[j * stride + i] = Math.asinh(y * 0.82) * 7.4;
    }
  }
  c.lineCap = c.lineJoin = 'round';
  for (const major of [false, true]) {
    c.beginPath();
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < n; i++) {
        const k = j * stride + i, x = i * step, y = j * step;
        const a = h[k], b = h[k + 1], d = h[k + stride], e = h[k + stride + 1];
        const lo = Math.min(a,b,d,e), hi = Math.max(a,b,d,e);
        for (let m = Math.ceil(lo - 0.42); m + 0.42 < hi; m++) {
          if ((m % 4 === 0) !== major) continue;
          const t = m + 0.42;
          let open = false;
          function edge(u, v) {
            if (open) c.lineTo(x + u * step, y + v * step);
            else c.moveTo(x + u * step, y + v * step);
            open = !open;
          }
          if ((a <= t) !== (b <= t)) edge((t-a)/(b-a), 0);
          if ((b <= t) !== (e <= t)) edge(1, (t-b)/(e-b));
          if ((d <= t) !== (e <= t)) edge((t-d)/(e-d), 1);
          if ((a <= t) !== (d <= t)) edge(0, (t-a)/(d-a));
        }
      }
    }
    stroke(c, major ? '#76b4d95a' : '#76b4d930', major ? 1.7 : 1.1);
  }
  relief.set(center,c.canvas);
  return c.canvas;
}

function terrain(c, x, z, scale, width) {
  const span = width * density / scale;
  const pass=Math.abs(x-passCenter)<passCenter/2&&Math.abs(z-trackZ)+span/(2*density)<=passHalfHeight
  const center=pass?passCenter:x>passCenter?eastX:0
  const top=pass?trackZ-passHalfHeight:-halfSpan
  c.drawImage(contours(center), (x-center + halfSpan) * density - span / 2, (z-top) * density - span / 2,
    span, span, 0, 0, width, width);
}

function fieldOfView(c, x, y, yaw, size) {
  c.save();
  c.translate(x, y);
  c.rotate(yaw);
  const glow = c.createRadialGradient(0, 0, 2, 0, 0, size);
  glow.addColorStop(0, '#76edff85');
  glow.addColorStop(0.55, '#72dfff38');
  glow.addColorStop(1, '#77e2ff00');
  c.fillStyle = glow;
  c.beginPath();
  c.moveTo(0, 0);
  c.arc(0, 0, size, -Math.PI / 2 - 0.59, -Math.PI / 2 + 0.59);
  c.fill();
  for (const sign of [-1, 1]) line(c, 0, 0, sign * size * 0.556, -0.83 * size, glow, 2.8);
  c.restore();
}

function arrow(c, x, y, yaw, scale) {
  c.save();
  c.translate(x, y);
  c.rotate(yaw);
  c.scale(scale, scale);
  c.shadowColor = '#47e6fcaa';
  c.shadowBlur = 13;
  const shape = [0,-22, 15,15, 0,9, -15,15];
  poly(c, shape, ink, ink, 6);
  c.shadowBlur = 0;
  poly(c, shape, ice, '#e6feff', 1.9);
  c.restore();
}

function roverGlyph(c, x, y, scale) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  circle(c, 0, 0, 19, '#081b2af5', '#7eeafaa0', 1.5);
  poly(c, [-12,4,-12,-3,-5,-3,-2,-9,5,-9,8,-3,12,-2,12,4], '#183f4e', ice, 2.6);
  for (const wheel of [-7,7]) circle(c, wheel, 5, 3.4, ink, ice, 2.4);
  c.restore();
}

let surround;
function bezel() {
  if (surround) return surround;
  const c = layer(392);
  c.translate(196,196);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineCap = 'round';
  circle(c, 0, 0, 188, null, '#bfdeef8c', 1.8);
  circle(c, 0, 0, 174, null, '#a6d1e344', 1.6);
  circle(c, 0, 0, 119, null, '#adddec63', 1.3);
  circle(c, 0, 0, 60, null, '#adddec52', 1.4);
  for (let i = 0; i < 120; i++) {
    const long = i % 5 === 0;
    line(c, 0, -187, 0, long ? -175 : -182, long ? '#e2f3ffac' : '#def4ff64', long ? 2.6 : 1.5);
    c.rotate(TAU / 120);
  }
  for (let i = 0; i < 4; i++) {
    line(c, 0, -137, 0, -26, '#b2d9e655', 1.4);
    for (const r of [60, 119]) line(c, 0, -r-5, 0, -r+5, '#d8f2ffad', 2);
    c.beginPath();
    c.arc(0, 0, 189, -0.23, 0.23);
    stroke(c, '#ddf6ffe0', 3.2);
    c.rotate(Math.PI / 2);
  }
  for (let i = 0; i < 4; i++) {
    const theta = i * Math.PI / 2;
    label(c, bearings[i * 2], 156 * Math.sin(theta), -156 * Math.cos(theta) + 1,
      i === 0 ? white : '#bcd2dd', '600 ' + (i === 0 ? 26 : 21) + 'px ' + mono, 6);
  }
  surround = c.canvas;
  return surround;
}

// The depot controls its basin ring. Each smaller yard has its own bus.
const perimeterColor=(live,ready)=>!live?'#7c8d9e':ready?'#5ec6ff':'#ff695e'
const ringColor=(state,i)=>perimeterColor(state?.power?.[i],state?.restarted?.[i])
function yardMark(c,s,x,y,scale){
  const tint=perimeterColor(s.powered,s.repaired)
  c.beginPath()
  for(const [u,v] of [[-6,31],[-33,31],[-33,-43],[33,-43],[33,31],[6,31]])
    c.lineTo(x+u*scale,y+v*scale)
  stroke(c,tint,3)
  const gate=s.repaired?(s.gate===1?'#70fabb':amber):tint
  line(c,x-6*scale,y+31*scale,x+6*scale,y+31*scale,gate,scale>2?4:7)
}

export function drawRadar(canvas, player, rover, stations, stage, train, state) {
  const {x,z,yaw} = player;
  const key = [Math.round(x*6), Math.round(z*6), Math.round(yaw*250),
    rover && Math.round(rover.x*6), rover && Math.round(rover.z*6), stage,
    stations.filter(s=>s.remote).map(s=>Number(s.gate===1)),
    state?.power,state?.restarted,Math.round(gateOpening(train,0,state?.restarted)*16),Math.round(gateOpening(train,1,state?.restarted)*16)].join('/');
  if (canvasState.get(canvas) === key) return;
  canvasState.set(canvas, key);
  const c = frame(canvas, 392);
  c.save();
  const glass = c.createRadialGradient(196,196,0,196,196,190);
  glass.addColorStop(0, '#122d41dc');
  glass.addColorStop(0.84, '#08192be5');
  glass.addColorStop(1, '#05111ef5');
  circle(c, 196, 196, 188, glass);
  c.clip();
  const scale = 3;
  terrain(c, x, z, scale, 392);
  for (let i = 4; i <= 391; i += 24) line(c, 0, i, 392, i, '#b2d1ee16', 1);
  fieldOfView(c, 196, 196, yaw, 148);
  c.restore();
  c.drawImage(bezel(), 0, 0);
  c.save();
  c.translate(196,196);
  function pin(p, min) {
    const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
    const r = clamp(d * scale, min, 135);
    return { u: d ? dx / d * r : 0, v: d ? dz / d * r : -r, d };
  }
  for (const s of stations)if(s.remote) {
    const a=(s.x-x)*scale,b=(s.z-z)*scale
    if(Math.hypot(a,b)>280)continue
    c.save();c.beginPath();c.arc(0,0,144,0,Math.PI*2);c.clip()
    yardMark(c,s,a,b,scale)
    c.restore()
  }
  const zone=zoneAt(x,z)
  c.save();c.beginPath();c.arc(0,0,144,0,TAU);c.clip()
  for(const [i,center] of [0,eastX].entries())circle(c,(center-x)*scale,-z*scale,radius*scale,null,ringColor(state,i),3)
  line(c,(stops[0]-x)*scale,(trackZ-z)*scale,(stops[1]-x)*scale,(trackZ-z)*scale,'#62cce1',5)
  gateXs.forEach((gx,i)=>gateMark(c,(gx-x)*scale,(trackZ-z)*scale,gateOpening(train,i,state?.restarted)))
  c.restore()
  const s=state?.power?.[zone]===false?plants[zone]:stations[stage]
  if(zone>=0&&s!==plants[zone]){
    const {u,v}=pin(plants[zone],35)
    poly(c,[u,v-10,u+8,v,u,v+10,u-8,v],ice,ink,2)
  }
  const goal=train?.aboard||zone<0?null:s&&zoneAt(s.x,s.z)!==zone?platform(zone):s
  if (goal) {
    const {u,v} = pin(goal, 36);
    c.setLineDash([6,8]);
    line(c, 0, 0, u, v, '#ffb2709c', 2.4);
    c.setLineDash([]);
  }
  stations.forEach((station, i) => {
    if (station === goal||zoneAt(station.x,station.z)!==zone) return;
    const {u,v} = pin(station, 32);
    const tint = i < stage ? ice : '#d8e8f4';
    poly(c, [u-7,v-8, u+7,v-8, u+7,v+8, u-7,v+8], ink, tint, 2.5);
    c.fillStyle = tint;
    c.fillRect(u-3,v-4,6,8);
  });
  if (rover) {
    const {u,v,d} = pin(rover, 42);
    if (d > 0.65) roverGlyph(c, u, v, 0.91);
  }
  if (goal) {
    const {u,v} = pin(goal, 36);
    c.save();
    c.translate(u,v);
    c.shadowColor = '#ff7924';
    c.shadowBlur = 13;
    poly(c, [0,-14,14,0,0,14,-14,0], '#432613', amber, 3.8);
    poly(c, [0,-6,6,0,0,6,-6,0], '#ffb06e');
    c.restore();
  }
  arrow(c, 0, 0, yaw, 1);
  c.restore();
}

function mapGrid(c, cx, cz, scale) {
  const spacing = scale < 1.5 ? 100 : scale > 3.9 ? 20 : 40;
  const span = 450 / scale;
  for (let axis = 0; axis <= 1; axis++) {
    const center = axis ? cz : cx;
    const first = Math.ceil((center - span) / spacing * 2);
    for (let i = first; i <= (center + span) / spacing * 2; i++) {
      const value = i * spacing / 2, p = 450 + (value - center) * scale;
      if (p < 5 || p > 895) continue;
      const tint = i % 2 ? '#92cced16' : '#92cced36';
      if (axis) line(c, 0, p, 900, p, tint, 1.4);
      else line(c, p, 0, p, 900, tint, 1.4);
      if (i % 2) continue;
      if (axis) {
        line(c, 0, p, 10, p, '#b3dbedcc', 2);
        line(c, 890, p, 900, p, '#b3dbedcc', 2);
      } else {
        line(c, p, 0, p, 10, '#b3dbedcc', 2);
        line(c, p, 890, p, 900, '#b3dbedcc', 2);
      }
      if (p > 62 && p < (axis ? 862 : 780)) {
        label(c, String(axis ? -value : value), axis ? 39 : p, axis ? p : 34,
          '#93b6c9', '500 21px ' + mono, 3);
      }
    }
  }
  c.save();
  c.translate(450,450);
  for (let i = 0; i < 4; i++) {
    line(c,-448,-448,-412,-448,ice,3);
    line(c,-448,-448,-448,-412,ice,3);
    c.rotate(Math.PI / 2);
  }
  c.restore();
  label(c,'N',836,45,white,'600 29px ' + mono,5);
  poly(c,[836,68,853,116,836,105,819,116],white,ink,2);
  poly(c,[836,69,836,105,852,114],'#6f9ab1');
  const end = 846, start = end - scale * spacing;
  line(c,start,851,end,851,white,3);
  for (const x of [start, end, (start+end)/2]) line(c,x,841,x,851,white,2.7);
  label(c, spacing + ' m', (start+end)/2, 818, white, '500 23px ' + mono, 4);
}
function stationIcon(c, point) {
  const {x, y, current, index} = point;
  c.save();
  c.translate(x,y);
  const tint = current ? amber : '#e5f3fc';
  c.shadowColor = current ? '#ff902276' : '#000d';
  c.shadowBlur = current ? 17 : 8;
  if (current) {
    poly(c,[0,-39,39,0,0,39,-39,0],'#311d13',tint,3.5);
  } else {
    poly(c,[-25,-26,16,-26,25,-17,25,26,-25,26],ink,tint,2.7);
  }
  c.shadowBlur = 0;
  // Functional silhouettes remain legible regardless of display language.
  c.strokeStyle=tint;c.lineWidth=3.4;c.lineJoin='round';c.lineCap='round';
  c.stroke(new Path2D([
    'M4 -17L-12 2H-2L-5 16L12 -4H1Z',
    'M-14 -5Q-14 15 6 15L-14 -5ZM-4 5L9 -8M4 -14Q14 -14 15 -3M4 -8Q9 -8 9 -3',
    'M0 -16V16M-14 -8L14 8M-14 8L14 -8M-5 -13L0 -8L5 -13M-5 13L0 8L5 13',
    'M0 14A14 14 0 1 0 0 -14A14 14 0 1 0 0 14M0 -8V0L7 4',
    'M-17 0H-10L-7 -10L-2 14L3 -15L7 6L10 0H17',
    'M0 -16Q22 6 7 13Q0 18 -7 13Q-22 6 0 -16ZM-6 4L-3 8',
    'M-12 -12L0 -3L12 -12M-12 1L0 10L12 1',
    'M-16 -7Q-6 0 -16 7M16 -7Q6 0 16 7M-10 -13Q4 0 -10 13M10 -13Q-4 0 10 13',
    'M-12 10V-13H12V10ZM-12 0H12M-7 5H-5M5 5H7M-6 10L-12 16M6 10L12 16',
    'M-15 9L-11 -10H11L15 9ZM-6 -10L-8 9M6 -10L8 9M-13 0H13M0 9V15M-6 15H6'
  ][index]));
  c.restore();
}

// Reserve space around every icon before finding a home for any label.
// Distant markers keep their real positions. A leader connects close
// neighbours to their true locations when the symbols would overlap.
function layoutPoints(c, points) {
  const avoid = [
    {x:835,y:73,w:80,h:124}, {x:774,y:834,w:212,h:94}
  ];
  const free = rect => rect.x - rect.w/2 >= 62 && rect.x + rect.w/2 <= 886 &&
    rect.y - rect.h/2 >= 52 && rect.y + rect.h/2 <= 883 &&
    avoid.every(r => Math.abs(r.x-rect.x) > (r.w+rect.w)/2 + 5 ||
                     Math.abs(r.y-rect.y) > (r.h+rect.h)/2 + 5);
  for (const p of points) {
    const box = {x:p.x, y:p.y, w:p.r*2, h:p.r*2};
    if (!free(box)) {
      const dir = Math.atan2(p.y - points[0].y, p.x - points[0].x);
      find: for (let dist = 10; dist <= 180; dist += 10) {
        for (let i = 0; i < 16; i++) {
          const angle = dir + (i%2 ? 1 : -1) * Math.ceil(i/2) * TAU/16;
          box.x = p.x + dist * Math.cos(angle);
          box.y = p.y + dist * Math.sin(angle);
          if (free(box)) break find;
        }
      }
      line(c,p.x,p.y,box.x,box.y,p.tint,2);
      circle(c,p.x,p.y,4,p.tint);
      p.x = box.x;
      p.y = box.y;
    }
    avoid.push(box);
  }
  for (const p of points) {
    const font = '600 26px ' + sans;
    c.font = font;
    const w = c.measureText(p.name).width + 14, h = 39;
    const dir = p.x < 440 ? -1 : 1;
    const rect = {x:p.x, y:p.y, w, h};
    find: for (let d = p.r + 7; d < 490; d += 16) {
      for (const [dx,dy] of [[dir,0],[-dir,0],[0,1],[0,-1],[dir,1],[dir,-1],[-dir,1],[-dir,-1]]) {
        rect.x = p.x + dx * (d + w/2);
        rect.y = p.y + dy * (d + h/2);
        if (free(rect)) break find;
      }
    }
    avoid.push(rect);
    label(c, p.name, rect.x, rect.y, p.tint, font, 10);
  }
}

function gateMark(c,x,y,open){
  const tint=open===1?'#70fabb':amber
  for(const side of [-1,1]){
    const from=y+side*open*15,to=from+side*14
    line(c,x,from,x,to,ink,11)
    line(c,x,from,x,to,tint,6)
  }
}

function overview(c,player,all,stage,train,state){
  const q={zone:0,seconds:0,...train}
  c.fillStyle='#081825';c.fillRect(0,0,900,900)
  const scale=810/(eastX+radius*2),px=x=>450+(x-passCenter)*scale,py=z=>425+z*scale
  const y=py(trackZ)
  c.drawImage(contours(passCenter),px(passCenter-halfSpan),y-passHalfHeight*scale,2*halfSpan*scale,2*passHalfHeight*scale)
  for(const center of [0,eastX]){
    const x=px(center)
    c.save()
    const i=Number(!!center)
    const tint=ringColor(state,i)
    circle(c,x,py(0),radius*scale,'#133247',tint,4)
    c.clip()
    c.translate(x-450,py(0)-450)
    terrain(c,center,0,scale,900)
    c.restore()
    label(c,center?t('回声谷','ECHO BASIN'):t('静海基地','TRANQUILITY'),x,172,white,'bold 35px '+sans)
    label(c,!state?.power?.[i]?t('断电','OFFLINE'):state.restarted[i]?t('铁路在线','RAIL ONLINE'):t('应急供电','EMERGENCY'),x,625,tint,'bold 23px '+sans)
    label(c,(center?'E':'W')+'   /   '+center+' m',x,217,ice,'22px '+mono)
  }
  line(c,px(stops[0]),y,px(stops[1]),y,ink,16)
  line(c,px(stops[0]),y,px(stops[1]),y,ice,8)
  gateXs.forEach((gx,i)=>gateMark(c,px(gx),y,gateOpening(q,i,state?.restarted)))
  for(const [i,stop] of stops.entries()){
    const x=px(stop)
    circle(c,x,y,10,ink,ice,4)
    label(c,railName(i),x,y+51,white,'bold 24px '+sans,4)
  }
  all.forEach((s,i)=>circle(c,px(s.x),py(s.z),i===stage?11:7,i===stage?amber:i<stage?ice:white,ink,2))
  const pos=px(trainX(q))
  c.fillStyle=q.fixed?white:amber;c.fillRect(pos-21,y-8,42,16)
  arrow(c,px(player.x),py(player.z),player.yaw,1.14)
  label(c,t('自动驾驶专线','AUTOMATIC RAIL')+'  ·  '+railLength+' m',450,705,ice,'bold 31px '+sans)
  label(c,q.fixed||q.moving?railPhase(q,state?.restarted):t('牵引离线','TRACTION OFFLINE'),450,762,amber,'bold 29px '+sans)
}

export function drawMap(canvas, player, rover, all, stage, train, full, state) {
  const c = frame(canvas,900);
  if(full)return overview(c,player,all,stage,train,state)
  const zone=zoneAt(player.x,player.z)
  const stations=all.filter(s=>zoneAt(s.x,s.z)===zone)
  const driving = rover && Math.hypot(rover.x-player.x, rover.z-player.z) < 0.65;
  const cx=zone*eastX,cz=0,scale=1.04
  const project = p => ({x:450+(p.x-cx)*scale, y:450+(p.z-cz)*scale});
  const glow = c.createRadialGradient(450,450,12,450,450,620);
  glow.addColorStop(0,'#102e43');
  glow.addColorStop(1,'#06121f');
  c.fillStyle = glow;
  c.fillRect(0,0,900,900);
  terrain(c,cx,cz,scale,900);
  mapGrid(c,cx,cz,scale);
  circle(c,450,450,radius*scale,null,ringColor(state,zone),4)
  const start=project({x:stops[zone],z:trackZ})
  line(c,start.x,start.y,zone?0:900,start.y,'#67daebaa',7)
  const generator={...plants[zone],w:10,d:10}
  stations.push(generator)
  const target=state?.power?.[zone]===false?generator:all[stage]
  const focus=target&&zoneAt(target.x,target.z)!==zone?stations.length:stations.indexOf(target)
  stations.push({x:stops[zone],z:trackZ,w:18,d:4,name:railName(zone)})
  for(const st of stations){
    const q=project(st)
    if(st.remote)yardMark(c,st,q.x,q.y,scale)
    c.fillStyle='#7595a462'
    c.fillRect(q.x-st.w*scale,q.y-st.d*scale,st.w*2*scale,st.d*scale)
  }
  const self = {...project(player),r:27,name:driving?t('驾驶中','Driving'):t('你的位置','You'),tint:ice};
  const points = stations.map((p,i) => ({
    ...project(p), name:p.name, index:p.plant?9:all.includes(p)?all.indexOf(p):8, current:focus===i,
    tint:focus === i ? amber : white, r:focus === i ? 39 : 27
  }));
  fieldOfView(c,self.x,self.y,player.yaw,165);
  if (points[focus]) {
    c.setLineDash([8,10]);
    line(c,self.x,self.y,points[focus].x,points[focus].y,'#ffad6c99',2.6);
    c.setLineDash([]);
  }
  const truck = rover && !driving && {...project(rover),r:25,name:t('月球车','Rover'),tint:ice};
  const order = [self,...points];
  if (truck) order.push(truck);
  layoutPoints(c,order);
  for (const p of points) stationIcon(c,p);
  if (truck) roverGlyph(c,truck.x,truck.y,1.32);
  arrow(c,self.x,self.y,player.yaw,1.39);
}

export function drawDishDial(canvas, yaw, goalYaw, aligned) {
  const c = frame(canvas, 420);
  const heading = (Math.round(yaw * DEG) % 360 + 360) % 360;
  c.save();
  c.translate(210, 210);
  const glass = c.createRadialGradient(0, 0, 8, 0, 0, 203);
  glass.addColorStop(0, aligned ? '#124956' : '#122e43');
  glass.addColorStop(0.59, '#0b2133');
  glass.addColorStop(1, '#04101e');
  circle(c, 0, 0, 202, glass, '#9fccdf91', 2);
  circle(c, 0, 0, 158, null, '#94c5e042', 1.6);
  circle(c, 0, 0, 104, '#07152051', aligned ? ice : '#95cce45e', aligned ? 3 : 1.8);

  // Rotate the graduated card under a fixed index. Keep each label upright.
  c.save();
  c.rotate(-yaw);
  for (let i = 0; i < 144; i++) {
    const main = i % 12 === 0, mid = i % 4 === 0, fine = i % 2 !== 0;
    const length = main ? 31 : mid ? 22 : fine ? 7 : 13;
    line(c, 0, -195, 0, -195 + length, main ? white : mid ? '#b1d6e9' : '#8cb8cf98',
      main ? 4.2 : mid ? 3.1 : 2);
    if (main) {
      const degrees = i * 2.5, cardinal = degrees % 90 === 0;
      const text = cardinal ? bearings[degrees / 45] : String(degrees).padStart(3, '0');
      c.save();
      c.translate(0, -131);
      c.rotate(yaw - degrees / DEG);
      label(c, text, 0, 1, cardinal ? white : '#b7d4e3', '600 ' + (cardinal ? 35 : 26) + 'px ' + mono);
      c.restore();
    }
    c.rotate(TAU / 144);
  }
  c.restore();

  c.save();
  c.rotate(goalYaw - yaw);
  c.shadowColor = '#ff8c36cf';
  c.shadowBlur = 15;
  poly(c, [0,-182, 15,-167, 0,-152, -15,-167], '#442612', amber, 4);
  poly(c, [0,-174, 7,-167, 0,-160, -7,-167], '#ffbe84');
  c.restore();

  c.save();
  c.shadowColor = '#62edffac';
  c.shadowBlur = 12;
  for (const offset of [-0.18, 0.18]) {
    const a = offset - Math.PI / 2;
    c.beginPath();
    c.arc(0, 0, 203, a - 0.063, a + 0.063);
    stroke(c, ice, 4);
  }
  poly(c, [-17,-207, 17,-207, 0,-184], ice, ink, 2);
  c.restore();
  label(c, 'AZIMUTH', 0, -50, '#acd6e7', '600 25px ' + mono);
  label(c, String(heading).padStart(3, '0') + '°', 2, 10, aligned ? ice : white, '600 74px ' + mono);
  for (let i = -2; i <= 2; i++) {
    line(c, i*16-4, 64, i*16+4, 64, aligned || !i ? ice : '#8ebacf58', 4);
  }
  c.restore();
}
