// Coque principale — Stade Poitevin Rugby (2026-2027)
// Navigation plate 6 onglets, zéro sous-menu caché, blason inversé blanc sur fond sombre,
// météo coulissante optionnelle à gauche et modale « Infos club & staff ».

import { useEffect, useState } from 'react'
import logoCrest from './assets/logo-spr-2021.webp'
import ClubInfoModal from './components/ClubInfoModal'
import { SidebarMeteoPanel, usePoitiersMeteo, WeatherTrigger } from './components/MeteoCard'
import PlayerSheet from './components/PlayerSheet'
import ScopeBar from './components/ScopeBar'
import { Icon, Toasts } from './components/ui'
import { NAV_TABS } from './constants'
import { fmtEuros } from './lib/format'
import { CLUB_INFO, META_INFO } from './lib/seed'
import {
  initSupabaseSync,
  setClubInfoOpen,
  setMeteoOpen,
  setTab,
  setTheme,
  syncSeedToSupabase,
  useApp
} from './store'
import Dashboard from './views/Dashboard'
import LoadWellness from './views/LoadWellness'
import Matches from './views/Matches'
import Medical from './views/Medical'
import PhysicalTests from './views/PhysicalTests'
import Squad from './views/Squad'

export default function App() {
  const s = useApp()
  const [mini, setMini] = useState(false)
  const { meteo, loading: meteoLoading, refresh: refreshMeteo } = usePoitiersMeteo()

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

  return (
    <div className={`app-shell${mini ? ' mini' : ''}`}>
      {/* Barre latérale Desktop (>= 960 px) : blason inversé + STADE POITEVIN + météo coulissante + 6 onglets plats */}
      <aside className="sidebar" aria-label="Navigation principale">
        <div className="sidebar-brand">
          <img
            src={logoCrest}
            alt="Blason Stade Poitevin Rugby 2021 — La Grand'Goule"
            className="brand-crest"
          />
          <div className="hide-mini" style={{ minWidth: 0, flex: 1 }}>
            <div className="brand-title">STADE POITEVIN</div>
            <div className="brand-sub">Rugby · {META_INFO.saison}</div>
          </div>
          <WeatherTrigger
            meteo={meteo}
            open={s.meteoOpen}
            onToggle={handleWeatherToggle}
          />
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              if (!mini) setMeteoOpen(false)
              setMini(m => !m)
            }}
            aria-label={mini ? 'Déplier le menu' : 'Replier le menu'}
            title={mini ? 'Déplier le menu' : 'Replier le menu'}
          >
            <Icon name={mini ? 'chevr' : 'chevl'} size={15} />
          </button>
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
          {NAV_TABS.map(item => {
            const isMed = item.id === 'medical'
            return (
              <button
                key={item.id}
                type="button"
                className="side-tab"
                title={mini ? item.label : undefined}
                aria-current={s.tab === item.id ? 'page' : undefined}
                onClick={() => setTab(item.id)}
              >
                <Icon name={item.icon} size={19} />
                <span className="hide-mini">{item.label}</span>
                {isMed && activeMedicalCount > 0 && (
                  <span className="side-count hide-mini num">{activeMedicalCount}</span>
                )}
              </button>
            )
          })}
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
              <div className="brand-sub">Rugby · {META_INFO.saison}</div>
            </div>
          </div>

          <div className="topbar-actions">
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
          {s.tab === 'load' && <LoadWellness />}

          {/* Pied de page discret + modale « Infos club & staff » */}
          <footer className="app-footer">
            <span className="num">
              <strong>{CLUB_INFO.nom}</strong> · {CLUB_INFO.indicateurs.licenciesAffiche} licenciés · Budget{' '}
              {fmtEuros(CLUB_INFO.indicateurs.budgetEuros2025_2026)} · Réf. {META_INFO.dateReferenceSportive}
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
      <nav className="bottom-nav" aria-label="Navigation mobile">
        {NAV_TABS.map(item => (
          <button
            key={item.id}
            type="button"
            className="bottom-tab"
            aria-current={s.tab === item.id ? 'page' : undefined}
            onClick={() => setTab(item.id)}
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
      <Toasts />
    </div>
  )
}
