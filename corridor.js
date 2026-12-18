// Installation centres on the corridor liners, in station-local metres.
// The screen faces local +Z. The Ice Well uses the short return wall west
// of the damaged passage, opposite the oxygen cabinet.
const mounts={
  power:[2.84,-6.25,-Math.PI/2],
  relay:[2.72,-2.50,-Math.PI/2],
  control:[-4.20,-2.17,Math.PI/2],
  clock:[-4.90,-2.62,Math.PI/2],
  ice:[4.01,-4.36,Math.PI],
  seismic:[3.29,-3.73,-Math.PI/2],
  pump:[-4.59,-3.09,Math.PI/2],
  refuge:[3.86,-4.23,-Math.PI/2]
}
export function panelAt(type){
  return [...mounts[type]]
}
