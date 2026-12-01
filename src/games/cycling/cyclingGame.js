import * as THREE from 'three';
import { MiiAvatar } from '../../graphics/miiAvatar.js';

/**
 * Wii Sports Resort - Cyclisme (8-Racer, 3-Lap Championship Circuit)
 * Features:
 * - 8 Racers: Player + 7 colorful AI Mii cyclists
 * - 3 Laps Championship with Start/Finish line & lap tracker
 * - Road Obstacles (Rocks, Cones, Oil Slicks) - Hitting them loses Hearts / Elenme!
 * - Smooth Steering (Phone tilt & Arrow keys)
 * - [A] Button: Sprint mode (Burns stamina for explosive overtaking)
 * - [B] Button: Handbrake for sharp turns & dodging obstacles
 * - Pumping motion / Space: Pedal push
 */
export class CyclingGame {
  constructor(scene, camera, soundManager, motionEngine) {
    this.scene = scene;
    this.camera = camera;
    this.soundManager = soundManager;
    this.motionEngine = motionEngine;

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.speed = 0;
    this.maxSpeed = 16.5; // m/s (~60 km/h)
    this.stamina = 100; // 0-100%
    this.lives = 3; // 3 Hearts - Elenme mechanic
    this.lap = 1;
    this.totalLaps = 3;
    this.trackDistance = 0;
    this.lapLength = 280; // meters per lap
    this.rank = 8;
    this.totalRacers = 8;

    this.bikeX = 0; // Lateral road position (-4.5 to +4.5)
    this.isSprinting = false;
    this.isBraking = false;
    this.isEliminated = false;
    this.isFinished = false;
    this.crashWobbleTimer = 0;

    this.buildCircuitTrack();
    this.initHandlebarRig();
    this.initCompetitors();
    this.initRoadObstacles();
    this.initHUD();
    this.bindControls();
  }

  buildCircuitTrack() {
    // Seamless Loop Track (Length = 280m, visual track extends -600m to +40m so wrap is invisible!)
    const roadGeo = new THREE.PlaneGeometry(11, 640);
    const roadMat = new THREE.MeshStandardMaterial({
      color: 0x2c3e50, // Dark racing asphalt
      roughness: 0.8,
    });
    this.road = new THREE.Mesh(roadGeo, roadMat);
    this.road.rotation.x = -Math.PI / 2;
    this.road.position.set(0, -0.05, -280);
    this.road.receiveShadow = true;
    this.group.add(this.road);

    // Wide Green Island infield
    const infieldGeo = new THREE.PlaneGeometry(300, 700);
    const infieldMat = new THREE.MeshStandardMaterial({ color: 0x27ae60, roughness: 0.9 });
    const infield = new THREE.Mesh(infieldGeo, infieldMat);
    infield.rotation.x = -Math.PI / 2;
    infield.position.set(0, -0.1, -280);
    this.group.add(infield);

    // White dashed road lines extending seamlessly past 280m
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (let i = -3; i < 64; i++) {
      const dashGeo = new THREE.PlaneGeometry(0.3, 4.5);
      const dash = new THREE.Mesh(dashGeo, lineMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(0, 0.01, -i * 9);
      this.group.add(dash);
    }

    // Curbs & Red/White Rumble Strips extending seamlessly
    const curbMat = new THREE.MeshStandardMaterial({ color: 0xd63031 });
    for (let i = -3; i < 68; i++) {
      const curbGeo = new THREE.BoxGeometry(0.6, 0.2, 8.0);
      const curbL = new THREE.Mesh(curbGeo, curbMat);
      curbL.position.set(-5.6, 0.1, -i * 8.5);
      this.group.add(curbL);

      const curbR = new THREE.Mesh(curbGeo, curbMat);
      curbR.position.set(5.6, 0.1, -i * 8.5);
      this.group.add(curbR);
    }

    // Start / Finish Line Archway at z = 0 AND clone at z = -280 (seamless lap crossing!)
    const createArch = (zPos) => {
      const arch = new THREE.Group();
      arch.position.set(0, 0, zPos);

      const postGeo = new THREE.CylinderGeometry(0.4, 0.45, 7.5, 12);
      const postMat = new THREE.MeshStandardMaterial({ color: 0x0984e3 });
      const postL = new THREE.Mesh(postGeo, postMat);
      postL.position.set(-6.2, 3.75, 0);
      arch.add(postL);

      const postR = new THREE.Mesh(postGeo, postMat);
      postR.position.set(6.2, 3.75, 0);
      arch.add(postR);

      const bannerGeo = new THREE.BoxGeometry(13.5, 1.4, 0.5);
      const bannerMat = new THREE.MeshStandardMaterial({ color: 0xf1c40f });
      const banner = new THREE.Mesh(bannerGeo, bannerMat);
      banner.position.set(0, 7.2, 0);
      arch.add(banner);

      const checkGeo = new THREE.PlaneGeometry(11, 1.5);
      const checkMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const checkLine = new THREE.Mesh(checkGeo, checkMat);
      checkLine.rotation.x = -Math.PI / 2;
      checkLine.position.set(0, 0.05, 0);
      arch.add(checkLine);

      this.group.add(arch);
    };
    createArch(0);
    createArch(-this.lapLength);
  }

  initHandlebarRig() {
    this.bikeRig = new THREE.Group();
    this.group.add(this.bikeRig);

    // Drop handlebars
    const barGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.85, 8);
    const barMat = new THREE.MeshStandardMaterial({ color: 0x1e272e, metalness: 0.8 });
    this.handlebar = new THREE.Mesh(barGeo, barMat);
    this.handlebar.rotation.z = Math.PI / 2;
    this.handlebar.position.set(0, 0.85, -0.65);
    this.bikeRig.add(this.handlebar);

    // Brake Levers
    const brakeGeo = new THREE.BoxGeometry(0.04, 0.12, 0.14);
    const brakeMat = new THREE.MeshStandardMaterial({ color: 0xbdc3c7, metalness: 0.9 });
    const brakeL = new THREE.Mesh(brakeGeo, brakeMat);
    brakeL.position.set(-0.36, 0.82, -0.72);
    this.bikeRig.add(brakeL);

    const brakeR = new THREE.Mesh(brakeGeo, brakeMat);
    brakeR.position.set(0.36, 0.82, -0.72);
    this.bikeRig.add(brakeR);

    // Spinning Front Wheel
    const wheelGeo = new THREE.TorusGeometry(0.38, 0.03, 8, 24);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 });
    this.frontWheel = new THREE.Mesh(wheelGeo, wheelMat);
    this.frontWheel.position.set(0, 0.38, -1.35);
    this.bikeRig.add(this.frontWheel);

    // Cycling Computer / Speedometer
    const compGeo = new THREE.BoxGeometry(0.12, 0.08, 0.04);
    const compMat = new THREE.MeshStandardMaterial({ color: 0x34495e });
    const comp = new THREE.Mesh(compGeo, compMat);
    comp.position.set(0, 0.92, -0.65);
    this.bikeRig.add(comp);

    // Floating peach Mii hands gripping handlebars
    const handGeo = new THREE.SphereGeometry(0.09, 14, 14);
    const handMat = new THREE.MeshStandardMaterial({ color: 0xffdbac });

    this.handL = new THREE.Mesh(handGeo, handMat);
    this.handL.position.set(-0.35, 0.85, -0.65);
    this.bikeRig.add(this.handL);

    this.handR = new THREE.Mesh(handGeo, handMat);
    this.handR.position.set(0.35, 0.85, -0.65);
    this.bikeRig.add(this.handR);
  }

  initCompetitors() {
    this.competitors = [];
    const colors = [
      0xd63031, // Red
      0xe67e22, // Orange
      0xf1c40f, // Yellow
      0x2ecc71, // Green
      0x00cec9, // Cyan
      0x9b59b6, // Purple
      0x34495e, // Dark Blue
    ];

    for (let i = 0; i < 7; i++) {
      const mii = new MiiAvatar({
        color: colors[i],
        skinColor: 0xffdbac,
        hairColor: 0x2c3e50,
        isOpponent: true,
      });

      const group = new THREE.Group();
      mii.group.rotation.y = Math.PI;
      group.add(mii.group);
      group.scale.set(0.78, 0.78, 0.78);

      // Start positions ahead of player
      const startZ = -12 - i * 18;
      const startX = (i % 2 === 0 ? 1 : -1) * (1.5 + Math.random() * 2.2);
      group.position.set(startX, 0, startZ);
      this.group.add(group);

      this.competitors.push({
        group,
        mii,
        speed: 10.5 + Math.random() * 3.5,
        totalDist: Math.abs(startZ),
        z: startZ,
        x: startX,
        targetX: startX,
        overtaken: false,
      });
    }
  }

  initRoadObstacles() {
    this.obstacles = [];

    // Spawn 15 varied obstacles across the circuit (Traffic cones, rocks, oil slicks)
    for (let i = 1; i <= 15; i++) {
      const oz = -i * 18 - 8;
      const ox = (Math.sin(i * 1.8) * 3.6);
      const type = i % 3 === 0 ? 'oil' : i % 2 === 0 ? 'cone' : 'rock';

      const obGroup = new THREE.Group();

      if (type === 'cone') {
        // Orange Traffic Cone
        const coneGeo = new THREE.ConeGeometry(0.32, 0.75, 8);
        const coneMat = new THREE.MeshStandardMaterial({ color: 0xff7675 });
        const cone = new THREE.Mesh(coneGeo, coneMat);
        cone.position.y = 0.38;
        obGroup.add(cone);
      } else if (type === 'rock') {
        // Road Rock / Debris
        const rockGeo = new THREE.DodecahedronGeometry(0.38);
        const rockMat = new THREE.MeshStandardMaterial({ color: 0x7f8c8d });
        const rock = new THREE.Mesh(rockGeo, rockMat);
        rock.position.y = 0.25;
        obGroup.add(rock);
      } else {
        // Dark Oil Slick
        const slickGeo = new THREE.CircleGeometry(0.85, 12);
        const slickMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
        const slick = new THREE.Mesh(slickGeo, slickMat);
        slick.rotation.x = -Math.PI / 2;
        slick.position.y = 0.02;
        obGroup.add(slick);
      }

      obGroup.position.set(ox, 0, oz);
      this.group.add(obGroup);

      this.obstacles.push({ group: obGroup, x: ox, z: oz, type, hit: false });
    }
  }

  initHUD() {
    this.hudContainer = document.createElement('div');
    this.hudContainer.id = 'cycling-hud';
    document.body.appendChild(this.hudContainer);

    this.hudContainer.innerHTML = `
      <div class="bowling-scorecard" style="top: 76px; right: 24px; min-width: 270px;">
        <div class="score-header">WII BİSİKLET ŞAMPİYONASI</div>
        <div class="score-total" id="cycle-speed-txt" style="font-size: 28px; color: #f1c40f;">0.0 KM/S</div>
        <div style="font-size: 15px; font-weight: 800; color: #10b981; margin-top: 4px;" id="cycle-rank-txt">SIRA: 8 / 8</div>
        <div style="font-size: 14px; font-weight: 800; color: #38bdf8; margin-top: 3px;" id="cycle-lap-txt">TUR: 1 / 3</div>
        <div style="font-size: 15px; color: #ff4757; margin-top: 4px;" id="cycle-lives-txt">❤️❤️❤️ (3 CAN)</div>

        <div class="meter-wrapper" style="margin-top: 8px;">
          <div class="meter-label-row">
            <span>⚡ KONDİSYON / STAMINA</span>
            <span id="cycle-stamina-txt">%100</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill hp-player" id="cycle-stamina-bar" style="width: 100%;"></div>
          </div>
        </div>
      </div>

      <div class="bowling-controls-banner">
        <div class="control-tip primary">
          <span class="ctrl-icon">🚲 8 KİŞİLİK YARIŞ:</span>
          <span>Telefonu Ritmik Salla (Pedal) ➔ [A] Basılı Tut: SPRINT! ➔ [B] Basılı Tut: FREN!</span>
        </div>
        <div class="control-tip secondary">
          <span class="ctrl-sub">⚠️ ENGELLER: Yoldaki dubalardan ve kayalardan kaç (Çarparsan Elenirsin!)</span>
          <span class="ctrl-sub">🏁 3 TUR: Rakipleri sollayıp 3 turu tamamla ve şampiyon ol!</span>
          <span class="ctrl-sub">⌨️ PC Test: <strong>W/SPACE</strong> Pedal, <strong>A/D</strong> Direksiyon, <strong>B</strong> Fren</span>
        </div>
      </div>
    `;
  }

  bindControls() {
    this.btnListener = (btn, pressed) => {
      if ((this.isEliminated || this.isFinished) && pressed && btn === 'A') {
        this.resetRace();
        return;
      }
      if (this.isEliminated || this.isFinished) return;
      if (btn === 'A') {
        this.isSprinting = pressed;
      } else if (btn === 'B') {
        this.isBraking = pressed;
      } else if (btn === 'left' && pressed) {
        this.bikeX -= 0.7;
      } else if (btn === 'right' && pressed) {
        this.bikeX += 0.7;
      }
    };
    this.motionEngine.addButtonListener(this.btnListener);

    // Pumping phone up/down triggers pedal push
    this.motionEngine.onSwing = () => {
      if (!this.isEliminated && !this.isFinished) {
        this.pushPedal();
      }
    };

    this.keysDown = {};
    this.keyHandler = (e) => {
      this.keysDown[e.code] = true;
      if ((this.isEliminated || this.isFinished) && e.code === 'Space') {
        e.preventDefault();
        this.resetRace();
        return;
      }
      if (this.isEliminated || this.isFinished) return;
      if (e.code === 'KeyW' || e.code === 'Space') {
        e.preventDefault();
        this.pushPedal();
      } else if (e.code === 'ShiftLeft') {
        this.isSprinting = true;
      } else if (e.code === 'KeyB' || e.code === 'KeyS') {
        this.isBraking = true;
      }
    };

    this.keyUpHandler = (e) => {
      this.keysDown[e.code] = false;
      if (e.code === 'ShiftLeft') {
        this.isSprinting = false;
      } else if (e.code === 'KeyB' || e.code === 'KeyS') {
        this.isBraking = false;
      }
    };

    window.addEventListener('keydown', this.keyHandler);
    window.addEventListener('keyup', this.keyUpHandler);
  }

  resetRace() {
    this.speed = 0;
    this.stamina = 100;
    this.lives = 3;
    this.lap = 1;
    this.trackDistance = 0;
    this.bikeX = 0;
    this.isEliminated = false;
    this.isFinished = false;
    this.obstacles.forEach((ob) => {
      ob.hit = false;
    });
    this.competitors.forEach((r, i) => {
      const startZ = -12 - i * 18;
      r.totalDist = Math.abs(startZ);
      r.z = startZ;
      r.overtaken = false;
    });
    this.updateHUD();
  }

  pushPedal() {
    if (this.stamina <= 0) return;

    const accel = this.isSprinting ? 3.2 : 1.8;
    this.speed = Math.min(this.maxSpeed, this.speed + accel);

    if (this.isSprinting) {
      this.stamina = Math.max(0, this.stamina - 4.5);
    } else {
      this.stamina = Math.max(0, this.stamina - 0.8);
    }

    if (window.serverClient) {
      window.serverClient.sendToController({ type: 'rumble', duration: [25, 20] });
    }
  }

  update(delta, time) {
    if (this.isEliminated || this.isFinished) return;

    // 1. Steering from Phone Tilt (when live sensor data is streaming) OR PC Keys
    if (this.motionEngine && this.motionEngine.hasSensorData && this.motionEngine.currentOrientation) {
      const gamma = this.motionEngine.currentOrientation.gamma || 0;
      this.bikeX = THREE.MathUtils.lerp(this.bikeX, (gamma / 26) * 4.6, delta * 7);
    } else if (this.keysDown) {
      if (this.keysDown['ArrowLeft'] || this.keysDown['KeyA']) {
        this.bikeX -= delta * 6.5;
      }
      if (this.keysDown['ArrowRight'] || this.keysDown['KeyD']) {
        this.bikeX += delta * 6.5;
      }
    }
    this.bikeX = THREE.MathUtils.clamp(this.bikeX, -4.8, 4.8);

    // 2. Speed deceleration & braking
    if (this.isBraking) {
      this.speed = Math.max(0, this.speed - delta * 14.0);
    } else {
      this.speed = Math.max(0, this.speed - delta * 1.6);
    }

    // Stamina recovery when resting
    if (!this.isSprinting) {
      this.stamina = Math.min(100, this.stamina + delta * 10);
    }

    // Advance bicycle forward
    this.trackDistance += this.speed * delta;

    // Check Lap Crossing
    if (this.trackDistance >= this.lapLength) {
      this.trackDistance -= this.lapLength;
      this.lap++;
      this.soundManager.playMenuSelect();

      // Re-arm road obstacles for the new lap!
      this.obstacles.forEach((ob) => {
        ob.hit = false;
      });

      if (this.lap > this.totalLaps) {
        this.onFinishRace();
        return;
      } else {
        this.showCelebrationBanner(`🏁 ${this.lap}. TURA GİRİLDİ!`, '#10b981');
      }
    }

    // Map track position to world Z coordinate (-280m loop)
    const currentWorldZ = -this.trackDistance;
    const playerTotalDist = (this.lap - 1) * this.lapLength + this.trackDistance;

    // Crash wobble effect
    let wobble = 0;
    if (this.crashWobbleTimer > 0) {
      this.crashWobbleTimer -= delta;
      wobble = Math.sin(time * 24) * 0.15;
    }

    this.bikeRig.position.set(this.bikeX, 0, currentWorldZ);
    this.handlebar.rotation.y = -(this.bikeX / 4.8) * 0.35 + wobble;
    this.bikeRig.rotation.z = -(this.bikeX / 4.8) * 0.18 + wobble;

    // Spin front wheel
    this.frontWheel.rotation.x += this.speed * delta * 4;

    // 3. Obstacle Collision Checks
    this.obstacles.forEach((ob) => {
      const distZ = Math.abs(currentWorldZ - ob.z);
      const distX = Math.abs(this.bikeX - ob.x);

      if (distZ < 1.2 && distX < 1.1 && !ob.hit) {
        ob.hit = true;
        this.onHitObstacle(ob.type);
      }
    });

    // 4. Update 7 Competitors & Accurate Multi-Lap Ranking
    let currentRank = 8;
    this.competitors.forEach((rival, idx) => {
      rival.totalDist += rival.speed * delta;
      rival.z = -(rival.totalDist % this.lapLength);

      // Gentle lane weaving AI
      rival.x = THREE.MathUtils.lerp(rival.x, rival.targetX + Math.sin(time * 2 + idx) * 0.8, delta * 3);
      rival.group.position.set(rival.x, 0, rival.z);
      rival.mii.update(time);

      if (playerTotalDist > rival.totalDist) {
        if (!rival.overtaken) {
          rival.overtaken = true;
          this.soundManager.playMenuHover();
        }
        currentRank--;
      } else {
        rival.overtaken = false;
      }
    });

    this.rank = Math.max(1, currentRank);

    // Camera POV on bike seat looking ahead
    this.camera.position.set(this.bikeX, 1.45, currentWorldZ + 0.35);
    this.camera.lookAt(this.bikeX, 1.15, currentWorldZ - 14);

    this.updateHUD();
  }

  onHitObstacle(type) {
    this.lives--;
    this.speed = Math.max(0, this.speed * 0.3); // Severe speed loss
    this.crashWobbleTimer = 0.8;
    this.soundManager.playHit();

    if (window.serverClient) {
      window.serverClient.sendToController({ type: 'rumble', duration: [80, 50, 100] });
    }

    if (this.lives <= 0) {
      // ELENME (ELIMINATED)!
      this.isEliminated = true;
      this.speed = 0;
      this.soundManager.playGuardBreak();
      this.showCelebrationBanner('💀 ENGELE ÇARPTIN! ELENDİN! 💀', '#ef4444');
    } else {
      this.showCelebrationBanner(`💥 ENGELE ÇARPTIN! (KALAN CAN: ${this.lives})`, '#ff4757');
    }

    this.updateHUD();
  }

  onFinishRace() {
    this.isFinished = true;
    this.soundManager.playCrowdCheer();

    const victory = this.rank === 1;
    this.showCelebrationBanner(
      victory ? '🏆 BİSİKLET ŞAMPİYONUSUN! (1. SIRADA BİTİRDİN) 🏆' : `🏁 YARIŞ BİTTİ! SIRA: ${this.rank} / 8`,
      victory ? '#f1c40f' : '#38bdf8'
    );
  }

  updateHUD() {
    const speedTxt = document.getElementById('cycle-speed-txt');
    const rankTxt = document.getElementById('cycle-rank-txt');
    const lapTxt = document.getElementById('cycle-lap-txt');
    const livesTxt = document.getElementById('cycle-lives-txt');
    const staminaBar = document.getElementById('cycle-stamina-bar');
    const staminaTxt = document.getElementById('cycle-stamina-txt');

    if (speedTxt) speedTxt.innerText = `${(this.speed * 3.6).toFixed(1)} KM/S`;
    if (rankTxt) rankTxt.innerText = `SIRA: ${this.rank} / ${this.totalRacers}`;
    if (lapTxt) lapTxt.innerText = this.isFinished ? 'TAMAMLANDI!' : `TUR: ${Math.min(3, this.lap)} / ${this.totalLaps}`;
    if (livesTxt) {
      livesTxt.innerText =
        this.lives === 3 ? '❤️❤️❤️ (3 CAN)' : this.lives === 2 ? '❤️❤️🖤 (2 CAN)' : this.lives === 1 ? '❤️🖤🖤 (1 CAN)' : '💀 ELENDİN!';
    }
    if (staminaBar) staminaBar.style.width = `${this.stamina}%`;
    if (staminaTxt) staminaTxt.innerText = `%${Math.round(this.stamina)}`;
  }

  showCelebrationBanner(text, color) {
    let banner = document.getElementById('cycle-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'cycle-banner';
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
    const banner = document.getElementById('cycle-banner');
    if (banner) banner.remove();
    this.scene.remove(this.group);
  }
}
