import * as THREE from 'three';
import type { PlatformBridge } from '../platform/types';

/**
 * 通过平台抽象的离屏 2D Canvas 在运行时生成轻量贴图，
 * 避免将 PNG/JPG 打包进微信 4MB 首包。
 */
export function createSoftParticleTexture(
  platform: PlatformBridge,
  size = 64
): THREE.CanvasTexture {
  const surface = platform.createOffscreen2DCanvas(size, size);
  const { ctx, canvas } = surface;

  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.65)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');

  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

/**
 * 生成程序化像素网格/地形质感纹理（用于建筑或地面细节，零外部图片依赖）。
 */
export function createProceduralGridTexture(
  platform: PlatformBridge,
  size = 128,
  baseColor = '#2a374b',
  lineColor = 'rgba(255,255,255,0.08)'
): THREE.CanvasTexture {
  const surface = platform.createOffscreen2DCanvas(size, size);
  const { ctx, canvas } = surface;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, size, size);

  // 叠加伪随机颗粒噪点
  for (let i = 0; i < 420; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 19341.123) % 1;
    const px = Math.abs(x) * size;
    const py = Math.abs(y) * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(px, py, 3, 3);
  }

  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 1;
  const step = size / 8;
  for (let k = 0; k <= size; k += step) {
    ctx.beginPath();
    ctx.moveTo(k, 0);
    ctx.lineTo(k, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, k);
    ctx.lineTo(size, k);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
