"use client";

import type { AlertDevice } from "@/lib/alerts";
import { useAlerts, type Support } from "./useAlerts";

/**
 * New-order alerts on this phone or computer (Web Push), turned on per device.
 * The workings are in useAlerts.ts; public/admin-sw.js shows the alert and
 * opens the order when it's tapped.
 */
export function AlertsPanel({ publicKey, devices }: { publicKey: string | null; devices: AlertDevice[] }) {
  const alerts = useAlerts(publicKey, devices);

  return (
    <section aria-labelledby="alerts-title" className="rounded-admin border border-line bg-card p-6">
      <h2 id="alerts-title" className="font-serif text-[25px] text-ink">
        New-order alerts
      </h2>
      <p className="mt-1 text-base leading-[1.7] text-body">
        An alert on this phone or computer when an order comes in, even with the dashboard closed. Tap it to open
        the order.
      </p>

      <div className="mt-4">
        <SupportMessage support={alerts.support} />
        {alerts.support === "ready" && (
          <Buttons isOn={alerts.isOn} busy={alerts.busy} onTurnOn={alerts.turnOn} onTurnOff={alerts.turnOff} onTest={alerts.test} />
        )}
      </div>

      <p role="status" className={`mt-3 text-[15px] ${alerts.note?.tone === "ok" ? "text-status-confirmed-fg" : "text-accent"}`}>
        {alerts.busy ? "" : alerts.note?.text}
      </p>

      {/* Unavailable means the list couldn't be read either: an empty one would wrongly say no device gets alerts. */}
      {alerts.support !== "unavailable" && (
        <DeviceList devices={devices} thisDevice={alerts.thisDevice} busy={alerts.busy} onRemove={alerts.remove} />
      )}
    </section>
  );
}

const BUTTON =
  "rounded-full px-6 py-[11px] text-[15px] font-medium transition-colors aria-disabled:cursor-not-allowed aria-disabled:opacity-60";

function Buttons(props: { isOn: boolean; busy: boolean; onTurnOn: () => void; onTurnOff: () => void; onTest: () => void }) {
  const { isOn, busy, onTurnOn, onTurnOff, onTest } = props;
  if (!isOn) {
    return (
      <button type="button" aria-disabled={busy} onClick={onTurnOn} className={`${BUTTON} bg-cta text-[#2a2015] hover:bg-cta-hover`}>
        {busy ? "Turning on…" : "Turn on alerts for this device"}
      </button>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="mr-1 text-[15px] font-medium text-status-confirmed-fg">✓ On for this device</span>
      <button type="button" aria-disabled={busy} onClick={onTest} className={`${BUTTON} bg-dark text-page hover:bg-dark-hover`}>
        Send a test alert
      </button>
      <button type="button" aria-disabled={busy} onClick={onTurnOff} className={`${BUTTON} border border-line-strong text-body hover:border-accent hover:text-accent`}>
        Turn off
      </button>
    </div>
  );
}

function SupportMessage({ support }: { support: Support }) {
  const text = "text-[15px] leading-[1.7] text-body";
  switch (support) {
    case "checking":
      return <p className={text}>Checking this browser…</p>;
    case "blocked":
      return (
        <p className={text}>
          Alerts are blocked for this site. Allow notifications for it in the browser&rsquo;s site settings, then reload
          this page.
        </p>
      );
    case "unsupported":
      return (
        <p className={text}>
          This browser can&rsquo;t show alerts. Try Chrome, Edge, Firefox or Safari. On an iPhone, update to iOS 16.4
          or later.
        </p>
      );
    case "needs-home-screen":
      return <HomeScreenSteps />;
    case "unavailable":
      return <p className={text}>Alerts can&rsquo;t be set up just now. Reload the page in a minute to try again.</p>;
    default:
      return null;
  }
}

function HomeScreenSteps() {
  return (
    <div className="rounded-tile bg-panel p-4 text-[15px] leading-[1.7] text-body">
      <p className="font-medium text-ink">On an iPhone, alerts need the dashboard on your Home Screen:</p>
      <ol className="mt-2 list-decimal pl-5">
        <li>Tap the Share button (the square with an arrow) in Safari.</li>
        <li>Tap Add to Home Screen, then Add.</li>
        <li>Open Orders from your Home Screen and sign in.</li>
        <li>Turn alerts on there.</li>
      </ol>
    </div>
  );
}

function DeviceList(props: { devices: AlertDevice[]; thisDevice: string | null; busy: boolean; onRemove: (device: AlertDevice) => void }) {
  const { devices, thisDevice, busy, onRemove } = props;
  if (devices.length === 0) return <p className="mt-4 text-[15px] text-muted">No devices get alerts yet.</p>;
  return (
    <div className="mt-4">
      <h3 className="text-sm text-muted">Getting alerts</h3>
      <ul className="mt-1">
        {devices.map((device) => (
          <li key={device.id} className="flex items-center justify-between gap-3 border-b border-line-soft py-2 text-[15px] text-body last:border-0">
            <span>
              {device.label} <span className="text-muted">· added {device.addedOn}</span>
            </span>
            {device.key === thisDevice ? (
              <span className="text-sm text-muted">This device</span>
            ) : (
              <button type="button" aria-disabled={busy} onClick={() => !busy && onRemove(device)} className="text-sm text-accent underline max-md:min-h-11">
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
