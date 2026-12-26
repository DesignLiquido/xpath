import { XPathLexer } from '../src/lexer';
import { XPath31Parser } from '../src/parser';
/**
 * Core function category smoke tests (Phase 9.1)
 */

import {
    upperCase,
    lowerCase,
    endsWith,
    matches,
    replace,
    tokenize,
    normalizeUnicode,
    codepointsToString,
    stringToCodepoints,
    abs,
    roundHalfToEven,
    avg,
    min,
    max,
    empty,
    exists,
    head,
    tail,
    reverse,
    subsequence,
    distinctValues,
    indexOf,
    currentDateTime,
    currentDate,
    currentTime,
    implicitTimezone,
    nodeName,
    name,
    localName,
    namespaceUri,
    QName,
    resolveQName,
    prefixFromQName,
    localNameFromQName,
    namespaceUriFromQName,
    inScopePrefixes,
    resolveUri,
    encodeForUri,
    iriToUri,
    escapeHtmlUri,
    booleanFn,
    notFn,
    trueFn,
    falseFn,
} from '../src/functions';
import { createContext } from '../src/context';

const sampleElement = {
    nodeType: 1,
    nodeName: 'ns:elem',
    localName: 'elem',
    namespaceUri: 'http://example.com/ns',
    textContent: 'hello',
    parentNode: null,
    attributes: [
        { name: 'xmlns:ns', value: 'http://example.com/ns' },
        { name: 'xml:lang', value: 'en-US' },
    ],
    getAttribute(name: string) {
        const attr = (this.attributes as any[]).find((a) => a.name === name);
        return attr ? attr.value : null;
    },
    childNodes: [],
} as any;

const context = createContext(sampleElement as any, {
    currentDateTime: new Date('2024-01-01T12:34:56Z'),
    implicitTimezone: '+00:00',
    baseUri: 'http://example.com/base/',
});

describe('Core function smoke tests (Phase 9.1)', () => {
    it('string functions', () => {
        expect(upperCase('abc')).toBe('ABC');
        expect(lowerCase('ABC')).toBe('abc');
        expect(endsWith('hello', 'lo')).toBe(true);
        expect(matches('abc', 'a.c')).toBe(true);
        expect(replace('abc', 'b', 'd')).toBe('adc');
        expect(tokenize('a b c', ' ')).toEqual(['a', 'b', 'c']);
        expect(normalizeUnicode('á', 'NFD')).toBe('á');
        expect(codepointsToString([97, 98, 99])).toBe('abc');
        expect(stringToCodepoints('abc')).toEqual([97, 98, 99]);
    });

    it('numeric functions', () => {
        expect(abs(-5)).toBe(5);
        expect(roundHalfToEven(2.5)).toBe(2);
        expect(roundHalfToEven(3.5)).toBe(4);
        expect(avg([1, 2, 3])).toBe(2);
        expect(min([3, 1, 2])).toBe(1);
        expect(max([3, 1, 2])).toBe(3);
    });

    it('sequence functions', () => {
        expect(empty([])).toBe(true);
        expect(exists([1])).toBe(true);
        expect(head([1, 2, 3])).toBe(1);
        expect(tail([1, 2, 3])).toEqual([2, 3]);
        expect(reverse([1, 2, 3])).toEqual([3, 2, 1]);
        expect(subsequence([1, 2, 3, 4, 5], 2, 2)).toEqual([2, 3]);
        expect(distinctValues([1, 1, 2, '2'])).toEqual([1, 2, '2']);
        expect(indexOf([1, 2, 3, 2], 2)).toEqual([2, 4]);
    });

    it('datetime functions', () => {
        expect(currentDateTime(context)).toBe('2024-01-01T12:34:56Z');
        expect(currentDate(context)).toBe('2024-01-01Z');
        expect(currentTime(context)).toBe('12:34:56Z');
        expect(implicitTimezone(context)).toBe('PT0S');
    });

    it('node functions', () => {
        expect(String(nodeName(sampleElement, context))).toBe('ns:elem');
        expect(name(sampleElement, context)).toBe('ns:elem');
        expect(localName(sampleElement, context)).toBe('elem');
        expect(namespaceUri(sampleElement, context)).toBe('http://example.com/ns');
    });

    it('QName functions', () => {
        const expected = { namespaceURI: 'http://example.com/ns', prefix: 'ns', localName: 'elem' };
        expect(QName('http://example.com/ns', 'ns:elem')).toMatchObject(expected);
        expect(resolveQName('ns:elem', sampleElement)).toMatchObject(expected);
        expect(prefixFromQName('ns:elem')).toBe('ns');
        expect(localNameFromQName('ns:elem')).toBe('elem');
        expect(namespaceUriFromQName('{http://example.com/ns}ns:elem')).toBe(
            'http://example.com/ns'
        );
        expect(inScopePrefixes(sampleElement)).toContain('ns');
    });

    it('URI functions', () => {
        expect(resolveUri('path', undefined, context)).toBe('http://example.com/base/path');
        expect(encodeForUri('a b')).toBe('a%20b');
        expect(iriToUri('https://exámple.com/ñ')).toBe('https://ex%C3%A1mple.com/%C3%B1');
        expect(escapeHtmlUri('https://example.com/a b')).toBe('https://example.com/a%20b');
    });

    it('Boolean functions', () => {
        expect(booleanFn(1)).toBe(true);
        expect(booleanFn(0)).toBe(false);
        expect(notFn(1)).toBe(false);
        expect(trueFn()).toBe(true);
        expect(falseFn()).toBe(false);
    });
});

describe('functions called from expressions', () => {
    const evaluate = (expression: string, ctx: any = {}) =>
        new XPath31Parser().parse(new XPathLexer('3.1').scan(expression)).evaluate(ctx);
    const text = (value: string): any => ({ nodeType: 3, nodeName: '#text', nodeValue: value });
    const attribute = (name: string, value: string, namespaceUri = ''): any => ({
        nodeType: 2,
        nodeName: name,
        localName: name.split(':').pop(),
        namespaceUri,
        nodeValue: value,
    });
    const element = (name: string, attributes: any[], childNodes: any[], namespaceUri = ''): any => ({
        nodeType: 1,
        nodeName: name,
        localName: name.split(':').pop(),
        namespaceUri,
        attributes,
        childNodes,
    });

    it.each([
        ["codepoints-to-string((72, 105, 128512))", 'Hi\u{1F600}'],
        ['codepoints-to-string(())', ''],
        ["string-to-codepoints('Hi\u{1F600}')", [72, 105, 128512]],
        ["compare('a', 'b')", -1],
        ["compare('a', 'B', 'http://www.w3.org/2005/xpath-functions/collation/codepoint')", 1],
        ["compare((), 'a')", []],
        ["string-length(normalize-unicode('e\u0301'))", 1],
        ["string-length(normalize-unicode('\u00e9', 'NFD'))", 2],
        ["codepoint-equal('a', 'a')", true],
        ["codepoint-equal('a', 'A')", false],
        ["codepoint-equal((), 'a')", []],
        ['default-collation()', 'http://www.w3.org/2005/xpath-functions/collation/codepoint'],
        ['static-base-uri()', []],
        ['index-of((10, 20, 10), 10)', [1, 3]],
        ["index-of((1, 2), '1')", []],
        ["index-of(number('x'), number('x'))", []],
        ['deep-equal((1, 2), (1, 2))', true],
        ['deep-equal((1, 2), (2, 1))', false],
        ["deep-equal(number('x'), number('x'))", true],
        ["deep-equal(map { 'a': (1, 2) }, map { 'a': (1, 2) })", true],
        ["deep-equal(map { 'a': 1 }, map { 'b': 1 })", false],
        ['deep-equal([1, [2]], [1, [2]])', true],
        ['deep-equal([1], [2])', false],
    ])('%s', (expression, expected) => {
        expect(evaluate(expression)).toEqual(expected);
    });

    it.each([
        ['codepoints-to-string(1)', 'FOCH0001'],
        ["normalize-unicode('a', 'X')", 'FOCH0003'],
        ['index-of((1, 2), ())', 'XPTY0004'],
    ])('%s fails with %s', (expression, code) => {
        expect(() => evaluate(expression)).toThrow(expect.objectContaining({ code }));
    });

    it('use the string value of nodes', () => {
        const node = element('n', [], [text('65')]);
        expect(evaluate('codepoints-to-string($n)', { variables: { n: node } })).toBe('A');
        expect(evaluate("index-of($n, '65')", { variables: { n: node } })).toEqual([1]);
    });

    it('read the static context', () => {
        expect(evaluate('static-base-uri()', { baseUri: 'http://a/b' })).toBe('http://a/b');
        expect(evaluate('default-collation()', { defaultCollation: 'urn:c' })).toBe('urn:c');
    });

    describe('trace()', () => {
        let log: jest.SpyInstance;
        beforeEach(() => {
            log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
        });
        afterEach(() => log.mockRestore());

        it.each([
            ["trace('a', 'label')", 'a', 'label: "a"'],
            ['trace(1)', 1, '1'],
            ['trace((), \'e\')', [], 'e: ()'],
            ["trace((1, 'b'), 's')", [1, 'b'], 's: (1, "b")'],
        ])('%s', (expression, expected, message) => {
            expect(evaluate(expression)).toEqual(expected);
            expect(log).toHaveBeenCalledWith(`[trace] ${message}`);
        });

        it('writes maps, arrays, functions and nodes', () => {
            const node = element('n', [attribute('k', '"1"')], [text('a<b'), element('e', [], [])]);
            evaluate("trace((map { 'a': (1, 2) }, [1, [2]], $n, trace#2))", { variables: { n: node } });
            expect(log).toHaveBeenCalledWith(
                '[trace] (map{"a": (1, 2)}, [1, [2]], <n k="&quot;1&quot;">a&lt;b<e/></n>, function trace#2)'
            );
        });
    });

    describe('deep-equal() with nodes', () => {
        const isEqual = (a: any, b: any) => evaluate('deep-equal($a, $b)', { variables: { a, b } });

        it('compares attributes in any order', () => {
            const [k, l] = [attribute('k', '1'), attribute('l', '2')];
            expect(isEqual(element('a', [k, l], []), element('a', [l, k], []))).toBe(true);
            expect(isEqual(element('a', [k], []), element('a', [], []))).toBe(false);
            expect(isEqual(element('a', [k], []), element('a', [attribute('k', '2')], []))).toBe(false);
        });

        it('compares names by namespace', () => {
            expect(isEqual(element('p:a', [], [], 'urn:p'), element('q:a', [], [], 'urn:p'))).toBe(true);
            expect(isEqual(element('a', [], [], 'urn:p'), element('a', [], []))).toBe(false);
            const declaration = attribute('xmlns:p', 'urn:p');
            expect(isEqual(element('a', [declaration], []), element('a', [], []))).toBe(true);
        });

        it('ignores comments, and joins text and CDATA sections', () => {
            const comment = { nodeType: 8, nodeName: '#comment', nodeValue: 'c' };
            const cdata = { nodeType: 4, nodeName: '#cdata-section', nodeValue: 'y' };
            expect(isEqual(element('a', [], [text('xy'), comment]), element('a', [], [text('x'), cdata]))).toBe(true);
            expect(isEqual(element('a', [], [text('x')]), element('a', [], [text('y')]))).toBe(false);
        });

        it('compares the content of documents', () => {
            const document = (name: string) => ({ nodeType: 9, childNodes: [element(name, [], [])] });
            expect(isEqual(document('a'), document('a'))).toBe(true);
            expect(isEqual(document('a'), document('b'))).toBe(false);
        });

        it('does not take a node for its value', () => {
            expect(isEqual(text('1'), '1')).toBe(false);
        });
    });
});
