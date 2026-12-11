// @vitest-environment jsdom
// Vérification axe-core de tous les écrans hors plan (CDC §5 Accessibilité, #37).
// RÈGLE : tout écran ajouté à l'application doit être ajouté ici (voir CONTRIBUTING.md).
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../App'
import { db, setSetting } from '../db/database'
import { violations, doublures } from './axe'

doublures()

async function viderBase() {
  for (const t of db.tables) await t.clear()
}
async function terrainPret() {
  await setSetting('terrain', { nom: 'Test', longueur: 20, largeur: 10, nord: 0 })
  await setSetting('wizardDone', true)
  const niv = await db.niveaux.add({ nom: 'Bas', altitudeCm: 0, x: 0, y: 0, w: 500, h: 300 })
  await db.planches.add({ nom: 'Planche 1', largeurCm: 120, longueurCm: 300, x: 10, y: 10, niveauId: niv, connexion: 'nonconn' })
  await db.arbres.add({ essence: 'Chêne', hauteurCm: 800, rayonCouronneM: 3, x: 200, y: 200 })
  await db.cuves.add({ nom: 'Cuve 1', capaciteL: 1000, niveauId: niv, hauteurSupportCm: 0, x: 80, y: 80 })
}
async function ouvrir(nomBouton) {
  const u = userEvent.setup()
  const rendu = render(<App />)
  if (nomBouton) await u.click(await screen.findByRole('button', { name: nomBouton }))
  else await screen.findByRole('button', { name: 'Arrosage' })
  return { ...rendu, u }
}
const ok = async (c) => expect(await violations(c)).toEqual([])

beforeEach(viderBase)
afterEach(cleanup)

describe('assistant de départ', () => {
  it('tous les pas passent axe', async () => {
    const u = userEvent.setup()
    const { container } = render(<App />)
    await screen.findByRole('button', { name: /commencer|c'est parti|suivant/i })
    await ok(container)
    // on avance jusqu'au récapitulatif en remplissant ce qu'il faut
    for (let i = 0; i < 7; i++) {
      if (i === 1) {
        await u.type(screen.getByLabelText(/Nom de la propriété/), 'Test')
        await u.type(screen.getByLabelText(/Longueur/), '20')
        await u.type(screen.getByLabelText(/Largeur/), '10')
      }
      for (const ajout of [/Ajouter un niveau/, /Ajouter une cuve/]) {
        const bouton = screen.queryByRole('button', { name: ajout })
        if (bouton) { await u.click(bouton); await u.click(bouton) }
      }
      await ok(container)
      const suivant = screen.queryAllByRole('button').find(b => /suivant|commencer|c'est parti/i.test(b.textContent) && !b.disabled)
      if (!suivant) break
      await u.click(suivant)
    }
  })
})

describe('plan (hors canvas) : barre d’outils et panneau de droite', () => {
  it('plan avec objets', async () => {
    await terrainPret()
    const { container } = await ouvrir()
    await screen.findByText('Planche 1')
    await ok(container)
  })
  it('menus Ajouter et Filtres ouverts', async () => {
    await terrainPret()
    const { container, u } = await ouvrir()
    await u.click(await screen.findByRole('button', { name: /Ajouter un objet/ }))
    await ok(container)
    await u.click(screen.getByRole('button', { name: /Filtres/ }))
    await ok(container)
  })
  it('ombres portées : réglage date et heure, sans puis avec position', async () => {
    await terrainPret()
    const { container, u } = await ouvrir()
    await u.click(await screen.findByRole('button', { name: /Filtres/ }))
    await u.click(screen.getByRole('button', { name: /Ombres portées/ }))
    const reglage = await screen.findByRole('region', { name: 'Ombres portées' })
    expect(reglage.textContent).toMatch(/Renseignez la position du terrain/)
    await ok(container)
    cleanup()
    await setSetting('terrain', { nom: 'Test', longueur: 20, largeur: 10, nord: 0, lat: 45, lon: 0 })
    const second = await ouvrir()
    await second.u.click(await screen.findByRole('button', { name: /Filtres/ }))
    await second.u.click(screen.getByRole('button', { name: /Ombres portées/ }))
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2025-06-21' } })
    fireEvent.change(screen.getByLabelText(/Heure/), { target: { value: '0' } })
    expect(screen.getByText(/Soleil couché/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText(/Heure/), { target: { value: '720' } })
    expect(screen.getByRole('region', { name: 'Ombres portées' }).textContent).toMatch(/Soleil à \d+° au-dessus de l’horizon/)
    expect(screen.getByText('12:00')).toBeTruthy()
    await ok(second.container)
  })
  it('éditeur de planche (tous les onglets)', async () => {
    await terrainPret()
    const { container, u } = await ouvrir()
    await u.click(await screen.findByRole('button', { name: /Planche 1/ }))
    await ok(container)
    for (const t of container.querySelectorAll('.editor-tab')) { await u.click(t); await ok(container) }
  })
  it('éditeur de planche : bac trop large, quantités, enregistrement', async () => {
    await terrainPret()
    const { container, u } = await ouvrir()
    await u.click(await screen.findByRole('button', { name: /Planche 1/ }))
    await u.selectOptions(screen.getByLabelText('Type de planche'), 'bac')
    await u.type(screen.getByLabelText('Profondeur du bac (cm)'), '35')
    const largeur = screen.getByLabelText('Largeur (cm)')
    await u.clear(largeur)
    await u.type(largeur, '160')
    expect(container.querySelector('.conseil-planche [role=status]').textContent).toMatch(/1,5 m/)
    expect(container.textContent).toMatch(/Mélange de remplissage/)
    await ok(container)
    await u.click(screen.getByRole('button', { name: /Enregistrer/ }))
    await waitFor(async () => expect((await db.planches.toArray())[0]).toMatchObject({ type: 'bac', profondeurCm: 35 }))
  })
  it('secteurs : ajout, saisie, zone d’un élément', async () => {
    await terrainPret()
    const { container, u } = await ouvrir()
    await u.click(await screen.findByRole('button', { name: /Ajouter un objet/ }))
    await u.click(screen.getByRole('button', { name: /Secteur : vent/ }))
    await u.click(await screen.findByRole('button', { name: /Vent dominant/ }))
    await u.selectOptions(screen.getByLabelText('Le vent vient de'), 'Nord-ouest')
    await ok(container)
    await u.click(screen.getByRole('button', { name: /Enregistrer/ }))
    await waitFor(async () => expect((await db.secteurs.toArray())[0]).toMatchObject({ type: 'vent', direction: 315 }))
    await u.click(screen.getByRole('button', { name: /Chêne/ }))
    await u.selectOptions(screen.getByLabelText(/Zone \(fréquence de visite\)/), '3')
    await ok(container)
    await u.click(screen.getByRole('button', { name: /Enregistrer/ }))
    await waitFor(async () => expect((await db.arbres.toArray())[0].zone).toBe(3))
  })
  for (const [type, nom] of [['arbre', /Chêne/], ['cuve', /Cuve 1/], ['niveau', /Bas/]]) {
    it(`éditeur ${type}`, async () => {
      await terrainPret()
      const { container, u } = await ouvrir()
      await u.click(await screen.findByRole('button', { name: nom }))
      await ok(container)
    })
  }
})

describe('à propos', () => {
  it('licences, dépôt, données « à décider » et sources, passe axe', async () => {
    await terrainPret()
    const { container } = await ouvrir('À propos')
    await screen.findByRole('heading', { name: 'À propos' })
    expect(screen.getByRole('link', { name: /github\.com\/iZnogoude\/potager-manager/ })).toBeTruthy()
    expect(container.textContent).toMatch(/dexie 4\.[\d.]+ — Apache-2\.0/)
    expect(container.textContent).toMatch(/À décider/)
    expect(screen.getByRole('heading', { name: 'Sources et crédits' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Données météo : Open-Meteo\.com/ }).getAttribute('href')).toBe('https://open-meteo.com/')
    await ok(container)
  })
  it('accessible depuis l’assistant, avec retour', async () => {
    const u = userEvent.setup()
    const { container } = render(<App />)
    await u.click(await screen.findByRole('button', { name: 'À propos et licences' }))
    await ok(container)
    await u.click(screen.getByRole('button', { name: /Retour à l/ }))
    expect(screen.getByRole('button', { name: 'À propos et licences' })).toBeTruthy()
  })
})

describe('grainothèque', () => {
  it('ajout d’un lot, alerte de péremption, passe axe', async () => {
    await terrainPret()
    const { container, u } = await ouvrir('Grainothèque')
    await screen.findByRole('heading', { name: 'Grainothèque' })
    await ok(container)
    await screen.findByRole('option', { name: 'Tomate' })
    await u.selectOptions(screen.getByLabelText('Plante'), 'Tomate')
    await u.type(screen.getByLabelText('Année des graines'), '2001')
    await u.click(screen.getByRole('button', { name: /Ajouter$/ }))
    await screen.findByText(/Trop anciennes/)
    await ok(container)
  })
})

describe('onglet Cultures d’une planche avec alerte', () => {
  it('liste, alerte et formulaire passent axe', async () => {
    await terrainPret()
    const [planche] = await db.planches.toArray()
    const a = await db.plantes.add({ nom: 'A' }), b = await db.plantes.add({ nom: 'B' })
    await db.associations.add({ relation: 'defavorable', niveau: 'tradition', affirmation: 'A gêne B.', plantes1Ids: [a], plantes2Ids: [b], planteIds: [a, b] })
    for (const planteId of [a, b]) await db.cultures.add({ plancheId: planche.id, planteId, saison: 2027 })
    const { container, u } = await ouvrir()
    await u.click(await screen.findByRole('button', { name: /Planche 1/ }))
    await u.click(screen.getByRole('button', { name: 'cultures' }))
    await screen.findAllByText(/Mauvaise association/)
    await ok(container)
  })
})

describe('page Calendrier', () => {
  it('sans puis avec date de gel', async () => {
    await terrainPret()
    const [planche] = await db.planches.toArray()
    const planteId = await db.plantes.add({ nom: 'Radis', miseEnPlace: { options: [{ mode: 'semis', semaines: { min: -4, max: -4 } }] } })
    await db.cultures.add({ plancheId: planche.id, planteId, saison: new Date().getFullYear() })
    const { container } = await ouvrir('Calendrier')
    await screen.findByRole('button', { name: 'Saisir ma date de gel' })
    await ok(container)
    await setSetting('gel', { derniere: { mediane: '04-15', quintile: null }, premiere: null, risque: 'mediane' })
    await screen.findByRole('heading', { name: 'Radis — Planche 1' })
    await ok(container)
  })
})

describe('page Au jardin', () => {
  it('formulaire de saisie rapide : récolte avec quantité', async () => {
    await terrainPret()
    const { container, u } = await ouvrir('Au jardin')
    await screen.findByRole('button', { name: 'Noter' })
    await ok(container)
    await u.click(screen.getByRole('button', { name: 'Récolté' }))
    await screen.findByLabelText('Quantité récoltée')
    await ok(container)
  })
})

describe('page Récoltes', () => {
  it('vide puis avec une récolte', async () => {
    await terrainPret()
    const [planche] = await db.planches.toArray()
    const { container } = await ouvrir('Récoltes')
    await screen.findByText(/Aucune récolte notée/)
    await ok(container)
    const planteId = await db.plantes.add({ nom: 'Radis' })
    await db.journal.add({ plancheId: planche.id, planteId, type: 'recolte', date: '2027-05-01', quantite: 1, unite: 'kg', note: '' })
    await screen.findByRole('table')
    await ok(container)
  })
})

describe('page Arrosage', () => {
  it('besoin en eau, autonomie et toiture (F1.5)', async () => {
    await terrainPret()
    const planche = await db.planches.toCollection().first()
    const cuve = await db.cuves.toCollection().first()
    await db.connexions.add({ sourceId: cuve.id, sourceType: 'cuve', cibleId: planche.id, cibleType: 'planche' })
    const planteId = await db.plantes.add({ nom: 'Tomate essai', origine: 'jardinier', kc: { ini: 0.6, mid: 1.15, end: 0.8, source: 'jardinier' } })
    await db.cultures.add({ plancheId: planche.id, planteId, saison: new Date().getFullYear(), surfaceM2: null })
    const { container, u } = await ouvrir('Arrosage')
    await u.type(await screen.findByLabelText(/^ET0/), '5')
    await u.click(screen.getByRole('button', { name: "Enregistrer l'ET0" }))
    await u.selectOptions(await screen.findByLabelText('Stade : Tomate essai, Planche 1'), 'pleine')
    // 1,15 × 5 mm × 3,6 m² = 20,7 L ; 1000 L / 20,7 = 48 jours
    expect(await screen.findByText(/20,7 L par jour/)).toBeTruthy()
    expect(screen.getByText('48 jours')).toBeTruthy()

    await u.type(screen.getByLabelText('Pluie (mm)'), '12')
    await u.click(screen.getByRole('button', { name: 'Enregistrer la pluie' }))
    await u.type(screen.getByLabelText('Toiture vers Cuve 1 (m² au sol)'), '30')
    await u.click(screen.getByRole('button', { name: 'Enregistrer la toiture de Cuve 1' }))
    expect(await screen.findByText('360 L')).toBeTruthy()
    expect(screen.getByText(/coefficient de ruissellement/)).toBeTruthy()
    expect((await db.cuves.get(cuve.id)).surfaceToitureM2).toBe(30)
    await ok(container)
  })
  it('ET0 et pluie reprises du climat du terrain (F2.5, #28)', async () => {
    await terrainPret()
    const parMois = Array.from({ length: 12 }, (_, i) => ({ mois: i + 1, pluieMm: 40, et0Mm: 60, ecartMm: -20, annees: 30 }))
    parMois[3] = { mois: 4, pluieMm: 50.5, et0Mm: 73.3, ecartMm: -22.8, annees: 30 }
    await db.climat.add({ source: 'open-meteo', calculeLe: '2026-12-07T10:00:00.000Z', periode: { saisons: 30 }, eau: { parMois } })
    const { container, u } = await ouvrir('Arrosage')
    await u.selectOptions(await screen.findByLabelText('Mois du climat à reprendre'), '4')
    await u.click(screen.getByRole('button', { name: 'Reprendre du climat du terrain' }))
    await waitFor(async () => expect(screen.getByLabelText(/^ET0/).value).toBe('2.4'))
    expect(screen.getByLabelText('Pluie (mm)').value).toBe('50.5')
    expect(screen.getByText(/Repris du climat du terrain : avril/)).toBeTruthy()
    await ok(container)
  })
  it('vide', async () => {
    await terrainPret()
    const { container } = await ouvrir('Arrosage')
    await ok(container)
  })
  it('avec du matériel déplié', async () => {
    await terrainPret()
    const { container, u } = await ouvrir('Arrosage')
    const nouveau = await screen.findByRole('button', { name: /Nouveau matériel/ })
    await u.click(nouveau)
    await u.click(await screen.findByRole('button', { name: /En service/ }))
    await ok(container)
  })
  it('matériel saisi : repères sourcés, refus puis avertissement par planche (F1.11)', async () => {
    await terrainPret()
    const planche = await db.planches.toCollection().first()
    const cuve = await db.cuves.toCollection().first()
    await db.cuves.update(cuve.id, { hauteurCuveCm: 100 })
    await db.connexions.add({ sourceId: cuve.id, sourceType: 'cuve', cibleId: planche.id, cibleType: 'planche' })
    await db.materielArrosage.add({ nom: 'Ligne A', type: 'tuyau-poreux', actif: true })
    const { container, u } = await ouvrir('Arrosage')
    await u.click(await screen.findByRole('button', { name: /Ligne A/ }))
    expect(screen.getByText(/BluSoak \(prévu pour la gravité\)/)).toBeTruthy()

    await u.type(screen.getByLabelText('Pression minimale (bar)'), '0,5')
    await u.type(screen.getByLabelText('Pression maximale (bar)'), '0,2')
    await u.click(screen.getByRole('button', { name: /Sauver/ }))
    expect(screen.getByRole('alert').textContent).toContain('dépasse')

    await u.clear(screen.getByLabelText('Pression maximale (bar)'))
    await u.type(screen.getByLabelText('Source de ces valeurs'), 'Notice')
    await u.click(screen.getByRole('checkbox', { name: 'Planche 1' }))
    await u.click(screen.getByRole('button', { name: /Sauver/ }))
    expect(await screen.findByText(/Pression insuffisante même cuve pleine/)).toBeTruthy()
    expect((await db.materielArrosage.toArray())[0]).toMatchObject({ pressionMinBar: 0.5, pressionMaxBar: null, source: 'Notice', plancheIds: [planche.id] })
    await ok(container)
  })
})

describe('page Administration : chaque onglet', () => {
  it('parcourt les onglets', async () => {
    await terrainPret()
    const { container, u } = await ouvrir('Administration')
    const onglets = [...container.querySelectorAll('.admin-nav-btn')]
    expect(onglets.length).toBeGreaterThanOrEqual(7)
    for (const o of onglets) {
      await u.click(o)
      expect(await violations(container), o.textContent).toEqual([])
    }
  })
})

describe('onglet Terrain : carte facultative', () => {
  it('carte affichée : passe axe', async () => {
    await terrainPret()
    await setSetting('carteActive', true)
    const { container } = await ouvrir('Administration')
    await screen.findByRole('application', { name: /Carte OpenStreetMap/ })
    await ok(container)
  })
})

describe('onglet Plantes : fiche et formulaire de correction', () => {
  it('liste, fiche sourcée et formulaire passent axe', async () => {
    await terrainPret()
    const { container, u } = await ouvrir('Administration')
    await u.click(await screen.findByRole('button', { name: /Plantes/ }))
    await u.click(await screen.findByRole('button', { name: 'Voir la fiche Tomate' }))
    await screen.findByRole('heading', { name: 'Tomate', level: 3 })
    await ok(container)
    await u.click(screen.getByRole('button', { name: 'Corriger la fiche' }))
    await ok(container)
  })
})

describe('onglet Associations : consultation filtrée', () => {
  it('liste et filtre par plante passent axe', async () => {
    await terrainPret()
    const { container, u } = await ouvrir('Administration')
    await u.click(await screen.findByRole('button', { name: /Associations/ }))
    await screen.findAllByRole('article')
    await ok(container)
    await u.selectOptions(screen.getByLabelText('Filtrer par plante'), 'Tomate')
    await ok(container)
  })
})

describe('page Ravageurs et auxiliaires', () => {
  it('liste, fiche dépliée et filtre par plante passent axe', async () => {
    await terrainPret()
    const { container, u } = await ouvrir('Ravageurs et auxiliaires')
    await u.click(await screen.findByText('Mildiou de la tomate'))
    expect(screen.getByText(/fil de cuivre/).closest('li').textContent).toMatch(/Mythe/)
    await ok(container)
    await u.selectOptions(screen.getByLabelText('Pour la plante'), 'Melon')
    await screen.findByRole('heading', { name: 'Ce qui peut l’attaquer' })
    expect(screen.getByText('Pucerons')).toBeTruthy()
    expect(screen.getByText('Syrphes')).toBeTruthy()
    expect(screen.queryByText('Mouche de la carotte')).toBeNull()
    await ok(container)
  })
  it('depuis la fiche d’une plante', async () => {
    await terrainPret()
    const { container, u } = await ouvrir('Administration')
    await u.click(await screen.findByRole('button', { name: /Plantes/ }))
    await u.click(await screen.findByRole('button', { name: 'Voir la fiche Carotte' }))
    await screen.findByText('Mouche de la carotte')
    await ok(container)
  })
})

describe('page Plan de rotation', () => {
  it('plan, intercultures et catalogue d’engrais verts passent axe', async () => {
    await terrainPret()
    const { container, u } = await ouvrir('Plan de rotation')
    const an = new Date().getFullYear()
    await ok(container)
    await u.selectOptions(await screen.findByLabelText(`Groupe de Planche 1 en ${an}`), 'Choux')
    await screen.findByText(`Entre ${an} (Choux) et ${an + 1} (Pommes de terre et tomates)`)
    expect(screen.getAllByText('Pommes de terre et tomates').length).toBeGreaterThan(0)
    const choix = screen.getByLabelText(new RegExp(`Entre ${an} \\(Choux\\)`))
    expect([...choix.options].map(o => o.textContent).join()).not.toMatch(/Moutarde/)
    await u.selectOptions(choix, 'phacelie')
    await ok(container)
  })
})

describe('page Climat du terrain', () => {
  it('sans analyse, puis avec une analyse enregistrée', async () => {
    await terrainPret()
    const { container } = await ouvrir('Climat du terrain')
    await screen.findByRole('heading', { name: 'Climat du terrain' })
    await ok(container)
    await db.climat.add({
      source: 'open-meteo', position: { lat: 48.8, lon: 2 }, cellule: { lat: 48.82, lon: 1.98, altitude: 180 },
      periode: { debut: '1994-07-01', fin: '2024-06-30', saisons: 30 }, calculeLe: '2026-12-07T10:00:00.000Z',
      gel: {
        saisons: 30, saisonsIncompletes: 0, joursDeGelParAn: 45.6, saisonSansGel: { medianeJours: 224, annees: 29 },
        derniere: { mediane: '04-09', quintile: '04-17', extreme: '04-28', anneesAvecGel: 30 },
        premiere: { mediane: null, quintile: null, extreme: '10-21', anneesAvecGel: 12 },
      },
    })
    await screen.findByRole('table', { name: /Dates de gelée/ })
    await screen.findByRole('button', { name: 'Reprendre ces dates' })
    expect(screen.getByText(/15 années de gel ou moins/)).toBeTruthy()
    await ok(container)
  })
})

describe('page Météo à venir', () => {
  it('depuis la barre d’outils, désactivée', async () => {
    await terrainPret()
    const { container } = await ouvrir('Météo à venir')
    await screen.findByRole('checkbox', { name: /Autoriser les prévisions/ })
    await ok(container)
  })
})

describe('page Créer mon potager', () => {
  it('étapes, plants, liste de courses et matériel passent axe ; une planche s’ouvre sur le plan', async () => {
    await terrainPret()
    const an = new Date().getFullYear()
    const [planche] = await db.planches.toArray()
    const [cuve] = await db.cuves.toArray()
    // Cuve posée au même niveau que la planche, support 50 cm, haute de 100 cm
    await db.cuves.update(cuve.id, { hauteurSupportCm: 50, hauteurCuveCm: 100 })
    await db.planches.update(planche.id, { type: 'pleine-terre' })
    await db.connexions.add({ sourceType: 'cuve', sourceId: cuve.id, cibleType: 'planche', cibleId: planche.id })
    const planteId = await db.plantes.add({ nom: 'Ma laitue', origine: 'jardinier', espacementCm: { min: 18, max: 23, source: 'csu-720' } })
    await db.cultures.add({ plancheId: planche.id, planteId, saison: an })
    await db.planches.add({ nom: 'Planche 2', largeurCm: 100, longueurCm: 100, x: 400, y: 10 })
    const { container, u } = await ouvrir('Créer mon potager')
    await screen.findByRole('heading', { name: 'Créer mon potager' })
    expect(screen.getByRole('heading', { name: /Terrain et eau.*Fait/ })).toBeTruthy()
    expect(screen.getByRole('heading', { name: /Observer le terrain.*À faire/ })).toBeTruthy()
    // 120 × 300 cm, laitue 18 à 23 cm : 65 à 96 plants
    const table = await screen.findByRole('table', { name: `Nombre de plants par planche (${an})` })
    expect(table.textContent).toMatch(/65 à 96/)
    expect(screen.getByText(/Carton :/).textContent).toMatch(/3,6 m²/)
    expect(screen.getByText(/Planche 2 \(type de planche à choisir\)/)).toBeTruthy()
    expect(screen.getByText(/aucune cuve raccordée/)).toBeTruthy()
    expect(screen.getByText(/0,049 bar cuve presque vide, 0,147 bar cuve pleine/)).toBeTruthy()
    await ok(container)
    await u.click(screen.getAllByRole('button', { name: 'Planche 2' })[0])
    await screen.findByDisplayValue('Planche 2')
  })

  it('l’assistant de départ mène au parcours', async () => {
    const u = userEvent.setup()
    render(<App />)
    await u.click(await screen.findByRole('button', { name: /Commencer/ }))
    await u.type(screen.getByLabelText(/Nom de la propriété/), 'Test')
    await u.type(screen.getByLabelText(/Longueur/), '20')
    await u.type(screen.getByLabelText(/Largeur/), '10')
    for (let i = 0; i < 5; i++) await u.click(screen.getByRole('button', { name: /Suivant/ }))
    await u.click(screen.getByRole('button', { name: /Démarrer mon potager/ }))
    await screen.findByRole('heading', { name: 'Créer mon potager' })
  })
})

describe('onglet Sauvegarde : import et confirmation', () => {
  it('fichier chargé, puis confirmation de remplacement, Échap annule', async () => {
    await terrainPret()
    const { exporterDonnees } = await import('../db/sauvegarde')
    const contenu = JSON.stringify(await exporterDonnees())
    const { container, u } = await ouvrir('Administration')
    await u.click(await screen.findByRole('button', { name: /Sauvegarde/ }))
    await ok(container)
    await u.upload(container.querySelector('input[type="file"]'), new File([contenu], 'sauvegarde.json', { type: 'application/json' }))
    await screen.findByText('Que faire de ce fichier ?')
    await ok(container)
    await u.click(screen.getByLabelText(/Remplacer/))
    await u.click(screen.getByRole('button', { name: /Remplacer mes données/ }))
    const dialogue = await screen.findByRole('alertdialog')
    await ok(container)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Annuler' }))
    await u.keyboard('{Escape}')
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(dialogue.isConnected).toBe(false)
  })
})

describe('clavier seul', () => {
  it('Échap ferme le menu Ajouter et rend le focus à son bouton', async () => {
    await terrainPret()
    const { u } = await ouvrir()
    const bouton = await screen.findByRole('button', { name: 'Ajouter un objet' })
    await u.click(bouton)
    expect(bouton.getAttribute('aria-expanded')).toBe('true')
    await u.keyboard('{Escape}')
    expect(bouton.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(bouton)
  })

  it('la page courante est annoncée (aria-current)', async () => {
    await terrainPret()
    const { u } = await ouvrir()
    expect(screen.getByRole('button', { name: 'Plan' }).getAttribute('aria-current')).toBe('page')
    await u.click(screen.getByRole('button', { name: 'Arrosage' }))
    expect(screen.getByRole('button', { name: 'Arrosage' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('button', { name: 'Plan' }).getAttribute('aria-current')).toBeNull()
  })

  it('l’assistant se parcourt à la tabulation : tout élément actif est atteignable', async () => {
    const u = userEvent.setup()
    render(<App />)
    await screen.findByRole('button', { name: /commencer|c'est parti|suivant/i })
    // aucun élément interactif ne doit être exclu de l'ordre de tabulation
    const exclus = document.querySelectorAll('button[tabindex="-1"], input[tabindex="-1"], [tabindex]:not([tabindex="0"]):not([tabindex="-1"])')
    expect(exclus.length).toBe(0)
    await u.tab()
    expect(document.activeElement.tagName).toBe('BUTTON')
  })
})

describe('le contrôle voit bien les défauts', () => {
  it('signale un bouton sans nom et un champ sans libellé', async () => {
    const { container } = render(<div><button><svg /></button><input /></div>)
    const v = await violations(container)
    expect(v.join(' ')).toMatch(/button-name/)
    expect(v.join(' ')).toMatch(/label/)
  })
})
