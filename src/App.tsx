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
import { NAV_TABS } from './constants'
import { isDemoMode } from './demo/demoConfig'
import { DemoExpiredModal } from './demo/DemoExpiredModal'
import { DemoGate } from './demo/DemoGate'
import { useDemoSession } from './demo/demoSession'
import { DemoTimerBar } from './demo/DemoTimerBar'
import { DemoTour } from './demo/DemoTour'
import { emitTourAction } from './demo/tourEvents'
import { getDemoRecruitPrefill } from './demo/tourSteps'
import { CLUB_INFO, META_INFO } from './lib/seed'
import {
  getAppStateSnapshot,
  goToMedical,
  goToRpe,
  initSupabaseSync,
  openPlayerSheet,
  openQuickCreate,
  runTourTransition,
  scopedPlayers,
  setClubInfoOpen,
  setMatchesSubTab,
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
  const isTourActive = isDemoMode && demoSession.active && demoSession.status === 'tutorial'

  useEffect(() => {
    if (isTourActive && mini) setMini(false)
  }, [isTourActive, mini])

  const handleTourStepEnter = useCallback(
    async (stepId: string) => {
      if (!isDemoMode) return
      await runTourTransition(async () => {
        const prevTab = getAppStateSnapshot().tab
        const isMobile = typeof window !== 'undefined' && window.innerWidth < 960
        const ensureTab = (nextTab: typeof prevTab) => {
          if (getAppStateSnapshot().tab !== nextTab) {
            setTab(nextTab)
            if (typeof window !== 'undefined') {
              window.scrollTo({ top: 0, behavior: 'auto' })
            }
          }
        }
        const resetOverlays = () => {
          setSquadAddModal(null)
          openPlayerSheet(null)
          openQuickCreate(null)
          setSidebarCreateOpen(false)
          setClubInfoOpen(false)
        }
        const prepareCreateNav = (stayTab: 'dashboard' | 'medical' | 'rpe' | 'seances') => {
          setSquadAddModal(null)
          openPlayerSheet(null)
          setClubInfoOpen(false)
          setTeamScope('all')
          ensureTab(stayTab)
          if (isMobile) {
            setSidebarCreateOpen(false)
            openQuickCreate('menu')
          } else {
            openQuickCreate(null)
            setSidebarCreateOpen(true)
          }
        }

        switch (stepId) {
          case 'nav-to-squad': {
            resetOverlays()
            setTeamScope('all')
            ensureTab('dashboard')
            await nextFrame()
            return
          }
          case 'squad-open-add': {
            resetOverlays()
            setTeamScope('all')
            setSquadStatutFilter('all')
            ensureTab('squad')
            await nextFrame()
            return
          }
          case 'squad-create-recruit': {
            const snap = getAppStateSnapshot()
            openPlayerSheet(null)
            openQuickCreate(null)
            setSidebarCreateOpen(false)
            setClubInfoOpen(false)
            setTeamScope('all')
            setSquadStatutFilter('all')
            ensureTab('squad')
            if (snap.squadAddModal !== 'manual') {
              setSquadAddModal('manual', getDemoRecruitPrefill(demoClubSlug))
            }
            await nextFrame()
            return
          }
          case 'nav-to-dashboard': {
            resetOverlays()
            setTeamScope('all')
            ensureTab('squad')
            await nextFrame()
            return
          }
          case 'dashboard-pilotage': {
            resetOverlays()
            setTeamScope('all')
            ensureTab('dashboard')
            if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' })
            await nextFrame()
            return
          }
          case 'nav-to-medical': {
            prepareCreateNav('dashboard')
            await nextFrame()
            return
          }
          case 'medical-hub': {
            resetOverlays()
            setTeamScope('all')
            goToMedical('injuries')
            if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' })
            await nextFrame()
            return
          }
          case 'nav-to-rpe': {
            prepareCreateNav('medical')
            await nextFrame()
            return
          }
          case 'rpe-saisie-entry': {
            resetOverlays()
            setTeamScope('all')
            goToRpe('saisie')
            if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' })
            await nextFrame()
            return
          }
          case 'rpe-analysis': {
            resetOverlays()
            setTeamScope('all')
            const snap = getAppStateSnapshot()
            const focusId =
              snap.demoCreatedPlayerId ?? snap.rpeFocusPlayerId ?? pickFallbackRpePlayerId()
            setRpeAnalysisFocus(focusId, 'joueur')
            goToRpe('donnees')
            await nextFrame()
            return
          }
          case 'rpe-heatmap-risk': {
            resetOverlays()
            setTeamScope('all')
            goToRpe('donnees')
            await nextFrame()
            return
          }
          case 'nav-to-seances': {
            prepareCreateNav('rpe')
            await nextFrame()
            return
          }
          case 'seances-planning': {
            resetOverlays()
            setTeamScope('all')
            ensureTab('seances')
            if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' })
            await nextFrame()
            return
          }
          case 'nav-to-tests': {
            prepareCreateNav('seances')
            await nextFrame()
            return
          }
          case 'tests-bronco-entry': {
            resetOverlays()
            setTeamScope('all')
            setTestsSubTab('entry')
            ensureTab('tests')
            if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' })
            await nextFrame()
            return
          }
          case 'tests-compare': {
            resetOverlays()
            setTeamScope('all')
            setTestsSubTab('compare')
            ensureTab('tests')
            if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' })
            await nextFrame()
            return
          }
          case 'nav-to-matches': {
            resetOverlays()
            setTeamScope('all')
            ensureTab('tests')
            await nextFrame()
            return
          }
          case 'matches-lineup': {
            resetOverlays()
            setTeamScope('all')
            setMatchesSubTab('lineup')
            ensureTab('matches')
            if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' })
            await nextFrame()
            return
          }
          case 'nav-to-chat': {
            resetOverlays()
            setTeamScope('all')
            ensureTab('matches')
            await nextFrame()
            return
          }
          case 'chat-hub': {
            resetOverlays()
            setTeamScope('all')
            ensureTab('chat')
            if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' })
            await nextFrame()
            return
          }
          default:
            return
        }
      })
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
  const navTarget = s.tourNavTarget

  const handleCreateOptionClick = (opt: (typeof CREATE_MENU_OPTIONS)[number]) => {
    setSidebarCreateOpen(false)
    if (opt.id === 'medical') {
      goToMedical('injuries')
      emitTourAction('nav_medical_clicked')
      return
    }
    if (opt.id === 'rpe') {
      goToRpe(navTarget === 'rpe' ? 'saisie' : 'donnees')
      emitTourAction('nav_rpe_clicked')
      return
    }
    if (opt.id === 'seances') {
      setTab('seances')
      emitTourAction('nav_seances_clicked')
      return
    }
    if (opt.id === 'tests') {
      if (navTarget === 'tests') setTestsSubTab('entry')
      setTab('tests')
      emitTourAction('nav_tests_clicked')
      return
    }
    opt.open()
  }

  const handleNavTabClick = (tabId: (typeof NAV_TABS)[number]['id']) => {
    if (tabId === 'dashboard') {
      setTab('dashboard')
      emitTourAction('nav_dashboard_clicked')
      return
    }
    if (tabId === 'squad') {
      setSquadStatutFilter('all')
      setTab('squad')
      emitTourAction('nav_squad_clicked')
      return
    }
    if (tabId === 'matches') {
      if (navTarget === 'matches') setMatchesSubTab('lineup')
      setTab('matches')
      emitTourAction('nav_matches_clicked')
      return
    }
    if (tabId === 'chat') {
      setTab('chat')
      emitTourAction('nav_chat_clicked')
      return
    }
    setTab(tabId)
  }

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

        <nav className="sidebar-nav" aria-label="Onglets" data-tour="sidebar-nav-list">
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
              data-tour-locked={navTarget !== null ? 'Cliquez sur l’onglet mis en avant' : undefined}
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
                {CREATE_MENU_OPTIONS.map(opt => {
                  const isTarget = navTarget === opt.tab
                  const isLocked = navTarget !== null && !isTarget
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      className={`side-sub-btn${isTarget ? ' demo-tour-nav-target' : ''}`}
                      data-tour={`nav-${opt.id}`}
                      data-tour-id={`nav-${opt.id}`}
                      data-tour-locked={isLocked ? 'Cliquez sur l’onglet mis en avant' : undefined}
                      aria-current={s.tab === opt.tab ? 'page' : undefined}
                      onClick={() => handleCreateOptionClick(opt)}
                    >
                      <Icon name={opt.icon} size={16} />
                      <span style={{ flex: 1 }}>{opt.label}</span>
                      {opt.id === 'medical' && activeMedicalCount > 0 && (
                        <span className="side-count num">{activeMedicalCount}</span>
                      )}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {NAV_TABS.map(item => {
            const isTarget = navTarget === item.id
            const isLocked = navTarget !== null && !isTarget
            return (
              <button
                key={item.id}
                type="button"
                className={`side-tab${isTarget ? ' demo-tour-nav-target' : ''}`}
                data-tour={`nav-${item.id}`}
                data-tour-id={`nav-${item.id}`}
                data-tour-locked={isLocked ? 'Cliquez sur l’onglet mis en avant' : undefined}
                title={mini ? item.label : undefined}
                aria-current={s.tab === item.id ? 'page' : undefined}
                onClick={() => handleNavTabClick(item.id)}
              >
                <Icon name={item.icon} size={19} />
                <span className="hide-mini">{item.label}</span>
              </button>
            )
          })}
        </nav>

        <div className="sidebar-footer">
          <span className="demo-chip-side hide-mini">
            {s.supabaseLive ? 'Espace club connecté' : 'DONNÉES DÉMO'}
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
            title={s.supabaseLive ? 'Synchroniser les données du club' : 'Synchronisation club prête'}
            onClick={() => void syncSeedToSupabase()}
          >
            <Icon name="database" size={17} />
            <span className="hide-mini">
              {s.supabaseLive
                ? s.syncStatus === 'syncing'
                  ? 'Synchro…'
                  : `Synchronisé${s.pendingSync ? ` (${s.pendingSync})` : ''}`
                : 'Données club prêtes'}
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
        {NAV_TABS.map(item => {
          const isTarget = navTarget === item.id
          const isLocked = navTarget !== null && !isTarget
          return (
            <button
              key={item.id}
              type="button"
              className={`bottom-tab${isTarget ? ' demo-tour-nav-target' : ''}`}
              data-tour={`nav-${item.id}`}
              data-tour-id={`nav-${item.id}`}
              data-tour-locked={isLocked ? 'Cliquez sur l’onglet mis en avant' : undefined}
              aria-current={s.tab === item.id ? 'page' : undefined}
              onClick={() => handleNavTabClick(item.id)}
            >
              <Icon name={item.icon} size={20} />
              <span>{item.shortLabel}</span>
              {item.id === 'medical' && activeMedicalCount > 0 && (
                <span className="tab-badge num">{activeMedicalCount}</span>
              )}
            </button>
          )
        })}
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
