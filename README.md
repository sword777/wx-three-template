# wx-three-template

面向 **AI 辅助开发（Vibe Coding）** 的 **纯代码高规格 3D 双端小游戏母版**：一套源码同时运行于 **现代浏览器（极速热重载调试 / Web 试玩）** 与 **微信小游戏（4 MB 首包以内、秒开真机运行）**。

---

## 核心特性

- **双端零割裂架构**：通过 `PlatformBridge` 彻底隔离浏览器与微信小游戏差异；`src/game/`、`src/graphics/`、`src/audio/`、`src/ui/` 不含任何 `wx.` / `window.` / `document.` 硬编码。
- **杜绝 ESM 提升报错**：微信端构建拆分为 `adapter.js` → `main.js`，由 `game.js` 同步顺序加载，确保 `three` 初始化前全局变量与 Canvas 补丁已就绪。
- **WebGL2 优先 + WebGL1 优雅降级**：锁定 `three@^0.162.0`，默认尝试 WebGL2（开启 ACESFilmicToneMapping + 半分辨率 `UnrealBloomPass`），遇到老旧安卓机型自动回退至 WebGL1 并关闭高耗 FBO，避免白屏。
- **纯代码高规格视觉示范（`DemoScene.ts`）**：
  - 程序化大气渐变穹顶 Shader（含星光闪烁与多套氛围预设：*禾木雪夜 / 落日海湾 / 霓虹秘境*）
  - 程序化 Fresnel 反光波纹水面 Shader（支持点击水面触发实时动态涟漪）
  - `InstancedMesh` 程序化体素孤岛、松树林与发光浮空晶体（高密场景极低 DrawCall）
  - `OffscreenCanvas` 零贴图程序化纹理 + 单 DrawCall 离屏 Canvas HUD（自动避让微信右上角胶囊按钮）
  - `WebAudioContext` 零 MP3 程序化音效与环境风声合成器
  - 完整 IAA 激励视频闭环演示（Web 端弹窗模拟，微信端对接 `wx.createRewardedVideoAd`）
- **AI Coding 就绪**：内置 `AGENTS.md` 与 `.cursor/rules/wechat-threejs-game.mdc`，限制 AI 不破环平台隔离、不滥用堆内存、严守 4 MB 包体红线。

---

## 目录结构

```text
wx-three-template/
├── AGENTS.md                        # AI Agent 开发规范（Claude Code / Codex / Antigravity）
├── .cursor/rules/                   # Cursor 规则文件
├── package.json
├── tsconfig.json
├── index.html                       # Web 调试入口
├── vite.config.ts                   # Web 构建配置
├── vite.config.wechat.ts            # 微信小游戏 CJS 打包配置
├── scripts/
│   ├── build-wechat.mjs             # 一键构建 dist-wechat/ 并校验 4MB 包体红线
│   └── verify-template.mjs          # 校验文件完整性、JSON 配置与平台隔离规则
├── wechat/                          # 微信小游戏静态清单模板
│   ├── game.entry.js                # 打包后成为 dist-wechat/game.js
│   ├── game.json
│   └── project.config.json
└── src/
    ├── config/gameConfig.ts         # 画质档位、DPR 上限、广告位 ID 与默认氛围配置
    ├── entry/                       # Web 与微信双入口
    ├── platform/                    # 统一抽象、Web 实现、WeChat 实现与轻量 Adapter
    ├── graphics/                    # 渲染底座、氛围预设、Shader 与程序化纹理
    ├── audio/                       # WebAudio 程序化音效与环境音合成器
    ├── ui/                          # 离屏 Canvas 跨端轻量化 HUD
    └── game/                        # 相机控制器、示例微缩秘境与主循环 GameApp
```

---

## 快速开始

### 1. 环境准备
- 安装 **Node.js (v18+ / 推荐 LTS v20 或 v22)**
- 如需真机/模拟器调试微信小游戏，安装 **微信开发者工具**

### 2. 安装依赖与浏览器调试
```bash
npm install
npm run dev
```
打开终端输出的本地地址（默认 `http://localhost:5173`），即可在浏览器中拖拽旋转视角、点击水面触发波纹、切换 3 套氛围预设及测试 Web Mock 激励广告。

### 3. 构建微信小游戏产物
```bash
npm run build:wechat
```
构建完成后会生成 **`dist-wechat/`** 目录，并在终端输出各文件体积及 4 MB 首包占用情况：
1. 打开 **微信开发者工具** → 选择 **小游戏** → 导入项目目录 **`dist-wechat/`**。
2. 将 `wechat/project.config.json` 中的 `"appid": "touristappid"` 替换为你的测试/正式小游戏 AppID（调试远程请求时勾选“不校验合法域名”）。
3. 正式上线 IAA 变现时，在 `src/config/gameConfig.ts` 填入你在微信公众平台申请的 `rewardedAdUnitId`。

### 4. 校验命令
```bash
npm run verify      # 检查模板结构、JSON 合法性与平台隔离规则（无需依赖即可运行）
npm run typecheck   # TypeScript 严格类型检查
npm run build:web   # 构建可部署至 itch.io / 小红书小工具 / GitHub Pages 的 Web 版
```

---

## 基于此母版开新游戏的 3 步流程

1. 建议在 GitHub 仓库设置中开启 **Template repository**，后续开新游戏直接点击 **Use this template** 生成独立仓库，保持本仓库作为通用母版：
   - 商业与零买量方法论：[产品落地与无买量 IAA 变现手册](docs/PRODUCT_PLAYBOOK.md)
   - 首款立项参考方案：[《极寒末日：3D 微缩安全屋》初步方案](docs/PROPOSAL_FROST_SHELTER.md)
2. 修改 `src/config/gameConfig.ts` 中的游戏标题、屏幕方向（若需横屏同步修改 `wechat/game.json` 的 `deviceOrientation: "landscape"`）与广告位 ID。
3. 保留 `src/platform/`、`src/graphics/GraphicsEngine.ts`、`src/audio/ProceduralAudio.ts`、`src/game/GameApp.ts` 骨架，替换 `src/game/DemoScene.ts` 为你的具体玩法，并配合 `AGENTS.md` 在每次迭代后运行 `npm run verify && npm run typecheck && npm run build:wechat`。
