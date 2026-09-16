# Lynchpin

Doctor, the connection between us will transcend even time and space. I am sure of it.
Even if the ocean completely boils away and the atmosphere vanishes, even if all the moons in the sky are pulled into the vortex of our planet's gravity, and even if the sun continues to mercilessly expand, eventually swallowing up all its children until none can be heard...
I am sure we will meet again. At the far end of our civilization, once adorned by darkness and the brilliance of the stars up above, we will meet once again.
I will wait until that day comes. I promise you I will. Wait for me. You must wait for me too.

---

<https://ak.hypergryph.com/lynchpin>（"Stand by Her Side"）的**本地抓取归档**与**React 复刻实现**。

原站是 **React 18.3.1 production + webpack** 打包的单页应用（由运行时 fiber 标记与
`__REACT_DEVTOOLS_GLOBAL_HOOK__` 确认，**不是 Vue**）。仓库里两部分内容互补：

- **抓取归档** —— 在浏览器不刷新的前提下，用 CDP 把线上页面完整落到本地（DOM、样式、
  资源、接口响应、截图），作为复刻的比对基准。
- **`app/`** —— 用 Vite + React 19 + TypeScript + React Compiler 做的等价重写，
  功能与响应式布局与原站逐项对齐（14/14 项实测一致）。

---

## 仓库结构

```
.
├── app/                 ★ React 复刻实现（pnpm workspace 的 package）
│   ├── src/             源码
│   ├── tests/           纯逻辑层单元测试
│   ├── public/assets/   抓取到的字体 / 音频 / 图标
│   └── README.md        ★ 复刻说明：一致性对比、关键规则、已知差异
├── assets/              抓取到的全部静态资源，按「原始主机名 + 路径」存放
├── css/                 原站样式表（含浏览器解析出的完整 computed CSS）
├── js/                  原站 bundle（commons / lynchpin / hls 分包 / SDK）
├── docs/
│   └── questions.md     ★ 问卷题库：13 题原文、affect 语义、引导对话、flow 编排
├── state/               接口响应、页面状态与完整性清单（凭据已脱敏）
├── README.md            本文件
│
├── site/                [未纳入版本控制] 离线网页快照（index.html / 渲染 DOM / 抓取说明）
├── screenshots/         [未纳入版本控制] 实时页面截图与像素对比图
├── app/screenshots/     [未纳入版本控制] 复刻实现的渲染截图
└── _work/               [未纳入版本控制] 抓取过程的中间产物（含原始凭据）
```

> `app/README.md` 是实现细节的权威文档，`site/README.md` 是抓取归档的权威文档，
> `docs/questions.md` 是题库整理；本文件只做仓库级导航。
>
> `site/`、`screenshots/`、`_work/` 都保留在工作目录中，只是不进版本控制 ——
> 前两者是偏大且非源码的快照与截屏，后者含未脱敏的原始会话数据。
> 因此**克隆仓库后看不到这三项**，需要离线快照或截图时请在原始抓取环境中取用。

---

## 快速开始

需要 Node ≥ 20.19 与 pnpm 11。

```bash
pnpm install          # 安装 workspace 全部依赖
pnpm dev              # 启动开发服务器 → http://localhost:5273
pnpm test             # 单元测试（15 项）
pnpm build            # 生产构建 → app/dist
pnpm preview          # 预览构建产物
pnpm typecheck        # 类型检查
```

根目录脚本都是对 `@lynchpin/web` 的转发，例如 `pnpm dev` 等价于
`pnpm --filter @lynchpin/web dev`。

### 看抓取归档

离线快照在 `site/`（未纳入版本控制，需在原始抓取环境中查看）：

```bash
open site/index.html                                  # 离线快照（冻结样式，无 JS）
python3 -m http.server 8899 --directory .             # 或起个服务，字体/图片行为更真实
```

题库整理见 `docs/questions.md`；抓取说明见 `site/README.md`；页面状态见 `state/`（已脱敏）。

---

## 工具链

| 组成 | 版本 | 说明 |
|---|---|---|
| React | 19.3 | 原站是 18.3.1，这里是重写而非移植 |
| Vite | 8.3 | |
| TypeScript | 5.9 | 严格模式，`tsc -b` 通过 |
| React Compiler | 经 `oxc-transform-react` | `@vitejs/plugin-react` 6 内置 oxc 通道，**不需要 babel 插件** |
| Tailwind CSS | 4.3 | 只用作基础层；组件样式是手写 CSS（见下方注意事项） |
| pnpm | 11.22 | workspace + catalog 统一版本 |

依赖版本集中在 `pnpm-workspace.yaml` 的 `catalog:` 段落，`app/package.json` 用
`"catalog:"` 引用。之后新增 package 时直接复用，不会出现版本漂移。

---

## 抓取是怎么做的

用 CDP 附加到**已经打开的那个标签页**，全程没有刷新、没有导航：

- **保真锚点**：`performance.timeOrigin` 在整个抓取过程中从未改变，证明始终是同一个 document。
- **静态底图**：把显示的 DOM 连同每个元素的计算样式一起冻结成纯静态快照，
  在独立 headless Chrome 里与原页比对 —— 文档尺寸、元素数、可见文本、字体、图片全部一致。
- **完整性**：纳入版本控制的 189 个文件逐文件 SHA-256 记录在 `state/integrity.json`，可据此校验内容是否被改动。
- **凭据处理**：`state/` 里的 cookie 值与设备标识已替换为 `<redacted>`（键名保留）；
  含原始中间数据的 `_work/` 不纳入版本控制。

---

## 版权说明

`assets/`、`css/`、`js/`、`site/`、`screenshots/` 中的字体、音频、图标与代码
**版权归上海鹰角网络科技有限公司所有**，此处仅作为技术研究与兼容性复刻的参考资料留存。
`app/` 是独立重写的实现，同样只用于学习研究，请勿用于商业用途或再分发原始资源。
