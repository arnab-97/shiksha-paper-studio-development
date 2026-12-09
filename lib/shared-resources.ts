export const SHARED_RESOURCE_BUCKET = 'school-textbooks'
export const MAX_SHARED_FILE_BYTES = 25 * 1024 * 1024
export const MAX_SHARED_FILES = 20
export const MAX_SHARED_RECIPIENTS = 500
export const SHARED_URL_SECONDS = 60 * 60

export const SHARED_FILE_EXTENSIONS: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

export const SHARED_FILE_ACCEPT = Object.keys(SHARED_FILE_EXTENSIONS).join(',')

export function isSharedFileType(type: string) {
  return Object.keys(SHARED_FILE_EXTENSIONS).includes(type)
}

export function isImageType(type: string) {
  return type.startsWith('image/')
}

export function sharedFolder(ownerId: string, resourceId: string) {
  return `${ownerId}/shared-resources/${resourceId}`
}

export function sharedObjectName(fileId: string, type: string) {
  return `${fileId}.${SHARED_FILE_EXTENSIONS[type]}`
}

export function sharedObjectPath(ownerId: string, resourceId: string, fileId: string, type: string) {
  return `${sharedFolder(ownerId, resourceId)}/${sharedObjectName(fileId, type)}`
}

export function cleanFileName(raw: string) {
  const baseName = raw.split(/[\\/]/).pop() ?? ''
  return baseName.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 200)
}
