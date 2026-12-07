// Source Météo-France, données quotidiennes (CDC F2.5, #27) : extrait enregistré du
// fichier des Yvelines (voir enregistrements/LISEZMOI.md).
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  HOTE, urlListe, fichiersDeLaPeriode, lireStations, stationLaPlusProche, distanceKm, joursDeStation,
} from './meteoFrance.js'
import { indicateursGel } from './gelees.js'

const lire = nom => readFileSync(new URL(`./enregistrements/${nom}`, import.meta.url))
const liste = lire('meteo-france-liste-Q_78.xml').toString('utf8')
const extrait = () => new Response(lire('meteo-france-Q_78-extrait.csv.gz')).body
const fluxDeTexte = texte => new Response(new Blob([texte]).stream().pipeThrough(new CompressionStream('gzip'))).body

const PERIODE_CDC = { debut: '1994-07-01', fin: '2024-06-30', saisons: 30 }
const PERIODE_COURTE = { debut: '2018-07-01', fin: '2024-06-30', saisons: 6 }

describe('fichiers du département', () => {
  it('liste les fichiers d’un département sur l’hôte déclaré, sans coordonnée', () => {
    expect(HOTE).toBe('meteofrance.s3.sbg.io.cloud.ovh.net')
    expect(urlListe('78')).toBe('https://meteofrance.s3.sbg.io.cloud.ovh.net/?list-type=2&prefix=data/synchro_ftp/BASE/QUOT/Q_78_')
  })

  it('garde les fichiers températures qui couvrent la période, d’après leur nom', () => {
    const base = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE/QUOT/'
    expect(fichiersDeLaPeriode(liste, '78', PERIODE_CDC)).toEqual([`${base}Q_78_previous-1950-2024_RR-T-Vent.csv.gz`])
    expect(fichiersDeLaPeriode(liste, '78', { debut: '1996-07-01', fin: '2026-06-30', saisons: 30 })).toEqual([
      `${base}Q_78_previous-1950-2024_RR-T-Vent.csv.gz`,
      `${base}Q_78_latest-2025-2026_RR-T-Vent.csv.gz`,
    ])
  })

  it('refuse une période que les fichiers ne couvrent pas', () => {
    expect(() => fichiersDeLaPeriode(liste, '78', { debut: '2026-07-01', fin: '2027-06-30', saisons: 1 })).toThrow(/2027/)
    expect(() => fichiersDeLaPeriode('<ListBucketResult></ListBucketResult>', '78', PERIODE_CDC)).toThrow(/Aucun fichier/)
  })
})

describe('lecture du fichier quotidien (CSV compressé, décompression native)', () => {
  it('lit les stations et leurs températures minimales sur la période', async () => {
    const stations = await lireStations([extrait()], PERIODE_COURTE)
    expect([...stations.keys()].sort()).toEqual(['78486002', '78620001', '78621001', '78646002'])
    const trappes = stations.get('78621001')
    expect(trappes).toMatchObject({ num: '78621001', nom: 'TRAPPES', lat: 48.774333, lon: 2.009833, altitude: 167 })
    expect(trappes.tmin.length).toBe(2192)
    expect(trappes.tmin.every(Number.isFinite)).toBe(true)
  })

  it('une valeur douteuse (code qualité 2) ou absente compte comme manquante', async () => {
    const csv = [
      'NUM_POSTE;NOM_USUEL;LAT;LON;ALTI;AAAAMMJJ;RR;QRR;TN;QTN',
      '1;A;45;1;100;20200701;0;1;-1.5;1',
      '1;A;45;1;100;20200702;0;1;-2.0;2',
      '1;A;45;1;100;20200703;0;1;;',
      '1;A;45;1;100;20190101;0;1;-9;1',
    ].join('\n') + '\n'
    const stations = await lireStations([fluxDeTexte(csv)], { debut: '2020-07-01', fin: '2020-07-03', saisons: 0 })
    expect([...stations.get('1').tmin]).toEqual([-1.5, NaN, NaN])
  })
})

describe('station la plus proche ayant une série complète', () => {
  it('distance sur la sphère terrestre', () => {
    expect(distanceKm({ lat: 48.803333, lon: 2.09 }, { lat: 48.750667, lon: 2.1135 })).toBeCloseTo(6.1, 1)
  })

  it('écarte une station plus proche à laquelle il manque un jour', async () => {
    const stations = await lireStations([extrait()], PERIODE_COURTE)
    // au pied de la station Versailles-INRAE, à qui il manque un jour sur la période
    const choix = stationLaPlusProche(stations, { lat: 48.803333, lon: 2.09 })
    expect(choix.station.nom).toBe('TOUSSUS LE NOBLE')
    expect(choix.distanceKm).toBeCloseTo(6.1, 1)
    expect(choix.ecartees.map(s => s.nom)).toEqual(['VERSAILLES- INRAE'])
  })

  it('aucune station complète : null', async () => {
    const stations = await lireStations([extrait()], { debut: '1994-07-01', fin: '2024-06-30', saisons: 30 })
    stations.delete('78621001')
    expect(stationLaPlusProche(stations, { lat: 48.8, lon: 2.1 })).toBeNull()
  })
})

describe('référence du CDC §11 : Trappes 1995-2024', () => {
  it('médiane 07/04, 1 année sur 5 au 17/04, extrême 07/05, 30 années de gel', async () => {
    const stations = await lireStations([extrait()], PERIODE_CDC)
    const gel = indicateursGel(joursDeStation(stations.get('78621001'), PERIODE_CDC))
    expect(gel.derniere).toEqual({ mediane: '04-07', quintile: '04-17', extreme: '05-07', anneesAvecGel: 30 })
    expect(gel.saisons).toBe(30)
    expect(gel.saisonsIncompletes).toBe(0)
  })
})
