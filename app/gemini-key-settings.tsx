'use client'

import { useState, type FormEvent } from 'react'
import useSWR from 'swr'
import { KeyRound } from 'lucide-react'

type GeminiSettings = { connected: boolean; hint: string | null; updatedAt: string | null }
type Notice = { tone: 'error' | 'success'; text: string }

const SETTINGS_URL = '/api/ai/gemini-settings'

async function fetchSettings(url: string): Promise<GeminiSettings> {
  const response = await fetch(url)
  if (!response.ok) throw new Error('Could not load AI settings.')
  return response.json() as Promise<GeminiSettings>
}

async function readErrorMessage(response: Response) {
  const data = (await response.json().catch(() => ({}))) as { error?: string }
  return data.error || 'Something went wrong. Please try again.'
}

export function GeminiKeySettings() {
  const { data, error, isLoading, mutate } = useSWR(SETTINGS_URL, fetchSettings)
  const [apiKey, setApiKey] = useState('')
  const [saving, setSaving] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)

  async function saveKey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setNotice(null)
    try {
      const response = await fetch(SETTINGS_URL, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey }),
      })
      if (!response.ok) {
        setNotice({ tone: 'error', text: await readErrorMessage(response) })
        return
      }
      setApiKey('')
      setNotice({ tone: 'success', text: 'Gemini key verified and saved. The study buddy will use it for your students.' })
      await mutate()
    } catch {
      setNotice({ tone: 'error', text: 'Network trouble. The key was not saved. Please try again.' })
    } finally {
      setSaving(false)
    }
  }

  async function removeKey() {
    if (!window.confirm('Remove the Gemini key? The study buddy will stop answering until a new key is added.')) return
    setRemoving(true)
    setNotice(null)
    try {
      const response = await fetch(SETTINGS_URL, { method: 'DELETE' })
      if (!response.ok) {
        setNotice({ tone: 'error', text: await readErrorMessage(response) })
        return
      }
      setNotice({ tone: 'success', text: 'Gemini key removed.' })
      await mutate()
    } catch {
      setNotice({ tone: 'error', text: 'Network trouble. The key was not removed. Please try again.' })
    } finally {
      setRemoving(false)
    }
  }

  const statusText = isLoading
    ? 'Checking connection…'
    : error
      ? 'Could not load your AI settings. Refresh the page to try again.'
      : data?.connected
        ? `Connected. Key ending in ${data.hint}.`
        : 'No Gemini key saved yet. The study buddy cannot answer students until you add one.'

  return (
    <section className="module-card settings-card" aria-labelledby="gemini-key-title">
      <div className="settings-icon"><KeyRound size={20} /></div>
      <div className="settings-content">
        <h2 id="gemini-key-title">Gemini API key for the study buddy</h2>
        <p>
          Paste your Google AI Studio key. It is verified with Google and encrypted before it is stored. Requests use Gemini&apos;s free tier, so Google sets the limits for this key.
        </p>
        <p className="settings-status" role="status"><span className="status-indicator" /> {statusText}</p>

        <form onSubmit={saveKey} className="student-edit-form">
          <label className="form-field">
            Gemini API key
            <input
              type="password"
              name="gemini_api_key"
              value={apiKey}
              onChange={event => setApiKey(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              minLength={20}
              maxLength={200}
              required
              placeholder="Paste your key"
            />
          </label>
          <div className="modal-actions">
            <button className="primary-button" type="submit" disabled={saving || !apiKey.trim()}>
              {saving ? 'Verifying…' : data?.connected ? 'Replace key' : 'Verify and save key'}
            </button>
            {data?.connected && (
              <button className="secondary-button" type="button" onClick={removeKey} disabled={removing}>
                {removing ? 'Removing…' : 'Remove key'}
              </button>
            )}
          </div>
        </form>

        {notice && (
          notice.tone === 'error'
            ? <p className="form-error" role="alert">{notice.text}</p>
            : <p className="student-edit-success" role="status">{notice.text}</p>
        )}
      </div>
    </section>
  )
}
