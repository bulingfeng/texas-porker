import { createHealthApp } from './app'

async function main() {
  const app = await createHealthApp()
  const port = Number(process.env.PORT || 3000)
  await app.listen(port, '0.0.0.0')
  console.log('Poker API listening on port', port)
}
main().catch(error => {
  console.error(error)
  process.exit(1)
})
