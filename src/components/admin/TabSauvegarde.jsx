import { useRef, useState } from 'react'
import { Download, Upload, AlertTriangle } from 'lucide-react'
import {
  exporterDonnees, importerDonnees, lireFichierSauvegarde, validerSauvegarde,
  nomFichierSauvegarde, resumeSauvegarde, ErreurSauvegarde,
} from '../../db/sauvegarde'

/** Propose au navigateur de télécharger toutes les données dans un fichier JSON. */
async function telechargerSauvegarde() {
  const fichier = await exporterDonnees()
  const blob = new Blob([JSON.stringify(fichier, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nomFichierSauvegarde()
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

const total = compte => Object.values(compte).reduce((s, n) => s + n, 0)

// ─── Onglet Sauvegarde (CDC F0.1) ────────────────────────────────────────────
export default function TabSauvegarde({ onImport }) {
  const inputRef = useRef(null)
  const [fichier, setFichier] = useState(null) // { nomFichier, contenu }
  const [mode, setMode] = useState('fusionner')
  const [confirmer, setConfirmer] = useState(false)
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState('')
  const [bilan, setBilan] = useState('')

  async function exporter() {
    setErreur('')
    try {
      await telechargerSauvegarde()
    } catch (e) {
      setErreur(`Export impossible : ${e.message}`)
    }
  }

  async function choisirFichier(e) {
    const f = e.target.files?.[0]
    e.target.value = '' // pouvoir rechoisir le même fichier
    setErreur(''); setBilan(''); setConfirmer(false); setFichier(null)
    if (!f) return
    try {
      const contenu = lireFichierSauvegarde(await f.text())
      validerSauvegarde(contenu)
      setFichier({ nomFichier: f.name, contenu })
    } catch (err) {
      setErreur(err instanceof ErreurSauvegarde ? err.message : `Lecture impossible : ${err.message}`)
    }
  }

  async function importer() {
    setEnCours(true); setErreur('')
    try {
      const r = await importerDonnees(fichier.contenu, mode)
      const n = total(r.ajoutes), ign = total(r.ignores)
      setBilan(mode === 'remplacer'
        ? `Données remplacées : ${n} ligne${n > 1 ? 's' : ''} importée${n > 1 ? 's' : ''}.`
        : `Fusion terminée : ${n} élément${n > 1 ? 's' : ''} ajouté${n > 1 ? 's' : ''}`
          + (ign ? `, ${ign} ignoré${ign > 1 ? 's' : ''} (déjà présent${ign > 1 ? 's' : ''} ou sans lien valide).` : '.'))
      setFichier(null); setConfirmer(false)
      await onImport()
    } catch (err) {
      setErreur(err instanceof ErreurSauvegarde
        ? err.message
        : `Import impossible, vos données n'ont pas été modifiées : ${err.message}`)
    } finally {
      setEnCours(false)
    }
  }

  const exporteLe = fichier?.contenu.exporteLe ? new Date(fichier.contenu.exporteLe) : null

  return (
    <div className="admin-tab-content">
      <h3>Sauvegarde</h3>
      <p className="muted small">
        Vos données restent dans ce navigateur. Les effacer, ou changer de navigateur ou
        d&apos;appareil, les fait disparaître : exportez-les régulièrement dans un fichier.
      </p>

      <h4>Exporter</h4>
      <div className="admin-actions">
        <button className="btn-primary" onClick={exporter}>
          <Download size={14}/> Télécharger une sauvegarde
        </button>
      </div>

      <h4>Importer</h4>
      <div className="admin-actions">
        <button className="btn-secondary" onClick={() => inputRef.current?.click()} disabled={enCours}>
          <Upload size={14}/> Choisir un fichier…
        </button>
        <input
          ref={inputRef} type="file" accept=".json,application/json"
          onChange={choisirFichier} hidden aria-label="Fichier de sauvegarde"
        />
      </div>

      {fichier && (
        <div className="sauvegarde-import">
          <p>
            <strong>{fichier.nomFichier}</strong>
            {exporteLe && !isNaN(exporteLe) && <> — exporté le {exporteLe.toLocaleString('fr-FR')}</>}
            <br/><span className="muted small">{resumeSauvegarde(fichier.contenu)}</span>
          </p>

          <fieldset className="sauvegarde-modes">
            <legend>Que faire de ce fichier ?</legend>
            <label>
              <input type="radio" name="mode" value="fusionner" checked={mode === 'fusionner'}
                onChange={() => { setMode('fusionner'); setConfirmer(false) }} />
              <span>
                <strong>Fusionner</strong> : ajouter son contenu à mon potager. Mes réglages
                et mon poulailler sont gardés ; une plante ou une race déjà présente (même nom)
                n&apos;est pas recopiée. Fusionner deux fois le même fichier crée des doublons.
              </span>
            </label>
            <label>
              <input type="radio" name="mode" value="remplacer" checked={mode === 'remplacer'}
                onChange={() => { setMode('remplacer'); setConfirmer(false) }} />
              <span><strong>Remplacer</strong> : effacer toutes mes données et mettre celles du fichier à la place.</span>
            </label>
          </fieldset>

          {mode === 'fusionner' && (
            <div className="admin-actions">
              <button className="btn-primary" onClick={importer} disabled={enCours}>Fusionner avec mon potager</button>
              <button className="btn-ghost" onClick={() => setFichier(null)} disabled={enCours}>Annuler</button>
            </div>
          )}

          {mode === 'remplacer' && !confirmer && (
            <div className="admin-actions">
              <button className="btn-primary" onClick={() => setConfirmer(true)} disabled={enCours}>Remplacer mes données…</button>
              <button className="btn-ghost" onClick={() => setFichier(null)} disabled={enCours}>Annuler</button>
            </div>
          )}

          {mode === 'remplacer' && confirmer && (
            <div className="sauvegarde-confirmation" role="alertdialog" aria-labelledby="confirmer-remplacement"
              onKeyDown={e => { if (e.key === 'Escape' && !enCours) setConfirmer(false) }}>
              <p id="confirmer-remplacement" className="warn-text">
                <AlertTriangle size={14}/> Toutes les données actuelles de ce navigateur seront
                effacées et remplacées par celles du fichier. Cette action est irréversible.
              </p>
              <div className="admin-actions">
                <button className="btn-secondary" onClick={exporter} disabled={enCours}>
                  <Download size={14}/> Télécharger d&apos;abord mes données actuelles
                </button>
              </div>
              <div className="admin-actions">
                <button className="btn-primary danger" onClick={importer} disabled={enCours}>Oui, remplacer mes données</button>
                <button className="btn-ghost" onClick={() => setConfirmer(false)} disabled={enCours} autoFocus>Annuler</button>
              </div>
            </div>
          )}
        </div>
      )}

      {erreur && <p className="field-error" role="alert">{erreur}</p>}
      {bilan && <p className="info-badge" role="status">{bilan}</p>}
    </div>
  )
}
