import 'server-only'

import { cookies } from 'next/headers'
import webPush from 'web-push'
import { createAdminClient } from '@/lib/supabase/admin'

export const studentUuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const deviceCookie = 'shiksha_student_push_device'

export async function getPushDevice() {
  const value = (await cookies()).get(deviceCookie)?.value
  return value && studentUuid.test(value) ? value : null
}

export async function rememberPushDevice(deviceId: string) {
  const jar = await cookies()
  jar.set(deviceCookie, deviceId, {
    path: '/', httpOnly: true, secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict', maxAge: 60 * 60 * 24 * 365,
  })
}

export async function removeDeviceAlerts(studentId: string, mode: 'own' | 'other') {
  const device = await getPushDevice()
  if (!device) return
  const remove = createAdminClient().from('student_push_subscriptions').delete().eq('device_id', device)
  const { error } = await (mode === 'own' ? remove.eq('student_id', studentId) : remove.neq('student_id', studentId))
  if (error) throw new Error('Could not unlink device alerts.')
}

export async function getStudentPushKeys(admin: ReturnType<typeof createAdminClient>, initialize = false) {
  const load = () => admin.from('student_push_keys').select('public_key,private_key').eq('id', true).maybeSingle()
  const existing = await load()
  if (existing.error) throw new Error('Could not load push keys.')
  if (existing.data || !initialize) return existing.data
  const keys = webPush.generateVAPIDKeys()
  const { error } = await admin.from('student_push_keys').upsert({ id: true, public_key: keys.publicKey, private_key: keys.privateKey }, { onConflict: 'id', ignoreDuplicates: true })
  if (error) throw new Error('Could not initialize push keys.')
  const initialized = await load()
  if (initialized.error || !initialized.data) throw new Error('Could not load initialized push keys.')
  return initialized.data
}
