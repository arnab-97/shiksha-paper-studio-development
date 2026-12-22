import type { StoryDocument } from '@/lib/storybook-schema'

export const communityImageLimit = 2 * 1024 * 1024
export type Presentation = { document?: StoryDocument | null; image?: { revisionId: string; alt: string } | null }

export const subjects = ['Math', 'Science', 'Languages', 'Social studies', 'Other'] as const
export const postKinds = ['Question', 'Study idea', 'Study tip'] as const
export type Subject = typeof subjects[number]
export type PostKind = typeof postKinds[number]
export type Role = 'student' | 'teacher'
export type Member = { cacheKey: string; alias: string; role: Role; moderator: boolean; safeguarding: boolean; retryAt: string | null }
export type Post = Presentation & {
  id: string; depth: 0 | 1 | 2; title: string | null; body: string; subject: Subject | null; kind: PostKind | null;
  alias: string; role: Role; publishedAt: string; likes: number; liked: boolean; responses: number
}
export type Submission = Presentation & {
  id: string; depth: 0 | 1 | 2; title: string | null; body: string | null; subject: Subject | null; kind: PostKind | null;
  status: 'checking' | 'review' | 'changes' | 'published' | 'removed'; reason: string | null; editable: boolean; threadId: string | null; createdAt: string
}
export type Review = Presentation & { id?: string; revisionId: string; title: string | null; body: string | null; parentBody?: string | null; reason: string; own: boolean; createdAt: string }
export type Notice = { id: string; thread_id: string; created_at: string; read_at: string | null; kind: 'community'; title: string }
export type Draft = { title: string; body: string; subject: Subject; kind: PostKind; document?: StoryDocument }
export type Listing<T> = { rows: T[]; target?: Post; retryAt?: string | null }
export const reportReasons = { privacy: 'Personal details', bullying: 'Bullying or unkind language', unsafe: 'Safety concern', off_topic: 'Not about schoolwork', other: 'Something else' }
export const feedback: Record<string, string> = {
  privacy: 'Remove names, contact details, addresses, or other information that identifies a real person.',
  privacy_uncertain: 'A teacher needs to check whether this contains personal information.',
  link: 'Remove the external link. You can explain the idea in your own words.',
  bullying: 'Use respectful language. Focus on the schoolwork, not the person.',
  unsafe: 'A safety concern was identified. Ask a trusted adult if you need help.',
  off_topic: 'Keep your submission about schoolwork or how to study.',
  clarity: 'Add enough detail for others to understand the study question or idea.',
  uncertain: 'A teacher will check whether this is suitable for the community.',
  ai_unavailable: 'Automatic screening is unavailable. A teacher will check this privately.',
  unavailable: 'The author or the discussion is no longer available.',
  review_expired: 'The review window ended and the original text was removed.',
  removed: 'This was taken out of the community.',
}
