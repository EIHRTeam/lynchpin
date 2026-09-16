# Lynchpin — React 复刻版

<https://ak.hypergryph.com/lynchpin>（"Stand by Her Side"）的本地重实现。
**Vite + React 19 + TypeScript + React Compiler + Tailwind v4 + pnpm。**

> 原站确实是 **React 18.3.1 production**（不是 Vue）。这一点由运行时证据确认：
> `__REACT_DEVTOOLS_GLOBAL_HOOK__.renderers` → `react-dom@18.3.1`、`#root` 上的
> `__reactContainer$` / `__reactFiber$`、以及 bundle 中的 `createRoot`、`jsxs`、
> `Minified React error`。全页面没有任何 `__vue_app__` / `__vnode`。

---

## 快速开始

```bash
pnpm install
pnpm dev        # http://localhost:5273
pnpm test       # 纯逻辑层单元测试（15 项）
pnpm build      # 产物在 dist/
pnpm preview
```

---

## 数据来源与离线行为

| 接口 | 真实契约 | 本地处理 |
|---|---|---|
| `GET /lynchpin/api/meta` | `{progress}`（`pass` 只在已登录会话出现） | 走 vite proxy；不可达时用抓取快照 |
| `GET /lynchpin/api/detail` | `{story:{guides,questions}, flow[]}` | 同上（快照含完整 13 题 + 4 段引导 + 17 步 flow） |
| `GET /lynchpin/api/status` | `{selection, myResult, visitedGuides?}` | 401 时回退到抓取到的真实作答状态 |
| `POST /lynchpin/api/submit` | body `{qId, aId}` → `{selection, myResult}` | 不可达时本地推演，流程不中断 |

抓取到的接口原始响应保存在 `src/data/lynchpin-api.json`（含 `pageState`：13 题作答与 rank 35629），
所以**完全离线也能跑通"加载页 → 答题 → 结果盘面"全流程**，结果与线上一致。

`src/lib/api.ts` 里的 `ALLOW_LOCAL_PLAYTHROUGH` 控制一个取舍：线上未登录时 `/meta` 没有 `pass`，
页面会永远停在加载页；本地默认用快照补上 `pass`，以便看到完整流程。改成 `false` 即可严格复刻未登录行为。

---

## 与原站的一致性（实测对比）

同一视口（1800×903、DPR 2）下，用 headless Chrome 逐项比对：

| 项目 | React 复刻 | 线上原站 |
|---|---|---|
| 可见文本 | `null#7393 1 F … 0035629` | 完全相同 |
| 7 行结果 | `1F/2F/3F/4T/5F/6F/7F` | 完全相同 |
| 排名 | `0035629` | 相同 |
| 进度条 | `14.2857% / 85.7143%` | 完全相同 |
| `ol` 包围盒 | `[539,163,722,578]` | 完全相同 |
| 排名包围盒 | `[842,803,116,33]` | 完全相同 |
| 圆环包围盒 | `[403,-45,993,993]` | 完全相同 |
| 7 行 y 坐标 | `[163,255,348,441,533,626,719]` | 完全相同 |
| `li` 高度 / 字号 | `21.5px` / `18px AcuminPro-Bold` | 完全相同 |
| 根字号 / 背景色 | `16px` / `rgb(0,6,255)` | 完全相同 |

**14/14 项一致，控制台 0 报错。**

---

## 两个必须说清楚的关键规则

### 1. 结果盘面只有 7 行 —— 分母是 7 不是 13

```ts
questions.filter(q => q.affect).map(q => selection[q.key].toUpperCase())
```

13 道题里只有 **q4–q10 共 7 题** `affect === true`，全部按原站顺序取作答键的大写。
进度条 `flexBasis = 100 * 同意数 / 7`，所以线上看到的 **14.2857% = 1/7、85.7143% = 6/7**
与 `meta.progress`（12）毫无关系 —— 后者只用于加载页。

`deriveAnswers` / `deriveDistribution` 在 `src/lib/derive.ts`，由 `tests/derive.test.ts` 覆盖。

### 2. `--vmin` 这类变量是"视口的 1%"，不是像素长度

原站在根元素上写入 `--vmin: 9.03px; --vw: 18px`（1800×903 视口），
于是 `calc(var(--vmin) * 110) = 993px` 就是那个大圆环。

实现时踩过两个坑，都已修正并在代码里注释：

- **变量语义**：曾把 `--vmin` 写成 `min(width, height)` = 903px，导致所有尺寸放大 100 倍。
- **Tailwind v4 的 `@theme` 会 tree-shake 未被工具类引用的变量**：本项目样式是手写 CSS，
  `@theme` 里的 `--color-quest-r0` 不会被输出，`var()` 解析失败后背景退化成继承来的黑色。
  因此这些令牌改成普通的 `:root` 自定义属性。

---

## 复刻到的行为细节

**首屏状态机**（`src/App.tsx`，对齐原站根组件）

```
挂载 → GET /meta → code≠0 ? toast（停在空白态）
                → pass    ? quest
                          : loading(progress)
```

**答题门控**：内容区需要 `role 存在 && store.ready`；`ready` **只由 `/status` 成功置位**，
`end` 也只由 `status`（`'myResult' in data`）或 `completeGuide` 决定 —— `submitQuest` 不碰 `end`。

**流程推进**（`selectCurrent`，逐字还原原站 `Et` 组件的 for 循环）

- quest 未作答 → 立即渲染并结束遍历
- quest 已作答 → 跳过，**并清空已缓冲的 guide**（回访玩家据此越过看过的引导）
- 缓冲非空时遇到未答题 → 本轮返回 `null`（原站的"让位"死角，已如实保留并写进测试）
- 遍历结束后缓冲区非空 → 渲染第一个 guide

**引导**（三种形态）

- `type: 1`：`content` 是页数组，`options` 是平行二维数组；打完字 600ms 后隐藏按钮、再 300ms 翻页
- `type: 2`：`contents` 以 `due` 指向题目的作答（t/f）为键；`due` 未作答时原站会渲染空文本 + 空按钮
  （死胡同），本实现降级为"点击任意处继续"
- 其他：单段 `content` + 一维 `options`
- 所有文本做 `{nickname}` 替换：`nickName.split('#')[0]`，无角色时用"博士"
- 没选项时点击窗口任意位置即完成（原站行为）

**提问**：选项在逐字显示结束后出现；带 `hide` 的选项 **60 秒**后才出现；点击后立即禁用、**600ms** 后 `POST {qId,aId}`。

**逐字显示**（`Typewriter`）：逐字间隔查表 `\n→800ms`、`，→500ms`、`。→600ms`，其余 `120*random()+60`；
最后一个字出现后 **1000ms** 才触发 `onEnd`；文本变化时按 **48ms/字** 反向擦除，擦完停 **600ms** 重打。

**动效时间轴**（原站 gsap → CSS/React 等价实现）

- 背景双环：`strokeDashoffset 630→0`，1600ms `easeOutCubic`；每 **30s** 交换 `begin/end`，位移动画 29.5s
- 结果盘面：环 +600ms 起画 → 7 行 +600ms 起 `stagger(100)` 淡入上移 → `synchronized` +2000ms → 进度条与排名 +2600ms
- 加载页：环 0ms 起画 → 进度槽 +1600ms → 百分比 +1800ms → 计数补间 +2000ms，
  时长 `30*max(progress,10)` ms、`easeOutQuart`，终值 `floor(v*progress)%`
- 呼吸圆：`kfBreath` 2.4s 循环，四个延迟 0/0.6/1.2/1.8s

**其它**：选项按钮有 300ms 前沿点击锁（原站是 lodash `throttle(fn,300,{trailing:false})`）；
`noise.mp3` 以 `loop + volume 0.5 + crossOrigin` 常驻循环（原站的静音占位音轨，无 UI）；
错误统一走 toast（`网络错误` / `请求错误`）。

---

## 目录结构

```
app/
├── index.html
├── package.json                # pnpm；React Compiler 走 oxc，无需 babel 插件
├── vite.config.ts              # react({ compiler: true }) + tailwind + /lynchpin/api 代理
├── public/assets/              # 抓取到的字体 / 音频 / 图标（本地化，不依赖 CDN）
├── src/
│   ├── types.ts                # 接口数据契约 + 文案
│   ├── data/lynchpin-api.json  # 抓取到的接口快照（离线数据源）
│   ├── lib/
│   │   ├── derive.ts           # ★ 纯逻辑：7 行派生 + 流程推进 + {nickname}
│   │   ├── api.ts              # 接口层（含离线回退）
│   │   ├── store.ts            # useSyncExternalStore store（方法名与原站一致）
│   │   ├── useViewport.ts      # --vmin/--vmax/--vw/--vh（视口的 1%）
│   │   └── toast.ts
│   ├── styles/                 # theme.css（令牌 + 根字号阶梯）、fonts.css
│   └── components/
│       ├── Account/AccountContext.tsx
│       ├── Audio/LoopAudio.tsx
│       └── Quest/              # QuestPage / QuestDial / GuidePanel / QuestionPanel
│                               # Typewriter / AnswerButton / Splash / QuestBackground / QuestHeader
├── tests/derive.test.ts
└── screenshots/                # 本实现的渲染结果
```

---

## 相对原站的已知差异

保留的"原站 bug"（有意识保留，未"顺手修好"）：

- 流程推进的让位死角：缓冲了 guide 却在后面遇到未答题时，内容区会空白（与线上一致）
- `type: 2` 引导在 `due` 未作答时无内容可推进

刻意改进（都在代码注释里标明）：

| 项 | 原站 | 本实现 |
|---|---|---|
| 逐字显示跳过 | 不可中断 | 点击立即显示全文 |
| affect 题缺作答 | `undefined.toUpperCase()` 抛错，仅靠 Sentry 兜底 | 回退为 `F` |
| 失败提示 | toast，页面停空白 | toast + 可重试的兜底逻辑 |
| 减少动态效果 | 未处理 | 支持 `prefers-reduced-motion` |
| 登录 | 依赖鹰角账号 SDK 真实登录 | 默认使用占位账号（`博士#0001`），`window.HG_ACCOUNT_SDK` 存在时走真实流程 |

未复刻：Sentry、埋点（`event-log-api`）、鹰角账号 SDK 的对话框与 OAuth 跳转 —— 都属于外部服务。
