import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/database'
import {
  CYCLES, lireCycle, groupesDuPlan, genererPlan, interculture, ecartsPlan,
  lirePlans, lireReglagesPlan, placerGroupe, reglerPlan, choisirInterculture,
} from '../../rotation'
import { ENGRAIS_VERTS, REGLES_ENGRAIS_VERTS, engraisVert, formaterSemis } from '../../catalogue/engraisVerts'
import { sourceDe, niveauDe } from '../../catalogue/catalogue'

// ─── Plan de rotation pluriannuel et intercultures (CDC F1.6, #17) ───────────

function Cite({ id }) {
  const s = sourceDe(id)
  const niveau = niveauDe(id)
  if (!s) return null
  return (
    <span className="cite">
      <span className={`niveau-badge niveau-${s.niveau}`} title={niveau?.sens}>{niveau?.libelle}</span>{' '}
      <a href={s.url} target="_blank" rel="noreferrer">{s.court}</a>
    </span>
  )
}

const valeurs = liste => liste?.map((h, i) => <span key={i}>{i > 0 && ' · '}{h.valeur} <Cite id={h.source} /></span>)

function Reglages({ anneeDebut, cycle, cycleAlerte, aDesGroupes }) {
  const maintenant = new Date().getFullYear()
  const annees = Array.from({ length: 11 }, (_, i) => maintenant - 5 + i)
  function changerCycle(nouveau) {
    if (aDesGroupes && !window.confirm('Changer de cycle efface les groupes placés et les engrais verts choisis. Continuer ?')) return
    reglerPlan({ anneeDebut, cycle: nouveau })
  }
  return (
    <div className="filtres-calendrier">
      <label>Année 1 du plan
        <select value={anneeDebut} onChange={e => reglerPlan({ anneeDebut: Number(e.target.value), cycle })}>
          {annees.map(a => <option key={a} value={a}>{a}</option>)}
        </select>
      </label>
      <label>Cycle
        <select value={cycle} onChange={e => changerCycle(Number(e.target.value))}>
          {CYCLES.map(n => <option key={n} value={n}>{n} ans</option>)}
        </select>
      </label>
      {cycleAlerte !== cycle && (
        <p className="muted small">L&apos;alerte de rotation des planches utilise un cycle de {cycleAlerte} ans (Administration › Terrain).</p>
      )}
    </div>
  )
}

function Ecarts({ lignes, nomPlante, nomPlanche, debut }) {
  const maintenant = new Date().getFullYear()
  const ecarts = lignes.flatMap(l => l.ecarts.filter(e => e.ecart || e.sansGroupe.length).map(e => ({ ...e, plancheId: l.plancheId })))
  return (
    <section aria-labelledby="titre-ecarts">
      <h3 id="titre-ecarts">Écarts avec ce qui est cultivé</h3>
      <p className="muted small">D&apos;après les cultures et le journal de chaque planche, de l&apos;année 1 à {maintenant}. Les plantes hors rotation ne comptent pas.</p>
      {debut > maintenant && <p className="panel-empty">Le plan commence en {debut} : rien à comparer pour l&apos;instant.</p>}
      {debut <= maintenant && ecarts.length === 0 && <p className="panel-empty">Aucun écart : ce qui est noté suit le plan.</p>}
      {ecarts.length > 0 && (
        <ul className="liste-ecarts">
          {ecarts.map(e => (
            <li key={`${e.plancheId}-${e.annee}`}>
              <strong>{nomPlanche(e.plancheId)}, {e.annee}</strong> : prévu « {e.prevu.nom} »
              {e.ecart && <span className="warn-text"> ; cultivé hors du plan : {e.horsPlan.map(nomPlante).join(', ')}</span>}
              {e.sansGroupe.length > 0 && <span className="muted"> ; sans groupe de rotation connu, non comparé : {e.sansGroupe.map(nomPlante).join(', ')}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Intercultures({ lignes, nomPlanche }) {
  const avecPlan = lignes.filter(l => l.annees.length)
  return (
    <section aria-labelledby="titre-intercultures">
      <h3 id="titre-intercultures">Intercultures (engrais verts)</h3>
      <ul className="regles-engrais">
        {REGLES_ENGRAIS_VERTS.map((r, i) => <li key={i}>{r.texte} <Cite id={r.source} /></li>)}
      </ul>
      {avecPlan.length === 0 && <p className="panel-empty">Placez un groupe sur une planche pour voir ses intercultures.</p>}
      {avecPlan.map(l => (
        <fieldset key={l.plancheId} className="interculture-planche">
          <legend>{nomPlanche(l.plancheId)}</legend>
          {l.annees.map(({ annee }) => {
            const i = interculture(l.plan, annee, ENGRAIS_VERTS)
            const choisi = engraisVert(l.plan.intercultures?.[annee])
            return (
              <div key={annee} className="interculture">
                <label>Entre {annee} ({i.avant.nom}) et {annee + 1} ({i.apres.nom})
                  <select value={choisi?.cle ?? ''} onChange={e => choisirInterculture(l.plancheId, annee, e.target.value || null)}>
                    <option value="">Aucun engrais vert</option>
                    {i.compatibles.map(e => <option key={e.cle} value={e.cle}>{e.nom} — semis {formaterSemis(e.semis)}</option>)}
                  </select>
                </label>
                {choisi && i.exclues.some(x => x.espece.cle === choisi.cle) && (
                  <p className="warn-text small">{choisi.nom} est de la même famille qu&apos;un groupe voisin : à éviter.</p>
                )}
                {i.exclues.length > 0 && (
                  <p className="muted small">
                    {['avant', 'apres'].map(cote => {
                      const noms = i.exclues.filter(x => x.cote === cote).map(x => x.espece.nom)
                      if (!noms.length) return null
                      const groupe = cote === 'avant' ? i.avant.nom : i.apres.nom
                      return <span key={cote}>Écartés, même famille que « {groupe} » : {noms.join(', ')}. </span>
                    })}
                  </p>
                )}
              </div>
            )
          })}
        </fieldset>
      ))}
    </section>
  )
}

function Catalogue() {
  return (
    <section aria-labelledby="titre-catalogue-ev">
      <h3 id="titre-catalogue-ev">Engrais verts sourcés</h3>
      <p className="muted small">
        Dates françaises de la SNHF quand elle les donne, sinon celles de la RHS (repère britannique, à décaler selon votre climat).
        Les familles autres que choux et légumineuses n&apos;ont pas de règle de rotation dans les sources lues.
      </p>
      <div className="table-defilante">
        <table className="table-recoltes">
          <thead>
            <tr><th scope="col">Engrais vert</th><th scope="col">Famille</th><th scope="col">Semis</th><th scope="col">Hiver et durée</th><th scope="col">À savoir</th></tr>
          </thead>
          <tbody>
            {ENGRAIS_VERTS.map(e => (
              <tr key={e.cle}>
                <th scope="row">{e.nom}{e.latin && <><br /><i className="muted small">{e.latin.valeur}</i></>}</th>
                <td>{e.famille.valeur} <Cite id={e.famille.source} /></td>
                <td>{formaterSemis(e.semis)} <Cite id={e.semis.source} /></td>
                <td>{valeurs(e.hiver)}{e.hiver && e.enPlace && ' · '}{e.enPlace && <>{e.enPlace.valeur} <Cite id={e.enPlace.source} /></>}</td>
                <td>{valeurs(e.remarques)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export default function RotationPage() {
  const donnees = useLiveQuery(async () => ({
    plans: await lirePlans(),
    planches: await db.planches.toArray(),
    plantes: await db.plantes.toArray(),
    cultures: await db.cultures.toArray(),
    journal: await db.journal.toArray(),
    cycleAlerte: await lireCycle(),
    reglages: await lireReglagesPlan(),
  }), [])
  if (!donnees) return <p className="muted">Chargement…</p>

  const { plans, planches, plantes, cultures, journal, cycleAlerte, reglages } = donnees
  const maintenant = new Date().getFullYear()
  const anneeDebut = plans[0]?.anneeDebut ?? reglages?.anneeDebut ?? maintenant
  const cycle = plans[0]?.cycle ?? reglages?.cycle ?? cycleAlerte
  const groupes = groupesDuPlan(cycle)
  const tri = [...planches].sort((a, b) => (a.nom ?? '').localeCompare(b.nom ?? '', 'fr'))
  const planDe = id => plans.find(p => p.plancheId === id) ?? { plancheId: id, anneeDebut, cycle, groupeDepart: null, intercultures: {} }
  const lignes = genererPlan(tri.map(p => planDe(p.id))).map(l => ({
    ...l, ecarts: ecartsPlan({ plan: l.plan, plantes, cultures, journal, jusqua: maintenant }),
  }))
  const nomPlanche = id => planches.find(p => p.id === id)?.nom ?? 'planche'
  const nomPlante = id => plantes.find(p => p.id === id)?.nom ?? 'plante supprimée'
  const annees = Array.from({ length: cycle }, (_, i) => anneeDebut + i)
  const rhs = 'rhs-rotation'

  return (
    <div className="page-calendrier page-rotation">
      <h2>Plan de rotation</h2>
      <p className="muted small">
        Placez un groupe sur chaque planche pour l&apos;année 1 : chaque planche avance ensuite d&apos;un groupe par an, dans
        l&apos;ordre {groupes.map(g => g.nom.toLowerCase()).join(' → ')}, puis recommence. Les plantes hors rotation
        (cucurbitacées, salades, maïs, poivron, aubergine, vivaces) vont où l&apos;on veut. <Cite id={rhs} />
      </p>
      <Reglages anneeDebut={anneeDebut} cycle={cycle} cycleAlerte={cycleAlerte} aDesGroupes={plans.some(p => p.groupeDepart)} />

      {tri.length === 0
        ? <p className="panel-empty">Aucune planche. Dessinez-en sur le plan.</p>
        : (
          <div className="table-defilante">
            <table className="table-recoltes table-rotation">
              <thead>
                <tr><th scope="col">Planche</th>{annees.map(a => <th key={a} scope="col">{a}</th>)}</tr>
              </thead>
              <tbody>
                {lignes.map(l => (
                  <tr key={l.plancheId}>
                    <th scope="row">{nomPlanche(l.plancheId)}</th>
                    <td>
                      <select aria-label={`Groupe de ${nomPlanche(l.plancheId)} en ${anneeDebut}`} value={l.plan.groupeDepart ?? ''}
                        onChange={e => placerGroupe({ plancheId: l.plancheId, anneeDebut, cycle, groupeDepart: e.target.value || null })}>
                        <option value="">Hors plan</option>
                        {groupes.map(g => <option key={g.cle} value={g.cle}>{g.nom}</option>)}
                      </select>
                      <Marque ecart={l.ecarts.find(e => e.annee === anneeDebut)} />
                    </td>
                    {l.annees.slice(1).map(({ annee, groupe }) => (
                      <td key={annee}>{groupe.nom}<Marque ecart={l.ecarts.find(e => e.annee === annee)} /></td>
                    ))}
                    {!l.annees.length && annees.slice(1).map(a => <td key={a} className="muted">—</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

      <Ecarts lignes={lignes} nomPlante={nomPlante} nomPlanche={nomPlanche} debut={anneeDebut} />
      <Intercultures lignes={lignes} nomPlanche={nomPlanche} />
      <Catalogue />
    </div>
  )
}

function Marque({ ecart }) {
  if (!ecart?.ecart) return null
  return <span className="warn-text small"> · écart</span>
}
