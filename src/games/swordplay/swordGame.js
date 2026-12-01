import * as THREE from 'three';
import { MiiAvatar } from '../../graphics/miiAvatar.js';

/**
 * Wii Sports Resort - Swordplay Duel (For Honor Style 3-Direction Stance Combat)
 * Features:
 * - 3 Directional Stances: TOP, LEFT, RIGHT
 * - Opponent Human Mii Fighter with dynamic AI, stance switching & telegraphed attacks
 * - [A] Button: Directional Slashes / Attacks aligned with current stance
 * - [B] Button (Held): Block in matching stance (Drains Blok Yüzdesi / Guard Stamina)
 * - [B] Button (Timed): PARRY! Negates damage, drains 0% stamina, staggers opponent for a free punish hit!
 * - Health (HP) & Guard Stamina meters for both fighters
 * - Authentic For Honor Triangular Guard Widget on screen
 */
export class SwordGame {
  constructor(scene, camera, soundManager, motionEngine) {
    this.scene = scene;
    this.camera = camera;
    this.soundManager = soundManager;
    this.motionEngine = motionEngine;

    this.group = new THREE.Group();
    this.scene.add(this.group);

    // Combat Stats
    this.playerHP = 100;
    this.playerGuard = 100; // Blok Yüzdesi / Guard Stamina (0 - 100)
    this.playerStance = 'top'; // 'top' | 'left' | 'right'
    this.isBlocking = false;
    this.isGuardBroken = false;
    this.guardBreakTimer = 0;

    this.opponentHP = 100;
    this.opponentGuard = 100;
    this.opponentStance = 'top';
    this.opponentState = 'idle'; // 'idle' | 'windup' | 'strike' | 'staggered' | 'recovery' | 'defeated'
    this.opponentAttackStance = null;
    this.opponentStateTimer = 0;
    this.opponentNextActionTime = 1.6;

    this.round = 1;
    this.maxRounds = 3;
    this.playerWins = 0;
    this.opponentWins = 0;
    this.isGameOver = false;

    // Slash animation state
    this.isSlashing = false;
    this.slashStartTime = 0;
    this.slashDuration = 260; // ms
    this.slashStance = 'top';

    // Last time [B] was pressed (for parry detection window)
    this.bPressTimestamp = 0;

    this.buildArena();
    this.initOpponentMii();
    this.initPlayerSwordRig();
    this.initParticleSparks();
    this.initHUD();
    this.bindControls();
  }

  buildArena() {
    // 1. Circular Arena Platform over the Ocean
    const platformGeo = new THREE.CylinderGeometry(4.6, 5.2, 0.85, 32);
    const platformMat = new THREE.MeshStandardMaterial({
      color: 0xecf0f1,
      roughness: 0.35,
    });
    const platform = new THREE.Mesh(platformGeo, platformMat);
    platform.position.y = -0.42;
    platform.receiveShadow = true;
    this.group.add(platform);

    // Decorative Dojo Tatami Center Circle
    const innerRingGeo = new THREE.CylinderGeometry(3.5, 3.5, 0.05, 32);
    const innerRingMat = new THREE.MeshStandardMaterial({
      color: 0xc8d6e5,
      roughness: 0.5,
    });
    const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerRing.position.y = 0.01;
    innerRing.receiveShadow = true;
    this.group.add(innerRing);

    // Boundary Ring (Blue glow)
    const ringGeo = new THREE.TorusGeometry(4.5, 0.09, 16, 48);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x0984e3 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.02;
    this.group.add(ring);
  }

  initOpponentMii() {
    // Create Opponent Mii Fighter (Red/Black Gi samurai)
    this.opponent = new MiiAvatar({
      color: 0xd63031, // Red shirt
      skinColor: 0xffdbac,
      hairColor: 0x2d3436,
      isOpponent: true,
    });

    this.opponentGroup = new THREE.Group();
    this.opponentGroup.add(this.opponent.group);
    this.opponentGroup.position.set(0, 0, -2.55);
    this.group.add(this.opponentGroup);

    // Build Opponent's Katana / Bamboo Sword
    this.opponentSword = new THREE.Group();

    const handleGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.35, 10);
    const handleMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.8 });
    const handle = new THREE.Mesh(handleGeo, handleMat);
    handle.position.y = 0.05;
    this.opponentSword.add(handle);

    const guardGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.03, 12);
    const guardMat = new THREE.MeshStandardMaterial({ color: 0xf1c40f, roughness: 0.3 });
    const guard = new THREE.Mesh(guardGeo, guardMat);
    guard.position.y = 0.22;
    this.opponentSword.add(guard);

    // Crimson glowing blade
    const bladeGeo = new THREE.CylinderGeometry(0.035, 0.022, 1.45, 12);
    this.opponentBladeMat = new THREE.MeshStandardMaterial({
      color: 0xff4757,
      emissive: 0xd63031,
      emissiveIntensity: 0.5,
      roughness: 0.2,
      metalness: 0.3,
    });
    const blade = new THREE.Mesh(bladeGeo, this.opponentBladeMat);
    blade.position.y = 0.95;
    blade.castShadow = true;
    this.opponentSword.add(blade);

    // Attach sword to opponent right hand
    this.opponent.rightHand.add(this.opponentSword);
    this.opponentSword.rotation.x = Math.PI / 2.8;

    this.opponentBasePos = new THREE.Vector3(0, 0, -2.55);
    this.opponentFlinchPos = new THREE.Vector3();
  }

  initPlayerSwordRig() {
    // FIRST-PERSON POV SWORD RIG (Follows player hand & phone angle)
    this.swordRig = new THREE.Group();
    this.group.add(this.swordRig);

    // Spherical peach Mii hand
    const handGeo = new THREE.SphereGeometry(0.12, 16, 16);
    const handMat = new THREE.MeshStandardMaterial({
      color: 0xffdbac,
      roughness: 0.45,
    });
    this.hand = new THREE.Mesh(handGeo, handMat);
    this.hand.castShadow = true;
    this.swordRig.add(this.hand);

    // 3D Player Azure Sword
    this.swordMeshGroup = new THREE.Group();

    const handleGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.35, 12);
    const handleMat = new THREE.MeshStandardMaterial({ color: 0x1e272e, roughness: 0.8 });
    const handle = new THREE.Mesh(handleGeo, handleMat);
    handle.position.y = 0.05;
    this.swordMeshGroup.add(handle);

    const guardGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.035, 16);
    const guardMat = new THREE.MeshStandardMaterial({ color: 0x0984e3, roughness: 0.3 });
    const guard = new THREE.Mesh(guardGeo, guardMat);
    guard.position.y = 0.22;
    this.swordMeshGroup.add(guard);

    // Glowing Azure Sword Blade
    const bladeGeo = new THREE.CylinderGeometry(0.038, 0.024, 1.45, 14);
    this.playerBladeMat = new THREE.MeshStandardMaterial({
      color: 0x00d2d3,
      emissive: 0x01a3a4,
      emissiveIntensity: 0.6,
      roughness: 0.2,
      metalness: 0.3,
    });
    const blade = new THREE.Mesh(bladeGeo, this.playerBladeMat);
    blade.position.y = 0.95;
    blade.castShadow = true;
    this.swordMeshGroup.add(blade);

    this.swordRig.add(this.swordMeshGroup);

    // Default neutral POV position
    this.swordBasePos = new THREE.Vector3(0.15, 1.15, -0.42);
    this.swordRig.position.copy(this.swordBasePos);
  }

  initParticleSparks() {
    // 3D Spark particle system for sword clashing / parrying
    const particleCount = 45;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);

    for (let i = 0; i < particleCount * 3; i++) {
      positions[i] = 0;
      colors[i] = 1.0;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.09,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
    });

    this.sparks = new THREE.Points(geo, mat);
    this.sparks.visible = false;
    this.group.add(this.sparks);

    this.sparkVelocities = [];
    this.sparksActive = false;
    this.sparkTimer = 0;
  }

  spawnSparks(origin, isParry = false) {
    this.sparks.position.copy(origin);
    this.sparks.visible = true;
    this.sparksActive = true;
    this.sparkTimer = 0;

    const count = 45;
    const pos = this.sparks.geometry.attributes.position.array;
    const col = this.sparks.geometry.attributes.color.array;
    this.sparkVelocities = [];

    for (let i = 0; i < count; i++) {
      pos[i * 3] = 0;
      pos[i * 3 + 1] = 0;
      pos[i * 3 + 2] = 0;

      // Random spherical burst
      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.5) * Math.PI;
      const speed = isParry ? 3.5 + Math.random() * 4.0 : 2.0 + Math.random() * 2.5;

      this.sparkVelocities.push(
        Math.cos(phi) * Math.cos(theta) * speed,
        Math.sin(phi) * speed + 1.5,
        Math.cos(phi) * Math.sin(theta) * speed
      );

      // Gold/Cyan for parry, Orange for block
      if (isParry) {
        col[i * 3] = 0.9;
        col[i * 3 + 1] = 0.95;
        col[i * 3 + 2] = 1.0;
      } else {
        col[i * 3] = 1.0;
        col[i * 3 + 1] = 0.6;
        col[i * 3 + 2] = 0.1;
      }
    }

    this.sparks.geometry.attributes.position.needsUpdate = true;
    this.sparks.geometry.attributes.color.needsUpdate = true;
  }

  initHUD() {
    this.hudContainer = document.createElement('div');
    this.hudContainer.id = 'sword-hud-root';
    document.body.appendChild(this.hudContainer);

    this.hudContainer.innerHTML = `
      <!-- Top Health & Guard Meters -->
      <div class="sword-duel-hud">
        <!-- Player Card -->
        <div class="fighter-card player">
          <div class="fighter-name-row">
            <span>🗡️ SEN (OYUNCU)</span>
            <span id="player-hp-txt">100 HP</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill hp-player" id="player-hp-bar" style="width: 100%;"></div>
          </div>
          <div class="meter-wrapper">
            <div class="meter-label-row">
              <span>🛡️ BLOK GÜCÜ</span>
              <span id="player-guard-txt">%100</span>
            </div>
            <div class="bar-track">
              <div class="bar-fill guard-player" id="player-guard-bar" style="width: 100%;"></div>
            </div>
          </div>
        </div>

        <!-- Center Match Info -->
        <div class="duel-center-info">
          <div class="duel-title">WII KILIÇ DÜELLOSU</div>
          <div class="duel-round" id="duel-round-txt">ROUND 1/3</div>
        </div>

        <!-- Opponent Card -->
        <div class="fighter-card opponent">
          <div class="fighter-name-row">
            <span>RAKİP ŞAMPİYON ⚔️</span>
            <span id="opp-hp-txt">100 HP</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill hp-opponent" id="opp-hp-bar" style="width: 100%;"></div>
          </div>
          <div class="meter-wrapper">
            <div class="meter-label-row">
              <span>BLOK GÜCÜ 🛡️</span>
              <span id="opp-guard-txt">%100</span>
            </div>
            <div class="bar-track">
              <div class="bar-fill guard-opponent" id="opp-guard-bar" style="width: 100%;"></div>
            </div>
          </div>
        </div>
      </div>

      <!-- For Honor 3-Way Directional Guard Reticle -->
      <div class="for-honor-reticle" id="guard-reticle">
        <div class="reticle-core" id="reticle-core">⚔️</div>
        
        <!-- Top Stance Wedge -->
        <div class="guard-wedge top" id="wedge-top" data-stance="top">
          <span class="wedge-icon">▲</span>
          <span>ÜST</span>
        </div>

        <!-- Left Stance Wedge -->
        <div class="guard-wedge left" id="wedge-left" data-stance="left">
          <span class="wedge-icon">◀</span>
          <span>SOL</span>
        </div>

        <!-- Right Stance Wedge -->
        <div class="guard-wedge right" id="wedge-right" data-stance="right">
          <span class="wedge-icon">▶</span>
          <span>SAĞ</span>
        </div>
      </div>

      <!-- Impact Flash Overlay -->
      <div class="duel-flash-overlay" id="flash-overlay"></div>

      <!-- Bottom Controls Banner -->
      <div class="bowling-controls-banner">
        <div class="control-tip primary">
          <span class="ctrl-icon">⚔️ FOR HONOR KILIÇ DÖVÜŞÜ:</span>
          <span>[A]: Stance Yönünde Kes ➔ [B] Basılı Tut: Blok ➔ [B] Vuruş Anında: PARRY!</span>
        </div>
        <div class="control-tip secondary">
          <span class="ctrl-sub">🗡️ YÖN: Telefonu Sol/Sağ/Düz Eğ (veya D-PAD / Ok Tuşları)</span>
          <span class="ctrl-sub">⌨️ PC Test: <strong>W/A/D</strong> Yön, <strong>SPACE/A</strong> Kes, <strong>B</strong> Blok/Parry</span>
        </div>
      </div>
    `;

    this.updateHUD();
  }

  bindControls() {
    // 1. Controller Motion Swing Event
    this.motionEngine.onSwing = (swingData) => {
      // Swing can also trigger slash in active stance!
      this.executePlayerSlash();
    };

    // 2. Button Listeners (via permanent motionEngine listener)
    this.btnListener = (btn, pressed) => {
      if (btn === 'A' && pressed) {
        this.executePlayerSlash();
      } else if (btn === 'B') {
        this.isBlocking = pressed;
        if (pressed) {
          this.bPressTimestamp = performance.now();
        }
        this.updateGuardReticle();
      } else if (btn === 'left' && pressed) {
        this.setPlayerStance('left');
      } else if (btn === 'right' && pressed) {
        this.setPlayerStance('right');
      } else if (btn === 'up' && pressed) {
        this.setPlayerStance('top');
      }
    };
    this.motionEngine.addButtonListener(this.btnListener);

    // 3. PC Keyboard Listeners (W/A/D for stances, Space/A for attack, B for block/parry)
    this.keyHandler = (e) => {
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
        this.setPlayerStance('left');
      } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
        this.setPlayerStance('right');
      } else if (e.code === 'KeyW' || e.code === 'ArrowUp') {
        this.setPlayerStance('top');
      } else if (e.code === 'Space') {
        e.preventDefault();
        this.executePlayerSlash();
      } else if (e.code === 'KeyB') {
        if (!this.isBlocking) {
          this.isBlocking = true;
          this.bPressTimestamp = performance.now();
          this.updateGuardReticle();
        }
      }
    };

    this.keyUpHandler = (e) => {
      if (e.code === 'KeyB') {
        this.isBlocking = false;
        this.updateGuardReticle();
      }
    };

    window.addEventListener('keydown', this.keyHandler);
    window.addEventListener('keyup', this.keyUpHandler);
  }

  setPlayerStance(stance) {
    if (this.playerStance !== stance) {
      this.playerStance = stance;
      this.soundManager.playMenuHover();
      this.updateGuardReticle();
    }
  }

  executePlayerSlash() {
    if (this.isSlashing || this.isGameOver) return;
    if (this.playerGuard <= 0 && this.isGuardBroken) {
      this.showCelebrationBanner('⚠️ YORGUNSUN! (ENERJİ YETERSİZ)', '#f59e0b');
      return;
    }

    this.isSlashing = true;
    this.slashStartTime = performance.now();
    this.slashStance = this.playerStance;

    // Drain Player Guard / Stamina (15%)
    this.playerGuard = Math.max(0, this.playerGuard - 15);
    if (this.playerGuard === 0) {
      this.isGuardBroken = true;
      this.guardBreakTimer = 2.0;
    }

    this.soundManager.playSwordSlash();

    // Haptic & speaker feedback
    if (window.serverClient) {
      window.serverClient.sendToController({ type: 'sound', name: 'tennis_hit' });
      window.serverClient.sendToController({ type: 'rumble', duration: [40, 25, 60] });
    }

    // Resolve hit at apex of swing (~130ms)
    setTimeout(() => {
      this.resolvePlayerAttackHit();
    }, 130);
  }

  resolvePlayerAttackHit() {
    if (this.isGameOver) return;

    const hitPos = new THREE.Vector3(0, 1.25, -2.1);

    // Case 1: Opponent is STAGGERED from a parry! (Free Punish Hit)
    if (this.opponentState === 'staggered') {
      this.opponentHP = Math.max(0, this.opponentHP - 35);
      this.soundManager.playHit();
      this.triggerFlash('parry');
      this.spawnSparks(hitPos, true);
      this.showCelebrationBanner('💥 KRİTİK VURUŞ! (-35 CAN)', '#38bdf8');

      // Opponent recoils back violently
      this.opponentFlinchPos.set(0, 0, -0.6);
      this.opponentState = 'recovery';
      this.opponentStateTimer = 0.6;
      this.checkDuelCondition();
      this.updateHUD();
      return;
    }

    // Case 2: Opponent matches stance and blocks it!
    if (this.opponentStance === this.slashStance && this.opponentGuard > 0) {
      this.opponentGuard = Math.max(0, this.opponentGuard - 25);
      this.soundManager.playSwordClash();
      this.spawnSparks(hitPos, false);

      if (this.opponentGuard <= 0) {
        this.opponentState = 'staggered';
        this.opponentStateTimer = 1.8;
        this.soundManager.playGuardBreak();
        this.showCelebrationBanner('⚠️ RAKİP KALKANI KIRILDI! VUR!', '#fbbf24');
      } else {
        this.showCelebrationBanner('🛡️ RAKİP BLOKLADI! (-%25 Blok)', '#94a3b8');
      }
      this.updateHUD();
      return;
    }

    // Case 3: Clean hit on opponent!
    this.opponentHP = Math.max(0, this.opponentHP - 25);
    this.soundManager.playHit();
    this.spawnSparks(hitPos, false);
    this.triggerFlash('hit');

    // Opponent recoils
    this.opponentFlinchPos.set(
      this.slashStance === 'left' ? 0.3 : this.slashStance === 'right' ? -0.3 : 0,
      0,
      -0.45
    );

    this.showCelebrationBanner('⚔️ İSABET! (-25 CAN)', '#10b981');
    this.checkDuelCondition();
    this.updateHUD();
  }

  updateOpponentAI(delta) {
    if (this.isGameOver) return;

    this.opponentStateTimer -= delta;

    // Staggered state recovery
    if (this.opponentState === 'staggered') {
      if (this.opponentStateTimer <= 0) {
        this.opponentState = 'idle';
        this.opponentGuard = 40; // Recover partial guard
        this.opponentNextActionTime = 1.2;
      }
      return;
    }

    if (this.opponentState === 'recovery') {
      if (this.opponentStateTimer <= 0) {
        this.opponentState = 'idle';
        this.opponentNextActionTime = 1.4;
      }
      return;
    }

    // Idle stance switching & windup decisions
    if (this.opponentState === 'idle') {
      this.opponentNextActionTime -= delta;

      // Periodically switch stance to create mind games
      if (Math.random() < delta * 0.9) {
        const stances = ['top', 'left', 'right'];
        this.opponentStance = stances[Math.floor(Math.random() * stances.length)];
        this.updateGuardReticle();
      }

      // Ready to attack!
      if (this.opponentNextActionTime <= 0) {
        this.opponentState = 'windup';
        this.opponentStateTimer = 0.85; // 850ms windup gives player time to read & react!
        // Choose attack direction: often target a stance player is not guarding!
        const stances = ['top', 'left', 'right'];
        const otherStances = stances.filter((s) => s !== this.playerStance);
        // 60% chance to attack unguarded flank, 40% chance same flank
        this.opponentAttackStance =
          Math.random() < 0.6 && otherStances.length > 0
            ? otherStances[Math.floor(Math.random() * otherStances.length)]
            : stances[Math.floor(Math.random() * stances.length)];

        this.opponentStance = this.opponentAttackStance;
        this.soundManager.playMenuHover();
        this.updateGuardReticle();
      }
    } else if (this.opponentState === 'windup') {
      // During last 240ms of windup, parry spark window is active!
      if (this.opponentStateTimer <= 0.24) {
        this.isParryTimingActive = true;
      } else {
        this.isParryTimingActive = false;
      }

      this.updateGuardReticle();

      // Windup finishes -> STRIKE!
      if (this.opponentStateTimer <= 0) {
        this.executeOpponentStrike();
      }
    } else if (this.opponentState === 'strike') {
      if (this.opponentStateTimer <= 0) {
        this.opponentState = 'idle';
        this.opponentNextActionTime = 1.5 + Math.random() * 0.8;
        this.isParryTimingActive = false;
        this.updateGuardReticle();
      }
    }
  }

  executeOpponentStrike() {
    this.opponentState = 'strike';
    this.opponentStateTimer = 0.28;
    this.isParryTimingActive = false;

    this.soundManager.playSwordSlash();

    const attackDir = this.opponentAttackStance;
    const now = performance.now();
    const timeSinceBPress = now - this.bPressTimestamp;

    // CHECK FOR PARRY:
    // Stance matched AND [B] was pressed within 260ms of impact!
    if (
      this.playerStance === attackDir &&
      this.isBlocking &&
      timeSinceBPress <= 320
    ) {
      // PARRY SUCCESS!
      this.soundManager.playParry();
      this.triggerFlash('parry');
      this.spawnSparks(new THREE.Vector3(0, 1.25, -1.0), true);

      // Opponent staggered!
      this.opponentState = 'staggered';
      this.opponentStateTimer = 1.9;
      this.opponentFlinchPos.set(0, 0, -0.6);

      // Player gains +20% guard stamina
      this.playerGuard = Math.min(100, this.playerGuard + 20);
      this.isGuardBroken = false;

      this.showCelebrationBanner('⚡ PARRY! SAVUŞTURULDU! (HEMEN VUR!)', '#38bdf8');

      if (window.serverClient) {
        window.serverClient.sendToController({ type: 'rumble', duration: [50, 40, 90] });
      }

      this.updateHUD();
      return;
    }

    // CHECK FOR STANDARD BLOCK:
    // Stance matched AND player is holding [B]
    if (this.playerStance === attackDir && this.isBlocking && !this.isGuardBroken) {
      this.soundManager.playSwordClash();
      this.spawnSparks(new THREE.Vector3(0, 1.2, -0.9), false);

      // Drain Player Guard / Stamina (-25%)
      this.playerGuard = Math.max(0, this.playerGuard - 25);
      if (this.playerGuard <= 0) {
        this.isGuardBroken = true;
        this.guardBreakTimer = 2.5;
        this.soundManager.playGuardBreak();
        this.showCelebrationBanner('⚠️ KALKANIN KIRILDI! DİKKAT ET!', '#ef4444');
      } else {
        this.showCelebrationBanner('🛡️ BLOKLANDI! (-%25 Blok)', '#38bdf8');
      }

      if (window.serverClient) {
        window.serverClient.sendToController({ type: 'rumble', duration: [30, 30] });
      }

      this.updateHUD();
      return;
    }

    // PLAYER HIT (Failed block or wrong stance)!
    const damage = this.isGuardBroken ? 30 : 25;
    this.playerHP = Math.max(0, this.playerHP - damage);
    this.soundManager.playHit();
    this.triggerFlash('hit');

    // Camera shake
    this.cameraShakeTimer = 0.25;

    this.showCelebrationBanner('🩸 DARBE ALDIN! (-25 CAN)', '#ef4444');

    if (window.serverClient) {
      window.serverClient.sendToController({ type: 'rumble', duration: [80, 50, 120] });
    }

    this.checkDuelCondition();
    this.updateHUD();
  }

  checkDuelCondition() {
    if (this.opponentHP <= 0) {
      this.isGameOver = true;
      this.playerWins++;
      this.soundManager.playCrowdCheer();
      this.showCelebrationBanner('🏆 RAUNDU KAZANDIN! 🏆', '#10b981');
      setTimeout(() => this.nextRound(), 2600);
    } else if (this.playerHP <= 0) {
      this.isGameOver = true;
      this.opponentWins++;
      this.soundManager.playHit();
      this.showCelebrationBanner('💀 NAKAVT OLDUN!', '#ef4444');
      setTimeout(() => this.nextRound(), 2600);
    }
  }

  nextRound() {
    if (this.round >= this.maxRounds || this.playerWins >= 2 || this.opponentWins >= 2) {
      const victory = this.playerWins > this.opponentWins;
      this.showCelebrationBanner(
        victory ? '👑 MAÇIN ŞAMPİYONU SENSİN! 👑' : '⚔️ MAÇI KAYBETTİN! TEKRAR DENE!',
        victory ? '#f59e0b' : '#ef4444'
      );
      setTimeout(() => this.resetMatch(), 3500);
    } else {
      this.round++;
      this.resetRound();
    }
  }

  resetRound() {
    this.playerHP = 100;
    this.playerGuard = 100;
    this.isGuardBroken = false;
    this.opponentHP = 100;
    this.opponentGuard = 100;
    this.opponentState = 'idle';
    this.opponentNextActionTime = 1.8;
    this.isGameOver = false;
    this.updateHUD();
  }

  resetMatch() {
    this.round = 1;
    this.playerWins = 0;
    this.opponentWins = 0;
    this.resetRound();
  }

  triggerFlash(type) {
    const flash = document.getElementById('flash-overlay');
    if (!flash) return;
    flash.className = `duel-flash-overlay ${type}`;
    setTimeout(() => {
      flash.className = 'duel-flash-overlay';
    }, 120);
  }

  showCelebrationBanner(text, color) {
    let banner = document.getElementById('sword-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'sword-banner';
      banner.className = 'wii-celebration-banner';
      document.body.appendChild(banner);
    }
    banner.innerText = text;
    banner.style.color = color;
    banner.classList.add('show');
    setTimeout(() => banner.classList.remove('show'), 1500);
  }

  updateHUD() {
    // Player HP & Guard
    const pHPBar = document.getElementById('player-hp-bar');
    const pHPTxt = document.getElementById('player-hp-txt');
    const pGuardBar = document.getElementById('player-guard-bar');
    const pGuardTxt = document.getElementById('player-guard-txt');

    if (pHPBar) pHPBar.style.width = `${this.playerHP}%`;
    if (pHPTxt) pHPTxt.innerText = `${this.playerHP} HP`;

    if (pGuardBar) {
      pGuardBar.style.width = `${this.playerGuard}%`;
      if (this.isGuardBroken) {
        pGuardBar.classList.add('exhausted');
      } else {
        pGuardBar.classList.remove('exhausted');
      }
    }
    if (pGuardTxt) {
      pGuardTxt.innerText = this.isGuardBroken ? 'KIRILDI!' : `%${Math.round(this.playerGuard)}`;
    }

    // Opponent HP & Guard
    const oHPBar = document.getElementById('opp-hp-bar');
    const oHPTxt = document.getElementById('opp-hp-txt');
    const oGuardBar = document.getElementById('opp-guard-bar');
    const oGuardTxt = document.getElementById('opp-guard-txt');

    if (oHPBar) oHPBar.style.width = `${this.opponentHP}%`;
    if (oHPTxt) oHPTxt.innerText = `${this.opponentHP} HP`;

    if (oGuardBar) {
      oGuardBar.style.width = `${this.opponentGuard}%`;
      if (this.opponentState === 'staggered') {
        oGuardBar.classList.add('exhausted');
      } else {
        oGuardBar.classList.remove('exhausted');
      }
    }
    if (oGuardTxt) {
      oGuardTxt.innerText =
        this.opponentState === 'staggered' ? 'SERSEMLEDİ!' : `%${Math.round(this.opponentGuard)}`;
    }

    // Round
    const roundTxt = document.getElementById('duel-round-txt');
    if (roundTxt) {
      roundTxt.innerText = `ROUND ${this.round}/${this.maxRounds} (SEN: ${this.playerWins} - RAKİP: ${this.opponentWins})`;
    }

    this.updateGuardReticle();
  }

  updateGuardReticle() {
    ['top', 'left', 'right'].forEach((dir) => {
      const wedge = document.getElementById(`wedge-${dir}`);
      if (!wedge) return;

      wedge.className = `guard-wedge ${dir}`;

      // 1. Is Player Guarding Here?
      if (this.playerStance === dir) {
        wedge.classList.add('player-active');
        if (this.isBlocking) {
          wedge.classList.add('player-blocking');
        }
      }

      // 2. Is Opponent Attacking Here?
      if (this.opponentState === 'windup' && this.opponentAttackStance === dir) {
        if (this.isParryTimingActive) {
          wedge.classList.add('parry-timing');
        } else {
          wedge.classList.add('enemy-attack');
        }
      }
    });
  }

  update(delta, time) {
    if (delta > 0.1) delta = 0.016; // Clamp large frame jumps

    // 1. Automatically recover Guard / Blok Stamina (+12% per second)
    if (!this.isBlocking && !this.isSlashing) {
      this.playerGuard = Math.min(100, this.playerGuard + delta * 14);
      if (this.isGuardBroken) {
        this.guardBreakTimer -= delta;
        if (this.guardBreakTimer <= 0 && this.playerGuard >= 25) {
          this.isGuardBroken = false;
        }
      }
      this.opponentGuard = Math.min(100, this.opponentGuard + delta * 12);
      this.updateHUD();
    }

    // 2. Continuous Orientation Stance Update (Only when phone sensors are actively streaming)
    if (this.motionEngine && this.motionEngine.hasSensorData && this.motionEngine.currentOrientation) {
      const gamma = this.motionEngine.currentOrientation.gamma || 0;
      if (gamma < -18) {
        this.setPlayerStance('left');
      } else if (gamma > 18) {
        this.setPlayerStance('right');
      } else {
        this.setPlayerStance('top');
      }
    }

    // 3. Update Opponent AI & State Machine
    this.updateOpponentAI(delta);

    // 4. Animate Opponent Mii Mesh & Sword Rig
    this.animateOpponent(delta, time);

    // 5. Animate Player First-Person POV Rig & Blade
    this.animatePlayerSword(delta, time);

    // 6. Animate Spark Particle System
    this.animateSparks(delta);

    // 7. First-Person Camera Positioning & Micro-shake
    this.updateCamera(delta);
  }

  animateOpponent(delta, time) {
    if (!this.opponent) return;

    // Idle breathing & posture
    const breathe = Math.sin(time * 3.5) * 0.02;

    // Flinch recovery
    this.opponentFlinchPos.lerp(new THREE.Vector3(0, 0, 0), delta * 8);
    this.opponentGroup.position.copy(this.opponentBasePos).add(this.opponentFlinchPos);

    if (this.opponentState === 'staggered') {
      // Staggered: head leans back, arms flail open
      this.opponent.torso.rotation.x = -0.35;
      this.opponent.torso.rotation.z = Math.sin(time * 12) * 0.15;
      this.opponent.rightHand.position.set(0.85, 0.65, 0.3);
      this.opponentSword.rotation.set(0.6, 0.4, 1.2);
      this.opponentBladeMat.emissiveIntensity = 0.2;
    } else if (this.opponentState === 'windup') {
      // Windup: raises sword, pulsing glowing red blade
      const pulse = 0.6 + Math.sin(time * 18) * 0.4;
      this.opponentBladeMat.emissiveIntensity = pulse;

      if (this.opponentAttackStance === 'top') {
        this.opponent.rightHand.position.lerp(new THREE.Vector3(0.1, 1.6, 0.2), delta * 12);
        this.opponentSword.rotation.set(-0.3, 0, 0);
      } else if (this.opponentAttackStance === 'left') {
        this.opponent.rightHand.position.lerp(new THREE.Vector3(-0.6, 1.35, 0.15), delta * 12);
        this.opponentSword.rotation.set(0.2, 0.5, 0.8);
      } else {
        this.opponent.rightHand.position.lerp(new THREE.Vector3(0.65, 1.35, 0.15), delta * 12);
        this.opponentSword.rotation.set(0.2, -0.5, -0.8);
      }
    } else if (this.opponentState === 'strike') {
      // Strike down
      this.opponent.rightHand.position.lerp(new THREE.Vector3(0, 1.0, 0.7), delta * 24);
      this.opponentSword.rotation.set(Math.PI / 2.2, 0, 0);
    } else {
      // Idle Guard according to Stance
      this.opponent.torso.rotation.set(0, 0, 0);
      this.opponentBladeMat.emissiveIntensity = 0.4;

      if (this.opponentStance === 'top') {
        this.opponent.rightHand.position.lerp(new THREE.Vector3(0.25, 1.3 + breathe, 0.3), delta * 10);
        this.opponentSword.rotation.set(0.4, 0, 0);
      } else if (this.opponentStance === 'left') {
        this.opponent.rightHand.position.lerp(
          new THREE.Vector3(-0.4, 1.15 + breathe, 0.25),
          delta * 10
        );
        this.opponentSword.rotation.set(0.2, 0.4, 0.6);
      } else {
        this.opponent.rightHand.position.lerp(
          new THREE.Vector3(0.45, 1.15 + breathe, 0.25),
          delta * 10
        );
        this.opponentSword.rotation.set(0.2, -0.4, -0.6);
      }
    }
  }

  animatePlayerSword(delta, time) {
    if (!this.swordRig) return;

    // Follow phone orientation with smooth slerp
    if (this.swordMeshGroup && this.motionEngine) {
      this.swordMeshGroup.quaternion.slerp(this.motionEngine.currentQuaternion, delta * 18);
    }

    const breathe = Math.sin(time * 3) * 0.012;

    if (this.isSlashing) {
      const elapsed = performance.now() - this.slashStartTime;
      const t = elapsed / this.slashDuration;

      if (t < 1.0) {
        const slashArc = Math.sin(t * Math.PI);

        if (this.slashStance === 'top') {
          // Vertical downward cleave
          this.swordRig.position.set(
            this.swordBasePos.x,
            this.swordBasePos.y + 0.35 - slashArc * 0.75,
            this.swordBasePos.z - slashArc * 0.55
          );
          this.swordRig.rotation.x = slashArc * 1.4;
          this.swordRig.rotation.z = 0;
        } else if (this.slashStance === 'left') {
          // Left to right horizontal slash
          this.swordRig.position.set(
            this.swordBasePos.x - 0.5 + slashArc * 1.1,
            this.swordBasePos.y - slashArc * 0.2,
            this.swordBasePos.z - slashArc * 0.45
          );
          this.swordRig.rotation.z = -slashArc * 1.3;
        } else {
          // Right to left horizontal slash
          this.swordRig.position.set(
            this.swordBasePos.x + 0.5 - slashArc * 1.1,
            this.swordBasePos.y - slashArc * 0.2,
            this.swordBasePos.z - slashArc * 0.45
          );
          this.swordRig.rotation.z = slashArc * 1.3;
        }
      } else {
        this.isSlashing = false;
        this.swordRig.position.copy(this.swordBasePos);
        this.swordRig.rotation.set(0, 0, 0);
      }
    } else {
      // Target position based on active Stance and Blocking state
      let targetX = 0.15;
      let targetY = 1.15 + breathe;
      let targetZ = -0.42;
      let rotX = 0;
      let rotZ = 0;

      if (this.isBlocking) {
        // Holding [B]: Tight defensive guard pose!
        targetZ = -0.35;
        this.playerBladeMat.emissiveIntensity = 0.95;

        if (this.playerStance === 'top') {
          targetX = 0.0;
          targetY = 1.35;
          rotX = 0.4;
        } else if (this.playerStance === 'left') {
          targetX = -0.32;
          targetY = 1.2;
          rotZ = 0.55;
        } else {
          targetX = 0.32;
          targetY = 1.2;
          rotZ = -0.55;
        }
      } else {
        this.playerBladeMat.emissiveIntensity = 0.55;

        if (this.playerStance === 'top') {
          targetX = 0.12;
          targetY = 1.22 + breathe;
        } else if (this.playerStance === 'left') {
          targetX = -0.28;
          targetY = 1.08 + breathe;
          rotZ = 0.35;
        } else {
          targetX = 0.32;
          targetY = 1.08 + breathe;
          rotZ = -0.35;
        }
      }

      this.swordRig.position.lerp(new THREE.Vector3(targetX, targetY, targetZ), delta * 15);
      this.swordRig.rotation.x = THREE.MathUtils.lerp(this.swordRig.rotation.x, rotX, delta * 15);
      this.swordRig.rotation.z = THREE.MathUtils.lerp(this.swordRig.rotation.z, rotZ, delta * 15);
    }
  }

  animateSparks(delta) {
    if (!this.sparksActive) return;

    this.sparkTimer += delta;
    if (this.sparkTimer > 0.45) {
      this.sparks.visible = false;
      this.sparksActive = false;
      return;
    }

    const pos = this.sparks.geometry.attributes.position.array;
    for (let i = 0; i < 45; i++) {
      pos[i * 3] += this.sparkVelocities[i * 3] * delta;
      pos[i * 3 + 1] += this.sparkVelocities[i * 3 + 1] * delta;
      pos[i * 3 + 2] += this.sparkVelocities[i * 3 + 2] * delta;

      // Gravity pulls sparks down
      this.sparkVelocities[i * 3 + 1] -= delta * 9.8;
    }

    this.sparks.geometry.attributes.position.needsUpdate = true;
  }

  updateCamera(delta) {
    // Eye-level first-person POV locked onto opponent
    let shakeX = 0;
    let shakeY = 0;

    if (this.cameraShakeTimer > 0) {
      this.cameraShakeTimer -= delta;
      shakeX = (Math.random() - 0.5) * 0.08;
      shakeY = (Math.random() - 0.5) * 0.08;
    }

    this.camera.position.set(shakeX, 1.55 + shakeY, 0.55);
    this.camera.lookAt(0, 1.25, -2.55);
  }

  destroy() {
    window.removeEventListener('keydown', this.keyHandler);
    window.removeEventListener('keyup', this.keyUpHandler);

    if (this.btnListener) {
      this.motionEngine.removeButtonListener(this.btnListener);
    }

    if (this.hudContainer) this.hudContainer.remove();
    const banner = document.getElementById('sword-banner');
    if (banner) banner.remove();

    if (this.sparks) this.group.remove(this.sparks);
    if (this.swordRig) this.group.remove(this.swordRig);
    if (this.opponentGroup) this.group.remove(this.opponentGroup);
    this.scene.remove(this.group);
  }
}
