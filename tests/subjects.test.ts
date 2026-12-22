import assert from 'node:assert/strict';
import test from 'node:test';
import { check, emptyDsa, exportDsa, fromRows, parseDsa, toRows } from '../lib/dsa';
import { blank, newLesson, plans, schedule, schema, type Task } from '../lib/study';
import {
  blankSubject, byTerm, daysLeft, detachSubject, examLabel, parseSyllabus, planSubject, planned, subjectProgress, subjectSchema, syllabusText,
  tickUnit, unitCount, unitDone, upcomingExams, type Subject, type Unit,
} from '../lib/subjects';

const unit = (id: string, title: string, topics: [string, boolean][] = [], patch: Partial<Unit> = {}): Unit =>
  ({ id, title, topics: topics.map(([name, done]) => ({ title: name, done })), done: false, confidence: 0, ...patch });
const subject = (patch: Partial<Subject> = {}): Subject => ({ ...blankSubject('#3f5e8c', 1000), id: 'se', name: 'Software Engineering', ...patch });
const task = (patch: Partial<Task>): Task => ({
  id: 'manual', title: 'Read', type: 'Study', date: '2026-01-05', time: '', minutes: 30, done: false, missed: false, lesson: '', start: 0, end: 0,
  generated: false, ...patch,
});
const shape = (units: Unit[]) => units.map(u => [u.title, u.topics.map(t => t.title)]);

test('a printed syllabus is cut into units at its unit headings, and its paragraphs into topics', () => {
  const units = parseSyllabus(`BCA 301: Software Engineering
Course objectives: to understand the software life cycle.

UNIT I
Introduction to Software Engineering: The evolving role of software, software crisis, software myths, software engineering as a layered technology. Process models: waterfall, incremental, spiral and agile.

UNIT – II
Requirements Engineering
Functional and non-functional requirements, feasibility study, elicitation, analysis, the software requirements specification (SRS) document, validation and management.

Unit 3: Design: cohesion, coupling, architectural design, object-oriented design with UML diagrams, user interface design and the golden rules.
MODULE-IV Testing
Black box testing
White box testing, basis path testing`);
  assert.deepEqual(shape(units), [
    ['UNIT I: Introduction to Software Engineering', ['The evolving role of software', 'software crisis', 'software myths',
      'software engineering as a layered technology', 'Process models: waterfall', 'incremental', 'spiral and agile']],
    ['UNIT – II: Requirements Engineering', ['Functional and non-functional requirements', 'feasibility study', 'elicitation', 'analysis',
      'the software requirements specification (SRS) document', 'validation and management']],
    ['Unit 3: Design', ['cohesion', 'coupling', 'architectural design', 'object-oriented design with UML diagrams', 'user interface design and the golden rules']],
    ['MODULE-IV Testing', ['Black box testing', 'White box testing, basis path testing']],
  ], 'what stands above the first unit is left out, and a short line someone typed stays one topic');
  assert.ok(units.every(u => u.id && !u.done && u.confidence === 0 && u.topics.every(t => !t.done)));
  assert.equal(new Set(units.map(u => u.id)).size, 4);
});

test('a syllabus typed by hand is read by its dashes, its empty lines, or line by line', () => {
  assert.deepEqual(shape(parseSyllabus('Unit A\n- one\n• two\nUnit B\n* three, four and five')), [['Unit A', ['one', 'two']], ['Unit B', ['three, four and five']]],
    'with dashes, every other line is a unit, also one that looks like a heading');
  assert.deepEqual(shape(parseSyllabus('Arrays and strings\nTwo pointers\nSliding window\n\n\nTrees\nTraversals')),
    [['Arrays and strings', ['Two pointers', 'Sliding window']], ['Trees', ['Traversals']]], 'empty lines separate units');
  assert.deepEqual(shape(parseSyllabus('Maths\n  Physics  \n\u200bChemistry:')), [['Maths', []], ['Physics', []], ['Chemistry', []]], 'plain lines are units');
  assert.deepEqual(shape(parseSyllabus('- loose topic\n- another')), [['Topics', ['loose topic', 'another']]]);
  assert.deepEqual(parseSyllabus('  \n\n'), []);
  assert.deepEqual(shape(parseSyllabus('Unit 1\n- same\n- Same \n- other')), [['Unit 1', ['same', 'other']]], 'a topic is listed once');
});

test('editing the syllabus keeps ticks, ratings and ids, and writing it back reads the same', () => {
  const before = [
    unit('u1', 'Unit 1: Intro', [['Software crisis', true], ['Life cycle', false]], { confidence: 4 }),
    unit('u2', 'Unit 2: Design', [['Coupling', true]], { confidence: 2 }),
    unit('u3', 'Lab work', [], { done: true }),
  ];
  assert.deepEqual(parseSyllabus(syllabusText(before), before), before, 'unchanged text gives the same units');
  assert.equal(syllabusText(before), 'Unit 1: Intro\n- Software crisis\n- Life cycle\n\nUnit 2: Design\n- Coupling\n\nLab work');

  const known = (u: Unit) => ['u1', 'u2', 'u3'].includes(u.id) ? u.id : 'new';
  const edited = parseSyllabus('Unit 2: Design\n- Coupling\n- Cohesion\n\nUnit 1: Introduction\n- software crisis\n\nLab work\n\nViva', before);
  assert.deepEqual(edited.map(u => [known(u), u.title, u.confidence, u.done, u.topics.map(t => [t.title, t.done])]), [
    ['u2', 'Unit 2: Design', 2, false, [['Coupling', true], ['Cohesion', false]]],
    ['u1', 'Unit 1: Introduction', 4, false, [['software crisis', true]]],
    ['u3', 'Lab work', 0, true, []],
    ['new', 'Viva', 0, false, []],
  ], 'a unit is recognised by its name wherever it moved, and a renamed one by the start of its name');
  const renamed = parseSyllabus('Getting started\n- Software crisis\n- Life cycle\n- Myths\n\nPractical sessions', before);
  assert.deepEqual(renamed.map(u => [known(u), u.confidence, u.done, u.topics.map(t => t.done)]), [['u1', 4, false, [true, false, false]], ['new', 0, false, []]],
    'or by the topics it kept; a unit with nothing in common starts afresh');
});

test('progress counts topics, or whole units where a unit has none', () => {
  const s = subject({ units: [
    unit('u1', 'One', [['a', true], ['b', true]], { confidence: 5 }),
    unit('u2', 'Two', [['c', true], ['d', false], ['e', false]], { confidence: 2 }),
    unit('u3', 'Three'),
  ] });
  assert.deepEqual([unitCount(s.units[0]), unitCount(s.units[1]), unitCount(s.units[2])], [{ done: 2, total: 2 }, { done: 1, total: 3 }, { done: 0, total: 1 }]);
  assert.deepEqual(s.units.map(unitDone), [true, false, false]);
  const p = subjectProgress(s);
  assert.deepEqual([p.done, p.total, p.percent, p.units, p.next?.id, p.confidence, p.unit], [3, 6, 50, 1, 'u2', 3.5, 'topics']);
  tickUnit(s.units[1], true);
  tickUnit(s.units[2], true);
  assert.deepEqual([subjectProgress(s).percent, subjectProgress(s).next], [100, undefined]);
  tickUnit(s.units[1], false);
  assert.deepEqual(unitCount(s.units[1]), { done: 0, total: 3 });
  assert.deepEqual([subjectProgress(subject()).percent, subjectProgress(subject()).confidence, subjectProgress(subject({ units: [unit('u', 'Only')] })).unit], [0, 0, 'units']);
});

test('exams are counted in days, listed soonest first, and subjects are grouped by term', () => {
  const today = '2026-01-05';
  assert.deepEqual(['2026-01-05', '2026-01-06', '2026-01-23', '2026-01-01', ''].map(exam => [daysLeft(exam, today), examLabel(exam, today)]),
    [[0, 'Exam today'], [1, 'Exam tomorrow'], [18, 'Exam in 18 days'], [-4, 'Exam over'], [null, '']]);
  const all = [
    subject({ id: 'a', name: 'Maths', exam: '2026-01-20', term: 'Semester 3', created: 3 }),
    subject({ id: 'b', name: 'DBMS', exam: '2026-01-09', term: 'Semester 3', created: 4 }),
    subject({ id: 'c', name: 'Old', exam: '2026-01-02', term: 'Semester 2', created: 1 }),
    subject({ id: 'd', name: 'Far', exam: '2026-03-30', term: '', created: 9 }),
    subject({ id: 'e', name: 'Shelved', exam: '2026-01-07', term: 'Semester 2', created: 2, archived: true }),
    subject({ id: 'f', name: 'No date', term: 'Semester 4', created: 5 }),
  ];
  assert.deepEqual(upcomingExams(all, today).map(s => s.id), ['b', 'a'], 'past, far-off and archived exams are left out');
  assert.deepEqual(upcomingExams(all, today, 100).map(s => s.id), ['b', 'a', 'd']);
  assert.deepEqual(byTerm(all).map(group => [group.term, group.subjects.map(s => s.id)]),
    [['Semester 4', ['f']], ['Semester 3', ['a', 'b']], ['Semester 2', ['c', 'e']], ['', ['d']]], 'the newest term first, and subjects without a term last');
});

test('planning for an exam spreads what is left over the study days and keeps the last days for revision', () => {
  const s = subject({ units: [
    unit('u1', 'Unit 1', [['a', true], ['b', false], ['c', false]]),
    unit('u2', 'Unit 2', [['d', false], ['e', false], ['f', false], ['g', false]]),
  ] });
  const week = { from: '2026-01-05', through: '2026-01-10', minutes: 45, weekdays: [0, 1, 2, 3, 4, 5, 6], revision: 2, time: '19:00' };
  const result = planSubject(s, [], week);
  assert.deepEqual(result.tasks.map(t => [t.date, t.type, t.title, t.unit]), [
    ['2026-01-05', 'Study', 'Unit 1 · b', 'u1'],
    ['2026-01-06', 'Study', 'Unit 1 · c + 1 more', 'u1'],
    ['2026-01-07', 'Study', 'Unit 2 · e', 'u2'],
    ['2026-01-08', 'Study', 'Unit 2 · f + 1 more', 'u2'],
    ['2026-01-09', 'Revision', 'Revise Software Engineering', undefined],
    ['2026-01-10', 'Revision', 'Revise Software Engineering', undefined],
  ], 'a ticked topic is not planned again');
  assert.ok(result.tasks.every(t => t.subject === 'se' && t.generated && t.minutes === 45 && t.time === '19:00' && !t.done && !t.missed && !t.lesson));
  assert.deepEqual([result.slots, result.study, result.revision, result.left, result.share], [6, 4, 2, 6, 2]);
  assert.equal(new Set(result.tasks.map(t => t.id)).size, 6);
  assert.equal(schema.shape.tasks.safeParse(result.tasks).success, true, 'the blocks are valid planner tasks');

  const roomy = planSubject(subject({ units: [unit('u1', 'Unit 1'), unit('u2', 'Unit 2'), unit('u3', 'Unit 3', [], { done: true })] }), [],
    { ...week, through: '2026-01-18', weekdays: [1, 3, 5], revision: 0, time: '' });
  assert.deepEqual(roomy.tasks.map(t => [t.date, t.title, t.time]), [['2026-01-05', 'Unit 1', ''], ['2026-01-12', 'Unit 2', '']],
    'with more days than work the blocks are spaced out, on the chosen weekdays only');
  assert.deepEqual([roomy.slots, roomy.study, roomy.revision], [6, 2, 0]);

  const tight = planSubject(s, [], { ...week, through: '2026-01-06', revision: 5 });
  assert.deepEqual(tight.tasks.map(t => [t.date, t.type]), [['2026-01-05', 'Study'], ['2026-01-06', 'Revision']], 'one day always stays for studying');
  assert.match(tight.tasks[0].title, /^Unit 1 · b \+ 5 more$/);
  const done = planSubject(subject({ units: [unit('u1', 'Unit 1', [['a', true]])] }), [], { ...week, revision: 9 });
  assert.deepEqual(done.tasks.map(t => t.type), Array(6).fill('Revision'), 'with the syllabus finished every day can be revision');
  for (const bad of [{ through: '2026-01-04' }, { minutes: 0 }, { weekdays: [] }, { from: '2025-01-05', through: '2026-06-30' }]) {
    assert.deepEqual(planSubject(s, [], { ...week, ...bad }).tasks, [], JSON.stringify(bad));
  }
});

test('a new plan replaces the waiting blocks of the earlier one, and deleting a subject keeps what was done', () => {
  const data = blank('Tester');
  data.tasks.push(
    task({ id: 'waiting', subject: 'se', generated: true }),
    task({ id: 'done', subject: 'se', generated: true, done: true }),
    task({ id: 'skipped', subject: 'se', generated: true, missed: true, unit: 'u1' }),
    task({ id: 'own', subject: 'se', unit: 'u1' }),
    task({ id: 'other', subject: 'dbms', generated: true }),
    task({ id: 'plain' }),
  );
  assert.deepEqual(planned(data.tasks, 'se').map(t => t.id), ['waiting']);
  assert.deepEqual(planSubject(subject(), data.tasks, { from: '2026-01-05', through: '2026-01-06', minutes: 30, weekdays: [1, 2], revision: 0, time: '' }).replacing, ['waiting']);
  assert.equal(detachSubject(data, 'se'), 1);
  assert.deepEqual(data.tasks.map(t => [t.id, t.subject, t.unit]), [['done', undefined, undefined], ['skipped', undefined, undefined],
    ['own', undefined, undefined], ['other', 'dbms', undefined], ['plain', undefined, undefined]]);
  assert.equal(schema.safeParse(data).success, true);
  assert.equal(JSON.stringify(data.tasks[0]).includes('subject'), false, 'an unlinked task carries no empty link');
});

test('course plans leave subject blocks alone, and tasks saved before subjects existed still load', () => {
  const data = blank('Tester');
  data.courses.push({ id: 'course', name: 'Algorithms', creator: '', category: '', color: '#5355de', archived: false, current: '', touched: 0, playlist: '',
    lessons: [{ ...newLesson({ video: 'abcdefghij0', title: 'Lesson 1', seconds: 1200 }), id: 'l0' }] });
  data.tasks.push(
    task({ id: 'subject-revision', subject: 'algo', generated: true, type: 'Revision', title: 'Revise Algorithms', date: '2026-01-07' }),
    task({ id: 'course-revision', generated: true, type: 'Revision', title: 'Revise Algorithms', date: '2026-01-08' }),
  );
  assert.deepEqual(plans(data).map(p => p.blocks), [1], 'a subject that shares a course name is not counted in the course plan');
  const result = schedule(data, { courses: ['course'], from: '2026-01-05', through: '2026-01-10', minutes: 60, weekdays: [0, 1, 2, 3, 4, 5, 6], start: '09:00', speed: 1, revision: 1 });
  assert.deepEqual(result.replacing, ['course-revision']);
  const old = { ...task({}) } as Record<string, unknown>;
  delete old.subject;
  delete old.unit;
  assert.deepEqual(schema.shape.tasks.parse([old])[0], task({}));
});

test('a subject is one stored record, travels in the backup, and older backups still load', () => {
  const s = subject({ exam: '2026-01-23', code: 'BCA-301', term: 'Semester 3', units: [unit('u1', 'Unit 1', [['a', true]], { confidence: 3 })] });
  const store = { ...emptyDsa(), subjects: { [s.id]: s } };
  assert.deepEqual(toRows(store), [{ kind: 'subject', id: 'se', data: s }]);
  assert.deepEqual(fromRows(toRows(store)), { dsa: store, skipped: 0 });
  assert.equal(check(emptyDsa(), store).error, undefined);
  assert.match(check(emptyDsa(), { ...emptyDsa(), subjects: { se: { ...s, name: ' ' } } }).error ?? '', /name/);
  assert.match(check(emptyDsa(), { ...emptyDsa(), subjects: { se: { ...s, exam: 'soon' } } }).error ?? '', /exam/);
  assert.deepEqual(parseDsa(exportDsa(store)).subjects, { se: s });
  const older = exportDsa(emptyDsa()) as Record<string, unknown>;
  delete older.subjects;
  assert.deepEqual(parseDsa(older).subjects, {});
  assert.deepEqual(subjectSchema.parse({ id: 'x', name: 'Maths', color: '#3f5e8c', created: 1 }),
    { id: 'x', name: 'Maths', code: '', term: '', color: '#3f5e8c', exam: '', units: [], archived: false, created: 1 });
});
