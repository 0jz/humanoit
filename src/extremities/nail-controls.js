// Plate geometry is opt-in so older projects keep their original nail beds.
export function addNailControls({shape,feet,toes,labels,digitControls}){
  const start=digitControls.length
  shape(feet,'Nails','toePlates','Raised nail plates',0,100,'%',100)
  // A zero amount inherits the project's nail polish. Store sRGB bytes
  // with the plate to avoid recoloring fingers or the opposite foot.
  shape(feet,'Nails','toePlateTint','Local polish',0,100)
  for(const channel of ['Red','Green','Blue'])
    shape(feet,'Nails','toePlate'+channel,channel,0,255,'sRGB',1)
  shape(feet,'Nails','toePlateGloss','Clearcoat gloss',-50,50)
  shape(feet,'Nails','toePlateFold','Cuticle and folds',-100,100)
  shape(feet,'Nails','toePlateContact','Sidewall definition',0,100)
  shape(feet,'Nails','toePlateTranslucency','Free edge translucency',0,100)
  shape(feet,'Nails','toePlateIvory','Free edge warmth',0,100)
  shape(feet,'Nails','toePlateSatin','Highlight softness',0,100)
  for(const [i,id] of toes.entries()){
    const group=labels[i+5]
    shape(feet,group,id+'NailLateral','Nail toward little toe',-2,2,'mm',.1)
    shape(feet,group,id+'NailAxial','Nail toward tip',-2,2,'mm',.1)
    shape(feet,group,id+'NailInset','Nail side margin',0,.8,'mm',.05)
    shape(feet,group,id+'NailSeat','Nail bed depth',0,100)
    shape(feet,group,id+'NailEdge','Free edge',-.6,3,'mm',.1)
    shape(feet,group,id+'NailBand','Pale edge width',-1,1.3,'mm',.05)
    shape(feet,group,id+'NailBandTilt','Pale edge toward little toe',-26,26,'°',.5)
    shape(feet,group,id+'NailArch','Transverse arch',-60,80)
    shape(feet,group,id+'NailCurve','Lengthwise arch',-70,80)
    shape(feet,group,id+'NailThickness','Plate thickness',-.2,.5,'mm',.05)
    shape(feet,group,id+'NailCorners','Corner rounding',-50,70)
    shape(feet,group,id+'NailTilt','Nail tilt',-12,12,'°')
    shape(feet,group,id+'NailPolish','Polish intensity',-100,100)
  }
  for(const c of digitControls.slice(start))c.plate=true
}
