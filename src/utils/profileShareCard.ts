import type { PuzzleStreakSummary } from './puzzleStreak';

export interface ProfileShareCardPayload {
  displayName: string;
  rankLabel: string;
  highestRating: number;
  highestRatingSource: string;
  onlineRating?: number | null;
  puzzleRating: number;
  wins?: number;
  draws?: number;
  losses?: number;
  solvedPuzzlesCount: number;
  dateKey: string;
  streak: PuzzleStreakSummary;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function generateProfileShareCard(payload: ProfileShareCardPayload): {
  dataUrl: string;
  filename: string;
} {
  const W = 1200;
  const H = 675;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  // 1. Deep Obsidian & Warm Charcoal Studio Backdrop
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0C0E14');
  bg.addColorStop(0.55, '#131722');
  bg.addColorStop(1, '#1A1E2B');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle warm gold radial ambient glow top-right
  const glow = ctx.createRadialGradient(W * 0.82, H * 0.16, 20, W * 0.82, H * 0.16, 460);
  glow.addColorStop(0, 'rgba(212, 163, 89, 0.16)');
  glow.addColorStop(1, 'rgba(212, 163, 89, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Subtle decorative 8x8 chess grid watermark on right side
  const cell = 34;
  const gridX = W - cell * 8 - 44;
  const gridY = 44;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 === 0) {
        const fade = Math.max(0.012, 0.055 - r * 0.004 - (7 - c) * 0.004);
        ctx.fillStyle = `rgba(212, 163, 89, ${fade.toFixed(3)})`;
        ctx.fillRect(gridX + c * cell, gridY + r * cell, cell - 2, cell - 2);
      }
    }
  }

  // Outer brass frame & inner hairline frame
  drawRoundedRect(ctx, 22, 22, W - 44, H - 44, 24);
  ctx.strokeStyle = 'rgba(212, 163, 89, 0.42)';
  ctx.lineWidth = 2;
  ctx.stroke();

  drawRoundedRect(ctx, 32, 32, W - 64, H - 64, 18);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // 2. Top Brand Header
  ctx.fillStyle = '#D4A359';
  ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('CHESSNOVA 3D', 64, 84);

  ctx.fillStyle = 'rgba(184, 180, 169, 0.78)';
  ctx.font = '500 14px "JetBrains Mono", ui-monospace, monospace';
  const stampText = `PLAYER SUMMARY  ·  ${payload.dateKey}`;
  const stampWidth = ctx.measureText(stampText).width;
  ctx.fillText(stampText, W - 64 - stampWidth, 83);

  // Divider hairline
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(64, 108);
  ctx.lineTo(W - 64, 108);
  ctx.stroke();

  // 3. Player Name & Rank Tier
  const safeName =
    payload.displayName.length > 26
      ? `${payload.displayName.slice(0, 25)}…`
      : payload.displayName;
  ctx.fillStyle = '#F4F1EA';
  ctx.font = '700 44px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(safeName, 64, 174);

  // Rank badge next to or under player name
  const tierText = payload.rankLabel.toUpperCase();
  ctx.font = '700 13px "JetBrains Mono", ui-monospace, monospace';
  const badgeW = ctx.measureText(tierText).width + 28;
  drawRoundedRect(ctx, 64, 192, badgeW, 30, 6);
  ctx.fillStyle = 'rgba(212, 163, 89, 0.16)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(212, 163, 89, 0.52)';
  ctx.lineWidth = 1.25;
  ctx.stroke();
  ctx.fillStyle = '#E8C884';
  ctx.fillText(tierText, 78, 212);

  if (payload.streak.currentTier) {
    const achText = `STREAK TIER: ${payload.streak.currentTier.title.toUpperCase()}`;
    const achW = ctx.measureText(achText).width + 26;
    drawRoundedRect(ctx, 76 + badgeW, 192, achW, 30, 6);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.stroke();
    ctx.fillStyle = '#D6D2C9';
    ctx.fillText(achText, 89 + badgeW, 212);
  }

  // 4. Two Hero Stat Cards (Highest Rating + Current Puzzle Streak)
  const cardTop = 252;
  const cardH = 262;
  const gap = 28;
  const leftW = 506;
  const rightW = W - 128 - leftW - gap;

  // Left Card: Highest Rating
  drawRoundedRect(ctx, 64, cardTop, leftW, cardH, 16);
  ctx.fillStyle = 'rgba(16, 18, 25, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(212, 163, 89, 0.34)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#9C9990';
  ctx.font = '600 13px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('HIGHEST RATING', 94, cardTop + 42);

  ctx.fillStyle = '#D4A359';
  ctx.font = '700 76px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(String(payload.highestRating), 94, cardTop + 128);

  const ratingWidth = ctx.measureText(String(payload.highestRating)).width;
  ctx.fillStyle = '#B8B4A9';
  ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('ELO', 108 + ratingWidth, cardTop + 126);

  ctx.fillStyle = '#E6E2D8';
  ctx.font = '500 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(payload.highestRatingSource, 94, cardTop + 168);

  // Secondary rating pills inside left card
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.beginPath();
  ctx.moveTo(94, cardTop + 194);
  ctx.lineTo(64 + leftW - 30, cardTop + 194);
  ctx.stroke();

  ctx.fillStyle = '#9C9990';
  ctx.font = '500 13px "JetBrains Mono", ui-monospace, monospace';
  const subLeft =
    typeof payload.onlineRating === 'number'
      ? `Online ${payload.onlineRating}   ·   Tactical ${payload.puzzleRating}`
      : `Tactical Rating ${payload.puzzleRating}   ·   ${payload.solvedPuzzlesCount} Solved`;
  ctx.fillText(subLeft, 94, cardTop + 228);

  // Right Card: Current Puzzle Streak
  const rightX = 64 + leftW + gap;
  drawRoundedRect(ctx, rightX, cardTop, rightW, cardH, 16);
  ctx.fillStyle = 'rgba(16, 18, 25, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(212, 163, 89, 0.34)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#9C9990';
  ctx.font = '600 13px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('CURRENT PUZZLE STREAK', rightX + 30, cardTop + 42);

  const bestLabel = `BEST ${payload.streak.bestDays}D`;
  const bestW = ctx.measureText(bestLabel).width;
  ctx.fillStyle = '#D4A359';
  ctx.fillText(bestLabel, rightX + rightW - 30 - bestW, cardTop + 42);

  ctx.fillStyle = '#F4F1EA';
  ctx.font = '700 76px "JetBrains Mono", ui-monospace, monospace';
  const daysStr = String(payload.streak.currentDays);
  ctx.fillText(daysStr, rightX + 30, cardTop + 128);
  const daysW = ctx.measureText(daysStr).width;

  ctx.fillStyle = '#B8B4A9';
  ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    payload.streak.currentDays === 1 ? 'CONSECUTIVE DAY' : 'CONSECUTIVE DAYS',
    rightX + 46 + daysW,
    cardTop + 126
  );

  // Progress bar to next achievement level inside right card
  const barX = rightX + 30;
  const barY = cardTop + 186;
  const barW = rightW - 60;
  const barH = 14;

  const nextTitle = payload.streak.nextTier
    ? `Next Level: ${payload.streak.nextTier.title} (${payload.streak.currentDays}/${payload.streak.nextTier.daysRequired}d)`
    : 'All Streak Achievements Unlocked';
  ctx.fillStyle = '#D6D2C9';
  ctx.font = '500 14px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(nextTitle, barX, barY - 12);

  const pctStr = `${payload.streak.progressPct}%`;
  ctx.fillStyle = '#D4A359';
  ctx.font = '700 14px "JetBrains Mono", ui-monospace, monospace';
  const pctW = ctx.measureText(pctStr).width;
  ctx.fillText(pctStr, barX + barW - pctW, barY - 12);

  drawRoundedRect(ctx, barX, barY, barW, barH, 7);
  ctx.fillStyle = '#242836';
  ctx.fill();

  const fillW = Math.max(payload.streak.progressPct > 0 ? 14 : 0, (barW * payload.streak.progressPct) / 100);
  if (fillW > 0) {
    drawRoundedRect(ctx, barX, barY, fillW, barH, 7);
    const barGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
    barGrad.addColorStop(0, '#B98537');
    barGrad.addColorStop(0.55, '#D4A359');
    barGrad.addColorStop(1, '#F3D28B');
    ctx.fillStyle = barGrad;
    ctx.fill();
  }

  // Last 7 days mini ticks inside right card
  const chipGap = 8;
  const chipW = Math.floor((barW - chipGap * 6) / 7);
  payload.streak.recent7Days.forEach((d, idx) => {
    const cx = barX + idx * (chipW + chipGap);
    const cy = barY + 26;
    drawRoundedRect(ctx, cx, cy, chipW, 28, 6);
    ctx.fillStyle = d.solved ? 'rgba(212, 163, 89, 0.22)' : 'rgba(255, 255, 255, 0.04)';
    ctx.fill();
    ctx.strokeStyle = d.solved ? 'rgba(212, 163, 89, 0.65)' : 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = d.solved ? '#F3D28B' : '#7D7A72';
    ctx.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
    const lbl = d.shortLabel.slice(0, 2).toUpperCase();
    const lw = ctx.measureText(lbl).width;
    ctx.fillText(lbl, cx + (chipW - lw) / 2, cy + 18);
  });

  // 5. Footer Career Strip
  const footY = 562;
  drawRoundedRect(ctx, 64, footY, W - 128, 56, 12);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const hasRecord =
    typeof payload.wins === 'number' &&
    typeof payload.losses === 'number' &&
    typeof payload.draws === 'number';
  const footerLeft = hasRecord
    ? `CAREER RECORD   ${payload.wins}W · ${payload.draws}D · ${payload.losses}L`
    : `TACTICS MASTERED   ${payload.solvedPuzzlesCount} PUZZLES SOLVED`;
  ctx.fillStyle = '#C8C4BA';
  ctx.font = '600 14px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(footerLeft, 90, footY + 34);

  const footerRight = `${payload.streak.totalActiveDays} ACTIVE PUZZLE DAYS`;
  const frW = ctx.measureText(footerRight).width;
  ctx.fillStyle = '#D4A359';
  ctx.fillText(footerRight, W - 90 - frW, footY + 34);

  const dataUrl = canvas.toDataURL('image/png');
  const slug = payload.displayName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'player';
  const filename = `chessnova-${slug}-profile-${payload.dateKey}.png`;

  return { dataUrl, filename };
}

export function triggerImageDownload(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
