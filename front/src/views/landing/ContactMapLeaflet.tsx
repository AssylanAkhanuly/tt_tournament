'use client';

/* Карта на странице «Контакты» ✳ (03.12.2026, «ТЗ новый сайт» — «карта расположения»; SITE.md): одна метка в
   точке из настроек сайта. Подложка — улицы OpenStreetMap (адрес ищут по улицам, а не по спутнику, как место
   турнира в `KzMapLeaflet`); плашки Leaflet и OSM на карте нет ✳ (12.12.2026, просьба владельца
   продукта): обязательная по условиям OSM подпись источника стоит рядом с картой, на странице (`ContactsView`). Колесо
   мыши карту не приближает — страница прокручивается дальше. */

import 'leaflet/dist/leaflet.css';

import L from 'leaflet';
import { MapContainer, Marker, TileLayer, Tooltip } from 'react-leaflet';

const OSM_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

/* Указатель ✳ (31.12.2026, замечание федерации: «указателя нет» — точка в 22 px терялась среди улиц): острие — в точке адреса. */
const pin = L.divIcon({
  className: '',
  iconSize: [48, 60],
  iconAnchor: [24, 58],
  html: '<svg viewBox="0 0 48 60" class="block size-full drop-shadow-lg" data-testid="contact-map-pin"><path d="M24 58S44 36 44 22a20 20 0 1 0-40 0c0 14 20 36 20 36Z" class="fill-qtt-coral stroke-white" stroke-width="3"/><circle cx="24" cy="22" r="7.5" class="fill-white"/></svg>',
});

export default function ContactMapLeaflet({ lat, lng, label }: { lat: number; lng: number; label: string }) {
  return (
    <div className="h-full w-full [&_.leaflet-container]:h-full [&_.leaflet-container]:w-full" data-testid="contact-map" role="img" aria-label={'Карта: ' + label}>
      <MapContainer center={[lat, lng]} zoom={15} scrollWheelZoom={false} attributionControl={false}>
        <TileLayer url={OSM_URL} maxZoom={19} />
        <Marker position={[lat, lng]} icon={pin}>
          <Tooltip permanent direction="top" offset={[0, -60]} className="!rounded-xl !border-0 !px-3 !py-2 !text-[0.875rem] !font-medium !text-sky-950 !shadow-lg">{label}</Tooltip>
        </Marker>
      </MapContainer>
    </div>
  );
}
