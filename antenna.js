import {t,isEN} from './locale.js'
import {earthElevation,earthYaw} from './sky.js'
import {drawCompass,drawDishDial} from './navigation.js'
import {clamp,delta} from './world.js'
import {$,icon} from './dialogs.js'

const degree=Math.PI/180
const az=a=>(((a/degree)%360+360)%360).toFixed(1).padStart(5,'0')+'°'
const el=a=>(a/degree).toFixed(1)+'°'
const buttons={KeyA:[-1,0],KeyD:[1,0],KeyW:[0,1],KeyS:[0,-1]}
const alias={ArrowLeft:'KeyA',ArrowRight:'KeyD',ArrowUp:'KeyW',ArrowDown:'KeyS'}
const labels=()=>({KeyA:t('向左旋转','Rotate left'),KeyD:t('向右旋转','Rotate right'),KeyS:t('降低仰角','Lower dish'),KeyW:t('升高仰角','Raise dish')})
const control=(key,text)=>'<button data-axis="'+key+'" aria-label="'+labels()[key]+'">'+text+'</button>'
const aimButton=(key,text,cls='')=>'<button class="btn '+cls+'" data-antenna="'+key+'">'+text+'</button>'
const calibrationAnswer=()=>t('方位角 ','Azimuth ')+az(earthYaw)+t('，仰角 ',', elevation ')+el(earthElevation)+t('。将偏差控制在 1.5° 以内，再确认锁定。','. Bring the error within 1.5° and confirm the lock.')
function put(id,text){const n=$(id);if(n.textContent!==text)n.textContent=text}

export function createAntenna(game,scene,audio,done){
  const layer=document.createElement('section')
  layer.id='antenna';layer.hidden=true
  layer.setAttribute('aria-label',t('地月天线对准','Dish alignment'))
  layer.innerHTML=`
    <canvas id="scope"></canvas>
    <div class="antTitle"><span class="eyebrow" id="antMode"></span><h2>${t('天线对准','Dish alignment')}</h2></div>
    <div class="nav"><canvas id="aimCompass" width="920" height="132"></canvas></div>
    <div class="topRight">${aimButton('help',icon('hint')+t('求助 H','Help H'))}<button data-antenna="exit" aria-label="${t('退出校准','Leave calibration')}" title="${t('退出校准','Leave calibration')} (Esc)">${icon('close')}</button></div>
    <div class="aimReadout"><div id="aimStatus" aria-live="polite"></div><span id="aimText"></span></div>
    <div class="antBottom">
      <canvas id="dial" width="420" height="420"></canvas>
      <div class="axes">
        <div class="axis"><div>${t('方位角','Azimuth')} <small>A / D</small></div><div>${control('KeyA','←')}<b id="azimuth"></b>${control('KeyD','→')}</div></div>
        <div class="axis"><div>${t('仰角','Elevation')} <small>W / S</small></div><div>${control('KeyS','↓')}<b id="elevation"></b>${control('KeyW','↑')}</div></div>
      </div>
      <div class="antSignal">
        <div>${t('信号强度','Signal')} <b id="aimPercent"></b></div>
        <div class="line"><i id="signalBar"></i></div>
        ${aimButton('lock',t('确认锁定','Confirm lock'),'primary')}
      </div>
    </div>
    <div id="aimHelp" hidden>${aimButton('help',icon('close'),'hideHelp')}
      <div class="eyebrow">TRACKING　 /　 ANT–03</div><h3>${t('怎样对准地球？','How do I aim at Earth?')}</h3>
      <p>${t('按 A / D 水平转动天线，让罗盘上的橙色菱形对准顶部指针。按 W / S 调整仰角，让青色准星落在地球中心。也可以直接拖动准星。','Use A / D to align the amber diamond with the compass pointer. Adjust elevation with W / S until the cyan reticle is over Earth. You can also drag the reticle.')}</p>
      <div class="note warn"><strong>${t('校准答案','Solution')}</strong>${calibrationAnswer()}</div>
      <div class="row">${aimButton('help',t('手动对准','Manual'))}${aimButton('auto',t('自动对准','Auto-align'),'primary')}</div>
    </div>`
  $('game').append(layer)
  const canvas=$('scope'),ctx=canvas.getContext('2d')
  const held=new Map()
  let yaw,elev,desiredYaw,desiredEl,auto,drag,mode,aligned=false,notice='',noticeLeft=0,lockTime=0,view
  let rendered='',settle=0
  const baseYaw=()=>earthYaw+degree*clamp((innerWidth/innerHeight)*18-5,5,20), baseEl=earthElevation+7*degree
  function animate(toYaw,toEl,duration,kind){
    auto={fromYaw:yaw,fromEl:elev,dy:delta(toYaw,yaw),de:toEl-elev,t:0,duration,kind}
    release()
  }
  function enter(practice=false){
    mode=practice?'practice':'mission'
    game.menu='aim';game.drag=false
    layer.hidden=false;$('hud').hidden=true;$('aimHelp').hidden=true
    put('antMode',practice?t('ANT–03　 /　 校准练习','ANT–03  /  PRACTICE'):t('ANT–03　 /　 中继站远程控制','ANT–03  /  REMOTE RELAY'))
    ;[yaw,elev]=scene.standBy
    aligned=false;lockTime=noticeLeft=0;rendered='';settle=.45
    animate(baseYaw(),baseEl,2.65,'slew')
    audio.play('enter')
    update(0)
  }
  function exit(ok){
    release()
    layer.hidden=true;$('hud').hidden=false
    game.menu=''
    audio.setAntenna(0,-1)
    if(ok&&mode==='mission')game.aimReady=true
    scene.parkDish(game.aimReady||game.stage>=2)
    done(mode,ok)
  }
  function manual(){
    if(auto?.kind==='slew'){
      // Keep the approach continuous, even if the operator intervenes early.
      if(auto.duration-auto.t>.35)animate(baseYaw(),baseEl,.35,'slew')
      return false
    }
    auto=null
    return true
  }
  function nudge(dx,dy){
    desiredYaw+=dx*degree
    desiredEl=clamp(desiredEl+dy*degree,5*degree,60*degree)
  }
  function hold(key){
    if(held.has(key)||!buttons[key]||lockTime||!$('aimHelp').hidden)return
    if(manual())nudge(...buttons[key])
    held.set(key,0)
    layer.querySelector('[data-axis="'+key+'"]').classList.add('pushed')
  }
  function unhold(key){
    if(!buttons[key])return
    held.delete(key)
    layer.querySelector('[data-axis="'+key+'"]').classList.remove('pushed')
  }
  function release(){
    for(const k of held.keys())unhold(k)
    drag=null
  }
  function command(a){
    if(a==='exit'){exit(false);return}
    if(lockTime)return
    if(a==='help'){
      release();$('aimHelp').hidden=!$('aimHelp').hidden;audio.play('click')
    }else if(a==='auto'){
      $('aimHelp').hidden=true
      animate(earthYaw,earthElevation,1.4,'assist')
      audio.play('click')
    }else if(a==='lock'){
      if(!aligned){
        notice=t('准星还未对准地球。按 H 查看角度或自动对准。','Not aligned. Press H for the angles or auto-align.');noticeLeft=3;audio.play('error')
        return
      }
      lockTime=1.3
      animate(earthYaw,earthElevation,.3,'capture');audio.play('solved')
    }
  }
  function keydown(e,code){
    const k=alias[code]||code
    if(e.repeat)return
    if(k==='KeyH')command('help')
    else if(k==='Escape')command($('aimHelp').hidden?'exit':'help')
    else if(k==='KeyT')command('exit')
    else if(!$('aimHelp').hidden)return
    else if(k==='Enter'||k==='KeyE'||k==='Space')command('lock')
    else hold(k)
  }
  const abort=new AbortController(),{signal}=abort
  addEventListener('keyup',e=>unhold(alias[e.code]||e.code),{signal})
  addEventListener('blur',release,{signal})
  addEventListener('resize',()=>{rendered=''},{signal})
  layer.addEventListener('pointerdown',e=>{
    const b=e.target.closest('[data-axis]')
    if(b){b.setPointerCapture(e.pointerId);hold(b.dataset.axis)}
  })
  layer.addEventListener('lostpointercapture',e=>{
    const b=e.target.closest('[data-axis]');if(b)unhold(b.dataset.axis)
    if(e.target===canvas)drag=null
  })
  layer.addEventListener('click',e=>{
    const b=e.target.closest('[data-antenna]')
    if(b){command(b.dataset.antenna);b.blur()}
  })
  canvas.onpointerdown=e=>{
    if(lockTime)return
    if(!$('aimHelp').hidden){command('help');return}
    if(!manual())return
    const [a,b]=scene.pickHeading(e.clientX,e.clientY)
    canvas.setPointerCapture(e.pointerId)
    drag={x:a,y:b,az:yaw,el:elev}
  }
  canvas.onpointermove=e=>{
    if(!drag||!canvas.hasPointerCapture(e.pointerId))return
    const [a,b]=scene.pickHeading(e.clientX,e.clientY)
    desiredYaw=drag.az+delta(a,drag.x)
    desiredEl=clamp(drag.el+b-drag.y,5*degree,60*degree)
  }
  canvas.onlostpointercapture=()=>drag=null
  function draw(){
    const w=innerWidth,h=innerHeight,dpr=Math.min(devicePixelRatio,2)
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
    }
    const c=ctx
    c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h)
    const {earthPixel:earth,feedPixel:feed,axisPixel:aim,radius}=view
    const cyan='#80f6ff',orange='#ff9c53',ok=aligned||lockTime
    const ring=(x,y,r,a,b,color,lw=1)=>{
      c.beginPath();c.arc(x,y,r,a,b);c.strokeStyle=color;c.lineWidth=lw;c.stroke()
    }
    const line=(x,y,u,v,color,lw=1)=>{
      c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=color;c.lineWidth=lw;c.stroke()
    }
    const tau=Math.PI*2
    const color=ok?cyan:orange
    const R=radius+10
    c.shadowColor='#000';c.shadowBlur=5
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2
      ring(earth.x,earth.y,R,a-.31,a+.31,color,2)
    }
    ring(earth.x,earth.y,R,0,tau,color+'55')
    c.textAlign='center';c.fillStyle=color;c.font='bold 13px monospace'
    c.fillText(ok?t('地球  /  已对准','EARTH  /  LOCK'):t('地球  /  EARTH','EARTH'),earth.x,earth.y+R+21)
    const visible=aim.front&&aim.x>22&&aim.x<w-22&&aim.y>32&&aim.y<h-34
    if(visible){
      c.setLineDash([6,6])
      line(feed.x,feed.y,aim.x,aim.y,ok?'#8bffffdf':'#8bffff88',1.5)
      c.setLineDash([])
      c.shadowColor='#4defff';c.shadowBlur=8
      const r=lockTime?13:20
      ring(aim.x,aim.y,r,0,tau,cyan,1.5)
      for(const k of [-1,1]){
        line(aim.x+k*8,aim.y,aim.x+k*(r+11),aim.y,cyan,2)
        line(aim.x,aim.y+k*8,aim.x,aim.y+k*(r+11),cyan,2)
      }
      ring(aim.x,aim.y,1,0,tau,'#fff',2)
    }
    c.shadowBlur=0
    drawDishDial($('dial'),yaw,earthYaw,ok)
    drawCompass($('aimCompass'),yaw,earthYaw)
  }
  function update(dt){
    if(document.hidden)return
    const oldY=yaw,oldE=elev
    if(auto){
      const t=clamp((auto.t+=dt)/auto.duration,0,1),f=t*t*(3-2*t)
      yaw=desiredYaw=auto.fromYaw+auto.dy*f
      elev=desiredEl=auto.fromEl+auto.de*f
      if(t===1)auto=null
    }else{
      for(const [k,t] of held){
        held.set(k,t+dt)
        if(t+dt>.18){
          const rate=Math.min(1,(t+dt-.18)*2+.23)
          const [a,b]=buttons[k];nudge(a*dt*30*rate,b*dt*18*rate)
        }
      }
      const approach=(v,d)=>Math.abs(d)<.00012?v+d:v+d*(1-Math.exp(-27*dt))
      yaw=approach(yaw,desiredYaw-yaw);elev=approach(elev,desiredEl-elev)
    }
    const speed=Math.min(1,Math.hypot(yaw-oldY,elev-oldE)/Math.max(.001,dt)/degree/32)
    const sig=[yaw,elev,innerWidth,innerHeight,lockTime>0].join('/')
    const changed=rendered!==sig
    if(changed||settle>0||dt===0){
      if(changed)settle=.35
      if(!changed)settle-=dt
      view=scene.roof(yaw,elev,speed>.05)
      const match=view.angle<=degree*1.5&&!auto
      if(match&&!aligned&&!lockTime)audio.play('enter')
      aligned=match;rendered=sig
      draw()
    }
    const err=view.angle/degree
    const strength=aligned||lockTime?1:Math.min(.98,Math.exp(-Math.pow(err/15,1.25)))
    audio.setAntenna(speed,strength)
    put('azimuth',az(yaw));put('elevation',el(elev))
    put('aimPercent',Math.round(strength*100)+'%')
    $('signalBar').style.width=strength*100+'%'
    layer.classList.toggle('aligned',aligned||!!lockTime)
    $('aimStatus').style.color=aligned||lockTime?'var(--ice)':'var(--amber)'
    const label=lockTime?(mode==='practice'?t('练习完成 · 地球已锁定','Practice complete · Earth locked'):t('天线已锁定地球','Earth locked')):auto?(auto.kind==='slew'?t('天线展开中','Deploying'):t('自动对准中','Aligning')):aligned?t('已对准 · 请确认锁定','Aligned · Confirm lock'):t('指向偏差　','Error  ')+err.toFixed(1)+'°'
    put('aimStatus',label)
    const left=delta(earthYaw,yaw),up=earthElevation-elev
    const tip=[Math.abs(left)>.9*degree?(left>0?t('向右转','Turn right'):t('向左转','Turn left')):'',Math.abs(up)>.9*degree?(up>0?t('升高仰角','Raise dish'):t('降低仰角','Lower dish')):''].filter(Boolean).join(' · ')
    put('aimText',lockTime?t('已接收地球信标','Earth beacon acquired'):auto?t('伺服电机运行中','Servos active'):aligned?t('按 Enter 或点击确认锁定','Press Enter or confirm'):(noticeLeft-=dt)>0?notice:t('拖动准星或使用方向键　','Drag the sight or use arrows ·')+tip)
    if(lockTime&&(lockTime-=dt)<=0){lockTime=0;exit(true)}
  }
  return {enter,keydown,update,dispose(){abort.abort();layer.remove()}}
}
