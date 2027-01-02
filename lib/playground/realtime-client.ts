import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js'

export type RoomTicket = { topic: string; token: string }
export const retryDelay = (attempt: number) => Math.min(15_000, 1_000 * 2 ** Math.min(attempt, 4))

export function debugPlayground(...details: unknown[]) {
  if (process.env.NODE_ENV === 'development' && window.location.search.includes('playgroundDebug=1')) console.debug('[playground]', ...details)
}

// Serialize removal and setup across Strict Mode mounts as well as room changes.
let channelTransition: Promise<void> = Promise.resolve()

export class PlaygroundChannel {
  private active: { client: SupabaseClient; channel: RealtimeChannel; topic: string; token: string; started: boolean } | null = null
  private ticket: RoomTicket | null = null
  private stopped = false
  private joined = false
  private failures = 0
  private retry: number | undefined
  private running = false

  constructor(private userId: string, private changed: (revision?: number) => void, private status: (state: 'joined' | 'joining' | 'unavailable') => void) {}

  update(ticket: RoomTicket | null) {
    if (this.stopped) return
    if (ticket?.topic !== this.ticket?.topic || !ticket) {
      window.clearTimeout(this.retry); this.retry = undefined
    }
    this.ticket = ticket
    if (!ticket || this.active?.topic !== ticket.topic || this.retry === undefined) this.reconcile()
  }

  online() {
    if (this.stopped || !this.ticket || this.joined) return
    window.clearTimeout(this.retry); this.retry = undefined
    this.reconcile(true)
  }

  close() {
    this.stopped = true
    window.clearTimeout(this.retry)
    channelTransition = channelTransition.then(() => this.remove()).catch(error => debugPlayground('channel cleanup', error))
    return channelTransition
  }

  private async remove() {
    const active = this.active
    this.active = null; this.joined = false
    if (!active) return
    try { await active.client.removeChannel(active.channel) }
    finally { await active.client.realtime.disconnect() }
  }

  private reconnect(error: unknown) {
    if (this.stopped || !this.ticket || this.retry !== undefined) return
    this.joined = false
    this.status('joining')
    debugPlayground('channel reconnect', error)
    this.retry = window.setTimeout(() => {
      this.retry = undefined
      this.reconcile(true)
    }, retryDelay(this.failures++))
  }

  private reconcile(restart = false) {
    if (this.running || this.stopped) return
    this.running = true
    let observedTicket: RoomTicket | null = null
    channelTransition = channelTransition.then(async () => {
      if (this.stopped) return
      const ticket = observedTicket = this.ticket
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL
      const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
      if (!ticket || !url || !key) { await this.remove(); if (!this.stopped) this.status('unavailable'); return }
      if (!restart && this.active?.topic === ticket.topic && this.active.started) {
        if (this.active.token !== ticket.token) {
          await this.active.client.realtime.setAuth(ticket.token)
          this.active.token = ticket.token
        }
        return
      }
      this.status('joining')
      await this.remove()
      if (this.stopped || this.ticket !== ticket || !navigator.onLine) return
      const client = createClient(url, key, {
        accessToken: async () => this.ticket?.token ?? null,
        realtime: { heartbeatIntervalMs: 15_000, timeout: 20_000, reconnectAfterMs: tries => retryDelay(tries - 1) },
      })
      const channel = client.channel(ticket.topic, { config: { private: true, broadcast: { self: false, ack: false }, presence: { key: this.userId } } })
      this.active = { client, channel, topic: ticket.topic, token: ticket.token, started: false }
      await client.realtime.setAuth(ticket.token)
      if (this.stopped || this.ticket?.topic !== ticket.topic || this.ticket?.token !== ticket.token) return
      this.active.started = true
      channel.on('broadcast', { event: 'changed' }, ({ payload }) => {
        if (!this.stopped && this.active?.channel === channel) this.changed(typeof payload?.revision === 'number' ? payload.revision : undefined)
      })
        .subscribe((state, error) => {
          if (this.stopped || this.active?.channel !== channel) return
          if (state === 'SUBSCRIBED') {
            if (this.joined) return
            this.joined = true; this.failures = 0
            window.clearTimeout(this.retry); this.retry = undefined
            this.status('joined')
            this.changed()
          } else if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT' || state === 'CLOSED') this.reconnect(error ?? state)
        })
    }).catch(error => this.reconnect(error)).finally(() => {
      this.running = false
      if (this.stopped || this.retry !== undefined) return
      if (observedTicket !== this.ticket) this.reconcile()
    })
  }
}
