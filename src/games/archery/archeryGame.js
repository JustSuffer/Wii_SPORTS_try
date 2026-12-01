import * as THREE from 'three';

/**
 * Wii Sports Resort - Archery (Tir à l'arc)
 * True First-Person POV Bow & Arrow System:
 * - [A] Held: Raise bow & align sight
 * - Phone Motion: 1:1 Gyro Aiming reticle (Pitch & Yaw)
 * - [B] Held: Draw back the bowstring (Zoom in & steady breathing)
 * - Release [B]: Release arrow! Flight physics with wind drift & target penetration
 */
export class ArcheryGame {
  constructor(scene, camera, soundManager, motionEngine) {
    this.scene = scene;
    this.camera = camera;
    this.soundManager = soundManager;
    this.motionEngine = motionEngine;

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.score = 0;
    this.arrowIndex = 1;
    this.maxArrows = 4;
    this.isDrawn = false;
    this.isAiming = false;
    this.isArrowFlying = false;
    this.isGameOver = false;

    // Wind (m/s)
    this.windSpeed = (Math.random() * 4 - 2).toFixed(1);

    // Aim coordinates
    this.aimX = 0;
    this.aimY = 0;

    // Arrow flight
    this.arrowPos = new THREE.Vector3();
    this.arrowVel = new THREE.Vector3();

    this.buildRangeEnvironment();
    this.initBowRig();
    this.initTargetButt();
    this.initHUD();
    this.bindControls();
  }

  buildRangeEnvironment() {
    // Green cliffside archery field
    const groundGeo = new THREE.PlaneGeometry(50, 100);
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x27ae60, roughness: 0.8 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.05, -40);
    ground.receiveShadow = true;
    this.group.add(ground);

    // Wooden range boundary fences
    for (let i = 0; i < 8; i++) {
      const fenceGeo = new THREE.BoxGeometry(0.1, 1.1, 4.5);
      const fenceMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b });
      const fenceL = new THREE.Mesh(fenceGeo, fenceMat);
      fenceL.position.set(-8.5, 0.55, -i * 5 - 5);
      this.group.add(fenceL);

      const fenceR = new THREE.Mesh(fenceGeo, fenceMat);
      fenceR.position.set(8.5, 0.55, -i * 5 - 5);
      this.group.add(fenceR);
    }
  }

  initBowRig() {
    this.bowRig = new THREE.Group();
    this.group.add(this.bowRig);

    // Left hand holding bow center
    const handGeo = new THREE.SphereGeometry(0.11, 14, 14);
    const handMat = new THREE.MeshStandardMaterial({ color: 0xffdbac, roughness: 0.45 });
    this.leftHand = new THREE.Mesh(handGeo, handMat);
    this.leftHand.position.set(-0.18, 1.25, -0.55);
    this.bowRig.add(this.leftHand);

    // Curved Recurve Bow (Red & White composite)
    this.bowMesh = new THREE.Group();

    // Curved wooden/composite riser
    const curvePoints = [];
    for (let i = -10; i <= 10; i++) {
      const t = i / 10;
      curvePoints.push(new THREE.Vector3(-Math.sin(t * Math.PI * 0.8) * 0.22, t * 0.95, -Math.abs(t) * 0.15));
    }
    const curve = new THREE.CatmullRomCurve3(curvePoints);
    const bowGeo = new THREE.TubeGeometry(curve, 24, 0.026, 8, false);
    const bowMat = new THREE.MeshStandardMaterial({ color: 0xd63031, roughness: 0.3 });
    const bowLimb = new THREE.Mesh(bowGeo, bowMat);
    this.bowMesh.add(bowLimb);

    // Bowstring
    const stringGeo = new THREE.CylinderGeometry(0.005, 0.005, 1.85, 4);
    const stringMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.bowstring = new THREE.Mesh(stringGeo, stringMat);
    this.bowstring.position.set(0.02, 0, 0.08);
    this.bowMesh.add(this.bowstring);

    this.bowMesh.position.set(-0.18, 1.25, -0.55);
    this.bowRig.add(this.bowMesh);

    // Right hand and nocked arrow
    this.arrowRig = new THREE.Group();

    this.rightHand = new THREE.Mesh(handGeo, handMat);
    this.rightHand.position.set(0.05, 1.25, -0.25);
    this.arrowRig.add(this.rightHand);

    // Feathered wooden arrow
    const shaftGeo = new THREE.CylinderGeometry(0.012, 0.012, 1.2, 8);
    const shaftMat = new THREE.MeshStandardMaterial({ color: 0xecf0f1 });
    const shaft = new THREE.Mesh(shaftGeo, shaftMat);
    shaft.rotation.x = Math.PI / 2;
    this.arrowRig.add(shaft);

    // Arrowhead
    const tipGeo = new THREE.ConeGeometry(0.025, 0.08, 6);
    const tipMat = new THREE.MeshStandardMaterial({ color: 0x2d3436, metalness: 0.8 });
    const tip = new THREE.Mesh(tipGeo, tipMat);
    tip.rotation.x = -Math.PI / 2;
    tip.position.z = -0.64;
    this.arrowRig.add(tip);

    this.bowRig.add(this.arrowRig);
  }

  initTargetButt() {
    this.targetGroup = new THREE.Group();
    this.targetGroup.position.set(0, 1.5, -35); // 35 meters distance

    // Straw Target Stand
    const buttGeo = new THREE.CylinderGeometry(1.6, 1.6, 0.25, 32);
    const buttMat = new THREE.MeshStandardMaterial({ color: 0xdfe6e9, roughness: 0.8 });
    const butt = new THREE.Mesh(buttGeo, buttMat);
    butt.rotation.x = Math.PI / 2;
    butt.castShadow = true;
    this.targetGroup.add(butt);

    // Concentric score rings
    const rings = [
      { r: 1.55, col: 0xffffff }, // White (1-2 pts)
      { r: 1.25, col: 0x2d3436 }, // Black (3-4 pts)
      { r: 0.95, col: 0x0984e3 }, // Blue (5-6 pts)
      { r: 0.65, col: 0xd63031 }, // Red (7-8 pts)
      { r: 0.32, col: 0xf1c40f }, // Gold (9-10 pts Bullseye)
    ];

    rings.forEach((ring) => {
      const circleGeo = new THREE.CircleGeometry(ring.r, 32);
      const circleMat = new THREE.MeshBasicMaterial({ color: ring.col });
      const mesh = new THREE.Mesh(circleGeo, circleMat);
      mesh.position.z = 0.13;
      this.targetGroup.add(mesh);
    });

    // Center 10-ring pin dot
    const pinGeo = new THREE.CircleGeometry(0.08, 16);
    const pinMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const pin = new THREE.Mesh(pinGeo, pinMat);
    pin.position.z = 0.14;
    this.targetGroup.add(pin);

    this.group.add(this.targetGroup);
  }

  initHUD() {
    this.hudContainer = document.createElement('div');
    this.hudContainer.id = 'archery-hud';
    document.body.appendChild(this.hudContainer);

    this.hudContainer.innerHTML = `
      <div class="bowling-scorecard" style="top: 76px; right: 24px; min-width: 260px;">
        <div class="score-header">WII OKÇULUK RESORT</div>
        <div class="score-total" id="archery-score-txt" style="font-size: 28px; color: #10b981;">PUAN: 0</div>
        <div style="font-size: 13px; color: #94a3b8; margin-top: 4px;" id="archery-arrow-txt">OK: 1 / 4</div>
        <div style="font-size: 14px; font-weight: 700; color: #38bdf8; margin-top: 6px;">
          💨 RÜZGAR: <span id="archery-wind-txt">${this.windSpeed} m/s</span>
        </div>
      </div>

      <!-- Aiming Reticle Circle -->
      <div id="archery-reticle" style="
        position: fixed;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        width: 60px;
        height: 60px;
        border: 2px solid rgba(255, 255, 255, 0.7);
        border-radius: 50%;
        pointer-events: none;
        z-index: 100;
        display: none;
        box-shadow: 0 0 15px rgba(255, 255, 255, 0.4);
      ">
        <div style="position: absolute; top: 50%; left: 0; right: 0; height: 1px; background: rgba(255, 255, 255, 0.8);"></div>
        <div style="position: absolute; left: 50%; top: 0; bottom: 0; width: 1px; background: rgba(255, 255, 255, 0.8);"></div>
      </div>

      <div class="bowling-controls-banner">
        <div class="control-tip primary">
          <span class="ctrl-icon">🎯 OKÇULUK:</span>
          <span>[A] Basılı Tut: Yayı Kaldır ➔ [B] Basılı Tut: Kirişi Çek & Nişan Al ➔ [B]'yi Bırak: OKU FIRLAT!</span>
        </div>
        <div class="control-tip secondary">
          <span class="ctrl-sub">📱 HAREKET: Telefonu çevirerek nişan al (Gyro Aim)</span>
          <span class="ctrl-sub">⌨️ PC Test: <strong>A</strong> Yayı Kaldır, <strong>B / SPACE</strong> Kirişi Çek & Bırak</span>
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
      if (btn === 'A') {
        this.isAiming = pressed;
        this.updateReticleDisplay();
      } else if (btn === 'B') {
        if (pressed && !this.isArrowFlying && !this.isArrowStuck) {
          this.isDrawn = true;
          this.soundManager.playMenuHover();
        } else if (!pressed && this.isDrawn && !this.isArrowFlying) {
          this.releaseArrow();
        }
        this.updateReticleDisplay();
      }
    };
    this.motionEngine.addButtonListener(this.btnListener);

    this.keysDown = {};
    this.keyHandler = (e) => {
      this.keysDown[e.code] = true;
      if (this.isGameOver && e.code === 'Space') {
        e.preventDefault();
        this.resetGame();
        return;
      }
      if (e.code === 'KeyA') {
        this.isAiming = true;
        this.updateReticleDisplay();
      } else if (e.code === 'KeyB' || e.code === 'Space') {
        e.preventDefault();
        if (!this.isArrowFlying && !this.isArrowStuck) {
          if (!this.isDrawn) {
            this.isDrawn = true;
          } else {
            this.releaseArrow();
          }
        }
        this.updateReticleDisplay();
      }
    };

    this.keyUpHandler = (e) => {
      this.keysDown[e.code] = false;
      if (e.code === 'KeyA') {
        this.isAiming = false;
        this.updateReticleDisplay();
      }
    };

    window.addEventListener('keydown', this.keyHandler);
    window.addEventListener('keyup', this.keyUpHandler);
  }

  updateReticleDisplay() {
    const reticle = document.getElementById('archery-reticle');
    if (reticle) {
      reticle.style.display = this.isAiming || this.isDrawn ? 'block' : 'none';
      if (this.isDrawn) {
        reticle.style.borderColor = '#fbbf24';
        reticle.style.transform = 'translate(-50%, -50%) scale(0.7)';
      } else {
        reticle.style.borderColor = 'rgba(255, 255, 255, 0.7)';
        reticle.style.transform = 'translate(-50%, -50%) scale(1.0)';
      }
    }
  }

  releaseArrow() {
    if (this.isArrowFlying || this.isGameOver) return;

    this.isDrawn = false;
    this.isArrowFlying = true;
    this.updateReticleDisplay();

    // Release bowstring sound & rumble
    this.soundManager.playTennisHit(1.4);
    if (window.serverClient) {
      window.serverClient.sendToController({ type: 'sound', name: 'click' });
      window.serverClient.sendToController({ type: 'rumble', duration: [30, 20, 50] });
    }

    // Launch arrow towards target with wind drift
    this.arrowPos.set(this.aimX * 0.8, 1.45 + this.aimY * 0.8, -1.0);

    // Initial arrow speed: ~60 m/s
    const speed = 62.0;
    this.arrowVel.set(
      this.aimX * 4.5 + Number(this.windSpeed) * 0.25,
      this.aimY * 4.5 + 0.35,
      -speed
    );
  }

  update(delta, time) {
    // 1. Gyro Aiming from phone motion OR PC arrow keys
    if (this.motionEngine && this.motionEngine.hasSensorData && this.motionEngine.currentOrientation) {
      const orient = this.motionEngine.currentOrientation;
      this.aimX = THREE.MathUtils.clamp((orient.gamma || 0) * 0.035, -1.6, 1.6);
      this.aimY = THREE.MathUtils.clamp((orient.beta || 0) * 0.035, -1.2, 1.2);
    } else if (this.keysDown) {
      if (this.keysDown['ArrowLeft']) this.aimX -= delta * 0.9;
      if (this.keysDown['ArrowRight']) this.aimX += delta * 0.9;
      if (this.keysDown['ArrowUp']) this.aimY += delta * 0.9;
      if (this.keysDown['ArrowDown']) this.aimY -= delta * 0.9;
      this.aimX = THREE.MathUtils.clamp(this.aimX, -1.6, 1.6);
      this.aimY = THREE.MathUtils.clamp(this.aimY, -1.2, 1.2);
    }

    // Reticle position on screen
    const reticle = document.getElementById('archery-reticle');
    if (reticle && (this.isAiming || this.isDrawn)) {
      const px = window.innerWidth / 2 + this.aimX * 300;
      const py = window.innerHeight / 2 - this.aimY * 300;
      reticle.style.left = `${px}px`;
      reticle.style.top = `${py}px`;
    }

    // 2. Animate Bow Rig
    if (this.isArrowFlying) {
      // Arrow is in flight!
      this.arrowVel.y -= 3.8 * delta; // Gravity drop
      this.arrowPos.addScaledVector(this.arrowVel, delta);

      this.arrowRig.position.copy(this.arrowPos);
      this.arrowRig.lookAt(
        this.arrowPos.x + this.arrowVel.x,
        this.arrowPos.y + this.arrowVel.y,
        this.arrowPos.z + this.arrowVel.z
      );

      // Check hit with target plane (z <= -35)
      if (this.arrowPos.z <= -34.8) {
        this.onArrowHitTarget();
      }
    } else if (!this.isArrowStuck) {
      // Pre-shot handling
      const breathe = Math.sin(time * 2.5) * 0.01;
      let bowTargetZ = -0.55;
      let drawOffset = 0;

      if (this.isDrawn) {
        // String pulled tight to eye
        drawOffset = 0.42;
        bowTargetZ = -0.45;
        this.bowstring.position.z = 0.35;
      } else {
        this.bowstring.position.z = 0.08;
      }

      this.bowMesh.position.set(-0.18 + this.aimX * 0.2, 1.25 + this.aimY * 0.2 + breathe, bowTargetZ);
      this.arrowRig.position.set(
        -0.18 + this.aimX * 0.2,
        1.25 + this.aimY * 0.2 + breathe,
        bowTargetZ + drawOffset
      );
      this.arrowRig.rotation.set(0, 0, 0);
    }

    // 3. Camera POV & Zoom
    let camTargetPos = new THREE.Vector3(0, 1.55, 0.4);
    let camTargetLook = new THREE.Vector3(this.aimX * 2, 1.5 + this.aimY * 2, -35);

    if (this.isDrawn) {
      // Zoom in on target when drawn
      camTargetPos.set(0, 1.55, -0.6);
    } else if (this.isArrowFlying || this.isArrowStuck) {
      // Follow cam to target
      camTargetPos.set(this.arrowPos.x * 0.3, 1.8, Math.min(-31, this.arrowPos.z + 4.5));
      camTargetLook.copy(this.arrowPos);
    }

    this.camera.position.lerp(camTargetPos, delta * 8);
    this.camera.lookAt(camTargetLook);
  }

  onArrowHitTarget() {
    this.isArrowFlying = false;
    this.isArrowStuck = true;

    // Calculate distance from center (0, 1.5, -35)
    const dx = this.arrowPos.x;
    const dy = this.arrowPos.y - 1.5;
    const dist = Math.sqrt(dx * dx + dy * dy);

    this.soundManager.playTennisHit(1.6); // Penetration thud

    let points = 0;
    if (dist <= 0.32) {
      points = 10;
      this.soundManager.playCrowdCheer();
      this.showCelebrationBanner('🎯 10! TAM İSABET BULLSEYE! 🎯', '#f1c40f');
    } else if (dist <= 0.65) {
      points = 9;
      this.showCelebrationBanner('🔴 9 PUAN! HARİKA!', '#d63031');
    } else if (dist <= 0.95) {
      points = 7;
      this.showCelebrationBanner('🔵 7 PUAN!', '#0984e3');
    } else if (dist <= 1.25) {
      points = 5;
      this.showCelebrationBanner('⚫ 5 PUAN!', '#2d3436');
    } else if (dist <= 1.55) {
      points = 3;
      this.showCelebrationBanner('⚪ 3 PUAN!', '#dfe6e9');
    } else {
      this.showCelebrationBanner('KARAVANA! (0 PUAN)', '#94a3b8');
    }

    this.score += points;
    this.updateHUD();

    setTimeout(() => {
      if (this.arrowIndex >= this.maxArrows) {
        this.isGameOver = true;
        this.showCelebrationBanner(`🏆 OKÇULUK BİTTİ! TOPLAM: ${this.score} PUAN!`, '#2ed573');
      } else {
        this.arrowIndex++;
        this.resetTurn();
      }
    }, 2600);
  }

  resetGame() {
    this.score = 0;
    this.arrowIndex = 1;
    this.isGameOver = false;
    this.resetTurn();
  }

  resetTurn() {
    this.isArrowFlying = false;
    this.isArrowStuck = false;
    this.isDrawn = false;
    this.windSpeed = (Math.random() * 4 - 2).toFixed(1);
    const windTxt = document.getElementById('archery-wind-txt');
    if (windTxt) windTxt.innerText = `${this.windSpeed} m/s`;
    this.updateHUD();
  }

  updateHUD() {
    const scoreTxt = document.getElementById('archery-score-txt');
    const arrowTxt = document.getElementById('archery-arrow-txt');
    if (scoreTxt) scoreTxt.innerText = `PUAN: ${this.score}`;
    if (arrowTxt) arrowTxt.innerText = `OK: ${this.arrowIndex} / ${this.maxArrows}`;
  }

  showCelebrationBanner(text, color) {
    let banner = document.getElementById('archery-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'archery-banner';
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
    const banner = document.getElementById('archery-banner');
    if (banner) banner.remove();
    this.scene.remove(this.group);
  }
}
