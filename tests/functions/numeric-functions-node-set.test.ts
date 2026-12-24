import { XPathLexer } from '../../src/lexer';
import { XPath10Parser, XPath20Parser, XPath30Parser } from '../../src/parser';
import { XPathContext } from '../../src/context';

/**
 * Creates an element node WITHOUT textContent, mirroring XNode from xslt-processor.
 * Text content lives in child text nodes with nodeValue.
 */
function createElement(name: string, parentNode: any = null): any {
    return {
        nodeName: name,
        localName: name,
        nodeType: 1,
        nodeValue: 'null',
        parentNode,
        childNodes: [],
        attributes: [],
        nextSibling: null,
        previousSibling: null,
    };
}

function createTextNode(value: string, parentNode: any = null): any {
    return {
        nodeName: '#text',
        localName: '#text',
        nodeType: 3,
        nodeValue: value,
        parentNode,
        childNodes: [],
        attributes: [],
        nextSibling: null,
        previousSibling: null,
    };
}

function createAttributeNode(name: string, value: string): any {
    return {
        nodeName: name,
        localName: name,
        nodeType: 2,
        nodeValue: value,
        childNodes: [],
        attributes: [],
    };
}

function addChildElement(parent: any, name: string, text: string): any {
    const el = createElement(name, parent);
    if (text.length > 0) {
        el.childNodes = [createTextNode(text, el)];
    }
    parent.childNodes.push(el);
    return el;
}

function buildDoc() {
    const root = createElement('root');
    const item = createElement('item', root);
    item.attributes = [createAttributeNode('price', '4.6'), createAttributeNode('neg', '-2.2')];
    root.childNodes.push(item);

    addChildElement(root, 'price', '3.7');
    addChildElement(root, 'half', '3.5');
    addChildElement(root, 'down', '3.4');
    addChildElement(root, 'neg', '-3.5');
    addChildElement(root, 'negHalf', '-0.5');
    addChildElement(root, 'negSmall', '-0.2');
    addChildElement(root, 'negZero', '-0');
    addChildElement(root, 'ws', ' 12.6 ');
    addChildElement(root, 'empty', '');
    addChildElement(root, 'hex', '0x10');
    addChildElement(root, 'exp', '1e2');
    addChildElement(root, 'plus', '+5');
    addChildElement(root, 'bad', 'abc');

    const withText = addChildElement(root, 'withText', '3.7');
    withText.textContent = '3.7';

    const prices = createElement('prices', root);
    addChildElement(prices, 'p', '1.4');
    addChildElement(prices, 'p', '9.9');
    root.childNodes.push(prices);

    return root;
}

describe('Numeric functions with node-sets and XPath conversion rules', () => {
    const root = buildDoc();
    const lexer10 = new XPathLexer('1.0');
    const parser10 = new XPath10Parser();
    const lexer20 = new XPathLexer('2.0');
    const parser20 = new XPath20Parser();
    const lexer30 = new XPathLexer('3.0');
    const parser30 = new XPath30Parser();

    const eval10 = (expr: string, extra: Partial<XPathContext> = {}): any =>
        parser10
            .parse(lexer10.scan(expr))
            .evaluate({ node: root, position: 1, size: 1, xpathVersion: '1.0', ...extra });

    const eval20 = (expr: string, extra: Partial<XPathContext> = {}): any =>
        parser20
            .parse(lexer20.scan(expr))
            .evaluate({ node: root, position: 1, size: 1, xpathVersion: '2.0', ...extra });

    const eval20NoVersion = (expr: string): any =>
        parser20.parse(lexer20.scan(expr)).evaluate({ node: root, position: 1, size: 1 });

    const eval30 = (expr: string, extra: Partial<XPathContext> = {}): any =>
        parser30
            .parse(lexer30.scan(expr))
            .evaluate({ node: root, position: 1, size: 1, xpathVersion: '3.0', ...extra });

    describe('XPath 1.0 element and attribute nodes', () => {
        it('evaluates floor(), ceiling(), and round() on element nodes with and without textContent', () => {
            expect(eval10('floor(price)')).toBe(3);
            expect(eval10('ceiling(price)')).toBe(4);
            expect(eval10('round(price)')).toBe(4);
            expect(eval10('floor(withText)')).toBe(3);
            expect(eval10('ceiling(withText)')).toBe(4);
            expect(eval10('round(withText)')).toBe(4);
            expect(eval10('round(half)')).toBe(4);
            expect(eval10('round(down)')).toBe(3);
            expect(eval10('floor(ws)')).toBe(12);
            expect(eval10('ceiling(ws)')).toBe(13);
            expect(eval10('round(ws)')).toBe(13);
        });

        it('evaluates floor(), ceiling(), and round() on attribute nodes', () => {
            expect(eval10('floor(item/@price)')).toBe(4);
            expect(eval10('ceiling(item/@price)')).toBe(5);
            expect(eval10('round(item/@price)')).toBe(5);
        });

        it('uses the first node in a multi-node node-set', () => {
            expect(eval10('floor(prices/p)')).toBe(1);
            expect(eval10('ceiling(prices/p)')).toBe(2);
            expect(eval10('round(prices/p)')).toBe(1);
        });

        it('handles single node variables', () => {
            const priceNode = root.childNodes.find((n: any) => n.nodeName === 'price');
            expect(eval10('floor($p)', { variables: { p: priceNode } })).toBe(3);
            expect(eval10('ceiling($p)', { variables: { p: priceNode } })).toBe(4);
            expect(eval10('round($p)', { variables: { p: priceNode } })).toBe(4);
        });

        it('handles negative numbers and preserves -0 per XPath 1.0 §4.4', () => {
            expect(eval10('floor(neg)')).toBe(-4);
            expect(eval10('ceiling(neg)')).toBe(-3);
            expect(eval10('round(neg)')).toBe(-3);
            expect(Object.is(eval10('round(negHalf)'), -0)).toBe(true);
            expect(Object.is(eval10('ceiling(negSmall)'), -0)).toBe(true);
            expect(Object.is(eval10('round(negZero)'), -0)).toBe(true);
            expect(Object.is(eval10('floor(-0)'), -0)).toBe(true);
            expect(Object.is(eval10('ceiling(-0)'), -0)).toBe(true);
            expect(Object.is(eval10('round(-0)'), -0)).toBe(true);
        });

        it('handles booleans and NaN', () => {
            expect(eval10('floor(true())')).toBe(1);
            expect(eval10('floor(false())')).toBe(0);
            expect(eval10('ceiling(true())')).toBe(1);
            expect(eval10('ceiling(false())')).toBe(0);
            expect(eval10('round(true())')).toBe(1);
            expect(eval10('round(false())')).toBe(0);
            expect(eval10('floor(0 div 0)')).toBeNaN();
            expect(eval10('ceiling(0 div 0)')).toBeNaN();
            expect(eval10('round(0 div 0)')).toBeNaN();
        });

        it('returns NaN for empty node-set and invalid XPath 1.0 number strings', () => {
            expect(eval10('floor(missing)')).toBeNaN();
            expect(eval10('ceiling(missing)')).toBeNaN();
            expect(eval10('round(missing)')).toBeNaN();
            expect(eval10('floor(empty)')).toBeNaN();
            expect(eval10('ceiling(empty)')).toBeNaN();
            expect(eval10('round(empty)')).toBeNaN();
            expect(eval10('round("")')).toBeNaN();
            expect(eval10('floor("")')).toBeNaN();
            expect(eval10('ceiling("")')).toBeNaN();
            expect(eval10('round("   ")')).toBeNaN();
            expect(eval10('round("0x10")')).toBeNaN();
            expect(eval10('round(hex)')).toBeNaN();
            expect(eval10('round("1e2")')).toBeNaN();
            expect(eval10('round(exp)')).toBeNaN();
            expect(eval10('round("+5")')).toBeNaN();
            expect(eval10('round(plus)')).toBeNaN();
            expect(eval10('round("Infinity")')).toBeNaN();
            expect(eval10('round(bad)')).toBeNaN();
            expect(eval10('round(" 3.6 ")')).toBe(4);
        });
    });

    describe('XPath 2.0 and 3.0 numeric functions', () => {
        it('returns empty sequence ([]) for empty node-set in 2.0/3.0, while number() returns NaN', () => {
            expect(eval20('floor(missing)')).toEqual([]);
            expect(eval20('ceiling(missing)')).toEqual([]);
            expect(eval20('round(missing)')).toEqual([]);
            expect(eval20('string(round(missing))')).toBe('');
            expect(eval20('concat("a", round(missing))')).toBe('a');
            expect(eval20('round(missing) < 1')).toBe(false);
            expect(eval20('number(missing)')).toBeNaN();

            expect(eval30('floor(missing)')).toEqual([]);
            expect(eval30('ceiling(missing)')).toEqual([]);
            expect(eval30('round(missing)')).toEqual([]);
            expect(eval30('string(round(missing))')).toBe('');
        });

        it('evaluates node, attribute, and sequence arguments in 2.0/3.0', () => {
            expect(eval20('round(price)')).toBe(4);
            expect(eval20('floor(price)')).toBe(3);
            expect(eval20('ceiling(price)')).toBe(4);
            expect(eval20('round((1.5, 2.5))')).toBe(2);
            expect(eval30('fn:round(price)')).toBe(4);
            expect(eval30('fn:floor(price)')).toBe(3);
            expect(eval30('fn:ceiling(price)')).toBe(4);
        });

        it('uses XPath 2.0+ lexical number rules for round() strings', () => {
            expect(eval20('round("1e2")')).toBe(100);
            expect(eval20('round("+5")')).toBe(5);
            expect(eval20('round("INF")')).toBe(Infinity);
            expect(eval20('round("-INF")')).toBe(-Infinity);
            expect(eval20('round("Infinity")')).toBeNaN();
            expect(eval20('round("0x10")')).toBeNaN();
            expect(eval20('round("")')).toBeNaN();
        });

        it('leaves BUILT_IN_FUNCTIONS behavior unchanged when context omits version', () => {
            expect(eval20NoVersion('abs("1e2")')).toBe(100);
            expect(eval20NoVersion('abs(exp)')).toBe(100);
            expect(eval20NoVersion('abs("+5")')).toBe(5);
            expect(eval20NoVersion('abs(plus)')).toBe(5);
            expect(eval20NoVersion('fn:number("1e2")')).toBe(100);
            expect(eval20NoVersion('abs(missing)')).toBeNaN();
        });
    });
});
