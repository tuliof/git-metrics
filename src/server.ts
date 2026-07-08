import type { AppConfig } from './config'
import type { Logger } from './logger'
import type { Metrics } from './metrics'

export function startServer(metrics: Metrics, logger: Logger, config: AppConfig) {
  const server = Bun.serve({
    port: config.port,
    fetch: async (req: Request) => {
      const url = new URL(req.url)
      if (url.pathname === '/metrics') {
        return new Response(await metrics.registry.metrics(), {
          headers: { 'Content-Type': 'text/plain; version=0.0.4' },
        })
      }
      if (url.pathname === '/health') {
        return new Response(JSON.stringify({ status: 'ok', ts: new Date().toISOString() }), {
          headers: { 'Content-Type': 'application/json' },
        })
      }
      return new Response('Not Found', { status: 404 })
    },
  })
  logger.info(`Server started on port ${config.port}`)
  return server
}
