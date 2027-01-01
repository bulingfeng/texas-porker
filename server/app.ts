import 'reflect-metadata'
import { Body, Catch, Controller, Get, Headers, Module, Param, Post, type ArgumentsHost } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { WebSocket, WebSocketServer } from 'ws'
import { act, join, RuleError, view, type Room } from './game'
import { Store } from './store'

@Catch(RuleError)
class RuleFilter {
  catch(error: RuleError, host: ArgumentsHost) {
    host.switchToHttp().getResponse().status(400).json({ message: error.message })
  }
}

// Deployed listeners expose the health probe only. The historical game and
// its anonymous sessions stay disconnected from the invitation-only client.
@Controller('api')
class Health {
  @Get('health')
  health() { return { ok: true } }
}

@Module({ controllers: [Health] })
class HealthModule {}

export function createHealthApp() {
  return NestFactory.create(HealthModule, { logger: ['error', 'warn'] })
}

export async function createApp(store: Store) {
  const sessions = new Map<WebSocket, { code: string; id: string }>()
  const authenticate = (header: string) => store.authenticate(header?.match(/^Bearer (.+)$/)?.[1])
  function sendState(socket: WebSocket, room: Room, id: string) {
    const state = view(room, id)
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'state', state }))
  }
  function broadcast(room: Room) {
    for (const [socket, session] of sessions) {
      if (session.code === room.code) sendState(socket, room, session.id)
    }
  }

  @Controller('api')
  class Api {
    @Get('health')
    health() { return { ok: true } }

    @Post('guests')
    register(@Body() body: { nickname?: string }) {
      return store.register(body?.nickname)
    }

    @Post('rooms')
    async create(@Headers('authorization') header: string) {
      const guest = await authenticate(header)
      return view(await store.create(guest), guest.id)
    }

    @Post('rooms/:code/join')
    async enter(@Headers('authorization') header: string, @Param('code') code: string) {
      const guest = await authenticate(header)
      const room = await store.update(code, r => join(r, guest))
      broadcast(room)
      return view(room, guest.id)
    }

    @Get('rooms/:code')
    async read(@Headers('authorization') header: string, @Param('code') code: string) {
      const guest = await authenticate(header)
      return view(await store.update(code), guest.id)
    }
  }

  @Module({ controllers: [Api] })
  class AppModule {}
  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] })
  app.useGlobalFilters(new RuleFilter())
  const ws = new WebSocketServer({ server: app.getHttpServer(), path: '/ws', maxPayload: 4096 })
  ws.on('connection', socket => {
    const deadline = setTimeout(() => socket.close(1008, 'Authentication required'), 15000)
    socket.on('close', () => {
      clearTimeout(deadline)
      sessions.delete(socket)
    })
    socket.on('error', () => socket.terminate())
    let queue = Promise.resolve()
    socket.on('message', raw => {
      queue = queue.then(async () => {
        const message = JSON.parse(raw.toString())
        const session = sessions.get(socket)
        if (message?.type === 'auth' && !session) {
          const { id } = await store.authenticate(message.token)
          const room = await store.update(message.code)
          if (socket.readyState !== WebSocket.OPEN) return
          sendState(socket, room, id)
          sessions.set(socket, { id, code: room.code })
          clearTimeout(deadline)
        } else if (message?.type === 'action' && session) {
          const room = await store.update(session.code, r => act(r, session.id, message.version, message.action))
          broadcast(room)
        } else throw new RuleError('无效消息或尚未登录')
      }).catch(error => {
        const message = error instanceof RuleError ? error.message : '请求失败，请刷新重试'
        if (!(error instanceof RuleError || error instanceof SyntaxError)) console.error(error)
        if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'error', message }))
      })
    })
  })
  return app
}
