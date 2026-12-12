import React from 'react'
import { AppProvider, useApp } from './AppContext'
import Wizard from './components/wizard/Wizard'
import Toolbar from './components/canvas/Toolbar'
import GardenCanvas from './components/canvas/GardenCanvas'
import RightPanel from './components/panels/RightPanel'
import AdminPage from './components/admin/AdminPage'
import ArrosagePage from './components/arrosage/ArrosagePage'
import CalendrierPage from './components/calendrier/CalendrierPage'
import RecoltesPage from './components/recoltes/RecoltesPage'
import SemencesPage from './components/semences/SemencesPage'
import RavageursPage from './components/sante/RavageursPage'
import FruitiersPage from './components/fruitiers/FruitiersPage'
import AProposPage from './components/apropos/AProposPage'
import RotationPage from './components/rotation/RotationPage'
import SolPage from './components/sol/SolPage'
import ChaleurPage from './components/chaleur/ChaleurPage'
import ClimatPage from './components/climat/ClimatPage'
import MeteoPage from './components/meteo/MeteoPage'
import CreationPage from './components/creation/CreationPage'
import JardinPage from './components/jardin/JardinPage'

function AppInner() {
  const { wizardDone, page, setPage } = useApp()

  if (wizardDone === null) {
    return (
      <div className="splash">
        <div className="splash-spinner" />
      </div>
    )
  }

  if (!wizardDone) {
    return <Wizard />
  }

  return (
    <div className="app-layout">
      <Toolbar />
      <div className="app-body">
        {page === 'canvas' && (
          <>
            <GardenCanvas />
            <RightPanel />
          </>
        )}
        {page === 'jardin' && (
          <div className="page-scroll">
            <JardinPage />
          </div>
        )}
        {page === 'creation' && (
          <div className="page-scroll">
            <CreationPage />
          </div>
        )}
        {page === 'calendrier' && (
          <div className="page-scroll">
            {/* L'Administration s'ouvre sur l'onglet Terrain, où se saisit la date de gel */}
            <CalendrierPage onSaisirGel={() => setPage('admin')} />
          </div>
        )}
        {page === 'recoltes' && (
          <div className="page-scroll">
            <RecoltesPage />
          </div>
        )}
        {page === 'rotation' && (
          <div className="page-scroll">
            <RotationPage />
          </div>
        )}
        {page === 'sol' && (
          <div className="page-scroll">
            <SolPage />
          </div>
        )}
        {page === 'climat' && (
          <div className="page-scroll">
            {/* L'Administration s'ouvre sur l'onglet Terrain, où se corrigent les dates de gel */}
            <ClimatPage onCorrigerGel={() => setPage('admin')} />
          </div>
        )}
        {page === 'meteo' && (
          <div className="page-scroll">
            <MeteoPage onConseils={() => setPage('chaleur')} />
          </div>
        )}
        {page === 'chaleur' && (
          <div className="page-scroll">
            <ChaleurPage />
          </div>
        )}
        {page === 'semences' && (
          <div className="page-scroll">
            <SemencesPage />
          </div>
        )}
        {page === 'ravageurs' && (
          <div className="page-scroll">
            <RavageursPage />
          </div>
        )}
        {page === 'fruitiers' && (
          <div className="page-scroll">
            <FruitiersPage />
          </div>
        )}
        {page === 'apropos' && (
          <div className="page-scroll">
            <AProposPage />
          </div>
        )}
        {page === 'arrosage' && (
          <div className="page-scroll">
            <ArrosagePage />
          </div>
        )}
        {page === 'admin' && (
          <div className="page-full">
            <AdminPage />
          </div>
        )}
      </div>
    </div>
  )
}

export default function App() {
  return (
    <AppProvider>
      <AppInner />
    </AppProvider>
  )
}
