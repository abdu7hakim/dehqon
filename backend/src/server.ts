import http from 'node:http'
import { createApp } from './app.js'
import { env } from './config/env.js'
import { closeDb, getDb } from './db/database.js'
import { attachDeliveryWebSocket } from './modules/logistics/ws.js'

// Initialize SQLite database and schema on startup
getDb()

const app = createApp()
const server = http.createServer(app)
attachDeliveryWebSocket(server)

server.listen(env.PORT, () => {
  console.info(`Dehqon AI backend listening on http://localhost:${env.PORT}`)
})

function shutdown(signal: string) {
  console.info(`Received ${signal}, shutting down...`)
  server.close(() => {
    closeDb()
    process.exit(0)
  })
}

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
