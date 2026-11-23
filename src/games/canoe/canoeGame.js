import * as THREE from 'three';

/**
 * Wii Sports Resort - Canoë-kayak (Kano / Kürek Çekme)
 * Realistic Double-Bladed Paddle POV System:
 * - [A] Held + Pull Right: Paddle Right (Steers left & propels forward)
 * - [B] Held + Pull Left: Paddle Left (Steers right & propels forward)
 * - Alternating rhythm creates maximum momentum & speed through buoy gates!
 */
export class CanoeGame {
  constructor(scene, camera, soundManager, motionEngine) {
    this.scene = scene;
    this.camera = camera;
    this.soundManager = soundManager;
    this.motionEngine = motionEngine;

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.distance = 0;
    this.speed = 0;
    this.maxSpeed = 8.5; // m/s
    this.boatZ = 0;
    this.boatX = 0;
    this.boatHeading = 0;

    this.gateCount = 0;
    this.timer = 60.0; // 60s time attack

    this.buildRiverCourse();
    this.initCanoeAndPaddle();
    this.initHUD();
    this.bindControls();
  }

  buildRiverCourse() {
    // Serene River Water
    const waterGeo = new THREE.PlaneGeometry(35, 300);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x1abc9c,
      roughness: 0.2,
      metalness: 0.1,
    });
    this.river = new THREE.Mesh(waterGeo, waterMat);
    this.river.rotation.x = -Math.PI / 2;
    this.river.position.set(0, -0.05, -130);
    this.group.add(this.river);

    // River banks with trees
    for (let i = 0; i < 20; i++) {
      const rockGeo = new THREE.DodecahedronGeometry(1.5 + Math.random() * 1.2);
      const rockMat = new THREE.MeshStandardMaterial({ color: 0x7f8c8d });
      const rockL = new THREE.Mesh(rockGeo, rockMat);
      rockL.position.set(-16.5, 0.4, -i * 14);
      this.group.add(rockL);

      const rockR = new THREE.Mesh(rockGeo, rockMat);
      rockR.position.set(16.5, 0.4, -i * 14);
      this.group.add(rockR);
    }

    // Floating Buoy Checkpoints
    this.gates = [];
    for (let i = 1; i <= 8; i++) {
      const gateZ = -i * 32;
      const gateX = (Math.sin(i * 1.5) * 6.5);

      const buoyGeo = new THREE.SphereGeometry(0.55, 12, 12);
      const buoyMat = new THREE.MeshStandardMaterial({ color: 0xf1c40f });

      const buoyL = new THREE.Mesh(buoyGeo, buoyMat);
      buoyL.position.set(gateX - 3.5, 0.2, gateZ);
      this.group.add(buoyL);

      const buoyR = new THREE.Mesh(buoyGeo, buoyMat);
      buoyR.position.set(gateX + 3.5, 0.2, gateZ);
      this.group.add(buoyR);

      this.gates.push({ z: gateZ, x: gateX, cleared: false });
    }
  }

  initCanoeAndPaddle() {
    this.kayakGroup = new THREE.Group();
    this.group.add(this.kayakGroup);

    // Red Kayak Cockpit
    const hullGeo = new THREE.ConeGeometry(0.65, 3.8, 12);
    const hullMat = new THREE.MeshStandardMaterial({ color: 0xd63031, roughness: 0.35 });
    const hull = new THREE.Mesh(hullGeo, hullMat);
    hull.rotation.x = Math.PI / 2;
    hull.position.y = 0.05;
    this.kayakGroup.add(hull);

    // Double-bladed Wooden Paddle
    this.paddleRig = new THREE.Group();

    const shaftGeo = new THREE.CylinderGeometry(0.022, 0.022, 2.3, 8);
    const shaftMat = new THREE.MeshStandardMaterial({ color: 0xecf0f1 });
    const shaft = new THREE.Mesh(shaftGeo, shaftMat);
    shaft.rotation.z = Math.PI / 2;
    this.paddleRig.add(shaft);

    // Left blade
    const bladeGeo = new THREE.BoxGeometry(0.42, 0.18, 0.02);
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0xe67e22, roughness: 0.4 });
    const bladeL = new THREE.Mesh(bladeGeo, bladeMat);
    bladeL.position.set(-1.15, 0, 0);
    this.paddleRig.add(bladeL);

    // Right blade
    const bladeR = new THREE.Mesh(bladeGeo, bladeMat);
    bladeR.position.set(1.15, 0, 0);
    this.paddleRig.add(bladeR);

    // Floating peach Mii hands gripping paddle
    const handGeo = new THREE.SphereGeometry(0.09, 12, 12);
    const handMat = new THREE.MeshStandardMaterial({ color: 0xffdbac });
    const handL = new THREE.Mesh(handGeo, handMat);
    handL.position.set(-0.35, 0, 0);
    this.paddleRig.add(handL);

    const handR = new THREE.Mesh(handGeo, handMat);
    handR.position.set(0.35, 0, 0);
    this.paddleRig.add(handR);

    this.paddleRig.position.set(0, 0.75, -0.45);
    this.kayakGroup.add(this.paddleRig);
  }

  initHUD() {
    this.hudContainer = document.createElement('div');
    this.hudContainer.id = 'canoe-hud';
    document.body.appendChild(this.hudContainer);

    this.hudContainer.innerHTML = `
      <div class="bowling-scorecard" style="top: 76px; right: 24px; min-width: 260px;">
        <div class="score-header">WII KANO RESORT</div>
        <div class="score-total" id="canoe-speed-txt" style="font-size: 28px; color: #1dd1a1;">0.0 KM/S</div>
        <div style="font-size: 14px; font-weight: 700; color: #f1c40f; margin-top: 4px;" id="canoe-gate-txt">KAPI: 0 / 8</div>
        <div style="font-size: 13px; color: #94a3b8; margin-top: 2px;" id="canoe-timer-txt">SÜRE: 60.0s</div>
      </div>

      <div class="bowling-controls-banner">
        <div class="control-tip primary">
          <span class="ctrl-icon">🛶 KANO KÜREK ÇEKME:</span>
          <span>[A] Basılı Tut & Sağa Çek: Sağdan Kürek ➔ [B] Basılı Tut & Sola Çek: Soldan Kürek!</span>
        </div>
        <div class="control-tip secondary">
          <span class="ctrl-sub">🌊 RİTMİK ÇEKİŞ: Sağ-Sol sıralı çekerek maksimum hız kazan</span>
          <span class="ctrl-sub">⌨️ PC Test: <strong>A</strong> Sol Kürek, <strong>D</strong> Sağ Kürek</span>
        </div>
      </div>
    `;
  }

  bindControls() {
    this.btnListener = (btn, pressed) => {
      if (btn === 'A' && pressed) {
        this.strokePaddle('right');
      } else if (btn === 'B' && pressed) {
        this.strokePaddle('left');
      }
    };
    this.motionEngine.addButtonListener(this.btnListener);

    this.motionEngine.onSwing = (swingData) => {
      const orient = this.motionEngine.currentOrientation || { gamma: 0 };
      if ((orient.gamma || 0) > 10) {
        this.strokePaddle('right');
      } else {
        this.strokePaddle('left');
      }
    };

    this.keyHandler = (e) => {
      if (e.code === 'KeyD' || e.code === 'ArrowRight') {
        this.strokePaddle('right');
      } else if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
        this.strokePaddle('left');
      }
    };

    window.addEventListener('keydown', this.keyHandler);
  }

  strokePaddle(side) {
    this.speed = Math.min(this.maxSpeed, this.speed + 1.85);

    this.soundManager.playSwordSlash(); // Water whoosh splash

    if (side === 'right') {
      this.boatHeading -= 0.08;
      this.paddleStrokeAnim = { side: 'right', progress: 0 };
    } else {
      this.boatHeading += 0.08;
      this.paddleStrokeAnim = { side: 'left', progress: 0 };
    }

    if (window.serverClient) {
      window.serverClient.sendToController({ type: 'rumble', duration: [30, 20] });
    }
  }

  update(delta, time) {
    this.timer = Math.max(0, this.timer - delta);

    // Water resistance slows boat down
    this.speed = Math.max(0, this.speed - delta * 1.2);
    this.boatHeading *= Math.pow(0.92, delta * 60);

    // Move boat forward
    this.boatZ -= this.speed * delta;
    this.boatX += Math.sin(this.boatHeading) * this.speed * delta;
    this.boatX = THREE.MathUtils.clamp(this.boatX, -12, 12);

    const waterBob = Math.sin(time * 5) * 0.03;
    this.kayakGroup.position.set(this.boatX, waterBob, this.boatZ);
    this.kayakGroup.rotation.y = this.boatHeading;
    this.kayakGroup.rotation.z = -this.boatHeading * 1.5;

    // Animate paddle dip into water
    if (this.paddleStrokeAnim) {
      this.paddleStrokeAnim.progress += delta * 4;
      const t = this.paddleStrokeAnim.progress;
      if (t < 1.0) {
        const dip = Math.sin(t * Math.PI) * 0.35;
        const dir = this.paddleStrokeAnim.side === 'right' ? 1 : -1;
        this.paddleRig.position.y = 0.75 - dip;
        this.paddleRig.rotation.z = dir * dip * 1.2;
      } else {
        this.paddleStrokeAnim = null;
        this.paddleRig.position.set(0, 0.75, -0.45);
        this.paddleRig.rotation.set(0, 0, 0);
      }
    }

    // Check Checkpoint Gate Clears
    this.gates.forEach((gate) => {
      if (!gate.cleared && this.boatZ <= gate.z) {
        gate.cleared = true;
        if (Math.abs(this.boatX - gate.x) < 3.5) {
          this.gateCount++;
          this.timer += 5.0; // Bonus time
          this.soundManager.playMenuSelect();
          this.showCelebrationBanner('🏁 KAPI GEÇİLDİ! (+5 SANİYE)', '#1dd1a1');
        } else {
          this.showCelebrationBanner('KAPI KAÇTI!', '#e74c3c');
        }
      }
    });

    // Camera POV inside kayak
    this.camera.position.set(this.boatX, 1.15 + waterBob, this.boatZ + 0.35);
    this.camera.lookAt(this.boatX + Math.sin(this.boatHeading) * 8, 1.0, this.boatZ - 12);

    this.updateHUD();
  }

  updateHUD() {
    const speedTxt = document.getElementById('canoe-speed-txt');
    const gateTxt = document.getElementById('canoe-gate-txt');
    const timerTxt = document.getElementById('canoe-timer-txt');

    if (speedTxt) speedTxt.innerText = `${(this.speed * 3.6).toFixed(1)} KM/S`;
    if (gateTxt) gateTxt.innerText = `KAPI: ${this.gateCount} / 8`;
    if (timerTxt) timerTxt.innerText = `SÜRE: ${this.timer.toFixed(1)}s`;
  }

  showCelebrationBanner(text, color) {
    let banner = document.getElementById('canoe-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'canoe-banner';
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
    if (this.btnListener) {
      this.motionEngine.removeButtonListener(this.btnListener);
    }
    if (this.hudContainer) this.hudContainer.remove();
    const banner = document.getElementById('canoe-banner');
    if (banner) banner.remove();
    this.scene.remove(this.group);
  }
}
