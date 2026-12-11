// Besoin en eau, autonomie des cuves et remplissage par les toitures (CDC F1.5).
// ET0 et pluie : saisies à la main, ou reprises d'un mois du climat du terrain (F2.5, #28).
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useApp } from '../../AppContext'
import { db, getSetting, setSetting } from '../../db/database'
import { besoinPlanche, autonomieCuves, remplissageToiture, STADES } from '../../hydraulique'
import { sourceDe, niveauDe } from '../../catalogue/catalogue'
import { BORNES, lireChamps, texteSaisie } from '../../saisie'
import { derniereAnalyse, eauProposee } from '../../climat'
import { MOIS } from '../../gel'

const nombre = (v, decimales = 0) => v.toLocaleString('fr-FR', { maximumFractionDigits: decimales })

function etendue({ min, max }, unite, decimales = 0) {
  const [a, b] = [nombre(min, decimales), nombre(max, decimales)]
  return a === b ? `${a} ${unite}` : `${a} à ${b} ${unite}`
}

const MANQUES = {
  stade: 'stade à préciser',
  surface: 'surface à préciser (onglet cultures de la planche)',
  kc: 'Kc non renseigné dans sa fiche',
}

/** Champ numérique enregistré à la demande, avec son message d'erreur. */
function ChampEnregistre({ libelle, borne, valeur, onEnregistrer, nomBouton }) {
  const [texte, setTexte] = useState(texteSaisie(valeur))
  const [erreur, setErreur] = useState('')

  async function enregistrer(e) {
    e.preventDefault()
    const r = lireChamps({ v: { texte, borne, optionnel: true } })
    if (!r.ok) return setErreur(r.message)
    setErreur('')
    await onEnregistrer(r.valeurs.v)
  }

  return (
    <form className="eau-champ" onSubmit={enregistrer} noValidate>
      <label>{libelle}<input inputMode="decimal" value={texte} onChange={e => setTexte(e.target.value)} /></label>
      <button type="submit" className="btn-secondary small" aria-label={nomBouton}>OK</button>
      {erreur && <p className="field-error" role="alert">{erreur}</p>}
    </form>
  )
}

const SOURCES_CLIMAT = { 'open-meteo': 'Open-Meteo', 'meteo-france': 'station Météo-France' }

/** Reprise de l'ET0 et de la pluie d'un mois du climat du terrain : le jardinier choisit et valide. */
function RepriseClimat({ meteo, onReprendre }) {
  const analyse = useLiveQuery(derniereAnalyse, [], null)
  const [mois, setMois] = useState(() => new Date().getMonth() + 1)
  if (!analyse?.eau) {
    return <p className="muted small">Pas encore de climat du terrain analysé : ET0 et pluie se saisissent à la main (ou lancez l&apos;analyse dans Climat du terrain).</p>
  }
  const o = meteo.origine
  return (
    <div className="eau-champ">
      <label>Mois du climat à reprendre
        <select value={mois} onChange={e => setMois(Number(e.target.value))}>
          {MOIS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </select>
      </label>
      <button type="button" className="btn-secondary small" onClick={() => onReprendre(eauProposee(analyse, mois), analyse)}>
        Reprendre du climat du terrain
      </button>
      {o && (
        <p className="muted small">
          Repris du climat du terrain : {MOIS[o.mois - 1]}, 1 année sur 2 ({SOURCES_CLIMAT[o.source] ?? o.source}, {o.saisons} ans)
          {o.sansEt0 && ' ; ET0 non disponible avec cette source, à saisir'}. Vous pouvez corriger les valeurs.
        </p>
      )}
    </div>
  )
}

export default function BesoinEau() {
  const { planches, cuves, connexions, reloadTerrain } = useApp()
  const saison = new Date().getFullYear()
  const cultures = useLiveQuery(() => db.cultures.where('saison').equals(saison).toArray(), [saison], [])
  const plantes = useLiveQuery(() => db.plantes.toArray(), [], [])
  const meteo = useLiveQuery(() => getSetting('besoinEau'), []) ?? { et0MmJour: null, pluieMm: null }

  // une valeur corrigée à la main n'est plus celle du climat
  const enregistrerMeteo = (champ, valeur) => setSetting('besoinEau', { ...meteo, [champ]: valeur, origine: null })
  function reprendreClimat(propose, analyse) {
    if (!propose) return
    return setSetting('besoinEau', {
      et0MmJour: propose.et0MmJour ?? meteo.et0MmJour,
      pluieMm: propose.pluieMm ?? meteo.pluieMm,
      origine: { mois: propose.mois, source: analyse.source, saisons: analyse.periode?.saisons ?? null, sansEt0: propose.et0MmJour === null },
    })
  }
  const choisirStade = (id, stade) => db.cultures.update(id, { stade: stade || null })
  async function enregistrerToiture(id, surfaceToitureM2) {
    await db.cuves.update(id, { surfaceToitureM2 })
    await reloadTerrain()
  }

  const cultivees = planches
    .map(planche => {
      const siennes = cultures.filter(c => c.plancheId === planche.id)
      return { planche, cultures: siennes, besoin: besoinPlanche({ planche, cultures: siennes, plantes, et0MmJour: meteo.et0MmJour }) }
    })
  const besoins = new Map(cultivees.filter(l => l.cultures.length).map(l => [l.planche.id, l.besoin]))
  const reseaux = autonomieCuves({ cuves, planches, connexions, besoins })
  const avecCultures = cultivees.filter(l => l.cultures.length)
  const fao = sourceDe('fao-56')
  const niveau = niveauDe('fao-56')

  return (
    <>
      <section className="eau-section" aria-labelledby="titre-besoin">
        <h3 id="titre-besoin">Besoin en eau des planches</h3>
        <RepriseClimat meteo={meteo} onReprendre={reprendreClimat} />
        <ChampEnregistre key={`et0-${meteo.et0MmJour}`} libelle="ET0 : évapotranspiration de référence (mm par jour)" borne={BORNES.et0MmJour}
          valeur={meteo.et0MmJour} onEnregistrer={v => enregistrerMeteo('et0MmJour', v)} nomBouton="Enregistrer l'ET0" />
        <p className="muted small">
          Donnée météo de la saison en cours : à saisir, ou reprise du climat du terrain (médiane du mois ÷ nombre de jours). Besoin = Kc × ET0 × surface, 1 mm sur 1 m² = 1 L.{' '}
          <span className={`niveau-badge niveau-${fao.niveau}`} title={niveau.sens}>{niveau.libelle}</span>{' '}
          <a href={fao.url} target="_blank" rel="noreferrer">{fao.court}</a> : cultures bien conduites en climat
          subhumide, à ajuster en climat sec ou venté.
        </p>
        {avecCultures.length === 0
          ? <p className="panel-empty">Aucune culture en {saison}. Ajoutez-les dans l&apos;onglet cultures d&apos;une planche.</p>
          : (
            <table className="admin-table">
              <thead><tr><th>Planche</th><th>Culture et stade</th><th>Besoin sans pluie</th></tr></thead>
              <tbody>
                {avecCultures.map(({ planche, cultures: siennes, besoin }) => (
                  <tr key={planche.id}>
                    <td>{planche.nom}</td>
                    <td>
                      {siennes.map(c => {
                        const nom = plantes.find(p => p.id === c.planteId)?.nom ?? 'Plante retirée'
                        const detail = besoin.details.find(d => d.culture.id === c.id)
                        const manque = besoin.manques.find(m => m.culture.id === c.id)
                        return (
                          <div key={c.id} className="eau-culture">
                            <label>{nom}
                              <select value={c.stade ?? ''} onChange={e => choisirStade(c.id, e.target.value)}
                                aria-label={`Stade : ${nom}, ${planche.nom}`}>
                                <option value="">Stade à préciser</option>
                                {Object.entries(STADES).map(([cle, libelle]) => <option key={cle} value={cle}>{libelle}</option>)}
                              </select>
                            </label>
                            <span className="muted small">
                              {detail && `Kc ${etendue(detail.kc, '', 2).trim()} · ${nombre(detail.surfaceM2, 2)} m²${detail.touteLaPlanche ? ' (toute la planche)' : ''}`}
                              {manque && MANQUES[manque.raison]}
                            </span>
                          </div>
                        )
                      })}
                    </td>
                    <td>
                      {besoin.litresJour ? etendue(besoin.litresJour, 'L par jour', 1) : 'non calculé'}
                      {besoin.litresJour && besoin.manques.length > 0 && <small className="warn-text"> (partiel)</small>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </section>

      <section className="eau-section" aria-labelledby="titre-autonomie">
        <h3 id="titre-autonomie">Autonomie sans pluie</h3>
        {reseaux.length === 0
          ? <p className="panel-empty">Raccordez une cuve à une planche pour estimer son autonomie.</p>
          : (
            <table className="admin-table">
              <thead><tr><th>Cuves</th><th>Planches arrosées</th><th>Stock plein</th><th>Autonomie</th></tr></thead>
              <tbody>
                {reseaux.map(r => (
                  <tr key={r.cuves.map(c => c.id).join('-')}>
                    <td>{r.cuves.map(c => c.nom).join(', ')}</td>
                    <td>{r.planches.map(p => p.nom).join(', ')}</td>
                    <td>{nombre(r.stockL)} L</td>
                    <td>
                      {r.jours ? etendue(r.jours, 'jours') : 'non calculée (besoin inconnu)'}
                      {r.jours && r.incomplet && <p className="warn-text small">Besoin incomplet : la durée réelle est plus courte.</p>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        <p className="muted small">Cuves pleines au départ, sans pluie, fuites ni pertes d&apos;arrosage.</p>
      </section>

      <section className="eau-section" aria-labelledby="titre-toitures">
        <h3 id="titre-toitures">Remplissage par les toitures</h3>
        <ChampEnregistre key={`pluie-${meteo.pluieMm}`} libelle="Pluie (mm)" borne={BORNES.pluieMm} valeur={meteo.pluieMm}
          onEnregistrer={v => enregistrerMeteo('pluieMm', v)} nomBouton="Enregistrer la pluie" />
        {cuves.length === 0 && <p className="panel-empty">Aucune cuve configurée</p>}
        {cuves.map(c => {
          const litres = remplissageToiture(c.surfaceToitureM2, meteo.pluieMm)
          return (
            <div key={c.id} className="eau-toiture">
              <ChampEnregistre key={`toit-${c.surfaceToitureM2}`} libelle={`Toiture vers ${c.nom} (m² au sol)`} borne={BORNES.surfaceToitureM2}
                valeur={c.surfaceToitureM2} onEnregistrer={v => enregistrerToiture(c.id, v)}
                nomBouton={`Enregistrer la toiture de ${c.nom}`} />
              {litres !== null && (
                <p>
                  Au plus <strong>{nombre(litres)} L</strong> pour {nombre(meteo.pluieMm, 1)} mm de pluie
                  {litres > c.capaciteL && ` ; la cuve en contient ${nombre(c.capaciteL)}, le reste déborde`}.
                </p>
              )}
            </div>
          )
        })}
        <p className="warn-text small">
          Lacune : le coefficient de ruissellement d&apos;une toiture n&apos;est pas sourcé. Les pertes ne sont pas
          déduites, la cuve recevra moins.
        </p>
      </section>
    </>
  )
}
