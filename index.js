/**
 * Host half of @local/voice-polish.
 *
 * Owns the one operation this plugin provides: turning a raw dictated draft into
 * clean prose, and optionally into a stronger prompt. It is exposed to the
 * browser half over three loopback HTTP routes, and the rewrite itself runs
 * through the shared `llm` service so it follows the model the profile already
 * uses unless the plugin settings name another one.
 *
 * Settings live in a small JSON file under the DSH home rather than in the
 * profile patch: this plugin must never rewrite the active profile.
 */

import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const name = '@local/voice-polish'

const ROUTE_BASE = '/plugins/voice-polish'
const BODY_LIMIT = 256 * 1024
const MAX_TEXT_CHARS = 8000
const REWRITE_TIMEOUT_MS = 120_000

const DEFAULTS = {
  provider: '',
  model: '',
  enhanceDefault: false,
  autoTidy: true,
  minAutoChars: 12,
  instructions: '',
}

const TIDY_SYSTEM = `你是「语音整理器」。用户用语音输入法口述了一段话，语音识别结果通常带有错别字、口头禅、重复、语序混乱和缺失的标点，专业名词也常被识别错。

你的任务：把这段口述整理成一段逻辑连贯、表达清晰、可以直接使用的书面文字。

规则：
1. 只输出整理后的正文本身，不要任何解释、前言、标题、引号或代码块标记。
2. 严格保持用户的原始意图、观点、事实和语气强弱，不得增加用户没有说过的内容，不要替用户补充结论。
3. 删除口头禅、无意义语气词、重复和结巴（例如「嗯」「啊」「那个」「就是说」「然后然后」）。
4. 修正明显的同音错别字；把被识别错的专有名词还原成正确写法，例如 deepseek harness / deep seek → DeepSeek Harness，dsh → DSH，api → API；插件名、代码标识符保持原样。
5. 补全标点，按语义合理分段；内容较短时保持一段。
6. 保持用户使用的语言：中文用中文，夹杂的英文术语保留英文。
7. 如果原文已经通顺，就尽量少改，只做最小必要修改。
8. 不要在结尾添加「以上」「希望有帮助」之类的客套话。`

const ENHANCE_EXTRA = `在此基础上，用户希望这段话接下来作为给 AI 的提示词（需求说明）使用。请在整理的同时做「提示词增强」：

1. 保留用户全部原始要求，不改变意图，不删除细节。
2. 把口语化的模糊表述改写成明确、可执行的表述；不要臆造用户没有提过的具体数值或事实。
3. 补全隐含的上下文与目标，让接收方知道「要做什么、为什么、期望的结果是什么」。
4. 用短段落或分点组织，要求较多时按要点列出。
5. 不要新增用户没有提到的功能、约束或技术选型。
6. 直接输出增强后的提示词正文，不要加「以下是增强后的提示词」这类前缀。`

function settingsPath() {
  const home = typeof process.env.DSH_HOME === 'string' && process.env.DSH_HOME.trim() !== ''
    ? process.env.DSH_HOME
    : path.join(os.homedir(), '.dsh')
  return path.join(home, 'voice-polish', 'settings.json')
}

/** Collect a request body, refusing anything larger than `BODY_LIMIT`. */
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > BODY_LIMIT) {
        reject(new Error('请求内容过大'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

async function readJsonBody(req) {
  const raw = (await readBody(req)).toString('utf8')
  if (raw.trim() === '') return {}
  return JSON.parse(raw)
}

function json(res, status, body) {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(payload),
  })
  res.end(payload)
}

/**
 * Accept only same-machine callers. Exact equality on the parsed hostname, never
 * a suffix test: `evil-localhost.example` must not pass.
 */
function loopbackOrigin(req) {
  const origin = req.headers.origin
  if (typeof origin !== 'string' || origin.length === 0) return true
  try {
    const host = new URL(origin).hostname
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return true
    const rawHost = typeof req.headers.host === 'string' ? req.headers.host : ''
    if (rawHost !== '') {
      const selfHost = new URL(`http://${rawHost}`).hostname
      if (host === selfHost) return true
    }
    const local = req.socket?.localAddress
    if (typeof local === 'string' && host === local) return true
    return false
  } catch {
    return false
  }
}

/** Never echo credentials back to the browser. */
function safeMessage(error) {
  const raw = error instanceof Error ? error.message : String(error ?? 'unknown error')
  return raw
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/gu, '[redacted token]')
    .replace(/(code|token|refresh_token|access_token)=[^&\s]*/gu, '$1=[redacted]')
    .slice(0, 500)
}

function asString(value, fallback) {
  return typeof value === 'string' ? value : fallback
}

function asBoolean(value, fallback) {
  return typeof value === 'boolean' ? value : fallback
}

function asNumber(value, fallback) {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(parsed)) return fallback
  return Math.min(400, Math.max(2, Math.round(parsed)))
}

function normalizeConfig(raw) {
  const source = raw && typeof raw === 'object' ? raw : {}
  return {
    provider: asString(source.provider, DEFAULTS.provider).trim(),
    model: asString(source.model, DEFAULTS.model).trim(),
    enhanceDefault: asBoolean(source.enhanceDefault, DEFAULTS.enhanceDefault),
    autoTidy: asBoolean(source.autoTidy, DEFAULTS.autoTidy),
    minAutoChars: asNumber(source.minAutoChars, DEFAULTS.minAutoChars),
    instructions: asString(source.instructions, DEFAULTS.instructions),
  }
}

/** Config wins when both halves are named; otherwise follow the profile default. */
function resolveModel(ctx, config) {
  if (config.provider && config.model) return { provider: config.provider, model: config.model }
  try {
    const selection = ctx.get('agentDefaultModel')?.currentSelection?.()
    if (selection?.provider && selection?.model) {
      return { provider: selection.provider, model: selection.model }
    }
  } catch {
    // A missing default-model service is not fatal: the caller reports the config problem.
  }
  return { provider: config.provider, model: config.model }
}

/** Stream one rewrite out of the shared llm service. */
async function rewrite(ctx, config, text, mode) {
  const llm = ctx.get('llm')
  if (!llm || typeof llm.stream !== 'function') throw new Error('当前配置里没有可用的模型服务（llm）')
  const { provider, model } = resolveModel(ctx, config)
  if (!provider || !model) throw new Error('还没有可用的模型，请先在插件设置里选一个')

  const system = mode === 'enhance' ? `${TIDY_SYSTEM}\n\n${ENHANCE_EXTRA}` : TIDY_SYSTEM
  const extra = config.instructions.trim()
  const finalSystem = extra ? `${system}\n\n用户的额外要求：\n${extra}` : system

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(new Error('模型响应超时')), REWRITE_TIMEOUT_MS)
  let out = ''
  let failure = ''
  try {
    for await (const chunk of llm.stream({
      provider,
      model,
      system: finalSystem,
      messages: [{ role: 'user', content: [{ type: 'text', text }] }],
      temperature: 0.2,
      maxTokens: 4000,
      signal: controller.signal,
      purpose: 'voice-polish',
    })) {
      if (chunk.type === 'text-delta') out += chunk.text
      else if (chunk.type === 'finish') {
        const reason = chunk.reason
        if (reason && (reason.kind === 'error' || reason.kind === 'aborted')) {
          failure = reason.failure?.message || `模型调用失败（${reason.kind}）`
        }
      }
    }
  } finally {
    clearTimeout(timer)
  }
  if (failure) throw new Error(failure)

  const cleaned = out
    .trim()
    .replace(/^```[a-zA-Z]*\s*\n/u, '')
    .replace(/\n?```$/u, '')
    .trim()
  if (!cleaned) throw new Error('模型没有返回内容')
  return cleaned
}

export function apply(ctx, config) {
  const state = {
    config: normalizeConfig(config),
    loaded: false,
  }

  async function loadSettings() {
    if (state.loaded) return state.config
    state.loaded = true
    try {
      const raw = await fs.readFile(settingsPath(), 'utf8')
      state.config = normalizeConfig({ ...state.config, ...JSON.parse(raw) })
    } catch {
      // First run (or an unreadable file): the defaults already in place stand.
    }
    return state.config
  }

  async function saveSettings(patch) {
    const current = await loadSettings()
    const next = normalizeConfig({ ...current, ...patch })
    const file = settingsPath()
    await fs.mkdir(path.dirname(file), { recursive: true })
    await fs.writeFile(file, `${JSON.stringify(next, null, 2)}\n`, 'utf8')
    state.config = next
    return next
  }

  async function describeSettings(providerOverride) {
    const cfg = await loadSettings()
    const payload = {
      ok: true,
      settings: { ...cfg },
      writable: true,
      providers: [],
      models: [],
      effectiveProvider: '',
      effectiveModel: '',
    }
    try {
      const llm = ctx.get('llm')
      if (llm && typeof llm.listProviders === 'function') {
        payload.providers = llm.listProviders().map((entry) => ({ id: entry.id, name: entry.name }))
        const effective = resolveModel(ctx, cfg)
        payload.effectiveProvider = effective.provider
        payload.effectiveModel = effective.model
        const target = providerOverride || cfg.provider || effective.provider
        if (target && typeof llm.listModels === 'function') {
          payload.models = (await llm.listModels(target)).map((entry) => ({
            id: entry.id,
            name: entry.name,
            description: asString(entry.description, ''),
          }))
          payload.modelsProvider = target
        }
      }
    } catch (error) {
      payload.modelError = safeMessage(error)
    }
    return payload
  }

  ctx.inject(['webServer'], (web) => {
    web.effect(() => {
      const disposePolish = web.webServer.register({
        kind: 'exact',
        path: `${ROUTE_BASE}/polish`,
        handler: async (req, res) => {
          if (req.method !== 'POST') return json(res, 405, { ok: false, error: '只支持 POST' })
          if (!loopbackOrigin(req)) return json(res, 403, { ok: false, error: '来源不受信任' })
          let body
          try {
            body = await readJsonBody(req)
          } catch (error) {
            return json(res, 400, { ok: false, error: safeMessage(error) })
          }
          const text = typeof body?.text === 'string' ? body.text : ''
          const mode = body?.mode === 'enhance' ? 'enhance' : 'tidy'
          if (!text.trim()) return json(res, 400, { ok: false, error: '草稿是空的' })
          if (text.length > MAX_TEXT_CHARS) {
            return json(res, 413, { ok: false, error: `文本超过 ${MAX_TEXT_CHARS} 字，请分段处理` })
          }
          try {
            const cfg = await loadSettings()
            const rewritten = await rewrite(ctx, cfg, text, mode)
            return json(res, 200, { ok: true, text: rewritten, mode })
          } catch (error) {
            return json(res, 502, { ok: false, error: safeMessage(error) })
          }
        },
      })

      const disposeSettings = web.webServer.register({
        kind: 'exact',
        path: `${ROUTE_BASE}/settings`,
        handler: async (req, res) => {
          if (!loopbackOrigin(req)) return json(res, 403, { ok: false, error: '来源不受信任' })
          let url
          try {
            url = new URL(req.url ?? '/', 'http://localhost')
          } catch {
            url = null
          }
          if (req.method === 'GET') {
            try {
              return json(res, 200, await describeSettings(url?.searchParams.get('provider') || ''))
            } catch (error) {
              return json(res, 500, { ok: false, error: safeMessage(error) })
            }
          }
          if (req.method !== 'POST') return json(res, 405, { ok: false, error: '只支持 GET 或 POST' })
          let body
          try {
            body = await readJsonBody(req)
          } catch (error) {
            return json(res, 400, { ok: false, error: safeMessage(error) })
          }
          const patch = {}
          if (typeof body?.provider === 'string') patch.provider = body.provider
          if (typeof body?.model === 'string') patch.model = body.model
          if (typeof body?.enhanceDefault === 'boolean') patch.enhanceDefault = body.enhanceDefault
          if (typeof body?.autoTidy === 'boolean') patch.autoTidy = body.autoTidy
          if (body?.minAutoChars !== undefined) patch.minAutoChars = body.minAutoChars
          if (typeof body?.instructions === 'string') patch.instructions = body.instructions
          try {
            await saveSettings(patch)
            return json(res, 200, await describeSettings(''))
          } catch (error) {
            return json(res, 500, { ok: false, error: safeMessage(error) })
          }
        },
      })

      return () => {
        try {
          disposePolish()
        } catch {}
        try {
          disposeSettings()
        } catch {}
      }
    }, 'voice-polish: HTTP routes')
  })
}
