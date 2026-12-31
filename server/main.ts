import { createApp } from './app'
import { Store } from './store'

async function main() {
  const store = new Store(process.env.SQLITE_PATH || 'data/poker.sqlite')
  const app = await createApp(store)
  const port = Number(process.env.PORT || 3000)
  await app.listen(port, '0.0.0.0')
  console.log('Poker API listening on port', port)
}
main().catch(error => {
  console.error(error)
  process.exit(1)
})
