// Réglage de la date et de l'heure des ombres portées (CDC F2.2, #33), posé sur le plan
// quand le calque « Ombres portées » est affiché.
import { useApp } from '../../AppContext'
import { ombresPortees } from '../../ombres'
import { DIRECTIONS } from '../../zones'

const deux = n => String(n).padStart(2, '0')
const texteDate = d => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`
const minutesDuJour = d => d.getHours() * 60 + d.getMinutes()
const texteHeure = m => `${deux(Math.floor(m / 60))}:${deux(m % 60)}`

// Date et heure lues sur l'horloge de l'appareil (son fuseau)
function moment(jour, minutes) {
  const [a, mo, j] = jour.split('-').map(Number)
  return new Date(a, mo - 1, j, Math.floor(minutes / 60), minutes % 60)
}

function resume({ raison, soleil }) {
  if (raison === 'position') {
    return 'Renseignez la position du terrain (Administration › Terrain) pour calculer les ombres.'
  }
  if (raison === 'nuit') return 'Soleil couché à cette heure : pas d’ombre.'
  const az = Math.round(soleil.azimutDeg) % 360
  const dir = DIRECTIONS[Math.round(az / 45) % 8]
  return `Soleil à ${Math.round(soleil.hauteurDeg)}° au-dessus de l’horizon, ${dir.a} (azimut ${az}°).`
}

export default function ReglageOmbres() {
  const { terrain, arbres, momentOmbres, setMomentOmbres } = useApp()
  const jour = texteDate(momentOmbres)
  const minutes = minutesDuJour(momentOmbres)
  const resultat = ombresPortees({ terrain, arbres, date: momentOmbres })

  return (
    <section className="reglage-ombres" aria-label="Ombres portées">
      <div className="reglage-ombres-ligne">
        <label>Date
          <input
            type="date" value={jour} required
            onChange={e => { if (e.target.value) setMomentOmbres(moment(e.target.value, minutes)) }}
          />
        </label>
        <label className="reglage-ombres-heure">Heure
          <input
            type="range" min="0" max="1425" step="15" value={minutes - (minutes % 15)}
            aria-valuetext={texteHeure(minutes)}
            onChange={e => setMomentOmbres(moment(jour, Number(e.target.value)))}
          />
          <output>{texteHeure(minutes)}</output>
        </label>
        <button type="button" className="btn-secondary small" onClick={() => setMomentOmbres(new Date())}>
          Maintenant
        </button>
      </div>
      <p className="reglage-ombres-resume" aria-live="polite">{resume(resultat)}</p>
      <p className="reglage-ombres-note">
        Terrain supposé plat, feuillage identique en toute saison, heure de cet appareil.
        Position du soleil : équations de la NOAA.
      </p>
    </section>
  )
}
