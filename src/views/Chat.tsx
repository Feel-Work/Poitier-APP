// Onglet Chat — Messages, Groupes & Sondages — Stade Poitevin Rugby (2026-2027)
// Stockage direct Supabase (spr_chat_channels, spr_chat_messages, spr_chat_polls).

import { useEffect, useMemo, useRef, useState } from 'react'
import { Avatar, DemoBadge, DemoWarningBanner, Icon, Sheet } from '../components/ui'
import { fmtDateShort, TEAM_SHORT } from '../constants'
import { EQUIPES_SEED, STAFF_SEED } from '../lib/seed'
import {
  createChatChannel,
  createChatPoll,
  deleteChatMessage,
  deleteChatPoll,
  sendChatMessage,
  toggleCloseChatPoll,
  toggleMessageReaction,
  useApp,
  voteChatPoll
} from '../store'
import type { ChatChannel, ChatMessage, ChatPoll, LigneRugby, TeamScope } from '../types'

const QUICK_REACTIONS = ['👍', '💪', '🔥']

function fmtTime(iso: string): string {
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return ''
  return dt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
}

function fmtDayHeader(iso: string): string {
  const d = new Date(iso)
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  if (d.toDateString() === today.toDateString()) return 'Aujourd’hui'
  if (d.toDateString() === yesterday.toDateString()) return 'Hier'
  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
}

export default function Chat() {
  const { chatChannels, chatMessages, chatPolls, players, teamScope, authEmail } = useApp()
  const currentUser = authEmail || 'Staff SPR'

  const [selectedId, setSelectedId] = useState<string | null>(() => chatChannels[0]?.id ?? null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [newModal, setNewModal] = useState<null | 'group' | 'direct'>(null)
  const [pollModal, setPollModal] = useState(false)
  const [membersModal, setMembersModal] = useState(false)

  // Filtrage léger : met en avant le groupe de l'équipe sélectionnée en haut, garde tous les groupes accessibles
  const sortedChannels = useMemo(() => {
    const q = search.trim().toLowerCase()
    return [...chatChannels]
      .filter(c => !q || c.nom.toLowerCase().includes(q))
      .sort((a, b) => {
        if (teamScope !== 'all') {
          const aMatch = a.equipeId === teamScope ? 1 : 0
          const bMatch = b.equipeId === teamScope ? 1 : 0
          if (aMatch !== bMatch) return bMatch - aMatch
        }
        return b.lastAt.localeCompare(a.lastAt)
      })
  }, [chatChannels, search, teamScope])

  const activeChannel =
    chatChannels.find(c => c.id === selectedId) ?? sortedChannels[0] ?? null

  const openChannel = (id: string) => {
    setSelectedId(id)
    setMobileOpen(true)
  }

  const hasDemoChat = chatChannels.some(c => c.isDemo)

  return (
    <div className="stack" style={{ gap: 18 }}>
      <div className="stack" style={{ gap: 18 }} data-tour="chat-overview" data-tour-id="chat-overview">
      <div className="page-header">
        <div>
          <p className="eyebrow">Messagerie staff &amp; joueurs · Saison 2026-2027</p>
          <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
            <h1 className="page-title">Chat</h1>
            {hasDemoChat && <DemoBadge label="DONNÉES DÉMO" />}
          </div>
        </div>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button type="button" className="btn sm ghost" onClick={() => setNewModal('direct')}>
            <Icon name="message" size={14} />
            Message direct
          </button>
          <button
            type="button"
            className="btn sm primary"
            data-tour="chat-new-group-btn"
            data-tour-id="chat-new-group-btn"
            onClick={() => setNewModal('group')}
          >
            <Icon name="plus" size={14} />
            Nouveau groupe
          </button>
        </div>
      </div>

      <div className={`chat-split${mobileOpen ? ' mobile-thread' : ''}`}>
        {/* Panneau gauche : liste des conversations */}
        <aside className="chat-inbox card" aria-label="Conversations">
          <div className="search-box" style={{ background: 'var(--surface-elevated)', minHeight: 38 }}>
            <Icon name="search" size={15} />
            <input
              type="search"
              placeholder="Chercher un groupe ou contact…"
              aria-label="Chercher une conversation"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          <div className="chat-list">
            {sortedChannels.map(ch => {
              const msgs = chatMessages.filter(m => m.channelId === ch.id)
              const polls = chatPolls.filter(p => p.channelId === ch.id)
              const lastMsg = msgs[msgs.length - 1]
              const openPollsCount = polls.filter(p => !p.closed).length
              const isSelected = activeChannel?.id === ch.id
              const memberTotal = ch.memberPlayerIds.length + ch.memberStaffNames.length

              return (
                <button
                  key={ch.id}
                  type="button"
                  className={`chat-conv-row${isSelected ? ' active' : ''}`}
                  onClick={() => openChannel(ch.id)}
                >
                  <span className={`chat-conv-ic kind-${ch.kind}`} aria-hidden="true">
                    {ch.kind === 'direct'
                      ? ch.nom.slice(0, 1).toUpperCase()
                      : ch.kind === 'staff'
                      ? 'S'
                      : '#'}
                  </span>
                  <span className="chat-conv-main">
                    <span className="row-between" style={{ gap: 6, flexWrap: 'nowrap' }}>
                      <b className="chat-conv-title">{ch.nom}</b>
                      <small className="muted num" style={{ flexShrink: 0, fontSize: 11 }}>
                        {fmtTime(ch.lastAt)}
                      </small>
                    </span>
                    <span className="chat-conv-preview">
                      {lastMsg
                        ? `${lastMsg.authorName.split(' ')[0]} : ${lastMsg.body}`
                        : openPollsCount > 0
                        ? `Sondage en cours (${openPollsCount})`
                        : `${memberTotal} membre${memberTotal > 1 ? 's' : ''}`}
                    </span>
                  </span>
                  {openPollsCount > 0 && (
                    <span className="pill blue num" style={{ fontSize: 10.5, padding: '1px 6px' }}>
                      {openPollsCount}
                    </span>
                  )}
                </button>
              )
            })}

            {sortedChannels.length === 0 && (
              <div className="empty-state" style={{ padding: 18 }}>
                Aucune conversation trouvée.
              </div>
            )}
          </div>
        </aside>

        {/* Panneau droit : fil de discussion actif */}
        <section className="chat-thread card" aria-label="Fil de discussion">
          {activeChannel ? (
            <ChatThread
              channel={activeChannel}
              messages={chatMessages.filter(m => m.channelId === activeChannel.id)}
              polls={chatPolls.filter(p => p.channelId === activeChannel.id)}
              currentUser={currentUser}
              onBack={() => setMobileOpen(false)}
              onOpenPollModal={() => setPollModal(true)}
              onOpenMembers={() => setMembersModal(true)}
            />
          ) : (
            <div className="empty-state">
              Sélectionnez ou créez une conversation pour échanger avec l’effectif et le staff.
            </div>
          )}
        </section>
      </div>
      </div>

      <DemoWarningBanner text="Les conversations préchargées servent d’exemple ; tout nouveau groupe, message ou sondage est disponible dans la messagerie du club." />

      {newModal === 'group' && (
        <NewGroupModal
          onClose={() => setNewModal(null)}
          onCreated={ch => {
            openChannel(ch.id)
            setNewModal(null)
          }}
        />
      )}

      {newModal === 'direct' && (
        <NewDirectModal
          onClose={() => setNewModal(null)}
          onCreated={ch => {
            openChannel(ch.id)
            setNewModal(null)
          }}
        />
      )}

      {pollModal && activeChannel && (
        <NewPollModal channel={activeChannel} onClose={() => setPollModal(false)} />
      )}

      {membersModal && activeChannel && (
        <Sheet
          title={activeChannel.nom}
          subtitle={`${activeChannel.memberPlayerIds.length} joueur(s) · ${activeChannel.memberStaffNames.length} staff`}
          onClose={() => setMembersModal(false)}
        >
          <div className="stack">
            {activeChannel.memberStaffNames.length > 0 && (
              <div className="stack" style={{ gap: 6 }}>
                <span className="small muted" style={{ fontWeight: 600 }}>
                  Staff ({activeChannel.memberStaffNames.length})
                </span>
                <div className="chip-group">
                  {activeChannel.memberStaffNames.map(name => (
                    <span key={name} className="pill muted">
                      {name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {activeChannel.memberPlayerIds.length > 0 && (
              <div className="stack" style={{ gap: 6 }}>
                <span className="small muted" style={{ fontWeight: 600 }}>
                  Joueurs ({activeChannel.memberPlayerIds.length})
                </span>
                <div className="list-card" style={{ background: 'var(--surface-elevated)' }}>
                  {activeChannel.memberPlayerIds
                    .map(id => players.find(p => p.id === id))
                    .filter((p): p is NonNullable<typeof p> => !!p)
                    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
                    .map(p => (
                      <div key={p.id} className="li">
                        <Avatar player={p} size="sm" />
                        <span className="li-main">
                          <b>{p.nomComplet}</b>
                          <span>
                            {p.poste} · {TEAM_SHORT[p.equipePrincipaleId]}
                          </span>
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        </Sheet>
      )}
    </div>
  )
}

/* ---------- Fil de messages & sondages ---------- */

type TimelineItem =
  | { kind: 'msg'; at: string; msg: ChatMessage }
  | { kind: 'poll'; at: string; poll: ChatPoll }

function ChatThread({
  channel,
  messages,
  polls,
  currentUser,
  onBack,
  onOpenPollModal,
  onOpenMembers
}: {
  channel: ChatChannel
  messages: ChatMessage[]
  polls: ChatPoll[]
  currentUser: string
  onBack: () => void
  onOpenPollModal: () => void
  onOpenMembers: () => void
}) {
  const [draft, setDraft] = useState('')
  const feedRef = useRef<HTMLDivElement>(null)

  const timeline = useMemo<TimelineItem[]>(() => {
    return [
      ...messages.map(msg => ({ kind: 'msg' as const, at: msg.createdAt, msg })),
      ...polls.map(poll => ({ kind: 'poll' as const, at: poll.createdAt, poll }))
    ].sort((a, b) => a.at.localeCompare(b.at))
  }, [messages, polls])

  useEffect(() => {
    const feed = feedRef.current
    if (!feed) return
    feed.scrollTo({ top: feed.scrollHeight, behavior: 'smooth' })
  }, [channel.id, timeline.length])

  const memberCount = channel.memberPlayerIds.length + channel.memberStaffNames.length

  const submit = () => {
    if (!draft.trim()) return
    sendChatMessage({ channelId: channel.id, body: draft, authorName: currentUser })
    setDraft('')
  }

  let lastDay = ''

  return (
    <>
      <div className="chat-thread-head">
        <button
          type="button"
          className="icon-btn chat-back-btn"
          onClick={onBack}
          aria-label="Retour aux conversations"
        >
          <Icon name="chevl" size={16} />
        </button>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="row" style={{ gap: 8 }}>
            <strong style={{ fontSize: 15.5 }}>{channel.nom}</strong>
          </div>
          <button
            type="button"
            className="small muted"
            style={{ textAlign: 'left' }}
            onClick={onOpenMembers}
          >
            {memberCount} membre{memberCount > 1 ? 's' : ''} · Voir les participants ›
          </button>
        </div>

        <button type="button" className="btn sm ghost" onClick={onOpenPollModal}>
          <Icon name="poll" size={14} />
          Sondage
        </button>
      </div>

      <div className="chat-feed" ref={feedRef}>
        {timeline.length === 0 ? (
          <div className="empty-state" style={{ margin: 'auto 0' }}>
            Aucun message dans « {channel.nom} ». Lancez la discussion ou créez un sondage !
          </div>
        ) : (
          timeline.map(item => {
            const day = fmtDayHeader(item.at)
            const showDay = day !== lastDay
            lastDay = day

            if (item.kind === 'poll') {
              return (
                <div key={item.poll.id} className="stack" style={{ gap: 8 }}>
                  {showDay && <div className="chat-day-sep">{day}</div>}
                  <PollCard poll={item.poll} currentUser={currentUser} />
                </div>
              )
            }

            const m = item.msg
            const mine = m.authorName === currentUser
            return (
              <div key={m.id} className="stack" style={{ gap: 8 }}>
                {showDay && <div className="chat-day-sep">{day}</div>}
                <div className={`chat-bubble-wrap${mine ? ' mine' : ''}`}>
                  <div className="chat-bubble-meta">
                    <strong>{m.authorName}</strong>
                    <span className="muted">· {m.authorRole}</span>
                    <span className="muted num">· {fmtTime(m.createdAt)}</span>
                  </div>
                  <div className={`chat-bubble${mine ? ' mine' : ''}`}>
                    <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{m.body}</p>
                  </div>
                  <div className="chat-bubble-actions">
                    {QUICK_REACTIONS.map(em => {
                      const voters = m.reactions?.[em] ?? []
                      const reacted = voters.includes(currentUser)
                      return (
                        <button
                          key={em}
                          type="button"
                          className={`chat-react-btn${reacted ? ' on' : ''}`}
                          onClick={() => toggleMessageReaction(m.id, em, currentUser)}
                        >
                          <span>{em}</span>
                          {voters.length > 0 && <span className="num">{voters.length}</span>}
                        </button>
                      )
                    })}
                    {!m.isDemo && mine && (
                      <button
                        type="button"
                        className="chat-react-btn"
                        aria-label="Supprimer ce message"
                        onClick={() => deleteChatMessage(m.id)}
                      >
                        <Icon name="trash" size={11} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>

      <div className="chat-composer">
        <button
          type="button"
          className="icon-btn"
          title="Créer un sondage"
          aria-label="Créer un sondage"
          onClick={onOpenPollModal}
        >
          <Icon name="poll" size={16} />
        </button>
        <textarea
          className="input chat-input"
          rows={1}
          placeholder={`Écrire dans ${channel.nom}…`}
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              submit()
            }
          }}
        />
        <button
          type="button"
          className="btn sm primary"
          disabled={!draft.trim()}
          onClick={submit}
          aria-label="Envoyer le message"
        >
          <Icon name="send" size={15} />
          Envoyer
        </button>
      </div>
    </>
  )
}

/* ---------- Carte Sondage interactif ---------- */

function PollCard({ poll, currentUser }: { poll: ChatPoll; currentUser: string }) {
  const totalVotes = poll.options.reduce((s, o) => s + o.voters.length, 0)

  return (
    <div className="chat-poll-card">
      <div className="row-between" style={{ gap: 8 }}>
        <div className="row" style={{ gap: 6 }}>
          <span className="pill blue">
            <Icon name="poll" size={12} />
            Sondage
          </span>
          {poll.closed && <span className="pill muted">Clôturé</span>}
          {poll.multiple && <span className="pill muted">Choix multiples</span>}
        </div>
        <div className="row" style={{ gap: 6 }}>
          <button
            type="button"
            className="btn sm ghost"
            style={{ minHeight: 28, padding: '0 9px', fontSize: 11.5 }}
            onClick={() => toggleCloseChatPoll(poll.id)}
          >
            {poll.closed ? 'Rouvrir' : 'Clôturer'}
          </button>
          {!poll.isDemo && (
            <button
              type="button"
              className="icon-btn"
              style={{ width: 28, height: 28 }}
              aria-label="Supprimer le sondage"
              onClick={() => deleteChatPoll(poll.id)}
            >
              <Icon name="trash" size={12} />
            </button>
          )}
        </div>
      </div>

      <strong style={{ fontSize: 15 }}>{poll.question}</strong>

      <div className="small muted num">
        Par {poll.authorName} · {fmtTime(poll.createdAt)}
        {poll.dateEcheance ? ` · Échéance ${fmtDateShort(poll.dateEcheance)}` : ''} · {totalVotes}{' '}
        vote{totalVotes > 1 ? 's' : ''}
      </div>

      <div className="stack" style={{ gap: 7 }}>
        {poll.options.map(opt => {
          const voted = opt.voters.includes(currentUser)
          const pct = totalVotes > 0 ? Math.round((opt.voters.length / totalVotes) * 100) : 0
          return (
            <button
              key={opt.id}
              type="button"
              className={`poll-opt-btn${voted ? ' voted' : ''}`}
              disabled={poll.closed}
              aria-pressed={voted}
              onClick={() => voteChatPoll(poll.id, opt.id, currentUser)}
            >
              <span className="poll-opt-fill" style={{ width: `${pct}%` }} aria-hidden="true" />
              <span className="poll-opt-content">
                <span className="row" style={{ gap: 7 }}>
                  <span className="poll-opt-check" aria-hidden="true">
                    {voted && <Icon name="check" size={11} />}
                  </span>
                  <strong>{opt.label}</strong>
                </span>
                <span className="num small muted">
                  {opt.voters.length} ({pct} %)
                </span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/* ---------- Modale Nouveau Groupe ---------- */

function NewGroupModal({
  onClose,
  onCreated
}: {
  onClose: () => void
  onCreated: (c: ChatChannel) => void
}) {
  const { players, teamScope } = useApp()
  const [nom, setNom] = useState('')
  const [eqFilter, setEqFilter] = useState<TeamScope>(teamScope)
  const [ligneFilter, setLigneFilter] = useState<'all' | LigneRugby>('all')
  const [q, setQ] = useState('')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const staffList = STAFF_SEED.filter(s => s.nomComplet).map(s => s.nomComplet as string)
  const [selectedStaff, setSelectedStaff] = useState<string[]>(['Staff SPR'])

  const filteredPlayers = useMemo(() => {
    const clean = q.trim().toLowerCase()
    return players
      .filter(p => !p.archived)
      .filter(p => eqFilter === 'all' || p.equipeIds.includes(eqFilter))
      .filter(p => ligneFilter === 'all' || p.ligne === ligneFilter)
      .filter(p => !clean || p.nomComplet.toLowerCase().includes(clean) || p.poste.toLowerCase().includes(clean))
      .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
  }, [players, eqFilter, ligneFilter, q])

  const togglePlayer = (id: string) => {
    setSelectedIds(cur => (cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id]))
  }

  const selectAllVisible = () => {
    setSelectedIds(cur => [...new Set([...cur, ...filteredPlayers.map(p => p.id)])])
  }

  return (
    <Sheet
      title="Nouveau groupe"
      subtitle="Choisissez un nom et les membres (joueurs et/ou staff)"
      onClose={onClose}
    >
      <div className="stack">
        <div className="field">
          <label htmlFor="cg-nom">Nom du groupe *</label>
          <input
            id="cg-nom"
            className="input"
            placeholder="ex. Avants Fédérale 3, Charnière, Staff médical…"
            value={nom}
            onChange={e => setNom(e.target.value)}
          />
        </div>

        <div className="field">
          <span className="field-label">Staff associé</span>
          <div className="chip-group">
            {['Staff SPR', ...staffList].map(st => (
              <button
                key={st}
                type="button"
                className="chip"
                aria-pressed={selectedStaff.includes(st)}
                onClick={() =>
                  setSelectedStaff(cur =>
                    cur.includes(st) ? cur.filter(x => x !== st) : [...cur, st]
                  )
                }
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="card-elev stack" style={{ gap: 10 }}>
          <div className="row-between">
            <strong style={{ fontSize: 13.5 }}>
              Joueurs sélectionnés ({selectedIds.length})
            </strong>
            <div className="row" style={{ gap: 6 }}>
              <button type="button" className="btn sm ghost" onClick={selectAllVisible}>
                Tout cocher ({filteredPlayers.length})
              </button>
              {selectedIds.length > 0 && (
                <button type="button" className="btn sm ghost" onClick={() => setSelectedIds([])}>
                  Vider
                </button>
              )}
            </div>
          </div>

          <div className="chip-group">
            <button
              type="button"
              className="chip"
              aria-pressed={eqFilter === 'all'}
              onClick={() => setEqFilter('all')}
            >
              Tout le club
            </button>
            {EQUIPES_SEED.map(eq => (
              <button
                key={eq.id}
                type="button"
                className="chip"
                aria-pressed={eqFilter === eq.id}
                onClick={() => setEqFilter(eq.id)}
              >
                {eq.nomCourt}
              </button>
            ))}
          </div>

          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            {(['all', 'Avant', 'Trois-quarts'] as const).map(l => (
              <button
                key={l}
                type="button"
                className="chip"
                aria-pressed={ligneFilter === l}
                onClick={() => setLigneFilter(l)}
              >
                {l === 'all' ? 'Toutes lignes' : l}
              </button>
            ))}
            <input
              type="search"
              className="input"
              style={{ flex: 1, minHeight: 36, minWidth: 160 }}
              placeholder="Rechercher un joueur…"
              value={q}
              onChange={e => setQ(e.target.value)}
            />
          </div>

          <div className="chat-picker-list">
            {filteredPlayers.map(p => {
              const checked = selectedIds.includes(p.id)
              return (
                <button
                  key={p.id}
                  type="button"
                  className={`chat-picker-row${checked ? ' on' : ''}`}
                  aria-pressed={checked}
                  onClick={() => togglePlayer(p.id)}
                >
                  <Avatar player={p} size="sm" />
                  <span className="li-main">
                    <b>{p.nomComplet}</b>
                    <span>
                      {p.poste} · {TEAM_SHORT[p.equipePrincipaleId]}
                    </span>
                  </span>
                  <span className="reathle-step-ic" aria-hidden="true">
                    {checked && <Icon name="check" size={11} />}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn sm ghost" onClick={onClose}>
            Annuler
          </button>
          <button
            type="button"
            className="btn sm primary"
            disabled={!nom.trim() || (selectedIds.length === 0 && selectedStaff.length === 0)}
            onClick={() => {
              const ch = createChatChannel({
                nom: nom.trim(),
                kind: selectedIds.length === 0 ? 'staff' : 'group',
                equipeId: eqFilter !== 'all' ? eqFilter : null,
                memberPlayerIds: selectedIds,
                memberStaffNames: selectedStaff
              })
              onCreated(ch)
            }}
          >
            <Icon name="check" size={15} />
            Créer le groupe
          </button>
        </div>
      </div>
    </Sheet>
  )
}

/* ---------- Modale Message Direct ---------- */

function NewDirectModal({
  onClose,
  onCreated
}: {
  onClose: () => void
  onCreated: (c: ChatChannel) => void
}) {
  const { players, chatChannels } = useApp()
  const [q, setQ] = useState('')
  const clean = q.trim().toLowerCase()

  const list = useMemo(
    () =>
      players
        .filter(p => !p.archived)
        .filter(
          p => !clean || p.nomComplet.toLowerCase().includes(clean) || p.poste.toLowerCase().includes(clean)
        )
        .sort((a, b) => a.nom.localeCompare(b.nom, 'fr')),
    [players, clean]
  )

  return (
    <Sheet title="Message direct" subtitle="Démarrer une discussion avec un athlète" onClose={onClose}>
      <div className="stack">
        <input
          type="search"
          className="input"
          placeholder="Rechercher un joueur ou un poste…"
          value={q}
          onChange={e => setQ(e.target.value)}
        />
        <div className="chat-picker-list" style={{ maxHeight: '62vh' }}>
          {list.map(p => (
            <button
              key={p.id}
              type="button"
              className="chat-picker-row"
              onClick={() => {
                const existing = chatChannels.find(
                  c => c.kind === 'direct' && c.memberPlayerIds.length === 1 && c.memberPlayerIds[0] === p.id
                )
                if (existing) {
                  onCreated(existing)
                  return
                }
                const ch = createChatChannel({
                  nom: p.nomComplet,
                  kind: 'direct',
                  equipeId: p.equipePrincipaleId,
                  memberPlayerIds: [p.id],
                  memberStaffNames: ['Staff SPR']
                })
                onCreated(ch)
              }}
            >
              <Avatar player={p} size="sm" />
              <span className="li-main">
                <b>{p.nomComplet}</b>
                <span>
                  {p.poste} · {TEAM_SHORT[p.equipePrincipaleId]}
                </span>
              </span>
              <Icon name="chevr" size={14} />
            </button>
          ))}
        </div>
      </div>
    </Sheet>
  )
}

/* ---------- Modale Créer un Sondage ---------- */

function NewPollModal({ channel, onClose }: { channel: ChatChannel; onClose: () => void }) {
  const [question, setQuestion] = useState('')
  const [dateEcheance, setDateEcheance] = useState('')
  const [multiple, setMultiple] = useState(false)
  const [options, setOptions] = useState<string[]>(['Présent', 'Absent', 'Incertain'])

  const updateOpt = (idx: number, val: string) => {
    setOptions(cur => cur.map((x, i) => (i === idx ? val : x)))
  }

  const removeOpt = (idx: number) => {
    setOptions(cur => (cur.length > 2 ? cur.filter((_, i) => i !== idx) : cur))
  }

  const validOptions = options.map(o => o.trim()).filter(Boolean)

  return (
    <Sheet
      title="Créer un sondage"
      subtitle={`Publié dans « ${channel.nom} »`}
      onClose={onClose}
    >
      <div className="stack">
        <div className="chip-group">
          <button
            type="button"
            className="chip"
            onClick={() => {
              if (!question.trim()) setQuestion('Présence entraînement')
              setOptions(['Présent', 'Absent', 'En retard / Aménagé'])
            }}
          >
            Modèle : Présence
          </button>
          <button
            type="button"
            className="chip"
            onClick={() => {
              if (!question.trim()) setQuestion('Créneau souhaité')
              setOptions(['Mardi 19h30', 'Jeudi 19h30', 'Vendredi 19h00'])
            }}
          >
            Modèle : Créneau
          </button>
        </div>

        <div className="field">
          <label htmlFor="pl-q">Question *</label>
          <input
            id="pl-q"
            className="input"
            placeholder="ex. Présence entraînement mardi 19h30 (Stade Paul-Rébeilleau) ?"
            value={question}
            onChange={e => setQuestion(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="pl-dt">Échéance (facultative)</label>
          <input
            id="pl-dt"
            type="date"
            className="input"
            value={dateEcheance}
            onChange={e => setDateEcheance(e.target.value)}
          />
        </div>

        <div className="card-elev stack" style={{ gap: 8 }}>
          <div className="row-between">
            <strong>Choix ({options.length})</strong>
            <button
              type="button"
              className="btn sm ghost"
              onClick={() => setOptions(cur => [...cur, ''])}
            >
              <Icon name="plus" size={13} />
              Ajouter un choix
            </button>
          </div>
          {options.map((opt, idx) => (
            <div key={idx} className="row" style={{ gap: 8 }}>
              <input
                className="input"
                style={{ minHeight: 38 }}
                placeholder={`Option ${idx + 1}`}
                value={opt}
                onChange={e => updateOpt(idx, e.target.value)}
              />
              {options.length > 2 && (
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 32, height: 32 }}
                  aria-label="Retirer ce choix"
                  onClick={() => removeOpt(idx)}
                >
                  <Icon name="trash" size={13} />
                </button>
              )}
            </div>
          ))}
        </div>

        <label className="row small" style={{ cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={multiple}
            onChange={e => setMultiple(e.target.checked)}
          />
          <span>Autoriser plusieurs réponses par participant</span>
        </label>

        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn sm ghost" onClick={onClose}>
            Annuler
          </button>
          <button
            type="button"
            className="btn sm primary"
            disabled={!question.trim() || validOptions.length < 2}
            onClick={() => {
              createChatPoll({
                channelId: channel.id,
                question,
                options: validOptions,
                multiple,
                dateEcheance: dateEcheance || null
              })
              onClose()
            }}
          >
            <Icon name="check" size={15} />
            Publier le sondage
          </button>
        </div>
      </div>
    </Sheet>
  )
}
