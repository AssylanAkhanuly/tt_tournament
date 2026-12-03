'use client';

/* Карта на странице «Контакты» ✳ (03.12.2026, «ТЗ новый сайт» — «карта расположения»; SITE.md): одна метка в
   точке из настроек сайта. Подложка — улицы OpenStreetMap (адрес ищут по улицам, а не по спутнику, как место
   турнира в `KzMapLeaflet`); подпись источника OSM обязательна по его условиям, поэтому она оставлена. Колесо
   мыши карту не приближает — страница прокручивается дальше. */

import 'leaflet/dist/leaflet.css';

import L from 'leaflet';
import { MapContainer, Marker, TileLayer } from 'react-leaflet';

const OSM_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

const pin = L.divIcon({
  className: '',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
  html: '<span class="block size-full rounded-full border-[3px] border-white bg-brand-500 shadow-md" data-testid="contact-map-pin"></span>',
});

export default function ContactMapLeaflet({ lat, lng, label }: { lat: number; lng: number; label: string }) {
  return (
    <div className="h-full w-full [&_.leaflet-container]:h-full [&_.leaflet-container]:w-full" data-testid="contact-map" role="img" aria-label={'Карта: ' + label}>
      <MapContainer center={[lat, lng]} zoom={15} scrollWheelZoom={false}>
        <TileLayer url={OSM_URL} attribution={OSM_ATTRIBUTION} maxZoom={19} />
        <Marker position={[lat, lng]} icon={pin} title={label} />
      </MapContainer>
    </div>
  );
}
