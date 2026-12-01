import * as THREE from 'three';

/**
 * Wii Sports Resort - Wakeboard
 * Extreme Ocean Wakeboard POV System:
 * - Phone Tilt: Carve across the boat's wake waves
 * - [B] Button + Swing Up: Launch off wave crest into the air!
 * - Mid-air Phone Rotation: Perform 360 Spins, 720 Twists & Flips!
 * - [A] Button on Landing: Stick the landing for Combo Multiplier!
 */
export class WakeboardGame {
  constructor(scene, camera, soundManager, motionEngine) {
    this.scene = scene;
    this.camera = camera;
    this.soundManager = soundManager;
    this.motionEngine = motionEngine;

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.score = 0;
    this.multiplier = 1;
    this.airTime = 0;
    this.isInAir = false;
    this.trickRotation = 0;
    this.boardX = 0; // -3.0 to +3.0 across wake

    this.buildOceanWakeEnvironment();
    this.initWakeboardRig();
    this.initHUD();
    this.bindControls();
  }

  buildOceanWakeEnvironment() {
    // Vast ocean extending to fog horizon (No cut-off edge!)
    const waterGeo = new THREE.PlaneGeometry(1400, 1400);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x00a8ff,
      roughness: 0.15,
      metalness: 0.1,
    });
    this.ocean = new THREE.Mesh(waterGeo, waterMat);
    this.ocean.rotation.x = -Math.PI / 2;
    this.ocean.position.set(0, -0.05, -200);
    this.group.add(this.ocean);

    // Two churning white foam wake waves behind boat
    const wakeGeo = new THREE.PlaneGeometry(1.6, 65);
    const wakeMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.75,
    });

    this.wakeLeft = new THREE.Mesh(wakeGeo, wakeMat);
    this.wakeLeft.rotation.x = -Math.PI / 2;
    this.wakeLeft.position.set(-1.8, 0.01, -18);
    this.group.add(this.wakeLeft);

    this.wakeRight = new THREE.Mesh(wakeGeo, wakeMat);
    this.wakeRight.rotation.x = -Math.PI / 2;
    this.wakeRight.position.set(1.8, 0.01, -18);
    this.group.add(this.wakeRight);

    // Scrolling speed markers on the water so you feel the blazing velocity
    this.waterStreaks = [];
    const streakGeo = new THREE.PlaneGeometry(0.18, 4.5);
    const streakMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.45,
    });
    for (let i = 0; i < 18; i++) {
      const streak = new THREE.Mesh(streakGeo, streakMat);
      streak.rotation.x = -Math.PI / 2;
      streak.position.set((Math.random() - 0.5) * 24, 0.01, -Math.random() * 80);
      this.group.add(streak);
      this.waterStreaks.push(streak);
    }

    // Speed boat ahead pulling the player (pointing -Z!)
    this.boatGroup = new THREE.Group();
    this.boatGroup.position.set(0, 0.25, -18);

    const hullGeo = new THREE.ConeGeometry(1.4, 4.8, 8);
    hullGeo.scale(1.1, 1.0, 0.45);
    const hullMat = new THREE.MeshStandardMaterial({ color: 0xd63031, roughness: 0.3 });
    const hull = new THREE.Mesh(hullGeo, hullMat);
    hull.rotation.x = -Math.PI / 2; // Pointed bow faces forward (-Z)
    this.boatGroup.add(hull);

    // White windshield & cabin
    const cabinGeo = new THREE.BoxGeometry(1.2, 0.55, 1.4);
    const cabinMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
    const cabin = new THREE.Mesh(cabinGeo, cabinMat);
    cabin.position.set(0, 0.45, 0.4);
    this.boatGroup.add(cabin);

    this.group.add(this.boatGroup);
  }

  initWakeboardRig() {
    this.rigGroup = new THREE.Group();
    this.group.add(this.rigGroup);

    // Tow rope running from boat to hands
    const ropePoints = [new THREE.Vector3(0, 0.8, -16), new THREE.Vector3(0, 0.95, -0.8)];
    const ropeGeo = new THREE.BufferGeometry().setFromPoints(ropePoints);
    const ropeMat = new THREE.LineBasicMaterial({ color: 0xf1c40f, linewidth: 2 });
    this.ropeLine = new THREE.Line(ropeGeo, ropeMat);
    this.group.add(this.ropeLine);

    // Triangular tow handle bar
    const barGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.55, 8);
    const barMat = new THREE.MeshStandardMaterial({ color: 0x1e272e });
    this.handleBar = new THREE.Mesh(barGeo, barMat);
    this.handleBar.rotation.z = Math.PI / 2;
    this.handleBar.position.set(0, 0.95, -0.8);
    this.rigGroup.add(this.handleBar);

    // Floating peach Mii hands gripping handle bar
    const handGeo = new THREE.SphereGeometry(0.09, 14, 14);
    const handMat = new THREE.MeshStandardMaterial({ color: 0xffdbac, roughness: 0.45 });

    this.handL = new THREE.Mesh(handGeo, handMat);
    this.handL.position.set(-0.16, 0.95, -0.8);
    this.rigGroup.add(this.handL);

    this.handR = new THREE.Mesh(handGeo, handMat);
    this.handR.position.set(0.16, 0.95, -0.8);
    this.rigGroup.add(this.handR);

    // The Wakeboard below feet
    const boardGeo = new THREE.BoxGeometry(0.42, 0.04, 1.4);
    const boardMat = new THREE.MeshStandardMaterial({ color: 0x0984e3, roughness: 0.3 });
    this.wakeboard = new THREE.Mesh(boardGeo, boardMat);
    this.wakeboard.position.set(0, 0.05, -0.2);
    this.rigGroup.add(this.wakeboard);
  }

  initHUD() {
    this.hudContainer = document.createElement('div');
    this.hudContainer.id = 'wakeboard-hud';
    document.body.appendChild(this.hudContainer);

    this.hudContainer.innerHTML = `
      <div class="bowling-scorecard" style="top: 76px; right: 24px; min-width: 260px;">
        <div class="score-header">WII WAKEBOARD RESORT</div>
        <div class="score-total" id="wb-score-txt" style="font-size: 28px; color: #38bdf8;">0 PUAN</div>
        <div style="font-size: 14px; font-weight: 800; color: #fbbf24; margin-top: 4px;" id="wb-mult-txt">ÇARPAN: x1</div>
      </div>

      <div class="bowling-controls-banner">
        <div class="control-tip primary">
          <span class="ctrl-icon">🌊 WAKEBOARD:</span>
          <span>Telefonu Sağa/Sola Eğ ➔ Dalga Tepesinde [B] Basılı Tut & Yukarı Savur: HAVAYA SIÇRA!</span>
        </div>
        <div class="control-tip secondary">
          <span class="ctrl-sub">🌀 HAVADAYKEN: Telefonu çevirip 360/720 yap</span>
          <span class="ctrl-sub">⚓ İNERKEN: [A] Butonuna basılı tutarak kusursuz iniş yap!</span>
          <span class="ctrl-sub">⌨️ PC Test: <strong>A/D</strong> Kayma, <strong>SPACE/B</strong> Zıplama, <strong>A</strong> İniş</span>
        </div>
      </div>
    `;
  }

  bindControls() {
    this.btnListener = (btn, pressed) => {
      if (btn === 'B') {
        this.isBPrep = pressed;
        if (pressed && !this.isInAir) {
          this.attemptJump();
        }
      } else if (btn === 'A') {
        this.isStickingLanding = pressed;
      }
    };
    this.motionEngine.addButtonListener(this.btnListener);

    this.motionEngine.onSwing = (swingData) => {
      if (!this.isInAir) {
        this.attemptJump();
      }
    };

    this.keysDown = {};
    this.keyHandler = (e) => {
      this.keysDown[e.code] = true;
      if (e.code === 'Space' || e.code === 'KeyB') {
        e.preventDefault();
        if (!this.isInAir) {
          this.attemptJump();
        }
      } else if (e.code === 'KeyA') {
        this.isStickingLanding = true;
      }
    };

    this.keyUpHandler = (e) => {
      this.keysDown[e.code] = false;
      if (e.code === 'KeyA') {
        this.isStickingLanding = false;
      }
    };

    window.addEventListener('keydown', this.keyHandler);
    window.addEventListener('keyup', this.keyUpHandler);
  }

  attemptJump() {
    if (this.isInAir) return;

    // Check if on or near wake wave crest (x near -1.8 or +1.8)
    const onWake = Math.abs(Math.abs(this.boardX) - 1.8) < 0.9;
    const jumpPower = onWake ? 7.2 : 4.5;

    this.isInAir = true;
    this.airVelY = jumpPower;
    this.airTime = 0;
    this.trickRotation = 0;

    this.soundManager.playSwordSlash();

    if (onWake) {
      this.showCelebrationBanner('🚀 DALGA ZIPLAMASI! (MEGA AIR)', '#38bdf8');
    }

    if (window.serverClient) {
      window.serverClient.sendToController({ type: 'rumble', duration: [40, 30, 80] });
    }
  }

  update(delta, time) {
    // Scroll water speed streaks backwards
    if (this.waterStreaks) {
      this.waterStreaks.forEach((s) => {
        s.position.z += 22 * delta;
        if (s.position.z > 5) {
          s.position.z = -75;
          s.position.x = (Math.random() - 0.5) * 24;
        }
      });
    }

    // Boat bobbing on waves
    if (this.boatGroup) {
      this.boatGroup.position.y = 0.25 + Math.sin(time * 5) * 0.08;
      this.boatGroup.rotation.z = Math.sin(time * 3) * 0.05;
    }

    // 1. Carving Left/Right from Phone Tilt OR PC Keyboard
    if (!this.isInAir) {
      if (this.motionEngine && this.motionEngine.hasSensorData && this.motionEngine.currentOrientation) {
        const gamma = this.motionEngine.currentOrientation.gamma || 0;
        this.boardX = THREE.MathUtils.lerp(this.boardX, (gamma / 35) * 3.2, delta * 8);
      } else if (this.keysDown) {
        if (this.keysDown['ArrowLeft']) this.boardX -= delta * 4.5;
        if (this.keysDown['ArrowRight']) this.boardX += delta * 4.5;
      }
    }
    this.boardX = THREE.MathUtils.clamp(this.boardX, -3.2, 3.2);

    // 2. Air Flight & Tricks
    if (this.isInAir) {
      this.airTime += delta;
      this.airVelY -= 9.8 * delta; // Gravity
      this.rigGroup.position.y += this.airVelY * delta;

      // Spin rotation in mid air
      if (this.motionEngine && this.motionEngine.hasSensorData && this.motionEngine.currentOrientation) {
        const yawRate = (this.motionEngine.currentOrientation.gamma || 0) * 0.15;
        this.trickRotation += yawRate * delta * 12;
      } else {
        this.trickRotation += delta * 7.5; // Smooth spin on PC
      }

      this.rigGroup.rotation.y = this.trickRotation;

      // Landing check
      if (this.rigGroup.position.y <= 0) {
        this.rigGroup.position.y = 0;
        this.isInAir = false;
        this.rigGroup.rotation.y = 0;
        this.onLanded();
      }
    } else {
      // Normal skimming on water
      const waterBob = Math.sin(time * 8) * 0.04;
      this.rigGroup.position.set(this.boardX, waterBob, 0);
      this.rigGroup.rotation.z = (this.boardX / 3.2) * -0.25;
    }

    // Update dynamic Tow Rope vertices from Boat Stern to Player Handlebar!
    if (this.ropeLine && this.handleBar) {
      const handleWorld = new THREE.Vector3();
      this.handleBar.getWorldPosition(handleWorld);
      const posAttr = this.ropeLine.geometry.attributes.position;
      posAttr.setXYZ(0, 0, this.boatGroup ? this.boatGroup.position.y + 0.35 : 0.6, -15.6);
      posAttr.setXYZ(1, handleWorld.x, handleWorld.y, handleWorld.z);
      posAttr.needsUpdate = true;
    }

    // Camera POV
    this.camera.position.set(this.boardX * 0.3, 1.45 + this.rigGroup.position.y * 0.4, 0.4);
    this.camera.lookAt(this.boardX * 0.5, 0.8 + this.rigGroup.position.y * 0.2, -18);
  }

  onLanded() {
    this.soundManager.playTennisHit(0.8);

    // Check if player held [A] for clean landing
    const cleanLanding = this.isStickingLanding || Math.abs(this.boardX) < 2.5;

    // Calculate score from rotation
    const turns = Math.floor(Math.abs(this.trickRotation) / (Math.PI * 2));
    let trickPoints = 0;

    if (turns >= 2) {
      trickPoints = 800;
      this.soundManager.playCrowdCheer();
      this.showCelebrationBanner('🌟 720 FLIP! EFSANE HAREKET! 🌟', '#f1c40f');
    } else if (turns >= 1) {
      trickPoints = 400;
      this.soundManager.playMenuSelect();
      this.showCelebrationBanner('✨ 360 SPIN! HARİKA!', '#38bdf8');
    } else {
      trickPoints = 150;
      this.showCelebrationBanner('GÜZEL ZIPLAMA!', '#2ed573');
    }

    if (cleanLanding) {
      this.multiplier = Math.min(5, this.multiplier + 1);
      this.score += trickPoints * this.multiplier;
    } else {
      this.multiplier = 1;
      this.score += trickPoints;
      this.showCelebrationBanner('SUYA ÇARPTIN! (Çarpan Sıfırlandı)', '#ef4444');
    }

    this.updateHUD();
  }

  updateHUD() {
    const scoreTxt = document.getElementById('wb-score-txt');
    const multTxt = document.getElementById('wb-mult-txt');
    if (scoreTxt) scoreTxt.innerText = `${this.score} PUAN`;
    if (multTxt) multTxt.innerText = `ÇARPAN: x${this.multiplier}`;
  }

  showCelebrationBanner(text, color) {
    let banner = document.getElementById('wb-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'wb-banner';
      banner.className = 'wii-celebration-banner';
      document.body.appendChild(banner);
    }
    banner.innerText = text;
    banner.style.color = color;
    banner.classList.add('show');
    setTimeout(() => banner.classList.remove('show'), 2000);
  }

  destroy() {
    window.removeEventListener('keydown', this.keyHandler);
    window.removeEventListener('keyup', this.keyUpHandler);
    if (this.btnListener) {
      this.motionEngine.removeButtonListener(this.btnListener);
    }
    if (this.hudContainer) this.hudContainer.remove();
    const banner = document.getElementById('wb-banner');
    if (banner) banner.remove();
    this.scene.remove(this.group);
  }
}
