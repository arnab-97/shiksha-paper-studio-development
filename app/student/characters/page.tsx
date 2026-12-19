import Image from 'next/image'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft, ArrowRight, GalleryHorizontalEnd, LockKeyhole, PencilRuler } from 'lucide-react'
import { pickLine } from '@/lib/student-motivation'
import { characterIdPattern, characterQuery, countCharacters, dailyImageUsage, DAILY_IMAGE_LIMIT, GALLERY_SIZE, getActiveCharacterStudent, getCharacterStudioAccess, listCharacters } from '@/lib/student-characters'
import { isCharacterImageGenerationConfigured } from '@/lib/character-sketch'
import { StudentPortalHeader } from '../student-portal-header'
import { CharacterCreator } from './character-creator'
import { CharacterSays } from '../character-says'
import { ColourBoard } from './colour-board'
import { CharacterGallery } from './character-gallery'

export const metadata = {
  title: 'Character Studio | shiksha.studio',
  description: 'Make a colouring sketch and keep your characters in a private gallery.',
  robots: { index: false, follow: false },
}

export default async function CharacterStudioPage({ searchParams }: { searchParams: Promise<{ page?: string; character?: string }> }) {
  const student = await getActiveCharacterStudent()
  if (!student) redirect('/student/login')
  const search = await searchParams
  const page = typeof search.page === 'string' && /^\d{1,6}$/.test(search.page) ? Math.max(1, Number(search.page)) : 1
  const id = typeof search.character === 'string' && characterIdPattern.test(search.character) ? search.character : null
  const [usage, gallery, selection, studioAccess, totalCharacters] = await Promise.all([
    dailyImageUsage(student.id), listCharacters(student.id, page),
    id ? characterQuery(student.id).eq('id', id).maybeSingle() : { data: null, error: null },
    getCharacterStudioAccess(student.id),
    countCharacters(student.id).catch(() => null),
  ])
  const active = selection.data
  const used = usage.data?.images ?? 0
  const galleryEntries = gallery.data?.slice(0, GALLERY_SIZE) ?? []
  const paginationLink = (number: number) => `/student/characters?${new URLSearchParams({ page: String(number), ...(active ? { character: active.id } : {}) })}#character-gallery`

  return (
    <div className="portal-page character-page">
      <StudentPortalHeader studentName={student.full_name} current="characters" />
      <main id="student-main" tabIndex={-1} className="portal-container character-container">
        <header className="character-intro">
          <div>
            <p className="studio-kicker"><PencilRuler size={16} aria-hidden="true" /> THE CREATIVE DESK</p>
            <h1 className="font-serif text-balance">Character <em>Studio.</em></h1>
            <p>Start with a short idea or a drawing. Turn it into a sketch, then make it yours with colour.</p>
            <nav className="field-character-jumps" aria-label="Character Studio sections"><a className="portal-button portal-button-secondary" href="#sketch-desk">Make a sketch</a><a className="portal-button portal-button-secondary" href="#character-gallery">My gallery</a></nav>
          </div>
          <div className="character-quota">
            <span>Images today</span>
            <strong>{usage.error ? 'Unavailable' : `${used} / ${DAILY_IMAGE_LIMIT}`}</strong>
            {!usage.error && <progress value={used} max={DAILY_IMAGE_LIMIT} aria-label="Images created today" />}
            <span>Daily allowance shared with avatars · resets at midnight (India time)</span>
          </div>
        </header>
        <div className="character-workspace">
          <section id="sketch-desk" className="character-panel" aria-labelledby="creator-title">
            <div className="character-step"><span>1</span><h2 id="creator-title" className="font-serif">Make a sketch</h2></div>
            <CharacterCreator remaining={usage.error ? null : DAILY_IMAGE_LIMIT - used} enabled={studioAccess.sketching_enabled} generationReady={isCharacterImageGenerationConfigured()} />
          </section>
          <section className="character-panel" id="colour-bench" aria-labelledby="colour-title">
            <div className="character-step"><span>2</span><h2 id="colour-title" className="font-serif">Add your colours</h2></div>
            {active ? <ColourBoard key={active.id} character={active} enabled={studioAccess.colouring_enabled} /> : (
              <div className="character-board-empty">
                <Image src="/character-studio-cover.png" alt="A fox astronaut holding a giant coloured pencil" width={290} height={290} sizes="(max-width: 500px) 220px, 290px" priority />
                <p>{selection.error ? 'The sketch could not load. Try refreshing.' : id ? 'This sketch is unavailable. Pick one from your gallery.' : 'Make a sketch or choose one from your gallery to start colouring.'}</p>
              </div>
            )}
          </section>
        </div>
        <CharacterSays className="character-says-studio" line={pickLine('joke', new Date(), 3)} note={'You don’t have to finish in one sitting. One small idea is a good place to start.'} />
        <section id="character-gallery" className="character-gallery" aria-labelledby="gallery-title">
          <div className="character-gallery-heading">
            <div className="character-gallery-title">
              <p className="studio-kicker"><GalleryHorizontalEnd size={15} aria-hidden="true" /> YOUR IMAGE SHELF</p>
              <h2 id="gallery-title" className="font-serif">My gallery</h2>
              <p>Keep the sketches you love. Remove older ones to reduce saved image data; your daily creation limit stays the same.</p>
            </div>
            <div className="character-gallery-meta">
              <span className="character-count">{totalCharacters === null ? 'Count unavailable' : `${totalCharacters} saved ${totalCharacters === 1 ? 'sketch' : 'sketches'}`}</span>
              <span><LockKeyhole size={15} aria-hidden="true" /> Only visible to you</span>
            </div>
          </div>
          {gallery.error ? <p className="character-gallery-empty">Your gallery could not load. Try refreshing the page.</p> : galleryEntries.length ? (
            <CharacterGallery key={page} characters={galleryEntries} activeId={active?.id ?? null} page={page} />
          ) : <p className="character-gallery-empty">{page === 1 ? 'Your first character will appear here once you make a sketch.' : 'There are no sketches on this page.'}</p>}
          {!gallery.error && (page > 1 || (gallery.data?.length ?? 0) > GALLERY_SIZE) && (
            <nav className="character-paging" aria-label="Gallery pagination">
              {page > 1 && <Link className="portal-button portal-button-secondary" href={paginationLink(page - 1)}><ArrowLeft size={16} aria-hidden="true" /> Previous sketches</Link>}
              {(gallery.data?.length ?? 0) > GALLERY_SIZE && <Link className="portal-button portal-button-secondary" href={paginationLink(page + 1)}>More sketches <ArrowRight size={16} aria-hidden="true" /></Link>}
            </nav>
          )}
        </section>
      </main>
    </div>
  )
}
