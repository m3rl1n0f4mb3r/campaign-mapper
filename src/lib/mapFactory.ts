import type { 
  CampaignMap, 
  GridConfig, 
  Hex, 
  HexCoord,
  ImageOverlay,
  MapMode,
  Marker,
  MarkerTrail,
} from './types';
import { 
  DEFAULT_GRID_CONFIG, 
  DEFAULT_CAMPAIGN_SETTINGS,
  coordToKey,
} from './types';
import { generateGridCoords } from './hexUtils';

// ============================================
// MAP CREATION
// ============================================

export interface CreateMapOptions {
  name: string;
  mode: MapMode;
  gridConfig?: Partial<GridConfig>;
  imageOverlay?: ImageOverlay;
  defaultTerrain?: string;
}

/**
 * Create a new campaign map
 */
export function createMap(options: CreateMapOptions): CampaignMap {
  const id = `map-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  const now = new Date().toISOString();
  
  const gridConfig: GridConfig = {
    ...DEFAULT_GRID_CONFIG,
    ...options.gridConfig,
  };
  
  // Generate hex coordinates
  const coords = generateGridCoords(gridConfig);
  
  // Create hex objects
  const hexes: Hex[] = coords.map(coord => ({
    coord,
    terrainId: options.defaultTerrain || 'unknown',
  }));
  
  return {
    id,
    name: options.name,
    createdAt: now,
    updatedAt: now,
    mode: options.mode,
    gridConfig,
    hexes,
    factions: [],
    markers: [],
    imageOverlay: options.imageOverlay,
    settings: { ...DEFAULT_CAMPAIGN_SETTINGS },
  };
}

/**
 * Create a map for image overlay mode
 */
export function createOverlayMap(
  name: string,
  imageOverlay: ImageOverlay,
  gridConfig: Partial<GridConfig>
): CampaignMap {
  return createMap({
    name,
    mode: 'overlay',
    gridConfig,
    imageOverlay,
    defaultTerrain: 'unknown',
  });
}

/**
 * Create a blank map with specified dimensions
 */
export function createBlankMap(
  name: string,
  cols: number,
  rows: number,
  gridConfig?: Partial<GridConfig>
): CampaignMap {
  return createMap({
    name,
    mode: 'blank',
    gridConfig: {
      ...gridConfig,
      cols,
      rows,
    },
    defaultTerrain: 'plains',
  });
}

// ============================================
// MAP MODIFICATION
// ============================================

/**
 * Update grid configuration and regenerate hexes if dimensions changed
 */
export function updateGridConfig(
  map: CampaignMap,
  updates: Partial<GridConfig>
): CampaignMap {
  const newConfig = { ...map.gridConfig, ...updates };
  
  // Check if dimensions changed
  const dimensionsChanged = 
    updates.cols !== undefined && updates.cols !== map.gridConfig.cols ||
    updates.rows !== undefined && updates.rows !== map.gridConfig.rows ||
    updates.startCol !== undefined && updates.startCol !== map.gridConfig.startCol ||
    updates.startRow !== undefined && updates.startRow !== map.gridConfig.startRow;
  
  if (dimensionsChanged) {
    // Generate new coordinates
    const newCoords = generateGridCoords(newConfig);
    
    // Create a map of existing hexes for preservation
    const existingHexes = new Map<string, Hex>();
    for (const hex of map.hexes) {
      existingHexes.set(`${hex.coord.q},${hex.coord.r}`, hex);
    }
    
    // Create new hex array, preserving data for existing coordinates
    const newHexes: Hex[] = newCoords.map(coord => {
      const key = `${coord.q},${coord.r}`;
      const existing = existingHexes.get(key);
      if (existing) {
        return existing;
      }
      return {
        coord,
        terrainId: 'unknown',
      };
    });
    
    return {
      ...map,
      gridConfig: newConfig,
      hexes: newHexes,
      updatedAt: new Date().toISOString(),
    };
  }
  
  return {
    ...map,
    gridConfig: newConfig,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Update a single hex
 */
export function updateHex(
  map: CampaignMap,
  coord: { q: number; r: number },
  updates: Partial<Hex>
): CampaignMap {
  const hexIndex = map.hexes.findIndex(
    h => h.coord.q === coord.q && h.coord.r === coord.r
  );
  
  if (hexIndex === -1) return map;
  
  const newHexes = [...map.hexes];
  newHexes[hexIndex] = {
    ...newHexes[hexIndex],
    ...updates,
  };
  
  return {
    ...map,
    hexes: newHexes,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Update hex campaign data
 */
export function updateHexCampaignData(
  map: CampaignMap,
  coord: { q: number; r: number },
  updates: Partial<Hex['campaignData']>
): CampaignMap {
  const hexIndex = map.hexes.findIndex(
    h => h.coord.q === coord.q && h.coord.r === coord.r
  );
  
  if (hexIndex === -1) return map;
  
  const hex = map.hexes[hexIndex];
  const newHexes = [...map.hexes];
  newHexes[hexIndex] = {
    ...hex,
    campaignData: {
      ...hex.campaignData,
      ...updates,
      modifiedAt: new Date().toISOString(),
    },
  };
  
  return {
    ...map,
    hexes: newHexes,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Bulk update multiple hexes
 */
export function bulkUpdateHexes(
  map: CampaignMap,
  coords: Array<{ q: number; r: number }>,
  updates: Partial<Hex>
): CampaignMap {
  const coordSet = new Set(coords.map(c => `${c.q},${c.r}`));
  
  const newHexes = map.hexes.map(hex => {
    const key = `${hex.coord.q},${hex.coord.r}`;
    if (coordSet.has(key)) {
      return { ...hex, ...updates };
    }
    return hex;
  });
  
  return {
    ...map,
    hexes: newHexes,
    updatedAt: new Date().toISOString(),
  };
}

export function bulkSetHexStatus(
  map: CampaignMap,
  coords: HexCoord[],
  field: 'explored' | 'visible',
  value: boolean
): CampaignMap {
  const selected = new Set(coords.map(coordToKey));
  const now = new Date().toISOString();
  const updates = field === 'explored'
    ? { explored: value, lastVisited: value ? now : undefined }
    : { visible: value };

  const hexes = map.hexes.map(hex => {
    if (!selected.has(coordToKey(hex.coord))) return hex;
    return {
      ...hex,
      campaignData: { ...hex.campaignData, ...updates, modifiedAt: now },
    };
  });
  return { ...map, hexes, updatedAt: now };
}

/**
 * Bulk update terrain for multiple hexes
 */
export function bulkUpdateTerrain(
  map: CampaignMap,
  coords: Array<{ q: number; r: number }>,
  terrainId: string
): CampaignMap {
  const coordSet = new Set(coords.map(c => `${c.q},${c.r}`));
  
  const newHexes = map.hexes.map(hex => {
    const key = `${hex.coord.q},${hex.coord.r}`;
    if (coordSet.has(key)) {
      return {
        ...hex,
        terrainId,
        campaignData: {
          ...hex.campaignData,
          terrainOverride: undefined, // Clear override when setting base terrain
          modifiedAt: new Date().toISOString(),
        },
      };
    }
    return hex;
  });
  
  return {
    ...map,
    hexes: newHexes,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Bulk add tags to multiple hexes
 */
export function bulkAddTags(
  map: CampaignMap,
  coords: Array<{ q: number; r: number }>,
  tags: string[]
): CampaignMap {
  const coordSet = new Set(coords.map(c => `${c.q},${c.r}`));
  
  const newHexes = map.hexes.map(hex => {
    const key = `${hex.coord.q},${hex.coord.r}`;
    if (coordSet.has(key)) {
      const existingTags = hex.campaignData?.tags || [];
      const newTags = [...new Set([...existingTags, ...tags])];
      return {
        ...hex,
        campaignData: {
          ...hex.campaignData,
          tags: newTags,
          modifiedAt: new Date().toISOString(),
        },
      };
    }
    return hex;
  });
  
  return {
    ...map,
    hexes: newHexes,
    updatedAt: new Date().toISOString(),
  };
}

// ============================================
// MARKERS
// ============================================

/**
 * Fill in fields that maps saved by older versions don't have.
 * Mutates and returns the map; used when loading and importing.
 */
export function normalizeMap(map: CampaignMap): CampaignMap {
  if (!Array.isArray(map.markers)) {
    map.markers = [];
  }
  return map;
}

export function createMarkerId(): string {
  return `marker-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

function withMarkers(map: CampaignMap, markers: Marker[]): CampaignMap {
  return { ...map, markers, updatedAt: new Date().toISOString() };
}

/** Add a marker at the end of the list */
export function addMarker(map: CampaignMap, marker: Marker): CampaignMap {
  return withMarkers(map, [...map.markers, marker]);
}

/** Update a marker's name, icon or color (use moveMarker to place it) */
export function updateMarker(
  map: CampaignMap,
  id: string,
  changes: Partial<Pick<Marker, 'name' | 'icon' | 'color'>>
): CampaignMap {
  return withMarkers(map, map.markers.map(m => (m.id === id ? { ...m, ...changes } : m)));
}

/** Swap a marker with its neighbor in list order */
export function reorderMarker(map: CampaignMap, id: string, direction: 'up' | 'down'): CampaignMap {
  const index = map.markers.findIndex(m => m.id === id);
  const target = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= map.markers.length) return map;

  const markers = [...map.markers];
  [markers[index], markers[target]] = [markers[target], markers[index]];
  return withMarkers(map, markers);
}

function sameCoord(a: HexCoord | null | undefined, b: HexCoord | null | undefined): boolean {
  return !!a && !!b && a.q === b.q && a.r === b.r;
}

function replaceMarker(map: CampaignMap, marker: Marker): CampaignMap {
  return withMarkers(map, map.markers.map(m => (m.id === marker.id ? marker : m)));
}

/**
 * Place a marker on a hex, or take it off the map (coord = null).
 * All marker placement goes through here, so this is also where a recording
 * marker's trail grows.
 */
export function moveMarker(map: CampaignMap, id: string, coord: HexCoord | null): CampaignMap {
  const marker = map.markers.find(m => m.id === id);
  if (!marker) return map;

  const unchanged = coord === null ? marker.coord === null : sameCoord(marker.coord, coord);
  if (unchanged) return map;

  const trail = marker.trail;
  if (!trail?.record || coord === null) {
    // Taking a marker off the map keeps its trail as is
    return replaceMarker(map, { ...marker, coord });
  }

  const steps = [...trail.steps];
  // Turning recording on and then moving draws from where the marker was
  if (steps.length === 0 && marker.coord) {
    steps.push({ coord: marker.coord });
  }

  let result = map;
  // Re-placing a removed marker where its trail ended adds no step
  if (!sameCoord(steps[steps.length - 1]?.coord, coord)) {
    const hex = map.hexes.find(h => sameCoord(h.coord, coord));
    const wasExplored = !!hex?.campaignData?.explored;
    const step: MarkerTrail['steps'][number] = { coord };

    if (trail.markExplored && hex) {
      result = updateHexCampaignData(result, coord, {
        explored: true,
        lastVisited: new Date().toISOString(),
      });
      if (!wasExplored) step.setExplored = true;
    }
    steps.push(step);
  }

  return replaceMarker(result, { ...marker, coord, trail: { ...trail, steps } });
}

/**
 * Remove a marker's newest trail step. If the marker is still on that step it
 * moves back to the previous one. Un-explores the hex if that step explored it.
 */
export function undoTrailStep(map: CampaignMap, id: string): CampaignMap {
  const marker = map.markers.find(m => m.id === id);
  const trail = marker?.trail;
  if (!marker || !trail || trail.steps.length === 0) return map;

  const steps = trail.steps.slice(0, -1);
  const undone = trail.steps[trail.steps.length - 1];
  const previous = steps[steps.length - 1];

  let result = map;
  if (undone.setExplored) {
    result = updateHexCampaignData(result, undone.coord, {
      explored: false,
      lastVisited: undefined,
    });
  }

  // Only step back if the marker hasn't moved on (or off the map) since
  const coord = previous && sameCoord(marker.coord, undone.coord) ? previous.coord : marker.coord;
  return replaceMarker(result, { ...marker, coord, trail: { ...trail, steps } });
}

/**
 * Empty the trail. Explored flags are kept. The next recorded move starts the
 * line from wherever the marker is then.
 */
export function clearTrail(map: CampaignMap, id: string): CampaignMap {
  const marker = map.markers.find(m => m.id === id);
  if (!marker?.trail) return map;

  return replaceMarker(map, { ...marker, trail: { ...marker.trail, steps: [] } });
}

/** Moves recorded on a trail: the first step is only where it started */
export function getTrailMoveCount(trail: MarkerTrail | undefined): number {
  return Math.max(0, (trail?.steps.length ?? 0) - 1);
}

export type TrailOptions = Pick<MarkerTrail, 'record' | 'visible' | 'markExplored'>;

export const DEFAULT_TRAIL_OPTIONS: TrailOptions = {
  record: false,
  visible: true,
  markExplored: false,
};

/** Change a marker's trail switches, setting up the trail if needed. Steps are kept. */
export function setTrailOptions(
  map: CampaignMap,
  id: string,
  options: Partial<TrailOptions>
): CampaignMap {
  const marker = map.markers.find(m => m.id === id);
  if (!marker) return map;

  const trail: MarkerTrail = {
    ...DEFAULT_TRAIL_OPTIONS,
    steps: [],
    ...marker.trail,
    ...options,
  };
  return replaceMarker(map, { ...marker, trail });
}

export function deleteMarker(map: CampaignMap, id: string): CampaignMap {
  return withMarkers(map, map.markers.filter(m => m.id !== id));
}
