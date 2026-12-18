// Full-stroke times in seconds. Keep the saved motor position linear so
// reversing a door or loading a partial stroke never changes its position.
export const doorTime={airlock:1.7,hatch:1.8,lift:3.8,yardGate:3.6,railGate:5,platform:2.5}

export function advanceDoor(progress,dt,seconds,opening=true){
  const next=progress+(opening?dt:-dt)/seconds
  return next>1-1e-9?1:next<1e-9?0:next
}

export function doorTravel(progress){
  const f=Math.max(0,Math.min(1,progress))
  return f*f*(3-2*f)
}

// Modulate amber over a 1.35 Hz cycle, keeping a dim filament visible.
// Sampling the motor instead of a wall clock freezes the pulse on pause.
export function warningColor(progress,seconds){
  const pulse=.5+.5*Math.cos(progress*seconds*1.35*2*Math.PI)
  const red=Math.round(143+112*pulse),green=Math.round(104+121*pulse)
  return (red<<16)|(green<<8)|Math.round(12+43*pulse)
}

// All beacons in a basin share one emergency pulse, including the rover
// compounds. Door motion can temporarily override the local gate lamps.
export function wallLight(color,powered,restarted,time){
  color.setHex(!powered?0:restarted?0x4bc9ff:0xff3624)
  if(powered&&!restarted)color.multiplyScalar(.57+.43*Math.cos(time*2*Math.PI))
}
