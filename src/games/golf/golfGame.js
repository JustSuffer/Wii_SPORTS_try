import * as THREE from 'three';

/**
 * Wii Sports Resort - Golf
 * True First-Person POV Golf Swing System:
 * - [A] Button: Aim / inspect hole distance
 * - [B] Held: Address ball & activate swing mode
 * - Backswing & Downswing: Real motion swing power & wrist hook/slice curve
 * - Authentic golf ball flight aerodynamics, bunker & green rolling, cup sunk!
 */
export class GolfGame {
  constructor(scene, camera, soundManager, motionEngine) {
    this.scene = scene;
    this.camera = camera;
    this.soundManager = soundManager;
    this.motionEngine = motionEngine;

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.par = 3;
    this.strokeCount = 0;
    this.holeDistance = 145; // meters
    this.isAddressing = false;
    this.isBallInFlight = false;
    this.isBallRolling = false;
    this.isHoleCompleted = false;

    // Ball physics
    this.ballPos = new THREE.Vector3(0, 0.05, 0);
    this.ballVel = new THREE.Vector3(0, 0, 0);
    this.cupPos = new THREE.Vector3(0, 0.02, -145);

    this.aimAngle = 0; // Radians

    this.buildCourseEnvironment();
    this.initClubRig();
    this.initGolfBall();
    this.initHUD();
    this.bindControls();
  }

  buildCourseEnvironment() {
    // 1. Lush Green Fairway & Rough
    const groundGeo = new THREE.PlaneGeometry(120, 220);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x27ae60,
      roughness: 0.85,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.05, -75);
    ground.receiveShadow = true;
    this.group.add(ground);

    // 2. Sand Bunker
    const bunkerGeo = new THREE.CircleGeometry(6.5, 24);
    const bunkerMat = new THREE.MeshStandardMaterial({ color: 0xf5cd79, roughness: 0.95 });
    const bunker = new THREE.Mesh(bunkerGeo, bunkerMat);
    bunker.rotation.x = -Math.PI / 2;
    bunker.position.set(-8.5, 0.01, -125);
    this.group.add(bunker);

    // 3. Putting Green
    const greenGeo = new THREE.CircleGeometry(14, 32);
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x2ed573, roughness: 0.4 });
    const green = new THREE.Mesh(greenGeo, greenMat);
    green.rotation.x = -Math.PI / 2;
    green.position.set(0, 0.015, -145);
    this.group.add(green);

    // 4. Cup & Flagstick
    const cupGeo = new THREE.CircleGeometry(0.25, 16);
    const cupMat = new THREE.MeshBasicMaterial({ color: 0x1e272e });
    const cup = new THREE.Mesh(cupGeo, cupMat);
    cup.rotation.x = -Math.PI / 2;
    cup.position.copy(this.cupPos);
    this.group.add(cup);

    // Flagpole
    const poleGeo = new THREE.CylinderGeometry(0.03, 0.03, 4.2, 8);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(this.cupPos.x, 2.1, this.cupPos.z);
    this.group.add(pole);

    // Red flag
    const flagGeo = new THREE.PlaneGeometry(0.9, 0.55);
    const flagMat = new THREE.MeshBasicMaterial({ color: 0xd63031, side: THREE.DoubleSide });
    const flag = new THREE.Mesh(flagGeo, flagMat);
    flag.position.set(this.cupPos.x + 0.45, 3.8, this.cupPos.z);
    this.group.add(flag);
  }

  initClubRig() {
    this.clubRig = new THREE.Group();
    this.group.add(this.clubRig);

    // Floating peach Mii hands
    const handGeo = new THREE.SphereGeometry(0.1, 14, 14);
    const handMat = new THREE.MeshStandardMaterial({ color: 0xffdbac, roughness: 0.45 });
    this.handR = new THREE.Mesh(handGeo, handMat);
    this.handR.position.set(0.12, 0.72, 0.2);
    this.clubRig.add(this.handR);

    this.handL = new THREE.Mesh(handGeo, handMat);
    this.handL.position.set(0.08, 0.82, 0.22);
    this.clubRig.add(this.handL);

    // Silver Driver Club
    this.clubMesh = new THREE.Group();

    // Shaft
    const shaftGeo = new THREE.CylinderGeometry(0.014, 0.016, 1.15, 8);
    const shaftMat = new THREE.MeshStandardMaterial({ color: 0xbdc3c7, metalness: 0.8 });
    const shaft = new THREE.Mesh(shaftGeo, shaftMat);
    shaft.position.y = 0.45;
    this.clubMesh.add(shaft);

    // Clubhead
    const headGeo = new THREE.BoxGeometry(0.14, 0.08, 0.16);
    const headMat = new THREE.MeshStandardMaterial({ color: 0x2c3e50, metalness: 0.85 });
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.set(0, -0.12, 0.02);
    this.clubMesh.add(head);

    this.clubRig.add(this.clubMesh);

    this.clubBasePos = new THREE.Vector3(0.08, 0.45, 0.15);
    this.clubRig.position.copy(this.clubBasePos);
  }

  initGolfBall() {
    const ballGeo = new THREE.SphereGeometry(0.065, 16, 16);
    const ballMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.25,
    });
    this.ball = new THREE.Mesh(ballGeo, ballMat);
    this.ball.position.copy(this.ballPos);
    this.ball.castShadow = true;
    this.group.add(this.ball);

    // Dotted Aim Guide Line on the ground
    const aimPts = [new THREE.Vector3(0, 0.06, 0), new THREE.Vector3(0, 0.06, -12)];
    const aimGeo = new THREE.BufferGeometry().setFromPoints(aimPts);
    const aimMat = new THREE.LineBasicMaterial({ color: 0xf1c40f, transparent: true, opacity: 0.85 });
    this.aimLine = new THREE.Line(aimGeo, aimMat);
    this.group.add(this.aimLine);
  }

  initHUD() {
    this.hudContainer = document.createElement('div');
    this.hudContainer.id = 'golf-hud';
    document.body.appendChild(this.hudContainer);

    this.hudContainer.innerHTML = `
      <div class="bowling-scorecard" style="top: 76px; right: 24px; min-width: 260px;">
        <div class="score-header">WII GOLF RESORT • HOLE 1</div>
        <div class="score-total" id="golf-dist-txt" style="font-size: 28px; color: #2ed573;">145 METRE</div>
        <div style="font-size: 13px; color: #94a3b8; margin-top: 4px;" id="golf-stroke-txt">VURUŞ: 1 (PAR 3)</div>
      </div>

      <div class="bowling-controls-banner">
        <div class="control-tip primary">
          <span class="ctrl-icon">⛳ GOLF VURUŞU:</span>
          <span>[B] Basılı Tut: Topa Odaklan ➔ Geri Çek & İleri Savur: DRİVE VURUŞU!</span>
        </div>
        <div class="control-tip secondary">
          <span class="ctrl-sub">📱 BİLEK AÇISI: Slice (Sağa falso) veya Hook (Sola falso)</span>
          <span class="ctrl-sub">🔍 [A] Butonu: Bayrağa Nişan Al (Aim Left/Right)</span>
          <span class="ctrl-sub">⌨️ PC Test: <strong>B / SPACE</strong> Vuruş, <strong>A / D</strong> Nişan</span>
        </div>
      </div>
    `;
  }

  bindControls() {
    this.btnListener = (btn, pressed) => {
      if (btn === 'B') {
        this.isAddressing = pressed;
        if (pressed && !this.isBallInFlight && !this.isBallRolling) {
          this.soundManager.playMenuHover();
        }
      } else if (btn === 'A') {
        this.isInspectingGreen = pressed;
      } else if (btn === 'left' && pressed) {
        this.aimAngle += 0.06;
      } else if (btn === 'right' && pressed) {
        this.aimAngle -= 0.06;
      }
    };
    this.motionEngine.addButtonListener(this.btnListener);

    this.motionEngine.onSwing = (swingData) => {
      if (this.isAddressing && !this.isBallInFlight && !this.isBallRolling) {
        this.executeGolfDrive(swingData.power || 0.85);
      }
    };

    this.keyHandler = (e) => {
      if (e.code === 'KeyB') {
        this.isAddressing = true;
      } else if (e.code === 'KeyG') {
        this.isInspectingGreen = true;
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (!this.isBallInFlight && !this.isBallRolling) {
          this.executeGolfDrive(0.85);
        }
      } else if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
        this.aimAngle += 0.05;
      } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
        this.aimAngle -= 0.05;
      }
    };

    this.keyUpHandler = (e) => {
      if (e.code === 'KeyB') {
        this.isAddressing = false;
      } else if (e.code === 'KeyG') {
        this.isInspectingGreen = false;
      }
    };

    window.addEventListener('keydown', this.keyHandler);
    window.addEventListener('keyup', this.keyUpHandler);
  }

  executeGolfDrive(power) {
    this.isAddressing = false;

    const orient = this.motionEngine.currentOrientation || { gamma: 0 };
    const sliceAngle = this.motionEngine.hasSensorData ? (orient.gamma || 0) * 0.015 : 0;

    this.strokeCount++;
    this.soundManager.playTennisHit(1.6);

    if (window.serverClient) {
      window.serverClient.sendToController({ type: 'sound', name: 'tennis_hit' });
      window.serverClient.sendToController({ type: 'rumble', duration: [40, 30, 80] });
    }

    const distToCup = this.ballPos.distanceTo(this.cupPos);

    if (distToCup <= 16) {
      // Putting mode on/near Green! Ball rolls along grass instead of flying over the pin
      this.isBallRolling = true;
      const puttSpeed = Math.min(14, Math.max(3.5, distToCup * 0.85 * power));
      this.ballVel.set(
        Math.sin(this.aimAngle + sliceAngle) * puttSpeed,
        0,
        -Math.cos(this.aimAngle + sliceAngle) * puttSpeed
      );
    } else {
      // Full Iron / Driver shot! Scale range nicely to distance
      this.isBallInFlight = true;
      const targetSpeed = Math.min(42, Math.max(16, Math.sqrt(distToCup * 11.5) * (0.75 + power * 0.35)));
      const launchAngle = 0.44; // ~25 deg

      this.ballVel.set(
        Math.sin(this.aimAngle + sliceAngle) * targetSpeed * Math.cos(launchAngle),
        targetSpeed * Math.sin(launchAngle),
        -Math.cos(this.aimAngle + sliceAngle) * targetSpeed * Math.cos(launchAngle)
      );
    }

    this.updateHUD();
  }

  update(delta, time) {
    // Update visible aim line from ball
    if (this.aimLine) {
      const showAim = !this.isBallInFlight && !this.isBallRolling && !this.isHoleCompleted;
      this.aimLine.visible = showAim;
      if (showAim) {
        const pos = this.aimLine.geometry.attributes.position;
        const lineLen = Math.min(18, this.ballPos.distanceTo(this.cupPos));
        pos.setXYZ(0, this.ballPos.x, 0.06, this.ballPos.z);
        pos.setXYZ(
          1,
          this.ballPos.x + Math.sin(this.aimAngle) * lineLen,
          0.06,
          this.ballPos.z - Math.cos(this.aimAngle) * lineLen
        );
        pos.needsUpdate = true;
      }
    }

    // 1. Ball in Flight Physics
    if (this.isBallInFlight) {
      this.ballVel.y -= 9.8 * delta; // Gravity
      this.ballPos.addScaledVector(this.ballVel, delta);
      this.ball.position.copy(this.ballPos);

      // Check ground landing
      if (this.ballPos.y <= 0.065) {
        this.ballPos.y = 0.065;
        this.isBallInFlight = false;
        this.isBallRolling = true;

        this.ballVel.y = 0;
        this.ballVel.x *= 0.55;
        this.ballVel.z *= 0.55;
        this.soundManager.playTennisHit(0.6);
      }
    } else if (this.isBallRolling) {
      // Ground rolling friction (Heavy drag in Sand Bunker!)
      this.ballPos.addScaledVector(this.ballVel, delta);
      this.ball.position.copy(this.ballPos);

      const inBunker = Math.hypot(this.ballPos.x - -8.5, this.ballPos.z - -125) < 6.5;
      const friction = inBunker ? 0.55 : 0.90;
      this.ballVel.x *= Math.pow(friction, delta * 60);
      this.ballVel.z *= Math.pow(friction, delta * 60);

      // Keep inside course boundaries
      if (Math.abs(this.ballPos.x) > 55 || this.ballPos.z < -180 || this.ballPos.z > 25) {
        this.ballVel.set(0, 0, 0);
        this.isBallRolling = false;
        this.ballPos.set(0, 0.065, -20);
        this.ball.position.copy(this.ballPos);
        this.showCelebrationBanner('⚠️ OUT OF BOUNDS! (+1 CEZA)', '#ef4444');
        this.checkLieOutcome();
        return;
      }

      // Check if sunk into cup
      const distToCup = this.ballPos.distanceTo(this.cupPos);
      if (distToCup <= 0.45 && this.ballVel.length() < 5.0) {
        this.onBallSunk();
        return;
      }

      if (this.ballVel.length() < 0.08) {
        this.ballVel.set(0, 0, 0);
        this.isBallRolling = false;
        this.checkLieOutcome();
      }
    } else {
      // First-person address pose
      if (this.isAddressing) {
        this.clubRig.position.lerp(
          new THREE.Vector3(this.ballPos.x, 0.38, this.ballPos.z + 0.08),
          delta * 12
        );
        this.clubMesh.rotation.z = Math.sin(time * 2) * 0.04;
      } else {
        const breathe = Math.sin(time * 3) * 0.01;
        this.clubRig.position.lerp(
          new THREE.Vector3(
            this.ballPos.x + this.clubBasePos.x,
            this.clubBasePos.y + breathe,
            this.ballPos.z + this.clubBasePos.z
          ),
          delta * 8
        );
      }
    }

    // 2. Camera Positioning (Follow aimAngle & inspect green with [A])
    let targetCamPos = new THREE.Vector3(0, 1.6, 0.8);
    let targetLook = new THREE.Vector3(0, 0.2, -145);

    if (this.isBallInFlight || this.isBallRolling) {
      targetCamPos.set(this.ballPos.x * 0.4, 2.5, this.ballPos.z + 6.5);
      targetLook.copy(this.ballPos);
    } else if (this.isInspectingGreen) {
      targetCamPos.set(0, 7.5, this.cupPos.z + 18);
      targetLook.copy(this.cupPos);
    } else {
      const lookX = this.ballPos.x + Math.sin(this.aimAngle) * 20;
      const lookZ = this.ballPos.z - Math.cos(this.aimAngle) * 20;
      targetCamPos.set(
        this.ballPos.x - Math.sin(this.aimAngle) * 1.1,
        1.65,
        this.ballPos.z + Math.cos(this.aimAngle) * 1.1
      );
      targetLook.set(lookX, 0.15, lookZ);
    }

    this.camera.position.lerp(targetCamPos, delta * 6);
    this.camera.lookAt(targetLook);
  }

  checkLieOutcome() {
    const distToCup = this.ballPos.distanceTo(this.cupPos);
    this.holeDistance = Math.round(distToCup);
    this.updateHUD();

    if (distToCup < 8.0) {
      this.showCelebrationBanner('⛳ ON THE GREEN! (PUTT MESAFESİ)', '#2ed573');
    }
  }

  onBallSunk() {
    this.isBallRolling = false;
    this.isHoleCompleted = true;
    this.soundManager.playCrowdCheer();

    const diff = this.strokeCount - this.par;
    let scoreName = 'PAR!';
    let color = '#2ed573';

    if (this.strokeCount === 1) {
      scoreName = '🌟 HOLE IN ONE! 🌟';
      color = '#f1c40f';
    } else if (diff === -1) {
      scoreName = '🦅 BIRDIE! (-1)';
      color = '#38bdf8';
    } else if (diff === 0) {
      scoreName = '⛳ PAR! (TAM PUAN)';
      color = '#2ed573';
    } else if (diff === 1) {
      scoreName = 'BOGEY (+1)';
      color = '#f59e0b';
    } else {
      scoreName = 'DOUBLE BOGEY (+2)';
      color = '#ef4444';
    }

    this.showCelebrationBanner(scoreName, color);

    setTimeout(() => {
      this.resetHole();
    }, 3500);
  }

  resetHole() {
    this.strokeCount = 0;
    this.ballPos.set(0, 0.05, 0);
    this.ballVel.set(0, 0, 0);
    this.ball.position.copy(this.ballPos);
    this.isBallInFlight = false;
    this.isBallRolling = false;
    this.isHoleCompleted = false;
    this.holeDistance = 145;
    this.updateHUD();
  }

  updateHUD() {
    const distTxt = document.getElementById('golf-dist-txt');
    const strokeTxt = document.getElementById('golf-stroke-txt');
    if (distTxt) distTxt.innerText = `${this.holeDistance} METRE`;
    if (strokeTxt) strokeTxt.innerText = `VURUŞ: ${this.strokeCount} (PAR ${this.par})`;
  }

  showCelebrationBanner(text, color) {
    let banner = document.getElementById('golf-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'golf-banner';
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
    window.removeEventListener('keyup', this.keyUpHandler);
    if (this.btnListener) {
      this.motionEngine.removeButtonListener(this.btnListener);
    }
    if (this.hudContainer) this.hudContainer.remove();
    const banner = document.getElementById('golf-banner');
    if (banner) banner.remove();
    this.scene.remove(this.group);
  }
}
