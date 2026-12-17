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
      if (view.warrior === null && !reduced()) frame = requestAnimationFrame(tick);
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

  // tools/games/lyoko/export_carthage.py exported these two exterior groups from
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
    for (const part of [model.hover, model.wings, model.shield]) if (part) part.visible = false;
    // Show the GLB's original stance. Only a resize needs another frame.
    model.mixer?.stopAllAction();
    view.dispose = () => disposeLyokoObject(scene);
    return (_, aspect) => {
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

  // Reuse the level palettes, characters and key from the actual game.
  function palsPreview(view, level) {
    const canvas = view.el, c = canvas.getContext("2d");
    const theme = PA_LEVELS[level]?.theme ?? 0;
    const lobby = !!canvas.closest(".gc-setup");
    animate(view, (width, height, t) => {
      const scale = Math.min(1.6, devicePixelRatio || 1, 1440 / Math.max(width, height));
      const w = Math.round(width * scale), h = Math.round(height * scale);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      const portrait = matchMedia("(max-width:700px) and (orientation:portrait), (max-width:580px) and (min-height:431px)").matches;
      const x = portrait ? .5 : lobby ? .27 : .72;
      const y = portrait ? (lobby ? .28 : .4) : .65;
      const unit = Math.min(w * (portrait ? .91 : .48) / 166, h * (portrait ? (lobby ? .2 : .34) : .53) / 90);
      paDrawSky(c, w, h, {core:{lvl:{theme}},anim:t}, 0, 0);
      c.save();
      c.translate(x * w, y * h);
      c.scale(unit, unit);
      const palette = PA_THEMES[theme];
      for (let id = 0; id < 4; id++) {
        const px = (id - 1.5) * 38, py = [4,-6,1,-11][id];
        c.fillStyle = palette.dirt;
        paRR(c, px-19, py, 38, 23, 6); c.fill();
        c.fillStyle = palette.dirt2;
        for (let i = -1; i <= 1; i++) paCirc(c, px + i * 10, py + 14, 2);
        c.fillStyle = palette.grass;
        paRR(c, px-20, py-1, 40, 10, 4); c.fill();
        c.fillStyle = palette.grass2;
        paRR(c, px-20, py-1, 40, 4, 2); c.fill();
        const jump = Math.max(0, Math.sin(t * 2.25 - id * 1.35)) ** 4;
        paDrawPal(c, px, py - 1 - jump * 8, id, {t, happy:true, facing:id < 2 ? 1 : -1, anim:jump > .1 ? 2 : 0});
      }
      paDrawKey(c, -1, -70 + Math.sin(t * 2.4) * 2.5, t);
      c.restore();
    });
  }

  GC.preview = async function (container, g, sector = 255, warrior = null) {
    const el = container.querySelector(".gc-model, .speedway canvas, .meadow canvas");
    if (current?.el === el && current.sector === sector && current.warrior === warrior) return;
    pause();
    if (!el) return;
    const view = current = {el, sector, warrior};
    el.classList.remove("fallback", "ready");
    if (g === "race") { racing(view, sector); return; }
    if (g === "pals") { palsPreview(view, sector); return; }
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
