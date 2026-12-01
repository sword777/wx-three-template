# AI Coding 开发规范（WX Three Template）

本仓库是为 **AI 辅助开发“纯代码高规格画面”微信小游戏** 设计的双端工程母版（Browser + WeChat Mini Game）。所有 AI Agent（Antigravity / Claude Code / Codex / Cursor）在修改或扩写本仓库时必须遵守以下约束。

---

## 1. 核心架构红线（不可破坏）

1. **严格双端隔离**：
   - `src/game/`、`src/graphics/`、`src/audio/`、`src/ui/` 内**严禁直接引用** `wx.`、`window.`、`document.`、`localStorage`。
   - 所有平台能力（画布、离屏 2D、AudioContext、存储、触控、激励视频、分享、安全区）必须通过 `src/platform/types.ts` 定义的 `PlatformBridge` 访问。
   - 新增平台能力时，必须同时更新 `types.ts`、`webPlatform.ts`（含 Web Mock）与 `wechatPlatform.ts`。
2. **微信入口执行顺序**：
   - `wechat/game.entry.js` 必须先 `require('./adapter.js')` 再 `require('./main.js')`。
   - `src/platform/wechatAdapter.ts` 与 `src/entry/wechatAdapterEntry.ts` **严禁导入 `three`**，避免 ESM 提升导致 `window` / `document` 未就绪前初始化渲染器。
3. **4 MB 首包预算红线**：
   - 优先使用**程序化几何体 + `InstancedMesh` + GLSL Shader + `OffscreenCanvas` 动态贴图 + `WebAudio` 合成音效**。
   - 禁止向首包提交未经压缩的大 PNG/JPG/MP3/GLB 资源；必须使用外部资产时，必须拆入微信分包或放至 CDN。

---

## 2. 移动端 60 帧性能铁律

1. **零每帧堆分配**：`update(dt, elapsed)` 与渲染循环内严禁 `new THREE.Vector3()`、`new THREE.Matrix4()`、`new THREE.Mesh()` 或新建 `OffscreenCanvas`。请在构造函数或模块作用域预分配复用对象。
2. **Shader 移动端友好**：
   - Fragment Shader 顶部默认声明 `precision mediump float;`。
   - 尽量用 `mix` / `step` / `smoothstep` 替代深层 `if-else` 分支。
   - 复杂逐像素算力优先搬迁至 Vertex Shader。
3. **像素比与后处理约束**：
   - 保持 `GraphicsEngine` 的 DPR 上限限制（`maxPixelRatio <= 2.0`）。
   - `UnrealBloomPass` 仅在 WebGL2 且非 `performance` 档位下以半分辨率启用；不要无节制叠加 SSAO / SSR / DoF 全屏 Pass。
4. **Shader Warmup 与资源释放**：
   - 新建场景或动态重建网格后，调用 `graphics.warmup(scene, camera)` 预编译着色器，避免首帧卡顿。
   - 切换或销毁对象时必须调用 `disposeObject3D(root)` 释放几何体、材质与纹理，严防微信端 OOM 闪退。
5. **UI 与安全区**：
   - 微信小游戏无 HTML DOM，HUD 统一绘制在 `CanvasHud` 离屏 2D 画布，且仅在数值/状态变更时设 `dirty = true` 重绘。
   - 顶部元素必须保留左侧优先或避开右上角微信胶囊按钮区域（利用 `platform.getSafeArea()`）。

---

## 3. 迭代新游戏的推荐工作流

1. **先保留母版**：新建游戏直接复制本仓库或拉新分支，保持 `platform/`、`graphics/`、`audio/` 底座不变。
2. **浏览器高速调试**：运行 `npm run dev` 在浏览器实时迭代玩法与 Shader。
3. **替换示例场景**：保留 `GameApp.ts` 骨架，复制或重构 `src/game/DemoScene.ts` 为具体玩法（例如：3D 塔防、风格化钓鱼、解压物理沙盘）。
4. **校验与微信构建**：每次重大改动后依次执行：
   ```bash
   npm run verify
   npm run typecheck
   npm run build:wechat
   ```
   确认 `dist-wechat/` 总包体远低于 4 MB，再用微信开发者工具导入 `dist-wechat/` 真机测试。
