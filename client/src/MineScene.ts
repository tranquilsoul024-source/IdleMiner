import Phaser from 'phaser';
import {
  DEFAULT_SKINS, ITEM_MAP, MINE_MAP, ORE_MAP, START_MINE, fmt, tapUnits,
  type MineDef, type Snapshot,
} from '@idle-miner/shared';

interface ConveyorItem {
  gfx: Phaser.GameObjects.Container;
  x: number;
  oreColor: number;
}

interface AmbientDot {
  gfx: Phaser.GameObjects.Arc;
  vx: number;
  vy: number;
  baseAlpha: number;
  phase: number;
}

interface LanternObj {
  root: Phaser.GameObjects.Container;
  glow: Phaser.GameObjects.Image;
  cone: Phaser.GameObjects.Triangle;
  phase: number;
}

interface MinerObj {
  root: Phaser.GameObjects.Container;
  arm: Phaser.GameObjects.Container;
  phase: number;
  prevSin: number;
  flip: boolean;
}

function mixColor(c1: number, c2: number, t: number): number {
  const r1 = (c1 >> 16) & 255, g1 = (c1 >> 8) & 255, b1 = c1 & 255;
  const r2 = (c2 >> 16) & 255, g2 = (c2 >> 8) & 255, b2 = c2 & 255;
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const b = Math.round(b1 + (b2 - b1) * t);
  return (r << 16) | (g << 8) | b;
}

export class MineScene extends Phaser.Scene {
  private snap: Snapshot | null = null;
  private onTapCb: (isVein: boolean) => void = () => {};

  private bgLayer!: Phaser.GameObjects.Graphics;
  private beamLayer!: Phaser.GameObjects.Graphics;
  private decoLayer!: Phaser.GameObjects.Graphics;
  private conveyorLayer!: Phaser.GameObjects.Graphics;
  private receiverNode!: Phaser.GameObjects.Container;
  private receiverGfx!: Phaser.GameObjects.Graphics;
  private vignetteImg!: Phaser.GameObjects.Image;

  private lanterns: LanternObj[] = [];
  private lightMotes: AmbientDot[] = [];
  private rockNode!: Phaser.GameObjects.Container;
  private rockGfx!: Phaser.GameObjects.Graphics;
  private rockFlash!: Phaser.GameObjects.Image;
  private pickaxeNode!: Phaser.GameObjects.Container;
  private drillNode!: Phaser.GameObjects.Container;
  private minersGroup: MinerObj[] = [];
  private rollerNodes: Phaser.GameObjects.Container[] = [];

  private veinNode!: Phaser.GameObjects.Container;
  private veinGfx!: Phaser.GameObjects.Graphics;
  private veinGlow!: Phaser.GameObjects.Image;
  private veinLabel!: Phaser.GameObjects.Text;

  private conveyorItems: ConveyorItem[] = [];
  private ambientDots: AmbientDot[] = [];
  private fireflies: AmbientDot[] = [];

  private beltOffset = 0;
  private spawnTimer = 0;
  private smokeTimer = 0;
  private hitCounter = 0;
  private lastMineId = '';
  private lastVisualKey = '';

  constructor() {
    super('MineScene');
  }

  setTapHandler(cb: (isVein: boolean) => void) {
    this.onTapCb = cb;
  }

  sync(snap: Snapshot) {
    this.snap = snap;
    if (!this.sys?.isActive()) return;
    const s = snap.player.state;
    const items = snap.player.items;
    const visualKey = [
      s.activeMine,
      s.equipment.drill > 0 ? 1 : 0,
      Math.min(3, Math.ceil(s.equipment.miners / 10)),
      s.equipment.refinery > 0 ? 1 : 0,
      s.equipped.pickaxe,
      s.equipped.drill,
      s.equipped.conveyor,
      s.equipped.helmet,
      items.filter((i) => i.startsWith('deco_') && !s.hiddenDecorations.includes(i)).sort().join(','),
    ].join('|');

    if (visualKey !== this.lastVisualKey) {
      const mineChanged = s.activeMine !== this.lastMineId;
      this.lastMineId = s.activeMine;
      this.lastVisualKey = visualKey;
      this.rebuildScene(mineChanged);
    }
    this.updateVeinVisibility();
  }

  private ensureTextures() {
    if (!this.textures.exists('glow-soft')) {
      const c = this.textures.createCanvas('glow-soft', 128, 128)!;
      const ctx = c.getContext();
      const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
      grad.addColorStop(0, 'rgba(255,255,255,0.95)');
      grad.addColorStop(0.28, 'rgba(255,235,175,0.55)');
      grad.addColorStop(0.62, 'rgba(255,190,95,0.18)');
      grad.addColorStop(1, 'rgba(255,160,60,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
      c.refresh();
    }
    if (!this.textures.exists('vignette-tex')) {
      const c = this.textures.createCanvas('vignette-tex', 256, 256)!;
      const ctx = c.getContext();
      const grad = ctx.createRadialGradient(128, 128, 68, 128, 128, 148);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.68, 'rgba(8,6,5,0.22)');
      grad.addColorStop(1, 'rgba(6,4,3,0.72)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);
      c.refresh();
    }
  }

  create() {
    this.ensureTextures();

    this.bgLayer = this.add.graphics().setDepth(0);
    this.beamLayer = this.add.graphics().setDepth(2);
    this.decoLayer = this.add.graphics().setDepth(4);
    this.conveyorLayer = this.add.graphics().setDepth(8);

    this.receiverNode = this.add.container(0, 0).setDepth(10);
    this.receiverGfx = this.add.graphics();
    this.receiverNode.add(this.receiverGfx);

    this.rockNode = this.add.container(0, 0).setDepth(6);
    this.rockGfx = this.add.graphics();
    this.rockFlash = this.add.image(0, 0, 'glow-soft').setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setScale(2.1);
    this.rockNode.add([this.rockGfx, this.rockFlash]);
    this.rockNode.setSize(210, 185);
    this.rockNode.setInteractive({ useHandCursor: true });
    this.rockNode.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
      this.animateHit(ptr.x, ptr.y, false);
      this.onTapCb(false);
    });

    this.pickaxeNode = this.add.container(0, 0).setDepth(12);
    this.drillNode = this.add.container(0, 0).setDepth(9);

    this.veinNode = this.add.container(0, 0).setDepth(13).setVisible(false);
    this.veinGlow = this.add.image(0, 0, 'glow-soft').setTint(0xffd84a).setBlendMode(Phaser.BlendModes.ADD).setScale(1.6).setAlpha(0.7);
    this.veinGfx = this.add.graphics();
    this.veinLabel = this.add.text(0, -54, 'РЕДКАЯ ЖИЛА!', {
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#fff6c4',
      stroke: '#3a2204',
      strokeThickness: 4,
    }).setOrigin(0.5);
    this.veinNode.add([this.veinGlow, this.veinGfx, this.veinLabel]);
    this.veinNode.setSize(115, 115);
    this.veinNode.setInteractive({ useHandCursor: true });
    this.veinNode.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
      this.animateHit(ptr.x, ptr.y, true);
      this.onTapCb(true);
    });

    this.vignetteImg = this.add.image(0, 0, 'vignette-tex').setOrigin(0, 0).setDepth(16);

    this.scale.on('resize', () => this.rebuildScene(false));
    this.rebuildScene(true);
  }

  private getMine(): MineDef {
    const id = this.snap?.player.state.activeMine ?? START_MINE;
    return MINE_MAP[id] ?? MINE_MAP[START_MINE];
  }

  private skinColors(slot: 'pickaxe' | 'drill' | 'conveyor' | 'helmet'): number[] {
    const id = this.snap?.player.state.equipped[slot] ?? DEFAULT_SKINS[slot];
    return ITEM_MAP[id]?.colors ?? ITEM_MAP[DEFAULT_SKINS[slot]].colors;
  }

  private hasDeco(id: string): boolean {
    if (!this.snap) return false;
    return this.snap.player.items.includes(id) && !this.snap.player.state.hiddenDecorations.includes(id);
  }

  private rebuildScene(resetParticles: boolean) {
    const w = this.scale.width;
    const h = this.scale.height;
    const mine = this.getMine();
    const pal = mine.palette;
    const floorY = h * 0.72;

    this.vignetteImg.setDisplaySize(w, h);

    // 1. Multi-layered cavern wall with rock strata, stones, cracks & floor
    this.drawCavernBackground(w, h, floorY, mine);

    // 2. Detailed wooden support beams with grain, metal brackets, rivets & wall shadows
    this.drawSupportBeams(w, h, floorY, pal.beam);

    // 3. Atmospheric hanging lanterns with glow, light cones & dust motes
    this.buildLanterns(w, h, floorY, pal);

    // 4. Central voluminous ore boulder
    const cx = w * 0.5;
    const cy = h * 0.48;
    this.rockNode.setPosition(cx, cy);
    this.drawRock(mine);

    // 5. Pickaxe beside boulder
    this.pickaxeNode.setPosition(cx + 88, cy - 34);
    this.drawPickaxe();

    // 6. Industrial drill
    const drillLvl = this.snap?.player.state.equipment.drill ?? 0;
    this.drillNode.setPosition(cx - 114, cy + 16);
    this.drillNode.setVisible(drillLvl > 0);
    if (drillLvl > 0) this.drawDrill();

    // 7. Detailed auto-miners
    this.minersGroup.forEach((m) => m.root.destroy());
    this.minersGroup = [];
    const minerLvl = this.snap?.player.state.equipment.miners ?? 0;
    const minerCount = minerLvl > 0 ? Math.min(3, 1 + Math.floor(minerLvl / 12)) : 0;
    const minerPositions = [
      { x: cx - 106, y: floorY - 18, flip: false },
      { x: cx + 104, y: floorY - 18, flip: true },
      { x: cx - 54, y: floorY - 6, flip: false },
    ];
    for (let i = 0; i < minerCount; i++) {
      const pos = minerPositions[i];
      this.minersGroup.push(this.createMiner(pos.x, pos.y, pos.flip, i * 2.1));
    }

    // 8. Rare vein
    this.veinNode.setPosition(w * 0.24, h * 0.34);
    this.drawVein();

    // 9. Decorations
    this.drawDecorations(w, floorY);

    // 10. Receiver (Minecart or Crusher-Smelter) & Industrial Conveyor with spinning rollers
    this.receiverNode.setPosition(w - 58, floorY + 10);
    this.drawReceiver();
    this.buildConveyorRollers(w, floorY);
    this.drawConveyor(w, floorY);

    // 11. Ambient mine particles
    if (resetParticles || this.ambientDots.length === 0) {
      this.ambientDots.forEach((d) => d.gfx.destroy());
      this.ambientDots = [];
      for (let i = 0; i < 28; i++) {
        const dot = this.add.circle(
          Phaser.Math.Between(0, w),
          Phaser.Math.Between(0, h * 0.78),
          mine.ambient === 'snow' ? Phaser.Math.FloatBetween(2, 4) : Phaser.Math.FloatBetween(1.4, 2.8),
          mine.ambient === 'embers' ? 0xff8c30 : mine.ambient === 'snow' ? 0xeef9ff : pal.light,
          0.55,
        ).setDepth(3);
        this.ambientDots.push({
          gfx: dot,
          vx: mine.ambient === 'snow' ? Phaser.Math.FloatBetween(-12, 12) : Phaser.Math.FloatBetween(-6, 6),
          vy: mine.ambient === 'embers' ? Phaser.Math.FloatBetween(-30, -14) : mine.ambient === 'drips' ? Phaser.Math.FloatBetween(38, 68) : Phaser.Math.FloatBetween(6, 16),
          baseAlpha: Phaser.Math.FloatBetween(0.25, 0.75),
          phase: Phaser.Math.FloatBetween(0, Math.PI * 2),
        });
      }
    }

    // Fireflies decoration
    this.fireflies.forEach((f) => f.gfx.destroy());
    this.fireflies = [];
    if (this.hasDeco('deco_fireflies')) {
      for (let i = 0; i < 14; i++) {
        const dot = this.add.circle(
          Phaser.Math.Between(w * 0.12, w * 0.88),
          Phaser.Math.Between(h * 0.2, floorY - 20),
          Phaser.Math.FloatBetween(2.2, 3.8),
          0xd8ff7a,
          0.85,
        ).setDepth(11);
        this.fireflies.push({
          gfx: dot,
          vx: Phaser.Math.FloatBetween(-16, 16),
          vy: Phaser.Math.FloatBetween(-12, 12),
          baseAlpha: 0.9,
          phase: Phaser.Math.FloatBetween(0, Math.PI * 2),
        });
      }
    }
  }

  private drawCavernBackground(w: number, h: number, floorY: number, mine: MineDef) {
    const g = this.bgLayer;
    const pal = mine.palette;
    g.clear();

    // Base depth gradient
    g.fillGradientStyle(pal.skyTop, pal.skyTop, pal.skyBottom, pal.skyBottom, 1);
    g.fillRect(0, 0, w, h);

    // Geological strata bands across the cavern back wall
    const strataCount = 6;
    for (let i = 0; i < strataCount; i++) {
      const y0 = (floorY / strataCount) * i;
      const bandH = floorY / strataCount + 14;
      const col = i % 2 === 0 ? mixColor(pal.skyBottom, pal.rockDark, 0.42) : mixColor(pal.skyTop, pal.rockDark, 0.28);
      g.fillStyle(col, 0.42);
      g.beginPath();
      g.moveTo(0, y0);
      for (let x = 0; x <= w; x += Math.max(48, w / 8)) {
        const wave = Math.sin(x * 0.015 + i * 1.9) * 10 + Math.cos(x * 0.032 - i) * 5;
        g.lineTo(x, y0 + wave);
      }
      g.lineTo(w, y0 + bandH);
      g.lineTo(0, y0 + bandH);
      g.closePath();
      g.fillPath();
    }

    // Subtle stone blocks / facets embedded in the back wall
    let seed = 1337;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 24; i++) {
      const bx = rnd() * w;
      const by = h * 0.14 + rnd() * (floorY - h * 0.18);
      const bw = 26 + rnd() * 54;
      const bh = 16 + rnd() * 28;
      g.fillStyle(pal.rockDark, 0.34);
      g.fillRoundedRect(bx, by, bw, bh, 6);
      g.lineStyle(1, pal.rockLight, 0.12);
      g.strokeRoundedRect(bx, by, bw, bh, 6);
    }

    // Cracks etched into the rock wall
    for (let i = 0; i < 9; i++) {
      let cx = w * 0.12 + rnd() * (w * 0.76);
      let cy = h * 0.18 + rnd() * (floorY - h * 0.25);
      g.lineStyle(2, 0x090605, 0.45);
      g.beginPath();
      g.moveTo(cx, cy);
      for (let s = 0; s < 4; s++) {
        cx += (rnd() - 0.5) * 34;
        cy += 10 + rnd() * 22;
        g.lineTo(cx, cy);
      }
      g.strokePath();
    }

    // Layered foreground side cliff silhouettes
    const darkCliff = mixColor(pal.rockDark, 0x090706, 0.55);
    g.fillStyle(pal.rockDark, 0.95);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(w * 0.19, 0);
    g.lineTo(w * 0.11, h * 0.26);
    g.lineTo(w * 0.16, h * 0.52);
    g.lineTo(w * 0.08, h * 0.76);
    g.lineTo(0, h);
    g.closePath();
    g.fillPath();

    g.fillStyle(darkCliff, 1);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(w * 0.11, 0);
    g.lineTo(w * 0.05, h * 0.32);
    g.lineTo(w * 0.09, h * 0.62);
    g.lineTo(0, h);
    g.closePath();
    g.fillPath();

    g.fillStyle(pal.rockDark, 0.95);
    g.beginPath();
    g.moveTo(w, 0);
    g.lineTo(w * 0.81, 0);
    g.lineTo(w * 0.89, h * 0.28);
    g.lineTo(w * 0.84, h * 0.54);
    g.lineTo(w * 0.92, h * 0.78);
    g.lineTo(w, h);
    g.closePath();
    g.fillPath();

    g.fillStyle(darkCliff, 1);
    g.beginPath();
    g.moveTo(w, 0);
    g.lineTo(w * 0.89, 0);
    g.lineTo(w * 0.95, h * 0.34);
    g.lineTo(w * 0.91, h * 0.64);
    g.lineTo(w, h);
    g.closePath();
    g.fillPath();

    // Multi-layered cavern floor & pebbles
    g.fillStyle(darkCliff, 1);
    g.fillRect(0, floorY, w, h - floorY);
    g.fillStyle(pal.rockDark, 1);
    g.fillRect(0, floorY, w, 24);
    g.fillStyle(pal.rock, 1);
    g.fillRect(0, floorY, w, 10);
    g.fillStyle(pal.rockLight, 0.45);
    g.fillRect(0, floorY, w, 3);

    // Small stones & gravel on floor
    for (let i = 0; i < 20; i++) {
      const px = rnd() * w;
      const py = floorY + 6 + rnd() * 28;
      g.fillStyle(i % 2 === 0 ? pal.rockLight : pal.rockDark, 0.6);
      g.fillEllipse(px, py, 8 + rnd() * 14, 4 + rnd() * 5);
    }
  }

  private drawSupportBeams(w: number, h: number, floorY: number, beamColor: number) {
    const g = this.beamLayer;
    g.clear();

    const topY = h * 0.135;
    const leftX = w * 0.085;
    const rightX = w * 0.915 - 18;
    const postW = 18;
    const beamH = 18;
    const darkWood = mixColor(beamColor, 0x120a04, 0.55);
    const lightWood = mixColor(beamColor, 0xffd7a8, 0.25);

    // Drop shadows cast onto cavern wall
    g.fillStyle(0x000000, 0.42);
    g.fillRect(leftX + 8, topY + 6, postW, floorY - topY);
    g.fillRect(rightX - 6, topY + 6, postW, floorY - topY);
    g.fillRect(w * 0.06, topY + 10, w * 0.88, beamH + 4);

    // Diagonal corner braces
    g.lineStyle(12, darkWood, 1);
    g.lineBetween(leftX + 10, topY + 60, leftX + 64, topY + 12);
    g.lineBetween(rightX + 8, topY + 60, rightX - 46, topY + 12);
    g.lineStyle(8, beamColor, 1);
    g.lineBetween(leftX + 10, topY + 58, leftX + 62, topY + 12);
    g.lineBetween(rightX + 8, topY + 58, rightX - 44, topY + 12);

    // Vertical posts
    for (const px of [leftX, rightX]) {
      g.fillStyle(beamColor, 1);
      g.fillRect(px, topY, postW, floorY - topY);
      g.fillStyle(lightWood, 0.35);
      g.fillRect(px + 2, topY, 4, floorY - topY);
      g.fillStyle(darkWood, 0.7);
      g.fillRect(px + postW - 4, topY, 4, floorY - topY);
      // Wood grain lines
      g.lineStyle(1, darkWood, 0.5);
      for (let gy = topY + 18; gy < floorY - 10; gy += 28) {
        g.lineBetween(px + 5, gy, px + 6, gy + 16);
        g.lineBetween(px + 11, gy + 8, px + 12, gy + 22);
      }
      g.lineStyle(1.5, 0x160d07, 0.9);
      g.strokeRect(px, topY, postW, floorY - topY);
    }

    // Horizontal top beam
    const bx = w * 0.065;
    const bw = w * 0.87;
    g.fillStyle(beamColor, 1);
    g.fillRoundedRect(bx, topY, bw, beamH, 3);
    g.fillStyle(lightWood, 0.4);
    g.fillRect(bx + 2, topY + 1, bw - 4, 4);
    g.fillStyle(darkWood, 0.75);
    g.fillRect(bx + 2, topY + beamH - 5, bw - 4, 4);
    // Horizontal grain
    g.lineStyle(1, darkWood, 0.45);
    for (let gx = bx + 20; gx < bx + bw - 30; gx += 52) {
      g.lineBetween(gx, topY + 7, gx + 30, topY + 7);
      g.lineBetween(gx + 14, topY + 12, gx + 42, topY + 12);
    }
    g.lineStyle(1.5, 0x160d07, 0.9);
    g.strokeRoundedRect(bx, topY, bw, beamH, 3);

    // Iron corner brackets & rivets at joints
    const drawBracket = (x: number, y: number) => {
      g.fillStyle(0x4a525c, 1);
      g.fillRoundedRect(x, y, 22, 22, 3);
      g.lineStyle(1.5, 0x1a1e24, 1);
      g.strokeRoundedRect(x, y, 22, 22, 3);
      g.fillStyle(0x9aa6b2, 1);
      g.fillCircle(x + 5, y + 5, 2);
      g.fillCircle(x + 17, y + 5, 2);
      g.fillCircle(x + 5, y + 17, 2);
      g.fillCircle(x + 17, y + 17, 2);
    };
    drawBracket(leftX - 2, topY - 1);
    drawBracket(rightX - 2, topY - 1);
  }

  private buildLanterns(w: number, h: number, floorY: number, pal: MineDef['palette']) {
    this.lanterns.forEach((l) => {
      l.root.destroy();
      l.cone.destroy();
    });
    this.lanterns = [];
    this.lightMotes.forEach((m) => m.gfx.destroy());
    this.lightMotes = [];

    const topY = h * 0.135 + 17;
    const xs = this.hasDeco('deco_lanterns')
      ? [w * 0.2, w * 0.35, w * 0.5, w * 0.65, w * 0.8]
      : [w * 0.24, w * 0.76];

    xs.forEach((lx, idx) => {
      // Soft downward light cone
      const cone = this.add.triangle(lx, topY + 26, 0, 0, -90, floorY - topY, 90, floorY - topY, pal.light, 0.055)
        .setOrigin(0, 0)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(3);

      const root = this.add.container(lx, topY).setDepth(5);
      const glow = this.add.image(0, 28, 'glow-soft')
        .setTint(pal.accent)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setScale(1.85)
        .setAlpha(0.75);

      const g = this.add.graphics();
      // Chain
      g.lineStyle(2.5, 0x26201c);
      g.lineBetween(0, 0, 0, 17);
      // Lantern cap & base
      g.fillStyle(0x2a231e, 1);
      g.fillRoundedRect(-9, 16, 18, 4, 2);
      g.fillRoundedRect(-8, 34, 16, 4, 2);
      // Warm glass housing
      g.fillStyle(pal.accent, 0.9);
      g.fillRoundedRect(-6.5, 20, 13, 14, 3);
      g.fillStyle(0xfffbe0, 0.95);
      g.fillEllipse(0, 27, 7, 10);
      // Cage bars
      g.lineStyle(1.4, 0x2a231e);
      g.strokeRoundedRect(-6.5, 20, 13, 14, 3);
      g.lineBetween(0, 20, 0, 34);

      root.add([glow, g]);
      this.lanterns.push({ root, glow, cone, phase: idx * 1.7 });

      // Dust motes dancing inside each lantern's light beam
      for (let m = 0; m < 5; m++) {
        const mote = this.add.circle(
          lx + Phaser.Math.FloatBetween(-42, 42),
          topY + Phaser.Math.FloatBetween(36, 170),
          Phaser.Math.FloatBetween(1.1, 2.2),
          0xfff2ba,
          0.5,
        ).setBlendMode(Phaser.BlendModes.ADD).setDepth(5);
        this.lightMotes.push({
          gfx: mote,
          vx: Phaser.Math.FloatBetween(-5, 5),
          vy: Phaser.Math.FloatBetween(-4, 4),
          baseAlpha: Phaser.Math.FloatBetween(0.3, 0.75),
          phase: Phaser.Math.FloatBetween(0, Math.PI * 2),
        });
      }
    });
  }

  private drawRock(mine: MineDef) {
    const g = this.rockGfx;
    const pal = mine.palette;
    g.clear();

    // Grounded contact shadow
    g.fillStyle(0x000000, 0.48);
    g.fillEllipse(0, 74, 198, 42);
    g.fillStyle(0x000000, 0.3);
    g.fillEllipse(0, 72, 148, 24);

    // Outer dark silhouette rim
    const outline = [
      { x: -86, y: 48 }, { x: -96, y: -4 }, { x: -62, y: -66 }, { x: 6, y: -80 },
      { x: 70, y: -52 }, { x: 94, y: 4 }, { x: 78, y: 54 }, { x: 4, y: 68 },
    ];
    g.fillStyle(mixColor(pal.rockDark, 0x050302, 0.6), 1);
    g.fillPoints(outline, true);

    // Midtone faceted boulder body
    const body = [
      { x: -78, y: 42 }, { x: -86, y: -6 }, { x: -56, y: -59 }, { x: 6, y: -72 },
      { x: 62, y: -46 }, { x: 84, y: 4 }, { x: 70, y: 48 }, { x: 4, y: 60 },
    ];
    g.fillStyle(pal.rock, 1);
    g.fillPoints(body, true);

    // Lower shadowed bevel facet
    g.fillStyle(pal.rockDark, 0.85);
    g.fillPoints([
      { x: -78, y: 42 }, { x: -34, y: 20 }, { x: 26, y: 28 }, { x: 84, y: 4 },
      { x: 70, y: 48 }, { x: 4, y: 60 },
    ], true);

    // Top-left illuminated facet (lit by overhead lanterns)
    g.fillStyle(pal.rockLight, 0.58);
    g.fillPoints([
      { x: -56, y: -59 }, { x: 6, y: -72 }, { x: 54, y: -42 }, { x: 12, y: -16 }, { x: -54, y: -12 },
    ], true);

    // Specular ridge highlight on top crest
    g.fillStyle(mixColor(pal.rockLight, 0xffffff, 0.45), 0.38);
    g.fillPoints([
      { x: -42, y: -56 }, { x: 6, y: -68 }, { x: 38, y: -48 }, { x: 4, y: -44 },
    ], true);

    // Relief cracks on boulder face
    g.lineStyle(2.5, 0x140d09, 0.65);
    g.beginPath();
    g.moveTo(-48, -32); g.lineTo(-22, -10); g.lineTo(-34, 18);
    g.moveTo(22, -46); g.lineTo(14, -14); g.lineTo(40, 8);
    g.moveTo(-10, 26); g.lineTo(14, 42);
    g.strokePath();
    g.lineStyle(1, pal.rockLight, 0.35);
    g.beginPath();
    g.moveTo(-46, -32); g.lineTo(-20, -10);
    g.moveTo(24, -46); g.lineTo(16, -14);
    g.strokePath();

    // Rich 3D ore veins protruding from the boulder
    const spots = [
      { x: -36, y: -22, r: 17 },
      { x: 26, y: -28, r: 15 },
      { x: -6, y: 12, r: 19 },
      { x: 46, y: 14, r: 14 },
      { x: -48, y: 20, r: 13 },
      { x: 12, y: -52, r: 10 },
    ];
    spots.forEach((sp, i) => {
      const entry = mine.ores[i % mine.ores.length];
      const ore = ORE_MAP[entry.ore];
      if (!ore) return;
      // Cavity shadow behind ore cluster
      g.fillStyle(0x120a06, 0.7);
      g.fillCircle(sp.x + 2, sp.y + 4, sp.r + 2);
      // Dark facet
      g.fillStyle(ore.dark, 1);
      g.fillPoints([
        { x: sp.x - sp.r, y: sp.y + 2 },
        { x: sp.x - sp.r * 0.3, y: sp.y - sp.r * 0.95 },
        { x: sp.x + sp.r * 0.9, y: sp.y - sp.r * 0.4 },
        { x: sp.x + sp.r * 0.8, y: sp.y + sp.r * 0.7 },
        { x: sp.x - sp.r * 0.4, y: sp.y + sp.r * 0.9 },
      ], true);
      // Main vibrant ore facet
      g.fillStyle(ore.color, 1);
      g.fillPoints([
        { x: sp.x - sp.r * 0.85, y: sp.y },
        { x: sp.x - sp.r * 0.25, y: sp.y - sp.r * 0.88 },
        { x: sp.x + sp.r * 0.78, y: sp.y - sp.r * 0.38 },
        { x: sp.x + sp.r * 0.55, y: sp.y + sp.r * 0.45 },
        { x: sp.x - sp.r * 0.42, y: sp.y + sp.r * 0.55 },
      ], true);
      // Sharp crystalline specular glint
      g.fillStyle(ore.light, 0.92);
      g.fillPoints([
        { x: sp.x - sp.r * 0.45, y: sp.y - sp.r * 0.25 },
        { x: sp.x - sp.r * 0.15, y: sp.y - sp.r * 0.65 },
        { x: sp.x + sp.r * 0.25, y: sp.y - sp.r * 0.32 },
        { x: sp.x - sp.r * 0.1, y: sp.y - sp.r * 0.08 },
      ], true);
      g.fillStyle(0xffffff, 0.85);
      g.fillCircle(sp.x - sp.r * 0.2, sp.y - sp.r * 0.42, Math.max(2, sp.r * 0.14));
    });
  }

  private drawPickaxe() {
    this.pickaxeNode.removeAll(true);
    const [head, handle] = this.skinColors('pickaxe');
    const g = this.add.graphics();
    // Handle outline + wood highlight
    g.lineStyle(9, 0x1c1008, 1);
    g.lineBetween(-26, 26, 20, -20);
    g.lineStyle(6, handle, 1);
    g.lineBetween(-26, 26, 20, -20);
    g.lineStyle(2, mixColor(handle, 0xffffff, 0.35), 0.7);
    g.lineBetween(-24, 24, 18, -18);
    // Curved metallic head
    g.fillStyle(head, 1);
    g.lineStyle(2.5, 0x161210, 1);
    g.beginPath();
    g.moveTo(-6, -32);
    g.lineTo(26, -24);
    g.lineTo(32, 8);
    g.lineTo(19, 3);
    g.lineTo(15, -15);
    g.lineTo(-3, -19);
    g.closePath();
    g.fillPath();
    g.strokePath();
    // Specular bevel on blade
    g.lineStyle(2, mixColor(head, 0xffffff, 0.65), 0.8);
    g.lineBetween(0, -28, 22, -21);
    g.lineBetween(22, -21, 27, 2);
    // Collar rivet
    g.fillStyle(0xdbe6f0, 1);
    g.fillCircle(18, -18, 3.5);
    this.pickaxeNode.add(g);
    this.pickaxeNode.setAngle(14);
  }

  private drawDrill() {
    this.drillNode.removeAll(true);
    const [body, accent] = this.skinColors('drill');
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.35);
    g.fillEllipse(-8, 30, 74, 14);
    // Heavy base frame
    g.fillStyle(0x2c323a, 1);
    g.lineStyle(2, 0x121518);
    g.fillRoundedRect(-40, 14, 50, 15, 4);
    g.strokeRoundedRect(-40, 14, 50, 15, 4);
    // Main housing
    g.fillStyle(body, 1);
    g.fillRoundedRect(-42, -20, 48, 36, 8);
    g.strokeRoundedRect(-42, -20, 48, 36, 8);
    // Top gloss strip
    g.fillStyle(mixColor(body, 0xffffff, 0.4), 0.45);
    g.fillRoundedRect(-38, -17, 40, 8, 4);
    // Accent gauge
    g.fillStyle(accent, 1);
    g.fillCircle(-20, -2, 8);
    g.fillStyle(0xfff4c2, 0.9);
    g.fillCircle(-22, -4, 3);
    // Auger spiral bit
    g.fillStyle(0xc5d2de, 1);
    g.fillTriangle(6, -16, 48, 0, 6, 16);
    g.lineStyle(2, 0x3b4652, 1);
    g.strokeTriangle(6, -16, 48, 0, 6, 16);
    g.lineStyle(2.5, 0x4b5866, 1);
    g.lineBetween(15, -12, 11, 12);
    g.lineBetween(26, -8, 22, 8);
    g.lineBetween(36, -4, 33, 4);
    this.drillNode.add(g);
  }

  private createMiner(x: number, y: number, flip: boolean, phase: number): MinerObj {
    const [helmet, lamp] = this.skinColors('helmet');
    const dir = flip ? -1 : 1;
    const root = this.add.container(x, y).setDepth(9);
    const body = this.add.graphics();

    // Ground shadow
    body.fillStyle(0x000000, 0.42);
    body.fillEllipse(0, 16, 32, 9);
    // Boots & pants
    body.fillStyle(0x242c38, 1);
    body.fillRoundedRect(-11, 8, 9, 8, 3);
    body.fillRoundedRect(2, 8, 9, 8, 3);
    body.fillStyle(0x364d6b, 1);
    body.fillRoundedRect(-10, -3, 8, 13, 3);
    body.fillRoundedRect(2, -3, 8, 13, 3);
    // Vest & belt with gold buckle
    body.fillStyle(0x4b6c91, 1);
    body.lineStyle(1.5, 0x1a2430);
    body.fillRoundedRect(-13, -23, 26, 22, 6);
    body.strokeRoundedRect(-13, -23, 26, 22, 6);
    body.fillStyle(0x2b1d12, 1);
    body.fillRect(-13, -6, 26, 4);
    body.fillStyle(0xf4c430, 1);
    body.fillRect(-3, -6.5, 6, 5);
    // Head + beard
    body.fillStyle(0xf5caa2, 1);
    body.fillCircle(0, -31, 9.5);
    body.fillStyle(0x6e4424, 1);
    body.fillEllipse(0, -25, 14, 7);
    // Eyes
    body.fillStyle(0x1a1410, 1);
    body.fillCircle(dir * 3, -32, 1.4);
    // Hard hat with specular gloss + headlamp beam
    body.fillStyle(helmet, 1);
    body.lineStyle(1.5, 0x261a08);
    body.fillCircle(0, -36, 11);
    body.strokeCircle(0, -36, 11);
    body.fillRoundedRect(-13, -36, 26, 5, 2);
    body.strokeRoundedRect(-13, -36, 26, 5, 2);
    // Gloss reflection on helmet
    body.fillStyle(0xffffff, 0.55);
    body.fillEllipse(-4 * dir, -41, 6, 3);
    // Headlamp + subtle light cone
    body.fillStyle(lamp, 1);
    body.fillCircle(dir * 7, -37, 3.2);
    body.fillStyle(lamp, 0.14);
    body.fillTriangle(dir * 8, -37, dir * 56, -54, dir * 56, -20);

    // Animated arm with detailed mini pickaxe
    const arm = this.add.container(dir * 9, -15);
    const ag = this.add.graphics();
    ag.lineStyle(4.5, 0x6e401a);
    ag.lineBetween(0, 0, dir * 20, -18);
    ag.lineStyle(4.5, 0xc7d4e0);
    ag.lineBetween(dir * 13, -23, dir * 25, -11);
    arm.add(ag);

    root.add([body, arm]);
    return { root, arm, phase, prevSin: 0, flip };
  }

  private drawVein() {
    const g = this.veinGfx;
    g.clear();
    g.fillStyle(0xffd84a, 0.96);
    g.lineStyle(3, 0x6b3e00, 1);
    g.fillPoints([
      { x: 0, y: -36 }, { x: 28, y: -14 }, { x: 24, y: 20 },
      { x: 0, y: 36 }, { x: -24, y: 18 }, { x: -28, y: -14 },
    ], true);
    g.strokePath();
    g.fillStyle(0xfffbe0, 0.92);
    g.fillPoints([{ x: 0, y: -24 }, { x: 11, y: -6 }, { x: 0, y: 14 }, { x: -11, y: -6 }], true);
  }

  private drawDecorations(w: number, floorY: number) {
    const g = this.decoLayer;
    g.clear();
    if (this.hasDeco('deco_crystals')) {
      g.fillStyle(0x1b6e68, 1);
      g.fillTriangle(w * 0.13, floorY, w * 0.16, floorY - 50, w * 0.2, floorY);
      g.fillStyle(0x5ff5e0, 1);
      g.fillTriangle(w * 0.15, floorY, w * 0.19, floorY - 66, w * 0.23, floorY);
      g.fillStyle(0xc8fff8, 0.7);
      g.fillTriangle(w * 0.17, floorY - 12, w * 0.19, floorY - 62, w * 0.2, floorY - 12);
    }
    if (this.hasDeco('deco_flag')) {
      const fx = w * 0.84;
      g.lineStyle(4, 0xb8c4d0);
      g.lineBetween(fx, floorY, fx, floorY - 72);
      g.fillStyle(0x2864cc, 1);
      g.fillTriangle(fx, floorY - 70, fx - 38, floorY - 56, fx, floorY - 40);
      g.fillStyle(0xf8c63d, 1);
      g.fillCircle(fx - 13, floorY - 55, 5.5);
    }
    if (this.hasDeco('deco_tree')) {
      const tx = w * 0.19;
      g.fillStyle(0x198a5a, 1);
      g.fillTriangle(tx, floorY - 74, tx - 24, floorY - 12, tx + 24, floorY - 12);
      g.fillStyle(0x5a3a1a, 1);
      g.fillRect(tx - 5, floorY - 12, 10, 12);
      g.fillStyle(0xffd25a, 1);
      g.fillCircle(tx, floorY - 76, 5.5);
      g.fillCircle(tx - 9, floorY - 34, 3.2);
      g.fillCircle(tx + 8, floorY - 46, 3.2);
    }
    if (this.hasDeco('deco_gnome')) {
      const gx = w * 0.78;
      g.fillStyle(0x2b5685, 1);
      g.fillRoundedRect(gx - 10, floorY - 22, 20, 22, 5);
      g.fillStyle(0xf5ece0, 1);
      g.fillCircle(gx, floorY - 24, 8.5);
      g.fillStyle(0xd83b28, 1);
      g.fillTriangle(gx - 11, floorY - 28, gx, floorY - 50, gx + 11, floorY - 28);
    }
    if (this.hasDeco('deco_goldcart')) {
      const cx = w * 0.74;
      g.fillStyle(0xf8c63d, 1);
      g.fillCircle(cx, floorY - 24, 15);
      g.fillStyle(0x5a3a1a, 1);
      g.fillRoundedRect(cx - 19, floorY - 22, 38, 16, 4);
      g.fillStyle(0xb8c4d0, 1);
      g.fillCircle(cx - 10, floorY - 4, 5.5);
      g.fillCircle(cx + 10, floorY - 4, 5.5);
    }
  }

  private drawReceiver() {
    const g = this.receiverGfx;
    g.clear();
    const hasRef = (this.snap?.player.state.equipment.refinery ?? 0) > 0;

    if (!hasRef) {
      // Detailed steel-reinforced minecart on rails
      // Rails
      g.lineStyle(3, 0x7b8694);
      g.lineBetween(-44, 32, 42, 32);
      g.fillStyle(0x4a321e, 1);
      for (let tx = -38; tx <= 34; tx += 14) g.fillRect(tx, 32, 6, 4);

      // Gold/ore mound peeking from cart
      g.fillStyle(0xc98a2e, 1);
      g.fillEllipse(0, -10, 48, 18);
      g.fillStyle(0xf8c63d, 1);
      g.fillCircle(-10, -14, 7);
      g.fillCircle(6, -16, 8);
      g.fillCircle(16, -12, 6);

      // Cart body (trapezoid steel tub)
      g.fillStyle(0x4a5562, 1);
      g.lineStyle(2.5, 0x181c22);
      g.fillPoints([
        { x: -34, y: -12 }, { x: 34, y: -12 },
        { x: 26, y: 20 }, { x: -26, y: 20 },
      ], true);
      g.strokePath();
      // Top steel rim & vertical reinforcement ribs
      g.fillStyle(0x6d7b8c, 1);
      g.fillRoundedRect(-36, -15, 72, 6, 2);
      g.strokeRoundedRect(-36, -15, 72, 6, 2);
      g.lineStyle(2, 0x2c333d);
      g.lineBetween(-12, -9, -10, 19);
      g.lineBetween(12, -9, 10, 19);
      // Rivets
      g.fillStyle(0xc5d2de, 1);
      for (const rx of [-24, -12, 0, 12, 24]) g.fillCircle(rx, -12, 1.8);
      // Cart wheels
      for (const wx of [-17, 17]) {
        g.fillStyle(0x282e36, 1);
        g.fillCircle(wx, 25, 8);
        g.lineStyle(2, 0x9aa6b2);
        g.strokeCircle(wx, 25, 8);
        g.fillStyle(0xd4dde6, 1);
        g.fillCircle(wx, 25, 2.8);
      }
      return;
    }

    // Industrial Crusher & Smelter Furnace
    g.fillStyle(0x000000, 0.35);
    g.fillEllipse(0, 32, 92, 16);
    // Chimney
    g.fillStyle(0x3b302b, 1);
    g.lineStyle(2, 0x16110e);
    g.fillRect(14, -68, 18, 34);
    g.strokeRect(14, -68, 18, 34);
    g.fillStyle(0x5a4a42, 1);
    g.fillRoundedRect(11, -72, 24, 7, 2);
    // Main furnace body
    g.fillStyle(0x5c463c, 1);
    g.fillRoundedRect(-36, -38, 76, 68, 8);
    g.strokeRoundedRect(-36, -38, 76, 68, 8);
    // Top intake funnel
    g.fillStyle(0x4c5663, 1);
    g.fillPoints([
      { x: -40, y: -46 }, { x: -4, y: -46 },
      { x: -10, y: -32 }, { x: -34, y: -32 },
    ], true);
    g.strokePath();
    // Glowing molten furnace hearth
    g.fillStyle(0xff6b1a, 1);
    g.fillRoundedRect(-18, -6, 36, 30, 8);
    g.fillStyle(0xffe066, 1);
    g.fillRoundedRect(-10, 4, 20, 18, 5);
    // Iron grate bars
    g.lineStyle(2, 0x261c17);
    g.lineBetween(-8, -6, -8, 24);
    g.lineBetween(0, -6, 0, 24);
    g.lineBetween(8, -6, 8, 24);
  }

  private buildConveyorRollers(w: number, floorY: number) {
    this.rollerNodes.forEach((r) => r.destroy());
    this.rollerNodes = [];
    const [, rollerCol] = this.skinColors('conveyor');
    const y = floorY + 32;
    const endX = w - 98;

    for (let rx = 24; rx < endX - 6; rx += 34) {
      const c = this.add.container(rx, y).setDepth(9);
      const g = this.add.graphics();
      g.fillStyle(rollerCol, 1);
      g.lineStyle(2, 0x16191f);
      g.fillCircle(0, 0, 8);
      g.strokeCircle(0, 0, 8);
      // Rotating spokes so motion is unmistakable
      g.lineStyle(2, 0x222730);
      g.lineBetween(-6, 0, 6, 0);
      g.lineBetween(0, -6, 0, 6);
      g.fillStyle(0xdfe8f0, 1);
      g.fillCircle(0, 0, 2.5);
      c.add(g);
      this.rollerNodes.push(c);
    }
  }

  private drawConveyor(w: number, floorY: number) {
    const g = this.conveyorLayer;
    g.clear();
    const [belt] = this.skinColors('conveyor');
    const y = floorY + 20;
    const endX = w - 94;

    // Support legs under conveyor
    g.fillStyle(0x282e36, 1);
    for (let lx = 34; lx < endX - 18; lx += 88) {
      g.fillRect(lx, y + 20, 8, 22);
      g.lineStyle(1.5, 0x12151a);
      g.strokeRect(lx, y + 20, 8, 22);
    }

    // Steel side frame rail with metallic highlight
    g.fillStyle(0x3a424d, 1);
    g.fillRoundedRect(10, y + 2, endX - 10, 24, 12);
    g.fillStyle(belt, 1);
    g.fillRoundedRect(12, y, endX - 14, 14, 7);
    g.fillStyle(0xffffff, 0.1);
    g.fillRoundedRect(16, y + 2, endX - 22, 4, 2);
    g.lineStyle(2, 0x14171c);
    g.strokeRoundedRect(10, y, endX - 10, 24, 12);

    // Animated chevrons / belt ribs moving right
    g.lineStyle(2.5, 0xffffff, 0.26);
    const step = 22;
    const off = this.beltOffset % step;
    for (let x = 22 + off; x < endX - 16; x += step) {
      g.lineBetween(x - 4, y + 2, x + 2, y + 6);
      g.lineBetween(x + 2, y + 6, x - 4, y + 10);
    }
  }

  private updateVeinVisibility() {
    if (!this.snap) return;
    const s = this.snap.player.state;
    const v = s.vein;
    const active = Boolean(v && v.mineId === s.activeMine && v.tapsLeft > 0);
    this.veinNode.setVisible(active);
    if (active && v) this.veinLabel.setText(`ЖИЛА ×${v.tapsLeft}`);
  }

  animateHit(x: number, y: number, isVein: boolean) {
    this.hitCounter++;
    const isCrit = isVein || this.hitCounter % 8 === 0;
    const target = isVein ? this.veinNode : this.rockNode;

    // 1. Juicy squash-stretch + micro shake on target + subtle camera punch
    this.tweens.killTweensOf(target);
    target.setScale(1);
    this.tweens.add({
      targets: target,
      scaleX: isCrit ? 1.13 : 1.09,
      scaleY: isCrit ? 0.88 : 0.91,
      duration: 55,
      yoyo: true,
      ease: 'Back.easeOut',
    });
    this.cameras.main.shake(isCrit ? 90 : 50, isCrit ? 0.0045 : 0.0022);

    // 2. Hit flash glow on rock + expanding impact shockwave ring
    if (!isVein) {
      this.rockFlash.setAlpha(isCrit ? 0.75 : 0.45);
      this.tweens.add({ targets: this.rockFlash, alpha: 0, duration: 130 });
    }
    const flash = this.add.image(x, y, 'glow-soft')
      .setTint(isCrit ? 0xffe470 : 0xffffff)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setScale(0.45)
      .setDepth(14);
    this.tweens.add({
      targets: flash,
      scale: isCrit ? 1.4 : 0.95,
      alpha: 0,
      duration: 180,
      onComplete: () => flash.destroy(),
    });

    const ring = this.add.circle(x, y, 8, 0xffe896, 0).setStrokeStyle(2.5, isCrit ? 0xffd84a : 0xfff3cc, 0.9).setDepth(14);
    this.tweens.add({
      targets: ring,
      scale: isCrit ? 4.8 : 3.2,
      alpha: 0,
      duration: 240,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });

    // 3. Pickaxe swing
    this.tweens.killTweensOf(this.pickaxeNode);
    this.pickaxeNode.setAngle(26);
    this.tweens.add({
      targets: this.pickaxeNode,
      angle: -52,
      duration: 70,
      yoyo: true,
      ease: 'Back.easeIn',
    });

    // 4. Flying rock chunks & bright hot sparks
    const mine = this.getMine();
    const ore = ORE_MAP[mine.ores[Math.floor(Math.random() * mine.ores.length)].ore];
    const chipColor = isVein ? 0xffd84a : (ore?.color ?? 0xf4be37);
    const chipCount = isCrit ? 11 : 7;
    for (let i = 0; i < chipCount; i++) {
      const isSpark = i % 2 === 0;
      const obj = isSpark
        ? this.add.circle(x, y, Phaser.Math.FloatBetween(2, 3.8), 0xfff0a0).setBlendMode(Phaser.BlendModes.ADD).setDepth(15)
        : this.add.rectangle(x, y, Phaser.Math.Between(5, 9), Phaser.Math.Between(5, 9), i % 3 === 0 ? mine.palette.rockLight : chipColor)
            .setDepth(14)
            .setAngle(Phaser.Math.Between(0, 360));
      const ang = Phaser.Math.FloatBetween(-Math.PI * 0.95, -Math.PI * 0.05);
      const dist = Phaser.Math.FloatBetween(36, isCrit ? 115 : 85);
      this.tweens.add({
        targets: obj,
        x: x + Math.cos(ang) * dist,
        y: y + Math.sin(ang) * dist + 44,
        alpha: 0,
        scale: 0.25,
        angle: isSpark ? 0 : Phaser.Math.Between(-240, 240),
        duration: Phaser.Math.Between(300, 520),
        ease: 'Quad.easeOut',
        onComplete: () => obj.destroy(),
      });
    }

    // 5. Floating damage/yield numbers
    const gain = this.snap ? tapUnits(this.snap.player.state, mine.id) * (isVein ? 8 : 1) : 1;
    const label = isVein ? `+${fmt(gain)}!` : `+${fmt(gain)}`;
    const txt = this.add.text(x + Phaser.Math.Between(-18, 18), y - 18, label, {
      fontSize: isCrit ? '22px' : '17px',
      fontStyle: 'bold',
      color: isCrit ? '#ffe76b' : '#ffffff',
      stroke: '#1c1108',
      strokeThickness: 5,
    }).setOrigin(0.5).setDepth(17).setScale(isCrit ? 1.2 : 1);
    this.tweens.add({
      targets: txt,
      y: y - (isCrit ? 92 : 76),
      scale: isCrit ? 0.95 : 0.9,
      alpha: 0,
      duration: isCrit ? 700 : 560,
      ease: 'Cubic.easeOut',
      onComplete: () => txt.destroy(),
    });
  }

  private triggerReceiverBounce(color: number) {
    this.tweens.killTweensOf(this.receiverNode);
    this.receiverNode.setScale(1);
    this.tweens.add({
      targets: this.receiverNode,
      scaleX: 1.07,
      scaleY: 0.93,
      duration: 75,
      yoyo: true,
      ease: 'Quad.easeOut',
    });
    const rx = this.receiverNode.x - 10;
    const ry = this.receiverNode.y - 16;
    for (let i = 0; i < 4; i++) {
      const sp = this.add.circle(rx, ry, 2.5, color).setDepth(11);
      this.tweens.add({
        targets: sp,
        x: rx + Phaser.Math.FloatBetween(-22, 22),
        y: ry - Phaser.Math.FloatBetween(12, 32),
        alpha: 0,
        duration: 280,
        onComplete: () => sp.destroy(),
      });
    }
  }

  celebrateRare(label: string, color = 0xffd84a) {
    if (!this.sys?.isActive()) return;
    const w = this.scale.width;
    const h = this.scale.height;
    const glow = this.add.image(w * 0.5, h * 0.45, 'glow-soft')
      .setTint(color)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setScale(0.6)
      .setDepth(18);
    this.tweens.add({
      targets: glow,
      scale: 4.5,
      alpha: 0,
      duration: 700,
      ease: 'Cubic.easeOut',
      onComplete: () => glow.destroy(),
    });
    const banner = this.add.text(w * 0.5, h * 0.32, label, {
      fontSize: '18px',
      fontStyle: 'bold',
      color: '#fff9d6',
      backgroundColor: '#1d150e',
      padding: { x: 14, y: 7 },
      stroke: '#000000',
      strokeThickness: 3,
    }).setOrigin(0.5).setDepth(19);
    this.tweens.add({
      targets: banner,
      y: h * 0.24,
      alpha: 0,
      duration: 1500,
      delay: 480,
      onComplete: () => banner.destroy(),
    });
  }

  update(time: number, delta: number) {
    const dt = delta / 1000;
    const w = this.scale.width;
    const h = this.scale.height;
    const floorY = h * 0.72;
    const eq = this.snap?.player.state.equipment;

    // Lantern sway + realistic warm flicker
    for (const l of this.lanterns) {
      const sway = Math.sin(time * 0.0017 + l.phase) * 3.5;
      l.root.setAngle(sway);
      const flicker = 0.72 + Math.sin(time * 0.011 + l.phase * 3) * 0.07 + Math.sin(time * 0.029 + l.phase) * 0.04;
      l.glow.setAlpha(flicker);
      l.cone.setAlpha(0.045 + flicker * 0.025);
    }

    // Dust motes floating inside lantern beams
    for (const m of this.lightMotes) {
      m.gfx.x += Math.sin(time * 0.0012 + m.phase) * 0.18;
      m.gfx.y += Math.cos(time * 0.001 + m.phase) * 0.14;
      m.gfx.setAlpha(m.baseAlpha * (0.5 + 0.5 * Math.sin(time * 0.003 + m.phase)));
    }

    // Vein pulse
    if (this.veinNode.visible) {
      const s = 1 + Math.sin(time * 0.007) * 0.06;
      this.veinNode.setScale(s);
      this.veinGlow.setAlpha(0.55 + 0.25 * Math.sin(time * 0.009));
    }

    // Drill vibration
    if (this.drillNode.visible) {
      const cx = w * 0.5;
      const cy = h * 0.48;
      this.drillNode.setPosition(cx - 114 + Math.sin(time * 0.065) * 2.5, cy + 16 + Math.cos(time * 0.09) * 1.2);
    }

    // Auto-miners swinging with dust puff at strike peak
    for (const m of this.minersGroup) {
      const curSin = Math.sin(time * 0.0065 + m.phase);
      m.arm.setAngle(curSin * 44);
      if (m.prevSin < 0.92 && curSin >= 0.92) {
        const puff = this.add.circle(m.root.x + (m.flip ? -12 : 12), m.root.y + 12, 5, 0xd8c8b4, 0.42).setDepth(8);
        this.tweens.add({
          targets: puff,
          y: puff.y - 12,
          scale: 2.1,
          alpha: 0,
          duration: 360,
          onComplete: () => puff.destroy(),
        });
      }
      m.prevSin = curSin;
    }

    // Industrial conveyor animation + spinning rollers
    const speed = eq ? Math.min(185, 42 + eq.conveyor * 6) : 42;
    const hasAuto = (eq?.miners ?? 0) > 0;
    const beltActive = hasAuto || this.conveyorItems.length > 0;
    if (beltActive) {
      this.beltOffset += speed * dt;
      this.drawConveyor(w, floorY);
      const angDelta = (speed * dt) / 8;
      for (const r of this.rollerNodes) r.rotation += angDelta;
    }

    if (hasAuto) {
      this.spawnTimer += dt;
      const spawnInterval = Math.max(0.28, 1.35 - (eq?.miners ?? 0) * 0.04);
      if (this.spawnTimer >= spawnInterval && this.conveyorItems.length < 10) {
        this.spawnTimer = 0;
        const mine = this.getMine();
        const ore = ORE_MAP[mine.ores[Math.floor(Math.random() * mine.ores.length)].ore];
        const c = this.add.container(22, floorY + 13).setDepth(10);
        const g = this.add.graphics();
        g.fillStyle(ore.dark, 1);
        g.fillPoints([{ x: -8, y: 4 }, { x: -6, y: -6 }, { x: 4, y: -7 }, { x: 8, y: 2 }, { x: 0, y: 6 }], true);
        g.fillStyle(ore.color, 1);
        g.fillPoints([{ x: -7, y: 2 }, { x: -5, y: -5 }, { x: 3, y: -6 }, { x: 6, y: 1 }], true);
        g.fillStyle(ore.light, 0.85);
        g.fillCircle(-2, -3, 2.2);
        c.add(g);
        this.conveyorItems.push({ gfx: c, x: 22, oreColor: ore.color });
      }
    }

    const endX = w - 94;
    for (let i = this.conveyorItems.length - 1; i >= 0; i--) {
      const it = this.conveyorItems[i];
      it.x += speed * dt;
      it.gfx.setPosition(it.x, floorY + 13);
      if (it.x >= endX) {
        const dropObj = it.gfx;
        const dropCol = it.oreColor;
        this.conveyorItems.splice(i, 1);
        // Arc drop into receiver minecart/crusher
        this.tweens.add({
          targets: dropObj,
          x: this.receiverNode.x - 10,
          y: this.receiverNode.y - 12,
          angle: 90,
          scale: 0.7,
          duration: 180,
          ease: 'Quad.easeIn',
          onComplete: () => {
            dropObj.destroy();
            this.triggerReceiverBounce(dropCol);
          },
        });
      }
    }

    // Refinery chimney smoke
    if ((eq?.refinery ?? 0) > 0) {
      this.smokeTimer += dt;
      if (this.smokeTimer > 0.5) {
        this.smokeTimer = 0;
        const puff = this.add.circle(this.receiverNode.x + 23, this.receiverNode.y - 72, 6, 0xd8d0c8, 0.4).setDepth(7);
        this.tweens.add({
          targets: puff,
          y: puff.y - 58,
          x: puff.x + Phaser.Math.Between(-18, 18),
          scale: 2.3,
          alpha: 0,
          duration: 1200,
          onComplete: () => puff.destroy(),
        });
      }
    }

    // Ambient particles
    for (const d of this.ambientDots) {
      d.gfx.x += d.vx * dt;
      d.gfx.y += d.vy * dt;
      d.gfx.setAlpha(d.baseAlpha * (0.65 + 0.35 * Math.sin(time * 0.003 + d.phase)));
      if (d.gfx.y < 0) d.gfx.y = floorY;
      if (d.gfx.y > floorY) d.gfx.y = 10;
      if (d.gfx.x < 0) d.gfx.x = w;
      if (d.gfx.x > w) d.gfx.x = 0;
    }

    for (const f of this.fireflies) {
      f.gfx.x += (f.vx + Math.sin(time * 0.002 + f.phase) * 10) * dt;
      f.gfx.y += (f.vy + Math.cos(time * 0.0025 + f.phase) * 8) * dt;
      f.gfx.setAlpha(0.35 + 0.65 * Math.abs(Math.sin(time * 0.004 + f.phase)));
      if (f.gfx.x < w * 0.1) f.vx = Math.abs(f.vx);
      if (f.gfx.x > w * 0.9) f.vx = -Math.abs(f.vx);
      if (f.gfx.y < h * 0.18) f.vy = Math.abs(f.vy);
      if (f.gfx.y > floorY - 16) f.vy = -Math.abs(f.vy);
    }
  }
}
