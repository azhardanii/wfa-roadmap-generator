import { describe, it, expect } from 'vitest';
import { desiredEvents, diffEvents, eventIdFor, habitRecurrence, calendarFingerprint } from './gcalEvents.js';
import { normalizeHabit } from '../services/habits.js';
import { buildCalendarEvents, addDays } from '../services/timeframe.js';

const roadmap = (over = {}) => ({
  id: 'rm-1',
  type: 'roadmap',
  title: 'Belajar gitar',
  createdAt: '2027-01-01T00:00:00Z',
  timeframe: { preset: 'custom', start: '2027-01-04', end: '2027-01-10', days: 7 },
  steps: [
    {
      id: 's1',
      title: 'Dasar',
      plannedStart: '2027-01-04',
      plannedEnd: '2027-01-10',
      tasks: [
        { id: 't1', text: 'Hafal kunci C', plannedStart: '2027-01-04', plannedEnd: '2027-01-05' },
        { id: 't2', text: 'Latihan genjreng', plannedStart: '2027-01-06', plannedEnd: '2027-01-10', completed: true }
      ]
    }
  ],
  ...over
});

const habit = (over = {}) => ({ id: 'habit-1', type: 'habit', title: 'Lari', unit: 'km', amount: 5, start: '2027-01-04', end: '2027-01-31', schedule: { kind: 'daily' }, log: {}, ...over });

describe('eventIdFor', () => {
  it('is stable and uses only base32hex characters', () => {
    const id = eventIdFor('task:rm-1:s1:t1');
    expect(id).toBe(eventIdFor('task:rm-1:s1:t1'));
    expect(id).toMatch(/^[0-9a-v]{5,1024}$/);
    expect(eventIdFor('task:rm-1:s1:t2')).not.toBe(id);
  });
});

describe('desiredEvents', () => {
  it('maps tasks to all-day events with an exclusive end date and a done mark', () => {
    const list = desiredEvents([roadmap()], { today: '2027-01-04', appUrl: 'https://ara.test' });
    expect(list).toHaveLength(2);
    const [a, b] = list;
    const ara = buildCalendarEvents([roadmap()], '2027-01-04').events[0];
    expect(a.body.start).toEqual({ date: ara.start });
    expect(a.body.end).toEqual({ date: addDays(ara.end, 1) });
    expect(a.body.summary).toBe('Hafal kunci C');
    expect(a.body.description).toContain('https://ara.test/?open=rm-1');
    expect(b.body.summary).toBe('✓ Latihan genjreng');
    expect(b.body.colorId).toBe('8');
    expect(a.body.extendedProperties.private.araKey).toBe('task:rm-1:s1:t1');
  });

  it('skips undated roadmaps, vision items and deleted items', () => {
    const list = desiredEvents([roadmap({ id: 'rm-2', timeframe: null }), { id: 'v1', type: 'vision' }, roadmap({ id: 'rm-3', deleted: true })], { today: '2027-01-04' });
    expect(list).toHaveLength(0);
  });

  it('changes the hash only when the content changes', () => {
    const one = desiredEvents([roadmap()], { today: '2027-01-04' });
    const same = desiredEvents([roadmap()], { today: '2027-01-09' });
    expect(calendarFingerprint(one)).toBe(calendarFingerprint(same));
    const edited = roadmap();
    edited.steps[0].tasks[0].text = 'Hafal kunci G';
    expect(desiredEvents([edited], { today: '2027-01-04' })[0].hash).not.toBe(one[0].hash);
  });

  it('turns a habit into one recurring event', () => {
    const [ev] = desiredEvents([habit()], { today: '2027-01-04' });
    expect(ev.key).toBe('habit:habit-1');
    expect(ev.body.summary).toBe('Lari · 5 km');
    expect(ev.body.recurrence).toEqual(['RRULE:FREQ=DAILY;UNTIL=20270131']);
  });
});

describe('habitRecurrence', () => {
  it('uses BYDAY for weekly habits and excludes paused days', () => {
    const h = normalizeHabit(habit({ schedule: { kind: 'weekly', weekdays: [1, 3] }, pauses: [{ from: '2027-01-11', to: '2027-01-13' }] }), '2027-01-04');
    const rec = habitRecurrence(h);
    expect(rec.first).toBe('2027-01-04');
    expect(rec.recurrence[0]).toBe('RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20270127');
    expect(rec.recurrence[1]).toBe('EXDATE;VALUE=DATE:20270111,20270113');
  });

  it('lists the dates for a monthly habit on the 31st so short months still get a session', () => {
    const h = normalizeHabit(habit({ start: '2027-01-01', end: '2027-04-30', schedule: { kind: 'monthly', monthDays: [31] } }), '2027-01-01');
    const rec = habitRecurrence(h);
    expect(rec.first).toBe('2027-01-31');
    expect(rec.recurrence).toEqual(['RDATE;VALUE=DATE:20270228,20270331,20270430']);
  });

  it('stops at the pause start and returns nothing when no session is left', () => {
    const h = normalizeHabit(habit({ pausedFrom: '2027-01-10' }), '2027-01-04');
    expect(habitRecurrence(h).recurrence[0]).toBe('RRULE:FREQ=DAILY;UNTIL=20270109');
    expect(habitRecurrence(normalizeHabit(habit({ pausedFrom: '2027-01-04' }), '2027-01-04'))).toBeNull();
  });
});

describe('diffEvents', () => {
  it('inserts, updates and deletes only ARA events', () => {
    const want = desiredEvents([roadmap()], { today: '2027-01-04' });
    const existing = [
      { id: want[0].id, extendedProperties: { private: { araKey: want[0].key, araHash: want[0].hash } } },
      { id: want[1].id, extendedProperties: { private: { araKey: want[1].key, araHash: 'old' } } },
      { id: 'aragone', extendedProperties: { private: { araKey: 'task:x', araHash: 'h' } } },
      { id: 'mine', summary: 'Acara pribadi' }
    ];
    const d = diffEvents(want, existing);
    expect(d.insert).toHaveLength(0);
    expect(d.update.map((e) => e.id)).toEqual([want[1].id]);
    expect(d.remove).toEqual(['aragone']);
  });
});
