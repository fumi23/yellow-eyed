const MAX = 4102444800

const Time = {
  parse(timestamp: string): Date {
    if (!/^\d+$/.test(timestamp)) throw new Error(`Invalid timestamp: ${timestamp}`)
    return new Date(Number(timestamp) * 1000)
  },
  /** @param min 許容する最小の UNIX 時刻 (秒) */
  stringify(time: Date, min = 0): string {
    const timestamp = Math.floor(time.getTime() / 1000)
    // Invalid Date は NaN になり、どの比較も成り立たない
    if (!(timestamp >= min && timestamp <= MAX)) {
      throw new RangeError(`Time out of range: ${timestamp}`)
    }
    return timestamp.toString()
  }
}

export default Time
