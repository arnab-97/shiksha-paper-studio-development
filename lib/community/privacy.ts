const email = /[\p{L}\p{N}.+_%-]+\s*@\s*[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/iu
const link = /(?:https?\s*:\s*\/|www\.|(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+(?:com|org|net|edu|gov|io|me|in|uk|co|info|app|dev|ly|gg)(?![\p{L}\p{N}]))/iu
const contactNumber = /(?:\b(?:call|phone|mobile|whatsapp|contact|telegram)\b|फ़ोन|फोन|मोबाइल|ফোন|মোবাইল)[\s\p{P}]{0,12}(?:[+\d०-९০-৯][\d०-९০-৯ ().-]{7,20}[\d०-९০-৯])/iu
const formattedPhone = /(?:^|[^\d])(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{3,5})[ .-]\d{3,5}[ .-]\d{3,5}(?!\d)|(?:^|[^\d])\+\d(?:[ .()-]?\d){8,14}(?!\d)/u
const directIdentifier = /(?:\b(?:my|our|his|her|their)\s+(?:full\s+name|home\s+address|student\s+id)\s*(?::|\bis\b)|\b\d{1,6}\s+[\p{L}]+(?:\s+[\p{L}]+){0,2}\s+(?:street|road|avenue|lane|drive|boulevard)\b)/iu

export function localPrivacyVerdict(title: string | null, body: string): 'privacy' | 'link' | null {
  const text = `${title ?? ''}\n${body}`.normalize('NFKC').replace(/\p{Cf}/gu, '')
  if (email.test(text) || contactNumber.test(text) || formattedPhone.test(text) || directIdentifier.test(text)) return 'privacy'
  if (link.test(text)) return 'link'
  return null
}
