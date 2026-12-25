export const IST_TIME_ZONE = 'Asia/Kolkata'

export function indiaDate(offsetDays = 0, from = new Date()) {
  const shifted = new Date(from.getTime() + offsetDays * 86_400_000)
  return new Intl.DateTimeFormat('en-CA', { timeZone: IST_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(shifted)
}

export function indiaDayIndex(date: string) {
  return Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000)
}

export function shiftDate(date: string, days: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
}

export function formatIndiaDay(date: string) {
  return new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
}
