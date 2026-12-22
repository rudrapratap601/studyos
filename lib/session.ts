// A finished study session, kept as one record: how long it was meant to be, what its steps were and how long each took.
import { z } from 'zod';
import { count, date, key } from './study';

export const stepKinds = ['reviews', 'cards', 'task', 'course', 'subject', 'practice', 'free', 'break'] as const;
export type StepKind = (typeof stepKinds)[number];
export const sessionSchema = z.object({
  id: key, date, started: count,
  // The length that was asked for in minutes, and the seconds actually spent in the study steps (breaks left out).
  minutes: z.number().int().min(1).max(1440), seconds: count,
  // `done` is false for a step that was skipped or cut short by ending the session.
  steps: z.array(z.object({ kind: z.enum(stepKinds), title: z.string().max(300), minutes: z.number().int().min(0).max(1440), seconds: count,
    done: z.boolean() })).max(30),
  note: z.string().max(1000).default(''),
});
export type Session = z.infer<typeof sessionSchema>;
