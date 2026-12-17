import {captionSettings} from './captionSettings.js'
import {task,puzzleBody,puzzleInput} from './puzzles.js'
import {assistName,travelGoal,atGate} from './drive.js'
import {lockMessage} from './airlock.js'
import {serviceView,serviceAction} from './services.js'
import {stations,player,rover,range} from './world.js'
import {drawMap} from './navigation.js'
import {t,isEN} from './locale.js'

export const $=id=>document.getElementById(id)
export const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>'
export const key=value=>'<kbd>'+value+'</kbd>'
const btn=(action,text,cls='')=>'<button class="btn '+cls+'" data-act="'+action+'">'+text+'</button>'
const row=(...items)=>'<div class="row end">'+items.join('')+'</div>'
const note=(head,body,warn=false)=>'<div class="note '+(warn?'warn':'')+'"><strong>'+head+'</strong>'+body+'</div>'
const fmt=n=>String(n).padStart(2,'0')
const intro=()=>t('02:48，月震。你是正在舱外作业的林遥。回头望向基地时，六名同伴的定位点一起消失了。地球也停止了应答。','At 02:48 a moonquake hits during your spacewalk. You are Lin Yao. As you turn toward the base, all six crewmates vanish from your display. Earth goes silent.')

function controls(g){
  const pairs=[
    ['WASD',t('移动 / 驾驶','Walk / drive')],[t('鼠标','Mouse'),t('自由转向','Look around')],
    [t('左键 / E','LMB / E'),t('交互 / 上下车','Use / board / exit')],['R',t('召回月球车','Call rover')],
    ['Tab',t('释放鼠标','Release cursor')],['V',t('切换人称','Change view')],
    ['Shift',t('加速跑','Run')],[t('空格','Space'),t('跳跃 / 刹车','Jump / brake')],
    ['M',t('查看地图','Open map')],['H',t('求助 / 查看答案','Help / solution')],
    ['B',t('接入备用氧瓶','Use reserve O₂')],['C',t('显示 / 隐藏界面','Toggle HUD')],
    ['J',t('遗失物图鉴','Lost & found')],['Esc',t('暂停 / 返回','Pause / back')]
  ]
  return '<div class="guide">'+pairs.map(([k,v])=>key(k)+'<span>'+v+'</span>').join('')+'</div>'+
    '<p class="fine">'+t('点击场景锁定鼠标。触屏用摇杆移动，滑动转向，轻点交互。每 15 秒和发现新线索时自动保存。','Click the scene to lock the mouse. On touch screens, use the stick to move, swipe to turn and tap to interact. Autosaves every 15 seconds and on new discoveries.')+'</p>'+
    '<div class="trackLine"><span>'+t('当前配乐','Now playing')+'</span><strong>'+(g.track||t('月面回声','Lunar Echo'))+'</strong>'+btn('nextTrack',t('下一首','Next track'))+'</div>'+
    row(btn('intro',t('回看片头','Replay intro')),btn('practice',t('天线校准练习　T','Antenna practice · T')))+
    captionSettings(g.captions)+
    row(btn('music',g.music?t('关闭配乐','Music off'):t('开启配乐','Music on')),btn('voices',g.voices?t('关闭英文语音','Voices off'):t('开启英文语音','Voices on')),btn('sound',g.muted?t('开启声音','Unmute'):t('关闭声音','Mute all')))+
    row(btn('restart',t('重新开始','Restart'),'danger'),btn('home',t('返回主菜单','Main menu')))+
    row(btn('save',t('保存进度','Save')),btn('close',t('继续游戏','Resume'),'primary'))
}

function guidance(g,st,info){
  const lockHelp=t('左键或 E 开门，走进闸室中央，再按一次，关门调压。等另一道门打开后走出去。','Click or press E to open the door. Walk into the middle of the airlock, press again to seal it and equalize pressure, then walk through the other door.')
  if(g.cycling)return '<b>'+lockMessage(g.cycling,player)+'</b>　'+lockHelp
  if(g.indoor?.type==='ice'&&g.indoor!==st)return t('主气闸损坏。按 M 选择检修通道，抵达后按 E 绕过塌方，或沿青色箭头返回车内补氧。','The main airlock is jammed. Select Service passage on the map, then press E or follow the cyan arrows into the yard. Refill at the rover.')
  if(!st)return t('地月通信已恢复。收集五份日志，解锁来自家的私人电文。','Earth is back online. Read all five journals to unlock a private message from home.')
  if(g.indoor===st&&!st.maintenance)return t('在地图上选择「走廊终端」，抵达后按 E 进入维修模式。玻璃窗密封固定，请从侧门进入。设备修好后屏蔽门自动升起。','Choose Corridor console on the deck map. Press E there to enter maintenance mode. The window is sealed. Use the side door until repairs raise the bulkhead.')
  if(g.indoor===st&&g.stage===1&&!g.aimReady)return t('在主控终端连接天线。调节方位角和仰角，把准星对准地球中心，再同步波形。','Connect to the dish at the main terminal. Center the reticle on Earth with azimuth and elevation, then match the carrier.')
  if(g.indoor===st)return t('按 M 选择主控终端，抵达后按 E。','Press M and select the main terminal. Press E on arrival. ')+info.hint
  if(g.indoor)return t('从'+g.indoor.name+'南侧气闸离开。','Leave '+g.indoor.name+' through the south airlock. ')+lockHelp
  const dest=travelGoal(g)
  if(dest.car)return t('冰井站与授时站的防尘墙只允许车辆通过。按 R 召回月球车，靠近后左键上车。','Only a rover can cross the dust barriers at the Ice Well and Time Lab. Press R to call it, approach and click to board.')
  if(g.drive&&atGate(player.x,player.z))return t('请继续向前驶离门区，再刹车。门区内禁止下车。','Drive clear of the gate before braking. You cannot dismount in the gate zone.')
  if(dest.gate)return t('驶向'+dest.name+'。辅助驾驶会停在门前。等门升起后按住 W 约 2.5 秒穿过，用空格刹车。','Approach '+dest.name+'. Autodrive stops short of the gate. Once it lifts, hold W for about 2.5 seconds to pass through and brake with Space. ')+
    (dest.leaving?t('出门后按 H 继续辅助驾驶。','Press H outside to continue with autodrive.'):t('驶入院内后左键下车。','Click to dismount in the yard.'))
  if(st.type==='ice')return t('月震损毁制氧电解槽和气闸驱动器，双门锁死。下车后面朝建筑，在右侧检修通道按 E，或沿橙色箭头绕过塌方。全程靠宇航服供氧。','The quake broke the electrolyzer and airlock actuators. Both doors are jammed. Dismount, face the building and use the service passage on the right. Press E or follow the amber arrows around the cave-in. You are on suit oxygen.')
  return t('跟随橙色标记前往'+st.name+'南侧。','Follow the orange marker to the south side of '+st.name+'. ')+(g.drive?t('在停车区刹车，左键下车。','Brake in the parking area and click to dismount. '):'')+lockHelp
}

export function dialogs(g,act){
  const panel=$('panel'),modal=$('modal')
  let hint=0,feedback=''
  function reset(){hint=0;feedback=''}
  function close(){
    modal.hidden=true;g.menu='';act.release()
    $('world').focus({preventScroll:true})
  }
  function open(name){
    if(document.pointerLockElement)document.exitPointerLock()
    const same=g.menu===name,scroll=same?panel.scrollTop:0
    if(!same)reset()
    g.menu=name;modal.hidden=false;act.release()
    panel.className=['map','region'].includes(name)?'wide':name==='puzzle'?'puzzlePanel':name==='pause'?'pausePanel':name==='failed'?'failedPanel':''
    panel.lang=isEN()?'en':'zh-CN'
    const st=stations[g.stage]
    const title=(tag,text,body,exit='close')=>{
      panel.innerHTML='<div class="eyebrow">'+tag+'</div><h2 id="dialogTitle">'+text+'</h2>'+
        (name==='failed'?'':'<button class="iconBtn" aria-label="'+t('关闭','Close')+'" data-act="'+exit+'">'+icon('close')+'</button>')+body
      panel.scrollTop=scroll
    }
    const routeBtn=()=>btn('guide',assistName(g),'primary')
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
      const dist=a=>Math.round(range(player,a))+' m'
      const entries=stations.map((s,i)=>'<div class="place '+(g.stage===i?'current':'')+'"><span>'+icon(i<g.stage?'check':'pin')+s.name+'</span><span>'+(s===g.indoor?t('舱内','Inside'):dist(s))+'</span></div>').join('')
      title(t('导航　 /　 静海','NAVIGATION   /   MARE TRANQUILLITATIS'),t('静海基地 · 区域地图','Tranquility Base · Region'),
        '<div class="mapGrid"><canvas width="900" height="900" id="chart"></canvas><div class="mapInfo">'+entries+
        '<div class="place"><span style="color:var(--ice)">'+icon('car')+t('月球车','Rover')+'</span><span>'+(g.drive?t('驾驶中','Driving'):dist(rover))+'</span></div>'+
        '<p class="fine">'+t('青色箭头代表你，橙色是任务目标。冰井站、授时站须驾车穿过南门。冰井站主气闸锁死，请走东侧检修通道。','Cyan marks you. Orange marks the objective. Drive through the south gates of the Ice Well and Time Lab. Use the east service passage at the Ice Well.')+'</p>'+
        (g.cycling?btn('close',t('返回气闸','Back to airlock'),'primary'):st?routeBtn():btn('close',t('继续探索','Explore'),'primary'))+'</div></div>')
      drawMap($('chart'),player,rover,stations,g.stage)
    }else if(name==='pause'){
      title(t('月面回声　 /　 暂停','LUNAR ECHO   /   PAUSED'),t('已暂停','Paused'),controls(g))
    }else if(name==='failed'){
      const speed=(Math.abs(g.exitSpeed)*3.6).toFixed(1)+' km/h'
      const cause=g.failure==='fall'?t('跳车撞击 · ','Impact on dismount · ')+speed:t('缺氧 · 主氧罐耗尽','Hypoxia · Oxygen depleted')
      title(t('生命体征丢失','VITAL SIGNAL LOST'),t('任务失败','Mission failed'),
        '<div class="flatline"><b>HP　0%</b><svg viewBox="0 0 300 48" aria-hidden="true"><path d="M0 26H16L22 22L28 26H41L46 34L50 4L57 44L63 25H82L96 21L109 26H300"/></svg></div>'+
        '<strong>'+cause+'</strong><p>'+t('复活后回到着陆点，生命值和氧气补满。保留调查进度、维修状态及剩余物资。','Revive at the landing site with full health and oxygen. Evidence, repairs and remaining supplies carry over.')+'</p>'+
        row(btn('home',t('返回主菜单','Main menu')),btn('respawn',t('复活','Revive'),'primary')))
    }else if(name==='restart'){
      title(t('重启任务　 /　 00','RESET   /   00'),t('重新开始任务？','Restart this mission?'),
        '<p>'+t('这会重置当前存档的任务进度，你将回到着陆点。','This resets progress in the current save slot and returns you to the landing site.')+'</p>'+
        row(btn('pause',t('取消','Cancel')),btn('reset',t('确认重置','Reset mission'),'danger')),'pause')
    }else if(name==='help'){
      const info=st&&task(st.type,g.puzzles?.[st.type])
      const aim=g.stage===1&&!g.aimReady?t('先把天线调至方位角 348.9°、仰角 13.5°，确认锁定。','First lock the dish at azimuth 348.9° and elevation 13.5°. '):''
      title(t('舱外协助　 /　 ','EVA ASSIST   /   ')+fmt(Math.min(g.stage+1,5)),st?st.mission:t('任务完成','Mission complete'),
        '<p>'+intro()+'</p>'+note(t('下一步','Next step'),guidance(g,st,info))+
        (g.indoor?.type==='ice'?note(t('制氧机损坏 · 剩余 '+g.cans+' 瓶','O₂ offline · '+g.cans+' bottles left'),t('气闸锁死，无法调压。宇航服持续吹扫冰尘，耗氧加快。按 M 查找氧瓶，或从检修通道回车内补氧。','Airlock jammed. The suit uses extra O₂ to purge ice dust. Use M to find the bottles or head back through the passage to refill in the rover.'),true):'')+
        '<p class="fine">'+t('菜单暂停耗氧。缺氧持续扣血，跳车车速越快伤害越大。方向键、WASD 或左键取消引导。','Menus pause oxygen use. An empty tank drains health. Faster exits cause more injury. Arrows, WASD or a click cancel guidance.')+'</p>'+
        (hint&&info?note(t('终端答案','Solution'),aim+info.answer,true):'')+
        row(btn('rescue',t('救援至着陆点','Rescue to landing site')),!g.indoor&&!g.drive&&!g.cycling?btn('call',t('召回月球车　R','Call rover · R')):'')+
        row(btn('map',t('地图','Map')),info?btn('answer',hint?t('隐藏答案','Hide solution'):t('查看答案','Solution'),'danger'):'',st&&!g.cycling?routeBtn():btn('close',t('继续游戏','Resume'),'primary')))
    }else if(name==='puzzle'&&st){
      const state=g.puzzles?.[st.type]||{}
      const info=task(st.type,state)
      panel.dataset.task=st.type
      title(info.tag,info.title,puzzleBody(st.type,state,feedback,hint)+
        row(btn('hint',icon('hint')+t('提示','Hint')),btn('answer',t('求助 · 答案','Solution · H'),'danger'),btn('submit',info.confirm,'primary')))
    }else if(name==='end'){
      const seconds=Math.floor(g.elapsed)
      title(t('地月链路　 /　 已连接','EARTH LINK   /   CONNECTED'),t('地球收到了你的信号','Earth received your signal'),
        '<p>'+t('地下 18 米，B-6 密封避难舱。02:48，紧急系统把六名队员转移到这里。隔离程序同时切断了所有定位遥测。六条生命曲线重新亮起。','Refuge B-6, sealed 18 m below you. At 02:48 the emergency system moved all six crew here. The isolation protocol blanked their tracking data. Six vital signs light up.')+'</p>'+
        note(t('地球指挥中心 · 救援坐标已接收','Earth Control · Rescue coordinates received'),
          t('「远舟七号，六个人都找到了。林遥，你也报个平安吧。我们一直数到第七个。」','“Far Horizon Seven, we have all six. Lin Yao, tell us you’re safe too. We’re still counting to seven.”'))+
        '<p>'+t('「第七个在这儿。」你按住话筒。脚下又传来六声敲击。你抬起手，还没来得及敲回去，第七声已经从地下响了起来。','“Seven is here,” you say. Six knocks travel up through the floor. You raise your hand to answer. Before you touch the deck, a seventh knock comes from below.')+'</p>'+
        '<div class="eyebrow">05 / 05　 ·　 '+t('任务用时 ','MISSION TIME ')+fmt(Math.floor(seconds/60))+':'+fmt(seconds%60)+'</div>'+
        row(btn('restart',t('重新开始','Restart')),g.read.length===5?btn('message',t('私人电文','Private mail')):'',btn('close',t('自由探索','Explore'),'primary')))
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
    const st=stations[g.stage]
    if(!st)return false
    g.puzzles??={}
    const state=g.puzzles[st.type]??={}
    const result=puzzleInput(st.type,state,a)
    if(result.success){
      act.solved()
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
