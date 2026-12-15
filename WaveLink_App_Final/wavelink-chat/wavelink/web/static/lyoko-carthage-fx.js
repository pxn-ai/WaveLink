// Carthage uses its own linear-light pass. Keep the other sectors' renderer settings intact.
function carthageMaterial(info, lights, clock, unlocked, zone, assets) {
  const T=THREE, name=info.name;
  const effect=name.startsWith("Transit |") ? "TUNNEL" :
    name.startsWith("Interface |") ? "SCREEN" : name.includes("shield R") ? "SHIELD" :
    name.startsWith("Launch | Energy") ? "BARRIER" : name.startsWith("Launch | Optical") ? "ION" :
    name.startsWith("Lyoko | Heart") ? "HEART" :
    name.startsWith("Berth |") ? "BERTH" : name.startsWith("Key | Countdown") ? "ALARM" :
    name.includes("Holographic sector") ? "GRID" : info.emit ? "LUMINOUS" : "SOLID";
  const transparent=["TUNNEL","SHIELD","SCREEN","BARRIER","GRID"].includes(effect);
  const uniforms={
    time:clock, unlocked, hitUntil:{value:-1},
    mood:assets?._mood || {value:new T.Vector4(1,1,1,0)},
    dissolveFront:assets?._dissolveFront || {value:-1},
    tunnelAxis:{value:new T.Vector2()},tunnelOpen:{value:0},railY:{value:-100},
    pattern:{value:effect==="TUNNEL"?assets.packets:assets.hologram},
    illum:{value:zone==="hangar" ? (name.startsWith("Skid |") ? 1.22 : .42) :
      zone==="zone" ? (name.startsWith("Key |") ? .35 : .51) : zone==="core" ? .62 : zone==="arena" ? .9 : .9},
    pigment:{value:new T.Color().fromArray(info.emit||info.base)},
    power:{value:info.power||1}, metal:{value:info.metal||0}, rough:{value:info.rough||.4},
  };
  // Size softens area-light highlights. Use only the original lights in this room.
  if(effect==="SOLID") {
    uniforms.sources={value:lights.map(l=>new T.Vector4(...l.pos,l.size))};
    uniforms.lightColor={value:lights.map(l=>new T.Vector3(...l.rgb))};
    uniforms.lightDir={value:lights.map(l=>new T.Vector4(...l.dir,l.area?1:0))};
  }
  return new T.ShaderMaterial({
    uniforms,name,defines:{[effect]:1,["ROOM_"+zone.toUpperCase()]:1,N_LIGHTS:lights.length},
    transparent,depthWrite:!transparent,side:effect==="SHIELD"?T.FrontSide:T.DoubleSide,
    vertexShader:`
      varying vec3 P,N;
      varying vec2 tex;
      void main(){
        tex=uv;
        P=(modelMatrix*vec4(position,1.)).xyz;
        N=normalize(mat3(modelMatrix)*normal);
        gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
      }`,
    fragmentShader:`
      varying vec3 P,N;
      varying vec2 tex;
      uniform vec3 pigment;
      uniform sampler2D pattern;
      uniform float power,time,metal,rough,illum,hitUntil,dissolveFront;
      uniform vec4 mood;
      uniform bool unlocked;
      uniform vec2 tunnelAxis;
      uniform float tunnelOpen,railY;
      #ifdef SOLID
        uniform vec4 sources[N_LIGHTS],lightDir[N_LIGHTS];
        uniform vec3 lightColor[N_LIGHTS];
      #endif
      float hash(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float line(float d,float width) {
        float aa=max(.0001,.5*fwidth(d));
        return 1.-smoothstep(width-aa,width+aa,abs(d));
      }
      void main(){
        vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.);
        vec3 v=normalize(cameraPosition-P);
        float rim=1.-abs(dot(n,v));
        float phase=min(1.,mod(time*24.,120.)/119.);
        vec3 rgb=pigment*power;
        float alpha=1.;
        #ifdef SOLID
          vec3 f0=mix(vec3(.04),pigment,metal);
          rgb=pigment*vec3(.12,.16,.22);
          for(int i=0;i<N_LIGHTS;i++){
            vec3 delta=sources[i].xyz-P;
            float d2=max(.001,dot(delta,delta));
            float size=sources[i].w;
            vec3 l=delta*inversesqrt(d2);
            float facing=mix(.25,max(0.,dot(-l,lightDir[i].xyz)),lightDir[i].w);
            float ndl=max(0.,dot(n,l));
            float spread=clamp(size*size*.052/d2,.0,.65);
            float a=min(1.,pow(rough,4.)+spread);
            float nh=max(0.,dot(n,normalize(l+v)));
            float ggx=a/pow(1.+(a-1.)*nh*nh,2.);
            vec3 fresnel=f0+(1.-f0)*pow(max(0.,1.-dot(v,normalize(l+v))),5.);
            vec3 radiance=.095*lightColor[i]*facing/(d2+.33*size*size);
            radiance=min(radiance,vec3(3.5,5.,10.));
            rgb+=radiance*ndl*(pigment*(1.-metal)+fresnel*ggx*.54);
          }
          rgb*=illum*vec3(.88,.98,1.1);
          #ifdef ROOM_INTERFACE
            rgb*=vec3(2.75,1.38,2.1);
            // Occlusion beneath the curved terminal and its projecting control panel.
            vec2 along=P.xz-vec2(0.,-77.3);
            if(P.y<82.24){
              float d=length(max(abs(along)-vec2(1.4,.63),0.));
              rgb*=1.-.54*exp(-d*2.4);
            }
          #elif defined(ROOM_HANGAR)
            rgb=rgb*vec3(1.12,.91,1.31)+vec3(.0024,.0027,.012);
          #elif defined(ROOM_ZONE)
            if(P.x<16.) rgb*=vec3(1.2,.98,1.46);
          #elif defined(ROOM_ARENA)
            rgb*=vec3(1.18,.94,1.18);
          #elif defined(ROOM_SHELL)
            // Approximate the reflection of the three broad studio softboxes.
            rgb*=.39+.61*max(0.,dot(normalize(P),n));
            vec3 ray=reflect(-v,n);
            for(int i=0;i<5;i++){
              vec3 d=sources[i].xyz-P;
              float radius=sources[i].w/max(length(d),1.);
              float ds=length(ray-normalize(d));
              rgb+=lightColor[i]*.00000145*smoothstep(.02,.45,n.y)*exp(-3.*ds*ds/max(.02,radius*radius));
            }
          #endif
        #elif defined(TUNNEL)
          float packets=texture2D(pattern,vec2(tex.x-phase,tex.y)).r;
          float density=.016+(1.3*packets+.51*pow(rim,3.2))*(gl_FrontFacing?1.:.22);
          // The blue emission is added to the transparent substrate in Blender.
          alpha=min(.99,.52+.45*density);
          rgb=(vec3(.00605,.13014,1.)*.45*(1.-density)+rgb*vec3(1.3,.95,1.9)*density)/alpha;
          // Four arms are batched in one mesh. Select one by signed distance
          // along its Blender axis, leaving the other three packet flows live.
          float along=dot(P.xz,tunnelAxis);
          if(along>93. && tunnelOpen>0.){
            float front=mix(90.,314.,tunnelOpen)-along;
            float open=smoothstep(-3.,4.,front);
            float wave=exp(-.17*front*front);
            float stripe=line(fract(along/12.)-.5,.012);
            alpha=mix(alpha,.105+.39*stripe,open)+.58*wave;
            rgb=mix(rgb,vec3(.05,.78,1.45)*(1.+stripe*2.5),open)+vec3(2.8,5.,5.6)*wave;
          }
        #elif defined(SCREEN)
          alpha=texture2D(pattern,vec2(tex.x,tex.y-phase)).r;
          rgb*=vec3(.96,.77,1.16);
        #elif defined(BARRIER)
          vec2 p=tex*29.;
          vec2 f=fract(p);
          float grid=max(line(f.x-.018,.018),line(f.y-.031,.031));
          float packet=step(.83,hash(floor(p)))*line(f.x-.5,.105)*line(f.y-.5,.29);
          alpha=.032+.063*grid+.24*packet;
        #elif defined(ION)
          float r=clamp(length(tex-.5)*2.,0.,1.);
          rgb=mix(vec3(.0,.022,.16),vec3(0.,.209,.565),r*r);
          rgb=power*mix(rgb*vec3(1.,.72,1.1),vec3(.08,.88,1.6),pow(r,16.));
        #elif defined(SHIELD)
          float ci=1.-rim,ior=1.19;
          float ct=sqrt(1.-(1.-ci*ci)/(ior*ior));
          float rs=(ci-ior*ct)/(ci+ior*ct);
          float rp=(ior*ci-ct)/(ior*ci+ct);
          alpha=pow(.5*(rs*rs+rp*rp),1.15);
        #elif defined(GRID)
          alpha=.022;
        #elif defined(HEART)
          rgb*=1.+.146*sin(12.56637*phase);
        #elif defined(BERTH)
          rgb*=1.+.31*sin(6.283185*phase);
        #elif defined(ALARM)
          if(unlocked) rgb=vec3(.02,.68,.95);
        #elif defined(LUMINOUS) && !defined(ROOM_CORE)
          rgb*=vec3(1.46,1.29,1.84);
        #endif
        #if defined(ROOM_LIFT) || defined(ROOM_INTERFACE)
          if(railY>0. && abs(P.x)<4. && abs(P.z+48.)<3.6)
            rgb+=vec3(.24,2.8,4.1)*exp(-.45*pow(abs(P.y-railY),2.));
        #endif
        #if defined(SHIELD) || defined(HEART)
          // Linear-light #FF2A3C goes through the existing HDR bright pass.
          float flash=smoothstep(0.,.12,hitUntil-time);
          rgb=mix(rgb,vec3(1.,.02315,.04519)*5.,flash);
          alpha=max(alpha,.48*flash);
        #endif
        rgb=rgb*mood.rgb + vec3(1.,.035,.075)*mood.a;
        gl_FragColor=vec4(rgb,alpha);
      }`
  });
}

function installCarthageArt(st,assets) {
  const T=THREE,c=st.carthage,meta=c.meta;
  const nebula=assets.sky;
  for(const map of [assets.packets,assets.hologram]) {
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.anisotropy=Math.min(8,st.renderer.capabilities.getMaxAnisotropy());
  }
  nebula.colorSpace=T.SRGBColorSpace;
  nebula.wrapS=T.RepeatWrapping;
  nebula.minFilter=T.LinearFilter;
  const sky=new T.Mesh(new T.SphereGeometry(300,128,64),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{dome:{value:nebula}},
    vertexShader:`varying vec3 dir;void main(){
      dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader:`uniform sampler2D dome; varying vec3 dir;void main(){
      vec3 d=normalize(dir);
      vec2 p=vec2(.5+atan(d.x,-d.z)*.15915494,.5+asin(d.y)*.31830989);
      gl_FragColor=texture2D(dome,p)*vec4(.74,.64,.8,1.);
    }`
  }));
  // The hero camera is inside the 300 m dome but very close to its edge.
  sky.name="Carthage • Celestial Dome";
  sky.renderOrder=-5;
  c.rooms={dome:sky};
  st.exterior.add(sky);
  const grid=new T.Group();
  c.grid=grid;
  c.liftParts=[]; c.buttonParts=[];
  const shaders=new Map();
  if(c.mood) assets._mood=c.mood;
  if(c.dissolveFront) assets._dissolveFront=c.dissolveFront;
  for(const [i,room] of assets.groups.entries()) {
    const zone=meta.zones[i];
    room.name="Carthage • "+zone;
    if(zone==="interface") room.userData.kind="CELESTIAL_INTERFACE";
    c.rooms[zone]=room;
    const lights=[...(meta.lights[zone]||[])];
    if(["interface","shell","tunnels"].includes(zone)) lights.push(...meta.lights.dome);
    if(zone==="zone") {
      // Clip spill from the switch and alarm sconces on the recessed back plate.
      for(let i=0;i<lights.length;i++) if(lights[i].pos[0]>27) {
        const l=lights[i];
        lights[i]={...l,rgb:l.rgb.map(v=>v*.045)};
      }
    }
    if(zone==="lift") lights.push(...meta.lights.zone.slice(0,4));
    const turning=[],entry=[];
    room.traverse(obj=>{
      if(!obj.isMesh) return;
      const part=obj.userData.part,name=obj.material.name;
      obj.userData.sourceMaterial=name;
      const key=zone+name;
      const local=part==="entry" ? lights.slice(0,5) : lights;
      const shaderKey=part==="entry"?"entry:"+name:key;
      if(!shaders.has(shaderKey)) shaders.set(shaderKey,carthageMaterial(meta.materials[name],local,c.clock,c.unlocked,zone,assets));
      obj.material.dispose();
      obj.material=shaders.get(shaderKey);
      if(part==="entry") entry.push(obj);
      if(part==="grid") turning.push(obj);
      if(part==="liftCar") c.liftParts.push({obj,base:obj.position.y});
      if(part==="keyButton") c.buttonParts.push({obj,base:obj.position.x});
      if(c.traps[part]) c.traps[part].parts.push({obj,base:obj.position.clone()});
      if(name.includes("Outer shield")) obj.renderOrder=3;
      if(name.includes("Inner shield")) obj.renderOrder=2;
    });
    if(entry.length) {
      c.rooms.entry=new T.Group();
      c.rooms.entry.add(...entry);
      st.exterior.add(c.rooms.entry);
    }
    if(turning.length) {room.add(grid);grid.add(...turning);}
    st.exterior.add(room);
  }
  const tower=buildWayTower(c.rooms.zone,assets.tower,st.towers[0],false);
  st.towerArt=[tower];st.towerMesh=tower;
  // Bake the small landing's footprint in tower-local metres, after GLTF transforms.
  tower.grp.updateMatrixWorld(true);
  const pos=new T.Vector3(),origin=tower.grp.position,adjusted=new Set();
  assets.tower.traverse(obj=>{
    if(!obj.isMesh) return;
    const geometry=obj.geometry,attr=geometry.attributes.position;
    if(!adjusted.has(attr)) {
      adjusted.add(attr);
      const inverse=obj.matrixWorld.clone().invert();
      for(let i=0;i<attr.count;i++) {
        pos.fromBufferAttribute(attr,i).applyMatrix4(obj.matrixWorld).sub(origin);
        const k=carthageRootScale(pos.x,pos.z);
        pos.x*=k;pos.z*=k;
        pos.add(origin).applyMatrix4(inverse);
        attr.setXYZ(i,pos.x,pos.y,pos.z);
      }
      attr.needsUpdate=true;
    }
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  });
  if(!st.warriors) c.rooms.zone.add(new T.HemisphereLight(0xedf7ff,0x6581bb,2.1));
  else installCarthageEffects(st);
  c.post=carthageGlow(st.renderer,assets.grade);
  st.disposables??=[];
  st.disposables.push(nebula,assets.grade,assets.packets,assets.hologram,c.post);
}

// Draw enclosed rooms only when visible. The open Arena gateway and elevator are shared boundaries.
function drawCarthage(st,cam=st.cam) {
  const c=st.carthage, p=cam.position;
  if(!st.exterior.visible) return st.renderer.render(st.scene,cam);
  const inside=p.y<0, bay=p.z>25 && p.y<50, outside=p.y>64||Math.hypot(p.x,p.y,p.z)>90;
  const rooms=Array.isArray(c.cinematicRooms)?c.cinematicRooms:outside?["dome","shell","tunnels","interface","lift"]:
    inside?["core"]:bay?["hangar"]:p.z> -18 && p.y<23?["arena","entry"]:
      ["arena","entry","zone","lift","interface","dome"];
  for(const [zone,obj] of Object.entries(c.rooms)) obj.visible=rooms.includes(zone);
  c.post.render(st.scene,cam);
}

// HDR bright pass, two separable quarter-resolution blur passes and AgX display transform.
function carthageGlow(renderer,grade) {
  const T=THREE, size=new T.Vector2(), scene=new T.Scene(), cam=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const hdr=renderer.extensions.has("EXT_color_buffer_float")||renderer.extensions.has("EXT_color_buffer_half_float");
  const options={type:hdr?T.HalfFloatType:T.UnsignedByteType};
  const main=new T.WebGLRenderTarget(1,1,options);
  grade.minFilter=T.LinearFilter;
  grade.generateMipmaps=false;
  const bloom=[0,1].map(()=>new T.WebGLRenderTarget(1,1,{...options,depthBuffer:false}));
  const vertexShader="varying vec2 p;void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}";
  function pass(uniforms,source) {
    return new T.ShaderMaterial({uniforms,vertexShader,toneMapped:false,depthWrite:false,depthTest:false,
      fragmentShader:"varying vec2 p;\n"+source});
  }
  const blur=pass({img:{value:null},stepUV:{value:new T.Vector2()},threshold:{value:0}},`
    uniform sampler2D img;
    uniform vec2 stepUV;
    uniform float threshold;
    void main(){
      vec3 sum=vec3(0.);
      for(int i=-6;i<=6;i++){
        vec3 c=texture2D(img,p+float(i)*stepUV).rgb;
        float lum=max(c.r,max(c.g,c.b));
        sum+=min(c,vec3(8.))*max(0.,1.-threshold/max(.001,lum))*exp(-.08*float(i*i));
      }
      gl_FragColor=vec4(sum*.161,1.);
    }`);
  const composite=pass({frame:{value:main.texture},glow:{value:bloom[1].texture},gain:{value:.1},
    lut:{value:grade},pixel:{value:new T.Vector2()}},`
    uniform sampler2D frame,glow,lut;
    uniform float gain;
    uniform vec2 pixel;
    // The 48 blue slices contain the Blender scene's exposure and AgX Medium High Contrast look.
    vec3 display(vec3 c){
      vec3 pos=clamp(log2(max(vec3(0.),c)*1024.+1.)/16.,0.,1.)*47.;
      vec2 a=vec2((pos.r+.5+48.*floor(pos.b))/2304.,(pos.g+.5)/48.);
      return mix(texture2D(lut,a).rgb,texture2D(lut,a+vec2(1./48.,0.)).rgb,fract(pos.b));
    }
    void main(){
      vec2 dx=vec2(pixel.x,0.),dy=vec2(0.,pixel.y);
      vec3 c=texture2D(frame,p).rgb;
      vec3 neighbors=texture2D(frame,p+dx).rgb+texture2D(frame,p-dx).rgb
                    +texture2D(frame,p+dy).rgb+texture2D(frame,p-dy).rgb;
      c=c*.62+neighbors*.095+gain*texture2D(glow,p).rgb;
      gl_FragColor=vec4(display(c),1.);
    }`);
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),blur);
  quad.frustumCulled=false;
  scene.add(quad);
  return {
    render(world,camera) {
      renderer.getDrawingBufferSize(size);
      const w=Math.max(1,Math.floor(size.x/4)),h=Math.max(1,Math.floor(size.y/4));
      main.setSize(size.x,size.y);
      renderer.setRenderTarget(main);
      renderer.render(world,camera);
      quad.material=blur;
      for(let i=0;i<2;i++) {
        bloom[i].setSize(w,h);
        blur.uniforms.img.value=i?bloom[0].texture:main.texture;
        blur.uniforms.threshold.value=i?0:hdr?.92:.7;
        blur.uniforms.stepUV.value.set(i?0:1/w,i?1/h:0);
        renderer.setRenderTarget(bloom[i]);
        renderer.render(scene,cam);
      }
      composite.uniforms.pixel.value.set(1/size.x,1/size.y);
      composite.uniforms.gain.value=camera.position.y<0 ? .06 : camera.position.y>66 ? .145 :
        camera.position.z>25 ? .26 : .175;
      quad.material=composite;
      renderer.setRenderTarget(null);
      renderer.render(scene,cam);
    },
    dispose(){for(const r of [main,...bloom,blur,composite,quad.geometry]) r.dispose();}
  };
}

// Live interactions share the scene's HDR glow. Keep these out of the camera tour.
function installCarthageEffects(st) {
  const T=THREE,c=st.carthage;
  const cyan=new T.Color(.16,3.8,5.6);
  const line=new T.MeshBasicMaterial({color:cyan});
  const ring=new T.TorusGeometry(1,.022,6,64);
  const arc=new T.TorusGeometry(1,.036,6,24,Math.PI*.47);
  const beam=new T.CylinderGeometry(1.14,1.14,2.8,48,1,true);
  c.pads=st.transfers.map(([x,y,z],i)=>{
    const group=new T.Group();
    group.position.set(x,y+.065,z);
    c.rooms[["arena","core","arena","hangar","lift","interface"][i]].add(group);
    const base=new T.Mesh(ring,line);
    base.rotation.x=-Math.PI/2;
    base.scale.setScalar(1.23);
    group.add(base);
    const arcs=new T.Group();
    for(let n=0;n<3;n++) {
      const segment=new T.Mesh(arc,line);
      segment.rotation.x=-Math.PI/2;
      segment.rotation.z=n*2*Math.PI/3;
      arcs.add(segment);
    }
    group.add(arcs);
    const scan=new T.Mesh(beam,new T.ShaderMaterial({
      transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
      uniforms:{phase:{value:0}},
      vertexShader:`varying vec2 p;
        void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 p; uniform float phase;
        void main(){
          float bar=floor(p.x*52.);
          float speed=fract(sin(bar*78.23)*815.79);
          float dash=fract(p.y*3.-phase*(3.+4.*speed)+speed);
          float data=step(.45,speed)*step(.63,fract(p.x*52.))*smoothstep(.72,.99,dash);
          float stripe=exp(-abs(p.y-phase)*48.);
          float fade=sin(phase*3.14159)*(1.-smoothstep(.82,1.,p.y));
          gl_FragColor=vec4(.07,1.9,3.6,fade*(.042+.35*data+.78*stripe));
        }`
    }));
    scan.position.y=1.4;scan.visible=false;
    group.add(scan);
    return {group,arcs,scan,pulseAt:-Infinity};
  });
  const sill=new T.Mesh(new T.BoxGeometry(5.6,.18,.57),new T.MeshStandardMaterial({color:0x234b82}));
  sill.position.set(0,81.892,-50.86);
  c.rooms.interface.add(sill);
  const wave=c.keyWave=new T.Mesh(ring,new T.MeshBasicMaterial({
    color:cyan,transparent:true,depthWrite:false,blending:T.AdditiveBlending
  }));
  wave.position.set(28.53,31.31,-46);
  wave.rotation.y=Math.PI/2;
  wave.visible=false;
  c.rooms.zone.add(wave);
}

function animateCarthageEffects(st) {
  const c=st.carthage;
  for(const [i,pad] of c.pads.entries()) {
    const ride=i===4 && c.rider;
    const phase=ride ? (c.time*1.4)%1 : clamp((c.time-pad.pulseAt)/.68,0,1);
    pad.scan.visible=phase>0 && phase<1;
    if(pad.scan.visible) pad.scan.material.uniforms.phase.value=phase;
    pad.arcs.rotation.y=c.time*.75+(ride?c.time*3:phase*Math.PI*2);
    pad.arcs.scale.setScalar(1+.34*Math.sin(phase*Math.PI));
  }
  if(c.keyAt!=null) {
    const age=c.time-c.keyAt;
    const press=carthageEase(age/.2)-.64*carthageEase((age-.34)/.4);
    for(const {obj,base} of c.buttonParts) obj.position.x=base+press*.28;
    const k=clamp((age-.1)/.95,0,1);
    c.keyWave.visible=k>0 && k<1;
    c.keyWave.material.opacity=1-k;
    c.keyWave.scale.setScalar(.62+3.1*(1-(1-k)**2));
  }
}

function carthageCamera(st,w,desired,look) {
  const c=st.carthage;
  if(w.carthageTrip?.i>=4) {
    Object.assign(desired,{x:w.x+.88,y:w.y+2.3,z:w.z+2.32});
    Object.assign(look,{x:w.x,y:w.y+1.13,z:w.z});
  } else if(c.keyAt!=null && atCarthageKey(w)) {
    const age=c.time-c.keyAt;
    const k=carthageEase(age/.23)*(1-carthageEase((age-1)/.48));
    if(k>0) {
      desired.x=lerp(desired.x,18.25,k);
      desired.y=lerp(desired.y,28.8,k);
      desired.z=lerp(desired.z,-44.2,k);
      look.x=lerp(look.x,28.4,k);look.y=lerp(look.y,30.24,k);look.z=lerp(look.z,-46,k);
    }
  }
}
