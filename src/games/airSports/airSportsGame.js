import * as THREE from 'three';
import { MiiAvatar } from '../../graphics/miiAvatar.js';

/**
 * Wii Sports Resort - Air Sports / Jeux Aériens (Island Flyover)
 * Authentic 3D Red Monoplane Chase Cam Flight Simulator:
 * - Beautiful 3rd-person chase camera showing the iconic red plane & pilot Mii
 * - Phone Pitch & Roll: 1:1 Flight stick controls (Climb, Dive, Bank, Turn)
 * - [A] Button: Engine Boost / Full Throttle (Speed lines & engine roar)
 * - [B] Button: Airbrake / Engine Idle Glide
 * - Double Tap / Wrist Flick: Barrel Roll stunt!
 * - Pop 12 colorful balloons placed around Wuhu Island landmarks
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
    this.totalBalloons = 12;
    this.flightSpeed = 24.0; // m/s
    this.planePos = new THREE.Vector3(0, 45, 80);
    this.planeQuat = new THREE.Quaternion();
    this.planeEuler = new THREE.Euler(-0.05, 0, 0, 'YXZ');
    this.propellerAngle = 0;

    this.isBoost = false;
    this.isBraking = false;
    this.barrelRollTimer = 0;

    this.buildWuhuIslandWorld();
    this.initRedBiplane();
    this.initFloatingRingsAndBalloons();
    this.initHUD();
    this.bindControls();
  }

  buildWuhuIslandWorld() {
    // Vast Blue Ocean
    const oceanGeo = new THREE.PlaneGeometry(1200, 1200);
    const oceanMat = new THREE.MeshStandardMaterial({
      color: 0x0984e3,
      roughness: 0.2,
      metalness: 0.1,
    });
    this.ocean = new THREE.Mesh(oceanGeo, oceanMat);
    this.ocean.rotation.x = -Math.PI / 2;
    this.ocean.position.y = -0.5;
    this.group.add(this.ocean);

    // Main Wuhu Island Landmass (Green island base)
    const islandGeo = new THREE.CylinderGeometry(160, 200, 12, 32);
    const islandMat = new THREE.MeshStandardMaterial({
      color: 0x27ae60,
      roughness: 0.9,
    });
    const island = new THREE.Mesh(islandGeo, islandMat);
    island.position.set(0, 5, -160);
    this.group.add(island);

    // Sandy beaches around island
    const beachGeo = new THREE.RingGeometry(160, 215, 32);
    const beachMat = new THREE.MeshStandardMaterial({ color: 0xf5cd79, roughness: 0.95 });
    const beach = new THREE.Mesh(beachGeo, beachMat);
    beach.rotation.x = -Math.PI / 2;
    beach.position.set(0, 0.05, -160);
    this.group.add(beach);

    // Wuhu Volcano Peak
    const volcanoGeo = new THREE.ConeGeometry(95, 85, 24);
    const volcanoMat = new THREE.MeshStandardMaterial({
      color: 0x2e7d32,
      roughness: 0.85,
    });
    const volcano = new THREE.Mesh(volcanoGeo, volcanoMat);
    volcano.position.set(0, 48, -160);
    this.group.add(volcano);

    // Volcanic Crater Rim
    const craterGeo = new THREE.TorusGeometry(22, 6, 12, 24);
    const craterMat = new THREE.MeshStandardMaterial({ color: 0x3e2723, roughness: 0.95 });
    const crater = new THREE.Mesh(craterGeo, craterMat);
    crater.rotation.x = Math.PI / 2;
    crater.position.set(0, 89, -160);
    this.group.add(crater);

    // Lighthouse on coastal cliff
    const lightTowerGeo = new THREE.CylinderGeometry(2.5, 4.0, 22, 12);
    const lightTowerMat = new THREE.MeshStandardMaterial({ color: 0xecf0f1 });
    const lighthouse = new THREE.Mesh(lightTowerGeo, lightTowerMat);
    lighthouse.position.set(130, 18, -110);
    this.group.add(lighthouse);

    const lightTopGeo = new THREE.ConeGeometry(3.5, 5, 8);
    const lightTopMat = new THREE.MeshStandardMaterial({ color: 0xd63031 });
    const lightTop = new THREE.Mesh(lightTopGeo, lightTopMat);
    lightTop.position.set(130, 31, -110);
    this.group.add(lightTop);

    // Palm Tree clusters around island
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      const dist = 115 + Math.sin(i * 3) * 35;
      const px = Math.cos(angle) * dist;
      const pz = -160 + Math.sin(angle) * dist;

      const trunkGeo = new THREE.CylinderGeometry(0.5, 0.8, 8, 6);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x795548 });
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.set(px, 11, pz);
      this.group.add(trunk);

      const crownGeo = new THREE.ConeGeometry(5.5, 3.5, 7);
      const crownMat = new THREE.MeshStandardMaterial({ color: 0x1b5e20 });
      const crown = new THREE.Mesh(crownGeo, crownMat);
      crown.position.set(px, 16, pz);
      this.group.add(crown);
    }
  }

  initRedBiplane() {
    this.planeRig = new THREE.Group();
    this.group.add(this.planeRig);

    // 1. Red Streamlined Fuselage
    const bodyGeo = new THREE.CylinderGeometry(0.65, 0.45, 3.8, 16);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xd63031, // Iconic Wii Sports Resort Red
      roughness: 0.3,
      metalness: 0.1,
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.rotation.x = Math.PI / 2;
    this.planeRig.add(body);

    // Engine Cowling (front)
    const cowlGeo = new THREE.CylinderGeometry(0.72, 0.65, 0.8, 16);
    const cowlMat = new THREE.MeshStandardMaterial({ color: 0x2d3436, roughness: 0.5 });
    const cowl = new THREE.Mesh(cowlGeo, cowlMat);
    cowl.rotation.x = Math.PI / 2;
    cowl.position.z = -2.1;
    this.planeRig.add(cowl);

    // 2. Spinning Wooden Propeller
    this.propeller = new THREE.Group();
    this.propeller.position.set(0, 0, -2.55);

    const propBladeGeo = new THREE.BoxGeometry(0.12, 2.2, 0.03);
    const propBladeMat = new THREE.MeshStandardMaterial({ color: 0xf39c12, roughness: 0.4 });
    const propBlade = new THREE.Mesh(propBladeGeo, propBladeMat);
    this.propeller.add(propBlade);

    const hubGeo = new THREE.SphereGeometry(0.24, 12, 12);
    const hubMat = new THREE.MeshStandardMaterial({ color: 0xdfe6e9, metalness: 0.8 });
    const hub = new THREE.Mesh(hubGeo, hubMat);
    this.propeller.add(hub);

    this.planeRig.add(this.propeller);

    // 3. Yellow Biplane Wings (Top & Bottom)
    const wingGeo = new THREE.BoxGeometry(7.2, 0.09, 1.25);
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0xf1c40f, // Cheerful Yellow
      roughness: 0.35,
    });

    const topWing = new THREE.Mesh(wingGeo, wingMat);
    topWing.position.set(0, 0.85, -0.6);
    this.planeRig.add(topWing);

    const botWing = new THREE.Mesh(wingGeo, wingMat);
    botWing.position.set(0, -0.45, -0.6);
    this.planeRig.add(botWing);

    // Wing Struts
    const strutGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.3, 6);
    const strutMat = new THREE.MeshStandardMaterial({ color: 0x2c3e50 });
    [-2.6, 2.6].forEach((sx) => {
      const strutF = new THREE.Mesh(strutGeo, strutMat);
      strutF.position.set(sx, 0.2, -0.4);
      this.planeRig.add(strutF);

      const strutB = new THREE.Mesh(strutGeo, strutMat);
      strutB.position.set(sx, 0.2, -0.8);
      this.planeRig.add(strutB);
    });

    // 4. Tail Empennage (Horizontal & Vertical Stabilizer)
    const tailFinGeo = new THREE.BoxGeometry(0.08, 1.1, 0.85);
    const tailFin = new THREE.Mesh(tailFinGeo, bodyMat);
    tailFin.position.set(0, 0.75, 1.7);
    this.planeRig.add(tailFin);

    const tailPlaneGeo = new THREE.BoxGeometry(2.4, 0.06, 0.65);
    const tailPlane = new THREE.Mesh(tailPlaneGeo, wingMat);
    tailPlane.position.set(0, 0.25, 1.7);
    this.planeRig.add(tailPlane);

    // 5. Pilot Mii in Cockpit
    this.pilotMii = new MiiAvatar({
      color: 0xffffff, // White pilot jumpsuit
      skinColor: 0xffdbac,
      hairColor: 0x2c3e50,
    });
    this.pilotMii.group.scale.set(0.65, 0.65, 0.65);
    this.pilotMii.group.position.set(0, -0.35, -0.15);
    this.planeRig.add(this.pilotMii.group);

    // Windshield
    const shieldGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.35, 16, 1, true, 0, Math.PI);
    const shieldMat = new THREE.MeshStandardMaterial({
      color: 0xa5b1c2,
      transparent: true,
      opacity: 0.55,
      roughness: 0.1,
    });
    const shield = new THREE.Mesh(shieldGeo, shieldMat);
    shield.rotation.x = Math.PI / 2.8;
    shield.position.set(0, 0.65, -0.65);
    this.planeRig.add(shield);

    this.planeRig.position.copy(this.planePos);
  }

  initFloatingRingsAndBalloons() {
    this.balloons = [];
    const colors = [0xff7675, 0x74b9ff, 0x55efc4, 0xfdcb6e, 0xa29bfe, 0xff9f43];

    // Flight route around the island
    for (let i = 0; i < this.totalBalloons; i++) {
      const bGroup = new THREE.Group();

      // Giant Balloon
      const balloonGeo = new THREE.SphereGeometry(3.5, 16, 16);
      const balloonMat = new THREE.MeshStandardMaterial({
        color: colors[i % colors.length],
        roughness: 0.25,
      });
      const balloon = new THREE.Mesh(balloonGeo, balloonMat);
      bGroup.add(balloon);

      // Golden Flight Ring around Balloon
      const ringGeo = new THREE.TorusGeometry(5.8, 0.25, 8, 24);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xf1c40f });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      bGroup.add(ring);

      // Route coordinates circling volcano and coast
      const angle = (i / this.totalBalloons) * Math.PI * 2;
      const rad = 115 + Math.sin(i * 2) * 45;
      const bx = Math.sin(angle) * rad;
      const by = 38 + Math.sin(i * 3) * 22; // Altitude 25m - 60m
      const bz = -160 + Math.cos(angle) * rad;

      bGroup.position.set(bx, by, bz);
      this.group.add(bGroup);

      this.balloons.push({ group: bGroup, popped: false, x: bx, y: by, z: bz });
    }
  }

  initHUD() {
    this.hudContainer = document.createElement('div');
    this.hudContainer.id = 'air-sports-hud';
    document.body.appendChild(this.hudContainer);

    this.hudContainer.innerHTML = `
      <div class="bowling-scorecard" style="top: 76px; right: 24px; min-width: 270px;">
        <div class="score-header">WII ADA TURU (UÇAK)</div>
        <div class="score-total" id="air-score-txt" style="font-size: 28px; color: #fd79a8;">0 PUAN</div>
        <div style="font-size: 14px; font-weight: 800; color: #55efc4; margin-top: 4px;" id="air-balloon-txt">BALON: 0 / 12</div>
        <div style="font-size: 13px; color: #94a3b8; margin-top: 3px;" id="air-flight-data">
          İRTİFA: 45m • HIZ: 86 KM/S
        </div>
      </div>

      <div class="bowling-controls-banner">
        <div class="control-tip primary">
          <span class="ctrl-icon">🛩️ ADA UÇUŞU:</span>
          <span>Telefonu Uçak Gibi Tut (Öne/Arkaya/Sağa/Sola Eğ) ➔ [A] Basılı Tut: BOOST / GAZ! ➔ [B]: HAVA FRENİ!</span>
        </div>
        <div class="control-tip secondary">
          <span class="ctrl-sub">🎈 HEDEF: Altın halkalardan geçip ada üzerindeki balonları patlat</span>
          <span class="ctrl-sub">🌀 BİLEK HAREKETİ: Hızlı çevirince fıçı tono (Barrel Roll) yapar</span>
          <span class="ctrl-sub">⌨️ PC Test: <strong>W/S</strong> Dalış/Tırmanış, <strong>A/D</strong> Dönüş, <strong>SPACE</strong> Gaz, <strong>B</strong> Fren</span>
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

    this.motionEngine.onSwing = () => {
      // Wrist flick barrel roll
      this.triggerBarrelRoll();
    };

    this.keysDown = {};
    this.keyHandler = (e) => {
      this.keysDown[e.code] = true;
      if (e.code === 'Space' || e.code === 'ShiftLeft') {
        this.isBoost = true;
      } else if (e.code === 'KeyB') {
        this.isBraking = true;
      } else if (e.code === 'KeyR') {
        this.triggerBarrelRoll();
      }
    };

    this.keyUpHandler = (e) => {
      this.keysDown[e.code] = false;
      if (e.code === 'Space' || e.code === 'ShiftLeft') {
        this.isBoost = false;
      } else if (e.code === 'KeyB') {
        this.isBraking = false;
      }
    };

    window.addEventListener('keydown', this.keyHandler);
    window.addEventListener('keyup', this.keyUpHandler);
  }

  triggerBarrelRoll() {
    if (this.barrelRollTimer > 0) return;
    this.barrelRollTimer = 0.65;
    this.soundManager.playSwordSlash();
    this.showCelebrationBanner('🌀 BARREL ROLL! 🌀', '#f1c40f');
    if (window.serverClient) {
      window.serverClient.sendToController({ type: 'rumble', duration: [30, 20, 40] });
    }
  }

  update(delta, time) {
    if (delta > 0.1) delta = 0.016;

    // 1. Gyro Flight Control from Phone Orientation (only when live sensor data is present)
    if (this.motionEngine && this.motionEngine.hasSensorData && this.motionEngine.currentOrientation) {
      const orient = this.motionEngine.currentOrientation;

      // Pitch (beta): Tilt nose up/down
      const pitchTarget = (orient.beta || 0) * 0.022;
      this.planeEuler.x = THREE.MathUtils.lerp(this.planeEuler.x, -pitchTarget, delta * 5);

      // Roll & Turn (gamma): Bank wings left/right
      const rollTarget = (orient.gamma || 0) * 0.035;
      this.planeEuler.z = THREE.MathUtils.lerp(this.planeEuler.z, -rollTarget, delta * 6);
      this.planeEuler.y += this.planeEuler.z * delta * 1.5; // Coordinated banking turn
    } else if (this.keysDown) {
      // Smooth continuous PC keyboard steering
      if (this.keysDown['KeyW'] || this.keysDown['ArrowUp']) this.planeEuler.x += delta * 1.2;
      if (this.keysDown['KeyS'] || this.keysDown['ArrowDown']) this.planeEuler.x -= delta * 1.2;
      if (this.keysDown['KeyA'] || this.keysDown['ArrowLeft']) {
        this.planeEuler.y += delta * 1.4;
        this.planeEuler.z = THREE.MathUtils.lerp(this.planeEuler.z, 0.55, delta * 5);
      } else if (this.keysDown['KeyD'] || this.keysDown['ArrowRight']) {
        this.planeEuler.y -= delta * 1.4;
        this.planeEuler.z = THREE.MathUtils.lerp(this.planeEuler.z, -0.55, delta * 5);
      } else if (this.barrelRollTimer <= 0) {
        this.planeEuler.z = THREE.MathUtils.lerp(this.planeEuler.z, 0, delta * 4);
      }
    }

    // Gentle auto-return if flying too far from Wuhu Island center (0, -160)
    const distFromIsland = Math.hypot(this.planePos.x, this.planePos.z + 160);
    if (distFromIsland > 380) {
      const angleToCenter = Math.atan2(-this.planePos.x, -(this.planePos.z + 160));
      this.planeEuler.y = THREE.MathUtils.lerp(this.planeEuler.y, angleToCenter, delta * 1.5);
    }

    // Clamp pitch to avoid getting stuck upside down
    this.planeEuler.x = THREE.MathUtils.clamp(this.planeEuler.x, -0.75, 0.75);

    // Barrel roll animation
    if (this.barrelRollTimer > 0) {
      this.barrelRollTimer -= delta;
      this.planeEuler.z += delta * 12;
    }

    // Convert euler to quaternion for smooth 3D rotation
    this.planeQuat.setFromEuler(this.planeEuler);
    this.planeRig.quaternion.copy(this.planeQuat);

    // 2. Flight Speed & Engine Throttle
    let targetSpeed = 24.0;
    if (this.isBoost) targetSpeed = 42.0;
    if (this.isBraking) targetSpeed = 14.0;
    this.flightSpeed = THREE.MathUtils.lerp(this.flightSpeed, targetSpeed, delta * 4);

    // Forward vector in plane orientation
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.planeQuat);
    this.planePos.addScaledVector(forward, this.flightSpeed * delta);

    // Floor altitude (cannot crash through ocean floor)
    this.planePos.y = Math.max(5.0, this.planePos.y);

    this.planeRig.position.copy(this.planePos);

    // Spin propeller
    this.propellerAngle += this.flightSpeed * delta * 12;
    this.propeller.rotation.z = this.propellerAngle;

    // 3. Balloon Collision Checks
    this.balloons.forEach((b) => {
      if (!b.popped) {
        const dist = this.planePos.distanceTo(b.group.position);
        if (dist < 6.8) {
          b.popped = true;
          b.group.visible = false;
          this.balloonsPopped++;
          this.score += 200;
          this.soundManager.playTennisHit(1.6); // Pop sound
          this.soundManager.playCrowdCheer();
          this.showCelebrationBanner('🎈 BALON PATLATILDI! (+200 PUAN)', '#fd79a8');

          if (window.serverClient) {
            window.serverClient.sendToController({ type: 'rumble', duration: [40, 40] });
          }

          if (this.balloonsPopped >= this.totalBalloons) {
            this.showCelebrationBanner('👑 TÜM BALONLAR TAMAMLANDI! 👑', '#f1c40f');
          }
        }
      }
    });

    // 4. AUTHENTIC 3RD-PERSON CHASE CAMERA
    // Camera smoothly trails behind the plane, viewing the plane and island ahead!
    const camOffset = new THREE.Vector3(0, 1.4, 4.2).applyQuaternion(this.planeQuat);
    const targetCamPos = this.planePos.clone().add(camOffset);
    const targetCamLook = this.planePos.clone().add(new THREE.Vector3(0, 0.4, -8).applyQuaternion(this.planeQuat));

    this.camera.position.lerp(targetCamPos, delta * 10);
    this.camera.lookAt(targetCamLook);

    this.updateHUD();
  }

  updateHUD() {
    const scoreTxt = document.getElementById('air-score-txt');
    const balloonTxt = document.getElementById('air-balloon-txt');
    const flightData = document.getElementById('air-flight-data');

    if (scoreTxt) scoreTxt.innerText = `${this.score} PUAN`;
    if (balloonTxt) balloonTxt.innerText = `BALON: ${this.balloonsPopped} / ${this.totalBalloons}`;
    if (flightData) {
      flightData.innerText = `İRTİFA: ${Math.round(this.planePos.y)}m • HIZ: ${Math.round(
        this.flightSpeed * 3.6
      )} KM/S ${this.isBoost ? '🔥 [BOOST]' : ''}`;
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
    setTimeout(() => banner.classList.remove('show'), 1600);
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
