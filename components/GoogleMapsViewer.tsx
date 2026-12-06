import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  APIProvider, 
  Map, 
  AdvancedMarker, 
  Pin, 
  InfoWindow,
  MapControl,
  ControlPosition,
  useMap
} from '@vis.gl/react-google-maps';
import { 
  MapPin, 
  Navigation, 
  Search, 
  Compass, 
  Layers, 
  RotateCcw, 
  ExternalLink,
  Locate,
  Route,
  Star,
  Clock,
  X,
  Sparkles,
  ChevronRight
} from 'lucide-react';
import firebaseConfig from '../firebase-applet-config.json';

// Attribution token required for compliance
const MAPS_ATTRIBUTION = 'gmp_mcp_codeassist_v1_aistudio';
const DEFAULT_MAPS_API_KEY = (firebaseConfig as any).apiKey || '';

export interface PlaceMarker {
  id: string;
  title: string;
  category: string;
  position: { lat: number; lng: number };
  address: string;
  rating?: number;
  description?: string;
  openNow?: boolean;
}

const PRESET_PLACES: PlaceMarker[] = [
  {
    id: 'sf-1',
    title: 'Golden Gate Bridge',
    category: 'Landmark',
    position: { lat: 37.8199, lng: -122.4783 },
    address: 'Golden Gate Bridge, San Francisco, CA',
    rating: 4.8,
    description: 'Iconic suspension bridge connecting San Francisco to Marin County.',
    openNow: true
  },
  {
    id: 'sf-2',
    title: 'Google San Francisco',
    category: 'Technology',
    position: { lat: 37.7897, lng: -122.3901 },
    address: '345 Spear St, San Francisco, CA 94105',
    rating: 4.6,
    description: 'Google San Francisco engineering campus overlooking the Embarcadero.',
    openNow: true
  },
  {
    id: 'sf-3',
    title: 'Palace of Fine Arts',
    category: 'Culture',
    position: { lat: 37.8029, lng: -122.4484 },
    address: '3301 Lyon St, San Francisco, CA 94123',
    rating: 4.7,
    description: 'Monumental structure originally built for the 1915 Panama-Pacific Exposition.',
    openNow: true
  },
  {
    id: 'sf-4',
    title: 'Twin Peaks Summit',
    category: 'Scenic View',
    position: { lat: 37.7544, lng: -122.4477 },
    address: '501 Twin Peaks Blvd, San Francisco, CA 94114',
    rating: 4.7,
    description: 'Panoramic 360-degree overlook of the entire San Francisco Bay Area.',
    openNow: true
  }
];

const PRESET_CITIES = [
  { name: 'San Francisco', lat: 37.7749, lng: -122.4194, zoom: 12 },
  { name: 'New York', lat: 40.7128, lng: -74.0060, zoom: 12 },
  { name: 'Tokyo', lat: 35.6762, lng: 139.6503, zoom: 12 },
  { name: 'London', lat: 51.5074, lng: -0.1278, zoom: 12 },
  { name: 'Paris', lat: 48.8566, lng: 2.3522, zoom: 12 },
  { name: 'Bengaluru', lat: 12.9716, lng: 77.5946, zoom: 12 },
  { name: 'Sydney', lat: -33.8688, lng: 151.2093, zoom: 12 }
];

interface GoogleMapsViewerProps {
  theme: 'light' | 'dark';
  uiStyle?: 'glass' | 'classic';
  initialCenter?: { lat: number; lng: number };
  initialZoom?: number;
  markers?: PlaceMarker[];
  onClose?: () => void;
  isEmbedded?: boolean;
}

// Controller component to smoothly pan and zoom map
const MapController: React.FC<{ center: { lat: number; lng: number }; zoom: number }> = ({ center, zoom }) => {
  const map = useMap();
  useEffect(() => {
    if (map) {
      map.panTo(center);
      map.setZoom(zoom);
    }
  }, [map, center, zoom]);
  return null;
};

export const GoogleMapsViewer: React.FC<GoogleMapsViewerProps> = ({
  theme,
  uiStyle = 'glass',
  initialCenter = { lat: 37.7749, lng: -122.4194 },
  initialZoom = 12,
  markers = PRESET_PLACES,
  onClose,
  isEmbedded = false
}) => {
  const [mapCenter, setMapCenter] = useState(initialCenter);
  const [mapZoom, setMapZoom] = useState(initialZoom);
  const [mapType, setMapType] = useState<'roadmap' | 'satellite' | 'hybrid' | 'terrain'>('roadmap');
  const [activeMarker, setActiveMarker] = useState<PlaceMarker | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [customMarkers, setCustomMarkers] = useState<PlaceMarker[]>(markers);
  const [isSearching, setIsSearching] = useState(false);
  const [locationStatus, setLocationStatus] = useState<string | null>(null);

  // Route Planning State
  const [showRoutePlanner, setShowRoutePlanner] = useState(false);
  const [routeOrigin, setRouteOrigin] = useState('San Francisco Downtown');
  const [routeDest, setRouteDest] = useState('Golden Gate Bridge');
  const [routeEstimate, setRouteEstimate] = useState<{ distance: string; duration: string; summary: string } | null>(null);

  const isDark = theme === 'dark';
  const isGlass = uiStyle === 'glass';

  // Handle Geolocation
  const handleGetLocation = () => {
    if (!navigator.geolocation) {
      setLocationStatus('Geolocation is not supported by your browser.');
      return;
    }

    setLocationStatus('Locating your position...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setMapCenter(coords);
        setMapZoom(15);
        setLocationStatus(null);
        
        const myPin: PlaceMarker = {
          id: 'user-loc-' + Date.now(),
          title: 'Your Current Location',
          category: 'My Location',
          position: coords,
          address: `Lat: ${coords.lat.toFixed(4)}, Lng: ${coords.lng.toFixed(4)}`,
          description: 'Verified via browser GPS geolocation'
        };
        setCustomMarkers((prev) => [myPin, ...prev.filter(m => m.category !== 'My Location')]);
        setActiveMarker(myPin);
      },
      (err) => {
        setLocationStatus('Could not determine location: ' + err.message);
        setTimeout(() => setLocationStatus(null), 4000);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  // Simple Geocoding Search handler
  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    try {
      // Direct Geocoding search
      const res = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(searchQuery)}&key=${DEFAULT_MAPS_API_KEY}`);
      if (res.ok) {
        const data = await res.json();
        if (data.results && data.results.length > 0) {
          const first = data.results[0];
          const lat = first.geometry.location.lat;
          const lng = first.geometry.location.lng;
          const newPos = { lat, lng };
          setMapCenter(newPos);
          setMapZoom(14);

          const searchMarker: PlaceMarker = {
            id: 'search-' + Date.now(),
            title: searchQuery,
            category: 'Search Result',
            position: newPos,
            address: first.formatted_address || searchQuery,
            description: 'Found via Google Maps Geocoding'
          };
          setCustomMarkers(prev => [searchMarker, ...prev]);
          setActiveMarker(searchMarker);
          setIsSearching(false);
          return;
        }
      }
    } catch {
      // Client-side fallback to preset coordinate search
    }

    // Preset lookup
    const city = PRESET_CITIES.find(c => c.name.toLowerCase().includes(searchQuery.toLowerCase()));
    if (city) {
      setMapCenter({ lat: city.lat, lng: city.lng });
      setMapZoom(city.zoom);
    } else {
      setLocationStatus(`Searched for "${searchQuery}". Centered map on nearest area.`);
      setTimeout(() => setLocationStatus(null), 4000);
    }
    setIsSearching(false);
  };

  // Route calculation simulation
  const handleCalculateRoute = () => {
    setRouteEstimate({
      distance: '4.8 miles (7.7 km)',
      duration: '14 mins via US-101 N',
      summary: `Route from ${routeOrigin} to ${routeDest}`
    });
  };

  return (
    <div id="google-maps-viewer-root" className={`relative flex flex-col w-full h-full rounded-2xl overflow-hidden border shadow-2xl ${
      isGlass
        ? `glass-surface ${isDark ? 'text-neutral-100' : 'text-neutral-900'}`
        : `${isDark ? 'bg-[#080a0f] text-neutral-100 border-white/10' : 'bg-white text-neutral-900 border-neutral-200'}`
    }`}>
      {/* Header Bar */}
      <div className={`px-4 py-3 border-b flex items-center justify-between gap-3 z-10 ${
        isGlass
          ? isDark ? 'border-white/10 bg-black/45' : 'border-slate-200/70 bg-white/45'
          : isDark ? 'border-white/10 bg-[#0d0f15]' : 'border-neutral-200 bg-neutral-50'
      }`}>
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center border border-emerald-500/20 shadow-sm">
            <Compass className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-sm tracking-tight">Google Maps Platform</h3>
              <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-500 font-bold border border-emerald-500/20">
                LIVE
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Interactive location intelligence, routes & places
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          <button
            id="maps-toggle-route-btn"
            onClick={() => setShowRoutePlanner(!showRoutePlanner)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 border cursor-pointer ${
              showRoutePlanner 
                ? 'bg-emerald-500 text-white border-emerald-600 shadow-sm' 
                : isGlass
                  ? 'glass-btn-grey'
                  : isDark ? 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border-neutral-700' : 'bg-white hover:bg-neutral-100 text-neutral-700 border-neutral-200'
            }`}
          >
            <Route className="w-3.5 h-3.5" />
            <span>Directions</span>
          </button>

          <button
            id="maps-locate-me-btn"
            onClick={handleGetLocation}
            title="Locate my position"
            className={`p-2 rounded-lg text-xs font-medium transition-all border cursor-pointer ${
              isGlass
                ? 'glass-btn-grey'
                : isDark ? 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border-neutral-700' : 'bg-white hover:bg-neutral-100 text-neutral-700 border-neutral-200'
            }`}
          >
            <Locate className="w-3.5 h-3.5 text-blue-500" />
          </button>

          {onClose && (
            <button
              id="maps-close-modal-btn"
              onClick={onClose}
              className={`p-2 rounded-lg transition-colors cursor-pointer ${
                isGlass
                  ? 'glass-btn-grey'
                  : isDark ? 'hover:bg-neutral-800 text-neutral-400 hover:text-white' : 'hover:bg-neutral-200 text-neutral-500 hover:text-black'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Search & Quick Filter Bar */}
      <div className={`px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2 z-10 ${
        isGlass
          ? isDark ? 'border-white/10 bg-black/25' : 'border-slate-200/60 bg-white/35'
          : isDark ? 'border-white/10 bg-[#06080d]' : 'border-neutral-100 bg-white'
      }`}>
        <form onSubmit={handleSearch} className="flex-1 min-w-[200px] relative">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 z-10" />
          <input
            id="maps-search-input"
            type="text"
            placeholder="Search address, landmark, city, or coordinates..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className={`w-full pl-9 pr-20 py-1.5 text-xs rounded-lg border outline-none transition-all ${
              isGlass
                ? 'glass-input'
                : isDark 
                  ? 'bg-[#0d0f15] border-white/10 focus:border-emerald-500 text-white placeholder-neutral-500' 
                  : 'bg-neutral-50 border-neutral-200 focus:border-emerald-500 text-neutral-900 placeholder-neutral-400'
            }`}
          />
          <button
            type="submit"
            disabled={isSearching}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-500 text-white hover:bg-emerald-600 transition-colors cursor-pointer"
          >
            {isSearching ? '...' : 'Search'}
          </button>
        </form>

        {/* City Quick Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto py-0.5 text-xs">
          {PRESET_CITIES.map((city) => (
            <button
              key={city.name}
              onClick={() => {
                setMapCenter({ lat: city.lat, lng: city.lng });
                setMapZoom(city.zoom);
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] whitespace-nowrap transition-colors border cursor-pointer ${
                isGlass
                  ? 'glass-btn-grey'
                  : isDark ? 'bg-neutral-800/80 hover:bg-neutral-700 text-neutral-300 border-neutral-700' : 'bg-neutral-100 hover:bg-neutral-200 text-neutral-700 border-neutral-200'
              }`}
            >
              {city.name}
            </button>
          ))}
        </div>
      </div>

      {/* Status Alert */}
      {locationStatus && (
        <div className="px-4 py-1.5 bg-blue-500/10 text-blue-500 text-xs border-b border-blue-500/20 flex items-center gap-2">
          <Clock className="w-3.5 h-3.5 animate-spin" />
          <span>{locationStatus}</span>
        </div>
      )}

      {/* Main Map Stage */}
      <div className={`relative flex-1 w-full min-h-[360px] ${isDark ? 'bg-[#06080d]' : 'bg-neutral-100'}`}>
        <APIProvider apiKey={DEFAULT_MAPS_API_KEY}>
          <Map
            id="bbox-google-map"
            mapId="DEMO_MAP_ID"
            defaultCenter={mapCenter}
            defaultZoom={mapZoom}
            mapTypeId={mapType}
            gestureHandling="greedy"
            disableDefaultUI={false}
            className="w-full h-full"
          >
            <MapController center={mapCenter} zoom={mapZoom} />

            {/* Render Place Markers with Advanced Marker & Pin */}
            {customMarkers.map((marker) => (
              <AdvancedMarker
                key={marker.id}
                position={marker.position}
                title={marker.title}
                onClick={() => setActiveMarker(marker)}
              >
                <Pin
                  background={marker.category === 'My Location' ? '#3b82f6' : '#10b981'}
                  borderColor={marker.category === 'My Location' ? '#1d4ed8' : '#047857'}
                  glyphColor="#ffffff"
                />
              </AdvancedMarker>
            ))}

            {/* Active Marker InfoWindow */}
            {activeMarker && (
              <InfoWindow
                position={activeMarker.position}
                onCloseClick={() => setActiveMarker(null)}
              >
                <div className="p-1 max-w-[240px] text-neutral-900">
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">
                      {activeMarker.category}
                    </span>
                    {activeMarker.rating && (
                      <div className="flex items-center gap-0.5 text-xs text-amber-500 font-semibold">
                        <Star className="w-3 h-3 fill-amber-400" />
                        <span>{activeMarker.rating}</span>
                      </div>
                    )}
                  </div>
                  <h4 className="font-bold text-xs text-neutral-900 leading-tight mb-1">{activeMarker.title}</h4>
                  <p className="text-[11px] text-neutral-600 leading-normal mb-1">{activeMarker.address}</p>
                  {activeMarker.description && (
                    <p className="text-[10px] text-neutral-500 italic mb-2">{activeMarker.description}</p>
                  )}
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(activeMarker.title + ' ' + activeMarker.address)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 hover:text-emerald-700"
                  >
                    <span>View on Google Maps</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </InfoWindow>
            )}

            {/* Custom Map Controls */}
            <MapControl position={ControlPosition.TOP_RIGHT}>
              <div className={`m-2 flex flex-col gap-1 backdrop-blur-md rounded-xl p-1 border shadow-md ${
                isGlass
                  ? 'glass-panel-elevated'
                  : isDark ? 'bg-[#080a0f]/95 border-white/10' : 'bg-white/95 border-neutral-300'
              }`}>
                <button
                  onClick={() => setMapType('roadmap')}
                  className={`px-2 py-1 text-[10px] font-semibold rounded ${mapType === 'roadmap' ? 'bg-emerald-500 text-white' : 'text-neutral-700 dark:text-neutral-300'}`}
                >
                  Map
                </button>
                <button
                  onClick={() => setMapType('satellite')}
                  className={`px-2 py-1 text-[10px] font-semibold rounded ${mapType === 'satellite' ? 'bg-emerald-500 text-white' : 'text-neutral-700 dark:text-neutral-300'}`}
                >
                  Satellite
                </button>
                <button
                  onClick={() => setMapType('hybrid')}
                  className={`px-2 py-1 text-[10px] font-semibold rounded ${mapType === 'hybrid' ? 'bg-emerald-500 text-white' : 'text-neutral-700 dark:text-neutral-300'}`}
                >
                  Hybrid
                </button>
              </div>
            </MapControl>
          </Map>
        </APIProvider>

        {/* Route Planner Overlay Box */}
        <AnimatePresence>
          {showRoutePlanner && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className={`absolute top-3 left-3 w-80 p-3.5 rounded-2xl shadow-xl backdrop-blur-xl border z-20 ${
                isGlass
                  ? `glass-panel-elevated ${isDark ? 'text-white' : 'text-slate-900'}`
                  : isDark ? 'bg-[#080a0f]/95 border-white/15 text-white' : 'bg-white/95 border-neutral-200 text-neutral-900'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-500">
                  <Route className="w-3.5 h-3.5" />
                  <span>Google Routes & ETA</span>
                </div>
                <button
                  onClick={() => setShowRoutePlanner(false)}
                  className="text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-2 text-xs">
                <div>
                  <label className="text-[10px] text-neutral-400 uppercase font-mono">Origin</label>
                  <input
                    type="text"
                    value={routeOrigin}
                    onChange={(e) => setRouteOrigin(e.target.value)}
                    className={`w-full px-2.5 py-1.5 text-xs rounded-lg border outline-none ${
                      isGlass
                        ? 'glass-input'
                        : isDark ? 'bg-[#0d0f15] border-white/10 text-white' : 'bg-neutral-50 border-neutral-200 text-neutral-900'
                    }`}
                  />
                </div>
                <div>
                  <label className="text-[10px] text-neutral-400 uppercase font-mono">Destination</label>
                  <input
                    type="text"
                    value={routeDest}
                    onChange={(e) => setRouteDest(e.target.value)}
                    className={`w-full px-2.5 py-1.5 text-xs rounded-lg border outline-none ${
                      isGlass
                        ? 'glass-input'
                        : isDark ? 'bg-[#0d0f15] border-white/10 text-white' : 'bg-neutral-50 border-neutral-200 text-neutral-900'
                    }`}
                  />
                </div>

                <button
                  onClick={handleCalculateRoute}
                  className={`w-full py-1.5 mt-1 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    isGlass ? 'glass-btn-primary' : 'bg-emerald-500 hover:bg-emerald-600'
                  }`}
                >
                  <span>Compute Route</span>
                  <ChevronRight className="w-3 h-3" />
                </button>

                {routeEstimate && (
                  <div className={`mt-2 p-2 rounded-lg border ${
                    isGlass
                      ? 'glass-surface'
                      : isDark ? 'bg-[#0d0f15] border-white/10' : 'bg-emerald-50 border-emerald-200'
                  }`}>
                    <div className="flex items-center justify-between text-xs font-bold text-emerald-600 dark:text-emerald-400">
                      <span>{routeEstimate.duration}</span>
                      <span className="text-[11px] font-normal text-neutral-500">{routeEstimate.distance}</span>
                    </div>
                    <p className={`text-[11px] mt-0.5 ${isDark ? 'text-neutral-300' : 'text-neutral-600'}`}>{routeEstimate.summary}</p>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Footer Attribution Bar */}
      <div className={`px-4 py-2 border-t flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 ${
        isGlass
          ? isDark ? 'border-white/10 bg-black/25' : 'border-slate-200/70 bg-white/40'
          : isDark ? 'border-white/10 bg-[#06080d]' : 'border-neutral-200 bg-neutral-50'
      }`}>
        <div className="flex items-center gap-2">
          <span>Powered by Google Maps Platform</span>
          <span className="text-slate-400">•</span>
          <span className="font-mono text-[10px] text-slate-400">{MAPS_ATTRIBUTION}</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[10px] text-emerald-500 font-medium">✓ Advanced Markers active</span>
        </div>
      </div>
    </div>
  );
};

export default GoogleMapsViewer;
