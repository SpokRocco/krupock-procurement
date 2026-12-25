import React, { useEffect, useRef } from 'react';
import type { ChristmasEffectPreset } from './randomizerTypes';

interface ChristmasScreenEffectsProps {
  enabled: boolean;
  preset: ChristmasEffectPreset;
  /** Higher z-index when Super Full Screen is active */
  elevated?: boolean;
}

interface Snowflake {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  phase: number;
  alpha: number;
  kind: 'dot' | 'crystal';
}

const FAIRY_BULB_COLORS = ['#ef4444', '#facc15', '#22c55e', '#38bdf8', '#f472b6', '#fb923c'];

export const ChristmasScreenEffects: React.FC<ChristmasScreenEffectsProps> = ({
  enabled,
  preset,
  elevated = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const showSnow = enabled && (preset === 'FULL' || preset === 'SNOW_ONLY');
  const showLights = enabled && (preset === 'FULL' || preset === 'LIGHTS_STARS');
  const showSanta = enabled && preset === 'FULL';

  useEffect(() => {
    if (!showSnow) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const onResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', onResize);

    const flakeCount = Math.min(115, Math.max(55, Math.floor((width * height) / 16000)));
    const flakes: Snowflake[] = Array.from({ length: flakeCount }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: i % 6 === 0 ? 3.2 + Math.random() * 2.4 : 1.3 + Math.random() * 2.1,
      vy: 0.65 + Math.random() * 1.55,
      vx: (Math.random() - 0.5) * 0.65,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.4 + Math.random() * 0.55,
      kind: i % 5 === 0 ? 'crystal' : 'dot',
    }));

    let rafId = 0;
    let tick = 0;

    const drawCrystal = (x: number, y: number, r: number, alpha: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
      ctx.lineWidth = 1;
      for (let arm = 0; arm < 3; arm++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(-r, 0);
        ctx.lineTo(r, 0);
        ctx.stroke();
      }
      ctx.restore();
    };

    const render = () => {
      tick += 0.015;
      ctx.clearRect(0, 0, width, height);

      for (const f of flakes) {
        f.y += f.vy;
        f.x += f.vx + Math.sin(tick + f.phase) * 0.45;

        if (f.y > height + 10) {
          f.y = -10;
          f.x = Math.random() * width;
        }
        if (f.x > width + 10) f.x = -10;
        if (f.x < -10) f.x = width + 10;

        if (f.kind === 'crystal') {
          drawCrystal(f.x, f.y, f.r * 1.35, f.alpha);
        } else {
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha})`;
          ctx.fill();
        }
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    };
  }, [showSnow]);

  if (!enabled) return null;

  return (
    <div
      data-testid="christmas-screen-effects-overlay"
      aria-hidden="true"
      className={`fixed inset-0 pointer-events-none overflow-hidden ${
        elevated ? 'z-[165]' : 'z-[60]'
      }`}
    >
      <style>{`
        @keyframes xmasBulbGlow {
          0%, 100% { opacity: 0.45; transform: scale(0.9); }
          50% { opacity: 1; transform: scale(1.18); }
        }
        @keyframes xmasSantaGlide {
          0% { transform: translateX(-22vw) translateY(0px); opacity: 0; }
          8% { opacity: 0.92; }
          50% { transform: translateX(48vw) translateY(-16px); opacity: 0.95; }
          92% { opacity: 0.9; }
          100% { transform: translateX(118vw) translateY(6px); opacity: 0; }
        }
        @keyframes xmasTwinkleStar {
          0%, 100% { opacity: 0.2; transform: scale(0.75) rotate(0deg); }
          50% { opacity: 0.95; transform: scale(1.25) rotate(20deg); }
        }
      `}</style>

      {/* 60fps Multi-Depth Snowfall Canvas */}
      {showSnow && <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />}

      {/* Top Twinkling Christmas Fairy String Lights */}
      {showLights && (
        <div className="absolute top-0 inset-x-0 h-10 flex items-start justify-around px-2">
          <svg
            viewBox="0 0 1200 26"
            preserveAspectRatio="none"
            className="absolute top-0 inset-x-0 w-full h-6 opacity-50"
          >
            <path
              d="M0,4 Q100,22 200,6 T400,6 T600,6 T800,6 T1000,6 T1200,4"
              fill="none"
              stroke="#94a3b8"
              strokeWidth="2"
            />
          </svg>
          {Array.from({ length: 22 }).map((_, i) => {
            const color = FAIRY_BULB_COLORS[i % FAIRY_BULB_COLORS.length];
            const dip = i % 2 === 0 ? 'mt-2.5' : 'mt-1.5';
            return (
              <span
                key={i}
                style={{
                  backgroundColor: color,
                  boxShadow: `0 0 12px 3px ${color}`,
                  animation: `xmasBulbGlow ${1.4 + (i % 4) * 0.45}s ease-in-out ${
                    (i % 5) * 0.25
                  }s infinite`,
                }}
                className={`w-2.5 h-3.5 rounded-full ${dip}`}
              />
            );
          })}
        </div>
      )}

      {/* Festive Twinkling Golden Stars (when LIGHTS_STARS or FULL) */}
      {showLights && (
        <div className="absolute inset-0">
          {[
            { top: '12%', left: '6%', d: '2.6s' },
            { top: '18%', left: '91%', d: '3.2s' },
            { top: '34%', left: '4%', d: '2.9s' },
            { top: '42%', left: '95%', d: '2.4s' },
            { top: '68%', left: '3%', d: '3.5s' },
            { top: '74%', left: '94%', d: '2.8s' },
          ].map((st, idx) => (
            <span
              key={idx}
              style={{
                top: st.top,
                left: st.left,
                animation: `xmasTwinkleStar ${st.d} ease-in-out ${idx * 0.4}s infinite`,
              }}
              className="absolute text-amber-200 text-base sm:text-xl drop-shadow-[0_0_8px_rgba(251,191,36,0.9)]"
            >
              ✦
            </span>
          ))}
        </div>
      )}

      {/* Gliding Santa Sleigh across upper sky */}
      {showSanta && (
        <div
          style={{
            animation: 'xmasSantaGlide 22s linear infinite',
          }}
          className="absolute top-12 left-0 flex items-center gap-1 text-2xl sm:text-3xl drop-shadow-[0_6px_16px_rgba(251,191,36,0.55)]"
        >
          <span className="text-sm text-amber-200 opacity-85">✨❄️✨</span>
          <span>🛷🎅🦌🦌</span>
        </div>
      )}
    </div>
  );
};
