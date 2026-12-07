import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Circle } from 'lucide-react'
import { useApp } from '../../AppContext'
import { db } from '../../db/database'
import { etapesCreation, plantsDePlanche, listeCourses } from '../../creation'
import { TYPES_SECTEUR } from '../../zones'
import { formaterPlage } from '../../catalogue/materiel'
import { Cite } from '../sol/ConseilSol'

// ─── Assistant de création d'un potager (CDC F1.12, #24) ─────────────────────
// Un parcours dans l'ordre de la conception permacole. Chaque étape lit son état dans les
// données du jardin et renvoie vers l'outil qui la fait : rien n'est refait.

const n = v => v.toLocaleString('fr-FR')
const bar = v => `${n(Math.round(v * 1000) / 1000)} bar`
const fourchette = ({ min, max }, unite = '') => (min === max ? `${n(min)}${unite}` : `${n(min)} à ${n(max)}${unite}`)
const libelleSecteur = cle => TYPES_SECTEUR.find(t => t.cle === cle)?.libelle.toLowerCase() ?? cle

const ETAPES = {
  terrain: { titre: 'Terrain et eau', texte: 'Dimensions, orientation, niveaux, cuves et poulailler.' },
  observer: { titre: 'Observer le terrain', texte: 'Noter sur le plan la course du soleil, le vent dominant, le ruissellement et les creux de gel (secteurs).' },
  zones: { titre: 'Placer les zones', texte: 'Donner à chaque planche sa zone, selon la fréquence de visite.' },
  sol: { titre: 'Diagnostiquer le sol', texte: 'Texture, pH et drainage, par des tests simples à faire soi-même.' },
  planches: { titre: 'Choisir et placer les planches', texte: 'Type, dimensions et position de chaque planche.' },
  plantes: { titre: 'Choisir les plantes', texte: 'Les cultures de chaque planche pour la saison, et le nombre de plants.' },
  courses: { titre: 'Liste de courses', texte: 'Compost, carton, paillis, bois et matériel d’arrosage.' },
}

const RAISONS_SANS_QUANTITE = {
  type: 'type de planche à choisir',
  tradition: 'méthode de tradition : aucune quantité sourcée',
  profondeur: 'profondeur du bac à renseigner',
  dimensions: 'dimensions à renseigner',
}
const RAISONS_PRESSION = {
  'non-raccordee': 'aucune cuve raccordée : pression inconnue',
  'niveau-cuve-inconnu': 'niveau de la cuve inconnu : pression non calculée',
  'niveau-planche-inconnu': 'niveau de la planche inconnu : pression non calculée',
}
const STATUTS = {
  fonctionne: 'le modèle repère fonctionne, même cuve presque vide',
  'cuve-pleine': 'le modèle repère ne fonctionne que cuve assez pleine',
  insuffisant: 'le modèle repère ne fonctionne pas : pression trop faible',
  trop: 'pression au-dessus du maximum du modèle repère',
  'sans-plage': 'pas de plage de pression relevée',
}
const MANQUES_PLANTS = {
  espacement: 'espacement non renseigné dans le catalogue',
  surface: 'surface de la culture à saisir (plusieurs cultures sur la planche)',
  dimensions: 'dimensions de la planche à renseigner',
}

function Etat({ fait }) {
  if (fait === null) return null
  return fait
    ? <span className="etape-etat fait"><Check size={14} aria-hidden="true" /> Fait</span>
    : <span className="etape-etat"><Circle size={14} aria-hidden="true" /> À faire</span>
}

function Planches({ noms, planches, ouvrir }) {
  return (
    <ul className="etape-planches">
      {noms.map(nom => {
        const p = planches.find(x => x.nom === nom)
        return <li key={nom}><button type="button" className="btn-lien" onClick={() => ouvrir(p)}>{nom}</button></li>
      })}
    </ul>
  )
}

function Plants({ planches, cultures, plantes, saison, ouvrir }) {
  const lignes = planches.flatMap(planche => plantsDePlanche({ planche, cultures, plantes, saison }).map(l => ({ planche, ...l })))
  if (!lignes.length) return <p className="small muted">Aucune culture pour {saison}.</p>
  return (
    <table className="table-creation">
      <caption>Nombre de plants par planche ({saison})</caption>
      <thead><tr><th scope="col">Planche</th><th scope="col">Plante</th><th scope="col">Plants</th><th scope="col">Calcul</th></tr></thead>
      <tbody>
        {lignes.map(({ planche, culture, plante, plants, manque }) => (
          <tr key={culture.id}>
            <th scope="row"><button type="button" className="btn-lien" onClick={() => ouvrir(planche)}>{planche.nom}</button></th>
            <td>{plante?.nom ?? 'Plante retirée'}</td>
            <td>{plants ? <strong>{fourchette(plants)}</strong> : 'Non renseigné'}</td>
            <td className="small">
              {plants
                ? <>{plants.base === 'planche' ? 'Grille carrée sur toute la planche' : `Surface de ${n(culture.surfaceM2)} m² ÷ espacement²`}, espacement {fourchette(plante.espacementCm, ' cm')} · <Cite id={plants.source} /></>
                : MANQUES_PLANTS[manque]}
              {culture.quantite ? <> · saisi : {n(culture.quantite)}</> : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Materiaux({ courses }) {
  const { materiaux, sansQuantite } = courses
  return (
    <>
      <h4>Matériaux</h4>
      {materiaux.length === 0 && <p className="small muted">Aucune quantité calculée : choisir le type et les dimensions des planches.</p>}
      <ul className="liste-courses">
        {materiaux.map(m => {
          if (m.cle === 'carton') return (
            <li key="carton">Carton : <strong>{n(m.m2)} m²</strong> de surface à couvrir ({m.planches.join(', ')}). Surface des planches seule : aucun recouvrement entre cartons n’est ajouté, faute de source. <Cite id={m.source} /></li>
          )
          if (m.cle === 'bois') return (
            <li key="bois">Bois des bacs : <strong>{n(m.m2)} m²</strong> de côtés (périmètre × profondeur ; {m.planches.join(', ')}). Géométrie seule : épaisseur et essence à choisir.</li>
          )
          return (
            <li key={m.cle}>
              {m.libelle} : <strong>{fourchette({ min: m.minL, max: m.maxL }, ' L')}</strong>
              {m.parts && <> ({m.parts.map(p => `${n(p.litres)} L de ${p.libelle}`).join(', ')})</>}{' '}
              <Cite id={m.source} />
            </li>
          )
        })}
      </ul>
      {sansQuantite.length > 0 && (
        <p className="small">Sans quantité : {sansQuantite.map(s => `${s.planche.nom} (${RAISONS_SANS_QUANTITE[s.raison]})`).join(' ; ')}.</p>
      )}
    </>
  )
}

function Arrosage({ courses }) {
  return (
    <>
      <h4>Matériel d’arrosage</h4>
      <p className="small">
        Classement selon la plage annoncée par <strong>un modèle repère</strong> de chaque type (fiche du fabricant), pas
        selon le modèle que tu achèteras : vérifie sa fiche. Le contrôle de ton propre matériel se fait ensuite dans Arrosage.
      </p>
      {courses.arrosage.length === 0 && <p className="small muted">Aucune planche.</p>}
      {courses.arrosage.map(({ planche, pression, raison, types, filtre }) => (
        <div key={planche.id} className="courses-planche">
          <h5>{planche.nom}</h5>
          {!pression && <p className="small">{RAISONS_PRESSION[raison]}.</p>}
          {pression && (
            <>
              <p className="small">
                Pression disponible : {bar(pression.videBar)} cuve presque vide
                {pression.pleineBar !== null ? `, ${bar(pression.pleineBar)} cuve pleine` : ' (cuve pleine non calculée : hauteur de cuve inconnue)'}.
              </p>
              <ul className="liste-courses">
                {types.map(({ type, statut, plage }) => (
                  <li key={type.cle} className={`materiel-${statut}`}>
                    <strong>{type.nom}</strong> : {STATUTS[statut]}
                    {plage && <> ({plage.modele}, {formaterPlage(plage)} · <Cite id={plage.source} />)</>}
                  </li>
                ))}
              </ul>
              {filtre && <p className="small">Filtre conseillé en amont du goutte-à-goutte et du tuyau poreux (fabricants).</p>}
            </>
          )}
        </div>
      ))}
    </>
  )
}

export default function CreationPage() {
  const { terrain, niveaux, cuves, connexions, secteurs, planches, setPage, selectObject } = useApp()
  const [saison, setSaison] = useState(new Date().getFullYear())
  const donnees = useLiveQuery(async () => ({
    diagnostics: await db.sol.toArray(),
    cultures: await db.cultures.toArray(),
    plantes: await db.plantes.toArray(),
  }), [])

  if (!donnees) return null
  const { diagnostics, cultures, plantes } = donnees
  const etapes = etapesCreation({ terrain, niveaux, secteurs, planches, diagnostics, cultures, saison })
  const courses = listeCourses({ planches, cuves, connexions, niveaux })
  const saisons = [...new Set([saison, ...cultures.map(c => c.saison)])].sort((a, b) => a - b)

  const ouvrirPlanche = p => { if (p) selectObject('planche', p.id); setPage('canvas') }
  const BOUTONS = {
    terrain: ['Administration', () => setPage('admin')],
    observer: ['Ouvrir le plan', () => setPage('canvas')],
    zones: ['Ouvrir le plan', () => setPage('canvas')],
    sol: ['Diagnostic du sol', () => setPage('sol')],
    planches: ['Ouvrir le plan', () => setPage('canvas')],
    plantes: ['Ouvrir le plan', () => setPage('canvas')],
  }

  return (
    <div className="calendrier-page page-creation">
      <h2 className="page-title">Créer mon potager</h2>
      <p className="small">
        Les étapes suivent l’ordre de la conception permacole : observer d’abord, du général au détail (Holmgren,
        principe 7). Chacune se lit dans tes données : un jardin déjà installé garde ce qui est fait, et chaque étape
        peut se reprendre seule, dans n’importe quel ordre.
      </p>
      <ol className="etapes-creation">
        {etapes.map(e => {
          const bouton = BOUTONS[e.cle]
          return (
            <li key={e.cle} className={`etape-creation ${e.fait ? 'fait' : ''}`}>
              <section aria-labelledby={`etape-${e.cle}`}>
                <h3 id={`etape-${e.cle}`}>{ETAPES[e.cle].titre} <Etat fait={e.fait} /></h3>
                <p className="small">{ETAPES[e.cle].texte}</p>

                {e.cle === 'terrain' && <p className="small">{niveaux.length} niveau{niveaux.length > 1 ? 'x' : ''} · {cuves.length} cuve{cuves.length > 1 ? 's' : ''}</p>}
                {e.cle === 'observer' && e.manquants.length > 0 && (
                  <p className="small">Pas encore noté : {e.manquants.map(libelleSecteur).join(', ')}. Ajout depuis le plan : bouton « Ajouter un objet ».</p>
                )}
                {e.cle === 'zones' && !planches.length && <p className="small muted">Les zones se donnent aux planches : à reprendre une fois les planches placées.</p>}
                {e.cle === 'zones' && e.manquants.length > 0 && <><p className="small">Planches sans zone :</p><Planches noms={e.manquants} planches={planches} ouvrir={ouvrirPlanche} /></>}
                {e.cle === 'sol' && <p className="small">{diagnostics.length} diagnostic{diagnostics.length > 1 ? 's' : ''} enregistré{diagnostics.length > 1 ? 's' : ''}.</p>}
                {e.cle === 'planches' && <p className="small">{planches.length} planche{planches.length > 1 ? 's' : ''}. Ajout depuis le plan : bouton « Ajouter un objet ».</p>}
                {e.cle === 'planches' && e.manquants.length > 0 && <><p className="small">Planches sans type :</p><Planches noms={e.manquants} planches={planches} ouvrir={ouvrirPlanche} /></>}
                {e.cle === 'plantes' && (
                  <>
                    <label className="small">Saison{' '}
                      <select value={saison} onChange={ev => setSaison(Number(ev.target.value))}>
                        {saisons.map(s => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </label>
                    {e.manquants.length > 0 && <><p className="small">Planches sans culture en {saison} :</p><Planches noms={e.manquants} planches={planches} ouvrir={ouvrirPlanche} /></>}
                    <Plants planches={planches} cultures={cultures} plantes={plantes} saison={saison} ouvrir={ouvrirPlanche} />
                  </>
                )}
                {e.cle === 'courses' && <><Materiaux courses={courses} /><Arrosage courses={courses} /></>}

                {bouton && <button type="button" className="btn-secondary small" onClick={bouton[1]}>{bouton[0]}</button>}
              </section>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
