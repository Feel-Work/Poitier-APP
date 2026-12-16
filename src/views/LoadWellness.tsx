// Onglet 6 : Charge & Wellness — Indice de Hooper (1–7) + sRPE (Borg CR-10 × durée) + ACWR (7j/28j)
// Stockage direct dans Supabase.

import { useMemo, useState } from 'react'
import { Avatar, DemoBadge, DemoWarningBanner, Icon, Ring, Seg } from '../components/ui'
import { BORG_CR10, fmtDateShort, HOOPER_LABELS, nf, todayIso, TYPES_SEANCE_SRPE } from '../constants'
import { computePlayerLoad, evaluateHooper } from '../lib/calc'
import { REFERENTIELS_CONDITIONNELS } from '../lib/seed'
import { openPlayerSheet, recordSrpe, recordWellness, scopedPlayers, useApp } from '../store'
import type { TypeSeanceSrpe } from '../types'

type SubTab = 'overview' | 'hooper' | 'srpe'

export default function LoadWellness() {
  const { players, srpe, wellness, teamScope } = useApp()
  const [subTab, setSubTab] = useState<SubTab>('overview')

  const scoped = useMemo(() => scopedPlayers(players, teamScope), [players, teamScope])

  const summaries = useMemo(() => {
    return scoped
      .map(player => ({
        player,
        load: computePlayerLoad(player.id, srpe, wellness)
      }))
      .sort((a, b) => (b.load.acwr ?? -1) - (a.load.acwr ?? -1))
  }, [scoped, srpe, wellness])

  const tracked = summaries.filter(x => x.load.nbSeances28j > 0 || x.load.dernierHooper)
  const hooperAlerts = tracked.filter(x => x.load.hooperEval?.isAlert)
  const acwrAlerts = tracked.filter(x => x.load.zone === 'sur_risque' || x.load.zone === 'sous_charge')
  const avgLoad7 = tracked.length
    ? Math.round(tracked.reduce((s, x) => s + x.load.charge7j, 0) / tracked.length)
    : 0
  const hasDemo = tracked.some(x => x.load.isDemo)

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="page-header">
        <div>
          <p className="eyebrow">Charge interne & Bien-être · Stockage direct Supabase</p>
          <h1 className="page-title">Charge & Wellness</h1>
        </div>
        <Seg
          ariaLabel="Sous-onglets Charge et Wellness"
          value={subTab}
          onChange={setSubTab}
          options={[
            { value: 'overview', label: 'Données', count: tracked.length },
            { value: 'hooper', label: 'Saisie Hooper' },
            { value: 'srpe', label: 'Saisie sRPE' }
          ]}
        />
      </div>

      <div className="info-banner">
        <Icon name="info" size={16} />
        <span>
          <strong>Repère clinique :</strong> {REFERENTIELS_CONDITIONNELS.srpeAcwr.avertissement}
        </span>
      </div>

      {subTab === 'overview' && (
        <div className="stack" style={{ gap: 18 }}>
          <div className="kpi-grid">
            <div className="kpi-card">
              <div className="row-between" style={{ gap: 6 }}>
                <span className="kpi-label">Athlètes suivis</span>
                {hasDemo && <DemoBadge label="DÉMO" />}
              </div>
              <span className="kpi-value">{tracked.length}</span>
              <span className="kpi-sub">sur {scoped.length} actifs</span>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">Charge moy. 7j</span>
              <span className="kpi-value">{nf(avgLoad7)}</span>
              <span className="kpi-sub">Unités Arbitraires (UA)</span>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">Alertes Hooper</span>
              <span className="kpi-value" style={{ color: hooperAlerts.length ? 'var(--bad-ink)' : 'var(--ok-ink)' }}>
                {hooperAlerts.length}
              </span>
              <span className="kpi-sub">Total ≥ 18 ou item ≥ 6</span>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">ACWR hors zone</span>
              <span className="kpi-value" style={{ color: acwrAlerts.length ? 'var(--warn-ink)' : 'var(--ok-ink)' }}>
                {acwrAlerts.length}
              </span>
              <span className="kpi-sub">&lt; 0,8 ou &gt; 1,5</span>
            </div>
          </div>

          {tracked.some(x => x.load.acwr !== null) && (
            <section className="card">
              <div className="card-head">
                <div>
                  <h3 className="card-title">Distribution ACWR (7j / 28j)</h3>
                  <div className="small muted">Zone optimale 0,80–1,30 · Vigilance 1,30–1,50 · Sur-risque &gt; 1,50</div>
                </div>
                {hasDemo && <DemoBadge label="DONNÉE DÉMO" />}
              </div>
              <AcwrChart items={tracked.filter(x => x.load.acwr !== null).slice(0, 14)} />
            </section>
          )}

          {/* Liste groupée des athlètes suivis */}
          {tracked.length === 0 ? (
            <div className="empty-state">
              Aucune donnée Hooper ou sRPE sur ce périmètre d’équipe. Utilisez « Saisie Hooper » ou « Saisie sRPE ».
            </div>
          ) : (
            <div className="list-card">
              {tracked.map(({ player, load }) => (
                <button
                  key={player.id}
                  type="button"
                  className="li"
                  onClick={() => openPlayerSheet(player.id)}
                >
                  <Avatar player={player} />
                  <span className="li-main">
                    <span className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                      <b>{player.nomComplet}</b>
                      {load.isDemo && <DemoBadge label="DONNÉE DÉMO" />}
                    </span>
                    <span>
                      7j : {nf(load.charge7j)} UA · Chronique : {nf(load.moyenneChronique28j)} UA/s
                      {load.dernierHooper
                        ? ` · Hooper ${load.dernierHooper.sommeil}/${load.dernierHooper.fatigue}/${load.dernierHooper.stress}/${load.dernierHooper.courbatures} (${fmtDateShort(load.dernierHooper.date)})`
                        : ''}
                    </span>
                  </span>
                  <span className="li-end">
                    {load.hooperEval && (
                      <span className={`pill ${load.hooperEval.tone} num`}>
                        H {load.hooperEval.total}/28
                      </span>
                    )}
                    <span className={`pill ${load.tone} num`}>
                      {load.acwr !== null ? `ACWR ${nf(load.acwr, 2)}` : '—'}
                    </span>
                    <Icon name="chevr" size={14} />
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'hooper' && <HooperEntryForm />}
      {subTab === 'srpe' && <SrpeEntryForm />}

      <DemoWarningBanner text="Les séries préchargées marquées « DONNÉE DÉMO » servent d’exemple ; toute nouvelle saisie Hooper ou sRPE est enregistrée directement dans Supabase." />
    </div>
  )
}

function AcwrChart({
  items
}: {
  items: { player: { id: string; nomComplet: string }; load: ReturnType<typeof computePlayerLoad> }[]
}) {
  const maxVal = 2.0
  const toPct = (v: number) => Math.min(100, Math.max(0, (v / maxVal) * 100))

  const ticks = [
    { val: 0, label: '0.0', cls: 'start' },
    { val: 0.8, label: '0.8', cls: '' },
    { val: 1.3, label: '1.3', cls: '' },
    { val: 1.5, label: '1.5', cls: 'hide-xs' },
    { val: 2.0, label: '2.0', cls: 'end' }
  ]

  return (
    <div className="stack" style={{ gap: 9 }}>
      <div className="acwr-axis-row small num muted" aria-hidden="true">
        <span />
        <div className="acwr-axis">
          {ticks.map(t => (
            <span
              key={t.label}
              className={`acwr-tick${t.cls ? ` ${t.cls}` : ''}`}
              style={{ left: `${toPct(t.val)}%` }}
            >
              {t.label}
            </span>
          ))}
        </div>
        <span />
      </div>
      {items.map(({ player, load }) => {
        const val = load.acwr ?? 0
        const color =
          load.tone === 'ok'
            ? 'var(--ok)'
            : load.tone === 'warn'
            ? 'var(--warn)'
            : 'var(--bad)'
        return (
          <div key={player.id} className="acwr-row">
            <span className="small acwr-name" title={player.nomComplet}>
              {player.nomComplet}
            </span>
            <div
              style={{
                position: 'relative',
                height: 14,
                background: 'var(--surface-elevated)',
                borderRadius: 99,
                overflow: 'hidden'
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  left: `${toPct(0.8)}%`,
                  width: `${toPct(1.3) - toPct(0.8)}%`,
                  top: 0,
                  bottom: 0,
                  background: 'var(--ok-soft)'
                }}
              />
              <div
                style={{
                  position: 'relative',
                  height: '100%',
                  width: `${toPct(val)}%`,
                  background: color,
                  borderRadius: 99
                }}
              />
            </div>
            <span className="num small acwr-val">
              {nf(val, 2)}
            </span>
          </div>
        )
      })}
    </div>
  )
}

function HooperEntryForm() {
  const { players, teamScope } = useApp()
  const pool = scopedPlayers(players, teamScope).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))

  const [joueurId, setJoueurId] = useState(pool[0]?.id ?? '')
  const [date, setDate] = useState(todayIso())
  const [vals, setVals] = useState({ sommeil: 2, fatigue: 2, stress: 2, courbatures: 2 })
  const [note, setNote] = useState('')

  const effectiveJoueurId = pool.some(p => p.id === joueurId) ? joueurId : pool[0]?.id ?? ''
  const evalRes = evaluateHooper(vals)

  return (
    <section className="card">
      <div className="row-between">
        <div>
          <h3 className="card-title">Indice de Hooper (4 curseurs · 1–7)</h3>
          <div className="small muted">Total 4–28 · 1 = Optimal → 7 = Très dégradé · alerte dès total ≥ 18 ou item ≥ 6</div>
        </div>
        <Ring
          value={evalRes.total / 28}
          size={54}
          stroke={5.5}
          color={evalRes.tone === 'bad' ? 'var(--bad)' : evalRes.tone === 'warn' ? 'var(--warn)' : 'var(--ok)'}
        >
          <span className="num">{evalRes.total}</span>
        </Ring>
      </div>

      {evalRes.isAlert && (
        <div
          className="info-banner"
          role="alert"
          style={{ background: 'var(--bad-soft)', color: 'var(--bad-ink)', fontWeight: 600 }}
        >
          <Icon name="alert" size={16} />
          <span>
            <strong>Alerte Hooper :</strong> {evalRes.reason} — adapter la séance et croiser avec l’ACWR.
          </span>
        </div>
      )}

      <div className="form-grid cols-2">
        <div className="field">
          <label htmlFor="hp-plr">Athlète</label>
          <select id="hp-plr" className="select" value={effectiveJoueurId} onChange={e => setJoueurId(e.target.value)}>
            {pool.map(p => (
              <option key={p.id} value={p.id}>
                {p.nomComplet} · {p.poste}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="hp-date">Date</label>
          <input id="hp-date" type="date" className="input" value={date} onChange={e => setDate(e.target.value)} />
        </div>
      </div>

      <div className="grid-2">
        {HOOPER_LABELS.map(item => (
          <div key={item.key} className="card-elev stack" style={{ gap: 8 }}>
            <div className="row-between">
              <strong>
                {item.label}{' '}
                <span
                  className={`pill ${vals[item.key] >= 6 ? 'bad' : 'muted'} num`}
                  style={{ marginLeft: 4, fontSize: 11 }}
                >
                  {vals[item.key]}/7
                </span>
              </strong>
              <span className="small muted">
                {item.minText} → {item.maxText}
              </span>
            </div>
            <input
              type="range"
              aria-label={`Curseur ${item.label}`}
              className="hooper-slider"
              min={1}
              max={7}
              step={1}
              value={vals[item.key]}
              onChange={e => setVals(cur => ({ ...cur, [item.key]: Number(e.target.value) }))}
            />
            <div className="scale-row">
              {[1, 2, 3, 4, 5, 6, 7].map(n => (
                <button
                  key={n}
                  type="button"
                  className={`scale-btn ${n >= 6 ? 'danger' : ''}`}
                  aria-pressed={vals[item.key] === n}
                  onClick={() => setVals(cur => ({ ...cur, [item.key]: n }))}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="field">
        <label htmlFor="hp-note">Note facultative</label>
        <input
          id="hp-note"
          className="input"
          value={note}
          onChange={e => setNote(e.target.value)}
          placeholder="Fatigue pro, sommeil court, raideur…"
        />
      </div>

      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button
          type="button"
          className="btn primary"
          disabled={!effectiveJoueurId}
          onClick={() => {
            recordWellness({ joueurId: effectiveJoueurId, date, ...vals, note })
            setNote('')
          }}
        >
          <Icon name="check" size={16} />
          Enregistrer ({evalRes.total}/28)
        </button>
      </div>
    </section>
  )
}

function SrpeEntryForm() {
  const { players, teamScope } = useApp()
  const pool = scopedPlayers(players, teamScope).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))

  const [joueurId, setJoueurId] = useState(pool[0]?.id ?? '')
  const [date, setDate] = useState(todayIso())
  const [typeSeance, setTypeSeance] = useState<TypeSeanceSrpe>('Terrain')
  const [rpe, setRpe] = useState(6)
  const [dureeMin, setDureeMin] = useState(75)
  const [note, setNote] = useState('')

  const effectiveJoueurId = pool.some(p => p.id === joueurId) ? joueurId : pool[0]?.id ?? ''
  const chargeUA = Math.round(rpe * dureeMin)

  return (
    <section className="card">
      <div className="row-between">
        <div>
          <h3 className="card-title">Saisie sRPE · Charge de Foster</h3>
          <div className="small muted">Borg CR-10 (0–10) × durée (min) · séances terrain et matchs</div>
        </div>
        <span className="pill ok num" style={{ fontSize: 14 }}>
          {chargeUA} UA
        </span>
      </div>

      <div className="form-grid cols-3">
        <div className="field">
          <label htmlFor="sr-plr">Athlète</label>
          <select id="sr-plr" className="select" value={effectiveJoueurId} onChange={e => setJoueurId(e.target.value)}>
            {pool.map(p => (
              <option key={p.id} value={p.id}>
                {p.nomComplet} · {p.poste}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="sr-date">Date</label>
          <input id="sr-date" type="date" className="input" value={date} onChange={e => setDate(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="sr-type">Type de séance</label>
          <select
            id="sr-type"
            className="select"
            value={typeSeance}
            onChange={e => setTypeSeance(e.target.value as TypeSeanceSrpe)}
          >
            {TYPES_SEANCE_SRPE.map(t => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid-2">
        <div className="card-elev stack" style={{ gap: 10 }}>
          <div className="row-between">
            <strong>Effort perçu (Borg CR-10)</strong>
            <span className="num" style={{ fontWeight: 700 }}>
              {rpe}/10 · {BORG_CR10.find(b => b.valeur === Math.round(rpe))?.libelle ?? ''}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={10}
            step={0.5}
            value={rpe}
            onChange={e => setRpe(Number(e.target.value))}
          />
          <div className="small muted" style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>0 Repos</span>
            <span>5 Dur</span>
            <span>10 Maximal</span>
          </div>
        </div>

        <div className="card-elev stack" style={{ gap: 10 }}>
          <div className="row-between">
            <strong>Durée (minutes)</strong>
            <span className="num" style={{ fontWeight: 700 }}>
              {dureeMin} min
            </span>
          </div>
          <div className="chip-group">
            {[45, 60, 75, 80, 90].map(m => (
              <button
                key={m}
                type="button"
                className="chip num"
                aria-pressed={dureeMin === m}
                onClick={() => setDureeMin(m)}
              >
                {m}'
              </button>
            ))}
          </div>
          <input
            type="number"
            min={0}
            max={240}
            className="input num"
            value={dureeMin}
            onChange={e => setDureeMin(Math.max(0, Number(e.target.value) || 0))}
          />
        </div>
      </div>

      <div className="field">
        <label htmlFor="sr-note">Note facultative</label>
        <input
          id="sr-note"
          className="input"
          value={note}
          onChange={e => setNote(e.target.value)}
          placeholder="Opposition collective, travail vitesse…"
        />
      </div>

      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button
          type="button"
          className="btn primary"
          disabled={!effectiveJoueurId}
          onClick={() => {
            recordSrpe({ joueurId: effectiveJoueurId, date, typeSeance, rpe, dureeMin, note })
            setNote('')
          }}
        >
          <Icon name="check" size={16} />
          Enregistrer ({chargeUA} UA)
        </button>
      </div>
    </section>
  )
}
