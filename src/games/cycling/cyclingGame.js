import * as THREE from 'three';
import { MiiAvatar } from '../../graphics/miiAvatar.js';

/**
 * Wii Sports Resort - Cyclisme (Island Cycling)
 * First-Person Racing Bicycle System:
 * - Phone Pump / Motion: Pedal rhythm determines road speed!
 * - Phone Tilt: Steer handlebars through coastal curves
 * - [B] Held: Squeeze handbrake for sharp corners
 * - [A] Held: Sprint mode! Overtake opponents at high speed (burns stamina)
 * - Slipstream / Drafting behind AI Miis saves stamina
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
    this.maxSpeed = 16.0; // m/s (~58 km/h)
    this.stamina = 100; // 0-100%
    this.isSprinting = false;
    this.isBraking = false;
    this.bikeZ = 0;
    this.bikeX = 0;
    this.rank = 5;

    this.buildCoastalRoad();
    this.initHandlebarRig();
    this.initRivalCyclists();
    this.initHUD();
    this.bindControls();
  }

  buildCoastalRoad() {
    // Asphalt Highway
    const roadGeo = new THREE.PlaneGeometry(12, 350);
    const roadMat = new THREE.MeshStandardMaterial({
      color: 0x2c3e50,
      roughness: 0.8,
    });
    this.road = new THREE.Mesh(roadGeo, roadMat);
    this.road.rotation.x = -Math.PI / 2;
    this.road.position.set(0, -0.05, -160);
    this.road.receiveShadow = true;
    this.group.add(this.road);

    // White edge & center dashed lines
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (let i = 0; i < 30; i++) {
      const dashGeo = new THREE.PlaneGeometry(0.25, 4.0);
      const dash = new THREE.Mesh(dashGeo, lineMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(0, 0.01, -i * 10);
      this.group.add(dash);
    }

    // Coastal Guardrail
    for (let i = 0; i < 35; i++) {
      const railGeo = new THREE.BoxGeometry(0.12, 0.65, 8.5);
      const railMat = new THREE.MeshStandardMaterial({ color: 0xbdc3c7, metalness: 0.8 });
      const railL = new THREE.Mesh(railGeo, railMat);
      railL.position.set(-6.1, 0.35, -i * 8.5);
      this.group.add(railL);

      const railR = new THREE.Mesh(railGeo, railMat);
      railR.position.set(6.1, 0.35, -i * 8.5);
      this.group.add(railR);
    }
  }

  initHandlebarRig() {
    this.bikeRig = new THREE.Group();
    this.group.add(this.bikeRig);

    // Racing drop handlebars
    const barGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.65, 8);
    const barMat = new THREE.MeshStandardMaterial({ color: 0x1e272e, metalness: 0.7 });
    this.handlebar = new THREE.Mesh(barGeo, barMat);
    this.handlebar.rotation.z = Math.PI / 2;
    this.handlebar.position.set(0, 0.82, -0.6);
    this.bikeRig.add(this.handlebar);

    // Front bicycle wheel visible ahead
    const wheelGeo = new THREE.TorusGeometry(0.35, 0.025, 8, 24);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111 });
    this.frontWheel = new THREE.Mesh(wheelGeo, wheelMat);
    this.frontWheel.position.set(0, 0.35, -1.2);
    this.bikeRig.add(this.frontWheel);

    // Floating peach Mii hands gripping handlebars
    const handGeo = new THREE.SphereGeometry(0.08, 12, 12);
    const handMat = new THREE.MeshStandardMaterial({ color: 0xffdbac });
    this.handL = new THREE.Mesh(handGeo, handMat);
    this.handL.position.set(-0.28, 0.82, -0.6);
    this.bikeRig.add(this.handL);

    this.handR = new THREE.Mesh(handGeo, handMat);
    this.handR.position.set(0.28, 0.82, -0.6);
    this.bikeRig.add(this.handR);
  }

  initRivalCyclists() {
    this.rivals = [];
    const colors = [0xe74c3c, 0xf1c40f, 0x2ecc71, 0x9b59b6];

    for (let i = 0; i < 4; i++) {
      const rivalMii = new MiiAvatar({
        color: colors[i],
        skinColor: 0xffdbac,
        hairColor: 0x34495e,
        isOpponent: true,
      });

      const group = new THREE.Group();
      group.add(rivalMii.group);
      group.scale.set(0.85, 0.85, 0.85);

      const rz = -35 - i * 38;
      const rx = (i % 2 === 0 ? 1 : -1) * 2.2;
      group.position.set(rx, 0, rz);
      this.group.add(group);

      this.rivals.push({
        group,
        mii: rivalMii,
        speed: 9.0 + Math.random() * 2.5,
        z: rz,
        x: rx,
        overtaken: false,
      });
    }
  }

  initHUD() {
    this.hudContainer = document.createElement('div');
    this.hudContainer.id = 'cycling-hud';
    document.body.appendChild(this.hudContainer);

    this.hudContainer.innerHTML = `
      <div class="bowling-scorecard" style="top: 76px; right: 24px; min-width: 260px;">
        <div class="score-header">WII BİSİKLET RESORT</div>
        <div class="score-total" id="cycle-speed-txt" style="font-size: 28px; color: #f1c40f;">0.0 KM/S</div>
        <div style="font-size: 14px; font-weight: 800; color: #10b981; margin-top: 4px;" id="cycle-rank-txt">SIRA: 5 / 5</div>
        <div class="meter-wrapper" style="margin-top: 8px;">
          <div class="meter-label-row">
            <span>❤️ DAYANIKLILIK / STAMINA</span>
            <span id="cycle-stamina-txt">%100</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill hp-player" id="cycle-stamina-bar" style="width: 100%;"></div>
          </div>
        </div>
      </div>

      <div class="bowling-controls-banner">
        <div class="control-tip primary">
          <span class="ctrl-icon">🚲 BİSİKLET SÜRÜŞÜ:</span>
          <span>Telefonu Yukarı-Aşağı Ritmik Salla (Pedal Çevir) ➔ [A] Basılı Tut: SPRINT! ➔ [B] Basılı Tut: FREN!</span>
        </div>
        <div class="control-tip secondary">
          <span class="ctrl-sub">💨 RÜZGAR KORİDORU: Rakiplerin arkasına geçip enerji tasarrufu yap</span>
          <span class="ctrl-sub">⌨️ PC Test: <strong>W/SPACE</strong> Pedal, <strong>A</strong> Sprint, <strong>B</strong> Fren, <strong>←/→</strong> Direksiyon</span>
        </div>
      </div>
    `;
  }

  bindControls() {
    this.btnListener = (btn, pressed) => {
      if (btn === 'A') {
        this.isSprinting = pressed;
      } else if (btn === 'B') {
        this.isBraking = pressed;
      }
    };
    this.motionEngine.addButtonListener(this.btnListener);

    // Pumping motion triggers pedal push
    this.motionEngine.onSwing = () => {
      this.pushPedal();
    };

    this.keyHandler = (e) => {
      if (e.code === 'KeyW' || e.code === 'Space') {
        this.pushPedal();
      } else if (e.code === 'KeyA') {
        this.isSprinting = true;
      } else if (e.code === 'KeyB') {
        this.isBraking = true;
      } else if (e.code === 'ArrowLeft') {
        this.bikeX -= 0.35;
      } else if (e.code === 'ArrowRight') {
        this.bikeX += 0.35;
      }
    };

    this.keyUpHandler = (e) => {
      if (e.code === 'KeyA') {
        this.isSprinting = false;
      } else if (e.code === 'KeyB') {
        this.isBraking = false;
      }
    };

    window.addEventListener('keydown', this.keyHandler);
    window.addEventListener('keyup', this.keyUpHandler);
  }

  pushPedal() {
    if (this.stamina <= 0) return;

    const accel = this.isSprinting ? 2.8 : 1.6;
    this.speed = Math.min(this.maxSpeed, this.speed + accel);

    if (this.isSprinting) {
      this.stamina = Math.max(0, this.stamina - 4.5);
    } else {
      this.stamina = Math.max(0, this.stamina - 1.0);
    }

    if (window.serverClient) {
      window.serverClient.sendToController({ type: 'rumble', duration: [20, 20] });
    }
  }

  update(delta, time) {
    // 1. Steering from Phone Tilt
    if (this.motionEngine && this.motionEngine.currentOrientation) {
      const gamma = this.motionEngine.currentOrientation.gamma || 0;
      this.bikeX = THREE.MathUtils.lerp(this.bikeX, (gamma / 28) * 4.8, delta * 6);
    }
    this.bikeX = THREE.MathUtils.clamp(this.bikeX, -5.2, 5.2);

    // 2. Speed deceleration & braking
    if (this.isBraking) {
      this.speed = Math.max(0, this.speed - delta * 12.0);
    } else {
      this.speed = Math.max(0, this.speed - delta * 1.8);
    }

    // Stamina recovery when resting
    if (!this.isSprinting) {
      this.stamina = Math.min(100, this.stamina + delta * 9);
    }

    // Advance player bike
    this.bikeZ -= this.speed * delta;
    this.bikeRig.position.set(this.bikeX, 0, this.bikeZ);

    // Steering tilt on handlebar
    this.handlebar.rotation.y = -(this.bikeX / 5.2) * 0.35;
    this.bikeRig.rotation.z = -(this.bikeX / 5.2) * 0.15;

    // Spin front wheel
    this.frontWheel.rotation.x += this.speed * delta * 4;

    // 3. Move and overtake Rivals
    let currentRank = 5;
    this.rivals.forEach((rival) => {
      rival.z -= rival.speed * delta;
      rival.group.position.set(rival.x, 0, rival.z);
      rival.mii.update(time);

      if (this.bikeZ < rival.z) {
        if (!rival.overtaken) {
          rival.overtaken = true;
          this.soundManager.playMenuSelect();
          this.showCelebrationBanner('🏎️ RAKİBİ SOLLADIN!', '#f1c40f');
        }
        currentRank--;
      }
    });

    this.rank = Math.max(1, currentRank);

    // Camera POV on saddle
    this.camera.position.set(this.bikeX, 1.45, this.bikeZ + 0.2);
    this.camera.lookAt(this.bikeX, 1.1, this.bikeZ - 12);

    this.updateHUD();
  }

  updateHUD() {
    const speedTxt = document.getElementById('cycle-speed-txt');
    const rankTxt = document.getElementById('cycle-rank-txt');
    const staminaBar = document.getElementById('cycle-stamina-bar');
    const staminaTxt = document.getElementById('cycle-stamina-txt');

    if (speedTxt) speedTxt.innerText = `${(this.speed * 3.6).toFixed(1)} KM/S`;
    if (rankTxt) rankTxt.innerText = `SIRA: ${this.rank} / 5`;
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
    setTimeout(() => banner.classList.remove('show'), 1800);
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
