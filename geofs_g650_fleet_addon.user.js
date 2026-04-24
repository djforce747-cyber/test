// ==UserScript==
// @name         GeoFS Gulfstream Fleet Addon - Animated GLB
// @namespace    geofs-gulfstream-fleet
// @version      4.0
// @description  Bottom toolbar fleet selector with animated G650/G700 GLB models, livery selector, and GeoFS control-linked animations.
// @match        https://www.geo-fs.com/geofs.php*
// @match        https://geo-fs.com/geofs.php*
// @grant        none
// ==/UserScript==

(function () {
  "use strict";

  /**********************************************************************
   * STEP 1: HOST THE GLB FILES, THEN REPLACE THESE URLS.
   * GitHub raw files, jsDelivr, or your own server works.
   **********************************************************************/
  const MODEL_URLS = {
    G650: {
      Blue: "https://YOUR-HOST/g650_animated_blue.glb",
      Gold: "https://YOUR-HOST/g650_animated_gold.glb"
    },
    G700: {
      Blue: "https://YOUR-HOST/g700_animated_blue.glb",
      Gold: "https://YOUR-HOST/g700_animated_gold.glb"
    }
  };

  const state = {
    viewer: null,
    primitive: null,
    selectedJet: "G650",
    selectedLivery: "Blue",
    enabled: false,
    ready: false,
    gearDown: true,
    doorOpen: false,
    stairsOut: false,
    engineRunning: false,
    lastThrottle: 0
  };

  function waitForGeoFS() {
    if (window.geofs && geofs.aircraft && geofs.aircraft.instance && geofs.api && geofs.api.viewer && window.Cesium) {
      state.viewer = geofs.api.viewer;
      createToolbar();
      requestAnimationFrame(loop);
    } else {
      setTimeout(waitForGeoFS, 800);
    }
  }

  function getLLA() {
    return geofs.aircraft.instance.llaLocation || [0, 0, 0];
  }

  function getHPR() {
    const htr = geofs.aircraft.instance.htr || [0, 0, 0];
    let h = htr[0] || 0;
    let p = htr[1] || 0;
    let r = htr[2] || 0;
    if (Math.abs(h) > 7) h = Cesium.Math.toRadians(h);
    if (Math.abs(p) > 7) p = Cesium.Math.toRadians(p);
    if (Math.abs(r) > 7) r = Cesium.Math.toRadians(r);
    return new Cesium.HeadingPitchRoll(h, p, r);
  }

  function aircraftModelMatrix() {
    const lla = getLLA();
    const pos = Cesium.Cartesian3.fromDegrees(lla[1], lla[0], lla[2]);
    return Cesium.Transforms.headingPitchRollToFixedFrame(pos, getHPR());
  }

  async function loadSelectedModel() {
    removeModel();
    state.enabled = true;
    state.ready = false;

    const url = MODEL_URLS[state.selectedJet][state.selectedLivery];
    if (!url || url.includes("YOUR-HOST")) {
      alert("Replace MODEL_URLS in the userscript with your hosted .glb links first.");
      return;
    }

    const options = {
      url,
      modelMatrix: aircraftModelMatrix(),
      scale: 1.0,
      minimumPixelSize: 64,
      maximumScale: 200
    };

    try {
      if (Cesium.Model.fromGltfAsync) {
        state.primitive = await Cesium.Model.fromGltfAsync(options);
      } else {
        state.primitive = Cesium.Model.fromGltf(options);
      }
      state.viewer.scene.primitives.add(state.primitive);

      const readyPromise = state.primitive.readyPromise || Promise.resolve(state.primitive);
      readyPromise.then(() => {
        state.ready = true;
        playEngineLoop();
      });
    } catch (err) {
      console.error("Gulfstream addon model load failed:", err);
      alert("Model failed to load. Check your GLB URL and CORS settings.");
    }
  }

  function removeModel() {
    if (state.primitive) {
      try { state.viewer.scene.primitives.remove(state.primitive); } catch (e) {}
    }
    state.primitive = null;
    state.ready = false;
    state.enabled = false;
  }

  function playAnimation(name, opts = {}) {
    if (!state.ready || !state.primitive || !state.primitive.activeAnimations) return;
    try {
      state.primitive.activeAnimations.add({
        name,
        loop: opts.loop || Cesium.ModelAnimationLoop.NONE,
        removeOnStop: false,
        speedup: opts.speedup || 1.0
      });
    } catch (e) {
      // Some Cesium builds throw if animation name is not present. Safe to ignore.
      console.debug("Animation not available:", name);
    }
  }

  function playAnimationsStartingWith(prefix, opts = {}) {
    if (!state.ready || !state.primitive || !state.primitive.gltf || !state.primitive.gltf.animations) {
      // Fallback: known gear names from the generated package are not stable, so try common prefixes silently.
      return;
    }
    state.primitive.gltf.animations.forEach(a => {
      if (a.name && a.name.startsWith(prefix)) playAnimation(a.name, opts);
    });
  }

  function playEngineLoop() {
    if (!state.ready || !state.primitive) return;
    playAnimationsStartingWith("engine_spool_", { loop: Cesium.ModelAnimationLoop.REPEAT, speedup: 8 });
  }

  function readGeoFSControls() {
    const ac = geofs.aircraft.instance;
    const controls = ac.controls || geofs.controls || {};

    const throttle = Number(
      controls.throttle ?? controls.throttlePosition ?? ac.throttle ?? ac.engineThrottle ?? 0
    ) || 0;

    const gear = Number(
      controls.gearPosition ?? controls.gear ?? ac.gearPosition ?? 1
    );

    const flaps = Number(
      controls.flapsPosition ?? controls.flaps ?? ac.flapsPosition ?? 0
    ) || 0;

    const brakes = Number(
      controls.brakes ?? controls.brake ?? ac.brakes ?? 0
    ) || 0;

    return { throttle, gear, flaps, brakes };
  }

  function updateControlLinkedAnimations() {
    if (!state.enabled || !state.ready) return;
    const c = readGeoFSControls();

    // GEAR CONTROL: G key in GeoFS normally toggles gear.
    const gearDownNow = c.gear > 0.5;
    if (gearDownNow !== state.gearDown) {
      state.gearDown = gearDownNow;
      playAnimationsStartingWith(gearDownNow ? "gear_down_" : "gear_up_", { speedup: 1.0 });
    }

    // BRAKES CONTROL: use brake/parking brake as the entry door toggle when stopped/on ground.
    const doorNow = c.brakes > 0.35;
    if (doorNow !== state.doorOpen) {
      state.doorOpen = doorNow;
      playAnimation(doorNow ? "door_open" : "door_close");
    }

    // FLAPS CONTROL: any flap setting deploys the airstairs. Flaps up retracts stairs.
    const stairsNow = c.flaps > 0.15;
    if (stairsNow !== state.stairsOut) {
      state.stairsOut = stairsNow;
      playAnimation(stairsNow ? "stairs_deploy" : "stairs_retract");
    }

    // THROTTLE: engine fan animation speed illusion.
    if (Math.abs(c.throttle - state.lastThrottle) > 0.08) {
      state.lastThrottle = c.throttle;
      playAnimationsStartingWith("engine_spool_", {
        loop: Cesium.ModelAnimationLoop.REPEAT,
        speedup: Math.max(2, c.throttle * 14)
      });
    }
  }

  function loop() {
    if (state.enabled && state.primitive) {
      state.primitive.modelMatrix = aircraftModelMatrix();
      updateControlLinkedAnimations();
    }
    requestAnimationFrame(loop);
  }

  function createToolbar() {
    const css = document.createElement("style");
    css.textContent = `
      #gulfstreamFleetBar {
        position: fixed; left: 50%; bottom: 12px; transform: translateX(-50%);
        z-index: 999999; display: flex; gap: 10px; align-items: center;
        padding: 10px 14px; border-radius: 18px;
        background: rgba(8, 10, 14, 0.86); color: white;
        font-family: Arial, sans-serif; box-shadow: 0 8px 24px rgba(0,0,0,.35);
        backdrop-filter: blur(8px); user-select: none;
      }
      #gulfstreamFleetBar button, #gulfstreamFleetBar select {
        background: rgba(255,255,255,.12); color: white; border: 1px solid rgba(255,255,255,.22);
        border-radius: 12px; padding: 8px 10px; font-size: 13px; cursor: pointer;
      }
      #gulfstreamFleetBar button:hover { background: rgba(255,255,255,.22); }
      #gulfstreamFleetBar .title { font-weight: 700; margin-right: 4px; }
      #gulfstreamFleetBar .hint { opacity: .75; font-size: 12px; }
    `;
    document.head.appendChild(css);

    const bar = document.createElement("div");
    bar.id = "gulfstreamFleetBar";
    bar.innerHTML = `
      <span class="title">Gulfstream Fleet</span>
      <select id="gulfstreamJetSelect">
        <option value="G650">G650</option>
        <option value="G700">G700</option>
      </select>
      <select id="gulfstreamLiverySelect">
        <option value="Blue">Blue livery</option>
        <option value="Gold">Gold livery</option>
      </select>
      <button id="gulfstreamSpawn">Spawn / Update</button>
      <button id="gulfstreamRemove">Remove</button>
      <button id="gulfstreamDoor">Door</button>
      <button id="gulfstreamStairs">Stairs</button>
      <span class="hint">G=gear, brakes=door, flaps=stairs</span>
    `;
    document.body.appendChild(bar);

    document.getElementById("gulfstreamJetSelect").addEventListener("change", e => {
      state.selectedJet = e.target.value;
    });
    document.getElementById("gulfstreamLiverySelect").addEventListener("change", e => {
      state.selectedLivery = e.target.value;
    });
    document.getElementById("gulfstreamSpawn").addEventListener("click", loadSelectedModel);
    document.getElementById("gulfstreamRemove").addEventListener("click", removeModel);
    document.getElementById("gulfstreamDoor").addEventListener("click", () => {
      state.doorOpen = !state.doorOpen;
      playAnimation(state.doorOpen ? "door_open" : "door_close");
    });
    document.getElementById("gulfstreamStairs").addEventListener("click", () => {
      state.stairsOut = !state.stairsOut;
      playAnimation(state.stairsOut ? "stairs_deploy" : "stairs_retract");
    });
  }

  waitForGeoFS();
})();
