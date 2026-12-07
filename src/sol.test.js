import { describe, it, expect, beforeEach } from 'vitest'
import { db } from './db/database.js'
import { importerDonnees, exporterDonnees, REGLES_FUSION } from './db/sauvegarde.js'
import SOURCES from './data/sources.json'
import SOL from './data/sol.json'
import {
  classeTexture, pourcentagesBocal, lecturePh, vitesseDrainage, lectureDrainage,
  conseilsSol, lireDiagnostic, enregistrerDiagnostic, supprimerDiagnostic, lireDiagnostics, diagnosticPourZone,
} from './sol.js'

const IDS = new Set(SOURCES.sources.map(s => s.id))

describe('données du diagnostic (src/data/sol.json)', () => {
  it('ne cite que des sources décrites dans sources.json', () => {
    const cites = JSON.stringify(SOL).match(/"source":\s*"[^"]+"/g).map(m => m.split('"')[3])
    expect(cites.length).toBeGreaterThan(0)
    for (const id of cites) expect(IDS.has(id), id).toBe(true)
  })
  it('chaque méthode porte des étapes et au moins une source', () => {
    for (const m of Object.values(SOL.methodes)) {
      expect(m.etapes.length).toBeGreaterThan(0)
      expect(m.sources.length).toBeGreaterThan(0)
      for (const id of m.sources) expect(IDS.has(id), id).toBe(true)
    }
  })
})

describe('texture par le test du boudin (FAO GSP P01b)', () => {
  it('pas de boule : sableux ; boule sans ruban : sable limoneux', () => {
    expect(classeTexture({ boule: false })).toMatchObject({ cle: 'sable', finesse: 'grossiere' })
    expect(classeTexture({ boule: true, ruban: false })).toMatchObject({ cle: 'sable-limoneux', finesse: 'grossiere' })
  })
  it('longueur du ruban : ≤ 2,5 cm limon, 2,5 à 5 cm limon argileux, > 5 cm argile', () => {
    expect(classeTexture({ boule: true, ruban: true, rubanCm: 2.5, toucher: 'neutre' }).cle).toBe('limon')
    expect(classeTexture({ boule: true, ruban: true, rubanCm: 4, toucher: 'neutre' }).cle).toBe('limon-argileux')
    expect(classeTexture({ boule: true, ruban: true, rubanCm: 5, toucher: 'neutre' }).cle).toBe('limon-argileux')
    expect(classeTexture({ boule: true, ruban: true, rubanCm: 6, toucher: 'neutre' }).cle).toBe('argile')
  })
  it('le toucher précise la variante (table 1 de la FAO)', () => {
    expect(classeTexture({ boule: true, ruban: true, rubanCm: 1, toucher: 'rugueux' })).toMatchObject({ cle: 'limon-sableux', finesse: 'grossiere' })
    expect(classeTexture({ boule: true, ruban: true, rubanCm: 1, toucher: 'doux' })).toMatchObject({ cle: 'limon-silteux', finesse: 'moyenne' })
    expect(classeTexture({ boule: true, ruban: true, rubanCm: 3, toucher: 'rugueux' }).cle).toBe('limon-argilo-sableux')
    expect(classeTexture({ boule: true, ruban: true, rubanCm: 8, toucher: 'doux' })).toMatchObject({ cle: 'argile-silteuse', finesse: 'fine' })
  })
  it('sans toucher, donne la famille ; test incomplet : null', () => {
    expect(classeTexture({ boule: true, ruban: true, rubanCm: 3 })).toMatchObject({ cle: 'famille-limon-argileux', finesse: 'fine' })
    expect(classeTexture({ boule: true, ruban: true })).toBeNull()
    expect(classeTexture({})).toBeNull()
  })
})

describe('test du bocal (CSU #214, Clemson HGIC 1656)', () => {
  it('pourcentage = épaisseur de la couche ÷ épaisseur totale', () => {
    expect(pourcentagesBocal({ sableCm: 2, limonCm: 1.5, argileCm: 0.5 })).toEqual({ sable: 50, limon: 38, argile: 13 })
  })
  it('null si une couche manque', () => {
    expect(pourcentagesBocal({ sableCm: 2, limonCm: 1 })).toBeNull()
    expect(pourcentagesBocal({ sableCm: 0, limonCm: 0, argileCm: 0 })).toBeNull()
  })
})

describe('lecture du pH (RHS)', () => {
  it('bandes de la RHS', () => {
    expect(lecturePh(4.5).cle).toBe('tres-acide')
    expect(lecturePh(5).cle).toBe('tres-acide')
    expect(lecturePh(5.5).cle).toBe('acide')
    expect(lecturePh(6.5).cle).toBe('moderement-acide')
    expect(lecturePh(7).cle).toBe('moderement-acide')
    expect(lecturePh(7.5).cle).toBe('alcalin')
  })
  it('hors des bandes publiées (3 à 8) : pas de lecture inventée', () => {
    expect(lecturePh(8.5)).toBeNull()
    expect(lecturePh(2)).toBeNull()
    expect(lecturePh(null)).toBeNull()
  })
})

describe('drainage (UC IPM, RHS)', () => {
  it('vitesse en cm/h depuis la baisse et la durée', () => {
    expect(vitesseDrainage({ baisseCm: 9, dureeH: 3 })).toBe(3)
    expect(vitesseDrainage({ baisseCm: 9 })).toBeNull()
  })
  it('eau restante après 24 h : drainage trop lent', () => {
    expect(lectureDrainage({ eauApres24h: true }).cle).toBe('lent')
  })
  it('2,5 à 5 cm/h : rythme conseillé ; en dehors : hors repère, sans verdict inventé', () => {
    expect(lectureDrainage({ baisseCm: 9, dureeH: 3 }).cle).toBe('bon')
    expect(lectureDrainage({ baisseCm: 3, dureeH: 3 }).cle).toBe('plus-lent')
    expect(lectureDrainage({ baisseCm: 30, dureeH: 3 }).cle).toBe('plus-rapide')
    expect(lectureDrainage({})).toBeNull()
  })
})

describe('conseils pour le choix de planche (RHS)', () => {
  const cles = d => conseilsSol(d).map(c => c.cle)
  it('couche imperméable ou nappe haute : bac surélevé', () => {
    expect(cles({ coucheImpermeable: true })).toContain('bac-impermeable')
    expect(cles({ nappeHaute: true })).toContain('bac-nappe')
    expect(conseilsSol({ coucheImpermeable: true }).find(c => c.cle === 'bac-impermeable')).toMatchObject({ typePlanche: 'bac', source: 'rhs-sols-humides' })
  })
  it('texture grossière ou fine : matière organique', () => {
    expect(cles({ boule: false })).toEqual(expect.arrayContaining(['grossiere-mo', 'grossiere-arrosage']))
    expect(cles({ boule: true, ruban: true, rubanCm: 8, toucher: 'neutre' })).toContain('fine-mo')
  })
  it('calcaire (mousse au vinaigre) et pH très acide', () => {
    expect(cles({ vinaigre: true })).toContain('calcaire')
    expect(cles({ ph: 4.8 })).toContain('tres-acide')
  })
  it('drainage lent : matière organique, une brouette par m²', () => {
    expect(cles({ eauApres24h: true })).toContain('drainage-lent')
  })
  it('chaque conseil porte une source connue ; diagnostic vide : aucun conseil', () => {
    for (const c of conseilsSol({ coucheImpermeable: true, nappeHaute: true, boule: false, vinaigre: true, ph: 4, eauApres24h: true })) {
      expect(IDS.has(c.source), c.cle).toBe(true)
      expect(c.texte).toBeTruthy()
    }
    expect(conseilsSol({})).toEqual([])
  })
})

async function vider() { for (const t of db.tables) await t.clear() }
const sauvegarde = (schema, tables) => ({ application: 'potager-manager', format: 1, schema, tables })

describe('table sol (schéma 13, #23)', () => {
  beforeEach(vider)

  it('enregistre, met à jour et supprime un diagnostic, du plus récent au plus ancien', async () => {
    const id = await enregistrerDiagnostic({ date: '2026-03-01', zone: null, ph: 6.5 })
    await enregistrerDiagnostic({ date: '2026-04-01', zone: 2, ph: 7 })
    await enregistrerDiagnostic({ id, date: '2026-03-01', zone: null, ph: 6.8 })
    let liste = await lireDiagnostics()
    expect(liste.map(d => [d.date, d.ph])).toEqual([['2026-04-01', 7], ['2026-03-01', 6.8]])
    await supprimerDiagnostic(id)
    liste = await lireDiagnostics()
    expect(liste).toHaveLength(1)
  })

  it('diagnostic d\'une zone : le plus récent de la zone, sinon celui du terrain entier', async () => {
    await enregistrerDiagnostic({ date: '2026-03-01', zone: null, ph: 6 })
    await enregistrerDiagnostic({ date: '2026-02-01', zone: 1, ph: 7 })
    await enregistrerDiagnostic({ date: '2026-05-01', zone: 1, ph: 7.5 })
    expect((await diagnosticPourZone(1)).ph).toBe(7.5)
    expect((await diagnosticPourZone(2)).ph).toBe(6)
    expect((await diagnosticPourZone(null)).ph).toBe(6)
    await db.sol.clear()
    expect(await diagnosticPourZone(1)).toBeNull()
  })

  it('a sa règle de fusion, est exporté et importé', async () => {
    expect(REGLES_FUSION.sol).toEqual({ type: 'ajout' })
    await enregistrerDiagnostic({ date: '2026-03-01', zone: 2, ph: 6.5 })
    await importerDonnees(sauvegarde(13, { sol: [{ id: 1, date: '2026-04-01', zone: null, ph: 7 }] }), 'fusionner')
    expect(await db.sol.count()).toBe(2)
    expect((await exporterDonnees()).tables.sol).toHaveLength(2)
  })

  it('une sauvegarde au schéma 12 s\'importe et la table sol reste vide', async () => {
    await importerDonnees(sauvegarde(12, { planches: [{ id: 1, nom: 'A' }] }), 'remplacer')
    expect(await db.sol.count()).toBe(0)
    expect(await db.planches.count()).toBe(1)
  })
})

describe('saisie d\'un diagnostic (formulaire)', () => {
  const base = { date: '2026-03-01', zone: '', boule: '', ruban: '', rubanCm: '', toucher: '', bocalSableCm: '', bocalLimonCm: '', bocalArgileCm: '',
    ph: '', phMethode: '', vinaigre: '', drainageMethode: '', baisseCm: '', dureeH: '', eauApres24h: '', nappeHaute: '', coucheImpermeable: '', notes: '' }

  it('convertit les champs : nombres (virgule acceptée), oui/non, zone, vides à null', () => {
    const r = lireDiagnostic({ ...base, zone: '2', boule: 'oui', ruban: 'oui', rubanCm: '3,5', toucher: 'doux', ph: '6,8', vinaigre: 'non', notes: ' au fond ' })
    expect(r.ok).toBe(true)
    expect(r.valeur).toMatchObject({ date: '2026-03-01', zone: 2, boule: true, ruban: true, rubanCm: 3.5, toucher: 'doux', ph: 6.8, vinaigre: false, notes: 'au fond', baisseCm: null, eauApres24h: null })
  })
  it('date obligatoire ; nombre hors bornes refusé avec un message clair', () => {
    expect(lireDiagnostic({ ...base, date: '' })).toMatchObject({ ok: false, message: expect.stringMatching(/date/i) })
    expect(lireDiagnostic({ ...base, ph: '15' })).toMatchObject({ ok: false, message: expect.stringMatching(/pH du sol/) })
  })
  it('un diagnostic sans aucun relevé est refusé', () => {
    expect(lireDiagnostic(base)).toMatchObject({ ok: false, message: expect.stringMatching(/au moins un/) })
  })
})
