import { EclipticGeoMoon, MakeTime } from 'astronomy-engine';

// ─── Constants ────────────────────────────────────────────────────────────────

export const PLANETS = ['Ke', 'Ve', 'Su', 'Mo', 'Ma', 'Ra', 'Ju', 'Sa', 'Me'] as const;
export type Planet = typeof PLANETS[number];

export const PLANET_FULL: Record<Planet, string> = {
  Ke: 'Ketu',
  Ve: 'Venus',
  Su: 'Sun',
  Mo: 'Moon',
  Ma: 'Mars',
  Ra: 'Rahu',
  Ju: 'Jupiter',
  Sa: 'Saturn',
  Me: 'Mercury',
};

export const DASHA_YEARS: Record<Planet, number> = {
  Ke: 7,
  Ve: 20,
  Su: 6,
  Mo: 10,
  Ma: 7,
  Ra: 18,
  Ju: 16,
  Sa: 19,
  Me: 17,
};

export const DASHA_TOTAL = 120;

export const NAKSHATRA_NAMES = [
  'Ashwini',
  'Bharani',
  'Krittika',
  'Rohini',
  'Mrigashira',
  'Ardra',
  'Punarvasu',
  'Pushya',
  'Ashlesha',
  'Magha',
  'Purva Phalguni',
  'Uttara Phalguni',
  'Hasta',
  'Chitra',
  'Swati',
  'Vishakha',
  'Anuradha',
  'Jyeshtha',
  'Mula',
  'Purva Ashadha',
  'Uttara Ashadha',
  'Shravana',
  'Dhanishtha',
  'Shatabhisha',
  'Purva Bhadrapada',
  'Uttara Bhadrapada',
  'Revati',
];

// Lord sequence: Ke=0, Ve=1, Su=2, Mo=3, Ma=4, Ra=5, Ju=6, Sa=7, Me=8
export const NAKSHATRA_LORD_IDX = [
  0, 1, 2, 3, 4, 5, 6, 7, 8,
  0, 1, 2, 3, 4, 5, 6, 7, 8,
  0, 1, 2, 3, 4, 5, 6, 7, 8,
];

export const RASHIS = [
  'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
  'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
];

export const NAKSHATRA_SIZE = 40 / 3; // 13.3333...°

// ─── Ayanamsha ────────────────────────────────────────────────────────────────

function getLahiriAyanamsha(jd: number): number {
  // Lahiri ayanamsha — IAU formula
  // At J2000.0 (JD 2451545.0) = 23.85°, rate ~50.27"/year
  const yearsFromJ2000 = (jd - 2451545.0) / 365.25;
  return 23.85 + (50.27 * yearsFromJ2000) / 3600;
}

// ─── Sidereal Moon Longitude ─────────────────────────────────────────────────

export function getSiderealMoonLongitude(date: Date): number {
  const time = MakeTime(date);
  const moon = EclipticGeoMoon(time); // tropical ecliptic longitude
  const jd = date.getTime() / 86400000 + 2440587.5;
  const ayanamsha = getLahiriAyanamsha(jd);
  let sid = moon.lon - ayanamsha;
  while (sid < 0) sid += 360;
  while (sid >= 360) sid -= 360;
  return sid;
}

// ─── Rashi ────────────────────────────────────────────────────────────────────

export function getRashi(siderealLon: number): { rashi: string; degree: number } {
  const idx = Math.floor(siderealLon / 30);
  const degree = siderealLon % 30;
  return { rashi: RASHIS[Math.min(idx, 11)], degree };
}

// ─── Sub Divisions ────────────────────────────────────────────────────────────

export interface Division {
  lord: Planet;
  startDeg: number;
  endDeg: number;
}

export function getSubDivisions(nakshatraIndex: number): Division[] {
  const nakshatraStart = nakshatraIndex * NAKSHATRA_SIZE;
  const lordStartIdx = NAKSHATRA_LORD_IDX[nakshatraIndex];
  const subdivisions: Division[] = [];
  let offset = 0;
  for (let i = 0; i < 9; i++) {
    const planetIdx = (lordStartIdx + i) % 9;
    const planet = PLANETS[planetIdx];
    const fraction = DASHA_YEARS[planet] / DASHA_TOTAL;
    const subWidth = fraction * NAKSHATRA_SIZE;
    subdivisions.push({
      lord: planet,
      startDeg: nakshatraStart + offset,
      endDeg: nakshatraStart + offset + subWidth,
    });
    offset += subWidth;
  }
  return subdivisions;
}

export function getSubSubDivisions(subStartDeg: number, subEndDeg: number, subLordPlanet: Planet): Division[] {
  const subLordIdx = PLANETS.indexOf(subLordPlanet);
  const subWidth = subEndDeg - subStartDeg;
  const subdivisions: Division[] = [];
  let offset = 0;
  for (let i = 0; i < 9; i++) {
    const planetIdx = (subLordIdx + i) % 9;
    const planet = PLANETS[planetIdx];
    const fraction = DASHA_YEARS[planet] / DASHA_TOTAL;
    const ssWidth = fraction * subWidth;
    subdivisions.push({
      lord: planet,
      startDeg: subStartDeg + offset,
      endDeg: subStartDeg + offset + ssWidth,
    });
    offset += ssWidth;
  }
  return subdivisions;
}

// ─── KP Position ─────────────────────────────────────────────────────────────

export interface KPPosition {
  siderealLon: number;
  rashi: string;
  rashiDegree: number;
  nakshatraIndex: number;
  nakshatraName: string;
  nakshatraLord: Planet;
  nakshatraStart: number;
  nakshatraEnd: number;
  subLord: Planet;
  subStart: number;
  subEnd: number;
  subSubLord: Planet;
  subSubStart: number;
  subSubEnd: number;
}

export function getKPPosition(siderealLon: number): KPPosition {
  const nakshatraIdx = Math.floor(siderealLon / NAKSHATRA_SIZE);
  const safeIdx = Math.min(nakshatraIdx, 26);
  const nakshatraStart = safeIdx * NAKSHATRA_SIZE;
  const nakshatraEnd = nakshatraStart + NAKSHATRA_SIZE;

  const subs = getSubDivisions(safeIdx);
  let currentSub = subs[subs.length - 1];
  for (const s of subs) {
    if (siderealLon >= s.startDeg && siderealLon < s.endDeg) {
      currentSub = s;
      break;
    }
  }

  const subSubs = getSubSubDivisions(currentSub.startDeg, currentSub.endDeg, currentSub.lord);
  let currentSubSub = subSubs[subSubs.length - 1];
  for (const s of subSubs) {
    if (siderealLon >= s.startDeg && siderealLon < s.endDeg) {
      currentSubSub = s;
      break;
    }
  }

  const { rashi, degree: rashiDegree } = getRashi(siderealLon);

  return {
    siderealLon,
    rashi,
    rashiDegree,
    nakshatraIndex: safeIdx,
    nakshatraName: NAKSHATRA_NAMES[safeIdx],
    nakshatraLord: PLANETS[NAKSHATRA_LORD_IDX[safeIdx]],
    nakshatraStart,
    nakshatraEnd,
    subLord: currentSub.lord,
    subStart: currentSub.startDeg,
    subEnd: currentSub.endDeg,
    subSubLord: currentSubSub.lord,
    subSubStart: currentSubSub.startDeg,
    subSubEnd: currentSubSub.endDeg,
  };
}

// ─── Binary Search for Zone Times ────────────────────────────────────────────

// Moon moves ~13.17°/day on average
const MS_PER_DEGREE = (24 * 60 * 60 * 1000) / 13.17;

function findTimeForLongitude(targetLon: number, fromDate: Date, toDate: Date): Date {
  let lo = fromDate.getTime();
  let hi = toDate.getTime();

  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    const midDate = new Date(mid);
    const lon = getSiderealMoonLongitude(midDate);

    // Handle wrap-around at 0/360 boundary
    let adjustedTarget = targetLon;
    let adjustedLon = lon;
    if (Math.abs(lon - targetLon) > 180) {
      if (lon > targetLon) adjustedLon -= 360;
      else adjustedTarget -= 360;
    }

    if (adjustedLon < adjustedTarget) lo = mid;
    else hi = mid;

    if (hi - lo < 1000) break; // 1-second precision
  }
  return new Date((lo + hi) / 2);
}

export interface ZoneTimes {
  start: Date;
  end: Date;
}

export function getZoneTimes(startDeg: number, endDeg: number, referenceDate: Date): ZoneTimes {
  const currentLon = getSiderealMoonLongitude(referenceDate);
  const currentMs = referenceDate.getTime();

  // Estimate when moon was/will be at startDeg
  let startDiff = startDeg - currentLon;
  if (startDiff > 180) startDiff -= 360;
  if (startDiff < -180) startDiff += 360;

  const estimatedStartMs = currentMs + startDiff * MS_PER_DEGREE;
  const startSearchFrom = new Date(estimatedStartMs - 4 * 60 * 60 * 1000);
  const startSearchTo = new Date(estimatedStartMs + 4 * 60 * 60 * 1000);

  const start = findTimeForLongitude(startDeg, startSearchFrom, startSearchTo);

  // Find end: moon at endDeg, searching forward from start
  const estimatedEndMs = start.getTime() + (endDeg - startDeg) * MS_PER_DEGREE;
  const endSearchFrom = new Date(start.getTime() + 10 * 60 * 1000); // at least 10 min after start
  const endSearchTo = new Date(estimatedEndMs + 4 * 60 * 60 * 1000);

  const end = findTimeForLongitude(endDeg, endSearchFrom, endSearchTo);

  return { start, end };
}

// ─── Next Occurrence Finder ───────────────────────────────────────────────────

export interface OccurrenceResult {
  start: Date;
  end: Date;
  nakshatraName: string;
  nakshatraLord: Planet;
  subLord: Planet;
  subSubLord: Planet;
}

export function findNextOccurrences(
  selectedNakshatraLords: Planet[],
  selectedSubLords: Planet[],
  selectedSubSubLords: Planet[],
  fromDate: Date,
  maxResults = 10
): OccurrenceResult[] {
  const results: OccurrenceResult[] = [];
  const stepMs = 10 * 60 * 1000; // 10 minutes
  const maxMs = 30 * 24 * 60 * 60 * 1000; // 30 days

  let inMatch = false;
  let matchStart: Date | null = null;
  let matchDetails: Pick<OccurrenceResult, 'nakshatraName' | 'nakshatraLord' | 'subLord' | 'subSubLord'> | null = null;

  for (let ms = 0; ms <= maxMs && results.length < maxResults; ms += stepMs) {
    const date = new Date(fromDate.getTime() + ms);
    const lon = getSiderealMoonLongitude(date);
    const pos = getKPPosition(lon);

    const nkMatch = selectedNakshatraLords.length === 0 || selectedNakshatraLords.includes(pos.nakshatraLord);
    const subMatch = selectedSubLords.length === 0 || selectedSubLords.includes(pos.subLord);
    const ssMatch = selectedSubSubLords.length === 0 || selectedSubSubLords.includes(pos.subSubLord);
    const matches = nkMatch && subMatch && ssMatch;

    if (matches && !inMatch) {
      inMatch = true;
      matchStart = date;
      matchDetails = {
        nakshatraName: pos.nakshatraName,
        nakshatraLord: pos.nakshatraLord,
        subLord: pos.subLord,
        subSubLord: pos.subSubLord,
      };
    } else if (!matches && inMatch) {
      inMatch = false;
      if (matchStart && matchDetails) {
        results.push({ start: matchStart, end: date, ...matchDetails });
      }
    }
  }

  // Close any open match at end of window
  if (inMatch && matchStart && matchDetails) {
    results.push({
      start: matchStart,
      end: new Date(fromDate.getTime() + maxMs),
      ...matchDetails,
    });
  }

  return results;
}

// ─── Formatting Utilities ─────────────────────────────────────────────────────

export function formatIST(date: Date): string {
  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).replace(/\bam\b/gi, 'AM').replace(/\bpm\b/gi, 'PM') + ' IST';
}

export function formatISTShort(date: Date): string {
  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).replace(/\bam\b/gi, 'AM').replace(/\bpm\b/gi, 'PM') + ' IST';
}

export function formatTimeOnly(date: Date): string {
  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).replace(/\bam\b/gi, 'AM').replace(/\bpm\b/gi, 'PM');
}

export function formatDateOnly(date: Date): string {
  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDegrees(deg: number): string {
  const d = Math.floor(deg);
  const mTotal = (deg - d) * 60;
  const m = Math.floor(mTotal);
  const s = Math.floor((mTotal - m) * 60);
  return `${d}°${String(m).padStart(2, '0')}'${String(s).padStart(2, '0')}"`;
}

export function formatRemaining(ms: number): string {
  if (ms <= 0) return '0s';
  const totalSec = Math.floor(ms / 1000);
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const parts: string[] = [];
  if (d > 0) parts.push(`${d}d`);
  if (h > 0) parts.push(`${h}h`);
  if (m > 0) parts.push(`${m}m`);
  parts.push(`${s}s`);
  return parts.join(' ');
}
