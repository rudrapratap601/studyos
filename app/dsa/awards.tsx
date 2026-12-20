'use client';

// Achievements: milestones worked out from the records, each with a ladder of levels. The watcher records a level the
// first time it is reached and says so once; the page shows every ladder and how far the next step is.
import { useEffect, useMemo, useState } from 'react';
import {
  CircleCheck, Compass, Flag, Flame, Hourglass, Layers, Lightbulb, Map as MapIcon, Medal, Mountain, NotebookPen, RotateCcw, Shapes, ShieldCheck, Target, Timer,
  Trophy, type LucideIcon,
} from 'lucide-react';
import { awardTotals, awards, recordAwards, type Award, type AwardKey } from '@/lib/dsa-awards';
import { useStudy } from '../workspace';
import { Meter } from '../ui';
import { fmtDay } from './kit';
import { useDsa } from './store';

const icons: Record<AwardKey, LucideIcon> = {
  solved: CircleCheck, hard: Mountain, unaided: ShieldCheck, mastered: Medal, streak: Flame, goals: Target, reviews: RotateCcw, cards: Layers, topics: Compass,
  patterns: Shapes, roadmap: MapIcon, lists: Flag, timed: Timer, hours: Hourglass, mistakes: Lightbulb, notes: NotebookPen,
};
// How far the number is from the level just reached to the next one, as a percentage.
function toNext(award: Award) {
  if (award.next === undefined) return 100;
  const from = award.reached ? award.levels[award.reached - 1] : 0;
  return Math.max(0, Math.min(100, 100 * (award.value - from) / (award.next - from)));
}

// Lives with the DSA section. A level reached since the last look is written to the settings record and shown for a few seconds.
// It is not a button and never sits in the way of one: the page under More has the detail.
export function AwardWatch() {
  const { dsa, change } = useDsa();
  const { today } = useStudy();
  const [told, tell] = useState<{ name: string; level: number; at: number }[]>([]);
  useEffect(() => {
    if (document.hidden) return;
    const timer = window.setTimeout(() => {
      if (!awards(dsa).some(award => award.reached > award.dates.length)) return;
      let result: ReturnType<typeof recordAwards> = { fresh: [], quiet: true };
      if (change(d => { result = recordAwards(d, today); }) && !result.quiet) tell(result.fresh);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [dsa, today, change]);
  useEffect(() => {
    if (!told.length) return;
    const timer = window.setTimeout(() => tell([]), 7000);
    return () => window.clearTimeout(timer);
  }, [told]);
  return told.length ? <div className="award-toast" role="status"><Trophy /><span><b>Achievement reached</b>
    {told.map(award => <small key={award.name}>{award.name} · level {award.level}</small>)}</span></div> : null;
}

export function Awards() {
  const { dsa } = useDsa();
  const { today } = useStudy();
  const list = useMemo(() => awards(dsa), [dsa]);
  const totals = awardTotals(list);
  const close = list.filter(award => award.next !== undefined && award.value > 0).sort((a, b) => toNext(b) - toNext(a)).slice(0, 3);
  return <div className="stack">
    <section className="card pad award-summary">
      <div className="award-count"><small className="eyebrow">Levels reached</small><strong>{totals.reached}</strong><small className="muted">of {totals.levels} across {list.length} achievements</small>
        <Meter value={100 * totals.reached / totals.levels} color="var(--accent)" /></div>
      <div className="award-close"><small className="eyebrow">Closest</small>
        {close.map(award => <div key={award.key} className="row spread"><span className="cut">{award.name}</span><small className="muted">{award.value} of {award.next}</small></div>)}
        {!close.length && <small className="muted">Log an attempt or solve a problem and the first ones arrive on their own.</small>}</div>
    </section>
    <div className="award-grid">{list.map(award => {
      const Icon = icons[award.key];
      const last = award.dates.at(-1);
      return <article key={award.key} className="card pad award" data-reached={award.reached > 0} data-full={award.next === undefined}>
        <div className="row award-head"><span className="award-badge"><Icon /></span>
          <div className="min-w-0"><h2>{award.name}</h2><small className="muted">{award.about}</small></div></div>
        <div className="award-pips" role="img" aria-label={`Level ${award.reached} of ${award.levels.length}`}>
          {award.levels.map((level, i) => <i key={level} data-on={i < award.reached} title={`Level ${i + 1}: ${level}`} />)}</div>
        <div className="row spread"><b className="award-value">{award.value}</b>
          <small className="muted">{award.next === undefined ? 'Every level reached' : `Level ${award.reached + 1} at ${award.next}`}</small></div>
        <Meter value={toNext(award)} color={award.next === undefined ? 'var(--good)' : 'var(--accent)'} />
        <small className="muted award-date">{!award.reached ? 'Not reached yet' : last ? `Level ${award.reached} reached ${fmtDay(last, today)}` : `Level ${award.reached} was already yours when achievements arrived`}</small>
      </article>;
    })}</div>
  </div>;
}
