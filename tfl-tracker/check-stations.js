// Quick station check script
// Run with: node check-stations.js

const fs = require('fs');
const appCode = fs.readFileSync('app.js', 'utf8');

// Extract DEFAULT_JOURNEYS
const journeysMatch = appCode.match(/const DEFAULT_JOURNEYS = \[([\s\S]*?)\];/);
if (!journeysMatch) {
  console.error('Could not find DEFAULT_JOURNEYS');
  process.exit(1);
}

// Extract STATION_GEO
const stationsMatch = appCode.match(/const STATION_GEO = \{([\s\S]*?)\};/);
if (!stationsMatch) {
  console.error('Could not find STATION_GEO');
  process.exit(1);
}

// Parse station names from STATION_GEO
const stationGeoText = stationsMatch[1];
const stationNames = new Set();
const stationMatches = stationGeoText.matchAll(/'([^']+)':\s*\[/g);
for (const match of stationMatches) {
  stationNames.add(match[1]);
}

console.log(`\nFound ${stationNames.size} stations in STATION_GEO\n`);

// Extract all stations from journeys
const journeyStations = new Set();
const journeyText = journeysMatch[1];
const actionMatches = journeyText.matchAll(/action:\s*'([^']+)'/g);

for (const match of actionMatches) {
  const action = match[1];
  
  // Skip non-journey actions
  if (action.startsWith('Topped up') || 
      action.startsWith('Bus journey') || 
      action.startsWith('Automated Refund') ||
      action.includes('[No touch-out]')) {
    continue;
  }
  
  // Extract stations from "A to B" format
  const toMatch = action.match(/^(.+?)\s+to\s+(.+)$/);
  if (toMatch) {
    const from = toMatch[1].trim();
    const to = toMatch[2].trim();
    journeyStations.add(from);
    journeyStations.add(to);
  }
}

console.log(`Found ${journeyStations.size} unique stations in journey data\n`);

// Find missing stations
const missing = [];
for (const station of journeyStations) {
  if (!stationNames.has(station)) {
    missing.push(station);
  }
}

if (missing.length > 0) {
  console.log(`❌ MISSING STATIONS (${missing.length}):`);
  missing.sort().forEach(s => console.log(`  - ${s}`));
  process.exit(1);
} else {
  console.log('✅ All journey stations are present in STATION_GEO!');
}
