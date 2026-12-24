/**
 * Tests for parser exports and factory function.
 */

import {
    XPathBaseParser,
    XPath10Parser,
    XPath20Parser,
    XPathParser,
    createXPathParser,
} from '../src/parser';
import { XPathUnaryExpression } from '../src/expressions';
import { XPathLexer } from '../src/lexer';

describe('Parser exports', () => {
    describe('XPathParser alias', () => {
        it('is an alias for XPath10Parser', () => {
            expect(XPathParser).toBe(XPath10Parser);
        });

        it('can be instantiated and used like XPath10Parser', () => {
            const parser = new XPathParser();
            const lexer = new XPathLexer('1.0');
            const tokens = lexer.scan('//book');
            const ast = parser.parse(tokens);
            expect(ast).toBeDefined();
        });
    });

    describe('createXPathParser factory', () => {
        it('creates XPath10Parser for version 1.0', () => {
            const parser = createXPathParser('1.0');
            expect(parser).toBeInstanceOf(XPath10Parser);
        });

        it('creates XPath20Parser for version 2.0', () => {
            const parser = createXPathParser('2.0');
            expect(parser).toBeInstanceOf(XPath20Parser);
        });

        it('defaults to XPath 1.0', () => {
            const parser = createXPathParser();
            expect(parser).toBeInstanceOf(XPath10Parser);
        });

        it('passes options to the parser', () => {
            const parser = createXPathParser('1.0', { enableNamespaceAxis: true });
            expect(parser.getOptions().enableNamespaceAxis).toBe(true);
        });

        it('throws for unsupported version', () => {
            expect(() => createXPathParser('4.0' as any)).toThrow('Unsupported XPath version');
        });
    });

    describe('Parser version validation', () => {
        it('XPath10Parser only accepts version 1.0', () => {
            expect(() => new XPath10Parser({ version: '2.0' })).toThrow();
        });

        it('XPath20Parser only accepts version 2.0', () => {
            expect(() => new XPath20Parser({ version: '1.0' })).toThrow();
        });

        it('XPath10Parser works without explicit version', () => {
            const parser = new XPath10Parser();
            expect(parser.getOptions().version).toBe('1.0');
        });

        it('XPath20Parser works without explicit version', () => {
            const parser = new XPath20Parser();
            expect(parser.getOptions().version).toBe('2.0');
        });
    });

    describe('XPath 1.0 vs 2.0 parsing', () => {
        it.each(['2.0', '3.0', '3.1'] as const)('parses value comparisons in %s', (version) => {
            const evaluate = (expression: string) =>
                createXPathParser(version).parse(new XPathLexer(version).scan(expression)).evaluate({});
            expect(evaluate('1 + 1 eq 2')).toBe(true);
            expect(evaluate('1 lt 2 and 2 ge 3')).toBe(false);
            expect(evaluate('() eq 1')).toEqual([]);
            expect(() => evaluate('1 eq 1 eq 1')).toThrow('Unexpected token: eq');
        });

        it.each(['2.0', '3.0', '3.1'] as const)('parses idiv, cast as and their precedence in %s', (version) => {
            const evaluate = (expression: string) =>
                createXPathParser(version).parse(new XPathLexer(version).scan(expression)).evaluate({});
            expect(evaluate('1 + 7 idiv 2')).toBe(4);
            expect(evaluate('7 idiv 2 * 2')).toBe(6);
            expect(evaluate('10 idiv 3 mod 2')).toBe(1);
            expect(evaluate("'3' cast as xs:integer * 2")).toBe(6);
            expect(evaluate("'3' cast as xs:integer + 2")).toBe(5);
            expect(evaluate("'3' cast as xs:integer instance of xs:integer")).toBe(true);
            expect(evaluate('() cast as xs:integer?')).toEqual([]);
            expect(() => evaluate('() cast as xs:integer')).toThrow('a single item');
            expect(() => evaluate("'12abc' cast as xs:integer")).toThrow('Cannot cast "12abc" to xs:integer');
        });

        it.each(['2.0', '3.0', '3.1'] as const)('applies unary operators before other operators in %s', (version) => {
            const evaluate = (expression: string) =>
                createXPathParser(version).parse(new XPathLexer(version).scan(expression)).evaluate({});
            expect(evaluate('-1 instance of xs:integer')).toBe(true);
            expect(evaluate('-1 treat as xs:integer')).toBe(-1);
            expect(evaluate("-1 castable as xs:string")).toBe(true);
            expect(evaluate('-1 cast as xs:string')).toBe('-1');
            expect(evaluate('- -1')).toBe(1);
            expect(evaluate('+5')).toBe(5);
            expect(evaluate('2 - -1')).toBe(3);
            expect(evaluate('2 * -3')).toBe(-6);
            expect(evaluate('-7 idiv 2')).toBe(-3);
            expect(evaluate('-1 + 3')).toBe(2);
        });

        it.each(['3.0', '3.1'] as const)('applies the simple map before unary operators in %s', (version) => {
            const evaluate = (expression: string) =>
                createXPathParser(version).parse(new XPathLexer(version).scan(expression)).evaluate({});
            // (-2) ! (. * .) would be 4.
            expect(evaluate('-2 ! (. * .)')).toBe(-4);
            expect(evaluate('(1, 2) ! (. + 1) instance of xs:integer+')).toBe(true);
            // Not in the grammar, but accepted.
            expect(evaluate('4 cast as xs:integer ! (. + 1)')).toEqual([5]);
        });

        it('applies the minus after the union in 1.0', () => {
            const ast = new XPath10Parser().parse(new XPathLexer('1.0').scan('-a | b'));
            expect(ast).toBeInstanceOf(XPathUnaryExpression);
        });

        it('does not parse value comparisons in 1.0', () => {
            const tokens = new XPathLexer('1.0').scan('1 eq 1');
            expect(() => new XPath10Parser().parse(tokens)).toThrow('Unexpected token: eq');
        });

        it('XPath10Parser parses basic expressions', () => {
            const parser = new XPath10Parser();
            const lexer = new XPathLexer('1.0');
            const tokens = lexer.scan('//book[@price > 10]');
            const ast = parser.parse(tokens);
            expect(ast).toBeDefined();
        });

        it('XPath20Parser parses if-then-else', () => {
            const parser = new XPath20Parser();
            const lexer = new XPathLexer('2.0');
            const tokens = lexer.scan("if (true()) then 'yes' else 'no'");
            const ast = parser.parse(tokens);
            expect(ast).toBeDefined();
        });

        it('XPath20Parser parses for expressions', () => {
            const parser = new XPath20Parser();
            const lexer = new XPathLexer('2.0');
            // Use a simple path expression instead of sequence constructor
            const tokens = lexer.scan('for $x in //item return $x/@id');
            const ast = parser.parse(tokens);
            expect(ast).toBeDefined();
        });

        it('XPath20Parser parses quantified expressions', () => {
            const parser = new XPath20Parser();
            const lexer = new XPathLexer('2.0');
            // Use a simple path expression instead of sequence constructor
            const tokens = lexer.scan('some $x in //item satisfies $x/@price > 10');
            const ast = parser.parse(tokens);
            expect(ast).toBeDefined();
        });
    });
});
