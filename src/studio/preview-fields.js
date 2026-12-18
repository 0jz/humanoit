// Shared by the viewport, renderer uniforms and project validation.
export const percent=(id,label,initial=50,max=100,min=0)=>({id,label,type:'number',min,max,step:1,unit:'%',default:initial})
export const color=(id,label,value)=>({id,label,type:'color',default:value})
export const toggle=(id,label,value)=>({id,label,type:'boolean',default:value})

export const realisticFields=[
  {id:'exposure',label:'Exposure offset',type:'number',min:-2,max:2,step:.05,default:0,unit:'EV'},
  percent('key','Key light',100,200),percent('fill','Fill light',100,200),
  percent('ambient','Ambient light',100,200),percent('edge','Rim and back lights',100,200)
]

const angle=(id,label,initial,min,max)=>({id,label,type:'number',min,max,step:1,unit:'°',default:initial})
export const animeFields=[
  angle('azimuth','Light direction',-14,-180,180),angle('elevation','Light height',45,-30,90),
  percent('shadow','Shadow strength'),percent('bands','Shadow bands'),percent('softness','Edge softness'),
  percent('warmth','Shadow warmth'),{...percent('faceLight','Face shading'),requiresAnimeFace:true},
  percent('relief','Back shading'),
  percent('highlight','Highlights'),percent('ink','Line weight'),percent('detailInk','Inner lines'),
  percent('surfaceDetail','Fabric texture',0)
]
