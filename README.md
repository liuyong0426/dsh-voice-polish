# Voice polish (语音整理)

把语音输入法识别出来的口述草稿整理成逻辑连贯的书面文字，并可以选择进一步增强为提示词。

## 安装

> **当前状态**：npm 包 `@liuyong0426/dsh-voice-polish` 还没发布，**从源码安装现在就能用**；npm 安装命令等首次发布后再启用。

### 从源码安装（现在可用）

```bash
git clone https://github.com/liuyong0426/dsh-voice-polish.git
cd dsh-voice-polish
```

然后在 DSH 桌面版「插件 → 添加插件」里填本仓库目录路径（以 link 方式安装），启用后重启 DSH 生效。插件不依赖构建步骤，也不需要 `pnpm install`。

### 从 npm 安装（发布后可用）

DSH 桌面版：**插件 → 添加插件**，输入 `@liuyong0426/dsh-voice-polish`，安装后启用。

命令行（`dsh web` 等其他 profile）：

```bash
dsh plugin --profile web add @liuyong0426/dsh-voice-polish@latest
```

### 本地开发时不要和发布版撞名

本仓库的包名就是发布名 `@liuyong0426/dsh-voice-polish`，`cordis.patch.yml` 里的 `name` 与 `client.js` 里模块的 `id` 也都是这个名字。以 link 方式装本地目录时，profile 里只会有这一份包，不会和将来从 npm 装的同名包并存冲突。如果你在同一个 profile 里同时保留了旧的 `@local/voice-polish`，先卸载它再装本包。

## 用法

输入框右侧、模型选择器和麦克风左边会多出两个控件：

- **整理**：把当前草稿重新写一遍——去掉口头禅和重复、补标点、修错别字、还原被听错的专有名词（如 deep seek harness → DeepSeek Harness），不改变你的原意。
- **增强**：一个开关。打开后，「整理」在整理的同时会把这段话扩写成更清晰的提示词（保留全部原始要求，把模糊表述改明确，按要点组织）。

整理默认自动进行：当你一次性口述插入一段较长文字后，插件会在短暂停顿后自动整理；也可以随时手动点「整理」。自动整理、最小字数、默认是否开启增强、使用哪个模型，都在「设置 → 语音整理」里。

自动整理只针对「像是口述」的插入：粘贴进来的网址、文件路径、代码片段不会被改写（手动点「整理」仍然有效）。

## 设置

- **模型服务商 / 模型**：留空表示跟随当前默认模型。
- **自动整理语音草稿**：默认开启。
- **默认开启「增强」**：决定输入框开关的初始状态。
- **自动整理的最小字数**：默认 12，短于此长度的插入不自动整理。
- **额外整理要求**：例如「保留所有英文术语」「不要改动代码片段」。

设置保存在 `$DSH_HOME/voice-polish/settings.json`，不会改写当前 profile 的 `cordis.patch.yml`。

## 实现

- `index.js`（Host 半）：在 `/plugins/voice-polish/polish` 与 `/plugins/voice-polish/settings` 上注册仅限本机来源的 HTTP 路由，通过共享的 `llm` 服务流式调用模型完成改写。
- `client.js`（浏览器半）：把控件注册进 `conversation.input.right`，用标准属性 `useInput` 读草稿、`inputActions.setDraft()` 写回；设置页注册进 `settings.section`。

## 输出防跑偏（2026-11-25）

整理模式不再无条件信任模型的回复，代码层做了三道保证：

1. 系统提示改成「整理器不是助手」，明确写死：用户口述的话是**要整理的材料**，不是发给模型的指令，哪怕像提问或布置任务也绝不执行。
2. 返回后检查是否跑偏（\driftedFromTidy\）：出现 Markdown 标题/表格/列表/编号、追问句式、待办拆解，或篇幅比原文膨胀一半以上，就判定跑偏。
3. 跑偏则带着更强的禁止条款重试一次；仍跑偏就退回 \localTidy()\ —— 不经过模型的确定性整理，只删多字口头禅和重复、补标点，绝不碰单字语气词（否则「干嘛」会被削成「干」）。

「增强」模式不受此限制，它本来就该重构文本。
