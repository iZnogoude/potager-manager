// Module climat (CDC F2.5, §11) : entrée publique, accès réseau injecté, réponse
// Open-Meteo enregistrée (voir enregistrements/LISEZMOI.md).
import { describe, it, expect, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  arrondirPosition, periodeParDefaut, requeteOpenMeteo, requeteMeteoFrance, analyserClimat,
  enregistrerAnalyse, derniereAnalyse, gelPropose, lireClimatActive, activerClimat,
  lireChoixClimat, enregistrerChoixClimat, DEPARTEMENTS_METEO_FRANCE,
  ANNEES_POSSIBLES, eauProposee, solPourTemperature,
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

  it('10 ou 20 ans en option (tendance récente)', () => {
    expect(ANNEES_POSSIBLES).toEqual([30, 20, 10])
    expect(periodeParDefaut(new Date('2026-12-07'), 10)).toEqual({ debut: '2016-07-01', fin: '2026-06-30', saisons: 10 })
  })

  it('une seule requête vers l’hôte déclaré, avec seulement position arrondie et période', () => {
    const r = requeteOpenMeteo(arrondirPosition(TRAPPES), PERIODE_CDC)
    expect(r.hote).toBe('archive-api.open-meteo.com')
    expect(r.url).toBe('https://archive-api.open-meteo.com/v1/archive?latitude=48.8&longitude=2&start_date=1994-07-01&end_date=2024-06-30&daily=temperature_2m_min%2Ctemperature_2m_max%2Cprecipitation_sum%2Cet0_fao_evapotranspiration%2Csoil_temperature_0_to_7cm_mean&timezone=auto')
  })
})

describe('analyse sur la réponse enregistrée (référence CDC §11, point arrondi 48,8 / 2,0)', () => {
  const telecharger = async url => {
    expect(url).toBe(requeteOpenMeteo({ lat: 48.8, lon: 2 }, PERIODE_CDC).url)
    return Response.json(enregistrement)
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
    expect(JSON.stringify(a).length).toBeLessThan(8000)
  })

  it('refuse une position absente sans rien envoyer', async () => {
    let appels = 0
    await expect(analyserClimat({ position: {}, periode: PERIODE_CDC, telecharger: async () => { appels++ } }))
      .rejects.toThrow(/position du terrain/)
    expect(appels).toBe(0)
  })

  it('rend lisible une erreur de l’API ou une réponse inattendue', async () => {
    await expect(analyserClimat({ position: TRAPPES, periode: PERIODE_CDC, telecharger: async () => Response.json({ error: true, reason: 'Parameter invalid' }, { status: 400 }) }))
      .rejects.toThrow(/Open-Meteo.*Parameter invalid/)
    await expect(analyserClimat({ position: TRAPPES, periode: PERIODE_CDC, telecharger: async () => Response.json({ daily: {} }) }))
      .rejects.toThrow(/réponse inattendue/)
  })
})

// Valeurs attendues recalculées hors de l'application (script Python indépendant) sur la
// même réponse enregistrée : mois complets seulement, médiane des totaux mensuels,
// arrondi au dixième le plus proche (0,05 vers le haut).
describe('eau, sol, chaleur, tendance (#28), sur la réponse enregistrée Open-Meteo', () => {
  const telecharger = async () => Response.json(enregistrement)
  let a
  beforeEach(async () => { a = a ?? await analyserClimat({ position: TRAPPES, periode: PERIODE_CDC, telecharger }) })

  it('pluie et ET0 par mois (médiane des 30 années) et leur différence', () => {
    expect(a.eau.parMois).toHaveLength(12)
    expect(a.eau.parMois[3]).toEqual({ mois: 4, pluieMm: 50.5, et0Mm: 73.3, ecartMm: -22.8, annees: 30 })
    expect(a.eau.parMois[6]).toEqual({ mois: 7, pluieMm: 51, et0Mm: 129.1, ecartMm: -78.1, annees: 30 })
    expect(a.eau.parMois[11]).toEqual({ mois: 12, pluieMm: 66.9, et0Mm: 15.3, ecartMm: 51.6, annees: 30 })
  })

  it('date moyenne où le sol atteint une température (moyenne glissante sur 7 jours, à partir du 1er janvier)', () => {
    expect(a.sol.parSeuil['10']).toEqual({ moyenne: '04-02', annees: 30, desJanvier: 0, jamais: 0 })
    expect(a.sol.parSeuil['16']).toEqual({ moyenne: '05-27', annees: 30, desJanvier: 0, jamais: 0 })
    // déjà atteint au 1er janvier certaines années : compté à part, hors moyenne
    expect(a.sol.parSeuil['4']).toEqual({ moyenne: '01-19', annees: 16, desJanvier: 14, jamais: 0 })
    // pas atteint avant le 30 juin la plupart des années
    expect(a.sol.parSeuil['24']).toEqual({ moyenne: '06-27', annees: 2, desJanvier: 0, jamais: 28 })
    expect(solPourTemperature(a, 9.5)).toBe(a.sol.parSeuil['10'])
    expect(solPourTemperature(a, null)).toBeNull()
  })

  it('jours chauds par an (Tmax ≥ 30 °C et ≥ 35 °C)', () => {
    expect(a.chaleur).toEqual({ jours30ParAn: 5.2, jours35ParAn: 0.6, saisons: 30 })
  })

  it('15 premières et 15 dernières années : décalage des gelées, jours chauds', () => {
    const { premieres, dernieres, decalage } = a.comparaison
    expect(premieres).toEqual({
      de: 1994, a: 2008, derniereGelee: '04-09', premiereGelee: '11-13', anneesAvecGel: 15,
      joursDeGel: 50.8, jours30: 3.7, jours35: 0.4,
    })
    expect(dernieres).toEqual({
      de: 2009, a: 2023, derniereGelee: '04-03', premiereGelee: '11-22', anneesAvecGel: 15,
      joursDeGel: 40.4, jours30: 6.7, jours35: 0.8,
    })
    expect(decalage).toEqual({ derniereGeleeJours: -6, premiereGeleeJours: 9 })
  })

  it('sur 10 ans : moitié / moitié (5 et 5), pas de médiane de gelée', async () => {
    const debut = enregistrement.daily.time.indexOf('2014-07-01')
    const court = { ...enregistrement, daily: Object.fromEntries(Object.entries(enregistrement.daily).map(([k, v]) => [k, v.slice(debut)])) }
    const p10 = { debut: '2014-07-01', fin: '2024-06-30', saisons: 10 }
    const b = await analyserClimat({ position: TRAPPES, periode: p10, telecharger: async () => Response.json(court) })
    expect(b.gel.derniere.mediane).toBeNull()
    expect(b.comparaison.premieres).toMatchObject({ de: 2014, a: 2018, derniereGelee: '04-14', jours30: 7.2 })
    expect(b.comparaison.dernieres).toMatchObject({ de: 2019, a: 2023, derniereGelee: '03-25', jours30: 9.2, jours35: 1.8 })
    // écart entre les dates affichées : 14 avril → 25 mars
    expect(b.comparaison.decalage).toEqual({ derniereGeleeJours: -20, premiereGeleeJours: 10 })
  })

  it('besoin en eau : ET0 du mois ramenée au jour, pluie du mois', () => {
    expect(eauProposee(a, 4)).toEqual({ et0MmJour: 2.4, pluieMm: 50.5, mois: 4 })
    expect(eauProposee(a, 7)).toEqual({ et0MmJour: 4.2, pluieMm: 51, mois: 7 })
    expect(eauProposee(null, 4)).toBeNull()
  })
})

describe('source Météo-France (#27) : station la plus proche, sur l’extrait enregistré des Yvelines', () => {
  const liste = readFileSync(new URL('./enregistrements/meteo-france-liste-Q_78.xml', import.meta.url))
  const extrait = readFileSync(new URL('./enregistrements/meteo-france-Q_78-extrait.csv.gz', import.meta.url))
  const appels = []
  const telecharger = async url => {
    appels.push(url)
    if (url === requeteMeteoFrance('78').url) return new Response(liste)
    if (url.endsWith('/Q_78_previous-1950-2024_RR-T-Vent.csv.gz')) return new Response(extrait)
    return new Response('', { status: 404 })
  }

  it('n’envoie que le numéro du département ; retrouve Trappes et la référence du CDC', async () => {
    appels.length = 0
    const a = await analyserClimat({ source: 'meteo-france', departement: '78', position: TRAPPES, altitude: 150, periode: PERIODE_CDC, telecharger })
    expect(appels).toEqual([
      'https://meteofrance.s3.sbg.io.cloud.ovh.net/?list-type=2&prefix=data/synchro_ftp/BASE/QUOT/Q_78_',
      'https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE/QUOT/Q_78_previous-1950-2024_RR-T-Vent.csv.gz',
    ])
    expect(appels.join()).not.toMatch(/48\.|2\.0/)
    expect(a.source).toBe('meteo-france')
    expect(a.departement).toBe('78')
    expect(a.station).toEqual({ num: '78621001', nom: 'TRAPPES', lat: 48.774333, lon: 2.009833, altitude: 167, distanceKm: 0, ecartAltitudeM: 17 })
    expect(a.stationsEcartees).toEqual([])
    expect(a.gel.derniere).toEqual({ mediane: '04-07', quintile: '04-17', extreme: '05-07', anneesAvecGel: 30 })
  })

  it('#28 : pluie et jours chauds de la station ; ni ET0 ni sol dans ces fichiers', async () => {
    const a = await analyserClimat({ source: 'meteo-france', departement: '78', position: TRAPPES, periode: PERIODE_CDC, telecharger })
    // janvier : un jour de pluie manque une année, ce mois-là est écarté
    expect(a.eau.parMois[0]).toEqual({ mois: 1, pluieMm: 53.2, et0Mm: null, ecartMm: null, annees: 29 })
    expect(a.eau.parMois[11]).toEqual({ mois: 12, pluieMm: 70.7, et0Mm: null, ecartMm: null, annees: 30 })
    expect(a.sol).toBeNull()
    expect(a.chaleur).toEqual({ jours30ParAn: 9.7, jours35ParAn: 1.2, saisons: 30 })
    expect(eauProposee(a, 12)).toEqual({ et0MmJour: null, pluieMm: 70.7, mois: 12 })
  })

  it('sans altitude du terrain : écart d’altitude non calculé', async () => {
    const a = await analyserClimat({ source: 'meteo-france', departement: '78', position: TRAPPES, periode: PERIODE_CDC, telecharger })
    expect(a.station.ecartAltitudeM).toBeNull()
  })

  it('refuse un département inconnu sans rien envoyer, et rend lisible un fichier introuvable', async () => {
    appels.length = 0
    await expect(analyserClimat({ source: 'meteo-france', departement: '', position: TRAPPES, telecharger })).rejects.toThrow(/département/)
    expect(appels).toEqual([])
    await expect(analyserClimat({ source: 'meteo-france', departement: '78', position: TRAPPES, periode: PERIODE_CDC, telecharger: async () => new Response('', { status: 404 }) }))
      .rejects.toThrow(/404/)
  })

  it('liste des départements sourcée, Corse au code 20', () => {
    expect(DEPARTEMENTS_METEO_FRANCE.find(d => d.code === '78').nom).toBe('Yvelines')
    expect(DEPARTEMENTS_METEO_FRANCE.find(d => d.code === '20').nom).toMatch(/Corse/)
  })

  it('choix de la source gardé : Open-Meteo par défaut', async () => {
    expect(await lireChoixClimat()).toEqual({ source: 'open-meteo', departement: '', annees: 30 })
    await enregistrerChoixClimat({ source: 'meteo-france', departement: '78' })
    expect(await lireChoixClimat()).toEqual({ source: 'meteo-france', departement: '78', annees: 30 })
  })
})

describe('résultats gardés hors ligne', () => {
  it('table `climat` : la dernière analyse se relit et part dans l’export', async () => {
    const a = await analyserClimat({ position: TRAPPES, periode: PERIODE_CDC, telecharger: async () => Response.json(enregistrement) })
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
