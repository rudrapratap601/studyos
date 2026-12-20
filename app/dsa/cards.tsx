'use client';

// Flashcards: short questions that come back on the same ladder of gaps as solved problems. The page lists your decks and
// cards and offers ready-made ones; the session shows one card at a time and keeps the answer hidden until you ask for it.
import { useEffect, useMemo, useRef, useState } from 'react';
import { isMatch } from 'date-fns';
import { ArrowLeft, ArrowUpRight, Check, CirclePlay, Eye, Layers, PartyPopper, Pencil, Plus, Shapes, TriangleAlert, Zap, type LucideIcon } from 'lucide-react';
import { blankCard, dueCards, isCardDue, nextCardReview, ratings, reviewCard, settingsOf, topicIdeas, type Card, type Rating } from '@/lib/dsa';
import {
  addCards, cardStats, deckList, deckOf, mistakeCard, patternCards, sourceOf, starterCards, type CardDraft,
} from '@/lib/dsa-cards';
import { library } from '@/lib/dsa-patterns';
import { includes } from '@/lib/study';
import { useStudy } from '../workspace';
import { DeleteButton, Empty, Filter, IconButton } from '../ui';
import { CodeEditor, CodeView, LanguageSelect } from './code';
import { Sheet } from './forms';
import { Choice, Steps, TagInput, dueLabel, gap, plural, share, type Section } from './kit';
import { useDsa } from './store';

type Open = Section['open'];
const shows = ['All', 'Due', 'New', 'Paused'] as const;
const about: Record<Rating, string> = { Forgot: 'Did not know it', Hard: 'Got there with effort', Good: 'Knew it', Easy: 'Instant' };
const firstLine = (text: string) => text.trim().split('\n')[0];
const sameDeck = (card: Card, deck: string) => deckOf(card).toLowerCase() === deck.trim().toLowerCase();
const studyLink = (deck = '') => `#dsa/cards/review${deck ? `/${encodeURIComponent(deck)}` : ''}`;

export function Cards({ open }: { open: Open }) {
  const { dsa, change } = useDsa();
  const { today, notify } = useStudy();
  const s = settingsOf(dsa);
  const [q, setQ] = useState('');
  const [deck, setDeck] = useState('');
  const [show, setShow] = useState<(typeof shows)[number]>('All');
  const [limit, setLimit] = useState(60);
  const cards = useMemo(() => Object.values(dsa.cards).sort((a, b) => Number(!a.revision.on) - Number(!b.revision.on) ||
    a.revision.due.localeCompare(b.revision.due) || a.created - b.created), [dsa.cards]);
  const stats = useMemo(() => cardStats(dsa, today), [dsa.cards, today]);
  const decks = useMemo(() => deckList(dsa, today), [dsa.cards, today]);
  const patterns = useMemo(() => library(dsa), [dsa.patterns]);
  // Ready-made cards that are not in your decks yet.
  const offers = useMemo(() => {
    const have = new Set(cards.map(card => card.source));
    const fresh = (drafts: CardDraft[]) => drafts.filter(draft => !have.has(draft.source));
    const slips = Object.values(dsa.mistakes).filter(m => !m.resolved && (m.fix.trim() || m.avoid.trim()));
    const all: { key: string; name: string; about: string; icon: LucideIcon; drafts: CardDraft[] }[] = [
      { key: 'starter', name: 'DSA essentials', icon: Zap, drafts: fresh(starterCards()),
        about: 'What the standard structures and algorithms cost, and the rules that decide whether a method applies.' },
      { key: 'patterns', name: 'Name the pattern', icon: Shapes, drafts: fresh(patternCards(patterns)),
        about: 'The signs on the front, the pattern on the back: one card for each pattern in your library.' },
      { key: 'mistakes', name: 'Your open mistakes', icon: TriangleAlert, drafts: fresh(slips.map(mistakeCard)),
        about: 'One card for each mistake you have not marked as fixed, asking for the right idea and how to catch it.' },
    ];
    return all.filter(offer => offer.drafts.length);
  }, [cards, patterns, dsa.mistakes]);
  const take = (drafts: CardDraft[]) => {
    let added = 0;
    if (change(d => { added = addCards(d, drafts, today); })) notify(`${plural(added, 'card')} added${added > 10 ? ', ten new ones a day' : ''}`);
  };
  const ready = <div className="offer-list">{offers.map(({ key, name, about: text, icon: Icon, drafts }) => <div key={key} className="offer">
    <span className="badge-icon"><Icon /></span><span className="grow min-w-0"><b>{name}</b><small className="muted block">{text}</small></span>
    <button className="btn small" onClick={() => take(drafts)}><Plus />Add {plural(drafts.length, 'card')}</button></div>)}</div>;

  if (!cards.length) return <div className="stack">
    <section className="card"><Empty icon={Layers} title="No flashcards yet"
      text="Flashcards are for what you should know without thinking: what things cost, which pattern a problem is asking for, the mistake you keep making. Each one comes back just before you would forget it.">
      <button className="btn primary" onClick={() => open({ kind: 'card' })}><Plus />Write a card</button></Empty></section>
    {offers.length > 0 && <section className="card pad stack"><div><h2>Or start from ready-made cards</h2><small className="muted">New cards are fed in ten a day, so a deck never lands on you all at once.</small></div>{ready}</section>}
  </div>;

  const peak = Math.max(1, ...stats.load);
  const rows = cards.filter(card => (!deck || sameDeck(card, deck)) && includes(q, card.front, card.back, card.deck, ...card.topics) &&
    (show === 'All' || (show === 'Due' ? isCardDue(card, today) : show === 'New' ? card.revision.on && !card.revision.history.length : !card.revision.on)));
  return <div className="stack">
    <section className="card pad rev-summary">
      <div className="rev-stats">
        {([['Due now', stats.due, stats.due ? 'accent' : ''], ['New', stats.fresh, ''], ['Reviewed today', stats.today, 'good'], ['Remembered', share(stats.retention), '']] as const).map(([label, value, tone]) =>
          <div key={label} data-tone={tone} title={label === 'Remembered' ? 'Share of the last 30 days’ reviews rated Good or Easy' : label === 'New' ? 'Cards you have not been shown yet' : undefined}>
            <small className="eyebrow">{label}</small><strong>{value}</strong></div>)}
      </div>
      <div className="rev-load" role="img" aria-label={`Cards due over the next two weeks: ${stats.load.join(', ')}`}>
        {stats.load.map((n, i) => <div key={i} title={`${i ? `In ${plural(i, 'day')}` : 'Due now'} · ${plural(n, 'card')}`}>
          <span data-today={!i} style={{ height: `${n ? Math.max(12, 100 * n / peak) : 0}%` }} /><small>{i ? i : 'Now'}</small></div>)}
      </div>
    </section>

    <div className="mistake-layout">
      <section className="card pad min-w-0">
        <div className="toolbar"><Filter value={q} set={setQ} placeholder="Search cards" />
          <select aria-label="Deck" value={deck} onChange={e => setDeck(e.target.value)}><option value="">All decks</option>
            {decks.map(entry => <option key={entry.name}>{entry.name}</option>)}</select>
          <Choice label="Show" value={show} options={shows} onChange={setShow} /></div>
        {rows.slice(0, limit).map(card => <button key={card.id} className="card-row" data-paused={!card.revision.on} onClick={() => open({ kind: 'card', id: card.id })}>
          <span className="grow min-w-0"><b className="cut block">{firstLine(card.front)}</b>
            <small className="muted cut block">{[deckOf(card), ...card.topics.slice(0, 2)].join(' · ')}</small></span>
          {card.revision.on && card.revision.history.length > 0 && <Steps revision={card.revision} intervals={s.intervals} />}
          <small className={`rev-due ${isCardDue(card, today) && card.revision.history.length ? 'danger' : 'muted'}`}>
            {!card.revision.on ? 'Paused' : !card.revision.history.length ? card.revision.due <= today ? 'New' : `New · ${dueLabel(card.revision.due, today).toLowerCase()}` : dueLabel(card.revision.due, today)}</small>
          <Pencil />
        </button>)}
        {!rows.length && <Empty icon={Layers} title="No card matches" text="Try another search, deck or filter." />}
        {rows.length > limit && <button className="btn mt-3" onClick={() => setLimit(limit + 100)}>Show more · {rows.length - limit} left</button>}
      </section>

      <aside className="stack">
        <section className="card pad stack"><div><h2>Decks</h2><small className="muted">Study everything that is due, or one deck at a time.</small></div>
          <div>{decks.map(entry => <div key={entry.name} className="rev-row deck-row">
            <span className="grow min-w-0"><b className="cut block">{entry.name}</b>
              <small className="muted">{plural(entry.total, 'card')}{entry.fresh ? ` · ${entry.fresh} new` : ''}</small></span>
            {entry.due > 0 ? <a className="btn small" href={studyLink(entry.name)} aria-label={`Study ${entry.name}`}><CirclePlay />{entry.due} due</a> :
              <small className="muted">Nothing due</small>}
          </div>)}</div>
        </section>
        {offers.length > 0 && <section className="card pad stack"><div><h2>Ready-made cards</h2><small className="muted">Fed in ten a day.</small></div>{ready}</section>}
      </aside>
    </div>
  </div>;
}

// One card at a time. `deck` limits the session to one deck. A card you did not know comes round again before the session ends.
export function CardSession({ deck = '', open }: { deck?: string; open: Open }) {
  const { dsa, change } = useDsa();
  const { today } = useStudy();
  const s = settingsOf(dsa);
  const [queue, setQueue] = useState(() => dueCards(dsa, today).filter(card => !deck || sameDeck(card, deck)).map(card => card.id));
  const [total] = useState(queue.length);
  const [again, setAgain] = useState<string[]>([]);
  const [done, setDone] = useState<Rating[]>([]);
  const [shown, reveal] = useState(false);
  const patterns = useMemo(() => library(dsa), [dsa.patterns]);
  const card = dsa.cards[queue[0]];
  // Already rated in this session: the second look is practice and does not move the schedule again.
  const second = !!card && again.includes(card.id);
  const next = (rest: string[]) => {
    setQueue(rest);
    reveal(false);
    window.scrollTo(0, 0);
  };
  const rate = (rating: Rating) => {
    if (!card || second || !shown || !change(d => { reviewCard(d, card.id, rating, today); })) return;
    setDone([...done, rating]);
    if (rating !== 'Forgot') return next(queue.slice(1));
    setAgain([...again, card.id]);
    next([...queue.slice(1), card.id]);
  };
  const look = (known: boolean) => next(known ? queue.slice(1) : [...queue.slice(1), queue[0]]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.ctrlKey || event.metaKey || event.altKey || target.closest('input, textarea, select, [contenteditable], [role="dialog"], [role="alertdialog"]')) return;
      if (event.key === ' ' && !shown && target.tagName !== 'BUTTON' && target.tagName !== 'A') {
        event.preventDefault();
        reveal(true);
      }
      const index = ['1', '2', '3', '4'].indexOf(event.key);
      if (index < 0 || !shown) return;
      if (!second) rate(ratings[index]);
      else if (index < 2) look(index === 1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  // A card deleted or paused while the session is open drops out of it.
  useEffect(() => {
    if (queue.length && (!card || !card.revision.on)) setQueue(queue.slice(1));
  }, [queue, card]);

  const back = <a className="text-link" href="#dsa/cards"><ArrowLeft />Flashcards</a>;
  if (!queue.length) return <div className="session flash-session">{back}
    <section className="card"><Empty icon={done.length ? PartyPopper : Check} title={done.length ? `Session complete · ${plural(done.length, 'card')}` : deck ? `Nothing is due in ${deck}` : 'No cards are due right now'}
      text={done.length ? ratings.filter(r => done.includes(r)).map(r => `${done.filter(x => x === r).length} ${r.toLowerCase()}`).join(' · ') : 'Come back when the next card is due.'}>
      <a className="btn primary" href="#dsa/cards">Back to flashcards</a></Empty></section>
  </div>;
  if (!card) return null;
  const from = sourceOf(card);
  const link = from?.kind === 'pattern' && patterns.some(entry => entry.key === from.ref) ? { href: `#dsa/patterns/${from.ref}`, text: 'Open the pattern' } :
    from?.kind === 'problem' && dsa.problems[from.ref] ? { href: `#dsa/problems/${from.ref}`, text: 'Open the problem' } :
      from?.kind === 'mistake' && dsa.mistakes[from.ref] ? { href: '#dsa/mistakes', text: 'Open the mistake notebook' } : undefined;
  const at = Math.min(done.length, total);
  return <div className="session flash-session">
    <div className="row spread">{back}<small className="muted">{at < total ? `${at + 1} of ${total}` : `Second look · ${plural(queue.length, 'card')} left`}{deck ? ` · ${deck}` : ''}</small></div>
    <div className="meter session-bar" role="progressbar" aria-label="Session progress" aria-valuenow={Math.round(100 * at / Math.max(1, total))}>
      <span style={{ width: `${100 * at / Math.max(1, total)}%` }} /></div>
    <section className="card pad stack flash" data-shown={shown}>
      <div className="row wrap"><span className="pill pattern">{deckOf(card)}</span>{card.topics.slice(0, 3).map(topic => <span key={topic} className="pill">{topic}</span>)}
        {second && <span className="pill kind">Second look</span>}<span className="grow" />
        <IconButton icon={Pencil} label="Edit this card" onClick={() => open({ kind: 'card', id: card.id })} /></div>
      <div className="flash-face"><small className="eyebrow">Question</small><p className="flash-text">{card.front}</p></div>
      {!shown ? <div className="recall">
        <p className="muted">Answer in your head, or out loud, before you look.</p>
        <button className="btn primary" onClick={() => reveal(true)}><Eye />Show the answer</button>
      </div> : <div className="flash-face revealed"><small className="eyebrow">Answer</small>
        {card.back.trim() && <p className="flash-text">{card.back}</p>}
        {card.code.trim() && <CodeView code={card.code} language={card.language} />}
        {!card.back.trim() && !card.code.trim() && <p className="muted">This card has no answer yet. Edit it to write one.</p>}
        {link && <a className="text-link" href={link.href}>{link.text}<ArrowUpRight /></a>}
      </div>}
      {shown && (second ? <div className="rate-box">
        <small className="eyebrow">Have you got it now?</small>
        <div className="rate-row pair-row"><button data-rating="Forgot" onClick={() => look(false)} title="Key 1"><b>Not yet</b><small>Show it again</small></button>
          <button data-rating="Good" onClick={() => look(true)} title="Key 2"><b>Got it</b><small>Done for today</small></button></div>
        <small className="muted">It is already set to come back tomorrow. This look is practice.</small>
      </div> : <div className="rate-box">
        <small className="eyebrow">How well did you know it?</small>
        <div className="rate-row">{ratings.map((rating, i) => <button key={rating} data-rating={rating} onClick={() => rate(rating)} title={`${about[rating]} · key ${i + 1}`}>
          <b>{rating}</b><small>{gap(nextCardReview(card.revision, rating, today, s.intervals).days)}</small></button>)}</div>
        <small className="muted">Keys 1 to 4 rate; Space shows the answer. A card you forgot comes round again before the session ends.</small>
      </div>)}
    </section>
  </div>;
}

// Writes a card, or edits one. `preset` starts a new card off, for instance from a mistake.
export function CardDialog({ id, preset, close }: { id?: string; preset?: Partial<CardDraft>; close: () => void }) {
  const { dsa, change } = useDsa();
  const { today, notify } = useStudy();
  const existing = id ? dsa.cards[id] : undefined;
  const [card, setCard] = useState<Card>(() => existing ?? { ...blankCard(today), ...preset, topics: [...(preset?.topics ?? [])] });
  const [start, setStart] = useState(() => JSON.stringify(card));
  const [coding, setCoding] = useState(() => !!card.code.trim());
  const [error, setError] = useState('');
  const front = useRef<HTMLTextAreaElement>(null);
  const decks = useMemo(() => deckList(dsa, today).map(deck => deck.name), [dsa.cards, today]);
  const set = (patch: Partial<Card>) => {
    setCard({ ...card, ...patch });
    setError('');
  };
  const save = (another: boolean) => {
    if (!card.front.trim()) return setError('Write the question.');
    if (card.revision.on && !isMatch(card.revision.due, 'yyyy-MM-dd')) return setError('Choose the date of the next review.');
    if (!change(d => { d.cards[card.id] = { ...card, deck: card.deck.trim(), code: coding ? card.code : '', updated: Date.now() }; })) return;
    notify(existing ? 'Card saved' : 'Card added');
    if (!another) return close();
    const next = { ...blankCard(today, card.deck.trim()), topics: [...card.topics], language: card.language };
    setCard(next);
    setStart(JSON.stringify(next));
    setCoding(false);
    front.current?.focus();
  };
  const reviews = card.revision.history.length;
  return <Sheet title={existing ? 'Edit card' : 'New card'} dirty={JSON.stringify(card) !== start} close={close}>{leave =>
    <form className="stack" noValidate onSubmit={e => {
      e.preventDefault();
      save(false);
    }}>
      {error && <p className="error" role="alert">{error}</p>}
      <label>Question<textarea ref={front} required autoFocus={!existing} rows={3} maxLength={20000} placeholder="What does a heap push cost?" value={card.front}
        onChange={e => set({ front: e.target.value })} /></label>
      <label>Answer<textarea rows={4} maxLength={20000} placeholder="Short enough to check yourself against in a few seconds" value={card.back}
        onChange={e => set({ back: e.target.value })} /></label>
      <label className="check"><input type="checkbox" checked={coding} onChange={e => {
        setCoding(e.target.checked);
        if (e.target.checked && !card.language) set({ language: settingsOf(dsa).language });
      }} />The answer includes code</label>
      {coding && <div className="stack"><div className="row pattern-language"><LanguageSelect value={card.language} onChange={language => set({ language })} /></div>
        <CodeEditor value={card.code} language={card.language} label="Answer code" placeholder="A few lines at most…" onChange={code => set({ code })} /></div>}
      <div className="pair"><label>Deck<input maxLength={120} list="card-decks" placeholder="General" value={card.deck} onChange={e => set({ deck: e.target.value })} /></label>
        <TagInput label="Topics" value={card.topics} onChange={topics => set({ topics })} ideas={topicIdeas} placeholder="Graphs, Heap…" /></div>
      <datalist id="card-decks">{decks.map(name => <option key={name} value={name} />)}</datalist>
      {existing && <div className="stack">
        <label className="check"><input type="checkbox" checked={card.revision.on} onChange={e => set({ revision: { ...card.revision, on: e.target.checked, due: card.revision.due || today } })} />Keep this card coming back</label>
        {card.revision.on && <label>Next review<input type="date" required value={card.revision.due} onChange={e => set({ revision: { ...card.revision, due: e.target.value } })} /></label>}
        <small className="muted">{reviews ? `${plural(reviews, 'review')} so far, the last one rated ${card.revision.history.at(-1)!.rating.toLowerCase()}.` : 'Not reviewed yet.'}
          {!card.revision.on && ' A paused card keeps its history and stays out of your sessions.'}</small>
      </div>}
      <footer className="form-foot">
        {existing && <DeleteButton text="Delete" label="Delete this card" onConfirm={() => {
          change(d => { delete d.cards[existing.id]; });
          notify('Card deleted');
          close();
        }} />}
        <span className="grow" /><button type="button" className="btn" onClick={leave}>Cancel</button>
        {!existing && <button type="button" className="btn" onClick={() => save(true)}>Save &amp; add another</button>}
        <button type="submit" className="btn primary">Save card</button>
      </footer>
    </form>}</Sheet>;
}
