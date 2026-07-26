import { useState, useCallback, useRef } from 'react';
import { useKPData } from '@/hooks/use-kp-data';
import {
  PLANETS,
  PLANET_FULL,
  type Planet,
  findNextOccurrences,
  type OccurrenceResult,
  formatIST,
  formatISTShort,
  formatTimeOnly,
  formatDateOnly,
  formatDegrees,
  formatRemaining,
} from '@/lib/kp-engine';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatFullIST(date: Date): string {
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

function getProgress(current: number, start: number, end: number): number {
  if (end <= start) return 0;
  return Math.max(0, Math.min(1, (current - start) / (end - start)));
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
      className="flex items-center gap-2 cursor-pointer group select-none"
      data-testid={`checkbox-planet-${planet}`}
    >
      <div
        className={`w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 transition-all duration-150 ${
          checked
            ? 'bg-amber-400 border-amber-400'
            : 'border-[hsl(var(--border))] group-hover:border-amber-400/50'
        }`}
        onClick={() => onChange(planet, !checked)}
      >
        {checked && (
          <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
            <path d="M1 4L3.5 6.5L9 1" stroke="#0a0f1e" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </div>
      <span className="text-xs font-mono text-foreground/80 group-hover:text-foreground transition-colors">
        <span className="font-bold text-amber-400/90">{planet}</span>
        <span className="text-muted-foreground ml-1">{PLANET_FULL[planet]}</span>
      </span>
    </label>
  );
}

// ─── Progress Arc ─────────────────────────────────────────────────────────────

function ProgressBar({ progress, label }: { progress: number; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[10px] uppercase tracking-widest text-muted-foreground w-3">{label}</span>
      <div className="flex-1 h-1 bg-[hsl(var(--muted))] rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-1000"
          style={{
            width: `${Math.max(1, progress * 100)}%`,
            background: `linear-gradient(90deg, hsl(42 95% 62%), hsl(42 95% 75%))`,
          }}
        />
      </div>
      <span className="text-[10px] font-mono text-muted-foreground w-8 text-right">
        {(progress * 100).toFixed(1)}%
      </span>
    </div>
  );
}

// ─── Timing Row ───────────────────────────────────────────────────────────────

function TimingRow({
  label,
  start,
  end,
  remaining,
  progress,
  progressLabel,
}: {
  label: string;
  start: Date;
  end: Date;
  remaining: number;
  progress: number;
  progressLabel: string;
}) {
  return (
    <div className="space-y-1.5" data-testid={`timing-row-${label.toLowerCase()}`}>
      <div className="flex items-start gap-3">
        <span className="kp-label w-20 flex-shrink-0 pt-0.5">{label}</span>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="text-xs font-mono text-foreground/70">
              {formatISTShort(start)}
            </span>
            <span className="text-muted-foreground text-xs">—</span>
            <span className="text-xs font-mono text-foreground/70">
              {formatISTShort(end)}
            </span>
          </div>
          <div className="flex items-center gap-2 mt-0.5">
            <span className="text-[10px] text-muted-foreground">Remaining:</span>
            <span className="text-xs font-mono text-amber-400" data-testid={`remaining-${label.toLowerCase()}`}>
              {formatRemaining(remaining)}
            </span>
          </div>
        </div>
      </div>
      <ProgressBar progress={progress} label={progressLabel} />
    </div>
  );
}

// ─── Loading Skeleton ─────────────────────────────────────────────────────────

function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={`shimmer rounded ${className}`}
    />
  );
}

// ─── Dashboard ────────────────────────────────────────────────────────────────

export default function Dashboard() {
  const { kpData, loading, error, now } = useKPData();

  // Next Occurrence Finder state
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

    // Run in a setTimeout to not block UI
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

  // Compute progress and remaining
  const nowMs = now.getTime();
  const nakshatraProgress = kpData
    ? getProgress(kpData.position.siderealLon, kpData.position.nakshatraStart, kpData.position.nakshatraEnd)
    : 0;
  const subProgress = kpData
    ? getProgress(kpData.position.siderealLon, kpData.position.subStart, kpData.position.subEnd)
    : 0;
  const subSubProgress = kpData
    ? getProgress(kpData.position.siderealLon, kpData.position.subSubStart, kpData.position.subSubEnd)
    : 0;

  const nakshatraRemaining = kpData ? Math.max(0, kpData.nakshatraTimes.end.getTime() - nowMs) : 0;
  const subRemaining = kpData ? Math.max(0, kpData.subTimes.end.getTime() - nowMs) : 0;
  const subSubRemaining = kpData ? Math.max(0, kpData.subSubTimes.end.getTime() - nowMs) : 0;

  return (
    <div className="observatory-bg min-h-[100dvh] relative">
      {/* Subtle noise overlay */}
      <div
        className="fixed inset-0 pointer-events-none z-0"
        style={{
          backgroundImage: 'url("data:image/svg+xml,%3Csvg viewBox=\'0 0 256 256\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cfilter id=\'noise\'%3E%3CfeTurbulence type=\'fractalNoise\' baseFrequency=\'0.9\' numOctaves=\'4\' stitchTiles=\'stitch\'/%3E%3C/filter%3E%3Crect width=\'100%25\' height=\'100%25\' filter=\'url(%23noise)\' opacity=\'0.04\'/%3E%3C/svg%3E")',
          backgroundRepeat: 'repeat',
        }}
      />

      <div className="relative z-10 max-w-6xl mx-auto px-4 py-6 space-y-6">

        {/* ── Header ── */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full border border-amber-400/40 flex items-center justify-center">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="hsl(42 95% 62%)" strokeWidth="1.5">
                <circle cx="12" cy="12" r="5" />
                <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.22 4.22l2.12 2.12M17.66 17.66l2.12 2.12M4.22 19.78l2.12-2.12M17.66 6.34l2.12-2.12" />
              </svg>
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-foreground" style={{ fontFamily: 'Fraunces, serif' }}>
                KP Stellar
              </h1>
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground">
                Krishnamurti Paddhati — Real-time Calculator
              </p>
            </div>
          </div>

          {/* Live Clock */}
          <div className="flex flex-col items-start sm:items-end" data-testid="live-clock">
            <div className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-green-400 pulse-dot" />
              <span className="text-2xl font-mono font-bold text-amber-400 amber-glow tracking-tight" data-testid="clock-time">
                {formatClockTime(now)}
              </span>
              <span className="text-xs text-muted-foreground font-mono">IST</span>
            </div>
            <span className="text-xs text-muted-foreground mt-0.5" data-testid="clock-date">
              {formatFullIST(now)}
            </span>
          </div>
        </header>

        {/* Horizontal separator */}
        <div className="h-px bg-gradient-to-r from-transparent via-border to-transparent opacity-60" />

        {error && (
          <div className="rounded border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            Calculation error: {error}. Ensure the astronomy-engine is loaded correctly.
          </div>
        )}

        {/* ── Main grid: Moon + Nakshatra ── */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">

          {/* Moon Panel */}
          <div className="lg:col-span-2 rounded-lg border border-[hsl(var(--card-border))] bg-[hsl(var(--card))] p-5 relative overflow-hidden scan-card">
            <div className="relative z-10 space-y-5">
              <div className="flex items-center justify-between">
                <span className="kp-label">Moon Position</span>
                {loading && <span className="text-[10px] text-muted-foreground animate-pulse">Computing...</span>}
              </div>

              {/* Moon glyph */}
              <div className="flex items-center gap-4">
                <div className="relative flex-shrink-0">
                  <div className="w-16 h-16 rounded-full border border-amber-400/20 bg-gradient-to-br from-amber-400/10 to-transparent flex items-center justify-center">
                    <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="hsl(42 95% 62%)" strokeWidth="1">
                      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                    </svg>
                  </div>
                  <div className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-green-400 pulse-dot border border-card" />
                </div>
                <div>
                  {loading ? (
                    <div className="space-y-2">
                      <Skeleton className="h-7 w-36" />
                      <Skeleton className="h-4 w-24" />
                    </div>
                  ) : kpData ? (
                    <>
                      <div
                        className="text-2xl font-bold text-foreground amber-glow leading-none"
                        style={{ fontFamily: 'Fraunces, serif' }}
                        data-testid="moon-rashi"
                      >
                        {kpData.position.rashi}
                      </div>
                      <div className="text-base font-mono text-amber-400 mt-1" data-testid="moon-degree">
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
                  <Skeleton className="h-5 w-28" />
                ) : kpData ? (
                  <div className="font-mono text-sm text-foreground/80" data-testid="moon-sidereal">
                    {kpData.position.siderealLon.toFixed(6)}°
                  </div>
                ) : null}
              </div>

              {/* Rashi index indicator */}
              {!loading && kpData && (
                <div className="space-y-1.5">
                  <span className="kp-label">Zodiac Progress</span>
                  <div className="flex gap-0.5">
                    {Array.from({ length: 12 }, (_, i) => {
                      const rashiIdx = Math.floor(kpData.position.siderealLon / 30);
                      return (
                        <div
                          key={i}
                          className="flex-1 h-1 rounded-full transition-all"
                          style={{
                            background: i === rashiIdx
                              ? 'hsl(42 95% 62%)'
                              : i < rashiIdx
                                ? 'hsl(42 95% 62% / 0.25)'
                                : 'hsl(var(--muted))',
                          }}
                        />
                      );
                    })}
                  </div>
                  <div className="flex justify-between text-[9px] text-muted-foreground font-mono">
                    <span>Ar</span><span>Ta</span><span>Ge</span><span>Ca</span>
                    <span>Le</span><span>Vi</span><span>Li</span><span>Sc</span>
                    <span>Sg</span><span>Cp</span><span>Aq</span><span>Pi</span>
                  </div>
                  <div className="flex justify-between text-[9px] text-amber-400/60 font-mono mt-0.5">
                    <span>Mesh</span><span>Vrishabh</span><span>Mithun</span><span>Kark</span>
                    <span>Simha</span><span>Kanya</span><span>Tula</span><span>Vrischik</span>
                    <span>Dhanu</span><span>Makar</span><span>Kumbh</span><span>Meen</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Nakshatra Panel */}
          <div className="lg:col-span-3 rounded-lg border border-[hsl(var(--card-border))] bg-[hsl(var(--card))] p-5 space-y-5">
            {/* Current lords */}
            <div className="flex items-center justify-between">
              <span className="kp-label">Current Nakshatra</span>
              {!loading && kpData && (
                <span className="text-[10px] font-mono text-muted-foreground">
                  Updated {formatTimeOnly(kpData.computedAt)}
                </span>
              )}
            </div>

            {loading ? (
              <div className="space-y-3">
                <Skeleton className="h-10 w-48" />
                <Skeleton className="h-6 w-full" />
                <Skeleton className="h-6 w-3/4" />
              </div>
            ) : kpData ? (
              <>
                {/* Nakshatra name + lord */}
                <div className="flex flex-wrap items-end gap-4">
                  <div>
                    <div
                      className="text-3xl font-bold text-foreground leading-none"
                      style={{ fontFamily: 'Fraunces, serif' }}
                      data-testid="nakshatra-name"
                    >
                      {kpData.position.nakshatraName}
                    </div>
                    <div className="flex items-center gap-2 mt-1.5">
                      <span className="kp-label">Lord</span>
                      <span className="font-mono text-sm text-amber-400 font-bold" data-testid="nakshatra-lord">
                        {PLANET_FULL[kpData.position.nakshatraLord]}
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-4">
                    <div className="text-center">
                      <div className="kp-label mb-1">Sub Lord</div>
                      <div className="px-3 py-1.5 rounded border border-[hsl(var(--border))] bg-[hsl(var(--muted))]">
                        <span className="font-mono text-sm font-bold text-foreground" data-testid="sub-lord">
                          {PLANET_FULL[kpData.position.subLord]}
                        </span>
                      </div>
                    </div>
                    <div className="text-center">
                      <div className="kp-label mb-1">Sub-Sub Lord</div>
                      <div className="px-3 py-1.5 rounded border border-[hsl(var(--border))] bg-[hsl(var(--muted))]">
                        <span className="font-mono text-sm font-bold text-foreground" data-testid="sub-sub-lord">
                          {PLANET_FULL[kpData.position.subSubLord]}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Progress bars */}
                <div className="space-y-2 pt-1">
                  <ProgressBar progress={nakshatraProgress} label="NK" />
                  <ProgressBar progress={subProgress} label="SL" />
                  <ProgressBar progress={subSubProgress} label="SS" />
                </div>

                {/* Separator */}
                <div className="h-px bg-gradient-to-r from-transparent via-border to-transparent opacity-40" />

                {/* Timing rows */}
                <div className="space-y-4">
                  <TimingRow
                    label="Nakshatra"
                    start={kpData.nakshatraTimes.start}
                    end={kpData.nakshatraTimes.end}
                    remaining={nakshatraRemaining}
                    progress={nakshatraProgress}
                    progressLabel="NK"
                  />
                  <div className="h-px bg-border/30" />
                  <TimingRow
                    label="Sub"
                    start={kpData.subTimes.start}
                    end={kpData.subTimes.end}
                    remaining={subRemaining}
                    progress={subProgress}
                    progressLabel="SL"
                  />
                  <div className="h-px bg-border/30" />
                  <TimingRow
                    label="Sub-Sub"
                    start={kpData.subSubTimes.start}
                    end={kpData.subSubTimes.end}
                    remaining={subSubRemaining}
                    progress={subSubProgress}
                    progressLabel="SS"
                  />
                </div>
              </>
            ) : null}
          </div>
        </div>

        {/* ── Next Occurrence Finder ── */}
        <div className="rounded-lg border border-[hsl(var(--card-border))] bg-[hsl(var(--card))] p-5 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-foreground" style={{ fontFamily: 'Fraunces, serif' }}>
                Next Occurrence Finder
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Select lords from any combination — finds next 10 matches within 30 days
              </p>
            </div>
            <button
              onClick={handleClear}
              className="text-xs text-muted-foreground hover:text-foreground transition-colors px-2 py-1 rounded border border-transparent hover:border-border"
              data-testid="button-clear"
            >
              Clear all
            </button>
          </div>

          {/* Checkbox columns */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            {/* Nakshatra Lord */}
            <div className="space-y-2">
              <div className="kp-label pb-1 border-b border-border/40">Nakshatra Lord</div>
              <div className="space-y-2">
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

            {/* Sub Lord */}
            <div className="space-y-2">
              <div className="kp-label pb-1 border-b border-border/40">Sub Lord</div>
              <div className="space-y-2">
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

            {/* Sub-Sub Lord */}
            <div className="space-y-2">
              <div className="kp-label pb-1 border-b border-border/40">Sub-Sub Lord</div>
              <div className="space-y-2">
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
          <div className="flex items-center gap-3">
            <button
              onClick={handleFind}
              disabled={finding || (selNk.size === 0 && selSub.size === 0 && selSS.size === 0)}
              className="px-5 py-2 rounded bg-amber-400 text-[hsl(228,35%,7%)] font-bold text-sm font-mono hover:bg-amber-300 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              data-testid="button-find-occurrences"
            >
              {finding ? 'Computing...' : 'Find Next Occurrences'}
            </button>
            {(selNk.size > 0 || selSub.size > 0 || selSS.size > 0) && (
              <span className="text-xs text-muted-foreground">
                {selNk.size > 0 && `NK: ${Array.from(selNk).join(', ')}`}
                {selNk.size > 0 && (selSub.size > 0 || selSS.size > 0) && ' · '}
                {selSub.size > 0 && `Sub: ${Array.from(selSub).join(', ')}`}
                {selSub.size > 0 && selSS.size > 0 && ' · '}
                {selSS.size > 0 && `SS: ${Array.from(selSS).join(', ')}`}
              </span>
            )}
          </div>

          {/* Results */}
          {finding && (
            <div className="space-y-2 pt-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          )}

          {occurrences !== null && !finding && (
            <div className="pt-2">
              {occurrences.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground text-sm">
                  No matching periods found within 30 days for the selected combination.
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="text-xs text-muted-foreground pb-1">
                    {occurrences.length} period{occurrences.length !== 1 ? 's' : ''} found
                  </div>
                  {/* Table header */}
                  <div className="hidden sm:grid sm:grid-cols-12 gap-2 px-3 py-1.5 text-[9px] uppercase tracking-widest text-muted-foreground border-b border-border/40">
                    <span className="col-span-3">Date</span>
                    <span className="col-span-3">Time Range (IST)</span>
                    <span className="col-span-2">Nakshatra</span>
                    <span className="col-span-1">NK</span>
                    <span className="col-span-1">Sub</span>
                    <span className="col-span-2">Sub-Sub</span>
                  </div>
                  {occurrences.map((occ, i) => (
                    <div
                      key={i}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-2 px-3 py-2.5 rounded border border-border/30 bg-muted/30 hover:border-amber-400/20 transition-colors text-xs"
                      data-testid={`occurrence-row-${i}`}
                    >
                      <div className="sm:col-span-3 font-mono text-foreground/70">
                        <span className="sm:hidden text-[9px] uppercase tracking-widest text-muted-foreground block mb-0.5">Date</span>
                        {formatDateOnly(occ.start)}
                      </div>
                      <div className="sm:col-span-3 font-mono text-foreground/80">
                        <span className="sm:hidden text-[9px] uppercase tracking-widest text-muted-foreground block mb-0.5">Time</span>
                        <span className="text-amber-400/90">{formatTimeOnly(occ.start)}</span>
                        <span className="text-muted-foreground mx-1">—</span>
                        <span className="text-amber-400/90">{formatTimeOnly(occ.end)}</span>
                      </div>
                      <div className="sm:col-span-2 text-foreground/80">
                        <span className="sm:hidden text-[9px] uppercase tracking-widest text-muted-foreground block mb-0.5">Nakshatra</span>
                        {occ.nakshatraName}
                      </div>
                      <div className="sm:col-span-1 font-mono text-amber-400 font-bold">
                        <span className="sm:hidden text-[9px] uppercase tracking-widest text-muted-foreground block mb-0.5">NK Lord</span>
                        {occ.nakshatraLord}
                      </div>
                      <div className="sm:col-span-1 font-mono text-foreground/80">
                        <span className="sm:hidden text-[9px] uppercase tracking-widest text-muted-foreground block mb-0.5">Sub</span>
                        {occ.subLord}
                      </div>
                      <div className="sm:col-span-2 font-mono text-foreground/80">
                        <span className="sm:hidden text-[9px] uppercase tracking-widest text-muted-foreground block mb-0.5">Sub-Sub</span>
                        {occ.subSubLord}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <footer className="text-center py-2">
          <p className="text-[10px] text-muted-foreground/50 font-mono tracking-wide">
            KP STELLAR — Sidereal calculations using Lahiri ayanamsha · All computations client-side
          </p>
        </footer>

      </div>
    </div>
  );
}
