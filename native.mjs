import { once } from 'node:events'
import { accessSync, chmodSync, lstatSync, mkdirSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { isIPv4 } from 'node:net'
import { networkInterfaces } from 'node:os'
import { join, resolve } from 'node:path'
import { createRoomServer } from './frontend/room-service.js'
import { createApp } from './server/app.ts'
import { Store } from './server/store.ts'

const lan = process.env.LAN_IP
const requested = process.env.PORT ?? '8080'
if (!/^\d+$/.test(requested) || Number(requested) > 65535)
  throw Error('PORT must be an integer from 0 to 65535')
if (lan) {
  const local = Object.values(networkInterfaces()).flat()
    .some(entry => !entry.internal && entry.address === lan)
  if (!isIPv4(lan) || !/^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)/.test(lan) || !local)
    throw Error('LAN_IP must be a private IPv4 address assigned to this machine')
}

try {
  accessSync(join(import.meta.dirname, 'frontend/dist/index.html'))
} catch {
  throw Error('Run npm run build before npm start')
}

process.umask(0o077)
const data = resolve(process.env.NATIVE_DATA || join(import.meta.dirname, 'native-data'))
const accounts = join(data, 'accounts')
const poker = join(data, 'poker.sqlite')
process.env.POCKETLAB_DATA = accounts
// Validate the entire directory before changing permissions. A mistaken
// NATIVE_DATA=. must not chmod the checkout, a home directory or symlinks.
const files = []
function validateDirectory(dir, allowed) {
  const stat = lstatSync(dir, { throwIfNoEntry: false })
  if (!stat) return
  if (!stat.isDirectory()) throw Error('NATIVE_DATA must be a dedicated directory')
  for (const name of readdirSync(dir)) {
    if (name === ".DS_Store" || name === "desktop.ini") continue
    if (dir === data && name === 'accounts') continue
    const file = join(dir, name)
    const info = lstatSync(file)
    if (!allowed.test(name) || !info.isFile() || info.nlink !== 1)
      throw Error('NATIVE_DATA must be empty or contain only PocketLab data')
    files.push(file)
  }
}
validateDirectory(data, /^poker\.sqlite(?:-wal|-shm|-journal)?$/)
validateDirectory(accounts, /^(admin-password|model\.key|data\.json|accounts\.sqlite(?:-wal|-shm|-journal|\.v02-\d+)?)$/)
for (const dir of [data, accounts]) {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  chmodSync(dir, 0o700)
}
for (const file of files) chmodSync(file, 0o600)

const app = await createApp(new Store(poker))
await app.init()
const legacy = app.getHttpServer()
const publicApi = /^\/api\/(me|register|login|model-status|guest|leave|events)$/
const legacyApi = /^\/api\/(health|guests|rooms(?:\/\d{6}(?:\/join)?)?)$/
const loopback = '127.0.0.1'
const allowed = new Set()
let rooms

// Route by the socket listener first. Host and Origin never grant local access.
async function listen(address, port) {
  const local = address === loopback
  const http = createServer()
  const hosts = new Set()
  function target(req, upgrade) {
    const { host, origin } = req.headers
    if (!rooms || !hosts.has(host) || (origin !== undefined && origin !== 'http://' + host)) return
    const path = req.url.split('?')[0]
    if (upgrade) {
      if (path === '/table') return rooms
      if (local && path === '/ws') return legacy
      return
    }
    if (!local && (/^\/(admin|ws)(\/|$)/.test(path) ||
        (path.startsWith('/api/') && !publicApi.test(path)))) return
    return legacyApi.test(path) ? legacy : rooms
  }
  http.on('request', (req, res) => {
    const handler = target(req, false)
    if (!handler) return res.writeHead(403).end()
    handler.emit('request', req, res)
  })
  http.on('upgrade', (req, socket, head) => {
    const handler = target(req, true)
    if (!handler) return socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
    handler.emit('upgrade', req, socket, head)
  })
  http.listen(port, address)
  await once(http, 'listening')
  const actual = http.address().port
  for (const name of local ? [address, 'localhost'] : [address])
    hosts.add(new URL('http://' + name + ':' + actual).host)
  for (const host of hosts) allowed.add(host)
  return actual
}

const port = await listen(loopback, Number(requested))
if (lan) await listen(lan, port)
const base = new URL('http://' + loopback + ':' + port).origin
const inviteBase = lan ? new URL('http://' + lan + ':' + port).origin : ''
rooms = createRoomServer(host => allowed.has(host), inviteBase)
console.log('PocketLab', base, base + '/admin/')
if (lan) console.log('PocketLab LAN', inviteBase)
