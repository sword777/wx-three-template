/**
 * 轻量级微信小游戏 DOM / BOM 环境适配层。
 * 设计原则：
 * 1. 绝不引入 Three.js，确保在 main.js 加载前同步执行完成；
 * 2. 优先使用 wx.getWindowInfo / wx.createOffscreenCanvas 等现代基础库 API，兼容旧版回退；
 * 3. 只做 Three.js 运行必须的最小集合，避免额外包体积膨胀。
 */

interface GlobalLike {
  [key: string]: unknown;
}

const WX_MAIN_CANVAS_KEY = '__WX_THREE_MAIN_CANVAS__';

function readWindowMetrics(): { width: number; height: number; dpr: number } {
  const info =
    typeof wx.getWindowInfo === 'function' ? wx.getWindowInfo() : wx.getSystemInfoSync();
  return {
    width: info.windowWidth || 375,
    height: info.windowHeight || 667,
    dpr: info.pixelRatio || 2,
  };
}

function decorateCanvasElement(
  canvas: Record<string, unknown>,
  width: number,
  height: number
): void {
  if (!canvas.style) {
    canvas.style = {
      width: `${width}px`,
      height: `${height}px`,
    };
  }
  if (typeof canvas.clientWidth !== 'number') {
    canvas.clientWidth = width;
  }
  if (typeof canvas.clientHeight !== 'number') {
    canvas.clientHeight = height;
  }
  if (typeof canvas.addEventListener !== 'function') {
    canvas.addEventListener = () => {};
  }
  if (typeof canvas.removeEventListener !== 'function') {
    canvas.removeEventListener = () => {};
  }
  if (typeof canvas.setPointerCapture !== 'function') {
    canvas.setPointerCapture = () => {};
  }
  if (typeof canvas.releasePointerCapture !== 'function') {
    canvas.releasePointerCapture = () => {};
  }
  if (typeof canvas.getBoundingClientRect !== 'function') {
    canvas.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      right: width,
      bottom: height,
      width,
      height,
    });
  }
}

function createOffscreenCanvasCompat(width = 256, height = 256): Record<string, unknown> {
  let canvas: Record<string, unknown>;
  if (typeof wx.createOffscreenCanvas === 'function') {
    canvas = wx.createOffscreenCanvas({ type: '2d', width, height }) as unknown as Record<
      string,
      unknown
    >;
  } else {
    canvas = wx.createCanvas() as unknown as Record<string, unknown>;
    canvas.width = width;
    canvas.height = height;
  }
  decorateCanvasElement(canvas, width, height);
  return canvas;
}

function resolveGlobalScope(): GlobalLike {
  const root = globalThis as unknown as GlobalLike;
  if (root.GameGlobal && typeof root.GameGlobal === 'object') {
    return root.GameGlobal as GlobalLike;
  }
  return root;
}

export function installWechatGlobals(): void {
  const g = resolveGlobalScope();
  if (g.__WX_ADAPTER_INSTALLED__) {
    return;
  }
  g.__WX_ADAPTER_INSTALLED__ = true;

  const metrics = readWindowMetrics();
  const mainCanvas = wx.createCanvas() as unknown as Record<string, unknown>;
  decorateCanvasElement(mainCanvas, metrics.width, metrics.height);
  g[WX_MAIN_CANVAS_KEY] = mainCanvas;

  // 挂载基础全局域引用
  g.window = g;
  g.self = g;
  g.global = g;
  g.innerWidth = metrics.width;
  g.innerHeight = metrics.height;
  g.devicePixelRatio = metrics.dpr;

  if (!g.location) {
    g.location = { href: 'https://minigame.local/', protocol: 'https:', host: 'minigame.local' };
  }

  if (!g.navigator) {
    g.navigator = {
      userAgent: 'WeChatMiniGame',
      platform: 'WeChat',
      language: 'zh-CN',
    };
  }

  if (typeof g.performance === 'undefined') {
    g.performance = {
      now: () => Date.now(),
    };
  }

  if (typeof g.requestAnimationFrame !== 'function') {
    g.requestAnimationFrame = (cb: (ts: number) => void) =>
      setTimeout(() => cb(Date.now()), 16);
  }
  if (typeof g.cancelAnimationFrame !== 'function') {
    g.cancelAnimationFrame = (id: number) => clearTimeout(id);
  }

  if (typeof g.addEventListener !== 'function') {
    g.addEventListener = () => {};
  }
  if (typeof g.removeEventListener !== 'function') {
    g.removeEventListener = () => {};
  }

  if (typeof g.HTMLElement === 'undefined') {
    g.HTMLElement = class HTMLElement {};
  }
  if (typeof g.HTMLCanvasElement === 'undefined') {
    g.HTMLCanvasElement = mainCanvas.constructor || class HTMLCanvasElement {};
  }
  if (typeof g.HTMLImageElement === 'undefined') {
    g.HTMLImageElement = class HTMLImageElement {};
  }
  if (typeof g.Image === 'undefined') {
    g.Image = function Image() {
      return wx.createImage();
    };
  }
  if (typeof g.OffscreenCanvas === 'undefined') {
    g.OffscreenCanvas = function OffscreenCanvas(width = 256, height = 256) {
      return createOffscreenCanvasCompat(width, height);
    };
  }

  if (!g.document) {
    const mockBody = {
      appendChild: () => {},
      removeChild: () => {},
      style: {},
    };
    g.document = {
      body: mockBody,
      documentElement: mockBody,
      createElement(tagName: string) {
        const tag = String(tagName).toLowerCase();
        if (tag === 'canvas') {
          return createOffscreenCanvasCompat(300, 150);
        }
        if (tag === 'img' || tag === 'image') {
          return wx.createImage();
        }
        return {
          style: {},
          addEventListener: () => {},
          removeEventListener: () => {},
        };
      },
      createElementNS(_ns: string, tagName: string) {
        return (g.document as { createElement: (t: string) => unknown }).createElement(tagName);
      },
      getElementById(id: string) {
        return id === 'canvas' || id === 'game-canvas' ? mainCanvas : null;
      },
      addEventListener: () => {},
      removeEventListener: () => {},
    };
  }

  // 轻量 XMLHttpRequest 桥接（若后续从 CDN 加载 JSON/GLB 等远程资产可直接使用）
  if (typeof g.XMLHttpRequest === 'undefined') {
    g.XMLHttpRequest = class MiniGameXMLHttpRequest {
      public readyState = 0;
      public status = 0;
      public response: unknown = null;
      public responseText = '';
      public responseType: '' | 'text' | 'arraybuffer' | 'json' = '';
      public onload: (() => void) | null = null;
      public onerror: ((err: unknown) => void) | null = null;
      public onreadystatechange: (() => void) | null = null;
      private method: 'GET' | 'POST' = 'GET';
      private url = '';
      private headers: Record<string, string> = {};

      open(method: string, url: string): void {
        this.method = method.toUpperCase() === 'POST' ? 'POST' : 'GET';
        this.url = url;
        this.readyState = 1;
      }

      setRequestHeader(key: string, value: string): void {
        this.headers[key] = value;
      }

      send(data?: string | ArrayBuffer): void {
        wx.request({
          url: this.url,
          method: this.method,
          data,
          header: this.headers,
          responseType: this.responseType === 'arraybuffer' ? 'arraybuffer' : 'text',
          success: (res) => {
            this.status = res.statusCode;
            this.readyState = 4;
            this.response = res.data;
            if (typeof res.data === 'string') {
              this.responseText = res.data;
            }
            this.onreadystatechange?.();
            this.onload?.();
          },
          fail: (err) => {
            this.status = 0;
            this.readyState = 4;
            this.onreadystatechange?.();
            this.onerror?.(err);
          },
        });
      }

      abort(): void {
        // wx.request 简版桩实现
      }
    };
  }
}

export function getWechatMainCanvas(): HTMLCanvasElement {
  const g = resolveGlobalScope();
  if (!g[WX_MAIN_CANVAS_KEY]) {
    installWechatGlobals();
  }
  return g[WX_MAIN_CANVAS_KEY] as HTMLCanvasElement;
}
