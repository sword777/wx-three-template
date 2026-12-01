import * as THREE from 'three';
import type { QualityTier } from '../config/gameConfig';
import type { Offscreen2DSurface, PlatformBridge, ViewportSize } from '../platform/types';

export type HudActionId =
  | 'next_atmosphere'
  | 'reseed_island'
  | 'toggle_quality'
  | 'toggle_audio'
  | 'watch_ad';

export interface HudState {
  atmosphereLabel: string;
  quality: QualityTier;
  ambientOn: boolean;
  fps: number;
  drawCalls: number;
  isWebGL2: boolean;
  auroraUnlocked: boolean;
}

interface HitRect {
  id: HudActionId;
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * 基于单张离屏 2D Canvas 纹理 + Orthographic Quad 的跨端轻量化 HUD。
 * - 不依赖任何 HTML DOM，浏览器与微信小游戏表现 100% 一致；
 * - 仅产生 1 个 DrawCall，仅在数据或交互变更时重绘；
 * - 自动避让微信右上角胶囊按钮与刘海安全区。
 */
export class CanvasHud {
  public readonly scene = new THREE.Scene();
  public readonly camera: THREE.OrthographicCamera;

  private readonly surface: Offscreen2DSurface;
  private readonly texture: THREE.CanvasTexture;
  private readonly quad: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;

  private size: ViewportSize;
  private hitRects: HitRect[] = [];
  private dirty = true;
  private state: HudState;

  constructor(private readonly platform: PlatformBridge, initialState: HudState) {
    this.size = platform.getViewportSize();
    this.state = initialState;

    const pixelScale = Math.min(this.size.dpr, 2);
    this.surface = platform.createOffscreen2DCanvas(
      Math.max(1, Math.floor(this.size.width * pixelScale)),
      Math.max(1, Math.floor(this.size.height * pixelScale))
    );

    this.texture = new THREE.CanvasTexture(this.surface.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;

    this.camera = new THREE.OrthographicCamera(
      -this.size.width * 0.5,
      this.size.width * 0.5,
      this.size.height * 0.5,
      -this.size.height * 0.5,
      0,
      10
    );
    this.camera.position.z = 5;

    const geom = new THREE.PlaneGeometry(this.size.width, this.size.height);
    const mat = new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });

    this.quad = new THREE.Mesh(geom, mat);
    this.scene.add(this.quad);
  }

  public updateState(partial: Partial<HudState>): void {
    this.state = { ...this.state, ...partial };
    this.dirty = true;
  }

  public resize(size: ViewportSize): void {
    this.size = size;
    const pixelScale = Math.min(size.dpr, 2);
    this.surface.resize(
      Math.max(1, Math.floor(size.width * pixelScale)),
      Math.max(1, Math.floor(size.height * pixelScale))
    );

    this.camera.left = -size.width * 0.5;
    this.camera.right = size.width * 0.5;
    this.camera.top = size.height * 0.5;
    this.camera.bottom = -size.height * 0.5;
    this.camera.updateProjectionMatrix();

    this.quad.geometry.dispose();
    this.quad.geometry = new THREE.PlaneGeometry(size.width, size.height);
    this.dirty = true;
  }

  public hitTest(x: number, y: number): HudActionId | null {
    for (const rect of this.hitRects) {
      if (x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h) {
        return rect.id;
      }
    }
    return null;
  }

  public flushIfDirty(): void {
    if (!this.dirty) return;
    this.dirty = false;
    this.redraw();
  }

  private redraw(): void {
    const { ctx } = this.surface;
    const pixelScale = Math.min(this.size.dpr, 2);
    const w = this.size.width;
    const h = this.size.height;
    const safe = this.platform.getSafeArea();

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.surface.canvas.width, this.surface.canvas.height);
    ctx.scale(pixelScale, pixelScale);

    // 左上角性能与引擎状态胶囊（避开微信右上角胶囊按钮）
    const badgeW = Math.min(238, w - safe.left - safe.right - 96);
    const badgeX = safe.left;
    const badgeY = safe.top;
    this.drawRoundedRect(ctx, badgeX, badgeY, badgeW, 44, 12, 'rgba(8, 14, 28, 0.62)', 'rgba(255,255,255,0.16)');

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.font = '600 12px -apple-system, BlinkMacSystemFont, PingFang SC, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${this.state.atmosphereLabel} · ${this.state.fps} FPS`, badgeX + 12, badgeY + 15);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '400 10px -apple-system, BlinkMacSystemFont, PingFang SC, sans-serif';
    const glTag = this.state.isWebGL2 ? 'WebGL2' : 'WebGL1';
    ctx.fillText(`DC ${this.state.drawCalls} · ${glTag} · ${this.state.quality}`, badgeX + 12, badgeY + 32);

    // 底部操作按钮区
    const buttons: Array<{ id: HudActionId; label: string; accent?: boolean }> = [
      { id: 'next_atmosphere', label: '换氛围' },
      { id: 'reseed_island', label: '换地形' },
      { id: 'toggle_quality', label: `画质:${this.state.quality === 'performance' ? '省电' : this.state.quality === 'high' ? '高' : '均衡'}` },
      { id: 'toggle_audio', label: this.state.ambientOn ? '风声:开' : '风声:关' },
      { id: 'watch_ad', label: this.state.auroraUnlocked ? '极光已启' : '看广告开极光', accent: !this.state.auroraUnlocked },
    ];

    const compact = w < 440;
    const btnH = 34;
    const gap = 8;
    const cols = compact ? 3 : buttons.length;
    const rows = Math.ceil(buttons.length / cols);
    const maxRowW = Math.min(w - safe.left - safe.right, 540);
    const btnW = Math.floor((maxRowW - gap * (cols - 1)) / cols);
    const startX = (w - (btnW * cols + gap * (cols - 1))) * 0.5;
    const startY = h - safe.bottom - rows * btnH - (rows - 1) * gap - 8;

    this.hitRects = [];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    buttons.forEach((btn, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const bx = startX + col * (btnW + gap);
      const by = startY + row * (btnH + gap);

      const bg = btn.accent ? 'rgba(56, 189, 248, 0.88)' : 'rgba(12, 20, 38, 0.72)';
      const border = btn.accent ? 'rgba(186, 230, 253, 0.8)' : 'rgba(255, 255, 255, 0.18)';
      this.drawRoundedRect(ctx, bx, by, btnW, btnH, 10, bg, border);

      ctx.fillStyle = btn.accent ? '#082f49' : '#e2e8f0';
      ctx.font = '600 12px -apple-system, BlinkMacSystemFont, PingFang SC, sans-serif';
      ctx.fillText(btn.label, bx + btnW * 0.5, by + btnH * 0.5 + 0.5);

      this.hitRects.push({ id: btn.id, x: bx, y: by, w: btnW, h: btnH });
    });

    ctx.restore();
    this.texture.needsUpdate = true;
  }

  private drawRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    fill: string,
    stroke: string
  ): void {
    const radius = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();

    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }

  public dispose(): void {
    this.quad.geometry.dispose();
    this.quad.material.dispose();
    this.texture.dispose();
  }
}
