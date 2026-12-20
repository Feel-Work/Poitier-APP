// Coque principale — Stade Poitevin Rugby (2026-2027)
// Navigation plate 6 onglets, zéro sous-menu caché, blason inversé blanc sur fond sombre,
// météo coulissante optionnelle à gauche et modale « Infos club & staff ».

import { useCallback, useEffect, useState } from 'react'
import logoCrest from './assets/logo-spr-2021.webp'
import ClubInfoModal from './components/ClubInfoModal'
import { SidebarMeteoPanel, usePoitiersMeteo, WeatherTrigger } from './components/MeteoCard'
import PlayerSheet from './components/PlayerSheet'
import PullRefresh from './components/PullRefresh'
import QuickCreateModal, { CREATE_MENU_OPTIONS } from './components/QuickCreateModal'
import ScopeBar from './components/ScopeBar'
import { Icon, Toasts } from './components/ui'
import { NAV_TABS, todayIso } from './constants'
import { isDemoMode } from './demo/demoConfig'
import { DemoExpiredModal } from './demo/DemoExpiredModal'
import { DemoGate } from './demo/DemoGate'
import { useDemoSession } from './demo/demoSession'
import { DemoTimerBar } from './demo/DemoTimerBar'
import { DemoTour } from './demo/DemoTour'
import { emitTourAction, type TourActionName } from './demo/tourEvents'
import { getDemoRecruitPrefill } from './demo/tourSteps'
import { effectiveStatusOf } from './lib/calc'
import { CLUB_INFO, META_INFO } from './lib/seed'
import {
  ensureDemoPlayerOpen,
  getAppStateSnapshot,
  goToRpe,
  initSupabaseSync,
  openPlayerSheet,
  openQuickCreate,
  scopedPlayers,
  setClubInfoOpen,
  setMeteoOpen,
  setRpeAnalysisFocus,
  setSidebarCreateOpen,
  setSquadAddModal,
  setSquadStatutFilter,
  setTab,
  setTeamScope,
  setTestsSubTab,
  setTheme,
  syncSeedToSupabase,
  useApp
} from './store'
import Chat from './views/Chat'
import Dashboard from './views/Dashboard'
import { RpePage, SeancesPage } from './views/LoadWellness'
import Matches from './views/Matches'
import Medical from './views/Medical'
import PhysicalTests from './views/PhysicalTests'
import Squad from './views/Squad'

function pickFallbackRpePlayerId(): string | null {
  const snap = getAppStateSnapshot()
  const scoped = scopedPlayers(snap.players, 'all')
  const srpeIds = new Set(snap.srpe.map(e => e.joueurId))
  const wellIds = new Set(snap.wellness.map(w => w.joueurId))
  const candidate =
    scoped.find(p => srpeIds.has(p.id) && wellIds.has(p.id)) ??
    scoped.find(p => srpeIds.has(p.id)) ??
    scoped[0]
  return candidate?.id ?? null
}

function nextFrame(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve()
  return new Promise(resolve => {
    window.requestAnimationFrame(() => resolve())
  })
}

export default function App() {
  const s = useApp()
  const demoSession = useDemoSession()
  const [mini, setMini] = useState(false)
  const { meteo, loading: meteoLoading, refresh: refreshMeteo } = usePoitiersMeteo()
  const createOpen = s.sidebarCreateOpen
  const demoClubSlug = demoSession.club?.slug

  const handleTourStepEnter = useCallback(
    async (action: TourActionName) => {
      if (!isDemoMode) return
      switch (action) {
        case 'player_created': {
          openPlayerSheet(null)
          openQuickCreate(null)
          setSidebarCreateOpen(false)
          setTeamScope('all')
          setSquadStatutFilter('all')
          setTab('squad')
          setSquadAddModal('manual', getDemoRecruitPrefill(demoClubSlug))
          await nextFrame()
          return
        }
        case 'dispo_filter_clicked': {
          setSquadAddModal(null)
          openPlayerSheet(null)
          openQuickCreate(null)
          setSidebarCreateOpen(false)
          setTeamScope('all')
          setTab('dashboard')
          await nextFrame()
          return
        }
        case 'player_sheet_opened': {
          setSquadAddModal(null)
          openPlayerSheet(null)
          openQuickCreate(null)
          setSidebarCreateOpen(false)
          setTeamScope('all')
          const snap = getAppStateSnapshot()
          if (snap.demoCreatedPlayerId && snap.squadStatutFilter !== 'all') {
            const created = snap.players.find(p => p.id === snap.demoCreatedPlayerId)
            if (
              created &&
              effectiveStatusOf(created, snap.injuries, snap.concussions).statut !==
                snap.squadStatutFilter
            ) {
              setSquadStatutFilter('all')
            }
          }
          setTab('squad')
          await nextFrame()
          return
        }
        case 'player_tab_switched': {
          setSquadAddModal(null)
          openQuickCreate(null)
          setSidebarCreateOpen(false)
          setTab('squad')
          ensureDemoPlayerOpen('profil')
          await nextFrame()
          return
        }
        case 'rpe_wellness_submitted': {
          setSquadAddModal(null)
          openPlayerSheet(null)
          openQuickCreate(null)
          setSidebarCreateOpen(false)
          setTeamScope('all')
          const snap = getAppStateSnapshot()
          const targetId = snap.demoCreatedPlayerId ?? pickFallbackRpePlayerId()
          setRpeAnalysisFocus(targetId, 'equipe')
          goToRpe('saisie', {
            joueurId: targetId ?? undefined,
            date: todayIso(),
            typeSeance: 'Terrain',
            dureeMin: 75,
            rpe: 7,
            note: 'Simulation séance démo'
          })
          await nextFrame()
          return
        }
        case 'rpe_wellness_analysis_viewed': {
          setSquadAddModal(null)
          openPlayerSheet(null)
          openQuickCreate(null)
          setSidebarCreateOpen(false)
          const snap = getAppStateSnapshot()
          const focusId =
            snap.demoCreatedPlayerId ?? snap.rpeFocusPlayerId ?? pickFallbackRpePlayerId()
          setRpeAnalysisFocus(focusId, 'joueur')
          goToRpe('donnees')
          await nextFrame()
          return
        }
        case 'tests_compare_opened': {
          setSquadAddModal(null)
          openPlayerSheet(null)
          openQuickCreate(null)
          setSidebarCreateOpen(false)
          setTeamScope('all')
          setTestsSubTab('board')
          setTab('tests')
          await nextFrame()
          return
        }
        case 'export_triggered': {
          setSquadAddModal(null)
          openPlayerSheet(null)
          openQuickCreate(null)
          setSidebarCreateOpen(false)
          setTeamScope('all')
          setTab('tests')
          setTestsSubTab('compare')
          await nextFrame()
          return
        }
        default:
          return
      }
    },
    [demoClubSlug]
  )

  useEffect(() => {
    if (createOpen && mini) setMini(false)
  }, [createOpen, mini])

  useEffect(() => {
    document.documentElement.dataset.theme = s.theme
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', s.theme === 'dark' ? '#0B0C0E' : '#F2F2F7')
  }, [s.theme])

  useEffect(() => {
    void initSupabaseSync()
  }, [])

  const activeMedicalCount =
    s.injuries.filter(i => !i.closed && i.statut !== 'Clôturée').length +
    s.concussions.filter(c => !c.closed).length

  const toggleTheme = () => setTheme(s.theme === 'dark' ? 'light' : 'dark')

  const handleWeatherToggle = () => {
    if (mini) setMini(false)
    setMeteoOpen(!s.meteoOpen)
  }

  const toggleSidebar = () => {
    if (!mini) setMeteoOpen(false)
    setMini(m => !m)
  }

  const inCreateView =
    s.tab === 'rpe' || s.tab === 'seances' || s.tab === 'tests' || s.tab === 'medical'

  if (isDemoMode && demoSession.active && demoSession.status === 'locked') {
    return <DemoGate />
  }

  const demoExpired = isDemoMode && demoSession.active && demoSession.status === 'expired'

  return (
    <>
    <div
      className={`app-shell${mini ? ' mini' : ''}`}
      aria-hidden={demoExpired || undefined}
      style={demoExpired ? { filter: 'blur(6px)', pointerEvents: 'none', userSelect: 'none' } : undefined}
    >
      {/* Barre latérale Desktop (>= 960 px) : blason cliquable (replier/déplier) + STADE POITEVIN + météo + navigation */}
      <aside className="sidebar" aria-label="Navigation principale" data-tour="nav-sidebar">
        <div className="sidebar-brand">
          <button
            type="button"
            className="brand-crest-btn"
            onClick={toggleSidebar}
            aria-label={mini ? 'Déplier le menu' : 'Replier le menu'}
            title={mini ? 'Déplier le menu' : 'Replier le menu'}
            aria-expanded={!mini}
          >
            <img
              src={logoCrest}
              alt="Blason Stade Poitevin Rugby"
              className="brand-crest"
            />
          </button>
          <div className="hide-mini" style={{ minWidth: 0, flex: 1 }}>
            <div className="brand-title">STADE POITEVIN</div>
          </div>
          <WeatherTrigger
            meteo={meteo}
            open={s.meteoOpen}
            onToggle={handleWeatherToggle}
          />
        </div>

        {/* Panneau météo déroulant optionnel dans la barre gauche */}
        {s.meteoOpen && !mini && (
          <SidebarMeteoPanel
            meteo={meteo}
            loading={meteoLoading}
            onRefresh={() => void refreshMeteo(true)}
            onClose={() => setMeteoOpen(false)}
          />
        )}

        <nav className="sidebar-nav" aria-label="Onglets">
          {/* Bouton « + » Créer déroulant : RPE, Séances, Wellness, Tests physiques, Médical */}
          <div className="side-create-wrap" data-tour="quick-create-menu">
            <button
              type="button"
              className={`side-create-btn${createOpen && !mini ? ' open' : ''}${
                inCreateView ? ' active' : ''
              }`}
              aria-expanded={!mini ? createOpen : undefined}
              aria-controls={!mini ? 'side-create-options' : undefined}
              aria-current={inCreateView ? 'page' : undefined}
              title={mini ? 'Créer (RPE / Wellness, Séances, Tests physiques, Médical)' : undefined}
              onClick={() => {
                emitTourAction('quick_create_opened')
                if (mini) {
                  openQuickCreate('menu')
                } else {
                  setSidebarCreateOpen(!createOpen)
                }
              }}
            >
              <span className="side-create-plus" aria-hidden="true">
                <Icon name="plus" size={15} strokeWidth={2.3} />
              </span>
              <span className="hide-mini" style={{ flex: 1 }}>
                Créer
              </span>
              {!createOpen && activeMedicalCount > 0 && (
                <span className="side-count hide-mini num">{activeMedicalCount}</span>
              )}
              <span className="hide-mini side-create-chev">
                <Icon name={createOpen ? 'chevu' : 'chevd'} size={13} />
              </span>
            </button>

            {createOpen && !mini && (
              <div
                id="side-create-options"
                className="side-create-sub"
                role="group"
                aria-label="Options Créer"
              >
                {CREATE_MENU_OPTIONS.map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    className="side-sub-btn"
                    data-tour={opt.id === 'tests' ? 'nav-tests' : undefined}
                    aria-current={s.tab === opt.tab ? 'page' : undefined}
                    onClick={() => {
                      if (opt.id === 'tests') emitTourAction('nav_tests_clicked')
                      setSidebarCreateOpen(false)
                      opt.open()
                    }}
                  >
                    <Icon name={opt.icon} size={16} />
                    <span style={{ flex: 1 }}>{opt.label}</span>
                    {opt.id === 'medical' && activeMedicalCount > 0 && (
                      <span className="side-count num">{activeMedicalCount}</span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {NAV_TABS.map(item => (
            <button
              key={item.id}
              type="button"
              className="side-tab"
              data-tour={
                item.id === 'matches'
                  ? 'nav-matches'
                  : item.id === 'chat'
                  ? 'nav-chat'
                  : undefined
              }
              title={mini ? item.label : undefined}
              aria-current={s.tab === item.id ? 'page' : undefined}
              onClick={() => {
                if (item.id === 'matches') emitTourAction('nav_matches_clicked')
                if (item.id === 'chat') emitTourAction('nav_chat_clicked')
                setTab(item.id)
              }}
            >
              <Icon name={item.icon} size={19} />
              <span className="hide-mini">{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <span className="demo-chip-side hide-mini">
            {s.supabaseLive ? 'Supabase direct' : 'Mode Démo · simulé'}
          </span>

          <button
            type="button"
            className="side-tab"
            style={{ fontSize: 13 }}
            title="Infos club & staff"
            onClick={() => setClubInfoOpen(true)}
          >
            <Icon name="info" size={17} />
            <span className="hide-mini">Infos club & staff</span>
          </button>

          <button
            type="button"
            className="side-tab"
            style={{ fontSize: 13 }}
            title={s.supabaseLive ? 'Synchroniser avec Supabase' : 'Stockage direct Supabase prêt'}
            onClick={() => void syncSeedToSupabase()}
          >
            <Icon name="database" size={17} />
            <span className="hide-mini">
              {s.supabaseLive
                ? s.syncStatus === 'syncing'
                  ? 'Synchro…'
                  : `Synchronisé${s.pendingSync ? ` (${s.pendingSync})` : ''}`
                : 'Base Supabase prête'}
            </span>
          </button>

          <button
            type="button"
            className="side-tab"
            style={{ fontSize: 13 }}
            title={s.theme === 'dark' ? 'Thème jour' : 'Thème nuit'}
            onClick={toggleTheme}
          >
            <Icon name={s.theme === 'dark' ? 'sun' : 'moon'} size={17} />
            <span className="hide-mini">
              {s.theme === 'dark' ? 'Thème jour' : 'Thème nuit'}
            </span>
          </button>

          <div className="small muted num hide-mini" style={{ paddingLeft: 12, fontSize: 11 }}>
            FFR {CLUB_INFO.codeFFR} · Réf. {META_INFO.dateReferenceSportive}
          </div>
        </div>
      </aside>

      {/* Contenu principal */}
      <div className="main-wrap">
        {/* En-tête mobile (< 960 px) */}
        <header className="topbar">
          <div className="brand-inline">
            <img
              src={logoCrest}
              alt="Blason Stade Poitevin Rugby"
              className="brand-crest"
            />
            <div style={{ minWidth: 0 }}>
              <div className="brand-title">STADE POITEVIN</div>
            </div>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="topbar-create-btn"
              onClick={() => openQuickCreate('menu')}
              aria-label="Créer (RPE, Séances, Wellness, Tests physiques, Médical)"
            >
              <Icon name="plus" size={16} strokeWidth={2.3} />
              <span>Créer</span>
            </button>
            <WeatherTrigger
              meteo={meteo}
              open={s.meteoOpen}
              onToggle={() => setMeteoOpen(!s.meteoOpen)}
            />
            <button
              type="button"
              className="icon-btn"
              onClick={toggleTheme}
              aria-label={s.theme === 'dark' ? 'Thème jour' : 'Thème nuit'}
            >
              <Icon name={s.theme === 'dark' ? 'sun' : 'moon'} size={16} />
            </button>
          </div>
        </header>

        {/* Rafraîchissement animé : tirer vers le bas (téléphone) ou F5 (PC) */}
        <PullRefresh
          onRefresh={() => Promise.allSettled([initSupabaseSync(), refreshMeteo(true)])}
        />

        {/* Panneau météo optionnel mobile */}
        {s.meteoOpen && (
          <div className="mobile-wx-wrap">
            <SidebarMeteoPanel
              meteo={meteo}
              loading={meteoLoading}
              onRefresh={() => void refreshMeteo(true)}
              onClose={() => setMeteoOpen(false)}
            />
          </div>
        )}

        <main className="page-content" key={s.tab}>
          <ScopeBar />
          {s.tab === 'dashboard' && <Dashboard meteo={meteo} />}
          {s.tab === 'squad' && <Squad />}
          {s.tab === 'medical' && <Medical />}
          {s.tab === 'tests' && <PhysicalTests />}
          {s.tab === 'matches' && <Matches />}
          {s.tab === 'rpe' && <RpePage />}
          {s.tab === 'seances' && <SeancesPage />}
          {s.tab === 'chat' && <Chat />}

          {/* Pied de page discret + modale « Infos club & staff » */}
          <footer className="app-footer">
            <span className="num">
              <strong>{CLUB_INFO.nom}</strong> · Réf. {META_INFO.dateReferenceSportive}
            </span>
            <button
              type="button"
              className="app-footer-btn"
              onClick={() => setClubInfoOpen(true)}
            >
              Infos club & staff
            </button>
          </footer>
        </main>
      </div>

      {/* Barre basse mobile : 6 onglets plats */}
      <nav className="bottom-nav" aria-label="Navigation mobile" data-tour="nav-sidebar">
        {NAV_TABS.map(item => (
          <button
            key={item.id}
            type="button"
            className="bottom-tab"
            data-tour={
              item.id === 'matches'
                ? 'nav-matches'
                : item.id === 'chat'
                ? 'nav-chat'
                : undefined
            }
            aria-current={s.tab === item.id ? 'page' : undefined}
            onClick={() => {
              if (item.id === 'matches') emitTourAction('nav_matches_clicked')
              if (item.id === 'chat') emitTourAction('nav_chat_clicked')
              setTab(item.id)
            }}
          >
            <Icon name={item.icon} size={20} />
            <span>{item.shortLabel}</span>
            {item.id === 'medical' && activeMedicalCount > 0 && (
              <span className="tab-badge num">{activeMedicalCount}</span>
            )}
          </button>
        ))}
      </nav>

      {s.selectedPlayerId && <PlayerSheet playerId={s.selectedPlayerId} />}
      {s.clubInfoOpen && <ClubInfoModal />}
      {s.quickCreateMode && <QuickCreateModal />}
      <Toasts />
    </div>
    {isDemoMode && demoSession.active && demoSession.status === 'tutorial' && (
      <DemoTour onStepEnter={handleTourStepEnter} />
    )}
    {isDemoMode && demoSession.active && demoSession.status === 'demo_active' && <DemoTimerBar />}
    {demoExpired && <DemoExpiredModal />}
    </>
  )
}
