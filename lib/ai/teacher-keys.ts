import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import type { createAdminClient } from '@/lib/supabase/admin'

type AdminClient = ReturnType<typeof createAdminClient>

const ALGORITHM = 'aes-256-gcm'

function encryptionKey() {
  const secret = process.env.AI_SETTINGS_ENCRYPTION_KEY
  if (!secret) throw new Error('AI_SETTINGS_ENCRYPTION_KEY is not configured.')
  return createHash('sha256').update(secret).digest()
}

export function encryptSecret(plaintext: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv(ALGORITHM, encryptionKey(), iv)
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), encrypted.toString('base64')].join('.')
}

export function decryptSecret(payload: string) {
  const [version, iv, tag, data] = payload.split('.')
  if (version !== 'v1' || !iv || !tag || !data) throw new Error('Stored secret has an unknown format.')
  const decipher = createDecipheriv(ALGORITHM, encryptionKey(), Buffer.from(iv, 'base64'))
  decipher.setAuthTag(Buffer.from(tag, 'base64'))
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8')
}

export function keyHint(key: string) {
  return key.slice(-4)
}

export async function getTeacherGeminiKey(admin: AdminClient, ownerId: string): Promise<string | null> {
  const { data } = await admin.from('teacher_ai_settings').select('gemini_key_ciphertext').eq('owner_id', ownerId).maybeSingle()
  if (!data?.gemini_key_ciphertext) return null
  return decryptSecret(data.gemini_key_ciphertext)
}
