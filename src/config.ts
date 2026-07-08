export interface AppConfig {
  githubToken: string
  repos: string[]
  windowDays: number
  largePrLoc: number
  refreshIntervalSeconds: number
  port: number
  logLevel: 'debug' | 'info' | 'warn' | 'error'
}

export function loadConfig(): AppConfig {
  const {
    GITHUB_TOKEN,
    REPOS,
    WINDOW_DAYS = '30',
    LARGE_PR_LOC = '300',
    REFRESH_INTERVAL_SECONDS = '900',
    PORT = '8080',
    LOG_LEVEL = 'info',
  } = process.env

  if (!GITHUB_TOKEN) throw new Error('GITHUB_TOKEN is required')
  if (!REPOS) throw new Error('REPOS is required (comma-separated)')

  return {
    githubToken: GITHUB_TOKEN.trim(),
    repos: REPOS.split(',')
      .map((r) => r.trim())
      .filter(Boolean),
    windowDays: parseInt(WINDOW_DAYS, 10),
    largePrLoc: parseInt(LARGE_PR_LOC, 10),
    refreshIntervalSeconds: parseInt(REFRESH_INTERVAL_SECONDS, 10),
    port: parseInt(PORT, 10),
    logLevel: LOG_LEVEL as AppConfig['logLevel'],
  }
}
