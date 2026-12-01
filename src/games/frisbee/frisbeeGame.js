import * as THREE from 'three';

/**
 * Wii Sports Resort - Frisbee (POV Beach & Dog Catch / Target Toss)
 * Controls:
 * - [B] Held: Cock Frisbee & prepare backswing
 * - Phone Tilt: Set disc angle / hyzer-anhyzer release angle
 * - Swing Forward & Release [B]: Throw the Frisbee!
 * - [A] Button: Zoom view towards target / dog
 */
export class FrisbeeGame {
  constructor(scene, camera, soundManager, motionEngine) {
    this.scene = scene;
    this.camera = camera;
    this.soundManager = soundManager;
    this.motionEngine = motionEngine;

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.score = 0;
    this.round = 1;
    this.maxRounds = 5;
    this.isFlying = false;
    this.isCocked = false;
    this.isGameOver = false;

    // Flight physics
    this.discPos = new THREE.Vector3();
    this.discVel = new THREE.Vector3();
    this.discRot = new THREE.Euler();
    this.discSpin = 0;

    this.buildBeachEnvironment();
    this.initPlayerDiscRig();
    this.initTargetZones();
    this.initMiiDog();
    this.initHUD();
    this.bindControls();
  }

  buildBeachEnvironment() {
    // Golden Beach Sandy Arena
    const sandGeo = new THREE.PlaneGeometry(60, 120);
    const sandMat = new THREE.MeshStandardMaterial({
      color: 0xf5cd79,
      roughness: 0.9,
    });
    const sand = new THREE.Mesh(sandGeo, sandMat);
    sand.rotation.x = -Math.PI / 2;
    sand.position.set(0, -0.05, -50);
    sand.receiveShadow = true;
    this.group.add(sand);

    // Ocean on the left
    const waterGeo = new THREE.PlaneGeometry(80, 120);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x3dc1d3,
      roughness: 0.2,
      metalness: 0.1,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(-60, -0.15, -50);
    this.group.add(water);

    // Palm trees in distance
    for (let i = 0; i < 6; i++) {
      const trunkGeo = new THREE.CylinderGeometry(0.2, 0.35, 4.5, 8);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x77502b });
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      const px = (i % 2 === 0 ? 1 : -1) * (14 + Math.random() * 8);
      const pz = -20 - i * 14;
      trunk.position.set(px, 2.2, pz);
      this.group.add(trunk);

      // Leaves
      const leafGeo = new THREE.ConeGeometry(2.2, 1.2, 7);
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x2ed573 });
      const leaves = new THREE.Mesh(leafGeo, leafMat);
      leaves.position.set(px, 4.6, pz);
      this.group.add(leaves);
    }
  }

  initPlayerDiscRig() {
    this.discRig = new THREE.Group();
    this.group.add(this.discRig);

    // Floating peach Mii hand
    const handGeo = new THREE.SphereGeometry(0.12, 16, 16);
    const handMat = new THREE.MeshStandardMaterial({ color: 0xffdbac, roughness: 0.45 });
    this.hand = new THREE.Mesh(handGeo, handMat);
    this.hand.position.set(0.12, -0.04, 0.15);
    this.discRig.add(this.hand);

    // Aerodynamic Frisbee Disc
    this.discMeshGroup = new THREE.Group();

    const discGeo = new THREE.CylinderGeometry(0.38, 0.36, 0.04, 32);
    this.discMat = new THREE.MeshStandardMaterial({
      color: 0x0984e3,
      roughness: 0.3,
      metalness: 0.15,
    });
    const discOuter = new THREE.Mesh(discGeo, this.discMat);
    discOuter.castShadow = true;
    this.discMeshGroup.add(discOuter);

    // Inner ridge ring
    const ringGeo = new THREE.TorusGeometry(0.24, 0.02, 8, 24);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.021;
    this.discMeshGroup.add(ring);

    this.discRig.add(this.discMeshGroup);

    this.discBasePos = new THREE.Vector3(0.15, 1.25, -0.45);
    this.discRig.position.copy(this.discBasePos);
  }

  initTargetZones() {
    this.targetGroup = new THREE.Group();
    this.targetGroup.position.set(0, 0.02, -45); // 45 meters down the beach

    // Outer Target Ring (10 Points) - White/Red
    const outerGeo = new THREE.RingGeometry(5.0, 7.5, 32);
    const outerMat = new THREE.MeshBasicMaterial({ color: 0x74b9ff, side: THREE.DoubleSide });
    const outerRing = new THREE.Mesh(outerGeo, outerMat);
    outerRing.rotation.x = -Math.PI / 2;
    this.targetGroup.add(outerRing);

    // Middle Target Ring (50 Points) - Gold/Yellow
    const midGeo = new THREE.RingGeometry(2.5, 5.0, 32);
    const midMat = new THREE.MeshBasicMaterial({ color: 0xfdcb6e, side: THREE.DoubleSide });
    const midRing = new THREE.Mesh(midGeo, midMat);
    midRing.rotation.x = -Math.PI / 2;
    this.targetGroup.add(midRing);

    // Bullseye Ring (100 Points) - Red/Crimson
    const bullGeo = new THREE.CircleGeometry(2.5, 32);
    const bullMat = new THREE.MeshBasicMaterial({ color: 0xff7675, side: THREE.DoubleSide });
    const bullseye = new THREE.Mesh(bullGeo, bullMat);
    bullseye.rotation.x = -Math.PI / 2;
    this.targetGroup.add(bullseye);

    // Center Flagpole
    const poleGeo = new THREE.CylinderGeometry(0.04, 0.04, 3.5, 8);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.y = 1.75;
    this.targetGroup.add(pole);

    const flagGeo = new THREE.PlaneGeometry(0.8, 0.45);
    const flagMat = new THREE.MeshBasicMaterial({ color: 0xd63031, side: THREE.DoubleSide });
    const flag = new THREE.Mesh(flagGeo, flagMat);
    flag.position.set(0.4, 3.2, 0);
    this.targetGroup.add(flag);

    this.group.add(this.targetGroup);
  }

  initMiiDog() {
    // Cute Mii Retriever Dog waiting downfield
    this.dogGroup = new THREE.Group();
    this.dogGroup.position.set(2.5, 0, -42);

    // Dog body
    const bodyGeo = new THREE.CapsuleGeometry(0.3, 0.65, 8, 16);
    const dogMat = new THREE.MeshStandardMaterial({ color: 0xe58e26, roughness: 0.6 });
    const body = new THREE.Mesh(bodyGeo, dogMat);
    body.rotation.x = Math.PI / 2;
    body.position.y = 0.55;
    this.dogGroup.add(body);

    // Dog head
    const headGeo = new THREE.SphereGeometry(0.28, 12, 12);
    const head = new THREE.Mesh(headGeo, dogMat);
    head.position.set(0, 0.85, 0.45);
    this.dogGroup.add(head);

    // Snout & Nose
    const snoutGeo = new THREE.ConeGeometry(0.12, 0.25, 8);
    const snout = new THREE.Mesh(snoutGeo, dogMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 0.82, 0.7);
    this.dogGroup.add(snout);

    // Ears
    const earGeo = new THREE.CapsuleGeometry(0.06, 0.2, 4, 8);
    const earMat = new THREE.MeshStandardMaterial({ color: 0xb71540 });
    const leftEar = new THREE.Mesh(earGeo, earMat);
    leftEar.position.set(-0.24, 0.85, 0.42);
    this.dogGroup.add(leftEar);

    const rightEar = new THREE.Mesh(earGeo, earMat);
    rightEar.position.set(0.24, 0.85, 0.42);
    this.dogGroup.add(rightEar);

    // Tail
    const tailGeo = new THREE.CylinderGeometry(0.04, 0.06, 0.35, 6);
    this.dogTail = new THREE.Mesh(tailGeo, dogMat);
    this.dogTail.position.set(0, 0.75, -0.45);
    this.dogTail.rotation.x = -Math.PI / 3;
    this.dogGroup.add(this.dogTail);

    this.group.add(this.dogGroup);
  }

  initHUD() {
    this.hudContainer = document.createElement('div');
    this.hudContainer.id = 'frisbee-hud';
    document.body.appendChild(this.hudContainer);

    this.hudContainer.innerHTML = `
      <div class="bowling-scorecard" style="top: 76px; right: 24px; min-width: 260px;">
        <div class="score-header">WII FRISBEE RESORT</div>
        <div class="score-total" id="frisbee-score-txt" style="font-size: 28px; color: #00cec9;">TOPLAM PUAN: 0</div>
        <div style="font-size: 13px; color: #94a3b8; margin-top: 4px;" id="frisbee-round-txt">ATIŞ: 1 / 5</div>
      </div>

      <div class="bowling-controls-banner">
        <div class="control-tip primary">
          <span class="ctrl-icon">🥏 FRISBEE ATIŞI:</span>
          <span>[B] Basılı Tut ➔ Kolunu Geriye Çek ➔ İleri Savur ve [B]'yi Bırak!</span>
        </div>
        <div class="control-tip secondary">
          <span class="ctrl-sub">📱 BİLEK EĞİMİ: Diskin kavisli falso açısını belirler</span>
          <span class="ctrl-sub">🔍 [A] Butonu: Hedefe Yakınlaştır (Zoom)</span>
          <span class="ctrl-sub">⌨️ PC: <strong>SPACE</strong> Atış, <strong>A</strong> Zoom</span>
        </div>
      </div>
    `;
  }

  bindControls() {
    this.btnListener = (btn, pressed) => {
      if (this.isGameOver && pressed && (btn === 'A' || btn === 'B')) {
        this.resetGame();
        return;
      }
      if (btn === 'B') {
        if (pressed && !this.isFlying) {
          this.isCocked = true;
          this.backswingTime = performance.now();
          this.soundManager.playMenuHover();
        } else if (!pressed && this.isCocked && !this.isFlying) {
          this.releaseDisc();
        }
      } else if (btn === 'A') {
        this.isZooming = pressed;
      }
    };
    this.motionEngine.addButtonListener(this.btnListener);

    this.motionEngine.onSwing = (swingData) => {
      if (this.isCocked && !this.isFlying) {
        this.releaseDisc(swingData.power || 0.8);
      }
    };

    this.keyHandler = (e) => {
      if (this.isGameOver && e.code === 'Space') {
        e.preventDefault();
        this.resetGame();
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (!this.isFlying) {
          this.releaseDisc(0.85);
        }
      } else if (e.code === 'KeyA') {
        this.isZooming = true;
      }
    };

    this.keyUpHandler = (e) => {
      if (e.code === 'KeyA') {
        this.isZooming = false;
      }
    };

    window.addEventListener('keydown', this.keyHandler);
    window.addEventListener('keyup', this.keyUpHandler);
  }

  releaseDisc(customPower = null) {
    if (this.isFlying || this.isGameOver) return;

    this.isCocked = false;
    this.isFlying = true;

    // Calculate launch trajectory from phone angle & power
    const orient = this.motionEngine.currentOrientation || { gamma: 0, beta: 0, alpha: 0 };
    const power = customPower || Math.min(1.0, 0.6 + Math.abs(orient.beta || 0) / 40);

    // Roll angle determines curve (hyzer / anhyzer)
    const rollAngle = (orient.gamma || 0) * (Math.PI / 180);

    this.discPos.set(0.15, 1.35, -0.6);
    // Detach hand from flight and align discRig to world origin during flight
    this.hand.visible = false;
    this.discRig.position.set(0, 0, 0);
    this.discRig.rotation.set(0, 0, 0);
    this.discMeshGroup.position.copy(this.discPos);

    // Initial forward speed: 22 - 38 m/s
    const speed = 24 + power * 14;
    this.discVel.set(
      Math.sin(rollAngle) * speed * 0.4,
      Math.max(1.8, 2.5 + Math.cos(rollAngle) * 3.5),
      -speed
    );

    this.discSpin = 25.0; // Rapid gyroscopic spin
    this.soundManager.playSwordSlash();

    if (window.serverClient) {
      window.serverClient.sendToController({ type: 'sound', name: 'bowling_release' });
      window.serverClient.sendToController({ type: 'rumble', duration: [30, 40] });
    }
  }

  update(delta, time) {
    // Dog tail wagging
    if (this.dogTail) {
      this.dogTail.rotation.z = Math.sin(time * 10) * 0.45;
    }

    if (this.isFlying) {
      // 1. Aerodynamic Glide Simulation
      // Disc experiences lift from its forward airspeed
      const forwardSpeed = Math.abs(this.discVel.z);
      const lift = Math.min(9.5, forwardSpeed * 0.28);
      const gravity = 9.8;
      const netYAccel = lift - gravity;

      this.discVel.y += netYAccel * delta;
      // Air drag slows forward velocity slightly
      this.discVel.z *= Math.pow(0.985, delta * 60);
      this.discVel.x *= Math.pow(0.97, delta * 60);

      this.discPos.addScaledVector(this.discVel, delta);
      this.discMeshGroup.position.copy(this.discPos);

      // Gyroscopic disc spin
      this.discMeshGroup.rotation.y += this.discSpin * delta;
      this.discMeshGroup.rotation.z = this.discVel.x * 0.08;

      // Animate Dog tracking and catching
      if (this.discPos.z < -25 && this.dogGroup) {
        this.dogGroup.position.x = THREE.MathUtils.lerp(
          this.dogGroup.position.x,
          this.discPos.x,
          delta * 4.5
        );
        this.dogGroup.lookAt(this.discPos.x, 0, this.discPos.z);
      }

      // Check Ground / Water Landing
      if (this.discPos.y <= 0.1 || this.discPos.z < -65) {
        this.onDiscLanded();
      }
    } else {
      // Pre-throw First-Person hand animation
      if (this.isCocked) {
        // Cocked backswing pose
        this.discRig.position.lerp(new THREE.Vector3(-0.25, 1.25, -0.28), delta * 12);
        this.discRig.rotation.y = THREE.MathUtils.lerp(this.discRig.rotation.y, 0.45, delta * 12);
      } else {
        const breathe = Math.sin(time * 3) * 0.015;
        this.discRig.position.lerp(
          new THREE.Vector3(this.discBasePos.x, this.discBasePos.y + breathe, this.discBasePos.z),
          delta * 8
        );
        this.discRig.rotation.set(0, 0, 0);
      }

      // Live wrist tilt follows phone gamma
      if (this.motionEngine && this.motionEngine.currentOrientation) {
        const gamma = (this.motionEngine.currentOrientation.gamma || 0) * (Math.PI / 180);
        this.discMeshGroup.rotation.z = gamma * 0.6;
      }
    }

    // Camera view & Zoom
    let targetCamPos = new THREE.Vector3(0, 1.6, 0.4);
    let targetLook = new THREE.Vector3(0, 1.3, -45);

    if (this.isFlying) {
      // Smooth dynamic follow cam
      targetCamPos.set(this.discPos.x * 0.4, 2.2, Math.max(-30, this.discPos.z + 5.5));
      targetLook.copy(this.discPos);
    } else if (this.isZooming) {
      // [A] Zoom mode
      targetCamPos.set(0, 1.6, -1.8);
      targetLook.set(0, 1.4, -45);
    }

    this.camera.position.lerp(targetCamPos, delta * 6);
    this.camera.lookAt(targetLook);
  }

  onDiscLanded() {
    this.isFlying = false;

    // Calculate distance to bullseye (0, 0, -45)
    const dx = this.discPos.x;
    const dz = this.discPos.z - -45;
    const distToCenter = Math.sqrt(dx * dx + dz * dz);

    let roundPoints = 0;
    if (distToCenter <= 2.5) {
      roundPoints = 100;
      this.soundManager.playCrowdCheer();
      this.showCelebrationBanner('🎯 100 PUAN! TAM İSABET! 🐕', '#ff7675');
    } else if (distToCenter <= 5.0) {
      roundPoints = 50;
      this.soundManager.playMenuSelect();
      this.showCelebrationBanner('✨ 50 PUAN! HARİKA ATIŞ!', '#fdcb6e');
    } else if (distToCenter <= 8.5) {
      roundPoints = 10;
      this.soundManager.playMenuHover();
      this.showCelebrationBanner('10 PUAN! İYİ YAKALAMA!', '#74b9ff');
    } else {
      this.showCelebrationBanner('KUMSALDA KALDI! (0 PUAN)', '#94a3b8');
    }

    this.score += roundPoints;
    this.updateHUD();

    setTimeout(() => {
      if (this.round >= this.maxRounds) {
        this.isGameOver = true;
        this.showCelebrationBanner(`🏆 OYUN BİTTİ! TOPLAM: ${this.score} PUAN!`, '#2ed573');
      } else {
        this.round++;
        this.resetTurn();
      }
    }, 2800);
  }

  resetGame() {
    this.score = 0;
    this.round = 1;
    this.isGameOver = false;
    this.resetTurn();
  }

  resetTurn() {
    this.hand.visible = true;
    this.discRig.position.copy(this.discBasePos);
    this.discRig.rotation.set(0, 0, 0);
    this.discMeshGroup.position.set(0, 0, 0);
    this.discMeshGroup.rotation.set(0, 0, 0);
    this.isFlying = false;
    this.isCocked = false;
    if (this.dogGroup) {
      this.dogGroup.position.set(2.5, 0, -42);
    }
    this.updateHUD();
  }

  updateHUD() {
    const scoreTxt = document.getElementById('frisbee-score-txt');
    const roundTxt = document.getElementById('frisbee-round-txt');
    if (scoreTxt) scoreTxt.innerText = `TOPLAM PUAN: ${this.score}`;
    if (roundTxt) roundTxt.innerText = `ATIŞ: ${this.round} / ${this.maxRounds}`;
  }

  showCelebrationBanner(text, color) {
    let banner = document.getElementById('frisbee-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'frisbee-banner';
      banner.className = 'wii-celebration-banner';
      document.body.appendChild(banner);
    }
    banner.innerText = text;
    banner.style.color = color;
    banner.classList.add('show');
    setTimeout(() => banner.classList.remove('show'), 2200);
  }

  destroy() {
    window.removeEventListener('keydown', this.keyHandler);
    window.removeEventListener('keyup', this.keyUpHandler);
    if (this.btnListener) {
      this.motionEngine.removeButtonListener(this.btnListener);
    }
    if (this.hudContainer) this.hudContainer.remove();
    const banner = document.getElementById('frisbee-banner');
    if (banner) banner.remove();
    this.scene.remove(this.group);
  }
}
