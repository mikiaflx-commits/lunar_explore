import {t} from './locale.js'

// A straight connector starts north/south. Elbows start north/east.
// Each of four manual clutches acts on its own elbow and, except for D,
// one adjacent gear. Passive motion never propagates through the next clutch.
const gears=[3,5,2,6]
const linked=[1,-1,1]
const initial=[0,1,3,2,0,1,1,1,0]
const target=[1,1,2,1,1,3,0,1,1]
const corner=i=>[2,3,5,6].includes(i)
const period=i=>corner(i)?4:2
const ports=(i,d)=>[d,(d+(corner(i)?1:2))%4]
const zeroClock=[6,3,4]
const abc='ABC'

function trace(cells){
  const live=new Set()
  let i=0,enter=3
  while(!live.has(i)){
    const edges=ports(i,cells[i])
    if(!edges.includes(enter))break
    live.add(i)
    const out=edges.find(e=>e!==enter)
    if(i===8&&out===1)return {live,ok:true}
    if(i===5&&out===1)return {live,fault:true}
    const nextX=i%3+[0,1,0,-1][out]
    const nextY=Math.floor(i/3)+[-1,0,1,0][out]
    if(nextX<0||nextX>2||nextY<0||nextY>2)break
    i=nextX+nextY*3
    enter=(out+2)%4
  }
  return {live}
}

function moves(type,state){
  if(type==='ice'){
    const clicks=(state.tiles||initial).map((d,i)=>(target[i]+period(i)-d)%period(i))
    linked.forEach((step,j)=>{
      const next=gears[j+1]
      clicks[next]=(clicks[next]+4-step*clicks[gears[j]])%4
    })
    return clicks
  }
  const [a,b,c]=state.time||zeroClock
  // A+x-z = B+2x+y = C-y+z = 0 (mod 8). Each setting has
  // one solution since 3x = -A-B-C and 3*3 = 1 (mod 8).
  const first=(72-3*(a+b+c))%8,second=(24-b-2*first)%8
  return [first,second,(8-c+second)%8]
}

export function remoteInput(type,values,action){
  const ice=type==='ice'
  if(action==='remoteReset'||action==='puzzleReset'){
    if(ice)values.tiles=initial.slice()
    else values.time=zeroClock.slice()
    return {success:false,feedback:''}
  }
  if(ice){
    const cells=values.tiles??=initial.slice()
    if(/^remoteI[0-8]$/.test(action)){
      const i=Number(action.at(-1))
      cells[i]=(cells[i]+1)%period(i)
      const j=gears.indexOf(i)
      if(linked[j])cells[gears[j+1]]=(cells[gears[j+1]]+4+linked[j])%4
    }
    const {ok,fault}=trace(cells)
    const success=action==='submit'&&!!ok
    const feedback=fault?t('电流进入了损坏的制氧支路。转动中排右侧的弯头。','Power is feeding the damaged oxygen generator. Turn the elbow in the middle row on the right.'):
      success?t('加热带已通电。','Heater powered.'):ok?t('线路已接通，可以送电。','Path complete. The heater is ready.'):
      action==='submit'?t('线路有断点。检查发光路径末端的下一个接头。','Open circuit. Check the next connector after the glowing path.'):''
    return {success,feedback}
  }
  const time=values.time??=zeroClock.slice()
  if(/^remoteC[012]$/.test(action)){
    const k=Number(action.at(-1))
    time[k]=(time[k]+1)%8
    if(k===0)time[1]=(time[1]+2)%8
    if(k===1)time[2]=(time[2]+7)%8
    if(k===2)time[0]=(time[0]+7)%8
  }
  const pending=time.findIndex(d=>d!==0)
  const success=action==='submit'&&pending<0
  return {success,feedback:success?t('时钟已同步。','Clocks synchronized.'):pending<0?t('三个指针都已归零，可以同步。','All three hands are at zero. Ready to sync.'):
    action==='submit'?t('仍有时差。先把 '+abc[pending]+' 表调到顶部零位。','Clock drift detected. Bring '+abc[pending]+' to the top mark first.'):''}
}

function iceBoard(values){
  const cells=values.tiles||initial
  const {live,ok,fault}=trace(cells)
  const tiles=cells.map((d,i)=>{
    const points=ports(i,d).map(v=>t('上右下左'[v],['up','right','down','left'][v])).join(t('、',' and '))
    const label=t('第'+(Math.floor(i/3)+1)+'行第'+(i%3+1)+'列，接口朝','Row '+(Math.floor(i/3)+1)+', column '+(i%3+1)+'. Ports ')+points
    const path=corner(i)?'M32 0V20Q32 32 44 32H64':'M32 0V64'
    const pair=corner(i)?'<circle cx="10" cy="10" r="9" stroke="none" fill="#ffbc70"/><text x="10" y="14" text-anchor="middle" stroke="none" fill="#201408" font-family="monospace" font-size="13" font-weight="700">'+'ABCD'[gears.indexOf(i)]+'</text>':''
    return `<button aria-label="${label}" data-act="remoteI${i}" class="${live.has(i)?'lit':''}">
      <svg viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(${d*90} 32 32)">
        <path d="${path}" stroke="#040e19" stroke-width="14"/><path d="${path}" stroke-width="7"/>
        <path d="M26 6H38" stroke-width="3"/><path d="${corner(i)?'M58 26V38':'M26 58H38'}" stroke-width="3"/>
      </g>${pair}</svg></button>`
  }).join('')
  const status=fault?t('制氧支路故障','O₂ branch fault'):ok?t('加热带已连通','Heater connected'):t('导通接头　','Live links　')+live.size+' / 9'
  return `<div class="remoteWire"><div class="remotePorts"><div>${t('应急<br>电源 →','AUX →')}</div></div>
    <div class="remoteTiles">${tiles}</div>
    <div class="remotePorts"><div></div><div class="bad">${t('× 制氧机<br>已损坏','× O₂<br>Fault')}</div><div class="out">${t('→ 加热带','→ Heat')}</div></div></div>
    <div class="remoteBar"><span>${status}</span><button data-act="remoteReset">${t('重置线路','Reset grid')}</button></div>`
}

function clockBoard(values){
  const readings=values.time||zeroClock
  const ticks=Array.from({length:8},(_,i)=>`<path d="M60 12V${i?21:26}" transform="rotate(${i*45} 60 60)" stroke="${i?'#78929f':'#84efff'}" stroke-width="${i?2:4}"/>`).join('')
  return '<div class="remoteClocks">'+readings.map((v,i)=>`<button data-act="remoteC${i}" class="${v===0?'lit':''}">
    <b>${abc[i]}　+${v}</b>
    <svg viewBox="0 0 120 120" aria-hidden="true">
    <circle cx="60" cy="60" r="53" fill="#081420" stroke="#536777"/>
    <circle cx="60" cy="60" r="32" stroke-dasharray="1 4" stroke="#3e566c"/>
    ${ticks}<g transform="rotate(${v*45} 60 60)">
    <path d="M60 68V24" stroke-width="3"/><path d="M55 28L60 18L65 28Z" fill="currentColor"/></g>
    <circle cx="60" cy="60" r="5" fill="#081522" stroke-width="3"/></svg>
    <small>${['A +1　B +2','B +1　C −1','C +1　A −1'][i]}</small></button>`).join('')+
    '</div><div class="remoteBar"><span>'+t('顶部为 0，每圈 8 格','Zero at top · 8 ticks per turn')+'</span><button data-act="remoteReset">'+t('重置表盘','Reset clocks')+'</button></div>'
}

export function remoteClue(type){
  return type==='ice'?
    t('线路从左上向右，沿中排折回，最后从底排向右。先把 A 的接口转向右、下，再依次调 B、C、D，后面的接头不会带动前面的。','Go right across the top, left across the middle and right across the bottom. Point A right and down. Then set B, C and D in order. Later clutches never turn earlier ones.'):
    t('只有按 A 才会改变读数之和的余数，每次增加 3。先按 A 直到三数之和是 8 的倍数，再把 B 调零，最后把 C 调零。','Only A changes the sum modulo eight. Each click adds three. Press A until the total is a multiple of eight. Zero B and finally C.')
}

export function remoteAnswer(type,values={}){
  const m=moves(type,values)
  if(m.every(k=>k===0))return t('当前已经调好，直接提交即可。','Already aligned. Submit now.')
  return type==='ice'?
    t('从上到下，每排从左向右按下图次数点击。0 表示跳过。','Work from top to bottom, left to right. Click each tile this many more times. Skip zeroes.')+
    '<div class="remainingTurns">'+m.map(v=>'<span>'+v+'</span>').join('')+'</div>':
    t('按当前读数，从左到右再点击 A 表 '+m[0]+' 次、B 表 '+m[1]+' 次、C 表 '+m[2]+' 次，然后提交。',
      'From left to right, press A × '+m[0]+', B × '+m[1]+', C × '+m[2]+'. Then sync.')
}

export function remotePuzzle(type,values={},feedback='',hint=0){
  const ice=type==='ice'
  const story=ice?
    t('绕开制氧机，把应急电源接到加热带。点击接头顺转 90°。<b>A 带 B 顺转，B 带 C 逆转，C 带 D 顺转</b>。每次只联动一个接头。','Bypass the failed O₂ branch to power the heater. Click to turn 90° clockwise. <b>A turns B clockwise, B turns C counterclockwise, C turns D clockwise.</b> Only the direct neighbor moves with it.'):
    t('六声敲击来自现场，还是缓存里的旧录音？先把三只表都调到顶部零位。<b>每次点击走一格</b>，A 带 B 前进两格，B 带 C 后退一格，C 带 A 后退一格。','Are the six knocks live or a recording? Align all three hands at zero. <b>Each click moves a dial one tick.</b> A also advances B by two. B moves C back one. C moves A back one.')
  return '<p>'+story+'</p><div class="remotePlate">'+(ice?iceBoard(values):clockBoard(values))+'</div>'+
    '<div id="feedback" aria-live="polite">'+feedback+'</div>'+
    (hint===1?'<div class="note"><strong>'+t('解谜提示','Hint')+'</strong>'+remoteClue(type)+'</div>':
      hint===2?'<div class="note warn"><strong>'+t('终端答案 · 随操作更新','Solution · updates as you play')+'</strong>'+remoteAnswer(type,values)+'</div>':'')
}
