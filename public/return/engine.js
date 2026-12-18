/* Nhuum — Return. The Dismal Studio.
 * Hand-drawn weather fields, tactile spheres and 24 solve sequences.
 * No timer, input handler or game-state writes. The host owns the clock.
 * Geometry is in canvas backing pixels. Time is in seconds, angles in radians.
 */
(() => {
'use strict';
const themes = ['swiss','archive','ink','glass'];
const rituals = ['tribute','order','conduit','precedence'];
const finite = (x,fallback=0)=>Number.isFinite(x)?x:fallback;
const index = (key,options)=>Number.isInteger(key)&&key>=0&&key<options.length?key:Math.max(0,options.indexOf(key));

// Surface channels are scalar maps, packed side by side as grey to keep the
// fine fracture lines intact without JPEG chroma subsampling. Only decode a
// map on entering a theme that uses it. A failed download keeps vector art.
const root=(()=>{
  try{return new URL('.', document.currentScript?.src || new URL('return/engine.js',document.baseURI))}
  catch{return null}
})();
const materials = new Map();
function preload(theme){
  const s=index(theme,themes);
  if(s===0||!root||typeof Image==='undefined')return Promise.resolve();
  const file=s===3?'glass.jpg':'archive.jpg';
  if(materials.has(file))return materials.get(file).done;
  const map={};
  materials.set(file,map);
  map.done=new Promise(resolve=>{
    const image=new Image();
    image.decoding='async';
    image.onerror=()=>resolve();
    image.onload=()=>{
      try{
        if(image.naturalWidth!==960||image.naturalHeight!==1920)return;
        const cv=document.createElement('canvas');cv.width=960;cv.height=1920;
        const c=cv.getContext('2d');
        c.drawImage(image,0,0);
        const source=c.getImageData(0,0,960,1920).data;
        const bytes=new Uint8Array(320*1920*3);
        for(let y=0,k=0;y<1920;y++){
          for(let i=y*3840;i<y*3840+1280;i+=4){
            bytes[k++]=source[i];bytes[k++]=source[i+1280];bytes[k++]=source[i+2560];
          }
        }
        map.data=bytes;
        cv.width=cv.height=1;
      }catch{/* Drawing a cross-origin image or reading pixels may be restricted. */}
      finally{resolve()}
    };
    image.src=new URL(file,root).href;
  }).catch(()=>{});
  return map.done;
}
function localSurface(c,s,t,turn){
  const [x,y,r]=s===1?[532,1130,448]:s===2?[530,883,434]:[536,1022,445];
  const tones=s===1?['#b56d32','#36231b','#170e0a','#d58a52']:s===2?
       ['#a4896e','#4a4844','#1f2826','#1f2826']:['#94ddd9','#245d98','#181837','#74ddd2'];
  const a=turn+t*.24;
  const g=c.createRadialGradient(x+r*.3*Math.sin(a),y-r*.45,0,x,y,r);
  [0,.43,.95,1].forEach((q,k)=>g.addColorStop(q,tones[k]));
  c.save();c.globalAlpha=1;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=g;c.fill();c.restore();
}

const dyes=[[255,154,189],[255,179,148],[255,219,144],[218,242,155],[133,239,197],[112,216,252],[166,179,255],[224,161,255]];
function pigments(dx,dy){
 const K=(Math.atan2(dy,dx)*4/Math.PI+8)%8, u=K|0, x=K-u,
 a=dyes[u],b=dyes[(u+1)%8],r=Math.min(1,Math.hypot(dx,dy)*1.44);
 return a.map((col,i)=>([246,231,232][i])*(1-r)+(col+(b[i]-col)*x)*r);
}
const OrbFace=(()=>{const clamp=x=>Math.max(0,Math.min(1,x));
const orbitCentres=[[534,1133],[532,1130],[530,883],[536,1022]];

// Accumulate each user's rotations in screen space. Positive z points towards the eye.
function newOrbit(i){
 const [x,y]=orbitCentres[i];
 const p={i,x,y,open:0,inside:false,depth:0,dive:0,solved:0,bloom:0,gate:0,extent:0,sense:1,phase:0,axis:[1,0],lensX:0,lensY:0,tx:x,ty:y,dx:0,dy:0,spin:0,tilt:0,roll:0,vx:0,vy:0,vz:0,held:0,force:0,flush:0,travel:0,tones:pigments(0,0),events:[],down:false,
  time:0,last:0,still:0,fast:0,quat:[1,0,0,0],inertia:0,mat:[1,0,0,0,1,0,0,0,1]};
 if(i===3) rotateOrb(p,0,0,-.235,true);
 return p
}
function rotateOrb(p,x,y,z,idle=false){
 const angle=Math.hypot(x,y,z);if(angle<1e-10)return;
 const s=Math.sin(angle*.5)/angle,a=Math.cos(angle*.5),b=x*s,c=y*s,d=z*s;
 let [e,f,g,h]=p.quat;
 let q=[a*e-b*f-c*g-d*h,a*f+b*e+c*h-d*g,a*g-b*h+c*e+d*f,a*h+b*g-c*f+d*e];
 const inv=1/Math.hypot(...q);
 p.quat=q.map(v=>v*inv);
 [e,f,g,h]=p.quat;
 // Columns of object-to-view, laid out as rows for inverse (texture) lookup.
 p.mat=[1-2*(g*g+h*h),2*(f*g+e*h),2*(f*h-e*g),
        2*(f*g-e*h),1-2*(f*f+h*h),2*(g*h+e*f),
        2*(f*h+e*g),2*(g*h-e*f),1-2*(f*f+g*g)];
 if(!idle){p.spin+=y;p.tilt-=x;p.roll+=z}
}
function pastel(c,i,p){
 // The interactive title composites its pigment once, across the whole viewport.
 if(p.pageTint||!(p.flush>.002))return;
 const [x,y]=orbitCentres[i],t=p.tones.map(q=>Math.round(q)),col=a=>'rgba('+t.join(',')+','+a+')';
 c.save();c.globalAlpha=p.flush*(1-.72*p.depth);
 if(i===0||i===2){
  const ink=i===2;
  c.globalCompositeOperation='multiply';
  const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,1670);
  g.addColorStop(0,col(ink?.77:.92));g.addColorStop(.39,col(ink?.64:.84));g.addColorStop(1,col(ink?.29:.5));
  c.fillStyle=g;c.fillRect(0,0,1080,2340);
  if(ink){
    c.globalCompositeOperation='screen';c.fillStyle=col(.1);c.fillRect(0,0,1080,2340);
  }
 }else{
  c.globalCompositeOperation='screen';
  const g=c.createRadialGradient(x,y,0,x,y,1290);
  g.addColorStop(0,col(0));g.addColorStop(.324,col(.008));g.addColorStop(.35,col(.13));
  g.addColorStop(.407,col(i===1?.35:.47));g.addColorStop(.62,col(.187));g.addColorStop(.92,col(.084));g.addColorStop(1,col(.061));
  c.fillStyle=g;c.fillRect(0,0,1080,2340);
  let h=c.createRadialGradient(x+436*p.dx,y+436*p.dy,0,x+436*p.dx,y+436*p.dy,654);
  h.addColorStop(0,col(i===1?.18:.42));h.addColorStop(1,col(0));c.fillStyle=h;c.fillRect(0,0,1080,2340);
 }
 c.restore()
}
// Surface material lives on six contiguous faces sampled by ray direction.
const aquaMaterial=(()=>{
 const {min,max,abs,sin,cos,sqrt}=Math;
 let tex=null,out,nrm,cnv,buf,img,last=0;
function init(){tex=materials.get('glass.jpg')?.data}
 // Dispatch the same two ray intersections to the graphics processor when available.
 // The fallback uses the same optical model, lighting and face order.
 let accelerator;
 function initGL(){
  const canvas=document.createElement('canvas');
  const gl=canvas.getContext('webgl',{alpha:true,antialias:false,depth:false,stencil:false,premultipliedAlpha:false,preserveDrawingBuffer:false});
  if(!gl || !gl.getShaderPrecisionFormat || !(gl.getParameter(gl.MAX_TEXTURE_SIZE)>=1920))return null;
  if(gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT).precision<16)return null;
  const program=gl.createProgram();
  function stage(type,src){
    const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(program,s);gl.deleteShader(s);
  }
  stage(gl.VERTEX_SHADER,'attribute vec2 v;void main(){gl_Position=vec4(v,0.,1.);}');
  stage(gl.FRAGMENT_SHADER,`precision highp float;
uniform sampler2D atlas;
uniform vec2 az;
uniform vec2 el;
uniform vec2 roll;
uniform vec2 lightPos;
uniform float side;
uniform float lift;
uniform vec3 dye;

vec3 crystalAt(vec3 ray) {
  vec3 a=abs(ray);
  float f;
  vec2 uv;
  if(a.x>a.y && a.x>a.z) {
    f=ray.x<0.0?1.0:0.0;
    uv=ray.zy/a.x;
  } else if (a.y>a.z) {
    f=ray.y<0.0?3.0:2.0;
    uv=ray.xz/a.y;
  } else {
    f=ray.z<0.0?5.0:4.0;
    uv=ray.xy/a.z;
  }
  vec2 tc=(uv*159.0+vec2(160.0,160.0+f*320.0))/vec2(320.0,1920.0);
  return texture2D(atlas,tc).rgb;
}
vec3 transport(vec3 p) {
  vec2 q=vec2(p.x*roll.x-p.y*roll.y,p.x*roll.y+p.y*roll.x);
  float zz=q.y*el.y+p.z*el.x;
  return vec3(q.x*az.x-zz*az.y,q.y*el.x-p.z*el.y,q.x*az.y+zz*az.x);
}
float sq(float a){return a*a;}
void main(){
  vec2 xy=vec2(gl_FragCoord.x,side-gl_FragCoord.y)*2.0/side-1.0;
  float x=xy.x,y=xy.y,r=dot(xy,xy);
  if(r>=1.0){gl_FragColor=vec4(0.0);return;}
  float z=sqrt(1.0-r);
  vec3 p=vec3(xy,z);
  vec3 ray=transport(p);
  const float eta=.748;
  float cs=sqrt(1.0-eta*eta*r);
  vec3 rear=transport(p*(1.0+2.0*cs*(eta*z-cs))-vec3(0.,0.,2.*cs*eta));
  vec3 cur=crystalAt(ray),other=crystalAt(rear);
  float d=.3+.7*max(0.0,dot(p,vec3(.35,-.81,.39)));
  float f=pow(1.0-z,3.46);
  float band=sq(max(0.,1.-sq(.17*x+y+.48*z)*7.));
  float bloom=sq(max(0.,1.-abs(z-.29)*4.1));
  float hot=max(0.,.42-.27*y+.28*x+.25*ray.z+.23*ray.y);
  float gold=cur.g*(.43+hot*.83);
  float ice=cur.b*(.33+d*.73);
  float internalGlow=other.g*(.84-.38*d)+other.b*.39;
  vec2 h=xy-lightPos;
  float hv=1./(1.+156.*dot(h,h));
  float spec=118.*hv+90.*hv*hv;
  float edge=sq(1.0-z);
  float rim=98.*f+35.*edge+10.*bloom;
  float q=.12+.81*cur.r+.53*other.r;
  float shell=q*(.39+d*.68)*(.94+.125*x+.17*y);
  float curtain=band*(.62+cur.r*.51)*(.49+.46*d);
  float glint=(sq(max(0.,1.-abs(x+.28*y-.2*z-.12*lift)*15.))+max(0.,1.-abs(x+.3*y-.29*z-.12*lift)*43.))*.28*max(0.,-y*2.);
  float shine=spec+glint*62.+rim*(.8+.46*d);
  float lustre=ice*169.;
  float beam=gold*(.83+.35*curtain);
  float crystal=internalGlow*(.52+z*.57);
  float at=.32+.38*curtain+.6*edge;
  float prism=bloom*(.48+.52*ray.y)+f*.52;
  float violet=(1.-d)*max(0.,.43-.52*ray.x+.18*ray.y)*(.28+crystal);
  vec3 col=vec3(2.,22.,38.)+prism*vec3(39.,0.,36.)+violet*vec3(84.,0.,91.)+
           shell*vec3(17.,90.,104.)+shine*vec3(.94,1.,.94)+lustre*vec3(1.,1.03,1.)+
           beam*vec3(158.,108.,63.)+crystal*vec3(29.,108.,122.)+dye*at+curtain*vec3(5.,17.,19.);
  gl_FragColor=vec4(col/255.,clamp((1.-r)*side*.42,0.,1.));
}
`);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const loc=gl.getAttribLocation(program,'v');
  gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
  const names=['az','el','roll','side','dye','lightPos','lift','atlas'],u={};
  for(const name of names)u[name]=gl.getUniformLocation(program,name);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,320,1920,0,gl.RGB,gl.UNSIGNED_BYTE,tex);
  gl.uniform1i(u.atlas,0);
  if(gl.getError()!==gl.NO_ERROR)return null;
  canvas.addEventListener('webglcontextlost',()=>{accelerator=null});
  let first=true;
  return function(c,n,A,B,C,D,E,F,sx,sy,lift,px,py,pz){
    if(gl.isContextLost())return false;
    if(canvas.width!==n){
      canvas.width=n;canvas.height=n;gl.viewport(0,0,n,n);
      gl.uniform1f(u.side,n);first=true;
    }
    gl.uniform2f(u.az,A,B);gl.uniform2f(u.el,C,D);gl.uniform2f(u.roll,E,F);
    gl.uniform2f(u.lightPos,sx,sy);gl.uniform1f(u.lift,lift);gl.uniform3f(u.dye,px,py,pz);
    gl.drawArrays(gl.TRIANGLES,0,3);
    if(first){if(gl.getError()!==gl.NO_ERROR)return false;first=false}
    c.drawImage(canvas,91,577,890,890);return true
  }
 }

 function makeNormals(n){
   init();last=n;out=new Uint8ClampedArray(n*n*4);nrm=new Float32Array(n*n*11);
   for(let j=0,k=0;j<n;j++)for(let i=0;i<n;i++,k+=11){
    const x=(i+.5)*2/n-1,y=(j+.5)*2/n-1,r=x*x+y*y;
    if(r>=1)continue;
    const z=sqrt(1-r),eta=.748,cs=sqrt(1-eta*eta*r);
    const gain=1+2*cs*(eta*z-cs),backZ=gain*z-2*cs*eta;
    nrm[k]=x;nrm[k+1]=y;nrm[k+2]=z;
    nrm[k+3]=x*gain;nrm[k+4]=y*gain;nrm[k+5]=backZ;
    nrm[k+6]=.3+.7*max(0,.35*x-.81*y+.39*z);
    nrm[k+7]=(1-z)**3.46;
    nrm[k+8]=max(0,1-(.17*x+y+.48*z)**2*7)**2;
    nrm[k+9]=max(0,1-abs(z-.29)*4.1)**2;
    nrm[k+10]=min(1,(1-r)*n*.42);
   }
   if(typeof document!=='undefined'){
    cnv=document.createElement('canvas');cnv.width=n;cnv.height=n;buf=cnv.getContext('2d');
    if(typeof ImageData!=='undefined')img=new ImageData(out,n,n);
   }
 }
 function sample(x,y,z){
   const a=abs(x),b=abs(y),d=abs(z);
   let f,s,t;
   if(a>b&&a>d){f=x<0?1:0;s=z/a;t=y/a}
   else if(b>d){f=y<0?3:2;s=x/b;t=z/b}
   else{f=z<0?5:4;s=x/d;t=y/d}
   s=s*159+159.5;t=t*159+159.5;
   const i=s|0,j=t|0,idx=3*(f*102400+j*320+i),r=s-i,h=t-j;
   const A=(1-r)*(1-h),B=r*(1-h),C=(1-r)*h,D=r*h;
   const x0=tex[idx]*A+tex[idx+3]*B+tex[idx+960]*C+tex[idx+963]*D;
   const x1=tex[idx+1]*A+tex[idx+4]*B+tex[idx+961]*C+tex[idx+964]*D;
   const x2=tex[idx+2]*A+tex[idx+5]*B+tex[idx+962]*C+tex[idx+965]*D;
   return (x0|0)|((x1|0)<<8)|((x2|0)<<16);
 }
 return function body(c,t,p,yaw,pitch){
  if(!tex)init();
  if(!tex)return localSurface(c,3,t,p.spin);
  const n=174;

  const A=cos(yaw),B=sin(yaw),C=cos(pitch),D=sin(pitch);
  const roll=Math.atan2(p.mat[3],p.mat[4]),E=cos(roll),F=sin(roll);
  const dx=(p.dx||0)*p.force,dy=(p.dy||0)*p.force;
  const sx=.25+.104*cos(t*.79)+dx*.27,sy=-.745+.08*sin(t*.8)+dy*.154;
  const ir=p.tones||[138,234,210],en=(p.flush||0)*.22;
  const px=ir[0]*en,py=ir[1]*en,pz=ir[2]*en;
  const lift=.48*sin(.87*t)+dx;
  if(accelerator!==null&&typeof document!=='undefined'){
    try{
      if(!accelerator){init();accelerator=initGL()}
      const size=p.mini?360:712;
      if(accelerator&&accelerator(c,size,A,B,C,D,E,F,sx,sy,lift,px,py,pz))return;
      accelerator=null;
    }catch{accelerator=null}
  }
  if(last!==n)makeNormals(n);
  const m=nrm;
  for(let o=0,k=0;k<m.length;o+=4,k+=11){
    const z=m[k+2];if(!z)continue;
    const x=m[k],y=m[k+1];
    const xx=E*x-F*y, yy=F*x+E*y, zz=yy*D+z*C, Y=yy*C-z*D;
    let X=xx*A-zz*B, Z=xx*B+zz*A;
    const cur=sample(X,Y,Z);
    const bx=E*m[k+3]-F*m[k+4],by=F*m[k+3]+E*m[k+4],bz=m[k+5],bz2=by*D+bz*C;
    const other=sample(bx*A-bz2*B,by*C-bz*D,bx*B+bz2*A);
    const a=(cur&255)/255,b=(other&255)/255;
    const d=m[k+6],f=m[k+7],band=m[k+8],bloom=m[k+9];
    const hot=max(0,.42-.27*y+.28*x+.25*Z+.23*Y);
    const gold=((cur>>8)&255)/255*(.43+hot*.83);
    const ice=(cur>>16)/255*(.33+d*.73);
    const internal=((other>>8)&255)/255*(.84-.38*d)+(other>>16)/255*.39;
    const u=x-sx,v=y-sy;
    const hv=1/(1+156*(u*u+v*v));
    const spec=118*hv+90*hv*hv;
    const edge=(1-z)*(1-z);
    const rim=98*f+35*edge+10*bloom;
    const q=.12+.81*a+.53*b;
    const shell=q*(.39+d*.68)*(.94+.125*x+.17*y);
    const curtain=band*(.62+a*.51)*(.49+.46*d);
    const glint=(max(0,1-abs(x+.28*y-.2*z-.12*lift)*15)**2+max(0,1-abs(x+.3*y-.29*z-.12*lift)*43))*.28*max(0,-y*2);
    const shine=spec+glint*62+rim*(.8+.46*d);
    const lustre=ice*169;
    const beam=gold*(.83+.35*curtain);
    const crystal=internal*(.52+z*.57);
    const at=.32+.38*curtain+.6*edge;
    const prism=m[k+9]*(.48+.52*Y)+f*.52;
    const violet=(1-d)*max(0,.43-.52*X+.18*Y)*(.28+crystal);
    out[o]=2+prism*39+violet*84+shell*17+shine*.94+lustre+158*beam+29*crystal+px*at+curtain*5;
    out[o+1]=22+shell*90+shine+lustre*1.03+108*beam+108*crystal+py*at+curtain*17;
    out[o+2]=38+prism*36+violet*91+shell*104+shine*.94+lustre+63*beam+122*crystal+pz*at+curtain*19;
    out[o+3]=255*m[k+10]
  }
  if(typeof c.orbPixels==='function')c.orbPixels(out,n,91,577,890,890);
  else if(img){buf.putImageData(img,0,0);c.drawImage(cnv,91,577,890,890)}
 }
})();

// Junctures between the veins wrap all six faces, so the far hemisphere can turn into sight.
const deepRock=(()=>{
 const {sqrt,hypot,max,min,abs,sin,cos}=Math;
 let tex=null,canvas,pen,img,n0=0,out,norm;
function init(){tex=materials.get('archive.jpg')?.data}

  function sample(x,y,z){
   const a=abs(x),b=abs(y),d=abs(z);
   let f,s,t;
   if(a>b&&a>d){f=x<0?1:0;s=z/a;t=y/a}
   else if(b>d){f=y<0?3:2;s=x/b;t=z/b}
   else{f=z<0?5:4;s=x/d;t=y/d}
   s=s*159+159.5;t=t*159+159.5;
   const i=s|0,j=t|0,idx=3*(f*102400+j*320+i),r=s-i,h=t-j;
   const A=(1-r)*(1-h),B=r*(1-h),C=(1-r)*h,D=r*h;
   const x0=tex[idx]*A+tex[idx+3]*B+tex[idx+960]*C+tex[idx+963]*D;
   const x1=tex[idx+1]*A+tex[idx+4]*B+tex[idx+961]*C+tex[idx+964]*D;
   const x2=tex[idx+2]*A+tex[idx+5]*B+tex[idx+962]*C+tex[idx+965]*D;
   return (x0|0)|((x1|0)<<8)|((x2|0)<<16);
 }

 // Dispatch the same two ray intersections to the graphics processor when available.
 // The fallback uses the same optical model, lighting and face order.
 let accelerator;
 function initGL(){
  const canvas=document.createElement('canvas');
  const gl=canvas.getContext('webgl',{alpha:true,antialias:false,depth:false,stencil:false,premultipliedAlpha:false,preserveDrawingBuffer:false});
  if(!gl || !gl.getShaderPrecisionFormat || !(gl.getParameter(gl.MAX_TEXTURE_SIZE)>=1920))return null;
  if(gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT).precision<16)return null;
  const program=gl.createProgram();
  function stage(type,src){
    const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(program,s);gl.deleteShader(s);
  }
  stage(gl.VERTEX_SHADER,'attribute vec2 v;void main(){gl_Position=vec4(v,0.,1.);}');
  stage(gl.FRAGMENT_SHADER,`precision highp float;
uniform sampler2D atlas;
uniform float side;
uniform vec3 axis0, axis1, axis2;
uniform vec2 lightPos, touchPos, tide;
uniform float drag, fast, inkMode;

vec3 stoneAt(vec3 ray) {
  vec3 a=abs(ray);
  float f;
  vec2 uv;
  if(a.x>a.y && a.x>a.z) {
    f=ray.x<0.0?1.0:0.0;
    uv=ray.zy/a.x;
  } else if(a.y>a.z) {
    f=ray.y<0.0?3.0:2.0;
    uv=ray.xz/a.y;
  } else {
    f=ray.z<0.0?5.0:4.0;
    uv=ray.xy/a.z;
  }
  vec2 tc=(uv*159.0+vec2(160.0,160.0+f*320.0))/vec2(320.0,1920.0);
  return texture2D(atlas,tc).rgb;
}
// XOR of the low ten bits. GLSL ES 1.00 has no bitwise integer operators.
float fibre(vec2 ij){
  vec2 seed=(ij+vec2(7.,31.))*vec2(5.,27.);
  vec4 small=vec4(1.,2.,4.,8.);
  vec4 large=small*16.;
  vec4 lo=mod(floor(seed.x/small)+floor(seed.y/small),2.);
  vec4 hi=mod(floor(seed.x/large)+floor(seed.y/large),2.);
  vec2 top=vec2(256.,512.);
  vec2 ends=mod(floor(seed.x/top)+floor(seed.y/top),2.);
  return (dot(lo,small)+dot(hi,large)+dot(ends,top))/1024.;
}
void main(){
  vec2 pixel=vec2(gl_FragCoord.x,side-gl_FragCoord.y);
  vec2 xy=pixel*2./side-1.;
  float z2=1.-dot(xy,xy);
  if(z2<=0.){gl_FragColor=vec4(0.);return;}
  float z=sqrt(z2);
  vec3 point=vec3(xy,z);
  float u=dot(point,axis0),v=dot(point,axis1),w=dot(point,axis2);
  vec3 val=stoneAt(inkMode>.5?vec3(v,-w,-u):vec3(u,v,w));
  float s=val.x,l=val.y,r=val.z,g=fibre(floor(pixel));
  vec2 delta=xy-touchPos;
  float contact=drag/(1.+6.*dot(delta,delta));
  vec3 col;
  float alpha;
  if(inkMode>.5){
    float scrape=(.81*v-.33*u+.04*w+.11*s)*76.;
    float pencil=(abs(scrape-floor(scrape+.5))<.085?1.:0.)*max(0.,r-.46)*62.;
    float plume=.52*xy.x+.13*xy.y-.18*w+.21*s+.19*r;
    float fall=clamp((.86-plume)*4.4,0.,1.);
    float ash=max(0.,plume-.32)*84.;
    float stain=9.+s*24.+r*11.+ash+pencil+g*13.-5.*z;
    float seam=min(1.,l*l*.92+l*.15)*(.61+.28*contact)*(.92+.19*w);
    float rust=clamp((u-v*.4-.68)*8.,0.,1.);
    col=stain*vec3(1.,.92,.87)+seam*(vec3(211.,193.,167.)-rust*vec3(57.,180.,154.));
    alpha=min(1.,z2*10.)*fall*(.83-.07*g);
  }else{
    float h=dot(xy,lightPos),limb=(1.-z)*(1.-z);
    float veins=clamp(1.04*l*l+.25*l,0.,1.);
    float rim=limb*(.19+.81*max(0.,h));
    float crack=.5+.48*dot(tide,vec2(u,v));
    float ridge=v*.71+u*.39-.71*tide.x+.09*s-.1;
    float run=1./(1.+92.*ridge*ridge);
    float thermal=.35+.25*crack+.58*run+contact*1.19+.23*fast;
    float hot=veins*thermal;
    float slope=1.04*(r-.52)+.42*(s-.41);
    float light=max(0.,h-.65*z+.65*slope),face=min(1.5,light*light*1.6);
    float shadow=.38+.57*max(0.,h*.68+z*.5);
    float grain=.1+.62*s+.45*r+.15*g;
    float depth=9.+grain*grain*37.*shadow+4.*g+.4*contact;
    float copper=face*(grain*118.+28.)+rim*122.;
    col=depth*vec3(1.,.69,.5)+copper*vec3(1.,.745,.495)+hot*vec3(270.,121.,39.)+hot*hot*vec3(133.,104.,78.);
    alpha=min(1.,z2*side*.47);
  }
  gl_FragColor=vec4(col/255.,alpha);
}
`);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const loc=gl.getAttribLocation(program,'v');
  gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
  const names=['axis0','axis1','axis2','side','lightPos','touchPos','tide','drag','fast','inkMode','atlas'],u={};
  for(const name of names)u[name]=gl.getUniformLocation(program,name);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,320,1920,0,gl.RGB,gl.UNSIGNED_BYTE,tex);
  gl.uniform1i(u.atlas,0);
  if(gl.getError()!==gl.NO_ERROR)return null;
  canvas.addEventListener('webglcontextlost',()=>{accelerator=null});
  let first=true;
  return function(c,n,m,a,b,p,su,sv,ink,cx,cy,rx,ry){
    if(gl.isContextLost())return false;
    if(canvas.width!==n){
      canvas.width=n;canvas.height=n;gl.viewport(0,0,n,n);
      gl.uniform1f(u.side,n);first=true;
    }
    gl.uniform3f(u.axis0,m[0],m[1],m[2]);gl.uniform3f(u.axis1,m[3],m[4],m[5]);gl.uniform3f(u.axis2,m[6],m[7],m[8]);
    gl.uniform2f(u.lightPos,a,b);gl.uniform2f(u.touchPos,p.dx,p.dy);gl.uniform2f(u.tide,su,sv);
    gl.uniform1f(u.drag,p.force);gl.uniform1f(u.fast,p.fast);gl.uniform1f(u.inkMode,ink?1:0);
    gl.drawArrays(gl.TRIANGLES,0,3);
    if(first){if(gl.getError()!==gl.NO_ERROR)return false;first=false}
    c.save();c.globalCompositeOperation='source-over';c.globalAlpha=1;
    c.drawImage(canvas,cx-rx,cy-ry,rx*2,ry*2);c.restore();return true
  }
 }

 function allocate(n){
  n0=n;out=new Uint8ClampedArray(n*n*4);norm=new Float32Array(n*n*4);
  for(let j=0,jj=0;j<n;j++)for(let i=0;i<n;i++,jj+=4){
    let x=(i+.5)*2/n-1,y=(j+.5)*2/n-1;
    norm[jj]=x;norm[jj+1]=y;norm[jj+2]=sqrt(max(0,1-x*x-y*y));
    norm[jj+3]=((Math.imul(i+7,33797)^Math.imul(j+31,31771))&1023)/1024;
  }
  if(typeof document!=='undefined'&&typeof ImageData!=='undefined'){
   canvas=document.createElement('canvas');canvas.width=canvas.height=n;
   pen=canvas.getContext('2d');img=new ImageData(out,n,n)
  }
 }
 return function(c,t,p){
  if(!tex)init();
  if(!tex)return localSurface(c,p.i,t,p.spin);
  const m=p.mat,n=192;
  const ink=p.i===2,angle=3.96+.4*sin(t*.57-.66)+p.force*(.48*p.dx-.19*p.dy);
  const a=cos(angle),b=sin(angle),drag=p.force;
  const tx=p.dx,ty=p.dy,edge=sin(.62*t),su=sin(1.65*t),sv=cos(1.65*t);
  const rx=ink?437:453,ry=ink?431:444,cx=ink?530:532,cy=ink?883:1130;
  if(accelerator!==null&&typeof document!=='undefined'){
    try{
     if(!accelerator)accelerator=initGL();
     if(accelerator&&accelerator(c,p.mini?360:720,m,a,b,p,su,sv,ink,cx,cy,rx,ry))return;
     accelerator=null;
    }catch{accelerator=null}
  }
  if(n0!==n)allocate(n);
  const A=m[0],B=m[1],C=m[2],D=m[3],E=m[4],F=m[5],G=m[6],H=m[7],I=m[8];
  for(let i=0;i<norm.length;i+=4){
   const z=norm[i+2];if(!z)continue;
   const x=norm[i],y=norm[i+1],g=norm[i+3],u=x*A+y*B+z*C,v=x*D+y*E+z*F,w=x*G+y*H+z*I;
   const lookup=ink?sample(v,-w,-u):sample(u,v,w),s=(lookup&255)/255,l=((lookup>>8)&255)/255,r=(lookup>>16)/255;
   const d=x-tx,h=y-ty,contact=drag/(1+6*(d*d+h*h));
   if(ink){
     const scrape=.81*v-.33*u+.04*w+.11*s;
     const scrape2=abs(scrape*76-Math.round(scrape*76));
     const pencil=(scrape2<.085?1:0)*max(0,r-.46)*62;
     const plume=.52*x+.13*y-.18*w+.21*s+.19*r;
     const fall=min(1,max(0,(.86-plume)*4.4));
     const ash=max(0,plume-.32)*84;
     const stain=9+s*24+r*11+ash+pencil+g*13-5*z;
     const seam=min(1,l*l*.92+l*.15)*(.61+.28*contact)*(.92+.19*w);
     const rust=max(0,min(1,(u-v*.4-.68)*8));
     out[i]=stain+seam*(211-57*rust);
     out[i+1]=stain*.92+seam*(193-180*rust);
     out[i+2]=stain*.87+seam*(167-154*rust);
     out[i+3]=255*min(1,z*z*10)*fall*(.83-.07*g);
   }else{
     const h=x*a+y*b,limb=(1-z)*(1-z);
     const veins=max(0,min(1,1.04*l*l+.25*l));
     const rim=limb*(.19+.81*max(0,h));
     const crack=(.5+.48*(su*u+sv*v));
     const run=1/(1+92*(v*.71+u*.39-.71*su+.09*s-.1)**2);
     const thermal=(.35+.25*crack+.58*run+contact*1.19+.23*p.fast);
     const hot=veins*thermal;
     const slope=1.04*(r-.52)+.42*(s-.41);
     const light=max(0,h-.65*z+.65*slope),face=min(1.5,light*light*1.6);
     const shadow=.38+.57*max(0,h*.68+z*.5);
     const grain=.1+.62*s+.45*r+.15*g;
     const depth=9+grain*grain*37*shadow+4*g+.4*contact;
     const copper=face*(grain*118+28)+rim*122;
     const flash=hot*hot;
     out[i]=depth+copper+hot*270+flash*133;
     out[i+1]=depth*.69+copper*.745+hot*121+flash*104;
     out[i+2]=depth*.5+copper*.495+hot*39+flash*78;
     out[i+3]=255*min(1,z*z*n*.47);
   }
  }
  c.save();c.globalAlpha=1;c.globalCompositeOperation='source-over';
  if(typeof c.orbPixels==='function')c.orbPixels(out,n,cx-rx,cy-ry,2*rx,2*ry);
  else if(img){pen.putImageData(img,0,0);c.drawImage(canvas,cx-rx,cy-ry,2*rx,2*ry)}
  c.restore()
 }
})();

// Engraved latitudes run continuously around a turning sphere. The two moving
// vortices sweep around the normal to the lens at the point of contact.
const swissLife=(()=>{
 const {sin,cos,sqrt,PI,min,max,abs,exp}=Math,TAU=PI*2;
 const ink='#121413',blank='#f6f6f1',sun='#f34217',R=427,cx=534,cy=1133;
 const unit=[1,0,0,0,1,0,0,0,1];
 function disc(c,x,y,r,col){c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,TAU);c.fill()}
 const M=256,blades=Array.from({length:M+1},(_,i)=>{let lon=i*TAU/M;return [sin(lon),cos(lon),sin(lon*3),cos(lon*3),sin(lon*5),cos(lon*5)]});
 const waveX=new Float32Array(M+1),waveZ=new Float32Array(M+1),waveA=new Float32Array(M+1),waveB=new Float32Array(M+1);
 return function swissLife(c,t,p){
  c.save();c.fillStyle=blank;c.fillRect(0,611,1080,1129);pastel(c,0,p);
  const k=p.force,spin=p.spin||0,tilt=p.tilt||0,roll=p.roll||0;
  const theta=-.8+.33*sin(.79*t-.33)+.081*sin(1.55*t)+.21*p.dx*k+.12*sin(spin)+.1*sin(tilt);
  const d=min(417+38*cos(1.14*t)-54*p.dy*k,392/max(.02,cos(theta)),366/max(.02,-sin(theta)));
  const ax=cx+cos(theta)*d,ay=cy+sin(theta)*d;
  disc(c,ax,ay,135+9*k,sun);
  c.beginPath();c.arc(cx,cy,R,0,TAU);c.clip();c.fillStyle=blank;c.fillRect(100,698,868,869);pastel(c,0,p);
  c.strokeStyle=ink;c.lineJoin='round';c.lineCap='round';
  const twist=.5+.5*cos(t*.459-.82),twin=1-twist;
  const twistRad=(.61+twist*2.61+.36*sin(1.44*t)+.46*k);
  const centerX=cx+56*sin(.87*t+spin)+k*p.dx*94,centerY=cy+44*cos(.92*t+tilt)+k*p.dy*104;
  const ex=(centerX-cx)/R,ey=(centerY-cy)/R,ez=sqrt(1-ex*ex-ey*ey);
  const turn=.72*t+roll+spin*.45+tilt*.38,offX=cos(turn)*162,offY=sin(turn)*162;
  const swirl=(2.45+.54*sin(t*1.59))*twin*twin;
  const events=p.events.filter(r=>r.age<1.9).slice(-2);
  const mat=p.mat||unit;
  const angle=(p.mat?0:roll)+.27*sin(.92*t)+(.48+.33*twin)*sin(.73*t)+.16*p.dx*k;
  const ca=cos(angle),sa=sin(angle);
  const pitch=(p.mat?0:tilt)+.24*sin(.76*t),cp=cos(pitch),sp=sin(pitch);
  const yaw=(p.mat?0:spin)+t*.28,yc=cos(yaw),ys=sin(yaw),v1=.7*sin(1.41*t),v2=.92*t,c1=cos(v1),s1=sin(v1),c2=cos(v2),s2=sin(v2);
  const focus=sin(.8*t)*.37;
  for(let j=0;j<=M;j++){
   let a=blades[j];
   waveX[j]=a[0]*yc+a[1]*ys;
   waveZ[j]=a[1]*yc-a[0]*ys;
   waveA[j]=a[2]*c1+a[3]*s1;
   waveB[j]=a[4]*c2+a[5]*s2;
  }
  for(let n=-35;n<=35;n++){
   let lat=n*PI/72,env=exp(-((lat-focus)**2)/.28),a=.158*env+.043,b=.061*cos(lat)*cos(lat);
   const meridian=cos(lat);
   c.lineWidth=2.68+env*.48+1.86*meridian-.37*twist;
   c.beginPath();
   let last=false;
   for(let j=0;j<=M;j++){
    const latW=lat+meridian*(a*waveA[j]+b*waveB[j]);
    const r=cos(latW),h=sin(latW),dep=r*waveZ[j],V=dep*cp-h*sp;
    let u=r*waveX[j],w=h*cp+dep*sp;
    const A=ca*u-sa*w,B=sa*u+ca*w;
    let front=mat[2]*A+mat[5]*B+mat[8]*V;
    if(front<-.07){last=false;continue}
    let X=mat[0]*A+mat[3]*B+mat[6]*V,H=mat[1]*A+mat[4]*B+mat[7]*V;
    // Rodrigues rotation about the lens's local normal keeps the rim round
    // even as the player pulls the centre of the vortex towards the horizon.
    const dot=ex*X+ey*H+ez*front;
    const r2=2*R*R*(1-dot),z=1-r2/196000;
    if(z>0){
      const a=twistRad*z*z*z*(.76+.40/(.45+r2/45800)),ca=cos(a),sa=sin(a),q=(1-ca)*dot;
      const boost=1+.23*z*z;
      const D=sqrt(max(.001,1-boost*boost*(1-dot*dot)))-boost*dot;
      const u=ca*X+sa*(ey*front-ez*H)+ex*q;
      const v=ca*H+sa*(ez*X-ex*front)+ey*q;
      front=boost*(ca*front+sa*(ex*H-ey*X)+ez*q)+ez*D;
      X=boost*u+ex*D;H=boost*v+ey*D
    }
    if(front<-.001){last=false;continue}
    let x=cx+R*X,Y=cy+R*H;
    if(k>.001){
     const dx=x-p.x,dy=Y-p.y,D=dx*dx+dy*dy;
     const jolt=k*exp(-D/65300)*front*front;
     Y+=jolt*(-dy*.31+39*cos(dx*.014-.91*t));
    }
    for(let j=0;j<events.length;j++){
     const q=events[j];
     const dx=x-q.x,dy=Y-q.y,age=q.age;
     const dist=sqrt(dx*dx+dy*dy)+.01,d=dist-488*age;
     if(abs(d)<161){const a=20*(1-age/1.9)*sin(.024*d)*exp(-d*d/8910)*front/dist;x+=dx*a;Y+=dy*a}
    }
    if(swirl>.011){
     for(let side=-1;side<=1;side+=2){
      const dx=x-cx-side*offX,dy=Y-cy-side*offY;
      const z=1-(dx*dx+dy*dy)/81000;
      if(z>0){
       let a=side*swirl*z*z*z,h=cos(a),s=sin(a);
       x+=(h-1)*dx-s*dy;Y+=s*dx+(h-1)*dy
      }
     }
    }
    if(!last)c.moveTo(x,Y);else c.lineTo(x,Y);last=true
   }
   c.stroke()
  }
  c.restore()
 }
})();


// Photographic solar prominences. Displace a seamless turbulent field in polar
// coordinates, so the flame sheets rise from the stone and fold in the wind.
const firefilm=(()=>{
 const {floor,min,max,sin,cos,abs,exp,sqrt,PI,atan2}=Math,TAU=PI*2;
 const sat=x=>min(1,max(0,x)), smooth=x=>(x=sat(x),x*x*(3-2*x));
 const ox=532,oy=1130,rx=452.5,ry=442.5,r=448,span=1216;
 let nt,stations,dim=0,out,canvas,ctx,img,phase=11689;
 const rand=()=>((phase=Math.imul(phase,1664525)+1013904223>>>0)/4294967296);
 const glitter=Array.from({length:144},()=>[rand(),rand(),rand(),rand(),rand()]);
 const hot=new Float32Array(1024),lift=new Float32Array(1024),flow=new Float32Array(1024);
 // Dispatch the same two ray intersections to the graphics processor when available.
 // The fallback uses the same optical model, lighting and face order.
 let accelerator;
 function initGL(){
  const canvas=document.createElement('canvas');
  const gl=canvas.getContext('webgl',{alpha:true,antialias:false,depth:false,stencil:false,premultipliedAlpha:false,preserveDrawingBuffer:false});
  if(!gl || !gl.getShaderPrecisionFormat || !(gl.getParameter(gl.MAX_TEXTURE_SIZE)>=1920))return null;
  if(gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT).precision<16)return null;
  const program=gl.createProgram();
  function stage(type,src){
    const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(program,s);gl.deleteShader(s);
  }
  stage(gl.VERTEX_SHADER,'attribute vec2 v;void main(){gl_Position=vec4(v,0.,1.);}');
  stage(gl.FRAGMENT_SHADER,`precision highp float;
uniform sampler2D cloudMap;
uniform sampler2D edgeMap;
uniform float side;
uniform vec3 currents;
const float tau=6.28318530718;
float cloud(vec2 xy){
 return texture2D(cloudMap,(xy+.5)/512.).r*4.-2.;
}
float sc(float x){
 float h=clamp(x,0.,1.);
 return h*h*(3.-2.*h);
}
void main(){
 vec2 xy=(vec2(gl_FragCoord.x,side-gl_FragCoord.y)/side-.5)*1216.;
 vec2 ratio=xy/vec2(452.5,442.5);
 float z=(length(ratio)-1.)*448.;
 if(z< -27.||z>144.||abs(xy.y)>540.||xy.x< -532.||xy.x>548.){gl_FragColor=vec4(0.);return;}
 float angle=atan(ratio.y,ratio.x)/tau+.5;
 vec3 rim=texture2D(edgeMap,vec2(angle+.5/1024.,.5)).rgb;
 float heat=rim.r*1.5;
 float flow=rim.b*4.-2.;
 float h=max(0.,z),alt=h*(rim.g*.044);
 if(alt>1.28||heat<.008){gl_FragColor=vec4(0.);return;}
 float x=angle*2048.-h*flow,y=z-currents.y;
 float curl=cloud(vec2(x*.5-currents.x,-y*.31+46.));
 float twist=cloud(vec2(x*.5+102.-currents.x,y*.44+39.));
 float u=x-(12.+.35*h)*curl-8.*twist-currents.z;
 float v=y*.58+19.*twist-6.*curl;
 float shear=cloud(vec2(u,v));
 float gas=cloud(vec2(u+16.*shear+177.,v+7.*shear));
 float fine=cloud(vec2(u*2.+28.*shear+currents.x,v*1.6+9.*gas-27.));
 float fume=.25+.29*gas+.17*shear+.105*fine+.16*curl-alt;
 float tongue=sc((fume+.12)*3.6),core=sc((fume-.06)*2.61);
 float lick=1./(1.+170.*(fume+.045)*(fume+.045));
 float glow=1./(1.+alt*alt*14.);
 float edge=1./(1.+.022*z*z);
 float alpha=sc((540.-abs(xy.y))/33.)*sc((144.-z)/35.)*sc((z+26.)/24.);
 float volume=heat*(.62+.38*heat);
 float warmth=.12*glow+.57*tongue+.22*lick+.26*core+.29*edge;
 float lum=clamp(.11+.36*tongue+.32*core+.13*edge+.19*gas+.1*heat-.21*alt,0.,1.);
 gl_FragColor=vec4(1.,(43.+166.*lum*lum+17.*lick)/255.,(5.+117.*lum*lum*lum*lum+10.*edge)/255.,alpha*min(1.,volume*warmth));
}
`);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const loc=gl.getAttribLocation(program,'v');
  gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
  const sideUniform=gl.getUniformLocation(program,'side');
  const currents=gl.getUniformLocation(program,'currents');
  const boundary=new Uint8Array(1024*4);
  const shape=Uint8Array.from(nt,a=>Math.round(255*sat(.5+.25*a)));
  function send(tex,name,mode,width,height,bytes){
    gl.activeTexture(gl.TEXTURE0+tex);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
    gl.texImage2D(gl.TEXTURE_2D,0,mode,width,height,0,mode,gl.UNSIGNED_BYTE,bytes);
    gl.uniform1i(gl.getUniformLocation(program,name),tex)
  }
  send(0,'cloudMap',gl.LUMINANCE,512,512,shape);
  send(1,'edgeMap',gl.RGBA,1024,1,boundary);
  if(gl.getError()!==gl.NO_ERROR)return null;
  canvas.addEventListener('webglcontextlost',()=>{accelerator=null});
  let first=true;
  return function(n,step,climb,wind){
    if(gl.isContextLost())return null;
    if(canvas.width!==n){
      canvas.width=n;canvas.height=n;gl.viewport(0,0,n,n);
      gl.uniform1f(sideUniform,n);first=true;
    }
    for(let i=0;i<1024;i++){
      boundary[4*i]=Math.round(hot[i]*170);
      boundary[4*i+1]=Math.round(lift[i]*(255/.044));
      boundary[4*i+2]=Math.round(255*(.5+.25*flow[i]));
      boundary[4*i+3]=255;
    }
    gl.activeTexture(gl.TEXTURE1);
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,1024,1,gl.RGBA,gl.UNSIGNED_BYTE,boundary);
    gl.uniform3f(currents,step,climb,wind);
    gl.drawArrays(gl.TRIANGLES,0,3);
    if(first){if(gl.getError()!==gl.NO_ERROR)return null;first=false}
    return canvas
  }
 }

 function buildNoise(){
   nt=new Float32Array(512*512);
   let scale=.91;
   for(let s=16;s<=512;s*=2){
    const v=new Float32Array(s*s),m=s-1;
    for(let i=0;i<v.length;i++)v[i]=scale*(rand()*2-1);
    for(let y=0;y<512;y++){
     let q=y*s/512,iy=q|0,b=(iy+1)&m,h=smooth(q-iy);
     for(let x=0;x<512;x++){
      let p=x*s/512,ix=p|0,a=(ix+1)&m,u=smooth(p-ix);
      nt[y*512+x]+=(1-h)*((1-u)*v[iy*s+ix]+u*v[iy*s+a])+h*((1-u)*v[b*s+ix]+u*v[b*s+a])
     }
    }
    scale*=.523;
   }
 }
 function cloud(x,y){
   const u=floor(x),v=floor(y),a=x-u,b=y-v;
   const i=u&511,j=(u+1)&511,k=(v&511)<<9,l=((v+1)&511)<<9;
   const x0=nt[k+i],x1=nt[l+i];
   return x0+(nt[k+j]-x0)*a+b*(x1-x0+a*(nt[l+j]-x1-nt[k+j]+x0));
 }
 function prep(n){
   if(!nt)buildNoise();
   out=new Uint8ClampedArray(4*n*n);dim=n;
   let sta=new Float32Array(n*n*2),k=0;
   for(let j=0;j<n;j++){
    const dy=(j+.5-n*.5)*span/n,yy=dy/ry;
    for(let i=0;i<n;i++){
     const dx=(i+.5-n*.5)*span/n,xx=dx/rx;
     const z=(sqrt(xx*xx+yy*yy)-1)*r;
     if(z< -27||z>144||abs(dy)>540||dx< -532||dx>548)continue;
     let a=atan2(yy,xx)/TAU+.5;
     sta[k++]=(j*n+i)*4;sta[k++]=z;sta[k++]=a*1024;
     sta[k++]=smooth((540-abs(dy))/33)*smooth((144-z)/35);
    }
   }
   stations=sta.slice(0,k);
   if(typeof document!=='undefined'){
    canvas=document.createElement('canvas');canvas.width=n;canvas.height=n;ctx=canvas.getContext('2d');
    if(typeof ImageData!=='undefined')img=new ImageData(out,n,n);
   }
 }
 return function firefilm(c,t,p){
   const f=p.force||0,spin=p.spin||0,mini=p.mini,n=200;
   if(!nt)buildNoise();
   const a=atan2((p.y-oy)/ry,(p.x-ox)/rx),alignment=sat(Math.hypot(p.x-ox,p.y-oy)/210);
   const breeze=sin(t*1.14),orb=.105*spin;
   const fronts=(p.events||[]).slice(-3).filter(e=>e.age<1.86).map(e=>({
      angle:atan2((e.y-oy)/ry,(e.x-ox)/rx),reach:e.age*2.51,
      gain:smooth(e.age*7)*(1-smooth((e.age-.36)/1.5))
   }));
   for(let i=0;i<1024;i++){
     const ang=i*(TAU/1024)-PI;
     let burst=0;
     for(const m of fronts){
       const u=Math.acos(max(-1,min(1,cos(m.angle-ang))))-m.reach;
       burst+=m.gain/(1+u*u*17)
     }
     const dir=.12+.88*exp(4.62*(cos(ang-a)-1));
     const source=(1-alignment)*.32+alignment*dir;
     const vent=.5+.5*cos(ang*3-t*.89-2*orb+.8*sin(ang*5+t*1.37));
     const bloom=cos(ang*2-1.91-.6*breeze);
     const wisp=.6+.4*cloud(i*.5-18*t-11*spin,t*12+29);
     const fire=.14+.15*vent+.245*max(0,bloom)+.47*burst+f*(.29+.58*source);
     const j=min(fire*(.48+.86*wisp),1.37);
     hot[i]=j;lift[i]=.67/(16+64*j);
     flow[i]=.52+.46*sin(ang*3-t*.81)+.54*sin(ang*2+orb)+.16*breeze;
   }
   const step=23*t+spin*8,climb=t*86,wind=t*57+spin*14;
   let surface=null;
   if(accelerator!==null&&typeof document!=='undefined'){
    try{
     if(!accelerator)accelerator=initGL();
     if(accelerator)surface=accelerator(mini?360:480,step,climb,wind);
     if(!surface)accelerator=null
    }catch{accelerator=null}
   }
   if(!surface&&dim!==n)prep(n);
   if(!surface)for(let k=0;k<stations.length;k+=4){
    const o=stations[k],z=stations[k+1],ang=stations[k+2],s=ang&1023,d=(s+1)&1023,w=ang-s,heat=hot[s]+w*(hot[d]-hot[s]);
    const h=max(0,z),height=h*(lift[s]+w*(lift[d]-lift[s])),fade=stations[k+3];
    if(height>1.28||heat<.008){out[o+3]=0;continue}
    const x=ang*2-h*(flow[s]+w*(flow[d]-flow[s])),y=z-climb;
    const curl=cloud(x*.5-step,-y*.31+46);
    const twist=cloud(x*.5+102-step,y*.44+39);
    const u=x-(12+.35*h)*curl-8*twist-wind;
    const v=y*.58+19*twist-6*curl;
    const shear=cloud(u,v);
    const gas=cloud(u+16*shear+177,v+7*shear);
    const fine=cloud(u*2+28*shear+step,v*1.6+9*gas-27);
    const fume=.25+.29*gas+.17*shear+.105*fine+.16*curl-height;
    const tongue=smooth((fume+.12)*3.6), core=smooth((fume-.06)*2.61);
    const lick=1/(1+170*(fume+.045)*(fume+.045));
    const glow=1/(1+height*height*14);
    const edge=1/(1+.022*z*z);
    let alpha=fade*smooth((z+26)/24);
    const volume=heat*(.62+.38*heat);
    const warmth=.12*glow+.57*tongue+.22*lick+.26*core+.29*edge;
    const emissive=volume*warmth;
    const lum=sat(.11+.36*tongue+.32*core+.13*edge+.19*gas+.1*heat-.21*height);
    out[o]=255;out[o+1]=43+166*lum*lum+17*lick;
    out[o+2]=5+117*lum*lum*lum*lum+10*edge;
    out[o+3]=255*alpha*min(1,emissive);
   }
   c.save();c.globalCompositeOperation='lighter';c.globalAlpha=1;
   const left=ox-span*.5,top=oy-span*.5;
   if(surface)c.drawImage(surface,left,top,span,span);
   else if(typeof c.orbPixels==='function')c.orbPixels(out,n,left,top,span,span);
   else if(img){ctx.putImageData(img,0,0);c.drawImage(canvas,left,top,span,span)}
   for(let i=0;i<glitter.length;i++){
    const d=glitter[i],life=t*(.38+.85*d[1])+d[2],age=life-floor(life);
    const angle=d[0]*TAU-PI+orb*.6+age*(.2+.13*d[4])+sin(t*3+i)*.008*age;
    const e=hot[floor((angle+PI)*1024/TAU)&1023];
    const power=min(1,1.1*e)*sin(age*PI)**2;
    if(power<.038)continue;
    const alt=age*(46+125*d[3])*(.6+.36*e),x=ox+cos(angle)*(rx+alt),y=oy+sin(angle)*(ry+alt);
    let v=power*smooth((abs(y-oy)<535?535-abs(y-oy):0)/60);
    if(v<.025)continue;
    let radius=.67+1.53*d[4]**2;
    c.fillStyle='#ff6c19';c.globalAlpha=v*.17;c.beginPath();c.arc(x,y,radius*2.2,0,TAU);c.fill();
    c.fillStyle=d[4]>.68?'#ffeab4':'#ffad53';c.globalAlpha=v;
    c.beginPath();c.ellipse(x,y,radius,radius*(1+.73*d[4]),angle-.78,0,TAU);c.fill()
   }
   c.restore()
 }
})();

// The root and lateral branches are surveyed on the 1080 × 2340 Archive plate.
const archiveLife = (() => {
  const {sin,cos,PI,exp,hypot,min,max,floor,pow} = Math;
  const tau = PI*2, ox=532, oy=1130, rx=452.5, ry=442.5;
  const sat = x => min(1,max(0,x));
  const smooth = x => (x=sat(x),x*x*(3-2*x));
  const sq = x => x*x;
  let seed=4157;
  const rand = () => ((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const dust = Array.from({length:145},(_,i)=>({
    start:rand()*tau, speed:.037+rand()*.073,
    band:535+rand()*96,depth:rand(), phase:rand()*tau,grain:rand()
  }));
  const corona=Array.from({length:19},()=>({a:rand()-.5,r:34+rand()*91,o:rand()}));
  const amber='255,150,51', ivory='255,221,150', core='255,247,219';
  const alpha=(rgb,f)=>'rgba('+rgb+','+sat(f)+')';
  function glow(c,x,y,r,rgb,strength){
    if(strength<.003)return;
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,alpha(rgb,strength));
    g.addColorStop(.28,alpha(rgb,strength*.51));
    g.addColorStop(.63,alpha(rgb,strength*.12));
    g.addColorStop(1,alpha(rgb,0));
    c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
  }
  function sparks(c,t,p,f,angle){
    c.save();
    c.translate(ox,oy);c.rotate(-.38);
    for (const m of dust){
      const a=m.start+t*m.speed;
      let x=cos(a)*m.band,y=sin(a)*(m.band*.887-41)+13*cos(a*2+m.phase);
      const r=hypot(x,y), z=m.depth;
      if(r<449)continue;
      x+=p.dx*f*16*(z-.5); y+=p.dy*f*20*(z-.5);
      const o=smooth((r-449)/43)*(.55+.45*sin(a*5+t*(.8+z)+m.phase))*(.32+.45*z);
      if(o<.03)continue;
      const w=1.1+pow(m.grain,4)*2.5;
      c.fillStyle=alpha(ivory,o);
      c.beginPath();c.arc(x,y,w,0,tau);c.fill();
      if(w>3)glow(c,x,y,w*4,amber,o*.35);
    }
    c.restore();
  }
  function sunrise(c,t,p,f,angle){
    const x=ox+rx*cos(angle), y=oy+ry*sin(angle);
    c.save();
    c.beginPath();c.ellipse(ox,oy,rx,ry,0,0,tau);c.clip();
    c.globalCompositeOperation='source-over';
    const shade=c.createLinearGradient(x,y,2*ox-x,2*oy-y);
    shade.addColorStop(0,'rgba(8,3,0,0)');shade.addColorStop(.32,'rgba(8,3,0,.28)');shade.addColorStop(.88,'rgba(7,4,2,.07)');
    c.fillStyle=shade;c.fillRect(73,680,920,900);
    c.restore();
    c.save();
    c.translate(x,y);c.rotate(angle);
    const breath= .82+.14*sin(t*1.46)+.04*sin(t*3.42);
    c.save(); c.scale(.44,1);
    glow(c,0,0,326,amber,.31*breath+.13*f);
    glow(c,0,0,173,ivory,.44*breath+.14*f);
    c.restore();
    for (const k of corona){
      const a=k.a*.33+.017*sin(1.7*t+k.r);
      c.save();c.rotate(a);
      c.scale(1,.11);
      glow(c,k.r*.38,300*a,k.r,ivory,.025+.055*sq(sin(k.r+t*k.o)));
      c.restore();
    }
    glow(c,0,0,74,ivory,.87);glow(c,0,0,30,core,.94);
    c.save();c.scale(.034,1);glow(c,0,0,169,core,.84);c.restore();
    c.restore();
    c.save();
    const edge=c.createRadialGradient(x,y,0,x,y,271);
    edge.addColorStop(0,alpha(core,.96));edge.addColorStop(.63,alpha(ivory,.41));edge.addColorStop(1,alpha(amber,0));
    c.strokeStyle=edge;c.lineWidth=2.7;
    c.beginPath();c.ellipse(ox,oy,rx,ry,0,angle-.7,angle+.7);c.stroke();c.restore();
  }
  const mix=(a,b,v)=>a+(b-a)*v;
  function sample(P,u,k){
    const len=P.length-1,j=min(len-1,floor(u*len)),v=u*len-j;
    const a=P[max(j-1,0)][k],b=P[j][k],d=P[j+1][k],e=P[min(j+2,len)][k];
    return b+.5*v*(d-a+v*(2*a-5*b+4*d-e+v*(3*(b-d)+e-a)));
  }
  // A tapered moving spine, a wave of tension beneath the skin, and side-light.
  function plume(c,t,P,base,phase,angle,force,detail){
    const n=72,pts=[],sunx=ox+rx*cos(angle),suny=oy+ry*sin(angle);
    for(let i=0;i<=n;i++){
      const u=i/n,off=sin(PI*u)*base*.10;
      let x=sample(P,u,0),y=sample(P,u,1);
      x+=off*(sin(16*u-t*1.8+phase)+.2*sin(38*u-2*t+phase));y+=off*sin(18*u-t*2+phase*1.2);
      const w=base*max(0,sample(P,u,2))*(.94+.084*sin(14*u-t*3+phase)+.042*cos(u*43-phase-t*2)+.029*sin(133*u+phase));
      pts.push({x,y,w,u});
    }
    for(let i=0;i<=n;i++){
      const a=pts[max(i-1,0)],b=pts[min(i+1,n)],e=pts[i];
      const d=max(.01,hypot(b.x-a.x,b.y-a.y));
      e.nx=(b.y-a.y)/d;e.ny=(a.x-b.x)/d;
      const sx=sunx-e.x,sy=suny-e.y;
      e.li=(sx*e.nx+sy*e.ny)/max(1,hypot(sx,sy));
    }
    const contour=(add,dx,dy)=>{
      c.beginPath();
      for(let j=0;j<2;j++)for(let i=0;i<=n;i++){
        const e=pts[j?n-i:i],r=(e.w+add*sin(PI*e.u))*(j?-1:1);
        const x=e.x+e.nx*r+dx*sin(PI*e.u),y=e.y+e.ny*r+dy*sin(PI*e.u);
        if(i||j)c.lineTo(x,y);else c.moveTo(x,y);
      }
      c.closePath();
    };
    c.save();c.globalCompositeOperation='source-over';
    for(let j=0;j<3;j++){
      contour(7+j*7,13+j*5,15+j*8);
      c.fillStyle=alpha('6,2,0',.18-j*.055);c.fill();
    }
    contour(0,0,0);
    const coat=c.createLinearGradient(pts[0].x,pts[0].y,pts[n].x,pts[n].y);
    coat.addColorStop(0,'rgba(12,7,5,0)');coat.addColorStop(.17,'#160e0a');
    coat.addColorStop(.39,'#070505');coat.addColorStop(.66,'#120b08');coat.addColorStop(.92,'#050403');coat.addColorStop(1,'#170d06');
    c.fillStyle=coat;c.fill();
    c.lineJoin='round';c.lineCap='round';
    function rib(z,offset,w,col,o,i0,i1,frag){
      c.beginPath();
      for(let i=i0;i<=i1;i++){
        const q=pts[i],u=q.u;
        let h=q.w*(z+frag*(.074*sin(11*u+offset-1.27*t)+.033*sin(44*u+offset-t)+.02*sin(i*2.4+offset)));
        const X=q.x+h*q.nx,Y=q.y+h*q.ny;
        if(i===i0)c.moveTo(X,Y);else c.lineTo(X,Y);
      }
      c.strokeStyle=alpha(col,o);c.lineWidth=w;c.stroke();
    }
    for(let i=0;i<detail;i++){
      const z=2*i/(detail-1)-1,r=sin(i*47+phase);
      const shine=pow(Math.abs(z),3);
      rib(z,phase+i*.71,1.15+sq(r)*2.9,'169,103,57',(.04+.12*shine)*(.8+.45*r),2,n-4,.83);
      if(i%3===1)rib(z,phase+i*.71+.2,1.1,'9,3,1',.7,3,n-7,1);
    }
    c.globalCompositeOperation='lighter';
    for(const side of [-1,1]){
      for(let i=0;i<n;i+=4){
        const q=pts[i+2],u=q.u;
        const light=sat(q.li*side+.04);
        const k=(.084+.43*light)*smooth(u*5)*smooth((1-u)*9)*(.73+.26*sin(u*23-2.43*t+phase));
        if(k<.035)continue;
        rib(side*.96,.42+phase,6,amber,.14*k,i,i+4,.5);
        rib(side*.99,.74+phase,2.1,ivory,k,i,i+4,.43);
        if(detail>15)rib(side*.81,4.74+phase,1.15,ivory,k*.59,i,i+4,.96);
      }
      for(let j=0;j<3;j++)rib(side*(1.09+.11*j),j*8+phase,1.15,ivory,.065,6+((j*13+(side===1?12:0))%24),n-j*5-4,1.8);
    }
    for(let i=0;i<7;i++){
      const u=(t*.12+i*.618+phase*.1)%1,idx=floor(u*n);
      const q=pts[idx],b=pts[idx+1],r=u*n-idx,z=.92*cos(3*u+phase);
      const x=mix(q.x+q.nx*q.w*z,b.x+b.nx*b.w*z,r),y=mix(q.y+q.ny*q.w*z,b.y+b.ny*b.w*z,r);
      const amp=(.42+.49*force)*sq(sin(u*PI));
      glow(c,x,y,22,amber,amp*.32);glow(c,x,y,4,ivory,amp);
    }
    c.restore();
  }
  function awaking(c,t,p,f,angle){
    // A coronal streamer pulls away from the stone and folds back on itself.
    const lean=p.dx*f,up=p.dy*f;
    const a=.78*t,b=1.16*t;
    const S=sin(a),C=cos(a);
    function pos(u) {
      const r=sin(u*.5*PI), e=sin(u*PI);
      // Cubic through the base of the fault. Free end forms an open logarithmic curl.
      const an=-.085+u*(2.74+.63*S+.19*cos(b))-u*u*.29;
      let X=450+(.6+.4*e)*u*55;
      let x=454+X*sin(an),y=1465-842*(1-cos(an))*.46-136*e;
      let h=sin(PI*u*.5)**3;
      x+=h*(118*sin(b-.85)+132*lean)+e*59*sin(u*4.4-t);
      y+=h*(96*sin(1.64*t-2.6)+up*99)+e*36*cos(u*6.1-t*1.3);
      return [x,y]
    }
    // Erupting from the raised limb. Multiple independent brush strands.
    const curve=[];
    const adjust=(a,b,d)=>a+(b-a)*d;
    let x0=418,y0=1463;
    const tx=796+63*S+48*lean,ty=876+66*C+59*up;
    const k=1.9+1.12*sin(.91*t)+.34*sin(1.29*t+.8)+.39*f;
    const h=135+39*sin(t*1.08);
    for(let j=0;j<=86;j++){
      const u=j/86, v=1-u;
      let x,y;
      if(u<.62){
        const q=u/.62,z=1-q;
        x=417*z*z*z+3*550*q*z*z+3*(tx+152+53*C)*q*q*z+(tx+h)*q*q*q;
        y=1463*z*z*z+3*(1361-31*C)*q*z*z+3*(ty+273+28*S)*q*q*z+ty*q*q*q;
      }else{
        const q=(u-.62)/.38,angle=k*q+(.21+.77*cos(.91*t))*q*(1-q);
        x=tx+h*cos(angle)*(1-.52*q*q)-98*q*q+lean*69*q*q;
        y=ty-h*sin(angle)*(1-.38*q)+21*q*q;
      }
      const amp=sin(PI*u);
      x+=amp*8*sin(11*u-1.31*t);
      y+=amp*15*sin(8*u-t*1.21);
      curve.push([x,y,Math.min(1,u*6)*v*(1.06-.34*cos(u*8-t*1.27))]);
    }
    plume(c,t,curve,21,2.3,angle,f,24);
  }

  // Solar wind advects each filament along the tangent of the oblate limb.
  const umber='244,73,12',tangerine='255,127,37';
  const vents=Array.from({length:63},(_,i)=>({
    a:(i+rand()*.81)*tau/63,h:.55+.61*rand(),p:rand()*tau,
    rise:rand()*.57+.76,w:rand()*.8+.63,trail:rand()
  }));
  return function archiveLife(c,t,p){
    deepRock(c,t,p);pastel(c,1,p);
    const f=sat(p.force),base=3.98+.58*sin(t*.57-.66)+.065*sin(t*1.32);
    const angle=base+f*(3.965+.83*p.dx-.35*p.dy-base);
    c.save();if(!p.wide){c.beginPath();c.rect(0,586,1080,1165);c.clip()}c.globalCompositeOperation='lighter';
    sparks(c,t,p,f,angle);sunrise(c,t,p,f,angle);
    awaking(c,t,p,f,angle);firefilm(c,t,p);
    c.restore();
  };
})();

const inkLife = (() => {
  const {sin,cos,PI,exp,abs,min,max,pow,hypot} = Math, tau=2*PI;
  const fract=x=>x-Math.floor(x), sat=x=>min(1,max(0,x));
  const smooth=x=>(x=sat(x),x*x*(3-2*x));
  const rnd=n=>fract(sin(n*24.616+35.39)*8752.0276);
  const ink='#25211e', paper='#f7e6cd';
  function haze(c,t,wind){
    // Separate banks of fog settle in the valleys at different depths.
    c.fillStyle=paper;
    for(let i=0;i<27;i++){
      const u=fract(rnd(i+106)+t*(i%3===0?-.026:.038)+wind*.02);
      const x=u*1800-360;
      const y=1370+155*(i%3)+68*rnd(i+349)+20*sin(u*14+i)-.00062*(x-540)**2;
      c.save();c.translate(x,y);c.rotate((540-x)*.00067);
      c.scale(176+145*rnd(i+981),34+46*rnd(i+81));
      const m=c.createRadialGradient(0,0,0,0,0,1);
      m.addColorStop(0,'#fff4e1');m.addColorStop(.44,'rgba(255,243,220,0.60)');m.addColorStop(1,'rgba(255,244,225,0)');
      c.fillStyle=m;c.globalAlpha=(.20+.22*rnd(i+351))*smooth(u*7)*smooth((1-u)*7);
      c.fillRect(-1,-1,2,2);c.restore();
    }
  }
  function flock(c,t,wind){
    c.fillStyle=ink;
    for(let i=0;i<7;i++){
      const u=fract((t*.101+.27)-i*.027+.014*rnd(100+i));
      const x=1240-1480*u;
      const y=1221+192*sin(u*PI)+66*rnd(i+9)+11*sin(u*8+i*1.34)+19*wind;
      const size=i===0?1.23:.56+.42*rnd(i+816);
      const phase=t*(6.1+1.3*rnd(i+1))+5*i;
      // Fold at the wrist after the downstroke. Let the birds glide between strokes.
      const beat=.11+.89*smooth(.4+.66*sin(t*1.63+1.6*i));
      const elbow=-3+3.6*beat*sin(phase),tip=-4.3+9*beat*sin(phase-.69);
      c.save();c.translate(x,y+beat*cos(phase)*1.2);c.scale(size,size);c.rotate(.23*sin(u*8+i));
      c.globalAlpha=.84;
      c.beginPath();c.moveTo(-18,tip-1);c.quadraticCurveTo(-7,elbow-2,0,-.48);
      c.quadraticCurveTo(7,elbow-3,16,tip);
      c.quadraticCurveTo(7,elbow+.4,1.2,1.63);c.lineTo(-.1,3.1);c.lineTo(-1.8,1.58);
      c.quadraticCurveTo(-8,elbow+.4,-18,tip-1);c.fill();c.restore();
    }
  }
  // Restore the paper beneath the printed line so the whole connection can move.
  function valley(c){
    c.save();c.lineCap='round';c.lineJoin='round';
    c.beginPath();c.moveTo(533,1340);
    c.bezierCurveTo(531,1379,534,1386,567,1408);
    c.bezierCurveTo(599,1430,619,1465,561,1513);
    c.strokeStyle='#edd7bb';c.lineWidth=25;c.stroke();
    c.globalAlpha=.48;c.lineWidth=34;c.stroke();
    c.globalAlpha=.32;c.lineWidth=43;c.stroke();
    c.restore()
  }
  // A dry brush splits into bundles. Each filament shares a moving centreline
  // but lifts from the page at a different time and catches its own paper fibres.
  function split(c,pts,count,t,seed,col,force,ghost,trim=0){
    const path=[];
    const last=pts.length-1;
    for(let i=0;i<last;i++){
      let v0=pts[max(i-1,0)],v1=pts[i],v2=pts[i+1],v3=pts[min(i+2,last)];
      for(let j=0;j<8;j++){
        let h=j/8,h2=h*h,h3=h*h2;
        let w0=(1-h)**3/6,w1=(4-6*h2+3*h3)/6,w2=(1+3*h+3*h2-3*h3)/6,w3=h3/6;
        if(i===0){w0+=w2*(1-h)**3; w2*=1-(1-h)**3}
        if(i===last-1){w3+=w1*h**3; w1*=1-h**3}
        const interp=k=>w0*v0[k]+w1*v1[k]+w2*v2[k]+w3*v3[k];
        path.push({x:interp(0),y:interp(1),w:max(0,interp(2))});
      }
    }
    path.push({x:pts[last][0],y:pts[last][1],w:pts[last][2]});
    const N=path.length-1;
    for(let j=0;j<=N;j++){
      const a=path[max(j-1,0)],b=path[min(j+1,N)],d=path[j];
      const len=max(.01,hypot(b.x-a.x,b.y-a.y));
      d.nx=(b.y-a.y)/len;d.ny=(a.x-b.x)/len;
      const u=j/N;
      d.wave=smooth(len*.14)*(.98+.29*sin(u*15-2.71*t+seed)+.14*cos(u*23-t*3.2));
      d.pressure=.62+.39*cos(u*7.6-1.8*t+seed);
    }
    // Slight capillary bleed ties the hairlines together at moments of pressure.
    c.fillStyle=col;
    for(let j=0;j<3;j++){
      let h=.99-.33*j;
      c.globalAlpha=force*(ghost?.021:.033);
      c.beginPath();
      for(let hand of [1,-1])for(let m=0;m<=N;m++){
        let q=hand===1?m:N-m,a=path[q];
        let r=a.w*a.wave*(.42+.64*a.pressure)*h;
        let x=a.x+hand*a.nx*r,y=a.y+hand*a.ny*r;
        if(m===0&&hand===1)c.moveTo(x,y);else c.lineTo(x,y);
      }
      c.closePath();c.fill()
    }
    for(let j=0;j<count;j++){
      const n=seed*573+j,r=rnd(n),fine=j%6===0;
      let bias=(r*2-1)*(fine?1.5:1);
      if(j===0)bias=0;
      const d=rnd(n+382);
      let sweep=fract(t*.33+seed*.15+.22*rnd(n+35)+.5*(j%2));
      let start=Math.floor(N*(trim*smooth((sweep-.58)*2.78)+.14*r*r*(j%4===1?1:0)));
      let end=Math.round(N*min(1,1-(fine?0:.37*d**3)-trim*(1-smooth(sweep*2.8))));
      if(end<=start)continue;
      let fade=trim?smooth(7*sweep)*smooth(6*(1-sweep)):1;
      let w=ghost?.84:1;
      c.strokeStyle=col;c.lineWidth=j===0?1.92:.58+1.13*d;
      c.globalAlpha=force*w*fade*(j===0?.8:fine?.32:.13+.34*rnd(n+873));
      let ph=bias*2.5+seed+t*1.71;
      c.beginPath();
      for(let i=start;i<=end;i++){
        let u=i/N,a=path[i];
        let width=a.w*a.wave*(.84+.29*a.pressure);
        let drift=sin(u*9+ph)*width*(fine?.88:.32);
        let k=(rnd(n*67+i)-.5)*(fine?2:.83);
        let h=width*bias+drift+k;
        let x=a.x+a.nx*h+width*.22*sin(u*14-t*2.6+d*6+seed),y=a.y+a.ny*h+width*.19*cos(u*9-t*2.2+d*4);
        if(i===start||rnd(n*123+i)>(fine?.923:.985))c.moveTo(x,y);
        else c.lineTo(x,y)
      }
      c.stroke()
    }
  }
  function threads(c,t,p){
    const f=p.force,dx=p.dx,dy=p.dy,spin=p.spin||0,roll=p.roll||0;
    const a=t*1.69+spin*.29+roll*.26;
    const gust=sin(a)*171+83*sin(1.62*a)+f*137*dx;
    const lean=sin(a-1.6)*132+f*dx*93;
    const curl=39*cos(a*1.17)+dy*f*31;
    c.save();c.lineCap='round';c.lineJoin='round';
    const stem=[[557,1528,.6],[549+lean*.38,1484,5],[523+lean*.79,1435+curl*.24,18],
       [511+gust*.59,1384+curl*.48,15],[533+gust*.43,1336,6],[529,1300,2]];
    split(c,stem,29,t,37,ink,.96,false);
    split(c,stem,6,t,73,'#ab3119',.84,false,.91);
    // Brush tails peel off the summit and roll back into the rising air.
    for(let h of [-1,1]){
      const b=a*.81+h*1.76;
      const v=sin(b),u=cos(b),k=sin(b*1.67+.42);
      const reach=368+v*79+55*k+f*h*dx*71;
      const root=534+gust*.44;
      let l=[stem[0],stem[1],[535+lean*.53,1429+curl*.29,12],
        [root+h*82,1390+45*v,33],
        [525+h*reach*.63+gust*.51,1372+68*u,44],
        [531+h*reach,1368+58*u-48*v,11],
        [534+h*(reach-39+v*65),1244-48*v+17*k,27],
        [540+h*(reach-197+u*67),1290-31*v+21*u,6],
        [531+h*(reach-156+u*57),1368+31*u,6],[541+h*(reach-101+u*52),1336,1]];
      split(c,l,21,t,101+h,ink,.79,false,.71);
      // The finer plume reaches over the shoulder of the globe, then disintegrates.
      const climb=sin(b*.67+.31),ry=1135+136*climb+42*k;
      let wing=[l[2],l[3],[544+h*(314+56*v),1307+54*u,33],
        [535+h*(382+32*k),ry+89,15],[542+h*(484+v*32),ry,35],
        [526+h*(401-61*u),ry-139+70*k,7],[539+h*(481+31*k),ry-238+96*v,33],
        [540+h*(383+83*u),ry-391+111*v,1]];
      split(c,wing,18,t,55+h,ink,.82,false,.76);
      // The wind lifting from the treeline is drawn just ahead of each band of mist.
      const w=sin(1.26*t+h*3.7);
      let ridge=[[540+h*98,1616+17*u,.1],[546+h*(168+34*w),1659+14*w,7],
        [546+h*221,1631+42*v,11],[540+h*255,1572+62*u,5],[540+h*317,1557+35*v,16],
        [540+h*(442+31*v),1521+44*w,9],[540+h*565,1450+64*u,1]];
      split(c,ridge,8,t,78+h,ink,.42,false,.83);
      let small=[l[2],[530+h*144+gust*.5,1445+19*v,7],[522+h*237,1479-22*v,13],
        [518+h*364,1445+33*k,10],[520+h*541,1408+35*k,1]];
      split(c,small,8,t,188+h,ink,.53,false,.71);
    }
    // Fine negative-space whorls, like dry ink scraped back to reveal the sheet.
    c.save();c.beginPath();c.arc(530,882,414,0,tau);c.clip();
    for (let side of [1,-1]){
      let q=a*.57+.48*side,u=sin(q),v=cos(q),h=cos(1.79*q+side);
      let x=531+side*(147+79*u)+92*dx*f;
      let trail=[[534,1305,1],[532+side*76+gust*.33,1208+24*v,24],
        [x+side*68,1118+67*v,12],[x+side*9,1023+84*v,41],
        [x-side*(92+75*h),903+67*u,21],[x-side*(32+33*h),809+68*u,6],
        [x+side*(131+34*u),806+91*u,21],[x+side*15,735+76*u,16],
        [x+side*117,584+68*v,14],[x+side*8,476+78*v,1]];
      split(c,trail,side>0?21:13,t,119+side,paper,side>0?.93:.6,true,.59);
    }
    c.restore();
    // A few flecks of dry pigment leave the windward edges.
    for(let j=0;j<55;j++){
      const sign=j%2?1:-1,age=fract(t*(.14+.1*rnd(544+j))+rnd(j+.14));
      const pos=sin(PI*age);
      let x=544+33*sign+age*sign*(301+144*rnd(62+j))+.65*gust*pos;
      let y=1478-167*age+pos*(49*cos(a-age*7)+(rnd(j+72)-.5)*104);
      const r=pos*(.88+3.9*rnd(j+51)**4);
      c.fillStyle=j%15===0?'#ac321d':ink;c.globalAlpha=.79*pos;
      c.beginPath();c.ellipse(x,y,r*.67,r*1.6,.44*sign+cos(a+age*8),0,tau);c.fill()
    }
    c.restore();
  }

  function fray(c,t,p,f){
    const tx=min(1032,max(48,p.x)),ty=min(1680,max(487,p.y));
    // A dry upper stroke evaporates at the broken limb. Its grains curl back towards a finger.
    for(let i=0;i<125;i++){
      let h=rnd(i+334),d=rnd(i+743),v=rnd(i+918);
      const u=fract(t*(.155+.177*d)+rnd(i+108));
      const a=-.43+.96*h;
      const fade=sin(PI*u);
      const phase=2.16*t-7.4*u+h*2.1;
      let x=534+cos(a)*(290+227*u)+u*(89*d+31*sin(phase*.62));
      let y=863+sin(a)*336-117*u+fade*43*sin(phase*.72)+48*(v-.5);
      let rot=-.37+.77*cos(phase*.72);
      const swirl=t*1.68+tau*(2.6*u+.58*h)+d*.72;
      const reach=22+164*(1-u)+33*h;
      const pull=f*smooth(.18+u*1.33);
      x+=(tx+reach*cos(swirl)-x)*pull;
      y+=(ty+reach*.81*sin(swirl)-y)*pull;
      rot+=pull*Math.atan2(.30*cos(swirl),1+.3*sin(swirl))-.78*pull;
      const k=smooth((412-hypot((x-522)*1.08,y-875))/86);
      const size=(.69+2.46*pow(v,4))*fade*(1+.63*f);
      c.fillStyle=k>.58?paper:ink;
      c.globalAlpha=fade*(.26+.60*d)*(.88-.18*k);
      c.beginPath();c.ellipse(x,y,size*(2.8+2.1*d),size*.53,rot*.49+1.56,0,tau);c.fill();
    }
    // Long broken bristles continue the broad shoulder of the brush.
    c.strokeStyle=ink;
    for(let i=0;i<23;i++){
      const h=rnd(300+i),s=i*.14;
      const angle=-.89+.23*sin(t*.84+s),span=.69+.47*h+.17*cos(t*1.46+s);
      const R=431+48*h+6*sin(1.34*t+s);
      c.lineWidth=.58+1.22*h+.62*f;c.globalAlpha=(.11+.25*h+.12*f)*(.83+.17*cos(t+s));
      c.beginPath();
      for(let j=0;j<=22;j++){
        const u=j/22,theta=angle+span*u;
        const r=R-89*(1-u)**2+10*sin(t*1.15+s+4.5*u)+rnd(i*41+j)*1.64;
        let x=530+cos(theta)*r,y=880+sin(theta)*r*.982;
        const pull=f*u*u*.88;
        x+=(tx+92*cos(3*u+t*1.4+h)-x)*pull;
        y+=(ty+92*sin(3*u+t*1.4+h)-y)*pull;
        if(j===0||rnd(i*23+j)>.945-.09*u)c.moveTo(x,y);
        else c.lineTo(x,y);
      }
      c.strokeStyle=tx<734&&ty<1190&&ty>545&&f>.51&&i%3===0?paper:ink;c.stroke();
    }
  }
  function bloom(c,e){
    const u=e.age/1.82;
    if(u<=0||u>=1)return;
    const q=1-(1-u)**3;
    const light=hypot(e.x-475,e.y-869)<360;
    const r=32+135*q;
    c.save();c.translate(e.x,e.y);c.rotate(-.8+.65*q);
    // A broken enso drawn once at contact, the same gesture as Ink's selected cell.
    for(let i=0;i<22;i++){
      const b=rnd(89+i)-.5,end=min(1,u*3.7)*(5.26+.83*rnd(46+i));
      c.lineWidth=.71+2.72*rnd(i+332);c.strokeStyle=i<4?'#ac321d':light?paper:ink;
      c.globalAlpha=(.12+.29*rnd(i+10))*(1-u)**2;
      c.beginPath();
      for(let j=0;j<42;j++){
        const a=.19*b+end*j/41;
        const rr=r+sin(a*3)*r*.018+cos(a*2)*r*.037+b*(15+11*sin(a-.3))+1.4*rnd(j+i*123);
        const x=cos(a)*rr,y=sin(a)*rr*.983;
        if(j===0||rnd(71*i+j)>.948)c.moveTo(x,y);else c.lineTo(x,y);
      }
      c.stroke();
    }
    c.restore();
  }
  // A nib advances along a paper fibre. The end stroke thins as pressure falls.
  function filament(c,x,y,end,bend,width,amount,col,seed,t,slant=0){
    if(amount<.021||abs(y-end)<1.2)return;
    const length=end-y,step=length*.125;
    c.globalAlpha=min(.92,amount);c.strokeStyle=col;c.lineWidth=width;
    c.beginPath();c.moveTo(x,y);
    for(let j=1;j<=8;j++){
      const u=j*.125;
      const xx=x+sin(u*PI)*(bend*(.73+.27*cos(5*u+t+seed))+.69*(rnd(seed*17+j)-.5))+slant*u;
      c.lineTo(xx,y+step*j)
    }
    c.stroke()
  }
  // Individual brush fibres describe a turning globe. A pale scrape crosses
  // the face first, followed by a darker coat a fraction of a second later.
  function meridians(c,t,p){
    const f=p.force,s=(p.spin||0)+.52*(p.roll||0),tilt=p.tilt||0;
    const peak=(p.x-530)/437;
    const time=.194*t+s*.088+tilt*.134;
    c.save();c.lineCap='round';c.lineJoin='round';
    for(let i=0;i<197;i++){
      let h=rnd(800+i),j=rnd(1048+i),d=rnd(9781+i);
      let u=(i+.2+.55*j)/197;
      let xx=-1+2*u;
      // The ragged dry edge on the right stays translucent.
      let l=Math.sqrt(max(.01,1-xx*xx));
      let x=530+434*xx, top=882-420*l, bot=882+424*l;
      let longitude=Math.asin(xx);
      let bearing=longitude-.72*s-.41*t;
      let grain=sin(19*bearing+2.5*sin(4*bearing)+.68*h);
      let bristle=(1+grain)*.5;
      let pass=.5+.5*cos(time*tau*1.32-xx*4.56+sin(longitude*6-1.25*t)*.39);
      const reach=exp(-((xx-peak)*(xx-peak)*12))*f;
      let stroke=fract(time*1.63-.54*xx+.045*sin(i*.14)+.166*h);
      let paint=smooth(4.2*stroke),fade=smooth(2.65*(1-stroke));
      let alpha=(.16+.41*bristle**2+.23*reach)*(.42+.58*pass)*fade;
      let a=top+(bot-top)*(.014+.462*d);
      let b=min(bot, a+(181+397*j)*l);
      const intensity=reach*77*cos(3.5*xx+2*t);
      const side=.84+1.5*h;
      const lean=-14*xx+7*sin(2*t+5*xx)+intensity*.19;
      const slip=4*sin(1.55*t+8*longitude)+reach*4*sin(t*4+xx);
      let style=xx>.66?ink:paper;
      if(xx<.75){
        // Wax-pale tracks feather into a dark drybrush wash directly behind the tip.
        let front=a+paint*(b-a),tail=a+smooth((stroke-.11)*1.88)*(b-a);
        let center=x+slip;
        filament(c,center,tail,front,lean*(front-tail)/390,side+.6,alpha*.91,style,i,t,lean*(front-tail)/480);
        filament(c,center+1.5,a+2,tail,lean*.3,side*1.45,alpha*.87,'#100d0b',i,t,lean*.21);
        if(i%3===0)filament(c,center+5,tail+10,front+6,lean*.07,side*.46,alpha*1.14,paper,i+3,t,2);
      }
      // Loose ends pick up and carry the ink beyond its silhouette.
      let a2=fract(.28*t+.52*xx+sin(xx*12)*.152+.37*d+.067*s);
      let fall=smooth(a2*2.21), wet=smooth((1-a2)*2.9);
      let run=(50+159*j*j+38*h+reach*91)*(1-.34*abs(xx));
      let tip=bot+fall*run;
      let spread=(6+22*j)*sin(2.22*t+xx*10)+24*reach*peak;
      let amount=wet*(.3+.61*bristle)*(.72+f*.27)*smooth(a2*8);
      let source=bot-(20+85*h)*l;
      let tilt2=sin(t*.91+xx*6)*10+f*dxnd(peak,xx)*46;
      filament(c,x+slip,source,tip,spread,side*.86,amount,ink,i,t,tilt2);
      if(j>.83&&amount>.19){
        c.fillStyle=ink;c.globalAlpha=amount*.7;
        c.beginPath();c.ellipse(x+slip+tilt2,tip,1.55,1.4+4*wet,0,0,tau);c.fill();
      }
      let u2=fract(time*1.72-.6*xx+.41*h+.088*sin(13*xx));
      let y0=max(412+37*d+11*j+9*cos(t*2.4+7*xx),top-(44+129*h)*smooth(u2*2.6));
      if(p.wide||xx<.46||xx>.77)filament(c,x,y0,top+35+76*d,spread*.45,side*.6,smooth(u2*6)*smooth((1-u2)*3)*(.19+.54*j),ink,i,t,lean*.1);
    }
    c.restore();
  }
  const dxnd=(x,k)=>sin(3.83*k+1.6*x);
  // Across the broken outer enso, each bristle catches at its
  // own point, travels a different length, then lifts from the paper.
  function edge(c,t,p){
    const spin=(p.spin||0),f=p.force;
    c.save();c.lineCap='round';
    for(let j=0;j<35;j++){
      let d=rnd(1249+j),fibre=rnd(j+22),q=fract(t*.216+fibre*.22+.5*(j%2)+spin*.04);
      let angle=1.34+q*5.92-.69+spin*.44+(p.roll||0)*.7;
      const r=407+56*d+(f*.52+.48)*12*cos(t*1.89+j*.44);
      let len=1.08+1.66*fibre;
      const a=.23+.31*rnd(j+782);
      c.globalAlpha=smooth((1-q)*3)*smooth(q*6)*a;
      c.strokeStyle=r<425?'#f5dec0':ink;
      c.lineWidth=.81+1.52*rnd(j+112);
      c.beginPath();
      for(let k=0;k<=38;k++){
        let w=k/38, th=angle-len*(1-w);
        let radius=r+(4+15*d)*sin(2*th+1.56*t)+.97*sin(k*5+j)+3*f*sin(t*5+th*6);
        let x=532+cos(th)*radius,y=882+sin(th)*radius*.975;
        if(k===0||rnd(j*77+k)>.926||(!p.wide&&(hypot(x-790,y-522)<81||y<416)))c.moveTo(x,y);
        else c.lineTo(x,y);
      }
      c.stroke()
    }
    c.restore()
  }
  const ridges=[
    [[0,1345],[34,1346],[70,1333],[103,1346],[126,1349],[153,1368],[188,1374],[204,1406],[252,1434],[301,1460],[356,1449],[413,1481],[476,1515]],
    [[852,1445],[911,1410],[945,1403],[998,1361],[1043,1324],[1080,1318]],
    [[176,1734],[246,1699],[295,1646],[330,1626],[369,1636],[424,1643],[449,1598],[481,1591],[513,1574],[544,1538],[557,1522],[570,1552],[592,1599],[639,1583],[663,1616],[691,1649],[733,1620],[791,1667],[860,1694]],
    [[436,1776],[483,1748],[533,1724],[594,1691],[653,1689],[703,1710],[778,1774],[812,1728],[852,1678],[891,1658],[965,1643],[1034,1602],[1080,1606]]
  ];
  function peaks(c,t,p){
    c.save();c.lineJoin='round';c.lineCap='round';
    for(let j=0;j<ridges.length;j++){
      const line=ridges[j];
      let first=line[0][0],last=line[line.length-1][0],k=1;
      for(let x=first+1;x<last;x+=4.35){
        while(x>line[k][0])k++;
        let [x1,y1]=line[k-1],[x2,y2]=line[k],u=(x-x1)/(x2-x1);
        let n=x*3+71*j,grain=rnd(n),normal=rnd(n+53),rad=(p.spin||0);
        let y=y1+(y2-y1)*u+grain*9-4;
        let a=fract(t*.37-.0011*x-.32*j+.034*rad+.14*grain);
        const wet=smooth(5*a)*smooth((1-a)*3.71);
        let l=min(1843-y-16*grain,(52+83*normal))*(j>=2?1:.7);
        let high=(18+59*grain)*(.34+.47*sin(.024*x+2.03*t+.6*grain)+.46*p.force);
        let low=y+l*smooth(a*2.43)*(1-.14*sin(2.93*t+grain*5)),dx=(j===1?7:-12)*grain+8*sin(2.15*t+x*.023);
        let alpha=(j>=2?.72:.46)*(.39+.52*normal)*wet;
        filament(c,x,y-high,low,3*cos(t*.84+u),.84+1.25*normal,alpha,ink,n,t,dx);
        filament(c,x+2,y+4,low+3,1.9,1.33,alpha*.71,paper,n+1,t,dx+2);
      }
    }
    c.restore()
  }

  return function inkLife(c,t,p){
    c.save();if(!p.wide){c.beginPath();c.rect(0,407,1080,1456);c.clip()}
    const f=sat(p.force);
    deepRock(c,t,p);valley(c);haze(c,t*1.48,p.dx*f);edge(c,t,p);meridians(c,t,p);peaks(c,t,p);threads(c,t,p);
    fray(c,t,p,f);flock(c,t,p.dy*f);
    for(const e of p.events.slice(-3))bloom(c,e);
    c.restore();
  };
})();

const glassLife=(()=>{
 const {PI,cos,sin,abs,sqrt,exp,min,max,atan2,hypot}=Math,T=2*PI;
 const clamp=x=>max(0,min(1,x));
 const seed=i=>{let a=sin(i*447.34+19.56)*27375.13;return a-Math.floor(a)};
 const plankton=Array.from({length:131},(_,i)=>[seed(i),seed(i+345),seed(i+767),seed(2*i+12)]);
 function flare(c,x,y,r,v,col='#90edd9',stretch=1,angle=0){
  if(v<.002)return;
  c.save();c.translate(x,y);if(angle)c.rotate(angle);if(stretch!==1)c.scale(1,stretch);
  c.globalAlpha=clamp(v);
  let g=c.createRadialGradient(0,0,0,0,0,r);
  g.addColorStop(0,col);g.addColorStop(.21,'rgba(126,237,216,0.61)');g.addColorStop(1,'rgba(66,190,178,0)');
  c.fillStyle=g;c.fillRect(-r,-r,2*r,2*r);c.restore()
 }
 // A wave front is a small circle on the sphere. Projection shortens the arc at the limb.
 function ripple(c,X,Y,age,strength,soft,t){
  let u=(X-536)/445,v=(Y-1022)/445,r=hypot(u,v);
  if(r>.982){u*=.982/r;v*=.982/r}
  let w=sqrt(1-u*u-v*v),d=hypot(w,u),a0=age*1.51;
  if(!d||a0>3.15||a0<0)return;
  let gain=clamp(1-age/2.09)*clamp(age*7)*strength;
  let last=false;
  const cs=cos(a0),ss=sin(a0);
  c.beginPath();
  for(let j=0;j<=128;j++){
   let a=j*T/128,b=cos(a),f=sin(a);
   let perturb=1+.021*sin(5*a-3*t)+.008*sin(11*a+t);
   let x=cs*u+ss*(b*w-f*v*u)/d*perturb,y=cs*v+ss*f*d*perturb,z=cs*w-ss*(b*u+f*v*w)/d;
   if(z<0){last=false;continue}
   if(!last)c.moveTo(536+445*x,1022+445*y);else c.lineTo(536+445*x,1022+445*y);last=true;
  }
  c.strokeStyle='#aefde4';c.globalAlpha=gain*.075;c.lineWidth=soft?14:32;c.stroke();
  c.lineWidth=soft?2:3.5;c.globalAlpha=gain*(soft?.26:.68);c.stroke();c.globalAlpha=1
 }
 const iris=Array.from({length:14},(_,n)=>[seed(n+120),seed(n+611),seed(n+1542),seed(n+666)]);
 const flash=a=>{const b=.5+.5*cos(a);return b*b*(.24+.76*b*b)};
 // A specular reflection has one long tangential streak and a small image of the light source.
 function glint(c,x,y,v,axis,size){
  if(v<.037)return;
  flare(c,x,y,80*size,v*.42,'#f2fffb',.89);
  flare(c,x,y,100*size,v*.86,'#fdfff5',.048,axis);
  flare(c,x,y,34*size,v*.73,'#fffff4',.21,axis);
  flare(c,x,y,15*size,v*.91,'#fffcdf',.76);
  c.save();c.globalAlpha=clamp(v*1.41);c.fillStyle='#fffee6';c.beginPath();c.ellipse(x,y,5.2*size,3*size,axis,0,T);c.fill();c.restore();
 }
 // Each fan member has a soft penumbra and a tapered white core. The falloff over the
 // logotype keeps it clear, while each lower end brightens as it meets the glass.
 function shaft(c,sx,sy,x,y,wa,wb,strength,inside){
  let d=hypot(x-sx,y-sy);if(!d||strength<.002)return;
  let vx=(sy-y)/d,vy=(x-sx)/d;
  const g=c.createLinearGradient(sx,sy,x,y);
  if(!inside){
   g.addColorStop(0,'rgba(192,255,246,.78)');
   g.addColorStop((140-sy)/(y-sy),'rgba(125,235,229,.70)');
   g.addColorStop((320-sy)/(y-sy),'rgba(105,231,226,.24)');
   g.addColorStop((418-sy)/(y-sy),'rgba(112,226,230,.24)');
   g.addColorStop((530-sy)/(y-sy),'rgba(137,253,235,.6)');
   g.addColorStop(.937,'rgba(228,255,238,.96)');g.addColorStop(1,'rgba(228,255,238,.045)');
  }else{
   g.addColorStop(0,'rgba(224,255,244,1)');g.addColorStop(.17,'rgba(152,251,237,.72)');
   g.addColorStop(.45,'rgba(94,232,222,.23)');g.addColorStop(.74,'rgba(83,225,224,.05)');
   g.addColorStop(1,'rgba(67,205,231,0)');
  }
  c.fillStyle=g;
  for(let j=0;j<5;j++){
   const b=[1.7,1.25,.9,.57,.23][j],a=wa*b,z=wb*b;
   c.globalAlpha=clamp(strength*[.064,.118,.225,.296,.297][j]);
   c.beginPath();c.moveTo(sx+a*vx,sy+a*vy);c.lineTo(x+z*vx,y+z*vy);
   c.lineTo(x-z*vx,y-z*vy);c.lineTo(sx-a*vx,sy-a*vy);c.closePath();c.fill()
  }
  c.globalAlpha=1;
 }
 function lightfield(c,t,p){
  const dx=p.dx*p.force;
  const sway=.111*sin(.81*t)+.038*cos(t*1.68)+.20*dx;
  const source=636+84*sin(.59*t)+56*dx,top=-125;
  let refractions=[];
  flare(c,source,0,468,.31+.10*sin(t*.98),'#e9fffa',.61);
  for(let k=0;k<iris.length;k++){
   const [r,j,u,l]=iris[k];
   const a=(k-6.5)*.137+sway+.045*sin((.91+j)*t+u*T)+.039*cos(.58*t+1.72*k)-.085;
   const nx=sin(a),ny=-cos(a);
   const x=536+445*nx, y=1022+445*ny, sx=source+143*(r-.5)+52*nx;
   const mag=hypot(x-sx,y-top),ux=(x-sx)/mag,uy=(y-top)/mag;
   let incidence=-(ux*nx+uy*ny);
   const edge=clamp(incidence*4.5);if(!edge)continue;
   const phase=(2.15+1.86*j)*t+k*2.188+l*1.32;
   const hot=flash(phase),glow=flash(phase*.65+r*6);
   let light=edge*(.086+.21*glow+.22*hot)*(.71+.47*u);
   const w=27+26*l+7*cos(t*1.1+j*11);
   shaft(c,sx,top,x,y,14+18*r,w,light,false);
   shaft(c,sx+9,top,x+5*ny,y-5*nx,2.9,6+j*7,edge*(.04+.37*hot),false);
   const mid=.11+.77*((j+t*(.13+.06*r))%1);
   const yb=top+(y-top)*mid,xb=sx+(x-sx)*mid;
   const veil=clamp((abs(yb-365)-61)/94);
   const brightness=edge*veil*clamp((mid-.11)*9)*clamp((.88-mid)*10)*flash(t*(3.81+1.13*u)+12*j)*.86;
   glint(c,xb,yb,brightness,-.13+.26*sin(a),.62+.36*j);
   // Phase-staggered sun glitter. A moving line focus lights the ray, even between larger caustics.
   if(k%2===0){
    let offset=.5+.5*cos(1.09*t+2.41*k),yy=(k%4===0?49:460)+offset*(k%4===0?156:79);
    let xx=sx+(x-sx)*(yy-top)/(y-top), power=.06+.91*flash(4.28*t+k*1.34);
    if(k%4===0)power*=clamp((abs(xx-540)+abs(yy-157)-47)/76);
    glint(c,xx,yy,power*edge,-.13+.15*sin(a),.78+.30*l);
    flare(c,xx,yy,92,power*edge*.45,'#cffef7',.084,atan2(y-top,x-sx))
   }

   // Snell's law bends the beam down and inward at the surface normal.
   let eta=.72+.064*r,project=eta*incidence-sqrt(1-eta*eta*(1-incidence*incidence));
   let vx=ux*eta+nx*project,vy=uy*eta+ny*project;
   let length=897*sqrt(1-eta*eta*(1-incidence*incidence));
   refractions.push({x,y,vx,vy,length,w,light,phase,j,hot,edge,a});
   glint(c,x,y,edge*(.07+.89*hot),a,.69+.5*r);
   flare(c,x,y,108+46*j,light*.62,'#f8fffe',.38,a)
  }
  c.save();c.beginPath();c.ellipse(536,1022,445,445,0,0,T);c.clip();
  for(const {x,y,vx,vy,length,w,light,phase,j,hot,edge,a} of refractions){
   let ex=x+vx*length,ey=y+vy*length;
   shaft(c,x,y,ex,ey,w*.72,16,light*.72,true);
   shaft(c,x,y,ex,ey,6.5,1,edge*(.07+.29*hot),true);
   const distance=.11+.48*(.5+.5*sin(.60*t+j*T+a));
   let xx=x+vx*distance*length,yy=y+vy*distance*length;
   let v=flash(phase*.89-.58)*edge;
   flare(c,xx,yy,149,v*.32,'#cbfff9',.072,atan2(vy,vx));
   glint(c,xx,yy,v*.6,-.31+.36*sin(a),.58);
  }
  c.restore()
 }
 function sky(c,t,p){
  c.save();
  let g=c.createLinearGradient(0,435,0,1691);
  g.addColorStop(0,'rgba(2,30,35,0)');g.addColorStop(.088,'#05252c');g.addColorStop(.3,'#042831');
  g.addColorStop(.52,'#072532');g.addColorStop(.81,'#03232c');g.addColorStop(.89,'#03212a');g.addColorStop(1,'rgba(2,28,33,0)');
  c.fillStyle=g;c.fillRect(0,435,1080,1256);
  c.globalCompositeOperation='screen';
  flare(c,532,1004,633,.33,'#207a8e');
  flare(c,532,757,395,.14,'#53ceb6');flare(c,522,1372,308,.18,'#56adc2');
  c.restore()
 }
 function orbit(c,t,p,yaw,pitch,front){
   const roll=(-.29+.124*sin(t*.62)+.097*sin(pitch)+1.15*Math.sin(.52*p.roll))*(1-p.open)+p.open*(-.33+.12*sin(t*.62)+p.lensX*.14),tilt=(.32+.13*sin(t*.86)+.324*sin(pitch))*(1-p.open)+(.59+.13*sin(t*.86)+p.lensY*.073)*p.open;
   const a=cos(roll),b=sin(roll),si=sin(tilt),co=cos(tilt),phase=.51*t+yaw*.62;
   function point(q,r,h){
    const x=r*cos(q),z=r*sin(q),y=z*si+h*co;
    return [536+x*a-y*b,1022+x*b+y*a,z*co-h*si]
   }
   c.save();c.globalCompositeOperation='screen';
   let lo=front?0:PI;
   // A projected ribbon, with chiselled gaps sliding along its circumference.
   const N=196,track=[];
   for(let i=0;i<=N;i++){
    const q=lo+i*PI/N,u=q-phase;
    const breakage=clamp(1.13-.78*sin(3*u+.86*sin(2*u))-.385*cos(7*u)-.13*sin(u*17));
    const w=clamp(breakage*1.45)*(.82+.21*cos(7*u)+.032*sin(84*u)+.02*cos(177*u));
    const h=9*sin(3*u+sin(q))+.8*cos(45*u);
    track.push([q,478+11*cos(3*u),h,w]);
   }
   // The leading edge throws a narrow shadow through the milky glass.
   if(front){
    c.save();c.globalCompositeOperation='source-over';
    c.lineCap='round';c.lineJoin='round';
    c.beginPath();c.arc(536,1022,443,0,T);c.clip();
    for(let j=0;j<3;j++){
     c.strokeStyle='#021420';c.globalAlpha=.089;c.lineWidth=9+18*j;c.beginPath();
     for(let i=0;i<=N;i++){
      let [q,r,h,w]=track[i],[x,y]=point(q,r+30*w,h+17*w+9);
      if(!i)c.moveTo(x,y);else c.lineTo(x,y)
     }
     c.stroke()
    }
    c.restore()
   }
   function facetEdge(i,f){
    let [q,r,h,w]=track[i],cusp=.6*sin(7*(q-phase)+f*.74);
    return point(q,r+w*52*f,h+w*(34*f-18+cusp*4)+.9*cos(q*27+f*8))
   }
   for(let i=0;i<N;i++){
    const u=track[i][0]-phase,hot=flash(5*u+.87*sin(7*u)),luster=flash(12*u+.4*sin(13*u)),shimmer=flash(27*u+.62*t);
    const [x,y]=facetEdge(i,0),[x1,y1]=facetEdge(i+1,0),[x2,y2]=facetEdge(i+1,1),[x3,y3]=facetEdge(i,1);
    c.fillStyle=hot>.55?'#b6fff2':luster>.55?'#ffdfac':shimmer>.51?'#9c9fff':'#60bad0';
    c.globalAlpha=(front?.83:.43)*(.065+.21*hot+.13*luster+.065*shimmer);
    c.beginPath();c.moveTo(x,y);c.lineTo(x1,y1);c.lineTo(x2,y2);c.lineTo(x3,y3);c.closePath();c.fill()
   }
   c.globalAlpha=1;

   for(let j=0;j<13;j++){
    const f=j/12;
    c.beginPath();
    for(let i=0;i<=N;i++){
     const [q,r,h,w]=track[i],cusp=sin(7*(q-phase)+f*.74)*.6;
     const [x,y]=point(q,r+w*52*f,h+w*(34*f-18+cusp*4)+.9*cos(q*27+f*8));
     if(!i)c.moveTo(x,y);else c.lineTo(x,y)
    }
    let g=c.createLinearGradient(15,885,1061,1197);
    g.addColorStop(0,'#befff5');g.addColorStop(.21,'#64d8ff');g.addColorStop(.47,'#e3fff2');g.addColorStop(.63,'#ffd9a1');g.addColorStop(.78,'#bef6f9');g.addColorStop(1,'#84f1fa');
    c.strokeStyle=g;c.globalAlpha=(front?.98:.68)*(j===0?.81:j===12?.62:.11+.057*sin(j*1.66));
    c.lineWidth=j===0?3:j===12?2.26:4.65;c.stroke()
   }
   // Independent, pin-sharp orbits preserve highlights across the dark side.
   for(let i=0;i<2;i++){
    c.beginPath();for(let k=0;k<=N;k++){
      let q=lo+k*PI/N;
      let [x,y]=point(q,516+14*i,21+8*i+7*sin(q*3-phase*3));
      if(!k)c.moveTo(x,y);else c.lineTo(x,y)
    }
    c.lineWidth=i?1:1.6;c.strokeStyle='#c1f7fa';c.globalAlpha=i?.2:.49;c.stroke()
   }
   for(let j=1;j<=162;j++){
    const q=seed(16*j)*T+phase*(1.18+seed(433+j)*.41);
    let [x,y,z]=point(q,462+69*seed(871+j),-32+75*seed(553+j)+7*cos(t+2*j));
    if((z>0)!==front)continue;
    let z0=.4+.6*seed(j+76),r=(1+3.5*seed(j+79)**4)*z0;
    c.globalAlpha=(.5+.49*sin(q*6+j*42))*.77;c.fillStyle=j%4?'#d2fcff':'#ffe4aa';
    c.beginPath();c.ellipse(x,y,r*1.53,r*.81,roll+cos(q)*.2,0,T);c.fill();
   }
   c.globalAlpha=1;
   // Short wakes of light travel in the plane of the ring.
   for(let j=0;j<3;j++){
     const q0=phase*1.27+T*(j/3)+.89, radius=487+j*12;
     const [x,y,z]=point(q0,radius,(j-1)*11);
     if((z>0)===front)glint(c,x,y,(.78+.19*cos(t*3.6+j))*clamp(abs(z)/90),roll-.21*cos(q0),1.55);
     c.strokeStyle=j?'#ccfffd':'#fff3ca';
     for(let k=0;k<22;k++){
       const q=q0-.018*k,[x1,y1,z1]=point(q,radius,(j-1)*11);
       if((z1>0)!==front)continue;
       const [x2,y2]=point(q-.019,radius,(j-1)*11);
       c.globalAlpha=(1-k/22)**2*.88*clamp(abs(z1)/55);c.lineWidth=3.3-k*.10;
       c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke()
     }
   }
   c.globalAlpha=1;
   for(let i=0;i<7;i++){
    const q=phase+T*i/7,[x,y,z]=point(q,484+13*cos(3*(q-phase)),i%2?-12:8);
    if((z>0)!==front)continue;
    glint(c,x,y,(.44+.5*flash(2*t+i*1.2))*clamp(abs(z)/100),roll-.21*cos(q),1.28);
   }
   c.restore()
 }
 function volume(c,t,p,yaw,pitch){
   orbit(c,t,p,yaw,pitch,false);
   c.save();c.globalCompositeOperation='source-over';aquaMaterial(c,t,p,Math.atan2(-p.mat[2],p.mat[8]),Math.asin(Math.max(-1,Math.min(1,-p.mat[5]))));c.restore();
   c.save();c.globalCompositeOperation='screen';
   c.beginPath();c.arc(536,1022,444,0,T);c.lineWidth=2.5;c.globalAlpha=.59;c.strokeStyle='#d1fff6';c.stroke();
   c.globalAlpha=1;
   for(let j=0;j<77;j++){
    let lat=(seed(j*43+4)-.5)*PI,lon=seed(j+26)*T;
    let r=431+14*sin(t*.57+j*.7),a=r*cos(lat)*sin(lon),v=r*sin(lat),d=r*cos(lat)*cos(lon);
    const m=p.mat,x=536+m[0]*a+m[3]*v+m[6]*d,y=1022+m[1]*a+m[4]*v+m[7]*d,z=m[2]*a+m[5]*v+m[8]*d;
    if(z<0)continue;
    const light=flash(t*2.48+3.3*lon+j*2)*clamp(z/140);
    if(j%5===0)glint(c,x,y,light*.87,-.32+.18*sin(lon),.92);
    else{c.globalAlpha=light*.88;c.fillStyle='#fffad7';c.beginPath();c.arc(x,y,1.8+seed(j+900)*2,0,T);c.fill();c.globalAlpha=1}
   }
   c.restore()
 }

 // Three travelling orders of interference, concentrated in the shell.
 function opal(c,t,p){
  const m=p.mat,v=p.fast,k=p.force,turn=t*.81+p.roll*.76,ox=536+46*m[6],base=1559+12*sin(t*.88);
  c.save();c.globalCompositeOperation='screen';
  flare(c,ox,base,350,.39+.16*v,'#9af5f2',.128);
  flare(c,ox-5,base-5,212,.2+.13*v,'#defdf3',.045);
  // The pool of light narrows to a line each time a wave rolls under the globe.
  for(let j=0;j<13;j++){
   const u=(j/13+t*.171)%1,y=base+63*(u-.5),wide=130+u*216;
   let g=c.createLinearGradient(ox-wide,y,ox+wide,y);
   const b=.37+.17*sin(t*1.62+4.1*u+p.spin*.17);
   g.addColorStop(0,'rgba(118,221,238,0)');g.addColorStop(b,'#c4ffe9');g.addColorStop(.85,'rgba(169,184,255,.28)');g.addColorStop(1,'rgba(85,218,235,0)');
   c.strokeStyle=g;c.globalAlpha=(.15+.12*v)*sin(PI*u)**2;c.lineWidth=1.6+1.3*cos(46*u+t);
   c.beginPath();
   for(let l=-50;l<=50;l++){
    const z=l/50,x=ox+wide*z,h=y+7*sin(z*6+t+u*7)+2*sin(31*z+t*2+u*19)+7*cos(z*3+t*.86);
    if(l===-50)c.moveTo(x,h);else c.lineTo(x,h)
   }
   c.stroke()
  }
  c.globalAlpha=1;
  c.beginPath();c.arc(536,1022,444,0,T);c.clip();
  c.save();c.translate(536,1022);
  const phase=.57*t+.22*p.spin,kelp=sin(.51*t+.35*p.tilt),w=.32*kelp-.28;
  c.rotate(w);
  // Floats of light curve across the inside back surface, occluded by the rim.
  for(let i=0;i<2;i++){
   let off=.44*sin(phase+2.63*i)+.27*m[3]+.17*i-.11;
   let g=c.createLinearGradient(-409,0,411,0);
   g.addColorStop(0,'rgba(83,174,230,0)');g.addColorStop(.18,'#a38afb');g.addColorStop(.37,'#70e3ee');g.addColorStop(.54,'#90ffce');g.addColorStop(.69,'#ffe6ac');g.addColorStop(.87,'#f792be');g.addColorStop(1,'rgba(94,194,245,0)');
   c.strokeStyle=g;
   for(let j=0;j<=32;j++){
    let a=j/32;c.globalAlpha=(.020+.064*(1-a)**3)*(1+v*.7)*(1-.79*p.open)*(.75+.22*sin(28*a+turn));
    c.lineWidth=4.6+14*a;
    c.beginPath();
    for(let l=-62;l<=62;l++){
      let x=l/62,z=sqrt(max(0,1-x*x)),u=x*2.83+phase+i*1.7;
      let y=z*(off*380+62*sin(u*1.37)+18*sin(3.9*u+kelp)+17*sin(6.5*x-t)+8*sin(11*u+.6*t)+a*(103+76*cos(u+1.8*a)+27*sin(u*6)));
      if(l===-62)c.moveTo(x*441,y);else c.lineTo(x*441,y)
    }c.stroke()
   }
  }
  c.restore();
  // Specular crescents. The lit glass bends from moonstone to warm gold.
  for(let j=0;j<4;j++){
   const a=.96+t*.37+j*1.57+.14*p.spin,rad=425+6*cos(.79*t+j*2);
   let x=536+rad*cos(a),y=1022+rad*sin(a),strength=.38+flash(a*3.126+j)*.49;
   const g=c.createRadialGradient(x,y,0,x,y,210);
   g.addColorStop(0,j%2?'#ffe39b':'#bdfff7');g.addColorStop(.63,j%2?'rgba(255,128,125,.43)':'rgba(98,172,255,.39)');g.addColorStop(1,'rgba(113,186,252,0)');
   c.strokeStyle=g;
   for(let h=0;h<5;h++){
     c.globalAlpha=strength*(h===0?.85:.16);c.lineWidth=h===0?3:4+h*6;
     c.beginPath();c.arc(536,1022,rad-h*2.6,a-.59,a+.59);c.stroke();
   }
   c.globalAlpha=1;glint(c,x,y,strength*.79,a+PI*.5,.96)
  }
  c.restore()
 }
 function render(c,t,p){
  const k=p.force,ox=k*p.dx,oy=k*p.dy;
  const tx=536+110*sin(.79*t)+250*ox,ty=682+87*sin(.53*t)+210*oy;
  const yaw=t*.312+(p.spin||0),pitch=.158*sin(t*.618)+(p.tilt||0);
  sky(c,t,p);
  if(typeof pastel==='function')pastel(c,3,p);
  volume(c,t,p,yaw,pitch);
  c.save();c.globalCompositeOperation='screen';
  lightfield(c,t,p);opal(c,t,p);
  flare(c,tx,578,232,.24, '#efffff',.37,-.12);
  c.save();c.translate(536,1022);c.scale(445,445);c.beginPath();c.arc(0,0,1,0,T);c.clip();c.scale(1/445,1/445);c.translate(-536,-1022);
  // Reflected curtains carry energy across the upper and lower hemispheres.
  for(let m=0;m<3;m++){
   c.beginPath();
   let dir=m%2?-1:1;
   const ph=t*(.67+m*.26)+m*3.9;
   for(let j=0;j<=100;j++){
    let x=80+j*9;
    const q=(x-536)/445,z=sqrt(max(0,1-q*q));
    let y=1020+(-254+m*227)*z-135*q+oy*110+42*cos(5*q+ph)*z+21*sin(q*9-dir*ph*.73)+8*sin(25*q+ph*.52);
    if(j)c.lineTo(x,y);else c.moveTo(x,y)
   }
   let spot=475+220*sin(ph*.95)+ox*185;
   let g=c.createLinearGradient(spot-363,0,spot+363,0);
   g.addColorStop(0,'rgba(117,242,203,0)');g.addColorStop(.32,'rgba(75,210,195,0.55)');g.addColorStop(.54,'rgba(255,255,223,1)');g.addColorStop(.71,'rgba(145,242,197,0.45)');g.addColorStop(1,'rgba(126,245,207,0)');
   c.strokeStyle=g;
   for(let j=0;j<4;j++){c.lineWidth=[94,40,13,3][j];c.globalAlpha=[.032,.048,.061,.25][j];c.stroke()}c.globalAlpha=1;
  }
  for(let j=0;j<11;j++){
   let x=132+(j+.45)*74+36*sin(j*2.33+t*.88)+ox*105;
   let y=759+115*sin(j*1.88+t*.3)+90*oy;
   flare(c,x,y,615,.054+.04*sin(j*7+t*.57),'#cbfff2',.011+.009*sin(j*3+t*.47),1.53-.12*sin(.42*t+j*.2)-.14*ox)
  }
  flare(c,tx,ty,348,.28,'#c3fff9',.52,-.5);
  let s=(.21*t+.17)%1;
  ripple(c,502+145*cos(t*.28),928+57*sin(.47*t),s*4.76,.23,true,t);
  for(const q of p.events){
   ripple(c,q.x,q.y,q.age,1,false,t);
   ripple(c,q.x,q.y,q.age-.135,.87,true,t);
   ripple(c,q.x,q.y,q.age-.31,.47,true,t);
   flare(c,q.x,q.y,160+q.age*78,.49*exp(-q.age*4),'#efffff')
  }
  if(k>.002){
   flare(c,p.x,p.y,210,k*.58,'#ffffff');
   flare(c,p.x,p.y,72,k*.7,'#fffff7',.14,-.28);
  }
  c.restore();
  orbit(c,t,p,yaw,pitch,true);
  for(let i=0;i<plankton.length;i++){
   let [a,b,z,j]=plankton[i];
   let f=(b+t*(.025+.048*z))%1;
   let x=1080*a+35*cos(9*f+z*6)+16*sin(19*f+j*14),y=1654-f*1223;
   const dx=x-p.x,dy=y-p.y,dist=dx*dx+dy*dy;
   let pull=k*exp(-dist/133000);
   x+=(-.36*dx+.42*dy)*pull;y+=(-.36*dy-.42*dx)*pull;
   let v=clamp(7*f)*clamp((1-f)*8)*(.39+.36*sin(j*T+t*1.23)+.2*z);
   let r=(1+z*z*2.9)*(1+.26*pull);
   if(i%9===0)flare(c,x,y,r*6,.29*v,'#dafff4');
   c.globalAlpha=clamp(v);c.fillStyle='#c8f8e9';c.beginPath();c.arc(x,y,r,0,T);c.fill()
  }
c.restore()
 }
 return render
})();




const worlds=[swissLife,archiveLife,inkLife,glassLife];

return function(c,s,t,u,v,f,e){
 const p=newOrbit(s);p.phase=p.time=t;p.events=[];p.force=f;p.flush=0;p.mini=true;p.solved=4;
 p.dx=e.dx??(.66*Math.sin(u));p.dy=e.dy??v;p.wide=e.wide;p.pageTint=e.pageTint;p.tones=p.pageTint||pigments(p.dx,p.dy);
 p.fast=e.speed||0;p.flush=Math.max(0,(e.contact-.18)/.82);
 p.x+=p.dx*412;p.y+=p.dy*412;
 rotateOrb(p,-v+.17*Math.sin(t*.63),u+t*.222,.15*Math.sin(t*.78));
 const [x,y]=orbitCentres[s];
 c.save();c.translate(540,s===3?773:s===2?703:752);const k=s===2?.76:s===3?1.023:.855;c.scale(k,k);c.translate(-x,-y);worlds[s](c,t,p);if(s===2)pastel(c,s,p);c.restore()
}
})();
const Measures=(()=>{
 const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),ease=x=>(x=clamp(x),x*x*(3-2*x)),mix=(a,b,k)=>a+(b-a)*k;
 const hash=(seed,n=0)=>{let j=(seed+Math.imul(0x9e3779b9,n))>>>0;j=Math.imul(j^j>>>16,0x7feb352d);j=Math.imul(j^j>>>15,0x846ca68b);return(j^j>>>16)>>>0};
 const rand=(s,k)=>hash(s,k)/4294967296;
 const palettes=[
 ['#f6f6f1','#161815','#bd3415','#f34217','#555950','#ad2514'],
 ['#14110f','#f2e9d6','#e8b570','#ffbe64','#bcb2a0','#ff8f70'],
 ['#f5e6ce','#282523','#9f311c','#b83217','#67523d','#ab2618'],
 ['#062d36','#f1fcf8','#a3f1dd','#91fce6','#b1d1d1','#ffb39c']];
return {clamp,ease,mix,hash,rand,palettes}
})();
const drawMeasure=(()=>{
const {PI,sin,cos,hypot,min,max,abs,floor}=Math,T=PI*2;
const {clamp}=Measures;
const faces=['600 @px "Helvetica Neue",Arial,sans-serif','@px Didot,"Bodoni 72",Georgia,serif','@px Baskerville,"Palatino Linotype",Georgia,serif','@px "Avenir Next",Avenir,"Segoe UI",sans-serif','500 @px "Helvetica Neue",Arial,sans-serif','@px Menlo,Consolas,monospace','@px "Gill Sans","Trebuchet MS",sans-serif','500 @px "Avenir Next",Avenir,"Segoe UI",sans-serif','@px "Helvetica Neue",Arial,sans-serif','italic @px Baskerville,Georgia,serif','italic @px Didot,Georgia,serif','italic @px "Avenir Next",sans-serif','300 @px "Helvetica Neue",Arial,sans-serif','600 @px "Avenir Next",sans-serif'];
function writing(c,s,str,x,y,pt,face,col,tracking=0,align=0,maxW=958,a=1){
 str=String(str);if(!str.length||a<.002)return;
 if(c.inscription){c.inscription(str,x,y,pt,face,col,tracking,align,maxW,clamp(a),s);return}
 c.save();c.fillStyle=col;c.globalAlpha=clamp(a);c.font=faces[face].replace('@',pt);c.textAlign='left';c.textBaseline='alphabetic';
 if('letterSpacing' in c)c.letterSpacing=tracking+'px';
 const m=c.measureText(str),w=max(1,m.width),z=min(1,maxW/w);
 c.translate(x,y);c.scale(z,1);
 c.fillText(str,-(align+1)*w/2,((m.actualBoundingBoxAscent||.70*pt)-(m.actualBoundingBoxDescent||0))/2);
 c.restore()
}
const digits=[[],[[12,3.5,12,20.5,7.5,17]],[[4.5,7,19.5,3.5],[10,9.5,6.5,20.5],[17,8,12,17]],[[4,6,11,13,19.5,3.5],[11,9,11,20.5,15,20.5]],[[7,16,4,12,12,3.5,20,12,17,16],[12,9,12,20.5]],[],[[7,12,20,12]],[[4,5,10,5,10,11.5,15,11.5,15,18,20,18]],[[5,4,19,4,5,20,19,20,5,4]],[[7,14.5,7,7],[12,15,12,3.5],[17,14.5,17,9]]];
function glyph(c,n,x,y,r,color,a=1,angle=0,weight=1.84){if(n>9){c.save();c.translate(x,y);c.rotate(angle);writing(c,0,String(n),0,0,r*.67,4,color,0,0,r*.94,a);c.restore();return}
 if(a<.004)return;
 c.save();c.translate(x,y);c.rotate(angle);c.scale(r/24,r/24);c.translate(-12,-12);
 c.strokeStyle=color;c.fillStyle=color;c.globalAlpha=clamp(a);c.lineWidth=weight;c.lineCap='square';c.lineJoin='miter';
 for(let row of digits[n]){c.beginPath();c.moveTo(row[0],row[1]);for(let j=2;j<row.length;j+=2)c.lineTo(row[j],row[j+1]);c.stroke()}
 const arc=(x,y,r,u,v)=>{c.beginPath();c.arc(x,y,r,u,v);c.stroke()};
 if(n===5){arc(12,12,8,.75*PI,1.75*PI);arc(12,12,8,-.30,1.87);c.beginPath();c.arc(12,12,2.3,0,T);c.fill()}
 if(n===6)arc(16,12,7.5,.5*PI,1.5*PI);
 if(n===9)arc(12,13,8,0,PI);
 c.restore()
}
return {writing,glyph}
})();
const passage=(()=>{
const {PI,cos,sin,hypot,min,max,round,abs,exp,floor}=Math,T=PI*2;
const {clamp,palettes}=Measures;
function ui(c,s,f){
 let [bg,fg,ac,lit,weak,red]=palettes[s],edge=s?73:60,mono=s+4;
 const title=(...a)=>drawMeasure.writing(c,s,...a),pale=s%2?'#ffffff':'#050409';
 const note=(text,x,y,align=0,m=897,col=ac,size=32,opa=1)=>title(text,x,y,size,mono,col,[2,2,3.6,3][s],align,m,opa);
 const mark=(n,...a)=>drawMeasure.glyph(c,n,...a);
 const stroke=(color,w=2,a=1)=>{c.lineWidth=w;c.strokeStyle=color;c.globalAlpha=clamp(a);c.stroke()};
 const fill=(color,a=1)=>{c.fillStyle=color;c.globalAlpha=clamp(a);c.fill()};
 const line=(points,color=fg,w=2,a=1)=>{c.beginPath();c.moveTo(points[0],points[1]);for(let n=2;n<points.length;n+=2)c.lineTo(points[n],points[n+1]);stroke(color,w,a)};
 const dot=(x,y,r,col=fg,a=1)=>{c.beginPath();c.arc(x,y,r,0,T);fill(col,a)};
 const ring=(x,y,r,col=ac,a=1,w=2,b=0,e=T)=>{c.beginPath();c.arc(x,y,r,b,e);stroke(col,w,a)};
 const rect=(x,y,w,h,col=fg,a=1,border=0,r=0)=>{c.beginPath();if(r&&c.roundRect)c.roundRect(x,y,w,h,r);else c.rect(x,y,w,h);if(border)stroke(col,border,a);else fill(col,a)};
 const rule=(y,opacity=.32)=>line([edge,y,1080-edge,y],s===1?ac:fg,s===0?3:1.7,s===0?min(1,2.4*opacity):opacity);
 const mist=(x,y,r,col,a)=>{if(a<.001)return;const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,col+'00');rect(x-r,y-r,2*r,2*r,g,a)};
 return {fg,bg,ac,lit,weak,title,note,mark,stroke,fill,line,dot,ring,rect,mist}
}
return {ui};
})();
const eco0=(()=>{
 const {PI,sin,cos,hypot,sqrt,abs,min,max,floor,round}=Math,T=2*PI;
 const K='#121413',W='#f6f6f1',R='#f34217';
 const sat=v=>min(1,max(0,v)),mix=(a,b,q)=>a+(b-a)*q,sm=v=>(v=sat(v),v*v*(3-2*v));
 const embers=Array.from({length:33},(_,i)=>'#'+[18+225*i/32,20+46*i/32,19+4*i/32].map(v=>round(v).toString(16).padStart(2,'0')).join(''));
 const ember=(v,r)=>embers[round(32*sm((hypot(v[0],v[1])-r)/90))];
 const vec=(a,b,q)=>[mix(a[0],b[0],q),mix(a[1],b[1],q),mix(a[2],b[2],q)];
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const unit=a=>{let s=1/max(.001,hypot(...a));return a.map(x=>x*s)};
 const polar=(a,r)=>[r*cos(a),r*sin(a)];
 return function(c,E,base){
   const {t,g,dominant:B,seed,challenge,help,notes,flow,pace,undo,night,ritual}=E;
   if(g<=0){base(1);return}
   const r=i=>Measures.rand(seed,i),m=i=>E.trace[(i%12+12)%12],h=r(119)*T,dir=r(49)<.5?-1:1;
   const a=sm(g/.43),b=sm((g-.18)/.54),d=sm((g-.44)/.46),e=sm((g-.68)/.32);
   const progress=.24*a+.3*b+.28*d+.18*e,major=ritual[B],other=ritual[(B+2)%4];
   const k=E.force,spin=E.turn,pitch=E.pitch,clock=t*(.54+.42*pace+.12*flow),tau=clock*.52+spin;
   const u=dir*(tau+h),f=sin(clock*1.17+.71*spin+h),q=sin(clock*.77+h);
   const s=1-progress*([.47,.49,.68,.50][B]+.063*(major-.7)),core=339*s;
   const Q=[],put=(z,fn)=>Q.push({z,fn});
   const S=(col=K,w=2,A=1)=>{c.strokeStyle=col;c.lineWidth=max(.1,w);c.globalAlpha=sat(A);c.stroke()};
   const F=(col=K,A=1)=>{c.fillStyle=col;c.globalAlpha=sat(A);c.fill()};
   const path=(arr,close=false)=>{c.beginPath();c.moveTo(...arr[0].slice(0,2));for(let j=1;j<arr.length;j++)c.lineTo(arr[j][0],arr[j][1]);if(close)c.closePath()};
   const shape=(v,col,border,w=2,A=1)=>{path(v,true);F(col,A);if(border)S(border,w,A)};
   const line=(x,y,X,Y,col,w=2,A=1)=>{c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);S(col,w,A)};
   const dot=(x,y,r,col=K,A=1)=>{if(r<=0)return;c.beginPath();c.arc(x,y,r,0,T);F(col,A)};
   const ring=(x,y,r,col=K,w=2,A=1,j=0,l=T)=>{if(r<=0)return;c.beginPath();c.arc(x,y,r,j,l);S(col,w,A)};
   const ellipse=(x,y,rx,ry,angle,col,border,w=2,A=1)=>{
     c.beginPath();c.ellipse(x,y,rx,ry,angle,0,T);if(col)F(col,A);if(border)S(border,w,A)
   };
   function globe(x,y,r,angle,col=K){
     if(r<1)return;
     c.save();c.translate(x,y);c.rotate(angle);
     dot(0,0,r+1,W);
     const n=max(5,min(28,floor(r*.37))); 
     for(let i=0;i<n;i++){
       const j=PI*(i+.5)/n,v=r*cos(j),w=r*sin(j);
       line(-w,v,w,v,col,PI*w/n*(.46+.29*i/n))
     }
     ring(0,0,r,col,1.82);c.restore()
   }
   function camera(ax,ay,az,L=2700){
     const A=cos(ax),B=sin(ax),C=cos(ay),D=sin(ay),V=cos(az),U=sin(az);
     return function(x,y,z){
      const xx=C*x+D*z,zz=C*z-D*x,Y=A*y-B*zz,Z=B*y+A*zz,l=L/(L-Z);
      return[(V*xx-U*Y)*l,(U*xx+V*Y)*l,Z,l]
     }
   }
   c.save();c.globalCompositeOperation='source-over';c.lineCap='butt';c.lineJoin='round';c.globalAlpha=1;
   // Start at the same position as the original Swiss sun. Its orbit then steps out of the core.
   const theta=-.8+.33*sin(.79*t-.33)+.081*sin(1.55*t)+.21*.66*sin(spin)*k;
   const dist=.795*min(417+38*cos(1.14*t)-54*pitch*k,392/max(.02,cos(theta)),366/max(.02,-sin(theta)));
   const aa=theta+progress*(.44*sin(h+tau)+.36*(r(21)-.5)),rr=mix(dist,377+22*q,progress);
   const [sx,sy]=polar(aa,rr);
   dot(sx,sy,mix(107+7*k,84+19*night,progress),R);
   if(b>.001){
     const rad=rr+59+26*sin(clock*.62+h);
     ring(0,0,rad,K,1.55,.48*b,aa+.56,aa+4.5);
     ring(0,0,rad+13,K,1.55,.35*d,aa+2.5,aa+4.8);
     for(let j=0;j<12;j++){
       const [x,y]=polar(aa+.68+j*.306+.27*m(j)+.07*sin(clock+j),rad);
       dot(x,y,(j%3?3:7)*b*(.6+m(j)),m(j)>.75?R:K)
     }
   }
   put(0,()=>{
     c.save();c.beginPath();c.arc(0,0,core+.1,0,T);c.clip();
     c.globalAlpha=1;base(s);c.restore();
     ring(0,0,core,K,1.87,a)
   });
   if(B===0){
     // Cantilevered decks behave like beads on the oblique shaft of an abacus.
     const lean=-.49+dir*.21*q+.18*sin(spin+h)+.15*(r(18)-.5);
     const tilt=.29+.108*sin(clock*.79+spin)+.10*min(1,max(-1,pitch));
     const gap=mix(13,34+notes,progress),A=cos(tilt),J=sin(tilt);
     const deckCount=8+round(notes*3);
     c.rotate(lean);
     const extent=core*.51+gap*(deckCount-1);
     line(0,-extent*A-21,0,extent*A+21,K,5,a);
     for(let sign of [-1,1])for(let i=0;i<deckCount;i++){
       let j=i+(sign>0?5:0),v=i/(deckCount-1),u=(sign*1.19+i*.39)*dir+tau;
       const appear=sm((g-.6*v)/.29),off=m(j);
       if(appear<.002)continue;
       let y=sign*(core*.493+i*gap+9*sin(1.9*u+off*T)+10*(off-.5)*b+k*9);
       const rad=(core*.89*(1-a)+a*(93+235*sqrt(max(0,1-(.4+.60*v)**2))+41*(off-.48)))*(1+.072*sin(u+clock))*(.42+.58*appear);
       let x=progress*(.7+off)*(38*sin(u+f)+19*sign*flow+34*(other-.2)*cos(u));
       const z=J*y,rh=rad*J,slice=i===2&&sign===1||i===deckCount-3&&sign===-1;
       const climb=10+5*challenge;
       put(z,()=>{
         c.save();c.translate(x,y*A);
         ellipse(0,climb,rad,rh,0,K,K,2,appear);
         ellipse(0,0,rad,rh,0,slice?R:W,K,2.7,appear);
         for(let l=1;l<=4;l++)ellipse(0,0,rad*(1-.067*l),rh*(1-.067*l),0,null,slice?W:K,2.62,slice?.66*appear:appear);
         ellipse(0,0,rad*.59,rh*.59,0,slice?R:K,null,0,appear);
         ellipse(0,0,rad*.24,rh*.24,0,W,null,0,appear);
         const v0=cos(u)*rad*(.45+.14*off);
         if(d>.01&&i%3===1)dot(v0,rh*.51*sin(u),12*d,i%2?R:W);
         c.restore()
       })
     }
     for(let sign of [-1,1]){
       let side=sign*(339+45*progress);
       for(let i=0;i<5;i++){
        let k=m(i+4*sign),size=d*(11+31*k),v=clock*(.83+k*.51)+i*1.48+h*sign+spin;
        let x=side+28*cos(v),y=(i-2)*92+40*sin(v)+11*k;
        put(240*cos(v),()=>globe(x,y,size,v*.71,i===4&&sign===1?R:K));
       }
     }
   }else if(B===1){
     // Hollow cube with three different printing screens on each face.
     const project=camera(-.47+.20*f+.39*pitch,u*.63+.31,.12*q+.12*sin(tau*.77)+.15*(r(99)-.5),2990);
     const count=3+(notes>.55?1:0),span=192+16*challenge;
     const w=2*span/count,step=2*span/(count-1),size=w*(.31+.045*q+.062*e+.035*k+.07*other);
     let corners=[];
     for(let ix=0;ix<count;ix++)for(let iy=0;iy<count;iy++)for(let iz=0;iz<count;iz++){
        let x=ix*step-span,y=iy*step-span,z=iz*step-span;
        const level=+(abs(x)>span-.1)+ +(abs(y)>span-.1)+ +(abs(z)>span-.1);
        if(!level)continue;
        const j=ix+iy*count+iz*count*count;
        if(level===1&&r(339+j)>.12+help*.47)continue;
        const born=sm((g-((3-level)*.2+.10*r(j)))/.33);
        if(born<.001)continue;
        const breath=1+.039*sin(2*clock+h+ix*.73+iy*.65+iz*.87)+.065*m(j)*b;
        const sh=1.19-.19*b;
        x*=breath*sh;y*=breath*sh;z*=breath*sh;
        const p0=project(x,y,z),sq=size*born*(.78+.37*m(j))*(level===3?1.23:1);
        if(level===3)corners.push(p0);
        if(p0[2]<0&&hypot(p0[0],p0[1])+sq*1.72<core)continue;
        const P=[];
        for(let v=0;v<8;v++)P.push(project(x+(v&1?1:-1)*sq,y+(v&2?1:-1)*sq,z+(v&4?1:-1)*sq));
        const faces=[[0,1,3,2],[4,6,7,5],[0,2,6,4],[1,5,7,3],[2,3,7,6],[0,4,5,1]];
        put(p0[2],()=>{
         for(let f=0;f<6;f++){
           const index=faces[f],[A,C,D,H]=index.map(k=>P[k]);
           if((C[0]-A[0])*(H[1]-A[1])>(C[1]-A[1])*(H[0]-A[0]))continue;
           const red=j%9===4&&level>1,colour=red&&ember(p0,sq+74);
           const main=f<2,ink=f<4&&f>=2;
           let color=red?(ink?ember(p0,sq+123):colour):ink?K:W;
           shape([A,C,D,H],color,K,2.2*born);
           if(main&&!red){
             for(let l=0;l<4;l++){
              let v=.066+l*.104,bend=vec(A,D,v);
              path([bend,vec(C,H,v),vec(D,A,v),vec(H,C,v)],true);
              S(K,(l===0?3:1.95)*born)
             }
           }else if(!ink){
             for(let l=1;l<11;l++){
               const v=l/11,[x,y]=vec(A,C,v),[a,b]=vec(H,D,v);
               line(x,y,a,b,red?W:K,3.1*born)
             }
           }else if(level===3){
             for(let l=1;l<4;l++){
               const v=l*.1,[x,y]=vec(A,C,v),[a,b]=vec(H,D,v);
               line(x,y,a,b,W,1.44*born)
             }
           }
         }
        })
     }
     if(corners.length===8)for(let i=0;i<8;i++)for(let j=1;j<8;j*=2)if(!(i&j)){
       const A=corners[i],C=corners[i|j];
       line(A[0],A[1],C[0],C[1],K,2.3,.76*a);
       let p0=vec(A,C,.5+.41*sin(j+u+i));dot(p0[0],p0[1],5*b,K)
     }
   }else if(B===2){
     // Tubular knot with individually oriented ribs. Trefoil or cinquefoil from path history.
     const project=camera(.35+.30*sin(u*.63)+.61*pitch,.31*cos(tau*.49+h)+.37*sin(spin),dir*(tau*.54)+h,2540);
     const loops=((r(85)+challenge*1.08+other)>.98?5:3),R0=296-27*other;
     const d1=progress*(89+13*flow),phase=.69*tau+q*.6;
     function axis(v){
       const a=2*v+phase,rad=R0+d1*cos(loops*v+phase),x=cos(a)*rad,y=sin(a)*rad,z=sin(loops*v+phase)*(121+46*d);
       return[x,y,z]
     }
     const rows=loops===3?120:150,cols=22,tube=[];
     for(let i=0;i<=rows;i++){
       const v=T*i/rows,C=axis(v),A=axis(v+.005),tangent=unit(A.map((x,j)=>x-C[j]));
       const normal=unit(cross([0,0,1],tangent)),bit=cross(tangent,normal);
       const q=i*12/rows,weight=mix(m(floor(q)),m(floor(q)+1),sm(q%1));
       const u=project(...C),width=(67+12*flow+3*k+9*sin(v*5+3*clock)+13*challenge*weight)*progress;
       const pts=[];
       for(let j=0;j<cols;j++){
         let a=T*j/cols,dx=cos(a)*width,dy=sin(a)*width;
         pts.push(project(C[0]+normal[0]*dx+bit[0]*dy,C[1]+normal[1]*dx+bit[1]*dy,C[2]+normal[2]*dx+bit[2]*dy))
       }
       tube.push({u,pts,v})
     }
     if(g>.002)for(let i=0;i<rows;i++){
       let A=tube[i],B=tube[i+1];
       const stripe=(sin(A.v*3+h)>.941);
       put((A.u[2]+B.u[2])*.5,()=>{
         const P=A.pts,U=B.pts;
         let left=[],right=[],ends=[];
         let prev=false,start=0;
         // Orient the row at its visible edge to avoid painting the back wall of the tube.
         function visible(j){
           const k=(j+1)%cols;
           return (P[k][0]-P[j][0])*(U[j][1]-P[j][1])>(P[k][1]-P[j][1])*(U[j][0]-P[j][0])
         }
         prev=visible(cols-1);
         for(let j=0;j<cols;j++){
           let v=visible(j);
           if(v&&!prev){start=j;break}prev=v;
         }
         for(let l=0;l<cols;l++){
           const j=(start+l)%cols;
           let v=.58+.30*cos(j*T/cols+phase);
           left.push(P[j]);right.push(U[j]);ends.push(vec(P[j],U[j],v));
           if(!visible(j))break
         }
         if(left.length<2)return;
         shape(left.concat(right.reverse()),W,W,1.47,a);
         shape(left.concat(ends.reverse()),stripe?ember(A.u,154):K,null,0,a);
         for(let j of [0,left.length-1]){
           const P=left[j],U=right[left.length-1-j];
           line(P[0],P[1],U[0],U[1],K,1.82,a)
         }
       })
     }
   }else{
     // A school of folded arrows. Each wing changes its dihedral while circling.
     const N=6+round(r(99)*3),angle=h+dir*tau*.81,reach=mix(315,111,progress);
     const project=camera(.17*sin(u)+pitch*.23,.19*cos(u+.61),.09*f,2850);
     for(let i=0;i<N;i++){
       let a=T*i/N+angle,sweep=(.82+undo*.26+.24*m(i))*dir;
       let h=T*m(i)+clock*1.45,z=dir*97*sin(T*(i+.3)/N)+12*sin(a+h*.37);
       const radius=reach+progress*(306+48*(m(i)-.5)+35*sin(h));
       const A=project(...polar(a-sweep*.35,reach),z+22);
       const B=project(...polar(a+sweep,radius),z+76*sin(h));
       const C=project(...polar(a+.32*sweep,radius*.94),z+64);
       const D=project(...polar(a-.14*sweep,radius*.93),z-64);
       const fac=sm((g-.19*r(9+i))/.30);
       put(z,()=>{
         shape([A,B,C],W,K,2.3,fac);
         shape([A,C,D],i%3===0?R:K,K,1.8,fac);
         for(let l=1;l<21;l++){
           const u=l/21,[x,y]=vec(A,C,u),[p0,p1]=vec(A,B,u**.72);
           line(x,y,p0,p1,K,.4+3*progress*sqrt(u),fac)
         }
         for(let l=0;l<8;l++){
           let S=vec(A,D,.53+l*.053),T=vec(A,C,.67+l*.04);
           line(S[0],S[1],T[0],T[1],W,1.45*progress,fac)
         }
       });
       for(let j=0;j<5;j++){
         const phase=(j/5+t*(.089+.064*pace)+r(88+i))%1;
         const v=(14+27*r(100*i+j))*sin(phase*PI)*d;
         if(v<1)continue;
         const phi=a+sweep*(1.13+.93*phase),rr=422+43*phase+12*sin(h+phase);
         const P=project(...polar(phi,rr),z);
         put(z,()=>{
           c.save();c.translate(P[0],P[1]);c.rotate(phi+PI*.5*dir+.37*sin(h));
           shape([[v,0],[-v,v*.5],[-v*.59,0],[-v,-v*.5]],i%3?K:R);
           line(-v*.59,0,v,0,W,1.2);c.restore()
         })
       }
     }
   }
   Q.sort((a,b)=>a.z-b.z);
   for(let item of Q)item.fn();
   c.restore()
 }
})();

// Four stellar histories. All motion is re-evaluated at E.t using stable orbital elements.
const eco1=(()=>{
 const {sin,cos,sqrt,hypot,pow,atan2,abs,exp,max,min,PI,floor}=Math,U=2*PI;
 const {rand,clamp,ease,mix}=Measures;
 const gold='#ffb546',flame='#fb490d',ivory='#fff1c9',pale='#ffd790',brass='#c38345',rust='#944d23',metal='#251810',coal='#100b0a',white='#fffff6';
 const sm=(a,b,x)=>ease((x-a)/(b-a)),sq=x=>x*x;
 return function(c,E,base){
  const {t,turn,pitch,g,dominant:k,ritual:r,seed,trace,pace,force,flow,undo,notes,night,challenge,help}=E;
  if(g<=.00001){base(1);return}
  const A=sm(0,.58,g),B=sm(.18,.84,g),C=sm(.49,1,g),I=sm(.015,.3,g);
  const rnd=n=>rand(seed,n),phi=U*rnd(926),Z=turn+t*(.14+pace*.18),H=notes*.29+challenge*.27+night*.19;
  const R=339-B*[108,139,182,121][k]-A*(13+16*r[1]);
  const h0=[flame,gold,'#ff7e3e','#ff570c'][k],h1=[gold,pale,'#ffe0b5','#ffa537'][k];
  const u=Z*.24+phi*.18;
  
  function curve(n,f,closed=false){
   c.beginPath();for(let j=0;j<=n;j++){let [x,y]=f(j/n,j);j?c.lineTo(x,y):c.moveTo(x,y)}if(closed)c.closePath()
  }
  function pen(col,w,a=1){if(a<.008)return;c.lineWidth=w;c.globalAlpha=clamp(a);c.strokeStyle=col;c.stroke()}
  function fill(col,a=1){if(a<.008)return;c.globalAlpha=clamp(a);c.fillStyle=col;c.fill()}
  function dot(x,y,r,col,a){if(a<.01||r<.02)return;c.beginPath();c.arc(x,y,r,0,U);fill(col,a)}
  function circle(x,y,r,col,w,a=1,lo=0,hi=U){
   if(a<.01||r<.02)return;c.beginPath();c.arc(x,y,r,lo,hi);pen(col,w,a)
  }
  function line(x,y,u,v,col,w,a){c.beginPath();c.moveTo(x,y);c.lineTo(u,v);pen(col,w,a)}
  function haze(x,y,r,col,a=.5,h=1,th=0){
   if(a<.005||r<.01)return;
   c.save();c.translate(x,y);if(th)c.rotate(th);if(h!==1)c.scale(1,h);
   let b=c.createRadialGradient(0,0,0,0,0,r);b.addColorStop(0,col);b.addColorStop(.156,col+'80');b.addColorStop(.51,col+'21');b.addColorStop(1,col+'00');
   c.fillStyle=b;c.globalAlpha=clamp(a);c.fillRect(-r,-r,r*2,r*2);c.restore()
  }
  function star(x,y,w,a,theta=0,col=gold){
   if(a<.01||w<.25)return;
   haze(x,y,w*2,col,a*.71);
   haze(x,y,w*1.63,ivory,a,.043,theta);haze(x,y,w*.69,ivory,a,.06,theta+PI/2);
   dot(x,y,1.4+.074*w,white,a)
  }
  function pol(a,r){return [cos(a)*r,sin(a)*r]}
  function sun(){
   base(R/339);
   c.save();c.globalCompositeOperation='screen';
   const heat=I*(.54+.46*g)*[.94,.86,1.25,.78][k];
   const L=c.createRadialGradient(-.29*R,-.48*R,.01,0,0,R);
   L.addColorStop(0,k===1?'#ffb653':'#ff8624');L.addColorStop(.42,'#ab330e');L.addColorStop(.83,'#660a0a');L.addColorStop(.987,h0);L.addColorStop(1,'#ffcb75');
   dot(0,0,R,L,heat*(.12+g*.26+challenge*.14));circle(0,0,R*.98,h1,3,.44*heat);
   // A spidery three-dimensional network of fissures rotates with the photosphere.
   let a0=Z+phi*.83,b0=.38*sin(u)+pitch*.69,cb=cos(b0),sb=sin(b0);
   function surf(x,y){
    let t=cos(y),px=sin(x+a0)*t,py=sin(y),pz=cos(x+a0)*t;
    return [px*R,(py*cb+pz*sb)*R,pz*cb-py*sb]
   }
   for(let j=0;j<24;j++){
     let p=j*U/24,lat=(rnd(j+17)-.5)*2.8,dir=j%2?1:-1,L=.26+trace[j%12]*.58;
     let a=surf(p,lat),v=I*(.32+.55*sq(cos(j+t*1.05)))*sm(.02,.46,a[2]);
     if(v<.03)continue;
     curve(12,(m,l)=>{
       let b=surf(p+m*L*dir,lat+.095*cos(m*7+p)+.1*(rnd(j*17+l)-.5)+m*(j%3-1)*.28);
       return [b[0],b[1]]
     });
     pen(h0,9,.39*v);pen(h1,2.1,v*.92);
     if(v>.39)haze(a[0],a[1],62,h0,v*.7)
   }
   const sparks=5+floor(3.9*challenge+3*r[2]);
   for(let j=0;j<sparks;j++){
    let m=trace[j],a=j*U/sparks+u+Z*.12+.3*m,h=sin(t*1.49+j*3.13),f=I*(.76+.23*h);
    const height=A*(11+46*m+16*force)*(1+flow*.47),offset=(j%2?1:-1);
    haze(...pol(a,R*.975),height*2.5,h0,f*.65,.67,a);
    for(let m=0;m<6;m++){
     const q=m*.2;
     curve(26,z=>{
       let v=sin(PI*z),angle=a+offset*(.48*z+.073*v*sin(7*z+t*2+j+q*.8));
       const r=R*(.965+.009*q)+height*v*(.61+.43*q+.24*h+.11*sin(9*z-t*2.36+q)+.04*cos(z*23+j+q));
       return pol(angle,r)
     });
     pen(m%3?h0:h1,1.3+q*1.4,f*(.57-.13*q));
    }
    if(j%3===0)star(...pol(a,R*.98),24+17*force,f,a+PI/2,h1)
   }
   c.restore()
  }
  function moon(x,y,w,z,j,a=1,rock=false){
   if(w<1||a<.008)return;
   c.save();c.translate(x,y);let ang=atan2(-y,-x);c.rotate(ang);
   const phase=clamp(.5-.46*z),K=.28+phase*.53;
   if(!rock){haze(w*.6,0,w*1.4,h1,.35*a,.93);haze(-w*.5,0,w*1.5,'#060408',.85*a)}
   let tone=c.createRadialGradient(w*1.04,w*.03,w*.045,w*.98,0,w*2.23);
   tone.addColorStop(0,ivory);tone.addColorStop(.054,pale);tone.addColorStop(K*.37,brass);tone.addColorStop(K*.88,'#65381a');
   tone.addColorStop(K,'#2a1611');tone.addColorStop(min(.97,K+.12),coal);tone.addColorStop(1,'#050509');
   if(rock){
    let u0=Z*(.25+.19*notes)+j*2.1;
    curve(7,(q,i)=>{
      let b=u0+q*U,k=.7+rand(j*19+1,i%7)*.5;
      return [w*k*cos(b),w*k*sin(b)*(.68+.15*sin(j))]
    },true);
    fill(tone,a);pen(brass,.87,a*.64);
    if(w>7){
     let y1=sin(u0)*w*.51;line(w*.26,y1,w*.87,y1*.42,gold,1.7,.54*a)
    }
   }else{
    dot(0,0,w,tone,a);c.beginPath();c.arc(0,0,w,0,U);c.clip();
    for(let i=0;i<37;i++){
      let p=rnd(267+j*68+i)*U+t*.25,lat=rnd(70+j*49+i)*2-1;
      const k=sqrt(1-lat*lat),x0=sin(p)*w*k,y0=lat*w,rad=w*(.024+.153*sq(rnd(i+34+j))),v=a*clamp(cos(p)*2.6)*(.58+.42*x0/w);
      if(v<=.03)continue;
      dot(x0,y0,rad,coal,.35*v);
      circle(x0,y0,rad,h1,w*.014+.41,.51*v,PI*.72,PI*1.35)
    }
    circle(0,0,w*.98,h1,2.4,.7*a,-PI*.51,PI*.51);
    circle(0,0,w*.98,'#a47d59',.97,.37*a,PI*.53,PI*1.47)
   }
   c.restore()
  }
  function model(){
   // A warm belt of fractured rubble shares the orbital plane of its parent.
   let tilt=-.58+.13*sin(u)+sin(pitch)*.27,ct=cos(tilt),st=sin(tilt);
   let eccentric=.48+.13*cos(u+1.62)+sin(pitch)*.21,offset=phi+Z*.54;
   function at(a,r,h=0){
    let x=cos(a)*r,y=sin(a)*r*eccentric+h;
    return [x*ct-y*st,y*ct+x*st,sin(a)]
   }
   const phase=Z*.61+.74;
   for(let fore of [false,true]){
     if(fore)sun();
     let center=R+93+30*B;
     const lo=fore?0:PI;
     for(let i=0;i<9;i++){
       let rr=center-45+81*i/8;
       curve(82,q=>at(lo+q*PI,rr,9*cos(q*PI*3)*sin(i*.3+t*.33)));
       pen(i%4?brass:gold,i%4?1.2:2.1,(i%4?.21:.51)*A)
     }
     const pieces=[];
     for(let i=0;i<302;i++){
       const v=rnd(42+i),rad=center-80+rnd(i+35)*158,f=sm(.08, .49+v*.46,g),a=rnd(i+101)*U+offset+.22*Z*pow(300/rad,1.5);
       const [x,y,z]=at(a,rad,(rnd(i*7+1)-.5)*(11+124*v*undo)+12*sin(a*3+i*.12+Z));
       if(f<.03||(z>0)!==fore)continue;
       let w=f*(1.9+22*pow(v,5)+13*r[0]*pow(v,11))*(1+.24*z);
       pieces.push([x,y,w,z,i,clamp(f*2),true])
     }
     for(let i=0;i<6;i++){
       let phase=Z*.49+.56+(.94*i)+rnd(830+i)*.21;
       const [x,y,z]=at(phase,center+23*cos(i),40*cos(i*3));
       if((z>0)!==fore)continue;
       let birth=sm(.05+i*.093,.39+i*.104,g),w=([71,55,40,58,29,35][i]+10*trace[i])*birth*(1+.19*z);
       pieces.push([x,y,w,z,i+411,birth,false])
     }
     pieces.sort((a,b)=>a[3]-b[3]);for(const a of pieces)moon(...a);
     const [x,y,z]=at(phase-2.28,center+20,-91);
     if((z>0)===fore)moon(x,y,(41+35*C)*B,z,178,B)
   }
  }

  function machine(){
   const phase=.25*Z+phi;
   const gilt=c.createLinearGradient(-300,-300,312,315);
   for(const [k,col] of [[0,'#ffedb9'],[.18,'#67351b'],[.39,'#ffba4d'],[.7,'#7d481f'],[.82,'#ffc279'],[.97,'#50270e']])gilt.addColorStop(k,col);
   function teeth(x,y,r,n,rotation,amp,h,marks){
     if(amp<.01||r<3)return;
     c.save();c.translate(x,y);c.rotate(rotation);
     circle(0,0,r-h*.48,coal,h*1.81,amp);
     circle(0,0,r-h*.24,gilt,h*1.21,amp);
     circle(0,0,r-.02*h,metal,h*.66,amp);
     circle(0,0,r-h*.14,brass,1.28,amp);
     c.beginPath();
     for(let j=0;j<n;j++){
       let a=j*U/n,x=cos(a),y=sin(a),b=r-h*.42,k=r+h*(marks?(j%5?.19:.54):.59);
       c.moveTo(x*b,y*b);c.lineTo(x*k,y*k);
     }
     pen(gilt,marks?2.4:r*2.94/n,amp);
     circle(0,0,r-h*.94,pale,1.37,amp*.69);
     c.restore()
   }
   const M=R+93+52*B,outer=M+20+(67+17*notes)*C,rot=Z*.28+phi*.18;
   teeth(0,0,outer,180,-rot*.42,B,19,true);
   teeth(0,0,M,104,rot*.97,A,24,false);
   const axis=R+27,dr=M-axis-17;
   teeth(0,0,axis,105,-rot*.78,I,12,true);
   for(let i=0;i<12;i++){
    const a=i*U/12+phase*.48,tr=trace[i],b=sm(.06+tr*.24,.55+tr*.32,g);
    if(!b)continue;
    let x=cos(a),y=sin(a),[q,w]=pol(a,M+6);
    let flange=g>.01?B*dr*(.413+.049*notes):1,theta=-rot*(4+tr*.42)+U*.01*i;
    line(q,w,x*(outer-12),y*(outer-12),gilt,4.72,B);
    let radius=(M+axis-9)*.5;
    const [ex,ey]=pol(a,radius);
    teeth(ex,ey,flange,24,theta,b,8,false);
    for(let k=0;k<6;k++){
      const d=k*PI/3+theta;line(ex,ey,ex+cos(d)*(flange-3),ey+sin(d)*(flange-3),brass,2.42,b)
    }
    dot(ex,ey,13,metal,b);circle(ex,ey,12,gilt,3.2,b);
    dot(ex,ey,6,gold,b);dot(ex-3,ey-3,3.2,ivory,b);
    const z=R+51+(M-R-64)*.72;
    const sz=C*(9+10*tr+notes*3);
    const [tx,ty]=pol(a+PI/12,outer-46);
    if(sz>.01){
      line(...pol(a,M-4),tx,ty,gold,1.63,.55*C);
      line(...pol(a+PI/6,M-4),tx,ty,gold,1.63,.55*C);
      circle(tx,ty,sz+5,pale,1.2,C);moon(tx,ty,sz,sin(a),53+i,C)
    }
    if(i%3===0)star(q,w,30+sin(2*t+i)*13,b,phase-i*PI/2,gold)
   }
   function rail(front,j){
    const spin=rot*.88+j*PI/2+.24*sin(j+t*.24),a0=front?0:PI;
    const b=.38+sin(pitch)*.21+.07*sin(u+j*.6);
    const pt=(h,r)=>{
      const x=r*cos(h),y=b*r*sin(h);return [x*cos(spin)-y*sin(spin),x*sin(spin)+y*cos(spin)]
    };
    for(let m of [-1,1]){
      curve(76,x=>pt(a0+x*PI,M+32+m*5));pen(m===1?gilt:brass,m===1?2.7:1.8,.85*B)
    }
    const a=phase*2+1.72*j;
    if((sin(a)>0)===front){
      const [x,y]=pt(a,M+32);
      moon(x,y,27*B,sin(a),j+2,B);circle(x,y,33*B,gilt,2.7,B);
      star(x-12,y-18,24,B,spin)
    }
   }
   for(let i=0;i<2;i++)rail(false,i);
   sun();
   for(let i=0;i<2;i++)rail(true,i);
   // The longitudinal ribs lift out of the furnace like the gores of an armillary sphere.
   for(let j=0;j<9;j++){
     let th=j*PI/9+phase;
     curve(38,q=>{
       const y=Math.cos(PI*q)*R,x=sin(PI*q)*sin(th)*R;
       return [x*cos(phase)-y*sin(phase),x*sin(phase)+y*cos(phase)]
     });
     pen(pale,1.94,.25*B)
   }
  }
  function spiral(){
   const amp=sm(.04,.94,g),M=(441-R)*(.32+.68*g),dir=rnd(54)>.5?1:-1,phase=Z*.72+phi,tilt=-.67+.21*sin(Z*.34);
   const ct=cos(tilt),st=sin(tilt),stretch=.71+.13*sin(phase*.22)+.18*sin(pitch);
   const W=2+floor(rnd(33)*2),a0=U/W;
   function pt(k,h,f,j){
    let u=clamp(h),a=k*a0+phase+dir*(3.94*pow(u,.79)+.28*sin(6*u+phase*.74))+f*.24*cos(4*u+k)+f*.063*cos(17*u-t+j*.02);
    let r=R*.78+M*u+f*(13+31*sin(5*u+phase+k)+12*cos(11*u+3*k+t*.45));
    const x=r*cos(a),y=r*sin(a)*stretch+22*f*sin(a);
    return [x*ct-y*st,y*ct+x*st,sin(a)]
   }
   c.save();c.globalCompositeOperation='screen';
   for(let k=0;k<W;k++)for(let j=0;j<16;j++){
    let [x,y]=pt(k,j/16,0,0),v=sin(PI*j/16+.03);
    haze(x,y,178+70*v,j%3?flame:'#9a64d6',v*.36*A)
   }
   c.restore();
   sun();
   c.save();c.globalCompositeOperation='screen';
   for(let k=0;k<W;k++){
    for(let j=0;j<32;j++){
      let f=(j-16)/16,r=.8+.129*sin(k+f*.86+t*.23)+.123*rnd(122+j);
      curve(78,h=>pt(k,h*r+f*.056,f,j));
      const colors=[ivory,gold,flame,pale,'#ffa7a4'];
      pen(colors[j%5],j%9?1.3:3.5,(1-.62*abs(f))*A*(j%9?.49:.67))
    }
    for(let i=0;i<573;i++){
      let key=k*1400+i*3,z=rnd(key+3),h=rnd(key+1)-t*.047;h-=floor(h);
      const f=(rnd(key+2)-.5)*(1+2*z),[x,y]=pt(k,h,f,17);
      let hz=sin(h*PI),w=.9+pow(z,5)*3.4,a=A*(.64+.36*cos(i*5+t*3.36))*hz;
      let qx=x+sin(i*8.9+Z)*z*39,qy=y+cos(k+i*1.63+Z)*z*24;
      dot(qx,qy,w,i%3?ivory:gold,a);
      if(i%32===0)star(qx,qy,8+21*z,a,tilt,i%3?gold:'#d1a5ff')
    }
    for(let j=0;j<5;j++){
      const h=((j+1.15)*.184+t*(.1+.04*flow))%1,a=sin(h*PI)*A;
      const [x,y]=pt(k,h,.21*sin(t+j),j);
      star(x,y,35+23*trace[j],a,-tilt,ivory)
    }
   }
   c.restore()
  }
  function collapse(){
   // Gravitationally lensed equator, with the hot far side visible above and beneath the limb.
   let T=Z*.33+phi,tilt=-.20-.19*undo+.13*sin(T)+sin(pitch)*.17,slope=.102+.057*sin(.43*T)+sin(pitch)*.051;
   let br=R*(.11+(.714+.078*r[3])*sm(.08,.96,g));
   sun();
   c.save();c.rotate(tilt);
   let offx=R*(.71+.09*cos(T))*(1-C),offy=-R*.56*(1-C);
   c.translate(offx,offy);
   const reach=479-137*(1-C);
   function band(col){
    let gr=c.createLinearGradient(-reach,0,reach,0);
    for(let a of [0,.046,.17,.37,.55,.84,.948,1])gr.addColorStop(a,col+((a==0||a==1)?'00':a<.07||a>.94?'33':a<.22||a>.8?'ac':'ff'));
    return gr
   }
   const hotBand=band(ivory),baseBand=band('#ff8942'),glowBand=band(flame);
   
   const helix=(x,a,dir,turb)=>{
    const rad=br*(1.08+.51*a),dx=Math.abs(x);
    const smoothRadius=Math.max(11,rad*.038),z=rad*rad-x*x;
    const h=sqrt(.5*(z+sqrt(z*z+smoothRadius**4*35)));
    const lens=dir>0?1+.17*a:.89-.25*a;
    const shift=dir*(a*.107*br+11)*sm(.57*br,br*1.88,dx);
    let u=atan2(x,.52*br),r=sin(u*13+T*6+dir*2+4*a);
    return -dir*h*lens-shift+turb*(2*sin(.029*x+Z*3+a*6)+3.37*r)
   };
   c.globalCompositeOperation='screen';
   if(br>20){
    for(let i=0;i<46;i++){
      const a=i/45;
      for(let v of [1,-1]){
       curve(102,q=>{
        let x=(q*2-1)*reach;
        return [x,helix(x,a,v,1.15*a)]
       });
       pen(i%4===0?hotBand:v>0?baseBand:glowBand,1.68+2.3*sq(1-a),B*(v>0?.82:.52)*sq(1-.79*a))
      }
    }
   }
   haze(0,0,521,flame,.78*A,.32);haze(0,0,452,flame,.7*B);
   // The stellar pole sheds twin violet ion streams.
   for(let d of [-1,1]){
      haze(0,d*(br*1.22+66),189,'#b579ff',.34*C,.26,PI*.5);
      for(let j=0;j<26;j++){
      let q=(j-12.5)/12.5;
      curve(41,x=>{
        let h=x*224,b=x*(1-q*q);
        return [q*(17+12*x+9*sin(x*5+T*2+q))+5*sin(x*9-Z*3)+.19*h*sin(x+u*.47),d*(br*1.24+x*(153+50*rnd(j+837))+b*19)]
      });
      pen(j%3?'#e9845d':'#a87ef8',1.47,C*(.28-.19*abs(q)))
     }
   }
   c.globalCompositeOperation='source-over';
   dot(0,0,br,'#060508',A);
   c.globalCompositeOperation='screen';
   for(let d of [0,.047,.098,.15])circle(0,0,br*(1+d),[ivory,gold][+(d>0)],1.9+42*d,(.88-4*d)*A);
   for(let j=0;j<23;j++){
     let a=j*U/23+T;
     let [x,y]=pol(a,br*1.11);
     haze(x,y,br*.43,j%3?flame:gold,B*(.32+.18*cos(a*3+T)))
   }
   function strip(q,a,n){
     let x=(q*2-1)*reach,r=x/(reach+1),j=cos(t*2.3+7*r+n*.11)*.25;
     let yy=(a-.5)*2,rad=br+17;
     const y=(br*.31+11+yy*18)*sqrt(1-r*r)*(.71+.25*sin(T*.7)+slope*.26)+yy*(9+11*abs(r))+2.3*sin(15*r+7*a+T*4)+1.5*j*sin(a*4+r*12+t*3);
     return [x,y]
   }
   for(let j=0;j<42;j++){
     let a=j/41,v=sin(a*PI);
     curve(106,q=>strip(q,a,j));
     pen(j%4?baseBand:hotBand,2.4,B*(.21+.57*v))
   }
   haze(0,41,reach,'#ff5418',.93*B,.09);
   haze(-br*.98,32,188,'#ff972e',.74*B,.52);
   haze( br*.97,30,209,'#ff5e18',.71*B,.59);
   for(let i=0;i<318;i++){
     const rad=br*(1.1+.42*rnd(i+329)),theta=rnd(i+17)*U+T*.91;
     let x=cos(theta)*rad,y=-sin(theta)*rad*.98;
     const a=sm(1.13,1.53,rad/br)*C;
     dot(x,y,1+2.5*rnd(i+544),i%2?gold:ivory,a*.66)
   }
   for(let j=0;j<245;j++){
      let a=rnd(j+521),q=(rnd(j+299)+Z*.153)%1;q-=floor(q);
      const [x,y]=strip(q,a,j),k=sin(q*PI)*B;
      dot(x,y,1+2*rnd(j),ivory,k);
      if(j%43===0)star(x,y,26,k,0,gold)
   }
   const v=T*.57+.2;
   star(-cos(v)*br*1.07,-sin(v)*br*1.07,71,B,v+PI/2,gold);
   c.restore();
   
  }
  c.save();c.lineJoin='round';c.lineCap='round';
  for(let i=0;i<186;i++){
   const d=rnd(i+83),a=rnd(i+8)*U+Z*(.007+.016*d),l=R+(500-R)*sqrt(rnd(860+i)),[x,y]=pol(a,l);
   let f=I*sm(.06,d*.54+.43,g)*(.65+.35*sin(1.83*t+i))*sm(509,433,l);
   dot(x,y,1.11+(1.6+H*.8)*d,night>.67&&i%4===0?'#998afb':h1,f);
   if(i%18===0)star(x,y,9+15*rnd(i),f*(.5+help*.76),a)
  }
  [model,machine,spiral,collapse][k]();
  c.restore()
 }
})();


// The brush gardens. The underdrawing and all the wind fields belong to one save.
const eco2=(()=>{
 const {PI,sin,cos,abs,pow,floor,max,min,atan2,hypot,exp}=Math,T=PI*2;
 const sat=x=>min(1,max(0,x)),sm=x=>(x=sat(x),x*x*(3-2*x)),fr=x=>x-floor(x);
 const ink='#171d1b',wash='#495b55',light='#ffeecf',gilt='#dfad64',rouge='#ad2b18',slate='#18424b';
 return function(c,E,base){
   const g=E.g,j=E.dominant;
   if(g<.001){base();return}
   const r=i=>Measures.rand(E.seed,i),tr=i=>E.trace[i%12],
    a=sm(g/.47),b=sm((g-.19)/.51),d=sm((g-.48)/.52),
    // The title moon shares its centre and scale with the print and grip.
    // Only the landscape evolves around it. Keep the cinematic framing elsewhere.
    full=E.titleMoon?0:sm(g),
    t=E.t*(.77+.38*E.pace)+.31*E.turn,alpha=r(1)*T,turn=sin(E.turn+alpha),pitch=sin(E.pitch),f=E.force,
    breeze=(.78+.51*f+.42*E.flow),w=sin(t*1.26+alpha)*breeze;
   const pt=(x,y)=>{c.beginPath();c.moveTo(x,y)},L=(x,y)=>c.lineTo(x,y),B=(...x)=>c.bezierCurveTo(...x),Q=(...x)=>c.quadraticCurveTo(...x);
   function fill(col,o=1){if(o<.004)return;c.globalAlpha=sat(o);c.fillStyle=col;c.fill()}
   function stroke(col,z=1,o=1){if(z<.04||o<.004)return;c.globalAlpha=sat(o);c.strokeStyle=col;c.lineWidth=z;c.stroke()}
   function dot(x,y,u,v,theta,col,o=1){if(o<.002||u<=.02||v<=.02)return;c.beginPath();c.ellipse(x,y,u,v,theta,0,T);fill(col,o)}
   function quiet(x,y,s,col,k){if(k<.006)return;const gr=c.createRadialGradient(x,y,0,x,y,s);gr.addColorStop(0,col);gr.addColorStop(1,col+'00');c.fillStyle=gr;c.globalAlpha=sat(k);c.fillRect(x-s,y-s,2*s,2*s)}
   function linear(x,y,l,u,col,col2){let gr=c.createLinearGradient(x,y,l,u);gr.addColorStop(0,col);gr.addColorStop(1,col2);return gr}
   function bird(x,y,z,n,white=false){
      const h=sin(5.1*t+1.43*n);
      c.save();c.translate(x,y);c.rotate(.26*sin(n+t)-.08);c.scale(z,z);
      pt(-6,3);B(-16,-9,-24,-31*h-7,-36,-37*h-9);Q(-10,-23*h-9,4,-3);B(13,-21*h-4,30,-21*h-6,41,-20*h-5);Q(24,-11*h-7,10,2);
      L(3,8);L(-15,18);L(-9,8);L(-23,11);c.closePath();fill(white?light:ink,.96);
      c.restore()
   }
   function mist(y,o,col=light){
     for(let h=0;h<12;h++){let x=692*sin(1.76*h+alpha+.13*t);
       let l=y+h*7+13*sin(h+.36*t);
       pt(x-420,l);Q(x-141,l-12,x-37,l-8);B(x+105,l-16,x+158,l-7,x+473,l+4);Q(x-172,l+17,x-420,l);fill(col,o*(.18+.18*r(h+41)))
     }
   }
   function pine(x,y,z,a,k){
     if(z<.01)return;
     c.save();c.translate(x,y);c.scale(z,z);c.rotate(a+.024*w);
     pt(-8,0);B(8,-52,-25,-78,8,-150);B(-3,-77,14,-48,7,0);fill(ink);
     for(let i=1;i<=12;i++){
       let u=i/12,X=i%2?-1:1,v=8-i*.7+hump(i),Y=-147+9*i,l=(11+65*u)*(.53+.72*r(189*k+i)),tx=v+X*l-12*u*breeze,ty=Y-39*u-7*sin(i+t);
       function hump(n){return -8*sin(n*.39)}
       pt(v,Y);Q(v+4,Y-11,tx,ty);stroke(ink,2+2*u);
       for(let v=0;v<3;v++){
          let xx=tx-X*v*l/3,yy=ty+v*8;
          dot(xx,yy,18+13*u,7.8+u*4,.13*sin(i+v),ink,.91);
          for(let s=0;s<4;s++){pt(xx,yy);L(xx+cos(s+v)*38,yy-16*r(k*92+s*3+v));stroke(s===3?wash:ink,2,.86)}
       }
     }c.restore()
   }
   c.save();if(!E.wide){c.beginPath();c.rect(-540,-540,1080,1080);c.clip()}c.lineCap='round';c.lineJoin='round';
   const dx=full*([89,80,-36,-22][j]+turn*49),dy=full*([18,-115,-106,-17][j]+pitch*36),size=1-[.25,.28,.24,.22][j]*full;
   const mx=dx+turn*6,my=dy+w*4;
   // Behind the moon, the twelve traces stretch into a real topography.
   const yPeak=[34,43,67,133][j],shade=j===2?'#3c7274':'#5d7166';
   function ridge(h,q){
     const X=h*.008+turn*.26*(1+q);
     let m=sin(X*1.98+q*52+alpha)+.45*sin(X*4.19+alpha*5)+.18*sin(X*12.6+q+.42*t)+.10*sin(X*41+alpha);
     return yPeak+q*133-(100+79*tr(q*3+1))*m*.52+59*cos(q*4+X*.75+alpha)-.14*abs(h)
   }
   for(let q=0;q<2;q++){
      let Y=300*(1-a);
      for(let k=0;k<=174;k++){
        let h=-517+k*5.94,top=ridge(h,q)+Y+(abs(h)/516)**8*327;
        if(k)L(h,top);else pt(h,top)
      }
      L(517,451);L(-517,451);c.closePath();
      fill(linear(0,Y-151+q*80,0,Y+259+q*80,shade,shade+'00'),(.29+.51*E.night)*a)
   }
   base(size,dx,dy);
   // Orbiting brush strokes breathe with the underlying sketch.
   for(let k=0;k<9;k++){
     const orient=alpha+T*r(31+k)+t*(k%2?-.098:.079)+E.turn*.57,span=(.56+1.9*tr(k))*a,R=338*size+8+43*r(k+432);
     for(let i=0;i<45;i++){
        let p=i/44,an=orient+p*span,rad=R+6*sin(7*an+t)+3*cos(an*17+k),x=dx+rad*cos(an),y=dy+rad*sin(an);
        if(i)L(x,y);else pt(x,y)
     }stroke(k%4?ink:rouge,k%4?1.35:2.7,a*(.19+.42*r(k+250)))
   }
   c.translate(-15*turn*a,11*pitch*a);
   if(j===0){
    // A weathered flowering plum. Branch tips respond most to the moving air.
    const bloom=E.notes*.32+E.ritual[0]*.43+.25;
    function plum(x,y,z,k){
      if(z<.075)return;
      const red=k%8?'#b82a16':'#ee8352';
      for(let i=0;i<5;i++){
        let o=i*T/5+alpha+.31*sin(k+2*t);
        dot(x+z*6.5*cos(o),y+z*6.5*sin(o),z*(6.2+r(i+k)*3),z*5.4,o,red,.84+.14*r(k+i));
      }
      dot(x,y,z*3,z*2.6,0,'#fff0b9',.97);dot(x,y,z*1.8,z*1.4,0,rouge);
      if(z>=1)for(let h=0;h<5;h++){
       let o=h*1.25+k;
       pt(x,y);L(x+z*6*cos(o),y+z*6*sin(o));stroke(light,.86,.91)
      }
    }
    function branch(x,y,angle,len,z,depth,k){
      let u=sm((g-.116*depth)/.36);if(!u)return;
      if(depth>0&&x< -568)return;
      const n=sin(k+alpha+1.37*t),tilt=angle+.013*depth*n*breeze-.02*turn,
       xx=max(-577,min(565,x+cos(tilt)*len*u)),yy=max(-552,y+sin(tilt)*len*u),px=sin(tilt)*z,py=-cos(tilt)*z,
       x1=x+(xx-x)*.40+px*.53,y1=y+(yy-y)*.40+py*.53,x2=x+(xx-x)*.78-px*.4,y2=y+(yy-y)*.78-py*.4;
      pt(x-px*.5,y-py*.5);B(x1-px*.57,y1-py*.57,x2-px*.42,y2-py*.42,xx-px*.34,yy-py*.34);L(xx+px*.33,yy+py*.33);B(x2+px*.33,y2+py*.33,x1+px*.6,y1+py*.6,x+px*.50,y+py*.50);c.closePath();
      fill(ink,u);stroke(ink,.84,u);
      for(let i=0;i<(depth<2?8:2);i++){
       let p=.6*r(i+k)-.3;
       pt(x+p*px,y+p*py);B(x1+px*p*.63,y1+py*p*.63,x2+px*p*1.36,y2+py*p*1.36,xx+px*p,yy+py*p);stroke(i%4?light:gilt,.84+i%3,u*.35)
      }
      if(depth<4){
        let s=(r(501+k)-.5)*.52;
        branch(xx,yy,angle-.38+s,len*(.58+.18*r(k+55)),z*.61,depth+1,k*3+1);
        branch(xx,yy,angle+.59+s,len*(.67+.14*tr(k)),z*.55,depth+1,k*3+2);
        if(depth===2||depth===3)branch(xx+(x-xx)*.34,yy+(y-yy)*.34,angle-.11+s,len*.62,z*.47,depth+1,k*3+3)
      }
      if(depth>=2){
       const n=depth===2?1:depth===3?2:4;
       for(let i=0;i<n;i++){
        let q=k*17+i,m=sm((g-.37-.33*r(q+159))/.28),l=r(q+2741);
        let v=1-.4*r(q),a=x+(xx-x)*v+(l-.43)*58,y0=y+(yy-y)*v+44*(r(q+167)-.54);
        if(a< -589||a>500||y0< -551||y0>460)continue;
        plum(a,y0,m*(.35+1.1*r(q+611))*(.66+.55*bloom),q)
       }
      }
    }
    c.save();c.translate(-207,345);c.scale(.83,.896);c.translate(246,-345);
    pt(-272,328);B(-265,291,-235,197,-200,41);Q(-207,179,-278,341);fill(ink,sm((g-.16)/.22));
    branch(-262,349,-1.76,222,54,0,173);
    branch(-275,334,-1.22,244,46,0,33);
    branch(-218,161,-1.64,253,44,0,7);
    branch(-184,91,-.91,269,35,0,61);
    c.restore();
    for(let k=0;k<31;k++){
     let x=-226+cos(k+alpha)*r(k)*173,y=351+sin(k*3)*16;
     dot(x,y,35+32*r(31+k),4+r(k)*7,sin(k)*.08,ink,a*.83)
    }
    for(let k=0;k<81;k++){
     let q=fr(t*(.085+.035*r(190+k))+r(940+k)),m=sin(PI*q),x=-340+620*r(731+k)+q*92*breeze+65*sin(q*6+k),y=-369+q*809+21*sin(k+3*t);
     dot(x,y,(3.5+r(122+k)*8)*m,4*m,t*2.3+k,k%3?rouge:'#e68352',d*.94)
    }
    for(let k=0;k<4+floor(5*E.help);k++){
     let q=k*.52+t*.27,x=167+205*cos(q),y=10+93*sin(q*1.97)+k*34;
     bird(x,y,(1.23-.082*k)*b,k, hypot(x-dx,y-dy)<235)
    }
   }

   if(j===1){
 
     function summit(x,y,w,h,k,lo=0){
       const fade=sm((g-lo)/.63),u=fade*h;
       if(u<1)return;
       const surf=v=>y-u*(.994-.3*v*v+.04*sin(v*16+3*k)+.011*sin(v*39+k)+.016*cos(v*68));
       let A=x-w*.75;
       pt(A,y);L(A+w*.14,surf(-1)+u*.33);
       for(let i=0;i<98;i++){let v=i/49-1;L(x+w*v*.5,surf(v))}
       L(x+.56*w,y-.34*u);L(x+.84*w,y+9);c.closePath();
       fill(linear(x,y-u,x,y,ink,'#3f5c5600'),fade);
       for(let i=0;i<63;i++){
         let v=r(579*k+i)*2-1,y0=surf(v),x0=x+.50*w*v;
         pt(x0,y0);B(x0+4,y0+14,x0-4,y0+.38*u,x0+v*71,y0+u*r(k*89+i));
         stroke(i%4?ink:light,.9+r(k*31+i)*1.7,.43*fade)
       }
       return surf(.12)
     }
     function tower(x,y,sc,k,n=5){
       if(sc<.02||y==null)return;
       c.save();c.translate(x,y);c.scale(sc,sc);
       for(let v=0;v<n;v++){
         let W=139-11*v,H=-58*v,rise=v===n-1?71:34;
         pt(-W*.51,H);L(W*.51,H);L(W*.51,H-57);L(-W*.51,H-57);c.closePath();fill(ink);
         for(let j=-3;j<=3;j++){
            let X=j*W*.127;
            c.fillStyle=j%2?light:'#eea244';c.globalAlpha=(.44+.41*E.night)*(.85+.15*cos(t*1.56+j*.4+k+v));c.fillRect(X-4,H-32,8,21)
         }
         pt(-W,H-64);Q(-W*.67,H-36,0,H-49-rise);
         Q(W*.67,H-36,W,H-64);Q(.85*W,H-26,0,H-36);Q(-.85*W,H-26,-W,H-64);
         fill(ink);stroke(gilt,2.6,.88);
         for(let a of [-1,1]){
           pt(W*a,H-66);L(W*a+2*w,H-33);stroke(ink,1.92);dot(W*a+2*w,H-33,5,8,.1*w,rouge)
         }
       }
       let top=-n*58-41;
       pt(0,top);L(0,top-104);stroke(ink,5);
       for(let h=1;h<9;h++)dot(0,top-8*h,19-h*1.6,3,0,h%2?ink:gilt);
       pt(0,top-88);Q(54,top-87+22*w,87+15*w,top-74);Q(49,top-63+26*w,0,top-67);fill(rouge);
       c.restore()
     }
     let x=-171+turn*15,height=369+75*tr(6);
     const m=summit(x,351,319,height,17);
     tower(x,m+24,sm((g-.24)/.61)*.92,1,5);
     for(let h of [-1,1]){
       let xx=h*359-19*turn,hh=(h===1?321:238)+74*tr(h+4);
       let y=summit(xx,399,155,hh,h+2,.13);
       if(h===1)tower(xx,y+11,b*.48,7,4);
       if(y!=null)for(let k=0;k<3;k++)pine(xx-42+k*42,y+20,(.56+r(k+3)*.43)*b*.78,.18*h,k+31)
     }
     const W=269,Y=315;
     c.save();c.translate(63,Y);c.scale(b+.001,b+.001);
     for(let h=0;h<2;h++){
       c.save();c.scale(1,h?-1:1);
       pt(-W,0);B(-122,-225,122,-225,W,0);L(W-24,0);B(118,-183,-118,-183,-W+24,0);fill(h?wash:rouge,h?.26:1);
       pt(-W,-5);B(-122,-230,122,-230,W,-5);stroke(ink,5,h?.27:1);
       if(!h)for(let i=0;i<25;i++){
         let q=i/24,x=(q-.5)*W*2,y=-4*q*(1-q)*165;
         pt(x,y);L(x,y-28);stroke(ink,4);dot(x,y-28,3.4,4,0,rouge)
       }
       c.restore()
     }
     pt(-W,-29);B(-115,-254,115,-254,W,-29);stroke(ink,4);
     c.restore();
     for(let i=0;i<92;i++){
       let x=392*cos(i*4.71+alpha)+15*sin(t+2*i),y=297+166*r(692+i);
       pt(x-35,y);L(x+65*r(i),y);stroke(i%3===0?ink:light,1.4+2*r(i),b*(.44+.31*sin(i+.77*t)))
     }
     mist(251,b*.57);
     for(let h=0;h<6+floor(6*E.help);h++){let x=147+184*sin(t*.26+h*.28),y=-183+h*13+39*cos(t*.72+h*.51);bird(x,y,(.37+.4*r(h+7))*d,h,hypot(x-dx,y-dy)<219)}
   }

   if(j===2){
    const column=204+b*127,water=[ink,'#204757','#7fa4a0',light,'#436972'];
    for(let k=0;k<98;k++){
       let h=r(k+969)*2-1,src=61+99*h+28*turn,yy=-32+53*tr(k),dst=-13+h*column,drop=493*a;
       pt(src,yy);
       for(let i=1;i<=52;i++){
         let p=i/52,z=p*a;let x=src*(1-z)+dst*z+86*sin(8.2*z+.6+.29*cos(t)+.24*h)*z+16*sin(13*z-2*t+k)*z,Y=yy+drop*p;
         L(x,Y)
       }
       stroke(linear(src,yy,dst,yy+drop,water[k%5],water[k%5]+'00'),1.6+4*r(k+172),(.49+.44*r(k+63))*a);
       let z=fr((t*.68+r(k))*breeze)*a;
       dot(src*(1-z)+dst*z+91*sin(8.2*z+.6+.29*cos(t)+.24*h)*z,yy+493*z,1+2*r(113+k),4+20*r(85+k),sin(3*z),k%3?light:slate,.87*a*sin(PI*z))
    }
    for(let k=0;k<10;k++){
      let x=216*sin(k+alpha),y=268+87*r(k);
      for(let h=0;h<7;h++){
       let v=fr(t*.41+h/7);
       c.beginPath();c.ellipse(x,y,201*v+1,27*v+1,-.04,0,T);stroke(h%3?slate:light,1.4,a*sin(v*PI)*.51)
      }
    }
    function crane(x,y,z,k){
      if(z<.04)return;
      const wing=.12+.88*sin(t*1.63+1.61*k+f*.45),angle=.11*sin(t+k*.51);
      c.save();c.translate(x,y);c.scale(z,z);c.rotate(angle);
      for(let h=0;h<2;h++){
        pt(-40,0);Q(-195,19+h*6,-252,20+14*h);L(-269,27+h*12);stroke(h?ink:light,h?3.4:3.1)
      }
      function feather(s){
       c.save();c.scale(1,s);c.rotate(.13*s);
       let q=(s<0?.8-.45*wing:.91+.45*wing);
       c.scale(1,q);
       pt(69,1);B(45,-73,-17,-142,-132,-157);Q(-190,-149,-226,-131);Q(-136,-113,-109,-74);Q(-64,-5,-27,-2);fill(s>0?light:'#d9cfb4');stroke(ink,3.1);
       for(let h=0;h<14;h++){
          const v=h/13,x=-119+128*v,y=-122+101*v,xx=-251+147*v-20*sin(PI*v),yy=-142+167*v+24*sin(t+.36*h);
          pt(x,y);Q(xx+45,yy+13,xx,yy);Q(xx+24,yy-33,x+22,y-13);fill(h<8?ink:wash);stroke(h%4?ink:gilt,1.4)
       }
       for(let i=0;i<22;i++){
          let q=i/21;
          pt(32-94*q,-27-110*q);Q(-3-85*q,-11-76*q,-33-q*100,-18-69*q);stroke(ink,1.6,.47)
       }
       c.restore()
      }
      feather(-1);
      pt(78,0);Q(47,35,-47,23);L(-133,7);L(-60,-23);Q(34,-48,78,0);fill(light);stroke(ink,3.7);
      pt(-41,-10);Q(-104,2,-146,-14);L(-131,1);L(-151,4);L(-79,16);fill(ink);
      feather(1);
      pt(35,-14);B(116,0,119,-69,214,-57);stroke(ink,23);stroke(light,13);
      dot(213,-57,31,14,-.05,ink);dot(219,-63,20,8,-.03,rouge);
      dot(223,-59,4,3,0,light);dot(224,-59,2.1,1.8,0,ink);
      pt(233,-56);L(315,-45);L(232,-48);fill(ink);stroke(ink,2);
      c.restore()
    }
    crane(-246+48*sin(t*.4+alpha),-296+44*cos(t*.8),.43*b,3);
    crane(-5+110*sin(.47*t)+21*turn,-100-39*sin(t*.65),a*(.78+.29*b),0);
    crane(49+117*cos(.50*t),173+47*cos(t*.78),-.1+.83*d,1);
    for(let k=0;k<79;k++){
      const y=347+r(k)*104,x=(r(k+17)-.5)*886;
      dot(x,y,1.2+3.5*tr(k),r(k)*7+2,t+k,k%2?rouge:ink,sm((g-.38)/.62)*(.43+.29*sin(k+3*t)))
    }
   }

   if(j===3){
    const roll=(.26+.25*E.challenge)*sin(t+alpha)+turn*.34+f*.17,th=.86+E.challenge*.24;
    const h0=-1.10+.33*sin(t*.55)+turn*.32;
    const head=h0+(1-a)*.96,span=(.9+.47*E.undo)*T;
    for(let n=0;n<3;n++){
      let x=-222+n*222+12*w,y=372+28*cos(n);
      for(let k=0;k<17;k++){
         let z=r(k+n*41);
         dot(x+(z-.47)*277,y+15*z,27+58*z,4.8+2*z,.09*sin(k),ink,b*.63)
      }
      if(n!==1)pine(x,y,n===0?1.23*b:.72*b,n?.18:-.26,19*n+5);
    }
    let segments=[];
    function serpent(u){
      let z=head-span*u,rho=322+84*sin(1.79*z+roll*2+alpha*.16)+24*sin(z*4+t*.87)-139*sm((u-.61)/.39);
      const y=sin(z)*rho*.87+65*sin(z*2+roll)-33+pitch*24;
      return [cos(z)*rho-.07*y,y]
    }
    c.save();c.translate(0,21);c.scale(.925,.911);
    let e=sm((g-.014)/.67);
    if(e>.001){
    for(let i=0;i<=189;i++){
      let u=i/189,[x,y]=serpent(u*e),[X,Y]=serpent(u*e+.001),z=hypot(X-x,Y-y)||1,h=(46+10*sin(u*19+r(32)*2.1+t))*(1-u*.58)*sm((1-u)/.22)*th*min(1,g*3);
      
      segments.push({x,y,nx:(Y-y)/z,ny:(x-X)/z,h})
    }
    for(let k=188;k>=0;k-=2){
      let m=segments[k],{x,y,nx,ny,h}=m,w=h*(1.45+.93*r(k+77));
      pt(x-nx*h*.45,y-ny*h*.45);
      Q(x-nx*w,y-ny*w,x-nx*w-ny*h*.96,y-ny*w+nx*h*.96);
      L(x-nx*h*.53+ny*h*.42,y-ny*h*.53-nx*h*.42);fill(k%8?ink:rouge,a)
    }
    for(let k=189;k>=1;k--){
      const s0=segments[k],s1=segments[k-1],{x,y,nx,ny,h}=s0;
      const X=x-nx*h,Y=y-ny*h,H=s1.h;
      pt(X,Y);L(s1.x-s1.nx*H,s1.y-s1.ny*H);L(s1.x+s1.nx*H,s1.y+s1.ny*H);L(x+nx*h,y+ny*h);
      c.closePath();fill(ink,a);stroke(ink,3,a);
      if(k%2===1){pt(x-nx*h*.58,y-ny*h*.58);Q(x-ny*h*.71,y+nx*h*.71,x+nx*h*.71,y+ny*h*.71);stroke(k%4===1?gilt:light,1.86,a*.88)}
    }
    for(let k=0;k<8;k++){
      for(let i=0;i<190;i++){
       let {x,y,nx,ny,h}=segments[i],r=k<4?.71+k*.095:-.66-(k-4)*.165,v=h*r+(k===7?10*sin(i*.21+t*2.5):0);
       if(i)L(x+nx*v,y+ny*v);else pt(x+nx*v,y+ny*v)
      }stroke([light,rouge,light,ink,gilt,ink,rouge,ink][k],[2.3,2,2.1,2.4,3,2.1,2.3,1.6][k],a*.9)
    }
    const {x,y,nx,ny}=segments[0];c.save();c.translate(x,y);c.rotate(atan2(-nx,ny));let z=sm(g/.39)*(.72+.345*d)*min(1,(550-max(abs(x),abs(y)))/225);c.scale(z,z);
    for(let k=0;k<23;k++){
      let X=-113-139*r(k+73),Y=195*r(k+361)-123+17*sin(t*2.2+k);
      pt(16,-36+k*2);B(-50,-63+4*k,-56,Y+83*sin(t*2+k),X,Y);B(-85,Y+96*sin(t*2+k+.27),-66,38,28,26);
      fill(k%4?ink:rouge);stroke(k%2?gilt:ink,1.63,.8)
    }
    for(let q of [-1,1]){
      c.save();c.translate(q*16,q*10);
      pt(25,-36);Q(-25,-96,-104,-106);L(-158,-149);L(-110,-128);L(-89,-121);L(-98,-157);L(-63,-114);Q(-10,-107,38,-44);fill(gilt);stroke(ink,3);c.restore()
    }
    pt(-56,-14);Q(-32,-80,36,-39);L(68,-20);Q(115,-10,105,-41);Q(142,-11,111,12);L(82,15);Q(46,5,13,31);L(89,42);L(112,29);Q(74,94,-20,42);Q(-55,28,-56,-14);fill(ink);stroke(gilt,3.3);
    pt(8,-26);Q(43,-2,67,-18);Q(54,8,18,-9);fill(light);
    dot(39,-13,8,7,0,rouge);dot(41,-14,3,2,0,light);
    for(let i=0;i<6;i++){let x=52+i*9;pt(x,9);L(x+6,10);L(x-2,i===5?33:20);fill(light);stroke(ink,1.2)}
    for(let i=0;i<5;i++){
      pt(97,1);B(199,63+21*sin(t+i),80,177,-19,99+21*i);
      B(-64,60,-115,141+56*cos(2*t+i),-175,110+26*sin(3*t+i));stroke(i%2?rouge:ink,i%2?3.1:2.4)
    }c.restore()
    }
    c.restore();
    for(let i=0;i<51;i++){
     let h=fr(t*.16+r(i)),x=(.5-r(481+i))*794+h*51+23*sin(3*t+i),y=411-h*822;
     dot(x,y,4+6*r(i+7),2+3*r(i+23),-1.03+.86*sin(i+2*t),i%3?rouge:gilt,b*sin(h*PI))
    }
   }

 c.restore()
 }
})();


// A little sea sealed inside glass. The shell, reef, arcades and the currents have
// separate depths. Their shared perspective changes with the player's hand.
const eco3=(()=>{
 const {PI,sin,cos,abs,max,min,floor,atan2,hypot,sqrt,pow,exp}=Math,T=PI*2;
 const {rand,mix,ease,clamp}=Measures;
 const fract=x=>x-floor(x),pale='#ebffff',aqua='#60f9e2',blue='#69bbff',lilac='#a68eff',gold='#ffe0a2',rose='#ff8dc3',carmine='#eb4857',peach='#ffae74',onyx='#05142c';
 return function(c,E,base){
   const {t,g,seed,dominant:D,turn,pitch,notes,flow,pace,help,undo,force,night,challenge,ritual,trace}=E;
   base(1);
   if(g<=.00001)return;
   const H=n=>rand(seed,n+7263),signature=i=>trace[i%12],B=(x,w=.21)=>ease((g-x)/w);
   const wet=B(0,.55),sky=B(.08,.65),age=B(.02,.93);
   const chop=t*(.67+pace*.32+.29*flow),swing=t*(.76+.35*flow),fast=1+.16*force;
   const theta=turn*.88+sin(t*.14)*.2-.31,phi=clamp(pitch*.61,-.71,.71)+.047*sin(.48*t);
   const cy=cos(theta),sy=sin(theta),cp=cos(phi),sp=sin(phi);
   const coral=[rose,gold,aqua,lilac][D],core=['#05596c','#094a70','#0a2a61','#351853'][D];
   const local=[peach,gold,blue,rose][D],near=wet*(.37+.63*g);
   const X=sy*58,Y=-sp*71;
   function V(x,y,z){let u=x*cy+z*sy,w=z*cy-x*sy,v=y*cp-w*sp;w=w*cp+y*sp;let r=1190/(1190-w);return [u*r,v*r,w,r]}
   const P=(x,y,z)=>[x+sy*z*.36,y-sp*z*.58];
   const F=(col,a)=>{if(a<.005)return;c.fillStyle=col;c.globalAlpha=clamp(a);c.fill()};
   const S=(col,w,a)=>{if(a<.005||w<.08)return;c.strokeStyle=col;c.lineWidth=w;c.globalAlpha=clamp(a);c.stroke()};
   const dot=(x,y,b,col,a)=>{if(a<.006||b<.1)return;c.beginPath();c.arc(x,y,b,0,T);F(col,a)};
   function ellipse(x,y,u,v,ang,col,a){if(u<.1||v<.1||a<.005)return;c.beginPath();c.ellipse(x,y,u,v,ang,0,T);F(col,a)}
   function line(points){c.beginPath();let a=points[0];c.moveTo(a[0],a[1]);for(let j=1;j<points.length;j++)c.lineTo(points[j][0],points[j][1])}
   function curve(fn,n=34,l=0,r=1,append=false){
     if(!append)c.beginPath();
     for(let k=0;k<=n;k++){const [x,y]=fn(mix(l,r,k/n));if(k||append)c.lineTo(x,y);else c.moveTo(x,y)}
   }
   function band(fn,n=36){curve(q=>fn(q,-1),n);curve(q=>fn(q,1),n,1,0,true);c.closePath()}
   function glow(x,y,b,col,a){
     if(a<.01||b<.7)return;
     let l=c.createRadialGradient(x,y,0,x,y,b);
     l.addColorStop(0,col);l.addColorStop(.25,col+'93');l.addColorStop(.67,col+'1f');l.addColorStop(1,col+'00');
     c.globalAlpha=clamp(a);c.fillStyle=l;c.fillRect(x-b,y-b,b*2,b*2)
   }
   function grad(x,y,u,v,stops){let a=c.createLinearGradient(x,y,u,v);for(let [b,k] of stops)a.addColorStop(b,k);return a}
   function glint(x,y,b,col,a){
     if(a<.014)return;glow(x,y,b*1.4,col,a*.68);
     line([[x-b,y],[x+b,y]]);S(pale,1.7,a*.74);line([[x,y-b*1.43],[x,y+b*1.43]]);S(col,2.1,a);
     dot(x,y,b*.204,pale,a)
   }
   function fry(x,y,size,ang,i,col,a,large=0){
     if(size<.65||a<.03)return;
     const w=sin(5*chop+i);
     c.save();c.translate(x,y);c.rotate(ang);c.scale(size*.055,size*.055);
     line([[-5,0],[-17,-5*w-2],[-15,0],[-17,5*w+2]]);F(col,a*.76);
     c.beginPath();c.moveTo(-9,0);c.quadraticCurveTo(0,-8,10,0);c.quadraticCurveTo(1,7,-9,0);F(col,a);
     if(large){
       line([[-6,0],[-8,-7],[2,-3]]);F(col,a*.7);line([[-1,0],[-8,6*w],[1,2]]);F(gold,.66*a);
       dot(6,-.6,1.37,onyx,a);dot(6.3,-1,.48,pale,a);
       for(let j=0;j<3;j++){c.beginPath();c.moveTo(-3+j*2.7,-3.2);c.quadraticCurveTo(-5+j*2.7,0,-3+j*2.7,3.3);S(pale,1,.69*a)}
     }c.restore()
   }
   function fishRing(front){
     const total=floor(37+54*flow+54*ritual[2]);
     for(let i=0;i<total;i++){
       const alpha=B(.08+.78*H(122+i),.138),pack=i%4,size=9+H(i+77)**2*24;
       if(alpha<.01)continue;
       const h=H(410+i)-.5,r=354+35*cos(swing*.51+pack)+65*H(i+87);
       const fn=u=>{
        const a=pack*1.57+H(i+17)*.76-swing*(.32+.13*pace)+.044*sin(t*2+i)+u;
        let y=sin(a)*(.43+.22*H(pack))*r+h*48,off=sin(a*2+.7*chop)*32+cos(chop*2+i)*9;
        return V(cos(a)*r,y+off,sin(a)*r*.73)
       };
       let [x,y,z,l]=fn(0),[u,v]=fn(-.024);
       if((z>=0)!==front||abs(x)>530||abs(y)>528)continue;
       const a=alpha*(front?.77:.4)*ease((533-abs(x))*.015);
       fry(x,y,size*l,atan2(v-y,u-x),i,i%8?i%3?aqua:pale:local,a,i%7===0)
     }
   }
   function shafts(){
     c.save();c.globalCompositeOperation='screen';c.lineCap='round';
     const hue=D===3?rose:D===1?'#affee0':aqua;
     glow(X-118,-257,208,hue,wet*(.30+.084*force));glow(X+81,-192,227,blue,.2*wet);
     for(let i=0;i<26;i++){
       let start=H(i+313)*586-280+X*.67+21*sin(swing*.54+i),w=2+H(i+201)**2*24;
       let spread=129*H(i+37)+149*cy;
       const x=start-spread-26*sin(chop*.34+i*1.3);
       let g0=grad(start,-332,x,219,[[0,pale],[.5,hue+'91'],[1,hue+'00']]);
       line([[start,-363],[start+w,-363],[x+1.99*w,246],[x,246]]);F(g0,wet*(.04+.139*H(i+411)*(.42+.58*sin(swing*1.8+i)**2)))
     }c.restore()
   }
   function kelp(front){
    const N=23;
    for(let i=0;i<N;i++){
      const ang=T*i/N-.33;
      let [x,y,z,u]=V(224*cos(ang),237,184*sin(ang)),a=B(.10+.64*H(940+i),.24);
      if((z>-12)!==front||a<.01)continue;
      let len=(35+H(411+i)*158)*a,run=H(i*2)*T,w=4+H(i+4)*7;
      const f=(q,sg)=>[x+u*q*(23*sin(6*q+run-.85*chop)+6*cos(11*q-chop)+47*flow*sin(chop*.51))+sg*w*(1-q**5)*(.87+.39*sin(run+12*q+chop)),y+122-q*(len+98)];
      band(f,17);F(i%2?'#14ad98':'#158fa5',a*(front?.83:.43));
      curve(v=>f(v,1),20);S(aqua,1.58,a*.69);
      if(i%3===0)for(let k=2;k<8;k++){let [a0,b0]=f(k/9,-1);dot(a0,b0,2.2,pale,a*.69)}
    }
   }
   function reef(){
     const N=13;
     let roots=[];
     for(let i=0;i<N;i++){let a=i*T/N;let [x,y,z,m]=V(168*cos(a),224+H(43+i)*28,145*sin(a));roots.push({x,y,z,m,i})}
     roots.sort((a,b)=>a.z-b.z);
     for(let root of roots){
       const {x,y,z,m,i}=root,seed0=i*420,stage=B(i===2?.02:.008+.41*H(60+i),.53);
       if(stage<.01)continue;
       const pal=[carmine,'#f26847','#f05b80','#ed294e',peach,'#f29961'];
       const col=pal[i%6],light=i%3?peach:'#ffeeb8';
       const height=(31+65*signature(i)+19*challenge)*(i===2?1.5:1.05);
       const length=height*(.13+.77*stage+.21*B(.62,.37))*m*(z<0?1.26:.97),tip=5+(i%3===0&&notes>.43?1:0);
       const a=stage*(.72+.25*z/220);
       glow(x,y-length*1.55,length*2.15,col,a*.57);
       function branch(x,y,rot,L,depth,index){
         let f=H(seed0+index+17),d=L*min(.21,.072+.019*depth),sw=rot+.123*sin(.71*chop+f*4+depth*.8)*(1+.24*force);
         let x2=x+L*sin(sw),y2=y-L*cos(sw),cx=x+L*(.49*sin(sw)+.21*(f-.5)),cy=y-.47*L*cos(sw);
         c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(cx,cy,x2,y2);
         S(depth>3?col:light,d,a);S(depth>3?light:pale,d*.41,a*.75);
         if(depth<2){
           dot(x2,y2,1.2+2.6*f,light,.82*a);
           if(f>.775)glow(x2,y2,9.7,rose,.71*a);
           return
         }
         const cL=L*(.57+.19*f),dA=.19+.39*f;
         branch(x2,y2,sw+dA,cL,depth-1,index*2+1);
         branch(x2,y2,sw-dA-.12,L*(.64+.11*H(index)),depth-1,index*2+2)
       }
       branch(x,y,-.0011*x+.28*sin(i),length,tip,1);branch(x,y+32,.31+.21*sin(i),length*.56,4,41)
     }
     // Mature sea fans develop a crown of luminous radial polyps.
     for(let i=0;i<16;i++){
       const k=B(.37+.45*H(i+511),.18);if(k<.02)continue;
       let [x,y,z,w]=V(185*cos(i*2.41),168+H(i*14)*72,147*sin(i*2.41));
       const l=(17+22*H(i+32))*w*k;
       glow(x,y,l*1.8,rose,k*.65);
       for(let j=0;j<15;j++){
          let a=T*j/15+.21*sin(chop*.86+i+j*.42),t1=x+cos(a)*l,t2=y+sin(a)*l;
          c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+cos(a+.63)*l*.58,y+sin(a+.53)*l*.46,t1,t2);S(j%3?rose:carmine,2.41,k*.91);
          dot(t1,t2,1.39+H(i*62+j),j%3?gold:pale,k*.72)
       }
       dot(x,y,l*.17,peach,k)
     }
     // Narrow, striped pennantfish stand out against the red gorgonians.
     for(let j=0;j<13;j++){
       const a=j*.84+.22*chop,[x,y,z,l]=V(202*cos(a),-149+H(98+j)*241+23*cos(t*.7+j),167*sin(a));
       const scale=B(.27+.47*H(100+j),.22);
       fry(x,y,(j%3===1?81:37)*l*scale,(z>0?PI:0)+.26*cos(chop*2+j),j,j%3===1?gold:'#ffe071',scale*.99,1)
     }
   }

   function city(){
     const bed=V(0,183,0),height=1+.24*challenge;
     glow(bed[0],bed[1]-2,221,aqua,.57*wet);
     // Aqueduct wraps right around the chamber. Its arches are projected,
     // so the foreground and background drift past one another during a spin.
     const arcade=(front)=>{
       for(let i=0;i<22;i++){
          const a=i*T/22,l=B(.027+H(490+i)*.46,.33);
          if(l<.025)continue;
          const f=(u,y)=>V(239*cos(a+u*T/22),y,239*sin(a+u*T/22));
          const [x,y,z,L]=f(.5,122);
          if((z>0)!==front)continue;
          const y0=250-l*(129+11*sin(a*3)),o=l*(front?.94:.69);
          const passage=q=>f(.5-.408*cos(PI*q),y0+42-28*sin(PI*q));
          line([f(0,268),f(0,y0),f(1,y0),f(1,268),f(.908,268)]);
          curve(passage,12,1,0,true);let pt=f(.092,268);c.lineTo(pt[0],pt[1]);c.closePath();
          F(grad(x,y-66,x,y+124,[[0,'#35989c'],[.48,'#113c5b'],[1,onyx]]),o);
          S(aqua,2.3,o*.66);
          line([f(0,y0+7),f(1,y0+7)]);S(gold,3.7,o*.77);
          const [a0,b0]=f(.5,y0+28);
          c.beginPath();c.moveTo(a0,b0);c.lineTo(a0,b0+59);S(aqua,2,o*.67);
          dot(a0,b0+59*fract(chop*.56+i*.3),2.9,gold,o)
       }
     };
     arcade(false);
     let towers=[];
     for(let i=0;i<20;i++){
       const a=i*2.4,r=i?79+H(380+i)*151:0,[x,y,z,m]=V(r*cos(a),142+rand(seed,i)*54,r*sin(a));
       towers.push({x,y,z,m,i})
     }
     towers.sort((a,b)=>a.z-b.z);
     for(let {x,y,z,m,i} of towers){
        const central=!i,L=B(central?.018:.04+.57*H(106+i),central?.88:.35);
        if(L<.04)continue;
        let tower=(central?310:57+182*signature(i))*L*height*m;
        const a=L*min(1,.91+z*.001),w=(central?49:14+23*H(16+i))*m*(.47+.53*L),N=central?8:5;
        const tilt=-sy*.10+.07*(x/290);
        c.save();c.translate(x,y);c.transform(1,0,tilt,1,0,0);
        // Fluted towers and flared, hanging glass minarets.
        c.beginPath();c.rect(-w,-tower,2*w,tower+52);
        F(grad(-w,0,w,0,[[0,'#16475a'],[.18,'#28657a'],[.52,'#0a324e'],[.82,'#041c3c'],[1,'#288f95']]),a);
        c.beginPath();c.rect(-w,-tower,2*w,tower+52);S(aqua,1.68,.6*a);
        for(let k=0;k<=N;k++){
           let q=(k/N)*PI-PI/2,xx=w*sin(q);
           line([[xx,-tower],[xx,tower*.11]]);S(k%2?gold:blue,k%2?1.71:1.12,a*.47);
           let f=fract(k*.37+t*(.22+.12*notes));dot(xx,-tower*(1-f),1.77,gold,a);
           if(k===N)continue;
           const xx0=w*sin(q+PI/N*.44),steps=central?11:6;
           for(let j=0;j<steps;j++){
             const light=H(179+j*92+k*18+i*777),a0=.47+.47*sin(.83*t-1.76*j+i*.3)*cos(k*.77+t*.58);
             if(light>.74+notes*.16)continue;
             let yy=-tower*(.92-j/(steps+1)),hh=min(9,tower/steps*.59);
             line([[xx0,yy],[xx0,yy+hh]]);S(light>.43?gold:pale,central?4:2.6,a*(.43+.57*a0));
             if(light<.093)glow(xx0,yy,11,gold,.51*a)
           }
        }
        for(let k=0;k<3;k++){
           let width=w*(k===1?1.23:1.09),yy=-tower+(k===2?.38*tower:k*8);
           ellipse(0,yy,width,width*.151,0,onyx,a);
           c.beginPath();c.ellipse(0,yy,width,width*.151,0,0,T);S(k===1?gold:aqua,1.9,a)
        }
        const roof=(u,side)=>[side*w*(1-.43*u)*cos(u*PI*.5),-tower-w*(.6*u+.84*u**3)];
        band(roof,17);F(grad(-w,0,w,0,[[0,'#0c5870'],[.46,'#95d1bf'],[.86,'#09527a'],[1,onyx]]),a);S(gold,2.1,a);
        for(let k=1;k<6;k++){
           const f=u=>roof(u,cos(k*PI/6));curve(f,9);S(gold,1.56,.7*a)
        }
        let y0=-tower-w*1.36;
        line([[0,y0],[0,y0-w*.74]]);S(gold,2.1,a);
        const b=central?23:9+8*H(612+i);
        glint(0,y0-w*.74,b,gold,a*(.69+.27*cos(chop*2+i)));
        if(central){glow(0,y0-23,98,gold,a*.65);ellipse(0,y0-23,14,15,0,gold,a*.63)}
        c.restore()
     }
     arcade(true)
   }

   function cetacean(x,y,k,a,alpha,h){
      if(alpha<.01)return;
      const time=chop*1.34+h,tail=sin(time+.27),fluke=cos(time),phase=cos(time+.62);
      c.save();c.translate(x,y);c.rotate(a);c.scale(k,k);
      const profile=u=>{const b=1-u,v=clamp((u-.63)*3.71);return [240-476*u,-157*u*u*u*tail+35*sin(PI*u)-25+37*u*phase,91*(sin(pow(u,.66)*PI)**.66)*b**.6+8*ease(v)]};
      const surface=(u,e)=>{
          const [X,Y,R]=profile(u);return [X,Y+R*e*(e>0?1.12:.83)]
      };
      const [X,Y]=profile(1);
      glow(-19,18,287,blue,.31*alpha);glow(131,-37,162,aqua,.57*alpha);
      // Humpback flukes roll as the caudal peduncle flexes.
      c.save();c.translate(X+12,Y);c.rotate(atan2(profile(.88)[1]-Y,56));
      for(let d of [-1,1]){
         c.beginPath();c.moveTo(4,-5*d);c.quadraticCurveTo(-6,d*(69+15*fluke),-64,d*(98+16*fluke));c.quadraticCurveTo(-38,52*d,-45,7*d);c.quadraticCurveTo(-21,2*d,0,-3*d);c.closePath();
         F(d>0?'#476bb7':'#237293',alpha);S(aqua,2,alpha*.92);
         for(let i=0;i<7;i++)dot(-21-i*3,d*(13+i*8),1.6,pale,alpha*.88)
      }
      c.restore();
      function fin(far){
        let [u,v]=surface(.309,.24),d=far?-1:1;
        c.save();c.translate(u,v);c.rotate(d*.27*cos(time-.6));
        c.beginPath();c.moveTo(12,-9*d);c.bezierCurveTo(-45,17*d,-74,86*d,-179,d*126);c.quadraticCurveTo(-111,141*d,-59,79*d);c.quadraticCurveTo(-22,45*d,17,15*d);
        F(grad(4,0,-157,128*d,[[0,'#082d67'],[.64,'#228da7'],[1,pale]]),alpha);S(aqua,2,alpha);
        for(let l=0;l<7;l++){c.beginPath();c.moveTo(7-l*3,11*d);c.quadraticCurveTo(-102,102*d,-153,117*d);S(pale,1.3,alpha*.5)}
        for(let i=0;i<24;i++)dot(-7-i*6,(15+4.53*i+9*sin(i*.56))*d,1.8+1.8*H(i),pale,alpha*.79);
        c.restore()
      }
      fin(true);
      const [dx,dy]=surface(.627,-.88);
      c.beginPath();c.moveTo(dx+35,dy+8);c.quadraticCurveTo(dx+11,dy-22,dx-29,dy-29);c.quadraticCurveTo(dx-15,dy-8,dx-32,dy+6);F(blue,.77*alpha);
      band(surface,61);
      F(grad(0,-118,0,85,[[0,'#5285ae'],[.26,'#154967'],[.47,'#17365f'],[.68,'#32839a'],[1,'#b0e3e5']]),alpha);S(aqua,3,alpha*.94);
      c.save();c.clip();
      for(let j=0;j<14;j++){
        curve(u=>surface(u,.14+.86*j/14-.15*sin(13*u)),28,.005,.75);
        S(j%2?pale:'#103561',j%2?2.1:2.8,alpha*.8)
      }
      for(let j=0;j<166;j++){
        const q=H(478+j),b=sin(17*q+time+3*H(918+j))*.27-.43+.19*cos(q*47),w=H(716+j);
        let [x,y]=surface(q,b);dot(x,y,1+3*w*w,w>.8?gold:aqua,alpha*(.59+.26*cos(time+j)));
        if(w>.85)glow(x,y,12,aqua,.62*alpha)
      }
      curve(u=>surface(u,-.06+.14*sin(9*u)),33,0,.27);S(onyx,4.2,alpha);
      c.restore();fin(false);
      let [u,v]=surface(.172,-.093);
      dot(u,v,6.2,onyx,alpha);dot(u+1.8,v-1.1,2.1,pale,alpha);glow(u,v,15,gold,alpha*.53);c.restore()
   }
   const deepBlue='#092149';
   function pod(){
      for(let l=0;l<2;l++){
         const P=t*.4+l*.59;
         const spiral=(q,r=0)=>{
           let a=T*q+P;
           return [X*.5+(257+r)*cos(a),Y*.5+(143+r*.65)*sin(a)+69*cos(a)]
         };
         for(let j=0;j<14;j++){
           curve(q=>spiral(q,j*5+sin(t+q*19+j*.41)*17),78,.23+.39*l,.69+.4*l);
           S(j%3?aqua:pale,j%5?1.57:3.5,age*(.17+.11*sin(9*j+t)))
         }
         for(let j=0;j<61;j++){
           let u=fract(chop*.063+H(660+j)*.66+.5*l),f=H(72+j),r=f*84-30;
           let [x,y]=spiral(u,r),[u1,v1]=spiral(u+.01,r);
           fry(x,y,9+16*H(620+j),atan2(v1-y,u1-x),j,j%3?pale:aqua,B(.1+.61*H(425+j),.26)*.93)
         }
      }
      const up=35*sin(.74*chop),sw=sin(theta+.38*chop),roll=-.38+.13*sw+.12*sp,J=B(.04,.76);
      cetacean(69-X,156-26*sw+Y,.39*B(.61,.31),roll+.11,.98*B(.61,.32),1.79);
      cetacean(X*.66-13+17*sw,Y*.81+up-3,(.12+.73*J+.11*B(.68,.28))*(1+.04*cy),roll,J,.92)
   }

   function medusa(x,y,k,i,alpha,hero){
      if(alpha<.02||k<.01)return;
      let pulse=chop*2.04+i*1.56,A=sin(pulse),rot=.24*theta+.22*chop+i*.83,rad=154+21*A,f=A*.34+.69;
      c.save();c.translate(x,y);c.rotate(.19*cos(.44*chop+i)+.26*sp);c.scale(k,k);
      const bell=(u,v)=>{
        let b=u*T,m=PI*.5*v,tw=sin(7*(b-rot)+v*8-chop)+.48*cos(15*(b-rot)+chop*1.6),r=rad*sin(m)+tw*7*v**5;
        return [cos(b)*r,-(147-16*A)*cos(m)-(.26+.08*sin(i+t*.8))*sin(b)*r+tw*14*v**6]
      };
      const col=i%2?lilac:rose;
      glow(0,-51,289,col,.62*alpha);
      for(let j=0;j<(hero?38:12);j++){
         const a=j/(hero?38:12),[x,y]=bell(a,1),r=H(4+j),L=131+202*r;
         const thread=v=>[x*(1-v*.46)+v*(32*sin(v*7-chop*1.86+i*.84+a)+25*sin(v*13-chop*2.12+4*a)+12*cos(v*19+j)),y+L*v];
         curve(thread,hero?32:13);S(j%2?rose:aqua,1.95,alpha*(.44+.24*r));
         if(hero){let [a,b]=thread(fract(.21*chop+r));dot(a,b,2.94,pale,alpha);glow(a,b,15,col,.76*alpha)}
      }
      for(let j=0;j<(hero?6:3);j++){
         let len=151+96*H(j+411),ph=j*2.4+rot;
         const ribbon=(v,d)=>[
           45*cos(ph+v*3)+f*(39*sin(6*v-chop)+26*cos(7*v+ph))+d*(1-v*v)*(5+12*sin(v*36+chop*3+ph)),
           len*v-58+26*sin(v*8+ph)+9*cos(v*51+chop+ph)
         ];
         band(ribbon,hero?64:24);F(j%3?aqua:lilac,alpha*.18);S(j%2?pale:rose,1.9,alpha*.68)
      }
      const ends=q=>bell(q,1);
      curve(ends,hero?99:35);S(rose,4.6,.9*alpha);
      curve(q=>bell(.5,q),32);curve(q=>bell(q,1),60,.5,1,true);curve(q=>bell(0,q),32,1,0,true);F(grad(-131,-51,136,29,[[0,lilac],[.31,'#8669cb'],[.7,'#e9a4ce'],[1,aqua]]),.45*alpha);
      for(let j=0;j<(hero?47:15);j++){
        curve(q=>bell(fract(j/(hero?47:15)+.17*rot+q*.013*sin(3*rot+2*q+j*.41)),q),18);
        S(j%3?rose:pale,j%4?1.63:2.74,alpha*.66)
      }
      for(let j=0;j<8;j++){
        let b=j*T/8+rot,s=sin(j+T*rot);
        ellipse(57*cos(b),-73+25*sin(b),21,36+s*4,b*.54,col,alpha*.64);
        c.beginPath();c.ellipse(57*cos(b),-73+25*sin(b),21,36+s*4,b*.54,0,T);S(pale,1.8,alpha*.73)
      }
      for(let j=0;j<8;j++){curve(q=>bell(q,.92+.012*j),hero?94:44,.5,1);S(j%2?aqua:pale,1.9,.68*alpha)}
      for(let j=0;j<(hero?110:17);j++){let [x,y]=bell(H(j+666),.93*H(j*14));dot(x,y,1.2+H(j*8)*1.63,pale,alpha*.9)}
      glint(0,-125,27,pale,alpha*.94);c.restore()
   }
   function choir(){
      for(let i=0;i<7;i++){
        let a=i*T/7+.11*chop;
        let [x,y,z,l]=V(cos(a)*211,91+84*sin(3*a+t*.6),sin(a)*201);
        medusa(x,y-19,l*(.17+.22*H(i)),i,B(.21+.5*H(i),.22)*(.71+z/851),false)
      }
      let q=B(.035,.84);medusa(X*.72+37*cos(.6*chop),-84+Y+34*sin(chop*.86),.16+q*.98,8,q,true);
      for(let i=0;i<5;i++){
         let z=i*T/5+chop*.28;
         let [x,y,l,m]=V(401*cos(z),304*sin(z)-53,203*sin(z));
         if(l>-.1&&abs(x)<493)medusa(x,y,.17*m,4+i,B(.54+.14*H(i),.3)*ease((493-abs(x))/72),false)
      }
   }
   c.save();c.lineJoin='round';c.lineCap='round';
   fishRing(false);
   c.save();c.beginPath();c.arc(0,0,329,0,T);c.clip();
   const interior=grad(0,-317,0,310,[[0,'#7bcbd6'],[.26,core],[.8,onyx],[1,'#153357']]);
   dot(0,0,339,interior,wet*(.47+.24*night+.17*age));
   glow(X*.57,Y*.6-21,308,core,wet*.94);
   shafts();kelp(false);
   if(D===0)reef();
   if(D===1)city();
   if(D===2)pod();
   if(D===3)choir();
   kelp(true);
   // Refractive limb and inner Fresnel sheen, shaded by hour of play.
   let fres=c.createRadialGradient(0,0,262,0,0,331);
   fres.addColorStop(0,onyx+'00');fres.addColorStop(.56,onyx+'51');fres.addColorStop(.91,local+'41');fres.addColorStop(1,aqua+'af');
   dot(0,0,333,fres,wet*.91);
   c.restore();
   for(let j=0;j<4;j++){
     let a=chop*.32+j*T*.25+theta*.42;
     c.beginPath();c.arc(0,0,331+j*2.5,a,a+.87+H(4+j));S(j%2?coral:aqua,1.9,near*.94)
   }
   fishRing(true);
   const last=B(.63,.34);
   if(last>.003){
    // Late life gathers an exterior current which bends around the sphere.
    for(let j=0;j<3;j++){
      const fn=q=>{
         let a=q*T+theta*.17+j*.12;
         let x=(354+27*j+16*sin(t*.68+a*3))*cos(a),y=(304+27*j)*sin(a),tilt=.17*sy+.26*sin(chop*.28+2*j);
         return [x*cos(tilt)-y*sin(tilt),x*sin(tilt)+y*cos(tilt)]
      };
      for(let k=0;k<2;k++){
        let l=j/3+k*.5+t*.052;
        curve(fn,28,l,l+.25);S(k%2?aqua:local,1.34,last*.46);
        const [x,y]=fn(l+.25);glint(x,y,10+14*undo,local,last*.68)
      }
    }
    if(D===3)for(let i=0;i<4;i++){
       const a=T*i/4+.18*swing+theta*.61,[x,y,w]=[385*cos(a),340*sin(a)-37,sin(a*2)];
       medusa(x,y,.154+.053*w,13+i,last*.85,false)
    }
   }
   // Drifters and chains of tiny air pearls, with near and distant speeds.
   for(let i=0;i<144;i++){
      let r=H(612+i),z=H(815+i),a=fract(H(1378+i)+.034*chop*(.65+1.85*r)),x=905*(z-.5)+X*.26+34*sin(a*8+r*15+t*.57),y=488-975*a;
      let o=sin(PI*a)*B(.01+.63*H(571+i),.25)*(.46+.39*cos(i*13+chop*2)**2);
      if(i%10===0){
        let b=4+12*r;dot(x,y,b,'#6bddea',o*.17);c.beginPath();c.arc(x,y,b,0,T);S(aqua,1.65,o*.79);
        dot(x-b*.44,y-b*.42,b*.17,pale,o)
      }else dot(x,y,1.17+2.44*r,i%4?pale:local,o)
   }
   for(let i=0;i<9;i++){
     let a=T*i/9+theta*.64+chop*.24,b=(9+16*H(112+i))*(1+.33*force);
     let z=sin(t*(1.34+help)+i*2.3)**6;
     glint(337*cos(a),337*sin(a),b,aqua,wet*z)
   }
   c.restore()
 }
})();
const Habitat=(()=>{
const {clamp,mix,ease,rand,palettes}=Measures;
const {sin,cos,exp,round,floor,min,max,PI}=Math,TAU=PI*2;
const steps=[0,5,25,55,100],ages=[0,.31,.555,.775,1];

function interp(q,arr){q=clamp(q)*4;let i=min(3,floor(q));return mix(arr[i],arr[i+1],q-i)}
function position(n){let i=0;while(i<3&&n>steps[i+1])i++;return clamp((i+(n-steps[i])/(steps[i+1]-steps[i]))/4)}
const growth=n=>n<5?.31*Math.sqrt(Math.max(0,n/5)):interp(position(n),ages);
const motion=(p,t,turn=.47,pitch=.12,force=.4)=>({...p,t,turn,pitch,force});
const inner=(c,s,E)=>OrbFace(c,s,E.t,E.turn,E.pitch,E.force,E);
function paint(c,s,E,x=540,y=800,w=1080){
 
 // A settled landscape keeps its own seasonal pulse beyond the hundredth solve.
 if(E.count>100){
    const p=E={...E};
    const phase=TAU*((E.count-100)%48)/48;
    p.night=clamp(p.night+.18*sin(phase));p.flow=clamp(p.flow+.09*sin(phase*2));
    p.trace=p.trace.map((v,i)=>clamp(v+.08*(sin(phase+i)-sin(i))))
 }
 const col=palettes[s][0],ky=[752,752,703,773][s],rr=[361,386,327,432][s];
 c.save();c.translate(x,y);c.scale(w/1080,w/1080);if(!E.wide){c.beginPath();c.rect(-540,-540,1080,1080);c.clip()}c.globalAlpha=1;
 const base=(scale=1,dx=0,dy=0)=>{c.save();c.translate(dx,dy);c.scale(339*scale/rr,339*scale/rr);c.translate(-540,-ky);inner(c,s,E,w,ky);c.restore();
 if(s===3){
  c.save();c.translate(dx,dy);c.scale(scale,scale);
  for(const d of [-1,1]){
    let gr=c.createLinearGradient(355*d,0,430*d,0);
    gr.addColorStop(0,col+'00');gr.addColorStop(1,col);
    c.fillStyle=gr;c.globalAlpha=1;c.fillRect(-540,-540,1080,1080)
  }
  c.restore()
 }
 };
 c.save();[eco0,eco1,eco2,eco3][s](c,E,base);c.restore();
 if(E.etch)ReturnFX.inscribe(c,s,E);
 // Dissolve the water, mist and ink into the page.
 if(s!==0&&!E.wide)for(let j=0;j<4;j++){
   let r=j<2?j===0?-1:1:0,d=j<2?0:j===2?-1:1;
   let span=j<2?34:s===3?92:44;
   let gr=c.createLinearGradient((540-span)*r,(540-span)*d,540*r,540*d);
   gr.addColorStop(0,col+'00');gr.addColorStop(1,col);
   c.fillStyle=gr;c.globalAlpha=1;c.fillRect(-540,-540,1080,1080)
 }
 c.restore()
}
return {paint,motion,growth}
})();
// Swiss. Interference fields, warped polar grid, tumbling lithographs and folded tessellations.
const sky0=(()=>{
 const {min,max,abs,sin,cos,sqrt,pow,PI,floor,round,exp,hypot}=Math,T=PI*2;
 const K='#121413',I='#f6f6f1',R='#f34217';
 const sat=v=>min(1,max(0,v)),ease=v=>(v=sat(v),v*v*(3-2*v)),frac=v=>v-floor(v);
 const vec=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
 const xy=(a,l)=>[cos(a)*l,sin(a)*l];
 return function(c,E,W,base){
  const r=i=>Measures.rand(W.seed,i),phi=r(107)*T,sign=r(241)>.5?1:-1;
  const {weather,wind,p,envelope,rare,intensity,compact}=W;
  const {turn,pitch,force,pace,challenge,flow}=E;
  const t=W.t,clock=t*(.85+.27*pace),v=sign*clock+phi+.21*turn;
  const h=rare<0?0:envelope,k=h<.001?0:ease(p/.37)*ease((1-p)/.28),a=intensity*(1-.76*k),active=.77+.18*force+.14*flow;
  const path=(P,closed=false)=>{
    c.beginPath();c.moveTo(P[0][0],P[0][1]);
    for(let j=1;j<P.length;j++)c.lineTo(P[j][0],P[j][1]);
    if(closed)c.closePath()
  };
  const stroke=(ink=K,w=2,q=1)=>{
    c.lineWidth=max(.16,w);c.globalAlpha=sat(q);c.strokeStyle=ink;c.stroke()
  };
  const fill=(ink=K,q=1)=>{
    c.globalAlpha=sat(q);c.fillStyle=ink;c.fill()
  };
  const poly=(P,ink=K,q=1,border,w=2)=>{path(P,true);fill(ink,q);if(border)stroke(border,w,q)};
  const track=(P,ink=K,w=2,q=1)=>{path(P);stroke(ink,w,q)};
  const dot=(x,y,s,ink,q=1)=>{if(s<=0)return;c.beginPath();c.arc(x,y,s,0,T);fill(ink,q)};
  const ring=(x,y,s,ink,w,q=1,start=0,end=T)=>{
   if(s<=0)return;c.beginPath();c.arc(x,y,s,start,end);stroke(ink,w,q)
  };
  function marble(x,y,r,theta,col=K,opacity=1){
   if(r<1)return;
   c.save();c.translate(x,y);c.rotate(theta);
   dot(0,0,r,I,opacity);
   const n=round(min(20,4+r*.34));
   for(let j=0;j<n;j++){
     const u=(j+.5)*PI/n,y=r*cos(u),w=r*sin(u);
     track([[-w,y],[w,y]],col,PI*w/n*(.26+.58*j/n),opacity)
   }
   ring(0,0,r,K,1.8,opacity);c.restore()
  }
  c.save();c.lineCap='butt';c.lineJoin='round';c.globalCompositeOperation='source-over';
  const baseAt=(s=1,dx=0,dy=0,f=0)=>{c.save();c.globalAlpha=1;base(s,dx,dy,f);c.restore()};
  if(a>.003&&weather===0){
   // The superposition of the two line densities makes travelling wavefronts.
   c.save();c.rotate(.30*sin(v*.47)+.38*wind+.14*pitch);
   const n=compact?24:36,N=compact?34:54;
   for(let j=0;j<2;j++){
    let b=2*j-1;
    for(let m=0;m<=n;m++){
     const q=m/n,l=2*q-1,pts=[];
     for(let i=0;i<=N;i++){
       let x=1464*i/N-732,dis=.0062*x+b*1.8+v*.71,mag=138+46*sin(v+.004*x);
       const y=530*l+mag*sin(dis+3.1*q)*(.28+.72*active)+41*cos(2.01*dis+q*6)+b*36*sin(x*.0031-4*q+v);
       pts.push([x,y]);
     }
     let color=(m===7+j*24||m===19*j+3)?R:K;
     track(pts,color,(1.8+2.15*sin(PI*q))*(compact?1.4:1),.64*a*ease(6*q)*ease((1-q)*6));
     if((m+j)%7===2){
       let u=N*frac(clock*.142+m*.114),i=floor(u),pt=vec(pts[i],pts[i+1],u-i);
       dot(...pt,4.9,color,a)
     }
    }
   }
   c.restore()
  }
  if(a>.003&&weather===1){
    const n=compact?17:26,warp=2.09+.38*sin(v)+.3*challenge,phase=v*.28+turn*.32;
    const field=(u,b)=>{
     let rad=28+710*u*u,theta=b+phase+warp*sign*exp(-u*u*1.53);
     const sh=1+.076*sin(3*theta+phase*4+u*3)+.05*sin(theta*2-v*.7+u*5);
     return [cos(theta)*rad*sh+37*sin(phase)*u,sin(theta)*rad*sh*(1.01+.1*pitch)+43*cos(phase*2)*u]
    };
    for(let j=0;j<n;j++){
      const pts=[],theta=T*j/n;
      for(let i=0;i<=27;i++)pts.push(field(i/27,theta));
      track(pts,j===2||j===n-5?R:K,2.25,.53*a);
      let q=1-frac(r(j)*.92+clock*(.071+.073*r(j+100)));
      let x=field(q,theta);
      if(q>.42)dot(...x,(2+8*r(j+7))*ease((1-q)*6),j%7?K:R,a)
    }
    for(let i=0;i<n;i++){
      let x=1-frac(i/n+clock*.044),pts=[];
      for(let j=0;j<=52;j++)pts.push(field(x,T*j/52));
      track(pts,i%10?K:R,1.83,.48*a*ease((1-x)*8))
    }
  }
  let flakes=[];
  if(a>.003&&weather===2){
    for(let i=0;i<(compact?39:73);i++){
      let z=r(i+600),y=frac((.086+.137*z)*clock+r(i+200)),b=sin(y*PI),u=t*(1.7+1.2*z)+r(i+90)*T;
      let f=wind*.65+.32*sin(v*.24),x=1200*(r(i)-.5)+f*(y-.5)*860+61*sin(u*.75+z*3);
      const yy=y*1350-675;
      const mag=hypot(x,yy),ex=(mag<390&&mag>0)?(390-mag)*.8:0;
      let X=x+ex*x/max(1,mag),Y=yy+ex*yy/max(1,mag);
      let q=a*ease(b*3)*(.45+.55*z),w=(11+39*z**3)*(1+.2*E.undo);
      const render=()=>{
        c.save();c.translate(X,Y);c.rotate(u*.78);
        let width=w*(.14+.83*abs(cos(u*.74))),red=i%7===2;
        poly([[-width*.8,w*.4],[width*.7,-w],[width*.6,w*.5]],red?R:K,q);
        poly([[-width*.8,w*.4],[width*.7,-w],[-width,-w*.71]],I,q,K,1.65);
        if(w>29)for(let j=0;j<5;j++){
          const r=.1+j*.17;
          track([vec([-width*.8,w*.4],[-width,-w*.71],r),vec([width*.7,-w],[-width,-w*.71],r)],K,1.5,q)
        }
        c.restore()
      };
      if(z>.54&&hypot(X,Y)>301)flakes.push(render);else render()
    }
  }
  if(a>.003&&weather===3){
   // Shifting vector tiles fold into alternating dark and pale scales.
   const rows=compact?10:14,cols=compact?9:12,s=1350/rows,w=1250/cols;
   const corner=(i,j)=>{
     let x=(i-cols/2)*w+(j%2)*w*.5-23,y=(j-rows/2)*s;
     const m=cos(.006*x+v*1.11)+sin(.007*y-clock*1.37)+.6*cos(.005*x-.004*y+v);
     return [x+39*m+34*wind*sin(.005*y+v),y+39*m+42*sin(.004*x+v)]
   };
   for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      const A=corner(i,j),B=corner(i+1,j),D=corner(i,j+1),C=corner(i+1,j+1);
      let t=(.5+.49*sin(i*.61+j*.83-v*1.13)),q=a*ease((675-abs(A[1]))/193)*.8;
      let u=vec(A,C,.18+.74*t);
      poly([A,B,u],(i*3+j)%19===0?R:K,q*(.09+.64*t*t));
      track([B,C,D,A,B],K,1.3,q*.57);
      for(let l=1;l<=3;l++)track([vec(A,D,l/4),vec(u,D,l/4)],K,1.52,q*.78)
   }
  }
  if(h<=.002){baseAt()}
  else if(rare===0){descent()}
  else{bloom()}
  for(let draw of flakes)draw();
  c.restore();

  function descent(){
    // An orthographic three-axis staircase closes only in projection.
    // The last corner is stitched through the first, masking its impossible return.
    const n=compact?9:11,N=3*n,grow=ease(p/.26),fall=ease((p-.61)/.32);
    const spin=sign*(1.39*(p-.52)+1.55*fall)+.25*sin(turn+phi)+.19*sin(v);
    const angle=spin-PI/2,radius=386+8*force;
    const tip=[0,1,2].map(i=>xy(angle+i*T/3,radius));
    const axes=tip.map((u,j)=>{const w=tip[(j+1)%3],g=1/(sqrt(3)*radius);return [(w[0]-u[0])*g,(w[1]-u[1])*g]});
    const bones=[];
    const s=1-.757*k;
    c.save();c.rotate(spin);
    for(let i=0;i<7;i++){
      const a=i*.19-.5+v*.56,r=416+18*i+17*cos(v+.5*i);
      ring(0,0,r,i===0?R:K,i===0?3:1.58,.35*h,a,a+4.79);
      if(i<4)dot(...xy(a,r),6.1,i===1?R:K,.88*h)
    }
    c.restore();
    baseAt(s,0,0,.34*spin*k);
    const cube=(A,B,C,color,fold,fade)=>{
      const P=[];
      for(let l=0;l<8;l++){
          const x=l&1?1:-1,y=l&2?1:-1,w=l&4?1:-1;
          P.push([x*A[0]+y*B[0]+w*C[0],x*A[1]+y*B[1]+w*C[1]])
      }
      for(let j=0;j<3;j++){
         const f=[[1,3,7,5],[2,6,7,3],[4,5,7,6]][j],points=f.map(i=>P[i]);
         const ink=color? (j===fold?K:R): j===0?K:I;
         poly(points,ink,fade,K,2.65);
         const [a,b,c,d]=points;
         if((j===2||j===1&&color)&&!compact){
           for(let k=1;k<8;k++){
             let u=k/8;
             track([vec(a,b,u),vec(d,c,u)],color?I:K,2.24,fade)
           }
         }else if(j===0){
           track([vec(a,d,.17),vec(b,c,.17)],I,1.79,fade)
         }
      }
    };
    const roll=.46+.33*sin(clock*2.3+.31*turn);
    for(let i=0;i<N;i++){
      const j=floor(i/n),q=(i%n+roll)/n,near=(i+roll)/N;
      const fit=ease((p-.056-.185*near)/.115);
      const leave=ease((p-.611-.16*near)/.185);
      const appears=fit*(1-leave);
      if(appears<.003)continue;
      let origin=vec(tip[j],tip[(j+1)%3],q);
      const A=1-fit,osc=sin(near*T*4+v*1.9),theta=sign*(A*1.95+leave*4.25+.05*osc*challenge);
      const dist=1+.54*A-.91*leave+.035*osc;
      let P=[origin[0]*dist,origin[1]*dist];
      const h=sqrt(3)*radius/n,sz=(42+8*challenge+6*sin(near*T*3-clock*2.35))*(.4+.6*appears);
      const V=axes.map((vec,w)=>{
        const size=w===j?h*.432:sz;
        return [vec[0]*size,vec[1]*size]
      });
      const fn=()=>{
        c.save();c.rotate(theta);c.translate(P[0],P[1]);
        if(A+leave>.02)c.rotate((A-leave)*5*sign);
        let red=(i%n===3+j||i===N-4)&&hypot(...P)>154;
        cube(...V,red,j,min(1,1.49*appears));
        c.restore()
      };
      bones.push(fn);fn()
    }
    if(grow>.99&&fall<.02)for(let i=0;i<5;i++)bones[i]?.();
    // Counterweights run along the three exterior rails at unrelated phases.
    for(let i=0;i<3;i++){
      const a=tip[i],b=tip[(i+1)%3],m=vec(a,b,.5),len=hypot(...m),d=[m[0]/len,m[1]/len];
      let q=.5+.34*sin(v*1.66+2.25*i),pt=vec(a,b,q),size=(27+15*E.trace[i])*k;
      let x=pt[0]+d[0]*124,y=pt[1]+d[1]*124;
      let opacity=ease((p-.24)/.13)*ease((.74-p)/.105);
      track([[a[0]+d[0]*124,a[1]+d[1]*124],[b[0]+d[0]*124,b[1]+d[1]*124]],K,1.53,opacity*.6);
      marble(x,y,size,sign*clock*2+i,i===1?R:K,opacity)
    }
  }

  function bloom(){
    // Curved ribs are written on a rotating petal surface. The changing projection
    // of each rib changes its line weight, including when the blade turns edge-on.
    const count=9+2*floor(r(18)*3),ang=T/count;
    const wheel=sign*(p*4.75+.32*sin(clock*.8)+2.44*ease((p-.64)/.36))+.34*turn+phi;
    const open=ease(p/.36)*ease((1-p)/.29),heart=1-.739*open;
    const shutter=ease(p/.25)*ease((1-p)/.29),phase=clock*1.9+E.force*.72;
    for(let j=0;j<46;j++){
      const q=j/46,theta=q*T+wheel*.41,u=52+184*open;
      const P=xy(theta,231+168*shutter+21*sin(4*theta+v));
      c.beginPath();c.ellipse(...P,u*.548,u*.217,theta+.55+.26*sin(v+q*T),0,T);
      stroke(j%11===3?R:K,1.7,.45*shutter)
    }
    function petal(idx,inner){
      const i=idx%count,j=i/count,thick=E.trace[i%12],phi=j*T;
      const v=inner?-.74:1;
      const alpha=(inner?-wheel*1.11:wheel)+phi;
      const u=ease((p-.086*(1+sin(phi)))/.203)*ease((.97-p-.083*(1+cos(phi)))/.20);
      const nr=compact?13:21,nc=compact?8:13;
      if(u<.001)return;
      let root=inner?101:156,rad=(inner?195:317)+24*sin(t*.82)+28*(thick-.5);
      let ink=inner?I:K,tone=inner?K:I;
      if(i===1||i===5+round(r(33)*2))ink=R;
      const points=Array.from({length:nc+1},()=>[]);
      for(let l=0;l<=nr;l++){
        let q=l/nr,bend=sin(PI*q),bulge=Math.pow(max(0,bend),.68),pulse=sin(1.9*q+phase+phi*3.01);
        let a=alpha+sign*v*(q*(.79+.19*cos(phase+phi*2))+.11*bulge-.13*pulse+.41*(1-u));
        let axis=(root+rad*q+sin(phase*1.08+phi*4.0)*28*bulge)*(.33+.67*u);
        let twist=q*1.93-.8+.68*pulse,ra=ang*(.12+.61*bulge)*(.95+.19*thick)*(inner?.87:1);
        for(let i=0;i<=nc;i++){
          let f=2*i/nc-1,H=f*ra*(.87+.17*cos(twist));
          let b=a+sign*v*H,R=axis*(1+.15*bulge*(sin(twist)*f-.42*f*f));
          let z=sin(q*PI)*(.55+.13*pulse)+.55*f*bulge*cos(twist);
          let sc=1+.12*z+.039*sin(b*2+phase);
          const radius=R*sc;
          if(radius>483)sc*=(483+45*Math.tanh((radius-483)/45))/radius;
          points[i].push([R*sc*cos(b),R*sc*sin(b)*(1+.06*pitch)+z*28])
        }
      }
      const fade=ease(u/.38)*h;
      const outline=points[0].concat(points[nc].slice().reverse());
      poly(outline,ink,fade,K,2.17);
      for(let b=1;b<nc;b++){
        const q=b/nc;
        track(points[b],tone,1.45+3.22*(inner?.82:1)*(1-q*q),fade)
      }
      if(!inner&&i%3===0){
        const pt=points[round(nc/2)][nr];
        dot(...pt,7.65,K,fade);dot(...pt,3.8,I,fade)
      }
    }
    for(let j=0;j<count;j++)petal(j,false);
    for(let j=0;j<count;j++)petal(j,true);
    if(open>.002)dot(0,0,122*open,I,open);
    baseAt(heart,0,0,.44*wheel*open);
    for(let i=0;i<21;i++){
      const phi=T*i/21-wheel*.51;
      const q=ease((p-.23)/.18)*ease((.84-p)/.18),radius=151+15*sin(v*2+phi*5);
      const P=xy(phi,radius);
      dot(...P,(i%3===0?11:5)*q,i%3===0?I:K,q);
      if(i%3===0)ring(...P,11*q,K,1.8,q)
    }
  }
 }
})();



// Archive. A latitude of its own, brass orbits and a model of a lensed accretion disc.
const sky1=(()=>{
 const {cos,sin,PI,sqrt,max,min,floor,atan2,abs,exp,pow}=Math,{clamp,rand,mix,ease}=Measures;
 const U=PI*2,sm=(a,b,x)=>ease((x-a)/(b-a)),wrap=x=>x-floor(x),q=x=>x*x;
 const white='#fffbd7',light='#ffd891',gold='#ffad40',fire='#fa5017',ruby='#e72111',night='#110d0b',shadow='#060509',cool='#9f93ff',peach='#fd9469';
 let field;
 // Build a Keplerian flow map only for the rare collapse. Rays sample the approaching
 // disc, the lensed far face and the small counter-image below the shadow.
 function accretion(c,t,radius,phase,alpha,compact){
   if(radius<6||alpha<.01)return;
   const n=compact?224:c.orbPixels?438:348;
   if(!field||field.n!==n){
     const data=new Uint8ClampedArray(n*n*4),tex=new Float32Array(65536);
     const noise=new Float32Array(65536);for(let i=0;i<65536;i++)noise[i]=rand(i,774);
     function octave(u,v,j){
       u*=j;v*=j;const x=floor(u),y=floor(v),f=ease(u-x),g=ease(v-y);
       const a=y%j*256,b=(y+1)%j*256,k=x%j,m=(x+1)%j;
       return mix(mix(noise[a+k],noise[a+m],f),mix(noise[b+k],noise[b+m],f),g)
     }
     for(let y=0,m=0;y<256;y++)for(let x=0;x<256;x++,m++){
       let a=x/256,b=y/256;
       tex[m]=.2+.76*octave(a,b,6)+.64*octave(a,b,16)+.54*octave(a,b,32)+.49*octave(a,b,64)+.34*octave(a,b,128)
     }
     const map=new Float32Array(n*n*10);
     for(let y=0,i=0;y<n;y++)for(let x=0;x<n;x++,i+=10){
       const X=(x+.5-.5*n)*5.96/n,Y=(y+.5-.5*n)*5.96/n,s=sqrt(q(X)+q(Y)),d=s-1,ct=X/(s+.00001),st=abs(Y)/(s+.00001),mu=1-.52*ct;
       const back=Y<0,stretched=d*(1+.57*ct*ct+1.12*q(ct*ct)),a=atan2(Y,X);
       const dy=Y-.022+.016*cos(X*3),v=dy/.198,u=sqrt(X*X+v*v),th=atan2(v,X);
       // The remote, strongly bent limb. Counter-images have a narrower apparent width.
       const far=stretched*(back?1:3.9);
       const glow=d<0?0:sm(0,.083,far)*exp(-far*2.9)*(back?.86:.57);
       const natural=sm(-.025,.17,dy)*sm(.96,1.26,u)*sm(2.86,1.7,u)*mu*1.73;
       const rim=exp(-abs(d)*34)*2+exp(-abs(d)*4.35)*.44;
       map[i]=glow*mu;map[i+1]=a*40.743665;map[i+2]=far*190+27*sin(4*a+9*far)+5*cos(a*11);
       map[i+3]=.6+1.42/(1+max(0,far)*2.7);
       map[i+4]=natural;map[i+5]=th*40.743665;map[i+6]=u*151+sin(4*th+u*3)*8;
       map[i+7]=pow(max(.94,u),-1.5);map[i+8]=rim*mu+sm(1,1.14,s)*(.23*exp(-4*q(Y))+.083)*sm(2.98,1,s);
       map[i+9]=clamp(sm(2.62,1.04,s)+sm(.92,.19,abs(Y))*sm(2.93,2.36,abs(X)))
     }
     let cv,pen,im;
     if(!c.orbPixels&&typeof document!=='undefined'){
      cv=document.createElement('canvas');cv.width=cv.height=n;pen=cv.getContext('2d');
      if(pen&&typeof ImageData==='function')im=new ImageData(data,n,n)
     }
     field={n,map,data,tex,cv,pen,im}
   }
   const {data,map,tex,cv,pen,im}=field;
   const time=phase*37+t*46;
   function sample(u,v){
     const i=floor(u),j=floor(v),f=u-i,g=v-j,x=i&255,X=i+1&255,y=(j&255)<<8,Y=(j+1&255)<<8;
     return (tex[y+x]*(1-f)+tex[y+X]*f)*(1-g)+(tex[Y+x]*(1-f)+tex[Y+X]*f)*g
   }
   for(let i=0,k=0;i<map.length;i+=10,k+=4){
     let a=map[i+9];if(a<.001)continue;
     let L=map[i+8],burn=0;
     if(map[i]>.001){
       const u=map[i+1]+time*map[i+3]*.44,v=map[i+2]+u*.045;
       const m=sample(u,v)-.698;
       L+=map[i]*m*m*1.91
     }
     if(map[i+4]>.001){
       const u=map[i+5]+time*map[i+7],v=map[i+6]+u*.1;
       let m=sample(u,v)-.646;
       burn=map[i+4]*m*m;
       L+=(burn*.79)
     }
     data[k]=4+L*327;data[k+1]=3+L*139+burn*19;data[k+2]=7+L*42+max(0,L-1)*66;data[k+3]=255*a
   }
   const s=radius*2.98;c.save();c.globalAlpha=alpha;
   if(c.orbPixels)c.orbPixels(data,n,-s,-s,2*s,2*s);
   else if(im){pen.putImageData(im,0,0);c.drawImage(cv,-s,-s,s*2,s*2)}
   c.restore()
 }
 return function(c,E,W,base){
   let {t,seed,weather,intensity,wind,rare,p,envelope,compact}=W;
   const {force,turn,pitch,pace,night:nite,trace,dominant,g}=E;
   const noise=i=>rand(seed,i),phi=U*noise(444),angle=turn*.25+phi;
   const event=rare>=0?envelope:0,M=rare===0?sm(.09,.425,p)*sm(.958,.664,p):0,N=rare===1?sm(.04,.48,p)*sm(.996,.685,p):0;
   const f=clamp(intensity)*(.91+.09*force)*(1-.83*event);
   const sc=1-.78*M-.58*N+.066*(sm(.02,.109,p)*sm(.21,.109,p))*event;
   const size=(339-sm(.18,.84,g)*[108,139,182,121][dominant]-sm(0,.58,g)*(13+16*E.ritual[1]))*sc;
   const count=(k)=>floor(compact?k*.6:k);
   function fill(col,a){c.fillStyle=col;c.globalAlpha=clamp(a);c.fill()}
   function pen(col,w,a){if(a<.005)return;c.lineWidth=w;c.strokeStyle=col;c.globalAlpha=clamp(a);c.stroke()}
   function dot(x,y,r,col,a=1){if(r<.02||a<.003)return;c.beginPath();c.arc(x,y,r,0,U);fill(col,a)}
   function arc(x,y,r,col,w,a,lo=0,hi=U){if(r<.1||a<.003)return;c.beginPath();c.arc(x,y,r,lo,hi);pen(col,w,a)}
   function line(x,y,h,k,col,w,a){c.beginPath();c.moveTo(x,y);c.lineTo(h,k);pen(col,w,a)}
   function path(n,at,closed=false){c.beginPath();for(let j=0;j<=n;j++){const [x,y]=at(j/n,j);if(j)c.lineTo(x,y);else c.moveTo(x,y)}if(closed)c.closePath()}
   function haze(x,y,r,color,alpha,v=1,angle=0){
     if(alpha<.01||r<1)return;
     c.save();c.translate(x,y);if(angle)c.rotate(angle);if(v!==1)c.scale(1,v);
     let a=c.createRadialGradient(0,0,0,0,0,r);
     a.addColorStop(0,color);a.addColorStop(.21,color+'8b');a.addColorStop(.55,color+'22');a.addColorStop(1,color+'00');
     c.fillStyle=a;c.globalAlpha=clamp(alpha);c.fillRect(-r,-r,r*2,r*2);c.restore()
   }
   const polar=(a,r)=>[r*cos(a),r*sin(a)];
   function star(x,y,z,a,th=0,col=gold){
     if(a<.03||z<.5)return;
     haze(x,y,z*1.34,col,a);haze(x,y,z*1.6,white,a,.052,th);haze(x,y,z*.73,col,a,.084,th+PI/2);
     dot(x,y,1+z*.067,white,a)
   }
   function weatherLayer(){
     if(f<.002)return;
     c.save();c.globalCompositeOperation='screen';
     if(weather===0){
       // Arching prominence loops travel along magnetic field lines.
       for(let i=0;i<6;i++){
         let h=wrap(noise(i+82)+t*(.102+.07*noise(i+84))),a=angle+i*U/6+noise(i+40)*.33+t*.17;
         let w=sin(PI*h),len=clamp((492-size)/248)*(.78+.22*E.flow)*(204+116*noise(i+77));
         let bright=f*clamp(w*2),arm=.34+.52*noise(i+824);
         haze(...polar(a,size),215,fire,bright*.93);haze(...polar(a+arm*.53,size+len*w*.6),126,ruby,bright*.63,.54,a+PI/2);star(...polar(a,size),52,w*bright,a+PI*.5);
         for(let j=0;j<count(11);j++){
           let s=j/count(11),L=len*(.21+.78*s)*w;
           path(39,u=>{
             let b=sin(u*PI),ph=u*9-t*3.9+s*2+i*3.72,angle=a+u*arm+b*(.14*sin(ph)+.032*cos(22*u+3*t+s));
             let r=size*(.93+.045*s)+L*b*(1+.19*cos(ph)+.06*cos(22*u-t*4+s));
             return polar(angle,r)
           });
           pen(j%3?ruby:fire,16,bright*.18);pen(j%4?fire:light,j%3?2.14:2.9,bright*(.94-.32*s));
         }
       }
       for(let i=0;i<count(172);i++){
         const q=wrap(noise(i+215)+t*(.16+.23*noise(376+i))),a=angle+noise(i+8)*U+.4*q*wind;
         let r=size+q*(510-size);line(...polar(a,r),...polar(a+.008*wind,r+3+noise(i)*18),i%4?gold:light,1+noise(i)*2.1,f*sin(PI*q))
       }
     }else if(weather===1){
       for(let i=0;i<count(62);i++){
         let depth=noise(i+73),h=wrap(noise(i+404)+(.24+.51*depth)*t);
         let theta=1.98+wind*.34+noise(i+49)*.21,dx=cos(theta),dy=sin(theta),L=68+202*depth*depth;
         let x=(noise(i+2)-.5)*1327+dx*1560*(h-.49),y=dy*1560*(h-.49);
         let a=sm(600,454,abs(y))*sm(557,413,abs(x))*f;
         if(a<.01)continue;
         const gradient=c.createLinearGradient(x-dx*L,y-dy*L,x,y);
         gradient.addColorStop(0,fire+'00');gradient.addColorStop(.45,fire+'68');gradient.addColorStop(.8,gold);gradient.addColorStop(1,white);
         line(x-dx*L,y-dy*L,x,y,gradient,22*depth,a*.27);
         line(x-dx*L,y-dy*L,x,y,gradient,1.4+3.25*depth,a);
         if(depth>.67)star(x,y,12+14*depth,a,theta);else dot(x,y,2.6*depth,white,a)
       }
     }else if(weather===2){
       const phase=t*.392+phi+turn*.38,theta=wind*.39-.35;
       let r=size*.85,x=cos(phase)*r*1.45,y=r*(.115+.21*sin(.57*phase)+pitch*.15);
       c.rotate(theta);
       haze(0,-size*.79,r,fire,f*.78);haze(x,y,r*1.55,gold,f*.35);
       for(let i=0;i<58;i++){
         let a=i/58*U+t*.034;line(...polar(a,r),...polar(a,1.32*size+41*noise(i+5)),light,1.1,f*.35)
       }
       c.globalCompositeOperation='source-over';
       const v=c.createRadialGradient(x,y,0,x,y,r);
       v.addColorStop(0,'#0b090e');v.addColorStop(.94,'#08050a');v.addColorStop(.995,'#3c1d12');v.addColorStop(1,fire);
       dot(x,y,r,v,min(1,1.45*f));
       arc(x,y,r,light,2.8,f);
       c.globalCompositeOperation='screen';
       let a=atan2(-y,-x);
       arc(x,y,r+1,white,4,f,a-.56,a+.56);star(x+r*cos(a),y+r*sin(a),72,f,a+.5*PI);
     }else{
       c.rotate(-.83+wind*.21+.04*sin(.32*t));
       // Gently folded filaments and blue-hot nurseries.
       function pt(u,v){
         let x=456*(2*u-1),y=110*sin(4*u+t*.33)+v*(108+58*cos(8*u+phi+v))+51*sin(8*u-phi+t*.45+v*.86)+29*sin(19*u+t*.38+v);
         return [x,y]
       }
       for(let j=0;j<count(48);j++){
         let v=2*noise(j+45)-1;
         const [x,y]=pt(.025+.95*noise(j+104),v);
         let col=j%3===0?cool:j%3===1?'#ba4173':peach;
         haze(x,y,106+142*noise(j+844),col,f*.49,.27+.52*noise(j+459),-.21+.7*v);
         path(45,u=>pt(.01+u*(.8+.18*noise(j+47))+.108*noise(373+j),v));
         pen(col,1.7,f*.16);
       }
       for(let i=0;i<count(381);i++){
         let z=noise(i+85),q=wrap(noise(i+28)+(.021+.015*z)*t);
         let [x,y]=pt(q,(noise(i+429)-.5)*3.6);y+=sin(t+i)*15;
         let a=f*(.65+.35*sin(i+2*t))*sm(.0,.18,q)*sm(1,.82,q);
         dot(x,y,.74+z*z*2,white,a);if(i%29===0)star(x,y,15+z*33,a,.83,i%2?cool:peach)
       }
     }
     c.restore()
   }

   function dark(){
     if(M<.001)return;
     const th=-.314-.12*noise(524)+wind*.053+.16*sin(.67*t+phi)+pitch*.128+.08*sin(turn);
     const r=M*(169+19*noise(96)+15*force)*(1+.032*cos(t*2.27));
     const rt=t*(.7+pace*.44)+turn*.52;
     c.save();c.rotate(th);
     c.globalCompositeOperation='screen';
     // Sheared particles cut an inward spiral then escape through twin magnetic jets.
     for(let i=0;i<count(294);i++){
       const z=noise(i),n=i+500;
       let u=wrap(noise(n)+rt*(.26+.12*z)),a=z*U+u*u*2.75;
       const rad=r+11+(1-u)*(540-r),v=M*sm(.05,.45,u)*sm(.998,.8,u);
       if(v<.005)continue;
       line(...polar(a,rad),...polar(a+.078*(.3+.7*u),rad-4-17*noise(1732+i)),i%4?light:cool,.9+1.85*z,v*.72)
     }
     const jet=sm(.22,.4,p)*sm(.859,.695,p);
     c.globalCompositeOperation='source-over';
     accretion(c,rt,r,phi,sm(.09,.44,M),compact);
     c.globalCompositeOperation='screen';
     haze(0,0,512*M,fire,M*.46);
     if(jet>.005)for(let d of [-1,1]){
       const L=min(643-r,404)*jet;
       const col=d>0?'#fcad79':'#9076ff';
       haze(0,d*(r+129),244*jet,col,jet*.57,.29,PI/2);
       haze(0,d*(r+208),251*jet,col,jet*.38,.27,PI/2);
       let beam=c.createLinearGradient(0,d*r,0,d*(r+L));
       beam.addColorStop(0,white+'00');beam.addColorStop(.12,white+'47');beam.addColorStop(.39,col);beam.addColorStop(.83,col+'71');beam.addColorStop(1,col+'00');
       for(let j=0;j<count(27);j++){
         const k=noise(j+43)*2-1,a=k*PI;
         path(33,u=>{
          const z=U*u*2-rt*4.3+a,y=r+L*u;
          const x=(9+45*u)*k+(5+20*u)*sin(z)+17*sin(3.8*u+rt*.63)+u*u*45*sin(.48*rt+4*u);
          return [x,d*y]
         });
         pen(beam,12,jet*.055);pen(beam,1.73+2*(1-abs(k)),jet*(.68-.42*abs(k)))
       }
     }
     if(r>14){
       for(let i=0;i<count(64);i++){
         let u=wrap(noise(762+i)+t*.39),d=i%2?1:-1,a=noise(i+293)*U,b=(u-.16)*102;
         dot(sin(a+u*5)*b,d*(r+29+u*396),.63+noise(i)*1.8,i%3?light:cool,jet*sin(u*PI))
       }
       arc(0,0,r*1.002,white,1.54,M*.99);
       arc(0,0,r*1.015,gold,4.5,M*.32);
       let a=PI+.91*sin(rt*1.56);
       star(...polar(a,r*1.029),41+39*sin(t)*sin(t),M,a-PI/2,light);
       for(let i=0;i<19;i++){
         let x=noise(2+i)*4.57-2.285;
         let alpha=M*(.62+.34*cos(x*4+i+t*.78));
         haze(x*r,(.22+.065*sin(t+x*2))*r,93*noise(i+313)+18,fire,alpha*.52,.42)
       }
       for(let i=0;i<count(116);i++){
         let a=noise(i+43)*U+rt*(.49+noise(456+i)*.3);
         let rad=1.26+noise(i+22)*1.32;
         let x=r*rad*cos(a),y=r*.197*rad*sin(a);
         let v=M*sm(.05,.4,sin(a))*sm(2.55,2.21,rad);
         dot(x,y,.9+1.8*noise(i),light,v);
         if(i%21===0)star(x,y,19+noise(i+61)*21,v,0,peach)
       }
     }
     c.restore()
   }
   function conjunction(){
     // The brass meridians unfold from the equator. Front and back orbital
     // passages are projected separately to preserve the sense of depth.
     if(N<.001){base(sc);return}
     let l=sm(.11,.485,p)*sm(.97,.661,p);
     let phase=t*(.38+.18*E.flow)+turn*.6+phi,axis=.21*sin(phase*.7)+.19*wind+pitch*.19;
     const radius=N*(449+18*noise(475)),R=size;
     function patina(x,y,X,Y,offset=0){
       const g=c.createLinearGradient(x,y,X,Y),copper=['#673719','#ffcd79','#5a2d19','#bc8139','#ffdfa3','#744526','#f8b75a','#603512','#f6cd8b'];
       copper.forEach((v,i)=>g.addColorStop(i/8,copper[(i+offset)%copper.length]));return g
     }
     function globe(x,y,r,z,j,v){
       if(v<.01||r<1)return;
       c.save();c.translate(x,y);
       const a=atan2(-y,-x);
       c.rotate(a);
       haze(r*.71,0,1.36*r,gold,v*.59);
       let tone=c.createRadialGradient(r*.97,0,0,r*.87,0,1.9*r);
       let h=[light,'#ffe6c6','#e6b972','#f4e4c0','#b6d6e7','#ffe0a2'][j%6],b=[fire,'#896d47','#994225','#ac7d3a','#514875','#a65c22'][j%6];
       for(let [f,col] of [[0,white],[.12,h],[.41,b],[.55-.05*z,'#38211a'],[.82,'#100c11'],[1,shadow]])tone.addColorStop(f,col);
       dot(0,0,r,tone,v);
       c.save();c.beginPath();c.arc(0,0,r,0,U);c.clip();
       c.rotate(.34*sin(j*4));
       for(let i=0;i<14;i++){
         const y0=r*(noise(i+52*j)-.5)*1.85;
         path(17,u=>[r*(2*u-1),y0+r*(.21*q(u-.55)+.08*sin(4*u+phase)+.024*sin(16*u+j+phase*1.65))]);
         pen(i%3?night:h,r*(.002+.079*noise(i*j+91)),v*.29)
       }
       c.restore();
       arc(0,0,r,light,1.74,v*.89,-1.54,1.54);arc(0,0,r,'#653e25',1.12,v*.87,1.54,4.74);
       if(j===2||j===0){
         c.save();c.rotate(.64);
         for(let k=0;k<7;k++){
           path(38,u=>[(1.48+.085*k)*r*cos(PI*u),(.29+.024*k)*r*sin(PI*u)]);
           pen(k%2?gold:light,1.9,v*.75)
         }
         c.restore()
       }
       c.restore()
     }
     function band(i,front){
       const spin=axis+[.0,-.85,.82,.38][i]+[.0,.41,-.47,.88][i]*sin(.7*phase+i);
       const rate=[.56,-.45,.67,-.37][i];
       let tilt=[.31,.37,.48,.59][i]+sin(.85*phase+i*.89)*.17;
       const rad=radius*(1-.068*i),br=(i===0?19:i===2?16:11)*N,w=phase*rate+2.11*i;
       c.save();c.rotate(spin);
       const gilt=patina(-rad,-rad*.13,rad,rad*.26,i),b=front?0:PI;
       function pos(v,f=0){
         const q=(rad+f)*sin(v);return [(rad+f)*cos(v),tilt*q,sin(v)]
       }
       for(let [thick,col] of [[br+4,'#100b09'],[br,gilt],[br*.54,'#302016']]){
         path(67,u=>pos(b+u*PI));pen(col,thick,N)
       }
       c.beginPath();
       for(let j=0;j<136;j++){
         const u=j*U/136+w*.25;
         if((sin(u)>0)!==front)continue;
         const [x,y]=pos(u,-br*.36),[X,Y]=pos(u,br*(j%4?.31:.85));
         c.moveTo(x,y);c.lineTo(X,Y)
       }
       pen(light,1.65,.89*N);
       for(let k of [-1,1]){path(51,u=>pos(b+u*PI,k*(br*.53+3)));pen(k===1?light:gold,1.37,.89*N)}
       for(let j=0;j<8;j++){
         let u=w*.25+U*j/8;
         let [x,y,z]=pos(u);
         if((z>0)!==front)continue;
         dot(x,y,7.68*N,gilt,N);
         dot(x,y,3.15*N,shadow,N);
         if(j%4===0)star(x,y,19+7*sin(t+i),N,.7)
       }
       for(let j=0;j<2;j++){
         const a=w+j*PI+.12*sin(t+i),[x,y,z]=pos(a);
         if((z>0)!==front)continue;
         let k=i+j*4,r=[53,48,75,37,33,56,26,42][k]*N*(1+.17*z);
         arc(x,y,r+6*N,gilt,4,N);arc(x,y,r+12*N,light,1.4,N*.79);
         globe(x,y,r,z,k,N)
       }
       c.restore()
     }
     c.save();c.lineCap='butt';c.rotate(axis);
     const gilt=patina(-radius,-radius,radius,radius,3);
     if(radius>7){
       for(let j=0;j<145;j++){
         let a=j*U/145+.12*phase;
         let v=(.48+.5*sin(t*2+j))*N;
         let h=radius*(.12+.85*noise(j+29))*(.92+.21*sin(j+t*1.71));
         line(...polar(a,h*.68),...polar(a,h),j%3?gold:light,1+noise(j*88),v*.75)
       }
       arc(0,0,radius+21*N,gilt,15,N);arc(0,0,radius+21*N,shadow,9,N);
       arc(0,0,radius+34*N,light,1.42,N*.94);
       c.beginPath();for(let k=0;k<180;k++){
         let a=k*U/180-.13*phase;
         c.moveTo(...polar(a,radius+16*N));c.lineTo(...polar(a,radius+N*(k%5?26:39)))
       }
       pen(light,1.8,N);
       for(let i of [-1,1]){
         let y=i*(radius+19*N);
         path(4,(u,k)=>[[0,y+i*109*N],[-23*N,y],[0,y-i*39*N],[23*N,y],[0,y+i*109*N]][k],true);fill(gilt,N);
         dot(0,y,13*N,shadow,N);arc(0,y,13*N,gilt,4,N);dot(0,y,6*N,light,N)
       }
     }
     c.restore();
     for(let i=0;i<4;i++)band(i,false);
     base(sc);
     c.save();c.globalCompositeOperation='screen';
     haze(0,0,386*N,'#ff7615',.68*N);
     arc(0,0,R+2,white,5,.88*N);arc(0,0,R+14,light,2,N);
     for(let i=0;i<10;i++){
       let a=i*U/10+phase;
       star(...polar(a,R),17+49*(.5+.5*sin(t*1.88+i*2.8)),N,a+PI/2)
     }
     c.restore();
     for(let i=3;i>=0;i--)band(i,true);
     // The remaining fragments lift away from the pole.
     if(l<.999){
       c.save();c.globalCompositeOperation='screen';
       for(let i=0;i<count(149);i++){
        let phase=angle+t*.21+noise(90+i)*U,R=42+207*noise(i)+311*(1-l);
        let [x,y]=polar(phase,R);
        line(x,y,...polar(phase+.04,R+14*noise(i+55)),light,2.6,sm(550,450,R)*N*(1-l));
       }
       c.restore()
     }
   }
   c.save();c.lineCap='round';c.lineJoin='round';
   if(rare===1)conjunction();else base(sc);
   weatherLayer();if(rare===0)dark();
   c.restore()
 }
})();



// Weather on the hanging scroll. All coordinates are in the local chart.
const sky2=(()=>{
 const {PI,sin,cos,abs,hypot,atan2,sqrt,pow,max,min,floor}=Math,T=PI*2;
 const sat=x=>max(0,min(1,x)),f=x=>x-floor(x),sm=x=>(x=sat(x),x*x*(3-2*x));
 const ink='#141c1d',blue='#20444b',frost='#faffff',paper='#f5e6ce',white='#fff9e2',red='#af2e17',scarlet='#d9431d',gold='#e9ad54',black='#0d1919';
 return function(c,E,W,base){
  const {weather:m,seed,rare,p,wind,compact}=W,t=W.t,a=W.intensity,h=rare<0?0:W.envelope,R=n=>Measures.rand(seed,n),b=sm((p-.04)/.24)*sm((.95-p)/.23)*h;
  const q=E.turn,d=E.pitch,phase=R(82)*T+q*.13,sw=sin(.83*t+phase),gust=wind+.22*sw;
  let op=1;
  function point(x,y){c.beginPath();c.moveTo(x,y)}
  const L=(...a)=>c.lineTo(...a),C=(...a)=>c.bezierCurveTo(...a),Q=(...a)=>c.quadraticCurveTo(...a);
  function fill(col,z=1){if(z*op<.003)return;c.globalAlpha=sat(z*op);c.fillStyle=col;c.fill()}
  function stroke(col,w,z=1){if(z*op<.003||w<.08)return;c.globalAlpha=sat(z*op);c.strokeStyle=col;c.lineWidth=w;c.stroke()}
  function dot(x,y,u,v,z,col,o=1){if(u<=.02||v<=.02)return;c.beginPath();c.ellipse(x,y,u,v,z,0,T);fill(col,o)}
  function wash(x,y,r,col,o){const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,col+'00');dot(x,y,r,r,0,g,o)}
  function plume(x,y,u,v,X,Y,w,col,k=1){
    let r=hypot(X-x,Y-y)||1,n=(y-Y)*w/r,l=(X-x)*w/r;
    point(x,y);Q(u+n,v+l,X,Y);Q(u-n,v-l,x,y);fill(col,k)
  }
  function rings(x,y,r,flat,o,colour){
    if(o<.01)return;
    for(let k=0;k<3;k++){
      const j=r*(1-k*.22);if(j<1)continue;
      c.beginPath();c.ellipse(x,y,j,j*flat,-.038,k*2,(k+2.1)*2);stroke(k===1?white:colour,1.6+(k===0),o*(1-.23*k))
    }
  }
  c.save();c.globalAlpha=1;c.lineCap='round';c.lineJoin='round';
  base(1-.35*b,-26*b*cos(phase+p*T),b*(rare===0?30:9),.025*b*sin(p*T));
  c.save();
  if(h>0){
    wash(0,0,533,paper,b*.95);
    wash(0,0,538,paper,b*.55)
  }
  const full=a*(1-.39*b);
  if(m===0){
    wash(-19,-101,503,'#18424d',.41*full);
    for(let i=0;i<(compact?95:219);i++){
      const v=R(i+5),e=f(R(i+851)+t*(.65+.74*v)),y=(e-.5)*1230,l=36+v*111;
      const x=1100*(R(551+i)-.5)+(gust*.22-.26)*y+36*sw;
      const o=full*sm((616-abs(y))/105)*sm((535-abs(x))/71);
      point(x,y);L(x+l*(.26-.22*gust),y-l);stroke(i%3?blue:white,.77+v*1.65,o*(.24+.61*v));
      if(v>.65)dot(x,y,1.85,3.73,.25,white,o*.82)
    }
    for(let i=0;i<41;i++){
      let l=f(t*(.68+.42*R(i))+R(i*3)),y=335+R(17+i)*207,x=815*(R(952+i)-.5),r=8+l*(66+28*R(i));
      rings(x,y,r,.124,(1-l)*full*.86,blue);
      if(l<.24)dot(x,y-80*l,2.4,6,.24,blue,full*sm(1-l/.24))
    }
  }
  if(m===1||m===2){
    const autumn=m===2,N=autumn?(compact?27:56):(compact?61:144);
    const tone=autumn?['#8e2a16','#b64519','#d37726','#9d341e','#ebac43']:['#dc685e','#e7a392','#c54a49','#ffd1bb','#fbaf9c'];
    wash(-88,-151,432,tone[1],full*.32);
    for(let i=0;i<N;i++){
      const u=R(i*13),v=R(i*13+9),z=t*(.77+v*1.14)+i,theta=q*.3+t*(.17+.13*u)+i*12.52;
      const y=1290*(f(R(2*i+13)+t*(.064+.13*v))-.5)+43*cos(z);
      const x=(R(i+4982)-.5)*1010+gust*y*.53+93*sin(z*.87)+32*sin(t+theta);
      const o=full*(.3+.73*v)*sm((640-abs(y))/99)*sm((531-abs(x))/67);
      if(o<.013)continue;
      const s=.30+v*v*1.29,r=z*.7+1.16*cos(theta)-.8,clr=tone[i%5];
      c.save();c.translate(x,y);c.rotate(r);c.scale(s,s*(.15+.85*abs(sin(t*.41+z))));
      if(autumn){
         point(0,3);
         for(let k=-3;k<=3;k++){
           const an=k*.59,j=36-abs(k)*5;
           for(let w=0;w<6;w++){
             let l=[.27,.7,.58,1,.58,.67][w]*j,A=an+(w-3)*.092;
             L(l*sin(A),-l*cos(A))
           }
         }
         c.closePath();fill(clr,o);stroke('#703721',.98,o*.67);
         c.beginPath();
         for(let k=-2;k<=2;k++){
           c.moveTo(0,0);let an=k*.59,j=32-abs(k)*5;L(j*sin(an),-j*cos(an))
         }
         stroke('#ffe6a5',1.34,o*.81);point(0,1);Q(-5,8,-3,18);stroke(ink,1.29,o)
      }else{
         point(0,9);C(-15,2,-11,-13,-4,-12);L(-1,-8);L(2,-13);C(7,-13,11,-2,0,9);fill(clr,o);stroke('#ae443d',.85,o*.53);
         point(-1,8);Q(-5,-1,-5,-7);stroke(white,1.2,o*.74)
      }
      c.restore()
    }
  }
  if(m===3){
    wash(24,-60,515,'#aacace',full*.54);
    for(let j=0;j<3;j++){
       let P=[];
       for(let k=0;k<=83;k++){
         let x=k*11.5-477,y=332+j*55+(.77+.17*j)*(29*cos(x*.008+j*1.97)+16*sin(x*.017+j*3)+7*cos(x*.027-.1*t))+R(k+j*51)*9;
         y+=(508-y)*sm((abs(x)-336)/136);
         P.push([x,y])
       }
       point(-477,492);
       for(let [x,y] of P)L(x,y);L(477,492);
       let G=c.createLinearGradient(0,255,0,500);G.addColorStop(0,'#406472');G.addColorStop(1,'#40647200');fill(G,full*.55);
       for(let k=4;k<79;k+=2){
         const [x,y]=P[k],l=(18+R(411+k)*41)*(1+j*.26);
         for(let w=0;w<3;w++){
            const dy=y-l+l*w*.22,r=l*(.088+w*.053);
            point(x-1,dy);L(x-r,dy+l*.44);L(x+r*.69,dy+l*.38);fill(blue,full*.53);
            point(x-1,dy);L(x-r,dy+l*.44);L(x-r*.31,dy+l*.36);fill(frost,full*.8)
         }
       }
       point(...P[4]);for(let k=5;k<79;k++)L(...P[k]);stroke(frost,6.8,full*.86)
    }
    for(let i=0;i<(compact?107:240);i++){
       let v=R(i+33),z=t*(.5+v)+i*.87,y=(f(R(i+177)+t*(.077+v*.095))-.5)*1240;
       const x=(R(i+62)-.5)*1140+89*cos(z*.61)+y*gust*.43,r=1.53+5.7*v*v;
       const o=(.25+.71*v)*sm((620-abs(y))/93)*sm((526-abs(x))/57)*full;
       dot(x,y+1,r*1.2,r*1.2,0,blue,.22*o);dot(x,y,r,r,.3,frost,o);if(v>.91){c.beginPath();for(let k=0;k<3;k++){let e=k*PI/3+.67*t+R(i);c.moveTo(x-2.13*r*cos(e),y-2.13*r*sin(e));L(x+2.13*r*cos(e),y+2.13*r*sin(e))}stroke(frost,2.5,o)}
    }
  }
  c.restore();

  // A brush mark peels from the moon and takes the shape of a river dragon.
  if(rare===0&&h>.003){
    op=h;c.save();
    let turn=.045*sin(phase)+.045*sin(E.turn)+.032*d;
    c.rotate(turn);
    const u=p<.54?7*p/.54:7+(p-.54)*10.8+45*pow(p-.54,3);
    const pts=[[23,-80],[257,42],[305,238],[47,335],[-278,263],[-314,-32],[-169,-221],[95,-242],[328,-342],[638,-492],[969,-802]];
    function spine(v){
      let i=max(0,min(pts.length-2,floor(v))),z=v-i;
      const a=pts[max(0,i-1)],b=pts[i],g=pts[i+1],e=pts[min(pts.length-1,i+2)];
      let out=[0,0];
      for(let k=0;k<2;k++){
        let A=a[k],B=b[k],D=g[k],F=e[k];
        out[k]=B+z*.5*(D-A+z*(2*A-5*B+4*D-F+z*(3*(B-D)-A+F)))
      }
      return [out[0]+19*sin(v*1.57-9*p+phase),out[1]+22*cos(v*1.38-11*p+phase)+17*d]
    }
    // Narrow wind ribbons lift from the rocks as the head crosses the moon.
    for(let j=0;j<11;j++){
       let a=j*.72+q*.08,s=p*6.9+j*2.2,r=371+j*12;
       c.beginPath();c.ellipse(0,31,r,r*.89,.18,s,s+.4+R(j+87)*.97);
       stroke(j%4?ink:red,j%4?1.64:3.23,b*(.25+.19*R(j+44)));
       for(let k=0;k<5;k++){
          let v=s-.08*k,x=(r+12*sin(k*5+j))*cos(v),y=31+r*.89*sin(v);
          dot(x,y,4+R(j+103)*6,2.5,v+PI/2,j%3?red:ink,b*.62)
       }
    }
    let segments=[];
    for(let i=0;i<=144;i++){
      const w=i/144,v=u-w*7.2;
      if(v<0||v>9.7)continue;
      const [x,y]=spine(v),[X,Y]=spine(v+.012),len=hypot(X-x,Y-y)||1,n=(y-Y)/len,l=(X-x)/len;
      const r=(69+7*sin(18*w+4*p))*(1-.55*w)*sm((1-w)/.37)*sm((v+.07)/.61);
      segments.push({x,y,r,n,l,v,i,w})
    }
    function at(s,z,k=0){return [s.x+s.n*z*s.r+k*s.l,s.y+s.l*z*s.r-k*s.n]}
    for(let i=segments.length-1;i>=1;i--){
       const A=segments[i],B=segments[i-1],{x,y,r,n,l,w}=A;
       if(r<.1||abs(x)>754||abs(y)>840)continue;
       if(i%2===1){
         let j=1.5+.62*R(i+51)+.1*sin(i*.25+p*17);
         point(...at(A,-.75));Q(...at(A,-1.49,9),...at(A,-j,-38));Q(...at(A,-1.2,-9),...at(A,-.72,-28));fill(i%6===1?red:ink);
         point(...at(A,-.91));L(...at(A,-j+.1,-36));stroke(gold,1.5,.79)
       }
       point(...at(A,-1));L(...at(B,-1));L(...at(B,1));L(...at(A,1));c.closePath();fill(ink);stroke(ink,3);
       for(let j=0;j<3;j++){
          let wide=j===0?-.85:j===1?.64:.89,colour=[blue,'#ecd4a3',red][j],z=wide+[.28,.23,.08][j];
          point(...at(A,wide));L(...at(B,wide));L(...at(B,z));L(...at(A,z));fill(colour);stroke(colour,2)
       }
       point(...at(A,.63));Q(...at(A,.72,-7),...at(A,.95,-4));stroke(ink,1.5,.96);
       if(i%2===0){
         for(let k=0;k<4;k++){
           const k1=k*.29-.65,dx=(k%2)*6;
           point(...at(A,k1,dx));Q(...at(A,k1+.15,dx-18),...at(A,k1+.31,dx));stroke(k%2===0?gold:'#c39b6c',1.75,.87)
         }
       }
    }
    for(let j=0;j<8&&segments.length>0;j++){
       let r=[-1,-.91,-.66,.49,.55,.95,1.08,-1.38][j];
       for(let i=0;i<segments.length;i++){
          const pt=at(segments[i],r+(j>5?.14*sin(.14*i+t*2):0));
          if(i===0)point(...pt);else L(...pt)
       }
       stroke([red,white,gold,gold,scarlet,black,ink,red][j],j===4?5:j===0?4:1.6,j>5?.76:.93)
    }
    // Tendrils and dry-brush splashes.
    for(let k=1;k<segments.length;k+=3){
      const B=segments[k],g=f(p*3+R(k+232)),[x,y]=at(B,(k%2?-1:1)*(1.2+R(k)+.65*g));
      dot(x,y+47*g,4+R(k+42)*9,1.75+2*R(k+941),atan2(-B.n,B.l),k%5?ink:red,1-g);
    }
    if(u<9.7&&segments.length>0){
      const A=segments[0];
      c.save();c.translate(A.x,A.y);c.rotate(atan2(-A.n,A.l)-.04);
      let scale=sm((u+.11)/.96)*(1.1+.08*sin(p*10)+.08*E.challenge);
      c.scale(scale,scale);
      function headFlame(x,y,s,swish,col){
         point(x,y);C(x-88,y-82*s,-178,y+67*s+swish,-243,y-71*s+swish);Q(-164,y+24*s,x-91,y-36*s);Q(x-39,y-52*s,x,y);fill(col)
      }
      for(let k=0;k<15;k++){
        const Y=-80+k*12,swish=38*sin(t*2.6+k*.7);
        headFlame(-16,Y,1.07-.119*k,swish,k%3?ink:red);
        point(-9,Y);C(-76,Y-49,-142,Y+29+swish,-248,Y-44+swish);stroke(k%2?gold:ink,1.87,.98)
      }
      // Branched deer antlers.
      for(let k=0;k<2;k++){
        c.save();c.translate(53*k,-19*k);c.rotate(k?.19:-.11);
        point(-13,-52);Q(-39,-91,-102,-104);L(-165,-121);L(-214,-171);Q(-176,-145,-149,-138);
        L(-114,-131);L(-136,-180);L(-102,-145);L(-61,-114);L(-72,-173);Q(-51,-120,-26,-103);L(14,-68);fill(k?gold:'#d29a55');stroke(ink,4);
        point(-22,-72);Q(-69,-108,-149,-127);stroke(white,2);c.restore()
      }
      point(13,5);Q(59,-31,136,-6);Q(83,13,105,50);L(9,53);fill('#6b2018');
      c.save();c.translate(0,-2+22*sin(26*p));c.rotate(.12*sin(26*p));
      point(-34,13);Q(15,53,139,38);L(178,29);Q(151,77,93,83);Q(-38,111,-51,38);fill(ink);stroke(gold,4);
      for(let j=0;j<6;j++){let x=66+15*j;point(x,48);L(x+8,49);L(x+7,28-12*(j===5));fill(white);stroke(black,1.3)}
      point(21,45);C(112,61,170,9,192,41);Q(135,33,95,57);Q(46,62,21,45);fill(scarlet);
      for(let k=0;k<5;k++){
        point(133,64);C(81,152,0,64,-132,163+17*sin(t+k));C(-65,79,53,126,118,57);
        fill(k%2?ink:blue);stroke(k%2?gold:red,1.5)
      }c.restore();
      point(-91,-9);C(-75,-71,-7,-93,55,-57);Q(95,-16,142,-49);L(152,-73);
      Q(208,-52,181,-8);L(150,4);Q(98,-1,59,10);Q(20,27,14,56);Q(-51,89,-91,-9);fill(ink);stroke(gold,3.6);
      point(72,-32);Q(122,-37,147,-58);Q(153,-34,181,-28);Q(130,-8,72,-32);fill(blue);
      dot(165,-40,11,5,-.54,black);point(142,-38);Q(147,-65,165,-56);stroke(gold,3);
      for(let j=0;j<7;j++){let x=64+15*j;point(x,2);L(x+10,1);L(x-2,16+6*R(j+33)+(j===6?21:0));fill(white);stroke(ink,1.7)}
      // Eye and eyebrow.
      point(-18,-47);Q(38,-25,73,-33);Q(12,1,-18,-47);fill(white);stroke(gold,2);
      dot(33,-24,13,10,0,gold);dot(34,-24,10.2,10.1,0,scarlet);dot(36,-24,3.6,8,0,black);dot(37,-28,3,3,0,white);
      point(67,-32);C(-18,-49,-4,-103,-126,-69);C(-46,-75,-12,-22,67,-32);fill(red);stroke(gold,2.3);
      for(let i=0;i<7;i++)plume(26,8+i*4,-43,-16+i*6,-135,15+i*12,6,i%3?blue:gold);
      for(let k=0;k<4;k++){
        let y=36*sin(k*1.2+23*p),u=44*cos(16*p+k);
        point(154,-25);C(300,-37+y,214,169+u,87,128+y);C(-6,106,-34,144+u,-196,169-y);
        C(-276,194,-281,121+y,-238,129);stroke(k===0?ink:k===1?red:k===2?gold:ink,k===0?5.6:2)
      }
      c.restore()
    }
    c.restore();op=1
  }

  // Two colours chasing one another in an open circle. The fins lag behind the spine.
  if(rare===1&&h>.003){
    c.save();
    op=h;
    let tide=sm(p/.25)*sm((1-p)/.26),water=1-tide;
    let angle=-1.03+T*1.14*(p-.54)+.2*sin(11*p+1)+.12*sin(phase)+.19*sin(E.turn);
    const width=.86+.084*R(73);
    for(let r=0;r<23;r++){
      const radius=178+218*R(99+r)+73*water,arc=T*(.074+.39*R(61+r)),s=angle+r+1.4*p*R(37+r);
      const k=angle*.3+R(93+r)*.7-.4;
      c.beginPath();c.ellipse(0,0,radius,radius*.93,k,s,s+arc);
      stroke(r%4===1?blue:r%4===2?ink:r%4===0?gold:white,1+R(r)*3,(.23+.33*sin(r+8*p)**2)*tide)
    }
    for(let j=0;j<2;j++){
      const col=j?ink:scarlet,fleck=j?scarlet:black,swash=j?'#447371':'#c62b10',mood=(j?1:.94);
      const roll=angle+j*PI,beat=p*27+j*PI*.7;
      c.save();c.translate(.6*E.pitch*33,10*d);let g=width*(.59+.46*tide);
      c.scale(g,g);
      function swim(v){
         let rad=268+44*sin(beat*.37+v*2.5)*.52+(14+44*v*v)*sin(beat-5*v)+.4*v*E.pitch*62;
         const a=roll-v*1.525+.09*cos(v*2+beat*.7);
         let r=rad*(1-.37*water);
         return [r*cos(a),r*sin(a)*.982]
      }
      function frame(v){
         let [x,y]=swim(v),[X,Y]=swim(v+.002),s=hypot(X-x,Y-y)||1;
         const r=15+70*pow(sm(v/.27),.34)*sm((1-v)/.86)+16*sm(v/.14)*sm((.34-v)/.21)+14*sm(v/.33)*sm((.88-v)/.28);
         return {x,y,r:r*mood,l:(x-X)/s,n:(y-Y)/s}
      }
      const A=Array.from({length:81},(_,i)=>frame(i/80));
      function u(k,z=0,w=0){let {x,y,r,l,n}=A[k];return [x+z*n*r+w*l,y-z*l*r+w*n]}
      function plot(i,dx=0,dy=0,sc=1){
        let a=A[i];
        c.save();c.translate(a.x+dx,a.y+dy);c.rotate(atan2(a.n,a.l));c.scale(sc,sc)
      }
      function outline(){
        point(...u(0,-1));
        for(let i=1;i<=80;i++)L(...u(i,-1));
        L(...u(80,1));for(let i=79;i>=0;i--)L(...u(i,1));
        Q(...u(0,0,18),...u(0,-1));c.closePath()
      }
      c.save();c.translate(16,34);outline();fill(blue,.25);c.restore();
      // Each translucent fin is a separate tapered fan. Rays curl with the tailbeat.
      function fin(index,side,s,tail){
        plot(index);c.scale(s,s*side);
        let k=tail?.58*sin(beat+.26*side):sin(beat*.62+side);
        const curl=tail?cos(beat)*.52:.13*sin(beat);
        c.rotate(tail?curl*side-.05:.35+.12*k);
        let L=tail?216:171,v=tail?108:98;
        point(13,6);
        C(-L*.28,-v*.55,-L*.52,-v*(1.7+k*.48),-L,-v*(.93+.8*k));
        C(-L*.75,-v*(1.07+.57*k),-L*.38,v*(.27+.33*k),8,-2);
        const G=c.createLinearGradient(-L,0,0,0);
        G.addColorStop(0,j?ink:scarlet);G.addColorStop(.38,j?'#7a7770':'#f2a39a');G.addColorStop(.67,white);G.addColorStop(1,col);
        fill(G,.86);stroke(black,2.8,.91);
        for(let w=0;w<13;w++){
           const t=w/12,v0=t*(1-t);
           point(4,0);C(-L*(.36-.17*t),v*(-.63+.89*t),-L*(.55-.04*t),v*(-1.55+.69*t-.56*k),-L*(1-.89*t+.69*v0),v*(-.92+.61*t+.06*sin(t*27)-.75*k*(1-.42*t)));
           stroke(w%3===0?white:col,w%3===0?2.8:1.65,.83)
        }
        c.restore()
      }
      fin(80,-1,.99,true);fin(80,1,1.04,true);
      for(let side of [-1,1]){fin(48,side,.58,false);fin(20,side,1.04,false)}
      outline();fill(white);stroke(ink,4.5);
      c.save();c.clip();
      function blot(i,z,r,w,k,n){
         plot(i);
         c.translate(0,z);
         for(let m=0;m<22;m++){
            let a=T*m/22,ds=.87+.21*R(n*33+m);
            if(m===0)point(w*ds*cos(a),r*ds*sin(a));else L(w*ds*cos(a),r*ds*sin(a))
         }
         c.closePath();fill(k);stroke(k,4,.86);c.restore()
      }
      blot(4,0,24,41,j?scarlet:col,1);
      blot(19,6,58,33,col,2);blot(24,43,37,29,col,3);blot(21,-46,37,45,col,4);
      blot(39,34,55,63,col,5);blot(32,-19,34,45,col,7);
      blot(38,-79,28,39,fleck,25);blot(50,-31,41,34,swash,9);
      blot(56,18,26,37,col,12);blot(73,0,28,42,col,26);
      for(let r=0;r<18;r++){
        const index=17+floor(R(r+10)*54);
        const rr=5+15*R(114+r);blot(index,(R(374+r)-.5)*1.75*A[index].r,rr,rr*1.31,r%3?col:fleck,76+r)
      }
      for(let i=16;i<77;i+=3){
        for(let k=0;k<9;k++){
          const z=k*.22-1,dx=k%2?3:-5;
          point(...u(i,z,dx));Q(...u(i,z+.11,dx-18),...u(i,z+.23,dx));
          stroke(k%2?gold:ink,k%2?1.7:1.1,k%2?.74:.54);
          point(...u(i,z,dx+2));Q(...u(i,z+.11,dx-11),...u(i,z+.23,dx+2));stroke(white,1.35,.69)
        }
      }
      point(...u(0,.7));for(let i=1;i<80;i++)L(...u(i,.7));stroke(blue,27,.19);
      point(...u(1,-.45));for(let i=2;i<79;i++)L(...u(i,-.45));stroke(white,12,.42);
      c.restore();
      point(...u(29,-.03));for(let i=30;i<=64;i++)L(...u(i,.26+.15*sin(i*.21+beat*.26)));
      for(let i=64;i>=29;i--)L(...u(i,0));c.closePath();fill(col,.72);stroke(gold,1.8,.94);
      for(let i=30;i<=63;i+=2){point(...u(i,0));L(...u(i,.26+.15*sin(i*.21+beat*.26)));stroke(white,1.7,.8)}
      for(let side of [-1,1]){
         plot(13);c.scale(1,side);
         point(31,-48);Q(-36,-61,-15,-11);stroke(col,6);stroke(ink,2.4);c.restore();
         plot(7);c.scale(1,side);
         let w=A[7].r;
         dot(0,-w*.86,13,10,-.56,ink);dot(1,-w*.88,8,6,-.55,gold);dot(3,-w*.89,5,5,0,ink);dot(6,-w*.91,2.2,2.1,0,white);c.restore();
         plot(0);c.scale(1,side);point(4,1);Q(29,-7,0,-21);stroke(col,4.3);point(1,-14);Q(21,-38,-53,-77+sin(beat)*12);stroke(black,1.75);c.restore()
      }
      for(let i=0;i<43;i++){
         const z=f(p*2.3+R(23+i)),v=roll-1.89-z*1.38,rho=255+88*cos(i+z*4),x=rho*cos(v),y=rho*sin(v);
         dot(x,y,(2+R(19+i)*6)*(1-z),2+R(i)*3,v+1,col,(1-z)*.79)
      }
      let k=f(p*6+j*.5);
      const nose=A[0];rings(nose.x,nose.y,107*k,.87,(1-k)*.65,col);
      c.restore()
    }
    c.restore();op=1
  }

 c.restore()
 }
})();


// Currents in the pelagic zone. The two travellers keep swimming as the observer turns the glass.
const sky3=(()=>{
 const {PI,sin,cos,hypot,sqrt,abs,max,min,atan2,exp,floor,pow}=Math,T=2*PI,{ease,mix,rand,clamp}=Measures;
 const pearl='#e2ffff',blue='#68a7ff',mint='#4affe2',violet='#ab82ff',magenta='#ff98de',gold='#ffe39a',coral='#ff9f67',ink='#031528',steel='#13507f';
 const fract=x=>x-floor(x);
 return function(c,E,W,base){
  const {t,seed,weather,intensity,wind,rare,p,compact}=W;
  const r=i=>rand(seed,i+28511),b=rare<0?0:W.envelope,wx=intensity*(1-.53*b),lean=sin(E.turn),slide=E.pitch;
  const lift=t*(.95+.28*E.pace);
  const g=(x,y,u,v,...colors)=>{let l=c.createLinearGradient(x,y,u,v);colors.forEach((k,i)=>l.addColorStop(i/(colors.length-1),k));return l};
  function mist(x,y,w,col,a){
    if(a<.005||w<1)return;
    let l=c.createRadialGradient(x,y,0,x,y,w);
    l.addColorStop(0,col);l.addColorStop(.17,col+'aa');l.addColorStop(.53,col+'35');l.addColorStop(1,col+'00');
    c.fillStyle=l;c.globalAlpha=clamp(a);c.fillRect(x-w,y-w,2*w,2*w)
  }
  const fill=(col,a=1)=>{if(a<.002)return;c.globalAlpha=clamp(a);c.fillStyle=col;c.fill()};
  const line=(col,w=1,a=1)=>{if(w<.08||a<.003)return;c.globalAlpha=clamp(a);c.lineWidth=w;c.strokeStyle=col;c.stroke()};
  function dot(x,y,sz,col,a=1){if(sz<.17||a<.01)return;c.beginPath();c.arc(x,y,sz,0,T);fill(col,a)}
  function path(x,y){c.beginPath();c.moveTo(x,y)}
  function curve(fn,n=18,l=0,u=1,add=false){
    if(!add)c.beginPath();
    for(let i=0;i<=n;i++){
      let [x,y]=fn(mix(l,u,i/n));
      if(add||i)c.lineTo(x,y);else c.moveTo(x,y)
    }
  }
  function strip(fn,n=24,lo=-1,hi=1){
    curve(k=>fn(k,lo),n);
    curve(k=>fn(k,hi),n,1,0,true);c.closePath()
  }
  const L=(...a)=>c.lineTo(...a),C=(...a)=>c.bezierCurveTo(...a),Q=(...a)=>c.quadraticCurveTo(...a);
  function caustic(x,y,w,col,a){
    if(a<.015)return;
    mist(x,y,w*2.5,col,a*.6);dot(x,y,w*.22,pearl,a);
    path(x-w,y);L(x+w,y);line(col,w*.083,a);
    path(x,y-w*1.47);L(x,y+w*1.47);line(pearl,w*.066,a)
  }
  // A drifting bloom breaks into incandescent chains as each crest rolls over.
  function tide(){
    let wave=(x,j)=>271+43*j+sin(x*.006+lift*1.64-j*.71)*67+33*sin(.015*x-lift+j*.17)+68*sin(lift*.69)+x*wind*.13;
    mist(201*cos(t),336,370,mint,.56*wx);
    for(let j=0;j<5;j++){
      let k=j%2?blue:mint;
      curve(z=>[z,wave(z,j)],62,-600,600);L(600,669);L(-600,669);c.closePath();
      fill(g(0,170,0,581,j%2?'#1b8ec7':'#15d6b5','#008b9c','#062d3600'),.32*wx);
      const ridge=x=>[x,wave(x,j)+sin(x*.097+j+lift*3)*4+2*cos(x*.155-lift*2)];
      curve(ridge,135,-610,610);line(k,18,.104*wx);line(k,6,.39*wx);line(pearl,1.7,.92*wx);
      for(let i=0;i<5;i++){
        curve(z=>[z,wave(z,j)+7*i+6*sin(z*.033-lift*1.7-i*j*.39)],83,-565,565);
        line(k,1.4,.39*wx)
      }
    }
    for(let i=0;i<(compact?153:358);i++){
      const j=i%5,fr=fract(r(i+10)+t*(.07+.05*r(i+212))),x=1160*fract(r(i+713)+t*.04*(wind+.46)) -580 + 23*cos(i+lift*1.43);
      const h=wave(x,j),op=wx*(.52+.48*sin(i+t*3.6)**2);
      let y=h+sin(lift+i+3*x)*10-155*pow(fr,5)+4*cos(i*7.7+lift*3);
      const m=.9+3.3*r(i+608)**3;
      if(i%13===0)mist(x,y,19,mint,op*.76);dot(x,y,m*1.15,i%4?mint:pearl,op);
      if(i%31===0)caustic(x,y,12,pearl,op)
    }
  }
  // Translucent arrow squid swim in pulses. Mantle contraction precedes each jet.
  function drift(){
    for(let i=0;i<(compact?38:78);i++){
      const q=i%3,h=2*3.14159*r(i+86),z=r(i+39),a=(lift*(.085+.042*z)+r(i+252)),phase=fract(a+.0045*sin(lift*4+h));
      const x=((phase-.5)*1430)*(wind<-.13?-1:1),y=cos(phase*5+q*3.1+t*.47)*386+113*(r(i+170)-.5)+sin(h+lift)*21;
      const m=(.42+1.06*z**2)*(1+.18*E.flow),sig=sin(lift*5+h);
      const far=hypot(x,y)<306&&z<.72,opacity=wx*(far?.31:1)*ease((600-abs(x))/170);
      if(opacity<.03)continue;
      const col=[mint,coral,violet][q];
      c.save();c.translate(x,y);c.scale(m*(wind<-.13?-1:1),m);c.rotate(-.72*sin(phase*5+q*3.1+t*.47)+.15*sin(lift*2.2+h));c.scale(1+.073*sig,.95-.25*sig);
      mist(8,0,54,col,opacity*.52);
      for(let d of [-1,1]){
        path(-8,0);Q(4,d*(38-9*sig),37,0);
        fill(col,.42*opacity);line(col,1.5,opacity)
      }
      path(-14,0);C(-10,-22,24,-11,42,0);C(17,14,-10,18,-14,0);
      fill(g(-14,0,40,0,ink,col,pearl),opacity*.7);line(pearl,1.5,opacity);
      for(let k=0;k<4;k++){
        curve(u=>[-9-u*(57+28*r(310+i*7+k)),(k-1.5)*(4+7*u)+(6+6*u)*u*sin(u*7-lift*5+i+k*.83)],10);
        line(k===1?pearl:col,1.9,opacity*.89)
      }
      dot(-10,-3,6,ink,opacity);dot(-10,-4,2.1,gold,opacity);
      for(let n=0;n<6;n++)dot(4+n*4,-3+sin(n),1.48,pearl,opacity);c.restore()
    }
  }
  function thunder(){
    for(let i=0;i<11;i++){
       let x=520*cos(i*5.8+lift*.39),y=-419+sin(i*4+lift*.93)*85;
       mist(x,y,198,i%2?blue:violet,wx*.34)
    }
    for(let j=0;j<4;j++){
      const u=lift*.51+r(503+j)+j*.917,age=fract(u),k=(floor(u)+j*577)*733;
      const start=(j%2?1:-1)*(87+282*r(k+12)),end=409*(j%2?1:-1)-77*wind;
      const power=wx*ease(age*7)*ease((1-age)*1.6)*(.81+.14*cos(8*age));
      const bolt=(x,y,u,v,a,z,seed)=>{
        let n=z?38:13,dist=hypot(x-u,y-v),dx=(v-y)/dist,dy=(x-u)/dist;
        if(a<.022||dist<10)return;
        const pt=i=>{
          let q=i/n,off=dist*(sin(q*8+seed)*.076+sin(q*17+lift*3.1)*.03+.133*(r(seed+i)-.5))*sin(q*PI);
          return [mix(x,u,q)+dx*off,mix(y,v,q)+dy*off]
        };
        path(x,y);for(let i=1;i<=n;i++)L(...pt(i));
        line(violet,z?28:9,a*.19);line(z?blue:violet,z?9:4,a*.48);line(pearl,z?3.8:1.7,a);
        if(z){
           for(let j=0;j<7;j++){
             let [m,f]=pt(3+j*4);
             let angle=.78+1.99*r(seed+160+j),l=72+r(seed+295+j)*163;
             bolt(m,f,m+l*cos(angle),f+l*sin(angle),a*.67,0,seed+j*41)
           }
        }
      };
      let y=28+412*r(k+1);
      bolt(start,-545,end,y,power,1,k);
      mist(end,y,170,blue,power*.75);caustic(end,y,25,pearl,power);
      mist(start,-470,182,violet,power)
    }
  }
  function arcs(){
    for(let i=0;i<3;i++){
      const phi=.15+sin(lift*.44+i*1.72)*.66+wind*.25+lean*.12;
      let u=cos(phi),v=sin(phi),l=lift*(.6+i*.1)+i*3.52;
      const fn=(q,y)=>{
        const a=q*T*.84+l,h=sin(a*3+lift*.46+i*2.1),x=(441+28*h)*cos(a),b=(122+100*i)*sin(a)+41*sin(a*2-lift*.86)+y*(.36+.64*sin(a*2.33+l)**2);
        return [x*u-b*v+13*lean,x*v+b*u]
      };
      strip(fn,77,-35,35);
      fill(g(0,-292,0,295,violet,mint,blue,magenta),wx*.09);
      for(let j=0;j<6;j++){
         const col=[magenta,coral,gold,mint,blue,violet][j];
         curve(q=>fn(q,(j-2.5)*11),90);line(col,15,wx*.095);line(col,2.1,wx*.67)
      }
      for(let j=0;j<35;j++){
         let q=fract(r(i*96+j)+.122*t);
         let [x,y]=fn(q,71*(r(j)-.5));
         if(j%8===0)caustic(x,y,14+5*sin(j+lift*2),pearl,wx*(.74+.21*sin(t+j)));
         else dot(x,y,1+2*r(j),j%2?gold:pearl,wx*.76)
      }
    }
  }


  function serpent(){
    // Sweep a tapered tubular body along a time-delayed spline so that each vertebra follows the skull.
    const q=p+.68*ease((p-.68)/.32),h=sin(lift*1.23),F=E.force;
    const points=[[960,336],[745,242],[535,-102],[269,-335],[3,-373],[-254,-273],[-352,-47],[-302,148],[-138,270],[72,306],[319,251],[513,126],[748,-73],[975,-93],[1260,50],[1580,120]];
    const spline=u=>{
       const f=clamp(u*13+2,1,12.999),i=floor(f),a=f-i;
       const coord=k=>{
          let x=points[i][k],y=points[i+1][k],m=(y-points[i-1][k])*.5,n=(points[i+2][k]-x)*.5;
          return x+(m+((3*(y-x)-2*m-n)+(2*(x-y)+m+n)*a)*a)*a
       };
       return [coord(0)+16*sin(8*u-lift)+lean*18,coord(1)+16*cos(13*u-lift*1.1)+slide*20]
    };
    const frame=k=>{
       const u=q-.612*k, [x,y]=spline(u),[a,d]=spline(u+.002),ang=atan2(d-y,a-x),z=.94+.16*sin((u-.3)*5.5),w=(21+74*(1-k**1.58))*(1-.53*k)*z;
       return [x,y,cos(ang),sin(ang),w,z,ang]
    };
    const N=compact?62:100,body=Array.from({length:N+1},(_,i)=>frame(i/N));
    const sample=(k,l)=>{let [x,y,u,v,w]=body[Math.round(k*N)];return [x-v*w*l,y+u*w*l]};
    const pose=k=>{let [x,y,u,v,w,z,a]=frame(k);c.save();c.translate(x,y);c.rotate(a);c.scale(z,z)};
    const op=b;
    c.save();c.scale(r(316)>.5?-1:1,1);
    let [hx,hy]=body[0];
    mist(hx,hy,298,ink,.74*op);
    // Propulsive fluke
    pose(1);c.rotate(.44*sin(lift*3));
    for(let f of [-1,1]){
       c.save();c.scale(1,f);path(13,-2);C(-49,26,-51,96,-168,125);Q(-102,70,-122,8);Q(-83,24,-42,-5);L(8,-6); 
       fill(g(0,0,-150,78,ink,steel,mint),op);line(mint,2,.74*op);
       for(let j=0;j<11;j++){
         let e=j/10;path(-7,3);Q(-44-59*e,65*e,-113-40*e,12+106*e);line(pearl,1.4,op*.46)
       }c.restore()
    }
    c.restore();
    // Diaphanous dorsal tracery, layered like the vanes of a comb jelly.
    for(let i=0;i<47;i++){
       let k=i/49;pose(k);
       let w=frame(k)[4]/frame(k)[5],len=(26+43*sin(k*3.1)+12*sin(k*19+2*lift))*(1-k**3),ax=-26-42*(1-k);
       path(21,w*.72);C(-9,w+len*.87,ax*.77,w+len*.69,ax,w+len);Q(-21,w+20,-36,w*.69);c.closePath();
       fill(g(7,w*.82,ax,w+len,'#04283f','#197fa9',mint),op*.85);line(mint,1.5,op*.73);
       dot(ax,w+len,2.8,gold,op*.82);c.restore()
    }
    // Successive contour bands shade the cross-section, modulated by orientation and distance.
    const skin=['#59dcca','#158e9d','#195672','#133e64','#07294c','#021a36','#03172e','#063450','#2b6781','#85b3b9','#8fe0d1'];
    const offsets=[-1,-.938,-.73,-.52,-.31,-.16,.16,.46,.73,.9,.973,1];
    for(let j=0;j<skin.length;j++){
        strip(sample,N,offsets[j]-.011,offsets[j+1]+.017);fill(skin[j],op)
    }
    for(let i=0;i<46;i++){
       let k=(i+.5)/46,[x,y,u,v,w,z]=frame(k),f=sin(i*.87+lift*2);
       pose(k);w/=z;
       for(let side of [-1,1]){
          c.save();c.scale(1,side);
          path(-13,0);C(15,w*.27,14,w*.67,-9,w*.94);line(ink,6,op*.72);
          path(-11,2);C(15,w*.29,14,w*.67,-7,w*.94);line(side>0?pearl:mint,1.82,op*(.42+.15*f));
          for(let k=0;k<3;k++)dot(7+4*sin(k+i*.62),w*(.21+.2*k),1.1+2*abs(cos(k+i)),side===1?pearl:mint,op*(.76+.21*f));c.restore()
       }
       dot(-8,0,3.4+1.1*f,gold,.89*op);c.restore();
       if(i%5===0)mist(x,y,46,mint,op*(.19+.08*f))
    }
    // Paired pectoral fins flex with a slight delay on the far side.
    for(const side of [-1,1]){
      pose(.106);c.scale(1,side);c.translate(58,21);c.rotate(-.21+.19*sin(lift*1.42+side));
      let lead=106+19*sin(lift*1.8+side),wing=(a,k)=>[-209*a-24*sin(PI*a)*k,lead*a+sin(a*PI)*36*k+18*sin(a*4.6-lift*1.8)*a];
      strip(wing);fill(g(0,0,-227,80,ink,'#0d507d',mint),op*.87);line(mint,2,op*.82);
      for(let i=-5;i<6;i++){curve(a=>wing(a,i*.19),18);line(i===5?gold:mint,i===5?2.6:1.2,op*.77)}
      c.restore()
    }
    // Armoured brow, bone-white rostrum and swept-back gills.
    pose(0);c.rotate(.045*h);c.scale(1,.98+.035*sin(2*lift));
    for(let f=0;f<5;f++){
       let X=-201-f*19,Y=-78-27*f+12*sin(lift*1.8-f*.57);
       path(71,-56);Q(-26,-130,X,Y);Q(-99,-75,-8,23);c.closePath();
       fill(g(11,-43,X,Y,ink,steel,mint),op*.65);line(f%2?gold:mint,1.6,op*.77);
       path(21,-46);Q(-91,-94,X,Y);line(pearl,1.48,op*.66)
    }
    let jaw=15+15*sin(lift*1.56+1)+7*F;
    path(-59,58);Q(-21,85,148,43+jaw);C(132,97+jaw,-33,135,-59,58);c.closePath();
    fill(g(44,39,32,105,ink,'#224668','#7db4b6',gold),op);line(mint,2,.9*op);
    path(-29,55);Q(82,12,152,39);L(145,44+jaw);Q(16,99,-45,67);fill(ink,op);
    for(let k=0;k<15;k++){
       let x=137-k*8,y=55-.17*x+sin(k)*2;path(x,y);L(x-4,y+11+6*sin(k*1.32));L(x-6,y-2);
       fill(pearl,.72*op)
    }
    path(-84,-56);C(-7,-122,80,-74,104,-26);C(118,-11,173,7,163,37);C(122,62,68,32,23,67);C(-5,95,-51,91,-74,59);Q(-97,4,-84,-56);c.closePath();
    fill(g(6,-101,6,81,mint,'#166582','#083950',ink,'#072f4c','#26697d'),op);
    path(-60,-72);C(32,-115,79,-66,104,-26);C(118,-11,173,7,163,37);C(122,62,68,32,23,67);
    line(mint,2.6,.95*op);
    for(let i=0;i<6;i++){
       let x=-69+i*14;
       path(x,-58+i*6);C(x-61,-48,x-23,75,x+3,77-i*4);Q(x-21,-5,x,-58+i*6);fill(ink,op*.82);line(mint,1.5,op*.74)
    }
    for(let k=0;k<4;k++){
       path(145-k*6,27+3*k);Q(116,-6,79-k*10,-14+5*k);line(k===3?gold:mint,1.4,.63*op)
    }
    const pulse=.7+.3*sin(t*1.84);mist(55,-12,82,mint,.5*op);
    path(-6,-49);C(52,-29,56,-70,109,-5);Q(78,-25,57,-14);Q(12,-9,-6,-49);
    fill(g(-4,-30,102,-19,mint,steel,ink),op);line(mint,2.3,op);
    for(let k=0;k<40;k++){
      let a=r(813+k)*146-15,y=r(721+k)*48-12-a*.11;
      if(hypot(a-55,y+11)>26)dot(a,y,1+2*r(541+k),k%3?mint:gold,(.64+.22*cos(k+t))*op)
    }
    path(18,-8);Q(51,-35,83,-11);Q(45,24,18,-8);fill(ink,op);line(gold,1.74,op*.85);
    dot(53,-9,15,coral,op);dot(53,-9,11,gold,op);dot(56,-10,7,ink,op);dot(57,-15,3.7,pearl,op);
    mist(53,-9,46,gold,.43*op*pulse);caustic(56,-12,16,gold,.62*op);
    dot(139,13,4,ink,op);dot(139,11,1.5,pearl,op);
    // Fine feelers trail at different wave speeds.
    for(let j=0;j<11;j++){
       let d=j<7?1:-1,k=j%7,ct=lift*(1.47+.048*k)+j*.4;
       const trail=a=>[125-375*a*a-42*k*a,31+d*sqrt(a)*(104+14*k+58*sin(6*a-ct))+d*a*12*cos(14*a+ct)];
       curve(trail,55);line(j%2?gold:mint,j%3===0?3:1.4,op*(.6+.25*sin(j+t)));
       if(j%3===0)caustic(...trail(1),12,mint,op*.86)
    }
    c.restore();c.restore()
  }


  function ray(){
    // The wingbeat runs outwards from the shoulders. The trailing edge responds later than the leading edge.
    const now=lift*2.03,bank=.25*sin(7.9*p-3.91)+lean*.11;
    const size=.48+.54*ease(p/.42)-.17*ease((p-.64)/.36);
    const yy=792-1410*p+56*sin(p*T)+13*cos(now),xx=105*sin((p-.53)*9)+14*lean;
    const O=b,UV='#bb75ff',old='#ffdd94',lav='#c4e8ff',deep='#0b123d',purp='#481d75',silk='#ffacd2';
    c.save();c.translate(xx,yy);c.rotate(bank);c.scale(size,size*(.89+.08*cos(now)));
    mist(0,15,515,deep,O*.71);mist(0,-28,420,UV,O*.26);
    // Long whip tail with a pressure wave travelling along it
    const tail=(k,d=0)=>[d*(21*(1-k)**5+1.7)+126*pow(k,1.3)*sin(6*k-4*p)+43*k*sin(4*k-lift*1.63),99+578*k];
    strip(tail,67);fill(g(0,90,0,483,ink,purp,UV),O);line(lav,1.9,O*.91);
    for(let j=-3;j<=3;j++){
      let fn=k=>{let [x,y]=tail(k,j*.41);return [x+j*sin(k*PI)*22+14*k*sin(8*k-now+j*.98),y]};
      curve(fn,55);line(j%2?UV:gold,j===0?3:1.4,O*.67);
      for(let i=1;i<13;i++){let q=fract(i*.083+lift*.236);dot(...fn(q),1.4+1.5*abs(sin(i+j)),i%2?lav:old,.89*O)}
    }
    // The two fluted wings are bent continuously in space, foreshortening as the tips fold upwards.
    for(const side of [-1,1]){
      c.save();c.scale(side,1);
      const beat=now+side*.33,crest=sin(beat-1.8);
      const point=(u,v)=>{
        const phase=beat-1.99*u-.72*v*(1-u**2),rot=(.14+.91*u)*sin(phase),power=pow(u,1.36);
        let front=-138+194*u-58*pow(u,5)-53*sin(PI*u),rear=168-170*u-48*sin(PI*u)+27*sin(4*PI*u)*(1-u);
        let z=159*power*sin(rot),persp=1360/(1360-z);
        let x=48+(407*u-82*power*sin(rot)**2)+22*v*sin(PI*u);
        let y=mix(front,rear,v)+198*power*sin(rot)+24*v*cos(PI*v+beat)*u*(1-u);
        return [x*persp,y*persp]
      };
      const color=g(52,-109,340,134,'#116382','#161343','#2b185c','#3444a2','#925bd9');
      const tip=point(1,0);
      mist(tip[0],tip[1],132,UV,O*.56);
      strip(point,48,0,1);fill(color,O);line(silk,2.5,O*.97);
      strip(point,48,0,.136);fill(g(85,-18,438,-64,'#30edde',blue,violet,magenta),.57*O);
      strip(point,48,.82,1);fill(g(50,83,400,0,'#137eaa',violet,magenta),.68*O);
      for(let j=0;j<17;j++){
        let v=j/16;
        curve(u=>point(u,v),37);line(j===0?pearl:j===16?old:lav,j===0?4:1.2,O*(j%4?.22:.65))
      }
      for(let j=0;j<28;j++){
        let u=.014+j*.035;
        const fn=v=>point(u+(.088+.06*sin(8*u))*sin(v*PI)*(1-u),v);
        curve(fn,15,.05,.977);line(j%2?blue:magenta,1.43,O*.47);
        let a=fn(.848),d=fn(.21);
        dot(...a,1.8+3.85*(1-u),old,O*.91);dot(...d,2.2+3.7*(1-u),mint,O*.86);
        if(j%4===0)caustic(...a,13,old,O*(.48+.36*sin(lift*2.3+j)))
      }
      // A network of star-like rosettes along the dorsal markings.
      for(let j=0;j<8;j++){
        let u=.093+j*.106,v=.49+.11*sin(j*1.48+1.43),m=(.09-.038*u);
        let fs=a=>point(u+m*cos(a)*(.82+.11*cos(a*5)),v+.129*sin(a)*(.83+.18*cos(a*5)));
        curve(fs,36,0,T);line(j%2?UV:mint,1.55,O*.74);
        for(let k=0;k<9;k++)dot(...fs(k*T/9),1.1+1.1*(k%3===0),lav,O*.73);
        let a=point(u,v);
        mist(...a,32,UV,.74*O);dot(...a,3.7,old,O);
        if(j%3===0)caustic(...a,16,lav,O*(.57+.33*sin(lift*2.26+j)))
      }
      for(let j=0;j<69;j++){
        let q=fract(r(71+j)+lift*.093),a=point(.94*r(j+53),q);
        dot(...a,1.1+1.89*r(772+j),j%2?old:pearl,.73*O*sin(q*PI))
      }
      const [x,y]=tip;
      for(let j=0;j<5;j++){
        const wake=k=>[x-287*pow(k,1.4)+k*61*sin(5*k+lift*1.24+j*.46),y+364*k-27*j*k+19*k*sin(lift*2.6+k*9+j)];
        curve(wake,32);line(j%2?UV:silk,j===0?3.7:1.55,O*(.58-.077*j));
        for(let k=0;k<8;k++){let q=fract(k/8+lift*.25+j*.17);dot(...wake(q),2.2,lav,O*(1-q))}
      }
      caustic(x,y,26,silk,O);
      c.restore()
    }
    // A solid central body with a narrow pale spine, forward lobes and recessed eyes.
    path(-82,-134);C(-56,-183,56,-183,82,-134);C(150,-82,115,74,16,191);
    Q(0,215,-16,191);C(-115,74,-150,-82,-82,-134);
    fill(g(-118,0,122,0,steel,purp,deep,ink,deep,purp,steel),O);line(blue,1.8,O*.78);
    for(let side of [-1,1]){
      c.save();c.scale(side,1);
      let w=13*cos(now*.61+side);
      path(14,-164);C(77,-205,36,-275,93+w,-284);C(62+w,-231,153,-179,96,-113);L(64,-96);Q(66,-137,14,-164);
      fill(g(46,-266,111,-144,lav,steel,deep,ink),O);line(mint,2.46,O*.93);
      path(88+w,-275);C(64,-212,94,-186,54,-145);line(gold,2.82,O);
      for(let k=0;k<7;k++){
        path(13,-141+k*18);Q(59,-105+k*15,89,-117+k*12);line(k%3?blue:mint,2.24,O*.61)
      }
      path(99,-123);Q(115,-121,128,-76);Q(88,-74,99,-123);fill(ink,O);line(mint,2,O);
      mist(109,-93,51,coral,.62*O);dot(109,-93,8,old,O);dot(110,-94,4,ink,O);dot(109,-96,2.4,pearl,O);
      for(let k=0;k<8;k++){
        let y=-55+19*k;
        path(22,y);Q(48,y+14,94-5.5*k,y-14);Q(42,y+26,22,y);fill(k%2?mint:lav,O*.61)
      }
      path(18,34);Q(87,65,66,184);Q(49,159,18,139);fill(g(0,70,66,180,ink,steel,UV),O);line(mint,1.64,O*.68);
      c.restore()
    }
    path(0,-136);Q(25,12,0,204);Q(-25,12,0,-136);fill(g(0,-104,0,183,mint,blue,UV,old),O*.75);
    for(let i=0;i<17;i++){let y=-124+18*i;dot(0,y,2.8+1.7*sin(i*.42),lav,O)}
    mist(0,-47,81,mint,.32*O);caustic(0,-47,17,pearl,.91*O);
    c.restore()
  }


  c.save();c.lineCap='round';c.lineJoin='round';
  const bg=c.createRadialGradient(0,-30,440,0,-30,610);
  bg.addColorStop(0,'#062d36');bg.addColorStop(1,'#062d3600');
  c.fillStyle=bg;c.globalAlpha=.97;const span=E.wide?611:541;c.fillRect(-span,-644,span*2,1288);
  base(1-(rare===0?.36:.28)*b,0,(rare===0?-34:-21)*b,0);
  c.save();c.globalCompositeOperation='screen';
  [tide,drift,thunder,arcs][weather]();
  c.restore();
  if(rare===0&&b>.001)serpent();
  if(rare===1&&b>.001)ray();
  c.restore()
 }
})();
const Climate=(()=>{
 const {sin,cos,PI,max,min,floor,round,abs}=Math,T=2*PI;
 const H=Habitat,{hash,rand,clamp,ease,palettes}=Measures;
 const weather=[
  ['Interference','Gravity well','Shard rain','Tessellation'],
  ['Solar tide','Meteor rain','Penumbra','Star nursery'],
  ['Rain on water','Cherry drift','Maple wind','First snow'],
  ['Bloom tide','Migration','Silent thunder','Prism currents']
 ];
 const art=[sky0,sky1,sky2,sky3];
 function build(seed,t,index,intensity,wind,rare,p,compact){
   p=clamp(p);return {t,weather:index,seed:seed>>>0,intensity:clamp(intensity),wind:clamp(wind,-1,1),rare,p,
      envelope:rare<0?0:ease(p/.15)*ease((1-p)/.15),compact}
 }
 function draw(c,s,E,W,x=540,y=875,w=1080){
   c.save();c.translate(x,y);c.scale(w/1080,w/1080);
   if(!E.wide){c.beginPath();c.rect(-540,-642,1080,1284);c.clip()}c.globalAlpha=1;c.globalCompositeOperation='source-over';
   const base=(scale=1,dx=0,dy=0,rotation=0)=>{
     if(scale<.002)return;
     c.save();c.translate(dx,dy);c.rotate(rotation);
     if(s===0&&E.g<=0){c.beginPath();c.arc(0,0,341*scale,0,T);c.clip()}
     H.paint(c,s,E,0,0,1080*scale);c.restore()
   };
   c.save();art[s](c,E,W,base);c.restore();
   // On wide screens the canvas mask tapers the weather beyond the orbit.
   if(E.wide){c.restore();return}
   const col=palettes[s][0];
   if(w<1070)for(let k of [-1,1]){
     const gr=c.createLinearGradient(468*k,0,540*k,0);
     gr.addColorStop(0,col+'00');gr.addColorStop(1,col);
     c.globalAlpha=1;c.fillStyle=gr;c.fillRect(k<0?-540:468,-642,72,1284)
   }
   for(let k of [-1,1]){
    const gr=c.createLinearGradient(0,562*k,0,642*k);
    gr.addColorStop(0,col+'00');gr.addColorStop(1,col);
    c.globalAlpha=1;c.fillStyle=gr;c.fillRect(-540,k<0?-642:562,1080,80)
   }
   c.restore()
 }
return {build,draw,weather}
})();
// Weather entering a puzzle. Marks nearest the grid are attenuated before
// drawing the board so that digits, notes and conflict signs keep their ink.
const BoardSky=(()=>{
 const {sin,cos,max,min,PI,hypot,atan2,abs,floor,exp}=Math,T=PI*2;
 const {rand,mix,ease,clamp}=Measures;
 const frac=x=>x-floor(x);
 return function(c,s,f,G,W){
   if(!W)return;
   const {bg,fg,ac,lit,weak,line,ring,dot,mist,rect,stroke,fill}=passage.ui(c,s,f);
   const {d,n}=G,pt=i=>[60+(i%n+.5)*960/n,520+(floor(i/n)+.5)*960/G.rows],quiet=f.quiet,
     t=quiet?3.8:W.t,m=W.weather,breeze=quiet?0:W.wind,seed=W.seed>>>0,
     r=k=>rand(seed,k+1435),noise=k=>rand(G.seed,k+802),
     strength=(quiet?.13:.52+.48*clamp(W.intensity)),air=quiet?.1:clamp(W.intensity*1.3);
   const trace=G.arrival||[],pipe=G.j===2;
   const filled=pipe?G.path:G.free.filter(i=>G.nums[i]).sort((a,b)=>(trace[a]||0)-(trace[b]||0));
   let level=filled.length/max(1,G.free.length),phase=noise(3)*T;
   const marks=quiet?[]:(G.effects||[]).filter(e=>e.kind!=='invalid'&&e.i>=0&&f.t-e.t>=0&&f.t-e.t<1.55).slice(-4).map(e=>{
      const [x,y]=pt(e.i),reverse=e.kind==='undo'||e.kind==='retract'||e.kind==='erase',
        chord=e.groups?.length||e.matches?.length||pipe&&e.n,slow=chord?1.51:1.15,
        q=clamp((f.t-e.t)/slow),v=reverse?1-q:q;
      return {x,y,e,q,v,reverse,chord,a:sin(PI*q)*(e.kind==='note'?.33:chord?1:.67)}
   });
   const hit=marks[marks.length-1],last=filled[filled.length-1]??G.selected,
     prev=filled[filled.length-2]??last;
   let [lx,ly]=pt(max(0,last)),[ox,oy]=pt(max(0,prev));
   let px=hit?mix(ox,hit.x,ease(hit.q*2.1)):lx,py=hit?mix(oy,hit.y,ease(hit.q*2.1)):ly,
     pulse=hit?hit.a:0;
   if(!filled.length&&!hit){px=540;py=1000}
   const path=(x,y)=>{c.beginPath();c.moveTo(x,y)},to=(x,y)=>c.lineTo(x,y),
     bez=(...p)=>c.bezierCurveTo(...p),Q=(...p)=>c.quadraticCurveTo(...p);
   function poly(p,col,a){if(a<.003)return;path(p[0],p[1]);for(let i=2;i<p.length;i+=2)to(p[i],p[i+1]);c.closePath();fill(col,a)}
   const grad=(x,y,z,h,col)=>{let g=c.createLinearGradient(x,y,z,h);g.addColorStop(0,col+'00');g.addColorStop(1,col);return g};
   function oval(x,y,w,h,angle,col,a){
      if(w<=0||h<=0||a<.003)return;c.beginPath();c.ellipse(x,y,w,h,angle,0,T);fill(col,a)
   }
   function taper(y){return y>485&&y<1515?1:y<485?.23+.77*ease((y-438)/50):y<1675?.25+.75*ease((1559-y)/55):.08}
   c.save();c.lineJoin='round';c.lineCap='round';

   if(s===0){
      // A field of ruling lines is pulled towards the newest cell. Its
      // creases line up with individual cells when a unit completes.
      const black='#181b18',red='#e84019';
      const axes=(m===0?18:13),f0=phase+t*.55;
      const field=(x,y)=>{
        let u=px-x,v=py-y,a=1/(1+(u*u+v*v)/75000);
        return [x+u*a*(.22+.73*pulse),y+v*a*(.22+.73*pulse)]
      };
      if(m===0||m===1){
        c.save();c.beginPath();c.rect(0,0,1080,1672);c.clip();
        for(let side of [-1,1])for(let j=0;j<axes;j++){
          const k=j/(axes-1),alpha=air*(.1+.33*sin(k*PI));
          const points=[];
          for(let i=0;i<=40;i++){
             let y=i*43-20,x=540+side*(480-k*124+65*cos(.009*y+f0*side+k*4));
             if(m===1)x=540+side*(545-k*530+47*sin(y*.006+f0+k));
             else x+=side*69*sin(.015*y-f0*1.4+k*1.67);
             const [u,v]=field(x,y);points.push(u,v)
          }
          line(points,j===4?red:black,j===4?2.9:1.8,alpha);
          if(m===1){
             const R=40+k*778+18*sin(t+k*5);
             ring(px,py,R,j===4?red:black,alpha*.68,1.6,f0*side+j,f0*side+j+4.45)
          }
        }
        c.restore()
      }
      if(m===2)for(let i=0;i<58;i++){
         const k=frac(r(i)+t*(.056+.041*r(800+i))),
           [x,y]=field(i%2?1066-141*pow2(r(i+401)):17+141*pow2(r(i+401)),k*1684),
           u=8+27*r(i+608),b=f0*(1+r(i+333))+i;
         c.save();c.translate(x+16*breeze*sin(5*k),y);c.rotate(b);
         poly([-u,0,u,-.54*u,u*cos(b),u*.37],i%8?black:red,.5*air*sin(PI*k)*taper(y));
         poly([-u,0,u,u*.45,u*cos(b),u*.37],black,.22*air*sin(PI*k)*taper(y));
         c.restore()
      }
      if(m===3)for(let j=0;j<24;j++)for(let side of [-1,1]){
         let y=394+j*48,x=side<0?0:1080,u=sin(j*.39+t*1.1+phase),v=(65+34*u+22*pulse)*side;
         let [a,b]=field(x-v,y+22*u);
         poly([x,y,x,y+48,a,b],j%11?black:red,(.12+.27*(u+1)*.5)*air*taper(y));
         line([x,y,a,b,x,y+48],black,1.6,.23*air*taper(y))
      }
      // Pleated lithograph. The relay of creases is the actual writing order.
      for(let j=0;j<36;j++){
         const x=j*30,k=j%max(1,filled.length),idx=filled[k]||0,
            y=1516+10*sin(.4*j+f0)+7*cos(.21*j-1.5*f0),u=sin(.34*j+phase+t+idx*.17),
            h=11+(1+u)*(.4+.6*level)*21+19*pulse;
         poly([x,y,x+30,y+5,x+25+u*12,y-h],j%13===0?red:black,strength*(.18+.19*u*u));
         line([x,y,x+25+u*12,y-h,x+30,y+5],black,1.45,.38*strength)
      }
      for(const {x,y,q,a,v,e} of marks){
         for(let group of e.groups||[]){
           const ids=Array.isArray(group)?group:group.cells;
           if(!Array.isArray(ids))continue;
           for(let i of ids){
              if(!Number.isInteger(i)||i<0||i>=n*G.rows)continue;
              const [u,w]=pt(i),travel=hypot(u-x,w-y)/1330,
                k=clamp((v-.45*travel)*1.95),alpha=a*sin(PI*k);
              if(alpha<.01)continue;
              const b=d*.48,z=(2*k-1)*b;
              c.save();c.translate(u,w);c.rotate(atan2(w-y,u-x));
              poly([-b,-b,z,-b,z,b],black,.42*alpha);
              poly([z,b,z,-b,b,b],i===e.i?red:black,.27*alpha);
              line([z,-b,z,b],red,3,.95*alpha);
              c.restore()
           }
         }
         for(let i=0;i<7;i++){
           const th=i*T/7+.4*t+e.i,scale=d*(.04+.088*(1-v));
           let h=d*(.32+1.3*(1-v)**2);
           c.save();c.translate(x+h*cos(th),y+h*sin(th));c.rotate(th+v*2.1);
           poly([-scale,-scale,scale,0,-scale,scale],i%3?black:red,a*.84);
           c.restore()
         }
      }
   }else if(s===1){
      const pale='#fff5d0',sun='#ffbd57',coal='#18120e',copper='#ed732a';
      // Solar energy gathers against the lower line of the board.
      const sx=540+113*cos(.22*t+phase)+(px-540)*.105,sy=1583+18*cos(.46*t),
        radius=54+level*83+13*pulse;
      mist(sx,sy,radius*2.54,sun,.32*strength);
      for(let i=0;i<4;i++){
        let R=radius*(1+.11*i);
        ring(sx,sy,R,i?sun:pale,strength*(i?.3:.87),i?1.8:3,PI,PI*2)
      }
      for(let k=0;k<58;k++){
        let a=PI+.04+(PI-.08)*k/57,b=radius+11+5*sin(a*20+t);
        let z=b+5+10*r(13+k)+33*max(0,sin(4*a+t+phase))**7*(m===0?1.1:.21);
        line([sx+b*cos(a),sy+b*sin(a),sx+z*cos(a),sy+z*sin(a)],sun,1.7,.59*strength)
      }
      dot(sx,sy,radius*.976,copper,.42*strength);
      dot(sx+radius*(1.1-.98*level)*cos(phase+.24*t),sy+7,radius*.94,coal,.98*strength);
      if(m===0)for(let j=0;j<14;j++){
         let a=PI+PI*j/13,h=radius+74+64*sin(4*a+t)*cos(t*2+j);
         path(sx+radius*cos(a),sy+radius*sin(a));
         bez(sx+h*cos(a+.35),sy+h*sin(a+.35),sx+h*cos(a-.24),sy+h*sin(a-.24),sx+radius*cos(a-.23),sy+radius*sin(a-.23));
         stroke(j%3?sun:copper,2.4,air*.63)
      }
      if(m===2){
         const x=890+122*sin(t*.16),y=476+77*cos(t*.36);
         mist(x,y,230,copper,.55*air);dot(x,y,116,'#020105',.9*air);ring(x,y,117,sun,.92*air,2.2);
         for(let i=0;i<4;i++){let a=-t*.17+i*2;ring(x,y,131+8*i,pale,.45*air,1.6,a,a+1.1)}
      }
      if(m===3)for(let j=0;j<17;j++){
         const x=(j%2?983:96)+104*sin(phase+t*.52+j),y=j*92+95;
         mist(x,y,125, j%2?'#9275ea':copper,.17*air)
      }
      for(let j=0;j<74;j++){
        let x=r(j+91)*1080,y=r(j+134)*1621,r0=1.7+3.5*r(89+j);
        dot(x,y,r0*(.78+.21*sin(t*2+j)),j%7?sun:pale,.67*strength*taper(y));
        if(m===3&&j%6===0){
          for(let side of [-1,1])line([x-r0*2,y-side*r0*2,x+r0*2,y+side*r0*2],pale,2,.65*air)
        }
      }
      if(m===1||pulse>.15)for(let i=0;i<(m===1?23:8);i++){
         const slide=k=>{
            let y=k*1846-61,x=1340*r(i+441)-370*k+90*breeze*k;
            let u=px-x,v=py-y,w=1/(1+(u*u+v*v)/110000);
            return [x+.85*pulse*w*u,y+.85*pulse*w*v]
         };
         let k=frac(r(i+544)+t*(.106+.12*r(i+821))),[x,y]=slide(k),
            b=m===1?air:pulse,alpha=sin(PI*k)*b,tail=.078+.08*r(i+67);
         let [X,Y]=slide(k-tail),[u,v]=slide(k-tail*.49);
         path(X,Y);Q(2*u-.5*(x+X),2*v-.5*(y+Y),x,y);stroke(grad(X,Y,x,y,sun),2.7,.92*alpha);
         dot(x,y,3.6,pale,alpha);mist(x,y,28,sun,.56*alpha)
      }
      for(let {x,y,v,a,e,chord} of marks)for(let i=0;i<(chord?5:2);i++){
         const u=ease(v),k=sin(PI*u),hx=mix(x,sx,u)+k*(i-1.5)*101,hy=mix(y,sy-radius,u)-73*k;
         path(x,y);Q(x+(i-2)*78,y-124,hx,hy);stroke(sun,2.4,.61*a);
         mist(hx,hy,44,sun,.55*a);dot(hx,hy,5,pale,a)
      }
   }else if(s===2){
      const ink='#202321',rose='#b83117',far='#486865',leaf='#932618',rice='#fff9ea';
      // A hanging scroll is developed from the columns the player has inked.
      const relief=Array.from({length:n},()=>0),count=Array.from({length:n},()=>0);
      for(let i of G.free)count[i%n]++;
      for(let i of filled){
        const fresh=marks.find(e=>e.e.i===i&&e.e.kind!=='note'&&!e.reverse);
        relief[i%n]+=(fresh?ease(fresh.v*1.4):1)/max(1,count[i%n])
      }
      function ridge(x,j){
        const k=max(0,min(n-1,(x-60)/d-.5)),u=floor(k),
          h=mix(relief[u],relief[min(n-1,u+1)],ease(k-u));
        return 1544-17*j-(19+31*j+90*h)*(.45+.26*sin(x*.019+j+phase)+.16*cos(.044*x+j*2)+.1*sin(x*.114)+.06*sin(.19*x))
           -12*pulse*exp(-((x-px)**2)/15313)-noise(j*983+floor(x/6))*5
      }
      for(let j=2;j>=0;j--){
         let col=[ink,far,far][j],q=[.57,.4,.225][j];
         path(-5,1612);
         for(let x=-5;x<1092;x+=6)to(x,ridge(x,j));
         to(1092,1612);c.closePath();fill(grad(0,1566,0,1464,col),q*strength);
         for(let i=0;i<25;i++){
           let x=1080*noise(i+227*j),y=ridge(x,j);line([x,y,x-10,y+34],col,1.7,strength*q*.52)
         }
      }
      for(let i=0;i<14;i++){
         const x=noise(i+149)*1080,y=ridge(x,0)+4,z=(.45+.65*noise(i+96))*(.38+level);
         line([x,y,x-2*z,y-35*z],ink,2,.62*strength);
         for(let k=0;k<5;k++){
           const a=y-(26-k*4)*z,w=z*(4+2*k);
           poly([x-w,a+3,x-w*.2,a-7,x+w,a+4,x+2,a],ink,.62*strength)
         }
      }
      const sunX=198+590*noise(43),sunY=1495-41*level;
      dot(sunX,sunY,34,rose,.65*strength);
      for(let i=0;i<5;i++){
         const x=540+465*sin(i+t*.087+phase),y=1415+77*noise(867+i)-77*level,up=5*sin(i*17+t*4.83),z=5+13*noise(675+i);
         path(x-z,y-up);Q(x-2,y-4,x,y+6);Q(x+4,y-6,x+z,y-up);stroke(ink,2.75,strength*.87)
      }
      if(m===0)for(let j=0;j<98;j++){
         const k=frac(r(930+j)+t*(.48+.17*r(j+78))),y=k*1680-72,
           x=1140*r(440+j)-44+74*k*breeze+27*cos(t*.4+j),
           h=32+71*r(j+82);
         line([x,y,x+h*(.08+.17*breeze),y+h],ink,1.2+1.9*r(472+j),.47*air*taper(y));
         if(k>.91){
            const q=(k-.91)/.09;
            c.beginPath();c.ellipse(x,1517,4+26*q,2+4*q,0,0,T);stroke(ink,1.8,air*(1-q)*.75)
         }
      }
      if(m!==0){
         const red=m===2,pink=m===1;
         for(let j=0;j<(m===3?83:48);j++){
            const k=frac(r(j+10)+t*(.047+.06*r(j+35))),y=k*1667-33;
            const x=(j%2?1023:48)+(j%4<2?1:3)*82*cos(k*6+r(j)*T)+45*sin(t*.89+j)+60*breeze*(k-.5);
            const z=(.52+.77*r(j+172)),a=sin(k*PI)*air*taper(y);
            c.save();c.translate(x,y);c.rotate(j+t*(.42+.71*r(j))+breeze);
            c.scale(z,z);
            if(pink){
              path(0,9);bez(-18,0,-9,-17,0,-8);bez(5,-16,13,-6,0,9);fill(j%3?rose:'#da7568',a*.76)
            }else if(red){
              poly([-2,10,-8,12,-7,7,-17,0,-9,0,-9,-9,-4,-6,0,-18,5,-6,11,-10,10,-1,17,-2,6,8,8,12,0,10],j%3?leaf:'#c77724',a*.9);
              line([0,17,0,-9],ink,1.3,a*.74)
            }else{
              dot(0,0,6,far,a*.19);dot(-1,-1,5,rice,a*.98)
            }
            c.restore()
         }
      }
      for(let {x,y,a,v,e,chord} of marks){
        const u=1-(1-v)**3,k=sin(PI*u);
        const ex=mix(x,px,u)+k*d*sin(phase+e.i),ey=mix(y,ridge(px,1),u);
        for(let j=0;j<7;j++){
           path(x+noise(e.i+j)*17,y+3*j);
           const bend=(phase+e.i)*4.4;
           bez(x+62*cos(bend),y+26,x+d*.47*sin(bend)+j*6,ey+19,ex+j,ey);
           stroke(chord?rose:ink,1.5+5*noise(170+j),strength*a*(j?.25:.62))
        }
        for(let j=0;j<10;j++){
          let q=rand(e.seed,j)*T,h=d*(.19+v*.83)*rand(e.seed,j+78);
          oval(x+h*cos(q),y+h*sin(q),3+9*rand(e.seed,154+j),2.6,q,j%3?ink:rose,a*.68)
        }
      }
   }else{
      const pearl='#dffffb',aqua='#50efdb',lilac='#bfa4ff',foam='#88bcff';
      // Each fish steers away from a fresh ripple, then rejoins the shoal.
      function fish(x,y,h,theta,phase,col,a){
        c.save();c.translate(x,y);c.rotate(theta);c.scale(h,h);
        const kick=.2*sin(phase);
        path(-.8,kick);bez(-.3,-.47,.64,-.52,1,.01);bez(.5,.38,-.34,.34,-.8,kick);
        fill(col,.81*a);
        poly([-.68,kick,-1.21,.44+kick*2,-1.08,kick*1.7,-1.28,-.38+kick*2],col,a*.73);
        poly([-.36,-.24,-.29,-.5,.36,-.26],col,a*.64);
        line([-.56,kick,.37,-.12,.88,-.05],pearl,.07,.89*a);
        dot(.54,-.09,.064,'#063440',.89*a);c.restore()
      }
      if(m===0||m===3){
        const band=m===0?1497:497;
        for(let j=0;j<(m===0?8:13);j++){
          let points=[],y0=band+(j-3)*10;
          for(let i=0;i<=60;i++){
            const x=i*18,phase=x*.016+sin(t*.42),z=.51+t*.78,
             y=y0+(17+4*j)*sin(phase+z+j*.17)+31*cos(.009*x-z+j*.33)+sin(x*.035+z*2)*8-pulse*55*exp(-((x-px)**2)/28572);
            points.push(x,y)
          }
          const col=[aqua,foam,pearl,lilac][j%4];
          line(points,col,12+j*.27,.12*air);
          line(points,col,1.1+j*.17,.58*air)
        }
      }
      for(let i=0;i<51;i++){
         const k=frac(r(i)+t*(.034+.07*r(i+784))),x=(i%2?1070:11)+125*sin(i*5.3+t*.64)+breeze*44,
           y=1660-k*1620,u=(2+12*r(i+456))*sin(k*PI)+.25;
         ring(x,y,u,aqua,air*.43*taper(y),1.7);dot(x-.5*u,y-.48*u,u*.22,pearl,.85*air*taper(y))
      }
      if(m===2){
         for(let j=0;j<4;j++){
           let x=j%2?1028:48,y=480+260*j;
           const q=.5+.5*sin(t*1.63+j*4.78);
           const points=[x,y];mist(x,y,196,lilac,.26*air*q);
           for(let l=0;l<19;l++){
              let a=x+59*(r(j*72+l)-.33)+14*cos(t*2+l)+(l*4+26)*(j%2?-1:1),b=y+l*22;
              points.push(a,b);
              if(l%5===1)line([a,b,a+20,b+12,a+40,b+51],foam,1.67,.5*air*q)
           }
           line(points,lilac,12,.19*q*air);line(points,pearl,2.2,.99*q*air)
         }
      }
      for(let i=0;i<(m===1?28:12);i++){
         const k=frac(.111*t+r(i+785)+sin(i)*.04),z=r(i+34),depth=11+15*z,
            wave=sin(t*1.3+i+phase),high=m===1&&i>16;
         let x=-54+k*1198,y=(high?492:1507)+24*wave+29*cos(i+t*.62)+11*breeze;
         const dx=x-px,dy=y-py,shock=exp(-(dx*dx+dy*dy)/235000)*pulse;
         y+=shock*(high?-1:1)*70;
         fish(x+shock*93,y,depth,.16*cos(t+i)-.32*shock,t*9.2+i,i%4?aqua:lilac,(.35+.52*z)*strength)
      }
      for(let {x,y,a,v,e,chord} of marks){
         for(let j=0;j<3;j++){
            let R=d*(.28+(j*.27+1.24)*v),angle=e.i*.31+v*3,alpha=a*(.85-.14*j);
            ring(x,y,R+7,'#4698eb',.49*alpha,10);
            ring(x,y,R,aqua,.71*alpha,3.7);
            ring(x,y,R+4,pearl,alpha,3.6,angle,angle+1.9);
            ring(x,y,R-3,lilac,alpha,2.4,angle+3,angle+5.3);
         }
         for(let j=0;j<(chord?29:12);j++){
            let u=rand(e.seed,j),r0=u*T,rr=d*(.2+v*1.45)*rand(e.seed,183+j);
            dot(x+rr*cos(r0),y+rr*sin(r0)-v*25,1+5*u,pearl,a*.7)
         }
      }
   }
  c.globalCompositeOperation='destination-out';rect(58,518,964,964,'#000',s%2?.68:.79);
   c.restore()
 };
 function pow2(x){return x*x}
})();

// Swiss finales. All six reconstruct the last play from its own sequence of cell centres.
const final0=(()=>{
 const {min,max,abs,sin,cos,PI,hypot,atan2,sqrt,round,floor,pow,exp}=Math,T=PI*2;
 const K='#141613',I='#f6f6f1',R='#f34217',D='#6f726a';
 const sat=x=>max(0,min(1,x)),sm=x=>(x=sat(x),x*x*(3-2*x)),mix=(x,y,t)=>x+(y-x)*t;
 const vec=(a,b,f)=>[mix(a[0],b[0],f),mix(a[1],b[1],f)],xy=(v,r)=>[r*cos(v),r*sin(v)],frac=x=>x-floor(x);
 return function(c,E){
  const {seed,p,t,kind,wind,weather,intensity}=E,r=i=>Measures.rand(seed,i),tr=i=>E.trace[i%12];
  const [lx,ly]=E.last,at=atan2(ly,lx),g=r(4)*T,dir=r(2)<.5?-1:1;
  const A=sm((p-.12)/.26)*sm((.91-p)/.20),L=sm((p-.065)/.30)*sm((.90-p)/.26),B=sm((p-.17)/.31)*sm((.89-p)/.29);
  const phase=dir*(t*(.87+.39*intensity+.13*tr(8))+.08*weather+g)+.34*at;
  const pen=(ink,w,q)=>{c.strokeStyle=ink;c.lineWidth=max(.3,w);c.globalAlpha=sat(q);c.stroke()};
  const fill=(ink,q)=>{c.fillStyle=ink;c.globalAlpha=sat(q);c.fill()};
  function path(P){c.beginPath();c.moveTo(P[0][0],P[0][1]);for(let k=1;k<P.length;k++)c.lineTo(P[k][0],P[k][1])}
  const line=(P,ink=K,w=2,q=1)=>{if(q<=.002)return;path(P);pen(ink,w,q)};
  const poly=(P,ink=K,q=1,out,w=2)=>{if(q<=.002)return;path(P);c.closePath();fill(ink,q);if(out)pen(out,w,q)};
  const dot=(x,y,r,ink=K,q=1)=>{if(r<.1||q<.002)return;c.beginPath();c.arc(x,y,r,0,T);fill(ink,q)};
  const arc=(r,ink=K,w=1.8,q=1,start=0,end=T)=>{if(r<.1||q<.002)return;c.beginPath();c.arc(0,0,r,start,end);pen(ink,w,q)};
  const plot=(n,pt)=>Array.from({length:n+1},(_,i)=>pt(i/n));
  const orb=()=>{c.save();c.globalAlpha=1;E.orb();c.restore()};
  // The rising local clock is supplied by the playable board, not by the illustration.
  function pieces(curve){
   c.save();c.globalAlpha=1;
   E.pieces(a=>{
    const {x,y,u,k}=a;
    if(u<=0)return [x,y,0,1,1];
    if(u>=1)return [0,0,0,0,0];
    const h=sm(u),cut=sm((1-u)/.32),b=sm(u/.51),q=sin(PI*u);
    const [X,Y,angle]=curve(a,u);
    const width=1-.77*b;
    if(q>.09&&width>.23&&k%2===0){
     const ray=plot(5,w=>curve(a,max(.00001,u-(1-w)*(.08+.056*r(k+741)))));
     line(ray,k%6===0?R:K,k%6===0?3.6:1.7,.41*q);
     const end=ray[0];
     if(k%4===0)dot(end[0],end[1],4*q,k%8===0?R:K,.93*q);
    }
    c.globalAlpha=1;
    return [X,Y,angle,width*cut,(1-.12*h)*cut]
   });
   c.restore()
  }
  c.save();c.lineJoin='round';c.lineCap='butt';c.globalCompositeOperation='source-over';
  if(kind===0)vortex();
  else if(kind===1)weave();
  else if(kind===2)signal();
  else if(kind===3)iris();
  else if(kind===4)resonance();
  else migration();
  c.restore();

  function vortex(){
   const arms=12+2*floor(4*r(310)),s=dir*(.92+1.5*r(311)),radius=452+24*cos(2*phase),a=phase*.87;
   // A tunnel of warped tiles tapering to a vanishing point. The board is wound around
   // a travelling saddle, then squeezed out through the same aperture that admitted it.
   function point(v,u){
     const theta=v+a+s*(1-u)*(.88+.74*(1-u));
     let z=radius*(.111+.86*u)*(.30+.70*B),w=sin(3*theta+phase+u*3.7);
     let l=z*(1+.115*u*w);
     return [l*cos(theta)+u*(36*wind+18*cos(phase)),l*sin(theta)*(1+.118*sin(3*u+phase))+.19*z*w+31*u*sin(phase)]
   }
   if(A>.002){
    const count=9+floor(3*r(314)),delta=frac(t*.68);
    for(let j=0;j<=count;j++){
     const lo=pow(sat((j-delta)/count),1.63),hi=pow(sat((j+1-delta)/count),1.63);
     const branch=(j+floor(t*.68))%2;
     for(let i=0;i<arms;i++){
      const m=T*i/arms,l=T/arms;
      const face=plot(3,q=>point(m+l*q,lo)).concat(plot(2,q=>point(m+l,mix(lo,hi,q)))).concat(plot(3,q=>point(m+l*(1-q),hi))).concat(plot(2,q=>point(m,mix(hi,lo,q))));
      const hot=(i===2&&hi>.27&&hi<.86)||(i===arms-4&&lo>.61);
      const col=(branch+i)%2===0?I:hot?R:K;
      poly(face,col,A,col,.97)
     }
    }
    for(let i=0;i<arms;i+=2){
      const h=T*i/arms;line(plot(36,v=>point(h,v)),K,1.5,.49*A)
    }
    const coords=plot(116,q=>point(q*T,1));line(coords,K,2.6,A);
    for(let i=0;i<2;i++){
      let l=T*(i?.86:.3);
      line(plot(40,x=>point(l+x*dir*.24,x*.84+.13)),R,4.4,A)
    }
    for(let k=0;k<27;k++){
      let h=frac(r(k*8+88)-t*.12),m=T*r(k+610),q=point(m,h*1.17);
      let sz=3+14*h*h*r(k+12);
      dot(...q,sz+2,I,A);dot(...q,sz,k%5===0?R:K,A)
    }
   }
   pieces((a,u)=>{
     const {x,y,k}=a,j=dir*(u*u*8+u*.57),rad=hypot(x,y)*(1-u**1.51);
     let th=atan2(y,x)+j,mag=(73+75*r(103+k))*sin(PI*u);
     return [(rad+mag)*cos(th),(rad+mag)*sin(th),j]
   });orb()
  }

  function weave(){
   // Ruled paper strip on a closed spatial knot. Sort each cross section for over/under intersections.
   const n=3+(r(390)>.55?2:0),N=n===3?180:228,theta=phase*.55,roll=.36*sin(phase*1.22),theta0=.41*wind+.18*sin(g);
   const rot=(x,y)=>[x*cos(theta0)-y*sin(theta0),x*sin(theta0)+y*cos(theta0)];
   function cord(v){
     const a=v*2+theta,l=(231+129*cos(n*v+.11*sin(theta)))*(.1+.9*B);
     const x=cos(a)*l,y=sin(a)*l,z=154*sin(n*v)*B;
     const h=y*cos(roll)+z*sin(roll),d=z*cos(roll)-y*sin(roll);
     const scale=1240/(1240-d),q=rot(x*scale,h*scale);
     return [q[0],q[1],d]
   }
   if(A>.002){
    const ringR=(428+39*tr(4))*(.36+.64*B);
    arc(ringR,K,1.3,.59*A);
    for(let i=0;i<9;i++){
      let a=phase*.62+i*T/9;
      let start=xy(a,ringR-18),end=xy(a,ringR+12);
      line([start,end],i===1?R:K,i===1?7:1.8,A)
    }
    const nodes=[];
    for(let j=0;j<N;j++){
      const v=T*j/N+phase*.12,q=cord(v),prev=cord(v-.003),next=cord(v+.003);
      const a=atan2(next[1]-prev[1],next[0]-prev[0]),m=cos(n*v+phase);
      const w=(56+17*m)*(.25+.75*B)*(n===3?1:.72),b=12*B;
      const offset=(d,z)=>[q[0]+d*sin(a)+z*.66,q[1]-d*cos(a)+z];
      nodes.push({l:offset(w,0),r:offset(-w,0),L:offset(w,b),R:offset(-w,b),z:q[2],m})
    }
    const order=Array.from({length:N},(_,i)=>i).sort((a,b)=>nodes[a].z-nodes[b].z);
    for(let j of order){
      let P=nodes[j],Q=nodes[(j+1)%N],dark=j%12<6,hot=(j>=15&&j<29)||(j>103&&j<110);
      const dye=hot?R:dark?K:I;
      poly([P.l,P.L,Q.L,Q.l],K,A,K,1);
      poly([P.r,P.R,Q.R,Q.r],K,A,K,1);
      poly([P.l,P.r,Q.r,Q.l],dye,A,dye,1);
      if(!dark||hot)for(let v=1;v<6;v++)line([vec(P.l,P.r,v/6),vec(Q.l,Q.r,v/6)],K,2,.9*A);
      line([P.l,Q.l],K,2.8,A);line([P.r,Q.r],K,2.8,A)
    }
   }
   pieces((a,u)=>{
     const theta=T*(a.r+.5*u),m=cord(theta),w=sin(PI*u);
     const h=sm(u/.4),f=1-sm((u-.58)/.42);
     return [(a.x*(1-h)+m[0]*h)*f,(a.y*(1-h)+m[1]*h)*f,w*PI*cos(theta)]
   });orb()
  }

  function signal(){
    // A circular impression peeled apart along individual scan lines, exposing its red registration layer.
    const ang=dir*(.16+.44*tr(4)+.1*sin(phase)),R0=333*B;
    if(A>.001){
     c.save();c.rotate(ang);
     const n=63,w=R0*2/n,ampl=52+61*tr(1);
     for(let j=0;j<n;j++){
       const y=(j+.5)*w-R0,l=sqrt(max(0,R0*R0-y*y));
       const split=sin(.7*j+phase*4.8),x=ampl*(split*.3+.82*sin(.072*j+phase*3.21))*(.1+.9*r(j+147));
       const gap=10+47*abs(cos(phase*1.2+j*.23))*B;
       const head=l*(.43+.57*tr(j+3)),q=x+gap*(split>0?1:-1)*1.05;
       const move=(r(j+91)-.5)*110*L;
       line([[q-head+move,y+w*.29],[q+l+move,y+w*.29]],R,w*.87,A);
       line([[x-l,y],[x+l,y]],K,w*(.56+.38*sin(.043*j+phase*.57)**2),A);
       const slit=sin(phase*1.31+j*.098)*l*.6;
       line([[x+slit-21,y],[x+slit+29,y]],I,w*.66,.97*A);
       if(j%3===1)line([[x+l+23,y],[x+l+max(29,151*r(j+117)),y]],j%4?K:R,w*.61,A);
       if(j%5===3)line([[x-l-45,y],[x-l-131,y]],K,1.6,A)
     }
     for(let j=0;j<2;j++){
      let y=(j?1:-1)*R0*1.26;
      line([[-288*B,y],[288*B,y]],K,1.7,A);
      for(let k=-23;k<=23;k++){
       let q=k*12*B,b=(j?1:-1)*(14+54*pow(sin(k*1.83+t*2.7),8));
       line([[q,y],[q,y+b]],k%9===0?R:K,2.5+6*r(1111+k),A)
      }
     }
     c.restore()
    }
    pieces((a,u)=>{
      const w=sin(PI*u),dx=cos(ang),dy=sin(ang),d=(r(a.k+251)>.5?1:-1)*(116+134*r(a.k+10));
      const l=sm(u),m=sin(4*PI*l)*w;
      return [a.x*(1-l)+d*dx*m,a.y*(1-l)+d*dy*m,ang*w+.17*m]
    });orb()
  }

  function iris(){
    const drive=dir*(t*.66+.72*sm((p-.48)/.24)),blades=8+floor(5*tr(4)),rad=405*(.16+.84*B);
    if(A>.003){
     const delta=T/blades,throat=rad*(.13+.27*sm((p-.3)/.22)+.39*sm((p-.58)/.19));
     dot(0,0,rad,K,A);arc(rad+37,K,2.2,A);
     for(let k=0;k<120;k++){
       let a=k*T/120-drive*.4;
       line([xy(a,rad+10),xy(a,rad+(k%10===0?35:k%5===0?24:17))],k%30===0?R:K,k%10===0?6:1.8,A)
     }
     const sweep=dir*(.51+.49*sin(p*PI));
     for(let i=0;i<blades;i++){
       const a=delta*i+drive,helical=(q,z)=>xy(a+delta*z+sweep*(1-q),mix(throat,rad-19,q));
       let hot=i===0||i===blades-3;
       const face=plot(16,q=>helical(q,.03)).concat(plot(9,v=>helical(1,.03+.94*v))).concat(plot(16,q=>helical(1-q,.97))).concat(plot(6,q=>helical(0,.97-.94*q)));
       poly(face,hot?R:I,A,K,2.85);
       for(let j=0;j<12;j++){
          const w=j/12;
          line(plot(9,q=>helical(q,.07+.8*w)),K,.9+6*w*w,A)
       }
       let d=helical(.92,.36);dot(...d,12,K,A);dot(...d,8,I,A);
       const q=xy(a-.5,6);line([[d[0]+q[0],d[1]+q[1]],[d[0]-q[0],d[1]-q[1]]],K,2,A)
     }
     dot(0,0,throat-3,I,A);arc(throat-10,K,2,A);
     for(let j=0;j<4;j++){
       const a=j*PI*.5-drive,rr=rad+57;
       arc(rr,j===3?R:K,8,A,a,a+.83);dot(...xy(a+1.04,rr),7,j===3?R:K,A)
     }
    }
    pieces((a,u)=>{
      const v=atan2(a.y,a.x),spacing=T/blades;
      const lane=round((v-1.65*dir)/spacing)*spacing+drive;
      const h=sm(u/.44),angle=mix(v,lane,h)+dir*(.4*sm(u/.65)+1.32*sm((u-.44)/.56));
      const radius=mix(hypot(a.x,a.y),rad*.86,h)*(1-sm((u-.38)/.62));
      return [radius*cos(angle),radius*sin(angle),angle-v]
    });orb()
  }

  function resonance(){
   const theta=.31*dir+.13*wind+.15*sin(phase),W=3+floor(3*tr(8)),rot=(x,y)=>[x*cos(theta)-y*sin(theta),x*sin(theta)+y*cos(theta)];
   if(A>.001){
     c.save();c.rotate(theta);
     line([[0,-594*L],[0,594*L]],K,1.73,A);
     for(let i=-W;i<=W;i++){
       const q=i/W,angle=q*2.7+phase,alt=sin(angle*1.3),delta=sin(phase*1.61+q*2.4);
       let radius=(310+72*alt-51*q*q)*B,tilt=.24+.19*.5*(1+cos(angle*1.54)),y=q*399*B,x=71*delta*B;
       const color=i===1-W||i===W-2?R:K;
       if(radius<1)continue;
       c.save();c.translate(x,y);c.rotate(.1*sin(angle));c.scale(1,tilt);
       dot(0,15*B,radius,color,A);dot(0,0,radius,I,A);arc(radius,K,3,A);
       const count=26;
       for(let k=1;k<count;k++)arc(radius*k/count,color,radius/count*(.42+.49*sin(k*.065+1.36)),A);
       let ang=dir*2.8*t+q*3.11;
       arc(radius*.9,I,12,A,ang,ang+.3);
       dot(0,0,radius*.19,color===R?K:I,A);arc(radius*.19,K,3,A);dot(0,0,8,color===R?I:K,A);
       dot(...xy(ang,.64*radius),11,color===R?K:R,A);c.restore()
     }
     c.restore()
   }
   pieces((a,u)=>{
     let h=sm(u/.42),l=1-sm((u-.54)/.46),row=(a.k%(W*2+1)-W)/W;
     const phi=dir*(u*8+T*r(431+a.k)),radius=342*(1-.2*row*row);
     const [x,y]=rot(cos(phi)*radius,398*row+sin(phi)*radius*.3);
     return [mix(a.x,x,h)*l,mix(a.y,y,h)*l,theta*h+sin(phi)*h*.72]
   });orb()
  }
  function migration(){
   // A valley fold, a mountain fold and a long jointed neck. The wings change
   // foreshortening with the phase of the beat while the body banks.
   function crane(x,y,scale,yaw,beat,col,a){
     if(a<.01||scale<.025)return;
     c.save();c.translate(x,y);c.rotate(yaw);c.scale(scale,scale);
     const key=sin(beat),stroke=3.2,back=[-71+51*key,-94-65*cos(beat)],fore=[-130-32*key,87+87*cos(beat+.35)];
     const tip=[131,-107],beak=[160,-88],under=[116,-89],neck=[49,3],root=[-44,2],wing=[13,-19],hull=[18,28];
     const face=(points,color)=>poly(points,color,a,K,stroke);
     face([root,back,wing],I);face([back,wing,[42,-3]],col);
     face([[-158,-31],[-23,-1],[-56,16]],col);
     face([[-158,-31],[-42,2],[-31,-21]],I);
     face([neck,tip,under,[50,26]],I);
     face([under,tip,beak],col);face([wing,tip,neck],col);
     face([[-56,16],wing,neck,hull],I);
     face([hull,neck,[50,26]],K);
     face([[-55,11],fore,wing],I);
     face([fore,wing,hull],col);
     if(scale>.25){
       for(let i=1;i<11;i++){
         const k=i/12;
         line([vec([-55,11],wing,k),vec([-55,11],fore,k)],K,stroke*.79,a);
         line([vec(back,wing,k),vec(back,root,k)],K,stroke*.65,a)
       }
     }
     c.restore()
   }
   if(A>.001){
    const x0=sin(g)*114,th=phase*.55;
    for(let j=0;j<4;j++){
      const shift=.012*j;
      line(plot(57,v=>[(94+j*17)*cos(T*v+th*2)+x0*(1-v),(-644+1288*v)*L]),j===0?R:K,1.3,.49*A)
    }
    const flock=[];
    for(let i=0;i<21;i++){
      let q=frac(r(i+88)-t*(.11+.032*r(i+16))),h=sin(q*PI),v=q*T*1.5+th;
      const w=262+171*r(i+1),x=w*cos(v)*B,y=(q*1300-650)*B;
      const z=sin(v),s=(.11+.28*(z+1)/2)*(.51+.56*r(i+47))*h*B;
      flock.push({z,x,y,i,q,s});
    }
    flock.sort((a,b)=>a.z-b.z);
    for(const k of flock)crane(k.x,k.y,k.s,-1.1+.81*sin(k.i+phase),t*5.1+k.i*1.9,k.i%5===0?R:K,A*sm(sin(k.q*PI)*4));
    crane(-53*B,(109-925*(p-.42))*B,2.47*B,-.31+.18*sin(phase),t*3.79+g,R,A)
   }
   pieces((a,u)=>{
      const j=a.k,rise=1-sm((u-.43)/.57),h=sm(u/.39);
      let x=383*cos(j*.97+u*2*PI+phase),y=mix(389,-480,u)+112*sin(j+phase);
      return [mix(a.x,x,h)*rise,mix(a.y,y,h)*rise,-1.08*h+.5*h*cos(j+u*T)]
   });orb()
  }
 }
})();


// Archive · Six machines for the last move. All paths and ornamental marks are
// evaluated in solve time. Rewinding the page gives the same sky, down to the last ember.
const final1=(()=>{
 const {PI,abs,sin,cos,atan2,hypot,max,min,pow,exp,sqrt,floor}=Math,T=PI*2;
 const {clamp,mix,rand,ease}=Measures,q=(x,a,b)=>ease((x-a)/(b-a));
 const ivory='#fff9df',lemon='#ffe699',gold='#ffbb58',brass='#cc7432',rose='#ffc3b0',ruby='#e73113',flame='#ff681d',coal='#120e0c',night='#0a070d',plum='#b42c61',violet='#997dff',blue='#88ceff';
 const pol=(a,r)=>[r*cos(a),r*sin(a)],lerp=(A,B,h)=>[mix(A[0],B[0],h),mix(A[1],B[1],h)];
 const frac=x=>x-floor(x);
 return function(c,E){
   const {kind,p,t,seed,trace,last,intensity,weather,wind}=E;
   const R=i=>rand(seed,i),ph=R(229)*T,sign=R(278)<.5?1:-1,m=sign*t;
   const tr=i=>trace[(i+24)%12],hot=.82+.15*intensity+.07*cos(weather*1.43),bright=q(p,.055,.33)*q(p,.918,.637);
   const open=q(p,.087,.458),gather=q(p,.652,.907),wave=hot*bright;
   const angle=atan2(last[1],last[0]),flare=q(p,.06,.2)*q(p,.56,.24);
   function fill(col,a=1){if(a<.004)return;c.fillStyle=col;c.globalAlpha=clamp(a);c.fill()}
   function stroke(col,w,a=1){if(a<.004||w<.04)return;c.strokeStyle=col;c.lineWidth=w;c.globalAlpha=clamp(a);c.stroke()}
   function dot(x,y,r,col,a=1){if(r<.1||a<.004)return;c.beginPath();c.arc(x,y,r,0,T);fill(col,a)}
   function ring(x,y,r,col,w,a=1,start=0,end=T){if(r<.1||a<.004)return;c.beginPath();c.arc(x,y,r,start,end);stroke(col,w,a)}
   function path(pts,loop=false){c.beginPath();for(let i=0;i<pts.length;i+=2)i?c.lineTo(pts[i],pts[i+1]):c.moveTo(pts[i],pts[i+1]);if(loop)c.closePath()}
   function line(pts,col,w,a=1){if(a<.004)return;path(pts);stroke(col,w,a)}
   function poly(pts,col,a=1,out=0,w=2,oa=1){path(pts,true);fill(col,a);if(out)stroke(out,w,oa)}
   function curve(n,fn,close=false){c.beginPath();for(let i=0;i<=n;i++){let [x,y]=fn(i/n,i);i?c.lineTo(x,y):c.moveTo(x,y)}if(close)c.closePath()}
   function grad(x,y,X,Y,...colors){let g=c.createLinearGradient(x,y,X,Y);colors.forEach((co,i)=>g.addColorStop(i/(colors.length-1),co));return g}
   function metal(x,y,X,Y){return grad(x,y,X,Y,'#753419','#ffc556','#904318','#fff3a8','#c67423','#542514','#f1aa44')}
   function mist(x,y,w,color,alpha,v=1,r=0){
      if(w<1||alpha<.005)return;
      c.save();c.translate(x,y);if(r)c.rotate(r);if(v!==1)c.scale(1,v);
      let g=c.createRadialGradient(0,0,0,0,0,w);
      g.addColorStop(0,color);g.addColorStop(.19,color+'92');g.addColorStop(.52,color+'29');g.addColorStop(1,color+'00');
      c.globalAlpha=clamp(alpha);c.fillStyle=g;c.fillRect(-w,-w,w*2,w*2);c.restore()
   }
   function glint(x,y,w,a,theta=0,col=gold){
     if(a<.012||w<1)return;
     mist(x,y,1.55*w,col,.68*a);
     mist(x,y,1.27*w,ivory,.99*a,.048,theta);
     mist(x,y,.72*w,lemon,.9*a,.065,theta+PI/2);
     dot(x,y,1.5+.061*w,ivory,a)
   }
   function ticks(r,n,rot,width,col,a,div=5){
     for(let big of [false,true]){
       c.beginPath();
       for(let i=0;i<n;i++){
         if((i%div===0)!==big)continue;
         let th=i*T/n+rot,lo=r-(big?width:.41*width);
         c.moveTo(lo*cos(th),lo*sin(th));c.lineTo(r*cos(th),r*sin(th));
       }stroke(big?lemon:col,big?3.1:1.6,a*(big?1:.83))
     }
   }
   function brasswork(){
     const A=bright,b=.59+.41*open-.36*gather,phi=.45*ph+m*.142;
     c.save();c.rotate(phi);c.scale(b,b);
     mist(0,0,563,'#faa232',A*.21);
     const M=metal(-377,-312,311,443);
     function wheel(x,y,r,n,rot,h,k){
       c.save();c.translate(x,y);c.rotate(rot);
       const face=metal(-r,0,r,r*.35);
       curve(n*4,(v,i)=>pol(v*T,r-(i%4<2?0:r*.096)),true);
       fill(coal,h*.91);stroke(face,4.1,h);
       for(let k of [.79,.86,.44,.38])ring(0,0,k*r,k>.8?lemon:brass,k>.8?1.5:3.1,h*.85);
       ticks(r*.75,n*2,0,r*.12,gold,h*.8,4);
       for(let l=0;l<6;l++){
         c.rotate(T/6);
         line([0,.4*r,0,.85*r],gold,6,h*.72);
         line([2,.4*r,2,.85*r],lemon,1.85,h);
         dot(0,.58*r,3.7,coal,h);
       }
       dot(0,0,.34*r,face,h);dot(0,0,.26*r,'#240e11',h);
       const gem=c.createRadialGradient(-.095*r,-.076*r,0,0,0,r*.234);
       gem.addColorStop(0,ivory);gem.addColorStop(.2,k%2?lemon:'#ff8052');gem.addColorStop(.66,k%2?'#a95121':'#941e0d');gem.addColorStop(1,coal);
       dot(0,0,.23*r,gem,h);ring(0,0,.223*r,lemon,1.5,.68*h);
       line([0,0,.26*r,-.61*r],lemon,2.4,h);c.restore()
     }
     for(let [r,w] of [[465,1.6],[439,4],[427,12],[414,3],[388,2],[369,2],[300,3],[248,1.4]])ring(0,0,r,M,w,A);
     ticks(451,192,0,18,gold,A,8);ticks(410,120,-phi,23,brass,A,5);
     const n=R(75)<.54?8:9;
     for(let i=0;i<n;i++){
       let a=i*T/n,r=294+sin(t+tr(i))*(1-open)*184,theta=ph+m*.62+i*.39;
       let B=A*q(p,.1+.077*tr(i),.32+.094*tr(i));
       c.save();c.rotate(a);
       poly([0,-469,-15,-427,0,-398,15,-427],M,B,lemon,1.6,B);
       wheel(0,-r,101,22,theta,B,i);
       c.rotate(PI/n);wheel(0,-r-49,46,13,-2.1*theta,B,i+1);c.restore()
     }
     ring(0,0,183,M,14,A);ticks(174,84,m*.26,16,gold,A,7);
     ring(0,0,156,lemon,1.8,A);
     for(let k=0;k<2;k++){
       c.save();c.rotate(m*(k?.64:-.24)+k*PI*.28+ph);
       let len=k?316:475;
       poly([-14,91,-6,-len*.82,-17,-len*.86,0,-len,17,-len*.86,6,-len*.82,14,91,0,137],M,A,lemon,1.7,A);
       line([0,105,0,-len*.92],coal,2.1,A);
       glint(0,-len,37,A,0);
       c.restore()
     }
     c.restore()
   }
   function eclipse(){
     let a=wave,e=q(p,.13,.51)*q(p,.87,.6),R0=82+179*open-99*gather;
     let th=angle+m*.147,diamond=th+PI+sin(2*t)*.26;
     c.save();c.globalCompositeOperation='screen';
     mist(0,0,R0*2.45,flame,a*.88);mist(0,0,R0*1.65,ruby,a);
     for(let k=0;k<215;k++){
       let u=R(329+k)*T+m*.038,mag=(.76+.23*sin(u*8+ph))*R(k+453)**2,rad=R0+16+(119+145*e)*mag;
       line([...pol(u,R0-16),...pol(u+wind*.022,rad)],k%4?gold:ivory,.9+4*mag,.69*a*(1-mag*.74));
     }
     for(let k=0;k<12;k++){
       let u=TA(k),v=tr(k),span=.18+.29*v,base=1.05+.23*sin(t*2.18+k),h=(52+125*v)*base*e;
       mist(...pol(u,R0),79+v*124,flame,.74*a);
       for(let j=0;j<7;j++){
         let z=j/7;
         curve(28,l=>{
           let b=sin(PI*l),rip=3*sin(30*l+k+z*3-t*3)+6*sin(9*l+k+t*1.5);
           return pol(u+l*span+z*.04+.021*sin(7*l+z+t)+.029*wind*b,R0-7+b*(h*(1-z*.8)+rip))
         });stroke(ruby,11,.34*a);stroke(j%3?flame:lemon,2.8-j*.13,.74*a)
       }
     }
     function TA(k){return th+k*T/12+.21*R(377+k)}
     dot(0,0,R0+4,ivory,a);
     ring(0,0,R0+2,lemon,19,.97*a);
     c.globalCompositeOperation='source-over';
     // The occulting body drifts across the sun, leaving a bead of light at the limb.
     let h=1-e;
     let dx=R0*(.055+h*.47)*cos(diamond+PI),dy=R0*(.055+h*.47)*sin(diamond+PI);
     dot(dx,dy,R0*(1.032-h*.18),night,bright);
     ring(dx,dy,R0*1.03,gold,1.5,bright*.73);
     c.globalCompositeOperation='screen';
     glint(...pol(diamond,R0+3),199,a,diamond+PI/2);
     glint(...pol(diamond-.17,R0),88,a*.75,diamond+PI/2);
     c.restore()
   }
   function lance(){
     const w=bright,sw=q(p,.03,.49),drop=(1-sw)*-942+gather*388,spread=.21+.79*open-.64*gather;
     const M=metal(-230,-500,190,421),H=-225+drop;
     c.save();c.globalCompositeOperation='screen';
     mist(0,0,708,gold,w*.73,.14,PI*.5);
     mist(0,H,532,flame,w,.12);
     for(let i=0;i<96;i++){
       let l=frac(R(i+456)+t*(.4+.38*R(i))),y=1360*(l-.5),x=(R(i+790)-.5)*884*(.3+sin(l*PI)*.77);
       line([x,y-75*l,x+wind*2,y],i%3?gold:ivory,1.15+2*R(i),sin(PI*l)*w*.57)
     }
     c.restore();
     for(let d of [-1,1]){
       c.save();c.translate(0,H);c.scale(d*spread,1);c.rotate(.56*(1-open)+.36*gather);
       // Overlapping gold feather vanes with a faceted enamel edge.
       for(let k=20;k>=0;k--){
         let f=k/20,ox=46+25*f,oy=12+f*98,ex=492-258*f*f,ey=-270+615*f+27*sin(4*f+t);
         let mat=grad(ox,oy,ex,ey,'#58200e','#f39532','#ffe8a4','#fff5cc');
         c.beginPath();c.moveTo(ox,oy);c.bezierCurveTo(139,25+f*74,315-f*181,ey+180,ex,ey);c.quadraticCurveTo(ex-148+52*f,ey+60,ox,oy-25);
         fill(mat,w*(1-f*.39));stroke(brass,2.7,w);
         c.beginPath();c.moveTo(ox,oy);c.quadraticCurveTo(142+f*15,81+f*74,ex,ey);stroke(lemon,1.74,w);
         if(k%5===0)glint(ex,ey,31,w*.75)
       }
       c.restore()
     }
     c.save();c.translate(0,drop);
     const shade=grad(-69,0,69,0,brass,'#ffc661',ivory,'#904121','#f0ae35');
     poly([0,613,-64,188,-41,-75,-72,-177,0,-225,72,-177,41,-75,64,188],shade,w,ivory,3,w);
     poly([0,603,-49,182,-26,-78,-44,-167,0,-121],ivory,w*.76);
     poly([0,537,34,152,9,-89,0,-128],coal,.46*w);
     line([0,-169,0,602],ivory,5,w);
     for(let k=0;k<10;k++){
       let y=-60+40*k,l=14-1.19*k;poly([0,y-l,-l,y,0,y+l,l,y],brass,.9*w,lemon,1.5,w)
     }
     poly([-19,-509,-30,-282,0,-226,30,-282,19,-509],M,w,lemon,2.5,w);
     for(let j=0;j<11;j++)line([-21,-492+18*j,21,-506+18*j],lemon,4,w*.91);
     poly([0,-632,-46,-525,0,-472,46,-525],M,w,lemon,2,w);
     poly([0,-583,-23,-528,0,-498,23,-528],ruby,w,lemon,2,w);glint(0,-533,59,w);
     poly([-356,-183,-288,-252,-56,-222,0,-329,56,-222,288,-252,356,-183,78,-187,0,-118,-78,-187],M,w,lemon,3,w);
     ring(0,-220,54,lemon,5,w);dot(0,-220,43,'#5e170b',w);dot(0,-220,29,flame,w);
     glint(0,-220,164,w);glint(0,598,87,w);c.restore()
   }

   function galaxy(){
     const w=wave,z=1-.37*(1-open)-.45*gather,H=3+floor(R(42)*2.75);
     c.save();c.rotate(-.75+.34*wind+.19*sin(m*.54));c.scale(z,z*.66);
     c.globalCompositeOperation='screen';
     mist(0,0,649,'#d45622',.47*w);
     mist(0,0,434,lemon,.88*w);
     const at=(u,v,j)=>{let a=ph+j*T/H+u*5.93/(1+.26*u)+m*(.25+.87*(1-u)**2)+v*.116*(1+.27*sin(14*u+ph+j));
       let r=53+555*u+34*v+15*sin(u*10+j+v+.74*t);return pol(a,r)};
     for(let j=0;j<H;j++){
       let color=[violet,'#ffa55b','#fcb5bd',blue][(j+weather)%4];
       for(let k=0;k<27;k++){
         let u=k/26,v=.72*sin(k+j);
         mist(...at(u,v,j),107+67*R(850+k),u<.4?gold:color,w*.28*min(1,5*(1-u)));
       }
       for(let k=0;k<10;k++){
         let h=R(788+j*16+k)*2-1;
         curve(85,u=>at(u*(.9+.12*h),h+.19*sin(54*u+h+t),j));
         stroke(color,5.23-k*.32,.14*w);stroke(k%3?color:lemon,1.58,w*.31)
       }
       for(let i=0;i<308;i++){
         let k=438*j+i,th=R(k+526),off=(R(k+1400)+R(k+2850)+R(k+5200)-1.5)*2.35,a=R(k+7624),r=.84+3.35*a*a;
         let [x,y]=at(th,off,j);
         const luminous=w*min(1,(1-th)*7)*(.44+.42*a+.12*sin(i+t*2));
         dot(x,y+off*7,r,i%3?color:ivory,luminous);
         if(a>.98)glint(x,y,15+19*th,luminous*1.5,m*.1,color)
       }
     }
     c.restore()
   }
   function nursery(){
     const a=wave,h=.21+.79*open-.34*gather,tilt=.22*wind+.13*sin(m*.37);
     c.save();c.rotate(tilt);c.scale(h,h);c.globalCompositeOperation='screen';
     for(let j of [-1,1]){
       c.save();c.scale(j,j);
       const point=(u,v,k)=>{
         let f=sin(u*PI),w=(76*u+305*f**1.27+99*sin(PI*2*u)**2+34*cos(4*u+t)*u)*v;
         let l=ph+v*3.91+u*7.41-m*.67;
         let x=w+u*(30*sin(l*2)+23*cos(23*u+v*7+m)+27*cos(l))+.17*j*w*cos(l);
         let y=636*u+f*(16*cos(18*u+v*6+t)+97*cos(l)+48*sin(13*v+u*3+t*1.05))-.27*abs(w);
         return [x,y]
       };
       for(let i=0;i<47;i++){
         let u=.96*R(i+399),v=2*R(i+201)-1;
         const col=abs(v)>.73?flame:abs(v)>.39?plum:violet;
         mist(...point(u,v,0),85+128*R(i+944),col,.54*a*(.55+.45*sin(PI*u)),.68,u*PI)
       }
       for(let k=0;k<52;k++){
         let v=-1+2*k/51,u0=.21*R(k),u1=.66+.31*R(k+733),col=abs(v)>.76?lemon:abs(v)>.46?rose:k%2?blue:violet;
         curve(52,u=>point(mix(u0,u1,u),v,k));
         if(k%3===0)stroke(abs(v)>.55?flame:violet,15,a*.15);
         stroke(col,1.16+1.93*R(32+k),a*(.14+.45*(k%4===0?1:.11)));
       }
       for(let i=0;i<242;i++){
         let u=frac(R(i+843)+.13*t),v=R(i+675)*2-1;let [x,y]=point(u,v,i);
         dot(x+v*R(441+i)*53,y,1.15+2*R(i),i%5?rose:ivory,sin(u*PI)*a);
         if(i%21===0)glint(x,y,19+17*u,sin(u*PI)*a,0,i%2?blue:lemon)
       }
       mist(0,292,313,blue,a*.87,.089,PI*.5);mist(0,332,326,ivory,a*.94,.019,PI*.5);
       c.restore()
     }
     c.scale(1,.246);for(let k=0;k<14;k++){
        const h=frac(k/14+t*.34);ring(0,0,426*h,lemon,8,a*.52*sin(PI*h))
     }c.restore()
   }
   function vault(){
     const a=bright,w=.39+.61*open-.34*gather,z=.3*(1-w)*wind+.032*sin(t);
     c.save();c.rotate(z);c.scale(w,w);
     const M=metal(-455,-644,316,487);
     mist(0,-136,528,'#261858',a*.7);
     function arch(x,y,width,h,col,l){
       c.beginPath();c.moveTo(x-width,y);c.lineTo(x-width,y-h+width*1.46);c.quadraticCurveTo(x-width,y-h+.55*width,x,y-h);
       c.quadraticCurveTo(x+width,y-h+.55*width,x+width,y-h+1.46*width);c.lineTo(x+width,y);stroke(col,l,a)
     }
     for(let i=0;i<5;i++)arch(0,402,427-14*i,1056-i*22,i%2?M:lemon,i%2?9:1.86);
     const spacing=852/9;
     for(let d of [-1,1]){
       for(let i=0;i<5;i++){
         const y=345-i*93,x=d*398;
         poly([x-17,y,x,y-44,x+17,y,x,y+42],M,a,lemon,1.6,a);
         dot(x,y,9,coal,a);dot(x,y,4.5,lemon,a)
       }
       for(let j=0;j<4;j++)line([d*(371-j*11),390,d*(371-j*11),-21],M,4,a*.88);
       arch(d*303,398,47,435,M,6)
     }
     for(let i=0;i<11;i++){
       const y=393+16*i+1.02*i*i,v=234+i*26;
       let g=grad(-v,y,v,y,coal,gold,ivory,gold,coal);
       line([-v,y,v,y],g,3.6,a*.84);
       line([-v,y+6,v,y+6],g,7,a*.19)
     }
     c.save();c.translate(0,-177);c.rotate(m*.28+ph);
     for(let i of [279,264,258,221,138,111,82])ring(0,0,i,M,i===264?8:2.7,a);
     ticks(252,120,0,21,gold,.87*a);
     const n=12;
     for(let i=0;i<n;i++){
       c.rotate(T/n);
       c.beginPath();c.moveTo(0,63);c.bezierCurveTo(-26,84,-87,139,0,223);c.bezierCurveTo(87,139,26,84,0,63);
       fill(i%2?'#561b2c':'#19233e',a*.91);stroke(M,6,a);stroke(lemon,1.7,a);
       poly([0,76,-21,137,0,203,21,137],i%2?ruby:blue,a*.51,lemon,2,a);
       ring(0,137,12,lemon,2,a);dot(0,137,6,lemon,a);
       mist(0,148,64,i%2?ruby:blue,a*.47);glint(0,260,20,a,ph)
     }
     c.restore();
     for(let d of [-1,1]){
       let last=[d*405,341];
       for(let i=0;i<9;i++){
         let at=[d*(214+116*tr(i+(d<0?3:0))+27*cos(t+i)),332-i*72+16*sin(i+t)];
         line(last.concat(at),lemon,1.3,a*.72);glint(...at,20+26*R(i+178),a,ph);last=at
       }
     }
     glint(0,-626,62,a);mist(0,142,492,gold,a*.53,.62,PI*.5);
     c.restore()
   }
   const trajectory=(a,u)=>{
      const {x,y,i,r,k}=a,d=rand(a.seed,37),l=rand(a.seed,98),f=ease(u),theta=atan2(y,x),rr=hypot(x,y),arc=sin(PI*u);
      let X,Y,rot;
      if(kind===0){
        let h=q(u,0,.43),radius=mix(rr,298+54*sin(15*r),h)*(1-q(u,.43,1));
        [X,Y]=pol(theta+sign*(.74*q(u,0,.18)+1.56*q(u,.18,.39)+2.65*q(u,.42,.85)),radius);
        rot=m*0+sign*(1.57*q(u,0,.27)+3.14*q(u,.35,.81));
      }else if(kind===1){
        let rad=mix(rr,310+64*l,q(u,0,.27))*(1-q(u,.63,1));
        [X,Y]=pol(theta+sign*(u**1.45)*(2.2+2.26*d),rad);
        rot=f*sign*4.21;
      }else if(kind===2){
        let h=q(u,.03,.47),side=x===0?(k%2?1:-1):Math.sign(x);
        X=mix(x,side*(370-251*r),h)*(1-q(u,.48,.91));
        Y=mix(y,-390+740*r,h)*(1-q(u,.48,1))+204*arc*sin(u*PI*2.42);
        rot=side*(.92*h+3*q(u,.54,.92));
      }else if(kind===3){
        let rad=rr*(1-f)+147*arc;
        [X,Y]=pol(theta+sign*(u**1.48)*(7.64+3.34*d),rad);
        Y*=1-.48*arc;rot=sign*(5+2*d)*f
      }else if(kind===4){
        let dir=k%2===0?1:-1;
        X=x*(1-f)+264*sin(ph+d*6+u*5)*arc;
        Y=y*(1-q(u,0,.43))+dir*(414+195*l)*arc;
        rot=dir*f*(3.28+2.9*l);
      }else{
        let h=q(u,0,.37),Y0=396-790*r;
        X=mix(x,(k%2?1:-1)*(284-92*abs(r-.5)),h)*(1-q(u,.51,1));
        Y=mix(y,Y0,h)*(1-q(u,.4,1))-91*arc;
        rot=sign*f*PI*.94
      }
      return [X,Y,rot]
   };
   c.save();c.globalAlpha=1;c.lineJoin='round';c.lineCap='round';
   if(bright>.001){
     mist(...last,226,flame,.7*flare);
     for(let i=0;i<100;i++){
       let u=frac(R(153+i)+t*.196),r=119+451*u,th=angle+R(i+712)*T+m*.16;
       let [x,y]=pol(th,r);
       dot(x,y*1.21,.85+2.14*R(675+i),i%4?lemon:rose,wave*sin(u*PI)*.76);
     }
     [brasswork,eclipse,lance,galaxy,nursery,vault][kind]()
   }
   c.restore();
   E.orb();
   E.pieces(a=>{
     const u=clamp(a.u);
     if(u<=0)return [a.x,a.y,0,1,1];if(u>=1)return [0,0,0,0,0];
     const [x,y,rot]=trajectory(a,u),appear=q(u,.01,.17)*q(u,.94,.61),color=kind===4&&a.i%2?blue:kind===5?lemon:gold;
     if(appear>.006){
       c.save();c.globalCompositeOperation='screen';
       curve(10,q=>trajectory(a,max(0,u-(1-q)*.096)));
       stroke(color,5.2,.22*appear);stroke(lemon,1.4,.81*appear);
       if(a.k%3===0)glint(x,y,26,appear,rot,color);else dot(x,y,3,ivory,.87*appear);
       c.restore()
     }
     let size=(1-.71*q(u,0,.39))*(1-q(u,.41,.98));
     let alpha=q(u,.87,.34);
     return [x,y,rot,size,alpha]
   })
 }
})();



// Six painted journeys. All splashes, branch angles and silhouettes are born from the solve.
const final2=(()=>{
 const {PI,sin,cos,min,max,hypot,abs,atan2,floor,sqrt,pow,exp}=Math,T=2*PI;
 const sat=x=>max(0,min(1,x)),sm=x=>(x=sat(x),x*x*(3-2*x)),fr=x=>x-floor(x),mix=(a,b,v)=>a+(b-a)*v;
 const black='#131b1b',ink='#212420',jade='#1b5354',leaf='#557e75',gray='#858172',red='#af2b14',crim='#762113',ruby='#d13f1e',peach='#f3a46e',gold='#d89c42',rice='#fff8e4',sand='#ebd7ae',paper='#f5e6ce';
 return function(c,E){
  const {p,t,kind:j,trace,wind,seed,intensity}=E;
  const r=i=>Measures.rand(seed,34755+i),ph=T*r(1845),sg=r(70)>.5?-1:1;
  const open=sm((p-.084)/.357),shut=sm((p-.642)/.246),life=open*(1-shut);
  const turn=sin(ph+1.49*t),sway=wind*27+turn*21;
  let opacity=life;
  function pt(x,y){c.beginPath();c.moveTo(x,y)}
  const L=(...a)=>c.lineTo(...a),Q=(...a)=>c.quadraticCurveTo(...a),B=(...a)=>c.bezierCurveTo(...a);
  function fill(z,o=1){if(opacity*o<.001)return;c.globalAlpha=sat(opacity*o);c.fillStyle=z;c.fill()}
  function pen(z,w=1,o=1){if(opacity*o<.001||w<.06)return;c.globalAlpha=sat(opacity*o);c.strokeStyle=z;c.lineWidth=w;c.stroke()}
  function dot(x,y,a,b,w,z,o=1){if(a<=.01||b<=.01||o*opacity<.001)return;c.beginPath();c.ellipse(x,y,a,b,w,0,T);fill(z,o)}
  function linear(x,y,u,v,...cols){
    let g=c.createLinearGradient(x,y,u,v);cols.forEach((z,h)=>g.addColorStop(h/(cols.length-1),z));return g
  }
  function plume(x,y,u,v,X,Y,w,z,o=1){
    let d=hypot(X-x,Y-y)||1,k=(y-Y)*w/d,l=(X-x)*w/d;
    pt(x,y);Q(u+k,v+l,X,Y);Q(u-k,v-l,x,y);fill(z,o)
  }
  function curve(fn,n,lo=0,hi=1,append=false){
    for(let i=0;i<=n;i++){
       let a=fn(mix(lo,hi,i/n));
       if(i||append)L(a[0],a[1]);else pt(a[0],a[1])
    }
  }
  function circ(x,y,d,s,o=1,col=red){
    if(d<.1)return;
    curve(u=>{let a=T*u,v=d*(1+.004*cos(24*a+s)+.008*sin(17*a+s)+.012*sin(6*a-s));return [x+v*cos(a),y+v*sin(a)]},100);
    c.closePath();fill(linear(x,y-d,x,y+d,col,col+'a9'),o);
    for(let i=0;i<51;i++){
        let q=2*r(s+i*3+78)-1,l=d*sqrt(1-q*q),h=l*(2*r(s+i+100)-1),dx=min(l-h,d*.028*r(i+30));
        pt(x+h,y+q*d);L(x+h+dx,y+q*d-.7);pen(i%2?rice:crim,.6+2.3*r(i+44),.55*o)
    }
  }
  function bird(x,y,u,i){
     const w=cos(t*6.23+i);
     c.save();c.translate(x,y);c.scale(u,u);c.rotate(-.19);
     pt(-42,-13-21*w);B(-18,-9-24*w,-9,-8,0,-3);Q(14,-31*w-12,42,-25*w-8);
     Q(16,-21*w-4,6,5);L(-3,9);L(-12,5);Q(-17,-15*w,-42,-13-21*w);fill(ink,.93);c.restore()
  }
  function flock(x,y,m=6){
     for(let i=0;i<m;i++){
       const k=i*31+58;
       bird(x+(p-.53)*700+235*(r(k)-.5),y-i*44+117*r(k-2)+14*sin(t*2+i)-177*(p-.53),.32+.57*r(k+7),i)
     }
  }
  function drifting(count,color,rise=false){
    for(let i=0;i<count;i++){
       let k=i*55+66,h=fr(r(k)+t*(.10+.084*r(k+11))),uu=r(k+1),z=(.3+uu*.8)*(6+5*intensity)*sin(PI*h);
       let a=T*r(k+21)+4.13*t,x=(r(k+2)-.5)*880+sway+67*cos(.6*t+i),y=(h-.5)*1280*(rise?-1:1);
       dot(x,y,z,z*(.13+.46*abs(cos(a))),i+t*.4,color,.32+.59*uu)
    }
  }
  c.save();c.lineCap='round';c.lineJoin='round';
  function trajectory(a){
    const {u,i,x,y,k,r:l}=a;
    let h=sm(u),w=sin(h*PI),v=r(50+k*9),an=i*2.39996+ph,rot=0,X=x*(1-h),Y=y*(1-h);
    switch(j){
      case 0:{
        let side=x>0?1:-1;X+=side*w*(156+98*v);Y+=w*(-319+182*l+190*sin(h*PI*2+k*.23));rot=side*h*(3.9+v);break
      }
      case 1:{
        let a=sin(2.05*k+ph);X+=w*(128*a+85*cos(l*7-h*5));Y+=w*(-385+290*l+95*sin(4*h+l*10));rot=.55*w*a;break
      }
      case 2:{
        X+=w*(274*sin(3.75*l+ph)-123+58*sin(t+i));Y+=w*(375*cos(4*l+h*3)+26*sin(i));rot=h*T*(.2+v);break
      }
      case 3:{
        let a=3.7*h-.87+1.75*l+ph*.3;X+=(272*cos(a)+38)*w;Y+=w*(340*sin(a)-134);rot=-4.8*h;break
      }
      case 4:{
        let angle=atan2(y,x)+sg*h*(4.65+v),d=(1-h)*hypot(x,y)+w*(232+74*v);
        X=cos(angle)*d;Y=sin(angle)*d;rot=sg*h*7;break
      }
      case 5:{
        let side=k%2?-1:1;X+=side*w*(67+261*sin(PI*l)+55*v)*cos(.9*h+v);Y+=w*(-425+590*l+120*cos(an-h*4));rot=side*h*3.6;break
      }
    }
    return [X,Y,rot,(1-h)*(1-.33*sm(u/.48)),1-sm((u-.32)/.64)]
  }
  E.pieces(trajectory);
  c.save();
  if(j===0&&life>.002){
     const fly=sm((p-.17)/.64),h=sm((p-.15)/.39),a=(.88+.12*open)*(1-.38*shut);
     circ(-130+53*r(347),-246+54*turn,245*open,732,.92);
     for(let i=0;i<27;i++){
       let x=333*(2*r(i+72)-1)+42*sin(i+t*.4),y=-123+i*21+47*sin(i*2.8);
       plume(x-192,y,x-45,y+2,x+212,y-3,.7+8*r(i+46),i%4?rice:jade,.27)
     }
     flock(243,-270,5);
     c.save();c.translate(121-228*fly+12*wind,351-655*fly+26*sin(t*4.12));c.scale(a*sg,a);
     c.rotate(.067*sin(t*2+ph)+.10*turn);
     const wing=sin((p-.205)*13.7),z=.75+.28*sin((p-.20)*9.1);
     let A=[-159,41],V=[18,-125],F=[155,43],W=[-39,118];
     function face(z,...points){
       pt(...points[0]);for(let h=1;h<points.length;h++)L(...points[h]);c.closePath();fill(z);pen(ink,2.5,.91)
     }
     function fold(x,y,a,b,z=ink,w=1.5,o=.55){pt(x,y);L(a,b);pen(z,w,o)}
     function paperWing(side,tip,corner,root,shade){
       const [tx,ty]=tip,[ux,uy]=corner,[vx,vy]=root,crease=[tx*.26+vx*.74+86,ty*.26+vy*.74];
       face(shade,tip,corner,root);
       face(linear(tx,ty,ux,uy,rice,sand,side<0?gray:rice),tip,crease,root);
       face(side<0?ink:jade,corner,crease,root);
       for(let i=1;i<22;i++){
          let v=i/24,ex=mix(ux,vx,v),ey=mix(uy,vy,v);
          fold(tx,ty,ex,ey,side<0?rice:jade,i%5===0?2:1,.28)
       }
       face(crim,tip,[mix(tx,ux,.24),mix(ty,uy,.24)],[mix(tx,vx,.37),mix(ty,vy,.37)]);
       fold(tx,ty,crease[0],crease[1],gold,2.4,.9)
     }
     paperWing(-1,[116+194*wing,-56-434*z*h],[191,-54],[-111,4],leaf);
     let tip=[418,-134-54*turn];
     face(rice,[27,-21],tip,[124,60]);face(black,[36,-1],tip,[55,61]);
     face(black,A,V,F,W);face(linear(0,-130,0,113,rice,gray),A,V,[64,16],W);face(jade,W,F,[64,16]);face(sand,W,[-228,-52],A);
     let neck=[-274,-241+28*turn],head=[-333,-210+28*turn],bill=[-425,-80+26*turn];
     face(rice,A,neck,[-239,-211+28*turn],[17,21]);face(gray,A,neck,[-94,6]);
     face(black,neck,head,bill,[-251,-190+28*turn]);face(red,neck,head,[-277,-178+28*turn]);
     fold(-335,-208+28*turn,...bill,gold,2,.78);
     paperWing(1,[239+152*cos(t*2.2),121+344*h*(1-.37*wing)],[206,40],[-105,4],rice);
     c.restore();drifting(52,ruby)
  }
  if(j===1&&life>.002){
     let up=sm((p-.1)/.50),x0=sway+128*sg;
     circ(-x0,-320+76*(1-up),145*up,19,.86,ruby);
     for(let k=0;k<4;k++){
       let H=120+k*111,shift=231*(1-up)*(1+k*.33)+160*shut;
       let xh=-258*sg*cos(k*2.4+ph)+24*turn,N=161;
       let ridge=[];
       for(let i=0;i<=N;i++){
          let x=1030*(i/N-.5),u=x*.01+ph+k*5.43;
          let peak=365+105*r(k+145);
          let jag=sin(u*2.23)*59+sin(u*5.73)*39+sin(u*12.7)*19+sin(u*43.3)*9;
          let y=shift+H-146+44*sin(u*1.43)+jag-peak*exp(-abs(x-xh)*(.004+.002*r(k+177)))+pow(abs(x)/507,12)*194;
          ridge.push([x,y]);
       }
       let Z=[leaf,'#39746f',jade,black][k],q=.47+.14*k;
       pt(...ridge[0]);for(let i=1;i<=N;i++)L(...ridge[i]);L(515,H+shift+181);L(-515,H+shift+181);
       c.closePath();fill(linear(0,H+shift-562,0,H+shift+131,Z,Z,Z+'00'),q);
       for(let i=0;i<N;i++){
          let [x,y]=ridge[i],w=r(735+k*N+i),d=H+shift+118-y;
          let h=d*(.10+.64*w),k0=x-25+41*sin(i);
          if(h<1)continue;
          plume(x,y,k0,y+h*.21,k0+11*cos(i),y+h,1+4*r(i+k),i%6?black:rice,.3*q);
          if(i%4===1){pt(x,y);L(x-8,y+h*.5);L(x-15,y+h*.61);pen(ink,2,.36*q)}
          if(i%19===0&&k>0&&h>12){
            let u=18+45*w;pt(x,y-u);L(x-3,y+12);pen(ink,2.2,.81);
            for(let j=0;j<6;j++){let d=u*(.14+.024*j),Y=y-u+u*.142*j;
              plume(x-d,Y+3,x,Y-d,x+d,Y+5,5+j*.8,ink,.85)}
          }
       }
       for(let i=0;i<19;i++){
         let x=372*(2*r(307+k*22+i)-1)+28*turn,y=H-75+i*9+33*cos(t*.6+i+k)+shift;
         plume(x-184,y,x-112,y+11,x+225,y-3,6+12*r(i+767),rice,.39)
       }
     }
     flock(233*sg,-281,8);
     for(let k=0;k<42;k++){
        let x=(r(k+71)-.5)*630+11*sin(k+2*t),y=497+119*r(463+k);
        plume(x-93,y,x+44,y-2,x+115,y,1+3*r(k+480),k%5?jade:red,.46)
     }
  }
  if(j===2&&life>.002){
    const stage=sm((p-.082)/.51),wx=3*sin(t*1.4+ph)+5*wind;
    c.save();c.scale(sg,1);
    function flower(x,y,k,z){
       if(z<.025)return;
       const m=k*27,a=z*(14+18*r(m+2)),color=r(k+22)<.42?red:ruby;
       for(let i=0;i<5;i++){
          let h=.1*sin(k+t)+i*1.257+k*2.4,S=a*(.75+.45*r(k+43*i));
          dot(x+.53*a*cos(h),y+.53*a*sin(h),.61*S,.43*S,h,color,.84);
          dot(x+.56*a*cos(h),y+.56*a*sin(h),.4*S,.25*S,h,peach,.24)
       }
       dot(x,y,.24*a,.24*a,0,crim,.82);
       for(let i=0;i<7;i++){
          let h=k*.41+i*T/7,ex=x+.45*a*cos(h),ey=y+.45*a*sin(h);
          pt(x,y);L(ex,ey);pen(gold,1.23);dot(ex,ey,a*.061,a*.061,0,rice)
       }
    }
    function bough(x,y,angle,len,z,k,depth){
       let v=sm((stage-depth*.116)/.26);
       if(v<.01)return;
       let a=angle+.011*sin(t+k)+.006*wx;
       let h=cos(a),w=sin(a),ex=x+h*len*v,ey=y+w*len*v,off=(r(k+151)-.5)*len*.36;
       let mx=x+len*.55*v*h-w*off,my=y+len*.55*v*w+h*off;
       let d=v*z;
       pt(x+w*d*.52,y-h*d*.52);Q(mx+w*d*.44,my-h*d*.44,ex+w*d*.31,ey-h*d*.31);L(ex-w*d*.31,ey+h*d*.31);Q(mx-w*d*.44,my+h*d*.44,x-w*d*.52,y+h*d*.52);fill(ink);
       for(let i=0;i<4;i++){
         let b=(r(k+51*i)-.5)*d;
         pt(x+w*b,y-h*b);Q(mx+w*b,my-h*b,ex+w*b*.68,ey-h*b*.68);pen(i===3?rice:black,.63+.05*d,.36)
       }
       dot(ex,ey,d*.39,d*.38,a,black);
       if(depth<6){
          bough(ex,ey,angle+.55*(r(k+34)-.5),len*(.66+.24*r(k+11)),z*.59,k*3+1,depth+1);
          bough(ex,ey,angle+(k%2===0?-1:1)*(.34+.65*r(k+40)),len*(.66+.18*r(k+25)),z*.46,k*3+2,depth+1)
       }
       if(depth>3&&r(k+713)>.21){
         flower(ex,ey,k,sm((stage-depth*.125-r(k+2)*.12)/.17));
         if(r(k+224)>.56)flower(mx,my,k+3,.49*sm((stage-depth*.13)/.19))
       }
    }
    circ(227,-207,172*stage,84,.43,leaf);
    bough(-508,388,-1.05,294,55,16,0);
    bough(461,483,-2.18,196,28,27,0);
    c.restore();drifting(147,ruby);drifting(36,crim)
  }
  if(j===3&&life>.002){
    const g=sm((p-.105)/.388),chop=sin(3.5*t+ph);
    c.save();c.scale(-sg,1);circ(211,-205,129*g,52,.87);
    // The curling breaker is a swept bundle of striated ribbons.
    const crest=(u,k)=>{
      let h=u*PI*1.38,A=PI/2+h,r=501-242*u+13*chop;
      let thick=(48+213*sin(u*PI)**.81)*(.5+.5*g);
      let z=r+thick*(k-.5)+9*sin(15*u-t*2+k*5);
      return [34+cos(A)*z*.865+90*sin(u*PI)+56*(p-.5),-47+sin(A)*z*g+214*(1-g)]
    };
    let tip=.98*g;
    if(tip>.02){
      for(let i=0;i<33;i++){
        const k=i/33,edge=k+.033,jit=tip*(.94+.06*r(i+10));
        curve(u=>crest(u,k),49,0,jit);
        curve(u=>crest(u,edge),49,jit,0,true);
        fill(i%7===0?rice:i%4===0?black:i%3===0?leaf:jade,.94);
        curve(u=>crest(u,k),65,0,jit);
        pen(i%3===0?rice:ink,2.2,.85)
      }
      // Branching foam fingers peel away from the lip.
      for(let i=0;i<71;i++){
        let k=r(i*45),u=tip*(.82+.18*r(i*74+8)),[x,y]=crest(u,k),dx=24+65*r(i*83+7),dy=64*r(i+39);
        let w=4+21*r(i+221),ex=x+dx,ey=y+dy+47*cos(4*u-k);
        pt(x,y);B(x+53,y-5,ex+35,y-37,ex,ey);Q(ex+8,y-w,x-3,y+w);fill(rice);pen(jade,1.2,.71);
        let v=fr(r(i+60)+t*.42),d=1+7*r(i+8);
        dot(x+(42+v*93)*r(i+78),y-236*v*(1-v)-93*r(i+137),d*.76,d,i,leaf,.8)
      }
    }
    for(let l=0;l<4;l++){
       const h=268+l*58;
       let y=(x)=>h+38*sin(x*.009+l*.6+t*1.7)+18*sin(x*.019+t*3)-103*exp(-(((x-290)/140)**2))*g;
       curve(x=>[x,y(x)],89,-523,523);L(523,h+129);L(-523,h+129);fill(linear(0,h-45,0,h+129,l%2?jade:'#2b6574',ink+'00'));
       for(let j=0;j<12;j++){
          curve(x=>[x,y(x)+j*6+7*sin(j+x*.024+t)],91,-514,514);pen(j%4===0?rice:ink,1.2+j*.13,.73)
       }
    }
    c.restore()
  }
  if(j===4&&life>.001){
    let g=sm((p-.095)/.542),end=6.52*g;
    const pf=r(269)*1.62,outer=(u,d,s=1)=>{
      let a=sg*u+pf,v=u/6.52;
      let th=(53+31*sin(.84*u+.7)+14*sin(u*4))*(.2+.8*sm(1-v));
      let r=351+31*cos(1.7*u+ph)+11*sin(3*u+t)+3*sin(u*26)+d*th;
      return [s*cos(a)*r,s*sin(a)*r*1.07+31*cos(2*u)]
    };
    if(g>.005){
       for(let i=0;i<42;i++){
          const d=2*i/41-1,edge=end*(.90+.10*r(i+160)),left=1.39*max(0,shut-.5);
          curve(u=>outer(u,d+.04*sin(u*34+i)),82,left,edge);
          pen(i%8===0?jade:black,i%6?4+r(i+26)*5:1.4,.78+.22*sin(i))
       }
       for(let i=0;i<7;i++){
          curve(u=>outer(u,-1.32-i*.05,.85),68,.05,end*.97);
          pen(i%3?red:ruby,1.1+3*r(i+245),.37+.54*r(i+147))
       }
       for(let j=0;j<153;j++){
          let h=6.3*r(j*37),d=r(j+600),m=1+15*d**4;
          if(end<h)continue;
          const a=(1+.23*d)*(1+.13*sm((end-h)*.3)),[x,y]=outer(h,d*.7,a);
          dot(x,y,m,m*.69,h,j%9===0?red:black,.28+.71*r(j+253))
       }
       const [x,y]=outer(end,.1);
       dot(x,y,18,29,end*sg,ink);
       for(let i=0;i<21;i++){
          let a=pf+end*sg+T*i/21,d=13+r(i+792)*98;
          plume(x,y,x+.37*d*cos(a),y+.58*d*sin(a),x+d*cos(a),y+d*sin(a),.7+4*r(i),black)
       }
    }
    circ(233,277,66*open,970,.98,red);
  }
  if(j===5&&life>.001){
     let hatch=sm((p-.16)/.33),beat=sin((p-.36)*PI*6.8);
     c.save();c.translate(sway*.8,162-327*sm((p-.1)/.72));c.scale(sg,1);
     // The reborn firebird sweeps a fan of narrow lacquered feathers from its breast.
     function feather(x,y,X,Y,cv,th,col,op=1,plumes=3){
       const h=hypot(X-x,Y-y)||1,dx=(x-X)/h,dy=(y-Y)/h;
       let u=(x+X)/2+cv*dy,v=(y+Y)/2-cv*dx;
       plume(x,y,u,v,X,Y,th,col,op);
       pt(x,y);Q(u,v,X,Y);pen(gold,1.75,.97*op);
       for(let i=1;i<=plumes;i++){
         let f=.32+.37*i/plumes,a=1-f,l=a*a*x+2*a*f*u+f*f*X,b=a*a*y+2*a*f*v+f*f*Y;
         pt(l,b);L(l+th*.35*dy-dx*21,b-th*.35*dx-dy*21);pen(rice,1.22,.66*op)
       }
     }
     for(let j=0;j<20;j++){
        let f=(j-9.5)/10,l=460+124*r(j+745),h=48*sin(t*4+j);
        let X=f*318+36*sin(2*t+j*.3),Y=l*(1-.52*abs(f));
        pt(f*41,0);B(f*24+153*turn,198,f*266-94*turn,Y*.64,X,Y);pen(j%5?red:black,2+26*r(j+53),.74);
        feather(X-h*.73,Y-168,X+.72*h,Y+38,84*turn,22+29*r(j*6),j%3?red:gold,.86)
     }
     for(let side of [-1,1]){
       c.save();c.scale(side,1);c.rotate((1-hatch)*1.02+.18*beat+.042*side*turn);
       for(let i=0;i<23;i++){
         const f=i/22,dx=421-185*f+46*beat,dy=-416+556*f+52*beat+51*side*turn;
         feather(24+61*f,-76+88*f,dx,dy,-122+89*f,38+50*r(77+17*i),[crim,red,ruby,black,red][i%5],1,6)
       }
       for(let i=0;i<16;i++){
         let f=i/15,X=304-194*f+29*sin(i*.6),Y=-310+406*f;
         feather(6,-59+96*f,X,Y,-46,47+18*f,i%4?red:gold,.97,3)
       }
       for(let i=0;i<14;i++){
         let f=i/13;feather(11,-49+94*f,174-96*f,-214+271*f,-46,51,i%2?black:crim)
       }
       c.restore()
     }
     pt(-57,26);B(-123,-112,16,-201,-80,-255);Q(-130,-271,-157,-234);Q(-151,-294,-90,-293);B(10,-302,9,-201,43,-143);Q(107,-39,38,56);Q(-7,96,-57,26);
     fill(linear(-142,-290,76,15,black,red,ruby,crim));pen(ink,3);
     for(let j=0;j<7;j++){
        let k=j/6;
        pt(-86,-277+k*11);B(-35,-272,36+114*k,-311,62+144*k,-401+24*sin(4*t+j));pen(j%3?red:gold,2+6*(1-k));
     }
     for(let i=0;i<21;i++){
       let f=i/20;feather(-23+39*sin(i*.45),-179+124*f,-9+88*cos(i*.5),16+101*f,36*turn,28,i%3?red:gold,.95)
     }
     pt(-123,-273);Q(-164,-285,-193,-233);Q(-171,-244,-122,-252);fill(gold);pen(ink,2);
     dot(-95,-270,11,7,-.15,gold);dot(-97,-269,4,4,0,black);
     c.restore();drifting(59,gold,true);drifting(108,ruby,true)
  }
  c.restore();
  c.globalAlpha=1;E.orb();
  c.restore()
 }
})();



// Glass. Every skin, wake and optical facet is projected at its current phase.
const final3=(()=>{
 const {PI,abs,sin,cos,exp,max,min,hypot,floor,atan2,sqrt}=Math,T=2*PI;
 const sat=v=>max(0,min(v,1)),sm=x=>(x=sat(x),x*x*(3-2*x)),mix=(a,b,v)=>a+(b-a)*v,frac=a=>a-floor(a);
 const white='#eaffff',teal='#48ffee',indigo='#6168f5',blue='#57baff',sky='#afe9ff',violet='#d19cff',gold='#ffe29a',pink='#ff82c7',coral='#ff9669',dark='#061e33';
 const pathpt=(a,b,u)=>[mix(a[0],b[0],u),mix(a[1],b[1],u)];
 return (c,E)=>{
  const {p,t,wind,intensity,kind,trace,weather,seed}=E;
  const R=i=>Measures.rand(seed,i+74011),live=sm((p-.065)/.29)*sm((.906-p)/.229);
  const tw=R(4)*T,sign=E.last[0]<0?-1:1;
  const tilt=.17*wind+.06*cos(t+tw);
  const life=(start=.14,up=.32,down=.68,end=.90)=>sm((p-start)/(up-start))*sm((end-p)/(end-down));
  const grad=(x,y,X,Y,...cols)=>{const gr=c.createLinearGradient(x,y,X,Y);cols.forEach((col,i)=>gr.addColorStop(i/(cols.length-1),col));return gr};
  const fog=(x,y,r,col,a)=>{
    if(r<1||a<.004)return;
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,col);g.addColorStop(.23,col+'97');g.addColorStop(.6,col+'36');g.addColorStop(1,col+'00');
    c.globalAlpha=sat(a);c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)
  };
  const stroke=(col,z=1,a=1)=>{if(z<.07||a<.004)return;c.globalAlpha=sat(a);c.lineWidth=z;c.strokeStyle=col;c.stroke()};
  const fill=(col,a=1)=>{if(a<.004)return;c.globalAlpha=sat(a);c.fillStyle=col;c.fill()};
  const dot=(x,y,r,col,a=1)=>{if(r<.12||a<.008)return;c.beginPath();c.arc(x,y,r,0,T);fill(col,a)};
  const path=(x,y)=>{c.beginPath();c.moveTo(x,y)},L=(x,y)=>c.lineTo(x,y),C=(...v)=>c.bezierCurveTo(...v),Q=(...v)=>c.quadraticCurveTo(...v);
  function line(points,col,z=1,o=1,closed=false){
   path(...points[0]);for(let i=1;i<points.length;i++)L(...points[i]);if(closed)c.closePath();
   if(z>0)stroke(col,z,o);else fill(col,o)
  }
  const pen=(fn,n=32,lo=0,hi=1,add=false)=>{
   if(!add)c.beginPath();for(let i=0;i<=n;i++){const q=fn(mix(lo,hi,i/n));if(i||add)L(q[0],q[1]);else c.moveTo(q[0],q[1])}
  };
  const glow=(col,z,a)=>{
   stroke(col,z*7,a*.075);stroke(col,z*2.5,a*.22);stroke(col,z,a)
  };
  const sparkle=(x,y,w,col,a,theta=0)=>{
   if(w<.1||a<.008)return;
   fog(x,y,2.6*w,col,a*.44);c.save();c.translate(x,y);c.rotate(theta);
   path(-w,0);Q(-.1*w,-.01*w,0,-w*1.52);Q(.1*w,-.01*w,w,0);Q(.1*w,.01*w,0,1.52*w);Q(-.1*w,.01*w,-w,0);
   fill(white,a);dot(0,0,w*.13,white,a);c.restore()
  };
  const arc=(x,y,r,col,z,a,lo=0,hi=T)=>{if(r<.1)return;c.beginPath();c.arc(x,y,r,lo,hi);stroke(col,z,a)};
  function shell(x,y,r,a,k=0){
    if(r<.3||a<.001)return;
    const col=[blue,violet,teal][k%3];
    c.save();c.translate(x,y);c.scale(r,r);c.rotate(.28*sin(t+k));
    const g=c.createRadialGradient(-.1,0,.01,0,0,1);
    g.addColorStop(0,dark+'00');g.addColorStop(.72,dark+'52');g.addColorStop(.91,col+'4c');g.addColorStop(1,sky+'af');
    dot(0,0,1,g,a);arc(0,0,.99,col,max(.012,1.3/r),a*.9);
    arc(0,0,.84,white,.086,a,.94*PI,1.39*PI);arc(0,0,.88,white,.032,.72*a,.06,.99);
    arc(0,0,.70,pink,.02,.76*a,1.1,2.17);dot(-.4,-.61,.12,white,.89*a);dot(.22,-.7,.055,white,a);
    c.restore()
  }
  function specks(){
    const A=life(.035,.35,.64,.90);
    for(let i=0;i<76;i++){
      const r=60+470*R(i+991),z=R(i+111),q=tw+T*R(i*21+14)+.49*t*(.2+z)+tilt;
      const x=cos(q)*r,y=sin(q)*r*1.26,alpha=A*(.26+.39*z+.21*sin(q*5+3*t+i)),k=[teal,blue,white,violet][(i+weather)%4];
      if(i%13===0)sparkle(x,y,4+10*z,k,alpha,tilt);
      else dot(x,y,1+z*1.8,k,alpha)
    }
  }
  // Tides. A folding logarithmic crest breaks into frothing streamers and ballistic spray.
  function breaker(){
   const a=life(.05,.38,.61,.88),curl=sm((p-.13)/.40),bf=sm((p-.60)/.29);
   const center=[95,22],theta0=2.045+.57*bf,length=1.69+4.04*curl+2.47*bf;
   const surf=(u,v)=>{
     const theta=theta0+length*u+.064*v*sin(u*13+t),w=.92+.06*trace[1]+.12*sin(.74*t+tw);
     let r=630-(320+236*bf)*u-98*sm((u-.75)*4)+(77+128*(1-u))*v*(1-.73*u);
     r+=18*sin(7*u+t+v*2)+8*sin(21*u+3*t+v*4);
     return [center[0]+w*cos(theta)*r+27*wind,center[1]+r*sin(theta)+495*(1-curl)-136*bf];
   };
   c.save();c.scale(sign,1);c.rotate(tilt*.47);
   if(a>.003){
     fog(-217,0,536,blue,.55*a);fog(20,-231,297,teal,.48*a);
     for(let j=0;j<3;j++){
       const col=[indigo,blue,teal][j];
       pen(u=>surf(u,.39-j*.69),72);pen(u=>surf(u,1.07-j*.69),72,1,0,true);c.closePath();
       fill(grad(-436,123,130,-380,dark,col,'#62ffec'),.52*a)
     }
     for(let i=0;i<58;i++){
       const z=i/29-1,off=R(i+134),v=u=>z+.037*sin(19*u-t*4+tw+off*9);
       const start=off*.17,end=1-.07*R(19*i);
       pen(u=>surf(u,v(u)),64,start,end);
       stroke([blue,teal,sky,white,indigo][i%5],.8+3*R(i+731),a*(.13+.56*off));
       pen(u=>surf(u,v(u)),11,frac(.45*t+i*.217)*.71,frac(.45*t+i*.217)*.71+.23);stroke(white,2.2,.37*a)
     }
     for(let i=0;i<24;i++){
       const v=-1+i/12,q=R(i+487),u1=.839+q*.096;
       const [x,y]=surf(u1,v),[dx,dy]=surf(.999,v);
       path(x,y);C(dx-2,dy-49,dx-76*q,dy+52+q*108,dx-94*q-63,dy+95*q+64);glow(i%3===1?white:teal,1.4+5*q*q,a*(.65+.34*q));
     }
     for(let i=0;i<640;i++){
       const m=R(i+1265),u=1-.41*m*m,v=R(i+162)*2.42-1.18;
       const [x,y]=surf(u,v),q=frac(1.26*t+i*.618),size=.78+R(812+i)**3*5.3,ny=R(i+611);
       const xx=x+q*(89+110*R(i+325))-76*q*q,yy=y-q*(211+143*ny)+368*q*q;
       dot(xx,yy,size,i%3?white:teal,a*(.4+.52*ny)*sin(q*PI))
     }
   }
   c.restore();E.orb();
   E.pieces(({x,y,u,k,r})=>{
      const m=sm(u),q=sm(u/.57),l=1-sm((u-.45)/.55),f=sin(u*PI),s=R(k*3+90);
      let angle=atan2(y,x)+m*sign*(1.4+2.8*s),radius=hypot(x,y)*l*.85;
      return [mix(x,cos(angle)*radius,m)+f*sign*(70*sin(r*8+m*4)+65*wind),mix(y,sin(angle)*radius,m)-f*(70+139*s)*l,sign*m*3.4,1-.81*q-.19*(1-l),1-sm((u-.57)/.43)]
   })
  }

  // Flying fish. Perspective sorting keeps the shoal wrapped around the returning world.
  function flying(x,y,size,theta,id,a,hero){
   if(a<.01||size<.01)return;
   c.save();c.translate(x,y);c.rotate(theta);c.scale(size,cos(theta)<0?-size:size);
   let sw=sin(7.5*t+id),beat=sin(4.3*t+id*2.3);
   const ray=id%3===1?violet:id%3===2?teal:sky;
   const fin=(end,up,near)=>{
     const [wx,wy]=end;
     const flap=near?1:.72,span=wy*(1+.13*beat);
     path(24,-2);C(0,span*.8,wx*.63,span*1.09,wx,span);Q(wx*.37,span*.76,-48,6);Q(-9,4,24,-2);
     fill(grad(8,1,wx,span,teal,blue,indigo,ray),a*.67*flap);stroke(white,1.6,.79*a);
     if(hero)for(let i=1;i<20;i++){
       const q=i/19,ex=mix(wx,-47,q)+14*sin(q*PI),ey=span*(1-q)+4*q+span*.21*sin(q*PI);
       path(24,-2);Q(wx*.34,ey*.82,ex,ey);stroke(i%4?ray:white,i%5?1:2.5,a*(.39+.38*sin(q*PI)))
     }
   };
   if(hero)fin([-130,-82-27*beat],true,false);
   path(-44,0);Q(-97,-3,-115,-43+sw*15);Q(-113,-15,-96,sw*15);Q(-131,23,-143,61+sw*12);Q(-106,20,-44,0);
   fill(grad(-142,0,-59,0,ray,teal,indigo),a*.77);stroke(white,1.37,a);
   path(125,-3);C(100,-32,37,-37,-75,-3);L(-75,4);C(52,47,96,22,125,-3);
   fill(grad(0,-30,1,26,teal,'#056080','#194b88',ray,white,'#4883dd'),a);stroke(white,1.7,.78*a);
   if(hero){
     for(let j=0;j<16;j++){
       let u=j*6-58;path(u,-6-j*.84);Q(u+18,-5,u+20,8);stroke(ray,1.1,a*.5);
     }
     path(-77,1);Q(37,-12,111,-4);glow(white,1.55,.98*a);
     fin([-117,108+32*beat],false,true);
     path(78,-22);Q(46,3,83,20);stroke(white,1.8,.67*a);
     path(124,-3);L(100,6);stroke(dark,1.6,.9*a);
     dot(92,-7,7,gold,a);dot(93,-7,5,dark,a);dot(94,-9,1.8,white,a);
   }
   c.restore()
  }
  function shoal(){
   const a=life(.07,.33,.63,.89),reach=sm((p-.08)/.33)*sm((.91-p)/.30);
   const fish=[];
   for(let i=0;i<139;i++){
     const hero=i<3,r=R(23*i+8),h=R(62+i),speed=hero?1.62:1.57+.56*r;
     let q=(t-2.568)*speed+T*(hero?i/3+.09:r)+tw*.09;
     let radius=(hero?342:282+174*h)*(.49+.51*reach),scale=1/(1-.157*sin(q*2+.8));
     let ax=radius,ay=radius*1.12,z=sin(2*q+.8);
     let x=cos(q)*ax*scale,y=sin(q)*ay*scale;
     if(!hero){x+=83*(R(i+193)-.5);y+=88*(R(i+448)-.5)}
     let theta=atan2(ay*cos(q),-ax*sin(q)),sz=hero?(i===0?1.23:.87):(.042+.12*r);
     fish.push({x,y,z:hero?z*.2+.8:z,theta,sz:sz*scale,id:i,hero})
   }
   fish.sort((a,b)=>a.z-b.z);
   c.save();c.rotate(tilt);
   for(let l=0;l<36;l++){
     const q=(t-2.568)*1.6+T*R(5*l+138),r=reach*(258+160*R(l+134));
     pen(v=>[cos(q-v)*r,sin(q-v)*r*1.19],17,0,.24+R(l+645));stroke(l%3?blue:teal,1.7,a*.32)
   }
   c.restore();
   for(let front of [false,true]){
     c.save();c.rotate(tilt);
     for(let f of fish)if((f.z>0)===front){
       const {x,y,sz,theta,id,hero}=f,w=a*(.78+f.z*.21);
       if(hero)fog(x,y,181,blue,.26*a);
       flying(x,y,sz,theta,id,w,hero)
     }
     c.restore();
     if(!front){
       E.orb();
       E.pieces(({x,y,u,k,r})=>{
         const q=sm(u/.47),b=1-sm((u-.48)/.52),w=u*3.7+r*T;
         return [mix(x,b*cos(w)*335,q),mix(y,b*sin(w)*328,q),q*w,1-.78*q-.22*(1-b),1-sm((u-.51)/.49)]
       })
     }
   }
  }
  // Quartz. Three counter-rotating rows of translucent crystal leaves.
  function mineral(){
   const a=life(.07,.35,.61,.91),stretch=sm((p-.06)/.46)*sm((.90-p)/.27);
   fog(0,0,514,violet,.41*a);
   const angle=.32*t+tw;
   for(let layer=0;layer<3;layer++){
     const n=[15,12,9][layer],sg=layer===1?-1:1;
     for(let j=0;j<n;j++){
       const id=j+24*layer,v=T*j/n+sg*angle+layer*.4,r=R(124+id);
       const depth=.5+.5*sin(2*v+t),s=sm((p-.1-.08*layer-.07*r)/.245)*sm((.885-.03*layer-p)/.23);
       if(s<.003)continue;
       const h=(477-93*layer)*(1+.24*sin(v)**2)*(.73+.15*r+.09*depth);
       const w=(51+24*r)*(1-.14*layer),m=cos(v*3+t*1.7),cr=[violet,sky,teal][layer],mid=.61+.1*m;
       c.save();c.rotate(v);c.scale(s,s);
       const root=[0,-42],left=[-w,-h*mid],right=[w,-h*(mid+.05)],tip=[m*w*.24,-h],cut=[m*w*.6,-h*.54],bend=[w*.1,-h*.35];
       line([root,left,tip,right],grad(0,-41,0,-h,dark,indigo,cr),0,a*.7,true);
       line([root,left,tip,right],sky,1.7,a*.95,true);
       line([root,cut,left],cr,0,.38*a,true);
       line([tip,right,cut],teal,0,a*(.36+.21*m),true);
       line([tip,cut,left],white,0,a*(.36-.32*m),true);
       line([root,right,bend],indigo,0,a*.43,true);
       line([tip,cut,bend,left,right,bend,root],white,1.26,.57*a);
       const q=frac(t*.75+r),vel=pathpt(left,tip,q),glint=pathpt(left,tip,min(1,q+.23));
       line([vel,glint],white,3.4,a*sin(q*PI));
       if(depth>.68)sparkle(...tip,8+depth*16,cr,a,s);
       c.restore()
     }
   }
   E.orb();
   E.pieces(({x,y,u,k,r})=>{
     const q=sm(u/.42),v=atan2(x,-y),b=1-sm((u-.39)/.61),d=mix(hypot(x,y),356+R(k+422)*75,q);
     let l=v+sm(u)*.6*sign;
     return [b*d*sin(l),-b*d*cos(l),PI*sm(u)*sign,(1-.68*q)*b,1-sm((u-.46)/.54)]
   })
  }

  // A moon jelly contracts in pulses. Tension travels through its oral arms with a delay.
  function medusa(){
    const a=life(.1,.375,.66,.90),h=sm((p-.09)/.34)*sm((.90-p)/.24);
    const pulse=sin(t*5.2+tw),rad=351+37*pulse,high=304-34*pulse;
    const x=41*sin(t*1.78+tw),y=-131+55*sin(t*2.55)+275*(1-h)-106*sm((p-.56)/.34),scale=.12+.88*h;
    const rim=q=>[rad*cos(q),sin(q)*82+13*sin(14*q+t)];
    const start=()=>{c.save();c.translate(x,y);c.rotate(.1*sin(t*1.5)+tilt*.43);c.scale(scale,scale)};
    function stream(i,strong){
      let id=i+(strong?88:0),r=R(id+775);
      let q=i*2.399+tw+t*.34,ph=R(686+id)*T;
      let d=strong?.6:.96,top=rim(q),L=(strong?494:532)+253*r;
      const color=strong?[pink,violet,sky][i%3]:[sky,teal,pink,violet][i%4];
      let f=(u,b=0)=>{
        let motion=sin(t*3.1+ph-u*8.53),roll=t*2.5-u*25+i;
        let wave=(10+19*u)*sin(q+u*13-t*3.9),w=(strong?17:3)*(1-u**1.5);
        return [top[0]*d*(1-.38*sin(u*PI))+(34+48*u)*motion*u+wave*u+u*73*sin(1.9*t-u*5)+b*w*sin(roll),
          (top[1]-34)*d+L*u+36*motion*u+5*b*cos(roll)];
      };
      if(strong){pen(u=>f(u,-1),54);pen(u=>f(u,1),54,1,0,true);fill(grad(0,0,0,L,pink,violet,blue,teal+'00'),a*.52)}
      pen(u=>f(u,1),48);stroke(color,strong?3.1:1.72,a*(strong?.72:.61));
      if(strong){
        pen(u=>f(u,-1),54);stroke(white,1.56,a*.67);
        for(let b=0;b<18;b++){
           const k=frac(.45*t+b/18+i*.112),s=f(k,1);
           dot(...s,1.3+2*(1-k),white,a*.74*sin(k*PI))
        }
      }else{const k=frac(.41*t+i*.381);dot(...f(k),3.3,color,a*.89*sin(k*PI))}
    }
    start();
    if(a>.003){
      fog(0,-156,522,violet,.41*a);fog(0,6,344,pink,.38*a);
      for(let i=0;i<47;i++)stream(i,false);
      for(let i=0;i<8;i++)stream(i,true)
    }
    c.restore();
    E.orb();
    if(a>.003){
      start();
      const bell=(q,u)=>{
        const size=sin(u*PI*.5),z=Math.pow(u,3);
        return [size*rad*cos(q)*(1+.035*cos(q*14+t)*z),-high*cos(u*PI*.5)+size*sin(q)*82+13*z*sin(14*q+t)]
      };
      const bcol=grad(0,-high,0,83,sky,indigo,violet,pink);
      pen(u=>bell(PI,1-u),32);pen(u=>bell(0,u),32,0,1,true);pen(q=>bell(q,1),82,0,PI,true);fill(bcol,.68*a);
      for(let i=0;i<26;i++){
        const q=PI*i/26;
        pen(u=>bell(q,u),24);pen(u=>bell(q+PI/26,u),24,1,0,true);
        fill(i%2?blue:pink,a*(.10+.08*sin(t*2+i)));
        pen(u=>bell(q,u),28);stroke(i%3?sky:white,i%3?1.8:3.4,a*.75);
        for(let j=0;j<7;j++){
           const u=frac(t*.36+.136*j+.32*i);
           dot(...bell(q,u),1.6+2*u,white,a*sin(PI*u))
        }
      }
      for(let i=0;i<7;i++){
        pen(q=>bell(q,1-.017*i),89,0,PI);glow(i%2?pink:sky,1.65,a*.89)
      }
      for(let i=0;i<98;i++)dot(...bell(i*PI/97,.972),2+1.3*sin(i+5*t),white,a*.88);
      for(let i=0;i<5;i++){
         const q=frac(t*.41+i*.2)*PI;const [x,y]=bell(q,.71);sparkle(x,y,14,pink,a*sin(q))
      }
      c.restore()
    }
    E.pieces(({x,y,u,k,r})=>{
      let q=sm(u/.59),b=1-sm((u-.45)/.55),l=sin(PI*u),v=T*r;
      return [b*mix(x,245*cos(v)+98*sin(t*3+v+u*12),q),b*mix(y,-136-167*sin(v*.5),q)+l*140*sin(v),l*.4*sin(k+10*u),b*(1-.81*q),1-sm((u-.53)/.47)]
    })
  }
  // A hollow rotating column. Thousands of microlenses condensed into the throat.
  function maelstrom(){
    const a=life(.062,.34,.68,.90),h=sm((p-.11)/.3)*sm((.9-p)/.24),spin=sign*(t*2.32+2*p*p)+tw;
    const proj=(v,i,off=0)=>{
      let q=spin+v*11+i*2.39+off,side=v>0?1:-1;
      let r=h*(48+Math.pow(abs(v),1.56)*428)*(1+.12*cos(i+2));
      let z=r*sin(q),s=1660/(1660-z);
      return [(r*cos(q)+68*sin(3.2*v+t)*h+68*wind*v)*s,561*v*h+z*.226,s,z]
    };
    c.save();c.rotate(tilt+.19);
    for(let i=0;i<5;i++)fog(0,(i-2)*193,(219+51*abs(i-2))*h,i%2?blue:teal,.19*a);
    c.restore();
    for(let front of [false,true]){
      c.save();c.rotate(tilt+.19);
      if(a>.003){
        for(let i=0;i<34;i++){
          const v=2*frac(.51*t+i*.111)-1;
          if((proj(v,i)[3]>=0)!==front)continue;
          pen(w=>proj(w,i),42,max(-1,v-.3),min(1,v+.25));
          stroke(i%3?violet:teal,1.36+2.8*R(i+141),.34*a)
        }
        for(let i=0;i<331;i++){
          const v0=frac(.20*t+i*.618),v=2*v0-1,r=R(i+141);
          let [x,y,s,z]=proj(v,i,r*.83);
          if((z>=0)!==front)continue;
          const size=s*(2.3+43*r**7)*(.61+.45*abs(v)),b=a*sm((1-abs(v))/.19)*(front?1:.68);
          if(size>5.6)shell(x,y,size,b,i);else dot(x,y,size,i%7?violet:white,b*.69);
          if(i%19===2)sparkle(x,y,6+13*r,sky,b,tilt)
        }
      }
      c.restore();
      if(!front){
        E.orb();
        E.pieces(({x,y,u,k,r})=>{
          let f=sm(u/.48),v=y/497*(1-sm(u)),q=spin+7.3*u+r*18,d=(81+356*abs(v))*(1-sm((u-.54)/.46));
          return [mix(x,d*cos(q),f),mix(y,v*449+d*.21*sin(q),f),f*(3.4*u+.7*sin(q)),(1-.71*f)*(1-sm((u-.58)/.42)),1-sm((u-.49)/.51)]
        })
      }
    }
  }
  // Staghorn branches grow at different speeds from a common skeleton.
  function garden(){
    const a=life(.048,.35,.67,.89),h=sm((p-.07)/.40)*sm((.892-p)/.25);
    const root=(i,fore)=>{
      let j=i+213*(fore?1:0),r=R(j+221);
      let q=T*(i+.16*R(j+872))/(fore?7:10),a0=q+.26*sin(t*.68+tw);
      let length=99+97*r+37*trace[i%12],o=fore?a:a*.67;
      const col=fore?[pink,gold,teal,coral][i%4]:[violet,teal,blue][i%3];
      function stem(x,y,v,l,depth,index){
        let k=sm((p-.057-.048*(5-depth)-.062*r-.022*R(index+198))/.19)*sm((.90-p-.012*(5-depth))/.19);
        if(k<.004)return;
        const len=l*k,beat=sin(t*2.34+q+depth*.42+R(index)*.47),rot=v+.15*beat,dx=cos(rot),dy=sin(rot);
        const ex=x+len*dx,ey=y+len*dy,cx=x+len*.46*cos(v-.22*beat),cy=y+len*.46*sin(v-.22*beat),width=(depth*depth*.60+1.35)*k;
        path(x,y);Q(cx,cy,ex,ey);stroke(col,width+1.31,o*.92);
        path(x+dy*width*.18,y-dx*width*.18);Q(cx+dy*width*.16,cy-dx*width*.16,ex,ey);stroke(white,max(.7,width*.19),o*.58);
        if(depth===0){
           let b=(2.7+R(index)*3.1)*(.88+.24*sin(t*4+index));dot(ex,ey,b,col,o);dot(ex,ey,b*.57,white,o*.94);
           if(index%4===0)fog(ex,ey,22,col,o*.6);return
        }
        const d=.25+.55*R(index*5+117);
        stem(ex,ey,rot-.74*d,len*(.56+.24*R(index*3+11)),depth-1,index*2);
        stem(ex,ey,rot+d,len*(.49+.31*R(index*7+19)),depth-1,index*2+1)
      }
      const x=84*h*cos(a0),y=102*h*sin(a0);
      fog(x+226*h*cos(a0),y+224*h*sin(a0),181*h,col,.38*o);
      stem(x,y,a0,length*(.74+.28*abs(sin(a0))),fore?5:4,j*193+37)
    };
    if(a>.004){
      for(let i=0;i<10;i++)root(i,false);
      for(let i=0;i<7;i++)root(i,true);
      for(let i=0;i<112;i++){
        let u=frac(t*.235+i*.618),q=T*R(880+i),r=(218+244*u)*h;
        let x=r*cos(q)+19*sin(t*4+i),y=r*sin(q)-184*u;
        if(i%7)sparkle(x,y,3+7*R(i+741),i%4?teal:gold,.61*a*sin(u*PI));
        else shell(x,y,14+6*sin(t+i),.78*a*sin(u*PI),i);
      }
    }
    E.orb();
    E.pieces(({x,y,u,k,r})=>{
      const b=1-sm((u-.43)/.57),q=sm(u/.46),v=r*9*T,w=292+64*sin(v*2);
      return [mix(x,w*cos(v),q)*b,mix(y,w*sin(v),q)*b,sign*1.31*q,(1-.87*q)*b,1-sm((u-.38)/.62)]
    })
  }

 c.save();c.lineCap='round';c.lineJoin='round';specks();[breaker,shoal,mineral,medusa,maelstrom,garden][kind]();c.restore()
 }
})();
const ReturnFX=(()=>{
 const {rand,hash,clamp,ease}=Measures;
 const {PI,sin,cos,hypot,abs,sqrt,exp,floor,min,max,round}=Math,T=2*PI;
 const names=[
  ['Checkered vortex','Impossible weave','Signal fracture','The aperture','Resonance','Paper migration'],
  ['Astrarium','Ring of fire','The sun lance','Andromeda','Star nursery','The celestial vault'],
  ['The folded crane','Mist over peaks','Plum rain','The breaking wave','Circle of ink','Vermilion phoenix'],
  ['The breaking tide','Silver shoal','Crystal bloom','The moon jelly','Maelstrom','A garden of light']
 ];
 const peak=[[.54,.55,.50,.57,.56,.53],[.545,.56,.535,.54,.56,.55],[.55,.58,.59,.55,.59,.56],[.53,.535,.565,.565,.51,.56]];
 const art=[final0,final1,final2,final3];
 const H=Habitat,duration=4.8;
 function inscribe(c,s,E){
    if(!E.etch)return;
    c.save();
    const {line,ring,dot,ac,fg,lit}=passage.ui(c,s,{t:E.t}),col=s%2?lit:ac;
    const a=.14*E.turn+.024*E.t+rand(E.seed,21)*T;
    for(let i=0;i<60;i++){
       let v=E.etch[i];if(!v)continue;
       let b=a+T*i/60,l=17+v%1*26+min(v,5)*2,r=475+9*sin(i+E.pitch),x=cos(b),y=sin(b);
       line([x*(r-l),y*(r-l),x*r,y*r],col,2.6,.7);
       ring(x*(r+7),y*(r+7),4+v%1*3,col,.84,1.65);
       if(v>=2)dot(x*(r+7),y*(r+7),2.35,fg,.84)
    }
    c.restore()
 }
 function sequence(G,info){
    let total=G.n*G.rows,m=info.cells.length,ord=Array(total).fill(-1);
    info.cells.forEach((i,k)=>ord[i]=k);
    // Clues and givens follow the nearest placed tile while keeping all player ranks intact.
    let result=ord.map((k,i)=>{
       let x=(i%G.n+.5-G.n/2)*G.dx,y=(floor(i/G.n)+.5-G.rows/2)*G.dy;
       let r=k<0?0:k/max(1,m-1);
       if(k<0){
          let nearest=1e6;
          info.cells.forEach((j,l)=>{
             let h=hypot(j%G.n-i%G.n,floor(j/G.n)-floor(i/G.n))+.25*rand(info.seed,379+i+j);
             if(h<nearest){nearest=h;r=clamp((l+.42)/max(1,m-1))}
          })
       }
       return {x,y,k,r,i,d:G.d,seed:hash(info.seed,i+13)}
    });
    return result.sort((a,b)=>a.r-b.r||b.k-a.k).map((a,k)=>({...a,k}))
 }

 function stage(c,s,f,G,info,kind,p){
    const u=passage.ui(c,s,f),{fg,bg,ac,lit,weak,dot,mark,rect,line,ring,title}=u;
    const t=p*duration,W=info.atmosphere,n=G.n,d=G.d,pipe=G.j===2;
    const seed=hash(info.seed,kind*271+s*17),a0=info.cells[info.cells.length-1];
    const last=[(a0%n+.5-n/2)*G.dx,(floor(a0/n)+.5-G.rows/2)*G.dy];
    const pulse=ease(p/.046)*(1-ease((p-.08)/.18));
    const world=info.world;
    if(p<.215){
      const q=ease(p/.215),r=(.5*d+760*q);
      ring(...last,r,s%2?lit:ac,pulse*.57,5.7-4*q);
      ring(...last,r+27,s%2?lit:ac,pulse*.25,2);
    }
    function orb(){
       const q=ease((p-.34)/.606);
       if(q<=.0001)return;
       let radius=290*q,turn=(rand(seed,61)-.5)*3.4+(1-q)*(seed%2?-2.47:2.47)+.34*t;
       const E=H.motion(world,2.5+t,turn,.2*sin(t),.34+.51*(1-q));
       c.save();c.globalAlpha=1;c.globalCompositeOperation='source-over';
       // A circular reveal keeps the artwork visible around the growing core.
       const bound=radius*(1.012+.73*ease((p-.66)/.24));
       c.beginPath();c.arc(0,0,bound,0,T);c.clip();H.paint(c,s,E,0,0,925*q);c.restore();
       ring(0,0,radius*1.12+136*(1-q),s%2?lit:ac,sin(q*PI)*.56,2.3);
    }
    function pieces(fn){
       c.save();c.globalAlpha=1;c.globalCompositeOperation='source-over';
       const parts=sequence(G,info);
       for(let a of parts){
         let l=a.u=clamp((p-.035-a.r*.26)/.515);
         if(l>=1)continue;
         let [x,y,r,z,op]=fn(a);if(z<.002||op<.005)continue;
         let i=a.i,locked=!pipe&&(G.given[i]||G.j===0&&!G.answer[i]),hi=i===a0;
         const alpha=clamp(op),border=alpha*(1-ease(l/.53)),size=d*(G.j===3?.77:.98);
         if(alpha<=.003)continue;
         const v=pipe?G.check[i]:G.nums[i]||G.given[i],col=locked?fg:(s===1&&l>.18?lit:ac);
         c.save();c.translate(x,y);c.rotate(r);c.scale(z,z);
         if(border>.005){
            rect(-size/2,-size/2,size,size,hi?ac:bg,hi?.11*border:.81*border,0,s===3?size*.105:0);
            rect(-size/2,-size/2,size,size,l>.06?ac:fg,(hi?.86:.51)*border,hi?3.6:1.85,s===3?size*.105:0)
         }
         if(pipe){
           for(let f of [info.cells[a.k-1],info.cells[a.k+1]]){
              if(f!==undefined)line([0,0,(f%n-i%n)*G.dx*.5,(floor(f/n)-floor(i/n))*G.dy*.5],ac,d*.068,border*.96)
           }
           if(!v){dot(0,0,d*(.05+.09*ease(l*3)),col,alpha);ring(0,0,d*.18,col,alpha*ease(l*4),2.8)}
           else dot(0,0,d*.22,bg,alpha)
         }
         if(v&&(pipe||f.numbers||v>9))title(String(v),0,0,d*.43,s+4,col,0,0,d*.7,alpha);
         else if(v)mark(v,0,0,d*(G.j===3?.5:.548),col,alpha,0,locked?2.25:1.8);
         else if(!pipe){
           const A=G.P.across[i],B=G.P.down[i];
           if(A||B){
              line([-d*.44,-d*.44,d*.44,d*.44],fg,2,alpha*.66);
              if(A)title(A,d*.2,-d*.21,d*.263,s+4,fg,0,0,d*.45,alpha);
              if(B)title(B,-d*.2,d*.21,d*.263,s+4,fg,0,0,d*.45,alpha)
           }else dot(0,0,d*.041,fg,alpha*.61)
         }
         c.restore()
       }
       c.restore()
    }
    c.save();
    art[s](c,{p,t,kind,wind:W.wind,intensity:W.intensity,weather:W.weather,last,n,seed,trace:world.trace,orb,pieces});
    c.restore()
 }
return {stage,inscribe,names};
})();
const {clamp,hash,rand,palettes,ease}=Measures;
function world(o){
 const count=Math.max(0,finite(o.count)),seed=finite(o.seed)>>>0;
 const reading=(key,defaultValue)=>clamp(finite(o[key],defaultValue));
 const favorite=index(o.dominant??o.ritual,rituals);
 const weight=rituals.map((_,i)=>Math.max(0,finite(o.weights?.[i]))+.12);
 if(!o.weights)weight[favorite]+=1;
 const sum=weight.reduce((a,b)=>a+b);
 return {
   count,seed,dominant:favorite,g:Habitat.growth(count),ritual:weight.map(n=>n/sum),
   flow:reading('flow',.53),pace:reading('pace',.42),undo:reading('undo',.07),
   help:reading('help',.06),notes:reading('notes',.12),night:reading('night',.42),
   challenge:reading('challenge',.25),trace:Array.from({length:12},(_,i)=>clamp(finite(o.trace?.[i],rand(seed,i+59)))),
   etch:o.etch?.length===60?o.etch:null,
   dx:Number.isFinite(o.dx)?clamp(o.dx,-1,1):undefined,
   dy:Number.isFinite(o.dy)?clamp(o.dy,-1,1):undefined,
   contact:clamp(finite(o.force)),speed:reading('speed',0),
 };
}
function sky(o){
 const seed=finite(o.seed)>>>0;
 return Climate.build(seed,finite(o.t),clamp(Math.floor(finite(o.weather)),0,3),
   finite(o.intensity,.58),finite(o.wind,.25),o.rare===0||o.rare===1?o.rare:-1,
   finite(o.rareProgress),true)
}
function grid(o){
 const n=clamp(Math.round(finite(o.cols,6)),1,16);
 const rows=clamp(Math.round(finite(o.rows,n)),1,16),length=n*rows;
 const j=index(o.ritual,rituals),nums=o.values||[],given=o.givens||[];
 const free=[],order=[],arrival=Array(length).fill(0);
 for(let i=0;i<length;i++)if(j===2||!given[i]&&(j||nums[i]))free.push(i);
 if(Array.isArray(o.order))for(const i of o.order){
   if(Number.isInteger(i)&&i>=0&&i<length&&!arrival[i])arrival[i]=order.push(i)
 }
 if(!order.length)for(const i of free)if(nums[i])arrival[i]=order.push(i);
 const last=Number.isInteger(o.last)&&o.last>=0&&o.last<length?o.last:order[order.length-1]??0;
 const seed=finite(o.seed)>>>0;
 const effects=[];
 if(o.age>=0&&o.age<1.55)effects.push({
   i:last,kind:o.reverse?'undo':o.note?'note':'place',t:finite(o.t)-o.age,
   n:nums[last],seed:hash(seed,order.length*17+last),groups:Array.isArray(o.groups)?o.groups:[]
 });
 return {j,n,rows,nums,given,answer:nums,check:nums,free,path:order,arrival,selected:last,effects,
         d:960/n,seed,P:{across:o.across||{},down:o.down||{}}}
}
function withSurface(c,o,fn){
 if(!c||!c.canvas)return;
 const w=c.canvas.width,h=c.canvas.height;
 if(w<1||h<1)return;
 const s=index(o.theme,themes);
 c.save();
 try{
  c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.globalCompositeOperation='source-over';
  c.clearRect(0,0,w,h);fn(c,s,o,w,h);
 }finally{c.restore()}
}
function paintOrb(c,s,o,w,h){
 preload(s);
 const E=Habitat.motion(world(o),finite(o.t),finite(o.turn),finite(o.pitch),clamp(finite(o.force,.12)));
 E.pageTint=o.pageTint;
 const W=sky(o);
 E.titleMoon=s===2;
 E.wide=o.frame>0&&o.frame<1;
 const size=E.wide?w*o.frame:Math.min(w,h);
 c.fillStyle=palettes[s][0];c.fillRect(0,0,w,h);
 Climate.draw(c,s,E,W,w/2,h/2,size);
}
function bounds(o,w,h){
 const width=Math.max(1,finite(o.w,Math.min(w,h)*.87)),height=Math.max(1,finite(o.h,width));
 return {width,height,cx:finite(o.x,(w-width)/2)+width/2,cy:finite(o.y,(h-height)/2)+height/2};
}
function paintBoard(c,s,o,w,h){
 const {width,height,cx,cy}=bounds(o,w,h);
 const G=grid(o);
 c.translate(cx,cy);c.scale(width/960,height/960);c.translate(-540,-1000);
 c.beginPath();c.rect(-160,220,1400,1510);c.clip();
 BoardSky(c,s,o,G,sky(o));
 c.globalCompositeOperation='destination-out';c.globalAlpha=1;
 const fade=c.createLinearGradient(0,220,0,1730);
 fade.addColorStop(0,'#000');fade.addColorStop(.16,'#0000');
 fade.addColorStop(.86,'#0000');fade.addColorStop(1,'#000');
 c.fillStyle=fade;c.fillRect(-160,220,1400,1510)
}
function paintFinale(c,s,o,w,h){
 preload(s);
 const G=grid(o),cells=G.path;
 if(!cells.length)cells.push(G.selected);
 const p=clamp(finite(o.p)),kind=clamp(Math.floor(finite(o.kind)),0,5);
 const {width,height,cx,cy}=bounds(o,w,h);
 const recenter=ease((p-.08)/.34),slide=(a,b)=>a+(b-a)*recenter;
 const fit=Math.min(w/1080,h/1280);
 c.globalAlpha=ease(p/.1);c.fillStyle=palettes[s][0];c.fillRect(0,0,w,h);
 c.globalAlpha=1;
 c.translate(slide(cx,w/2),slide(cy,h/2));c.scale(fit,fit);
 G.dx=width/G.n/fit;G.dy=height/G.rows/fit;G.d=Math.min(G.dx,G.dy);
 const info={seed:G.seed,cells,world:world(o),atmosphere:sky(o)};
 ReturnFX.stage(c,s,o,G,info,kind,p);
}
globalThis.NhuumArt=Object.freeze({
 preload,pigments,wideOrb:true,
 orb:(c,o={})=>withSurface(c,o,paintOrb),
 board:(c,o={})=>withSurface(c,o,paintBoard),
 finale:(c,o={})=>withSurface(c,o,paintFinale),
 names:ReturnFX.names,weather:Climate.weather
});
})();