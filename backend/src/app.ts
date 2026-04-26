import express, { Application, Request, Response } from 'express'
import cors from 'cors'
import compression from 'compression'
import 'express-async-errors'
import path from 'path'
import fs from 'fs'
import { env } from './config/env'
import { errorHandler } from './middleware/errorHandler'
import { httpLogger } from './middleware/logger'
import { systemRouter } from './modules/system'

// 导入业务模块
import authRouter from './modules/auth'
import usersRouter from './modules/users'
import materialsRouter from './modules/materials'
import ordersRouter from './modules/orders'

export const createApp = (): Application => {
  const app = express()

  // HTTP request logging
  app.use(httpLogger)

  app.use(
    cors({
      origin: env.CORS_ORIGIN === '*' ? '*' : env.CORS_ORIGIN,
      credentials: env.CORS_ORIGIN !== '*',
    })
  )

  // Body parsing and compression
  app.use(express.json())
  app.use(express.urlencoded({ extended: true }))
  app.use(compression())

  // 源代码下载接口（无需认证）
  app.get('/api/download-source', (req: Request, res: Response) => {
    const zipPath = '/tmp/order-management-system.zip'
    try {
      if (!fs.existsSync(zipPath)) {
        res.status(404).json({ error: 'File not found' })
        return
      }
      res.setHeader('Content-Type', 'application/zip')
      res.setHeader('Content-Disposition', 'attachment; filename=order-management-system.zip')
      const fileStream = fs.createReadStream(zipPath)
      fileStream.pipe(res)
    } catch (err) {
      console.error('Download error:', err)
      res.status(500).json({ error: 'Download failed' })
    }
  })

  // API routes - System & Health
  app.use(env.API_PREFIX, systemRouter)

  // 业务模块路由
  app.use(`${env.API_PREFIX}/auth`, authRouter)
  app.use(`${env.API_PREFIX}/users`, usersRouter)
  app.use(`${env.API_PREFIX}/materials`, materialsRouter)
  app.use(`${env.API_PREFIX}/orders`, ordersRouter)

  // Error handling
  app.use(errorHandler)

  return app
}
