import { t } from './locale.js'
import { scores, midi, timbre } from './score.js'

// Motor pitch at full travel speed. The outer gates use a slower gearbox.
const doorPitch={airlock:154,hatch:192,platform:132,lift:91,yardGate:79,railGate:64}

// Music and effects are synthesized locally. Only interface and story cues
// bypass the pause fade. There are no timers running while a tab is hidden.
const SILENCE = .00001
const chordSequence = [
  [38,45,53,60,64], // Dm9
  [34,41,53,57,62],
  [36,43,50,55,64],
  [33,40,53,60,64],
  [31,43,50,58,65],
  [34,41,53,60,62],
  [36,43,50,57,62],
  [33,40,52,55,62]
]
// "Far Side" – twelve slow beats per harmony. The opening D–A–C–E
// figure returns over the G minor chord and resolves an octave lower.
const theme = [
  [[.34,74],[1.86,69],[3.34,72],[5.36,76],[8.35,74]],
  [[2.35,65],[4.34,69],[7.35,72]],
  [[.35,67],[3.36,74],[4.86,76],[8.35,72]],
  [[2.35,64],[5.34,69]],
  [[.36,74],[1.86,69],[3.34,72],[5.36,77],[8.35,74]],
  [[2.35,70],[3.86,69],[7.35,65]],
  [[.36,67],[2.35,62],[5.35,64],[8.36,69]],
  [[1.34,67],[4.36,64],[7.35,62]]
]
const beat=60/54

export class AudioSystem {
  constructor() {
    this.muted=false
    this.musicEnabled=true
    this.failed=false
    this.step=0
    this.breath=0
    this.track=0
    this.lap=0
    this.chord=0
    this.timbres=new Map()
    this.notes=new Set()
    this.nextChord=0
    this.effects=new Map()
  }

  unlock() {
    const Ctx=globalThis.AudioContext || globalThis.webkitAudioContext
    if (!Ctx || this.failed) return
    try {
      if (!this.ctx) {
        this.ctx=new Ctx({latencyHint:'interactive'})
        this._setup()
      }
      if (this.ctx.state==='suspended' || this.ctx.state==='interrupted')
        this.ctx.resume().catch(()=>{})
    } catch {
      // Audio may be unavailable on a restricted device. Gameplay remains live.
      this.failed=true
    }
  }

  _gain(output,value=1) {
    const node=this.ctx.createGain()
    node.gain.value=value
    node.connect(output)
    return node
  }

  _setup() {
    const c=this.ctx
    this.master=this._gain(c.destination,this.muted?0:.7)
    this.game=this._gain(this.master)
    this.scoreLevel=this._gain(this.game)
    this.music=this._gain(this.scoreLevel,this.musicEnabled ? 1 : 0)
    this._scoreRoom()
    this.fx=this._gain(this.master)
    this.echo=this._gain(this.fx,.17)
    // Damped stereo repeats give signal pings a trailing tail.
    for (const side of [-1,1]) {
      const delay=c.createDelay()
      delay.delayTime.value=side<0 ? .293 : .419
      const low=c.createBiquadFilter()
      low.frequency.value=1640
      const feedback=this._gain(delay,.33)
      this.echo.connect(delay)
      delay.connect(low)
      low.connect(feedback)
      this._pan(low,this.fx,side*.63)
    }
    this.noise=c.createBuffer(1,Math.ceil(3.8*c.sampleRate),c.sampleRate)
    const channel=this.noise.getChannelData(0)
    for(let i=0;i<channel.length;i++) channel[i]=Math.random()*2-1

    // Sound conducted through the vehicle frame. Persistent oscillators avoid
    // clicks when accelerating, changing direction or leaving the vehicle.
    this.rover=this._gain(this.game,0)
    this.motors=[['sine',47,.054],['triangle',102,.022],['sine',198,.009]].map(([type,freq,level])=>{
      const motor=c.createOscillator()
      motor.type=type
      motor.frequency.value=freq
      motor.connect(this._gain(this.rover,level))
      motor.start()
      return motor
    })
    const rumble=c.createBufferSource()
    rumble.buffer=this.noise
    rumble.loop=true
    const resonance=c.createBiquadFilter()
    resonance.type='lowpass'
    resonance.frequency.value=130
    resonance.Q.value=4
    rumble.connect(resonance)
    resonance.connect(this._gain(this.rover,.155))
    rumble.start()
    this.resonance=resonance
  }

  _pan(node,bus,pan) {
    if (pan && this.ctx.createStereoPanner) {
      const spread=this.ctx.createStereoPanner()
      spread.pan.value=pan
      node.connect(spread)
      spread.connect(bus)
    } else node.connect(bus)
  }

  setMuted(value) {
    this.muted=!!value
    if(this.master) this.master.gain.setTargetAtTime(value?0:.7,this.ctx.currentTime,.021)
  }

  setMusic(enabled) {
    this.musicEnabled=!!enabled
    if (this.music) this.music.gain.setTargetAtTime(this.musicEnabled ? 1 : 0,this.ctx.currentTime,.094)
  }

  _scoreRoom() {
    // Keep the long, dark reflections separate from the short radio echoes.
    // Turning off the score silences the entire room, including its tails.
    const c=this.ctx
    this.reflections=this._gain(this.music)
    for (const side of [-1,1]) {
      const delay=c.createDelay(1.2), shade=c.createBiquadFilter()
      delay.delayTime.value=beat*(side<0 ? .505 : .747)
      shade.frequency.value=side<0 ? 1560 : 1240
      this.reflections.connect(this._gain(delay,.28))
      delay.connect(shade)
      shade.connect(this._gain(delay,.46))
      this._pan(shade,this.music,.74*side)
    }
  }

  trackName() {
    return t(...scores[this.track].title)
  }

  nextTrack() {
    this._advance(this.ctx?.currentTime || 0,true)
    if (this.ctx?.state==='running' && !this.failed && !this.muted && this.musicEnabled) this._score()
    return this.trackName()
  }

  _advance(at,manual=false) {
    // Retire even the not-yet-started notes on a skip. The shared room's
    // short, damped tail remains audible over the following cue.
    if (this.dry) {
      const tau=manual ? .074 : .63
      for (const node of [this.dry,this.keys]) {
        node.gain.cancelScheduledValues(at)
        node.gain.setTargetAtTime(0,at,tau)
      }
      for (const note of this.notes) note.stop(at+8*tau)
      this.notes.clear()
      this.dry=this.keys=null
    }
    this.track=(this.track+1)%scores.length
    if (!this.track) this.lap++
    this.chord=0
    this.nextChord=at
  }

  _makeServo() {
    const c=this.ctx, bus=this._gain(this.fx), motor=this._gain(bus,0)
    const rotor=c.createOscillator(), gear=c.createOscillator()
    rotor.type='triangle'
    rotor.frequency.value=70
    gear.frequency.value=211
    rotor.connect(this._gain(motor,.024))
    gear.connect(this._gain(motor,.009))
    const friction=c.createBufferSource(), filter=c.createBiquadFilter()
    friction.buffer=this.noise
    friction.loop=true
    filter.type='bandpass'
    filter.Q.value=2.7
    filter.frequency.value=398
    friction.connect(filter)
    filter.connect(this._gain(motor,.061))
    const sources=[rotor,gear,friction]
    for(const source of sources) source.start()
    return {bus,motor,rotor,gear,filter,sources,lastPulse:-Infinity}
  }

  _stopServo(servo) {
    const t=this.ctx.currentTime
    servo.bus.gain.setTargetAtTime(0,t,.032)
    for(const source of servo.sources) source.stop(t+.26)
  }

  // Derive speed from the slope of the door's smoothstep motion. No timed
  // sound can run ahead of a paused, reversed or restored door.
  setDoor(name,progress) {
    if(!this.ctx||this.failed||this.muted||this.ctx.state!=='running'){
      this.stopDoor()
      return
    }
    if(this.doorMotor?.name!==name){
      this.stopDoor()
      this.doorMotor={...this._makeServo(),name}
    }
    const motor=this.doorMotor,t=this.ctx.currentTime
    const speed=4*progress*(1-progress)
    const hz=doorPitch[name]*(.58+.42*speed)
    motor.motor.gain.setTargetAtTime(.45+1.32*speed,t,.042)
    motor.rotor.frequency.setTargetAtTime(hz,t,.053)
    motor.gear.frequency.setTargetAtTime(hz*3.04,t,.048)
    motor.filter.frequency.setTargetAtTime(hz*(name==='airlock'?7.5:4.3),t,.056)
  }

  stopDoor(latched=false) {
    if(!this.doorMotor)return
    const pitch=doorPitch[this.doorMotor.name]
    this._stopServo(this.doorMotor)
    this.doorMotor=null
    if(!latched||this.muted)return
    // The travel limit cuts power, then the retaining pawl seats.
    this._tone(0,92+pitch*.34,.26,.103,{to:38+pitch*.12,attack:.004})
    this._hiss(0,pitch*6,.18,.13,{attack:.003,to:180})
    this._tone(.064,pitch*2.7,.13,.042,{to:pitch*1.2,type:'triangle',attack:.003})
  }

  setAntenna(speedFraction,signalFraction) {
    if (!this.ctx || this.failed) return
    const t=this.ctx.currentTime
    if (signalFraction<0) {
      if (this.servo) {
        this._stopServo(this.servo)
        this.servo=null
      }
      return
    }
    if (this.ctx.state!=='running' || this.muted) return
    if (!this.servo) this.servo=this._makeServo()
    const speed=Math.min(1,Math.max(0,speedFraction))
    const signal=Math.min(1,Math.max(0,signalFraction))
    const servo=this.servo
    const hz=70+speed*91
    servo.motor.gain.setTargetAtTime(Math.sqrt(speed),t,speed>0 ? .047 : .082)
    servo.rotor.frequency.setTargetAtTime(hz,t,.084)
    servo.gear.frequency.setTargetAtTime(hz*3.02+.85*Math.sin(t*11),t,.09)
    servo.filter.frequency.setTargetAtTime(398+speed*542,t,.094)
    // Fast alignment changes affect the next pulse without queuing old tones.
    if (t-servo.lastPulse >= 1.52-1.16*signal) {
      this._tone(0,480+signal*440,.114,.019+.012*signal,
        {bus:servo.bus,attack:.011,hold:.028})
      servo.lastPulse=t
    }
  }

  _envelope(bus,when,level,duration,attack,hold,pan,wet) {
    const gain=this.ctx.createGain()
    const a=gain.gain
    a.setValueAtTime(SILENCE,when)
    a.linearRampToValueAtTime(level,when+attack)
    a.linearRampToValueAtTime(level*.88,when+Math.max(attack,hold))
    // Two slopes keep the tail audible without a sudden cutoff.
    const peak=when+Math.max(attack,hold)
    a.exponentialRampToValueAtTime(level*.15,peak+(when+duration-peak)*.61)
    a.exponentialRampToValueAtTime(SILENCE,when+duration)
    this._pan(gain,bus,pan)
    if (wet) gain.connect(this.echo)
    return gain
  }

  _remember(source) {
    if (this.phraseAt===undefined) return
    this.notes.add(source)
    source.onended=()=>this.notes.delete(source)
  }

  _tone(start,freq,duration,level,{to=freq,attack=.008,hold=0,pan=0,type='sine',wave,bus=this.fx,wet=false}={}) {
    const c=this.ctx, t=(this.phraseAt ?? c.currentTime+.006)+start
    const source=c.createOscillator()
    if(wave)source.setPeriodicWave(timbre(c,this.timbres,wave))
    else source.type=type
    source.frequency.setValueAtTime(freq,t)
    if(to!==freq) source.frequency.exponentialRampToValueAtTime(to,t+duration)
    source.connect(this._envelope(bus,t,level,duration,attack,hold,pan,wet))
    source.start(t)
    source.stop(t+duration+.02)
    this._remember(source)
  }

  _hiss(start,freq,duration,level,{to=freq,attack=.012,hold=0,q=.8,pan=0,bus=this.fx}={}) {
    const c=this.ctx, t=(this.phraseAt ?? c.currentTime+.006)+start
    const source=c.createBufferSource()
    source.buffer=this.noise
    source.loop=true
    const filter=c.createBiquadFilter()
    filter.type='bandpass'
    filter.frequency.setValueAtTime(freq,t)
    filter.frequency.exponentialRampToValueAtTime(to,t+duration)
    filter.Q.value=q
    source.connect(filter)
    filter.connect(this._envelope(bus,t,level,duration,attack,hold,pan,false))
    source.start(t,Math.random()*this.noise.duration)
    source.stop(t+duration+.02)
    this._remember(source)
  }

  _bell(at,key,velocity,pan) {
    const f=midi(key), bus=this.keys
    // The high partials die first. A second, slightly sharp string slowly
    // emerges opposite the initial attack and drifts back into unison.
    this._tone(at,f,5.8,.038*velocity,{bus,pan,attack:.048,hold:.18})
    this._tone(at+.16,f*1.0027,5.2,.014*velocity,{bus,pan:-pan,attack:.48,to:f})
    this._tone(at,f*2.002,2.55,.009*velocity,{bus,pan,attack:.026})
    this._tone(at,f*3.018,1.43,.0035*velocity,{bus,pan,attack:.019})
  }

  _score() {
    // Anchor events to the previous boundary, not the last animation frame.
    // After a hidden tab, resume from one phrase without a burst of catch-up.
    const at=Math.max(this.ctx.currentTime+.012,this.nextChord)
    if (this.chord===scores[this.track].phrases) this._advance(at)
    const score=scores[this.track]
    if (!this.dry) {
      this.dry=this._gain(this.music,0)
      this.keys=this._gain(this.reflections,0)
      for (const node of [this.dry,this.keys]) node.gain.setTargetAtTime(1,at,.21)
    }
    this.phraseAt=at
    try {
      if (score.play) score.play(this,this.chord,60/score.bpm)
      else this._farSide(at)
      this.chord++
      this.nextChord=at+score.beats*60/score.bpm
    } finally {
      this.phraseAt=undefined
    }
  }

  _farSide(t) {
    const index=this.chord, number=this.lap*chordSequence.length+index
    const answer=this.lap%2
    const c=this.ctx, chord=chordSequence[index]
    const veil=c.createBiquadFilter()
    veil.type='lowpass'
    veil.frequency.setValueAtTime(274,t)
    veil.frequency.exponentialRampToValueAtTime(1230+290*Math.sin(number*1.7),t+7.8)
    veil.frequency.exponentialRampToValueAtTime(379,t+17.6)
    veil.connect(this.dry)
    chord.forEach((key,i)=>{
      const f=midi(key), level=[.051,.037,.031,.025,.019][i]
      const pan=[0,-.18,.43,-.62,.66][i]*(answer ? -1 : 1)
      const attack=(number===0 ? .82 : 2.6)+i*.34
      this._tone(.092*i,f,19.7,level,{
        bus:veil,type:i===0 ? 'sine' : 'triangle',attack,hold:11.7,pan
      })
      if (i>0) {
        const drift=i%2 ? .0026 : -.0022
        this._tone(.19*i,f*(1+drift),19.4,level*.59,{
          bus:veil,pan:-pan,attack:attack+1.45,hold:11.8,to:f*(1-drift*.65)
        })
      }
    })
    // Swelling octave overtones fill the gaps between bell phrases.
    const top=midi(chord[answer ? 3 : 4]+12)
    this._tone(3.75,top,11.2,.009,{bus:this.keys,attack:5.2,pan:-.7,to:top*1.0018})
    this._tone(5.42,top*1.002,10.11,.007,{bus:this.keys,attack:4.1,pan:.73,to:top})
    theme[index].forEach(([when,key],i)=>{
      const down=answer && (index%2===0 || i===0)
      const pan=.28*Math.sin(number*2.31+i*1.84)
      this._bell(when*beat,key-(down ? 12 : 0),[1,.74,.87,.77,.69][i],pan)
    })
  }

  update(dt,{moving=false,driving=false,railSpeed=0,speed=0,indoors=false,paused=false,oxygen=100}={}) {
    if (!this.ctx || this.failed || this.ctx.state!=='running') return
    const t=this.ctx.currentTime
    if (this.paused!==paused) {
      this.paused=paused
      this.game.gain.setTargetAtTime(paused ? .13 : 1,t,.22)
    }
    if (this.muted) return
    if (this.musicEnabled && t+.21>=this.nextChord) this._score()
    const traction=driving||railSpeed>0
    const velocity=Math.min(1,railSpeed?railSpeed/40:Math.abs(speed)/11)
    if(railSpeed&&!paused){
      this.railBeat=(this.railBeat||0)-dt*railSpeed
      if(this.railBeat<=0){
        this.railBeat+=10
        for(const lag of [0,.08])this._tone(lag,112,.14,.038*velocity,{bus:this.game,to:39})
      }
    }
    if (traction || this.wasDriving) {
      this.rover.gain.setTargetAtTime(traction&&!paused ? .19+(railSpeed?.54:.84)*Math.sqrt(velocity) : 0,t,.115)
      for (let i=0;i<3;i++) {
        this.motors[i].frequency.setTargetAtTime(
          [42,84,165][i]+velocity*[43,87,203][i]+.47*Math.sin(t*(i+1)),t,.158)
      }
      this.resonance.frequency.setTargetAtTime(112+120*velocity,t,.2)
    }
    this.wasDriving=traction
    if (paused) return
    if (moving && !driving) {
      if (this.step<=0) {
        const pan=this.leftFoot?-.17:.17
        this.leftFoot=!this.leftFoot
        this._tone(0,indoors?126:92,.179,.061,{bus:this.game,to:45,pan})
        this._hiss(.011,indoors?735:473,.265,.066,{bus:this.game,to:166,q:1.2,pan})
        this._hiss(.056,1280,.146,.014,{bus:this.game,to:746,pan})
        this.step=Math.max(.315,.57-Math.abs(speed)*.051)
      }
      this.step-=dt
      if (this.breath<=0 && !indoors) {
        const tired=oxygen<26 || Math.abs(speed)>3.6
        const rate=tired?.77:1
        this._hiss(0,575,1.28*rate,.031,{bus:this.game,attack:.42*rate,to:1210,q:.77})
        this._hiss(1.34*rate,880,1.91*rate,.027,{bus:this.game,attack:.36*rate,to:360,q:1.1})
        this.breath=3.8*rate
      }
    } else this.step=0
    this.breath-=dt
  }

  play(name) {
    if (!this.ctx || this.failed || this.muted) return
    const now=this.ctx.currentTime
    if(now-(this.effects.get(name)??-Infinity)<(name==='knocks'?2.35:.065)) return
    this.effects.set(name,now)
    const ping=(delay,hz,len=.35,volume=.053)=>this._tone(delay,hz,len,volume,{wet:true})
    switch (name) {
      case 'click':
        this._tone(0,1258,.079,.039,{attack:.003,to:1148})
        this._hiss(0,1500,.048,.037,{attack:.003})
        break
      case 'enter':
        ping(0,440,.216)
        ping(.078,659.26,.39)
        break
      case 'error':
        this._tone(0,246,.18,.076,{to:201,type:'triangle'})
        this._tone(.127,185,.317,.067,{to:146,type:'triangle'})
        break
      case 'solved':
        for (const [i,n] of [62,69,76,77].entries()) ping(i*.112,midi(n),i===3?1.43:.58)
        this._tone(0,146.83,1.26,.061,{attack:.107})
        break
      case 'lift':
      case 'hatch':
      case 'airlock':
      case 'platform':
      case 'railGate':
      case 'yardGate': {
        const pitch=doorPitch[name]
        // Lock pin release. The sustained motor and end stop follow the mesh.
        this._hiss(0,1860,.083,.124,{attack:.003,to:470})
        this._tone(.018,pitch*1.38,.22,.092,{attack:.004,to:pitch*.55})
        this._hiss(.076,pitch*6,.21,.103,{attack:.004,to:164})
        if(name==='airlock'||name==='platform')
          this._hiss(.044,1720,.38,.094,{attack:.032,hold:.103,to:490})
        if(pitch<100)this._tone(.109,pitch*1.6,.28,.073,{to:39,type:'triangle'})
        break
      }
      case 'gateReady':
        ping(0,659.26,.24,.033)
        break
      case 'door':
        this._hiss(0,387,.17,.172,{to:118})
        this._tone(0,98,.216,.097,{to:42})
        this._tone(.063,115,.79,.037,{type:'triangle',to:181,attack:.095,hold:.54})
        this._hiss(.097,840,.83,.085,{to:238,attack:.086,hold:.37})
        this._tone(.71,127,.233,.09,{to:53})
        this._hiss(.698,477,.23,.128,{to:154})
        break
      case 'pressure':
        this._hiss(0,1752,2.91,.147,{to:280,attack:.199,hold:.96})
        this._hiss(.148,290,2.99,.133,{to:199,attack:.45,hold:1.43})
        this._tone(.12,68,2.7,.042,{to:123,attack:.43,hold:1.37})
        break
      case 'motor':
        this._tone(0,49,.933,.083,{to:127,type:'triangle',attack:.088,hold:.384})
        this._hiss(0,284,.865,.101,{to:418})
        ping(.393,659.26,.24,.033)
        break
      case 'treasure':
        // A latch gives way, followed by an ascending glass chord.
        this._tone(0,226,.115,.061,{to:99,attack:.005})
        this._hiss(.014,1490,.134,.048,{to:380})
        for(const [i,key] of [69,76,81,85].entries()){
          const f=midi(key)
          this._tone(.069+i*.096,f,1.13,.038,{attack:.018,pan:(i-1.5)*.26,wet:true})
          this._tone(.069+i*.096,f*2.009,.48,.008,{attack:.011})
        }
        break
      case 'knocks':
        // Two human groups of three. Avoid the radio echo so players
        // can count the transients, even while the pause panel is open.
        for(const [i,at] of [0,.281,.568,1.414,1.714,1.989].entries()){
          const hit=[1,.74,.91,.95,.71,.85][i]
          const pan=i<3?-.24:-.16
          this._tone(at,171+hit*16,.259,.115*hit,{attack:.005,to:86,pan})
          this._tone(at,413,.367,.049*hit,{attack:.004,to:382,pan})
          this._hiss(at,1730,.088,.145*hit,{attack:.004,to:440,pan})
          this._tone(at+.027,73,.572,.042*hit,{attack:.033,to:66,pan:-.22})
        }
        break
      case 'quake':
        this._tone(0,70,2.36,.145,{to:33,attack:.034,hold:.81})
        this._tone(.21,104,.49,.084,{to:43,type:'triangle'})
        this._hiss(.03,190,1.78,.205,{to:60,q:1.24,hold:.32})
        this._hiss(.3,2280,1.36,.088,{to:460,pan:-.45})
        this._hiss(1.37,1120,.268,.072,{to:220})
        break
      case 'radio':
        this._hiss(0,1900,.465,.093,{to:875})
        this._hiss(.279,1200,1.68,.044,{to:1150,hold:1.15})
        for(const [delay,duration] of [[.217,.17],[.493,.17],[.822,.4],[1.425,.17]]) {
          this._tone(delay,874,duration,.039,{wet:true,hold:duration*.55,to:882})
        }
        this._hiss(1.684,952,.278,.086,{to:1623})
        break
      case 'seventh':
        this.play('knocks')
        // One more, lower and late, after the two groups of three.
        this._tone(3.37,132,.63,.135,{attack:.004,to:54,pan:.34})
        this._tone(3.37,386,.37,.068,{attack:.006,to:240,pan:.34})
        this._hiss(3.37,1250,.114,.22,{attack:.003,to:300,pan:.34})
        break
      case 'victory':
        for(const [i,key] of [38,45,50,54,57,64,66,69,74].entries()) {
          this._tone(i*.245,midi(key),7.3-i*.31,i>4?.033:.054,
            {attack:i<3?.355:.088,hold:1.69,pan:Math.sin(i*1.82)*.42,wet:true})
        }
        this._hiss(.298,640,4.7,.047,{attack:.945,to:2380})
        break
      case 'breaker':
        this._hiss(0,1860,.085,.132,{attack:.002,to:400})
        this._tone(.012,138,.39,.157,{to:51,attack:.007})
        this._tone(.08,65.4,.72,.062,{to:98,attack:.08,wet:true})
        ping(.114,523,.26,.024)
        break
      case 'bus':
        this._tone(0,63,2.63,.102,{to:126,attack:.41,wet:true})
        for(const [i,key] of [50,57,62,69].entries())ping(i*.26,midi(key),1.78,.037)
        break
      case 'crash':
        this._tone(0,121,.39,.26,{to:31,attack:.004})
        this._hiss(0,1600,.38,.22,{attack:.002,to:90})
        this._tone(.028,457,.38,.05,{to:195,wet:true})
        this._hiss(.12,607,.41,.115,{to:120})
        break
      case 'impact':
        this._tone(0,142,.38,.21,{to:45})
        this._hiss(0,850,.31,.16,{to:96})
        break
      case 'lost':
        this._tone(0,180,.73,.16,{to:38})
        this._tone(.25,790,1.53,.044,{attack:.035,hold:.65,wet:true})
        this._hiss(0,1320,.58,.13,{to:76})
        break
      case 'warning':
        for(const start of [0,.321]) {
          this._tone(start,784,.188,.064,{hold:.078})
          this._tone(start,392,.214,.033,{hold:.078})
        }
        break
    }
  }
}
