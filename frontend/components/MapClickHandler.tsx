'use client';

import { useMapEvents } from 'react-leaflet';

interface MapClickHandlerProps {
  onSelectPosition: (lat: number, lng: number) => void;
}

export default function MapClickHandler({ onSelectPosition }: MapClickHandlerProps) {
  useMapEvents({
    click(e) {
      onSelectPosition(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}
