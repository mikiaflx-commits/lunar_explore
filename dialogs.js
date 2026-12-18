import {plants} from './plants.js'
import {captionSettings} from './captionSettings.js'
import {task,puzzleBody,puzzleInput} from './puzzles.js'
import {assistName,travelGoal,atGate} from './drive.js'
import {lockMessage} from './airlock.js'
import {serviceView,serviceAction} from './services.js'
import {stations,player,rover,range} from './world.js'
import {drawMap} from './navigation.js'
import {railName,railObjective,railStart,platform,trainX,railTarget} from './rail.js'
import {zoneAt,stops} from './zones.js'
import {crossingView,caseFile,recoveredAudio} from './crossing.js'
import {epilogue} from './epilogue.js'
import {syncFullscreen} from './fullscreen.js'
import {t,isEN} from './locale.js'

export const $=id=>document.getElementById(id)
export const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>'
export const key=value=>'<kbd>'+value+'</kbd>'
const btn=(action,text,cls='')=>'<button class="btn '+cls+'" data-act="'+action+'">'+text+'</button>'
const row=(...items)=>'<div class="row end">'+items.join('')+'</div>'
const note=(head,body,warn=false)=>'<div class="note '+(warn?'warn':'')+'"><strong>'+head+'</strong>'+body+'</div>'
const complete=g=>g.stage===stations.length
const storyButton=g=>complete(g)?btn('story',t('完整背景故事','Full story'),'primary'):''
const fmt=n=>String(n).padStart(2,'0')
function problem(g,st){
  const z=g.train?.zone||0
  if(g.power?.[z]===false)return plants[z].id
  if(g.stage===railStart&&g.train&&!z&&!g.train.fixed)return 'train'
  if(g.stage===7&&z&&g.restarted?.[z]===false)return 'eastRail'
  return st?.type
}

function controls(g){
  const pairs=[
    ['WASD',t('移动 / 驾驶','Walk / drive')],[t('鼠标','Mouse'),t('自由转向','Look around')],
    [t('左键 / E','LMB / E'),t('交互 / 上下车','Use / board / exit')],['R',t('召回月球车','Call rover')],
    ['Tab',t('释放 / 锁定鼠标','Toggle cursor lock')],['V',t('切换人称','Change view')],
    ['Shift',t('加速跑','Run')],[t('空格','Space'),t('跳跃 / 刹车','Jump / brake')],
    ['M',t('查看地图','Open map')],['H',t('求助 / 查看答案','Help / solution')],
    ['B',t('接入备用氧瓶','Use reserve O₂')],['C',t('显示 / 隐藏界面','Toggle HUD')],
    ['J',t('遗失物图鉴','Lost & found')],['Esc / P',t('暂停 / 返回','Pause / back')]
  ]
  return '<div class="guide">'+pairs.map(([k,v])=>key(k)+'<span>'+v+'</span>').join('')+'</div>'+
    '<p class="fine">'+t('返回场景时自动锁定鼠标。若未锁定，可点击场景重试。触屏用摇杆移动，滑动转向，轻点交互。每 15 秒和发现新线索时自动保存。','Mouse lock resumes when you return to the scene. Click the scene to retry. On touch screens, use the stick to move, swipe to turn and tap to interact. Autosaves every 15 seconds and on new discoveries.')+'</p>'+
    '<div class="trackLine"><span>'+t('当前配乐','Now playing')+'</span><strong>'+(g.track||t('月面回声','Lunar Echo'))+'</strong>'+btn('nextTrack',t('下一首','Next track'))+'</div>'+
    (complete(g)?row(storyButton(g)):'')+
    row(btn('intro',t('回看片头','Replay intro')),btn('practice',t('天线校准练习　T','Antenna practice · T')))+
    captionSettings(g.captions)+
    row(btn('music',g.music?t('关闭配乐','Music off'):t('开启配乐','Music on')),btn('voices',g.voices?t('关闭英文语音','Voices off'):t('开启英文语音','Voices on')),btn('sound',g.muted?t('开启声音','Unmute'):t('关闭声音','Mute all')))+
    row(btn('restart',t('重新开始','Restart'),'danger'),btn('home',t('返回主菜单','Main menu')))+
    row(btn('save',t('保存进度','Save')),btn('close',t('继续游戏','Resume'),'primary'))
}

function guidance(g,st,info){
  if(g.train?.aboard)return t('列车自动驾驶。可用 WASD 走动、V 切换视角。车厢西端有黑匣子，东端有名册。到站后走到中间的接驳门按 E 下车。','The train drives itself. Walk with WASD and switch views with V. The black box is at the west end and the roster at the east end. On arrival press E at the center door.')
  const lockHelp=t('左键或 E 开门，走进闸室中央，再按一次，关门调压。等另一道门打开后走出去。','Click or press E to open the door. Walk into the middle of the airlock, press again to seal it and equalize pressure, then walk through the other door.')
  if(g.cycling)return '<b>'+lockMessage(g.cycling,player)+'</b>　'+lockHelp
  if(g.indoor?.powered===false)return t('气闸是敞开的。原路走到室外，再按 H 引导到发电站。','Walk outside through the open airlock. Press H again for guidance to the generator.')
  if(g.indoor?.type==='ice'){
    if(!g.indoor.iceFault)return t('到走廊终端尝试恢复加压。','Attempt to restore pressure at the corridor console.')
    if(!g.indoor.maintenance)return t('制氧机故障。在走廊终端选择「真空检修」，从侧门进入。','Oxygen generator offline. Select Vacuum service at the corridor console and use the side hatch.')
    if(g.indoor!==st)return t('主气闸和检修通道均敞开。回到月球车可以补氧。','Both the main airlock and the gallery are open. Refill at the rover.')
    return t('按 M 查看应急氧瓶和主控终端。修好冷却管后，舱内仍为真空。','Find the emergency bottles and controls on the deck map. The cabin stays in vacuum after coolant repairs.')+(info?' '+info.hint:'')
  }
  if(g.indoor?.pressurized===false)return t('走廊仍是真空。到屏蔽门前的走廊终端恢复加压，等舱压稳定，再进入维修模式。','The corridor is in vacuum. Restore pressure at the console before the bulkhead. Wait for a stable reading and enter maintenance mode.')
  if(!st)return t('地月通信已恢复。收集八份日志，解锁来自家的私人电文。','Earth is back online. Read all eight journals to unlock a private message from home.')
  if(g.indoor===st&&!st.maintenance)return t('在地图上选择「走廊终端」，抵达后按 E 进入维修模式。玻璃窗密封固定，请从侧门进入。设备修好后屏蔽门自动升起。','Choose Corridor console on the deck map. Press E there to enter maintenance mode. The window is sealed. Use the side door until repairs raise the bulkhead.')
  if(g.indoor===st&&g.stage===1&&!g.aimReady)return t('在主控终端连接天线。调节方位角和仰角，把准星对准地球中心，再同步波形。','Connect to the dish at the main terminal. Center the reticle on Earth with azimuth and elevation, then match the carrier.')
  if(g.indoor===st)return t('按 M 选择主控终端，抵达后按 E。','Press M and select the main terminal. Press E on arrival. ')+info.hint
  if(g.indoor)return t('从'+g.indoor.name+'南侧气闸离开。','Leave '+g.indoor.name+' through the south airlock. ')+lockHelp
  const dest=travelGoal(g)
  if(dest.plant)return t('进入发电站南侧的露天通道，在手动启动台按 E。全程使用宇航服供氧。','Enter the outdoor aisle from the south. Press E at the manual starter. Your suit supplies oxygen here.')
  if(dest.car)return t('冰井站与授时站的作业区只允许车辆通过。按 R 召回月球车，靠近后左键上车。','Only a rover can enter the work yards at the Ice Well and Time Lab. Press R to call it, approach and click to board.')
  if(g.drive&&atGate(player.x,player.z))return t('请继续向前驶离门区，再刹车。门区内禁止下车。','Drive clear of the gate before braking. You cannot dismount in the gate zone.')
  if(dest.gate&&!dest.gate.repaired)return t('车辆通道常开。辅助驾驶停在门前，按住 W 穿过后，按空格刹车。','The vehicle gate is open. At the stop, hold W to cross, then brake with Space.')
  if(dest.gate)return t('驶向'+dest.name+'。辅助驾驶会停在门前。等两侧门扇退到底、指示灯变绿后，按住 W 约 2.5 秒穿过，用空格刹车。','Approach '+dest.name+'. Autodrive stops short of the gate. Wait for both panels to retract and the lights to turn green, then hold W for about 2.5 seconds and brake with Space. ')+
    (dest.leaving?t('出门后按 H 继续辅助驾驶。','Press H outside to continue with autodrive.'):t('驶入院内后左键下车。','Click to dismount in the yard.'))
  if(!g.drive&&range(player,dest)>130)return t('目的地较远。按 R 召车，靠近后按 E 上车。若步行氧量不足，引导会先带你去月球车。','Long trip. Call a rover with R and press E nearby to board. Guidance goes to the rover first if your suit lacks oxygen for the walk.')
  if(dest.rail)return t('将月球车停在车站南侧，步行靠近接驳口，按 E 使用检修台或调度列车。只有列车能穿越两区之间的防护墙。','Park south of the platform. Approach the transfer lock on foot and press E to repair or dispatch the train. Only the train can pass the ring walls.')
  if(st.type==='ice'&&!st.pressurized)return t('可经检修通道或敞开的主气闸入内。留意宇航服氧量。','Enter via the gallery or open airlock. Check your suit oxygen.')
  if(st.pressurized===false)return t('从敞开的气闸走到屏蔽门。用走廊终端恢复加压，供氧正常后再开启侧门。','Walk through the open airlock to the bulkhead. Restore pressure at the corridor console before opening the side hatch.')
  return t('跟随橙色标记前往'+st.name+'南侧。','Follow the orange marker to the south side of '+st.name+'. ')+(g.drive?t('在停车区刹车，左键下车。','Brake in the parking area and click to dismount. '):'')+lockHelp
}

export function dialogs(g,act){
  const panel=$('panel'),modal=$('modal')
  let activePuzzle=null
  let hint=0,feedback='',storyBack='end'
  function reset(){hint=0;feedback=''}
  function close(){
    modal.hidden=true;g.menu='';act.release()
    $('world').focus({preventScroll:true})
    act.resume?.()
  }
  function open(name,requested){
    if(name==='puzzle'&&g.menu!==name)activePuzzle=requested||problem(g,stations[g.stage])
    if((name==='story'||name==='end')&&!complete(g))return
    if(name==='story'&&g.menu!=='story')storyBack=g.menu||'end'
    if(document.pointerLockElement)document.exitPointerLock()
    const same=g.menu===name,scroll=same?panel.scrollTop:0
    if(!same)reset()
    g.menu=name;modal.hidden=false;act.release()
    panel.className=name==='story'?'storyPanel':['map','region'].includes(name)?'wide':name==='puzzle'?'puzzlePanel':name==='pause'?'pausePanel':name==='failed'?'failedPanel':''
    panel.lang=isEN()?'en':'zh-CN'
    const st=stations[g.stage]
    const title=(tag,text,body,exit='close')=>{
      panel.innerHTML='<div class="eyebrow">'+tag+'</div><h2 id="dialogTitle">'+text+'</h2>'+
        (name==='failed'?'':'<button class="iconBtn" aria-label="'+t('关闭','Close')+'" data-act="'+exit+'">'+icon('close')+'</button>')+body
      panel.scrollTop=scroll
    }
    const routeBtn=()=>btn('guide',assistName(g),'primary')
    if(name==='story'){
      title(t('远舟七号　 /　 完整背景故事','FAR HORIZON SEVEN   /   FULL STORY'),t('第七声','The Seventh Knock'),
        epilogue()+row(btn('storyBack',t('返回','Back'),'primary')),'storyBack')
      if(!same)act.storyAudio?.()
      return
    }
    if(name==='caseFile'){caseFile(g,{title,btn,row});return}
    if(crossingView(g,name,{title,btn,row,note}))return
    if(!g.cycling&&serviceView(g,name,{title,btn,row,note,icon})){
      // Reading a log again replays its recording. Updating the evidence
      // in the same panel must not start the recording a second time.
      if(!same&&name==='journal'){
        const type=g.indoor.type
        act.voice?.(name,'log'+type[0].toUpperCase()+type.slice(1))
      }
      if(!same&&name==='message')act.voice?.(name,'letter')
      return
    }
    if(name==='map'||name==='region'){
      const q=g.train,aboard=q.aboard,zone=aboard?railTarget(g):zoneAt(player.x,player.z)
      const dist=a=>Math.round(range(player,a))+' m'
      const full=name==='region'||aboard
      const target=st&&zoneAt(st.x,st.z)!==zone
      const localPower=g.power?.[zone]!==false
      const grid=plants.filter(p=>full||p.zone===zone).map(p=>{
        const live=!!g.power?.[p.zone]
        const status=!live?t('断电','Offline'):g.restarted?.[p.zone]?t('正常','Online'):t('应急','Emergency')
        return '<div class="place '+(!live&&p.zone===zone?'current':'')+'"><span>'+icon(live?'check':'pin')+p.name+'</span><span>'+status+'</span></div>'
      }).join('')
      const entries=stations.map((s,i)=>{
        if(!full&&zoneAt(s.x,s.z)!==zone)return ''
        return '<div class="place '+(localPower&&g.stage===i?'current':'')+'"><span>'+icon(i<g.stage?'check':'pin')+s.name+'</span><span>'+(s===g.indoor?t('舱内','Inside'):full?(zoneAt(s.x,s.z)?t('东区','East'):t('西区','West')):dist(s))+'</span></div>'
      }).join('')
      const dock=platform(zone)
      const line=aboard?'<div class="railLine"><b>'+railName(q.zone)+'</b><i>'+Math.round(Math.abs(stops[zone]-trainX(q)))+' m</i><b>'+railName(zone)+'</b></div>':
        '<div class="place '+(localPower&&target?'current':'')+'"><span>'+icon('pin')+dock.name+'</span><span>'+(!localPower?t('离线','Offline'):g.restarted?.[zone]?dist(dock):t('待重启','Reboot'))+'</span></div>'
      const local='<div class="place"><span style="color:var(--ice)">'+icon('car')+t('月球车','Rover')+'</span><span>'+(g.drive?t('驾驶中','Driving'):dist(rover))+'</span></div>'
      const railBtn=!aboard&&!g.indoor&&!g.cycling&&!target?btn('walk-rail',t('引导至车站','Guide to rail')):''
      const guideBtn=g.cycling||aboard||!st?btn('close',t('返回','Back'),'primary'):routeBtn()
      title(t('导航　 /　 静海铁路','NAVIGATION   /   LUNAR RAIL'),full?t('双区铁路地图','Interbasin map'):zone?t('回声谷 · 区域地图','Echo Basin · Area map'):t('静海基地 · 区域地图','Tranquility · Area map'),
        '<div class="mapGrid"><div><canvas width="900" height="900" id="chart"></canvas></div><div class="mapInfo regionList">'+
        (aboard?line+grid:grid+entries+line+local)+(aboard?note(t('车载档案','Onboard archive'),guidance(g,st)):'')+
        storyButton(g)+btn('caseFile',t('录音存档','Recordings'))+(!aboard?btn(full?'map':'region',full?t('本区地图','Local map'):t('双区铁路地图','Interbasin map')):'')+railBtn+guideBtn+'</div></div>')
      drawMap($('chart'),player,rover,stations,g.stage,q,full,g)
    }else if(name==='pause'){
      title(t('月面回声　 /　 暂停','LUNAR ECHO   /   PAUSED'),t('已暂停','Paused'),
        '<button type="button" data-fullscreen="pause" aria-keyshortcuts="F"></button>'+controls(g))
      syncFullscreen()
    }else if(name==='failed'){
      const speed=(Math.abs(g.exitSpeed)*3.6).toFixed(1)+' km/h'
      const cause=g.failure==='crash'?t('月球车碰撞　·　','Rover collision · ')+speed:g.failure==='fall'?t('跳车撞击 · ','Impact on dismount · ')+speed:t('缺氧 · 主氧罐耗尽','Hypoxia · Oxygen depleted')
      title(t('生命体征丢失','VITAL SIGNAL LOST'),t('任务失败','Mission failed'),
        '<div class="flatline"><b>HP　0%</b><svg viewBox="0 0 300 48" aria-hidden="true"><path d="M0 26H16L22 22L28 26H41L46 34L50 4L57 44L63 25H82L96 21L109 26H300"/></svg></div>'+
        '<strong>'+cause+'</strong><p>'+t('复活后回到本区安全点，生命值和氧气补满。保留调查进度、维修状态及剩余物资。','Revive in this basin with full health and oxygen. Evidence, repairs and remaining supplies carry over.')+'</p>'+
        row(btn('home',t('返回主菜单','Main menu')),btn('respawn',t('复活','Revive'),'primary')))
    }else if(name==='restart'){
      title(t('重启任务　 /　 00','RESET   /   00'),t('重新开始任务？','Restart this mission?'),
        '<p>'+t('这会重置当前存档的任务进度，你将回到着陆点。','This resets progress in the current save slot and returns you to the landing site.')+'</p>'+
        row(btn('pause',t('取消','Cancel')),btn('reset',t('确认重置','Reset mission'),'danger')),'pause')
    }else if(name==='help'){
      const type=problem(g,st)
      const info=st&&!g.train?.aboard&&task(type,g.puzzles?.[type])
      const aim=g.stage===1&&!g.aimReady?t('先把天线调至方位角 348.9°、仰角 13.5°，确认锁定。','First lock the dish at azimuth 348.9° and elevation 13.5°. '):''
      title(t('舱外协助　 /　 ','EVA ASSIST   /   ')+fmt(Math.min(g.stage+1,stations.length)),railObjective(g)||(st?st.mission:t('任务完成','Mission complete')),
        note(t('下一步','Next step'),guidance(g,st,info))+
        (g.indoor?.type==='ice'?note(t('制氧机损坏 · 剩余 '+g.cans+' 瓶','O₂ offline · '+g.cans+' bottles left'),t('舱内始终没有氧气。每瓶可补充 50% 的宇航服氧量。','The cabin stays in vacuum. Each bottle restores 50% of suit capacity.'),true):'')+
        '<p class="fine">'+t('菜单暂停耗氧。缺氧持续扣血，跳车车速越快伤害越大。方向键、WASD 或左键取消引导。','Menus pause oxygen use. An empty tank drains health. Faster exits cause more injury. Arrows, WASD or a click cancel guidance.')+'</p>'+
        (hint&&info?note(t('终端答案','Solution'),aim+info.answer,true):'')+
        (!g.train?.aboard?row(btn('rescue',t('本区应急救援','Local rescue')),!g.indoor&&!g.drive&&!g.cycling?btn('call',t('召回月球车　R','Call rover · R')):''):'')+
        row(btn('map',t('地图','Map')),info?btn('answer',hint?t('隐藏答案','Hide solution'):t('查看答案','Solution'),'danger'):'',st&&!g.cycling&&!g.train?.aboard?routeBtn():btn('close',t('继续游戏','Resume'),'primary')))
    }else if(name==='puzzle'&&activePuzzle){
      const type=activePuzzle
      const state=g.puzzles?.[type]||{}
      const info=task(type,state)
      panel.dataset.task=type
      title(info.tag,info.title,puzzleBody(type,state,feedback,hint)+
        row(btn('hint',icon('hint')+t('提示','Hint')),btn('answer',t('求助 · 答案','Solution · H'),'danger'),btn('submit',info.confirm,'primary')))
    }else if(name==='end'){
      const seconds=Math.floor(g.elapsed)
      title(t('地月链路　 /　 已连接','EARTH LINK   /   CONNECTED'),t('地球收到了你的信号','Earth received your signal'),
        '<div class="eyebrow">'+fmt(stations.length)+' / '+fmt(stations.length)+'　 ·　 '+t('任务用时 ','MISSION TIME ')+fmt(Math.floor(seconds/60))+':'+fmt(seconds%60)+'</div>'+
        row(storyButton(g))+
        row(btn('restart',t('重新开始','Restart'),'danger'),g.read.length===stations.length?btn('message',t('私人电文','Private mail')):'',btn('close',t('自由探索','Explore'))))
    }
  }
  function handle(a){
    if(a==='close'){close();return true}
    if(a==='answer'||a==='hint'){
      const v=a==='answer'?2:1
      hint=hint===v?0:v
      open(g.menu)
      if(hint)panel.querySelector('.note + .row')?.previousElementSibling?.scrollIntoView({block:'nearest'})
      return true
    }
    if(a==='story'){if(!complete(g))return false;open('story');return true}
    if(a==='storyBack'&&g.menu==='story'){act.stopVoice?.();open(storyBack);return true}
    if(a==='caseFile'){open(a);return true}
    if(g.menu==='caseFile'&&a.startsWith('play-')&&recoveredAudio(g).includes(a.slice(5))){act.voice?.('caseFile',a.slice(5));return true}
    if(a==='region'||a==='message'){open(a);return true}
    if(a==='restart'){open('restart');return true}
    if(a==='reset'){reset();close();act.reset();return true}
    if(serviceAction(g,a,act)){
      act.stopVoice?.()
      open('journal')
      panel.querySelector('.journalTrace')?.scrollIntoView({block:'nearest'})
      return true
    }
    if(g.menu!=='puzzle')return false
    if(!activePuzzle)return false
    g.puzzles??={}
    const type=activePuzzle
    const state=g.puzzles[type]??={}
    const result=puzzleInput(type,state,a)
    if(result.success){
      if(act.solved(type))return true
      if(type==='train'||type==='eastRail'){open('dispatch');return true}
      if(g.stage===stations.length)open('end')
      else close()
      return true
    }
    feedback=result.feedback
    if(a==='submit')act.sound('error')
    else act.save?.()
    open('puzzle')
    return true
  }
  return {open,close,handle,reset}
}
