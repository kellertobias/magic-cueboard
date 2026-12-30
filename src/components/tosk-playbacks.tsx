"use client";

import { useRef, type CSSProperties, type PointerEvent } from "react";
import { rotaryPositions } from "../lib/tosk-playbacks";
import type { Executor } from "./executor-grid";
import { cueArtwork, useCueBackgrounds } from "../lib/cue-backgrounds";
import styles from "./tosk-playbacks.module.scss";

type Send = (message: unknown) => void;
type Props = { page: number; executors: Record<number, Executor>; send: Send };
const labels: Record<string, string> = {
  go: "GO +", go_minus: "GO -", fast_forward: "FAST +", fast_rewind: "FAST -",
  select_dereferenced: "SELECT FIXTURES", none: "DISABLED",
};

function Card({ page, item, send }: { page: number; item: Executor; send: Send }) {
  const held = useRef<{ id: number; page: number; x: number; y: number; level: number; arc: boolean; drag: boolean } | null>(null);
  const level = Math.min(1, Math.max(0, item.value ?? 0));
  const action = item.action && (labels[item.action] ?? item.action.replaceAll("_", " ").toUpperCase());
  const rotary = Boolean(item.encoder);
  const emit = (phase: string, value: number, playbackPage: number) =>
    send({ type: "exec", address: item.number, phase, value, playbackPage });
  function down(event: PointerEvent<HTMLButtonElement>) {
    if (held.current || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    // The centre must press immediately for Flash and Swap, just like the cue label.
    const dial = (event.target as Element).closest("[data-dial]")?.getBoundingClientRect();
    const arc = Boolean(rotary && item.hasFader && dial &&
      Math.hypot(event.clientX - dial.left - dial.width / 2, event.clientY - dial.top - dial.height / 2) > dial.width * .30);
    held.current = { id: event.pointerId, x: event.clientX, y: event.clientY, level, page, arc, drag: false };
    if (!arc) emit("press", 1, page);
  }
  function move(event: PointerEvent<HTMLButtonElement>) {
    const start = held.current;
    if (!start || start.id !== event.pointerId || !start.arc || start.page !== page) return;
    const delta = event.clientX - start.x + start.y - event.clientY;
    if (!start.drag && Math.abs(delta) < 5) return;
    start.drag = true;
    emit("level", Math.max(0, Math.min(1, start.level + delta / 150)), start.page);
  }
  function finish(event: PointerEvent<HTMLButtonElement>) {
    const start = held.current;
    if (!start || start.id !== event.pointerId) return;
    held.current = null;
    if (!start.arc) emit("release", 0, start.page);
    else if (!start.drag && event.type === "pointerup" && start.page === page) emit("click", 1, start.page);
  }
  const name = item.name || "Empty";
  const { image, glyph, text } = cueArtwork(item.icon, item.image);
  return <button type="button" className={styles.card}
    aria-label={`Playback ${page}.${item.position}: ${name}`}
    data-rotary={rotary || undefined} data-empty={!item.name || undefined}
    data-selected={item.selected || undefined} data-running={item.running || undefined}
    data-loaded={item.loaded || undefined}
    style={{ "--accent": item.color ? "#" + item.color : "#66717a" } as CSSProperties}
    onPointerDown={down} onPointerMove={move} onPointerUp={finish}
    onPointerCancel={finish} onLostPointerCapture={finish}
    onClick={event => { if (event.detail === 0) emit("click", 1, page); }}>
    {image && <span className={styles.art} style={{ backgroundImage: `url("${image}")` }} />}
    {glyph && <span aria-hidden="true" className={styles.glyph} style={{ backgroundImage: `url("${glyph}")` }} />}
    {text && <span className={styles.art} aria-hidden="true">{text}</span>}
    <span className={styles.heading}>
      <strong>{item.encoder && <b>{item.encoder} </b>}{name}</strong>
      <span>{page}.{item.position}</span>
    </span>
    <span className={styles.footer}>
      {item.cue && <span>{item.cue}</span>}
      {item.loaded && <small>LOADED</small>}
      {!rotary && item.name && <b>{action}</b>}
    </span>
    {rotary && <span data-dial className={styles.dial}>
      <svg viewBox="0 0 42 42" aria-hidden="true">
        <circle cx="21" cy="21" r="18" pathLength="100" strokeDasharray="75 100" />
        <circle cx="21" cy="21" r="18" pathLength="100" strokeDasharray={`${level * 75} 100`} />
      </svg>
      {Math.round(level * 100)}%
    </span>}
  </button>;
}

export function ToskPlaybacks({ page, executors, send }: Props) {
  const backgrounds = useCueBackgrounds();
  return <div className={styles.bank} data-backgrounds={backgrounds ? "on" : "off"}>
    <div className={styles.top}>
      <span>ToskLight · Page {page}</span>
      {rotaryPositions.map(n => executors[n] &&
        <Card key={n} page={page} item={executors[n]} send={send} />)}
    </div>
    <div className={styles.keys}>
      {Array.from({ length: 40 }, (_, i) => executors[i+1]
        ? <Card key={i} page={page} item={executors[i+1]} send={send} />
        : <span key={i} />)}
    </div>
  </div>;
}
