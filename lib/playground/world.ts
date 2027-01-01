import { chairPose, clearAt, nearestSlot, slots } from './collision'
import { finishQuiz, playMatch, startMatch } from './games'
import { CHAT_INTERVAL_MS, MAX_PROXIMITY_RADIUS, distance, maskMessage, playerFromProfile, savedCompanion, spawn, type Action, type CampusGroup, type ChatMessage, type Match, type Player, type Profile, type Snapshot } from './types'

type RequestRow = { from: string; to: string }
type Message = ChatMessage & { recipients: string[] }
export type World = { players: Player[]; groups: CampusGroup[]; requests: RequestRow[]; friends: RequestRow[]; mutes: RequestRow[]; reports: (RequestRow & { at: number })[]; messages: Message[]; matches: Match[]; chatAt: Record<string, number> }
export const newWorld = (): World => ({ players: [], groups: [], requests: [], friends: [], mutes: [], reports: [], messages: [], matches: [], chatAt: {} })
export class WorldError extends Error {}
const pair = (rows: RequestRow[], from: string, to: string) => rows.some(row => row.from === from && row.to === to)
const isFriend = (world: World, a: string, b: string) => pair(world.friends, a, b) || pair(world.friends, b, a)
const online = (player: Player, now: number) => now - player.updatedAt < 18_000
const names = (roster: Pick<Profile, 'userId' | 'displayName'>[], id: string) => roster.find(person => person.userId === id)?.displayName ?? 'Classmate'

function removeSeat(group: CampusGroup, player: Player | undefined, id: string, removeMember: boolean) {
  if (removeMember) group.members = group.members.filter(member => member.id !== id)
  else { const member = group.members.find(member => member.id === id); if (member) member.seat = null }
  if (player?.seatedGroupId === group.id) { player.seatedGroupId = null; player.animState = 'idle'; player.position[1] = 0 }
}
function seat(group: CampusGroup, player: Player) {
  const member = group.members.find(person => person.id === player.userId)
  if (!member) throw new WorldError('Only approved members can sit here.')
  const available = Array.from({ length: group.seats }, (_, i) => i).find(i => !group.members.some(person => person.seat === i))
  if (member.seat === null && available === undefined) throw new WorldError('All chairs are occupied.')
  member.seat ??= available ?? 0
  Object.assign(player, chairPose(group, member.seat), { seatedGroupId: group.id, animState: 'sit' })
}

export function mutate(world: World, profile: Profile, roster: Pick<Profile, 'userId' | 'displayName'>[], action: Action | null, now: number, uid: () => string, demo = false) {
  const me = profile.userId
  let player = world.players.find(person => person.userId === me)
  if (!player || !online(player, now)) {
    world.groups.forEach(group => removeSeat(group, player, me, false))
    if (player) Object.assign(player, playerFromProfile(profile))
    else { player = playerFromProfile(profile); world.players.push(player) }
  }
  const oldTime = player.updatedAt
  Object.assign(player, profile, { updatedAt: now })
  if (!action) return
  const group = 'groupId' in action ? world.groups.find(item => item.id === action.groupId) : undefined
  const target = 'target' in action && action.target !== null ? roster.find(person => person.userId === action.target && person.userId !== me) : undefined
  const peer = target ? world.players.find(person => person.userId === target.userId && online(person, now)) : undefined
  switch (action.kind) {
    case 'move': {
      if (player.seatedGroupId) return
      const [x, y, z] = action.position
      if (!clearAt(x, z, world.groups) || y < 0 || y > 1.5 || action.animState === 'sit') return
      const max = 1.1 + Math.min(Math.max(0, now - oldTime), 2_000) * .008
      if (!demo && Math.hypot(player.position[0] - x, player.position[2] - z) > max) return
      Object.assign(player, { position: action.position, rotationY: action.rotationY, animState: action.animState })
      return
    }
    case 'chat': {
      if (now - (world.chatAt[me] ?? 0) < CHAT_INTERVAL_MS) throw new WorldError('Wait a moment before sending another message.')
      const body = maskMessage(action.text.trim())
      if (!body || body.length > 200) throw new WorldError('Enter a message up to 200 characters.')
      const recipients = action.groupId
        ? group?.members.some(member => member.id === me) ? group.members.map(member => member.id) : null
        : [me, ...world.players.filter(person => person.userId !== me && online(person, now) && distance(person.position, player.position) <= MAX_PROXIMITY_RADIUS && !pair(world.mutes, me, person.userId) && !pair(world.mutes, person.userId, me)).map(person => person.userId)]
      if (!recipients || (recipients.length === 1 && !action.groupId)) throw new WorldError('Move within 8 m of another player to chat.')
      world.chatAt[me] = now
      world.messages = world.messages.filter(message => now - message.sentAt < 3_600_000).slice(0, 239)
      world.messages.unshift({ id: uid(), senderId: me, name: profile.displayName, body, sentAt: now, groupId: action.groupId, recipients })
      return
    }
    case 'createGroup': {
      if (world.groups.some(item => item.adminId === me)) throw new WorldError('You already host a table. Open My group to manage or disband it.')
      if (world.groups.some(item => item.members.some(member => member.id === me))) throw new WorldError('Leave your current group first.')
      const slot = nearestSlot(player.position, world.groups, action.seats)
      if (slot === undefined) throw new WorldError('There are no open courtyard tables.')
      const created = { id: uid(), adminId: me, name: maskMessage(action.name), topic: maskMessage(action.topic), seats: action.seats, slot, members: [{ id: me, name: profile.displayName, seat: null }], requests: [], requested: false }
      world.groups.push(created)
      seat(created, player)
      return
    }
    case 'requestGroup': {
      if (!group) throw new WorldError('This table is no longer available.')
      if (!action.fromDrawer && distance(player.position, slots[group.slot]) > 5) throw new WorldError('Walk within 5 m of the table.')
      if (group.members.length >= group.seats) throw new WorldError('This table is full.')
      if (world.groups.some(item => item.members.some(member => member.id === me))) throw new WorldError('Leave your current group first.')
      if (!group.requests.some(person => person.id === me)) group.requests.push({ id: me, name: profile.displayName })
      return
    }
    case 'approveGroup': case 'declineGroup': {
      if (!group || group.adminId !== me || !target || !group.requests.some(person => person.id === target.userId)) throw new WorldError('This join request is not available.')
      if (action.kind === 'approveGroup') {
        if (group.members.length >= group.seats || world.groups.some(item => item.members.some(member => member.id === target.userId))) throw new WorldError('This student cannot join the table now.')
        const chair = Array.from({ length: group.seats }, (_, i) => i).find(i => !group.members.some(member => member.seat === i))
        if (chair === undefined) throw new WorldError('There are no open chairs at this table.')
        group.members.push({ id: target.userId, name: target.displayName, seat: chair })
        if (peer && distance(peer.position, slots[group.slot]) <= 6) seat(group, peer)
      }
      group.requests = group.requests.filter(person => person.id !== target.userId)
      return
    }
    case 'seat': {
      if (!group || distance(player.position, slots[group.slot]) > 5) throw new WorldError('Walk closer to your table.')
      seat(group, player); return
    }
    case 'stand': {
      if (!group?.members.some(member => member.id === me)) throw new WorldError('You are not a member of this group.')
      removeSeat(group, player, me, false); return
    }
    case 'kick': {
      if (!group || !target || group.adminId !== me) throw new WorldError('Only the group admin can remove members.')
      removeSeat(group, world.players.find(person => person.userId === target.userId), target.userId, true); return
    }
    case 'leaveGroup': {
      if (!group || group.adminId === me || !group.members.some(member => member.id === me)) throw new WorldError('You cannot leave this table.')
      removeSeat(group, player, me, true); return
    }
    case 'disbandGroup': {
      if (!group || group.adminId !== me) throw new WorldError('Only the group admin can disband the group.')
      for (const member of [...group.members]) removeSeat(group, world.players.find(person => person.userId === member.id), member.id, true)
      world.groups = world.groups.filter(item => item.id !== group.id); return
    }
    case 'friendRequest': {
      if (!target || isFriend(world, me, target.userId) || pair(world.requests, target.userId, me)) throw new WorldError('This request is not available.')
      if (!pair(world.requests, me, target.userId)) world.requests.push({ from: me, to: target.userId })
      return
    }
    case 'friendAccept': case 'friendDecline': {
      if (!target || !pair(world.requests, target.userId, me)) throw new WorldError('This request is no longer available.')
      world.requests = world.requests.filter(row => row.from !== target.userId || row.to !== me)
      if (action.kind === 'friendAccept') world.friends.push({ from: me, to: target.userId })
      return
    }
    case 'mute': {
      if (!target) throw new WorldError('Player unavailable.')
      world.mutes = pair(world.mutes, me, target.userId) ? world.mutes.filter(row => row.from !== me || row.to !== target.userId) : [...world.mutes, { from: me, to: target.userId }]
      return
    }
    case 'report': {
      if (!target) throw new WorldError('Player unavailable.')
      if (world.reports.some(row => row.from === me && now - row.at < 60_000)) throw new WorldError('Please wait before sending another report.')
      world.reports = world.reports.filter(row => now - row.at < 30 * 86_400_000).slice(-999)
      world.reports.push({ from: me, to: target.userId, at: now }); return
    }
    case 'createMatch': {
      if (action.target && (!peer || !target || !isFriend(world, me, target.userId))) throw new WorldError('Invite a friend who is in the playground.')
      if (world.matches.some(match => match.status !== 'done' && (match.host === me || match.guest === me))) throw new WorldError('Finish or leave your current match first.')
      for (let attempt = 0; attempt < 5; attempt++) {
        const id = uid()
        const code = Number.parseInt(id.replaceAll('-', '').slice(0, 12), 16).toString(36).padStart(6, '0').slice(-6).toUpperCase()
        if (world.matches.some(match => match.code === code)) continue
        world.matches = world.matches.filter(match => match.host !== me && match.guest !== me)
        world.matches.push({ id, kind: action.game, host: me, guest: null, invited: target?.userId ?? null, code, board: Array(9).fill(0), turns: 0, status: 'waiting', winner: null, scores: [0, 0], progress: [0, 0], deadline: now + 180_000, streak: 0 })
        return
      }
      throw new WorldError('Could not find an unused room code. Try hosting again.')
    }
    case 'inviteMatch': {
      const match = world.matches.find(item => item.id === action.matchId && item.host === me && item.status === 'waiting')
      if (!match) throw new WorldError('Only the host of a waiting room can send an invitation.')
      if (!peer || !target || !isFriend(world, me, target.userId)) throw new WorldError('Invite a friend who is in the playground.')
      match.invited = target.userId
      return
    }
    case 'joinMatch': {
      const index = world.matches.findIndex(match => match.code === action.code && match.status === 'waiting' && match.deadline > now && match.host !== me && (!match.invited || match.invited === me))
      if (index < 0 || world.matches.some(match => match.status !== 'done' && (match.host === me || match.guest === me))) throw new WorldError('This room is unavailable or you already have a match.')
      world.matches[index] = startMatch(world.matches[index], me, now); return
    }
    case 'playMatch': case 'rematch': case 'leaveMatch': {
      const index = world.matches.findIndex(match => match.id === action.matchId && (match.host === me || match.guest === me))
      if (index < 0) throw new WorldError('This match is not available.')
      const match = world.matches[index]
      if (action.kind === 'leaveMatch') { world.matches.splice(index, 1); return }
      if (action.kind === 'rematch') {
        if (match.status !== 'done' || !match.guest) throw new WorldError('This match is not finished.')
        world.matches[index] = startMatch({ ...match, streak: match.winner ? match.streak + 1 : 0 }, match.guest, now)
      } else if (action.kind === 'playMatch') {
        const next = playMatch(match, me, action.value, now)
        if (next === match) throw new WorldError('This move is not available.')
        world.matches[index] = next
      }
    }
  }
}

export function maintain(world: World, now: number) {
  for (const player of world.players) if (!online(player, now)) world.groups.forEach(group => removeSeat(group, player, player.userId, false))
  world.players = world.players.filter(player => now - player.updatedAt < 60_000)
  world.matches = world.matches.filter(match => now - match.deadline < 600_000 && !(match.status === 'waiting' && match.deadline <= now)).map(match => match.kind === 'quiz' && match.status === 'active' && now >= match.deadline ? finishQuiz(match) : match)
}

export function snapshot(world: World, roster: Pick<Profile, 'userId' | 'displayName'>[], me: string, now: number): Snapshot {
  const rosterIds = new Set(roster.map(person => person.userId))
  const visible = world.players.filter(player => rosterIds.has(player.userId) && online(player, now))
  const player = visible.find(person => person.userId === me)
  return {
    players: visible.map(({ userId, displayName, gender, level, position, rotationY, animState, seatedGroupId, updatedAt, petType, petNickname }) => ({
      userId, displayName, gender, level, position, rotationY, animState, seatedGroupId, updatedAt,
      ...savedCompanion(petType, petNickname),
    })),
    contacts: roster.filter(person => person.userId !== me).map(person => ({ id: person.userId, name: names(roster, person.userId), online: visible.some(peer => peer.userId === person.userId), muted: pair(world.mutes, me, person.userId), relationship: isFriend(world, me, person.userId) ? 'friend' : pair(world.requests, person.userId, me) ? 'incoming' : pair(world.requests, me, person.userId) ? 'outgoing' : 'classmate' })),
    groups: world.groups.map(group => ({ ...group, members: group.members.map(member => ({ ...member })), requested: group.requests.some(request => request.id === me), requests: group.adminId === me ? group.requests : [] })),
    messages: world.messages.filter(message => message.recipients.includes(me) && !pair(world.mutes, me, message.senderId) && (message.groupId ? world.groups.some(group => group.id === message.groupId && group.members.some(member => member.id === me)) : message.senderId === me || (player && visible.some(person => person.userId === message.senderId && distance(person.position, player.position) <= MAX_PROXIMITY_RADIUS)))).slice(0, 48).map(({ recipients: _recipients, ...message }) => message),
    matches: world.matches.filter(match => match.host === me || match.guest === me || (match.invited === me && match.status === 'waiting')),
  }
}

export const returnToSpawn = (player: Player) => { player.position = [...spawn]; player.seatedGroupId = null; player.animState = 'idle' }
