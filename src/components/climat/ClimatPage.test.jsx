// @vitest-environment jsdom
// Écran Climat du terrain, 1 : gelées Open-Meteo (F2.5, #26).
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ClimatPage from './ClimatPage'
import { db, setSetting, getSetting } from '../../db/database'
import { violations } from '../../a11y/axe'
const ok = async c => expect(await violations(c)).toEqual([])
import enregistrement from '../../climat/enregistrements/open-meteo-48.8-2.0-1994-2024.json'
import climadiagRecherche from '../../climat/enregistrements/climadiag-recherche-trappes.json'
import climadiagTrappes from '../../climat/enregistrements/climadiag-78621.json'
import listeQ78 from '../../climat/enregistrements/meteo-france-liste-Q_78.xml?raw'


beforeEach(async () => {
  await db.settings.clear()
  await db.climat.clear()
})
afterEach(cleanup)

describe('page Climat du terrain', () => {
  it('désactivée par défaut : rien ne part, le bouton reste inactif', async () => {
    await setSetting('terrain', { nom: 'Essai', lat: 48.774333, lon: 2.009833 })
    const appels = []
    const { container } = render(<ClimatPage telecharger={async url => { appels.push(url); return Response.json(enregistrement) }} />)
    const case_ = await screen.findByRole('checkbox', { name: /Autoriser la connexion à un service météo/ })
    expect(case_.checked).toBe(false)
    expect(screen.getByRole('button', { name: "Lancer l'analyse" }).disabled).toBe(true)
    expect(screen.getByText('Aucune analyse enregistrée.')).toBeTruthy()
    expect(appels).toEqual([])
    expect(await violations(container)).toEqual([])
  })

  it('sans position du terrain : explique quoi faire, aucun envoi possible', async () => {
    await setSetting('climatActive', true)
    render(<ClimatPage telecharger={async () => { throw new Error('ne doit pas être appelé') }} />)
    expect(await screen.findByText(/Position du terrain non renseignée/)).toBeTruthy()
    expect(screen.getByRole('button', { name: "Lancer l'analyse" }).disabled).toBe(true)
  })

  it('montre ce qui part, lance l’analyse, affiche les résultats et l’attribution, reprend les dates', async () => {
    const user = userEvent.setup()
    await setSetting('terrain', { nom: 'Essai', lat: 48.774333, lon: 2.009833 })
    await setSetting('gel', { derniere: { mediane: '04-15', quintile: null }, premiere: null, risque: 'mediane' })
    await db.plantes.clear()
    await db.plantes.bulkAdd([
      { nom: 'Betterave', germination: { min: 4, plageOptimale: { min: 10, max: 29 }, source: 'osu-germination' } },
      { nom: 'Haricot', germination: { min: 16, plageOptimale: { min: 16, max: 29 }, source: 'osu-germination' } },
      { nom: 'Sans fiche' },
    ])
    const appels = []
    const { container } = render(<ClimatPage telecharger={async url => { appels.push(url); return Response.json(enregistrement) }} />)

    await user.click(await screen.findByRole('checkbox', { name: /Autoriser la connexion/ }))
    // écran d'information avant envoi
    expect(await screen.findByText(/latitude 48,8, longitude 2, arrondies à 0,1°/)).toBeTruthy()
    expect(screen.getByText('archive-api.open-meteo.com')).toBeTruthy()
    expect(screen.getByText(/Période : du 1er juillet \d{4} au 30 juin \d{4} \(30 saisons/)).toBeTruthy()
    expect(appels).toEqual([])

    await user.click(screen.getByRole('button', { name: "Lancer l'analyse" }))
    const table = await screen.findByRole('table', { name: /Dates de gelée/ })
    expect(appels).toHaveLength(1)
    expect(appels[0]).toMatch(/latitude=48\.8&longitude=2&/)
    const ligne = nom => within(table).getByRole('rowheader', { name: nom }).closest('tr')
    expect(ligne('Dernière gelée de printemps').textContent).toMatch(/9 avril.*17 avril.*28 avril.*30 sur 30/)
    expect(ligne("Première gelée d'automne").textContent).toMatch(/17 novembre.*3 novembre.*21 octobre/)
    expect(screen.getByText(/Estimation régionale, pas la vérité de votre jardin/)).toBeTruthy()
    expect(screen.getByText(/224 jours sans gel/)).toBeTruthy()
    expect(screen.getByRole('link', { name: /Open-Meteo\.com, réanalyse ERA5/ }).getAttribute('href')).toBe('https://open-meteo.com/')
    expect(screen.getByRole('link', { name: 'CC BY 4.0' })).toBeTruthy()
    expect(await db.climat.count()).toBe(1)

    // #28 : eau, sol, chaleur, tendance
    const eau = screen.getByRole('table', { name: /Pluie et évapotranspiration/ })
    expect(within(eau).getByRole('rowheader', { name: 'Avril' }).closest('tr').textContent).toMatch(/50,5.*73,3.*−22,8/)
    expect(within(eau).getByRole('rowheader', { name: 'Décembre' }).closest('tr').textContent).toMatch(/66,9.*15,3.*\+51,6/)
    const sol = await screen.findByRole('table', { name: /Température du sol/ })
    expect(within(sol).getByRole('rowheader', { name: 'Betterave' }).closest('tr').textContent)
      .toMatch(/4 °C.*19 janvier.*déjà atteint au 1er janvier 14 années.*10 °C.*2 avril/)
    expect(within(sol).getByRole('rowheader', { name: 'Haricot' }).closest('tr').textContent).toMatch(/16 °C.*27 mai/)
    expect(screen.getByText(/5,2 jours par an à 30 °C ou plus/)).toBeTruthy()
    const tendance = screen.getByRole('table', { name: /Tendance/ })
    expect(within(tendance).getByRole('rowheader', { name: /Dernière gelée/ }).closest('tr').textContent).toMatch(/9 avril.*3 avril.*6 jours plus tôt/)
    expect(within(tendance).getByRole('rowheader', { name: /Première gelée/ }).closest('tr').textContent).toMatch(/13 novembre.*22 novembre.*9 jours plus tard/)
    expect(within(tendance).getByRole('rowheader', { name: /30 °C ou plus/ }).closest('tr').textContent).toMatch(/3,7.*6,7/)

    await user.click(await screen.findByRole('button', { name: 'Reprendre ces dates' }))
    expect(await screen.findByRole('status')).toBeTruthy()
    expect(await getSetting('gel')).toEqual({ derniere: { mediane: '04-09', quintile: '04-17' }, premiere: '11-17', risque: 'mediane' })
    expect(await violations(container)).toEqual([])
  })

  it('station Météo-France : département, ce qui part (aucune coordonnée), station, distance et écart d’altitude', async () => {
    const user = userEvent.setup()
    await setSetting('terrain', { nom: 'Essai', lat: 48.774333, lon: 2.009833, altitude: 150 })
    await setSetting('climatActive', true)
    const { readFile } = await import('node:fs/promises')
    const extrait = await readFile(`${process.cwd()}/src/climat/enregistrements/meteo-france-Q_78-extrait.csv.gz`)
    const appels = []
    const telecharger = async url => {
      appels.push(url)
      if (url.includes('list-type=2')) return new Response(listeQ78)
      return new Response(extrait)
    }
    const { container } = render(<ClimatPage telecharger={telecharger} periode={{ debut: '1994-07-01', fin: '2024-06-30', saisons: 30 }} />)
    await user.click(await screen.findByRole('radio', { name: /Station Météo-France la plus proche/ }))
    const dep = await screen.findByRole('combobox', { name: /Département de la station/ })
    expect(screen.getByRole('button', { name: "Lancer l'analyse" }).disabled).toBe(true)
    await user.selectOptions(dep, '78')
    expect(await screen.findByText(/Le numéro du département : 78\. Aucune coordonnée/)).toBeTruthy()
    expect(screen.getByText('meteofrance.s3.sbg.io.cloud.ovh.net')).toBeTruthy()
    expect(appels).toEqual([])
    await ok(container)

    await user.click(screen.getByRole('button', { name: "Lancer l'analyse" }))
    const table = await screen.findByRole('table', { name: /Dates de gelée/ }, { timeout: 5000 })
    expect(appels).toHaveLength(2)
    expect(appels.join()).not.toMatch(/48\.7|2\.00/)
    expect(screen.getByText(/Station Météo-France : TRAPPES/).closest('p').textContent).toMatch(/à 0 km du terrain, altitude 167 m : 17 m plus haut que le terrain/)
    const ligne = within(table).getByRole('rowheader', { name: 'Dernière gelée de printemps' }).closest('tr')
    expect(ligne.textContent).toMatch(/7 avril.*17 avril.*7 mai.*30 sur 30/)
    expect(screen.getByRole('link', { name: /Météo-France, données climatologiques/ })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Licence Ouverte 2.0' })).toBeTruthy()
    await ok(container)
  })

  it('période de 10 ou 20 ans en option, avec un avertissement', async () => {
    const user = userEvent.setup()
    await setSetting('terrain', { nom: 'Essai', lat: 48.774333, lon: 2.009833 })
    await setSetting('climatActive', true)
    const { container } = render(<ClimatPage telecharger={async () => { throw new Error('ne doit pas être appelé') }} />)
    const duree = await screen.findByRole('combobox', { name: /Période analysée/ })
    expect(duree.value).toBe('30')
    expect(screen.queryByText(/une seule saison atypique/)).toBeNull()
    await user.selectOptions(duree, '10')
    expect(await screen.findByText(/une seule saison atypique pèse lourd/)).toBeTruthy()
    expect(screen.getByText(/Période : du 1er juillet \d{4} au 30 juin \d{4} \(10 saisons/)).toBeTruthy()
    expect((await getSetting('climatChoix')).annees).toBe(10)
    await ok(container)
  })

  it('affiche une erreur lisible si le service échoue, sans rien enregistrer', async () => {
    const user = userEvent.setup()
    await setSetting('terrain', { lat: 48.77, lon: 2.01 })
    await setSetting('climatActive', true)
    render(<ClimatPage telecharger={async () => Response.json({ error: true, reason: 'Too many requests' }, { status: 429 })} />)
    await user.click(await screen.findByRole('button', { name: "Lancer l'analyse" }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/Analyse impossible.*Too many requests/)
    expect(await db.climat.count()).toBe(0)
  })
})

describe('projections de jours très chauds (#29)', () => {
  it('à part de l’historique : commune choisie, fourchettes, attribution ; rien ne part sans autorisation', async () => {
    const user = userEvent.setup()
    const appels = []
    const telecharger = async url => {
      appels.push(url)
      return Response.json(url.includes('libelle_commune') ? climadiagRecherche : climadiagTrappes)
    }
    const { container } = render(<ClimatPage telecharger={telecharger} />)
    const champ = await screen.findByRole('textbox', { name: /Nom de la commune/ })
    expect(screen.getByRole('button', { name: 'Chercher la commune' }).disabled).toBe(true)

    await user.click(screen.getByRole('checkbox', { name: /Autoriser la connexion/ }))
    expect(screen.getByText('tabular-api.data.gouv.fr')).toBeTruthy()
    await user.type(champ, 'trappes')
    await user.click(screen.getByRole('button', { name: 'Chercher la commune' }))
    await user.click(await screen.findByRole('button', { name: 'Trappes (78)' }))

    const table = await screen.findByRole('table', { name: /jours à 35 °C ou plus par an à Trappes/ })
    const ligne = nom => within(table).getByRole('rowheader', { name: nom }).closest('tr').textContent
    expect(ligne('Référence (1976-2005)')).toMatch(/0/)
    expect(ligne('Horizon 2050')).toBe('Horizon 2050134')
    expect(ligne('Horizon 2100')).toBe('Horizon 2100368')
    expect(screen.getByRole('link', { name: /Climadiag Commune/ })).toBeTruthy()
    expect(appels).toHaveLength(2)
    expect((await getSetting('climatProjections')).commune.code).toBe('78621')
    await ok(container)
  })

  it('commune introuvable : le dire', async () => {
    const user = userEvent.setup()
    await setSetting('climatActive', true)
    render(<ClimatPage telecharger={async () => Response.json({ data: [] })} />)
    await user.type(await screen.findByRole('textbox', { name: /Nom de la commune/ }), 'zzz')
    await user.click(screen.getByRole('button', { name: 'Chercher la commune' }))
    expect(await screen.findByText(/Aucune commune trouvée/)).toBeTruthy()
  })
})
