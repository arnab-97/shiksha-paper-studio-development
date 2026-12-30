export const newYearSeasonLabel = 'Jan 1 – Jan 31'

const schoolMonthDay = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  month: 'numeric',
  day: 'numeric',
})

export function isNewYearSeason(date: Date) {
  const parts = schoolMonthDay.formatToParts(date)
  return Number(parts.find(part => part.type === 'month')?.value) === 1
}
