// Module climat (CDC F2.5, §11) : entrée publique, accès réseau injecté, réponse
// Open-Meteo enregistrée (voir enregistrements/LISEZMOI.md).
import { describe, it, expect, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  arrondirPosition, periodeParDefaut, requeteOpenMeteo, analyserClimat,
  enregistrerAnalyse, derniereAnalyse, gelPropose, lireClimatActive, activerClimat,
} from './index.js'
import { db } from '../db/database.js'
import { exporterDonnees } from '../db/sauvegarde.js'

const enregistrement = JSON.parse(readFileSync(new URL('./enregistrements/open-meteo-48.8-2.0-1994-2024.json', import.meta.url), 'utf8'))
const TRAPPES = { lat: 48.774333, lon: 2.009833 }
const PERIODE_CDC = { debut: '1994-07-01', fin: '2024-06-30', saisons: 30 }

beforeEach(async () => { await db.climat.clear(); await db.settings.clear() })

describe('ce qui part sur le réseau', () => {
  it('arrondit les coordonnées à 0,1°', () => {
    expect(arrondirPosition(TRAPPES)).toEqual({ lat: 48.8, lon: 2 })
    expect(arrondirPosition({ lat: '43.1667', lon: '1.0500' })).toEqual({ lat: 43.2, lon: 1.1 })
    expect(arrondirPosition({ lat: -0.04, lon: 0 })).toEqual({ lat: 0, lon: 0 })
    expect(arrondirPosition({})).toBeNull()
  })

  it('période par défaut : les 30 dernières saisons juillet-juin complètes', () => {
    expect(periodeParDefaut(new Date('2026-12-07'))).toEqual({ debut: '1996-07-01', fin: '2026-06-30', saisons: 30 })
    // en juillet, la saison qui vient de finir n'est pas encore entièrement publiée
    expect(periodeParDefaut(new Date('2026-07-15'))).toEqual({ debut: '1995-07-01', fin: '2025-06-30', saisons: 30 })
  })

  it('une seule requête vers l’hôte déclaré, avec seulement position arrondie et période', () => {
    const r = requeteOpenMeteo(arrondirPosition(TRAPPES), PERIODE_CDC)
    expect(r.hote).toBe('archive-api.open-meteo.com')
    expect(r.url).toBe('https://archive-api.open-meteo.com/v1/archive?latitude=48.8&longitude=2&start_date=1994-07-01&end_date=2024-06-30&daily=temperature_2m_min&timezone=auto')
  })
})

describe('analyse sur la réponse enregistrée (référence CDC §11, point arrondi 48,8 / 2,0)', () => {
  const telecharger = async url => {
    expect(url).toBe(requeteOpenMeteo({ lat: 48.8, lon: 2 }, PERIODE_CDC).url)
    return enregistrement
  }

  it('retrouve les gelées de référence et calcule les autres indicateurs', async () => {
    const a = await analyserClimat({ position: TRAPPES, periode: PERIODE_CDC, telecharger, maintenant: new Date('2026-12-07T10:00:00Z') })
    expect(a.source).toBe('open-meteo')
    expect(a.position).toEqual({ lat: 48.8, lon: 2 })
    expect(a.cellule).toEqual({ lat: 48.822495, lon: 1.9830508, altitude: 180 })
    expect(a.periode).toEqual(PERIODE_CDC)
    expect(a.calculeLe).toBe('2026-12-07T10:00:00.000Z')
    expect(a.gel.derniere).toEqual({ mediane: '04-09', quintile: '04-17', extreme: '04-28', anneesAvecGel: 30 })
    expect(a.gel.premiere).toEqual({ mediane: '11-17', quintile: '11-03', extreme: '10-21', anneesAvecGel: 30 })
    expect(a.gel.saisonSansGel).toEqual({ medianeJours: 224, annees: 29 })
    expect(a.gel.joursDeGelParAn).toBe(45.6)
    expect(a.gel.saisons).toBe(30)
    expect(a.gel.saisonsIncompletes).toBe(0)
    // seuls les indicateurs sont gardés, pas les données brutes
    expect(JSON.stringify(a).length).toBeLessThan(2000)
  })

  it('refuse une position absente sans rien envoyer', async () => {
    let appels = 0
    await expect(analyserClimat({ position: {}, periode: PERIODE_CDC, telecharger: async () => { appels++ } }))
      .rejects.toThrow(/position du terrain/)
    expect(appels).toBe(0)
  })

  it('rend lisible une erreur de l’API ou une réponse inattendue', async () => {
    await expect(analyserClimat({ position: TRAPPES, periode: PERIODE_CDC, telecharger: async () => ({ error: true, reason: 'Parameter invalid' }) }))
      .rejects.toThrow(/Open-Meteo.*Parameter invalid/)
    await expect(analyserClimat({ position: TRAPPES, periode: PERIODE_CDC, telecharger: async () => ({ daily: {} }) }))
      .rejects.toThrow(/réponse inattendue/)
  })
})

describe('résultats gardés hors ligne', () => {
  it('table `climat` : la dernière analyse se relit et part dans l’export', async () => {
    const a = await analyserClimat({ position: TRAPPES, periode: PERIODE_CDC, telecharger: async () => enregistrement })
    await enregistrerAnalyse(a)
    expect(await derniereAnalyse()).toMatchObject({ source: 'open-meteo', gel: a.gel })
    const fichier = await exporterDonnees()
    expect(fichier.tables.climat).toHaveLength(1)
    expect(fichier.tables.climat[0].gel.derniere.mediane).toBe('04-09')
  })

  it('fonction désactivée par défaut', async () => {
    expect(await lireClimatActive()).toBe(false)
    await activerClimat(true)
    expect(await lireClimatActive()).toBe(true)
  })
})

describe('date de gel proposée', () => {
  const analyse = { gel: { derniere: { mediane: '04-09', quintile: '04-17' }, premiere: { mediane: '11-17' } } }

  it('reprend médiane et quintile de printemps, médiane d’automne, et garde le risque choisi', () => {
    expect(gelPropose(analyse, null)).toEqual({ derniere: { mediane: '04-09', quintile: '04-17' }, premiere: '11-17', risque: 'mediane' })
    expect(gelPropose(analyse, { risque: 'quintile' }).risque).toBe('quintile')
  })

  it('rien à proposer sans médiane de printemps (15 années de gel ou moins)', () => {
    expect(gelPropose({ gel: { derniere: { mediane: null, quintile: null }, premiere: { mediane: null } } }, null)).toBeNull()
  })

  it('rien à proposer si la dernière gelée tombe avant le 1er janvier (hors du calendrier de saisie)', () => {
    expect(gelPropose({ gel: { derniere: { mediane: '12-20', quintile: '01-05' }, premiere: { mediane: '11-17' } } }, null)).toBeNull()
  })
})
