# dsh-model-vendor-badge

[English](README.md) | 简体中文

DeepSeek Harness Web 输入框的厂商 logo 徽章：在模型选择器左侧显示当前模型由哪家厂商提供服务，数据来自官方 per-session ModelDirectory，实时联动。

```
[🐳 DeepSeek]  [deepseek-v4-pro · High ▾]  [发送]
```

## 功能

- 注册到 `conversation.input.right`——模型选择器左侧的输入行槽位。
- 与模型座读取**同一个 per-session `ModelDirectory`**（`ctx.modelDirectories`），菜单、`/model` 弹窗或 host 里切换模型都会实时更新徽章。
- **119 条厂商路由、单色跟随主题**：所有图标都归一化成 `currentColor` 路径，和输入行其他控件同一色调。
- DeepSeek 全家（`deepseek` / `deepseek-official` / `deepseek-account` / `deepseek-reasoner`）统一使用官方鲸鱼图标——同一个厂商，只是不同的接入通道。
- 未知路由回退为「品牌色字母块」，不会空白。
- 纯前端展示：无 host 代码、无 RPC、无设置、无会话事件；卸载即净。

## 图标从哪来

图标不是手写进源码的，而是**声明式注册表 + 生成器**：

| 文件 | 作用 |
|---|---|
| `icons/sources.json` | 路由 → 图标源、显示名、回退色。**要加厂商只改这里** |
| `icons/cache/opencode-sprite.json` | opencode 官方 provider sprite（已剔除上游的通用星形占位图标） |
| `icons/cache/simple-icons.json` | Simple Icons（CC0）补充图标：Anthropic、Google Gemini、Qwen、Ollama、GitHub Copilot、Hugging Face、Kimi 等 |
| `icons/local/deepseek-whale.svg` | DeepSeek 官方鲸鱼，本地自有资源 |
| `src/client/official-icons.generated.ts` | **生成产物**，勿手改 |

改完 `icons/sources.json` 后：

```sh
node scripts/generate-icons.mjs      # 重新生成
node verify-icons.mjs                # 校验覆盖与占位、确认生成物同步
```

生成器解析不出来的路由会**硬报错退出**，不会静默降级——生产环境的静默降级就是徽章消失。

## 安装

```sh
dsh plugin --profile web add github:Townrain/dsh-model-vendor-badge
```

或本地目录：

```sh
dsh plugin --profile web add /path/to/dsh-model-vendor-badge
```

安装后刷新页面。

## 构建

```sh
DSH_CHECKOUT=/path/to/deepseek-harness node build.mjs
```

`build.mjs` 从 DSH checkout 解析 esbuild + typescript，junction 客户端类型依赖，产出 `lib/index.js`（host，no-op）、`lib/client.js`（浏览器 bundle，`__ModuleLoader__` 格式）和 `lib/types/` 声明。

只改了前端渲染、手边没有「已构建声明」的 checkout 时，可以只重建 bundle：

```sh
node build-client-only.mjs --esbuild <path/to/esbuild/>
```

## 校验

```sh
npm run verify        # verify-client.mjs + verify-icons.mjs
npm run audit:startup # 启动安全静态审计
npm run icons:check   # 生成物是否与 sources.json 同步
```

- **`verify-client.mjs`**：加载 `lib/client.js`，断言 `__ModuleLoader__` 注册、无模块级 `inject` 门、健康路径确实注册到 `conversation.input.right`、服务缺失时只告警不卡死。
- **`verify-icons.mjs`**：断言 DeepSeek 全家共用同一鲸鱼、没有路由落到占位图标、pi-ai 目录里的每条路由都有图标或明确的回退身份、生成物与注册表同步。

## 包格式（dsh 0.2.x）

本包按 `@deepseek-ai/dsh-package-manifest` 的公共声明书写（定义在已安装的
`app.asar` 内，运行时 0.2.2-rc.2）：

```jsonc
{
  "icon": "icon.svg",                 // 包根目录下的图标，≤256 KiB，realpath 必须在包内
  "engines": { "dsh": ">=0.1.5-rc.1", "node": ">=20.0.0" },
  "dsh": {
    "manifestVersion": 1,             // 格式版本，与 npm 版本、Session 格式版本都无关
    "bundle": {
      "patch": "./cordis.patch.yml",
      "platforms": ["darwin", "linux", "win32", "wsl"],
      "listedByDefault": true
    },
    "client": { "platform": "web", "inject": [ "..." ] }
  }
}
```

### 哪些字段是「会被强制校验」的

这点容易踩坑——**四个字段里有两个是硬门禁，不是声明性注释**：

| 字段 | 读者 | 不满足时 |
|---|---|---|
| `dsh.bundle.platforms` | `assertBundlePlatform`（启动 + 插件管理器） | **抛错并跳过该 bundle**；列表必须非空、且只能是 Node platform 名或 `wsl` |
| `engines.dsh` | `evaluatePluginCompatibility`（启动 + 安装） | **该插件所有行被 `disabled`**，安装也被拒绝；需 `dsh plugin allow-version` 精确版本豁免 |
| `dsh.manifestVersion` | 目前无强制读者 | 仅声明 |
| `dsh.bundle.listedByDefault` | Plugin Manager 的 GUI 列表 | 仅影响默认可见性（false = 默认隐藏，仍可在管理清单里启用） |

`engines.dsh` 还有一条细节：它**存在时单独决定兼容性，peerDependencies 完全被忽略**。
所以本包没有靠 `peerDependencies: { "@deepseek-ai/dsh-*": "*" }` 兜底——那只是给工具链看的。

```sh
npm run verify:manifest   # 按读者实现的规则校验 icon / platforms / engines.dsh / client
```

## 启动安全：为什么本插件不导出 `inject`

**这是本插件唯一一条"能让整个 dsh 起不来"的路径，已刻意消除。**

dsh 把"每个插件都激活"当作启动的硬前提：宿主侧 `dsh-app-boot` 的 `assertEntriesLoaded` /
`assertEntriesActivated`，浏览器侧 `dsh-client-web/boot.ts` 的 `assertEntriesActive`。
而 cordis 的 fiber 只要 `inject` 里有一个服务名取不到，状态就永久停在 `PENDING`：

| 写法 | 服务名被改名/移除时 |
|---|---|
| `export const inject = ['slots','sessions','modelDirectories']` | 条目永久 PENDING → **整个 dsh 启动失败**（页面停在 "Failed to load plugins"） |
| `ctx.inject([...], scope => …)` | 条目立即 ACTIVE，回调不执行 → **只是徽章不显示**，附一条 console 警告 |

本插件采用后者，与 dsh 官方客户端包的做法一致（`dsh-client-ui-model-selection`：
`ctx.inject(['slots','modelDirectories'], …)`）。三个服务名在回调里通过 `scope` 解析，
取不到时明确 `console.warn`，不做静默失败。

每次重建后守住这条性质：

```sh
npm run audit:startup
```

该脚本静态断言 bundle 没有模块级 `inject` 门、且运行时 `require()` 不越出平台种子词；
种子词表是从**运行中的 dsh** 前端产物里解析出来的，不是硬编码——任一回归即非零退出。

### 这条防线**保护不到**什么

针对本次加固做过一次对抗性复核：激活门这条结论成立，但"从此永远不会拖垮启动"
这个绝对说法被证伪。仍有两条全站级路径，且都不是插件能修的：

1. **平台种子词本身。** bundle 运行时只 `require` 了 `react` 与
   `react/jsx-runtime`，它们由前端那张固定的 9 词表提供
   （`packages/client/web/src/platform.ts` 的 `PLATFORM_MODULES`）。将来 dsh 若把
   `react` 从表里去掉或改名，本 bundle 会以和旧 `inject` 完全相同的方式加载失败。
   审计脚本能发现这次变更，但只有重新构建才能应对。
2. **`apply()` 里的同步抛错。** `apply` 跑在本条目自己的 fiber 上，抛错依然会把该条目
   置为 FAILED。正因如此整个函数体被 `try/catch` 包住——`ctx.inject` 是 cordis 的
   *registry mixin* 而非 `Context` 方法，而 0.1.5 已经在 `dsh-client-runtime` 上
   做过同一类改名。包住的这一段之外若再抛错，仍然是致命的。

## 已知漂移

- `dsh.plugin.json` **在当前 dsh 中无人读取**：整个 `@deepseek-ai/dsh` 包树里没有消费者。
  权威清单是 `package.json`（`dsh.bundle`、`dsh.client`）。该文件仅为兼容旧工具保留，
  版本号与本清单同步维护。

## License

MIT