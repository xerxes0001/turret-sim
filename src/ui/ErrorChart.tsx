import { useEffect, useRef } from 'react';
import type { SimHistoryPoint } from '../sim/types';

const W = 600;
const H = 164;
const PAD_L = 34;
const PAD_R = 8;
const PAD_T = 10;
const PAD_B = 18;
const WINDOW_S = 8;
const MAX_PX = 70;

export function ErrorChart({ history }: { history: SimHistoryPoint[] }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const plotW = W - PAD_L - PAD_R;
    const plotH = H - PAD_T - PAD_B;
    const midY = PAD_T + plotH / 2;

    // plot background
    const grad = ctx.createLinearGradient(0, PAD_T, 0, PAD_T + plotH);
    grad.addColorStop(0, 'rgba(18, 34, 48, 0.55)');
    grad.addColorStop(1, 'rgba(8, 16, 24, 0.55)');
    ctx.fillStyle = grad;
    ctx.fillRect(PAD_L, PAD_T, plotW, plotH);

    // horizontal grid
    ctx.font = '600 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textBaseline = 'middle';
    const rows: Array<[number, string]> = [
      [MAX_PX, `+${MAX_PX}`],
      [MAX_PX / 2, `+${MAX_PX / 2}`],
      [0, '0'],
      [-MAX_PX / 2, `−${MAX_PX / 2}`],
      [-MAX_PX, `−${MAX_PX}`],
    ];
    for (const [val, label] of rows) {
      const y = midY - (val / MAX_PX) * (plotH / 2);
      ctx.strokeStyle = val === 0 ? 'rgba(160, 196, 220, 0.42)' : 'rgba(120, 150, 175, 0.14)';
      ctx.lineWidth = val === 0 ? 1.2 : 1;
      ctx.beginPath();
      ctx.moveTo(PAD_L, y + 0.5);
      ctx.lineTo(PAD_L + plotW, y + 0.5);
      ctx.stroke();
      ctx.fillStyle = val === 0 ? 'rgba(190, 214, 232, 0.8)' : 'rgba(140, 166, 186, 0.7)';
      ctx.textAlign = 'right';
      ctx.fillText(label, PAD_L - 5, y);
    }

    // vertical time grid (each second, right edge = now)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let s = 0; s <= WINDOW_S; s += 2) {
      const x = PAD_L + plotW - (s / WINDOW_S) * plotW;
      ctx.strokeStyle = 'rgba(120, 150, 175, 0.1)';
      ctx.beginPath();
      ctx.moveTo(x + 0.5, PAD_T);
      ctx.lineTo(x + 0.5, PAD_T + plotH);
      ctx.stroke();
      ctx.fillStyle = 'rgba(140, 166, 186, 0.65)';
      ctx.fillText(s === 0 ? 'now' : `−${s}s`, x, PAD_T + plotH + 4);
    }

    // y axis unit
    ctx.save();
    ctx.translate(9, midY);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(140, 166, 186, 0.7)';
    ctx.font = '600 9px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('error px', 0, 0);
    ctx.restore();

    if (!history.length) {
      ctx.fillStyle = 'rgba(140, 166, 186, 0.65)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText('waiting for telemetry…', PAD_L + plotW / 2, midY);
      return;
    }

    const tNow = history[history.length - 1].t;
    const tStart = tNow - WINDOW_S;
    const mapX = (t: number) => PAD_L + ((t - tStart) / WINDOW_S) * plotW;
    const mapY = (px: number) => midY - (Math.max(-MAX_PX * 1.08, Math.min(MAX_PX * 1.08, px)) / MAX_PX) * (plotH / 2);

    const drawSeries = (getPx: (h: SimHistoryPoint) => number, stroke: string, fill: string | null) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(PAD_L, PAD_T, plotW, plotH);
      ctx.clip();
      let started = false;
      const pts: Array<[number, number]> = [];
      for (const h of history) {
        if (h.t < tStart - 0.2) continue;
        const x = mapX(h.t);
        const y = mapY(getPx(h));
        pts.push([x, y]);
        if (!started) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      if (started) {
        if (fill && pts.length > 1) {
          ctx.save();
          ctx.lineTo(pts[pts.length - 1][0], midY);
          ctx.lineTo(pts[0][0], midY);
          ctx.closePath();
          ctx.fillStyle = fill;
          ctx.fill();
          ctx.restore();
          ctx.beginPath();
          ctx.moveTo(pts[0][0], pts[0][1]);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        }
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.8;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.stroke();
        if (pts.length) {
          const [lx, ly] = pts[pts.length - 1];
          ctx.fillStyle = stroke;
          ctx.beginPath();
          ctx.arc(lx, ly, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    };

    // errX normalised −1..1 → px (+320 px full half-width); errY → px (180 full half-height, up positive)
    drawSeries((h) => h.errX * 320, '#ffb454', 'rgba(255, 180, 84, 0.08)');
    drawSeries((h) => -h.errY * 180, '#46ddff', 'rgba(70, 221, 255, 0.07)');
  }, [history]);

  return (
    <canvas
      ref={ref}
      className="err-chart"
      style={{ width: '100%', height: 'auto', aspectRatio: `${W} / ${H}` }}
      role="img"
      aria-label="Tracking error chart: horizontal and vertical pixel error over the last 8 seconds"
    />
  );
}
