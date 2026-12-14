// Sector 5 uses the normal Co-Op roster, encounter actors, cast events and
// host snapshots. Only the host advances objectives, even during a reconnect.
const S5_CORE={x:0,y:-28,z:0};
const S5_LAYERS=[1000,1000,500];
const S5_BOSS=8;
const S5_SCENARIOS=["CORE_DEFENSE","KEY_RUN"];

class Sector5CoopManager {
  constructor(st,saved) {
    this.st=st;
    this.key={x:28.26,y:26,z:-46};
    this.screen={x:0,y:81.982,z:-77.96};
    this.meshes=[];
    this.holds=new Map();
    this.phase="WAITING";
    this.status="ACTIVE";
    this.scenario=null;
    this.wave=1;
    this.coreLayers=S5_LAYERS.slice();
    this.timerRunning=false;
    this.timerSeconds=150;
    this.downloadProgress=this.aelitaDrain=0;
    this.spawnIn=0;
    if(st.webgl) this.bindArt();
    if(saved) this.restore(saved,true);
    else if(st.isHost && !st.spec) {
      const override=new URLSearchParams(window.location?.search||"").get("sector5Scenario");
      // A dedicated stream keeps the draw independent of enemy and loot rolls.
      this.scenario=S5_SCENARIOS.includes(override) ? override :
        S5_SCENARIOS[Number(mulberry32(st.seed^0x53c00f)()>=.5)];
      this.phase=this.defense?"DEFEND":"FIND_KEY";
      st.wave=1;
      this.syncScene();
      if(this.defense && !st.travel) this.spawnWave();
    }
  }

  startMatch() {
    const st=this.st;
    if(!st.isHost || !this.scenario || this.status!=="ACTIVE" || st.travel?.started) return;
    if(st.travel) st.travel.started=true;
    if(this.defense) {
      if(!st.monsters.some(m=>m.alive)) this.spawnWave();
    } else if(!this.downloading) this.timerRunning=true;
  }

  get reason() {
    return this.defense?"All three waves cleared. Core secured.":"Celestial Interface download complete.";
  }

  get defense() { return this.scenario==="CORE_DEFENSE"; }
  get downloading() { return this.phase==="INTERFACE_DOWNLOAD"; }
  get radius() { return this.coreLayers[0]>0?6.8:this.coreLayers[1]>0?5.5:2.2; }

  bindArt() {
    const c=this.st.carthage;
    const find=(room,name)=>{
      let found;
      // GLTFLoader sanitizes node names. The material names and extras.part survive.
      c.rooms[room]?.traverse(o=>{
        if(o.isMesh && (o.userData.part===name || o.name===name || o.userData.sourceMaterial===name)) found=o;
      });
      if(!found) console.warn("[Sector 5] Missing "+room+".glb binding: "+name);
      return found;
    };
    this.meshes=["Lyoko | Outer shield R6.8","Lyoko | Inner shield R5.5","Lyoko | Heart • white cyan"]
      .map(name=>find("core",name));
    const anchor=(o,point)=>{
      if(!o) return;
      const centre=new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
      // The button and screen are above eye level. Keep the deck's surveyed Y.
      if(Number.isFinite(centre.x+centre.z)) Object.assign(point,{x:centre.x,z:centre.z});
    };
    anchor(find("zone","keyButton"),this.key);
    anchor(find("interface","Interface | Holographic cyan • #5CEBFF"),this.screen);
    for(let i=1;i<=14;i++) {
      const id="Trap "+String(i).padStart(2,"0");
      if(!c.traps[id]?.parts.length || !c.traps[id].offsets?.length)
        console.warn("[Sector 5] Missing zone.glb or scene.json binding: "+id);
    }
  }

  snapshot() {
    const {scenario,phase,status,timerRunning,timerSeconds,wave,downloadProgress,aelitaDrain}=this;
    return {scenario,phase,status,timerRunning,timerSeconds,wave,coreLayers:this.coreLayers.slice(),
      downloadProgress,aelitaDrain};
  }

  restore(s,initial=false) {
    if(!S5_SCENARIOS.includes(s?.scenario) || !Array.isArray(s.coreLayers) ||
       s.coreLayers.length!==3 || (this.scenario && this.scenario!==s.scenario)) return;
    if(this.status!=="ACTIVE" && s.status==="ACTIVE") return;
    if(!initial && this.scenario) {
      const hit=s.coreLayers.findIndex((hp,i)=>hp<this.coreLayers[i]);
      if(hit>=0) this.flash(hit);
    }
    for(const key of Object.keys(this.snapshot())) this[key]=s[key];
    this.coreLayers=s.coreLayers.slice();
    this.st.wave=s.wave;
    this.syncScene();
  }

  syncScene() {
    const c=this.st.carthage;
    c.coreRadius=this.radius;
    c.unlocked.value=this.defense || this.downloading;
    if(this.defense) c.keyAt=-10; // Initial parked pose, no switch animation.
    this.meshes.forEach((mesh,i)=>{if(mesh) mesh.visible=this.coreLayers[i]>0;});
  }

  flash(index) {
    const u=this.meshes[index]?.material.uniforms?.hitUntil;
    if(u) u.value=this.st.carthage.clock.value+.18;
  }

  hitCore(amount) {
    if(!this.st.isHost || !this.defense || this.status!=="ACTIVE" || !(amount>0)) return;
    for(let i=0;i<3 && amount>0;i++) {
      if(!this.coreLayers[i]) continue;
      const lost=Math.min(this.coreLayers[i],amount);
      this.coreLayers[i]-=lost;
      amount-=lost;
      this.flash(i);
    }
    this.syncScene();
    if(!this.coreLayers[2]) this.finish(false,"The Core of Lyoko was destroyed.");
  }

  finish(won,reason) {
    if(!this.st.isHost || this.status!=="ACTIVE" || this.st.matchOver) return;
    this.status=won?"VICTORY":"DEFEAT";
    this.timerRunning=false;
    if(won && this.st.travel) {
      // Keep the team in the live room until they choose a tunnel or end it.
      for(const m of this.st.monsters) if(m.alive) {m.alive=false;removeMonsterModel(this.st,m);}
      Object.assign(this.st.mission,{phase:LY_PHASE.waiting,target:255,age:0});
      return;
    }
    finishMatch(this.st,won?"Lyoko Warriors":"X.A.N.A.",reason);
  }

  spawn(type,x,y,z) {
    const st=this.st;
    const id=nextMonsterId(st);
    if(id==null) return;
    const m=addMonster(st,{id,type,x,y,z,fresh:true,yaw:Math.atan2(-x,-z)});
    directorState(st).recent.set(id,st.elapsed);
    return m;
  }

  spawnWave() {
    const st=this.st;
    st.monsters=st.monsters.filter(m=>m.alive);
    // The Creepers occupy the lip of the actual entry balcony. Leave its centre
    // and the transfer pad at Z=21 accessible to arriving players.
    for(const side of [-1,1]) this.spawn(6,side*2.55,-32,11.65);
    const lead=this.spawn(this.wave===3?S5_BOSS:6,0,-32,13.4);
    if(this.wave>=2) for(const side of [-1,1]) this.spawn(7,side*10,-26,7.5);
    if(this.wave===3 && lead) lead.fireCd=1.4;
    if(this.wave===1) for(const m of st.monsters) m.fireCd+=6;
  }

  // Reuse the normal telegraph and projectile path. The Core is a dedicated
  // target (seat 255), so damage is only scored if the shot reaches the shell.
  stepAttacker(m,dt) {
    const st=this.st;
    if(m.staggerT>0) {m.staggerT-=dt;return;}
    if(advanceLevitation(m,dt)) {m.cast=null;return;}
    if(m.type===7) m.y=-26+Math.sin(st.elapsed*1.4+m.id)*1.2;
    const aim=m.cast?.aim||S5_CORE;
    m.yaw=lerpAngle(m.yaw,Math.atan2(aim.x-m.x,aim.z-m.z),1-Math.exp(-dt*6));
    if(m.cast) {updateMonsterCast(st,m,dt);return;}
    if(!st.isHost || (m.fireCd-=dt)>0) return;
    const opponent=nearestWarrior(st,m);
    const harass=m.type!==S5_BOSS && (m.cycle||0)%3===2 && opponent && aiDist(m,opponent)<16;
    const target=harass?{x:opponent.x,y:opponent.y+.9,z:opponent.z}:S5_CORE;
    const seat=harass?opponent.seat:255;
    const attack=monsterAttackChoice(st,m,target,12);
    beginMonsterCast(m,attack,target,seat);
    queueEv(st,{k:"mon_cast",by:254,tgt:m.id,v1:attack,v2:seat,a:target.x,b:target.y,c:target.z});
  }

  coreContact(p,start) {
    if(!this.defense || p.targetSeat!==255 || projectileDistance(p,start,S5_CORE)>this.radius+p.rad) return false;
    this.hitCore(p.dmg);
    return true;
  }

  atKey(w) {return Math.abs(w.y-this.key.y)<2 && Math.hypot(w.x-this.key.x,w.z-this.key.z)<3.55;}
  atScreen(w) {
    return w && !w.inTower && !w.carthageTrip && Math.abs(w.y-this.screen.y)<2 &&
      w.z>this.screen.z && Math.hypot(w.x-this.screen.x,w.z-this.screen.z)<5.3;
  }

  activateKey(w) {
    if(!this.st.isHost || this.phase!=="FIND_KEY" || this.status!=="ACTIVE" || this.timerSeconds<=0 || !this.atKey(w)) return;
    this.startMatch();
    this.phase="INTERFACE_DOWNLOAD";
    this.timerRunning=false;
    this.syncScene();
    this.st.mission.age=0;
  }

  // The host validates proximity on receipt and again while filling. Short
  // leases allow key-up or a lost peer to stop the download without a stuck key.
  input(w,held) {
    const st=this.st;
    if(!w || !this.downloading || st.spec) return;
    const active=!!(held && w.alive && this.atScreen(w) && !missionControlsWarrior(st,w));
    if(st.isHost) {this.holds.set(w.seat,active?st.elapsed+.4:0);return;}
    if(active!==this.sending || (active && st.elapsed>=this.repeatAt)) {
      this.sending=active;this.repeatAt=st.elapsed+.24;
      queueEv(st,{k:"sector_hold",by:w.seat,tgt:255,v1:Number(active),v2:0,a:0,b:0,c:0});
    }
  }

  remoteInput(w,state,pressed) {
    if(!this.st.isHost || !this.downloading || !state || !w || state.char_id!==w.charId) return;
    const valid=pressed && (state.flags&FLAG_ALIVE) && !(state.flags&FLAG_INTERIOR) &&
      this.atScreen(state) && !missionControlsWarrior(this.st,w);
    this.holds.set(w.seat,valid?this.st.elapsed+.75:0);
  }

  // The existing mission ally flag also covers a player who leaves or runs
  // out of lives. Preserve the eliminated seat for the scoreboard.
  ensureEscort() {
    const st=this.st;
    const former=st.warriors.find(w=>w?.charId===1);
    if(former) Object.assign(former,{gone:true,alive:false,flags:0});
    if(!st.allyAelita) addMissionAlly(st);
  }

  stepEscort(a,dt) {
    const st=this.st,m=st.mission,P=LY_PHASE;
    // Physics caps a frame at 50 ms. Use elapsed time for timed objectives
    // but never award a whole download after a suspended tab resumes.
    const seconds=Math.min(.25,this.realDt??dt);
    if(!a?.alive || a.gone || a.inTower || a.passengerOf!=null || a.carthageTrip || a.virtT>0) return;
    if(a.ai && !missionControlsWarrior(st,a) && (!this.atScreen(a) || a.aiFlight)) {
      tickWarriorAbility(a,dt);
      const goal={x:1.35,y:81.982,z:-74.2};
      stepAIRoute(st,a,goal,dt,5,"interface",{allowFlight:true,urgent:true});
    }
    if(!a.alive || a.carthageTrip) return;
    const onDeck=a.y>80 && a.z< -55;
    // An AI escort can arrive ahead of a human taking the stairs. Wait for
    // a defender on the terrace before starting the ambush.
    if(m.phase===P.waiting && (!onDeck || (a.ai && !st.warriors.some(w=>w.alive && w.y>80 && w.z< -52)))) return;
    if(onDeck && (this.spawnIn-=dt)<=0) {
      const live=st.monsters.filter(o=>o.alive);
      st.monsters=live;
      if(live.length<3) {
        const x=live.some(o=>o.x<0)?5.2:-5.2;
        this.spawn(6,x,81.982,-66);
      }
      this.spawnIn=5.5;
    }
    if(m.phase===P.waiting) {
      if(scyEligible(st,a)) beginStalk(st,a);
    } else if(m.phase===P.grabbing) {
      holdCaptive(st,a,dt);
      this.aelitaDrain=Math.min(100,this.aelitaDrain+seconds*100/12);
      if(this.aelitaDrain>=100-1e-7) {
        this.aelitaDrain=100;
        this.finish(false,"The Scyphozoa fully drained Aelita.");
      }
    } else if(m.phase===P.returning) {
      if(m.age<LY_COOP.release+.05) lowerCaptive(st,a);
      retreatScyphozoa(st,dt);
      if(m.age>=LY_COOP.retreat) {m.phase=P.waiting;m.target=255;m.arrived=false;m.divert=false;}
    } else stepScyphozoaHost(st,dt);
    if(missionControlsWarrior(st,a) || !this.atScreen(a)) return;
    const held=st.warriors.some(w=>w?.alive && !w.gone && !missionControlsWarrior(st,w) &&
      this.atScreen(w) && this.holds.get(w.seat)>st.elapsed);
    if(held) this.downloadProgress=Math.min(100,this.downloadProgress+seconds*100/15);
    if(this.downloadProgress>=100-1e-7) {
      this.downloadProgress=100;
      this.finish(true,"Celestial Interface download complete.");
    }
  }

  destination(w) {
    if(!this.scenario || !w) return null;
    if(this.status==="VICTORY") {
      if(w.y<0) return {x:0,z:21,label:"Arena"};
      if(w.y>78) return {x:0,z:-70,label:"Data Tunnels"};
      return w.z> -22?{x:0,z:-22,label:"Gateway"}:{x:0,z:-48,label:"Elevator"};
    }
    const st=this.st;
    const pad=i=>{const [x,y,z]=st.transfers[i];return {x,y,z,label:this.st.carthage.labels[i]};};
    if(w.z>28 && w.y<50) return pad(3);
    if(w.y<0) return this.defense?null:pad(1);
    if(w.y>78) return this.downloading?{...this.screen,label:"Interface"}:pad(5);
    if(this.defense) return w.z< -22?{x:0,z:-21,label:"Arena"}:pad(0);
    if(w.z> -22 && w.y<13) return {x:0,z:-22,label:"Gateway"};
    if(this.downloading) return pad(4);
    return {...this.key,label:"Key"};
  }

  hud(focus,aelita) {
    const st=this.st,d=st.dom,box=d.sector5;
    if(!box) return;
    const m=st.mission,grabbing=m.phase===LY_PHASE.grabbing;
    // Retain the meter DOM between frames. Replacing the fill while its width
    // is changing restarts the transition on slower renderers.
    const layout=this.phase+(grabbing?"_drain":"");
    if(layout!==this.layout) {
      const track=(name,cls="")=>'<div class="s5-track '+cls+'" role="progressbar" aria-label="'+name+
        '" aria-valuemin="0"><i></i></div>';
      const labels=["Outer shield","Inner shield","Core"];
      box.innerHTML=this.defense?'<div class="s5-layers">'+labels.map((name,i)=>
        '<div>'+name+' · <span></span>'+track(name,i===2?"heart":"")+'</div>').join("")+'</div>':
        this.downloading?track("Interface download")+(grabbing?'<strong>Aelita drain · <span></span>%</strong>'+
          track("Aelita drain","s5-drain"):""):"";
      this.tracks=box.querySelectorAll(".s5-track");
      this.values=box.querySelectorAll("span");
      box.hidden=!this.tracks.length;
      this.layout=layout;
    }
    const fill=(i,value,max=100)=>{
      const track=this.tracks[i];
      const width=(value*100/max).toFixed(1)+"%";
      if(track.style.getPropertyValue("--progress")===width) return;
      track.style.setProperty("--progress",width);
      track.setAttribute("aria-valuemax",max);
      track.setAttribute("aria-valuenow",Math.floor(value));
    };
    let title="",task="";
    if(!this.scenario) {
      title="Sector 5";task="Waiting for the host…";
    } else if(this.defense) {
      title="Final Round · Wave "+this.wave+"/3";
      const boss=st.monsters.find(o=>o.type===S5_BOSS && o.alive);
      task=focus?.y<0?(boss?"Defeat Possessed William · "+boss.hp+" LP":"Defend the Core of Lyoko"):
        "Take the left Arena transfer to the Core";
      this.coreLayers.forEach((hp,i)=>{
        fill(i,hp,S5_LAYERS[i]);
        if(this.values[i].textContent!==String(hp)) this.values[i].textContent=hp;
      });
    } else if(!this.downloading) {
      const secs=Math.ceil(this.timerSeconds);
      title="The Key · "+String(Math.floor(secs/60)).padStart(2,"0")+":"+String(secs%60).padStart(2,"0");
      task=this.timerRunning?"Reach the Key Room and activate the pupil":"Leave the Arena to start the countdown";
    } else {
      title="The Key · Download "+Math.floor(this.downloadProgress)+"%";
      const danger=m.phase===LY_PHASE.stalking || m.phase===LY_PHASE.reaching;
      task=grabbing?"Free Aelita from the Scyphozoa":danger?"Repel the Scyphozoa":
        !this.atScreen(aelita)?"Escort Aelita to the Celestial Interface":
        this.atScreen(focus)?"Hold the action button to download":"Join Aelita at the Interface";
      fill(0,this.downloadProgress);
      if(grabbing) {
        fill(1,this.aelitaDrain);
        const percent=String(Math.floor(this.aelitaDrain));
        if(this.values[0].textContent!==percent) this.values[0].textContent=percent;
      }
    }
    if(this.status==="VICTORY") {
      title="VICTORY · "+this.reason;
      task=focus?.y>78?"Choose a Data Tunnel on the terrace":"Reach the Core Zone elevator for extraction";
    }
    if(d.topPill.textContent!==title) d.topPill.textContent=title;
    if(d.sub.textContent!==task) d.sub.textContent=task;
    d.sub.hidden=false;
    d.topPill.classList.toggle("s5-urgent",grabbing || (this.timerRunning && this.timerSeconds<=30));
  }

  step(dt) {
    const st=this.st;
    if(!st.isHost || st.spec || st.matchOver || this.status!=="ACTIVE" || !this.scenario) return;
    rosterHostStep(st);
    const team=st.warriors.filter(w=>w && !w.gone && !["gone","left"].includes(st.room?.st?.[w.addr]));
    if(!team.some(w=>w.alive)) {this.finish(false,"All warriors were devirtualized.");return;}
    st.mission.age+=dt;
    if(this.downloading && !st.allyAelita) {
      const human=team.find(w=>w.charId===1);
      if(!human || rosterSeat(st,human.seat)?.status===LY_STATUS.eliminated) {
        this.ensureEscort();
        Object.assign(st.mission,{phase:LY_PHASE.waiting,target:255,age:0,arrived:false,divert:false});
        st.allyAelita.alive=false;
      }
    }
    const ai=st.allyAelita;
    if(ai && !ai.alive) {
      this.reviveAt??=st.elapsed+LY_COOP.respawnDelay;
      if(st.elapsed>=this.reviveAt) {
        const anchor=team.find(w=>w.alive && !w.carthageTrip && w.grounded)||st.spawnPads[0];
        Object.assign(ai,findSafeSpawn(st,[anchor]),{hp:100,vx:0,vy:0,vz:0,navRoute:null,brain:null,flags:3});
        startVirtualization(st,ai,1);
        this.reviveAt=null;
      }
    }
    if(st.travel && !st.travel.started && !this.downloading) return;
    if(this.defense) {
      if(!st.monsters.some(m=>m.alive)) {
        if(this.wave===3) {this.finish(true,"All three waves cleared. Core secured.");return;}
        st.wave=++this.wave;
        this.spawnWave();
      }
    } else if(this.phase==="FIND_KEY") {
      if(!this.timerRunning && team.some(w=>w.alive && !w.inTower &&
          (Math.hypot(w.x,w.z)>22.05 || w.y<0 || w.y>22))) this.timerRunning=true;
      if(this.timerRunning) {
        this.timerSeconds=Math.max(0,this.timerSeconds-(this.realDt??dt));
        if(this.timerSeconds<1e-7) {
          this.timerSeconds=0;
          this.finish(false,"Time expired. The maze collapsed.");
        }
      }
    } else this.stepEscort(entityByChar(st,1),dt);
    if(!this.downloading && ai?.alive && !ai.carthageTrip && !(ai.virtT>0)) stepWarriorAI(st,ai,dt);
  }
}
