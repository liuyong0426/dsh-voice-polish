# dsh-voice-polish

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**中文** | [English](#english)

DeepSeek Harness（DSH）的语音整理插件：把语音输入法识别出来的口述草稿整理成逻辑连贯的书面文字，并且可以进一步增强为提示词。整理只在本地 Host 路由里完成，走你已经配置好的模型服务，不改动 DSH 本体。

Tidy dictated drafts into coherent prose for DeepSeek Harness (DSH), and optionally strengthen them into prompts. The rewrite runs through your own configured model service on a loopback-only host route.

## 功能

| 能力 | 说明 |
| --- | --- |
| 整理 | 把当前草稿重新写一遍：去掉口头禅和重复、补标点、修错别字、还原被听错的专有名词（如 `deep seek harness` → `DeepSeek Harness`），不改变你的原意 |
| 增强 | 一个开关。打开后，「整理」在整理的同时把这段话扩写成更清晰的提示词：保留全部原始要求，把模糊表述改明确，按要点组织 |
| 自动整理 | 一次性口述插入较长文字后，短暂停顿即自动整理；也可以随时手动点「整理」 |
| 不误伤粘贴 | 自动整理只针对「像是口述」的插入；粘贴进来的网址、文件路径、代码片段不会被改写（手动点「整理」仍然有效） |
| 模型可选 | 设置里可以指定服务商与模型，留空则跟随当前默认模型 |
| 隐私 | 路由仅接受本机来源（loopback origin 精确匹配），设置保存在本地，不写入 profile 的 `cordis.patch.yml` |

## 安装

从源码安装（当前可用）：

```bash
git clone https://github.com/liuyong0426/dsh-voice-polish.git
```

然后在 DSH 里把该目录作为 bundle 安装（`plugin_manager` → `install_bundle`，目标填这个目录的绝对路径），它会自动写进当前 profile 并生效。装好后在对话输入框右侧、模型选择器左边会多出两个控件，设置页在「设置 → 语音整理」。

## 设置

- **模型服务商 / 模型**：留空表示跟随当前默认模型。
- **自动整理语音草稿**：默认开启。
- **默认开启「增强」**：决定输入框开关的初始状态。
- **自动整理的最小字数**：默认 12，短于此长度的插入不自动整理。
- **额外整理要求**：例如「保留所有英文术语」「不要改动代码片段」。

设置保存在 `$DSH_HOME/voice-polish/settings.json`。

## 实现

- `index.js`（Host 半）：在 `/plugins/voice-polish/polish` 与 `/plugins/voice-polish/settings` 上注册仅限本机来源的 HTTP 路由，通过共享的 `llm` 服务流式调用模型完成改写。
- `client.js`（浏览器半）：把控件注册进 `conversation.input.right`，用标准属性 `useInput` 读草稿、`inputActions.setDraft()` 写回；设置页注册进 `settings.section`。
- `cordis.patch.yml`：bundle 的插入补丁，只插入 `voice-polish` 一行。

## 目录结构

```
index.js          Host 半：HTTP 路由 + 模型调用 + 设置持久化
client.js         浏览器半：输入框控件 + 设置页
cordis.patch.yml  bundle 插入补丁
icon.svg          插件图标
locale/           zh / en 显示文案
```

## English

### Features

- **Tidy** — rewrite the current draft: strip filler words and repetitions, add punctuation, fix typos, restore mis-heard proper nouns, without changing your intent.
- **Enhance** — a toggle; when on, tidying also expands the text into a clearer prompt while keeping every original requirement.
- **Auto-tidy** — after a longer dictation insert, the draft is tidied automatically once you pause. Manual tidying always works.
- **Paste-safe** — auto-tidy only reacts to dictation-like inserts; pasted URLs, file paths and code snippets are left alone.
- **Model choice** — pick provider and model in settings, or leave them empty to follow the current default model.
- **Local only** — routes accept loopback origins only, settings stay on disk, and the profile's `cordis.patch.yml` is never rewritten.

### Install

```bash
git clone https://github.com/liuyong0426/dsh-voice-polish.git
```

Install the cloned directory as a DSH bundle (`plugin_manager` → `install_bundle` with the absolute path). Two controls then appear to the right of the composer, next to the model picker; the settings page is under Settings → Voice polish.

### Settings

Settings live in `$DSH_HOME/voice-polish/settings.json`:

| Key | Default | Meaning |
| --- | --- | --- |
| `provider` / `model` | `''` | Empty means follow the current default model |
| `autoTidy` | `true` | Auto-tidy dictation inserts |
| `enhanceDefault` | `false` | Initial state of the Enhance toggle |
| `minAutoChars` | `12` | Inserts shorter than this are not auto-tidied |
| `instructions` | `''` | Extra rewrite requirements, e.g. "keep every English term" |

## License

[MIT](LICENSE)
