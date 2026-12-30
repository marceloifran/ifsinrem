import { useEffect, useState } from "react";
import { Reveal, RevealHeading } from "./shared";
import type { LandingCopy } from "./copy";

async function sha256(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

const inputClass =
  "h-[50px] w-full rounded-[10px] border border-landing-edge bg-landing-paper px-3.5 text-[19px] font-medium text-landing-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-landing-green";

/** El visitante edita un registro firmado y ve cómo deja de coincidir. */
export function EvidenceSection({ copy }: { copy: LandingCopy["evidence"] }) {
  const [worker, setWorker] = useState(copy.worker);
  const [item, setItem] = useState(copy.item);
  const [hash, setHash] = useState("");
  const changed = worker !== copy.worker || item !== copy.item;

  useEffect(() => {
    let current = true;
    sha256(`${worker}|${item}`)
      .then((value) => current && setHash(value))
      .catch(() => current && setHash(""));
    return () => {
      current = false;
    };
  }, [worker, item]);

  return (
    <section
      id="evidencia"
      className="mx-auto grid max-w-[1240px] scroll-mt-16 items-center gap-14 px-6 py-[88px] lg:grid-cols-2 lg:gap-24 lg:py-36"
    >
      <Reveal>
        <RevealHeading className="text-balance text-[clamp(36px,5vw,68px)] font-semibold leading-[1.02] tracking-[-0.05em]">{copy.title}</RevealHeading>
        <p className="mt-6 max-w-[470px] text-pretty text-[19px] text-landing-soft">{copy.text}</p>
        <p className="mt-5 max-w-[470px] text-sm text-landing-muted">{copy.disclaimer}</p>
      </Reveal>
      <Reveal className="flex flex-col gap-5 rounded-3xl border border-landing-edge bg-landing-card p-6 lg:p-9">
        <label className="flex flex-col gap-1.5 text-sm text-landing-muted">
          {copy.workerLabel}
          <input className={inputClass} value={worker} onChange={(event) => setWorker(event.target.value)} autoComplete="off" />
        </label>
        <label className="flex flex-col gap-1.5 text-sm text-landing-muted">
          {copy.itemLabel}
          <input className={inputClass} value={item} onChange={(event) => setItem(event.target.value)} autoComplete="off" />
        </label>
        <div>
          <p className="text-sm text-landing-muted">Hash SHA-256</p>
          <p className="mt-1 min-h-12 break-all font-mono text-base" data-testid="evidence-hash">{hash}</p>
        </div>
        <div
          role="status"
          className={`flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl px-[18px] py-2 text-[17px] font-medium transition-colors ${changed ? "bg-landing-warn/10 text-landing-warn" : "bg-landing-green/10 text-landing-green"}`}
        >
          <span>{changed ? copy.mismatch : copy.match}</span>
          {changed && (
            <button
              type="button"
              onClick={() => {
                setWorker(copy.worker);
                setItem(copy.item);
              }}
              className="min-h-11 rounded-[9px] border border-current px-3.5"
            >
              {copy.restore}
            </button>
          )}
        </div>
      </Reveal>
    </section>
  );
}
