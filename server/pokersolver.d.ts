declare module 'pokersolver' {
  interface Hand { rank: number }
  const solver: { Hand: { solve(cards: string[]): Hand; winners(hands: Hand[]): Hand[] } }
  export default solver
}
