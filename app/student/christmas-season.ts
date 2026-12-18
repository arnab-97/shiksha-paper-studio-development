const decemberStart = 15
const januaryEnd = 1

export const christmasSeasonLabel = `Dec ${decemberStart} – Jan ${januaryEnd}`

const schoolMonthDay = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  month: 'numeric',
  day: 'numeric',
})

export function isChristmasSeason(date: Date) {
  const parts = schoolMonthDay.formatToParts(date)
  const month = Number(parts.find(part => part.type === 'month')?.value)
  const day = Number(parts.find(part => part.type === 'day')?.value)

  return (month === 12 && day >= decemberStart) || (month === 1 && day <= januaryEnd)
}
