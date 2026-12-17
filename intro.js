import {t as tr} from './locale.js'
// Five continuous camera moves over the playable world. No game clock or
// controls are advanced while this layer owns the view.
const shots=()=>[
  ['02:47:56',tr('静海基地','Tranquility Base')],
  ['02:48:16',tr('通信中心','Mission Control')],
  ['02:51:07',tr('西部冰井','Western Ice Well')],
  ['02:55:10',tr('东部授时站','Eastern Time Lab')],
  ['02:57:30',tr('着陆点','Landing zone')]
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
      const [stamp,place]=shots()[index]
      byId('filmPlace').textContent=place
      byId('filmStamp').textContent=stamp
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
