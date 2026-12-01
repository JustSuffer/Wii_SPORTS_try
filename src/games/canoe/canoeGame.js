import * as THREE from 'three';

/**
 * Wii Sports Resort - Canoë-kayak (Kano / Kürek Çekme)
 * Realistic Double-Bladed Paddle POV System:
 * - [A] Held + Pull Right: Paddle Right (Steers left & propels forward)
 * - [B] Held + Pull Left: Paddle Left (Steers right & propels forward)
 * - Buoy checkpoint gates & Grand Finish Line (No void / No mountain clipping!)
 * - Natural river boundaries with bounce physics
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
    this.maxSpeed = 9.5; // m/s
    this.boatZ = 0;
    this.boatX = 0;
    this.boatHeading = 0;

    this.gateCount = 0;
    this.totalGates = 8;
    this.timer = 60.0;
    this.elapsedTime = 0;
    this.isFinished = false;
    this.isGameOver = false;

    this.finishLineZ = -260; // Finish line location

    this.buildRiverCourse();
    this.initCanoeAndPaddle();
    this.initHUD();
    this.bindControls();
  }

  buildRiverCourse() {
    // 1. Serene Lagoon & River Water extending far beyond finish harbor (No void!)
    const waterGeo = new THREE.PlaneGeometry(800, 1200);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x1abc9c,
      roughness: 0.2,
      metalness: 0.15,
    });
    this.river = new THREE.Mesh(waterGeo, waterMat);
    this.river.rotation.x = -Math.PI / 2;
    this.river.position.set(0, -0.05, -350);
    this.group.add(this.river);

    // 2. Continuous Rocky Shoreline & Cliff Barriers on Left & Right up to finish harbor
    const wallGeo = new THREE.BoxGeometry(4.5, 4.0, 22);
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x57606f, roughness: 0.9 });

    for (let i = 0; i < 16; i++) {
      const pz = -i * 20;

      // Left Bank
      const wallL = new THREE.Mesh(wallGeo, wallMat);
      wallL.position.set(-14.5, 1.8, pz);
      this.group.add(wallL);

      // Right Bank
      const wallR = new THREE.Mesh(wallGeo, wallMat);
      wallR.position.set(14.5, 1.8, pz);
      this.group.add(wallR);

      // Lush tropical trees along the bank
      const palmTrunkGeo = new THREE.CylinderGeometry(0.3, 0.45, 6, 6);
      const palmTrunkMat = new THREE.MeshStandardMaterial({ color: 0x795548 });
      const treeL = new THREE.Mesh(palmTrunkGeo, palmTrunkMat);
      treeL.position.set(-17, 4.5, pz);
      this.group.add(treeL);

      const palmLeafGeo = new THREE.ConeGeometry(3.2, 2.0, 7);
      const palmLeafMat = new THREE.MeshStandardMaterial({ color: 0x27ae60 });
      const leafL = new THREE.Mesh(palmLeafGeo, palmLeafMat);
      leafL.position.set(-17, 7.5, pz);
      this.group.add(leafL);

      const treeR = new THREE.Mesh(palmTrunkGeo, palmTrunkMat);
      treeR.position.set(17, 4.5, pz);
      this.group.add(treeR);

      const leafR = new THREE.Mesh(palmLeafGeo, palmLeafMat);
      leafR.position.set(17, 7.5, pz);
      this.group.add(leafR);
    }

    // Scenic Finish Harbor Island in the distance beyond z = -310 (So finish looks rewarding!)
    const harborGeo = new THREE.CylinderGeometry(35, 45, 5, 24);
    const harborMat = new THREE.MeshStandardMaterial({ color: 0x27ae60, roughness: 0.9 });
    const harborIsland = new THREE.Mesh(harborGeo, harborMat);
    harborIsland.position.set(0, 1.5, -355);
    this.group.add(harborIsland);

    const dockGeo = new THREE.BoxGeometry(10, 0.4, 14);
    const dockMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.8 });
    const dock = new THREE.Mesh(dockGeo, dockMat);
    dock.position.set(0, 0.3, -295);
    this.group.add(dock);

    // 3. Floating Buoy Checkpoint Gates
    this.gates = [];
    for (let i = 1; i <= this.totalGates; i++) {
      const gateZ = -i * 28;
      const gateX = Math.sin(i * 1.4) * 4.5;

      const buoyGeo = new THREE.SphereGeometry(0.55, 14, 14);
      const buoyMat = new THREE.MeshStandardMaterial({ color: 0xf1c40f, roughness: 0.3 });

      const buoyL = new THREE.Mesh(buoyGeo, buoyMat);
      buoyL.position.set(gateX - 3.2, 0.2, gateZ);
      this.group.add(buoyL);

      const buoyR = new THREE.Mesh(buoyGeo, buoyMat);
      buoyR.position.set(gateX + 3.2, 0.2, gateZ);
      this.group.add(buoyR);

      this.gates.push({ z: gateZ, x: gateX, cleared: false });
    }

    // 4. Grand Finish Line Archway & Chequered Buoys at z = -260m
    const archGroup = new THREE.Group();
    archGroup.position.set(0, 0, this.finishLineZ);

    // Left & Right Pillars
    const pillarGeo = new THREE.CylinderGeometry(0.5, 0.6, 9.0, 12);
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xd63031 });
    const pL = new THREE.Mesh(pillarGeo, pillarMat);
    pL.position.set(-8.5, 4.5, 0);
    archGroup.add(pL);

    const pR = new THREE.Mesh(pillarGeo, pillarMat);
    pR.position.set(8.5, 4.5, 0);
    archGroup.add(pR);

    // Crossbar Arch
    const barGeo = new THREE.BoxGeometry(18.5, 1.4, 0.8);
    const barMat = new THREE.MeshStandardMaterial({ color: 0xf1c40f });
    const bar = new THREE.Mesh(barGeo, barMat);
    bar.position.set(0, 8.8, 0);
    archGroup.add(bar);

    // Chequered Finish Line floating over water
    const finishLineGeo = new THREE.PlaneGeometry(16, 1.2);
    const finishLineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const finishLine = new THREE.Mesh(finishLineGeo, finishLineMat);
    finishLine.rotation.x = -Math.PI / 2;
    finishLine.position.set(0, 0.05, 0);
    archGroup.add(finishLine);

    this.group.add(archGroup);
  }

  initCanoeAndPaddle() {
    this.kayakGroup = new THREE.Group();
    this.group.add(this.kayakGroup);

    // Sleek Low-Profile Kayak Bow pointing forward (-Z)
    const bowGeo = new THREE.ConeGeometry(0.55, 2.2, 12);
    bowGeo.scale(1.0, 1.0, 0.35); // Flatten deck profile so it sits low on water
    const hullMat = new THREE.MeshStandardMaterial({
      color: 0xd63031, // Vibrant Red
      roughness: 0.35,
      metalness: 0.1,
    });
    const bow = new THREE.Mesh(bowGeo, hullMat);
    bow.rotation.x = -Math.PI / 2; // Pointed tip faces FORWARD (-Z)!
    bow.position.set(0, 0.12, -1.35);
    this.kayakGroup.add(bow);

    // Kayak body deck
    const deckGeo = new THREE.BoxGeometry(0.95, 0.24, 1.6);
    const deck = new THREE.Mesh(deckGeo, hullMat);
    deck.position.set(0, 0.12, 0.35);
    this.kayakGroup.add(deck);

    // Cockpit opening rim
    const rimGeo = new THREE.TorusGeometry(0.5, 0.06, 8, 16);
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x2d3436 });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 0.28, 0.2);
    this.kayakGroup.add(rim);

    // Double-bladed Wooden Paddle Rig
    this.paddleRig = new THREE.Group();

    const shaftGeo = new THREE.CylinderGeometry(0.024, 0.024, 2.4, 8);
    const shaftMat = new THREE.MeshStandardMaterial({ color: 0xdfe6e9, metalness: 0.6 });
    const shaft = new THREE.Mesh(shaftGeo, shaftMat);
    shaft.rotation.z = Math.PI / 2;
    this.paddleRig.add(shaft);

    // Wooden Blades (Left & Right)
    const bladeGeo = new THREE.BoxGeometry(0.48, 0.22, 0.025);
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0xe67e22, roughness: 0.4 });

    const bladeL = new THREE.Mesh(bladeGeo, bladeMat);
    bladeL.position.set(-1.22, 0, 0);
    this.paddleRig.add(bladeL);

    const bladeR = new THREE.Mesh(bladeGeo, bladeMat);
    bladeR.position.set(1.22, 0, 0);
    this.paddleRig.add(bladeR);

    // Floating peach Mii hands gripping paddle
    const handGeo = new THREE.SphereGeometry(0.1, 14, 14);
    const handMat = new THREE.MeshStandardMaterial({ color: 0xffdbac });

    this.handL = new THREE.Mesh(handGeo, handMat);
    this.handL.position.set(-0.38, 0, 0);
    this.paddleRig.add(this.handL);

    this.handR = new THREE.Mesh(handGeo, handMat);
    this.handR.position.set(0.38, 0, 0);
    this.paddleRig.add(this.handR);

    this.paddleRig.position.set(0, 0.78, -0.42);
    this.kayakGroup.add(this.paddleRig);
  }

  initHUD() {
    this.hudContainer = document.createElement('div');
    this.hudContainer.id = 'canoe-hud';
    document.body.appendChild(this.hudContainer);

    this.hudContainer.innerHTML = `
      <div class="bowling-scorecard" style="top: 76px; right: 24px; min-width: 270px;">
        <div class="score-header">WII KANO RESORT</div>
        <div class="score-total" id="canoe-speed-txt" style="font-size: 28px; color: #1dd1a1;">0.0 KM/S</div>
        <div style="font-size: 14px; font-weight: 800; color: #f1c40f; margin-top: 4px;" id="canoe-gate-txt">KAPI: 0 / 8</div>
        <div style="font-size: 13px; color: #94a3b8; margin-top: 2px;" id="canoe-dist-txt">KALAN: 260m</div>
      </div>

      <div class="bowling-controls-banner">
        <div class="control-tip primary">
          <span class="ctrl-icon">🛶 KANO KÜREK ÇEKME:</span>
          <span>[A] Basılı Tut & Sağa Çek: Sağdan Kürek ➔ [B] Basılı Tut & Sola Çek: Soldan Kürek!</span>
        </div>
        <div class="control-tip secondary">
          <span class="ctrl-sub">🌊 RİTMİK KÜREK: Sağ-Sol sıralı çekerek maksimum hız kazan</span>
          <span class="ctrl-sub">🏁 FİNİŞ: 260m boyunca kapılardan geçerek bitiş çizgisine ulaş</span>
          <span class="ctrl-sub">⌨️ PC Test: <strong>A</strong> Sol Kürek, <strong>D</strong> Sağ Kürek</span>
        </div>
      </div>
    `;
  }

  bindControls() {
    this.isAHold = false;
    this.isBHold = false;

    this.btnListener = (btn, pressed) => {
      if (this.isFinished && pressed && (btn === 'A' || btn === 'B')) {
        this.resetRace();
        return;
      }
      if (btn === 'A') {
        this.isAHold = pressed;
        if (pressed) this.strokePaddle('right');
      } else if (btn === 'B') {
        this.isBHold = pressed;
        if (pressed) this.strokePaddle('left');
      }
    };
    this.motionEngine.addButtonListener(this.btnListener);

    this.motionEngine.onSwing = (swingData) => {
      if (this.isFinished) return;
      if (this.isAHold) {
        this.strokePaddle('right', 1.35);
      } else if (this.isBHold) {
        this.strokePaddle('left', 1.35);
      } else {
        const orient = this.motionEngine.currentOrientation || { gamma: 0 };
        if ((orient.gamma || 0) >= 0) {
          this.strokePaddle('right');
        } else {
          this.strokePaddle('left');
        }
      }
    };

    this.keyHandler = (e) => {
      if (this.isFinished && e.code === 'Space') {
        e.preventDefault();
        this.resetRace();
        return;
      }
      if (this.isFinished) return;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') {
        this.strokePaddle('right');
      } else if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
        this.strokePaddle('left');
      }
    };

    window.addEventListener('keydown', this.keyHandler);
  }

  strokePaddle(side, powerScale = 1.0) {
    this.speed = Math.min(this.maxSpeed, this.speed + 2.1 * powerScale);
    this.soundManager.playSwordSlash(); // Water whoosh

    if (side === 'right') {
      this.boatHeading -= 0.085;
      this.paddleStrokeAnim = { side: 'right', progress: 0 };
    } else {
      this.boatHeading += 0.085;
      this.paddleStrokeAnim = { side: 'left', progress: 0 };
    }

    if (window.serverClient) {
      window.serverClient.sendToController({ type: 'rumble', duration: [30, 20] });
    }
  }

  resetRace() {
    this.isFinished = false;
    this.speed = 0;
    this.boatZ = 0;
    this.boatX = 0;
    this.boatHeading = 0;
    this.gateCount = 0;
    this.elapsedTime = 0;
    this.gates.forEach((g) => {
      g.cleared = false;
    });
    this.updateHUD();
  }

  update(delta, time) {
    if (this.isFinished) {
      // Gently decelerate and dock at finish line
      this.speed = Math.max(0, this.speed - delta * 4.0);
      this.boatZ -= this.speed * delta;
      this.kayakGroup.position.set(this.boatX, 0.02, this.boatZ);
      return;
    }

    this.elapsedTime += delta;

    // Water resistance slows boat down
    this.speed = Math.max(0, this.speed - delta * 1.35);
    this.boatHeading *= Math.pow(0.91, delta * 60);

    // Advance boat forward along heading
    this.boatZ -= this.speed * delta;
    this.boatX += Math.sin(this.boatHeading) * this.speed * delta;

    // RIVER BOUNDARY BOUNCE: Cannot clip into rock walls!
    if (this.boatX < -9.5) {
      this.boatX = -9.5;
      this.boatHeading = Math.abs(this.boatHeading) * 0.8;
      this.speed *= 0.7;
      this.soundManager.playTennisHit(0.5); // Bank bump
    } else if (this.boatX > 9.5) {
      this.boatX = 9.5;
      this.boatHeading = -Math.abs(this.boatHeading) * 0.8;
      this.speed *= 0.7;
      this.soundManager.playTennisHit(0.5); // Bank bump
    }

    const waterBob = Math.sin(time * 5) * 0.025;
    this.kayakGroup.position.set(this.boatX, waterBob, this.boatZ);
    this.kayakGroup.rotation.y = this.boatHeading;
    this.kayakGroup.rotation.z = -this.boatHeading * 1.6;

    // Animate paddle dip
    if (this.paddleStrokeAnim) {
      this.paddleStrokeAnim.progress += delta * 4.5;
      const t = this.paddleStrokeAnim.progress;
      if (t < 1.0) {
        const dip = Math.sin(t * Math.PI) * 0.38;
        const dir = this.paddleStrokeAnim.side === 'right' ? 1 : -1;
        this.paddleRig.position.y = 0.78 - dip;
        this.paddleRig.rotation.z = dir * dip * 1.3;
      } else {
        this.paddleStrokeAnim = null;
        this.paddleRig.position.set(0, 0.78, -0.42);
        this.paddleRig.rotation.set(0, 0, 0);
      }
    }

    // Check Checkpoint Gate Clears
    this.gates.forEach((gate) => {
      if (!gate.cleared && this.boatZ <= gate.z) {
        gate.cleared = true;
        if (Math.abs(this.boatX - gate.x) < 3.2) {
          this.gateCount++;
          this.soundManager.playMenuSelect();
          this.showCelebrationBanner('✨ KAPI GEÇİLDİ!', '#1dd1a1');
        }
      }
    });

    // CHECK FINISH LINE (z <= -260m)
    if (this.boatZ <= this.finishLineZ && !this.isFinished) {
      this.onCrossFinishLine();
    }

    // Camera POV inside kayak
    this.camera.position.set(this.boatX, 1.25 + waterBob, this.boatZ + 0.45);
    this.camera.lookAt(this.boatX + Math.sin(this.boatHeading) * 8, 1.0, this.boatZ - 14);

    this.updateHUD();
  }

  onCrossFinishLine() {
    this.isFinished = true;
    this.soundManager.playCrowdCheer();
    const finalSec = this.elapsedTime.toFixed(1);
    this.showCelebrationBanner(`🏁 FİNİŞ! SÜRE: ${finalSec}sn | KAPI: ${this.gateCount}/8 🏆`, '#f1c40f');
  }

  updateHUD() {
    const speedTxt = document.getElementById('canoe-speed-txt');
    const gateTxt = document.getElementById('canoe-gate-txt');
    const distTxt = document.getElementById('canoe-dist-txt');

    if (speedTxt) speedTxt.innerText = `${(this.speed * 3.6).toFixed(1)} KM/S`;
    if (gateTxt) gateTxt.innerText = `KAPI: ${this.gateCount} / ${this.totalGates}`;
    if (distTxt) {
      const remaining = Math.max(0, Math.round(this.finishLineZ - this.boatZ));
      distTxt.innerText = this.isFinished ? 'TAMAMLANDI!' : `FİNİŞE: ${Math.abs(remaining)}m`;
    }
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
    setTimeout(() => banner.classList.remove('show'), 2400);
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
