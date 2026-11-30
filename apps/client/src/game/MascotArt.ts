import {
  MASCOT_COLORS,
  type MascotAnimationState,
  type MascotColorId,
  type MascotType,
} from '@barf-pani/shared';

export interface DrawMascotOptions {
  mascot: MascotType;
  color: MascotColorId;
  state?: MascotAnimationState;
  facing?: 'left' | 'right';
  phase?: number; // 0..1 animation phase
}

export function drawMascotOnCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  opts: DrawMascotOptions,
): void {
  const palette = MASCOT_COLORS[opts.color] ?? MASCOT_COLORS.blue;
  const phase = opts.phase ?? 0;
  const state = opts.state ?? 'idle';
  const facing = opts.facing ?? 'right';

  const isMoving = state === 'running' || state === 'chasing' || state === 'turning';
  const isFrozen = state === 'frozen';
  const isVictory = state === 'victory' || state === 'celebrating';

  const bobY = isFrozen
    ? 0
    : isVictory
      ? -Math.abs(Math.sin(phase * Math.PI * 2)) * 8
      : isMoving
        ? Math.sin(phase * Math.PI * 4) * 3.5
        : Math.sin(phase * Math.PI * 2) * 1.6;

  const stride = isFrozen ? 0 : isMoving ? Math.sin(phase * Math.PI * 4) * 7.5 : 0;

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  const cx = width / 2;
  const cy = height / 2 + 5;
  const scale = Math.min(width, height) / 96;

  ctx.translate(cx, cy);
  ctx.scale(scale * (facing === 'left' ? -1 : 1), scale);

  // Crisp ground shadow
  ctx.fillStyle = 'rgba(2, 6, 23, 0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 34, 21, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Chasing speed lines / Frost trail
  if (state === 'chasing') {
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.75)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-36, -6);
    ctx.lineTo(-21, -6);
    ctx.moveTo(-40, 4);
    ctx.lineTo(-23, 4);
    ctx.moveTo(-33, 14);
    ctx.lineTo(-20, 14);
    ctx.stroke();
  }

  // Victory aura ring
  if (isVictory) {
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -2, 34, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.translate(0, bobY);

  // Shorts / Pants legs with outline
  ctx.fillStyle = '#1E293B';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-12 - stride * 0.4, 15, 9.5, 13, 3.5);
  ctx.roundRect(2.5 + stride * 0.4, 15, 9.5, 13, 3.5);
  ctx.fill();
  ctx.stroke();

  // Shoes / Sneakers with colored upper & white soles
  ctx.fillStyle = palette.primaryHex;
  ctx.beginPath();
  ctx.roundRect(-14.5 - stride * 0.4, 24, 12.5, 7.5, 3);
  ctx.roundRect(2 + stride * 0.4, 24, 12.5, 7.5, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(-13.5 - stride * 0.4, 29, 10.5, 2.2);
  ctx.fillRect(3 + stride * 0.4, 29, 10.5, 2.2);

  if (opts.mascot === 'barf') {
    drawBarfBodyAndHead(ctx, palette.primaryHex, palette.secondaryHex, palette.accentHex, stride, isVictory);
  } else {
    drawPaniBodyAndHead(ctx, palette.primaryHex, palette.secondaryHex, palette.accentHex, stride, isVictory);
  }

  // Frozen crystalline ice block encasement
  if (isFrozen) {
    ctx.fillStyle = 'rgba(125, 211, 252, 0.52)';
    ctx.strokeStyle = '#E0F2FE';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-25, -28);
    ctx.lineTo(-10, -40);
    ctx.lineTo(15, -38);
    ctx.lineTo(26, -24);
    ctx.lineTo(28, 28);
    ctx.lineTo(-26, 28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-15, -28);
    ctx.lineTo(-4, 16);
    ctx.moveTo(6, -31);
    ctx.lineTo(15, -3);
    ctx.stroke();
    drawSnowflake(ctx, -15, -14, 4.8, '#FFFFFF');
    drawSnowflake(ctx, 14, 10, 4.2, '#FFFFFF');
  }

  // Rescued splash aura
  if (state === 'rescued') {
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, -4, 31, 0, Math.PI * 2);
    ctx.stroke();
    drawWaterDrop(ctx, -24, -18, 3.5, '#38BDF8', '#E0F2FE');
    drawWaterDrop(ctx, 25, -14, 3.5, '#38BDF8', '#E0F2FE');
  }

  ctx.restore();
}

function drawCartoonEyes(ctx: CanvasRenderingContext2D, angry: boolean): void {
  // White sclera
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.ellipse(-4.2, -17, 3.2, 3.8, 0, 0, Math.PI * 2);
  ctx.ellipse(5.8, -17, 3.2, 3.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Dark pupils
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(-3.6, -16.8, 2.0, 0, Math.PI * 2);
  ctx.arc(6.4, -16.8, 2.0, 0, Math.PI * 2);
  ctx.fill();

  // Glossy eye catchlights
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(-4.3, -17.8, 0.85, 0, Math.PI * 2);
  ctx.arc(5.7, -17.8, 0.85, 0, Math.PI * 2);
  ctx.fill();

  // Expressive eyebrows
  ctx.strokeStyle = '#291002';
  ctx.lineWidth = 2.1;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (angry) {
    ctx.moveTo(-8, -22);
    ctx.lineTo(-1, -20);
    ctx.moveTo(9.5, -22);
    ctx.lineTo(3, -20);
  } else {
    ctx.moveTo(-7.5, -21.5);
    ctx.lineTo(-1.5, -22);
    ctx.moveTo(2.5, -22);
    ctx.lineTo(8.5, -21.5);
  }
  ctx.stroke();
}

function drawBarfBodyAndHead(
  ctx: CanvasRenderingContext2D,
  primary: string,
  secondary: string,
  accent: string,
  stride: number,
  isVictory: boolean,
): void {
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.6;

  // Winter parka torso
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.roundRect(-16.5, -2, 33, 22, 8);
  ctx.fill();
  ctx.stroke();

  // Zipper highlight
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, 2);
  ctx.lineTo(0, 19);
  ctx.stroke();

  // Fluffy fur collar trim
  ctx.fillStyle = '#F8FAFC';
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(-15.5, -5, 31, 8, 4.5);
  ctx.fill();
  ctx.stroke();

  // Arms + fingerless winter gloves
  const armLift = isVictory ? -12 : stride * 0.6;
  ctx.fillStyle = primary;
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-22.5, 0 - armLift * 0.4, 8, 15, 4);
  ctx.roundRect(14.5, 0 + armLift * 0.4, 8, 15, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(-18.5, 15 - armLift * 0.4, 4.2, 0, Math.PI * 2);
  ctx.arc(18.5, 15 + armLift * 0.4, 4.2, 0, Math.PI * 2);
  ctx.fill();

  // Chest snowflake emblem
  drawSnowflake(ctx, 0, 11, 5.8, '#FFFFFF');

  // Head with clean cartoon outline
  ctx.fillStyle = '#FDBA74';
  ctx.strokeStyle = '#7C2D12';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, -17, 15.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cheek bandage (from poster)
  ctx.fillStyle = '#FEF3C7';
  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.roundRect(-10.5, -13.5, 6.5, 3.2, 1);
  ctx.fill();
  ctx.stroke();

  drawCartoonEyes(ctx, true);

  // Energetic shout/grin
  ctx.fillStyle = '#991B1B';
  ctx.beginPath();
  ctx.roundRect(-3.5, -11.2, 8.5, 4.2, 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(-2.5, -11, 6.5, 1.8);

  // Spiky dark-brown hair
  ctx.fillStyle = '#451A03';
  ctx.strokeStyle = '#1C0A00';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-16, -22);
  ctx.lineTo(-19, -34);
  ctx.lineTo(-9, -29);
  ctx.lineTo(-2, -40);
  ctx.lineTo(5.5, -30);
  ctx.lineTo(15, -36);
  ctx.lineTo(16, -22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Winter headband with snowflake emblem
  ctx.fillStyle = secondary;
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(-15.5, -27.5, 31, 6.5, 2.5);
  ctx.fill();
  ctx.stroke();
  drawSnowflake(ctx, 1.5, -24.2, 3.1, accent);
}

function drawPaniBodyAndHead(
  ctx: CanvasRenderingContext2D,
  primary: string,
  secondary: string,
  _accent: string,
  stride: number,
  isVictory: boolean,
): void {
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.5;

  // White athletic shirt layered under sporty hoodie
  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.roundRect(-14.5, -1, 29, 21, 7);
  ctx.fill();
  ctx.stroke();

  // Sporty hoodie shoulders & collar
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.roundRect(-16.5, -2.5, 33, 11.5, 6);
  ctx.fill();
  ctx.stroke();

  // Arms + sporty wristbands
  const armSwing = isVictory ? -12 : stride * 0.6;
  ctx.fillStyle = '#FDBA74';
  ctx.strokeStyle = '#7C2D12';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(-21.5, 2 + armSwing * 0.4, 7.5, 13.5, 3.5);
  ctx.roundRect(14, 2 - armSwing * 0.4, 7.5, 13.5, 3.5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = primary;
  ctx.fillRect(-21.5, 9 + armSwing * 0.4, 7.5, 3.5);
  ctx.fillRect(14, 9 - armSwing * 0.4, 7.5, 3.5);

  // Chest water-drop emblem
  drawWaterDrop(ctx, 0, 11.5, 5.4, primary, secondary);

  // Neck headphones
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, -3, 10, 0.2, Math.PI - 0.2);
  ctx.stroke();
  ctx.fillStyle = '#334155';
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(-10, -2, 4.2, 0, Math.PI * 2);
  ctx.arc(10, -2, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Head
  ctx.fillStyle = '#FDBA74';
  ctx.strokeStyle = '#7C2D12';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, -17, 15.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  drawCartoonEyes(ctx, false);

  // Friendly big smile
  ctx.fillStyle = '#991B1B';
  ctx.beginPath();
  ctx.arc(1, -11.5, 4.8, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(-2.5, -11.5, 7, 1.8);

  // Dark brown hair tuft peeking under cap
  ctx.fillStyle = '#451A03';
  ctx.beginPath();
  ctx.arc(0, -21, 14, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(8, -24);
  ctx.lineTo(17, -21);
  ctx.lineTo(12, -18);
  ctx.closePath();
  ctx.fill();

  // Backwards sporty cap with brim & water-drop emblem
  ctx.fillStyle = primary;
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, -22, 15.2, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = secondary;
  ctx.beginPath();
  ctx.roundRect(-21.5, -24.5, 14.5, 4.8, 2.2);
  ctx.fill();
  ctx.stroke();
  drawWaterDrop(ctx, 3, -29.5, 3.2, '#E0F2FE', '#FFFFFF');
}

function drawSnowflake(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.2, r * 0.32);
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(-r, 0);
    ctx.lineTo(r, 0);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWaterDrop(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  fill: string,
  highlight: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.25);
  ctx.bezierCurveTo(r, -r * 0.2, r, r, 0, r);
  ctx.bezierCurveTo(-r, r, -r, -r * 0.2, 0, -r * 1.25);
  ctx.fill();

  ctx.fillStyle = highlight;
  ctx.beginPath();
  ctx.arc(-r * 0.25, r * 0.25, r * 0.26, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
