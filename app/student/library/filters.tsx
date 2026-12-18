'use client'

import { useRef } from 'react'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import Link from 'next/link'
import { libraryHref, type Query } from '@/lib/library/catalog-core'

export type Facet = { name: 'grade' | 'board' | 'subject' | 'lang' | 'format' | 'level'; label: string; value: string; choices: { value: string; label: string }[] }

function Fields({ facets, prefix }: { facets: Facet[]; prefix: string }) {
  return facets.map(facet => (
    <label key={facet.name} className="sl-field" htmlFor={`${prefix}-${facet.name}`}>
      {facet.label}
      <select id={`${prefix}-${facet.name}`} name={facet.name} defaultValue={facet.value}>
        <option value="">Any {facet.label.toLowerCase()}</option>
        {!facet.choices.some(choice => choice.value === facet.value) && facet.value ? <option value={facet.value}>{facet.value}</option> : null}
        {facet.choices.map(choice => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
      </select>
    </label>
  ))
}

function FilterForm({ facets, query, prefix }: { facets: Facet[]; query: Query; prefix: string }) {
  return (
    <form action="/student/library" className="sl-fields">
      {query.tab !== 'all' && <input type="hidden" name="tab" value={query.tab} />}
      {query.q && <input type="hidden" name="q" value={query.q} />}
      <Fields facets={facets} prefix={prefix} />
      <button type="submit" className="portal-button portal-button-block">Apply filters</button>
      <Link className="sl-filter-reset" href={libraryHref({ tab: query.tab, q: query.q })}>Clear filters</Link>
    </form>
  )
}

export function LibraryFilters({ facets, query }: { facets: Facet[]; query: Query }) {
  const sheet = useRef<HTMLDialogElement>(null)
  const activeCount = facets.filter(facet => facet.value).length
  return (
    <>
      <div className="sl-search-row">
        <form action="/student/library" role="search" className="sl-search">
          {query.tab !== 'all' && <input type="hidden" name="tab" value={query.tab} />}
          {facets.filter(facet => facet.value).map(facet => <input type="hidden" key={facet.name} name={facet.name} value={facet.value} />)}
          <label htmlFor="library-search" className="sr-only">Search books</label>
          <Search size={20} className="sl-search-icon" aria-hidden="true" />
          <input type="search" name="q" id="library-search" defaultValue={query.q} placeholder="Title, author or subject" maxLength={120} />
          <button type="submit" className="portal-button">Search</button>
        </form>
        <button type="button" className="portal-button portal-button-secondary sl-filter-toggle" aria-haspopup="dialog" aria-label={`Filters${activeCount ? `, ${activeCount} active` : ''}`} onClick={() => sheet.current?.showModal()}>
          <SlidersHorizontal size={19} aria-hidden="true" /> <span>{activeCount || 'Filters'}</span>
        </button>
      </div>
      <dialog ref={sheet} className="sl-filter-sheet" aria-labelledby="library-sheet-heading">
        <div className="sl-sheet-inner">
          <div className="sl-sheet-heading"><h2 id="library-sheet-heading">Filters</h2><button type="button" className="sl-icon-button" aria-label="Close filters" onClick={() => sheet.current?.close()}><X size={20} aria-hidden="true" /></button></div>
          <FilterForm facets={facets} query={query} prefix="sheet" />
        </div>
      </dialog>
    </>
  )
}

export function FilterSidebar({ facets, query }: { facets: Facet[]; query: Query }) {
  return <aside className="sl-sidebar" aria-labelledby="library-filters-heading"><h2 id="library-filters-heading"><SlidersHorizontal size={17} aria-hidden="true" /> Filters</h2><FilterForm facets={facets} query={query} prefix="sidebar" /></aside>
}
