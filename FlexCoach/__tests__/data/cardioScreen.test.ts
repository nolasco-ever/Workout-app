import { CardioWindow, cardioArrangement, cardioDoneRows, cardioScreenKind, paceSecPer, ringsScale, speedPerHour } from '../../data/engine/cardioScreen';
import { WATCH_LIVE_STALE_MS, freshWatchLive, parseWatchLive } from '../../data/liveActivity/watchLive';

describe('cardio screen kinds (v1 #10.6)', () => {
  it('shows distance and pace outdoors and on a treadmill, with the map only outdoors', () => {
    expect(cardioScreenKind('0685')).toEqual({ stats: ['distance', 'pace', 'heartRate', 'calories'], behind: 'map', glyph: 'run', scan: false });
    expect(cardioScreenKind('0684')).toEqual({ stats: ['distance', 'pace', 'heartRate', 'calories'], behind: 'graphic', glyph: 'run', scan: true });
  });

  it('shows speed on an outdoor ride, skating included', () => {
    expect(cardioScreenKind('Bicycling').stats).toEqual(['distance', 'speed', 'heartRate', 'calories']);
    expect(cardioScreenKind('Skating').behind).toBe('map');
  });

  it('shows only heart rate and calories on machines that go nowhere, and offers the scan', () => {
    for (const id of ['2138', '2141', '2311', 'Rowing_Stationary', '2142']) {
      expect(cardioScreenKind(id).stats).toEqual(['heartRate', 'calories']);
      expect(cardioScreenKind(id).scan).toBe(true);
    }
    expect(cardioScreenKind('Rowing_Stationary').glyph).toBe('rower');
  });

  it('shows distance on a swim, with no scan', () => {
    expect(cardioScreenKind('x_Swimming')).toEqual({ stats: ['distance', 'heartRate', 'calories'], behind: 'graphic', glyph: 'swim', scan: false });
  });

  it('falls back to general cardio, no console', () => {
    expect(cardioScreenKind('nope')).toEqual({ stats: ['heartRate', 'calories'], behind: 'graphic', glyph: 'cardio', scan: false });
  });
});

describe('pace and speed', () => {
  it('works out pace per mile and per km', () => {
    expect(paceSecPer(1609.344, 600, 'mi')).toBeCloseTo(600);
    expect(paceSecPer(2000, 600, 'km')).toBeCloseTo(300);
  });

  it('works out speed per hour', () => {
    expect(speedPerHour(10000, 1800, 'km')).toBeCloseTo(20);
  });

  it('waits for some distance', () => {
    expect(paceSecPer(null, 60, 'mi')).toBeNull();
    expect(paceSecPer(5, 60, 'mi')).toBeNull();
    expect(speedPerHour(500, 0, 'km')).toBeNull();
  });
});

describe('live numbers from the Watch', () => {
  it('reads what the Watch sends', () => {
    expect(parseWatchLive('set-1:2300.5:146.2:182.7', 1000)).toEqual({ setId: 'set-1', live: { meters: 2300.5, bpm: 146, kcal: 183, at: 1000 } });
  });

  it('reads no distance and no heart rate yet', () => {
    expect(parseWatchLive('s:-1:0:0', 5)).toEqual({ setId: 's', live: { meters: null, bpm: null, kcal: 0, at: 5 } });
  });

  it('rejects anything else', () => {
    expect(parseWatchLive('s:1:2', 0)).toBeNull();
    expect(parseWatchLive(':1:2:3', 0)).toBeNull();
    expect(parseWatchLive('s:x:2:3', 0)).toBeNull();
  });

  it('drops a reading once it is stale', () => {
    const live = { meters: null, bpm: 120, kcal: 10, at: 0 };
    expect(freshWatchLive(live, WATCH_LIVE_STALE_MS)).toBe(live);
    expect(freshWatchLive(live, WATCH_LIVE_STALE_MS + 1)).toBeNull();
  });
});

describe('the cardio done table (v1 #10.7)', () => {
  const MI = 1609.344;
  const treadmill = cardioScreenKind('0684');
  const watch = { kcal: 312, avgBpm: 148, maxBpm: 170 };

  it('shows the treadmill board before a scan', () => {
    const rows = cardioDoneRows(treadmill, { distanceM: 2.58 * MI, durationSec: 1512 }, watch, 'mi');
    expect(rows.map(r => [r.label, r.value])).toEqual([
      ['Distance', '2.58 mi'],
      ['Pace', '9:46 per mi'],
      ['Avg heart rate', '148 bpm'],
      ['Max heart rate', '170 bpm'],
      ['Calories', '312 kcal'],
    ]);
    expect(rows.some(r => r.scanned)).toBe(false);
  });

  it('puts scanned numbers in, with a scanned avg speed after the rest', () => {
    const rows = cardioDoneRows(treadmill, { distanceM: 2.61 * MI, durationSec: 1512, scan: { distanceM: 2.61 * MI, kcal: 330, speedMps: (6.2 * MI) / 3600 } }, watch, 'mi');
    expect(rows.map(r => [r.label, r.value, r.scanned])).toEqual([
      ['Distance', '2.61 mi', 'distance'],
      ['Pace', '9:39 per mi', undefined],
      ['Avg heart rate', '148 bpm', undefined],
      ['Max heart rate', '170 bpm', undefined],
      ['Calories', '330 kcal', 'calories'],
      ['Avg speed', '6.2 mph', 'speed'],
    ]);
  });

  it('leaves out what was not measured', () => {
    expect(cardioDoneRows(cardioScreenKind('2141'), { distanceM: null, durationSec: 600 }, null, 'km')).toEqual([]);
  });
});

describe('old-library cardio picked from the merged list (build 21)', () => {
  it('reads an id with the legacy prefix as its own kind', () => {
    expect(cardioScreenKind('legacy:x_Running_Outdoor')).toEqual(cardioScreenKind('x_Running_Outdoor'));
    expect(cardioScreenKind('legacy:x_Running_Outdoor').behind).toBe('map');
    expect(cardioScreenKind('legacy:Running_Treadmill').stats).toEqual(['distance', 'pace', 'heartRate', 'calories']);
  });
});

describe('cardio arrangement on folding phones (B23-4)', () => {
  const win = (width: number, height: number, extra: Partial<CardioWindow> = {}): CardioWindow => ({ width, height, foldable: true, fold: null, tabletop: false, ...extra });

  it('keeps the phone layout on phones and the Duo closed', () => {
    expect(cardioArrangement(win(402, 874, { foldable: false }))).toEqual({ kind: 'phone' });
    expect(cardioArrangement(win(466, 678))).toEqual({ kind: 'phone' });
  });

  it('puts the closed Duo on its side into tent, but never a phone that does not fold', () => {
    expect(cardioArrangement(win(678, 466))).toEqual({ kind: 'tent' });
    expect(cardioArrangement(win(678, 466, { foldable: false }))).toEqual({ kind: 'phone' });
  });

  it('opens upright as the larger phone layout', () => {
    expect(cardioArrangement(win(669, 951))).toEqual({ kind: 'upright' });
  });

  it('splits sideways at the reported crease, or the middle without one', () => {
    expect(cardioArrangement(win(951, 669, { fold: { axis: 'vertical', x: 468, y: 0, width: 14, height: 669 } }))).toEqual({ kind: 'sideways', split: 468, gap: 14 });
    expect(cardioArrangement(win(1000, 700, { foldable: false }))).toEqual({ kind: 'sideways', split: 480, gap: 40 });
    // A half-read crease far from the middle is not laid out to.
    expect(cardioArrangement(win(951, 669, { fold: { axis: 'vertical', x: 100, y: 0, width: 14, height: 669 } }))).toEqual({ kind: 'sideways', split: 455.5, gap: 40 });
  });

  it('stands half folded as flex, split at the fold', () => {
    expect(cardioArrangement(win(669, 951, { tabletop: true, fold: { axis: 'horizontal', x: 0, y: 468, width: 669, height: 14 } }))).toEqual({ kind: 'flex', split: 468, gap: 14 });
  });

  it('fits the rings into the room they have', () => {
    expect(ringsScale(400)).toBe(1);
    expect(ringsScale(272)).toBeCloseTo(0.8);
    expect(ringsScale(500, 1.15)).toBe(1.15);
    expect(ringsScale(100)).toBe(0.55);
  });
});
