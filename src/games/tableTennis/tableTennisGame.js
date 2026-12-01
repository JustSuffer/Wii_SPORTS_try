import * as THREE from 'three';
import { MiiAvatar } from '../../graphics/miiAvatar.js';

/**
 * Wii Sports Resort - Table Tennis (Tennis de Table)
 * Fast-paced 1v1 Table Tennis with Topspin/Backspin spin physics:
 * - [B] Button: Toss ball for service
 * - Swing Motion: Return shot with spin based on wrist roll/pitch
 * - [A] Button Held + Swing: Powerful Smash Shot!
 * - True First-Person POV paddle & table view against Mii Opponent
 */
export class TableTennisGame {
  constructor(scene, camera, soundManager, motionEngine) {
    this.scene = scene;
    this.camera = camera;
    this.soundManager = soundManager;
    this.motionEngine = motionEngine;

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.playerScore = 0;
    this.opponentScore = 0;
    this.targetScore = 7; // First to 7 points
    this.isGameOver = false;

    // Ball state
    this.ballState = 'ready_serve'; // 'ready_serve' | 'in_air_serve' | 'rally' | 'point_over'
    this.ballPos = new THREE.Vector3(0, 0.95, -0.6);
    this.ballVel = new THREE.Vector3(0, 0, 0);
    this.ballSpin = { x: 0, y: 0 };
    this.server = 'player';
    this.lastHitBy = 'player';
    this.bounceCount = 0;

    this.buildTableAndArena();
    this.initOpponentMii();
    this.initPlayerPaddleRig();
    this.initPingPongBall();
    this.initHUD();
    this.bindControls();
  }

  buildTableAndArena() {
    // 1. Blue Table Tennis Table
    // Length: 2.74m, Width: 1.525m, Height: 0.76m
    this.tableGroup = new THREE.Group();
    this.tableGroup.position.set(0, 0, -2.2);

    const topGeo = new THREE.BoxGeometry(1.52, 0.05, 2.74);
    const topMat = new THREE.MeshStandardMaterial({
      color: 0x0984e3,
      roughness: 0.25,
    });
    const tableTop = new THREE.Mesh(topGeo, topMat);
    tableTop.position.y = 0.76;
    tableTop.receiveShadow = true;
    this.tableGroup.add(tableTop);

    // White perimeter lines
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const centerLineGeo = new THREE.BoxGeometry(0.015, 0.052, 2.74);
    const centerLine = new THREE.Mesh(centerLineGeo, lineMat);
    centerLine.position.y = 0.76;
    this.tableGroup.add(centerLine);

    // Metal legs
    const legGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.76, 8);
    const legMat = new THREE.MeshStandardMaterial({ color: 0x2d3436, metalness: 0.7 });
    [
      [-0.68, -1.2],
      [0.68, -1.2],
      [-0.68, 1.2],
      [0.68, 1.2],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(legGeo, legMat);
      leg.position.set(lx, 0.38, lz);
      this.tableGroup.add(leg);
    });

    // Net across center (Height 15.25cm)
    const netGeo = new THREE.BoxGeometry(1.65, 0.15, 0.01);
    const netMat = new THREE.MeshStandardMaterial({
      color: 0xecf0f1,
      roughness: 0.6,
      transparent: true,
      opacity: 0.85,
    });
    const net = new THREE.Mesh(netGeo, netMat);
    net.position.set(0, 0.84, 0);
    this.tableGroup.add(net);

    this.group.add(this.tableGroup);
  }

  initOpponentMii() {
    this.opponent = new MiiAvatar({
      color: 0xe84393, // Pink/Magenta shirt
      skinColor: 0xffdbac,
      hairColor: 0x2c3e50,
      isOpponent: true,
    });

    this.opponentGroup = new THREE.Group();
    this.opponentGroup.add(this.opponent.group);
    this.opponentGroup.position.set(0, 0, -4.2);
    this.group.add(this.opponentGroup);

    // Opponent Paddle (Blue rubber)
    const paddleMesh = this.createPaddleMesh(0x0984e3);
    this.opponent.rightHand.add(paddleMesh);
    this.opponentPaddle = paddleMesh;
  }

  initPlayerPaddleRig() {
    this.paddleRig = new THREE.Group();
    this.group.add(this.paddleRig);

    // Floating peach Mii hand
    const handGeo = new THREE.SphereGeometry(0.09, 14, 14);
    const handMat = new THREE.MeshStandardMaterial({ color: 0xffdbac, roughness: 0.45 });
    this.hand = new THREE.Mesh(handGeo, handMat);
    this.hand.position.set(0, -0.05, 0);
    this.paddleRig.add(this.hand);

    // Red Rubber Ping Pong Paddle
    this.playerPaddleMesh = this.createPaddleMesh(0xd63031);
    this.paddleRig.add(this.playerPaddleMesh);

    this.paddleBasePos = new THREE.Vector3(0.2, 0.95, -0.75);
    this.paddleRig.position.copy(this.paddleBasePos);
  }

  createPaddleMesh(rubberColor) {
    const paddle = new THREE.Group();

    // Wooden handle
    const handleGeo = new THREE.CylinderGeometry(0.02, 0.022, 0.18, 10);
    const handleMat = new THREE.MeshStandardMaterial({ color: 0xd35400, roughness: 0.6 });
    const handle = new THREE.Mesh(handleGeo, handleMat);
    handle.position.y = -0.09;
    paddle.add(handle);

    // Blade disc
    const bladeGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.015, 24);
    const bladeMat = new THREE.MeshStandardMaterial({ color: rubberColor, roughness: 0.35 });
    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    blade.position.y = 0.09;
    blade.rotation.x = Math.PI / 2;
    paddle.add(blade);

    return paddle;
  }

  initPingPongBall() {
    const ballGeo = new THREE.SphereGeometry(0.038, 16, 16);
    const ballMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.2,
      emissive: 0xffffff,
      emissiveIntensity: 0.2,
    });
    this.ball = new THREE.Mesh(ballGeo, ballMat);
    this.ball.castShadow = true;
    this.group.add(this.ball);

    this.resetBallServe();
  }

  initHUD() {
    this.hudContainer = document.createElement('div');
    this.hudContainer.id = 'table-tennis-hud';
    document.body.appendChild(this.hudContainer);

    this.hudContainer.innerHTML = `
      <div class="bowling-scorecard" style="top: 76px; right: 24px; min-width: 260px;">
        <div class="score-header">WII MASA TENİSİ</div>
        <div class="score-total" id="tt-score-txt" style="font-size: 28px; color: #fdcb6e;">SEN 0 - 0 RAKİP</div>
        <div style="font-size: 13px; color: #94a3b8; margin-top: 4px;" id="tt-status-txt">SERVİS: SENDE [B'YE BAS]</div>
      </div>

      <div class="bowling-controls-banner">
        <div class="control-tip primary">
          <span class="ctrl-icon">🏓 MASA TENİSİ:</span>
          <span>[B]: Topu Havaya At ➔ Telefonu Savurarak Vur ➔ [A] Basılı Tutarken: SMAÇ!</span>
        </div>
        <div class="control-tip secondary">
          <span class="ctrl-sub">🌀 BİLEK AÇISI: Topspin (Üstten Kesme) veya Backspin falso verir</span>
          <span class="ctrl-sub">⌨️ PC Test: <strong>B</strong> Servis, <strong>SPACE</strong> Vuruş, <strong>A</strong> Smaç</span>
        </div>
      </div>
    `;
  }

  bindControls() {
    this.btnListener = (btn, pressed) => {
      if (this.isGameOver && pressed && (btn === 'A' || btn === 'B')) {
        this.resetMatch();
        return;
      }
      if (btn === 'B' && pressed) {
        if (this.ballState === 'ready_serve' && this.server === 'player') {
          this.tossBallService();
        }
      } else if (btn === 'A') {
        this.isSmashReady = pressed;
      }
    };
    this.motionEngine.addButtonListener(this.btnListener);

    this.motionEngine.onSwing = (swingData) => {
      this.attemptPlayerHit(swingData);
    };

    this.keysDown = {};
    this.keyHandler = (e) => {
      this.keysDown[e.code] = true;
      if (this.isGameOver && e.code === 'Space') {
        e.preventDefault();
        this.resetMatch();
        return;
      }
      if (e.code === 'KeyB') {
        if (this.ballState === 'ready_serve' && this.server === 'player') {
          this.tossBallService();
        }
      } else if (e.code === 'Space') {
        e.preventDefault();
        this.attemptPlayerHit({ power: 0.85 });
      } else if (e.code === 'KeyA') {
        this.isSmashReady = true;
      }
    };

    this.keyUpHandler = (e) => {
      this.keysDown[e.code] = false;
      if (e.code === 'KeyA') {
        this.isSmashReady = false;
      }
    };

    window.addEventListener('keydown', this.keyHandler);
    window.addEventListener('keyup', this.keyUpHandler);
  }

  tossBallService() {
    this.ballState = 'in_air_serve';
    this.ballVel.set(0, 3.4, 0); // Gentle toss straight up
    this.soundManager.playMenuHover();
    const statusTxt = document.getElementById('tt-status-txt');
    if (statusTxt) statusTxt.innerText = 'ŞİMDİ VUR!';
  }

  attemptPlayerHit(swingData) {
    if (this.ballState !== 'in_air_serve' && this.ballState !== 'rally') return;

    // Responsive hitbox in front of paddle
    const distZ = Math.abs(this.ballPos.z - -0.85);
    const distX = Math.abs(this.ballPos.x - this.paddleRig.position.x);

    if (distZ < 0.95 && distX < 0.95) {
      // SUCCESSFUL HIT!
      this.lastHitBy = 'player';
      this.ballState = 'rally';
      this.bounceCount = 0;

      const orient = this.motionEngine.currentOrientation || { gamma: 0, beta: 0 };
      const isSmash = this.isSmashReady || (swingData.power || 0) > 0.82;

      const speedZ = isSmash ? -9.8 : -7.2;
      const velY = isSmash ? 1.15 : 1.65;
      const angleX = (this.motionEngine.hasSensorData ? (orient.gamma || 0) * 0.05 : 0) +
        (this.paddleRig.position.x - 0.15) * 1.8;

      this.ballVel.set(THREE.MathUtils.clamp(angleX, -2.5, 2.5), velY, speedZ);
      this.soundManager.playTennisHit(isSmash ? 1.5 : 1.0);

      // Play hit animation
      this.paddleRig.position.z = -1.1;

      if (window.serverClient) {
        window.serverClient.sendToController({ type: 'sound', name: 'tennis_hit' });
        window.serverClient.sendToController({ type: 'rumble', duration: [30, 40] });
      }
    }
  }

  update(delta, time) {
    // 1. Paddle tracking: Follows phone tilt when streaming, OR auto-tracks ball subtly / arrow keys on PC
    if (this.motionEngine && this.motionEngine.hasSensorData && this.motionEngine.currentOrientation) {
      const orient = this.motionEngine.currentOrientation;
      const targetX = 0.15 + (orient.gamma || 0) * 0.022;
      const targetY = 0.95 + (orient.beta || 0) * 0.015;

      this.paddleRig.position.x = THREE.MathUtils.lerp(this.paddleRig.position.x, targetX, delta * 14);
      this.paddleRig.position.y = THREE.MathUtils.lerp(this.paddleRig.position.y, targetY, delta * 14);
      this.paddleRig.position.z = THREE.MathUtils.lerp(this.paddleRig.position.z, -0.75, delta * 8);

      this.playerPaddleMesh.rotation.z = (orient.gamma || 0) * 0.025;
    } else {
      if (this.keysDown && this.keysDown['ArrowLeft']) this.paddleRig.position.x -= delta * 2.8;
      if (this.keysDown && this.keysDown['ArrowRight']) this.paddleRig.position.x += delta * 2.8;
      if (this.ballState === 'rally') {
        this.paddleRig.position.x = THREE.MathUtils.lerp(this.paddleRig.position.x, this.ballPos.x, delta * 5);
      }
      this.paddleRig.position.x = THREE.MathUtils.clamp(this.paddleRig.position.x, -0.95, 0.95);
      this.paddleRig.position.z = THREE.MathUtils.lerp(this.paddleRig.position.z, -0.75, delta * 8);
    }

    // 2. Ball Physics (Realistic 12.0 m/s^2 gravity for snappy table ping-pong arcs!)
    if (this.ballState === 'in_air_serve' || this.ballState === 'rally') {
      this.ballVel.y -= 12.0 * delta;
      this.ballPos.addScaledVector(this.ballVel, delta);
      this.ball.position.copy(this.ballPos);

      // Check Table Bounce (Table top is y = 0.78, z between -0.83 and -3.57)
      if (
        this.ballVel.y < 0 &&
        this.ballPos.y <= 0.81 &&
        this.ballPos.y >= 0.72 &&
        this.ballPos.z <= -0.83 &&
        this.ballPos.z >= -3.57 &&
        Math.abs(this.ballPos.x) <= 0.8
      ) {
        this.ballPos.y = 0.81;
        this.ballVel.y = Math.max(2.6, Math.abs(this.ballVel.y) * 0.85);
        this.soundManager.playTennisHit(0.5);
        this.bounceCount++;
      }

      // Check Opponent Return Hit (Opponent stands at z = -3.6)
      if (this.ballState === 'rally' && this.lastHitBy === 'player' && this.ballPos.z <= -3.3) {
        this.executeOpponentReturn();
      }

      // Check Missed / Point Over
      if (this.ballPos.y < 0.2 || Math.abs(this.ballPos.z) > 6.0) {
        this.resolvePointOutcome();
      }
    } else if (this.ballState === 'ready_serve') {
      this.ballPos.set(0.12, 0.95, -0.65);
      this.ball.position.copy(this.ballPos);
    }

    // 3. Opponent AI tracking
    if (this.opponentGroup) {
      if (this.ballState === 'rally') {
        this.opponentGroup.position.x = THREE.MathUtils.lerp(
          this.opponentGroup.position.x,
          this.ballPos.x * 0.8,
          delta * 6
        );
      }
      this.opponent.update(time);
    }

    // Camera POV
    this.camera.position.set(0, 1.45, 0.35);
    this.camera.lookAt(0, 0.9, -2.4);
  }

  executeOpponentReturn() {
    this.lastHitBy = 'opponent';
    this.bounceCount = 0;

    // Opponent paddle swings
    this.opponent.playSwing(Math.random() > 0.5, 0.22);
    this.soundManager.playTennisHit(0.9);

    // Calibrated return arc: clears net cleanly & bounces on player's side around z = -1.4!
    const targetX = (Math.random() - 0.5) * 0.8;
    this.ballPos.y = Math.max(0.95, this.ballPos.y);
    this.ballVel.set(targetX * 1.4, 1.15, 6.4);
  }

  resetMatch() {
    this.playerScore = 0;
    this.opponentScore = 0;
    this.isGameOver = false;
    this.updateHUD();
    this.resetBallServe();
  }

  resolvePointOutcome() {
    this.ballState = 'point_over';

    // Did player win or lose point?
    const playerScored =
      (this.lastHitBy === 'player' && this.ballPos.z < -2.2 && this.bounceCount >= 1) ||
      (this.lastHitBy === 'opponent' && this.bounceCount === 0);

    if (playerScored) {
      this.playerScore++;
      this.soundManager.playCrowdCheer();
      this.showCelebrationBanner('SAYI SENİN! 🏓', '#2ed573');
    } else {
      this.opponentScore++;
      this.soundManager.playHit();
      this.showCelebrationBanner('RAKİP SAYI ALDI!', '#ff4757');
    }

    this.updateHUD();

    setTimeout(() => {
      if (this.playerScore >= this.targetScore || this.opponentScore >= this.targetScore) {
        this.isGameOver = true;
        const win = this.playerScore > this.opponentScore;
        this.showCelebrationBanner(
          win ? '🏆 ŞAMPİYONSUN! MAÇI KAZANDIN! 🏆' : '💀 MAÇI KAYBETTİN!',
          win ? '#f1c40f' : '#d63031'
        );
      } else {
        this.resetBallServe();
      }
    }, 2400);
  }

  resetBallServe() {
    this.ballState = 'ready_serve';
    this.server = 'player';
    this.lastHitBy = 'player';
    this.bounceCount = 0;
    this.ballVel.set(0, 0, 0);
    this.ballPos.set(0.12, 0.95, -0.65);
    this.ball.position.copy(this.ballPos);

    const statusTxt = document.getElementById('tt-status-txt');
    if (statusTxt) statusTxt.innerText = 'SERVİS: SENDE [B\'YE BAS]';
  }

  updateHUD() {
    const scoreTxt = document.getElementById('tt-score-txt');
    if (scoreTxt) scoreTxt.innerText = `SEN ${this.playerScore} - ${this.opponentScore} RAKİP`;
  }

  showCelebrationBanner(text, color) {
    let banner = document.getElementById('tt-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'tt-banner';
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
    const banner = document.getElementById('tt-banner');
    if (banner) banner.remove();
    this.scene.remove(this.group);
  }
}
