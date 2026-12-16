"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Arrival, PulseReading } from "@/lib/pulse";
import { formatEgp } from "@/lib/format";

/**
 * Keeps the dashboard up to date by itself: every few seconds, while the page
 * is on screen, it asks the server whether anything came in (see
 * src/lib/pulse.ts). New orders get a banner with a button to open them and
 * a short chime, and the list below refreshes.
 *
 * It doesn't ask while the tab is hidden: a forgotten tab would otherwise keep
 * the free server awake around the clock. It catches up the moment the page
 * is back on screen, and the phone and computer alerts cover the time between.
 */

const CHECK_EVERY_MS = 15_000;
const CHECK_TIMEOUT_MS = 10_000;
const SHOWN = 4;
const SOUND_SETTING = "shaymaas-admin-sound";

type Cursor = { epoch: string; seq: number };

export function LiveOrders({ start }: { start: Cursor }) {
  const [arrivals, setArrivals] = useState<readonly Arrival[]>([]);
  const [soundOn, toggleSound] = useSoundSetting();
  const chime = useChime();

  const lost = usePulse(start, (fresh) => {
    setArrivals((shown) => [...fresh].reverse().concat(shown).slice(0, SHOWN));
    if (soundOn) chime();
  });

  const dismiss = (arrival: Arrival) => setArrivals((shown) => shown.filter((a) => a !== arrival));

  return (
    <div className="mb-[22px]">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-muted">
        <span className="inline-flex items-center gap-2">
          <span aria-hidden className={`inline-block size-2 rounded-full ${lost ? "bg-faint" : "bg-status-confirmed-fg"}`} />
          {lost ? "Can't reach the site right now. Trying again…" : "Live: new orders appear here without refreshing"}
        </span>
        {/* On a phone the button wraps to its own line, where a dot would dangle. */}
        <span aria-hidden className="max-sm:hidden">
          ·
        </span>
        <button type="button" onClick={toggleSound} aria-pressed={soundOn} className="text-accent hover:underline max-md:min-h-11">
          {soundOn ? "Sound on" : "Sound off"}
        </button>
      </div>

      {/* Always in the page, so screen readers announce what appears in it. */}
      <div role="status" className="mt-3 grid gap-3 empty:mt-0">
        {arrivals.map((arrival) => (
          <ArrivalBanner key={`${arrival.kind}-${arrival.number}`} arrival={arrival} onDismiss={() => dismiss(arrival)} />
        ))}
      </div>
    </div>
  );
}

function ArrivalBanner({ arrival, onDismiss }: { arrival: Arrival; onDismiss: () => void }) {
  const isOrder = arrival.kind === "order";
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-tile border border-accent/40 bg-status-new-bg px-5 py-4 text-[15px] text-status-new-fg">
      <p>
        <b className="font-medium">
          New {isOrder ? "order" : "custom request"} #{arrival.number}
        </b>
        {` · ${arrival.name}`}
        {arrival.totalEgp !== null && ` · ${formatEgp(arrival.totalEgp)} EGP`}
      </p>
      <div className="flex items-center gap-4">
        <Link
          href={isOrder ? `/admin/orders/${arrival.id}` : `/admin/custom/${arrival.id}`}
          className="rounded-full bg-dark px-5 py-[9px] text-[14px] font-medium text-page no-underline hover:bg-dark-hover hover:no-underline"
        >
          Open {isOrder ? "order" : "request"}
        </Link>
        <button type="button" onClick={onDismiss} className="text-[14px] underline max-md:min-h-11">
          Dismiss
        </button>
      </div>
    </div>
  );
}

/**
 * Asks for news every CHECK_EVERY_MS while the page is visible, and at once
 * when it becomes visible again. Returns true once checks keep failing.
 */
function usePulse(start: Cursor, onArrivals: (arrivals: readonly Arrival[]) => void): boolean {
  const router = useRouter();
  const cursor = useRef(start);
  const latest = useRef(onArrivals);
  const [lost, setLost] = useState(false);

  useEffect(() => {
    latest.current = onArrivals;
  });

  useEffect(() => {
    let checking = false;
    let failures = 0;

    async function check() {
      if (checking || document.visibilityState !== "visible") return;
      checking = true;
      try {
        const reading = await readPulse(cursor.current);
        failures = 0;
        setLost(false);
        // Signed out (or the session ran out): refreshing shows the login page.
        if (reading === "signed-out") return router.refresh();

        const restarted = reading.epoch !== cursor.current.epoch;
        cursor.current = { epoch: reading.epoch, seq: reading.seq };
        if (reading.arrivals.length > 0) latest.current(reading.arrivals);
        // After a restart, refresh anyway in case something came in meanwhile.
        if (reading.arrivals.length > 0 || restarted) router.refresh();
      } catch {
        // Offline for a moment, or the server is waking up: the next check
        // tries again, and two failures in a row show in the status line.
        failures += 1;
        if (failures >= 2) setLost(true);
      } finally {
        checking = false;
      }
    }

    const timer = window.setInterval(check, CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [router]);

  return lost;
}

async function readPulse({ epoch, seq }: Cursor): Promise<PulseReading | "signed-out"> {
  const response = await fetch(`/api/admin/pulse?epoch=${encodeURIComponent(epoch)}&since=${seq}`, {
    cache: "no-store",
    // A check that hangs (a phone waking up, the server starting) would hold up every later one.
    signal: typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(CHECK_TIMEOUT_MS) : undefined,
  });
  if (response.status === 401) return "signed-out";
  if (!response.ok) throw new Error(`The pulse answered ${response.status}`);
  return (await response.json()) as PulseReading;
}

/** Whether to chime, remembered on this device. */
function useSoundSetting(): [boolean, () => void] {
  const [on, setOn] = useState(true);
  useEffect(() => {
    setOn(storedSound() !== "off");
  }, []);
  const toggle = useCallback(() => {
    const next = !on;
    setOn(next);
    storeSound(next ? "on" : "off");
  }, [on]);
  return [on, toggle];
}

// Some private or locked-down browsers refuse storage. The chime then works
// as usual and the setting simply isn't remembered after the page closes.
function storedSound(): string | null {
  try {
    return window.localStorage.getItem(SOUND_SETTING);
  } catch {
    return null;
  }
}

function storeSound(value: "on" | "off"): void {
  try {
    window.localStorage.setItem(SOUND_SETTING, value);
  } catch {
    // Not remembered: see above.
  }
}

/**
 * A soft two-note chime. Browsers only let a page make sound once it has been
 * clicked or typed in, so the audio is switched on at the first touch or key.
 */
function useChime(): () => void {
  const audio = useRef<AudioContext | null>(null);

  useEffect(() => {
    const wake = () => {
      audio.current ??= new AudioContext();
      if (audio.current.state === "suspended") void audio.current.resume();
    };
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", wake);
    return () => {
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
      void audio.current?.close();
      audio.current = null;
    };
  }, []);

  return useCallback(() => {
    const context = audio.current;
    if (context?.state === "running") playChime(context);
  }, []);
}

function playChime(context: AudioContext) {
  [880, 1320].forEach((frequency, i) => {
    const start = context.currentTime + i * 0.16;
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.type = "sine";
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0.0001, start);
    volume.gain.exponentialRampToValueAtTime(0.2, start + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.6);
    tone.connect(volume).connect(context.destination);
    tone.start(start);
    tone.stop(start + 0.65);
  });
}
