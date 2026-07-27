import { useState, useCallback, useRef } from 'react';
import { useKPData } from '@/hooks/use-kp-data';
import {
  PLANETS,
  PLANET_FULL,
  type Planet,
  findNextOccurrences,
  type OccurrenceResult,
  formatISTShort,
  formatTimeOnly,
  formatDateOnly,
  formatDegrees,
  formatRemaining,
} from '@/lib/kp-engine';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatFullDate(date: Date): string {
  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

function formatClockTime(date: Date): string {
  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).replace(/\bam\b/gi, 'AM').replace(/\bpm\b/gi, 'PM');
}

const RASHI_BENGALI = ['মেষ', 'বৃষ', 'মিথু', 'কর্ক', 'সিংহ', 'কন্যা', 'তুলা', 'বৃশ্চি', 'ধনু', 'মকর', 'কুম্ভ', 'মীন'];

// ─── Skeleton ─────────────────────────────────────────────────────────────────

function Skeleton({ className }: { className?: string }) {
  return <div className={`shimmer rounded ${className ?? ''}`} />;
}

// ─── Planet Checkbox ──────────────────────────────────────────────────────────

function PlanetCheckbox({
  planet,
  checked,
  onChange,
}: {
  planet: Planet;
  checked: boolean;
  onChange: (p: Planet, checked: boolean) => void;
}) {
  return (
    <label
      className="planet-check"
      data-testid={`checkbox-planet-${planet}`}
      onClick={() => onChange(planet, !checked)}
    >
      <div className={`planet-check-box ${checked ? 'checked' : ''}`}>
        {checked && (
          <svg width="9" height="7" viewBox="0 0 9 7" fill="none">
            <path d="M1 3.5L3.2 5.8L8 1" stroke="hsl(222,42%,6%)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </div>
      <span
        className="text-sm"
        style={{ fontFamily: 'Space Grotesk, sans-serif', fontWeight: 500, color: 'hsl(218 20% 82%)' }}
      >
        {PLANET_FULL[planet]}
      </span>
    </label>
  );
}

// ─── Timing Block ─────────────────────────────────────────────────────────────

function TimingBlock({
  tier,
  label,
  start,
  end,
  remaining,
}: {
  tier: 'nakshatra' | 'sub' | 'subsub';
  label: string;
  start: Date;
  end: Date;
  remaining: number;
}) {
  const accentColor = tier === 'nakshatra'
    ? 'hsl(42 96% 60%)'
    : tier === 'sub'
      ? 'hsl(188 72% 50%)'
      : 'hsl(218 20% 68%)';

  return (
    <div className="timing-block" data-testid={`timing-row-${label.toLowerCase().replace(/\s/g, '-')}`}>
      <div className="flex items-center justify-between mb-2">
        <span
          className="kp-label"
          style={{ color: accentColor, opacity: 0.8 }}
        >
          {label}
        </span>
        <span
          className="kp-value text-xs"
          style={{ color: accentColor }}
          data-testid={`remaining-${label.toLowerCase().replace(/\s/g, '-')}`}
        >
          {formatRemaining(remaining)} remaining
        </span>
      </div>
      <div className="flex items-center gap-2">
        <span
          className="kp-mono text-sm"
          style={{ color: 'hsl(218 20% 72%)' }}
        >
          {formatISTShort(start)}
        </span>
        <span style={{ color: 'hsl(218 14% 38%)' }} className="text-xs">—</span>
        <span
          className="kp-mono text-sm"
          style={{ color: 'hsl(218 20% 72%)' }}
        >
          {formatISTShort(end)}
        </span>
      </div>
    </div>
  );
}

// ─── Dashboard ────────────────────────────────────────────────────────────────

export default function Dashboard() {
  const { kpData, loading, error, now } = useKPData();

  const [selNk, setSelNk] = useState<Set<Planet>>(new Set());
  const [selSub, setSelSub] = useState<Set<Planet>>(new Set());
  const [selSS, setSelSS] = useState<Set<Planet>>(new Set());
  const [occurrences, setOccurrences] = useState<OccurrenceResult[] | null>(null);
  const [finding, setFinding] = useState(false);
  const findWorkerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const togglePlanet = useCallback(
    (set: Set<Planet>, setter: (s: Set<Planet>) => void) =>
      (planet: Planet, checked: boolean) => {
        const next = new Set(set);
        if (checked) next.add(planet);
        else next.delete(planet);
        setter(next);
      },
    []
  );

  const handleFind = useCallback(() => {
    if (selNk.size === 0 && selSub.size === 0 && selSS.size === 0) return;
    setFinding(true);
    setOccurrences(null);
    if (findWorkerRef.current) clearTimeout(findWorkerRef.current);
    findWorkerRef.current = setTimeout(() => {
      const results = findNextOccurrences(
        Array.from(selNk),
        Array.from(selSub),
        Array.from(selSS),
        new Date(),
        10
      );
      setOccurrences(results);
      setFinding(false);
    }, 50);
  }, [selNk, selSub, selSS]);

  const handleClear = useCallback(() => {
    setSelNk(new Set());
    setSelSub(new Set());
    setSelSS(new Set());
    setOccurrences(null);
  }, []);

  const nowMs = now.getTime();
  const nakshatraRemaining = kpData ? Math.max(0, kpData.nakshatraTimes.end.getTime() - nowMs) : 0;
  const subRemaining = kpData ? Math.max(0, kpData.subTimes.end.getTime() - nowMs) : 0;
  const subSubRemaining = kpData ? Math.max(0, kpData.subSubTimes.end.getTime() - nowMs) : 0;
  const rashiIdx = kpData ? Math.floor(kpData.position.siderealLon / 30) : -1;

  const hasSelection = selNk.size > 0 || selSub.size > 0 || selSS.size > 0;

  return (
    <div className="observatory-bg noise-overlay min-h-[100dvh]">
      <div className="relative z-10">

        {/* ── Header ── */}
        <header className="kp-header sticky top-0 z-50 px-5 py-3">
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">

            {/* Brand */}
            <div className="flex items-center gap-3">
              <div className="relative">
                {/* Orbital ring icon */}
                <svg viewBox="0 0 36 36" width="36" height="36" fill="none">
                  <circle cx="18" cy="18" r="5.5" fill="hsl(42 96% 60% / 0.15)" stroke="hsl(42 96% 60%)" strokeWidth="1.2" />
                  <circle cx="18" cy="18" r="1.8" fill="hsl(42 96% 60%)" />
                  <ellipse cx="18" cy="18" rx="15" ry="6.5" stroke="hsl(42 96% 60% / 0.3)" strokeWidth="0.8" />
                  <ellipse cx="18" cy="18" rx="15" ry="6.5" stroke="hsl(188 72% 50% / 0.2)" strokeWidth="0.8" transform="rotate(60 18 18)" />
                </svg>
              </div>
              <div>
                <h1
                  style={{ fontFamily: 'Fraunces, serif', fontWeight: 300, letterSpacing: '-0.01em' }}
                  className="text-xl text-foreground leading-none"
                >
                  KP Stellar
                </h1>
                <p className="kp-label mt-0.5" style={{ letterSpacing: '0.14em' }}>
                  Krishnamurti Paddhati · Real-time
                </p>
              </div>
            </div>

            {/* Live clock */}
            <div className="flex flex-col items-start sm:items-end" data-testid="live-clock">
              <div className="flex items-center gap-2.5">
                <div className="relative flex-shrink-0">
                  <div
                    className="w-2 h-2 rounded-full pulse-dot"
                    style={{ background: 'hsl(152 62% 44%)' }}
                  />
                </div>
                <span
                  className="kp-mono text-2xl leading-none amber-glow"
                  style={{ color: 'hsl(42 96% 60%)', fontWeight: 700 }}
                  data-testid="clock-time"
                >
                  {formatClockTime(now)}
                </span>
                <span className="kp-label" style={{ letterSpacing: '0.12em' }}>IST</span>
              </div>
              <span
                className="text-xs mt-1"
                style={{ fontFamily: 'Space Grotesk, sans-serif', color: 'hsl(218 14% 52%)' }}
                data-testid="clock-date"
              >
                {formatFullDate(now)}
              </span>
            </div>
          </div>
        </header>

        {/* ── Main content ── */}
        <main className="max-w-6xl mx-auto px-4 py-6 space-y-5">

          {error && (
            <div
              className="rounded-lg px-4 py-3 text-sm"
              style={{
                background: 'hsl(2 68% 52% / 0.1)',
                border: '1px solid hsl(2 68% 52% / 0.3)',
                color: 'hsl(2 68% 70%)',
                fontFamily: 'Space Grotesk, sans-serif',
              }}
            >
              Calculation error: {error}. Ensure the astronomy-engine is loaded correctly.
            </div>
          )}

          {/* ── Two-column: Moon + Nakshatra ── */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 items-stretch">

            {/* ── Moon Card ── */}
            <div className="kp-card lg:col-span-2 p-6 flex flex-col gap-5">

              <div className="flex items-center justify-between">
                <span className="kp-label">Moon Position</span>
                {loading && (
                  <span
                    className="text-xs animate-pulse"
                    style={{ color: 'hsl(218 14% 48%)', fontFamily: 'Space Grotesk, sans-serif' }}
                  >
                    Computing…
                  </span>
                )}
              </div>

              {/* Rashi + Degree hero */}
              <div className="flex items-center gap-5">
                {/* Moon glyph */}
                <div className="relative flex-shrink-0">
                  <div
                    className="w-14 h-14 rounded-full flex items-center justify-center"
                    style={{
                      background: 'radial-gradient(circle at 35% 35%, hsl(42 96% 60% / 0.14), hsl(42 96% 60% / 0.04))',
                      border: '1px solid hsl(42 96% 60% / 0.2)',
                      boxShadow: '0 0 24px hsl(42 96% 60% / 0.08)',
                    }}
                  >
                    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="hsl(42 96% 60%)" strokeWidth="1.2">
                      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                    </svg>
                  </div>
                  {/* Live dot */}
                  <div
                    className="pulse-halo absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full"
                    style={{ background: 'hsl(152 62% 44%)', border: '1.5px solid hsl(222 42% 6%)' }}
                  />
                </div>

                {/* Rashi name + degree */}
                <div className="flex-1 min-w-0">
                  {loading ? (
                    <div className="space-y-2">
                      <Skeleton className="h-9 w-32" />
                      <Skeleton className="h-5 w-20" />
                    </div>
                  ) : kpData ? (
                    <>
                      <div
                        className="amber-glow leading-none"
                        style={{
                          fontFamily: 'Fraunces, serif',
                          fontSize: '2rem',
                          fontWeight: 300,
                          color: 'hsl(218 22% 91%)',
                          letterSpacing: '-0.01em',
                        }}
                        data-testid="moon-rashi"
                      >
                        {kpData.position.rashi}
                      </div>
                      <div
                        className="kp-mono mt-1.5 amber-glow-sm"
                        style={{ fontSize: '1rem', color: 'hsl(42 96% 60%)', fontWeight: 700 }}
                        data-testid="moon-degree"
                      >
                        {formatDegrees(kpData.position.rashiDegree)}
                      </div>
                    </>
                  ) : null}
                </div>
              </div>

              {/* Sidereal longitude */}
              <div className="space-y-1">
                <span className="kp-label">Sidereal Longitude</span>
                {loading ? (
                  <Skeleton className="h-4 w-28" />
                ) : kpData ? (
                  <div
                    className="kp-mono text-sm"
                    style={{ color: 'hsl(218 20% 60%)' }}
                    data-testid="moon-sidereal"
                  >
                    {kpData.position.siderealLon.toFixed(6)}°
                  </div>
                ) : null}
              </div>

              {/* Bengali Rashi Strip */}
              {!loading && kpData && (
                <div className="space-y-1.5">
                  <span className="kp-label">Zodiac</span>
                  <div className="rashi-strip">
                    {RASHI_BENGALI.map((name, i) => (
                      <div
                        key={i}
                        className={`rashi-segment ${i === rashiIdx ? 'active' : i < rashiIdx ? 'past' : ''}`}
                      >
                        <div className="rashi-pip" />
                        <span className="rashi-label">{name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {loading && (
                <div className="space-y-1.5">
                  <span className="kp-label">Zodiac</span>
                  <Skeleton className="h-8 w-full" />
                </div>
              )}
            </div>

            {/* ── Nakshatra Card ── */}
            <div className="kp-card lg:col-span-3 p-6 flex flex-col gap-5">

              <div className="flex items-center justify-between">
                <span className="kp-label">Current Nakshatra</span>
                {!loading && kpData && (
                  <span
                    className="kp-mono text-xs"
                    style={{ color: 'hsl(218 14% 44%)' }}
                  >
                    Updated {formatTimeOnly(kpData.computedAt)}
                  </span>
                )}
              </div>

              {loading ? (
                <div className="space-y-4">
                  <Skeleton className="h-14 w-64" />
                  <div className="flex gap-3">
                    <Skeleton className="h-16 w-28" />
                    <Skeleton className="h-16 w-28" />
                    <Skeleton className="h-16 w-28" />
                  </div>
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                </div>
              ) : kpData ? (
                <>
                  {/* Nakshatra name — the star of the show */}
                  <div>
                    <div
                      style={{
                        fontFamily: 'Fraunces, serif',
                        fontSize: 'clamp(2.4rem, 5vw, 3.2rem)',
                        fontWeight: 300,
                        color: 'hsl(218 22% 93%)',
                        letterSpacing: '-0.02em',
                        lineHeight: 1.05,
                        textShadow: '0 0 40px hsl(218 22% 93% / 0.12)',
                      }}
                      data-testid="nakshatra-name"
                    >
                      {kpData.position.nakshatraName}
                    </div>
                  </div>

                  {/* Lords row */}
                  <div className="grid grid-cols-3 gap-3">
                    {/* Nakshatra Lord */}
                    <div className="lord-badge">
                      <div className="kp-label mb-2">Nakshatra Lord</div>
                      <div
                        className="kp-mono text-base amber-glow-sm"
                        style={{ color: 'hsl(42 96% 60%)', fontWeight: 700 }}
                        data-testid="nakshatra-lord"
                      >
                        {PLANET_FULL[kpData.position.nakshatraLord]}
                      </div>
                    </div>

                    {/* Sub Lord */}
                    <div className="lord-badge">
                      <div className="kp-label mb-2">Sub Lord</div>
                      <div
                        className="kp-mono text-base teal-glow"
                        style={{ color: 'hsl(188 72% 56%)', fontWeight: 700 }}
                        data-testid="sub-lord"
                      >
                        {PLANET_FULL[kpData.position.subLord]}
                      </div>
                    </div>

                    {/* Sub-Sub Lord */}
                    <div className="lord-badge">
                      <div className="kp-label mb-2">Sub-Sub Lord</div>
                      <div
                        className="kp-mono text-base"
                        style={{ color: 'hsl(218 20% 72%)', fontWeight: 700 }}
                        data-testid="sub-sub-lord"
                      >
                        {PLANET_FULL[kpData.position.subSubLord]}
                      </div>
                    </div>
                  </div>

                  {/* Divider */}
                  <div className="kp-divider" />

                  {/* Timing blocks */}
                  <div className="space-y-2.5">
                    <TimingBlock
                      tier="nakshatra"
                      label="Nakshatra"
                      start={kpData.nakshatraTimes.start}
                      end={kpData.nakshatraTimes.end}
                      remaining={nakshatraRemaining}
                    />
                    <TimingBlock
                      tier="sub"
                      label="Sub"
                      start={kpData.subTimes.start}
                      end={kpData.subTimes.end}
                      remaining={subRemaining}
                    />
                    <TimingBlock
                      tier="subsub"
                      label="Sub-Sub"
                      start={kpData.subSubTimes.start}
                      end={kpData.subSubTimes.end}
                      remaining={subSubRemaining}
                    />
                  </div>
                </>
              ) : null}
            </div>
          </div>

          {/* ── Next Occurrence Finder ── */}
          <div className="kp-card p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <h2
                  style={{
                    fontFamily: 'Fraunces, serif',
                    fontSize: '1.25rem',
                    fontWeight: 300,
                    color: 'hsl(218 22% 91%)',
                    letterSpacing: '-0.01em',
                  }}
                >
                  Next Occurrence Finder
                </h2>
                <p
                  className="text-xs mt-1"
                  style={{ fontFamily: 'Space Grotesk, sans-serif', color: 'hsl(218 14% 50%)' }}
                >
                  Select lords from any combination — finds the next 10 matches within 30 days
                </p>
              </div>
              <button
                onClick={handleClear}
                className="text-xs self-start transition-colors px-3 py-1.5 rounded"
                style={{
                  fontFamily: 'Space Grotesk, sans-serif',
                  color: 'hsl(218 14% 50%)',
                  border: '1px solid transparent',
                }}
                onMouseEnter={e => {
                  (e.target as HTMLElement).style.borderColor = 'hsl(222 28% 22%)';
                  (e.target as HTMLElement).style.color = 'hsl(218 20% 70%)';
                }}
                onMouseLeave={e => {
                  (e.target as HTMLElement).style.borderColor = 'transparent';
                  (e.target as HTMLElement).style.color = 'hsl(218 14% 50%)';
                }}
                data-testid="button-clear"
              >
                Clear all
              </button>
            </div>

            {/* Checkbox columns */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              {/* Nakshatra Lord column */}
              <div>
                <div
                  className="kp-label pb-2 mb-2"
                  style={{ borderBottom: '1px solid hsl(222 28% 18%)', color: 'hsl(42 96% 60% / 0.7)' }}
                >
                  Nakshatra Lord
                </div>
                <div>
                  {PLANETS.map(p => (
                    <PlanetCheckbox
                      key={p}
                      planet={p}
                      checked={selNk.has(p)}
                      onChange={togglePlanet(selNk, setSelNk)}
                    />
                  ))}
                </div>
              </div>

              {/* Sub Lord column */}
              <div>
                <div
                  className="kp-label pb-2 mb-2"
                  style={{ borderBottom: '1px solid hsl(222 28% 18%)', color: 'hsl(188 72% 50% / 0.7)' }}
                >
                  Sub Lord
                </div>
                <div>
                  {PLANETS.map(p => (
                    <PlanetCheckbox
                      key={p}
                      planet={p}
                      checked={selSub.has(p)}
                      onChange={togglePlanet(selSub, setSelSub)}
                    />
                  ))}
                </div>
              </div>

              {/* Sub-Sub Lord column */}
              <div>
                <div
                  className="kp-label pb-2 mb-2"
                  style={{ borderBottom: '1px solid hsl(222 28% 18%)', color: 'hsl(218 14% 58%)' }}
                >
                  Sub-Sub Lord
                </div>
                <div>
                  {PLANETS.map(p => (
                    <PlanetCheckbox
                      key={p}
                      planet={p}
                      checked={selSS.has(p)}
                      onChange={togglePlanet(selSS, setSelSS)}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Find button */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <button
                onClick={handleFind}
                disabled={finding || !hasSelection}
                className="find-btn w-full sm:w-auto"
                data-testid="button-find-occurrences"
              >
                {finding ? 'Computing…' : 'Find Next Occurrences'}
              </button>

              {hasSelection && (
                <div
                  className="text-xs flex flex-wrap gap-x-3 gap-y-1"
                  style={{ fontFamily: 'Space Grotesk, sans-serif', color: 'hsl(218 14% 50%)' }}
                >
                  {selNk.size > 0 && (
                    <span>
                      <span style={{ color: 'hsl(42 96% 60% / 0.7)' }}>NK:</span>{' '}
                      {Array.from(selNk).map(p => PLANET_FULL[p]).join(', ')}
                    </span>
                  )}
                  {selSub.size > 0 && (
                    <span>
                      <span style={{ color: 'hsl(188 72% 50% / 0.7)' }}>Sub:</span>{' '}
                      {Array.from(selSub).map(p => PLANET_FULL[p]).join(', ')}
                    </span>
                  )}
                  {selSS.size > 0 && (
                    <span>
                      <span style={{ color: 'hsl(218 14% 58%)' }}>Sub-Sub:</span>{' '}
                      {Array.from(selSS).map(p => PLANET_FULL[p]).join(', ')}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Results — loading skeletons */}
            {finding && (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-14 w-full" />
                ))}
              </div>
            )}

            {/* Results */}
            {occurrences !== null && !finding && (
              <div>
                {occurrences.length === 0 ? (
                  <div
                    className="text-center py-10"
                    style={{ fontFamily: 'Space Grotesk, sans-serif', color: 'hsl(218 14% 44%)' }}
                  >
                    <div className="text-sm">No matching periods found within 30 days.</div>
                    <div className="text-xs mt-1 opacity-60">Try a different combination of lords.</div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div
                      className="text-xs pb-2"
                      style={{ fontFamily: 'Space Grotesk, sans-serif', color: 'hsl(218 14% 44%)' }}
                    >
                      {occurrences.length} period{occurrences.length !== 1 ? 's' : ''} found
                    </div>

                    {/* Table header (desktop) */}
                    <div
                      className="hidden sm:grid sm:grid-cols-12 gap-2 px-4 py-2 text-[9px] uppercase tracking-widest"
                      style={{
                        color: 'hsl(218 14% 40%)',
                        borderBottom: '1px solid hsl(222 28% 16%)',
                        fontFamily: 'Space Grotesk, sans-serif',
                        fontWeight: 600,
                        letterSpacing: '0.1em',
                      }}
                    >
                      <span className="col-span-2">Date</span>
                      <span className="col-span-4">Time Range (IST)</span>
                      <span className="col-span-2">Nakshatra</span>
                      <span className="col-span-2">NK Lord</span>
                      <span className="col-span-1">Sub</span>
                      <span className="col-span-1">Sub-Sub</span>
                    </div>

                    {occurrences.map((occ, i) => (
                      <div
                        key={i}
                        className="occ-card grid grid-cols-1 sm:grid-cols-12 gap-1.5 sm:gap-2 sm:items-center"
                        data-testid={`occurrence-row-${i}`}
                      >
                        {/* Date */}
                        <div className="sm:col-span-2">
                          <span
                            className="sm:hidden kp-label block mb-0.5"
                          >Date</span>
                          <span
                            className="kp-mono text-xs"
                            style={{ color: 'hsl(218 20% 66%)' }}
                          >
                            {formatDateOnly(occ.start)}
                          </span>
                        </div>

                        {/* Time range */}
                        <div className="sm:col-span-4">
                          <span className="sm:hidden kp-label block mb-0.5">Time</span>
                          <span
                            className="kp-mono text-xs amber-glow-sm"
                            style={{ color: 'hsl(42 96% 60%)' }}
                          >
                            {formatTimeOnly(occ.start)}
                          </span>
                          <span
                            className="kp-mono text-xs mx-2"
                            style={{ color: 'hsl(218 14% 36%)' }}
                          >—</span>
                          <span
                            className="kp-mono text-xs amber-glow-sm"
                            style={{ color: 'hsl(42 96% 60%)' }}
                          >
                            {formatTimeOnly(occ.end)}
                          </span>
                        </div>

                        {/* Nakshatra name */}
                        <div className="sm:col-span-2">
                          <span className="sm:hidden kp-label block mb-0.5">Nakshatra</span>
                          <span
                            className="text-xs"
                            style={{ fontFamily: 'Space Grotesk, sans-serif', color: 'hsl(218 20% 76%)' }}
                          >
                            {occ.nakshatraName}
                          </span>
                        </div>

                        {/* NK Lord */}
                        <div className="sm:col-span-2">
                          <span className="sm:hidden kp-label block mb-0.5">NK Lord</span>
                          <span
                            className="kp-mono text-xs font-bold"
                            style={{ color: 'hsl(42 96% 60%)' }}
                          >
                            {PLANET_FULL[occ.nakshatraLord]}
                          </span>
                        </div>

                        {/* Sub Lord */}
                        <div className="sm:col-span-1">
                          <span className="sm:hidden kp-label block mb-0.5">Sub</span>
                          <span
                            className="kp-mono text-xs"
                            style={{ color: 'hsl(188 72% 52%)' }}
                          >
                            {PLANET_FULL[occ.subLord]}
                          </span>
                        </div>

                        {/* Sub-Sub Lord */}
                        <div className="sm:col-span-1">
                          <span className="sm:hidden kp-label block mb-0.5">Sub-Sub</span>
                          <span
                            className="kp-mono text-xs"
                            style={{ color: 'hsl(218 20% 62%)' }}
                          >
                            {PLANET_FULL[occ.subSubLord]}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ── Footer ── */}
          <footer className="text-center py-3">
            <p
              className="kp-mono text-[10px] tracking-widest"
              style={{ color: 'hsl(218 14% 32%)', letterSpacing: '0.12em' }}
            >
              KP STELLAR · Sidereal · Lahiri Ayanamsha · Client-side
            </p>
          </footer>

        </main>
      </div>
    </div>
  );
}
