import { XPathContext } from '../../src/context';
import { XPathFunctionCall, getBuiltInFunction } from '../../src/expressions/function-call-expression';
import { XPathExpression } from '../../src/expressions/expression';
import { XPathLexer } from '../../src/lexer';
import { XPath20Parser } from '../../src/parser';

class LiteralExpression extends XPathExpression {
    constructor(private readonly value: any) {
        super();
    }
    evaluate(_ctx: XPathContext): any {
        return this.value;
    }
}

describe('XPath 2.0 Constructor Functions (Phase 4.5)', () => {
    const ctx: XPathContext = {};

    it('casts using QName constructor (direct expression)', () => {
        const expr = new XPathFunctionCall('xs:int', [new LiteralExpression('42')]);
        expect(expr.evaluate(ctx)).toBe(42);
    });

    it('throws on invalid value for constructor', () => {
        const expr = new XPathFunctionCall('xs:int', [new LiteralExpression('abc')]);
        expect(() => expr.evaluate(ctx)).toThrow('FORG0001');
    });

    it.each(['xs:int', 'xs:string', 'xs:boolean', 'xs:date'])('%s gives the empty sequence for an empty argument', (name) => {
        for (const empty of [[], null, undefined]) {
            expect(new XPathFunctionCall(name, [new LiteralExpression(empty)]).evaluate(ctx)).toEqual([]);
            expect(getBuiltInFunction(name)!(ctx, empty)).toEqual([]);
        }
    });

    it('throws without an argument', () => {
        expect(() => new XPathFunctionCall('xs:int', []).evaluate(ctx)).toThrow('xs:int');
    });

    it('throws on multiple items', () => {
        const expr = new XPathFunctionCall('xs:int', [new LiteralExpression([1, 2])]);
        expect(() => expr.evaluate(ctx)).toThrow('XPTY0004');
    });

    describe('with a node', () => {
        const text = { nodeType: 3, nodeName: '#text', nodeValue: ' 42 ' };
        const element: any = { nodeType: 1, nodeName: 'price', childNodes: [text] };
        // Nodes point at each other, so they can't be written as JSON in an error message.
        element.ownerDocument = { nodeType: 9, childNodes: [element] };

        it.each([
            ['an element', element],
            ['an attribute', { nodeType: 2, nodeName: 'q', nodeValue: '42' }],
            ['a text node', text],
            ['a comment', { nodeType: 8, nodeName: '#comment', nodeValue: '42' }],
            ['a processing instruction', { nodeType: 7, nodeName: 'p', nodeValue: '42' }],
        ])('casts the string value of %s', (_name, node) => {
            const expr = new XPathFunctionCall('xs:integer', [new LiteralExpression([node])]);
            expect(expr.evaluate(ctx)).toBe(42);
            expect(getBuiltInFunction('xs:integer')!(ctx, [node])).toBe(42);
            expect(getBuiltInFunction('xs:integer')!(ctx, node)).toBe(42);
        });

        it('shows the string value in the error', () => {
            const expr = new XPathFunctionCall('xs:boolean', [new LiteralExpression([element])]);
            expect(() => expr.evaluate(ctx)).toThrow('Cannot cast " 42 " to xs:boolean');
        });
    });

    it('parses constructor function via parser', () => {
        const lexer = new XPathLexer('2.0');
        const parser = new XPath20Parser();
        const tokens = lexer.scan('xs:int("7")');
        const ast = parser.parse(tokens);
        expect(ast.evaluate(ctx)).toBe(7);
    });
});
