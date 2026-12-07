import type { Server } from 'node:http'
import { type WebSocket, WebSocketServer } from 'ws'

const subscribers = new Map<string, Set<WebSocket>>()

export function attachDeliveryWebSocket(server: Server): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true })

  server.on('upgrade', (req, socket, head) => {
    const url = req.url ?? ''
    const match = url.match(/^\/ws\/delivery\/([^/?]+)/)
    if (!match) {
      socket.destroy()
      return
    }
    const deliveryId = decodeURIComponent(match[1])
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, deliveryId)
    })
  })

  wss.on('connection', (ws: WebSocket, deliveryId: string) => {
    if (!subscribers.has(deliveryId)) {
      subscribers.set(deliveryId, new Set())
    }
    subscribers.get(deliveryId)!.add(ws)

    ws.send(JSON.stringify({ type: 'connected', deliveryId }))

    ws.on('close', () => {
      const group = subscribers.get(deliveryId)
      if (!group) return
      group.delete(ws)
      if (group.size === 0) subscribers.delete(deliveryId)
    })
  })

  return wss
}

export function broadcastDeliveryUpdate(deliveryId: string, payload: Record<string, unknown>): void {
  const group = subscribers.get(deliveryId)
  if (!group || group.size === 0) return

  const message = JSON.stringify({ type: 'delivery_update', deliveryId, ...payload })
  for (const client of group) {
    if (client.readyState === client.OPEN) {
      client.send(message)
    }
  }
}
