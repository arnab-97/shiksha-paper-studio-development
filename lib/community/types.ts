import type { StoryDocument } from '@/lib/storybook-schema'

export const communityName = 'Study Circle'
export const communityImageLimit = 2 * 1024 * 1024
export type Presentation = { document?: StoryDocument | null; image?: { revisionId: string; alt: string } | null }

export const subjects = ['Math', 'Science', 'Languages', 'Social studies', 'Other'] as const
export const postKinds = ['Question', 'Study idea', 'Study tip'] as const
export type Subject = typeof subjects[number]
export type PostKind = typeof postKinds[number]
export type Role = 'student' | 'teacher'
type NamedAuthor = { alias?: string | null; displayName?: string | null; role?: Role }
export const communityDisplayName = (author: NamedAuthor) => {
  if (author.role === 'teacher') return author.displayName || 'Teacher'
  if (author.role === 'student') return author.alias || 'Study Circle member'
  return author.displayName || author.alias || 'Study Circle member'
}
export type Member = NamedAuthor & { cacheKey: string; role: Role; moderator: boolean; safeguarding: boolean; retryAt: string | null }
export type Post = Presentation & NamedAuthor & {
  id: string; depth: 0 | 1 | 2; title: string | null; body: string; subject: Subject | null; kind: PostKind | null;
  role: Role; own: boolean; publishedAt: string; likes: number; liked: boolean; responses: number
}
export type SubmissionResult = { itemId: string; retryAt: string; status: Submission['status'] }
export type OnSubmitted = (result: SubmissionResult, label: string) => void
export type ReviewItem = Presentation & NamedAuthor & { revisionId: string; title: string | null; body: string; reason: string; own: boolean; depth: 0 | 1 | 2; parentBody: string | null }
export type Submission = Presentation & NamedAuthor & {
  id: string; depth: 0 | 1 | 2; title: string | null; body: string | null; subject: Subject | null; kind: PostKind | null;
  status: 'checking' | 'review' | 'changes' | 'published' | 'removed'; reason: string | null; editable: boolean; threadId: string | null; createdAt: string
}
export type Report = Presentation & NamedAuthor & { id: string; revisionId: string; title: string | null; body: string | null; reason: keyof typeof reportReasons; own: boolean; createdAt: string }
export type Notice = { id: string; thread_id: string; created_at: string; read_at: string | null; kind: 'community'; title: string }
export type Draft = { title: string; body: string; subject: Subject; kind: PostKind; document?: StoryDocument }
export type Listing<T> = { rows: T[]; target?: Post; retryAt?: string | null }
export const reportReasons = { privacy: 'Personal details', bullying: 'Bullying or unkind language', unsafe: 'Safety concern', off_topic: 'Not about schoolwork', other: 'Something else' }
export const feedback: Record<string, string> = {
  abusive: 'Use respectful, kind language. Insults, abusive words, or bullying are not allowed in Study Circle.',
  bullying: 'Use respectful language. Focus on the schoolwork, not the person.',
  spam: 'This looks like spam or isn’t related to studying. Share a genuine study question, idea, or tip.',
  off_topic: 'Keep your submission about schoolwork or how to study.',
  safety: 'A safety concern was identified. Ask a trusted adult if you need help.',
  unsafe: 'A safety concern was identified. Ask a trusted adult if you need help.',
  uncertain: 'The AI check could not confidently understand this submission. A teacher will review it.',
  ai_unavailable: 'The AI check could not finish. Nothing was published. A verified teacher moderator can review it.',
  manual_review: 'AI screening is off. A verified teacher moderator will review this privately.',
  unavailable: 'The author or the discussion is no longer available.',
  privacy: 'Remove names, contact details, addresses, or other information that identifies a real person.',
  privacy_uncertain: 'Remove anything that could identify a real person.',
  legacy_unpublished: 'This older draft is still private. Open it to edit and publish it.',
  link: 'Remove the external link. You can explain the idea in your own words.',
  clarity: 'Add enough detail for others to understand the study question or idea.',
  review_expired: 'The review window ended and the original text was removed.',
  removed: 'This was taken out of the community.',
}
