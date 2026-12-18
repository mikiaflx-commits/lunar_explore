// Station, train, navigation and terrain coordinates use metres, Y up.
// The train alone can cross the unpressurized gap between the two basins.
export const radius=365
export const eastX=1400
export const trackZ=96
export const stops=[140,eastX-140]
export const railLength=stops[1]-stops[0]
const wallX=Math.sqrt(radius**2-trackZ**2)+2.87
export const gateXs=[wallX,eastX-wallX]

export function zoneAt(x,z) {
  if(x*x+z*z<=radius*radius)return 0
  return (x-eastX)**2+z*z<=radius*radius?1:-1
}

export function zoneClear(x,z,margin=0) {
  const r=radius-margin
  return r>=0 && Math.min(x*x,(x-eastX)**2)+z*z<=r*r
}
