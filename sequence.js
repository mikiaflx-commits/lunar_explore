import {plants} from './plants.js'
import {stations} from './sites.js'
import {zoneAt,stops,eastX,trackZ,gateXs,radius} from './zones.js'
import {railName,advanceDock,wallTime} from './rail.js'
import {doorTravel} from './doorMotion.js'
import {t} from './locale.js'

// Each generator energizes the buildings on its own bus. Frame data is
// derived from one clock so an interrupted sequence can be restored exactly.
const beats=[0,1].map(zone=>[
  plants[zone],...stations.filter(s=>zoneAt(s.x,s.z)===zone),
  {type:'platform',x:stops[zone],z:trackZ,get name(){return railName(zone)}}
])
const angles={
  plant:[-.26,.18,21,6,2.65,2],power:[-.64,-.32,34,10,4.2,-4],
  relay:[.46,.18,33,9,4.4,-5],ice:[-.12,-.47,30,7,4,-3],
  clock:[.58,.32,32,12,5,-3],control:[-.48,-.24,42,13,7,-5],
  seismic:[.56,.22,35,10,5,-4],pump:[-.22,-.56,36,12,4,-5],
  refuge:[-.4,.08,35,9,4.7,-4],platform:[-.44,-.16,34,8,3.25,5]
}
export const shotTime=2.15,contact=.66,closeAt=4.4
const sealEnd=closeAt+wallTime
const unit=x=>Math.min(1,Math.max(0,x))
const glide=x=>.45*x+.55*doorTravel(x)
const waveStart=.62,wideAt=2.4
export const duration=c=>c.kind==='grid'?beats[c.zone].length*shotTime:sealEnd+.85
export function restoreSequence(c,g){
  if(!c||!Number.isFinite(c.elapsed)||!['grid','rail'].includes(c.kind)||
     c.zone!==g.train.zone||g.train.aboard||!g.power[c.zone]||
     g.restarted[c.zone]!== (c.kind==='rail')||c.elapsed<0||c.elapsed>=duration(c))return null
  return {kind:c.kind,zone:c.zone,elapsed:c.elapsed}
}
export function advanceSequence(c,train,dt){
  const before=c.elapsed
  c.elapsed=Math.min(duration(c),before+dt)
  if(c.kind==='rail'&&c.elapsed>closeAt)
    advanceDock(train,c.elapsed-Math.max(before,closeAt))
  return c.elapsed>=duration(c)
}

function gridView(c,aspect){
  const list=beats[c.zone],i=Math.min(list.length-1,Math.floor(c.elapsed/shotTime))
  const site=list[i],age=c.elapsed-i*shotTime,u=glide(age/shotTime)
  const lit=i+Number(age>=contact)
  const [begin,end,reach,height,focus,offset]=angles[site.type]
  const angle=(begin+(end-begin)*u)*(site.plant&&c.zone?-1:1)
  const distance=reach*(1.08-.16*u)*Math.max(1,Math.min(1.7,.96/aspect))
  const aim=[site.x,focus,site.z+offset]
  const eye=[site.x+distance*Math.sin(angle),height*(1.18-.36*u),aim[2]+distance*Math.cos(angle)]
  return {zone:c.zone,shot:'grid',eye,aim,fov:aspect<1?61:44,site,list,lit,index:i,
    pulse:Math.max(0,1-Math.abs(age-contact-.12)/.46),
    title:site.name,info:t('应急供电','EMERGENCY POWER')+'   '+lit+' / '+list.length}
}

function railView(c,aspect){
  const {zone,elapsed:sec}=c,s=zone?-1:1
  const cx=zone?eastX:0,gx=gateXs[zone],portrait=aspect<1
  const around=(a,r,y)=>[cx+s*r*Math.cos(a),y,r*Math.sin(a)]
  const wide=sec>=wideAt
  const progress=wide?.16+.84*doorTravel((sec-wideAt)/(closeAt-wideAt-.25)):
    .16*unit((sec-waveStart)/(wideAt-waveStart))
  const wave={zone,progress}
  if(sec<closeAt){
    const u=glide(sec/wideAt),v=glide((sec-wideAt)/(closeAt-wideAt))
    const a=.27+.34*u
    // Track the leading lamps at the inner face, then cut high enough to
    // see both fronts meet across the far side of the ring.
    const eye=wide?[cx+s*(443-69*v),468+56*v,-125+90*v]:around(a-.19,portrait?261:286,56-21*u)
    const aim=wide?[cx+s*104,0,0]:around(a,radius,8)
    return {zone,shot:wide?'basin':'wall',wave,eye,aim,fov:wide?(portrait?104:70):(portrait?71:49),
      title:t('防护墙供电恢复','Perimeter online'),info:railName(zone)+'   /   '+Math.floor(progress*100)+'%'}
  }
  const u=glide(unit((sec-closeAt)/(sealEnd+.85-closeAt)))
  const distance=(31-13*u)*(portrait?1.4:1)
  return {zone,shot:'gate',eye:[gx-s*distance,9.6-6.8*u,trackZ+(zone?-1:1)*7*(1-u)],
    aim:[gx,6.7-1.6*u,trackZ],fov:portrait?67:48,
    title:sec>=sealEnd?t('墙门已锁闭','Gate locked'):t('铁路墙门闭合中','Closing rail gate'),
    info:railName(zone)+'   /   '+Math.floor(100*(1-doorTravel(1-(sec-closeAt)/wallTime)))+'%'}
}
export const sequenceView=(c,aspect)=>c.kind==='grid'?gridView(c,aspect):railView(c,aspect)

export function playback(scene,audio,onEnd){
  const $=id=>document.getElementById(id)
  const layer=$('sequence'),progress=$('sequenceProgress')
  let last
  function draw(g){
    const c=g.sequence,view=sequenceView(c,innerWidth/innerHeight)
    scene.sequenceFrame(view,g)
    const place=c.zone?t('回声谷','ECHO BASIN'):t('静海','TRANQUILITY')
    const info=view.shot==='grid'?place+'   /   '+view.info:view.info
    if($('sequenceInfo').textContent!==info)$('sequenceInfo').textContent=info
    if($('sequenceTitle').textContent!==view.title)$('sequenceTitle').textContent=view.title
    layer.dataset.shot=view.shot
    progress.style.transform='scaleX('+c.elapsed/duration(c)+')'
    if(last){
      if(view.lit>last.lit)audio.play('breaker')
      if(view.wave?.progress>0&&last.wave?.progress===0)audio.play('bus')
      if(view.shot==='gate'&&last.shot!=='gate')audio.play('railGate')
      if(last.shot==='gate'&&c.elapsed>=sealEnd&&last.time<sealEnd)audio.play('gateReady')
    }
    last={...view,time:c.elapsed}
  }
  function start(g){
    last=null
    layer.hidden=false
    draw(g)
  }
  function update(g,dt){
    if(advanceSequence(g.sequence,g.train,dt)){onEnd();return}
    draw(g)
    if(g.train.seal>0&&g.train.seal<1)audio.setDoor('railGate',g.train.seal)
    else audio.stopDoor(true)
    audio.update(dt)
  }
  $('sequenceSkip').onclick=onEnd
  return {start,update,draw}
}
