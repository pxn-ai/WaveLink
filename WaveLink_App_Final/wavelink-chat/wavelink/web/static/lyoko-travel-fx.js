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
    const shell=new T.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms:{phase:{value:0}},
      vertexShader:`varying vec3 V,N; void main(){
        vec4 pos=modelViewMatrix*vec4(position,1.);
        V=-pos.xyz; N=normalMatrix*normal;
        gl_Position=projectionMatrix*pos;
      }`,
      fragmentShader:`varying vec3 V,N; uniform float phase;
      void main(){
        vec3 n=normalize(N);
        float rim=pow(1.-max(dot(normalize(V),n),0.),2.);
        float sweep=pow(.5+.5*cos(n.y*36.-phase*5.),16.);
        gl_FragColor=vec4(vec3(.035,.78,1.53)*(1.+3.8*rim+sweep),.14+.78*rim+.07*sweep);
      }`
    });
    this.shell=this.mesh(this.orb,new T.SphereGeometry(3.32,64,42),shell);
    this.core=this.mesh(this.orb,new T.SphereGeometry(.49,28,18),this.glow,0,.59,-.72);
    this.orbits=[];
    for(let i=0;i<3;i++) {
      const band=this.group(this.orb);
      for(let j=0;j<3;j++) {
        const arc=this.ring(band,3.46+i*.09,.018+i*.005,1.66);
        arc.rotation.z=j*2*Math.PI/3;
        const marker=this.box(band,this.glow,0,0,0,.074,.22,.064);
        marker.position.set(3.46+i*.09,0,0).applyQuaternion(arc.quaternion);
        marker.rotation.z=arc.rotation.z;
      }
      this.orbits.push(band);
    }
    this.burst=this.group(this.root);
    this.shards=new T.InstancedMesh(this.unit,this.glow,188);
    this.shards.frustumCulled=false;
    this.burst.add(this.shards);
    this.ripple=this.ring(this.burst,1,.014);
    this.ripple.rotation.x=Math.PI/2;
    this.ripple.position.y=-1.85;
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
    this.streaks=new T.InstancedMesh(this.unit,this.glow,98);
    this.streaks.frustumCulled=false;
    this.tube.add(this.streaks);
    this.checkpoints=[];
    for(let i=0;i<13;i++) {
      const ring=this.ring(this.tube,7.88,.043,5.2);
      ring.position.z=117+14*i;ring.rotation.z=i*2.4;
      this.checkpoints.push(ring);
    }
  }

  update() {
    const s=this.seq,t=s.age,c=this.st.carthage,state=s.state;
    const arrival=state==="TRANSPORTER_IN",pickup=state==="SCIPIO";
    this.orb.visible=pickup || arrival && t<S5_DROP+.17;
    this.burst.visible=arrival && t>=S5_DROP && t<S5_DROP+.97;
    if(this.orb.visible) {
      const phase=clamp((t-1.25)/2.2,0,1);
      if(pickup) this.orb.position.set(s.origin[0],s.origin[1]+1.82,s.origin[2]);
      else this.orb.position.set(0,this.floor+1.9+11.75*(1-phase)**2,0);
      this.shell.material.uniforms.phase.value=t;
      this.core.scale.setScalar(1+.19*Math.sin(t*9));
      this.orb.scale.setScalar((.09+.91*carthageEase(t/.88))*(pickup?1:1-carthageEase((t-S5_DROP)/.17)));
      this.orbits.forEach((o,i)=>o.rotation.set(.75+i*.6,.54*Math.cos(t+i),t*(i%2?1.2:-1.5)+i));
    }
    if(this.burst.visible) {
      const u=(t-S5_DROP)/.97;
      this.burst.position.set(0,this.floor+1.92,0);
      this.ripple.scale.setScalar(3.2+8*u);
      const m=new THREE.Matrix4();
      for(let i=0;i<this.shards.count;i++) {
        const a=i*2.39996,r=(1+u*3)*(1.15+(i%17)*.15),size=.087*(1-u);
        m.makeScale(size,size*2.1,size).setPosition(Math.cos(a)*r,(i%19)*.19-1.45+u*(i%7)-4*u*u,Math.sin(a)*r);
        this.shards.setMatrixAt(i,m);
      }
      this.shards.instanceMatrix.needsUpdate=true;
    }
    if(!c) return;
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
    this.iris.rotation.z=k*.67;
    for(const blade of this.blades) {
      blade.position.x=8.4*k;blade.visible=k<1;
    }
    this.checkpoints.forEach((r,i)=>r.visible=s.opening>(i+.9)/14);
    this.streaks.visible=state==="TUNNEL_EXIT";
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
        p=v(x+6+t*2,y+4+t,z+9);look=v(x,y+1.5,z);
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
      case "TUNNEL_OPENING":
      case "TUNNEL_EXIT": {
        const [x,z]=S5_TUNNELS[s.targetSector];
        const flying=s.state==="TUNNEL_EXIT",u=flying?clamp(t/S5_FLIGHT,0,1):0;
        const d=111.8+188.2*(.24*u+.76*u*u);
        const side=flying?-.7*Math.sin(u*Math.PI):1.3*(1-carthageEase(t/2));
        p=v(x*(d-7.35)-z*side,1.55+.48*Math.sin(u*Math.PI),z*(d-7.35)+x*side);
        look=v(x*(d+12),-.65,z*(d+12));
        fov=60+25*carthageEase(u*1.75);
        break;
      }
      case "SURFACE_ARRIVAL": {
        const a=cameraWarrior(st)||st.warriors[0];
        const h=a.yaw||0;
        p=v(a.x+Math.sin(h)*9,a.y+3.75,a.z+Math.cos(h)*9);
        look=v(a.x,a.y+1.2,a.z);fov=70;
        exit=carthageEase((t-1.1)/1.09);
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
