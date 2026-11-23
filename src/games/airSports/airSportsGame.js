import * as THREE from 'three';

/**
 * Wii Sports Resort - Air Sports / Jeux Aériens (Island Flyover)
 * Full 3D Monoplane Cockpit POV Flight Simulator:
 * - Phone Pitch & Roll: Control flight stick (Climb, Dive, Bank, Turn)
 * - [A] Button Held: Engine Boost / Full Throttle
 * - [B] Button Held: Air Brake / Engine Idle Glide
 * - Rapid Wrist Flick: Barrel Roll / Aileron Roll stunt!
 * - Fly through rings & pop island balloons!
 */
export class AirSportsGame {
  constructor(scene, camera, soundManager, motionEngine) {
    this.scene = scene;
    this.camera = camera;
    this.soundManager = soundManager;
    this.motionEngine = motionEngine;

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.score = 0;
    this.balloonsPopped = 0;
    this.flightSpeed = 22.0; // m/s
    this.planePos = new THREE.Vector3(0, 35, 0);
    this.planeRot = new THREE.Euler(0, 0, 0, 'YXZ');
    this.propellerAngle = 0;

    this.isBoost = false;
    this.isBraking = false;

    this.buildWuhuIslandTerrain();
    this.initCockpitAndPlaneRig();
    this.initFloatingRingsAndBalloons();
    this.initHUD();
    this.bindControls();
  }

  buildWuhuIslandTerrain() {
    // Vast Ocean Horizon
    const oceanGeo = new THREE.PlaneGeometry(800, 800);
    const oceanMat = new THREE.MeshStandardMaterial({
      color: 0x0984e3,
      roughness: 0.1,
      metalness: 0.2,
    });
    this.ocean = new THREE.Mesh(oceanGeo, oceanMat);
    this.ocean.rotation.x = -Math.PI / 2;
    this.ocean.position.y = -0.5;
    this.group.add(this.ocean);

    // Wuhu Island Central Volcano Mountain
    const volcanoGeo = new THREE.ConeGeometry(75, 55, 24);
    const volcanoMat = new THREE.MeshStandardMaterial({
      color: 0x27ae60,
      roughness: 0.85,
    });
    const volcano = new THREE.Mesh(volcanoGeo, volcanoMat);
    volcano.position.set(0, 27, -150);
    this.group.add(volcano);

    // Volcanic crater rim
    const craterGeo = new THREE.TorusGeometry(18, 5.5, 12, 24);
    const craterMat = new THREE.MeshStandardMaterial({ color: 0x4b6584, roughness: 0.9 });
    const crater = new THREE.Mesh(craterGeo, craterMat);
    crater.rotation.x = Math.PI / 2;
    crater.position.set(0, 54, -150);
    this.group.add(crater);

    // Island Coast & Palm Groves
    for (let i = 0; i < 18; i++) {
      const hillGeo = new THREE.DodecahedronGeometry(14 + Math.random() * 12);
      const hillMat = new THREE.MeshStandardMaterial({ color: 0x2ecc71, roughness: 0.8 });
      const hill = new THREE.Mesh(hillGeo, hillMat);
      const angle = (i / 18) * Math.PI * 2;
      const radius = 90 + Math.random() * 30;
      hill.position.set(Math.cos(angle) * radius, 6, -150 + Math.sin(angle) * radius);
      this.group.add(hill);
    }
  }

  initCockpitAndPlaneRig() {
    this.planeRig = new THREE.Group();
    this.group.add(this.planeRig);

    // Red Fuselage Nose & Cowling
    const noseGeo = new THREE.ConeGeometry(0.85, 2.2, 12);
    const noseMat = new THREE.MeshStandardMaterial({ color: 0xd63031, roughness: 0.3 });
    const nose = new THREE.Mesh(noseGeo, noseMat);
    nose.rotation.x = -Math.PI / 2;
    nose.position.set(0, 0, -1.8);
    this.planeRig.add(nose);

    // Spinning Wooden Propeller
    this.propellerGroup = new THREE.Group();
    this.propellerGroup.position.set(0, 0, -2.9);

    const bladeGeo = new THREE.BoxGeometry(0.12, 1.6, 0.03);
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0xf39c12 });
    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    this.propellerGroup.add(blade);

    const spinnerGeo = new THREE.SphereGeometry(0.18, 12, 12);
    const spinnerMat = new THREE.MeshStandardMaterial({ color: 0x2d3436, metalness: 0.8 });
    const spinner = new THREE.Mesh(spinnerGeo, spinnerMat);
    this.propellerGroup.add(spinner);

    this.planeRig.add(this.propellerGroup);

    // Yellow Biplane Wings in view
    const wingGeo = new THREE.BoxGeometry(6.5, 0.08, 0.95);
    const wingMat = new THREE.MeshStandardMaterial({ color: 0xf1c40f, roughness: 0.4 });
    const topWing = new THREE.Mesh(wingGeo, wingMat);
    topWing.position.set(0, 0.8, -1.2);
    this.planeRig.add(topWing);

    const botWing = new THREE.Mesh(wingGeo, wingMat);
    botWing.position.set(0, -0.4, -1.2);
    this.planeRig.add(botWing);

    // Cockpit Instrument Dashboard
    const dashGeo = new THREE.BoxGeometry(1.2, 0.55, 0.08);
    const dashMat = new THREE.MeshStandardMaterial({ color: 0x2c3e50 });
    const dash = new THREE.Mesh(dashGeo, dashMat);
    dash.position.set(0, 0.15, -0.75);
    this.planeRig.add(dash);
  }

  initFloatingRingsAndBalloons() {
    this.balloons = [];
    const colors = [0xff7675, 0x74b9ff, 0x55efc4, 0xfdcb6e, 0xa29bfe];

    // Distribute 10 floating balloons along the island flight path
    for (let i = 0; i < 10; i++) {
      const balloonGroup = new THREE.Group();

      const bGeo = new THREE.SphereGeometry(2.4, 16, 16);
      const bMat = new THREE.MeshStandardMaterial({
        color: colors[i % colors.length],
        roughness: 0.2,
      });
      const balloon = new THREE.Mesh(bGeo, bMat);
      balloonGroup.add(balloon);

      // Gold Target Ring around balloon
      const ringGeo = new THREE.TorusGeometry(3.8, 0.18, 8, 24);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xf1c40f });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      balloonGroup.add(ring);

      const angle = (i / 10) * Math.PI * 2;
      const bx = Math.sin(angle) * 75;
      const by = 28 + Math.sin(i * 2) * 14;
      const bz = -150 + Math.cos(angle) * 75;

      balloonGroup.position.set(bx, by, bz);
      this.group.add(balloonGroup);

      this.balloons.push({ group: balloonGroup, popped: false, x: bx, y: by, z: bz });
    }
  }

  initHUD() {
    this.hudContainer = document.createElement('div');
    this.hudContainer.id = 'air-sports-hud';
    document.body.appendChild(this.hudContainer);

    this.hudContainer.innerHTML = `
      <div class="bowling-scorecard" style="top: 76px; right: 24px; min-width: 260px;">
        <div class="score-header">WII ADA TURU (UÇAK)</div>
        <div class="score-total" id="air-score-txt" style="font-size: 28px; color: #fd79a8;">0 PUAN</div>
        <div style="font-size: 14px; font-weight: 800; color: #55efc4; margin-top: 4px;" id="air-balloon-txt">BALON: 0 / 10</div>
        <div style="font-size: 13px; color: #94a3b8; margin-top: 2px;" id="air-alt-txt">İRTİFA: 35m • HIZ: 80 KM/S</div>
      </div>

      <div class="bowling-controls-banner">
        <div class="control-tip primary">
          <span class="ctrl-icon">🛩️ UÇAK UÇUŞU:</span>
          <span>Telefonu Uçak Gibi Tut (Öne/Arkaya/Sağa/Sola Yatır) ➔ [A] Basılı Tut: GAZ / BOOST! ➔ [B]: HAVA FRENİ!</span>
        </div>
        <div class="control-tip secondary">
          <span class="ctrl-sub">🎈 ADA TURU: Altın halkalardan geçerek balonları patlat</span>
          <span class="ctrl-sub">⌨️ PC Test: <strong>W/S</strong> Dalış/Tırmanış, <strong>A/D</strong> Dönüş, <strong>SPACE/A</strong> Boost, <strong>B</strong> Fren</span>
        </div>
      </div>
    `;
  }

  bindControls() {
    this.btnListener = (btn, pressed) => {
      if (btn === 'A') {
        this.isBoost = pressed;
      } else if (btn === 'B') {
        this.isBraking = pressed;
      }
    };
    this.motionEngine.addButtonListener(this.btnListener);

    this.keyHandler = (e) => {
      if (e.code === 'KeyA' || e.code === 'Space') {
        this.isBoost = true;
      } else if (e.code === 'KeyB') {
        this.isBraking = true;
      } else if (e.code === 'KeyW' || e.code === 'ArrowDown') {
        this.planeRot.x += 0.04; // Nose down
      } else if (e.code === 'KeyS' || e.code === 'ArrowUp') {
        this.planeRot.x -= 0.04; // Nose up
      } else if (e.code === 'ArrowLeft') {
        this.planeRot.y += 0.04;
        this.planeRot.z += 0.06;
      } else if (e.code === 'ArrowRight') {
        this.planeRot.y -= 0.04;
        this.planeRot.z -= 0.06;
      }
    };

    this.keyUpHandler = (e) => {
      if (e.code === 'KeyA' || e.code === 'Space') {
        this.isBoost = false;
      } else if (e.code === 'KeyB') {
        this.isBraking = false;
      }
    };

    window.addEventListener('keydown', this.keyHandler);
    window.addEventListener('keyup', this.keyUpHandler);
  }

  update(delta, time) {
    // 1. Flight Dynamics from Phone Orientation
    if (this.motionEngine && this.motionEngine.currentOrientation) {
      const orient = this.motionEngine.currentOrientation;

      // Pitch (beta): Tilt nose up/down
      const pitchInput = -(orient.beta || 0) * 0.02;
      this.planeRot.x = THREE.MathUtils.lerp(this.planeRot.x, pitchInput, delta * 5);

      // Roll & Yaw (gamma): Bank wings & turn
      const rollInput = -(orient.gamma || 0) * 0.035;
      this.planeRot.z = THREE.MathUtils.lerp(this.planeRot.z, rollInput, delta * 6);
      this.planeRot.y -= this.planeRot.z * delta * 1.8; // Banking turns the airplane
    }

    // 2. Throttle / Speed
    let targetSpeed = 22.0;
    if (this.isBoost) targetSpeed = 38.0;
    if (this.isBraking) targetSpeed = 13.0;
    this.flightSpeed = THREE.MathUtils.lerp(this.flightSpeed, targetSpeed, delta * 4);

    // Advance airplane along forward vector
    const forward = new THREE.Vector3(0, 0, -1).applyEuler(this.planeRot);
    this.planePos.addScaledVector(forward, this.flightSpeed * delta);
    this.planePos.y = Math.max(4.0, this.planePos.y); // Floor altitude

    this.planeRig.position.copy(this.planePos);
    this.planeRig.rotation.copy(this.planeRot);

    // Spin propeller
    this.propellerAngle += this.flightSpeed * delta * 8;
    this.propellerGroup.rotation.z = this.propellerAngle;

    // 3. Balloon Collision Checks
    this.balloons.forEach((b) => {
      if (!b.popped) {
        const dist = this.planePos.distanceTo(b.group.position);
        if (dist < 4.2) {
          b.popped = true;
          b.group.visible = false;
          this.balloonsPopped++;
          this.score += 250;
          this.soundManager.playTennisHit(1.6); // Pop sound
          this.soundManager.playCrowdCheer();
          this.showCelebrationBanner('🎈 BALON PATLATILDI! (+250 PUAN)', '#fd79a8');

          if (window.serverClient) {
            window.serverClient.sendToController({ type: 'rumble', duration: [40, 40] });
          }
        }
      }
    });

    // 4. Cockpit First-Person Camera
    // Camera is seated inside the cockpit looking out over the engine cowling
    this.camera.position.copy(this.planePos);
    this.camera.rotation.copy(this.planeRot);

    this.updateHUD();
  }

  updateHUD() {
    const scoreTxt = document.getElementById('air-score-txt');
    const balloonTxt = document.getElementById('air-balloon-txt');
    const altTxt = document.getElementById('air-alt-txt');

    if (scoreTxt) scoreTxt.innerText = `${this.score} PUAN`;
    if (balloonTxt) balloonTxt.innerText = `BALON: ${this.balloonsPopped} / 10`;
    if (altTxt) {
      altTxt.innerText = `İRTİFA: ${Math.round(this.planePos.y)}m • HIZ: ${Math.round(
        this.flightSpeed * 3.6
      )} KM/S`;
    }
  }

  showCelebrationBanner(text, color) {
    let banner = document.getElementById('air-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'air-banner';
      banner.className = 'wii-celebration-banner';
      document.body.appendChild(banner);
    }
    banner.innerText = text;
    banner.style.color = color;
    banner.classList.add('show');
    setTimeout(() => banner.classList.remove('show'), 1800);
  }

  destroy() {
    window.removeEventListener('keydown', this.keyHandler);
    window.removeEventListener('keyup', this.keyUpHandler);
    if (this.btnListener) {
      this.motionEngine.removeButtonListener(this.btnListener);
    }
    if (this.hudContainer) this.hudContainer.remove();
    const banner = document.getElementById('air-banner');
    if (banner) banner.remove();
    this.scene.remove(this.group);
  }
}
