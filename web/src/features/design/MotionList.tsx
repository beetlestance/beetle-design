/* The motion tools and, under them, what they play: one row at a time, open with its values. */
import { useEffect, useRef } from 'react';
import { RATES, type Rate } from '../../../frame/motion-protocol.js';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { Picker } from '../../components/Picker.js';
import type { MotionLine, MotionRow } from './motionRows.js';
import type { Clock, Motion } from './useMotion.js';

const SPEEDS: Record<Rate, string> = { 1: '1×', 0.5: '½×', 0.25: '¼×' };

/** The slider and its words, drawn each frame while the page plays. */
function TimeLine({ clock, total, onSeek }: { clock: Clock; total: number; onSeek: (time: number) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const said = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let frame = 0;
    const paint = () => {
      cancelAnimationFrame(frame);
      const now = Math.round(Math.min(total, clock.now()));
      const words = `${now} / ${Math.round(total)} ms`;
      if (input.current) {
        input.current.value = String(now);
        input.current.setAttribute('aria-valuetext', words);
      }
      if (said.current) said.current.textContent = words;
      if (clock.playing()) frame = requestAnimationFrame(paint);
    };
    paint();
    const off = clock.subscribe(paint);
    return () => {
      off();
      cancelAnimationFrame(frame);
    };
  }, [clock, total]);
  return (
    <label className="time-line">
      <span className="sr-only">Where the motion is</span>
      <input
        ref={input}
        className="time-at"
        type="range"
        min={0}
        max={Math.round(total)}
        disabled={total === 0}
        onChange={(event) => onSeek(Number(event.target.value))}
      />
      <span ref={said} className="time-said" aria-hidden="true" />
    </label>
  );
}

function Tools({ motion, total }: { motion: Motion; total: number }) {
  const [label, icon, act] = motion.playing
    ? (['Pause', 'pause', motion.pause] as const)
    : (['Replay', 'replay', motion.replay] as const);
  return (
    <div className="motion-tools" role="group" aria-label="Play the motion">
      <button
        type="button"
        className="icon-btn"
        aria-label={label}
        disabled={total === 0}
        onClick={act}
        {...tip(label)}
      >
        <Icon name={icon} />
      </button>
      <button
        type="button"
        className="icon-btn"
        aria-label="Repeat until stopped"
        aria-pressed={motion.loop}
        onClick={() => motion.setLoop(!motion.loop)}
        {...tip('Repeat until stopped')}
      >
        <Icon name="loop" />
      </button>
      <Picker
        label="Speed"
        value={String(motion.rate)}
        options={RATES.map((rate) => ({ value: String(rate), name: SPEEDS[rate] }))}
        onPick={(rate) => motion.setRate(Number(rate) as Rate)}
      />
      <TimeLine clock={motion.clock} total={total} onSeek={motion.seek} />
    </div>
  );
}

function Line({ line }: { line: MotionLine }) {
  return (
    <li className="motion-value">
      <span className="motion-what">{line.label}</span>
      <span className="motion-said">
        {line.token && <span>{line.token}</span>}
        <span className={line.token ? 'motion-what' : undefined}>{line.raw}</span>
        {line.loose && <span className="motion-missing">No token</span>}
      </span>
    </li>
  );
}

/** Without `onPick` the row is only read. */
function Part({ row, open, onPick }: { row: MotionRow; open: boolean; onPick?: () => void }) {
  const head = (
    <>
      {onPick && <Icon name={open ? 'down' : 'next'} />}
      <span className="motion-name">{row.name}</span>
      <span className="motion-what motion-short">{row.what}</span>
    </>
  );
  return (
    <li className="motion-part" data-chosen={open}>
      {onPick ? (
        <button type="button" className="motion-pick" aria-expanded={open} onClick={onPick}>
          {head}
        </button>
      ) : (
        <p className="motion-pick">{head}</p>
      )}
      {open && row.lines.length > 0 && (
        <ul className="motion-values">
          {row.lines.map((line) => (
            <Line key={line.label} line={line} />
          ))}
        </ul>
      )}
    </li>
  );
}

/** A move as the rules give it, with nothing to play. */
export function MoveCard({ row }: { row: MotionRow }) {
  return (
    <ul className="motion-parts">
      <Part row={row} open />
    </ul>
  );
}

export function MotionList({ motion, rows }: { motion: Motion; rows: MotionRow[] }) {
  const chosen = rows.find((row) => row.id === motion.chosen) ?? rows[0];
  return (
    <>
      <Tools motion={motion} total={chosen?.total ?? 0} />
      <ul className="motion-parts">
        {rows.map((row) => (
          <Part key={row.id ?? ''} row={row} open={row === chosen} onPick={() => motion.choose(row.id)} />
        ))}
      </ul>
    </>
  );
}
