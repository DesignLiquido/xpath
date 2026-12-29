/**
 * XPath 2.0 Instance Of Expression Tests (Phase 4.1)
 */

import { createContext, XPathContext } from '../../src/context';
import { XPathInstanceOfExpression, XPathExpression } from '../../src/expressions';
import { XPathLexer } from '../../src/lexer';
import { XPath20Parser, XPath30Parser, XPath31Parser } from '../../src/parser';
import {
    ITEM_TYPE,
    OccurrenceIndicator,
    createAtomicSequenceType,
    createEmptySequenceType,
    createItemSequenceType,
    getAtomicType,
} from '../../src/types';

class LiteralExpression extends XPathExpression {
    constructor(private readonly value: any) {
        super();
    }
    evaluate(_ctx: XPathContext): any {
        return this.value;
    }
}

describe('XPath 2.0 Instance Of Expression (Phase 4.1)', () => {
    const ctx: XPathContext = {};

    it('matches atomic type when value conforms', () => {
        const stringType = getAtomicType('string');
        expect(stringType).toBeDefined();
        const sequenceType = createAtomicSequenceType(stringType!);
        const expr = new XPathInstanceOfExpression(new LiteralExpression('hello'), sequenceType);
        expect(expr.evaluate(ctx)).toBe(true);
    });

    it('rejects mismatched atomic type', () => {
        const stringType = getAtomicType('string');
        const sequenceType = createAtomicSequenceType(stringType!);
        const expr = new XPathInstanceOfExpression(new LiteralExpression(123), sequenceType);
        expect(expr.evaluate(ctx)).toBe(false);
    });

    it('supports occurrence indicators (zero or one)', () => {
        const stringType = getAtomicType('string');
        const optionalString = createAtomicSequenceType(
            stringType!,
            OccurrenceIndicator.ZERO_OR_ONE
        );
        const expr = new XPathInstanceOfExpression(
            new LiteralExpression(undefined),
            optionalString
        );
        expect(expr.evaluate(ctx)).toBe(true);
    });

    it('matches item() wildcard', () => {
        const itemType = createItemSequenceType(ITEM_TYPE, OccurrenceIndicator.ONE_OR_MORE);
        const expr = new XPathInstanceOfExpression(new LiteralExpression(['a', 'b']), itemType);
        expect(expr.evaluate(ctx)).toBe(true);
    });

    it('matches empty-sequence() when value is empty', () => {
        const emptyType = createEmptySequenceType();
        const expr = new XPathInstanceOfExpression(new LiteralExpression([]), emptyType);
        expect(expr.evaluate(ctx)).toBe(true);
    });

    it('parses instance of expressions via parser', () => {
        const lexer = new XPathLexer('2.0');
        const parser = new XPath20Parser();
        const tokens = lexer.scan("'abc' instance of xs:string");
        const ast = parser.parse(tokens);
        expect(ast.evaluate(ctx)).toBe(true);
    });

    it('parses occurrence indicator ?', () => {
        const lexer = new XPathLexer('2.0');
        const parser = new XPath20Parser();
        const tokens = lexer.scan("'' instance of xs:string?");
        const ast = parser.parse(tokens);
        expect(ast.evaluate(ctx)).toBe(true);
    });

    describe('types of nodes', () => {
        const node = (nodeType: number, nodeName: string, childNodes: any[] = [], namespaceUri: string | null = null) => ({
            nodeType,
            nodeName,
            localName: nodeName.replace(/^.*:/, ''),
            namespaceUri,
            childNodes,
        });
        const element = node(1, 'e');
        const prefixed = node(1, 'p:e', [], 'urn:p');
        const variables = {
            element,
            prefixed,
            attribute: node(2, 'a'),
            text: node(3, '#text'),
            pi: node(7, 'php'),
            comment: node(8, '#comment'),
            document: node(9, '#document', [node(8, '#comment'), element]),
            fragment: node(11, '#document-fragment', [element, prefixed]),
            namespace: node(13, 'p'),
            nodes: [element, prefixed],
            mixed: [element, 1],
            none: [],
            map: { __isMap: true, key: prefixed },
            array: { __isArray: true, members: [element, prefixed] },
        };
        const evaluate = (expression: string, version: '2.0' | '3.0' | '3.1') => {
            const Parser = { '2.0': XPath20Parser, '3.0': XPath30Parser, '3.1': XPath31Parser }[version];
            const ast = new Parser({ version }).parse(new XPathLexer(version).scan(expression));
            return ast.evaluate(createContext(element as any, { variables, namespaces: { p: 'urn:p', q: 'urn:q' } } as any));
        };

        describe.each(['2.0', '3.0', '3.1'] as const)('XPath %s', (version) => {
            it.each([
                ['$element instance of element()', true],
                ['$element instance of node()', true],
                ['. instance of element(e)', true],
                ['$element instance of element(*)', true],
                ['$element instance of element(f)', false],
                ['$element instance of element(e, xs:anyType?)', true],
                ['$element instance of attribute()', false],
                ['$element instance of element(p:e)', false],
                ['$prefixed instance of element(p:e)', true],
                ['$prefixed instance of element(q:e)', false],
                ['$prefixed instance of element(e)', false],
                ['$attribute instance of attribute(a)', true],
                ['$attribute instance of attribute(for)', false],
                ['$attribute instance of element()', false],
                ['$text instance of text()', true],
                ['$comment instance of comment()', true],
                ['$pi instance of processing-instruction()', true],
                ["$pi instance of processing-instruction('php')", true],
                ['$pi instance of processing-instruction(php)', true],
                ['$pi instance of processing-instruction(xml-stylesheet)', false],
                ['$document instance of document-node()', true],
                ['$document instance of document-node(element(e))', true],
                ['$document instance of document-node(element(f))', false],
                ['$fragment instance of document-node()', true],
                ['$fragment instance of document-node(element())', false],
                ['$namespace instance of namespace-node()', true],
                ['$nodes instance of element()', false],
                ['$nodes instance of element()+', true],
                ['$nodes instance of element(e)*', false],
                ['$mixed instance of node()*', false],
                ['$none instance of element()', false],
                ['$none instance of element()?', true],
                ['1 instance of node()', false],
                ["'e' instance of element()", false],
                ['$map instance of node()', false],
                ['not($element instance of element() and $text instance of text())', false],
            ])('%s is %s', (expression, expected) => {
                expect(evaluate(expression, version)).toBe(expected);
            });

            it.each(['element(', 'element(1)', 'element(p:)', 'element(e', 'nodes()', 'document-node(element()'])(
                'rejects %s',
                (type) => {
                    expect(() => evaluate(`$element instance of ${type}`, version)).toThrow();
                }
            );
        });

        it.each([
            ['$map instance of map(xs:string, element(p:e))', true],
            ['$map instance of map(xs:string, element(e))', false],
            ['$array instance of array(element())', true],
            ['$array instance of array(element(p:e))', false],
            ['$prefixed instance of attribute() | element(p:e)', true],
            ['$text instance of attribute() | element(p:e)', false],
            ['let $x as element() := $element return $x instance of element(e)', true],
            ['(function($x as element(e)) as node() { $x })($element) instance of element()', true],
        ])('XPath 3.1: %s is %s', (expression, expected) => {
            expect(evaluate(expression, '3.1')).toBe(expected);
        });
    });
});
