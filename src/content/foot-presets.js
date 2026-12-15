import {captureFeet} from '../extremities/foot-presets.js'

// Portable foot settings only. The recipient keeps their body, skin library,
// lighting, stance and accessories. Resting curls are previewed by Lift.
function preset({id,name,description,digits,curl,tip,detail}){
  const right={...digits,relax:{enabled:false,curl,tip}}
  const identity=captureFeet({digits:{right},look:{footDetail:{right:detail}}},'right')
  return {id,name,description,identity}
}

export const builtInFeet=[
  {
    id:'defined-instep',name:'Defined instep',
    description:'A slender instep with subtle branching veins and an outward turn at the big toe.',
    curl:[3,8,11,16,12],tip:36,
    digits:{
      toeFan:-58,toeCompliance:100,toeSideFill:72,toeGather:100,metatarsalFan:-2,ankleWidth:-7.615,
      ankleDepth:-11.173,ankleBone:2.5,forefootWidth:-13.432,forefootTaper:4,innerBall:-2.8,
      outerBall:-2,instepFullness:-1.7,archHeight:4,archWidth:-5.1,toeWebDepth:6.5,toePacking:100,
      toeJointFullness:1.4,toeSpacing:0,
      bigtoeMtp:4,bigtoeIp:4,bigtoeSpread:-1,
      indextoeMtp:0,indextoeIp:5,indextoeDip:3,indextoeSpread:-1,indextoeRoll:7,
      middletoeMtp:2,middletoeIp:6,middletoeDip:3,middletoeRoll:2.4,
      ringtoeMtp:0,ringtoeIp:3,ringtoeDip:0,ringtoeRoll:-2,
      littletoeMtp:-1.651,littletoeIp:9,littletoeDip:4,
      bigtoeLength:4,bigtoeHeading:0,bigtoeTipHeading:-18,bigtoeProminence:0.9,bigtoeRestRoll:-6,
      bigtoeWidth:4.2,bigtoeShaftWidth:1,bigtoeJointWidth:6,bigtoePulpWidth:-3,bigtoePulpBias:-4,
      bigtoeDepth:6,bigtoeTaper:1,bigtoePad:0.2,bigtoeNailLength:20,bigtoeNailWidth:-4,
      indextoeLength:1,indextoeHeading:-3,indextoeTipHeading:4,indextoeWidth:6,indextoeShaftWidth:7.8,
      indextoeJointWidth:10,indextoePulpWidth:7,indextoePulpBias:-2,indextoeDepth:12,indextoeTaper:0,
      indextoePad:0.2,indextoeNailLength:2,indextoeNailWidth:8,
      middletoeLength:8.641,middletoeHeading:-5,middletoeTipHeading:9,middletoeWidth:12,
      middletoeShaftWidth:5.6,middletoeJointWidth:7.8,middletoePulpWidth:6,middletoePulpBias:-1.4,
      middletoeDepth:14,middletoeTaper:-4,middletoePad:0.3,middletoeNailLength:-5,middletoeNailWidth:-8,
      ringtoeLength:4.448,ringtoeHeading:0,ringtoeTipHeading:1,ringtoeWidth:12,ringtoeShaftWidth:8,
      ringtoeJointWidth:1,ringtoePulpWidth:7,ringtoePulpBias:-5,ringtoeDepth:11,ringtoeTaper:-4,
      ringtoePad:0.2,ringtoeNailLength:-6,ringtoeNailWidth:-8,
      littletoeLength:4.119,littletoeHeading:-3.604,littletoeTipHeading:0,littletoeWidth:12,
      littletoeShaftWidth:1,littletoeJointWidth:3,littletoePulpWidth:9.014,littletoePulpBias:-4,
      littletoeDepth:16,littletoeTaper:-4,littletoePad:0.2,littletoeNailLength:-9,littletoeNailWidth:-8,
      toePlates:100,toePlateTint:24,toePlateRed:255,toePlateGreen:241,toePlateBlue:241,
      toePlateGloss:-17,toePlateFold:17,
      bigtoeNailEdge:0.23,bigtoeNailArch:0,bigtoeNailCurve:12,bigtoeNailThickness:-0.08,
      bigtoeNailCorners:-13,bigtoeNailTilt:11,bigtoeNailPolish:21,
      indextoeNailEdge:0.11,indextoeNailThickness:-0.1,indextoeNailCorners:18,indextoeNailTilt:2,
      indextoeNailPolish:-9,
      middletoeNailEdge:-0.3,middletoeNailThickness:-0.1,middletoeNailCorners:20,
      middletoeNailPolish:-10,
      ringtoeNailEdge:-0.3,ringtoeNailThickness:-0.1,ringtoeNailCorners:20,ringtoeNailPolish:-9,
      littletoeNailEdge:-0.4,littletoeNailThickness:-0.1,littletoeNailCorners:28
    },
    detail:{
      tendon:150,tendonFlex:68,muscle:45,bone:75,cushion:4,achilles:94,toeExtensors:98,tendonLight:94,
      outerSweep:119,ankleHollow:62,ankleRidge:100,medialWarmth:54,outerFlush:23,veins:116,width:94,
      trunk:14,arch:2,pattern:34,branches:119,veinRelief:67,veinColor:39,lightness:-32,saturation:-9,
      warmth:41,tipWarmth:56,knuckleWarmth:34,cuticleWarmth:70,soleWarmth:8,nailOcclusion:90,pigment:58,
      matte:46,rose:46,wrinkles:96,roughness:63,pressure:84,recovery:0.8
    }
  },
  {
    id:'soft-porcelain',name:'Soft Porcelain',
    description:'A longer second toe with three curled outer toes and soft pink nail beds.',
    curl:[2,6,28,32,18],tip:57,
    digits:{
      toeFan:-58,toeCompliance:100,toeSideFill:58.56,toeGather:100,metatarsalFan:-2,
      ankleWidth:-4.678828254183405,forefootWidth:-10.188361883875718,forefootTaper:0.8,
      innerBall:1.8000000000000003,outerBall:1.7,instepFullness:0,archHeight:2,archWidth:-4.9,
      toeWebDepth:3.8,toePacking:100,toeJointFullness:1.7,toeSpacing:0,toePlates:100,toePlateGloss:-37,
      toePlateFold:-32,toePlateRed:173,toePlateGreen:121,toePlateBlue:125,toePlateTint:39,
      bigtoeMtp:3.119191579373042,bigtoeIp:0,bigtoeLength:14.056640985356811,
      bigtoeHeading:5.606057019517421,bigtoeProminence:-1.5,bigtoeRestRoll:4,bigtoeWidth:5,
      bigtoeShaftWidth:0,bigtoeJointWidth:3,bigtoePulpWidth:4.8123667331529205,bigtoePulpBias:1,
      bigtoeDepth:10,bigtoeTaper:0,bigtoePad:0.2,bigtoeNailLength:7.119999999999999,bigtoeNailWidth:12,
      bigtoeNailEdge:-0.45000000000000007,bigtoeNailThickness:-0.15,bigtoeNailCorners:20,
      indextoeMtp:-1.4051867775317097,indextoeIp:3.44,indextoeDip:3,indextoeLength:3.4380556518921948,
      indextoeHeading:0.3648750249412869,indextoeWidth:5,indextoeShaftWidth:2,indextoeJointWidth:4,
      indextoePulpWidth:2.4614599222778932,indextoePulpBias:-1,indextoeDepth:12,indextoeTaper:0,
      indextoePad:0.4,indextoeNailLength:1.04,indextoeNailWidth:3,indextoeNailEdge:-0.35,
      indextoeNailThickness:-0.1,indextoeNailCorners:25,
      middletoeMtp:-3.18519118849259,middletoeIp:34,middletoeDip:18,middletoeLength:6.403652561258206,
      middletoeHeading:1.138061649471972,middletoeWidth:11,middletoeShaftWidth:3.12,middletoeJointWidth:6,
      middletoePulpWidth:4.818639294395055,middletoePulpBias:-2,middletoeDepth:14,middletoeTaper:-4,
      middletoePad:0.3,middletoeNailLength:-12,middletoeNailWidth:-10,middletoeNailEdge:-0.5,
      middletoeNailThickness:-0.1,middletoeNailCorners:30,
      ringtoeMtp:3.319088943559472,ringtoeIp:37,ringtoeDip:21,ringtoeLength:12.532876261584512,
      ringtoeHeading:-1.4529957677540686,ringtoeWidth:12,ringtoeShaftWidth:3,ringtoeJointWidth:6,
      ringtoePulpWidth:3.581131775678304,ringtoePulpBias:-2,ringtoeDepth:16,ringtoeTaper:-4,ringtoePad:0.3,
      ringtoeNailLength:-12,ringtoeNailWidth:-12,ringtoeNailEdge:-0.5,ringtoeNailThickness:-0.1,
      ringtoeNailCorners:32,
      littletoeMtp:-3.9269884820723595,littletoeIp:29,littletoeDip:20,littletoeLength:-10.007120848878708,
      littletoeHeading:-4.939650328113113,littletoeWidth:12,littletoeShaftWidth:2,littletoeJointWidth:4,
      littletoePulpWidth:10.098057149067307,littletoePulpBias:-4,littletoeDepth:16,littletoeTaper:-4,
      littletoePad:0.1,littletoeNailLength:-13,littletoeNailWidth:-12,littletoeNailEdge:-0.5,
      littletoeNailThickness:-0.1,littletoeNailCorners:38
    },
    detail:{
      tendon:110,tendonFlex:54,muscle:74,bone:43,achilles:48,veins:68,width:86,trunk:7,arch:4,pattern:67,
      branches:58,veinRelief:72,veinColor:52,lightness:-7,saturation:-46,warmth:32,tipWarmth:70,
      knuckleWarmth:51,soleWarmth:-20,pigment:126,wrinkles:61,roughness:84,pressure:69,recovery:0.6,
      cushion:45,cuticleWarmth:50
    }
  },
  {
    id:'forefoot-contact',name:'Forefoot contact',
    description:'Rounded pads, warm joints and close-set toes under load.',
    curl:[5,10,12,14,11],tip:32,
    digits:{
      toeFan:-58,toeCompliance:100,toeSideFill:92,toeGather:100,metatarsalFan:-2,padCompression:48,
      ankleWidth:-10.689882213955762,ankleDepth:7,forefootWidth:-12.2019334294691,forefootTaper:3,
      innerBall:-1.4,outerBall:0.1,instepFullness:1.7,ballDepth:9,heelWidth:8,archHeight:3,archWidth:6,
      toeWebDepth:6.8,toePacking:100,toeJointFullness:1.1,toeSpacing:0,toePlates:100,toePlateGloss:-18,
      toePlateFold:-25,toePlateRed:218,toePlateGreen:180,toePlateBlue:168,toePlateTint:30,
      bigtoeMtp:-6.341905889648155,bigtoeIp:10,bigtoeLength:15.785260196319257,bigtoeHeading:4,
      bigtoeProminence:-0.2,bigtoeRestRoll:0,bigtoeWidth:4,bigtoeShaftWidth:2,bigtoeJointWidth:4,
      bigtoePulpWidth:10.151391575562958,bigtoePulpBias:1,bigtoeDepth:10,bigtoeTaper:0,bigtoePad:0.5,
      bigtoeNailLength:-16,bigtoeNailWidth:2,bigtoeNailEdge:-0.55,bigtoeNailThickness:-0.15,
      bigtoeNailCorners:35,
      indextoeMtp:1.5601534096852956,indextoeIp:12,indextoeDip:2,indextoeRoll:4,indextoeLength:5,
      indextoeHeading:5,indextoeWidth:4,indextoeShaftWidth:16,indextoeJointWidth:16,indextoePulpWidth:19,
      indextoePulpBias:3,indextoeDepth:15,indextoeTaper:0,indextoePad:0.5,indextoeNailLength:-4,
      indextoeNailWidth:-6,indextoeNailEdge:-0.45000000000000007,indextoeNailThickness:-0.1,
      indextoeNailCorners:34,
      middletoeMtp:3.165797047705773,middletoeIp:16,middletoeDip:3,middletoeLength:4.735227649275932,
      middletoeHeading:-2,middletoeWidth:5,middletoeShaftWidth:22,middletoeJointWidth:20,
      middletoePulpWidth:19,middletoePulpBias:-2,middletoeDepth:14,middletoeTaper:-4,middletoePad:0.6,
      middletoeNailLength:-6,middletoeNailWidth:-6,middletoeNailEdge:-0.2,middletoeNailThickness:-0.1,
      middletoeNailCorners:35,
      ringtoeMtp:4,ringtoeIp:17,ringtoeDip:3,ringtoeRoll:-2,ringtoeLength:-7.5667273949014415,
      ringtoeHeading:-4,ringtoeWidth:4,ringtoeShaftWidth:11,ringtoeJointWidth:15,ringtoePulpWidth:20,
      ringtoePulpBias:-2,ringtoeDepth:14,ringtoeTaper:-4,ringtoePad:0.6,ringtoeNailLength:-8,
      ringtoeNailWidth:-7,ringtoeNailEdge:-0.35,ringtoeNailThickness:-0.1,ringtoeNailCorners:36,
      littletoeMtp:-2,littletoeIp:22,littletoeDip:2,littletoeRoll:-4,littletoeLength:-8,littletoeHeading:-4,
      littletoeWidth:8,littletoeShaftWidth:0,littletoeJointWidth:4,littletoePulpWidth:19.812573160312432,
      littletoePulpBias:-4,littletoeDepth:16,littletoeTaper:-4,littletoePad:0.4,littletoeNailLength:-8,
      littletoeNailWidth:-5,littletoeNailEdge:-0.45000000000000007,littletoeNailThickness:-0.1,
      littletoeNailCorners:37
    },
    detail:{
      tendon:54,tendonFlex:16,muscle:90,bone:63,achilles:52,veins:45,width:84,trunk:-3,arch:3,pattern:100,
      branches:64,veinRelief:33,veinColor:37,lightness:4,saturation:-30,warmth:70,tipWarmth:76,
      knuckleWarmth:46,soleWarmth:42,pigment:132,wrinkles:78,roughness:71,pressure:99,recovery:0.88,
      cushion:65,cuticleWarmth:25
    }
  }
].map(preset)
