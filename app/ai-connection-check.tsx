'use client'

import { useState } from 'react'
import { LoaderCircle, RefreshCw, ShieldCheck } from 'lucide-react'

type CheckResult = { configured: boolean; connected?: boolean; fallback?: boolean; provider?: string; models?: Record<string, string>; availability?: Record<string, boolean>; error?: string }

export function AiConnectionCheck() {
  const [result, setResult] = useState<CheckResult | null>(null)
  const [busy, setBusy] = useState(false)

  async function check() {
    setBusy(true)
    try {
      const response = await fetch('/api/ai/status', { cache: 'no-store' })
      const data = await response.json() as CheckResult
      setResult(data)
    } catch {
      setResult({ configured: true, connected: false, error: 'Could not reach the app’s model status endpoint.' })
    } finally {
      setBusy(false)
    }
  }

  return <div className="ai-connection-check">
    <button className="secondary-button" type="button" onClick={check} disabled={busy}>{busy ? <LoaderCircle size={14} className="spin" /> : <RefreshCw size={14} />}{busy ? 'Checking NVIDIA…' : result ? 'Check connection again' : 'Test NVIDIA connection'}</button>
    {result && <div className={`connection-result ${result.connected ? 'connection-good' : 'connection-bad'}`} role="status">
      <strong>{result.connected ? result.fallback ? 'Gemini fallback ready' : 'NVIDIA endpoint reachable' : result.configured ? 'Connection not verified' : 'Server key not configured'}</strong>
      <span>{result.error ?? (result.connected ? 'The API key is accepted. Confirm each model below is available to your account.' : 'The API key or endpoint could not be verified.')}</span>
      {result.availability && <ul>{Object.entries(result.models ?? {}).map(([name, model]) => <li key={name}><span>{name}</span><code>{model}</code><b className={result.availability?.[name] ? 'model-available' : 'model-missing'}>{result.availability?.[name] ? 'listed' : 'not listed'}</b></li>)}</ul>}
      <span className="connection-note"><ShieldCheck size={13} /> Credentials are checked on the server and are never returned.</span>
    </div>}
  </div>
}
