'use client'

import Image from 'next/image'
import { useState } from 'react'
import useSWR from 'swr'
import { LockKeyhole, Paintbrush, PencilRuler, ShieldCheck } from 'lucide-react'

type Feature = 'sketching' | 'colouring'
type Student = {
  id: string
  full_name: string
  student_id: string
  class_level: number
  section: string
  is_active: boolean
  sketching_enabled: boolean
  colouring_enabled: boolean
  images_used_today: number
}
type Activity = {
  student_id: string
  character_id: string
  character_title: string
  activity_type: 'sketch_created' | 'colour_saved'
  occurred_at: string
}
type Character = {
  student_id: string
  id: string
  title: string
  created_at: string
  updated_at: string
}
type StudioData = { students: Student[]; activities: Activity[]; characters: Character[] }

async function fetchStudio(url: string): Promise<StudioData> {
  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) throw new Error('Character Studio details could not load. Refresh to try again.')
  return response.json()
}

function activityLabel(type: Activity['activity_type']) {
  return type === 'sketch_created' ? 'Created a sketch' : 'Saved new colours'
}

function formattedDate(value: string) {
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(value))
}

export function CharacterStudioManagement() {
  const { data, error, isLoading, mutate } = useSWR<StudioData>('/api/educator/character-studio', fetchStudio, {
    revalidateOnFocus: false,
  })
  const [updating, setUpdating] = useState<string | null>(null)
  const [actionError, setActionError] = useState('')
  const [status, setStatus] = useState('')

  async function updateFeature(student: Student, feature: Feature, enabled: boolean) {
    const key = `${student.id}:${feature}`
    if (updating) return
    const previous = data
    setUpdating(key)
    setActionError('')
    setStatus('')
    if (previous) {
      await mutate({
        ...previous,
        students: previous.students.map(item => item.id !== student.id
          ? item
          : { ...item, [`${feature}_enabled`]: enabled }),
      }, { revalidate: false })
    }
    try {
      const response = await fetch('/api/educator/character-studio', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId: student.id, feature, enabled }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'This feature setting could not be saved.')
      setStatus(`${feature === 'sketching' ? 'Sketching' : 'Colouring'} ${enabled ? 'enabled' : 'paused'} for ${student.full_name}.`)
      await mutate()
    } catch (cause) {
      if (previous) await mutate(previous, { revalidate: false })
      setActionError(cause instanceof Error ? cause.message : 'This feature setting could not be saved.')
    } finally {
      setUpdating(null)
    }
  }

  if (isLoading) return <section className="module-card character-studio-oversight" aria-labelledby="character-studio-oversight-title"><div className="section-heading"><div><h2 id="character-studio-oversight-title">Character Studio oversight</h2><p>Student access, recent work and saved creations.</p></div></div><p className="character-studio-feedback" role="status">Loading student activity…</p></section>
  if (error || !data) return <section className="module-card character-studio-oversight" aria-labelledby="character-studio-oversight-title"><div className="section-heading"><div><h2 id="character-studio-oversight-title">Character Studio oversight</h2><p>Student access, recent work and saved creations.</p></div></div><p className="form-error" role="alert">{error?.message ?? 'Character Studio details could not load.'}</p></section>

  const activitiesByStudent = new Map<string, Activity[]>()
  for (const activity of data.activities) {
    const rows = activitiesByStudent.get(activity.student_id) ?? []
    rows.push(activity)
    activitiesByStudent.set(activity.student_id, rows)
  }
  const charactersByStudent = new Map<string, Character[]>()
  for (const character of data.characters) {
    const rows = charactersByStudent.get(character.student_id) ?? []
    rows.push(character)
    charactersByStudent.set(character.student_id, rows)
  }

  return <section className="module-card character-studio-oversight" aria-labelledby="character-studio-oversight-title">
    <div className="section-heading">
      <div><h2 id="character-studio-oversight-title">Character Studio oversight</h2><p>{data.students.length} student {data.students.length === 1 ? 'account' : 'accounts'} · only students in your roster</p></div>
      <span className="coming-soon-pill"><LockKeyhole size={13} aria-hidden="true" /> EDUCATOR VIEW</span>
    </div>
    <div className="character-studio-notice"><ShieldCheck size={16} aria-hidden="true" /><p>Feature changes are enforced for the student account. Their saved work remains available when a feature is paused.</p></div>
    {actionError && <p className="form-error" role="alert">{actionError}</p>}
    {status && <p className="character-studio-feedback" role="status">{status}</p>}
    {data.students.length ? <div className="character-studio-students">
      {data.students.map(student => {
        const activities = activitiesByStudent.get(student.id) ?? []
        const characters = charactersByStudent.get(student.id) ?? []
        return <article className="character-studio-student" key={student.id} aria-busy={updating?.startsWith(`${student.id}:`) || undefined}>
          <header className="character-studio-student-head">
            <div><h3>{student.full_name}</h3><p>Class {student.class_level} · {student.section} · ID {student.student_id}</p></div>
            <span className={`status-pill ${student.is_active ? 'status-approved' : 'status-draft'}`}>{student.is_active ? 'Active' : 'Inactive'}</span>
          </header>
          <div className="character-studio-feature-controls" role="group" aria-label={`Character Studio access for ${student.full_name}`}>
            <label className="character-studio-feature">
              <span className="character-studio-feature-icon"><PencilRuler size={16} aria-hidden="true" /></span>
              <span><strong>Sketching</strong><small>{student.images_used_today}/10 images today · shared across sketches and avatars</small></span>
              <input type="checkbox" checked={student.sketching_enabled} disabled={Boolean(updating)} aria-label={`Allow ${student.full_name} to create sketches`} onChange={event => updateFeature(student, 'sketching', event.target.checked)} />
            </label>
            <label className="character-studio-feature">
              <span className="character-studio-feature-icon"><Paintbrush size={16} aria-hidden="true" /></span>
              <span><strong>Colouring</strong><small>Colour saved characters</small></span>
              <input type="checkbox" checked={student.colouring_enabled} disabled={Boolean(updating)} aria-label={`Allow ${student.full_name} to colour characters`} onChange={event => updateFeature(student, 'colouring', event.target.checked)} />
            </label>
          </div>
          <div className="character-studio-student-details">
            <section aria-label={`Recent activity for ${student.full_name}`}>
              <h4>Recent activity</h4>
              {activities.length ? <ul className="character-studio-activity-list">{activities.slice(0, 4).map((activity, index) => <li key={`${activity.character_id}:${activity.activity_type}:${activity.occurred_at}:${index}`}><span><strong>{activityLabel(activity.activity_type)}</strong><small>{activity.character_title}</small></span><time dateTime={activity.occurred_at}>{formattedDate(activity.occurred_at)}</time></li>)}</ul> : <p className="character-studio-empty">No activity recorded yet.</p>}
            </section>
            <section aria-label={`Saved creations by ${student.full_name}`}>
              <h4>Saved creations <span>{characters.length}</span></h4>
              {characters.length ? <ul className="character-studio-creations">{characters.slice(0, 3).map(character => <li key={character.id}><Image unoptimized src={`/api/educator/character-studio/${student.id}/${character.id}`} alt={`${character.title}, created by ${student.full_name}`} width={76} height={76} loading="lazy" /><span>{character.title}</span></li>)}</ul> : <p className="character-studio-empty">Their saved characters will appear here.</p>}
            </section>
          </div>
        </article>
      })}
    </div> : <div className="module-empty"><span className="empty-icon"><PencilRuler size={20} aria-hidden="true" /></span><h3>No students in your roster yet</h3><p>Add students from the Students section to manage their Character Studio access.</p></div>}
  </section>
}
