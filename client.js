/**
 * Browser half of dsh-voice-polish.
 *
 * Two contributions:
 *  - a compact control in the composer's trailing control group (right next to
 *    the model picker and the microphone) that tidies the current draft on
 *    demand and carries the "增强提示词" switch;
 *  - a settings page under Settings for the model route, the automatic tidy
 *    behaviour and extra standing instructions.
 *
 * The actual rewriting lives in the Host half; this file only reads the draft
 * through the standard `useInput` / `inputActions` props, calls the plugin's own
 * loopback route, and writes the result back with `inputActions.setDraft`.
 */

window.__ModuleLoader__.load({
  id: '@liuyong0426/dsh-voice-polish',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const ROUTE = '/plugins/voice-polish'
    const AUTO_DELAY_MS = 900

    const CSS = `
.vp-group { display: inline-flex; align-items: center; gap: 2px; }
.vp-btn {
  height: 28px; min-width: 28px; padding: 0 7px;
  display: inline-flex; align-items: center; justify-content: center; gap: 4px;
  border: 1px solid transparent; border-radius: 8px;
  background: transparent; color: var(--dsw-alias-label-secondary);
  font: inherit; font-size: 12px; line-height: 1; cursor: pointer;
  transition: background .12s ease, color .12s ease, border-color .12s ease;
}
.vp-btn:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.vp-btn:disabled { opacity: .45; cursor: default; }
.vp-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.vp-btn[data-busy="true"] { color: var(--dsw-alias-brand-primary); }
.vp-btn[data-error="true"] { color: var(--dsw-alias-state-error-primary); }
.vp-chip {
  height: 24px; padding: 0 8px; border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: transparent; color: var(--dsw-alias-label-secondary);
  font: inherit; font-size: 11px; line-height: 1; cursor: pointer;
  display: inline-flex; align-items: center; gap: 4px;
  transition: background .12s ease, color .12s ease, border-color .12s ease;
}
.vp-chip:hover { border-color: var(--dsw-alias-border-l2); color: var(--dsw-alias-label-primary); }
.vp-chip[aria-checked="true"] {
  border-color: var(--dsw-alias-brand-primary);
  color: var(--dsw-alias-brand-primary);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent);
}
.vp-chip:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.vp-spin { animation: vp-rotate .9s linear infinite; transform-origin: 50% 50%; }
@keyframes vp-rotate { to { transform: rotate(360deg); } }
.vp-panel { display: flex; flex-direction: column; gap: 18px; max-width: 620px; }
.vp-row { display: flex; flex-direction: column; gap: 6px; }
.vp-label { font-size: 13px; color: var(--dsw-alias-label-primary); }
.vp-hint { font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }
.vp-select, .vp-input, .vp-textarea {
  width: 100%; box-sizing: border-box; padding: 7px 9px;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
  font: inherit; font-size: 13px;
}
.vp-select:focus-visible, .vp-input:focus-visible, .vp-textarea:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px;
}
.vp-textarea { min-height: 84px; resize: vertical; line-height: 1.6; }
.vp-inline { display: flex; align-items: center; gap: 10px; }
.vp-switch {
  position: relative; width: 38px; height: 22px; flex: 0 0 auto;
  border-radius: 999px; border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2); cursor: pointer; padding: 0;
}
.vp-switch[aria-checked="true"] { background: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); }
.vp-switch:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.vp-knob {
  position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%;
  background: var(--dsw-alias-bg-base); transition: transform .14s ease;
}
.vp-switch[aria-checked="true"] .vp-knob { transform: translateX(16px); }
.vp-actions { display: flex; align-items: center; gap: 10px; }
.vp-save {
  height: 32px; padding: 0 14px; border-radius: 8px; border: 1px solid transparent;
  background: var(--dsw-alias-brand-primary); color: var(--dsw-alias-bg-base);
  font: inherit; font-size: 13px; cursor: pointer;
}
.vp-save:disabled { opacity: .5; cursor: default; }
.vp-status { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.vp-status[data-tone="error"] { color: var(--dsw-alias-state-error-primary); }
.vp-status[data-tone="ok"] { color: var(--dsw-alias-state-success-primary); }
`

    const STRINGS = {
      zh: {
        tidy: '整理',
        tidyTitle: '整理当前草稿（自动整理：{auto}）',
        enhance: '增强',
        enhanceTitle: '整理的同时增强为提示词',
        busy: '正在整理…',
        failed: '整理失败',
        fallback: '模型没有给出可用结果，已用本地规则整理',
        empty: '草稿是空的',
        nav: '语音整理',
        pageTitle: '语音整理',
        pageHint: '把语音识别出来的口述草稿整理成连贯的文字；打开「增强」时会同时扩写成更清晰的提示词。',
        provider: '模型服务商',
        providerHint: '留空则跟随当前默认模型。',
        model: '模型',
        modelHint: '留空则跟随当前默认模型。',
        followDefault: '跟随默认模型',
        autoTidy: '自动整理语音草稿',
        autoTidyHint: '检测到一次大段口述插入时自动整理。默认开启。',
        enhanceDefault: '默认开启「增强」',
        enhanceDefaultHint: '决定输入框上方「增强」开关的初始状态。',
        minAutoChars: '自动整理的最小字数',
        minAutoCharsHint: '插入的文字短于这个字数就不自动整理。',
        instructions: '额外整理要求',
        instructionsHint: '例如：保留所有英文术语；不要改动代码片段。留空即可。',
        save: '保存',
        saving: '保存中…',
        saved: '已保存',
        saveFailed: '保存失败',
        loading: '读取设置中…',
        noProviders: '没有可用的模型服务商',
      },
      en: {
        tidy: 'Polish',
        tidyTitle: 'Polish the current draft (auto: {auto})',
        enhance: 'Enhance',
        enhanceTitle: 'Also turn the draft into a stronger prompt',
        busy: 'Polishing…',
        failed: 'Polish failed',
        fallback: 'The model returned nothing usable, so the local rules polished it',
        empty: 'The draft is empty',
        nav: 'Voice polish',
        pageTitle: 'Voice polish',
        pageHint: 'Turns a dictated draft into coherent prose; with Enhance on it also rewrites it into a clearer prompt.',
        provider: 'Provider',
        providerHint: 'Leave empty to follow the current default model.',
        model: 'Model',
        modelHint: 'Leave empty to follow the current default model.',
        followDefault: 'Follow default model',
        autoTidy: 'Automatically polish dictated drafts',
        autoTidyHint: 'Polishes when a large dictated block lands in the draft. On by default.',
        enhanceDefault: 'Enhance on by default',
        enhanceDefaultHint: 'Initial state of the Enhance switch in the composer.',
        minAutoChars: 'Minimum characters for automatic polish',
        minAutoCharsHint: 'Shorter insertions are left alone.',
        instructions: 'Extra instructions',
        instructionsHint: 'For example: keep every English term; never touch code blocks. Leave empty for none.',
        save: 'Save',
        saving: 'Saving…',
        saved: 'Saved',
        saveFailed: 'Save failed',
        loading: 'Loading settings…',
        noProviders: 'No provider available',
      },
    }

    /** Reads the active locale on every call so a language switch is picked up on the next render. */
    function makeT(localeService) {
      const activeLocale = () => {
        try {
          return String(localeService?.getLocale?.().active || 'zh')
        } catch {
          return 'zh'
        }
      }
      return (key, params) => {
        const table = STRINGS[activeLocale()] || STRINGS.zh
        const template = table[key] ?? STRINGS.zh[key] ?? key
        if (!params) return template
        return template.replace(/\{(\w+)\}/gu, (match, name) => (name in params ? String(params[name]) : match))
      }
    }

    // ---------------------------------------------------------------- transport

    async function getJson(url) {
      const response = await fetch(url, { cache: 'no-store', credentials: 'same-origin', headers: { accept: 'application/json' } })
      const payload = await response.json().catch(() => null)
      if (!response.ok || !payload || payload.ok !== true) {
        throw new Error((payload && payload.error) || `HTTP ${response.status}`)
      }
      return payload
    }

    async function postJson(url, body) {
      const response = await fetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(body),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok || !payload || payload.ok !== true) {
        throw new Error((payload && payload.error) || `HTTP ${response.status}`)
      }
      return payload
    }

    function fetchSettings(provider) {
      const query = provider ? `?provider=${encodeURIComponent(provider)}` : ''
      return getJson(`${ROUTE}/settings${query}`)
    }

    function saveSettings(patch) {
      return postJson(`${ROUTE}/settings`, patch)
    }

    function polishText(text, mode) {
      return postJson(`${ROUTE}/polish`, { text, mode })
    }

    /**
     * The span that appeared between two drafts (common prefix/suffix trimmed).
     * Returns offsets into `next` so a caller can rewrite just that span and
     * splice the result back, leaving every other character of the draft — in
     * particular anything the user pasted — exactly as it was.
     */
    function diffSpan(previous, next) {
      if (typeof previous !== 'string' || typeof next !== 'string') return null
      const limit = Math.min(previous.length, next.length)
      let start = 0
      while (start < limit && previous[start] === next[start]) start += 1
      let endPrevious = previous.length
      let endNext = next.length
      while (endPrevious > start && endNext > start && previous[endPrevious - 1] === next[endNext - 1]) {
        endPrevious -= 1
        endNext -= 1
      }
      if (endNext <= start) return null
      return { start, end: endNext, text: next.slice(start, endNext) }
    }

    function frozenPhase(phase) {
      return phase === 'adjudicating' || phase === 'submitting' || phase === 'sending'
    }

    /**
     * Whether an insertion looks like dictated speech rather than a paste.
     * A bare URL, filesystem path, hash or code token has no CJK and no spaces;
     * rewriting those with a language model only destroys them, so auto-tidy
     * stays out of the way. The manual button is always available.
     */
    function looksLikeDictation(text) {
      const value = typeof text === 'string' ? text.trim() : ''
      if (value.length === 0) return false
      if (/^(?:https?:\/\/|www\.|file:\/\/|mailto:)/iu.test(value)) return false
      if (/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uac00-\ud7af]/u.test(value)) return true
      return /\s/u.test(value)
    }

    // ---------------------------------------------------------------- icons

    function SparkIcon(props) {
      return h(
        'svg',
        {
          viewBox: '0 0 16 16',
          width: props?.size || 14,
          height: props?.size || 14,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
          focusable: 'false',
          className: props?.className,
        },
        h('path', { d: 'M8 2.2l1.15 3.05L12.2 6.4 9.15 7.55 8 10.6 6.85 7.55 3.8 6.4l3.05-1.15L8 2.2Z' }),
        h('path', { d: 'M12.4 10.6l.55 1.45 1.45.55-1.45.55-.55 1.45-.55-1.45-1.45-.55 1.45-.55.55-1.45Z' }),
      )
    }

    function RefreshIcon(props) {
      return h(
        'svg',
        {
          viewBox: '0 0 16 16',
          width: 14,
          height: 14,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
          focusable: 'false',
          className: props?.className,
        },
        h('path', { d: 'M13 8a5 5 0 1 1-1.6-3.7' }),
        h('path', { d: 'M13.2 2.4v2.9h-2.9' }),
      )
    }

    function PolishIcon(props) {
      return h(
        'svg',
        {
          viewBox: '0 0 16 16',
          width: props?.size || 14,
          height: props?.size || 14,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
          focusable: 'false',
        },
        h('path', { d: 'M2.5 13.5 4 9.6 10.9 2.7a1.4 1.4 0 0 1 2 0l.4.4a1.4 1.4 0 0 1 0 2L6.4 12 2.5 13.5Z' }),
        h('path', { d: 'M9.8 3.8l2.4 2.4' }),
      )
    }

    // ---------------------------------------------------------------- composer control

    function makeComposerControl(deps) {
      const { t } = deps

      /** Used until the host answers: tidy-on is the promised default, so never silently off. */
      const FALLBACK_SETTINGS = { autoTidy: true, enhanceDefault: false, minAutoChars: 12 }

      return function VoicePolishControl(props) {
        const { useInput, inputActions, sessionId } = props || {}
        const draft = useInput ? useInput((state) => state.draft) : ''
        const phase = useInput ? useInput((state) => state.phase) : 'plain'

        const [settings, setSettings] = React.useState(null)
        const [enhance, setEnhance] = React.useState(false)
        const [busy, setBusy] = React.useState(false)
        const [error, setError] = React.useState('')
        const [notice, setNotice] = React.useState('')

        const settingsRef = React.useRef(null)
        const enhanceRef = React.useRef(false)
        const busyRef = React.useRef(false)
        const draftRef = React.useRef(draft)
        const previousDraftRef = React.useRef(typeof draft === 'string' ? draft : '')
        const suppressRef = React.useRef(null)
        const timerRef = React.useRef(null)
        const aliveRef = React.useRef(true)

        /**
         * Undo slots for the passes this plugin performed, newest last.
         *
         * Only the plugin's own writes live here. The browser's native undo stack
         * knows nothing about a programmatic `setDraft`, so letting Ctrl+Z fall
         * through to it after a polish restores whatever was in the field before —
         * typically the last thing the user pasted — and wipes the dictation.
         * Once the plugin has written to this composer, it owns Ctrl+Z.
         */
        const undoRef = React.useRef([])
        const redoRef = React.useRef([])
        const touchedRef = React.useRef(false)

        settingsRef.current = settings
        enhanceRef.current = enhance
        busyRef.current = busy
        draftRef.current = draft

        React.useEffect(() => {
          aliveRef.current = true
          let cancelled = false
          fetchSettings('')
            .then((payload) => {
              if (cancelled) return
              const next = payload.settings || {}
              setSettings(next)
              setEnhance(Boolean(next.enhanceDefault))
            })
            .catch(() => {
              /* Keep the documented defaults rather than silently disabling auto-tidy. */
              if (cancelled) return
              setSettings(FALLBACK_SETTINGS)
            })
          return () => {
            cancelled = true
            aliveRef.current = false
            if (timerRef.current !== null) {
              clearTimeout(timerRef.current)
              timerRef.current = null
            }
          }
        }, [])

        /**
         * Record one of this plugin's own writes so Ctrl+Z can step back over it.
         * The entry keeps the whole before/after draft, not just the polished
         * span: undo has to restore exactly the text the user had, including any
         * paste that was sitting next to the dictation.
         */
        const pushUndo = React.useCallback((applied) => {
          touchedRef.current = true
          undoRef.current.push({ before: applied.before, after: applied.after })
          if (undoRef.current.length > 50) undoRef.current.shift()
          redoRef.current.length = 0
        }, [])

        /**
         * Write a draft this plugin chose itself (undo/redo). Suppressed from the
         * auto-tidy diff so stepping back is never mistaken for a new dictation.
         */
        const writeDraft = React.useCallback(
          (text) => {
            if (!inputActions || typeof inputActions.setDraft !== 'function') return false
            suppressRef.current = text
            previousDraftRef.current = text
            if (timerRef.current !== null) {
              clearTimeout(timerRef.current)
              timerRef.current = null
            }
            inputActions.setDraft(text)
            return true
          },
          [inputActions],
        )

        /**
         * Swap one span of the draft for the polished text.
         *
         * Never a blind whole-draft write: everything the user typed, pasted or
         * edited while the model was thinking stays byte-for-byte intact, and
         * only the span that was actually polished is replaced. When that span is
         * no longer in the draft the result is dropped rather than clobbering
         * newer input. Returns the before/after pair the undo slot needs.
         */
        const applyResult = React.useCallback(
          (sourceText, resultText, span) => {
            if (!inputActions || typeof inputActions.setDraft !== 'function') return null
            const current = String(draftRef.current == null ? '' : draftRef.current)
            let at = -1
            if (span && current.slice(span.start, span.end) === sourceText) at = span.start
            else at = current.indexOf(sourceText)
            if (at < 0) return null
            const next = `${current.slice(0, at)}${resultText}${current.slice(at + sourceText.length)}`
            suppressRef.current = next
            previousDraftRef.current = next
            inputActions.setDraft(next)
            return { before: current, after: next }
          },
          [inputActions],
        )

        const run = React.useCallback(
          async (source, mode, span) => {
            if (busyRef.current) return
            const text = typeof source === 'string' ? source : draftRef.current
            if (typeof text !== 'string' || text.trim() === '') {
              setError(t('empty'))
              return
            }
            busyRef.current = true
            setBusy(true)
            setError('')
            setNotice('')
            try {
              const payload = await polishText(text, mode)
              if (!aliveRef.current) return
              const result = payload && typeof payload.text === 'string' ? payload.text : ''
              if (result.trim() === '') {
                setError(t('failed'))
                return
              }
              const applied = applyResult(text, result, span)
              // The draft moved on while the model was working: keep the newer
              // text and drop this stale result instead of overwriting it.
              if (!applied) return
              pushUndo(applied)
              if (payload.degraded === true) setNotice(t('fallback'))
            } catch (failure) {
              if (!aliveRef.current) return
              setError(failure && failure.message ? String(failure.message) : String(failure))
            } finally {
              busyRef.current = false
              if (aliveRef.current) setBusy(false)
            }
          },
          [applyResult, t],
        )

        // A different session owns a different draft: re-baseline instead of
        // diffing the two drafts and mistaking the whole switch for an insertion.
        React.useEffect(() => {
          previousDraftRef.current = typeof draft === 'string' ? draft : ''
          undoRef.current.length = 0
          redoRef.current.length = 0
          touchedRef.current = false
          suppressRef.current = null
          if (timerRef.current !== null) {
            clearTimeout(timerRef.current)
            timerRef.current = null
          }
          // `draft` is intentionally not a dependency: this runs only on a session
          // switch, and reading the current draft is exactly what we want there.
          // eslint-disable-next-line react-hooks/exhaustive-deps
        }, [sessionId])

        // Automatic tidy: a large, single-shot insertion that is not our own write.
        React.useEffect(() => {
          const previous = previousDraftRef.current
          const next = typeof draft === 'string' ? draft : ''
          previousDraftRef.current = next

          if (suppressRef.current !== null) {
            if (next === suppressRef.current) {
              suppressRef.current = null
              return
            }
            suppressRef.current = null
          }
          if (timerRef.current !== null) {
            clearTimeout(timerRef.current)
            timerRef.current = null
          }
          const config = settingsRef.current || FALLBACK_SETTINGS
          if (config.autoTidy !== true) return
          if (frozenPhase(phase)) return
          if (busyRef.current) return
          const minimum = Number(config.minAutoChars) > 0 ? Number(config.minAutoChars) : 12
          const span = diffSpan(previous, next)
          if (!span) return
          const inserted = span.text
          if (inserted.length < minimum) return
          if (inserted.includes('\n')) return
          // A deletion or a paste replacing a selection is an edit, not dictation.
          if (inserted.length >= next.length && previous.length > 0) return
          // A pasted URL or code token is not speech; do not rewrite it.
          if (!looksLikeDictation(inserted)) return

          const snapshot = next
          const target = span
          timerRef.current = setTimeout(() => {
            timerRef.current = null
            if (!aliveRef.current) return
            if (draftRef.current !== snapshot) return
            // Only the dictated span is sent and replaced, so a paste that was
            // already in the composer is never rewritten along with it.
            void run(target.text, enhanceRef.current ? 'enhance' : 'tidy', target)
          }, AUTO_DELAY_MS)
        }, [draft, phase, run])

        // Ctrl/Cmd+Z steps back over this plugin's own writes, and only those.
        //
        // The browser's native undo stack does not know about `setDraft`, so after
        // a polish it would restore whatever the field held before — usually the
        // last paste — and wipe the dictation. That is why the plugin takes Ctrl+Z
        // over as soon as it has written to this composer: every step it undoes is
        // a step it performed, restoring the exact text that preceded it.
        React.useEffect(() => {
          function onKeyDown(event) {
            const key = String((event && event.key) || '').toLowerCase()
            const modifier = event.ctrlKey || event.metaKey
            if (!modifier || event.altKey) return
            const redoKey = key === 'y' || (key === 'z' && event.shiftKey)
            const undoKey = key === 'z' && !event.shiftKey
            if (!undoKey && !redoKey) return

            const stack = undoKey ? undoRef.current : redoRef.current
            if (!inputActions || typeof inputActions.setDraft !== 'function') return
            if (stack.length === 0) {
              // Nothing of ours left to step back over, but this composer has been
              // written by the plugin: letting the native undo run here would
              // restore pre-polish field content (usually a paste) and destroy the
              // dictation, so the keystroke is swallowed instead.
              if (touchedRef.current) {
                event.preventDefault()
                event.stopPropagation()
              }
              return
            }
            const entry = stack[stack.length - 1]
            const current = String(draftRef.current == null ? '' : draftRef.current)
            const expected = undoKey ? entry.after : entry.before
            if (current !== expected) {
              // The draft was edited after the pass: those steps are stale.
              stack.length = 0
              return
            }
            event.preventDefault()
            event.stopPropagation()
            stack.pop()
            const target = undoKey ? entry.before : entry.after
            if (undoKey) redoRef.current.push(entry)
            else undoRef.current.push(entry)
            writeDraft(target)
          }
          window.addEventListener('keydown', onKeyDown, true)
          return () => window.removeEventListener('keydown', onKeyDown, true)
        }, [inputActions, writeDraft])

        const toggleEnhance = React.useCallback(() => {
          setEnhance((current) => {
            const next = !current
            enhanceRef.current = next
            void saveSettings({ enhanceDefault: next }).catch(() => {})
            return next
          })
        }, [])

        const disabled = busy || typeof draft !== 'string' || draft.trim() === '' || frozenPhase(phase)
        const autoOn = settings ? settings.autoTidy === true : false
        const title = error || notice || t('tidyTitle', { auto: autoOn ? 'on' : 'off' })

        return h(
          'div',
          { className: 'vp-group' },
          h(
            'button',
            {
              type: 'button',
              className: 'vp-btn',
              disabled,
              'data-busy': busy ? 'true' : 'false',
              'data-error': error ? 'true' : 'false',
              'aria-label': busy ? t('busy') : t('tidy'),
              title,
              onClick: () => {
                void run(draftRef.current, enhanceRef.current ? 'enhance' : 'tidy')
              },
            },
            busy ? h(RefreshIcon, { className: 'vp-spin' }) : h(PolishIcon, {}),
            h('span', null, busy ? t('busy') : error ? t('failed') : t('tidy')),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'vp-chip',
              role: 'switch',
              'aria-checked': enhance ? 'true' : 'false',
              'aria-label': t('enhanceTitle'),
              title: t('enhanceTitle'),
              onClick: toggleEnhance,
            },
            enhance ? h(SparkIcon, { size: 11 }) : null,
            h('span', null, t('enhance')),
          ),
        )
      }
    }

    // ---------------------------------------------------------------- settings page

    function makeSettingsPage(deps) {
      const { t } = deps

      return function VoicePolishSettings() {
        const [data, setData] = React.useState(null)
        const [provider, setProvider] = React.useState('')
        const [model, setModel] = React.useState('')
        const [models, setModels] = React.useState([])
        const [autoTidy, setAutoTidy] = React.useState(false)
        const [enhanceDefault, setEnhanceDefault] = React.useState(false)
        const [minAutoChars, setMinAutoChars] = React.useState('12')
        const [instructions, setInstructions] = React.useState('')
        const [status, setStatus] = React.useState({ tone: 'idle', text: '' })
        const [saving, setSaving] = React.useState(false)
        const [loadError, setLoadError] = React.useState('')

        const hydrate = React.useCallback((payload) => {
          setData(payload)
          const settings = payload.settings || {}
          setProvider(settings.provider || '')
          setModel(settings.model || '')
          setAutoTidy(settings.autoTidy === true)
          setEnhanceDefault(settings.enhanceDefault === true)
          setMinAutoChars(String(settings.minAutoChars ?? 12))
          setInstructions(settings.instructions || '')
          setModels(Array.isArray(payload.models) ? payload.models : [])
        }, [])

        React.useEffect(() => {
          let cancelled = false
          setStatus({ tone: 'idle', text: t('loading') })
          fetchSettings('')
            .then((payload) => {
              if (cancelled) return
              hydrate(payload)
              setStatus({ tone: 'idle', text: '' })
            })
            .catch((failure) => {
              if (cancelled) return
              setLoadError(failure && failure.message ? String(failure.message) : String(failure))
              setStatus({ tone: 'error', text: t('saveFailed') })
            })
          return () => {
            cancelled = true
          }
        }, [hydrate, t])

        const changeProvider = React.useCallback(
          (nextProvider) => {
            setProvider(nextProvider)
            setModel('')
            fetchSettings(nextProvider)
              .then((payload) => setModels(Array.isArray(payload.models) ? payload.models : []))
              .catch(() => setModels([]))
          },
          [],
        )

        const save = React.useCallback(async () => {
          setSaving(true)
          setStatus({ tone: 'idle', text: t('saving') })
          try {
            const payload = await saveSettings({
              provider,
              model,
              autoTidy,
              enhanceDefault,
              minAutoChars: Number(minAutoChars) || 12,
              instructions,
            })
            hydrate(payload)
            setStatus({ tone: 'ok', text: t('saved') })
          } catch (failure) {
            setStatus({ tone: 'error', text: `${t('saveFailed')}：${failure && failure.message ? failure.message : failure}` })
          } finally {
            setSaving(false)
          }
        }, [autoTidy, enhanceDefault, hydrate, instructions, minAutoChars, model, provider, t])

        const providers = data && Array.isArray(data.providers) ? data.providers : []
        const effective = data ? `${data.effectiveProvider || '—'} / ${data.effectiveModel || '—'}` : '—'

        const field = (labelKey, hintKey, control) =>
          h(
            'div',
            { className: 'vp-row' },
            h('span', { className: 'vp-label' }, t(labelKey)),
            control,
            h('span', { className: 'vp-hint' }, t(hintKey)),
          )

        const switchRow = (labelKey, hintKey, value, onToggle) =>
          h(
            'div',
            { className: 'vp-row' },
            h(
              'div',
              { className: 'vp-inline' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'vp-switch',
                  role: 'switch',
                  'aria-checked': value ? 'true' : 'false',
                  'aria-label': t(labelKey),
                  onClick: () => onToggle(!value),
                },
                h('span', { className: 'vp-knob' }),
              ),
              h('span', { className: 'vp-label' }, t(labelKey)),
            ),
            h('span', { className: 'vp-hint' }, t(hintKey)),
          )

        return h(
          'div',
          { className: 'vp-panel' },
          h('h2', { className: 'vp-label', style: { fontSize: '16px', margin: 0 } }, t('pageTitle')),
          h('span', { className: 'vp-hint' }, t('pageHint')),
          h(
            'span',
            { className: 'vp-hint' },
            loadError ? `HTTP：${loadError}` : `当前生效模型：${effective}`,
          ),
          field(
            'provider',
            'providerHint',
            h(
              'select',
              {
                className: 'vp-select',
                value: provider,
                onChange: (event) => changeProvider(event.target.value),
              },
              h('option', { value: '' }, t('followDefault')),
              providers.map((entry) => h('option', { key: entry.id, value: entry.id }, entry.name || entry.id)),
            ),
          ),
          field(
            'model',
            'modelHint',
            h(
              'select',
              {
                className: 'vp-select',
                value: model,
                onChange: (event) => setModel(event.target.value),
              },
              h('option', { value: '' }, t('followDefault')),
              models.map((entry) => h('option', { key: entry.id, value: entry.id }, entry.name || entry.id)),
            ),
          ),
          switchRow('autoTidy', 'autoTidyHint', autoTidy, setAutoTidy),
          switchRow('enhanceDefault', 'enhanceDefaultHint', enhanceDefault, setEnhanceDefault),
          field(
            'minAutoChars',
            'minAutoCharsHint',
            h('input', {
              className: 'vp-input',
              type: 'number',
              min: 2,
              max: 400,
              value: minAutoChars,
              onChange: (event) => setMinAutoChars(event.target.value),
            }),
          ),
          field(
            'instructions',
            'instructionsHint',
            h('textarea', {
              className: 'vp-textarea',
              value: instructions,
              onChange: (event) => setInstructions(event.target.value),
            }),
          ),
          h(
            'div',
            { className: 'vp-actions' },
            h(
              'button',
              { type: 'button', className: 'vp-save', disabled: saving, onClick: () => void save() },
              saving ? t('saving') : t('save'),
            ),
            status.text ? h('span', { className: 'vp-status', 'data-tone': status.tone }, status.text) : null,
          ),
        )
      }
    }

    // ---------------------------------------------------------------- registration

    function registerSafely(ctx, key, id, order, options, component, describe) {
      try {
        ctx.slots.inject(key, () => {
          try {
            return ctx.slots.register({ name: key, id, order, ...options }, component)
          } catch (error) {
            console.warn(`[dsh-voice-polish] ${describe} failed to register:`, error)
            return () => {}
          }
        })
      } catch (error) {
        console.warn(`[dsh-voice-polish] ${describe} failed to inject:`, error)
      }
    }

    function apply(ctx) {
      const locale = ctx.get ? ctx.get('locale') : undefined
      const t = makeT(locale)
      const ComposerControl = makeComposerControl({ t })
      const SettingsPage = makeSettingsPage({ t })

      ctx.effect(() => {
        const style = document.createElement('style')
        style.setAttribute('data-dsh-voice-polish', '')
        style.textContent = CSS
        document.head.append(style)
        return () => {
          style.remove()
        }
      }, 'dsh-voice-polish: styles')

      // Trailing control group of the composer, immediately left of the model
      // picker and the microphone.
      registerSafely(ctx, 'conversation.input.right', 'dsh-voice-polish-control', 20, {}, ComposerControl, 'composer control')

      registerSafely(
        ctx,
        'settings.section',
        'dsh-voice-polish',
        26,
        { label: () => t('nav') },
        SettingsPage,
        'settings page',
      )

      registerSafely(
        ctx,
        'settings.section.icon',
        'dsh-voice-polish',
        undefined,
        {},
        function VoicePolishSectionIcon(props) {
          return h(PolishIcon, { size: props && props.size ? props.size : 16 })
        },
        'settings icon',
      )
    }

    return { apply, inject: ['slots'], name: '@liuyong0426/dsh-voice-polish' }
  },
})
