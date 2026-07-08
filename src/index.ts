import { classifyPR } from './classifier'
import { loadConfig } from './config'
import { GitHubClient } from './github'
import { Logger } from './logger'
import { Metrics } from './metrics'
import { startServer } from './server'

async function main() {
  const config = loadConfig()
  const logger = new Logger(config.logLevel)
  const github = new GitHubClient(config.githubToken, logger)
  const metrics = new Metrics()

  startServer(metrics, logger, config)

  async function refresh() {
    const sinceDate = new Date(Date.now() - config.windowDays * 24 * 3600 * 1000)
    const sinceISO = sinceDate.toISOString()
    logger.info(
      `Starting data collection (since ${sinceISO}) for repos: ${config.repos.join(', ')}`,
    )
    for (const repo of config.repos) {
      try {
        logger.debug(`Fetching repo ${repo}`)
        const repoData = await github.fetchRepoData(repo, sinceISO)
        logger.info(`Repo ${repo} PRs in window: ${repoData.prs.length}`)
        const classified = repoData.prs.map((pr) => classifyPR(pr, config.largePrLoc))
        metrics.update(repo, classified)
        logger.info(`Updated metrics for ${repo}`)
      } catch (e: any) {
        logger.error(`Failed processing ${repo}: ${e.message}`)
      }
    }
    logger.info('Collection cycle complete.')
  }

  // Initial fetch
  await refresh()

  // Periodic refresh
  setInterval(refresh, config.refreshIntervalSeconds * 1000)
}

main().catch((err) => {
  console.error('Fatal startup error', err)
  process.exit(1)
})
