import {t as tr} from './locale.js'
// Five continuous camera moves over the playable world. No game clock or
// controls are advanced while this layer owns the view.
const shots=()=>[
  ['02:47:56',tr('静海基地','Tranquility Base'),tr('地球指挥中心','Earth Control'),
   tr('「远舟七号，听得到吗？林遥在舱外，其余队员请报到。」','“Far Horizon Seven, do you copy? Lin’s outside. Crew, sound off.”')],
  ['02:48:16',tr('通信中心','Mission Control'),tr('林遥　/　头盔录音','Lin Yao  /  Helmet log'),
   tr('月震。地球断线了。六个人的心跳同时消失了。','A moonquake. Earth went silent. Six heartbeats vanished at once.')],
  ['02:51:07',tr('西部冰井','Western Ice Well'),tr('冰井站　/　故障报告','Ice Well  /  Fault report'),
   tr('制氧机离线，气闸锁死。没有一辆车离开过。','Oxygen offline. Airlock jammed. No rovers left the yard.')],
  ['02:55:10',tr('东部授时站','Eastern Time Lab'),tr('林遥　/　头盔录音','Lin Yao  /  Helmet log'),
   tr('三台钟，三个时间。又是那六声敲击。','Three clocks. Three different times. And those six knocks again.')],
  ['02:57:30',tr('着陆点','Landing zone'),tr('远舟七号　/　林遥','Far Horizon Seven  /  Lin Yao'),
   tr('我是林遥。基地空了，谁还在用电？','Lin Yao here. The base is empty. Who’s still drawing power?')]
]
const byId=id=>document.getElementById(id)
const sat=n=>Math.min(1,Math.max(0,n))
export function openingFilm(scene,audio,onEnd,radio){
  const film=byId('film'),sound=byId('filmSound'),caption=byId('filmCaption')
  let elapsed=0,index=-1,playing=false,muted=false
  const events=[[6.1,'quake'],[8,'error'],[16,'knocks'],[21,'enter']]
  function reflect(){
    const enabled=audio.ctx?.state==='running'&&!audio.muted
    sound.innerHTML='<svg><use href="#'+(enabled?'audioOn':'audioOff')+'"/></svg>'+(enabled?tr('关闭声音','Mute'):tr('开启声音','Sound on'))
  }
  function start(){
    elapsed=0;index=-1;playing=true
    muted=audio.muted
    film.hidden=false
    reflect()
  }
  function finish(){
    if(!playing)return
    playing=false;film.hidden=true
    radio.stop()
    audio.setMuted(muted)
    onEnd()
  }
  function toggle(){
    const silent=audio.ctx?.state!=='running'||audio.muted
    audio.unlock();audio.setMuted(!silent)
    if(silent)audio.play('click')
    reflect()
  }
  function update(dt){
    const prev=elapsed
    elapsed+=dt
    if(elapsed>=25-1e-6){finish();return}
    for(const [at,key] of events)if(prev<at&&elapsed>=at)audio.play(key)
    const n=Math.floor(elapsed/5),t=elapsed%5
    if(n!==index){
      index=n
      radio.play('intro',{id:'intro'+n,gap:.12})
      const [stamp,place,who,words]=shots()[index]
      byId('filmPlace').textContent=place
      byId('filmStamp').textContent=stamp
      byId('filmSpeaker').textContent=who
      byId('filmWords').textContent=words
      byId('filmTitle').hidden=n!==0
      film.dataset.scene=n
    }
    const loss=elapsed>=6.22
    if(loss!==film.classList.contains('loss')||elapsed<=dt){
      film.classList.toggle('loss',loss)
      byId('filmLink').textContent=loss?tr('地球失联','Link lost'):tr('地月通信','Earth link')
    }
    const alpha=Math.min(sat(t*2.6),sat((5-t)*2.9))
    if(!n){
      byId('filmTitle').style.opacity=alpha
      byId('filmTitle').style.translate='0 '+(12*(1-sat(t*.8))**3)+'px'
    }
    byId('filmVeil').style.opacity=1-Math.min(sat(t*(n?4.2:1.2)),sat((5-t)*4.5))
    caption.style.opacity=alpha
    byId('filmProgress').style.transform='scaleX('+elapsed/25+')'
    scene.filmFrame(n,t/5,elapsed)
    audio.update(dt,{paused:false,oxygen:100})
    const running=audio.ctx?.state==='running'&&!audio.muted
    if(!!running!==sound.textContent.includes(tr('关闭','Mute')))reflect()
  }
  sound.onclick=toggle
  byId('filmSkip').onclick=()=>{audio.unlock();finish()}
  return {start,finish,update,toggle}
}
