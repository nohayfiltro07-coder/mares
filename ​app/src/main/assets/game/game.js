(() => {
  const container = document.getElementById('game-container');

  const state = {
    gold: 150,
    wood: 10,
    ammo: 15,
    food: 12,
    crew: 6,
    hp: 100,
    sailLevel: 1.0, // 0, 0.5, 1.0
    windAngle: 0.65,
    heading: 0,
    speed: 0,
    steerLeft: false,
    steerRight: false,
    nearTarget: null, // { type: 'port' | 'wreck', mesh, data }
    foodTimer: 0
  };

  // Escena Three.js
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c4a6e);
  scene.fog = new THREE.FogExp2(0x0c4a6e, 0.0045);

  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.5, 450);
  camera.position.set(0, 22, 28);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  container.appendChild(renderer.domElement);

  // Luces
  const hemiLight = new THREE.HemisphereLight(0xbae6fd, 0x082f49, 1.15);
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.35);
  dirLight.position.set(35, 50, 25);
  scene.add(dirLight);

  // Océano
  const seaGeo = new THREE.PlaneGeometry(700, 700, 64, 64);
  seaGeo.rotateX(-Math.PI / 2);
  const seaPos = seaGeo.attributes.position;
  const seaBaseY = new Float32Array(seaPos.count);
  for (let i = 0; i < seaPos.count; i++) {
    seaBaseY[i] = seaPos.getY(i);
  }
  const seaMat = new THREE.MeshStandardMaterial({
    color: 0x0369a1,
    roughness: 0.35,
    metalness: 0.2,
    flatShading: true
  });
  const sea = new THREE.Mesh(seaGeo, seaMat);
  scene.add(sea);

  // Barco del jugador (Balandra inicial)
  function createShipMesh(hullColor = 0x7c2d12, sailColor = 0xfef3c7) {
    const ship = new THREE.Group();

    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 1.2, 6.2),
      new THREE.MeshStandardMaterial({ color: hullColor, roughness: 0.7 })
    );
    hull.position.y = 0.5;
    ship.add(hull);

    const bow = new THREE.Mesh(
      new THREE.ConeGeometry(1.3, 2.4, 4),
      new THREE.MeshStandardMaterial({ color: hullColor, roughness: 0.7 })
    );
    bow.rotation.x = -Math.PI / 2;
    bow.rotation.z = Math.PI / 4;
    bow.scale.set(1, 1, 0.55);
    bow.position.set(0, 0.5, -4.1);
    ship.add(bow);

    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.18, 6.5, 8),
      new THREE.MeshStandardMaterial({ color: 0x451a03 })
    );
    mast.position.set(0, 3.6, -0.3);
    ship.add(mast);

    const sail = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 3.2, 0.15),
      new THREE.MeshStandardMaterial({ color: sailColor, side: THREE.DoubleSide })
    );
    sail.position.set(0, 4.1, -0.35);
    ship.add(sail);

    return ship;
  }

  const playerShip = createShipMesh(0x78350f, 0xfef9c3);
  scene.add(playerShip);

  // Puerto Comercial
  const portPos = new THREE.Vector3(38, 0, -45);
  const portGroup = new THREE.Group();
  portGroup.position.copy(portPos);

  const island = new THREE.Mesh(
    new THREE.CylinderGeometry(11, 16, 4.5, 12),
    new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 })
  );
  island.position.y = 1.2;
  portGroup.add(island);

  const dock = new THREE.Mesh(
    new THREE.BoxGeometry(4, 1.2, 13),
    new THREE.MeshStandardMaterial({ color: 0x92400e })
  );
  dock.position.set(-9, 0.8, 5);
  portGroup.add(dock);

  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.6, 1.1, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.4 })
  );
  beacon.position.set(2, 6, 0);
  portGroup.add(beacon);

  scene.add(portGroup);

  // Naufragios flotantes con suministros
  const wrecks = [];
  const wreckSpots = [
    new THREE.Vector3(-28, 0, -24),
    new THREE.Vector3(52, 0, 22),
    new THREE.Vector3(-55, 0, 48),
    new THREE.Vector3(14, 0, 62),
    new THREE.Vector3(-75, 0, -60)
  ];

  wreckSpots.forEach((pos, idx) => {
    const wGroup = new THREE.Group();
    wGroup.position.copy(pos);

    const crate1 = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 1.3, 1.6),
      new THREE.MeshStandardMaterial({ color: 0xb45309 })
    );
    crate1.position.set(0, 0.3, 0);
    wGroup.add(crate1);

    const crate2 = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 1.1, 1.2),
      new THREE.MeshStandardMaterial({ color: 0xd97706 })
    );
    crate2.position.set(1.8, 0.2, 1.1);
    wGroup.add(crate2);

    scene.add(wGroup);
    wrecks.push({
      id: idx,
      mesh: wGroup,
      active: true,
      respawnTimer: 0,
      loot: {
        gold: 25 + idx * 10,
        wood: 4 + (idx % 3) * 2,
        ammo: 5,
        food: 4
      }
    });
  });

  // UI refs
  const elGold = document.getElementById('stat-gold');
  const elWood = document.getElementById('stat-wood');
  const elAmmo = document.getElementById('stat-ammo');
  const elFood = document.getElementById('stat-food');
  const elCrew = document.getElementById('stat-crew');
  const elWind = document.getElementById('stat-wind');
  const elToast = document.getElementById('toast-msg');
  const btnContext = document.getElementById('btn-context');
  const btnSail = document.getElementById('btn-sail');

  function getWindLabel(angle) {
    const deg = ((angle * 180) / Math.PI % 360 + 360) % 360;
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
    return dirs[Math.round(deg / 45) % 8];
  }

  function showToast(msg) {
    elToast.textContent = msg;
  }

  function updateHUD() {
    elGold.textContent = state.gold;
    elWood.textContent = state.wood;
    elAmmo.textContent = state.ammo;
    elFood.textContent = state.food;
    elCrew.textContent = state.crew;
    elWind.textContent = getWindLabel(state.windAngle);
  }

  // Controles táctiles
  const bindHold = (id, onDown, onUp) => {
    const el = document.getElementById(id);
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      window.soundEngine.ensureContext();
      onDown();
    });
    const end = (e) => {
      e.preventDefault();
      if (onUp) onUp();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('pointerleave', end);
  };

  bindHold('btn-left', () => { state.steerLeft = true; }, () => { state.steerLeft = false; });
  bindHold('btn-right', () => { state.steerRight = true; }, () => { state.steerRight = false; });

  btnSail.addEventListener('click', () => {
    window.soundEngine.ensureContext();
    if (state.sailLevel >= 0.99) state.sailLevel = 0.5;
    else if (state.sailLevel >= 0.49) state.sailLevel = 0.0;
    else state.sailLevel = 1.0;
    btnSail.textContent = `⛵ Velas: ${Math.round(state.sailLevel * 100)}%`;
  });

  btnContext.addEventListener('click', () => {
    window.soundEngine.ensureContext();
    if (!state.nearTarget) return;

    if (state.nearTarget.type === 'port') {
      window.soundEngine.playPortBell();
      openPortModal();
    } else if (state.nearTarget.type === 'wreck' && state.nearTarget.data.active) {
      const w = state.nearTarget.data;
      w.active = false;
      w.respawnTimer = 25;
      w.mesh.visible = false;

      state.gold += w.loot.gold;
      state.wood += w.loot.wood;
      state.ammo += w.loot.ammo;
      state.food += w.loot.food;

      window.soundEngine.playPickup();
      showToast(`Rescatado: +${w.loot.gold} oro, +${w.loot.wood} madera, +${w.loot.ammo} balas, +${w.loot.food} comida`);
      updateHUD();
    }
  });

  // Modal de Puerto
  const portModal = document.getElementById('port-modal');
  const elPortGold = document.getElementById('port-gold');
  const elPortHp = document.getElementById('port-hp');

  function refreshPortModal() {
    elPortGold.textContent = state.gold;
    elPortHp.textContent = state.hp;
    updateHUD();
  }

  function openPortModal() {
    state.sailLevel = 0;
    btnSail.textContent = '⛵ Velas: 0%';
    refreshPortModal();
    portModal.classList.remove('hidden');
  }

  document.getElementById('btn-close-port').addEventListener('click', () => {
    portModal.classList.add('hidden');
    showToast('Zarpando del puerto...');
  });

  document.getElementById('buy-repair').addEventListener('click', () => {
    if (state.gold >= 25 && state.hp < 100) {
      state.gold -= 25;
      state.hp = Math.min(100, state.hp + 25);
      window.soundEngine.playCoin();
      refreshPortModal();
    }
  });

  document.getElementById('buy-ammo').addEventListener('click', () => {
    if (state.gold >= 20) {
      state.gold -= 20;
      state.ammo += 10;
      window.soundEngine.playCoin();
      refreshPortModal();
    }
  });

  document.getElementById('buy-wood').addEventListener('click', () => {
    if (state.gold >= 20) {
      state.gold -= 20;
      state.wood += 5;
      window.soundEngine.playCoin();
      refreshPortModal();
    }
  });

  document.getElementById('buy-food').addEventListener('click', () => {
    if (state.gold >= 15) {
      state.gold -= 15;
      state.food += 6;
      window.soundEngine.playCoin();
      refreshPortModal();
    }
  });

  document.getElementById('buy-crew').addEventListener('click', () => {
    if (state.gold >= 35) {
      state.gold -= 35;
      state.crew += 2;
      window.soundEngine.playCoin();
      refreshPortModal();
    }
  });

  document.getElementById('sell-wood').addEventListener('click', () => {
    if (state.wood >= 5) {
      state.wood -= 5;
      state.gold += 15;
      window.soundEngine.playCoin();
      refreshPortModal();
    }
  });

  // Modal de Opciones
  const optionsModal = document.getElementById('options-modal');
  const optScale = document.getElementById('opt-scale');
  const optOpacity = document.getElementById('opt-opacity');
  const optVolume = document.getElementById('opt-volume');
  const optQuality = document.getElementById('opt-quality');

  document.getElementById('btn-options').addEventListener('click', () => {
    window.soundEngine.ensureContext();
    optionsModal.classList.remove('hidden');
  });

  optScale.addEventListener('input', () => {
    const pct = Number(optScale.value);
    document.getElementById('lbl-scale').textContent = `${pct}%`;
    document.documentElement.style.setProperty('--hud-scale', (pct / 100).toFixed(2));
  });

  optOpacity.addEventListener('input', () => {
    const pct = Number(optOpacity.value);
    document.getElementById('lbl-opacity').textContent = `${pct}%`;
    document.documentElement.style.setProperty('--ctrl-opacity', (pct / 100).toFixed(2));
  });

  optVolume.addEventListener('input', () => {
    const pct = Number(optVolume.value);
    document.getElementById('lbl-volume').textContent = `${pct}%`;
    window.soundEngine.setVolume(pct / 100);
  });

  optQuality.addEventListener('change', () => {
    const q = optQuality.value;
    if (q === 'low') {
      renderer.setPixelRatio(1.0);
      scene.fog.density = 0.0065;
    } else if (q === 'medium') {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      scene.fog.density = 0.0045;
    } else {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.0));
      scene.fog.density = 0.003;
    }
  });

  document.getElementById('btn-test-audio').addEventListener('click', () => {
    window.soundEngine.playCannon();
  });

  document.getElementById('btn-close-options').addEventListener('click', () => {
    optionsModal.classList.add('hidden');
  });

  // Bucle principal
  let lastTime = performance.now();
  let clock = 0;

  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    clock += dt;

    // Oleaje
    for (let i = 0; i < seaPos.count; i++) {
      const x = seaPos.getX(i);
      const z = seaPos.getZ(i);
      const wave = Math.sin(x * 0.14 + clock * 2.1) * 0.45 + Math.cos(z * 0.14 + clock * 1.7) * 0.45;
      seaPos.setY(i, seaBaseY[i] + wave);
    }
    seaPos.needsUpdate = true;
    seaGeo.computeVertexNormals();

    // Giro y velocidad del barco
    const turnSpeed = 1.15;
    if (state.steerLeft) state.heading += turnSpeed * dt;
    if (state.steerRight) state.heading -= turnSpeed * dt;

    const crewFactor = Math.min(1.25, 0.65 + state.crew * 0.08);
    const windAlign = Math.cos(state.heading - state.windAngle);
    const windBonus = 1 + windAlign * 0.25;
    const targetSpeed = state.sailLevel * 14.0 * crewFactor * windBonus;
    state.speed += (targetSpeed - state.speed) * Math.min(1, dt * 2.5);

    const vx = -Math.sin(state.heading) * state.speed;
    const vz = -Math.cos(state.heading) * state.speed;

    playerShip.position.x = Math.max(-240, Math.min(240, playerShip.position.x + vx * dt));
    playerShip.position.z = Math.max(-240, Math.min(240, playerShip.position.z + vz * dt));
    playerShip.position.y = Math.sin(clock * 2.4) * 0.18;
    playerShip.rotation.y = state.heading;
    playerShip.rotation.z = (state.steerLeft ? -0.06 : state.steerRight ? 0.06 : 0) + Math.sin(clock * 2.0) * 0.03;

    // Consumo suave de provisiones al navegar
    if (state.speed > 1.5 && state.food > 0) {
      state.foodTimer += dt;
      if (state.foodTimer >= 22) {
        state.foodTimer = 0;
        state.food = Math.max(0, state.food - 1);
        updateHUD();
      }
    }

    // Reaparición de naufragios
    wrecks.forEach((w) => {
      if (!w.active) {
        w.respawnTimer -= dt;
        if (w.respawnTimer <= 0) {
          w.active = true;
          w.mesh.visible = true;
        }
      } else {
        w.mesh.position.y = Math.sin(clock * 2.2 + w.id) * 0.2;
        w.mesh.rotation.y += 0.25 * dt;
      }
    });

    // Detección de cercanía a Puerto o Naufragios
    state.nearTarget = null;
    const distPort = playerShip.position.distanceTo(portPos);

    if (distPort < 18) {
      state.nearTarget = { type: 'port', mesh: portGroup };
      btnContext.disabled = false;
      btnContext.textContent = '⚓ Entrar a Puerto';
    } else {
      let foundWreck = null;
      for (const w of wrecks) {
        if (w.active && playerShip.position.distanceTo(w.mesh.position) < 9.5) {
          foundWreck = w;
          break;
        }
      }
      if (foundWreck) {
        state.nearTarget = { type: 'wreck', mesh: foundWreck.mesh, data: foundWreck };
        btnContext.disabled = false;
        btnContext.textContent = '📦 Recoger Naufragio';
      } else {
        btnContext.disabled = true;
        btnContext.textContent = '⚓ Puerto / Recoger';
      }
    }

    // Cámara siguiendo al barco
    const desiredCamPos = new THREE.Vector3(
      playerShip.position.x + Math.sin(state.heading) * 20,
      19,
      playerShip.position.z + Math.cos(state.heading) * 22
    );
    camera.position.lerp(desiredCamPos, Math.min(1, dt * 4));
    camera.lookAt(playerShip.position.x, 1.5, playerShip.position.z);

    renderer.render(scene, camera);
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  updateHUD();
  requestAnimationFrame(animate);
})();
