const schoolMonthDay = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  month: 'numeric',
  day: 'numeric',
})

export function isChristmasSeason(date: Date) {
  const parts = schoolMonthDay.formatToParts(date)
  const month = Number(parts.find(part => part.type === 'month')?.value)
  const day = Number(parts.find(part => part.type === 'day')?.value)

  return (month === 12 && day >= 15) || (month === 1 && day === 1)
}
