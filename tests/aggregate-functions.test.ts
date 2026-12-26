import { isFunctionAvailable } from '../src/expressions/function-call-expression';
import { XPathLexer } from '../src/lexer';
import { XPath20Parser } from '../src/parser';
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

describe('Text in aggregate functions', () => {
    const evaluate = (expression: string, context: any = { xpathVersion: '2.0' }) =>
        new XPath20Parser().parse(new XPathLexer('2.0').scan(expression)).evaluate({
            ...context,
            variables: { n: [{ nodeType: 3, nodeName: '#text', nodeValue: 'x' }] },
        });

    it.each([
        ["sum((1, 'x'))", 'FORG0006'],
        ["avg(('1', 'x'))", 'FORG0006'],
        ["max((1, 'x'))", 'FORG0006'],
        ["min(('x', 1))", 'FORG0006'],
        ['sum($n)', 'FORG0001'],
        ['fn:sum($n)', 'FORG0001'],
        ['avg($n)', 'FORG0001'],
        ['max($n)', 'FORG0001'],
        ['min($n)', 'FORG0001'],
    ])('%s fails with %s', (expression, code) => {
        expect(() => evaluate(expression)).toThrow(expect.objectContaining({ code }));
    });

    it.each([
        ["max(('b', 'x', 'a'))", 'x'],
        ["min(('b', 'x', 'a'))", 'a'],
        ["sum((1, 'NaN'))", NaN],
    ])('%s is %s', (expression, expected) => {
        expect(evaluate(expression)).toEqual(expected);
    });

    it('is NaN in XPath 1.0', () => {
        expect(evaluate('sum($n)', { xpathVersion: '1.0' })).toBeNaN();
        expect(evaluate('avg($n)', { xpathVersion: '1.0' })).toBeNaN();
    });
});

describe('isFunctionAvailable()', () => {
    it.each([
        ['max', undefined, true],
        ['fn:max', 2, true],
        ['max', 3, false],
        ['concat', 20, true],
        ['true', 1, false],
        ['Q{http://www.w3.org/2005/xpath-functions}max', 1, true],
        ['Q{http://www.w3.org/2005/xpath-functions/math}pi', 0, true],
        ['Q{urn:x}max', undefined, false],
        ['map:get', 2, true],
        ['xs:date', 1, true],
        ['current-group', 0, true],
        ['nope', undefined, false],
        ['constructor', undefined, false],
    ])('%s with %s arguments is %s', (name, arity, expected) => {
        expect(isFunctionAvailable(name, arity)).toBe(expected);
    });
});
