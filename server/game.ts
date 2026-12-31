import { randomInt, randomUUID } from 'node:crypto'
import solver from 'pokersolver'

export class RuleError extends Error {}
export type Guest = { id: string; nickname: string }
type Player = Guest & { chips: number; bet: number; cards: string[] }
type Stage = 'waiting' | 'preflop' | 'flop' | 'turn' | 'river' | 'finished'
type Result = { reason: 'fold' | 'showdown'; winners: number[]; pot: number; hands: string[] }
export interface Room {
  id: string
  code: string
  version: number
  stage: Stage
  players: Player[]
  deck: string[]
  board: string[]
  pot: number
  turn: number | null
  acted: boolean
  result: Result | null
}

const seat = ({ id, nickname }: Guest): Player => ({ id, nickname, chips: 1000, bet: 0, cards: [] })
export function createRoom(code: string, owner: Guest): Room {
  return {
    id: randomUUID(), code, version: 0, players: [seat(owner)], stage: 'waiting',
    board: [], deck: [], pot: 0, turn: null, acted: false, result: null,
  }
}

export function join(room: Room, guest: Guest) {
  if (room.players.some(p => p.id === guest.id)) return
  if (room.players.length === 2) throw new RuleError('房间已满')
  room.players.push(seat(guest))
  room.version++
}

function shuffledDeck() {
  const cards = [...'23456789TJQKA'].flatMap(rank => [...'cdhs'].map(suit => rank + suit))
  for (let i = cards.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[cards[i], cards[j]] = [cards[j], cards[i]]
  }
  return cards
}

function options(room: Room, me: number) {
  const step = room.stage === 'turn' || room.stage === 'river' ? 20 : 10
  const highest = Math.max(...room.players.map(p => p.bet))
  const player = room.players[me]
  const toCall = highest - player.bet
  const raiseTo = highest + step
  const actions: string[] = []
  if (room.stage === 'waiting' && me === 0 && room.players.length === 2) actions.push('start')
  if (room.turn === me) {
    actions.push('fold')
    if (toCall <= player.chips) actions.push(toCall ? 'call' : 'check')
    if (highest < 4 * step && raiseTo - player.bet <= player.chips) {
      actions.push(highest ? 'raise' : 'bet')
    }
  }
  return { actions, toCall, raiseTo }
}

export function view(room: Room, guestId: string) {
  const me = room.players.findIndex(p => p.id === guestId)
  if (me < 0) throw new RuleError('你不在该房间')
  const { code, version, stage, board, pot, turn, result } = room
  return {
    code, version, stage, board, pot, turn, result, me, ...options(room, me),
    players: room.players.map(({ nickname, chips, bet, cards }, i) => ({
      nickname, chips, bet, cards: me === i || result?.reason === 'showdown' ? cards : [],
    })),
  }
}

function pay(room: Room, index: number, amount: number) {
  const player = room.players[index]
  player.chips -= amount
  player.bet += amount
  room.pot += amount
}

function finish(room: Room, result: Result) {
  for (const i of result.winners) room.players[i].chips += room.pot / result.winners.length
  for (const p of room.players) p.bet = 0
  room.stage = 'finished'
  room.turn = null
  room.result = result
  room.pot = 0
}

const handNames = ['', '高牌', '一对', '两对', '三条', '顺子', '同花', '葫芦', '四条', '同花顺']
function nextStreet(room: Room) {
  if (room.stage === 'river') {
    const hands = room.players.map(p => solver.Hand.solve([...p.cards, ...room.board]))
    const best = solver.Hand.winners(hands)
    const winners = [0, 1].filter(i => best.includes(hands[i]))
    finish(room, { reason: 'showdown', winners, pot: room.pot, hands: hands.map(h => handNames[h.rank]) })
    return
  }
  room.stage = room.stage === 'preflop' ? 'flop' : room.stage === 'flop' ? 'turn' : 'river'
  room.deck.pop() // Burn one card before each street.
  room.board.push(...room.deck.splice(0, room.stage === 'flop' ? 3 : 1))
  room.players.forEach(p => p.bet = 0)
  room.turn = 1
  room.acted = false
}

export function act(room: Room, guestId: string, version: number, action: string) {
  if (version !== room.version) throw new RuleError('牌局已更新，请按最新状态操作')
  const { me, actions, toCall, raiseTo } = view(room, guestId)
  if (!actions.includes(action)) throw new RuleError('当前不能执行此操作')
  room.version++
  if (action === 'start') {
    room.deck = shuffledDeck()
    for (let i = 0; i < 2; i++) {
      for (const index of [1, 0]) room.players[index].cards.push(room.deck.pop()!)
    }
    pay(room, 0, 5)
    pay(room, 1, 10)
    room.stage = 'preflop'
    room.turn = 0
  } else if (action === 'fold') {
    finish(room, { reason: 'fold', winners: [1 - me], pot: room.pot, hands: [] })
  } else {
    const aggressive = action === 'bet' || action === 'raise'
    pay(room, me, aggressive ? raiseTo - room.players[me].bet : toCall)
    // The big blind still has an option after an opening limp.
    if (!aggressive && room.acted) nextStreet(room)
    else {
      room.acted = true
      room.turn = 1 - me
    }
  }
}
