import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { URL_TUILES, ATTRIBUTION, capHautDuPlan, pointADistance, positionDepuisCarte } from '../../carte'

// Vue de départ quand le terrain n'a pas de position : la France métropolitaine.
const VUE_DEPART = { centre: [46.6, 2.5], zoom: 5 }
const ZOOM_TERRAIN = 17
const LONGUEUR_FLECHE_M = 40

const nombre = v => (v === '' || v === null || v === undefined ? NaN : Number(v))

/**
 * Carte OpenStreetMap du terrain : un clic ou le déplacement du repère choisit la position,
 * la flèche montre vers où regarde le haut du plan. Les tuiles ne sont demandées que tant que
 * ce composant est affiché. Au clavier, la saisie de la latitude et de la longitude reste
 * le moyen de placer le terrain (la carte se déplace aux flèches et se zoome avec + et -).
 */
export default function CarteTerrain({ lat, lon, nord, onPosition }) {
  const conteneur = useRef(null)
  const carte = useRef(null)
  const repere = useRef(null)
  const fleche = useRef(null)
  const surPosition = useRef(onPosition)
  useEffect(() => { surPosition.current = onPosition })

  // création de la carte, une seule fois
  useEffect(() => {
    const m = L.map(conteneur.current, { attributionControl: false }).setView(VUE_DEPART.centre, VUE_DEPART.zoom)
    L.tileLayer(URL_TUILES, { maxZoom: 19, attribution: ATTRIBUTION.texte }).addTo(m)
    m.on('click', e => {
      const p = positionDepuisCarte(e.latlng)
      if (p) surPosition.current(p)
    })
    carte.current = m
    return () => { m.remove(); carte.current = null; repere.current = null; fleche.current = null }
  }, [])

  // repère et flèche d'orientation, à chaque changement de position ou d'angle
  useEffect(() => {
    const m = carte.current
    const la = nombre(lat), lo = nombre(lon)
    if (!m) return
    if (!Number.isFinite(la) || !Number.isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) {
      repere.current?.remove(); fleche.current?.remove(); repere.current = fleche.current = null
      return
    }
    if (!repere.current) {
      repere.current = L.marker([la, lo], {
        draggable: true,
        keyboard: false,
        icon: L.divIcon({ className: 'carte-repere', iconSize: [18, 18], iconAnchor: [9, 9] }),
      }).addTo(m)
      repere.current.on('dragend', () => {
        const p = positionDepuisCarte(repere.current.getLatLng())
        if (p) surPosition.current(p)
      })
      m.setView([la, lo], Math.max(m.getZoom(), ZOOM_TERRAIN))
    } else {
      repere.current.setLatLng([la, lo])
    }
    const bout = pointADistance({ lat: la, lon: lo }, capHautDuPlan(nord), LONGUEUR_FLECHE_M)
    const trait = [[la, lo], [bout.lat, bout.lon]]
    if (fleche.current) fleche.current.setLatLngs(trait)
    else fleche.current = L.polyline(trait, { color: '#b91c1c', weight: 4 }).addTo(m)
  }, [lat, lon, nord])

  return (
    <figure className="carte-terrain">
      <div ref={conteneur} className="carte-zone" role="application" aria-label="Carte OpenStreetMap du terrain : cliquer pour placer le terrain" />
      <figcaption className="small muted">
        Trait rouge : direction du haut du plan.{' '}
        <a href={ATTRIBUTION.url} target="_blank" rel="noopener noreferrer">{ATTRIBUTION.texte}</a>,
        données sous licence{' '}
        <a href={ATTRIBUTION.licenceUrl} target="_blank" rel="noopener noreferrer">{ATTRIBUTION.licence}</a>.
      </figcaption>
    </figure>
  )
}
