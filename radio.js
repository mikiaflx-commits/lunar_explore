// English speech is rendered in advance and embedded in the offline build.
// Use the same audio context as the music and suit sounds.
import takes from './voices/data.js'

export function createRadio(audio){
  let enabled=true
  try{enabled=localStorage.getItem('lunar-echo.voice')!=='off'}catch{}
  let tape=null
  const decoded=new Map()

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
    audio.scoreLevel.gain.setTargetAtTime(on ? .39 : 1,audio.ctx.currentTime,on ? .065 : .24)
  }
  function fade(track){
    if(!track?.source)return
    const t=audio.ctx.currentTime
    track.volume.gain.setTargetAtTime(0,t,.009)
    track.source.stop(t+.055)
    track.source=null
  }
  function stop(){
    if(!tape)return
    fade(tape)
    tape=null
    duck(false)
  }
  // A scene change or a skip invalidates even a pending decoder. A paused
  // transmission retains its exact offset, including any scheduled gap.
  async function run(track){
    if(tape!==track||track.hold)return
    const current=++track.revision
    const item=track.queue[0]
    if(!item){stop();return}
    try{
      const clip=await buffer(item.id)
      if(tape!==track||track.revision!==current||track.hold)return
      const ctx=audio.ctx
      const delay=Math.max(0,-track.offset)
      const source=track.source=ctx.createBufferSource()
      source.buffer=clip
      const volume=track.volume=ctx.createGain()
      volume.gain.value=0
      volume.gain.setTargetAtTime(.87,ctx.currentTime,.008)
      source.connect(volume)
      volume.connect(audio.master)
      source.onended=()=>{
        source.disconnect()
        volume.disconnect()
        if(tape!==track||track.source!==source)return
        track.source=null
        if(item.after)audio.play(item.after)
        track.queue.shift()
        track.offset=-(track.queue[0]?.gap||0)
        run(track)
      }
      duck(true)
      track.start=ctx.currentTime-track.offset
      source.start(ctx.currentTime+delay,Math.max(0,track.offset))
    }catch{
      // A browser with no audio decoder can still complete the mission.
      if(tape===track&&track.revision===current)stop()
    }
  }
  function play(scene,...lines){
    stop()
    if(!enabled||!audio.ctx||audio.failed||!lines.length)return
    const queue=lines.map(line=>typeof line==='string'?{id:line,gap:0}:line)
    tape={scene,queue,offset:-(queue[0].gap||0),revision:0,hold:false}
    run(tape)
  }
  function sync(menu,hidden){
    if(!tape)return
    // Looking at the map during an EVA must not cost a one-time line.
    const pause=menu==='pause'||menu==='restart'||
      (tape.scene===''&&(menu==='map'||menu==='region'||menu==='help'))
    if(!pause&&tape.scene!==menu){stop();return}
    const hold=hidden||pause
    if(hold===tape.hold)return
    tape.hold=hold
    if(hold){
      tape.revision++
      if(tape.source)tape.offset=audio.ctx.currentTime-tape.start
      fade(tape)
      duck(false)
    }else run(tape)
  }
  function toggle(){
    enabled=!enabled
    if(!enabled)stop()
    try{localStorage.setItem('lunar-echo.voice',enabled?'on':'off')}catch{}
  }
  return {play,stop,sync,toggle,get enabled(){return enabled},get busy(){return !!tape}}
}
