import { createApp } from './app'
import { env } from './config/env'
import { query, closePool } from './config/database'
import { logger } from './config/logger'

const startServer = async () => {
  try {
    // Test database connection
    if (env.DATABASE_URL) {
      let connected = false
      for (let i = 0; i < 100 && !connected; i++) {
        try {
          await query('SELECT 1')
          connected = true
        } catch (e) {
          if (i >= 99) {
            throw e
          }
          await new Promise(resolve => setTimeout(resolve, 50))
        }
      }
      console.log('Database connected successfully')
    }

    const app = createApp()

    app.listen(env.PORT, () => {
      // Only show minimal startup info in development
      if (env.NODE_ENV === 'development') {
        console.log(`Server running on http://localhost:${env.PORT}${env.API_PREFIX}`)
      }
    })
  } catch (error) {
    logger.error({ err: error }, 'Failed to start server')
    process.exit(1)
  }
}

// Handle graceful shutdown silently
process.on('SIGTERM', async () => {
  await closePool()
  process.exit(0)
})

process.on('SIGINT', async () => {
  await closePool()
  process.exit(0)
})

startServer()
