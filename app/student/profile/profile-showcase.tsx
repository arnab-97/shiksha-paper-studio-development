import Link from 'next/link'
import { ArrowUpRight, BookOpen, GraduationCap, LockKeyhole, Medal, Sparkles } from 'lucide-react'
import type { ProfileBooks, RosterProfile } from '@/lib/student-roster-profile'
import { studentProfilePath } from '@/lib/student-profile-links'
import { Cover } from '../storybooks/story-reader'
import { BannerScene, ProfileFrameAvatar } from './profile-artwork'
import { CopyProfileLink } from './profile-links'

export function ProfileBookshelf({ shelf, path, page }: { shelf: ProfileBooks; path: string; page?: number }) {
  return <section id="published-books" className="profile-card roster-profile-section" aria-labelledby="profile-books-title">
    <header className="roster-section-head"><span className="roster-section-icon"><BookOpen size={20} aria-hidden="true" /></span><div><h2 id="profile-books-title" className="font-serif">Published books</h2><p>Stories available in the School Library.</p></div></header>
    {shelf.unavailable ? <p role="status">Books couldn&apos;t be loaded right now.</p> : shelf.books.length ? <ul className="roster-books-grid">
      {shelf.books.map(book => <li key={book.id}><Link href={`/student/storybooks/read/${book.id}`} prefetch={false} className="roster-book">
        <Cover bookId={book.id} title={book.title} cover={book.cover} publication={book.publication} thumbnail />
        <span className="roster-book-copy"><span>{book.type}</span><strong dir="auto">{book.title}</strong></span><ArrowUpRight size={17} aria-hidden="true" />
      </Link></li>)}
    </ul> : <p className="roster-empty">{page && page > 1 ? 'No books on this page.' : 'No books published yet.'}</p>}
    {(shelf.hasMore || (page && page > 1)) && <nav aria-label="Published book pages" className="profile-link-actions">
      {page && page > 1 && <Link className="portal-button portal-button-secondary" href={`${path}?books=${page - 1}#published-books`}>Previous books</Link>}
      {shelf.hasMore && <Link className="portal-button portal-button-secondary" href={`${path}?books=${(page ?? 1) + 1}#published-books`}>More books</Link>}
    </nav>}
  </section>
}

export function RosterProfileHero({ student }: { student: RosterProfile }) {
  return <section className="profile-card roster-hero" aria-labelledby="roster-profile-name">
    <div className="roster-hero-banner" aria-hidden="true"><BannerScene id={student.banner} /></div>
    <div className="roster-hero-body">
      <ProfileFrameAvatar frame={student.frame} name={student.name} avatarUpdatedAt={null} avatarSrc={student.avatar} />
      <div className="roster-hero-name">
        <p className="studio-kicker"><GraduationCap size={16} aria-hidden="true" /> STUDENT SHOWCASE</p>
        <h1 id="roster-profile-name" className="font-serif text-balance" dir="auto">{student.name}</h1>
        {student.username && <p className="roster-handle">@{student.username}</p>}
        <div className="roster-profile-facts"><span>Class {student.classLevel} · Section {student.section}</span><span><Sparkles size={15} aria-hidden="true" /> Level {student.level}</span></div>
      </div>
    </div>
    <footer className="roster-hero-footer">
      <span className="roster-privacy"><LockKeyhole size={15} aria-hidden="true" /> School roster only</span>
      {student.username && <CopyProfileLink path={studentProfilePath(student.id, student.username)} />}
    </footer>
  </section>
}

export function RosterBadgeShowcase({ student, featured }: { student: RosterProfile; featured?: string }) {
  const selected = student.badges.find(badge => badge.id === featured)
  const badges = selected ? [selected, ...student.badges.filter(badge => badge.id !== selected.id)] : student.badges
  return <section className="profile-card roster-profile-section" aria-labelledby="roster-badges-title">
    <header className="roster-section-head"><span className="roster-section-icon"><Medal size={20} aria-hidden="true" /></span><div><h2 id="roster-badges-title" className="font-serif">Badge display</h2><p>{selected ? `Featured achievement: ${selected.name}` : 'Achievements earned this month.'}</p></div></header>
    {badges.length ? <ul className="roster-badge-grid">{badges.map(badge => <li key={badge.id} className="roster-medal" data-tier={badge.tier.toLowerCase()} data-featured={badge.id === selected?.id}>
      <span className="roster-medal-face" aria-hidden="true"><Medal size={26} /></span>
      <div><span>{badge.tier}</span><strong>{badge.name}</strong><bdi>{student.name}</bdi></div>
    </li>)}</ul> : <p className="roster-empty">No active badges this month.</p>}
  </section>
}
