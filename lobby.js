import {railObjective} from './rail.js'
import {t,isEN,setLanguage,gameVersion} from './locale.js'
import {captionSettings} from './captionSettings.js'
import {syncFullscreen} from './fullscreen.js'
import {stations} from './sites.js'
import {treasures} from './treasures.js'

const fmt=n=>String(n).padStart(2,'0')
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>'
const arrow='<svg viewBox="0 0 24 24"><path d="M3 12h17m-7-7 7 7-7 7"/></svg>'
const padlock='<svg viewBox="0 0 24 24"><path d="M7.5 10V7a4.5 4.5 0 0 1 9 0v3M5 10h14v11H5zM12 14v3"/></svg>'
const clock=secs=>fmt(Math.floor(secs/3600))+':'+fmt(Math.floor(secs/60)%60)+':'+fmt(Math.floor(secs)%60)
const itemButton=(item,i,found,index=-1)=>'<button data-item="'+i+'" class="exhibit '+(found?'acquired':'missing')+(i===index?' viewed':'')+'" aria-label="'+(found?item.name:t('未发现','Not found')+' '+fmt(i+1))+'">'+item.icon+'<small>'+fmt(i+1)+'</small>'+(found?'':padlock)+'</button>'

export function createLobby(g,bank,audio,launch,radio,resume){
  const root=document.getElementById('lobby'),gallery=document.getElementById('gallery')
  let confirming=false,viewing=0,fromMenu=true
  const chosen=()=>bank.records[bank.selected]
  const foundList=()=>fromMenu?chosen()?.found||[]:g.found
  function draw(){
    const cur=chosen(),found=cur?.found||[]
    const slots=bank.records.map((record,i)=>{
      const selected=bank.selected===i
      const name=record?.health===0?t('等待复活','Revive'):record?(railObjective(record)||stations[record.stage]?.mission||t('调查完成','Case closed')):t('空存档','Empty slot')
      const meta=record?(record.legacy?t('旧版存档','Imported'):clock(record.elapsed)):''
      const tag=record?(record.stage===stations.length?'✓':fmt(record.stage)+'/'+fmt(stations.length)):'＋'
      return '<button class="slotSelect" data-slot="'+i+'" aria-pressed="'+selected+'">'+
        '<b>'+fmt(i+1)+'</b><strong>'+name+'</strong><small>'+meta+'</small><em>'+tag+'</em></button>'
    }).join('')
    const entry=confirming?'<div class="replace">'+t('覆盖存档 ','Replace slot ')+fmt(bank.selected+1)+t(' 的全部进度和宝物？',' and all its finds?')+
      '<div><button data-lobby="cancel">'+t('取消','Cancel')+'</button><button data-lobby="replace">'+t('确认重新开始','Start over')+'</button></div></div>':
      '<div class="launchRow"><button id="launch" data-lobby="launch"><span>'+(cur?t('继续调查','Continue'):t('开始调查','New investigation'))+'</span>'+arrow+'</button>'+
      (cur?'<button data-lobby="confirm">'+t('重新开始','Start over')+'</button>':'')+'</div>'
    root.innerHTML='<header><div class="expedition">'+icon('orbit')+'<span>'+t('静海基地','TRANQUILITY BASE')+'<small>MARE TRANQUILLITATIS &nbsp;/&nbsp; 07</small></span></div>'+
      '<div class="lobbyPreferences">'+captionSettings(radio.captions)+'<div class="switchLang"><button data-lang="zh" aria-pressed="'+!isEN()+'">中文</button><i></i><button data-lang="en" aria-pressed="'+isEN()+'">English</button></div>'+
      '<button type="button" data-fullscreen aria-keyshortcuts="F"></button></div></header>'+
      '<div class="launchMain"><div class="launchTitle"><h1>'+t('月面回声','LUNAR ECHO')+'</h1><div class="caseLabel"><i></i>'+t('LUNAR ECHO　/　回声谷','ECHO BASIN')+'</div></div>'+
      '<p class="tagline">'+t('02:48　／　信道静默。','02:48　/　Channel silent.')+'</p>'+
      '<div class="bankLabel">'+t('选择存档','SELECT SAVE')+'<span>'+(bank.persistent?t('本机自动保存','Autosave on this device'):t('存储不可用 · 仅本次有效','Storage blocked · session only'))+'</span></div>'+
      '<div class="slots">'+slots+'</div>'+entry+'</div>'+
      '<div class="launchCollection"><button class="launchLink" data-lobby="gallery">'+icon('archive')+t('遗失物图鉴','Lost & found')+' <span>'+fmt(found.length)+' / '+fmt(treasures.length)+'</span>'+arrow+'</button>'+
      '<div class="itemStrip">'+treasures.map((item,i)=>itemButton(item,i,found.includes(item.id))).join('')+'</div></div>'+
      '<footer><span class="branch">EVA–07 <i></i> '+t('林遥','LIN YAO')+' · v'+gameVersion+'</span><button id="lobbyMusic" data-lobby="music">'+icon(g.muted||!g.music||audio.ctx?.state!=='running'?'audioOff':'audioOn')+'<span>'+audio.trackName()+'</span></button></footer>'
    syncFullscreen()
  }
  function show(){
    g.menu='home';g.slot=null
    document.getElementById('hud').hidden=true
    confirming=false;fromMenu=true;root.hidden=false
    draw()
  }
  function inspect(index){
    const found=foundList()
    viewing=index
    const item=treasures[viewing],unlocked=found.includes(item.id)
    gallery.innerHTML='<div class="collectionBoard"><header><div><div class="bankLabel">EVA–07 &nbsp; / &nbsp; '+t('存档','SLOT')+' '+fmt(bank.selected+1)+'</div>'+
      '<h2>'+t('遗失物图鉴','Lost & found')+' <small>'+fmt(found.length)+' / '+fmt(treasures.length)+'</small></h2></div>'+
      '<button class="iconBtn" data-lobby="back" aria-label="'+t('返回','Back')+'">'+icon('close')+'</button></header>'+
      '<div class="collectionLayout"><div class="itemGrid">'+treasures.map((o,i)=>itemButton(o,i,found.includes(o.id),index)).join('')+'</div>'+
      '<article class="itemDetails '+(unlocked?'':'unseen')+'"><div class="modelStamp">'+item.icon+'</div><small>'+fmt(index+1)+' &nbsp; / &nbsp; '+
      (unlocked?t('已发现','RECOVERED'):t('未发现 · 搜索线索','MISSING · TRACE'))+'</small>'+
      '<h3>'+(unlocked?item.name:t('未识别的遗失物','Unidentified object'))+'</h3><p>'+(unlocked?item.story:item.hint)+'</p></article></div>'+
      '<div class="galleryFoot"><span>'+t('在月面寻找金色信号，靠近后下车拾取。','Follow the gold signal. Leave the rover to collect the object.')+'</span>'+
      '<button class="btn" data-lobby="back">'+t('返回','Back')+'　Esc</button></div></div>'
  }
  function openCollection(index){
    fromMenu=g.menu==='home'
    if(!fromMenu){
      if(document.pointerLockElement)document.exitPointerLock()
      g.menu='collection'
    }
    gallery.hidden=false
    const first=treasures.findIndex(o=>foundList().includes(o.id))
    inspect(index??Math.max(0,first))
  }
  function close(){
    gallery.hidden=true
    if(fromMenu){draw();return}
    g.menu='';document.getElementById('world').focus({preventScroll:true})
    resume()
  }
  function handle(e){
    const button=e.target.closest('button')
    if(!button){if(e.target===gallery)close();return}
    if(button.hasAttribute('data-fullscreen'))return
    const {slot,lang,item,lobby}=button.dataset
    if(lobby==='music'){
      if(audio.ctx?.state==='running'&&g.music&&!g.muted)g.music=false
      else{g.muted=false;g.music=true;audio.setMuted(false);audio.unlock()}
      audio.setMusic(g.music)
      draw();return
    }
    audio.unlock();audio.play('click')
    if(button.dataset.caption){radio.setCaptions(button.dataset.caption);draw();return}
    if(item!=null){
      if(gallery.hidden)openCollection(Number(item));else inspect(Number(item))
      return
    }
    if(lobby==='back'){close();return}
    if(lobby==='gallery'){openCollection();return}
    if(lobby==='launch'||lobby==='replace'){
      root.hidden=true;launch(bank.selected,lobby==='replace'||!chosen());return
    }
    if(lang)setLanguage(lang)
    if(slot!=null)bank.select(Number(slot))
    confirming=lobby==='confirm'
    draw()
  }
  function keydown(e,code){
    if(code==='Escape'){
      if(!gallery.hidden)close()
      else{confirming=false;draw()}
    }else if(!gallery.hidden){
      if(e.code==='KeyJ')close()
      else if(['ArrowLeft','ArrowRight'].includes(e.key))inspect((viewing+(e.key==='ArrowLeft'?-1:1)+treasures.length)%treasures.length)
    }else if(e.key==='Enter'&&!confirming&&e.target.tagName!=='BUTTON')root.querySelector('#launch')?.click()
  }
  function update(){
    const music=document.getElementById('lobbyMusic')
    const playing=audio.ctx?.state==='running'&&g.music&&!g.muted
    const label=playing?audio.trackName():t('播放配乐','Play score')
    if(music?.textContent!==label)music.innerHTML=icon(playing?'audioOn':'audioOff')+'<span>'+label+'</span>'
  }
  root.onclick=handle;gallery.onclick=handle
  return {show,openCollection,keydown,update}
}
