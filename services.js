import {roomGoal} from './systems.js'
import {deckFor,deckMap,canReach,bulkheads} from './deck.js'
import {presets,lightColor} from './lighting.js'
import {stations} from './sites.js'
import {t} from './locale.js'

// Times are recovery times, not timestamps of the original messages.
function record(type){
  switch(type){
    case 'power':return {
      time:'02:48:16',by:t('值班工程师 · 许照','Shift engineer · Xu Zhao'),title:t('留给夜班的电','Power for the Night Shift'),
      body:t('「林遥，出舱前你又把保温杯落下了。我给你放在回收柜里，回来还有热的。」<br><br>录音在一声巨响里截断。值班表上，许照的名字和另外五个人同时变灰。电表却往上跳了整整 12 kW。',
        '“Lin, you left your flask behind again. I put it in the return locker. It’ll still be warm when you get in.”<br><br>A crash cuts Xu Zhao off. His name and five others fade from the shift roster. The power meter climbs exactly 12 kW.'),
      clue:t('两路 12 kW 母线共用一台 10 L/min 的定流量泵。先分两排选线，再验总流量。','Two 12 kW rails share a 10 L/min pump. Balance the rows separately and then check the combined flow.'),
      button:t('分离未登记负载','Isolate unknown loads')
    }
    case 'relay':return {
      time:'03:02:40',by:t('中继站 · 周祺','Relay · Zhou Qi'),title:t('地板下的声音','Beneath the Floor'),
      body:t('「等等，把手放在舱壁上。来了。两下。你也感觉到了？可无线电明明关了。」','“Hold on. Put your hand on the wall. There. Twice. You feel it too? But the radio’s off.”'),
      clue:t('地球的参考波每秒重复四次，记录从最高点开始。备用线路晚到四分之一周期，发射端需提前。','The reference repeats four times a second, starting at its crest. The backup line adds a quarter-cycle delay. Advance the transmitter.'),
      button:t('滤去载波，回放敲击','Filter carrier and replay knocks')
    }
    case 'ice':return {
      time:'03:06:11',by:t('工程师 · 宋仪','Engineer · Song Yi'),title:t('尘幕以外','Beyond the Dust'),
      body:t('阀门控制器找回宋仪最后一段语音。<br><br>「钻机停下，冷却液全送低温舱。隔离灯亮了，周祺，数一数后面的人……」<br><br>月震撕裂了东侧检修廊，震坏了电解槽和气闸驱动器。双门锁死，整舱失压。宇航服持续用氧吹扫冰尘，东侧柜内仅存两瓶应急氧。',
        'The valve controller recovers Song Yi’s last transmission.<br><br>“Stop the drills. Send all coolant to the cryopods. Isolation light is on. Zhou Qi, count the people behind you…”<br><br>The quake tore open the east service passage and broke the electrolyzer and airlock actuators. Both doors are jammed. The cabin is in vacuum. My suit keeps purging ice dust. Just two bottles left on the east wall.'),
      clue:t('应急电源要绕开损坏的制氧机。先调 A 到 D 的四个弯头，注意 B 和 C 之间有一只反向齿轮。','Bypass the failed oxygen generator. Tune elbows A to D in order. A reversing gear connects B and C.'),
      button:t('追踪冷却液去向','Trace coolant flow')
    }
    case 'clock':return {
      time:'03:09:52',by:t('授时员 · 周祺','Timekeeper · Zhou Qi'),title:t('迟到的回声','A Delayed Echo'),
      body:t('周祺留给新人的便笺还贴在显示器下面。<br><br>「一段录音可以骗过耳朵。要是你怀疑自己的钟，就发一串连你自己都猜不到的脉冲，看它能不能原样敲回来。」',
        'Zhou Qi’s note to the trainees is still taped below the display.<br><br>“A recording can fool your ears. If you don’t trust the clock, send a pulse pattern even you couldn’t predict. See if it comes back intact.”'),
      clue:t('B 和 C 调表时会从下一只表借一格。只有 A 会改变三只表读数之和除以 8 的余数。','B and C borrow one tick from the next dial. Only A changes the sum of the readings modulo eight.'),
      button:t('比对发射与回传时间','Compare transmission times')
    }
    case 'control':return {
      time:'03:18:06',by:t('地球指挥中心 · 陆航','Earth Control · Lu Hang'),title:t('天亮之前','Before Dawn'),
      body:t('地球发来的最后一条单向呼叫。<br><br>「林遥，小栩问我，月亮上是不是也有天亮的时候。我说有，就是等得久一点。你们七个人的家属都在这里。给我一个能把救援队送过去的坐标。」',
        'The last one-way call from Earth.<br><br>“Lin, Xiaoxu asked if morning ever comes on the Moon. I said yes, it just takes a little longer. The families of all seven of you are here. Give me a location I can send the rescue team to.”'),
      clue:t('地下位置编码有四位。第一位是区号字母的顺序，第二位是房间号，最后两位是深度，单位米。发送时附上四位数字之和的个位数。','A location has four digits. Encode the sector letter by its alphabet position, then the room number and the two-digit depth in meters. Append the last digit of their sum.'),
      button:t('展开隔离程序记录','Recover the isolation record')
    }
  }
}

export function serviceAction(g,action,act){
  const type=g.indoor?.type
  if(!type||g.menu!=='journal'||action!=='extra-'+type)return false
  g.extras??={}
  g.extras[type]=true
  act.sound(({power:'enter',relay:'knocks',ice:'pressure',clock:'radio',control:'solved'})[type])
  act.save?.()
  return true
}

function evidence(type,done){
  if(!done)return ''
  const box=(data,text)=>'<div class="journalTrace">'+data+'<div>'+text+'</div></div>'
  const six=render=>Array.from({length:6},(_,i)=>render(i)).join('')
  switch(type){
    case 'power':return box(
      '<div class="traceLoads">'+six(i=>'<span>0'+(i+1)+'<b>2 kW</b></span>')+'</div>',
      t('六台设备在 02:48 同时上线，均无设备名称。','Six unregistered units came online at 02:48.'))
    case 'relay':return box(
      '<div class="traceAudio">'+six(i=>'<span style="--delay:'+i*.31+'s"></span>')+'</div>',
      t('六下。地板传感器先于天线支架 18 ms 拾取振动。','Six knocks. The floor sensor leads the antenna frame by 18 ms.'))
    case 'ice':return box(
      '<div class="tracePipe"><s>'+t('采冰钻机','Drill')+'</s><b>↓</b>'+t('低温歧管','Cryo manifold')+' → 01–06</div>',
      t('宋仪把六条冷却支路锁在开启位置。','Song Yi latched all six cooling branches open.'))
    case 'clock':return box(
      '<div class="traceTimes"><span>TX　03:09:51.310</span><span>RX　03:09:51.550</span></div>',
      t('测试码相同，回传延迟 240 ms。','Identical test patterns. Return delay 240 ms.'))
    case 'control':return box(
      '<div class="tracePipe">02:48:00 → 02:48:03</div>',
      t('避难程序启动三秒后，定位遥测被自动屏蔽。人员记录未删除。','The refuge system blanked tracking telemetry three seconds after activation. All crew records remain intact.'))
  }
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
      const label=key==='lights'&&!st.repaired?t('屏蔽门终端','Bulkhead terminal'):ice&&key==='tank'?t('应急氧瓶','Emergency O₂'):d.label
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
    if(!st.repaired){
      const open=st.maintenance
      const gate=bulkheads[type]
      const side=gate.x<gate.panel?'left':'right'
      const status=open?t('侧通道已开启','Side passage open'):t('侧通道锁闭','Side passage sealed')
      const mode=open?t('检修白光','Inspection white'):t('应急红光','Emergency red')
      title(t('安全联锁　 /　 ','INTERLOCK   /   ')+st.name,t('屏蔽门终端','Bulkhead terminal'),
        '<div class="bulkState '+(open?'unlocked':'')+'"><div class="bulkIcon '+side+'" aria-hidden="true"><i></i></div><div><b>'+status+'</b><small>'+mode+'</small></div></div>'+
        '<p>'+ (open?t('维修模式已启用。中央屏蔽门保持关闭。','Maintenance active. The central shield remains sealed.'):
          t('维修模式将开启侧通道，并切换到白色检修灯。中央屏蔽门保持关闭。','Maintenance mode opens the side passage and switches on white work lights. The central shield stays sealed.'))+'</p>'+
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
    title(t('生命保障　 /　 失压','LIFE SUPPORT   /   VACUUM'),t('冰井站 · 应急氧瓶','Ice Well · Emergency O₂'),
      note(t('制氧机离线　·　宇航服 O₂ ','Generator offline · Suit O₂ ')+Math.ceil(g.oxygen)+'%',
        t('电解槽破裂，气闸双门锁死，舱压 0 kPa。解冻管路后仍须从检修通道撤离。','Electrolyzer ruptured. Both airlock doors jammed. Pressure 0 kPa. Exit via the service passage even after the coolant thaws.'),true)+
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
    const bonus=unlocked?t('私人电文已解密。','Private message decrypted.'):allRead?t('恢复地月通信后可接收私人电文。','Contact Earth to receive a private message.'):
      connected?t('集齐五份日志后可解密私人电文。','Read all five journals to decode a private message.'):t('集齐五份日志并联络地球，解锁私人电文。','Read all five and contact Earth for a private message.')
    title(t('找回日志　 /　 ','RECOVERED   /   ')+entry.time,entry.title,
      '<div class="eyebrow">'+entry.by+'</div><p>'+entry.body+'</p>'+
      note(t('维护附录','Maintenance note'),entry.clue)+
      '<button class="place journalTool" data-act="extra-'+type+'"><span>'+icon(done?'check':'hint')+entry.button+'</span><span>›</span></button>'+
      evidence(type,done)+'<p class="fine">'+t('基地日志　','Journals　')+progress+'　'+bonus+'</p>'+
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
