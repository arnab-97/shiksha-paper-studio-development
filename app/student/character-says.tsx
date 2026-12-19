'use client'

import Image from 'next/image'
import { useId, useState } from 'react'
import useSWR from 'swr'
import { Button } from '@/components/ui/button'
import { generalPipTips, validPipTips } from '@/lib/student-pip'

async function fetchPipTips([url]: readonly [string, string]) {
  const response = await fetch(url, { method: 'POST', cache: 'no-store' })
  if (!response.ok) throw new Error('Could not load Pip tips.')
  const data = await response.json()
  const tips = validPipTips(data.tips)
  if (!tips) throw new Error('Pip tips are unavailable.')
  return { tips, ai: data.source === 'ai' }
}

export function CharacterSays({ className, startAt = 0 }: { className?: string; startAt?: number }) {
  const instanceId = useId()
  const { data, isLoading } = useSWR(['/api/student/pip', instanceId] as const, fetchPipTips, {
    shouldRetryOnError: false,
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
  })
  const [index, setIndex] = useState(startAt)
  const tips = data?.tips ?? generalPipTips

  return (
    <div className={['character-says', className].filter(Boolean).join(' ')}>
      <Image src="/character-studio-cover.png" alt="" width={44} height={44} className="character-says-avatar" />
      <div>
        <p role="status"><strong>Pip says:</strong> {tips[index]}</p>
        {data?.ai && <p className="character-says-note">AI study tip</p>}
        <Button type="button" variant="outline" size="sm" className="character-says-next" disabled={isLoading} onClick={() => setIndex(current => (current + 1) % tips.length)}>
          Another tip
        </Button>
      </div>
    </div>
  )
}
