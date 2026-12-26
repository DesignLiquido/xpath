/**
 * XPath 2.0 QName Functions Tests
 *
 * Tests for QName-related functions as defined in XPath 2.0
 * Reference: https://www.w3.org/TR/xpath-functions/#QName-funcs
 */

import { getBuiltInFunction } from '../src/expressions/function-call-expression';
import { XPathContext } from '../src/context';
import { XPathLexer } from '../src/lexer';
import { XPath20Parser } from '../src/parser';

// Create a minimal context for testing
const createContext = (): XPathContext => ({
    node: null as any,
    position: 1,
    size: 1,
});

// Mock element with namespace declarations
const createElementWithNamespaces = (namespaces: Record<string, string>) => {
    const attributes: Record<string, string> = {};
    for (const [prefix, uri] of Object.entries(namespaces)) {
        if (prefix === '') {
            attributes['xmlns'] = uri;
        } else {
            attributes[`xmlns:${prefix}`] = uri;
        }
    }
    return {
        nodeType: 1, // ELEMENT_NODE
        nodeName: 'test',
        localName: 'test',
        attributes,
        getAttribute: (name: string) => attributes[name] ?? null,
        parentNode: null,
    };
};

describe('XPath 2.0 QName Functions', () => {
    describe('QName', () => {
        it('should create QName with namespace URI', () => {
            const fn = getBuiltInFunction('QName');
            expect(fn).toBeDefined();
            const result = fn!(createContext(), 'http://example.com', 'prefix:local');
            expect(result).toMatchObject({ namespaceURI: 'http://example.com', prefix: 'prefix', localName: 'local' });
        });

        it('should create QName without prefix', () => {
            const fn = getBuiltInFunction('QName');
            const result = fn!(createContext(), 'http://example.com', 'local');
            expect(result).toMatchObject({ namespaceURI: 'http://example.com', prefix: undefined, localName: 'local' });
        });

        it('should create QName with empty namespace', () => {
            const fn = getBuiltInFunction('QName');
            const result = fn!(createContext(), '', 'local');
            expect(result).toMatchObject({ namespaceURI: '', localName: 'local' });
        });

        it('should throw error for invalid QName', () => {
            const fn = getBuiltInFunction('QName');
            expect(() => fn!(createContext(), '', '')).toThrow(/Invalid QName/);
        });

        it('should throw error for prefix without namespace', () => {
            const fn = getBuiltInFunction('QName');
            expect(() => fn!(createContext(), '', 'prefix:local')).toThrow(/No namespace for prefix/);
        });
    });

    describe('resolve-QName', () => {
        it('should resolve prefixed QName', () => {
            const fn = getBuiltInFunction('resolve-QName');
            expect(fn).toBeDefined();
            const element = createElementWithNamespaces({
                'ns': 'http://example.com/ns',
            });
            const result = fn!(createContext(), 'ns:local', element);
            expect(result).toMatchObject({ namespaceURI: 'http://example.com/ns', prefix: 'ns', localName: 'local' });
        });

        it('should resolve unprefixed QName with default namespace', () => {
            const fn = getBuiltInFunction('resolve-QName');
            const element = createElementWithNamespaces({
                '': 'http://example.com/default',
            });
            const result = fn!(createContext(), 'local', element);
            expect(result).toMatchObject({ namespaceURI: 'http://example.com/default', prefix: undefined, localName: 'local' });
        });

        it('should resolve unprefixed QName without default namespace', () => {
            const fn = getBuiltInFunction('resolve-QName');
            const element = createElementWithNamespaces({});
            const result = fn!(createContext(), 'local', element);
            expect(result).toMatchObject({ namespaceURI: '', localName: 'local' });
        });

        it('should return null for empty string input', () => {
            const fn = getBuiltInFunction('resolve-QName');
            const element = createElementWithNamespaces({});
            const result = fn!(createContext(), '', element);
            expect(result).toBeNull();
        });

        it('should throw error for unknown prefix', () => {
            const fn = getBuiltInFunction('resolve-QName');
            const element = createElementWithNamespaces({});
            expect(() => fn!(createContext(), 'unknown:local', element)).toThrow(/No namespace for prefix/);
        });
    });

    describe('prefix-from-QName', () => {
        it('should extract prefix from QName', () => {
            const fn = getBuiltInFunction('prefix-from-QName');
            expect(fn).toBeDefined();
            expect(fn!(createContext(), '{http://example.com}prefix:local')).toBe('prefix');
        });

        it('should return null for QName without prefix', () => {
            const fn = getBuiltInFunction('prefix-from-QName');
            expect(fn!(createContext(), '{http://example.com}local')).toBeNull();
        });

        it('should return null for empty input', () => {
            const fn = getBuiltInFunction('prefix-from-QName');
            expect(fn!(createContext(), '')).toBeNull();
        });

        it('should handle Clark notation', () => {
            const fn = getBuiltInFunction('prefix-from-QName');
            expect(fn!(createContext(), '{http://example.com}ns:name')).toBe('ns');
        });
    });

    describe('local-name-from-QName', () => {
        it('should extract local name from prefixed QName', () => {
            const fn = getBuiltInFunction('local-name-from-QName');
            expect(fn).toBeDefined();
            expect(fn!(createContext(), '{http://example.com}prefix:local')).toBe('local');
        });

        it('should extract local name from unprefixed QName', () => {
            const fn = getBuiltInFunction('local-name-from-QName');
            expect(fn!(createContext(), '{http://example.com}local')).toBe('local');
        });

        it('should return null for empty input', () => {
            const fn = getBuiltInFunction('local-name-from-QName');
            expect(fn!(createContext(), '')).toBeNull();
        });

        it('should handle simple local name', () => {
            const fn = getBuiltInFunction('local-name-from-QName');
            expect(fn!(createContext(), 'local')).toBe('local');
        });
    });

    describe('namespace-uri-from-QName', () => {
        it('should extract namespace URI from QName', () => {
            const fn = getBuiltInFunction('namespace-uri-from-QName');
            expect(fn).toBeDefined();
            expect(fn!(createContext(), '{http://example.com}prefix:local')).toBe('http://example.com');
        });

        it('should return null for QName without namespace', () => {
            const fn = getBuiltInFunction('namespace-uri-from-QName');
            expect(fn!(createContext(), 'local')).toBeNull();
        });

        it('should return null for empty input', () => {
            const fn = getBuiltInFunction('namespace-uri-from-QName');
            expect(fn!(createContext(), '')).toBeNull();
        });
    });

    describe('in-scope-prefixes', () => {
        it('should return all declared prefixes', () => {
            const fn = getBuiltInFunction('in-scope-prefixes');
            expect(fn).toBeDefined();
            const element = createElementWithNamespaces({
                'ns1': 'http://example.com/ns1',
                'ns2': 'http://example.com/ns2',
            });
            const result = fn!(createContext(), element);
            expect(result).toContain('xml'); // Always present
            expect(result).toContain('ns1');
            expect(result).toContain('ns2');
        });

        it('should include default namespace prefix (empty string)', () => {
            const fn = getBuiltInFunction('in-scope-prefixes');
            const element = createElementWithNamespaces({
                '': 'http://example.com/default',
                'ns': 'http://example.com/ns',
            });
            const result = fn!(createContext(), element);
            expect(result).toContain('');
            expect(result).toContain('ns');
            expect(result).toContain('xml');
        });

        it('should always include xml prefix', () => {
            const fn = getBuiltInFunction('in-scope-prefixes');
            const element = createElementWithNamespaces({});
            const result = fn!(createContext(), element);
            expect(result).toContain('xml');
        });
    });

    describe('namespace-uri-for-prefix', () => {
        it('should return namespace URI for known prefix', () => {
            const fn = getBuiltInFunction('namespace-uri-for-prefix');
            expect(fn).toBeDefined();
            const element = createElementWithNamespaces({
                'ns': 'http://example.com/ns',
            });
            const result = fn!(createContext(), 'ns', element);
            expect(result).toBe('http://example.com/ns');
        });

        it('should return xml namespace for xml prefix', () => {
            const fn = getBuiltInFunction('namespace-uri-for-prefix');
            const element = createElementWithNamespaces({});
            const result = fn!(createContext(), 'xml', element);
            expect(result).toBe('http://www.w3.org/XML/1998/namespace');
        });

        it('should return default namespace for empty prefix', () => {
            const fn = getBuiltInFunction('namespace-uri-for-prefix');
            const element = createElementWithNamespaces({
                '': 'http://example.com/default',
            });
            const result = fn!(createContext(), '', element);
            expect(result).toBe('http://example.com/default');
        });

        it('should return null for unknown prefix', () => {
            const fn = getBuiltInFunction('namespace-uri-for-prefix');
            const element = createElementWithNamespaces({});
            const result = fn!(createContext(), 'unknown', element);
            expect(result).toBeNull();
        });
    });
});

describe('Functions on xs:QName values', () => {
    const context: any = { namespaces: { p: 'urn:p' } };
    // The attributes are among the children, as in some node models.
    const element = (nodeName: string, namespaceUri: string, parentNode: any, declarations: Record<string, string>): any => ({
        nodeType: 1,
        nodeName,
        namespaceUri,
        parentNode,
        childNodes: Object.entries(declarations).map(([name, nodeValue]) => ({ nodeType: 2, nodeName: name, nodeValue })),
    });
    const root = element('root', 'urn:d', null, { xmlns: 'urn:d', 'xmlns:n': 'urn:n' });
    const variables = { child: element('n:child', 'urn:n', root, {}), none: element('none', '', root, { xmlns: '' }) };
    const evaluate = (expression: string, ctx: any = context) =>
        new XPath20Parser().parse(new XPathLexer('2.0').scan(expression)).evaluate({ ...ctx, variables });
    const call = (name: string, ...args: any[]) => getBuiltInFunction(name)!(context, ...args);

    it('read the prefix, name and namespace', () => {
        const name = call('xs:QName', 'p:a');
        expect(call('prefix-from-QName', name)).toBe('p');
        expect(call('local-name-from-QName', name)).toBe('a');
        expect(call('namespace-uri-from-QName', name)).toBe('urn:p');
    });

    it('fail with a prefix that is not known', () => {
        const error = expect.objectContaining({ code: 'FONS0004' });
        expect(() => call('xs:QName', 'z:a')).toThrow(error);
        expect(() => evaluate("xs:QName('z:a')")).toThrow(error);
        expect(() => evaluate("'z:a' cast as xs:QName")).toThrow(error);
        expect(() => evaluate("xs:QName('constructor:a')")).toThrow(error);
        expect(evaluate("'z:a' castable as xs:QName")).toBe(false);
        expect(evaluate("'p:a' castable as xs:QName")).toBe(true);
    });

    it('leave the name without a namespace if the context has none', () => {
        expect(evaluate("local-name-from-QName(xs:QName('z:a'))", {})).toBe('a');
        expect(evaluate("namespace-uri-from-QName(xs:QName('z:a'))", {})).toBe('');
    });

    it.each([
        ["QName('urn:p', 'q:a') eq xs:QName('p:a')", true],
        ["QName('urn:q', 'p:a') eq xs:QName('p:a')", false],
        ["QName('', 'a') eq xs:QName('a')", true],
        ["xs:QName('xml:lang') eq QName('http://www.w3.org/XML/1998/namespace', 'lang')", true],
        ["string(QName('urn:p', 'q:a'))", 'q:a'],
        ["namespace-uri-from-QName(QName('', 'a'))", ''],
        ["index-of((QName('u', 'a'), QName('urn:p', 'a')), xs:QName('p:a'))", [2]],
        ["resolve-QName('n:a', $child) eq QName('urn:n', 'a')", true],
        ["resolve-QName('a', $child) eq QName('urn:d', 'a')", true],
        ["resolve-QName('xml:a', $child) eq xs:QName('xml:a')", true],
        ["node-name($child) eq QName('urn:n', 'child')", true],
        ["namespace-uri-for-prefix('n', $child)", 'urn:n'],
        ['in-scope-prefixes($child)', ['xml', '', 'n']],
        ['in-scope-prefixes($none)', ['xml', 'n']],
    ])('%s', (expression, expected) => {
        expect(evaluate(expression)).toEqual(expected);
    });

    it.each(["QName('u', '1a')", "QName('', 'p:a')", "resolve-QName('a b', $child)"])('%s is not valid', (expression) => {
        expect(() => evaluate(expression)).toThrow(expect.objectContaining({ code: 'FOCA0002' }));
    });
});
