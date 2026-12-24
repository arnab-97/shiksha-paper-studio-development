'use client'

import dynamic from 'next/dynamic'

export const LazyCharacterSays = dynamic(() => import('./character-says').then(module => module.CharacterSays), {
  ssr: false,
  loading: () => null,
})
