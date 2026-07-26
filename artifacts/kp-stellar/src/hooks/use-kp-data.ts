import { useState, useEffect, useRef, useCallback } from 'react';
import {
  getSiderealMoonLongitude,
  getKPPosition,
  getZoneTimes,
  type KPPosition,
  type ZoneTimes,
} from '@/lib/kp-engine';

export interface KPData {
  position: KPPosition;
  nakshatraTimes: ZoneTimes;
  subTimes: ZoneTimes;
  subSubTimes: ZoneTimes;
  computedAt: Date;
}

function computeKPData(now: Date): KPData {
  const lon = getSiderealMoonLongitude(now);
  const position = getKPPosition(lon);

  const nakshatraTimes = getZoneTimes(position.nakshatraStart, position.nakshatraEnd, now);
  const subTimes = getZoneTimes(position.subStart, position.subEnd, now);
  const subSubTimes = getZoneTimes(position.subSubStart, position.subSubEnd, now);

  return {
    position,
    nakshatraTimes,
    subTimes,
    subSubTimes,
    computedAt: now,
  };
}

export function useKPData() {
  const [kpData, setKpData] = useState<KPData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState<Date>(() => new Date());
  const lastSubSubRef = useRef<string | null>(null);
  const computeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshKPData = useCallback(() => {
    try {
      const currentNow = new Date();
      setNow(currentNow);
      const data = computeKPData(currentNow);
      const subSubKey = `${data.position.subSubStart}-${data.position.subSubEnd}`;

      // Only recompute times if the sub-sub has changed
      if (lastSubSubRef.current !== subSubKey) {
        lastSubSubRef.current = subSubKey;
        setKpData(data);
      } else if (kpData) {
        // Update position only, keep cached times
        setKpData(prev => prev ? {
          ...prev,
          position: data.position,
          computedAt: currentNow,
        } : data);
      } else {
        setKpData(data);
      }

      setLoading(false);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Calculation error');
      setLoading(false);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    // Initial computation
    refreshKPData();

    // Update KP position every 10 seconds
    const kpInterval = setInterval(() => {
      refreshKPData();
    }, 10000);

    return () => {
      clearInterval(kpInterval);
      if (computeTimeoutRef.current) clearTimeout(computeTimeoutRef.current);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Clock ticks every second — separate from heavy computation
  useEffect(() => {
    const clockInterval = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(clockInterval);
  }, []);

  return { kpData, loading, error, now, refreshKPData };
}
