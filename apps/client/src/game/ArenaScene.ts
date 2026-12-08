import Phaser from 'phaser';
import {
  GAME_CONFIG_DEFAULTS,
  MAPS,
  stepPlayerMovement,
  type GameStateSnapshot,
  type GroundRegion,
  type MapDefinition,
  type MapId,
  type MapObstacle,
  type MascotColorId,
  type MascotType,
  type PlayerInputPayload,
  type PlayerSnapshot,
} from '@barf-pani/shared';
import { drawMascotOnCanvas } from './MascotArt';

interface BufferedInput {
  seq: number;
  dx: number;
  dy: number;
  dtSec: number;
}

interface PlayerVisual {
  container: Phaser.GameObjects.Container;
  sprite: Phaser.GameObjects.Image;
  ring: Phaser.GameObjects.Arc;
  nameText: Phaser.GameObjects.Text;
  roleTag: Phaser.GameObjects.Text;
  statusText: Phaser.GameObjects.Text;
  targetX: number;
  targetY: number;
  vx: number;
  vy: number;
  lastSnapshotAt: number;
  lastTextureKey: string;
}

export interface ArenaBridge {
  localUserId: string;
  initialMapId: MapId;
  initialSnapshot: GameStateSnapshot | null;
  getJoystickVector: () => { dx: number; dy: number };
  onSendInput: (input: PlayerInputPayload) => void;
  onPauseRequest: () => void;
}

export class ArenaScene extends Phaser.Scene {
  private bridge!: ArenaBridge;
  private map!: MapDefinition;
  private visuals = new Map<string, PlayerVisual>();
  private snapshotPlayers = new Map<string, PlayerSnapshot>();
  private latestSnapshot: GameStateSnapshot | null = null;

  private keys?: {
    w: Phaser.Input.Keyboard.Key;
    a: Phaser.Input.Keyboard.Key;
    s: Phaser.Input.Keyboard.Key;
    d: Phaser.Input.Keyboard.Key;
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
    esc: Phaser.Input.Keyboard.Key;
  };

  private inputSeq = 0;
  private pendingInputs: BufferedInput[] = [];
  private localPredX = 0;
  private localPredY = 0;
  private localInitialized = false;
  private lastInputSendAt = 0;
  private lastSentDx = 0;
  private lastSentDy = 0;
  private lastSentZero = true;
  private animClock = 0;
  private sceneReady = false;

  constructor(bridge: ArenaBridge) {
    super({ key: 'ArenaScene' });
    this.bridge = bridge;
    this.latestSnapshot = bridge.initialSnapshot;
    this.map = MAPS[bridge.initialMapId] ?? MAPS.mohalla_playground;
  }

  create(): void {
    this.sceneReady = true;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.sceneReady = false;
    });
    this.events.once(Phaser.Scenes.Events.DESTROY, () => {
      this.sceneReady = false;
    });

    this.drawArenaMap(this.map);
    this.ensureParticleTexture();

    this.cameras.main.setBounds(0, 0, this.map.dimensions.width, this.map.dimensions.height);
    this.cameras.main.setBackgroundColor(this.map.theme.borderColor);
    this.updateResponsiveZoom(this.scale.width);
    this.scale.on('resize', (gameSize: Phaser.Structs.Size) => {
      if (this.sceneReady) this.updateResponsiveZoom(gameSize.width);
    });

    if (this.input.keyboard) {
      this.keys = {
        w: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
        a: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
        s: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
        d: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D),
        up: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
        down: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN),
        left: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
        right: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
        esc: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC),
      };
      this.keys.esc.on('down', () => this.bridge.onPauseRequest());
    }

    if (this.latestSnapshot) {
      this.syncPlayersFromSnapshot(this.latestSnapshot);
    }
  }

  private getLocalMoveSpeed(team: 'barf' | 'pani'): number {
    const boost = this.latestSnapshot?.speedBoost;
    const mult = team === 'barf' ? (boost?.barfMultiplier ?? 1) : (boost?.paniMultiplier ?? 1);
    return GAME_CONFIG_DEFAULTS.MOVE_SPEED * mult;
  }

  private updateResponsiveZoom(viewWidth: number): void {
    const zoom = viewWidth < 520 ? 0.78 : viewWidth < 860 ? 0.9 : 1;
    this.cameras.main.setZoom(zoom);
  }

  applySnapshot(snapshot: GameStateSnapshot): void {
    this.latestSnapshot = snapshot;
    if (!this.sceneReady || !this.sys || !this.scene?.isActive()) return;
    this.syncPlayersFromSnapshot(snapshot);
  }

  private syncPlayersFromSnapshot(snapshot: GameStateSnapshot): void {
    const now = performance.now();
    this.snapshotPlayers.clear();
    for (const player of snapshot.players) {
      this.snapshotPlayers.set(player.userId, player);
      let visual = this.visuals.get(player.userId);
      if (!visual) {
        visual = this.createPlayerVisual(player, now);
        this.visuals.set(player.userId, visual);
      }

      if (player.userId === this.bridge.localUserId) {
        this.reconcileLocalPlayer(player, visual);
      } else {
        visual.targetX = player.x;
        visual.targetY = player.y;
        visual.vx = player.vx;
        visual.vy = player.vy;
        visual.lastSnapshotAt = now;
      }

      this.updatePlayerVisualAppearance(player, visual);
    }

    for (const [id, visual] of this.visuals.entries()) {
      if (!this.snapshotPlayers.has(id)) {
        visual.container.destroy();
        this.visuals.delete(id);
      }
    }
  }

  triggerFreezeEffect(x: number, y: number): void {
    if (!this.sceneReady || !this.sys || !this.scene?.isActive()) return;
    const emitter = this.add.particles(x, y, 'particle-dot', {
      speed: { min: 45, max: 140 },
      scale: { start: 1.1, end: 0 },
      lifespan: 450,
      tint: [0xbae6fd, 0x38bdf8, 0xffffff],
      quantity: 16,
      emitting: false,
    });
    emitter.explode(16);
    this.time.delayedCall(600, () => emitter.destroy());
  }

  triggerRescueEffect(x: number, y: number): void {
    if (!this.sceneReady || !this.sys || !this.scene?.isActive()) return;
    const emitter = this.add.particles(x, y, 'particle-dot', {
      speed: { min: 55, max: 150 },
      scale: { start: 1.2, end: 0 },
      lifespan: 480,
      tint: [0x22d3ee, 0x3b82f6, 0xecfeff],
      quantity: 18,
      emitting: false,
    });
    emitter.explode(18);
    this.time.delayedCall(600, () => emitter.destroy());
  }

  update(_time: number, deltaMs: number): void {
    const dtSec = Math.min(0.05, Math.max(0.001, deltaMs / 1000));
    this.animClock += dtSec;
    const now = performance.now();

    const localSnapshot = this.snapshotPlayers.get(this.bridge.localUserId);
    let inputVec = { dx: 0, dy: 0 };

    if (localSnapshot && (localSnapshot.state === 'chaser' || localSnapshot.state === 'running')) {
      inputVec = this.readCombinedInput();
      const moving = inputVec.dx !== 0 || inputVec.dy !== 0;

      if (moving) {
        const moveSpeed = this.getLocalMoveSpeed(localSnapshot.team);
        const moved = stepPlayerMovement(
          this.localPredX,
          this.localPredY,
          inputVec.dx,
          inputVec.dy,
          dtSec,
          moveSpeed,
          this.map,
        );
        this.localPredX = moved.x;
        this.localPredY = moved.y;

        const dirChanged =
          this.lastSentZero ||
          Math.hypot(inputVec.dx - this.lastSentDx, inputVec.dy - this.lastSentDy) > 0.04;
        if (dirChanged || now - this.lastInputSendAt >= 50) {
          this.inputSeq += 1;
          const seq = this.inputSeq;
          this.bridge.onSendInput({
            seq,
            dx: inputVec.dx,
            dy: inputVec.dy,
            dtMs: Math.min(200, deltaMs),
            clientTime: Date.now(),
          });
          this.pendingInputs.push({ seq, dx: inputVec.dx, dy: inputVec.dy, dtSec });
          if (this.pendingInputs.length > 60) {
            this.pendingInputs.splice(0, this.pendingInputs.length - 60);
          }
          this.lastInputSendAt = now;
          this.lastSentDx = inputVec.dx;
          this.lastSentDy = inputVec.dy;
          this.lastSentZero = false;
        }
      } else if (!this.lastSentZero) {
        this.inputSeq += 1;
        this.bridge.onSendInput({
          seq: this.inputSeq,
          dx: 0,
          dy: 0,
          dtMs: Math.min(200, deltaMs),
          clientTime: Date.now(),
        });
        this.lastInputSendAt = now;
        this.lastSentDx = 0;
        this.lastSentDy = 0;
        this.lastSentZero = true;
      }
    }

    const localAlpha = 1 - Math.exp(-26 * dtSec);
    const remoteAlpha = 1 - Math.exp(-15 * dtSec);

    // Frame-rate-independent smooth sprite movement & remote velocity extrapolation
    for (const [userId, visual] of this.visuals.entries()) {
      const snapPlayer = this.snapshotPlayers.get(userId);
      if (userId === this.bridge.localUserId && this.localInitialized) {
        visual.container.x += (this.localPredX - visual.container.x) * localAlpha;
        visual.container.y += (this.localPredY - visual.container.y) * localAlpha;
      } else {
        const leadSec = Math.min(0.075, Math.max(0, (now - visual.lastSnapshotAt) / 1000));
        const goalX = visual.targetX + visual.vx * leadSec;
        const goalY = visual.targetY + visual.vy * leadSec;
        visual.container.x += (goalX - visual.container.x) * remoteAlpha;
        visual.container.y += (goalY - visual.container.y) * remoteAlpha;
      }

      if (snapPlayer) {
        const localMoving =
          userId === this.bridge.localUserId && (inputVec.dx !== 0 || inputVec.dy !== 0);
        const strideFrame =
          snapPlayer.state === 'frozen'
            ? 0
            : Math.hypot(snapPlayer.vx, snapPlayer.vy) > 10 || localMoving
              ? Math.floor(this.animClock * 9) % 2
              : 0;
        const texKey = this.ensureMascotTexture(
          snapPlayer.team,
          snapPlayer.color,
          snapPlayer.state === 'frozen'
            ? 'frozen'
            : snapPlayer.team === 'barf'
              ? 'chasing'
              : 'running',
          strideFrame,
        );
        if (visual.lastTextureKey !== texKey) {
          visual.sprite.setTexture(texKey);
          visual.lastTextureKey = texKey;
        }
        if (localMoving && inputVec.dx !== 0) {
          visual.sprite.setFlipX(inputVec.dx < 0);
        }
      }
    }
  }

  private reconcileLocalPlayer(player: PlayerSnapshot, visual: PlayerVisual): void {
    if (!this.localInitialized) {
      this.localPredX = player.x;
      this.localPredY = player.y;
      visual.container.setPosition(player.x, player.y);
      this.cameras.main.startFollow(visual.container, true, 0.24, 0.24);
      this.localInitialized = true;
      return;
    }

    if (player.state === 'frozen' || player.state === 'finished' || player.state === 'disconnected') {
      this.pendingInputs = [];
      this.localPredX = player.x;
      this.localPredY = player.y;
      return;
    }

    this.pendingInputs = this.pendingInputs.filter(
      (item) => item.seq > player.lastProcessedInputSeq,
    );

    let rx = player.x;
    let ry = player.y;
    const moveSpeed = this.getLocalMoveSpeed(player.team);
    for (const pending of this.pendingInputs) {
      const stepped = stepPlayerMovement(
        rx,
        ry,
        pending.dx,
        pending.dy,
        pending.dtSec,
        moveSpeed,
        this.map,
      );
      rx = stepped.x;
      ry = stepped.y;
    }

    const drift = Math.hypot(rx - this.localPredX, ry - this.localPredY);
    if (drift > 75) {
      this.localPredX = rx;
      this.localPredY = ry;
    } else if (drift > 8) {
      this.localPredX = Phaser.Math.Linear(this.localPredX, rx, 0.18);
      this.localPredY = Phaser.Math.Linear(this.localPredY, ry, 0.18);
    }
  }

  private readCombinedInput(): { dx: number; dy: number } {
    let dx = 0;
    let dy = 0;
    if (this.keys) {
      if (this.keys.a.isDown || this.keys.left.isDown) dx -= 1;
      if (this.keys.d.isDown || this.keys.right.isDown) dx += 1;
      if (this.keys.w.isDown || this.keys.up.isDown) dy -= 1;
      if (this.keys.s.isDown || this.keys.down.isDown) dy += 1;
    }
    if (dx === 0 && dy === 0) {
      const joy = this.bridge.getJoystickVector();
      dx = joy.dx;
      dy = joy.dy;
    }
    return { dx, dy };
  }

  private createPlayerVisual(player: PlayerSnapshot, now: number): PlayerVisual {
    const texKey = this.ensureMascotTexture(player.team, player.color, 'idle', 0);
    const isLocal = player.userId === this.bridge.localUserId;

    const ring = this.add.circle(
      0,
      10,
      20,
      player.team === 'barf' ? 0xef4444 : 0x38bdf8,
      isLocal ? 0.35 : 0.16,
    );
    ring.setStrokeStyle(isLocal ? 3 : 2, player.team === 'barf' ? 0xfca5a5 : 0x7dd3fc);

    const sprite = this.add.image(0, -4, texKey).setDisplaySize(56, 56);
    const roleIcon = player.team === 'barf' ? '❄ BARF' : '💧 PANI';
    const roleTag = this.add
      .text(0, -40, roleIcon, {
        fontSize: '10px',
        fontStyle: 'bold',
        color: player.team === 'barf' ? '#FECACA' : '#BAE6FD',
        backgroundColor: 'rgba(15, 23, 42, 0.8)',
        padding: { x: 4, y: 1 },
      })
      .setOrigin(0.5);

    const nameText = this.add
      .text(0, 30, isLocal ? `${player.username} (You)` : player.username, {
        fontSize: '11px',
        fontStyle: isLocal ? 'bold' : 'normal',
        color: isLocal ? '#FDE047' : '#F8FAFC',
        backgroundColor: 'rgba(15, 23, 42, 0.75)',
        padding: { x: 5, y: 2 },
      })
      .setOrigin(0.5);

    const statusText = this.add
      .text(0, -54, '', {
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#E0F2FE',
      })
      .setOrigin(0.5);

    const container = this.add.container(player.x, player.y, [
      ring,
      sprite,
      roleTag,
      nameText,
      statusText,
    ]);
    container.setDepth(isLocal ? 20 : 10);

    return {
      container,
      sprite,
      ring,
      nameText,
      roleTag,
      statusText,
      targetX: player.x,
      targetY: player.y,
      vx: player.vx,
      vy: player.vy,
      lastSnapshotAt: now,
      lastTextureKey: texKey,
    };
  }

  private updatePlayerVisualAppearance(player: PlayerSnapshot, visual: PlayerVisual): void {
    visual.sprite.setFlipX(player.facing === 'left');
    visual.container.setAlpha(player.connected ? 1 : 0.45);

    if (player.state === 'frozen') {
      visual.statusText.setText('FROZEN');
      visual.statusText.setColor('#7DD3FC');
      visual.ring.setStrokeStyle(3, 0x38bdf8);
    } else if (!player.connected) {
      visual.statusText.setText('RECONNECTING...');
      visual.statusText.setColor('#FCD34D');
    } else if (Date.now() < player.rescueImmunityUntil) {
      visual.statusText.setText('SHIELD');
      visual.statusText.setColor('#4ADE80');
    } else {
      visual.statusText.setText('');
      visual.ring.setStrokeStyle(
        player.userId === this.bridge.localUserId ? 3 : 2,
        player.team === 'barf' ? 0xfca5a5 : 0x7dd3fc,
      );
    }
  }

  private ensureMascotTexture(
    mascot: MascotType,
    color: MascotColorId,
    pose: 'idle' | 'running' | 'chasing' | 'frozen',
    frame: number,
  ): string {
    const key = `mascot_${mascot}_${color}_${pose}_${frame}`;
    if (this.textures.exists(key)) return key;

    const canvasTex = this.textures.createCanvas(key, 96, 96);
    if (!canvasTex) return key;
    const ctx = canvasTex.getContext();
    drawMascotOnCanvas(ctx, 96, 96, {
      mascot,
      color,
      state: pose,
      facing: 'right',
      phase: frame === 0 ? 0.1 : 0.6,
    });
    canvasTex.refresh();
    return key;
  }

  private ensureParticleTexture(): void {
    if (this.textures.exists('particle-dot')) return;
    const g = this.add.graphics();
    g.fillStyle(0xffffff, 1);
    g.fillCircle(6, 6, 6);
    g.generateTexture('particle-dot', 12, 12);
    g.destroy();
  }

  private drawArenaMap(map: MapDefinition): void {
    const g = this.add.graphics();
    const { width, height } = map.dimensions;

    // Ground base
    g.fillStyle(Phaser.Display.Color.HexStringToColor(map.theme.groundColor).color, 1);
    g.fillRect(0, 0, width, height);

    // Subtle ground tile grid
    g.lineStyle(1, Phaser.Display.Color.HexStringToColor(map.theme.gridColor).color, 0.3);
    for (let x = 0; x <= width; x += 80) {
      g.lineBetween(x, 0, x, height);
    }
    for (let y = 0; y <= height; y += 80) {
      g.lineBetween(0, y, width, y);
    }

    // Specialized Ground Regions (roads, sidewalks, crosswalks, dirt trails, rivers, plazas, ice)
    for (const region of map.groundRegions) {
      this.drawGroundRegion(g, region);
    }

    // Ambient ground decorations
    for (const dec of map.decorations) {
      g.fillStyle(Phaser.Display.Color.HexStringToColor(dec.color).color, 0.55);
      g.fillCircle(dec.x, dec.y, dec.radius);
      if (dec.kind === 'flowerbed') {
        g.fillStyle(0xfef08a, 0.85);
        g.fillCircle(dec.x - 24, dec.y - 12, 7);
        g.fillCircle(dec.x + 26, dec.y + 16, 7);
        g.fillStyle(0xf43f5e, 0.85);
        g.fillCircle(dec.x + 18, dec.y - 22, 6);
        g.fillCircle(dec.x - 16, dec.y + 24, 6);
      }
    }

    // Arena boundary frame
    g.lineStyle(14, Phaser.Display.Color.HexStringToColor(map.theme.borderColor).color, 1);
    g.strokeRect(7, 7, width - 14, height - 14);

    // Obstacles
    for (const obs of map.obstacles) {
      this.drawObstacle(g, obs, map.groundStyle);
    }

    // Bake static map vector commands into a single GPU texture for 60fps mobile/web rendering
    if (this.textures.exists('arena-map-baked')) {
      this.textures.remove('arena-map-baked');
    }
    g.generateTexture('arena-map-baked', width, height);
    g.destroy();
    this.add.image(0, 0, 'arena-map-baked').setOrigin(0, 0).setDepth(0);
  }

  private drawGroundRegion(g: Phaser.GameObjects.Graphics, r: GroundRegion): void {
    switch (r.kind) {
      case 'sidewalk': {
        g.fillStyle(0x94a3b8, 1);
        g.fillRect(r.x, r.y, r.width, r.height);
        g.lineStyle(2, 0xcbd5e1, 0.45);
        for (let x = r.x; x <= r.x + r.width; x += 70) {
          g.lineBetween(x, r.y, x, r.y + r.height);
        }
        for (let y = r.y; y <= r.y + r.height; y += 70) {
          g.lineBetween(r.x, y, r.x + r.width, y);
        }
        g.lineStyle(6, 0xe2e8f0, 0.9);
        g.strokeRect(r.x + 3, r.y + 3, r.width - 6, r.height - 6);
        break;
      }
      case 'asphalt_h': {
        g.fillStyle(0x1e293b, 1);
        g.fillRect(r.x, r.y, r.width, r.height);
        g.lineStyle(2, 0x94a3b8, 0.7);
        g.lineBetween(r.x, r.y + 6, r.x + r.width, r.y + 6);
        g.lineBetween(r.x, r.y + r.height - 6, r.x + r.width, r.y + r.height - 6);
        const midY = r.y + r.height / 2;
        const vRoads = this.map.groundRegions.filter((gr) => gr.kind === 'asphalt_v');
        g.fillStyle(0xfacc15, 0.95);
        for (let x = r.x + 14; x < r.x + r.width - 28; x += 48) {
          const inIntersection = vRoads.some((vr) => x + 28 > vr.x && x < vr.x + vr.width);
          if (inIntersection) continue;
          g.fillRect(x, midY - 2.5, 26, 5);
        }
        break;
      }
      case 'asphalt_v': {
        g.fillStyle(0x1e293b, 1);
        g.fillRect(r.x, r.y, r.width, r.height);
        g.lineStyle(2, 0x94a3b8, 0.7);
        g.lineBetween(r.x + 6, r.y, r.x + 6, r.y + r.height);
        g.lineBetween(r.x + r.width - 6, r.y, r.x + r.width - 6, r.y + r.height);
        const midX = r.x + r.width / 2;
        const hRoads = this.map.groundRegions.filter((gr) => gr.kind === 'asphalt_h');
        g.fillStyle(0xfacc15, 0.95);
        for (let y = r.y + 14; y < r.y + r.height - 28; y += 48) {
          const inIntersection = hRoads.some((hr) => y + 28 > hr.y && y < hr.y + hr.height);
          if (inIntersection) continue;
          g.fillRect(midX - 2.5, y, 5, 26);
        }
        // Manhole covers along road center
        for (const frac of [0.3, 0.7]) {
          const my = r.y + r.height * frac;
          g.fillStyle(0x475569, 1);
          g.fillCircle(midX, my, 9);
          g.lineStyle(1.5, 0x64748b, 1);
          g.strokeCircle(midX, my, 9);
        }
        break;
      }
      case 'crosswalk_h': {
        g.fillStyle(0xf8fafc, 0.92);
        for (let x = r.x + 10; x < r.x + r.width - 12; x += 28) {
          g.fillRect(x, r.y, 15, r.height);
        }
        break;
      }
      case 'crosswalk_v': {
        g.fillStyle(0xf8fafc, 0.92);
        for (let y = r.y + 10; y < r.y + r.height - 12; y += 28) {
          g.fillRect(r.x, y, r.width, 15);
        }
        break;
      }
      case 'dirt_path': {
        g.fillStyle(0x78350f, 0.35);
        g.fillRoundedRect(r.x - 4, r.y - 4, r.width + 8, r.height + 8, 30);
        g.fillStyle(0xb45309, 0.72);
        g.fillRoundedRect(r.x, r.y, r.width, r.height, 28);
        g.fillStyle(0xd97706, 0.55);
        g.fillRoundedRect(r.x + 12, r.y + 10, r.width - 24, r.height - 24, 20);
        break;
      }
      case 'river': {
        // Recessed 3D riverbank
        g.fillStyle(0x3f6212, 0.85);
        g.fillRect(r.x - 6, r.y, r.width + 12, r.height);
        g.fillStyle(0x0369a1, 0.95);
        g.fillRect(r.x, r.y, r.width, r.height);
        g.fillStyle(0x0284c7, 0.85);
        g.fillRect(r.x + 10, r.y, r.width - 20, r.height);
        g.fillStyle(0x38bdf8, 0.55);
        g.fillRect(r.x + 24, r.y, r.width - 48, r.height);
        g.lineStyle(3, 0xe0f2fe, 0.55);
        for (let y = r.y + 26; y < r.y + r.height; y += 78) {
          g.lineBetween(r.x + 24, y, r.x + r.width - 24, y + 16);
        }
        break;
      }
      case 'bridge': {
        // 3D cast shadow onto water
        g.fillStyle(0x020617, 0.35);
        g.fillRoundedRect(r.x + 6, r.y + 12, r.width, r.height, 8);
        // Extruded wooden bridge deck
        g.fillStyle(0x451a03, 1);
        g.fillRoundedRect(r.x, r.y + 6, r.width, r.height, 8);
        g.fillStyle(0x92400e, 1);
        g.fillRoundedRect(r.x, r.y, r.width, r.height, 8);
        g.lineStyle(3, 0x78350f, 1);
        for (let y = r.y + 14; y < r.y + r.height - 8; y += 20) {
          g.lineBetween(r.x + 6, y, r.x + r.width - 6, y);
        }
        // 3D top & bottom guardrails
        g.fillStyle(0xb45309, 1);
        g.fillRoundedRect(r.x, r.y - 2, r.width, 12, 4);
        g.fillRoundedRect(r.x, r.y + r.height - 10, r.width, 12, 4);
        break;
      }
      case 'cobble': {
        g.fillStyle(0x78716c, 0.45);
        g.fillRoundedRect(r.x + 4, r.y + 6, r.width, r.height, 24);
        g.fillStyle(0xd6d3d1, 0.85);
        g.fillRoundedRect(r.x, r.y, r.width, r.height, 24);
        g.lineStyle(3, 0xf5f5f4, 0.65);
        g.strokeRoundedRect(r.x + 2, r.y + 2, r.width - 4, r.height - 4, 22);
        break;
      }
      case 'plaza': {
        // 3D raised terrace bevel
        g.fillStyle(0xb45309, 0.45);
        g.fillRoundedRect(r.x + 6, r.y + 8, r.width, r.height, 44);
        g.fillStyle(0xfef3c7, 0.94);
        g.fillRoundedRect(r.x, r.y, r.width, r.height, 44);
        g.lineStyle(6, 0xf59e0b, 0.75);
        g.strokeRoundedRect(r.x + 10, r.y + 10, r.width - 20, r.height - 20, 38);
        g.lineStyle(2, 0xffffff, 0.6);
        g.strokeRoundedRect(r.x + 4, r.y + 4, r.width - 8, r.height - 8, 42);
        break;
      }
      case 'ice_sheet': {
        // 3D glossy glacier slab
        g.fillStyle(0x0284c7, 0.3);
        g.fillRoundedRect(r.x + 5, r.y + 7, r.width, r.height, 48);
        g.fillStyle(0xbae6fd, 0.88);
        g.fillRoundedRect(r.x, r.y, r.width, r.height, 48);
        g.fillStyle(0xe0f2fe, 0.45);
        g.fillRoundedRect(r.x + 24, r.y + 20, r.width * 0.65, r.height * 0.45, 36);
        g.lineStyle(3, 0xf0f9ff, 0.95);
        g.strokeRoundedRect(r.x, r.y, r.width, r.height, 48);
        g.lineStyle(3, 0xffffff, 0.65);
        g.lineBetween(r.x + 90, r.y + 120, r.x + 260, r.y + 240);
        g.lineBetween(r.x + 540, r.y + 420, r.x + 710, r.y + 580);
        break;
      }
    }
  }

  private drawObstacle(
    g: Phaser.GameObjects.Graphics,
    obs: MapObstacle,
    groundStyle: MapDefinition['groundStyle'],
  ): void {
    // Grounded 3D cast shadow
    g.fillStyle(0x020617, 0.28);
    g.fillRoundedRect(obs.x + 8, obs.y + 12, obs.width, obs.height, 14);

    switch (obs.kind) {
      case 'city_block': {
        this.drawCityBlock(g, obs);
        break;
      }
      case 'house': {
        this.drawDetailedRoofHouse(g, obs.x, obs.y, obs.width, obs.height, 0xc2410c, obs.label);
        break;
      }
      case 'car': {
        const bodyColor = obs.color
          ? Phaser.Display.Color.HexStringToColor(obs.color).color
          : 0xef4444;
        const horizontal = obs.width >= obs.height;
        // Wheels
        g.fillStyle(0x0f172a, 1);
        if (horizontal) {
          g.fillRoundedRect(obs.x + 14, obs.y - 4, 28, 10, 3);
          g.fillRoundedRect(obs.x + obs.width - 42, obs.y - 4, 28, 10, 3);
          g.fillRoundedRect(obs.x + 14, obs.y + obs.height - 6, 28, 10, 3);
          g.fillRoundedRect(obs.x + obs.width - 42, obs.y + obs.height - 6, 28, 10, 3);
        } else {
          g.fillRoundedRect(obs.x - 4, obs.y + 14, 10, 28, 3);
          g.fillRoundedRect(obs.x - 4, obs.y + obs.height - 42, 10, 28, 3);
          g.fillRoundedRect(obs.x + obs.width - 6, obs.y + 14, 10, 28, 3);
          g.fillRoundedRect(obs.x + obs.width - 6, obs.y + obs.height - 42, 10, 28, 3);
        }
        // 3D lower chassis extrusion + upper body + windshield gloss
        g.fillStyle(0x0f172a, 0.65);
        g.fillRoundedRect(obs.x, obs.y + 5, obs.width, obs.height, 14);
        g.fillStyle(bodyColor, 1);
        g.fillRoundedRect(obs.x, obs.y, obs.width, obs.height - 4, 14);
        g.fillStyle(0x0f172a, 0.8);
        g.fillRoundedRect(obs.x + 14, obs.y + 10, obs.width - 28, obs.height - 26, 8);
        g.fillStyle(bodyColor, 0.95);
        g.fillRoundedRect(obs.x + 24, obs.y + 14, obs.width - 48, obs.height - 34, 6);
        g.fillStyle(0xffffff, 0.28);
        g.fillRoundedRect(obs.x + 28, obs.y + 16, (obs.width - 56) * 0.7, 6, 3);
        g.lineStyle(2, 0xf8fafc, 0.5);
        g.strokeRoundedRect(obs.x, obs.y, obs.width, obs.height - 4, 14);
        break;
      }
      case 'bus_stop': {
        g.fillStyle(0x1e3a8a, 1);
        g.fillRoundedRect(obs.x, obs.y + 6, obs.width, obs.height, 10);
        g.fillStyle(0x2563eb, 1);
        g.fillRoundedRect(obs.x, obs.y, obs.width, obs.height - 4, 10);
        g.fillStyle(0x93c5fd, 0.85);
        g.fillRoundedRect(obs.x + 8, obs.y + 6, obs.width - 16, obs.height - 26, 6);
        g.lineStyle(3, 0xeff6ff, 0.9);
        g.strokeRoundedRect(obs.x, obs.y, obs.width, obs.height - 4, 10);
        break;
      }
      case 'stall': {
        g.fillStyle(0xb45309, 1);
        g.fillRoundedRect(obs.x, obs.y + 6, obs.width, obs.height, 10);
        g.fillStyle(0xfef3c7, 1);
        g.fillRoundedRect(obs.x, obs.y, obs.width, obs.height - 4, 10);
        const stripeW = obs.width / 4;
        for (let i = 0; i < 4; i++) {
          g.fillStyle(i % 2 === 0 ? 0xe11d48 : 0xf8fafc, 1);
          g.fillRect(obs.x + i * stripeW, obs.y, stripeW, 24);
        }
        g.lineStyle(2, 0x78350f, 1);
        g.strokeRoundedRect(obs.x, obs.y, obs.width, obs.height - 4, 10);
        break;
      }
      case 'lamp': {
        const lx = obs.x + obs.width / 2;
        const ly = obs.y + obs.height / 2;
        g.fillStyle(0xfef08a, 0.34);
        g.fillCircle(lx, ly, obs.width * 1.15);
        g.fillStyle(0x1e293b, 1);
        g.fillCircle(lx, ly + 4, obs.width * 0.42);
        g.fillStyle(0x475569, 1);
        g.fillCircle(lx, ly, obs.width * 0.38);
        g.fillStyle(0xfde047, 1);
        g.fillCircle(lx, ly - 2, obs.width * 0.25);
        break;
      }
      case 'temple': {
        // 3D 3-tier stepped pyramid with sunlit top-left bevels & golden shrine
        g.fillStyle(0x44403c, 1);
        g.fillRoundedRect(obs.x, obs.y + 8, obs.width, obs.height, 8);
        g.fillStyle(0x78716c, 1);
        g.fillRoundedRect(obs.x, obs.y, obs.width, obs.height - 4, 8);
        g.fillStyle(0x57534e, 1);
        g.fillRoundedRect(obs.x + 16, obs.y + 20, obs.width - 32, obs.height - 32, 6);
        g.fillStyle(0xa8a29e, 1);
        g.fillRoundedRect(obs.x + 16, obs.y + 14, obs.width - 32, obs.height - 34, 6);
        g.fillStyle(0xd6d3d1, 1);
        g.fillRoundedRect(obs.x + 36, obs.y + 30, obs.width - 72, obs.height - 64, 4);
        g.fillStyle(0xfbbf24, 0.95);
        g.fillCircle(obs.x + obs.width / 2, obs.y + obs.height / 2 - 2, 12);
        g.lineStyle(3, 0x44403c, 1);
        g.strokeRoundedRect(obs.x, obs.y, obs.width, obs.height - 4, 8);
        break;
      }
      case 'boulder': {
        // 3D faceted rock mass
        g.fillStyle(0x334155, 1);
        g.fillRoundedRect(obs.x, obs.y + 6, obs.width, obs.height, 28);
        g.fillStyle(0x64748b, 1);
        g.fillRoundedRect(obs.x, obs.y, obs.width, obs.height - 4, 28);
        g.fillStyle(0x94a3b8, 0.9);
        g.fillRoundedRect(obs.x + 10, obs.y + 8, obs.width * 0.56, obs.height * 0.48, 18);
        g.fillStyle(0xe2e8f0, 0.45);
        g.fillRoundedRect(obs.x + 14, obs.y + 10, obs.width * 0.28, obs.height * 0.22, 10);
        g.lineStyle(3, 0x1e293b, 1);
        g.strokeRoundedRect(obs.x, obs.y, obs.width, obs.height - 4, 28);
        break;
      }
      case 'log': {
        // 3D cylindrical wooden log
        g.fillStyle(0x451a03, 1);
        g.fillRoundedRect(obs.x, obs.y + 6, obs.width, obs.height, 14);
        g.fillStyle(0x78350f, 1);
        g.fillRoundedRect(obs.x, obs.y, obs.width, obs.height - 4, 14);
        g.fillStyle(0x92400e, 1);
        g.fillRoundedRect(obs.x + 6, obs.y + 4, obs.width - 12, obs.height * 0.45, 8);
        g.lineStyle(2, 0x451a03, 1);
        g.strokeRoundedRect(obs.x, obs.y, obs.width, obs.height - 4, 14);
        g.fillStyle(0xd97706, 1);
        g.fillCircle(obs.x + 14, obs.y + obs.height / 2 - 2, obs.height * 0.32);
        g.fillStyle(0xfef3c7, 0.5);
        g.fillCircle(obs.x + 14, obs.y + obs.height / 2 - 2, obs.height * 0.14);
        break;
      }
      case 'bush': {
        const bx = obs.x + obs.width / 2;
        const by = obs.y + obs.height / 2;
        g.fillStyle(0x14532d, 1);
        g.fillCircle(bx - 16, by + 4, obs.height * 0.42);
        g.fillCircle(bx + 16, by + 4, obs.height * 0.42);
        g.fillStyle(0x15803d, 1);
        g.fillCircle(bx - 16, by, obs.height * 0.42);
        g.fillCircle(bx + 16, by, obs.height * 0.42);
        g.fillStyle(0x22c55e, 1);
        g.fillCircle(bx, by - 7, obs.height * 0.45);
        g.fillStyle(0x86efac, 0.65);
        g.fillCircle(bx - 8, by - 14, obs.height * 0.2);
        break;
      }
      case 'tree': {
        const tx = obs.x + obs.width / 2;
        const ty = obs.y + obs.height / 2;
        // 3D trunk base + multi-tiered sunlit foliage canopy
        g.fillStyle(0x78350f, 1);
        g.fillCircle(tx, ty + obs.height * 0.22, obs.width * 0.16);
        g.fillStyle(0x14532d, 1);
        g.fillCircle(tx, ty + 4, obs.width * 0.48);
        g.fillStyle(0x15803d, 1);
        g.fillCircle(tx, ty - 2, obs.width * 0.45);
        g.fillStyle(0x16a34a, 1);
        g.fillCircle(tx - obs.width * 0.05, ty - 8, obs.width * 0.36);
        g.fillStyle(0x4ade80, 0.85);
        g.fillCircle(tx - obs.width * 0.12, ty - 14, obs.width * 0.2);
        break;
      }
      case 'wall': {
        if (groundStyle === 'street') {
          g.fillStyle(0x475569, 1);
          g.fillRect(obs.x, obs.y + 6, obs.width, obs.height);
          g.fillStyle(0x94a3b8, 1);
          g.fillRect(obs.x, obs.y, obs.width, obs.height - 6);
          g.lineStyle(2, 0xe2e8f0, 0.85);
          g.strokeRect(obs.x, obs.y, obs.width, obs.height - 6);
        } else {
          g.fillStyle(0x78350f, 1);
          g.fillRoundedRect(obs.x, obs.y + 7, obs.width, obs.height, 6);
          g.fillStyle(0xb45309, 1);
          g.fillRoundedRect(obs.x, obs.y, obs.width, obs.height - 6, 6);
          g.fillStyle(0xd97706, 0.6);
          g.fillRoundedRect(obs.x + 4, obs.y + 3, obs.width - 8, Math.max(4, obs.height * 0.35), 4);
          g.lineStyle(2, 0x451a03, 1);
          g.strokeRoundedRect(obs.x, obs.y, obs.width, obs.height - 6, 6);
        }
        break;
      }
      case 'carousel': {
        const cx = obs.x + obs.width / 2;
        const cy = obs.y + obs.height / 2;
        g.fillStyle(0xb45309, 1);
        g.fillCircle(cx, cy + 7, obs.width / 2);
        g.fillStyle(0xfbbf24, 1);
        g.fillCircle(cx, cy, obs.width / 2);
        g.fillStyle(0xef4444, 1);
        g.fillCircle(cx, cy - 3, obs.width * 0.38);
        g.fillStyle(0x3b82f6, 1);
        g.fillCircle(cx, cy - 6, obs.width * 0.24);
        g.fillStyle(0xfef08a, 1);
        g.fillCircle(cx, cy - 8, obs.width * 0.1);
        g.lineStyle(4, 0xfef08a, 1);
        g.strokeCircle(cx, cy, obs.width / 2);
        break;
      }
      case 'fountain': {
        const fx = obs.x + obs.width / 2;
        const fy = obs.y + obs.height / 2;
        g.fillStyle(0x475569, 1);
        g.fillCircle(fx, fy + 6, obs.width / 2);
        g.fillStyle(0x94a3b8, 1);
        g.fillCircle(fx, fy, obs.width / 2);
        g.fillStyle(0x0284c7, 1);
        g.fillCircle(fx, fy - 2, obs.width * 0.4);
        g.fillStyle(0x38bdf8, 1);
        g.fillCircle(fx, fy - 4, obs.width * 0.34);
        g.fillStyle(0xe0f2fe, 0.9);
        g.fillCircle(fx, fy - 6, obs.width * 0.14);
        break;
      }
      case 'slide': {
        g.fillStyle(0x9d174d, 1);
        g.fillRoundedRect(obs.x, obs.y + 7, obs.width, obs.height, 14);
        g.fillStyle(0xec4899, 1);
        g.fillRoundedRect(obs.x, obs.y, obs.width, obs.height - 5, 14);
        g.fillStyle(0xfde047, 1);
        g.fillRoundedRect(obs.x + 14, obs.y + 14, obs.width - 28, obs.height - 34, 8);
        g.fillStyle(0xffffff, 0.35);
        g.fillRoundedRect(obs.x + 18, obs.y + 16, (obs.width - 36) * 0.45, obs.height - 40, 6);
        break;
      }
      case 'bench':
      case 'crate': {
        g.fillStyle(0x451a03, 1);
        g.fillRoundedRect(obs.x, obs.y + 6, obs.width, obs.height, 8);
        g.fillStyle(0x92400e, 1);
        g.fillRoundedRect(obs.x, obs.y, obs.width, obs.height - 4, 8);
        g.fillStyle(0xd97706, 0.55);
        g.fillRoundedRect(obs.x + 4, obs.y + 3, obs.width - 8, obs.height * 0.4, 4);
        g.lineStyle(2, 0x451a03, 1);
        g.strokeRoundedRect(obs.x, obs.y, obs.width, obs.height - 4, 8);
        break;
      }
      case 'igloo': {
        const ix = obs.x + obs.width / 2;
        const iy = obs.y + obs.height / 2;
        const ir = obs.width * 0.48;
        // 3D snow dome + tunnel entrance + brick arcs
        g.fillStyle(0x7dd3fc, 0.9);
        g.fillCircle(ix, iy + 6, ir);
        g.fillStyle(0xf8fafc, 1);
        g.fillCircle(ix, iy, ir);
        g.fillStyle(0xffffff, 0.95);
        g.fillCircle(ix - ir * 0.18, iy - ir * 0.2, ir * 0.5);
        g.fillStyle(0x0284c7, 0.85);
        g.fillRoundedRect(ix - 14, iy + ir * 0.45, 28, 20, 8);
        g.lineStyle(3, 0x7dd3fc, 1);
        g.strokeCircle(ix, iy, ir);
        break;
      }
      case 'ice_pillar': {
        // 3D faceted glacier crystal
        g.fillStyle(0x0284c7, 0.95);
        g.fillRoundedRect(obs.x, obs.y + 8, obs.width, obs.height, 16);
        g.fillStyle(0x38bdf8, 0.95);
        g.fillRoundedRect(obs.x, obs.y, obs.width, obs.height - 6, 16);
        g.fillStyle(0xbae6fd, 0.9);
        g.fillRoundedRect(obs.x + 6, obs.y + 4, obs.width - 12, obs.height * 0.45, 10);
        g.lineStyle(3, 0xf0f9ff, 1);
        g.strokeRoundedRect(obs.x, obs.y, obs.width, obs.height - 6, 16);
        break;
      }
      case 'snow_mound': {
        g.fillStyle(0xbae6fd, 1);
        g.fillRoundedRect(obs.x, obs.y + 6, obs.width, obs.height, 26);
        g.fillStyle(0xf8fafc, 1);
        g.fillRoundedRect(obs.x, obs.y, obs.width, obs.height - 4, 26);
        g.fillStyle(0xffffff, 0.9);
        g.fillRoundedRect(obs.x + 12, obs.y + 6, obs.width * 0.55, obs.height * 0.42, 16);
        break;
      }
    }

    if (obs.label && obs.kind !== 'house') {
      this.add
        .text(obs.x + obs.width / 2, obs.y + obs.height / 2, obs.label, {
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#FFFFFF',
          backgroundColor: 'rgba(15, 23, 42, 0.55)',
          padding: { x: 6, y: 2 },
        })
        .setOrigin(0.5)
        .setDepth(2);
    }
  }

  private drawDetailedRoofHouse(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    roofColor: number,
    label?: string,
  ): void {
    // Ground shadow
    g.fillStyle(0x0f172a, 0.25);
    g.fillRoundedRect(x + 8, y + 10, w, h, 10);
    // Exterior walls
    g.fillStyle(0xfef3c7, 1);
    g.fillRoundedRect(x, y, w, h, 8);
    // Pitched roof
    g.fillStyle(roofColor, 1);
    g.fillRoundedRect(x + 6, y + 6, w - 12, h - 18, 6);
    // Roof ridge line & highlight slope
    g.fillStyle(0xffffff, 0.14);
    g.fillRect(x + 10, y + 8, w - 20, (h - 22) / 2);
    g.lineStyle(3, 0xfef3c7, 0.65);
    g.lineBetween(x + 14, y + h / 2 - 4, x + w - 14, y + h / 2 - 4);
    // Chimney
    g.fillStyle(0x7c2d12, 1);
    g.fillRect(x + w - 34, y + 16, 16, 16);
    // Front door & windows along bottom wall
    g.fillStyle(0x451a03, 1);
    g.fillRect(x + w / 2 - 10, y + h - 12, 20, 12);
    g.fillStyle(0xbae6fd, 1);
    g.fillRect(x + 18, y + h - 10, 18, 7);
    g.fillRect(x + w - 36, y + h - 10, 18, 7);
    // Wall outline
    g.lineStyle(2, 0x78350f, 1);
    g.strokeRoundedRect(x, y, w, h, 8);

    if (label) {
      this.add
        .text(x + w / 2, y + h / 2 - 4, label, {
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#FFFFFF',
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          padding: { x: 6, y: 2 },
        })
        .setOrigin(0.5)
        .setDepth(2);
    }
  }

  private drawCityBlock(g: Phaser.GameObjects.Graphics, obs: MapObstacle): void {
    const { x, y, width, height, variant } = obs;
    const sx = width / 800;
    const sy = height / 400;
    const u = Math.min(sx, sy);
    const px = (dx: number) => x + dx * sx;
    const py = (dy: number) => y + dy * sy;
    const pw = (w: number) => w * sx;
    const ph = (h: number) => h * sy;

    // 1. Concrete sidewalk perimeter
    g.fillStyle(0x94a3b8, 1);
    g.fillRoundedRect(x, y, width, height, 10);
    g.lineStyle(2, 0xe2e8f0, 0.9);
    g.strokeRoundedRect(x + 2, y + 2, width - 4, height - 4, 9);

    const padX = pw(28);
    const padY = ph(28);

    // Sidewalk slab seams
    g.lineStyle(1, 0x64748b, 0.35);
    for (let dx = 48; dx < 800; dx += 48) {
      g.lineBetween(px(dx), y, px(dx), y + padY);
      g.lineBetween(px(dx), y + height - padY, px(dx), y + height);
    }

    // Corner streetlamps with warm light halos
    const corners = [
      [px(14), py(14)],
      [x + width - pw(14), py(14)],
      [px(14), y + height - ph(14)],
      [x + width - pw(14), y + height - ph(14)],
    ];
    for (const [lx, ly] of corners) {
      g.fillStyle(0xfef08a, 0.28);
      g.fillCircle(lx, ly, 30 * u);
      g.fillStyle(0x1e293b, 1);
      g.fillCircle(lx, ly, 6 * u);
      g.fillStyle(0xfde047, 1);
      g.fillCircle(lx, ly, 3.5 * u);
    }

    const ix = x + padX;
    const iy = y + padY;
    const iw = width - padX * 2;
    const ih = height - padY * 2;

    // 2. Inner lot ground (lush residential lawn or cobblestone market plaza)
    const isMarket = variant === 'market';
    g.fillStyle(isMarket ? 0xd6d3d1 : 0x4ade80, 1);
    g.fillRoundedRect(ix, iy, iw, ih, 8);
    g.lineStyle(3, isMarket ? 0x78716c : 0x15803d, 1);
    g.strokeRoundedRect(ix, iy, iw, ih, 8);

    // 3. Draw real-world homes, driveways, gardens & shops inside the block
    if (variant === 'residential') {
      const lots = [
        { hx: 52, hy: 68, hw: 205, hh: 155, roof: 0xdc2626, name: 'Rose Villa' },
        { hx: 298, hy: 68, hw: 205, hh: 155, roof: 0x2563eb, name: 'Oak House' },
        { hx: 544, hy: 68, hw: 205, hh: 155, roof: 0xd97706, name: 'Maple Home' },
      ];
      for (const lot of lots) {
        g.fillStyle(0xcbd5e1, 1);
        g.fillRect(px(lot.hx + 70), py(lot.hy + lot.hh - 5), pw(55), ph(112));
        g.fillStyle(0x22c55e, 1);
        g.fillRoundedRect(px(lot.hx), py(243), pw(lot.hw), ph(96), 6);
        this.drawDetailedRoofHouse(
          g,
          px(lot.hx),
          py(lot.hy),
          pw(lot.hw),
          ph(lot.hh),
          lot.roof,
          lot.name,
        );
        g.fillStyle(0x15803d, 1);
        g.fillCircle(px(lot.hx + 34), py(293), 22 * u);
        g.fillStyle(0x16a34a, 1);
        g.fillCircle(px(lot.hx + 30), py(289), 15 * u);
      }
    } else if (variant === 'market') {
      const shops = [
        { sx: 54, sy: 64, sw: 210, sh: 150, roof: 0x0f766e, name: 'Metro Mart' },
        { sx: 294, sy: 64, sw: 210, sh: 150, roof: 0xe11d48, name: 'Chai & Bakery' },
        { sx: 534, sy: 64, sw: 210, sh: 150, roof: 0x7c3aed, name: 'Corner Cafe' },
      ];
      for (const shop of shops) {
        this.drawDetailedRoofHouse(
          g,
          px(shop.sx),
          py(shop.sy),
          pw(shop.sw),
          ph(shop.sh),
          shop.roof,
          shop.name,
        );
        for (let i = 0; i < 6; i++) {
          g.fillStyle(i % 2 === 0 ? 0xf43f5e : 0xf8fafc, 1);
          g.fillRect(px(shop.sx + 10 + i * 31), py(shop.sy + shop.sh - 4), pw(31), ph(16));
        }
        g.fillStyle(0xfef08a, 1);
        g.fillCircle(px(shop.sx + 55), py(283), 20 * u);
        g.fillStyle(0x38bdf8, 1);
        g.fillCircle(px(shop.sx + 150), py(283), 20 * u);
      }
    } else if (variant === 'apartments') {
      this.drawDetailedRoofHouse(
        g,
        px(56),
        py(60),
        pw(230),
        ph(275),
        0x334155,
        'Sunrise Apts',
      );
      this.drawDetailedRoofHouse(
        g,
        px(512),
        py(60),
        pw(230),
        ph(275),
        0x475569,
        'Metro Towers',
      );
      g.fillStyle(0xe2e8f0, 1);
      g.fillRoundedRect(px(318), py(98), pw(162), ph(196), 10);
      g.fillStyle(0x38bdf8, 1);
      g.fillRoundedRect(px(334), py(114), pw(130), ph(164), 8);
      g.lineStyle(2, 0xe0f2fe, 0.7);
      g.strokeRoundedRect(px(342), py(122), pw(114), ph(148), 6);
    } else {
      this.drawDetailedRoofHouse(
        g,
        px(56),
        py(62),
        pw(210),
        ph(145),
        0xb91c1c,
        'Greenview Villa',
      );
      this.drawDetailedRoofHouse(
        g,
        px(56),
        py(224),
        pw(210),
        ph(120),
        0x0369a1,
        'Clubhouse',
      );
      g.fillStyle(0xca8a04, 0.85);
      g.fillRoundedRect(px(300), py(68), pw(270), ph(260), 10);
      g.lineStyle(2.5, 0xfef9c3, 0.9);
      g.strokeRoundedRect(px(312), py(80), pw(246), ph(236), 6);
      g.strokeCircle(px(435), py(198), 34 * u);
      g.lineBetween(px(312), py(198), px(558), py(198));
      for (const [tx, ty] of [
        [px(643), py(113)],
        [px(703), py(203)],
        [px(633), py(288)],
      ]) {
        g.fillStyle(0x15803d, 1);
        g.fillCircle(tx, ty, 32 * u);
        g.fillStyle(0x22c55e, 1);
        g.fillCircle(tx - 4, ty - 4, 22 * u);
      }
    }
  }
}
