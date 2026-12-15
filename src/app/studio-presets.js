// Keep the saved ID stable. The launcher reads this without loading either rig.
export const names=Object.freeze({asian:'Petite'})
export const order=Object.freeze(Object.keys(names))
export const presetsFor=engine=>engine==='epic'?order:[]
export const defaultPresetFor=engine=>presetsFor(engine)[0]
export const engines={epic:'MetaHuman',momentum:'Momentum'}
