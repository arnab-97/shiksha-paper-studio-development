'use client'

import { useState } from 'react'
import { LoaderCircle, RefreshCw, ShieldCheck } from 'lucide-react'

type ProviderCheck = { configured: boolean; connected: boolean; model?: string; error?: string; models?: { name: string; model: string; available: boolean; working: boolean }[] }
type CheckResult = { checkedAt: string; providers: { gateway: ProviderCheck; nvidia: ProviderCheck; geminiFallback: ProviderCheck; geminiStudyBuddy: ProviderCheck } }

export function AiConnectionCheck() {
  const [result, setResult] = useState<CheckResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [checkError, setCheckError] = useState('')

  async function check() {
    setBusy(true)
    setCheckError('')
    try {
      const response = await fetch('/api/ai/status', { cache: 'no-store' })
      const data = await response.json() as CheckResult
      if (!response.ok) throw new Error('AI connection checks could not be completed.')
      setResult(data)
    } catch (error) {
      setResult(null)
      setCheckError(error instanceof Error ? error.message : 'Could not reach the AI status endpoint.')
    } finally {
      setBusy(false)
    }
  }

  const providers = result ? [
    ['AI Gateway · Daily Sprint', result.providers.gateway],
    ['NVIDIA · document and auxiliary models', result.providers.nvidia],
    ['Gemini · server fallback', result.providers.geminiFallback],
    ['Gemini · Study Buddy key', result.providers.geminiStudyBuddy],
  ] as const : []

  return <div className="ai-connection-check">
    <button className="secondary-button" type="button" onClick={check} disabled={busy}>{busy ? <LoaderCircle size={14} className="spin" /> : <RefreshCw size={14} />}{busy ? 'Checking AI providers…' : result ? 'Check all AI connections again' : 'Check all AI connections'}</button>
    {checkError && <p className="form-error" role="alert">{checkError}</p>}
    {result && <div className="connection-result" role="status">
      <strong>Live provider checks · {new Date(result.checkedAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}</strong>
      {providers.map(([label, provider]) => <div className={`connection-provider ${provider.connected ? 'connection-good' : 'connection-bad'}`} key={label}>
        <strong>{label}: {provider.connected ? 'working' : provider.configured ? 'not responding' : 'not configured'}</strong>
        {provider.model && <code>{provider.model}</code>}
        {provider.error && <span>{provider.error}</span>}
        {provider.models && <ul>{provider.models.map(model => <li key={`${model.name}:${model.model}`}><span>{model.name}</span><code>{model.model}</code><b className={model.working ? 'model-available' : 'model-missing'}>{model.working ? 'responded' : model.available ? 'no response' : 'not available'}</b></li>)}</ul>}
      </div>)}
      <span className="connection-note"><ShieldCheck size={13} /> Test prompts are minimal. Credentials and prompt contents stay server-side.</span>
    </div>}
  </div>
}
