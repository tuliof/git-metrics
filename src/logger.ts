type Level = 'debug' | 'info' | 'warn' | 'error'

export class Logger {
  constructor(private level: Level) {}

  private order: Record<Level, number> = {
    debug: 10,
    info: 20,
    warn: 30,
    error: 40,
  }

  private enabled(l: Level) {
    return this.order[l] >= this.order[this.level]
  }

  debug(msg: string, meta?: any) {
    if (this.enabled('debug')) console.debug(this.format('DEBUG', msg, meta))
  }
  info(msg: string, meta?: any) {
    if (this.enabled('info')) console.info(this.format('INFO', msg, meta))
  }
  warn(msg: string, meta?: any) {
    if (this.enabled('warn')) console.warn(this.format('WARN', msg, meta))
  }
  error(msg: string, meta?: any) {
    if (this.enabled('error')) console.error(this.format('ERROR', msg, meta))
  }

  private format(level: string, msg: string, meta?: any) {
    const base = `[${new Date().toISOString()}] ${level} ${msg}`
    if (!meta) return base
    try {
      return `${base} ${JSON.stringify(meta)}`
    } catch {
      return base
    }
  }
}
