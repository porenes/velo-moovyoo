// Décor 3D réaliste en WebGL2, sans dépendance : relief calculé, soleil, ombres portées, brume, eau et végétation.
import { PLANTS, seeded } from './plantes.js';
import { sceneAt, NAMES } from './scene.js';
const lin = h => [1, 3, 5].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2)), nrm = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
const rnd = n => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); return ((x ^ x >>> 16) >>> 0) / 4294967296; };
// plants : [peinture, proportion, hauteur mini, hauteur maxi en mètres]
const BASE = { sun: [.5, .55, .62], sunCol: '#ffedcf', sunK: 3.1, top: '#2f6fb8', hor: '#bcd6e6', amb: .62, g1: '#4d6b2b', g2: '#6f8440', rock: '#77716a', amp: 7, mount: 0, fog: .0021, wave: 1, snow: 1e4, clouds: .5, ridge: .07, ridgeCol: '#6d8594', dens: .5, slots: 3, houses: 0, tufts: 1, flags: [0, 0, 0, 0] };
const T = {
  foret: { ...BASE, g1: '#33471d', g2: '#56652f', hor: '#c9dccf', fog: .0036, sun: [.62, .5, .45], clouds: .42, dens: .93, slots: 5, amp: 9, plants: [['oak', .38, 10, 17], ['birch', .17, 9, 14], ['pine', .3, 13, 22], ['bush', .15, 1.6, 3]], grass: [['grass', .93, .3, .7], ['wild', .07, .35, .7]] },
  montagne: { ...BASE, g1: '#4f7030', g2: '#7a9147', mount: 190, ridge: .2, ridgeCol: '#8296a8', snow: 74, amp: 11, fog: .0013, dens: .42, slots: 5, houses: .035, roof: 1, plants: [['spruce', .74, 9, 18], ['rock', .14, .8, 2.6], ['bush', .12, 1, 2]], grass: [['grass', .86, .2, .45], ['wild', .14, .25, .5]] },
  desert: { ...BASE, sun: [-.55, .3, .72], sunCol: '#ffc98a', sunK: 3.4, top: '#4a7fb5', hor: '#f0cfa2', g1: '#a5713f', g2: '#c79560', rock: '#96502f', mount: 95, ridge: .09, ridgeCol: '#a9705a', amp: 5, fog: .0014, clouds: .16, dens: .2, slots: 4, plants: [['cactus', .4, 3.5, 7], ['redrock', .3, .7, 3], ['dry', .3, .7, 1.5]], grass: [['straw', 1, .25, .5]], tufts: .22, flags: [0, 1, 0, 0] },
  mer: { ...BASE, sun: [-.42, .38, .8], sunCol: '#fff0d2', top: '#1f6cc0', hor: '#c3e2f0', g1: '#b99d69', g2: '#d3bb88', rock: '#a3947b', amp: 5, wave: .12, mount: 26, ridge: .025, ridgeCol: '#7f9aa8', fog: .0011, clouds: .4, dens: .34, slots: 3, plants: [['palm', .62, 8, 13], ['bush', .22, 1.2, 2.6], ['rock', .16, .5, 1.4]], grass: [['straw', .7, .3, .7], ['grass', .3, .3, .6]], tufts: .5, flags: [1, 0, 0, 0] },
  provence: { ...BASE, sun: [.6, .36, .66], sunCol: '#ffd9a0', sunK: 3.3, top: '#3a7cc4', hor: '#eadfc6', g1: '#8b7843', g2: '#ab9658', amp: 4, mount: 48, ridge: .08, ridgeCol: '#8f90ac', fog: .0015, clouds: .26, dens: .28, slots: 4, houses: .025, roof: 0, plants: [['cypress', .46, 8, 14], ['olive', .36, 3, 5], ['dry', .18, .8, 1.6]], grass: [['lavender', .5, .5, .8], ['straw', .5, .3, .7]], flags: [0, 0, 1, 0] },
  neige: { ...BASE, sun: [.55, .42, .7], sunCol: '#ffe8d2', sunK: 3.6, top: '#6c93bb', hor: '#dde6ee', amb: 1.05, g1: '#d5dfe9', g2: '#eef3f8', rock: '#6f7780', amp: 9, mount: 150, ridge: .17, ridgeCol: '#a9b9c9', snow: -100, fog: .0026, clouds: .5, dens: .46, slots: 5, houses: .03, roof: 2, plants: [['snowpine', .86, 9, 18], ['snowbush', .14, .8, 1.8]], grass: [['snowgrass', 1, .25, .5]], tufts: .2 },
  ville: { ...BASE, sun: [-.4, .5, .7], sunCol: '#7f93c8', sunK: .22, top: '#04060f', hor: '#2a2440', amb: .13, g1: '#3b3d42', g2: '#48494e', rock: '#3b3d42', amp: .4, wave: .25, ridge: 0, fog: .0042, clouds: .3, dens: .3, slots: 1, plants: [['oak', 1, 5, 7]], grass: [['grass', 1, .2, .3]], tufts: 0, flags: [0, 0, 0, 1] },
  lune: { ...BASE, sun: [-.6, .24, .62], sunCol: '#fffaf0', sunK: 4.2, top: '#000000', hor: '#000000', amb: .035, g1: '#6f6e6c', g2: '#8b8a87', rock: '#7c7b78', amp: 7, mount: 75, ridge: .06, ridgeCol: '#55544f', fog: 0, clouds: 0, dens: .24, slots: 4, plants: [['moonrock', 1, .4, 2.6]], grass: [['straw', 1, .1, .1]], tufts: 0, flags: [0, 0, 0, 2] },
};
const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uN; uniform vec3 uCam, uSun, uSunCol, uTop, uHor; uniform mat3 uR; uniform vec4 uP, uK, uF; uniform float uTime, uAmb, uFog, uSnow, uFade;
// uP : focale x, focale y, dcy, ampleur ; uK : montagnes, vagues de route, nuages, crête ; uF : mer, mesas, lavande, nuit (1) ou lune (2)
float vn(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); ivec2 a=ivec2(i)&255,b=(a+1)&255; return mix(mix(texelFetch(uN,a,0).r,texelFetch(uN,ivec2(b.x,a.y),0).r,f.x),mix(texelFetch(uN,ivec2(a.x,b.y),0).r,texelFetch(uN,b,0).r,f.x),f.y); }
float fb(vec2 p){ return vn(p)*.52+vn(p*2.03+17.)*.27+vn(p*4.1+5.)*.14+vn(p*8.3+31.)*.07; }
float C(float z){ return 34.*sin(z/150.)+8.*sin(z/61.); }
float E(float z){ return uK.y*(5.*sin(z/170.+1.)+1.6*sin(z/67.)); }
float hgt(float l,float z){ float a=abs(l),h=E(z)-.05*smoothstep(3.,3.6,a); vec2 p=vec2(l,z);
 h+=smoothstep(4.,24.,a)*(fb(p*.022)-.42)*uP.w*1.6+smoothstep(3.6,8.,a)*(vn(p*.35)-.5)*.35*min(1.,uP.w);
 float far=smoothstep(34.,240.,a);
 if(uF.y>.5) h+=smoothstep(.5,.56,vn(p*.011+3.))*smoothstep(26.,60.,a)*uK.x*(.45+.55*vn(p*.006))*(.94+.12*vn(p*.09));
 else { float r=1.-abs(2.*fb(p*.0052+9.)-1.); h+=far*r*r*uK.x+far*(fb(p*.03)-.5)*uK.x*.16; }
 if(uF.w>1.5){ for(int k=0;k<2;k++){ float s=k==0?26.:11.; vec2 q=p/s,i=floor(q),o=vec2(vn(i*7.3+1.),vn(i*5.1+40.))*.5+.25; float d=length(q-i-o)/.24; h+=smoothstep(6.,12.,a)*s*.05*(smoothstep(1.5,1.,d)*smoothstep(.6,1.,d)-smoothstep(1.,.3,d)*.9); } }
 if(uF.x>.5&&l<0.) h=mix(h,-3.2,smoothstep(8.,17.,-l));
 return h; }
vec4 proj(vec3 w){ vec3 r=uR*(w-uCam); return vec4(r.x*uP.x,r.y*uP.y+r.z*uP.z,(r.z*1600.3-960.)/1599.7,r.z); }
vec3 sky0(vec3 d){ float y=max(d.y,0.),s=max(dot(d,uSun),0.); vec3 c=mix(uHor,uTop,1.-exp(-y*3.6)); return c+uSunCol*(pow(s,10.)*.13+pow(s,64.)*.16+pow(s,900.)*.7)*(uF.w>1.5?0.:1.); }
vec3 haze(vec3 c,vec3 w){ vec3 v=w-uCam; float d=length(v); if(uFog<=0.) return c; vec3 dir=v/d; dir.y=max(dir.y,.015)*.4; return mix(sky0(normalize(dir)),c,exp(-pow(d*uFog,1.35))); }
vec3 done(vec3 c){ c=max(mix(vec3(dot(c,vec3(.25,.65,.1))),c,.8),0.)*.6; c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); return pow(clamp(c,0.,1.),vec3(1./2.2))*uFade; }
float lampLight(vec2 lz){ float q=abs(fract(lz.y/30.)-.5)*30.; float a=abs(abs(lz.x)-3.); return uF.w>.5&&uF.w<1.5?exp(-(q*q*.022+a*a*.05)):0.; }
`;
const SKY = [`${COMMON} out vec2 v; void main(){ v=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); gl_Position=vec4(v,.99999,1.); }`,
`${COMMON} in vec2 v; out vec4 o; uniform vec3 uRidge;
void main(){ vec3 d=normalize(transpose(uR)*vec3(v.x/uP.x,(v.y-uP.z)/uP.y,1.)); vec3 c=sky0(d); float s=max(dot(d,uSun),0.);
 if(uF.w>.5){ vec2 g=vec2(atan(d.x,d.z),d.y)*150.; vec2 i=floor(g); float r=vn(i*3.7+11.); if(r>.86) c+=smoothstep(.35,.0,length(g-i-.5))*(r-.8)*5.*smoothstep(0.,.12,d.y); }
 if(uF.w>1.5){ vec3 e=normalize(vec3(.32,.34,.9)); float a=dot(d,e); if(a>.9955){ vec3 n=(d-e*a)/.095; n-=e*sqrt(max(0.,1.-dot(n,n))); float l=max(0.,dot(n,uSun*vec3(1.,1.,-1.))); float land=smoothstep(.5,.56,fb(n.xy*3.+4.)),cl=smoothstep(.5,.7,fb(n.xy*5.+20.)); c=mix(mix(vec3(.02,.09,.3),vec3(.1,.17,.05),land),vec3(.8),cl)*(l*1.5+.03); } c+=vec3(1.,.98,.92)*(smoothstep(.99988,.99994,s)*30.+pow(s,1500.)*.8); }
 else { c+=uSunCol*smoothstep(.9998,.99992,s)*(uF.w>.5?0.:16.);
  if(d.y>.0&&uK.z>0.){ vec2 p=d.xz/(d.y+.09)*1.25+vec2(uTime*.012,0.)+vec2(0.,uCam.z*.0004); float f=fb(p),g=fb(p+uSun.xz*.22),w=smoothstep(.62-uK.z*.34,.9-uK.z*.28,f+.12*fb(p*4.)); vec3 lit=mix(uHor*.62+uTop*.12,uSunCol*.98+uHor*.2,clamp(.55+(f-g)*4.,0.,1.)); if(uF.w>.5) lit=uHor*.8; c=mix(c,lit,w*smoothstep(.0,.16,d.y)*.92); } }
 if(uK.w>0.){ float z=atan(d.x,d.z); for(int k=0;k<3;k++){ float q=float(k),h=uK.w*(1.-q*.27)*(.25+.95*fb(vec2(z*(5.+q*4.)+q*37.,q*9.+2.)))-.004; float m=smoothstep(h+.0016,h-.0016,d.y); vec3 r=uRidge*(uSunCol*.4+uHor*.5)*(1.-q*.22); float n=fb(vec2(z*48.,d.y*150.+q*8.)); r*=.78+n*.5; if(uSnow<200.) r=mix(r,vec3(.86,.9,.96)*(.62+n*.5),smoothstep(h*.42,h*.8,d.y+(n-.5)*uK.w*.35)*(k<2?1.:.35)); if(uF.w<1.5) r=mix(r,sky0(vec3(d.x,.02,d.z)),.66-q*.2); c=mix(c,r,m); } }
 o=vec4(done(c),1.); }`];
const GROUND = [`${COMMON} layout(location=0) in vec2 g; uniform vec2 uS; out vec3 w,n; out float l;
void main(){ l=g.x; float z=uS.x+g.y*uS.y,e=mix(.5,4.,smoothstep(10.,90.,abs(l))),h=hgt(l,z); w=vec3(C(z)+l,h,z); n=normalize(vec3(hgt(l-e,z)-hgt(l+e,z),2.*e,hgt(l,z-e)-hgt(l,z+e))); gl_Position=proj(w); }`,
`${COMMON} in vec3 w,n; in float l; out vec4 o; uniform vec3 uG1,uG2,uRock;
float t(vec2 p){ return texture(uN,p/256.).g; }
void main(){ vec2 p=vec2(l,w.z); float a=abs(l),dist=length(w-uCam); vec3 N=normalize(n),V=normalize(uCam-w);
 if(uF.x>.5&&w.y<-1.02&&l<0.){ vec2 q=w.xz; float tt=uTime; vec2 d1=vec2(t(q*3.+tt*2.2),t(q*3.4+80.-tt*1.9))-.5,d2=vec2(vn(q*.33+tt*.5),vn(q*.33+50.-tt*.42))-.5; float k=1./(1.+dist*.012); N=normalize(vec3(d1.x*.32*k+d2.x*.2,1.,d1.y*.32*k+d2.y*.2)); float f=.03+.97*pow(1.-max(dot(N,V),0.),5.); vec3 R=reflect(-V,N); R.y=abs(R.y)+.02; float dep=smoothstep(9.,46.,-l); vec3 body=mix(vec3(.10,.42,.40),vec3(.006,.07,.14),dep)*(.5+uSunCol*.5); vec3 c=mix(body,sky0(normalize(R)),f)+uSunCol*pow(max(dot(normalize(R),uSun),0.),420.)*14.; float sh=-l-11.2-1.1*sin(tt*.55+w.z*.05)-(vn(vec2(w.z*.22,tt*.2))-.5)*3.; float foam=smoothstep(1.5,.1,abs(sh))*smoothstep(.3,.62,t(q*7.)+.18)+smoothstep(.74,.86,vn(vec2(l*.32+tt*.5,w.z*.05)))*smoothstep(.42,.7,t(q*6.))*smoothstep(40.,14.,-l)*.6; c=mix(c,vec3(.92),clamp(foam,0.,.92)); o=vec4(done(haze(c,w)),1.); return; }
 float n1=fb(p*.07),n2=t(p*2.3),n3=t(p*11.),n4=t(p*37.),n5=t(p*150.),n6=t(p*431.); float near=smoothstep(30.,3.,dist); n4=mix(n4,n4*.4+n5*.35+n6*.25,near); n3=mix(n3,n3*.5+n5*.5,near*.8); vec3 c=mix(uG1,uG2,smoothstep(.3,.7,n1+(n2-.5)*.4))*(.46+.36*n2+.42*n3);
 N=normalize(N+vec3(t(p*9.+7.)-.5,0.,t(p*9.+90.)-.5)*.55*smoothstep(70.,6.,dist));
 float steep=1.-n.y; vec3 rk=uRock*(.5+.55*t(vec2(p.x+p.y,w.y*3.)*1.7)+.4*n2); if(uF.y>.5) rk*=.72+.5*vn(vec2(w.y*.55,1.)); c=mix(c,rk,smoothstep(.16,.36,steep+(n2-.5)*.12)*step(4.,a));
 if(uF.z>.5){ float r=abs(fract(l/2.1)-.5)*2.,m=smoothstep(.3,.62,1.-r+(n3-.5)*.4)*smoothstep(8.,9.5,a)*smoothstep(66.,58.,a)*smoothstep(.4,.46,vn(vec2(l>0.?3.:9.,w.z*.013))); c=mix(c,mix(vec3(.085,.035,.21),vec3(.34,.2,.55),n3*.6+n2*.5),m); }
 if(uSnow<200.){ float s=smoothstep(uSnow,uSnow+34.,w.y+(n1-.5)*50.)*smoothstep(.62,.4,steep); c=mix(c,vec3(.8,.86,.93)*(.86+.2*n2),s); }
 if(uF.x>.5&&l<0.) c*=mix(1.,.55,smoothstep(9.2,11.5,-l));
 float ed=2.95+(t(p*3.)-.5)*.34+(t(p*14.)-.5)*.14, gr=smoothstep(ed+.9,ed+.25,a); vec3 gv=mix(uG2*.55+.09,vec3(.27,.25,.22),.6)*(.45+.6*n3+.5*n4); if(uSnow<0.) gv=mix(gv,vec3(.75,.8,.86),.55); c=mix(c,gv,gr*(uF.w>.5&&uF.w<1.5?0.:.9)); 
 float rd=smoothstep(ed+.05,ed-.05,a), spec=0.; if(rd>0.){ vec3 as=vec3(.086,.088,.094)*(.62+.42*n3+.5*n4)*(.92+.16*vn(p*.23)); if(uF.w>1.5) as=vec3(.15)*(.6+.5*n3+.4*n4); as*=1.+.14*exp(-pow(abs(a-1.45)*2.4,2.)); float cr=vn(p*vec2(1.1,.55)+vn(p*1.9)*1.6); as*=1.-.38*smoothstep(.009,.002,abs(cr-.5))*smoothstep(.5,.62,vn(p*.09+60.)); 
  float worn=smoothstep(.2,.5,n3*.7+n2*.5); float mk=smoothstep(.07,.045,abs(a-2.62))+smoothstep(.07,.045,a)*step(fract(w.z/9.),.36); as=mix(as,vec3(.62,.61,.57),clamp(mk,0.,1.)*worn*.92); if(uSnow<0.) as=mix(as,vec3(.72,.78,.85),smoothstep(.52,.8,n2*.5+vn(p*.6)*.5+smoothstep(1.9,2.9,a)*.45+smoothstep(.7,.0,a)*.12)*.8); c=mix(c,as,rd); N=normalize(mix(N,normalize(vec3((n3-.5)*.16,1.,(n4-.5)*.16)),rd)); spec=rd*.16; if(uF.w>.5&&uF.w<1.5) spec=.5*rd*smoothstep(.35,.7,vn(p*.4)); }
 if(uF.w>.5&&uF.w<1.5&&a>3.05){ float cb=step(a,3.3); c=mix(vec3(.12,.12,.125)*(.7+.5*n3)*(1.-.5*step(.96,fract(a*.8))-.5*step(.97,fract(w.z*.8))),vec3(.26),cb); }
 float nl=max(dot(N,uSun),0.); vec3 lt=uSunCol*nl+(uTop*.55+uHor*.75)*uAmb*(.62+.38*N.y)+uG2*uSunCol*.05; vec3 H=normalize(uSun+V); vec3 col=c*lt+uSunCol*spec*pow(max(dot(N,H),0.),36.)*nl; float L=lampLight(p); col+=(c*3.4+spec*.55)*vec3(1.,.66,.33)*L; if(uF.w>.5) col+=c*vec3(1.,.96,.88)*(uF.w>1.5?.5:1.8)*exp(-pow(l*.42,2.))*smoothstep(26.,5.,dist)*smoothstep(1.5,5.,dist);
 o=vec4(done(haze(col,w)),1.); }`];
// Panneaux face à la caméra ; la même forme couchée au sol, en noir, donne l'ombre portée.
const PLANT = [`${COMMON} layout(location=0) in vec2 q; layout(location=1) in vec4 i; layout(location=2) in vec3 j; uniform float uShadow; out vec2 u; out vec3 w; out float k,r;
void main(){ float l=i.x,z=i.y,s=i.z; r=j.y; vec3 b=vec3(C(z)+l,hgt(l,z),z); vec2 to=normalize(uCam.xz-b.xz); float dd=length(uCam.xz-b.xz); vec3 R=vec3(-to.y,0.,to.x); float sway=q.y*q.y*(sin(uTime*1.3+z*.3+l)*.012+sin(uTime*3.1+l*2.)*.004)*s*(uF.w>1.5?0.:1.)*j.z;
 if(uShadow>.5){ vec2 sd=-normalize(uSun.xz); float L=min(uSun.y>.05?length(uSun.xz)/uSun.y:6.,3.4); vec2 x=vec2(l,z)+vec2(-sd.y,sd.x)*q.x*s*i.w+sd*q.y*s*L; w=vec3(C(z)+x.x+(C(x.y)-C(z))*0.,0.,x.y); float lat=w.x-C(x.y); w.y=hgt(lat,x.y)+.05+q.y*.05; }
 else w=b+R*(q.x*s*i.w+sway)+vec3(0.,q.y*s-s*.015,0.);
 float c=mod(i.w<0.?0.:j.x,4.),row=floor(j.x/4.); vec2 uv=vec2(q.x*sign(j.y-.5)+.5,q.y); u=vec2((c+clamp(uv.x,.006,.994))/4.,(row+1.-clamp(uv.y,.004,.996))/2.); k=dd; gl_Position=proj(w); }`,
`${COMMON} in vec2 u; in vec3 w; in float k,r; out vec4 o; uniform sampler2D uA; uniform float uShadow,uReach; 
void main(){ vec4 t=texture(uA,u); float f=smoothstep(uReach,uReach*.8,k); if(uShadow>.5){ float q=smoothstep(170.,60.,k); if(t.a*f<(uF.w>1.5?.4:.3+.62*smoothstep(.45,.75,vn(w.xz*1.7)*.6+vn(w.xz*5.)*.4))) discard; float a=q*(uF.w>1.5?.93:uSnow<0.?.4:.5); o=vec4(a*(uF.w>1.5?vec3(1.):vec3(1.,.96,uSnow<0.?.8:.88)),1.); return; }
 float a=t.a*f; if(a<.38) discard; vec3 c=pow(t.rgb/max(t.a,.01),vec3(2.2))*(.5+r*.3); vec3 V=normalize(uCam-w); float back=max(dot(-V,uSun),0.); vec3 lt=uSunCol*(.78+back*back*.5)+(uTop*.5+uHor*.7)*uAmb*1.25; vec3 col=c*lt; if(uF.w>.5&&uF.w<1.5){ float g=max(c.r-.55,0.); col+=c*vec3(1.,.66,.33)*lampLight(vec2(w.x-C(w.z),w.z))*2.+g*vec3(9.,6.,3.); } o=vec4(done(haze(col,w)),1.); }`];
const HOUSE = [`${COMMON} layout(location=0) in vec3 q; layout(location=1) in vec3 qn; layout(location=2) in vec4 i; layout(location=3) in vec4 j; out vec3 w,n,m; out vec4 J; out float roof;
void main(){ float l=i.x,z=i.y; vec3 s=vec3(i.z,j.x,i.w); m=q*s; roof=q.y>1.001||(qn.y>.1)?1.:0.; if(q.y>1.) m.y=s.y+(q.y-1.)*j.y; w=vec3(C(z)+l,hgt(l,z)-.6,z)+vec3(m.x,m.y,m.z); n=qn; if(qn.y>.1&&j.y>0.) n=normalize(vec3(qn.x*j.y,s.x*.5,0.)); J=j; gl_Position=proj(w); }`,
`${COMMON} in vec3 w,n,m; in vec4 J; in float roof; out vec4 o; uniform float uRoof;
void main(){ vec3 N=normalize(n),V=normalize(uCam-w); bool x=abs(N.x)>.5; float al=x?m.z:m.x; vec3 c; vec3 em=vec3(0.); float night=uF.w>.5?1.:0.; float t=texture(uN,vec2(al*4.+J.z*99.,m.y*4.)/256.).g;
 if(roof>.5&&J.y>0.){ c=uRoof<.5?vec3(.36,.13,.06):vec3(.11,.08,.06); c*=(.65+.5*step(.25,fract(m.y*3.4)))*(.7+.6*t); if(uRoof>1.5) c=vec3(.82,.87,.93); }
 else { vec3 a=night>.5?mix(vec3(.09,.085,.09),vec3(.2,.14,.11),J.z):uRoof<.5?mix(vec3(.62,.47,.29),vec3(.72,.6,.42),J.z):mix(vec3(.2,.1,.05),vec3(.62,.57,.5),step(m.y,2.6)); c=a*(.75+.45*t); if(uRoof>.5&&night<.5&&m.y>2.6) c*=.75+.35*step(.12,fract(m.y*5.));
  vec2 g=vec2(al/2.5+.5,(m.y-1.1)/3.),id=floor(g),f=fract(g); float win=step(.27,f.x)*step(f.x,.73)*step(.2,f.y)*step(f.y,.74)*step(1.,m.y)*step(m.y,J.x-.6); float fr=step(.31,f.x)*step(f.x,.69)*step(.24,f.y)*step(f.y,.7); if(win>.5){ if(fr>.5&&abs(f.x-.5)>.015){ float h=vn(id*5.3+J.z*200.+(x?31.:0.)); c=vec3(.03,.04,.05); vec3 R=reflect(-V,N); em=sky0(normalize(vec3(R.x,abs(R.y)+.1,R.z)))*(night>.5?.3:.42); if(night>.5&&h>.52) em=mix(vec3(1.,.6,.25),vec3(.75,.85,1.),step(.86,h))*(.35+h*.9)*(.7+.5*f.y); } else c=night>.5?vec3(.12):vec3(.5,.47,.42); } }
 vec3 lt=uSunCol*max(dot(N,uSun),0.)+(uTop*.5+uHor*.75)*uAmb*(.7+.3*N.y); vec3 col=c*lt*(.55+.45*smoothstep(0.,2.2,m.y))+em; col+=c*vec3(1.,.66,.33)*lampLight(vec2(clamp(w.x-C(w.z),-4.,4.),w.z))*2.2*exp(-m.y*.22); o=vec4(done(haze(col,w)),1.); }`];
const FLAKE = [`${COMMON} layout(location=0) in vec3 p; out float a; void main(){ vec3 q=fract(p+vec3(uTime*.03+sin(uTime*.4+p.z*40.)*.012,-uTime*(.1+p.x*.05),0.)-uCam*vec3(.045,.08,.045)); vec3 w=uCam+(q-.5)*vec3(22.,12.,22.); gl_Position=proj(w); a=smoothstep(11.,4.,gl_Position.w); gl_PointSize=clamp(26./gl_Position.w,1.5,9.); }`,
`${COMMON} in float a; out vec4 o; void main(){ float d=length(gl_PointCoord-.5)*2.; o=vec4(vec3(.96),smoothstep(1.,.2,d)*a*.8*uFade); }`];
const GLOW = [`${COMMON} layout(location=0) in vec2 q; layout(location=1) in vec2 i; out vec2 u; out float d; void main(){ u=q; vec3 w=vec3(C(i.y)+i.x,hgt(i.x,i.y)+5.55,i.y); vec4 c=proj(w); d=c.w; c.xy+=q*vec2(uP.x,uP.y)*1.5; gl_Position=c; }`,
`${COMMON} in vec2 u; in float d; out vec4 o; void main(){ float r=length(u); o=vec4(vec3(1.,.7,.38)*(pow(max(0.,1.-r),3.)*.55+smoothstep(.12,.03,r))*exp(-d*.008)*uFade,1.); }`];

export class Route3D {
  constructor(canvas, state, onScene = () => {}, onFail = () => {}) {
    const g = this.g = canvas.getContext('webgl2', { antialias: true, alpha: false, stencil: true, powerPreference: 'low-power' }); if (!g) throw new Error('WebGL2 absent');
    Object.assign(this, { canvas, state, onScene, onFail, pos: 40, v: 0, grade: 0, time: 0, last: 0, q: 1.5, seen: 0, fade: 0, atlas: null, ready: null, still: matchMedia('(prefers-reduced-motion:reduce)').matches });
    this.P = Object.fromEntries(Object.entries({ sky: SKY, ground: GROUND, plant: PLANT, house: HOUSE, flake: FLAKE, glow: GLOW }).map(([k, s]) => [k, this.program(k, ...s)]));
    const N = new Uint8Array(65536 * 4), r = seeded(7); for (let i = 0; i < N.length; i++) N[i] = r() * 256; this.N = this.texture(256, 256, N, g.REPEAT);
    this.meshes(); g.enable(g.DEPTH_TEST);
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (!this.gone) this.onFail(); });
    this.ro = new ResizeObserver(() => { this.fit(); if (this.key) this.draw(); }); this.ro.observe(canvas);
    const step = t => { this.id = requestAnimationFrame(step); if (document.hidden || t - this.last < 30) return; const dt = Math.min(.1, (t - this.last) / 1000), gap = t - this.last; this.last = t; this.tick(dt); this.pace(gap); }; this.id = requestAnimationFrame(step);
  }
  program(name, v, f) { const g = this.g, p = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) { const h = g.createShader(t); g.shaderSource(h, s); g.compileShader(h); if (!g.getShaderParameter(h, g.COMPILE_STATUS)) throw new Error(`${name} : ${g.getShaderInfoLog(h)}`); g.attachShader(p, h); } g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(`${name} : ${g.getProgramInfoLog(p)}`); const u = {}; for (let i = 0, n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i < n; i++) { const a = g.getActiveUniform(p, i).name; u[a] = g.getUniformLocation(p, a); } return { p, u }; }
  texture(w, h, data, wrap) { const g = this.g, t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); if (w) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, data); else { g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, data); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); } g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, wrap); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, wrap); const x = g.getExtension('EXT_texture_filter_anisotropic'); if (x) g.texParameterf(g.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, 4); return t; }
  buffer(data) { const g = this.g, b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, data, g.STATIC_DRAW); return b; }
  vao(list, index) { const g = this.g, v = g.createVertexArray(); g.bindVertexArray(v); for (const [b, attrs, stride, div] of list) { g.bindBuffer(g.ARRAY_BUFFER, b); let o = 0; for (const [loc, n] of attrs) { g.enableVertexAttribArray(loc); g.vertexAttribPointer(loc, n, g.FLOAT, false, stride * 4, o * 4); if (div) g.vertexAttribDivisor(loc, 1); o += n; } } if (index) g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, index); g.bindVertexArray(null); return v; }
  meshes() {
    const g = this.g, lat = [0, .7, 1.45, 2.2, 2.7, 3.05, 3.4, 4, 5, 6.5, 8.5, 11, 14, 18, 23, 29, 36, 45, 56, 70, 88, 110, 138, 172, 215, 270, 340, 430], xs = [...lat.slice(1).reverse().map(x => -x), ...lat], R = 66, W = xs.length, v = [], ix = [];
    for (let j = 0; j <= R; j++) for (const x of xs) v.push(x, j); for (let j = 0; j < R; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i; ix.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
    const ib = g.createBuffer(); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, ib); g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), g.STATIC_DRAW); this.gridRow = (W - 1) * 6; this.grid = this.vao([[this.buffer(new Float32Array(v)), [[0, 2]], 2]], ib);
    const quad = []; for (let j = 0; j < 5; j++) { const a = j / 5, b = a + .2; quad.push(-.5, a, .5, a, -.5, b, -.5, b, .5, a, .5, b); } this.quadN = 30; const qb = this.buffer(new Float32Array(quad)); this.trees = g.createBuffer(); this.tufts = g.createBuffer(); this.treeV = this.vao([[qb, [[0, 2]], 2], [this.trees, [[1, 4], [2, 3]], 7, 1]]); this.tuftV = this.vao([[qb, [[0, 2]], 2], [this.tufts, [[1, 4], [2, 3]], 7, 1]]);
    const b = [], face = (n, ...p) => { for (const i of [0, 1, 2, 0, 2, 3]) if (p[i]) b.push(...p[i], ...n); }; const h = .5;
    face([0, 0, -1], [-h, 0, -h], [h, 0, -h], [h, 1, -h], [-h, 1, -h]); face([0, 0, 1], [-h, 0, h], [h, 0, h], [h, 1, h], [-h, 1, h]); face([-1, 0, 0], [-h, 0, -h], [-h, 0, h], [-h, 1, h], [-h, 1, -h]); face([1, 0, 0], [h, 0, -h], [h, 0, h], [h, 1, h], [h, 1, -h]);
    const e = .56; face([1, .5, 0], [e, .999, -e], [e, .999, e], [0, 2, e], [0, 2, -e]); face([-1, .5, 0], [-e, .999, -e], [-e, .999, e], [0, 2, e], [0, 2, -e]); for (const s of [-h, h]) b.push(-h, 1, s, 0, 0, s * 2, h, 1, s, 0, 0, s * 2, 0, 2, s, 0, 0, s * 2);
    this.houseN = b.length / 6; this.houses = g.createBuffer(); this.houseV = this.vao([[this.buffer(new Float32Array(b)), [[0, 3], [1, 3]], 6], [this.houses, [[2, 4], [3, 4]], 8, 1]]);
    this.flakeV = this.vao([[this.buffer(new Float32Array(Array.from({ length: 2700 }, (_, i) => rnd(i + 900)))), [[0, 3]], 3]]); this.lamps = g.createBuffer(); this.glowV = this.vao([[this.buffer(new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1])), [[0, 2]], 2], [this.lamps, [[1, 2]], 2, 1]]);
  }
  async paint(key) { // une planche de huit dessins par paysage, un dessin à la fois pour ne rien figer
    const t = T[key], names = [...new Set([...t.plants, ...t.grass].map(p => p[0])), ...(t.flags[3] === 1 ? ['lamp'] : [])], c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const x = c.getContext('2d');
    for (const [i, n] of names.entries()) { await new Promise(r => setTimeout(r, 30)); if (this.gone) return; x.save(); x.beginPath(); x.rect(i % 4 * 512 + 2, (i >> 2) * 512 + 2, 508, 510); x.clip(); x.translate(i % 4 * 512, (i >> 2) * 512); PLANTS[n](x, seeded(i * 97 + 13)); x.restore(); }
    await new Promise(r => setTimeout(r, 30)); if (this.gone) return;
    if (this.ready) this.g.deleteTexture(this.ready.tex); this.ready = { tex: this.texture(0, 0, c, this.g.CLAMP_TO_EDGE), key, at: Object.fromEntries(names.map((n, i) => [n, i])) };
  }
  plant() { // place la végétation autour de la caméra ; le hasard dépend du lieu, donc rien ne saute
    const g = this.g, t = T[this.key], at = this.atlas.at, B = 5, k0 = Math.floor(this.pos / B) - 5, tr = [], tu = [], ho = [], la = [], pick = (l, q) => { for (const p of l) { if (q < p[1]) return p; q -= p[1]; } return l[0]; };
    for (let k = k0; k < k0 + 74; k++) for (const s of [-1, 1]) {
      const id = k * 2 + (s > 0 ? 1 : 0), z = k * B; let clear = 0;
      if (t.flags[3] === 1) { if (k % 3 === 0) { const h = 9 + rnd(id + 5) * 30; ho.push(s * (15 + rnd(id + 6) * 2), z, 13, 14, h, 0, rnd(id + 7), 0); if (rnd(id + 8) > .4) ho.push(s * 36, z + 4, 18, 14, h + 14 + rnd(id + 9) * 34, 0, rnd(id + 10), 0); } if (k % 6 === 3) { tr.push(s * 4.1, z, 6, 1, at.lamp, s < 0 ? 1 : 0, 0); la.push(s * 2.55, z); } if (k % 6 === 0) tr.push(s * 5.2, z, 5 + rnd(id), .9, at.oak, .3 + rnd(id + 3) * .3, 1); continue; }
      if (t.houses && rnd(id + 4000) < t.houses && !(t.flags[0] && s < 0)) { const w = 7 + rnd(id + 41) * 3, l = s * (15 + rnd(id + 42) * 14); ho.push(l, z, w, w * 1.25, 3.6 + (rnd(id + 43) > .5 ? 2.6 : 0), w * (t.roof ? .5 : .24), rnd(id + 44), 0); clear = l; }
      for (let j = 0; j < t.slots; j++) { const n = id * 9 + j, l = 5.4 + j * j * 1.7 + j * 4 + rnd(n + 1) * (6 + j * 3); if (rnd(n) > t.dens || (t.flags[0] && s < 0) || (clear && Math.abs(s * l - clear) < 9) || (t.flags[2] && l > 8 && l < 62 && rnd(n + 8) > .16)) continue; const p = pick(t.plants, rnd(n + 2)), hh = p[2] + rnd(n + 3) * (p[3] - p[2]), wide = /rock|bush|dry|olive/.test(p[0]) ? 1.35 : 1; tr.push(s * (l + hh * (/pine|spruce|oak|birch/.test(p[0]) ? .3 : .16)), z + rnd(n + 4) * B, hh, wide, at[p[0]], rnd(n + 5), /rock|cactus/.test(p[0]) ? 0 : 1); }
      if (k < k0 + 17 && t.tufts) for (let j = 0; j < 46 * t.tufts; j++) { const n = id * 131 + j, l = 3.35 + Math.pow(rnd(n + 60), 1.6) * 13; if (t.flags[0] && s < 0 && l > 7) continue; const p = pick(t.grass, rnd(n + 61)); tu.push(s * l, z + rnd(n + 62) * B, (p[2] + rnd(n + 63) * (p[3] - p[2])) * (l < 4 ? .55 : 1), 1.5, at[p[0]], rnd(n + 64), 4); }
    }
    for (const [b, a, n, st] of [[this.trees, tr, 'treeN', 7], [this.tufts, tu, 'tuftN', 7], [this.houses, ho, 'hN', 8], [this.lamps, la, 'lampN', 2]]) { g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, new Float32Array(a), g.DYNAMIC_DRAW); this[n] = a.length / st; }
    this.cell = Math.floor(this.pos / B);
  }
  stop() { this.gone = true; cancelAnimationFrame(this.id); this.ro.disconnect(); this.g.getExtension('WEBGL_lose_context')?.loseContext(); }
  fit() { const d = Math.min(this.q, devicePixelRatio || 1); this.W = this.canvas.clientWidth; this.H = this.canvas.clientHeight; this.canvas.width = Math.max(1, Math.round(this.W * d)); this.canvas.height = Math.max(1, Math.round(this.H * d)); }
  pace(gap) { // baisse la finesse si l'appareil peine, puis renonce au profit du dessin simple
    if (this.still || !this.key || this.busy || gap > 3000) return; if (++this.seen < 5) return; this.sum = (this.sum || 0) + gap; if (this.sum < 2000) return;
    const ms = this.sum / (this.seen - 4); this.sum = 0; this.seen = 0; if (ms <= 50) return; if (ms > 130 || this.q <= .8) this.onFail(); else { this.q = Math.max(.8, Math.min(this.q, devicePixelRatio || 1) * .7); this.fit(); }
  }
  load() { if (this.atlas) this.g.deleteTexture(this.atlas.tex); this.atlas = this.ready; this.ready = null; this.key = this.atlas.key; this.plant(); this.onScene(NAMES[this.key]); }
  tick(dt) {
    const s = this.state(), key = sceneAt(s.choice, s.secs); if (key !== this.key && this.ready?.key !== key && !this.busy) { this.busy = true; this.paint(key).catch(() => this.onFail()).finally(() => { this.busy = false; }); }
    if (!this.key) { if (this.ready?.key !== key) return; this.load(); }
    if (key !== this.key && this.ready?.key === key) { this.fade -= dt / .45; if (this.fade <= 0 || this.still) { this.fade = 0; this.load(); } } else this.fade = this.still ? 1 : Math.min(1, this.fade + dt / .6);
    this.v += (s.speed - this.v) * Math.min(1, dt * 1.5); if (this.v < .05 && !s.speed) this.v = 0;
    if (this.still) { if (this.drawn !== this.key) { this.drawn = this.key; this.draw(); } return; }
    this.pos += this.v * dt; this.time += dt; if (Math.floor(this.pos / 5) !== this.cell) this.plant(); this.draw();
  }
  draw() {
    const g = this.g, t = T[this.key], W = this.canvas.width, H = this.canvas.height; if (!this.W || !this.H || this.gone) return;
    const p = this.pos, C = z => 34 * Math.sin(z / 150) + 8 * Math.sin(z / 61), E = z => t.wave * (5 * Math.sin(z / 170 + 1) + 1.6 * Math.sin(z / 67)), yaw = Math.atan((C(p + 9) - C(p)) / 9), pit = Math.atan((E(p + 8) - E(p)) / 8) * .8 - .035, roll = -(C(p + 7) - 2 * C(p) + C(p - 7)) / 49 * Math.min(9, this.v) * .8, bob = Math.sin(this.time * 5) * .008 * Math.min(1, this.v / 4);
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pit), sp = Math.sin(pit), cr = Math.cos(roll), sr = Math.sin(roll), X = [cy, 0, -sy], Z = [sy * cp, sp, cy * cp], Y = [-sy * sp, cp, -cy * sp], rx = X.map((v, i) => v * cr + Y[i] * sr), ry = Y.map((v, i) => v * cr - X[i] * sr), R = [rx[0], ry[0], Z[0], rx[1], ry[1], Z[1], rx[2], ry[2], Z[2]];
    const as = W / H, fy = Math.max(1.5, Math.min(2.7, as * 1.15)), cam = [C(p) + .55, E(p) + 1.62 + bob, p], K = lin(t.sunCol).map(v => v * t.sunK), sun = nrm(t.sun);
    const use = n => { const { p, u } = this.P[n]; g.useProgram(p); g.uniform1i(u.uN, 0); g.uniform1i(u.uA, 1); g.uniform3fv(u.uCam, cam); g.uniformMatrix3fv(u.uR, false, R); g.uniform4f(u.uP, fy / as, fy, 0, t.amp); g.uniform4f(u.uK, t.mount, t.wave, t.clouds, t.ridge); g.uniform4fv(u.uF, t.flags); g.uniform3fv(u.uSun, sun); g.uniform3fv(u.uSunCol, K); g.uniform3fv(u.uTop, lin(t.top)); g.uniform3fv(u.uHor, lin(t.hor)); g.uniform1f(u.uTime, this.time); g.uniform1f(u.uAmb, t.amb); g.uniform1f(u.uFog, t.fog); g.uniform1f(u.uSnow, t.snow); g.uniform1f(u.uFade, this.fade); return u; };
    g.viewport(0, 0, W, H); g.depthMask(true); g.disable(g.BLEND); g.clear(g.DEPTH_BUFFER_BIT | g.STENCIL_BUFFER_BIT); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, this.atlas.tex); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, this.N);
    let u = use('ground'); g.uniform3fv(u.uG1, lin(t.g1)); g.uniform3fv(u.uG2, lin(t.g2)); g.uniform3fv(u.uRock, lin(t.rock)); g.bindVertexArray(this.grid);
    let from = p - 3; for (const [step, to] of [[1.5, 90], [6, 460], [24, 1500]]) { const a = Math.floor(from / step) * step, n = Math.min(66, Math.ceil((p + to - a) / step)); g.uniform2f(u.uS, a, step); g.drawElements(g.TRIANGLES, n * this.gridRow, g.UNSIGNED_SHORT, 0); from = a + n * step; }
    if (this.hN) { u = use('house'); g.uniform1f(u.uRoof, t.roof || 0); g.bindVertexArray(this.houseV); g.drawArraysInstanced(g.TRIANGLES, 0, this.houseN, this.hN); }
    u = use('plant'); g.enable(g.SAMPLE_ALPHA_TO_COVERAGE); g.uniform1f(u.uShadow, 0); g.uniform1f(u.uReach, 345); g.bindVertexArray(this.treeV); g.drawArraysInstanced(g.TRIANGLES, 0, this.quadN, this.treeN); if (this.tuftN) { g.uniform1f(u.uReach, 58); g.bindVertexArray(this.tuftV); g.drawArraysInstanced(g.TRIANGLES, 0, this.quadN, this.tuftN); } g.disable(g.SAMPLE_ALPHA_TO_COVERAGE);
    use('sky'); g.depthFunc(g.LEQUAL); const us = this.P.sky.u; g.uniform3fv(us.uRidge, lin(t.ridgeCol)); g.bindVertexArray(null); g.drawArrays(g.TRIANGLES, 0, 3); g.depthFunc(g.LESS);
    g.enable(g.BLEND); g.depthMask(false); if (t.flags[3] !== 1) { u = use('plant'); g.blendFunc(g.ZERO, g.ONE_MINUS_SRC_COLOR); g.enable(g.STENCIL_TEST); g.stencilFunc(g.EQUAL, 0, 255); g.stencilOp(g.KEEP, g.KEEP, g.INCR); g.enable(g.POLYGON_OFFSET_FILL); g.polygonOffset(-2, -8); g.uniform1f(u.uShadow, 1); g.uniform1f(u.uReach, 345); g.bindVertexArray(this.treeV); g.drawArraysInstanced(g.TRIANGLES, 0, this.quadN, this.treeN); g.disable(g.POLYGON_OFFSET_FILL); g.disable(g.STENCIL_TEST); }
    if (this.lampN) { use('glow'); g.blendFunc(g.ONE, g.ONE); g.bindVertexArray(this.glowV); g.drawArraysInstanced(g.TRIANGLES, 0, 6, this.lampN); }
    if (this.key === 'neige') { use('flake'); g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA); g.bindVertexArray(this.flakeV); g.drawArrays(g.POINTS, 0, 900); }
    g.depthMask(true); g.disable(g.BLEND); g.bindVertexArray(null);
  }
}
