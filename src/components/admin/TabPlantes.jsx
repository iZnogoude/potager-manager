import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, ArrowLeft, Pencil, RotateCcw, Trash2, Undo2, X } from 'lucide-react'
import { db } from '../../db/database'
import {
  CHAMPS_SOURCES, corrigerPlante, retablirPlante, sourceDe, niveauDe, NIVEAU_NON_SOURCE, NIVEAUX,
} from '../../catalogue/catalogue'
import {
  plage, miseEnPlace, germination, kc, recolte, valeurSimple,
  GROUPES_ROTATION, RUSTICITES, MODES,
} from '../../catalogue/format'
import { BORNES, lireNombre } from '../../saisie'
import RappelGel from '../gel/RappelGel'
import SantePlante from '../sante/FichesSante'

// ─── Onglet Plantes : catalogue sourcé et plantes du jardinier (CDC F1.2, #9) ──

const LIGNES = [
  ['nomScientifique', 'Nom scientifique', v => <em>{v.valeur}</em>],
  ['famille', 'Famille botanique', v => v.valeur],
  ['groupeRotation', 'Groupe de rotation', v => valeurSimple('groupeRotation', v.valeur)],
  ['frileuse', 'Craint le gel', v => valeurSimple('frileuse', v.valeur)],
  ['rusticite', 'Rusticité', v => valeurSimple('rusticite', v.valeur)],
  ['germination', 'Germination (température du sol)', germination],
  ['semisAbri', 'Semis sous abri', v => `${plage(v.semaines, 'semaines')} avant la mise en place`],
  ['miseEnPlace', 'Mise en place', v => v.options.map(miseEnPlace).join(' ; ou ')],
  ['espacementCm', 'Espacement', v => plage(v, 'cm')],
  ['profondeurCm', 'Profondeur de semis', v => plage(v, 'cm')],
  ['leveeJours', 'Levée', v => plage(v, 'jours')],
  ['recolteJours', 'Durée jusqu\'à la récolte', recolte],
  ['kc', 'Coefficients culturaux (Kc)', kc],
]

const CHAMPS_CONNUS = new Set(['id', 'cle', 'nom', 'origine', 'modifie', 'retiree', 'notes', ...CHAMPS_SOURCES])
const parNom = (a, b) => a.nom.localeCompare(b.nom, 'fr')
const famille = p => (typeof p.famille === 'object' ? p.famille?.valeur : p.famille) || '—'
const frileuse = p => (typeof p.frileuse === 'object' && p.frileuse ? valeurSimple('frileuse', p.frileuse.valeur) : '—')
const origine = p => (p.origine === 'catalogue' ? (p.modifie ? 'Catalogue, corrigée' : 'Catalogue') : 'Votre plante')

function Niveau({ niveau }) {
  if (!niveau) return null
  const classe = Object.keys(NIVEAUX).find(k => NIVEAUX[k] === niveau) ?? 'non-source'
  return <span className={`niveau-badge niveau-${classe}`} title={niveau.sens}>{niveau.libelle}</span>
}

function LigneFiche({ plante, champ, libelle, rendu }) {
  const v = plante[champ]
  let valeur, source = null, niveau = null
  const options = typeof plante.miseEnPlace === 'object' ? plante.miseEnPlace?.options : null
  if ((v === undefined || v === null) && champ === 'semisAbri' && options?.length && !options.some(o => o.mode === 'repiquage')) {
    valeur = <span className="muted">Sans objet (pas de repiquage)</span>
  } else if (v === undefined || v === null) {
    valeur = <span className="muted">Non renseigné{plante.origine === 'catalogue' ? ' (absent des sources lues)' : ''}</span>
  } else if (typeof v !== 'object' || !v.source) {
    const unite = typeof v === 'number' ? (champ.endsWith('Cm') ? ' cm' : champ.endsWith('Jours') ? ' jours' : '') : ''
    valeur = `${String(v.valeur ?? v).replace('.', ',')}${unite}`
    source = 'Ancienne donnée'
    niveau = NIVEAU_NON_SOURCE
  } else {
    valeur = <>{rendu(v)}{v.note && <span className="muted small"> — {v.note}</span>}</>
    const s = sourceDe(v.source)
    source = s ? <span title={s.auteur ? `${s.titre} — ${s.auteur}` : s.titre}>{s.court ?? s.titre}</span> : v.source
    niveau = niveauDe(v.source)
  }
  return (
    <tr>
      <th scope="row">{libelle}</th>
      <td>{valeur}</td>
      <td className="muted">{source}</td>
      <td><Niveau niveau={niveau} /></td>
    </tr>
  )
}

function FichePlante({ plante, onRetour, onCorriger, onSaisirGel }) {
  const [confirmer, setConfirmer] = useState(null) // 'retrait' | 'suppression'
  const [refus, setRefus] = useState('')
  const anciennes = Object.entries(plante).filter(([k, v]) => !CHAMPS_CONNUS.has(k) && v !== null && v !== undefined)

  async function retirer(retiree) {
    await db.plantes.update(plante.id, { retiree })
    setConfirmer(null)
    if (retiree) onRetour()
  }
  async function supprimer() {
    // Une plante notée au journal ne se supprime pas : le bilan des récoltes perdrait son nom
    if (await db.journal.where('planteId').equals(plante.id).count()) {
      setRefus('Cette plante figure dans le journal d\'une planche : retirez-la plutôt de la liste.')
      setConfirmer(null)
      return
    }
    // Une plante cultivée ne se supprime pas : ses cultures perdraient leur nom
    if (await db.cultures.where('planteId').equals(plante.id).count()) {
      setRefus('Cette plante est cultivée dans une planche : retirez d\'abord ces cultures.')
      setConfirmer(null)
      return
    }
    await db.plantes.delete(plante.id)
    onRetour()
  }

  return (
    <div className="admin-tab-content">
      <div className="admin-actions">
        <button className="btn-ghost" onClick={onRetour}><ArrowLeft size={14} aria-hidden="true"/> Retour à la liste</button>
      </div>
      <div className="admin-section-header">
        <h3 className="fiche-titre">{plante.nom}</h3>
        <span className="info-badge">{origine(plante)}{plante.retiree ? ' · retirée' : ''}</span>
      </div>
      <RappelGel onSaisir={onSaisirGel} />
      <table className="admin-table fiche-plante">
        <thead><tr><th scope="col">Donnée</th><th scope="col">Valeur</th><th scope="col">Source</th><th scope="col">Niveau de preuve</th></tr></thead>
        <tbody>
          {LIGNES.map(([champ, libelle, rendu]) => (
            <LigneFiche key={champ} plante={plante} champ={champ} libelle={libelle} rendu={rendu} />
          ))}
        </tbody>
      </table>
      {plante.notes && <p className="muted small">Notes : {plante.notes}</p>}
      {anciennes.length > 0 && (
        <section aria-labelledby="anciennes-donnees" className="info-badge anciennes-donnees">
          <h4 id="anciennes-donnees">Anciennes données (non sourcées)</h4>
          <p className="small">Valeurs d&apos;une version précédente de l&apos;application, sans source. Gardées telles quelles.</p>
          <ul className="small">
            {anciennes.map(([k, v]) => <li key={k}><code>{k}</code> : {String(v)}</li>)}
          </ul>
        </section>
      )}
      <SantePlante planteId={plante.id} niveau="h4" />
      <div className="admin-actions">
        <button className="btn-secondary" onClick={onCorriger}><Pencil size={14} aria-hidden="true"/> Corriger la fiche</button>
        {plante.origine === 'catalogue' && plante.modifie && (
          <button className="btn-secondary" onClick={() => retablirPlante(db, plante.id)}>
            <RotateCcw size={14} aria-hidden="true"/> Rétablir la fiche du catalogue
          </button>
        )}
        {plante.origine === 'catalogue' && plante.retiree && (
          <button className="btn-secondary" onClick={() => retirer(false)}><Undo2 size={14} aria-hidden="true"/> Remettre dans le catalogue</button>
        )}
        {plante.origine === 'catalogue' && !plante.retiree && !confirmer && (
          <button className="btn-ghost" onClick={() => setConfirmer('retrait')}><X size={14} aria-hidden="true"/> Retirer du catalogue</button>
        )}
        {plante.origine !== 'catalogue' && !confirmer && (
          <button className="btn-ghost" onClick={() => setConfirmer('suppression')}><Trash2 size={14} aria-hidden="true"/> Supprimer la plante</button>
        )}
      </div>
      {refus && <p className="field-error" role="alert">{refus}</p>}
      {confirmer && (
        <div className="sauvegarde-confirmation" role="group" aria-label="Confirmation">
          <p className="warn-text small">
            {confirmer === 'retrait'
              ? 'La plante n\'apparaîtra plus dans les listes. Vous pourrez la remettre depuis « Afficher les plantes retirées ».'
              : 'La plante sera supprimée définitivement de ce navigateur.'}
          </p>
          <div className="admin-actions">
            {confirmer === 'retrait'
              ? <button className="btn-primary danger" onClick={() => retirer(true)}>Confirmer le retrait</button>
              : <button className="btn-primary danger" onClick={supprimer}>Confirmer la suppression</button>}
            <button className="btn-ghost" onClick={() => setConfirmer(null)}>Annuler</button>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── formulaire ──────────────────────────────────────────────────────────────
const t = v => (v === undefined || v === null ? '' : String(v).replace('.', ','))
const objet = v => (v && typeof v === 'object' ? v : null)

/** Champs texte du formulaire, groupés par valeur sourcée. */
function etatInitial(p) {
  const g = objet(p.germination), sa = objet(p.semisAbri), e = objet(p.espacementCm), pr = objet(p.profondeurCm)
  const l = objet(p.leveeJours), r = objet(p.recolteJours), k = objet(p.kc)
  return {
    nom: p.nom ?? '',
    notes: p.notes ?? '',
    nomScientifique: { valeur: objet(p.nomScientifique)?.valeur ?? '' },
    famille: { valeur: objet(p.famille)?.valeur ?? (typeof p.famille === 'string' ? p.famille : '') },
    groupeRotation: { valeur: objet(p.groupeRotation)?.valeur ?? '' },
    frileuse: { valeur: objet(p.frileuse) ? (p.frileuse.valeur ? 'oui' : 'non') : '' },
    rusticite: { valeur: objet(p.rusticite)?.valeur ?? '' },
    germination: { min: t(g?.min), optimum: t(g?.optimum) },
    semisAbri: { min: t(sa?.semaines?.min), max: t(sa?.semaines?.max) },
    miseEnPlace: (objet(p.miseEnPlace)?.options ?? []).map(o => ({
      mode: o.mode,
      repere: o.semaines ? 'semaines' : o.solMinC !== undefined ? 'sol' : 'sol-degele',
      min: t(o.semaines?.min), max: t(o.semaines?.max), sol: t(o.solMinC),
    })),
    espacementCm: { min: t(e?.min), max: t(e?.max) },
    profondeurCm: { min: t(pr?.min), max: t(pr?.max) },
    leveeJours: { min: t(l?.min), max: t(l?.max) },
    recolteJours: { min: t(r?.min), max: t(r?.max), depuis: r?.depuis ?? 'semis' },
    kc: { ini: t(k?.ini), mid: t(k?.mid), endMin: t(k?.end?.min), endMax: t(k?.end?.max) },
  }
}

class Refus extends Error {}
const vide = s => String(s ?? '').trim() === ''
function nombre(texte, borne, optionnel = true) {
  const r = lireNombre(texte, borne, { optionnel })
  if (!r.ok) throw new Refus(r.message)
  return r.valeur
}
function intervalle({ min, max }, borne, libelle) {
  if (vide(min) && vide(max)) return null
  const a = nombre(vide(min) ? max : min, borne, false)
  const b = nombre(vide(max) ? min : max, borne, false)
  if (a > b) throw new Refus(`${libelle} : le minimum doit être inférieur ou égal au maximum.`)
  return { min: a, max: b }
}

/** Valeur (sans source) d'un groupe de champs, ou null s'il est vide. */
const LECTEURS = {
  nomScientifique: e => (vide(e.valeur) ? null : { valeur: e.valeur.trim() }),
  famille: e => (vide(e.valeur) ? null : { valeur: e.valeur.trim() }),
  groupeRotation: e => (e.valeur ? { valeur: e.valeur } : null),
  frileuse: e => (e.valeur ? { valeur: e.valeur === 'oui' } : null),
  rusticite: e => (e.valeur ? { valeur: e.valeur } : null),
  germination: e => {
    if (vide(e.min) && vide(e.optimum)) return null
    if (vide(e.min)) throw new Refus('Germination : saisir au moins la température minimale.')
    const g = { min: nombre(e.min, BORNES.temperatureSolC, false) }
    if (!vide(e.optimum)) g.optimum = nombre(e.optimum, BORNES.temperatureSolC)
    return g
  },
  semisAbri: e => {
    const s = intervalle(e, BORNES.semainesSemisAbri, 'Semis sous abri')
    return s && { semaines: s }
  },
  miseEnPlace: options => {
    if (!options.length) return null
    return {
      options: options.map((o, i) => {
        const r = { mode: o.mode }
        if (o.repere === 'semaines') {
          if (vide(o.min)) throw new Refus(`Mise en place ${i + 1} : saisir le nombre de semaines.`)
          const min = nombre(o.min, BORNES.semainesGelee, false)
          const max = vide(o.max) ? null : nombre(o.max, BORNES.semainesGelee)
          if (max !== null && min > max) throw new Refus(`Mise en place ${i + 1} : le début doit précéder la fin.`)
          r.semaines = { min, max }
        } else if (o.repere === 'sol') r.solMinC = nombre(o.sol, BORNES.temperatureSolC, false)
        else r.condition = 'sol-degele'
        return r
      }),
    }
  },
  espacementCm: e => intervalle(e, BORNES.espacementPlanteCm, 'Espacement'),
  profondeurCm: e => intervalle(e, BORNES.profondeurSemisCm, 'Profondeur'),
  leveeJours: e => intervalle(e, BORNES.dureeLeveeJours, 'Levée'),
  recolteJours: e => {
    const r = intervalle(e, BORNES.dureeRecolteJours, 'Récolte')
    return r && { ...r, depuis: e.depuis }
  },
  kc: e => {
    if ([e.ini, e.mid, e.endMin, e.endMax].every(vide)) return null
    const k = {}
    if (!vide(e.ini)) k.ini = nombre(e.ini, BORNES.coefficientCultural)
    if (!vide(e.mid)) k.mid = nombre(e.mid, BORNES.coefficientCultural)
    const fin = intervalle({ min: e.endMin, max: e.endMax }, BORNES.coefficientCultural, 'Kc de fin')
    if (fin) k.end = fin
    return k
  },
}

function Intervalle({ libelle, unite, valeur, onChange, feminin = false }) {
  const e = feminin ? 'e' : ''
  return (
    <div className="field-row">
      <label>{libelle} minimal{e}{unite ? ` (${unite})` : ''}
        <input inputMode="decimal" value={valeur.min} onChange={e => onChange({ ...valeur, min: e.target.value })} />
      </label>
      <label>{libelle} maximal{e}{unite ? ` (${unite})` : ''}
        <input inputMode="decimal" value={valeur.max} onChange={e => onChange({ ...valeur, max: e.target.value })} />
      </label>
    </div>
  )
}

function FormulairePlante({ plante, onFini, onAnnuler }) {
  const initial = etatInitial(plante ?? {})
  const [etat, setEtat] = useState(initial)
  const [erreur, setErreur] = useState('')
  const maj = (champ, valeur) => setEtat(e => ({ ...e, [champ]: valeur }))
  const majOption = (i, ch) => maj('miseEnPlace', etat.miseEnPlace.map((o, j) => (j === i ? { ...o, ...ch } : o)))

  async function enregistrer(ev) {
    ev.preventDefault()
    try {
      if (vide(etat.nom)) throw new Refus('Nom : saisir le nom de la plante.')
      const changements = {}
      if (etat.nom.trim() !== initial.nom) changements.nom = etat.nom.trim()
      if (etat.notes.trim() !== initial.notes) changements.notes = etat.notes.trim() || null
      for (const [champ, lire] of Object.entries(LECTEURS)) {
        const valeur = lire(etat[champ]) // lu même inchangé : une saisie invalide est refusée
        if (JSON.stringify(etat[champ]) !== JSON.stringify(initial[champ])) changements[champ] = valeur
      }
      setErreur('')
      let id = plante?.id
      if (!id) id = await db.plantes.add({ nom: changements.nom, origine: 'jardinier' })
      if (Object.keys(changements).length) await corrigerPlante(db, id, changements)
      onFini(id)
    } catch (e) {
      if (e instanceof Refus) setErreur(e.message)
      else throw e
    }
  }

  return (
    <form className="admin-tab-content" onSubmit={enregistrer} noValidate>
      <h3>{plante ? `Corriger la fiche « ${plante.nom} »` : 'Nouvelle plante'}</h3>
      {plante?.origine === 'catalogue' && (
        <p className="muted small">
          Chaque valeur que vous changez sera marquée « votre saisie, non sourcé » ; les autres
          gardent leur source. Vous pourrez rétablir la fiche du catalogue à tout moment.
        </p>
      )}
      <div className="admin-fields">
        <div className="field-row">
          <label>Nom<input value={etat.nom} onChange={e => maj('nom', e.target.value)} /></label>
          <label>Nom scientifique<input value={etat.nomScientifique.valeur} onChange={e => maj('nomScientifique', { valeur: e.target.value })} /></label>
          <label>Famille botanique<input value={etat.famille.valeur} onChange={e => maj('famille', { valeur: e.target.value })} /></label>
        </div>
        <div className="field-row">
          <label>Groupe de rotation
            <select value={etat.groupeRotation.valeur} onChange={e => maj('groupeRotation', { valeur: e.target.value })}>
              <option value="">Non renseigné</option>
              {Object.entries(GROUPES_ROTATION).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label>Craint le gel
            <select value={etat.frileuse.valeur} onChange={e => maj('frileuse', { valeur: e.target.value })}>
              <option value="">Non renseigné</option><option value="oui">Oui</option><option value="non">Non</option>
            </select>
          </label>
          <label>Rusticité
            <select value={etat.rusticite.valeur} onChange={e => maj('rusticite', { valeur: e.target.value })}>
              <option value="">Non renseigné</option>
              {Object.entries(RUSTICITES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
        </div>
        <div className="field-row">
          <label>Germination : température minimale (°C)
            <input inputMode="decimal" value={etat.germination.min} onChange={e => maj('germination', { ...etat.germination, min: e.target.value })} />
          </label>
          <label>Germination : température optimale (°C)
            <input inputMode="decimal" value={etat.germination.optimum} onChange={e => maj('germination', { ...etat.germination, optimum: e.target.value })} />
          </label>
        </div>
        <Intervalle libelle="Semis sous abri, nombre de semaines" valeur={etat.semisAbri} onChange={v => maj('semisAbri', v)} />

        <fieldset className="fieldset-plante">
          <legend>Mise en place, par rapport à la dernière gelée (semaines : négatif = avant, positif = après)</legend>
          {etat.miseEnPlace.map((o, i) => (
            <div className="field-row" key={i}>
              <label>Façon {i + 1}
                <select value={o.mode} onChange={e => majOption(i, { mode: e.target.value })}>
                  {Object.entries(MODES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </label>
              <label>Repère {i + 1}
                <select value={o.repere} onChange={e => majOption(i, { repere: e.target.value })}>
                  <option value="semaines">Semaines / dernière gelée</option>
                  <option value="sol">Température du sol</option>
                  <option value="sol-degele">Sol dégelé</option>
                </select>
              </label>
              {o.repere === 'semaines' && <>
                <label>Début {i + 1} (semaines)<input inputMode="decimal" value={o.min} onChange={e => majOption(i, { min: e.target.value })} /></label>
                <label>Fin {i + 1} (vide = ou plus)<input inputMode="decimal" value={o.max} onChange={e => majOption(i, { max: e.target.value })} /></label>
              </>}
              {o.repere === 'sol' && (
                <label>Sol minimal {i + 1} (°C)<input inputMode="decimal" value={o.sol} onChange={e => majOption(i, { sol: e.target.value })} /></label>
              )}
              <button type="button" className="btn-icon danger" aria-label={`Supprimer la façon ${i + 1}`} title={`Supprimer la façon ${i + 1}`}
                onClick={() => maj('miseEnPlace', etat.miseEnPlace.filter((_, j) => j !== i))}>
                <Trash2 size={13} aria-hidden="true"/>
              </button>
            </div>
          ))}
          <div>
            <button type="button" className="btn-secondary small"
              onClick={() => maj('miseEnPlace', [...etat.miseEnPlace, { mode: 'semis', repere: 'semaines', min: '', max: '', sol: '' }])}>
              <Plus size={14} aria-hidden="true"/> Ajouter une façon de mettre en place
            </button>
          </div>
        </fieldset>

        <Intervalle libelle="Espacement" unite="cm" valeur={etat.espacementCm} onChange={v => maj('espacementCm', v)} />
        <Intervalle feminin libelle="Profondeur" unite="cm" valeur={etat.profondeurCm} onChange={v => maj('profondeurCm', v)} />
        <Intervalle feminin libelle="Levée" unite="jours" valeur={etat.leveeJours} onChange={v => maj('leveeJours', v)} />
        <div className="field-row">
          <Intervalle feminin libelle="Récolte" unite="jours" valeur={etat.recolteJours} onChange={v => maj('recolteJours', v)} />
          <label>Récolte comptée depuis
            <select value={etat.recolteJours.depuis} onChange={e => maj('recolteJours', { ...etat.recolteJours, depuis: e.target.value })}>
              <option value="semis">le semis</option><option value="repiquage">le repiquage</option><option value="plantation">la plantation</option>
            </select>
          </label>
        </div>
        <div className="field-row">
          <label>Kc initial<input inputMode="decimal" value={etat.kc.ini} onChange={e => maj('kc', { ...etat.kc, ini: e.target.value })} /></label>
          <label>Kc pleine croissance<input inputMode="decimal" value={etat.kc.mid} onChange={e => maj('kc', { ...etat.kc, mid: e.target.value })} /></label>
          <label>Kc de fin minimal<input inputMode="decimal" value={etat.kc.endMin} onChange={e => maj('kc', { ...etat.kc, endMin: e.target.value })} /></label>
          <label>Kc de fin maximal<input inputMode="decimal" value={etat.kc.endMax} onChange={e => maj('kc', { ...etat.kc, endMax: e.target.value })} /></label>
        </div>
        <label>Notes<textarea rows={2} value={etat.notes} onChange={e => maj('notes', e.target.value)} /></label>
      </div>
      {erreur && <p className="field-error" role="alert">{erreur}</p>}
      <div className="admin-actions">
        <button type="submit" className="btn-primary">Enregistrer</button>
        <button type="button" className="btn-ghost" onClick={onAnnuler}>Annuler</button>
      </div>
    </form>
  )
}

// ─── onglet ──────────────────────────────────────────────────────────────────
export default function TabPlantes({ onSaisirGel }) {
  const plantes = useLiveQuery(() => db.plantes.toArray(), [], null)
  const [vue, setVue] = useState({ type: 'liste' }) // liste | fiche | edition | ajout
  const [recherche, setRecherche] = useState('')
  const [retirees, setRetirees] = useState(false)

  if (plantes === null) return <div className="admin-tab-content"><p className="muted">Chargement…</p></div>
  const courante = vue.id ? plantes.find(p => p.id === vue.id) : null

  if (vue.type === 'ajout') {
    return <FormulairePlante onFini={id => setVue({ type: 'fiche', id })} onAnnuler={() => setVue({ type: 'liste' })} />
  }
  if (vue.type === 'edition' && courante) {
    return <FormulairePlante plante={courante} onFini={id => setVue({ type: 'fiche', id })} onAnnuler={() => setVue({ type: 'fiche', id: courante.id })} />
  }
  if (vue.type === 'fiche' && courante) {
    return <FichePlante plante={courante} onSaisirGel={onSaisirGel} onRetour={() => setVue({ type: 'liste' })} onCorriger={() => setVue({ type: 'edition', id: courante.id })} />
  }

  const filtre = recherche.trim().toLocaleLowerCase('fr')
  const visibles = plantes
    .filter(p => retirees || !p.retiree)
    .filter(p => !filtre || p.nom.toLocaleLowerCase('fr').includes(filtre))
    .sort(parNom)

  return (
    <div className="admin-tab-content">
      <div className="admin-section-header">
        <h3>Plantes</h3>
        <button className="btn-secondary small" onClick={() => setVue({ type: 'ajout' })}><Plus size={14} aria-hidden="true"/> Ajouter une plante</button>
      </div>
      <p className="muted small">
        Chaque valeur du catalogue porte sa source et son niveau de preuve (onglet « Sources et
        crédits »). Ouvrez une fiche pour la consulter ou la corriger.
      </p>
      <div className="field-row">
        <label>Chercher une plante
          <input type="search" value={recherche} onChange={e => setRecherche(e.target.value)} />
        </label>
        <label className="toggle-label">
          <input type="checkbox" checked={retirees} onChange={e => setRetirees(e.target.checked)} />
          Afficher les plantes retirées
        </label>
      </div>
      <table className="admin-table">
        <thead><tr><th scope="col">Nom</th><th scope="col">Famille</th><th scope="col">Craint le gel</th><th scope="col">Origine</th></tr></thead>
        <tbody>
          {visibles.map(p => (
            <tr key={p.id}>
              <td>
                <button className="btn-lien" onClick={() => setVue({ type: 'fiche', id: p.id })} aria-label={`Voir la fiche ${p.nom}`}>{p.nom}</button>
              </td>
              <td>{famille(p)}</td>
              <td>{frileuse(p)}</td>
              <td className="muted">{origine(p)}{p.retiree ? ' · retirée' : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {visibles.length === 0 && <p className="panel-empty">Aucune plante ne correspond.</p>}
    </div>
  )
}
