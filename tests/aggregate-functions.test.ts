import { deepEqual, distinctValues, indexOf, sum } from '../src/functions/sequence-functions';
import { avg, min, max } from '../src/functions/numeric-functions';
import { castAs } from '../src/types';

describe('Aggregate Functions (Phase 9.2)', () => {
    it('sum: empty -> 0', () => {
        expect(sum([])).toBe(0);
        expect(sum(null as any)).toBe(0);
    });

    it('sum: numbers', () => {
        expect(sum([1, 2, 3])).toBe(6);
        expect(sum([1, '2', true])).toBe(4);
    });

    it('sum: NaN propagation', () => {
        expect(Number.isNaN(sum([1, NaN]))).toBe(true);
    });

    it('avg: empty -> null', () => {
        expect(avg([])).toBeNull();
    });

    it('avg: numbers', () => {
        expect(avg([1, 2, 3])).toBe(2);
        expect(avg([1, '3'])).toBe(2);
    });

    it('min/max: numeric', () => {
        expect(min([3, 1, 2])).toBe(1);
        expect(max([3, 1, 2])).toBe(3);
    });

    it('min/max: strings default collation (codepoint)', () => {
        expect(min(['b', 'a', 'c'])).toBe('a');
        expect(max(['b', 'a', 'c'])).toBe('c');
    });

    it('min/max: strings with collation param', () => {
        const coll = 'http://www.w3.org/2005/xpath-functions/collation/codepoint';
        expect(min(['b', 'a', 'c'], coll)).toBe('a');
        expect(max(['b', 'a', 'c'], coll)).toBe('c');
    });
});

describe('Aggregate functions on dates and durations', () => {
    const dates = ['2024-05-02', '2024-05-03', '2024-05-01'].map((value) => castAs(value, 'date'));
    const durations = ['PT1H', 'PT3H', 'PT2H'].map((value) => castAs(value, 'dayTimeDuration'));

    it('gives a value of the same type', () => {
        expect(String(max(dates))).toBe('2024-05-03');
        expect(String(min(dates))).toBe('2024-05-01');
        expect(String(max(durations))).toBe('PT3H');
        expect(String(sum(durations))).toBe('PT6H');
        expect(String(avg(durations))).toBe('PT2H');
    });

    it('compares times and dates with time zones by instant', () => {
        const values = ['10:00:00Z', '14:00:00+05:30'].map((value) => castAs(value, 'time'));
        expect(String(max(values))).toBe('10:00:00Z');
    });

    it('rejects types that do not go together or have no order', () => {
        expect(() => sum(dates)).toThrow('FORG0006');
        expect(() => max([dates[0], 1])).toThrow('xs:date and number');
        expect(() => min([castAs('P1D', 'duration')])).toThrow('xs:duration');
    });

    it('finds equal values', () => {
        const values = ['PT1H', 'PT60M', 'PT2H'].map((value) => castAs(value, 'duration'));
        expect(distinctValues([...values, 'PT1H']).map(String)).toEqual(['PT1H', 'PT2H', 'PT1H']);
        expect(indexOf(values, castAs('PT60M', 'duration'))).toEqual([1, 2]);
        expect(deepEqual([values[0]], [values[1]])).toBe(true);
        expect(deepEqual([values[0]], ['PT1H'])).toBe(false);
    });

    it('works with booleans and numbers that are not numbers', () => {
        expect(max([true, false])).toBe(true);
        expect(min([true, false])).toBe(false);
        expect(max([1, NaN])).toBeNaN();
    });
});
