import {footVeinGLSL} from './foot-veins.js'
// Coordinates stay on the welded skin through contact deformation and UV
// expansion. These vectors are zero on old projects and outside the feet.
export const footSkinGLSL=`
varying vec4 vFootField,vFootVein;
varying vec2 vFootRelief;
float footGauss(float x){return exp(-x*x);}
${footVeinGLSL}
float footRidge(vec2 q,float root,float head,float endZ){
  float t=clamp((q.y-38.)/(endZ-38.),0.,1.);
  float dx=q.x-mix(root,head,t)-3.*sin(t*3.14159);
  return (footGauss(dx/3.1)-.32*footGauss(dx/6.6))*(1.-smoothstep(endZ-7.,endZ+16.,q.y));
}
void footSkin(inout SkinSample s,vec3 p){
  vec3 q=1000.*vec3(abs(p.x),p.yz);
  float pixel=length(fwidth(q))*.55;
  if(p.y>.205||dot(abs(vFootField)+abs(vFootVein),vec4(1.))+vFootRelief.x<.0001)return;
  float x=q.x,y=q.y,z=q.z;
  float fleck=sin(.161*x+.099*y+.18*z)*sin(.119*z-.131*x+.182*y);
  float mottling=.5*fleck+.32*sin(.43*x+.57*y+.41*z)*sin(.48*z-.31*x)
    +.18*sin(1.2*x+1.67*z+.32*y)*(1.-smoothstep(.8,2.,pixel));
  float warm=clamp(vFootField.x,-1.4,1.65);
  s.pigment*=1.+max(warm,0.)*vec3(.071,-.204,-.164)+min(warm,0.)*vec3(-.02,-.145,-.097);
  s.pigment*=1.+mottling*vFootField.y*vec3(.076,.108,.112);
  float plantar=1.-smoothstep(3.,18.,y);
  s.rough=clamp(s.rough+vFootField.w*(.123*plantar-.052+.052*fleck),.1,.96);
  if(vFootVein.w>.001&&pixel<5.){
    vec2 vessel=footVessels(q,vFootVein.xyz,sign(p.x),pixel);
    vessel*=vFootVein.w*(1.-smoothstep(2.,5.,pixel));
    s.pigment*=1.-vessel.x*vec3(.196,.062,.048);
    s.height+=vessel.y*4.68;
  }
  if(vFootRelief.x>.001){
    float ridges=1.25*footRidge(q.xz,119.,137.,152.)+footRidge(q.xz,125.,157.,145.)
      +footRidge(q.xz,131.,176.,135.)+.84*footRidge(q.xz,137.,191.,124.)
      +.72*footRidge(q.xz,143.,203.,111.);
    float height=vFootRelief.x*ridges*(.9+.12*fleck);
    s.height+=5.6*height;
    s.pigment*=1.+.063*height;
  }
  if(vFootRelief.y>.001){
    // As the heel lifts, successive shallow folds fan from the outer
    // metatarsal toward the dorsal surface. Keep each valley short.
    float distanceToJoint=z+.04*(x-188.)+.28*(y-24.)-106.;
    float edge=smoothstep(161.,198.,x)*smoothstep(5.,15.,y)*(1.-smoothstep(31.,49.,y));
    float envelope=footGauss(distanceToJoint/18.)*edge;
    float wave=distanceToJoint*.94+.006*distanceToJoint*distanceToJoint+.51*sin(.17*y+.06*x)+.26*fleck+.42*sin(.38*z+.28*y);
    float wrinkle=pow(.5+.5*cos(wave),3.);
    float bank=.5+.5*sin(wave);
    float gain=envelope*vFootRelief.y*(1.-smoothstep(1.4,3.3,pixel))*(.87+.22*fleck+.16*sin(.41*z+.31*x));
    s.height+=gain*(3.45*bank-6.95*wrinkle);
    s.pigment*=1.+gain*(.085*bank-.34*wrinkle);
  }
  // Transverse toe folds and oblique instep lines flare under compression.
  float along=z+.36*(x-145.)+.0031*(x-146.)*(x-146.);
  float toes=footGauss((along-177.)/9.)+.73*footGauss((along-149.)/11.);
  float instep=footGauss((z+.33*x-.35*y-111.)/24.)*smoothstep(17.,38.,y);
  float heel=footGauss((z+44.)/12.)*footGauss((y-23.)/18.);
  float coord=mix(along-.27*y,y+.11*x,smoothstep(.1,.5,heel));
  float w=1.54*coord+.68*sin(.36*coord+.09*x)+.86*sin(.15*x+.11*y)+.48*fleck;
  float valley=pow(max(0.,.5+.5*cos(w)),6.);
  float line=vFootField.z*(toes+.72*instep+.42*heel)*(1.-smoothstep(.68,2.35,pixel))*(.72+.28*fleck);
  s.height+=line*(.27*sin(w)-2.03*valley);
  s.pigment*=1.-min(.36,.117*line*valley);
}
`
