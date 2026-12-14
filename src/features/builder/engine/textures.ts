import * as THREE from 'three';

function createCanvasTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, size: number) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createMaterialTexture(matId: number, size: 128 | 256): THREE.CanvasTexture {
  return createCanvasTexture(size, (ctx, s) => {
    // Base neutral white/light gray so instanceColor tints cleanly
    ctx.fillStyle = '#e8ecf0';
    ctx.fillRect(0, 0, s, s);

    if (matId === 0) {
      // CHB Hollow Block mortar lines
      ctx.fillStyle = '#d8dee6';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = 'rgba(71,85,105,0.35)';
      ctx.lineWidth = Math.max(2, s * 0.03);
      const rows = 4;
      const rowH = s / rows;
      for (let r = 0; r < rows; r++) {
        const y = r * rowH;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(s, y);
        ctx.stroke();
        const offset = r % 2 === 0 ? 0 : s * 0.25;
        for (let x = offset; x < s; x += s * 0.5) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x, y + rowH);
          ctx.stroke();
        }
      }
    } else if (matId === 1) {
      // Poured Concrete subtle aggregate speckle
      for (let i = 0; i < s * 2; i++) {
        const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
        const y = (Math.sin(i * 78.233) * 19341.123) % 1;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(100,116,139,0.12)' : 'rgba(255,255,255,0.16)';
        ctx.fillRect(Math.abs(x) * s, Math.abs(y) * s, 2, 2);
      }
    } else if (matId === 2) {
      // Wood Planks + grain
      const planks = 4;
      const pw = s / planks;
      for (let p = 0; p < planks; p++) {
        ctx.fillStyle = p % 2 === 0 ? '#f1e3d3' : '#e6d3be';
        ctx.fillRect(p * pw, 0, pw, s);
        ctx.strokeStyle = 'rgba(92,58,28,0.28)';
        ctx.lineWidth = Math.max(1.5, s * 0.015);
        ctx.strokeRect(p * pw, 0, pw, s);
        ctx.strokeStyle = 'rgba(120,74,34,0.12)';
        for (let g = 1; g <= 3; g++) {
          ctx.beginPath();
          ctx.moveTo(p * pw + (pw * g) / 4, 0);
          ctx.lineTo(p * pw + (pw * g) / 4 + 2, s);
          ctx.stroke();
        }
      }
    } else if (matId === 3) {
      // Red Brick pattern
      ctx.fillStyle = '#e7d8d0';
      ctx.fillRect(0, 0, s, s);
      const rows = 4;
      const rowH = s / rows;
      const pad = s * 0.025;
      for (let r = 0; r < rows; r++) {
        const offset = r % 2 === 0 ? 0 : s * 0.25;
        for (let c = -1; c < 3; c++) {
          ctx.fillStyle = '#f8ece8';
          ctx.fillRect(c * (s * 0.5) + offset + pad, r * rowH + pad, s * 0.5 - pad * 2, rowH - pad * 2);
        }
      }
    } else if (matId === 4) {
      // Structural Steel brushed + rivets
      ctx.fillStyle = '#dde3ea';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = 'rgba(30,41,59,0.25)';
      ctx.lineWidth = s * 0.04;
      ctx.strokeRect(s * 0.04, s * 0.04, s * 0.92, s * 0.92);
    } else if (matId === 6) {
      // Corrugated GI Roofing ribs
      const ribs = 8;
      const rw = s / ribs;
      for (let i = 0; i < ribs; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#f8fafc' : '#cbd5e1';
        ctx.fillRect(i * rw, 0, rw, s);
      }
    } else if (matId === 7) {
      // Grass blades
      ctx.fillStyle = '#e2f5e6';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < s; i++) {
        const x = Math.abs((Math.sin(i * 41.2) * 9182.3) % 1) * s;
        const y = Math.abs((Math.cos(i * 19.7) * 4421.9) % 1) * s;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(22,163,74,0.22)' : 'rgba(134,239,172,0.3)';
        ctx.fillRect(x, y, 2, 4);
      }
    } else if (matId === 8) {
      // Roblox-style subtle stud grid
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, s, s);
      const step = s / 2;
      ctx.strokeStyle = 'rgba(15,23,42,0.08)';
      ctx.lineWidth = Math.max(1, s * 0.015);
      for (let x = step * 0.5; x < s; x += step) {
        for (let y = step * 0.5; y < s; y += step) {
          ctx.beginPath();
          ctx.arc(x, y, s * 0.12, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
  });
}
