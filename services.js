import {roomGoal} from './systems.js'
import {deckFor,deckMap,canReach,bulkheads} from './deck.js'
import {presets,lightColor} from './lighting.js'
import {stations} from './sites.js'
import {t,isEN} from './locale.js'
import script from './voices/script.json' with {type:'json'}

// Field logs contain the original recording and one optional instrument trace.
// Keep the transcript in sync with the English take and both subtitle tracks.
function record(type){
  const [time,by,title,button]={
    power:['02:48:16',t('许照','Xu Zhao'),t('表盘','Meter'),t('电流采样','Current sample')],
    relay:['03:02:40',t('周祺','Zhou Qi'),t('底噪','Noise Floor'),t('分轨试听','Isolate track')],
    ice:['03:06:11',t('宋仪','Song Yi'),t('白霜','Frost'),t('阀位快照','Valve positions')],
    clock:['03:09:52',t('周祺','Zhou Qi'),t('偏差','Drift'),t('收发时间戳','Timestamps')],
    seismic:['03:14:27',t('周祺','Zhou Qi'),t('余振','Ringdown'),t('波形采样','Wave sample')],
    pump:['03:17:09',t('宋仪','Song Yi'),t('刻度','Scale'),t('压力采样','Pressure sample')],
    refuge:['03:19:42',t('许照','Xu Zhao'),t('空白行','Blank Row'),t('读取端口','Read ports')],
    control:['03:24:06',t('陆航','Lu Hang'),t('晨光','Daybreak'),t('线路快照','Line status')]
  }[type]
  const cue='log'+type[0].toUpperCase()+type.slice(1)
  const body=script[cue].slice(1).map(line=>line[isEN()?0:1]).join(isEN()?' ':'')
  return {time,by,title,body,button}
}

export function serviceAction(g,action,act){
  const type=g.indoor?.type
  if(!type||g.menu!=='journal'||action!=='extra-'+type)return false
  g.extras??={}
  g.extras[type]=true
  act.sound(({power:'enter',relay:'knocks',ice:'pressure',clock:'radio',seismic:'knocks',pump:'pressure',refuge:'radio',control:'solved'})[type])
  act.save?.()
  return true
}

function evidence(type,done){
  if(!done)return ''
  const six=render=>Array.from({length:6},(_,i)=>render(i)).join('')
  const values={
    power:'<div class="traceLoads">'+six(i=>'<span>'+String.fromCharCode(65+i)+'<b>2 kW</b></span>')+'</div>',
    relay:'<div class="traceAudio">'+six(i=>'<span style="--delay:'+i*.31+'s"></span>')+'</div>Δt　18 ms',
    ice:'A–F　▰ ▰ ▰ ▰ ▰ ▰　 /　−41 °C',
    clock:'TX　03:09:51.310　 /　RX　03:09:51.550',
    seismic:'<div class="traceTimes"><span>CH₁　· ━ ━</span><span>CH₂　━ ━ ·</span></div>',
    pump:'P₁　38 → 27 → 19 kPa',
    refuge:'A B C D E F　 /　G　—',
    control:'02:48:00　RX　▰　 /　02:48:03　RX　—'
  }
  return '<div class="journalTrace">'+values[type]+'</div>'
}

export function serviceView(g,name,{title,btn,row,note,icon}){
  if(!['map','lights','tank','journal','message'].includes(name))return false
  const st=g.indoor
  if(!st&&name!=='message')return false
  const {id,type}=st||{},ice=type==='ice'
  const archived=stations.filter(s=>g.read.includes(s.id)).length
  const allRead=archived===stations.length,connected=g.stage===stations.length
  const unlocked=allRead&&connected
  const progress=archived+' / '+stations.length
  const cans=g.cans??2
  if(name==='map'){
    const deck=deckFor(st),present=roomGoal(st,stations[g.stage])
    const entries=['terminal','tank','journal','lights','out'].map(key=>{
      const d=deck[key]
      const dist=Math.round(Math.hypot(g.here.x-st.x-d.x,g.here.z-st.z-d.z))
      const blocked=!canReach(st,g.here,key)
      const label=d.label
      let info=dist+' m'
      if(key==='journal'&&g.read.includes(id))info=t('已读','Read')
      if(key==='tank'&&ice)info=t('剩余 '+cans+' 瓶',cans+' left')
      else if(key==='tank'&&g.taken.includes(id))info=t('已领取','Taken')
      if(blocked)info=t('已隔离','Sealed')
      return '<button '+(blocked?'disabled ':'')+'class="place '+(key===present?'current':'')+'" data-act="walk-'+key+'"><span>'+icon(key===present?'pin':key==='lights'?'hint':key==='tank'?'suit':'mapIcon')+label+'</span><span>'+info+(blocked?'':' ›')+'</span></button>'
    }).join('')
    title(t('舱内导航　 /　 ','DECK PLAN   /   ')+st.name,st.name+t(' · 舱内地图',' · Deck map'),
      '<div class="mapGrid"><canvas width="900" height="900" id="chart"></canvas><div class="mapInfo">'+entries+
      '<p class="fine">'+t('点选设施可引导步行，抵达后点击左键或按 E 交互。<br>已读取 '+progress+' 份日志。','Choose a destination to walk there. Click or press E on arrival.<br>Journals read　'+progress)+'</p>'+
      btn('region',t('查看全域地图','Region map'))+'</div></div>')
    deckMap(document.getElementById('chart'),st,g.here,present,g.read.includes(id),ice?cans===0:g.taken.includes(id))
  }else if(name==='lights'){
    if(st.powered===false){
      title(t('宇航服检测','SUIT DIAGNOSTIC'),t('本区断电','Local grid offline'),row(btn('close',t('离开','Leave'))))
    }else if(st.iceFault&&!st.maintenance){
      title(st.name+'　/　'+t('气密联锁','PRESSURE INTERLOCK'),t('加压失败','Pressurization failed'),
        '<div class="bulkState"><div class="bulkIcon" aria-hidden="true"><i></i></div><div><b>'+
        t('制氧机故障　·　0 kPa','Oxygen generator fault · 0 kPa')+'</b><small>'+
        t('气闸敞开　·　宇航服供氧','Airlock open · Suit oxygen only')+'</small></div></div>'+
        '<p>'+t('未检测到供氧压力。气闸保持开启。真空检修可解锁侧门，舱内没有氧气。','No supply pressure. Both airlock doors remain open. Vacuum service releases the side hatch without pressurizing the cabin.')+'</p>'+
        row(btn('close',t('返回走廊','Back')),btn('maintenance',t('真空检修','Vacuum service'),'primary')))
    }else if(st.pressurized===false&&!st.iceFault){
      const pumping=g.filling!=null
      const label=t('走廊终端','Corridor console')
      title(st.name+'　/　'+t('气密联锁','PRESSURE INTERLOCK'),label,
        '<div class="bulkState"><div class="bulkIcon left" aria-hidden="true"><i></i></div><div><b id="fillStatus">'+
        (pumping?t('正在密封','Sealing'):t('舱压 0 kPa','Cabin pressure 0 kPa'))+'</b><small>'+
        t('独立供氧 · 侧门锁闭','Suit oxygen · Side hatch sealed')+'</small></div></div>'+
        (pumping?'<progress id="fillBar" max="100" value="0" style="width:100%;accent-color:var(--ice)"></progress>':
          '<p>'+(ice?t('检测制氧机压力，尝试启动气闸。','Check oxygen pressure before starting the airlock.'):t('关闭双门，启动气闸与供氧系统。','Seal both doors and restart the airlock and oxygen supply.'))+'</p>')+
        row(pumping?btn('close',t('返回走廊','Back to corridor')):btn('pressurize',t('恢复加压','Restore pressure'),'primary')))
    }else if(!st.repaired){
      const open=st.maintenance
      const opening=open&&st.shield?.userData.progress<1
      const gate=bulkheads[type]
      const side=gate.x<gate.windowX?'left':'right'
      const status=opening?t('侧门开启中','Side hatch opening'):open?t('侧通道已开启','Side passage open'):t('侧通道锁闭','Side passage sealed')
      const mode=(st.pressurized?'101.3 kPa　·　':'0 kPa　·　')+(open?t('检修白光','Inspection white'):t('应急红光','Emergency red'))
      title(t('安全联锁　 /　 ','INTERLOCK   /   ')+st.name,t('走廊终端','Corridor console'),
        '<div class="bulkState '+(open?'unlocked':'')+'"><div class="bulkIcon '+side+'" aria-hidden="true"><i></i></div><div><b>'+status+'</b><small>'+mode+'</small></div></div>'+
        '<p>'+ (opening?t('断开终端连接，等待门扇完全收起。','Disconnect and wait for the hatch to retract.'):
          open?t('请从侧门进入。修复设备后，整扇屏蔽门会自动升起。','Use the side door. The bulkhead will lift automatically after repairs.'):
          t('维修模式将打开侧门并点亮白色检修灯。设备修好后，屏蔽门自动升起。','Maintenance mode opens the side door and turns on the white work lights. The bulkhead lifts after repairs.'))+'</p>'+
        row(open?btn('close',t('断开连接','Disconnect')):btn('maintenance',t('进入维修模式','Enter maintenance mode'),'primary')))
    }else{
      const color=lightColor(st.lightMode)
      title(t('环境控制　 /　 ','ENVIRONMENT   /   ')+st.name,t('照明控制','Lighting'),
        '<div class="lampGrid">'+presets.map((v,i)=>'<button data-act="lamp'+i+'" class="place lamp" aria-pressed="'+(i===st.lightMode)+'"><i style="color:'+lightColor(i)+'" class="dot"></i>'+v+'</button>').join('')+'</div>'+
        '<div class="customLamp"><label for="lampColor">'+t('自定义颜色','Custom color')+'</label><input id="lampColor" type="color" value="'+color+'">'+btn('lampCustom',t('应用','Apply'),'primary')+'</div>')
    }
  }else if(name==='tank'&&ice){
    const empty=cans<=0,full=g.oxygen>=99
    const target=Math.min(100,Math.ceil(g.oxygen+50))
    const caption=empty?t('氧瓶已用尽','Empty'):full?t('氧量充足','Tank full'):t('使用一瓶','Use one')+' → '+target+'%'
    title(t('生命保障　 /　 应急储备','LIFE SUPPORT   /   RESERVE'),t('冰井站 · 应急氧瓶','Ice Well · Emergency O₂'),
      note(t('制氧机离线　·　宇航服 O₂ ','Generator offline · Suit O₂ ')+Math.ceil(g.oxygen)+'%',
        t('主电解槽损坏。舱压为零，气闸保持敞开。','Electrolyzer damaged. Cabin pressure is zero. Both doors remain open.'),true)+
      note(t('应急氧瓶　','Emergency bottles　')+cans+' / 2',empty?t('请返回月球车或其他站点补氧。','Refill at the rover or another station.'):
        t('每瓶补充主氧罐容量的 50%，最多补至 100%。只能在本站使用。','Each bottle adds 50 percentage points to suit oxygen, up to 100%. Use them here.'))+
      row(btn('close',t('离开补给站','Disconnect')),'<button class="btn primary" data-act="iceCan"'+(empty||full?' disabled':'')+'>'+caption+'</button>'))
  }else if(name==='tank'){
    const taken=g.taken.includes(id)
    const state=g.tank?t('已携带','Equipped'):taken?t('已取走','Taken'):t('可领取','Available')
    title(t('生命保障　 /　 ','LIFE SUPPORT   /   ')+st.name,t('氧气补给站','Oxygen supply'),
      note(t('宇航服 O₂　','Suit O₂　')+Math.ceil(g.oxygen)+'%',t('接入接口立即补满，或留在舱内缓慢补氧。','Connect for an instant refill, or let the cabin refill your tank gradually.'))+
      note(t('备用氧气瓶　','Reserve bottle　')+state,t('备用瓶补充 50% 氧气。按 B 使用，余量降至 15% 时会自动接入。','A reserve bottle restores 50 percentage points. Press B to use it, or let it connect automatically at 15%.'),true)+
      row(btn('refill',t('补满主氧罐','Refill suit')),!g.tank&&!taken?btn('bottle',t('领取备用瓶','Take reserve'),'primary'):btn('close',t('断开接口','Disconnect'),'primary')))
  }else if(name==='journal'){
    const entry=record(type),done=g.extras?.[type]
    title(t('找回日志　 /　 ','RECOVERED   /   ')+entry.time,entry.title,
      '<div class="eyebrow">'+entry.by+'</div><p>'+entry.body+'</p>'+
      '<button class="place journalTool" data-act="extra-'+type+'"><span>'+icon(done?'check':'hint')+entry.button+'</span><span>›</span></button>'+
      evidence(type,done)+'<p class="fine">'+t('基地日志　','Journals　')+progress+'</p>'+
      row(unlocked?btn('message',t('查看私人电文','Private message')):'',btn('close',t('收起日志','Close log'),'primary')))
  }else if(name==='message'){
    if(!unlocked)return false
    title(t('私人频道　 /　 地球','PRIVATE   /   EARTH'),t('一条来自家的电文','A message from home'),
      '<p>'+t('「妈妈，今天我在窗户上贴了七颗星。爸爸说从月亮上看不到这么小的东西。我把灯也打开了，你再找找。」',
        '“Mum, I put seven stars on our window. Dad says they’re too small to see from the Moon. I turned the light on too. Try looking again.”')+'</p>'+
      note(t('林遥 · 已送达','Lin Yao · Delivered'),t('「小栩，先别关灯。妈妈找到另外六颗了。」','“Xiaoxu, leave the light on a little longer. I found the other six.”'))+
      row(btn('close',t('返回基地','Return to base'),'primary')))
  }
  return true
}
