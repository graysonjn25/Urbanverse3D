/**
 * City registry. Adding a Tanzanian city = adding an entry here.
 * Bookmarks are camera viewpoints only (approximate centres), not data.
 */
export interface Bookmark {
  name: string;
  lon: number;
  lat: number;
  /** camera height above ground in metres */
  height: number;
  heading?: number;
  pitch?: number;
}

export interface City {
  id: string;
  name: string;
  region: string;
  /** [west, south, east, north] — used to bound geocoder search */
  bbox: [number, number, number, number];
  home: Bookmark;
  bookmarks: Bookmark[];
}

export const cities: City[] = [
  {
    id: "dar-es-salaam",
    name: "Dar es Salaam",
    region: "Dar es Salaam Region",
    bbox: [38.95, -7.25, 39.6, -6.5],
    home: { name: "City Centre (Posta)", lon: 39.2885, lat: -6.8235, height: 1400, heading: 20, pitch: -35 },
    bookmarks: [
      { name: "City Centre (Posta)", lon: 39.2885, lat: -6.8175, height: 900, heading: 20, pitch: -35 },
      { name: "Kariakoo", lon: 39.2735, lat: -6.8245, height: 900, heading: 0, pitch: -40 },
      { name: "Masaki / Msasani", lon: 39.2805, lat: -6.7505, height: 1200, heading: 0, pitch: -38 },
      { name: "Mlimani City", lon: 39.2285, lat: -6.7735, height: 900, heading: 0, pitch: -40 },
      { name: "Sinza", lon: 39.2195, lat: -6.7735, height: 1000, heading: 0, pitch: -40 },
      { name: "Ubungo", lon: 39.2045, lat: -6.7865, height: 1000, heading: 0, pitch: -40 },
      { name: "Kigamboni ferry", lon: 39.2985, lat: -6.8285, height: 1100, heading: 0, pitch: -38 },
      { name: "JNIA Airport", lon: 39.2026, lat: -6.8781, height: 2500, heading: 0, pitch: -45 },
    ],
  },
  {
    id: "dodoma",
    name: "Dodoma",
    region: "Dodoma Region",
    bbox: [35.55, -6.35, 35.95, -5.95],
    home: { name: "Dodoma centre", lon: 35.7516, lat: -6.173, height: 1600, pitch: -38 },
    bookmarks: [],
  },
  {
    id: "arusha",
    name: "Arusha",
    region: "Arusha Region",
    bbox: [36.55, -3.5, 36.8, -3.28],
    home: { name: "Arusha centre", lon: 36.683, lat: -3.3869, height: 1600, pitch: -38 },
    bookmarks: [],
  },
  {
    id: "mwanza",
    name: "Mwanza",
    region: "Mwanza Region",
    bbox: [32.8, -2.65, 33.05, -2.4],
    home: { name: "Mwanza centre", lon: 32.9, lat: -2.516, height: 1600, pitch: -38 },
    bookmarks: [],
  },
  {
    id: "zanzibar",
    name: "Zanzibar City",
    region: "Mjini Magharibi",
    bbox: [39.15, -6.25, 39.3, -6.08],
    home: { name: "Stone Town", lon: 39.1895, lat: -6.1625, height: 1000, pitch: -38 },
    bookmarks: [],
  },
];

export const defaultCity = cities[0];
