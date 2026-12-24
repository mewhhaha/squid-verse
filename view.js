import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
const PI=Math.PI, TAU=PI*2, {sin,cos,pow,abs,sqrt,max,min}=Math, V=(...x)=>new T.Vector3(...x);
let seed=549;
const rand=()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
const between=(a,b)=>a+(b-a)*rand(),pick=arr=>arr[Math.floor(rand()*arr.length)];
const smooth=(a,b,x)=>{let t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
function group(parent,x=0,y=0,z=0){let g=new T.Group();g.position.set(x,y,z);parent.add(g);return g}
function paint(color,opts={}){return new T.MeshStandardMaterial({color,roughness:.75,...opts})}
function solid(color){return new T.MeshBasicMaterial({color})}
function mesh(parent,geo,material,x=0,y=0,z=0){
 const m=new T.Mesh(geo,material.isMaterial?material:paint(material));parent.add(m);m.position.set(x,y,z);return m
}
function oval(parent,mat,x,y,z,a,b,c,seg=20){
 const m=mesh(parent,new T.SphereGeometry(1,seg,Math.max(6,Math.round(seg*.62))),mat,x,y,z);m.scale.set(a,b,c);return m
}
function spline(points){return new T.CatmullRomCurve3(points.map(p=>V(...p)))}
// Sweep a smooth variable-width cross-section along a 3D curve.
function tube(parent,mat,points,r,segments=22,sides=10,flatten=1){
 const path=spline(points), geo=new T.TubeGeometry(path,segments,1,sides,false), pos=geo.attributes.position;
 for(let i=0;i<=segments;i++){
  const u=i/segments,center=path.getPointAt(u),radius=typeof r==='number'?r:r(u);
  for(let j=0;j<=sides;j++){
   let k=i*(sides+1)+j,v=V().fromBufferAttribute(pos,k).sub(center).multiplyScalar(radius);
   v.y*=flatten;v.add(center);pos.setXYZ(k,v.x,v.y,v.z)
  }
 }
 geo.computeVertexNormals();geo.computeBoundingSphere();return mesh(parent,geo,mat)
}
function geometry(pos,indices,uv){
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex(indices);g.computeVertexNormals();return g
}
function surface(n,m,point){
 const pts=[],uv=[],ix=[];
 for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
  const u=i/n,v=j/m,k=j*(n+1)+i;pts.push(...point(u,v));uv.push(u,v);
  if(j<m&&i<n)ix.push(k,k+n+1,k+1,k+1,k+n+1,k+n+2)
 }
 return geometry(pts,ix,uv)
}
// Collapse static local submeshes by material to reduce draw calls.
function batch(parent){
 const bins=new Map();parent.updateMatrixWorld(true);const inv=parent.matrixWorld.clone().invert();
 parent.traverse(m=>{
  if(!m.isMesh)return;
  let g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv,m.matrixWorld));
  if(!bins.has(m.material))bins.set(m.material,[]);bins.get(m.material).push(g);
 });
 parent.clear();
 for(const [mat,geos] of bins)mesh(parent,mergeGeometries(geos),mat)
}
function skybox(scene,fragment,uniforms={}){
 const m=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms,
 vertexShader:`varying vec3 dir; void main(){dir=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}`,
 fragmentShader:'varying vec3 dir;\n'+fragment});
 const sky=mesh(scene,new T.BoxGeometry(2,2,2),m);sky.frustumCulled=false;sky.renderOrder=100;return sky;
}
function particles(scene,points,color,amount){
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points,3));
 const m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{tint:{value:new T.Vector3(...color)}},
 vertexShader:`varying float a; void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(${amount.toFixed(2)}/max(.12,-p.z),1.,20.); a=smoothstep(.1,2.,-p.z)*(1.-smoothstep(8.,23.,-p.z));}`,
 fragmentShader:`varying float a;uniform vec3 tint;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(tint,a*(1.-smoothstep(.03,.5,r))*.72);}`});
 const cloud=new T.Points(g,m);scene.add(cloud);return cloud;
}
let W;
const story=document.querySelector('.story'), stage=document.querySelector('.stage'), canvas=document.querySelector('canvas');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let draw,renderer,failed=false,pending=0,lastP=-1,lastW=0,lastH=0;
function fallback(){
 document.documentElement.classList.remove('live');
 stage.style.removeProperty('--caption');lastP=-1;
}
function stop(){failed=true;fallback()}
function frame(){
 pending=0;
 if(reduced.matches||failed){fallback();return}
 try{
  if(!renderer){
   const settings={alpha:false,antialias:false,powerPreference:'low-power',stencil:false};
   const context=canvas.getContext('webgl2',settings);
   if(!context){stop();return}
   renderer=new T.WebGLRenderer({canvas,context,...settings});
   renderer.debug.onShaderError=()=>{throw new Error('Shader unavailable')};
   const scene=new T.Scene(), camera=new T.PerspectiveCamera(42,1,.08,145);
   draw=construct(scene,camera,renderer);
  }
  const w=stage.clientWidth,h=stage.clientHeight;
  if(!w||!h)return;
  const resized=lastW!==w||lastH!==h;
  if(resized){
   lastW=w;lastH=h;
   // Preserve the DOM at full device resolution. The canvas alone uses
   // nearest-neighbour scaling, with slightly finer sampling on phones.
   renderer.setPixelRatio(min(w<640?1:.75,960/w,Math.sqrt(600000/(w*h))));
   renderer.setSize(w,h,false)
  }
  const distance=story.offsetHeight-h;
  const p=distance>1?min(1,max(0,-story.getBoundingClientRect().top/distance)):0;
  if(p===lastP&&!resized)return;
  draw(p,w/h,resized);lastP=p;
  stage.style.setProperty('--caption',1-smooth(.03,.38,p));
  if(!document.documentElement.classList.contains('live')){
   document.documentElement.classList.add('live');if(location.hash==='#projects')document.querySelector('#projects').scrollIntoView();request()
  }
 }catch(e){stop();console.warn('Showing the still scene.',e.message)}
}
function request(){if(W&&!pending&&!failed&&!reduced.matches)pending=requestAnimationFrame(frame)}
canvas.addEventListener('webglcontextlost',stop);
addEventListener('resize',request);addEventListener('scroll',request,{passive:true});
addEventListener('pageshow',request);
reduced.addEventListener('change',()=>reduced.matches?fallback():request());
if('ResizeObserver' in window)new ResizeObserver(request).observe(stage);
document.querySelector(".enter").addEventListener("click",()=>{document.documentElement.classList.add("entering");setTimeout(()=>document.documentElement.classList.remove("entering"),0)});

// Use bundled bytes even on file:// and refuse a partial interactive scene.
async function load(){
 if (W || reduced.matches || failed) return;
 const unavailable=()=>{throw Error('Unexpected I/O in pure scene math')};
 const goose=Object.fromEntries(['write','print_i64','print_u64','print_f64','print_f32','print_bool','newline','abort','exit'].map(k=>[k,unavailable]));
 const bytes=Uint8Array.from(atob('__SCENE_BYTES__'),c=>c.charCodeAt(0));
 const {instance}=await WebAssembly.instantiate(bytes,{goose,env:{gs_sin:Math.sin,gs_cos:Math.cos}});
 W=instance.exports;W._start?.();request();
}
reduced.addEventListener('change',()=>load().catch(stop));
load().catch(stop);
// All pigments below are authored in display space. A single surface shader
// combines the pattern with analytic lighting. No textures or shadow targets.
function pigment(body,variant=0){
 const shared='varying vec3 localP, localFace, worldN, eye; varying vec2 st;\n';
 return new T.ShaderMaterial({
  side:T.DoubleSide,defines:{KIND:variant},
  vertexShader:shared+`
   void main(){
    vec4 world=modelMatrix*vec4(position,1.);
    worldN=(normalMatrix*normal)*mat3(viewMatrix);
    localFace=normal; localP=position; st=uv; eye=cameraPosition-world.xyz;
    gl_Position=projectionMatrix*viewMatrix*world;
   }`,
  fragmentShader:shared+`
   float sat(float x){return clamp(x,0.,1.);}
   float band(float a,float width,float x){
    float w=max(fwidth(x)*.55,.001);
    return 1.-smoothstep(width-w,width+w,abs(a-x));
   }
   void main(){
    vec3 V=normalize(eye),N=normalize(worldN);
    if(dot(V,N)<0.) N=-N;
    float rim=1.-sat(dot(V,N)); rim*=rim;
    vec3 col;
    ${body}
    gl_FragColor=vec4(col,1.);
   }`
 })
}

const skin=`vec3 L=normalize(vec3(-.46,.91,.27));
float key=dot(N,L);
float turn=smoothstep(-.76,.65,key);
vec3 deep=vec3(.23,.06,.32);
vec3 lit=vec3(1.,.39,.38);
float u=st.x,v=st.y;
#if KIND==0
 // Axial flame markings hug the mantle. Seam wraps around the body.
 float phi=u*6.283185;
 float flow=sin(phi*6.+v*8.);
 float stripes=sin(v*41.+2.2*flow+.9*sin(phi*12.-v*9.));
 float marking=smoothstep(.35,.86,stripes)*smoothstep(-.25,.45,flow)*smoothstep(.05,.35,v);
 deep=mix(deep,vec3(.65,.048,.27),v);
 lit=mix(vec3(1.,.24,.38),vec3(.968,.565,.42),v);
 col=mix(deep,lit,turn);
 col+=marking*vec3(.19,.215,.11);
 col+=vec3(.19,.055,.088)*sin(phi*12.+v*7.)*.46;
 col+=vec3(.07,.26,.32)*smoothstep(.79,.99,v);
#elif KIND==1
 col=mix(vec3(.29,.032,.28),vec3(1.,.52,.36),turn);
 col+=vec3(.12,.09,.055)*band(-.24,.07,localP.y);
#elif KIND==2
 // Translucent fin impression with radiating ribs and a bright margin.
 col=mix(vec3(.39,.04,.4),vec3(.97,.23,.36),turn);
 col=mix(col,vec3(.18,.72,.86),smoothstep(.57,1.,u)*.72);
 col+=vec3(.18,.12,.16)*smoothstep(.66,.98,sin(65.*v-3.*u))*u;
 col+=vec3(.27,.56,.44)*smoothstep(.92,1.,u);
#elif KIND==3
 // Tube UVs follow each curve from root to tip. Light inner pad and rings.
 vec3 localNormal=normalize(localFace);
 float pad=smoothstep(.24,.67,dot(localNormal,normalize(vec3(-localP.x,-.18,-localP.z))));
 float ring=smoothstep(.76,.98,sin(70.*u+2.*sin(v*6.283)));
 col=mix(vec3(.25,.046,.32),vec3(1.,.30,.35),turn);
 col+=vec3(.114,.094,.08)*ring;
 col=mix(col,vec3(1.,.67,.52),pad*(.36+.4*turn));
 col=mix(col,vec3(.14,.94,.92),smoothstep(.74,1.,u)*.68);
 col*=.74+.26*smoothstep(.0,.19,u);
#endif
float gloss=sat(dot(N,normalize(L+V)));
float caustic=sin(8.*localP.y+2.*sin(localP.x*4.+localP.z*3.));
col+=vec3(.146,.173,.202)*smoothstep(.79,.98,caustic)*turn;
col+=vec3(.65,.83,.87)*pow(gloss,38.)*.48;
col+=vec3(.23,.78,.96)*rim*(.55+.48*sat(N.y+.4));
col=mix(col,vec3(.006,.09,.17),smoothstep(4.,18.,length(eye))*.37);
`;

function construct(scene,camera,renderer){
 scene.fog=new T.FogExp2(0x021523,.065);
 const light=new T.DirectionalLight(0xaffffe,3.8);
 light.position.set(-3.6,6,2.3);scene.add(light,light.target);

 scene.add(new T.HemisphereLight(0x638fae,0x4a0c68,1.2));
 const back=new T.DirectionalLight(0x05dfff,4.7);
 back.position.set(4,3,-4);scene.add(back);
 const fill=new T.PointLight(0xff3467,19,8,1.4);fill.position.set(2.5,-1.7,3);scene.add(fill);
 skybox(scene,`
  float ray(float t){return pow(abs(sin(t*13.+.36*sin(t*34.))),7.) + .3*pow(abs(sin(41.*t+2.*sin(6.*t))),9.);}
  void main(){
   vec3 d=normalize(dir);float y=d.y;
   float f=(d.x+.66*d.z)/max(.22,1.15-y);
   float tint=pow(max(0.,dot(d,normalize(vec3(-.42,.72,-.84)))),4.);
   float beams=.62*ray(f)+.38*ray(f*.62+11.);
   float v=smoothstep(-.71,.83,y);
   vec3 sea=vec3(.002,.017,.059)+vec3(.003,.113,.146)*v;
   sea+=vec3(.007,.46,.56)*(tint+.065+pow(max(0.,dot(d,normalize(vec3(.91,.7,.03)))),8.)*.88)*(.31+beams*.82);
   sea+=vec3(.005,.115,.153)*pow(max(y,0.),4.);
   gl_FragColor=vec4(sea,1.);
  }`);
 const flesh=pigment(skin),face=pigment(skin,1),fin=pigment(skin,2),arm=pigment(skin,3);
 const pearl=paint(0xffdcbb,{emissive:0xff7464,emissiveIntensity:.92}),lit=solid(0x84ffff),snow=solid(0xe5ffff);
 const root=group(scene),hood=group(root);
 const body=surface(44,26,(u,v)=>{
  let a=u*TAU,r=W.mantle(v);
  return [r*cos(a),.16+2.37*v,.87*r*sin(a)-.24*v*v]
 });
 mesh(hood,body,flesh);
 const lamps=group(hood);
 for(let s of [-1,1]){
  const blade=surface(9,26,(u,v)=>{
   const h=.19+.81*v;
   return [s*(W.mantle(h)*.66+u*W.fin(v)),.16+h*2.37-.37*u*W.fin(v),W.undulate(v)*u-.24*h*h-.07]
  });
  mesh(hood,blade,fin);
  const row=[];
  for(let i=0;i<=25;i++){
   let t=i/25,h=.19+.81*t;
   row.push([s*(W.mantle(h)*.66+W.fin(t)),.16+h*2.37-.37*W.fin(t),W.undulate(t)-.24*h*h-.07]);
  }
  tube(hood,pearl,row,u=>.008+.017*sin(PI*u),25,6)
 }
 // Bright photophores trace the mantle instead of a flat surface texture.
 for(let j=0;j<12;j++){
  for(let i=0;i<13;i++){
   let t=.11+.061*i+.036*(j%2),a=j*TAU/12+.28*sin(t*5),r=W.mantle(t);
   let sz=(.012+.018*sin(t*PI))*between(.64,1.41);
   oval(lamps,j%3===0?lit:pearl,r*cos(a),.16+2.37*t,.87*r*sin(a)-.24*t*t,sz,sz*1.32,sz,6)
  }
 }
 batch(lamps);
 oval(root,face,0,.01,0,.71,.55,.63,32);
 oval(root,fin,0,.32,-.012,.725,.135,.64,30);
 for(let s of [-1,1]){
  const eye=group(root,s*.462,.023,.362);eye.rotation.y=s*.78;
  oval(eye,face,0,0,0,.344,.338,.275,26);
  oval(eye,lit,0,0,.114,.302,.292,.207,24);
  oval(eye,paint(0x061124,{metalness:.59,roughness:.09}),0,0,.151,.289,.276,.214,28);
  oval(eye,solid(0x02041a),0,.007,.291,.203,.197,.093,24);
  oval(eye,snow,-.077,.105,.354,.061,.067,.027,14);
  oval(eye,snow,.015,.055,.381,.019,.019,.01,9);
  oval(eye,lit,.09,-.142,.326,.035,.015,.015,9);
 }
 const limbs=[];
 for(let i=0;i<10;i++){
  let bone=group(root);limbs.push(bone);
  const points=Array.from({length:28},(_,j)=>{
   let t=i*2+j/27;
   return [W.arm_x(t),W.arm_y(t),W.arm_z(t)]
  });
  const curve=spline(points);
  tube(bone,arm,points,u=>max(.002,W.radius(i*2+u)),35,10);
  const cups=group(bone);
  for(let j=0;j<13;j++){
   let u=.13+.064*j,v=curve.getPointAt(u),r=W.radius(i*2+u);
   const inward=V(-v.x,-.26,-v.z).normalize();
   let cup=v.addScaledVector(inward,r*.94);
   oval(cups,(j%4===0?lit:pearl),cup.x,cup.y,cup.z,r*.34,r*.30,r*.34,6)
  }
  batch(cups)
 }
 
 // Basalt pillars and kelp stand at different distances from the lens.
 const reef=group(scene), basalt=[0x032234,0x04111e,0x063042].map(c=>new T.MeshLambertMaterial({color:c,flatShading:true})),kelp=[0x063749,0x073443,0x11526a].map(c=>paint(c,{side:T.DoubleSide}));
 for(let i=0;i<65;i++){
  const a=i*TAU/65,r=between(10,19),x=r*sin(a),z=r*cos(a),y=between(-10,-5);
  let rock=mesh(reef,new T.DodecahedronGeometry(1),pick(basalt),x,y,z);
  rock.scale.set(between(1.4,3.6),between(2,6),between(1.8,3.3));rock.rotation.z=between(-.34,.34);
  if(i%2===1)continue;
  for(let j=0;j<4;j++){
   let height=between(1.2,4.7),offset=between(-1,1),phase=between(0,TAU);
   const leaf=surface(1,10,(u,v)=>[x+offset+.32*sin(v*7+phase)+.26*(u-.5)*sin(PI*v),y-1+v*(height+3),z+.21*sin(v*5)+offset+.24*u*sin(phase)]);
   mesh(reef,leaf,pick(kelp))
  }
 }
 batch(reef);
 const flecks=[];
 for(let j=0;j<1650;j++)flecks.push(between(-14,13),between(-8,9),between(-13,11));
 particles(scene,flecks,[.35,.88,1],27);
 const bubbles=group(scene);
 const aqua=paint(0x057fab,{transparent:true,opacity:.36,roughness:.055,metalness:.42});
 for(let i=0;i<45;i++){
  const s=between(.024,.129),y=between(-4.5,5),x=(i%2?1:-1)*(3.3+.57*sin(y*1.5)+rand()*.83),z=between(-1,2.9);
  oval(bubbles,aqua,x,y,z,s,s,s,9);
  oval(bubbles,snow,x-s*.42,y+s*.48,z+s*.68,s*.17,s*.12,s*.17,6)
 }
 batch(bubbles);
 return (p,a,resize)=>{
  camera.aspect=a;camera.fov=43+max(0,.90-a)*39;camera.updateProjectionMatrix();
  camera.position.set(W.camera_x(p),W.camera_y(p),W.camera_z(p));
  camera.lookAt(0,W.target_y(p),0);camera.rotateZ(W.bank(p));
  root.position.y=W.heave(p);root.rotation.set(.06,W.turn(p),W.roll(p),'YXZ');
  hood.scale.y=W.jet(p);
  limbs.forEach((bone,i)=>{bone.rotation.z=W.pulse(2*i+p);bone.rotation.x=W.pulse(2*((i+4)%10)+p)*.67});
  renderer.render(scene,camera)
 }
}

