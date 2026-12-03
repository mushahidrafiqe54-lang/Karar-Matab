import React, { useEffect, useRef } from 'react';

// Compact 5x7 dot-matrix font for crisp skywriting of "KARAR MATAB"
const GLYPHS: Record<string, string[]> = {
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  ' ': ['00', '00', '00', '00', '00', '00', '00'],
};

interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseR: number;
  age: number;
  life: number;
  softness: number;
}

interface Spark {
  x: number;
  y: number;
  r: number;
  alpha: number;
  vx: number;
  vy: number;
}

export const FooterSkywriting: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const restartRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const text = 'KARAR MATAB';
    const totalCols = text
      .split('')
      .reduce((acc, ch, i) => acc + (GLYPHS[ch]?.[0].length ?? 4) + (i < text.length - 1 ? 1.35 : 0), 0);

    // Precompute normalized grid cells for each row (0..6)
    const rowCells: Array<Array<{ colNorm: number }>> = Array.from({ length: 7 }, () => []);
    let cursorCol = 0;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const pattern = GLYPHS[ch] || GLYPHS[' '];
      const charCols = pattern[0].length;
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < charCols; c++) {
          if (pattern[r][c] === '1') {
            rowCells[r].push({ colNorm: (cursorCol + c + 0.5) / totalCols });
          }
        }
      }
      cursorCol += charCols + (i < text.length - 1 ? 1.35 : 0);
    }

    const rowStagger = [0, 0.035, 0.015, 0.05, 0.025, 0.06, 0.01];
    let cycleStart = performance.now();
    const cycleDuration = 7800; // ms: sweep -> form -> cloud dissolve -> reset
    const sweepDuration = 2900; // ms for flyers to cross

    let puffs: Puff[] = [];
    let spawnedFlags = rowCells.map((cells) => cells.map(() => false));

    const sparks: Spark[] = Array.from({ length: 24 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.8 + Math.random() * 1.4,
      alpha: 0.14 + Math.random() * 0.28,
      vx: 0.000018 + Math.random() * 0.00003,
      vy: (Math.random() - 0.5) * 0.000012,
    }));

    restartRef.current = () => {
      cycleStart = performance.now();
      puffs = [];
      spawnedFlags = rowCells.map((cells) => cells.map(() => false));
    };

    const drawFlyer = (x: number, y: number, scale: number, alpha: number) => {
      if (alpha <= 0.02) return;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.globalAlpha = alpha;

      // Crisp miniature courier jet / wing silhouette matching Karar Matab white + gold accent
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(-4, -3.4);
      ctx.lineTo(-9, -8.5);
      ctx.lineTo(-5.5, -1.6);
      ctx.lineTo(-11, -3);
      ctx.lineTo(-9, 0);
      ctx.lineTo(-11, 3);
      ctx.lineTo(-5.5, 1.6);
      ctx.lineTo(-9, 8.5);
      ctx.lineTo(-4, 3.4);
      ctx.closePath();
      ctx.fill();

      // Tiny herbal gold/emerald wing stripe
      ctx.fillStyle = '#FCE014';
      ctx.fillRect(-7.5, -1.1, 6, 2.2);

      // Subtle engine puff glow behind tail
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(-13, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    let rafId = 0;
    let lastTime = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        canvas.width = Math.round(rect.width * dpr);
        canvas.height = Math.round(rect.height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const drawFrame = (now: number) => {
      const dt = Math.min(48, now - lastTime);
      lastTime = now;

      const rect = canvas.getBoundingClientRect();
      const w = rect.width || 900;
      const h = rect.height || 130;
      ctx.clearRect(0, 0, w, h);

      // Subtle ambient botanical stars/pollen dust
      for (const sp of sparks) {
        sp.x = (sp.x + sp.vx * dt) % 1;
        sp.y = (sp.y + sp.vy * dt + 1) % 1;
        ctx.fillStyle = `rgba(255, 255, 255, ${sp.alpha})`;
        ctx.beginPath();
        ctx.arc(sp.x * w, sp.y * h, sp.r, 0, Math.PI * 2);
        ctx.fill();
      }

      const marginX = Math.max(18, w * 0.045);
      const drawW = Math.max(160, w - marginX * 2);
      const rowH = Math.min(14, Math.max(7.5, (h - 24) / 7));
      const totalMatrixH = rowH * 6;
      const startY = Math.max(14, (h - totalMatrixH) * 0.46);
      const cellSize = Math.max(5.2, Math.min(11.5, drawW / totalCols));

      if (prefersReducedMotion) {
        for (let r = 0; r < 7; r++) {
          const y = startY + r * rowH;
          for (const cell of rowCells[r]) {
            const x = marginX + cell.colNorm * drawW;
            ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
            ctx.beginPath();
            ctx.arc(x, y, cellSize * 0.56, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        return;
      }

      const elapsed = now - cycleStart;
      if (elapsed >= cycleDuration) {
        cycleStart = now;
        puffs = [];
        spawnedFlags = rowCells.map((cells) => cells.map(() => false));
      }

      const cycleT = (now - cycleStart) / cycleDuration;

      // Update & draw drifting skywriting cloud puffs
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        p.age += dt;
        if (p.age >= p.life) {
          puffs.splice(i, 1);
          continue;
        }
        const progress = p.age / p.life;
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        // Crisp dot-cloud first (~0.45 life), then gentle bloom & dissolve (~0.45..1.0)
        const radiusScale =
          progress < 0.35
            ? 0.85 + (progress / 0.35) * 0.35
            : 1.2 + Math.pow((progress - 0.35) / 0.65, 1.15) * 1.45;
        const radius = p.baseR * radiusScale;

        let alpha = 1;
        if (progress < 0.08) {
          alpha = progress / 0.08;
        } else if (progress > 0.52) {
          alpha = Math.max(0, 1 - (progress - 0.52) / 0.48);
        }

        // Soft cloud puff with bright core + misty outer halo
        const grad = ctx.createRadialGradient(p.x, p.y, radius * 0.15, p.x, p.y, radius);
        grad.addColorStop(0, `rgba(255, 255, 255, ${0.92 * alpha})`);
        grad.addColorStop(0.55, `rgba(232, 252, 236, ${0.58 * alpha})`);
        grad.addColorStop(1, 'rgba(232, 252, 236, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Sweep flyers across the 7 horizontal letter rows
      const sweepBaseProgress = (now - cycleStart) / sweepDuration;
      for (let r = 0; r < 7; r++) {
        const rowProgress = Math.max(0, (sweepBaseProgress - rowStagger[r]) / 0.92);
        if (rowProgress > 0 && rowProgress < 1.15) {
          const flyerX = -26 + rowProgress * (w + 68);
          const flyerY = startY + r * rowH;

          // Spawn cloud puffs as flyer passes each letter dot
          const cells = rowCells[r];
          for (let ci = 0; ci < cells.length; ci++) {
            if (!spawnedFlags[r][ci]) {
              const targetX = marginX + cells[ci].colNorm * drawW;
              if (flyerX >= targetX) {
                spawnedFlags[r][ci] = true;
                for (let k = 0; k < 2; k++) {
                  puffs.push({
                    x: targetX + (Math.random() - 0.5) * cellSize * 0.35,
                    y: flyerY + (Math.random() - 0.5) * cellSize * 0.35,
                    vx: 0.006 + Math.random() * 0.01,
                    vy: -0.002 + (Math.random() - 0.5) * 0.004,
                    baseR: cellSize * (0.65 + Math.random() * 0.25),
                    age: 0,
                    life: 4400 + Math.random() * 700,
                    softness: 0.8 + Math.random() * 0.3,
                  });
                }
              }
            }
          }

          const fadeEdge =
            flyerX < 20
              ? Math.max(0, flyerX / 20)
              : flyerX > w - 25
              ? Math.max(0, 1 - (flyerX - (w - 25)) / 40)
              : 1;
          const flyerScale = Math.max(0.65, Math.min(1, w / 860));
          drawFlyer(flyerX, flyerY, flyerScale, fadeEdge * (cycleT < 0.85 ? 1 : 0));
        }
      }

      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  return (
    <div
      onClick={() => restartRef.current?.()}
      title="Karar Matab — Click to replay skywriting"
      className="relative mb-5 sm:mb-7 h-[108px] sm:h-[138px] w-full cursor-pointer select-none overflow-hidden"
    >
      <canvas
        ref={canvasRef}
        className="h-full w-full block"
        aria-label="Animated Karar Matab skywriting banner"
      />
    </div>
  );
};
