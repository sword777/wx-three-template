import { GAME_CONFIG } from '../config/gameConfig';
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
import { getWechatMainCanvas } from './wechatAdapter';

interface MiniGameTouchSnapshot {
  readonly touches: ReadonlyArray<{
    readonly identifier: number;
    readonly clientX: number;
    readonly clientY: number;
  }>;
  readonly changedTouches: ReadonlyArray<{
    readonly identifier: number;
    readonly clientX: number;
    readonly clientY: number;
  }>;
}

export class WechatPlatform implements PlatformBridge {
  public readonly kind = 'wechat' as const;
  private readonly canvas: HTMLCanvasElement;

  private readonly resizeListeners = new Set<(size: ViewportSize) => void>();
  private readonly pointerDownListeners = new Set<(e: PointerEventData) => void>();
  private readonly pointerMoveListeners = new Set<(e: PointerEventData) => void>();
  private readonly pointerUpListeners = new Set<(e: PointerEventData) => void>();
  private readonly wheelListeners = new Set<(e: WheelEventData) => void>();
  private readonly showListeners = new Set<() => void>();
  private readonly hideListeners = new Set<() => void>();

  private readonly activeTouches = new Map<number, { x: number; y: number }>();
  private readonly adCache = new Map<string, WechatMinigame.RewardedVideoAd>();

  constructor() {
    this.canvas = getWechatMainCanvas();
    this.bindEvents();
    this.registerPassiveShare();
  }

  public getMainCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  public getViewportSize(): ViewportSize {
    const info =
      typeof wx.getWindowInfo === 'function' ? wx.getWindowInfo() : wx.getSystemInfoSync();
    return {
      width: info.windowWidth || 375,
      height: info.windowHeight || 667,
      dpr: info.pixelRatio || 2,
    };
  }

  public getSafeArea(): SafeAreaInsets {
    const info =
      typeof wx.getWindowInfo === 'function' ? wx.getWindowInfo() : wx.getSystemInfoSync();
    const area = info.safeArea;
    if (!area) {
      return { top: 24, bottom: 20, left: 12, right: 12 };
    }
    return {
      top: Math.max(12, area.top),
      bottom: Math.max(12, info.windowHeight - area.bottom),
      left: Math.max(12, area.left),
      right: Math.max(12, info.windowWidth - area.right),
    };
  }

  public createOffscreen2DCanvas(width: number, height: number): Offscreen2DSurface {
    const raw =
      typeof wx.createOffscreenCanvas === 'function'
        ? wx.createOffscreenCanvas({ type: '2d', width, height })
        : (wx.createCanvas() as unknown as WechatMinigame.OffscreenCanvas);
    raw.width = width;
    raw.height = height;

    const ctx = raw.getContext('2d') as unknown as CanvasRenderingContext2D | null;
    if (!ctx) {
      throw new Error('Failed to create WeChat offscreen 2D context.');
    }

    return {
      canvas: raw as unknown as HTMLCanvasElement,
      ctx,
      resize(w: number, h: number) {
        raw.width = w;
        raw.height = h;
      },
    };
  }

  public createAudioContext(): AudioContext | null {
    if (typeof wx.createWebAudioContext === 'function') {
      return wx.createWebAudioContext() as unknown as AudioContext;
    }
    return null;
  }

  public requestFrame(callback: (timeMs: number) => void): number {
    return requestAnimationFrame(callback);
  }

  public cancelFrame(frameId: number): void {
    cancelAnimationFrame(frameId);
  }

  public now(): number {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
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

  public vibrate(style: 'light' | 'medium' | 'heavy' = 'light'): void {
    if (typeof wx.vibrateShort === 'function') {
      wx.vibrateShort({ type: style });
    }
  }

  public showToast(title: string): void {
    wx.showToast({
      title,
      icon: 'none',
      duration: 1600,
    });
  }

  public showRewardedAd(placementId?: string): Promise<RewardedAdResult> {
    const adUnitId = placementId || GAME_CONFIG.rewardedAdUnitId;
    if (!adUnitId || typeof wx.createRewardedVideoAd !== 'function') {
      this.showToast('尚未配置激励视频广告位 ID');
      return Promise.resolve({ rewarded: false, reason: 'unavailable' });
    }

    let ad = this.adCache.get(adUnitId);
    if (!ad) {
      ad = wx.createRewardedVideoAd({ adUnitId });
      this.adCache.set(adUnitId, ad);
    }
    const targetAd = ad;

    return new Promise((resolve) => {
      let settled = false;
      const finish = (result: RewardedAdResult) => {
        if (settled) return;
        settled = true;
        targetAd.offClose(handleClose);
        targetAd.offError(handleError);
        resolve(result);
      };

      const handleClose = (res?: { isEnded: boolean }) => {
        const isEnded = res ? res.isEnded : true;
        finish({ rewarded: isEnded, reason: isEnded ? 'completed' : 'cancelled' });
      };

      const handleError = () => {
        finish({ rewarded: false, reason: 'error' });
      };

      targetAd.onClose(handleClose);
      targetAd.onError(handleError);

      targetAd.show().catch(() => {
        targetAd
          .load()
          .then(() => targetAd.show())
          .catch(() => finish({ rewarded: false, reason: 'error' }));
      });
    });
  }

  public shareAppMessage(options?: { title?: string; query?: string }): void {
    wx.shareAppMessage({
      title: options?.title ?? GAME_CONFIG.shareTitle,
      query: options?.query ?? '',
    });
  }

  public getStorage<T>(key: string, fallback: T): T {
    try {
      const value = wx.getStorageSync(key);
      return value !== '' && value !== undefined && value !== null ? (value as T) : fallback;
    } catch {
      return fallback;
    }
  }

  public setStorage<T>(key: string, value: T): void {
    try {
      wx.setStorageSync(key, value);
    } catch {
      // 忽略存储异常
    }
  }

  private registerPassiveShare(): void {
    if (typeof wx.showShareMenu === 'function') {
      wx.showShareMenu({
        menus: ['shareAppMessage', 'shareTimeline'],
      });
    }
    if (typeof wx.onShareAppMessage === 'function') {
      wx.onShareAppMessage(() => ({
        title: GAME_CONFIG.shareTitle,
      }));
    }
  }

  private dispatchTouches(
    res: MiniGameTouchSnapshot,
    mode: 'start' | 'move' | 'end',
    listeners: Set<(e: PointerEventData) => void>
  ): void {
    for (const touch of res.changedTouches) {
      const x = touch.clientX;
      const y = touch.clientY;
      const prev = this.activeTouches.get(touch.identifier);
      const deltaX = mode === 'start' || !prev ? 0 : x - prev.x;
      const deltaY = mode === 'start' || !prev ? 0 : y - prev.y;

      if (mode === 'end') {
        this.activeTouches.delete(touch.identifier);
      } else {
        this.activeTouches.set(touch.identifier, { x, y });
      }

      const data: PointerEventData = {
        id: touch.identifier,
        x,
        y,
        deltaX,
        deltaY,
        pointerCount: res.touches.length,
      };
      for (const cb of listeners) cb(data);
    }
  }

  private readonly handleTouchStart = (res: MiniGameTouchSnapshot): void => {
    this.dispatchTouches(res, 'start', this.pointerDownListeners);
  };

  private readonly handleTouchMove = (res: MiniGameTouchSnapshot): void => {
    this.dispatchTouches(res, 'move', this.pointerMoveListeners);
  };

  private readonly handleTouchEnd = (res: MiniGameTouchSnapshot): void => {
    this.dispatchTouches(res, 'end', this.pointerUpListeners);
  };

  private readonly handleResize = (res: { windowWidth: number; windowHeight: number }): void => {
    const current = this.getViewportSize();
    const size: ViewportSize = {
      width: res.windowWidth || current.width,
      height: res.windowHeight || current.height,
      dpr: current.dpr,
    };
    for (const cb of this.resizeListeners) cb(size);
  };

  private readonly handleShow = (): void => {
    for (const cb of this.showListeners) cb();
  };

  private readonly handleHide = (): void => {
    for (const cb of this.hideListeners) cb();
  };

  private bindEvents(): void {
    wx.onTouchStart(this.handleTouchStart);
    wx.onTouchMove(this.handleTouchMove);
    wx.onTouchEnd(this.handleTouchEnd);
    wx.onTouchCancel(this.handleTouchEnd);
    if (typeof wx.onWindowResize === 'function') {
      wx.onWindowResize(this.handleResize);
    }
    wx.onShow(this.handleShow);
    wx.onHide(this.handleHide);
  }

  public dispose(): void {
    wx.offTouchStart(this.handleTouchStart);
    wx.offTouchMove(this.handleTouchMove);
    wx.offTouchEnd(this.handleTouchEnd);
    wx.offTouchCancel(this.handleTouchEnd);
    if (typeof wx.offWindowResize === 'function') {
      wx.offWindowResize(this.handleResize);
    }
    wx.offShow(this.handleShow);
    wx.offHide(this.handleHide);
    for (const ad of this.adCache.values()) {
      (ad as { destroy?: () => void }).destroy?.();
    }
    this.adCache.clear();
  }
}
