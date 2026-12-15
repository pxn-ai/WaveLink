// All moving add-ons use game coordinates in metres. The original Blender
// room batches and their UVs stay intact, including all four tube walls.
class Sector5TravelFX {
  constructor(seq) {
    this.seq=seq;
    this.st=seq.st;
    const T=THREE;
    this.unit=new T.BoxGeometry();
    this.glow=new T.MeshBasicMaterial({color:new T.Color(.16,2.1,3.8)});
    this.trim=new T.MeshStandardMaterial({color:0x327bc1,roughness:.4,metalness:.25});
    this.panel=new T.MeshStandardMaterial({color:0x153967,roughness:.46,metalness:.25});
    this.root=new T.Group();
    this.st.exterior.add(this.root);
    this.makeOrb();
    if(this.st.carthage) this.makeArchitecture();
    else this.makeSkyExit();
  }
  group(parent) {
    const g=new THREE.Group();parent.add(g);return g;
  }
  mesh(parent,geom,material,x=0,y=0,z=0) {
    const m=new THREE.Mesh(geom,material);
    m.position.set(x,y,z);parent.add(m);return m;
  }
  box(parent,mat,x,y,z,w,h,d) {
    const o=this.mesh(parent,this.unit,mat,x,y,z);
    o.scale.set(w,h,d);return o;
  }
  ring(parent,radius,width,arc=2*Math.PI,material=this.glow) {
    return this.mesh(parent,new THREE.TorusGeometry(radius,width,6,96,arc),material);
  }

  makeOrb() {
    const T=THREE;
    this.orb=this.group(this.root);
    // EP29: the capsule is a soft, near-white sphere, not a wireframe
    // reactor. Carthage opens it against a thin vertical pillar of light.
    this.floor=6;
    const shell=new T.ShaderMaterial({
      transparent:true,depthWrite:true,uniforms:{phase:{value:0}},
      vertexShader:`varying vec3 V,N; void main(){
        vec4 pos=modelViewMatrix*vec4(position,1.);
        V=-pos.xyz; N=normalMatrix*normal;
        gl_Position=projectionMatrix*pos;
      }`,
      fragmentShader:`varying vec3 V,N; uniform float phase;
      void main(){
        vec3 n=normalize(N);
        float rim=pow(1.-max(dot(normalize(V),n),0.),2.);
        float sheen=.5+.5*dot(n,normalize(vec3(-.6,.7,.7)));
        float seam=1.-smoothstep(.006,.028,abs(n.y-.05*sin(phase)));
        vec3 pearl=mix(vec3(.19,.32,.64),vec3(.99,1.,1.),.11+.87*pow(sheen,1.44));
        gl_FragColor=vec4(pearl+rim*.19+seam*.04,.91);
        #include <colorspace_fragment>
      }`
    });
    const radius=3.32;
    this.caps=[
      this.mesh(this.orb,new T.SphereGeometry(radius,48,24,0,2*Math.PI,0,Math.PI/2),shell),
      this.mesh(this.orb,new T.SphereGeometry(radius,48,24,0,2*Math.PI,Math.PI/2,Math.PI/2),shell)
    ];
    this.caps[0].rotation.z=this.caps[1].rotation.z=Math.PI/2;
    this.beam=this.group(this.root);
    this.beamMat=new T.MeshBasicMaterial({color:0xf0f8ff,transparent:true,opacity:0,
      blending:T.AdditiveBlending,depthWrite:false});
    this.mesh(this.beam,new T.CylinderGeometry(.22,.29,23,16,1,true),this.beamMat,0,11.25,0);
    this.beamWash=new T.MeshBasicMaterial({color:0x6aafff,transparent:true,opacity:0,
      blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide});
    this.mesh(this.beam,new T.CylinderGeometry(.47,.80,23,16,1,true),this.beamWash,0,11.3,0);
    this.burst=this.group(this.root);
    this.shards=new T.InstancedMesh(this.unit,this.glow,188);
    this.shards.frustumCulled=false;
    this.burst.add(this.shards);
    this.ripple=this.ring(this.burst,1,.014);
    this.ripple.rotation.x=Math.PI/2;
    this.ripple.position.y=-1.85;
  }

  makeSkyExit() {
    const T=THREE;
    const mat=new T.ShaderMaterial({
      side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      uniforms:{age:{value:0},strength:{value:0}},
      vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`uniform float age,strength;varying vec2 vUv;void main(){
        vec2 p=(vUv-.5)*vec2(1.,1.55);
        float r=length(p),ang=atan(p.y,p.x);
        float radius=mix(.29,.10,smoothstep(.1,.82,age));
        float edge=exp(-44.*abs(r-radius));
        float arcs=.60+.40*sin(ang*7.+age*12.);
        float core=exp(-r*r*34.);
        vec3 color=mix(vec3(.42,.58,1.),vec3(1.,.88,.96),core);
        gl_FragColor=vec4(color,(.58*core+.52*edge*arcs)*strength);
      }`
    });
    this.skyExit=this.mesh(this.root,new T.PlaneGeometry(15,10),mat);
    this.skyExit.visible=false;
  }

  bind(room,name,part=false) {
    const matches=[];
    this.st.carthage.rooms?.[room]?.traverse(o=>{
      if(o.isMesh && (part?o.userData.part===name:o.name===name || o.userData.sourceMaterial===name)) matches.push(o);
    });
    if(!matches.length) console.warn("[Sector 5] Missing "+room+".glb travel binding: "+name+"; using surveyed anchors.");
    return matches;
  }

  makeArchitecture() {
    const c=this.st.carthage,T=THREE;
    const centre=(objects,axis,fallback)=>{
      if(!objects.length) return fallback;
      const bounds=new T.Box3();
      for(const obj of objects) bounds.expandByObject(obj);
      const value=bounds.getCenter(new T.Vector3())[axis];
      return Number.isFinite(value)?value:fallback;
    };
    const eye=this.bind("arena","Arena | X.A.N.A. ice inlay");
    this.floor=centre(eye,"y",6);
    this.bind("arena","Arena | Porcelain light");
    this.bind("entry","entry",true);
    const car=this.bind("lift","liftCar",true);
    this.shaftZ=centre(car,"z",-48);
    this.guides=["lift","interface"].flatMap(room=>
      ["Zone | Blue guide","Zone | Ice signal • #66F0FF"].flatMap(n=>this.bind(room,n)));
    this.bind("interface","Socket | Blue steel");
    this.tubes=this.bind("tunnels","Transit | Cyan data matrix • #4CE8FF");
    this.bind("tunnels","Socket | Cyan light seals");
    this.gates=[];this.hatches=[];
    for(const side of [-1,1]) {
      const gate=this.group(c.rooms.arena);
      this.gates.push(gate);
      for(let i=0;i<4;i++) {
        this.box(gate,this.panel,0,.875+i*1.75,0,2.59,1.735,.42);
        this.box(gate,this.trim,.12*side,.875+i*1.75,.22,2.16,1.46,.1);
        this.box(gate,this.glow,-1.246*side,.875+i*1.75,.24,.052,1.62,.04);
      }
      const hatch=this.group(c.rooms.lift);
      this.hatches.push(hatch);
      this.box(hatch,this.panel,0,0,0,3.06,.19,5.03);
      this.box(hatch,this.glow,-1.45*side,0,0,.055,.22,4.98);
      for(let i=-2;i<=2;i++) this.box(hatch,this.trim,0,0,i,2.6,.26,.81);
    }
    this.platform=this.ring(c.rooms.lift,2.25,.057);
    this.platform.rotation.x=Math.PI/2;
    this.tube=this.group(this.root);
    this.iris=this.group(this.tube);
    this.iris.position.z=111.55;
    this.blades=[];
    for(let j=0;j<16;j++) {
      const arm=this.group(this.iris);
      arm.rotation.z=j*Math.PI/8;
      const blade=this.group(arm);
      this.box(blade,this.trim,3.94,0,0,8.05,3.21,.19);
      this.box(blade,this.glow,3.94,-1.52,0,7.98,.055,.26);
      this.box(blade,this.glow,-.073,0,0,.074,3.24,.25);
      this.blades.push(blade);
    }
    this.ring(this.iris,7.94,.13);
    this.ring(this.iris,8.49,.055);
    const lane=new T.MeshBasicMaterial({color:0x566bd1,transparent:true,opacity:.75,depthWrite:false,blending:T.AdditiveBlending});
    this.streaks=new T.InstancedMesh(this.unit,lane,98);
    this.streaks.frustumCulled=false;
    this.tube.add(this.streaks);
    this.checkpoints=[];
    const checkpointMat=new T.MeshBasicMaterial({color:0x6492fd,transparent:true,opacity:.25,depthWrite:false,blending:T.AdditiveBlending});
    const dataMat=new T.ShaderMaterial({
      side:T.BackSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      uniforms:{time:{value:0},opening:{value:0}},
      vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 vUv;uniform float time,opening;void main(){
        vec2 gp=vec2(vUv.x*33.,vUv.y*94.-time*7.2);
        vec2 f=abs(fract(gp)-.5);
        float seed=fract(sin(dot(floor(gp),vec2(63.1,17.81)))*16723.);
        float edge=max(f.x,f.y),size=.24+.16*seed;
        float pane=(1.-smoothstep(size,size+.03,edge))*(.14+.52*smoothstep(size-.08,size-.03,edge));
        float fade=smoothstep(0.,.035,vUv.y)*(1.-smoothstep(.94,1.,vUv.y));
        float flow=(.47+.42*smoothstep(.34,.81,seed))*(.70+.3*sin(time*2.+vUv.y*16.));
        gl_FragColor=vec4(vec3(.08,.31,.96),pane*flow*fade*opening);
      }`
    });
    this.tunnelData=this.mesh(this.tube,new T.CylinderGeometry(7.67,7.67,190,40,1,true),
      dataMat,0,0,208);
    this.tunnelData.rotation.x=Math.PI/2;
    for(let i=0;i<13;i++) {
      const ring=this.ring(this.tube,7.88,.03,5.2,checkpointMat);
      ring.position.z=117+14*i;ring.rotation.z=i*2.4;
      this.checkpoints.push(ring);
    }
    this.mouthSweep=this.mesh(this.tube,new T.CylinderGeometry(7.2,7.2,1.0,48,1,true),
      new T.MeshBasicMaterial({color:0xa9f3ff,transparent:true,opacity:0,side:T.DoubleSide,
        depthWrite:false,blending:T.AdditiveBlending}),0,0,112);
    this.mouthSweep.rotation.x=Math.PI/2;
    this.tunnelStar=this.mesh(this.tube,new T.PlaneGeometry(14,14),
      new T.ShaderMaterial({
        transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending,
        uniforms:{strength:{value:0}},
        vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`varying vec2 vUv;uniform float strength;void main(){
          vec2 p=vUv-.5;
          float r=length(p);
          float bloom=exp(-r*r*36.)*(1.-smoothstep(.35,.5,r));
          float glint=exp(-r*r*102.)*exp(-min(abs(p.x),abs(p.y))*65.);
          vec3 rgb=mix(vec3(.37,.20,1.),vec3(1.,.93,.9),glint);
          gl_FragColor=vec4(rgb,clamp(bloom*.52+glint*.48,0.,1.)*strength);
        }`
      }),0,0,305);
  }

  update() {
    const s=this.seq,t=s.age,c=this.st.carthage,state=s.state;
    const arrival=state==="TRANSPORTER_IN",pickup=state==="SCIPIO";
    this.orb.visible=pickup || arrival && t<S5_DROP+.47;
    this.beam.visible=arrival && t>S5_DROP-.29 && t<S5_DROP+.60;
    this.burst.visible=arrival && t>=S5_DROP && t<S5_DROP+.68;
    if(this.orb.visible) {
      const phase=clamp((t-1.25)/2.2,0,1);
      if(pickup) this.orb.position.set(s.origin[0],s.origin[1]+1.82+5*carthageEase((t-.96)/.42),s.origin[2]);
      else this.orb.position.set(0,this.floor+1.9+11.75*(1-phase)**2,0);
      const hatch=arrival?carthageEase((t-S5_DROP+.12)/.34):0;
      this.caps.forEach((cap,i)=>{
        const side=i===0?-1:1;
        cap.position.set(side*2.34*hatch,hatch*.35,0);
        cap.rotation.z=Math.PI/2+side*.32*hatch;
        cap.material.uniforms.phase.value=t;
      });
      const scale=pickup ? .09+.91*carthageEase(t/.88) : 1-carthageEase((t-S5_DROP-.10)/.37);
      this.orb.scale.setScalar(Math.max(.001,scale));
    }
    if(this.beam.visible) {
      this.beam.position.set(0,this.floor+.035,0);
      const power=carthageEase((t-S5_DROP+.29)/.25)*(1-carthageEase((t-S5_DROP)/.60));
      this.beamMat.opacity=.78*power;
      this.beamWash.opacity=.35*power;
    }
    if(this.burst.visible) {
      const u=clamp((t-S5_DROP)/.68,0,1);
      this.burst.position.set(0,this.floor+1.92,0);
      this.ripple.scale.setScalar(3.2+8*u);
      const m=new THREE.Matrix4();
      for(let i=0;i<this.shards.count;i++) {
        const a=i*2.39996,r=(1+u*3)*(1.15+(i%17)*.15),size=.047*(1-u);
        m.makeScale(size,size*2.1,size).setPosition(Math.cos(a)*r,(i%19)*.19-1.45+u*(i%7)-4*u*u,Math.sin(a)*r);
        this.shards.setMatrixAt(i,m);
      }
      this.shards.instanceMatrix.needsUpdate=true;
    }
    if(!c) {
      if(this.skyExit) {
        this.skyExit.visible=state==="SURFACE_ARRIVAL" && t<.96;
        if(this.skyExit.visible) {
          const gate=s5SkyGate(this.st);
          this.skyExit.position.set(gate.x,gate.y,gate.z);
          this.skyExit.rotation.y=gate.yaw;
          this.skyExit.material.uniforms.age.value=t;
          this.skyExit.material.uniforms.strength.value=.95*(1-carthageEase(t/.96));
          this.skyExit.scale.setScalar(1-.34*carthageEase(t/.96));
        }
      }
      return;
    }
    const up=state==="ELEVATOR_ASCENT",y=c.lift.maxY;
    const open=carthageEase((y-70)/7);
    for(let i=0;i<2;i++) {
      const side=i?1:-1;
      this.gates[i].position.set(side*(1.3+2.75*s.gate),6,-21.85);
      this.gates[i].visible=s.gate<1;
      this.hatches[i].position.set(side*(1.54+3.32*open),81.67,this.shaftZ);
      this.hatches[i].visible=open<1;
    }
    this.platform.visible=up || !!c.rider;
    this.platform.position.set(0,y+.117,this.shaftZ);
    this.platform.scale.setScalar(.96+.045*Math.sin(t*9));
    for(const obj of this.guides) {
      const u=obj.material.uniforms?.railY;
      if(u) u.value=up?38+47*((t*.76)%1):-100;
    }
    this.tube.visible=state==="TUNNEL_OPENING" || state==="TUNNEL_EXIT";
    const [dx,dz]=S5_TUNNELS[s.targetSector]||[0,0];
    for(const obj of this.tubes) {
      const u=obj.material.uniforms;
      if(u?.tunnelOpen) {u.tunnelAxis.value.set(dx,dz);u.tunnelOpen.value=s.opening;}
    }
    if(!this.tube.visible) return;
    this.tube.rotation.y=Math.atan2(dx,dz);
    const k=carthageEase((s.opening-.07)/.8);
    const clearing=state==="TUNNEL_OPENING" && s5EscapeBeat(t)==="CLEAR";
    this.mouthSweep.visible=clearing;
    if(clearing) {
      this.mouthSweep.position.z=111+13*k;
      this.mouthSweep.material.opacity=.82*Math.sin(Math.PI*k);
    }
    this.iris.rotation.z=k*.67;
    for(const blade of this.blades) {
      blade.position.x=8.4*k;blade.visible=k<1;
    }
    this.checkpoints.forEach((r,i)=>r.visible=s.opening>(i+.9)/14);
    this.streaks.visible=state==="TUNNEL_EXIT";
    this.tunnelData.visible=this.streaks.visible;
    this.tunnelData.material.uniforms.time.value=t;
    this.tunnelData.material.uniforms.opening.value=carthageEase(t/.31);
    this.tunnelStar.visible=this.streaks.visible;
    this.tunnelStar.material.uniforms.strength.value=.8*carthageEase((t-.82)/(S5_FLIGHT-.82));
    if(this.streaks.visible) {
      const m=new THREE.Matrix4();
      for(let i=0;i<this.streaks.count;i++) {
        const a=i*2.39996,r=5.68+.24*(i%9);
        m.makeScale(.022,.022,1.1+i%6+t).setPosition(r*Math.cos(a),r*Math.sin(a),111+(i*39.2+400-t*47)%188);
        this.streaks.setMatrixAt(i,m);
      }
      this.streaks.instanceMatrix.needsUpdate=true;
    }
  }


  camera() {
    const s=this.seq,st=this.st,t=s.age,cam=st.cam;
    if(!s.locked) return false;
    const v=(...args)=>new THREE.Vector3(...args);
    let p,look,fov=56,enter=1,exit=0;
    switch(s.state) {
      case "SCIPIO": {
        const [x,y,z]=s.origin;
        p=v(x+6+t*3,y+3.4+t*.8,z+9+t*1.5);look=v(x,y+1.7+3.2*carthageEase((t-.92)/.42),z);
        enter=carthageEase(t/.62);
        break;
      }
      case "TRANSPORTER_IN": {
        const k=clamp((t-1.25)/2.2,0,1),h=7.95+11.75*(1-k)**2;
        p=v(8.6-t*1.32,13+1.3*Math.cos(t*.71),11.4-t*.87);
        look=v(0,h,0);
        exit=carthageEase((t-S5_DROP)/.67);
        break;
      }
      case "ELEVATOR_ASCENT": {
        const y=st.carthage.lift.maxY;
        const off=carthageEase((t-3.63)/.72);
        p=v(-1.42+.42*Math.cos(t*.9),y+3.13,-45.75-off*2.7);
        look=v(.25,y+.98,-47.93-off*6.4);
        fov=74;
        enter=carthageEase(t/.55);exit=carthageEase((t-3.84)/.79);
        break;
      }
      case "TUNNEL_OPENING": {
        const [x,z]=S5_TUNNELS[s.targetSector], beat=s5EscapeBeat(t);
        const tall=cam.aspect<.8;
        const team=missionEntities(st).filter(w=>w.alive && !w.gone);
        const centre=v();
        for(const w of team) centre.add(v(w.x,w.y+.95,w.z));
        if(team.length) centre.multiplyScalar(1/team.length);
        if(beat==="BOARD") {
          const k=carthageEase(t/S5_ESCAPE_BOARD);
          p=v(8.0-3.2*k,85.65-.75*k,-59.4-2.6*k);
          look=v(.2,83.12,-68.6);
          if(team.length) {
            look.lerp(centre,tall?1:.64);
            if(tall) p.addScaledVector(p.clone().sub(centre).normalize(),2.5+Math.max(0,team.length-2)*1.5);
          }
          fov=tall?67:62;enter=carthageEase(t/.45);
        } else if(beat==="CLEAR" || beat==="HOLD") {
          const k=carthageEase((t-S5_ESCAPE_BOARD)/(S5_ESCAPE_DIVE-S5_ESCAPE_BOARD));
          p=v(x*125.5-z*(18-4.2*k),7.1-3.1*k,z*125.5+x*(18-4.2*k));
          look=v(x*111.55,0,z*111.55);fov=55;
        } else {
          const u=clamp((t-S5_ESCAPE_DIVE)/(S5_ESCAPE_OPEN-S5_ESCAPE_DIVE),0,1);
          const e=s5EscapeDive(s.targetSector,t),r=s5EscapeDive(s.targetSector,t+.14);
          const h=carthageEase(u/.79);
          const side=lerp(5.6,2.3,h);
          p=v(e.x-x*5*h-z*side, e.y+3.8+2.4*Math.sin(u*Math.PI),e.z-z*5*h+x*side);
          look=v(lerp(e.x,r.x,.16),lerp(e.y,r.y,.16)+.70,lerp(e.z,r.z,.16));
          if(team.length) {
            look.lerp(centre,tall?1:.47);
            if(tall) p.addScaledVector(p.clone().sub(centre).normalize(),2.1+Math.max(0,team.length-2));
          }
          fov=67+9*h;
        }
        break;
      }
      case "TUNNEL_EXIT": {
        const [x,z]=S5_TUNNELS[s.targetSector],u=clamp(t/S5_FLIGHT,0,1);
        const flight=s5EscapeFlight(t);
        const side=.36*Math.sin(u*Math.PI*2);
        const behind=flight.distance-7.35;
        p=v(x*behind-z*side,flight.y+2.65,z*behind+x*side);
        const aim=flight.distance+8.4;
        look=v(x*aim,flight.y+.2,z*aim);
        fov=60+16*carthageEase(u*1.75);
        break;
      }
      case "SURFACE_ARRIVAL": {
        const a=cameraWarrior(st)||st.warriors[0];
        const h=a.yaw||0,wide=1-carthageEase(t/1.45);
        const back=7.5+7*wide,side=6.4*wide;
        p=v(a.x-Math.sin(h)*back+Math.cos(h)*side,a.y+3.9+3.8*wide,
            a.z-Math.cos(h)*back-Math.sin(h)*side);
        look=v(a.x,a.y+.65-1.8*wide,a.z);
        // Start on the lip of the aperture, then tilt down to reveal the
        // sector. Keep the portal and emerging riders together in frame.
        const reveal=1-carthageEase((t-.16)/.49);
        const gate=s5SkyGate(st);
        look.lerp(v(gate.x,gate.y,gate.z),.52*reveal);
        fov=62+13*wide;
        exit=carthageEase((t-.82)/1.30);
        break;
      }
      default:return false;
    }
    cam.position.copy(p);cam.lookAt(look);
    if(enter<1 && s.cameraFrom) {
      cam.position.lerp(s.cameraFrom.position,1-enter);
      cam.quaternion.slerp(s.cameraFrom.quaternion,1-enter);
      fov=lerp(s.cameraFrom.fov,fov,enter);
    }
    if(exit>0) {
      const q=cam.quaternion.clone();
      // Blend to the collision-corrected gameplay view, including shoulder
      // offset, rather than guessing where the boom will end up.
      updateCamera(st,0,true);
      cam.position.lerp(p,1-exit);
      cam.quaternion.slerp(q,1-exit);
      fov=lerp(fov,56,exit);
    }
    cam.fov=fov;cam.updateProjectionMatrix();
    return true;
  }
}
