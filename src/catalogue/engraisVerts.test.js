import { describe, it, expect } from 'vitest'
import { chargerEngraisVerts, ENGRAIS_VERTS, REGLES_ENGRAIS_VERTS, formaterSemis } from './engraisVerts.js'

const e = (o = {}) => ({
  cle: 'x', nom: 'X',
  famille: { valeur: 'Poacées', source: 'gbif' },
  semis: { debut: 4, fin: 8, texte: 'avril à août', source: 'rhs-engrais-verts' },
  ...o,
})

describe('catalogue des engrais verts (#17)', () => {
  it('livre les espèces de la RHS et de la SNHF, aucune refusée', () => {
    expect(chargerEngraisVerts().refuses).toEqual([])
    expect(ENGRAIS_VERTS.length).toBe(20)
    expect(REGLES_ENGRAIS_VERTS.length).toBeGreaterThan(0)
  })

  it('les engrais verts des familles choux et légumineuses portent leur groupe de rotation', () => {
    const groupe = cle => ENGRAIS_VERTS.find(x => x.cle === cle).groupeRotation?.valeur
    expect(groupe('moutarde-blanche')).toBe('choux')
    expect(groupe('vesce-hiver')).toBe('legumineuses')
    expect(groupe('seigle-vesce')).toBe('legumineuses')
    expect(groupe('phacelie')).toBeUndefined()
  })

  it('refuse une espèce dont une valeur cite une source inconnue', () => {
    const r = chargerEngraisVerts({ especes: [e({ famille: { valeur: 'Poacées', source: 'inconnue' } })] })
    expect(r.especes).toEqual([])
    expect(r.refuses[0].raisons.join()).toContain('source inconnue')
  })

  it('refuse une espèce sans semis ou sans famille', () => {
    expect(chargerEngraisVerts({ especes: [e({ semis: undefined })] }).refuses[0].raisons.join()).toContain('semis')
    expect(chargerEngraisVerts({ especes: [e({ famille: undefined })] }).refuses[0].raisons.join()).toContain('famille')
  })

  it('refuse un groupe de rotation inconnu', () => {
    const r = chargerEngraisVerts({ especes: [e({ groupeRotation: { valeur: 'fruits', source: 'gbif' } })] })
    expect(r.refuses[0].raisons.join()).toContain('groupe')
  })

  it('signale les dates britanniques', () => {
    expect(formaterSemis({ texte: 'mars à juin', repere: 'britannique' })).toBe('mars à juin (repère britannique)')
    expect(formaterSemis({ texte: 'avril à août' })).toBe('avril à août')
  })
})
