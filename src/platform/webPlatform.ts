import type {
  Offscreen2DSurface,
  PlatformBridge,
  PointerEventData,
  RewardedAdResult,
  SafeAreaInsets,
  Unsubscribe,
  ViewportSize,
  WheelEventData,
} from './types';

export class WebPlatform implements PlatformBridge {
  public readonly kind = 'web' as const;
  private readonly canvas: HTMLCanvasElement;

  private readonly resizeListeners = new Set<(size: ViewportSize) => void>();
  private readonly pointerDownListeners = new Set<(e: PointerEventData) => void>();
  private readonly pointerMoveListeners = new Set<(e: PointerEventData) => void>();
  private readonly pointerUpListeners = new Set<(e: PointerEventData) => void>();
  private readonly wheelListeners = new Set<(e: WheelEventData) => void>();
  private readonly showListeners = new Set<() => void>();
  private readonly hideListeners = new Set<() => void>();

  private readonly activePointers = new Map<number, { x: number; y: number }>();
  private toastEl: HTMLDivElement | null = null;
  private toastTimer: number | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.bindEvents();
  }

  public getMainCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  public getViewportSize(): ViewportSize {
    return {
      width: window.innerWidth || this.canvas.clientWidth || 375,
      height: window.innerHeight || this.canvas.clientHeight || 667,
      dpr: window.devicePixelRatio || 1,
    };
  }

  public getSafeArea(): SafeAreaInsets {
    return { top: 16, bottom: 16, left: 16, right: 16 };
  }

  public createOffscreen2DCanvas(width: number, height: number): Offscreen2DSurface {
    const offscreen = document.createElement('canvas');
    offscreen.width = width;
    offscreen.height = height;
    const ctx = offscreen.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to create 2D context on Web offscreen canvas.');
    }
    return {
      canvas: offscreen,
      ctx,
      resize(w: number, h: number) {
        offscreen.width = w;
        offscreen.height = h;
      },
    };
  }

  public createAudioContext(): AudioContext | null {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    return AudioCtx ? new AudioCtx() : null;
  }

  public requestFrame(callback: (timeMs: number) => void): number {
    return window.requestAnimationFrame(callback);
  }

  public cancelFrame(frameId: number): void {
    window.cancelAnimationFrame(frameId);
  }

  public now(): number {
    return performance.now();
  }

  public onResize(callback: (size: ViewportSize) => void): Unsubscribe {
    this.resizeListeners.add(callback);
    return () => this.resizeListeners.delete(callback);
  }

  public onPointerDown(callback: (event: PointerEventData) => void): Unsubscribe {
    this.pointerDownListeners.add(callback);
    return () => this.pointerDownListeners.delete(callback);
  }

  public onPointerMove(callback: (event: PointerEventData) => void): Unsubscribe {
    this.pointerMoveListeners.add(callback);
    return () => this.pointerMoveListeners.delete(callback);
  }

  public onPointerUp(callback: (event: PointerEventData) => void): Unsubscribe {
    this.pointerUpListeners.add(callback);
    return () => this.pointerUpListeners.delete(callback);
  }

  public onWheel(callback: (event: WheelEventData) => void): Unsubscribe {
    this.wheelListeners.add(callback);
    return () => this.wheelListeners.delete(callback);
  }

  public onShow(callback: () => void): Unsubscribe {
    this.showListeners.add(callback);
    return () => this.showListeners.delete(callback);
  }

  public onHide(callback: () => void): Unsubscribe {
    this.hideListeners.add(callback);
    return () => this.hideListeners.delete(callback);
  }

  public vibrate(_style: 'light' | 'medium' | 'heavy' = 'light'): void {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(15);
    }
  }

  public showToast(title: string): void {
    if (!this.toastEl) {
      const el = document.createElement('div');
      el.style.position = 'fixed';
      el.style.left = '50%';
      el.style.bottom = '72px';
      el.style.transform = 'translateX(-50%)';
      el.style.padding = '8px 16px';
      el.style.borderRadius = '999px';
      el.style.background = 'rgba(12, 18, 32, 0.86)';
      el.style.border = '1px solid rgba(255, 255, 255, 0.16)';
      el.style.color = '#f8fafc';
      el.style.fontSize = '13px';
      el.style.pointerEvents = 'none';
      el.style.zIndex = '9999';
      el.style.transition = 'opacity 0.2s ease';
      document.body.appendChild(el);
      this.toastEl = el;
    }

    this.toastEl.textContent = title;
    this.toastEl.style.opacity = '1';

    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      if (this.toastEl) {
        this.toastEl.style.opacity = '0';
      }
    }, 1800);
  }

  public showRewardedAd(_placementId?: string): Promise<RewardedAdResult> {
    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.style.position = 'fixed';
      overlay.style.inset = '0';
      overlay.style.background = 'rgba(4, 8, 18, 0.78)';
      overlay.style.backdropFilter = 'blur(6px)';
      overlay.style.display = 'flex';
      overlay.style.alignItems = 'center';
      overlay.style.justifyContent = 'center';
      overlay.style.zIndex = '10000';

      const card = document.createElement('div');
      card.style.width = 'min(320px, 88vw)';
      card.style.padding = '20px';
      card.style.borderRadius = '16px';
      card.style.background = '#10182b';
      card.style.border = '1px solid rgba(148, 163, 184, 0.25)';
      card.style.color = '#e2e8f0';
      card.style.textAlign = 'center';

      const title = document.createElement('div');
      title.textContent = 'Web Mock 激励视频广告';
      title.style.fontSize = '16px';
      title.style.fontWeight = '600';
      title.style.marginBottom = '8px';

      const desc = document.createElement('div');
      desc.textContent = '微信真机环境将调用 wx.createRewardedVideoAd';
      desc.style.fontSize = '12px';
      desc.style.color = '#94a3b8';
      desc.style.marginBottom = '16px';

      const btnRow = document.createElement('div');
      btnRow.style.display = 'flex';
      btnRow.style.gap = '10px';

      const cancelBtn = document.createElement('button');
      cancelBtn.textContent = '中途关闭';
      cancelBtn.style.flex = '1';
      cancelBtn.style.padding = '9px';
      cancelBtn.style.borderRadius = '8px';
      cancelBtn.style.border = '1px solid rgba(148, 163, 184, 0.3)';
      cancelBtn.style.background = 'transparent';
      cancelBtn.style.color = '#cbd5e1';
      cancelBtn.style.cursor = 'pointer';

      const okBtn = document.createElement('button');
      okBtn.textContent = '模拟看完发奖';
      okBtn.style.flex = '1';
      okBtn.style.padding = '9px';
      okBtn.style.borderRadius = '8px';
      okBtn.style.border = 'none';
      okBtn.style.background = '#38bdf8';
      okBtn.style.color = '#082f49';
      okBtn.style.fontWeight = '600';
      okBtn.style.cursor = 'pointer';

      const cleanup = (result: RewardedAdResult) => {
        overlay.remove();
        resolve(result);
      };

      cancelBtn.onclick = () => cleanup({ rewarded: false, reason: 'cancelled' });
      okBtn.onclick = () => cleanup({ rewarded: true, reason: 'completed' });

      btnRow.append(cancelBtn, okBtn);
      card.append(title, desc, btnRow);
      overlay.appendChild(card);
      document.body.appendChild(overlay);
    });
  }

  public shareAppMessage(options?: { title?: string }): void {
    this.showToast(`Web 模拟分享: ${options?.title ?? '分享卡片'}`);
  }

  public getStorage<T>(key: string, fallback: T): T {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  }

  public setStorage<T>(key: string, value: T): void {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // 忽略无痕模式配额异常
    }
  }

  private readonly handleResize = (): void => {
    const size = this.getViewportSize();
    for (const cb of this.resizeListeners) cb(size);
  };

  private readonly handlePointerDown = (e: PointerEvent): void => {
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    this.activePointers.set(e.pointerId, { x, y });
    const data: PointerEventData = {
      id: e.pointerId,
      x,
      y,
      deltaX: 0,
      deltaY: 0,
      pointerCount: this.activePointers.size,
    };
    for (const cb of this.pointerDownListeners) cb(data);
  };

  private readonly handlePointerMove = (e: PointerEvent): void => {
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const prev = this.activePointers.get(e.pointerId);
    const deltaX = prev ? x - prev.x : 0;
    const deltaY = prev ? y - prev.y : 0;
    if (prev) {
      this.activePointers.set(e.pointerId, { x, y });
    }
    if (!prev && e.buttons === 0) {
      return;
    }
    const data: PointerEventData = {
      id: e.pointerId,
      x,
      y,
      deltaX,
      deltaY,
      pointerCount: Math.max(1, this.activePointers.size),
    };
    for (const cb of this.pointerMoveListeners) cb(data);
  };

  private readonly handlePointerUp = (e: PointerEvent): void => {
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const prev = this.activePointers.get(e.pointerId);
    this.activePointers.delete(e.pointerId);
    const data: PointerEventData = {
      id: e.pointerId,
      x,
      y,
      deltaX: prev ? x - prev.x : 0,
      deltaY: prev ? y - prev.y : 0,
      pointerCount: this.activePointers.size,
    };
    for (const cb of this.pointerUpListeners) cb(data);
  };

  private readonly handleWheel = (e: WheelEvent): void => {
    e.preventDefault();
    for (const cb of this.wheelListeners) cb({ deltaY: e.deltaY });
  };

  private readonly handleVisibility = (): void => {
    const listeners = document.hidden ? this.hideListeners : this.showListeners;
    for (const cb of listeners) cb();
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    this.canvas.addEventListener('wheel', this.handleWheel, { passive: false });
    document.addEventListener('visibilitychange', this.handleVisibility);
  }

  public dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    this.canvas.removeEventListener('wheel', this.handleWheel);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastEl?.remove();
    this.toastEl = null;
  }
}
