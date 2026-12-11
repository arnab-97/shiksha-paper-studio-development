import Image from 'next/image'

export function CharacterSays({ line, note, className }: { line: string; note?: string; className?: string }) {
  return (
    <div className={['character-says', className].filter(Boolean).join(' ')}>
      <Image src="/character-studio-cover.png" alt="" width={44} height={44} className="character-says-avatar" />
      <div>
        <p><strong>Pip says:</strong> {line}</p>
        {note && <p className="character-says-note">{note}</p>}
      </div>
    </div>
  )
}
