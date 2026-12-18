import { z } from 'zod'
import { defineCollection, defineConfig, fields } from 'v0-cms/config'

export const libraryId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/)
export const libraryCategory = z.enum(['textbooks', 'stories', 'reference', 'classics'])
export const libraryFormat = z.enum(['Online', 'PDF', 'EPUB', 'Scan'])
const status = z.enum(['draft', 'published']).default('draft')
const grade = z.number().int().min(1).max(12)

export const libraryEdition = z.object({
  language: z.string().regex(/^[a-z]{2,3}$/),
  title: z.string().max(220).optional(),
  provider: z.string().min(1).max(80),
  sourceId: z.string().min(1).max(150),
  url: fields.url(),
  format: libraryFormat,
  year: z.number().int().min(1).max(2100).optional(),
  license: z.string().min(1).max(240),
  credit: z.string().min(1).max(600),
  checkedOn: z.iso.date(),
  access: z.literal('full-free-in'),
  readerId: libraryId.optional(),
})

export const libraryWork = z.object({
  title: z.string().min(1).max(220),
  author: z.string().min(1).max(220),
  description: fields.textarea().pipe(z.string().min(1).max(700)),
  category: libraryCategory,
  subject: z.string().min(1).max(70),
  tags: fields.tags().default([]),
  minClass: grade,
  level: z.enum(['early', 'middle', 'advanced']).optional(),
  classLevel: grade.optional(),
  board: z.string().max(70).optional(),
  historical: z.boolean().default(false),
  featured: z.boolean().default(false),
  status,
  aliases: z.array(libraryId).default([]),
  editions: z.array(libraryEdition).min(1).max(30),
})

export const librarySnapshot = z.object({
  version: z.literal(1),
  works: z.array(libraryWork.extend({ id: libraryId, terms: z.array(z.string().min(1).max(1024)).max(1024).optional() })).max(25_000),
})

export default defineConfig({
  collections: {
    'library-books': defineCollection({ label: 'Library books', body: false, schema: libraryWork }),
    'library-readers': defineCollection({
      label: 'In-site reading copies',
      schema: z.object({ title: z.string().min(1), workId: libraryId, status, rights: fields.textarea().pipe(z.string().min(16)) }),
    }),
    'library-overrides': defineCollection({
      label: 'Library overrides',
      body: false,
      schema: z.object({ title: z.string().min(1), workId: libraryId, status, suppress: z.boolean().default(false), featured: z.boolean().default(false) }),
    }),
  },
})
