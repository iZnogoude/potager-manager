import React from 'react'
import { AppProvider, useApp } from './AppContext'
import Wizard from './components/wizard/Wizard'
import Toolbar from './components/canvas/Toolbar'
import GardenCanvas from './components/canvas/GardenCanvas'
import RightPanel from './components/panels/RightPanel'
import AdminPage from './components/admin/AdminPage'
import ArrosagePage from './components/arrosage/ArrosagePage'

function AppInner() {
  const { wizardDone, page } = useApp()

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
