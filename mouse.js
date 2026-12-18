// Pointer lock belongs to the 3D view. Menus, the film and the antenna
// still need an ordinary cursor, including on a laptop with a touchscreen.
export function mouseLook(world,g,look){
  let mouse=matchMedia('(pointer:fine)').matches
  let pending=false,x,y
  const locked=()=>document.pointerLockElement===world
  const released=()=>world.classList.contains('released')
  const playing=()=>mouse&&!g.menu&&g.slot!==null&&!released()&&!document.hidden&&document.hasFocus()
  function resetPosition(){x=y=undefined}
  function settled(){pending=false}
  function capture(){
    if(pending||document.pointerLockElement||!playing()||!world.requestPointerLock)return
    pending=true
    // Some browsers report errors only by event. A long cinematic may
    // outlive the initial user gesture, so the next game key can retry.
    // A second menu can open and close before pointerlockchange is delivered.
    // Clear the request as soon as the browser resolves it in either direction.
    try{world.requestPointerLock()?.then(settled,settled)}catch{settled()}
  }
  function resume(){
    world.classList.remove('released')
    // Closing a dialog can immediately open another one or start the film.
    // Check the final state while still in the initiating user gesture.
    queueMicrotask(capture)
  }
  function toggle(){
    if(released()){resume();return}
    world.classList.add('released')
    if(locked())document.exitPointerLock()
  }
  document.addEventListener('pointerdown',e=>{
    mouse=e.pointerType==='mouse'
    if(!mouse&&locked())document.exitPointerLock()
  },true)
  document.addEventListener('pointerlockerror',settled)
  document.addEventListener('pointerlockchange',()=>{
    pending=false
    if(locked()&&!playing())document.exitPointerLock()
  })
  document.addEventListener('mouseleave',resetPosition)
  window.addEventListener('blur',resetPosition)
  document.addEventListener('mousemove',e=>{
    if(e.sourceCapabilities?.firesTouchEvents)return
    let dx=e.movementX,dy=e.movementY
    // Chrome can report zero delta on the first movement after release.
    // During lock the client position stays at the point of capture.
    if(!locked()&&!dx&&!dy&&x!=null){dx=e.clientX-x;dy=e.clientY-y}
    x=e.clientX;y=e.clientY
    look(dx,dy,.0036)
  })
  return {capture,resume,toggle}
}
