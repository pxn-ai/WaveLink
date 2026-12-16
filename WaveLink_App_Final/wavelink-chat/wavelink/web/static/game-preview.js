"use strict";
// Off-game artwork has its own renderer and models. It never mutates a match
// scene or starts a game clock. Reuse Carthage between slides and Random.
(() => {
  let current, renderer, globe, frame, resize;
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches ||
    document.documentElement.dataset.anim === "off";

  function pause() {
    cancelAnimationFrame(frame);
    resize?.disconnect();
    current?.dispose?.();
    current = null;
  }
  GC.stopPreview = function () {
    pause();
    globe?.dispose();
    globe = null;
    if (renderer) {
      renderer.domElement.remove();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer = null;
    }
  };

  function animate(view, draw) {
    const start = performance.now();
    let last = -Infinity;
    const tick = now => {
      if (view !== current || !view.el.isConnected) return;
      if (!reduced()) frame = requestAnimationFrame(tick);
      if (now - last < 32 || (Number.isFinite(last) && document.hidden) || document.querySelector(".carthage-tour[open]")) return;
      const w = view.el.clientWidth, h = view.el.clientHeight;
      if (!w || !h) return;
      last = now;
      draw(w, h, (now - start) / 1000);
    };
    resize = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      last = -Infinity;
      frame = requestAnimationFrame(tick);
    });
    resize.observe(view.el);
  }

  function light(scene, color, power, x, y, z) {
    const sun = new THREE.DirectionalLight(color, power);
    sun.position.set(x, y, z);
    scene.add(sun);
  }

  // tools/export_carthage.py exported these two exterior groups from
  // carthage_sector5_final.blend. No arena, physics, or interior downloads.
  function loadGlobe() {
    const scene = new THREE.Scene(), root = new THREE.Group(), clock = {value:0};
    scene.add(root, new THREE.HemisphereLight(0xc9ebff, 0x324795, 1.05));
    light(scene, 0xb4eeff, 3.4, -3, 5, 3);
    light(scene, 0x486aff, 4, 3, -1, 1);
    light(scene, 0x51ecff, 9, 1, 2, -2);
    const camera = new THREE.PerspectiveCamera(40, 1, 1, 1000);
    camera.position.z = 362;
    const packets = new THREE.TextureLoader().load(LY_ASSET_DIR + "carthage/packets.png");
    packets.wrapS = packets.wrapT = THREE.RepeatWrapping;
    let released = false;
    const ready = Promise.all(["shell", "tunnels"].map(async name => {
      const part = await loadWorldObject("carthage/" + name);
      if (released) { disposeLyokoObject(part); return; }
      root.add(part);
      part.traverse(mesh => {
        if (!mesh.isMesh) return;
        const m = mesh.material;
        if (m.name.startsWith("Transit |")) {
          mesh.material = carthageMaterial({name:m.name, emit:[.2,.85,1], power:1.6},
            [], clock, {value:false}, "tunnels", {packets});
          m.dispose();
        } else if (m.name.includes("light seals") || m.name.includes("tracing")) {
          m.emissive.copy(m.color).multiplyScalar(1.6);
        }
      });
    }));
    return {
      ready,
      draw(t) {
        clock.value = t;
        root.rotation.set(.32, .55 + t * .19, -.22, "ZXY");
        renderer.render(scene, camera);
      },
      dispose() { released = true; disposeLyokoObject(scene); packets.dispose(); },
    };
  }

  async function warriorView(view, id) {
    const model = await LYOKO.loadModel(LY_CHARS[id].slug);
    if (current !== view) { disposeLyokoObject(model.root); return; }
    const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1,1,2.02,-.12,.1,10);
    camera.position.z = 4;
    scene.add(model.root, new THREE.HemisphereLight(0xffffff, 0xffebfe, 1.6));
    light(scene, 0xfff9ef, 1.85, -2, 3, 4);
    light(scene, 0x99dfff, 3, 2, 1, -3);
    for (const part of model.equipment || []) part.visible = false;
    for (const part of [model.hover, model.wings, model.shield]) if (part) part.visible = false;
    model.root.rotation.y = .12;
    const bone = name => model.root.getObjectByName(name);
    const arm = bone("upperArmR"), elbow = bone("forearmR"), wrist = bone("handR"), head = bone("head");
    view.dispose = () => { model.mixer?.stopAllAction(); disposeLyokoObject(scene); };
    return (t, aspect) => {
      // The bundled rigs face +Z, with their right hand on the viewer's left.
      // Raise from idle, bend at the elbow, wave twice, then relax.
      const phase = reduced() ? 1 : t % 5.6;
      const ramp = Math.max(0, Math.min(1, phase / .48, (2.65 - phase) / .52));
      const lift = ramp * ramp * (3 - 2 * ramp);
      const wave = Math.sin((phase - .48) * 7.6) * lift;
      model.mixer?.setTime(t);
      if (arm && elbow && wrist) {
        arm.rotation.set(-.23 * lift, .08 * lift, -.06 - 1.18 * lift);
        elbow.rotation.set(-.14 * lift, .05 * lift, -1.66 * lift + .32 * wave);
        wrist.rotation.set(.05, -1.38 * lift, .21 * wave);
        if (head) head.rotation.z = .09 * lift + .018 * wave;
      } else if (model.rig?.armR) model.rig.armR.rotation.z = -2.55 * lift + .19 * wave;
      camera.left = -1.07 * aspect;
      camera.right = -camera.left;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    };
  }

  function racing(view, biome) {
    const canvas = view.el, g = canvas.getContext("2d");
    if (!RACE.glowSpr) RACE.sprites();
    animate(view, (w, h, t) => {
      const dpr = Math.min(1.5, devicePixelRatio || 1);
      if (canvas.width !== Math.round(w*dpr) || canvas.height !== Math.round(h*dpr)) {
        canvas.width = Math.round(w*dpr);
        canvas.height = Math.round(h*dpr);
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const location = biome === 255 ? Math.floor(t / 5) % (GC_BIOMES.length - 1) : biome;
      RACE.backdrop(g, w, h, t, location);
      const scale = Math.min(w, h) / 215;
      g.save();
      g.translate(w * .5, h * .68);
      g.scale(scale,scale);
      g.rotate(-Math.PI / 2);
      // Use the actual vehicles and colours for this location.
      for (const [seat, x, y] of [[1, 26, -17], [0, -13, 17]]) {
        g.save();
        g.translate(x + 6*Math.sin(1.5*t + seat*3), y + 3*Math.cos(t));
        if (seat) g.scale(.73, .73);
        g.rotate(seat ? .1 : -.1);
        const trail = g.createLinearGradient(-136, 0, -16, 0);
        trail.addColorStop(0, "transparent");
        trail.addColorStop(1, R_SEAT[seat]);
        g.fillStyle = trail;
        for (const dy of [-6, 4]) g.fillRect(-136, dy, 118, 2);
        RACE.drawCar(g, {s:seat, vx:80}, location);
        g.restore();
      }
      g.restore();
    });
  }

  GC.preview = async function (container, g, sector = 255, warrior = null) {
    const el = container.querySelector(".gc-model, .speedway canvas");
    if (current?.el === el && current.sector === sector && current.warrior === warrior) return;
    pause();
    if (!el) return;
    const view = current = {el, sector, warrior};
    el.classList.remove("fallback", "ready");
    if (g === "race") { racing(view, sector); return; }
    try {
      if (!renderer) {
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("webgl2", {alpha:true, antialias:true});
        if (!context) throw Error("WebGL 2 unavailable");
        renderer = new THREE.WebGLRenderer({canvas, context, alpha:true, antialias:true});
        renderer.setClearColor(0, 0);
        renderer.domElement.setAttribute("aria-hidden", "true");
      }
      let draw;
      if (warrior === null) {
        globe ??= loadGlobe();
        await globe.ready;
        draw = globe?.draw;
      } else draw = await warriorView(view, warrior);
      if (current !== view) return;
      el.replaceChildren(renderer.domElement);
      animate(view, (w, h, t) => {
        const ratio = Math.min(devicePixelRatio || 1, 1.6, 1200 / Math.max(w,h));
        const width = Math.round(w * ratio), height = Math.round(h * ratio);
        if (renderer.domElement.width !== width || renderer.domElement.height !== height) {
          renderer.setSize(width, height, false);
        }
        draw(t, w/h);
        el.classList.add("ready");
      });
    } catch (error) {
      if (current !== view) return;
      console.warn("Game preview unavailable", error);
      el.classList.add("fallback");
      if (warrior !== null) el.textContent = "3D preview unavailable";
    }
  };
})();
