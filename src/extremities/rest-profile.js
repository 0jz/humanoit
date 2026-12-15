// Resting movement belongs to the character, separate from a keyed pose.
// The lift tool previews the same defaults before opting into clip motion.
export function restProfile(digits,side){
  const p=digits?.[side]?.relax
  const limit=(v,lo,hi,fallback)=>Number.isFinite(v)?Math.max(lo,Math.min(hi,v)):fallback
  return {
    enabled:p?.enabled===true,
    curl:[4,16,24,28,14].map((v,i)=>limit(p?.curl?.[i],-20,i===4?37:42,v)),
    tip:limit(p?.tip,0,100,45)
  }
}
