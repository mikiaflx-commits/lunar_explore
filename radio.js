// Each recording is cut into phrases at mix time. The same timing sheet
// drives the subtitles in either language and a text-only playback mode.
import takes from './voices/data.js'
import script from './voices/script.json' with {type:'json'}
import timing from './voices/timing.js'
import {isEN} from './locale.js'

const speakers={
  earth:['Earth Control · Lu Hang','地球指挥中心 · 陆航'],
  xu:['Xu Zhao','许照'],
  song:['Song Yi','宋仪'],
  zhou:['Zhou Qi','周祺'],
  child:['Xiaoxu','小栩']
}
const channel={
  call:['One-way call','单向呼叫'],
  rover:['Rover log','车载录音'],
  power:['Power log','能源站录音'],
  relay:['Relay log','中继站录音'],
  ice:['Ice Well log','冰井站录音'],
  clock:['Time Lab log','授时站录音'],
  outbound:['Train recorder','列车黑匣子'],
  inbound:['Rail B','行车记录 B'],
  seismic:['Geophone log','地震检波器录音'],
  pump:['Pump House log','循环泵站录音'],
  refuge:['Deep Control log','深层控制站录音'],
  receipt:['Return channel','回传信道'],
  control:['Recovered audio','恢复录音'],
  intro1:['Suit log','宇航服录音'],
  intro2:['Last transmission','最后通信'],
  intro3:['Time Lab log','授时站录音'],
  intro4:['One-way call','单向呼叫']
}
const captionOptions=['zh','en','off']
const virtualClock=()=>performance.now()/1000

function makeCaptions(){
  const node=id=>document.getElementById(id)
  const film=node('filmCaption'), modal=node('modal'), hud=node('hud')
  const radio=document.createElement('div')
  radio.id='radioCaption'
  radio.setAttribute('aria-live','polite')
  radio.setAttribute('aria-atomic','true')
  radio.innerHTML='<div id="radioSpeaker"></div><div id="radioWords"></div>'
  node('game').append(radio)
  const targets={
    intro:[film,node('filmSpeaker'),node('filmWords')],
    field:[radio,node('radioSpeaker'),node('radioWords')]
  }
  radio.hidden=true
  film.hidden=true
  let previous=''
  return (track,language,time)=>{
    const layer=track?.scene==='intro'?'intro':track?.scene?'dialog':'field'
    const visible=track&&!track.hold&&language!=='off'
    const id=track?.queue[0]?.id
    let phrase=0
    if(visible&&id){
      const marks=timing[id]
      // Begin the first caption under the brief opening fade. Longer
      // radio silences (including the last knock) must stay empty.
      if(time>=(layer==='intro'?-.15:0)&&time<marks[0]){
        phrase=1
        while(phrase+1<marks.length&&time>=marks[phrase+1])phrase++
      }
    }
    const key=[layer,id,phrase,language,!!visible].join('/')
    if(key===previous)return
    previous=key
    hud.classList.toggle('radioActive',!!phrase&&layer==='field')
    modal.classList.toggle('radioActive',!!visible&&layer==='dialog')
    film.hidden=layer!=='intro'||!phrase
    radio.hidden=layer==='intro'||!phrase
    if(!phrase)return
    const [container,by,words]=targets[layer==='intro'?'intro':'field']
    const col=language==='zh'?1:0
    const label=speakers[script[id][0]][col]
    const suffix=channel[id]?.[col]
    container.lang=col?'zh-CN':'en'
    container.dataset.layer=layer
    by.textContent=suffix?label+'  /  '+suffix:label
    words.textContent=script[id][phrase][col]
  }
}

export function createRadio(audio){
  let enabled=true,preference
  try{
    enabled=localStorage.getItem('lunar-echo.voice')!=='off'
    const value=localStorage.getItem('lunar-echo.captions')
    if(captionOptions.includes(value))preference=value
  }catch{}
  const language=()=>preference??(isEN()?'en':'zh')
  let tape=null
  const decoded=new Map()
  const display=makeCaptions()
  const position=track=>track?.clock?track.clock()-track.start:track?.offset??0
  const render=()=>display(tape,language(),position(tape))

  function buffer(id){
    if(!decoded.has(id)){
      const bytes=Uint8Array.from(atob(takes[id]),c=>c.charCodeAt(0))
      const pending=audio.ctx.decodeAudioData(bytes.buffer)
      decoded.set(id,pending)
      pending.catch(()=>decoded.delete(id))
    }
    return decoded.get(id)
  }
  function duck(on){
    if(!audio.scoreLevel)return
    audio.scoreLevel.gain.setTargetAtTime(on?.39:1,audio.ctx.currentTime,on?.065:.24)
  }
  function interrupt(track){
    track.revision++
    track.offset=position(track)
    track.clock=null
    if(!track.source)return
    const t=audio.ctx.currentTime
    track.volume.gain.setTargetAtTime(0,t,.006)
    track.source.stop(t+.035)
    track.source=null
    duck(false)
  }
  function stop(){
    if(tape)interrupt(tape)
    tape=null
    render()
  }
  function advance(track){
    const item=track.queue.shift()
    if(item.after)audio.play(item.after)
    if(!track.queue.length){stop();return}
    track.offset=-(track.queue[0].gap||0)
    track.clock=null
    run(track)
  }
  // A scene change or a skip invalidates even a pending decoder. A paused
  // transmission retains its exact offset, including any scheduled gap.
  async function run(track){
    if(tape!==track||track.hold)return
    const current=++track.revision
    const {id}=track.queue[0]
    render()
    const valid=()=>tape===track&&track.revision===current&&!track.hold
    const ctx=audio.ctx
    if(enabled&&ctx&&!audio.failed){
      try{
        const clip=await buffer(id)
        if(!valid())return
        const delay=Math.max(0,-track.offset)
        const source=track.source=ctx.createBufferSource()
        source.buffer=clip
        const volume=track.volume=ctx.createGain()
        volume.gain.value=0
        volume.gain.setTargetAtTime(.94,ctx.currentTime,.008)
        source.connect(volume)
        volume.connect(audio.master)
        source.onended=()=>{
          source.disconnect()
          volume.disconnect()
          if(!valid()||track.source!==source)return
          track.source=null
          duck(false)
          advance(track)
        }
        track.clock=()=>ctx.currentTime
        const now=ctx.currentTime
        track.start=now-track.offset
        source.start(now+delay,Math.max(0,track.offset))
        duck(true)
        return
      }catch{
        if(!valid())return
        track.source=null
      }
    }
    // Voice disabled or no decoder. No silent audio buffer is scheduled.
    track.clock=virtualClock
    track.start=virtualClock()-track.offset
  }
  function play(scene,...lines){
    stop()
    if(!lines.length||(!enabled&&language()==='off'))return
    const queue=lines.map(line=>typeof line==='string'?{id:line}:line).filter(line=>Object.hasOwn(timing,line.id))
    if(!queue.length)return
    tape={scene,queue,offset:-(queue[0].gap||0),revision:0,hold:false}
    run(tape)
  }
  function sync(menu,hidden){
    if(!tape)return
    const pause=menu==='pause'||menu==='restart'||
      (tape.scene===''&&['map','region','help','collection','crew','recorder','caseFile'].includes(menu))
    if(!pause&&tape.scene!==menu){stop();return}
    const hold=!!hidden||pause
    if(hold!==tape.hold){
      tape.hold=hold
      if(hold)interrupt(tape)
      else run(tape)
    }
    if(tape.clock===virtualClock&&position(tape)>=timing[tape.queue[0].id][0])advance(tape)
    else render()
  }
  function toggle(){
    enabled=!enabled
    try{localStorage.setItem('lunar-echo.voice',enabled?'on':'off')}catch{}
    if(!tape)return
    if(!enabled&&language()==='off'){stop();return}
    interrupt(tape)
    run(tape)
  }
  function setCaptions(value){
    if(!captionOptions.includes(value))return
    preference=value
    try{localStorage.setItem('lunar-echo.captions',value)}catch{}
    if(!enabled&&value==='off')stop()
    else render()
  }
  function cycleCaptions(){
    setCaptions(captionOptions[(captionOptions.indexOf(language())+1)%captionOptions.length])
  }
  return {play,stop,sync,toggle,setCaptions,cycleCaptions,
    get enabled(){return enabled},get captions(){return language()},get busy(){return !!tape}}
}
