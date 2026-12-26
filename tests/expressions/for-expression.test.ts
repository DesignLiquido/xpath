/**
 * XPath 2.0 For Expression Tests (Section 3.7)
 */

import { XPathContext } from '../../src/context';
import { XPathExpression } from '../../src/expressions/expression';
import { XPathForBinding, XPathForExpression } from '../../src/expressions/for-expression';
import { XPathVariableReference } from '../../src/expressions/variable-reference-expression';
import { XPathArithmeticExpression } from '../../src/expressions/arithmetic-expression';
import { XPathLexer } from '../../src/lexer';
import { XPath20Parser } from '../../src/parser';

class LiteralExpression extends XPathExpression {
    constructor(private value: any) {
        super();
    }
    evaluate(_ctx: XPathContext): any {
        return this.value;
    }
}

describe('XPath 2.0 For Expressions (Phase 3.2)', () => {
    const ctx: XPathContext = {};

    it('evaluates single binding to a sequence', () => {
        const bindings: XPathForBinding[] = [
            { variable: 'x', expression: new LiteralExpression([1, 2, 3]) },
        ];
        const expr = new XPathForExpression(bindings, new XPathVariableReference('x'));
        expect(expr.evaluate(ctx)).toEqual([1, 2, 3]);
    });

    it('returns empty sequence for empty binding results', () => {
        const bindings: XPathForBinding[] = [
            { variable: 'x', expression: new LiteralExpression(null) },
        ];
        const expr = new XPathForExpression(bindings, new XPathVariableReference('x'));
        expect(expr.evaluate(ctx)).toEqual([]);
    });

    it('supports multiple bindings with Cartesian expansion', () => {
        const bindings: XPathForBinding[] = [
            { variable: 'x', expression: new LiteralExpression([1, 2]) },
            { variable: 'y', expression: new LiteralExpression([10, 20]) },
        ];
        const sumExpr = new XPathArithmeticExpression(
            new XPathVariableReference('x'),
            new XPathVariableReference('y'),
            '+'
        );
        const expr = new XPathForExpression(bindings, sumExpr);
        expect(expr.evaluate(ctx)).toEqual([11, 21, 12, 22]);
    });

    describe('Parser integration', () => {
        // Use XPath 2.0 lexer to recognize 'for', 'in', 'return' as reserved words
        const lexer = new XPathLexer('2.0');
        const parser = new XPath20Parser();

        function parseEval(expression: string, context: XPathContext): any {
            const tokens = lexer.scan(expression);
            const ast = parser.parse(tokens);
            return ast.evaluate(context);
        }

        it('parses single for binding with arithmetic return', () => {
            const context: XPathContext = {
                functions: {
                    seq: () => [1, 2, 3],
                },
            };
            const result = parseEval('for $x in seq() return $x + 1', context);
            expect(result).toEqual([2, 3, 4]);
        });

        it('parses multiple for bindings', () => {
            const context: XPathContext = {
                functions: {
                    seq: () => [1, 2, 3],
                },
            };
            const result = parseEval('for $x in seq(), $y in seq() return $x + $y', context);
            expect(result).toEqual([2, 3, 4, 3, 4, 5, 4, 5, 6]);
        });

        it('parses multiple bindings over comma sequences', () => {
            const result = parseEval('for $x in (1, 2), $y in (10, 20) return $x * $y', {});
            expect(result).toEqual([10, 20, 20, 40]);
        });

        it('ends the return expression at a comma', () => {
            const result = parseEval('(for $x in (1, 2) return $x * 10, 5)', {});
            expect(result).toEqual([10, 20, 5]);
        });
    });
});

describe('for with nodes', () => {
    const items = ['1', '2'].map((text) => {
        const item: any = { nodeType: 1, nodeName: 'i', textContent: text, childNodes: [] };
        item.attributes = [{ nodeType: 2, nodeName: 'k', localName: 'k', nodeValue: `k${text}`, textContent: `k${text}` }];
        return item;
    });
    const evaluate = (expression: string) =>
        new XPath20Parser()
            .parse(new XPathLexer('2.0').scan(expression))
            .evaluate({ node: items[1], position: 4, size: 5, variables: { items } });

    it.each([
        ['for $x in $items return string($x/@k)', ['k1', 'k2']],
        ['for $x in $items return count($x)', [1, 1]],
        ['for $x in $items return $x = 2', [false, true]],
        ['for $x in $items return string($x)', ['1', '2']],
    ])('%s', (expression, expected) => {
        expect(evaluate(expression)).toEqual(expected);
    });

    it('does not change the context', () => {
        expect(evaluate('for $x in $items return (position(), last(), string(.))')).toEqual([4, 5, '2', 4, 5, '2']);
    });

    it.each(['node', 'text', 'name', 'div', 'p:x'])('accepts $%s as a variable', (name) => {
        expect(evaluate(`for $${name} in (1, 2) return $${name}`)).toEqual([1, 2]);
    });

    it('does not take a map for a node', () => {
        const map = { __isMap: true, nodeType: 1 };
        const expression = new XPath20Parser().parse(new XPathLexer('2.0').scan('$m'));
        expect(expression.evaluate({ variables: { m: map } })).toBe(map);
    });
});
