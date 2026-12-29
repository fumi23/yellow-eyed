const dayOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
export type DayOfWeek = (typeof dayOfWeek)[number]
/** 繰り返す曜日、または繰り返しの間隔 (秒)。0 は繰り返さない */
type Schedule = DayOfWeek[] | number

const MIN_INTERVAL = 60
const MAX_INTERVAL = 31536000

const maskOf = (day: DayOfWeek) => 1 << (7 - dayOfWeek.indexOf(day))

const Schedule = {
  parse(code: string): Schedule {
    if (/^w[0-9a-f]{2}$/i.test(code)) {
      const flags = Number.parseInt(code.substring(1), 16)
      return dayOfWeek.filter(day => flags & maskOf(day))
    }
    if (/^\d+$/.test(code)) {
      return Number(code)
    }
    throw new Error(`Invalid schedule: ${code}`)
  },
  stringify(schedule: Schedule): string {
    if (typeof schedule === 'number') {
      const valid =
        schedule === 0 ||
        (Number.isInteger(schedule) && schedule >= MIN_INTERVAL && schedule <= MAX_INTERVAL)
      if (!valid) throw new RangeError(`Invalid interval: ${schedule}`)
      return schedule.toString()
    }
    const invalid = schedule.find(day => !dayOfWeek.includes(day))
    if (invalid !== undefined) throw new RangeError(`Invalid day of week: ${invalid}`)
    const flags = schedule.reduce((flags, day) => flags | maskOf(day), 0)
    return `w${flags.toString(16).padStart(2, '0')}`
  }
}

export default Schedule
