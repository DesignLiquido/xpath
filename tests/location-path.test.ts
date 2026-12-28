import { XPathLexer } from '../src/lexer';
import { XPath10Parser, XPath20Parser } from '../src/parser';
import { XPathContext } from '../src/context';
import { XPathNode } from '../src/node';
import { XPathLocationPath } from '../src/expressions';

describe('Location Path and Step Expression Evaluation', () => {
    const lexer = new XPathLexer();
    const parser = new XPath10Parser();

    function parse(expression: string) {
        const tokens = lexer.scan(expression);
        return parser.parse(tokens);
    }

    // Helper to create a simple DOM-like structure
    function createNode(nodeName: string, nodeType: number = 1, parentNode: any = null): any {
        return {
            nodeName,
            nodeType,
            parentNode,
            childNodes: [],
            attributes: [],
            nextSibling: null,
            previousSibling: null,
            localName: nodeName,
            textContent: '',
            getChildNodes() {
                return this.childNodes;
            },
        };
    }

    function createTextNode(text: string, parentNode: any = null): any {
        return {
            nodeName: '#text',
            nodeType: 3,
            nodeValue: text,
            textContent: text,
            parentNode,
            childNodes: [],
            nextSibling: null,
            previousSibling: null,
            localName: '#text',
            attributes: [],
        };
    }

    function createAttributeNode(name: string, value: string): any {
        return {
            nodeName: name,
            nodeType: 2,
            localName: name,
            nodeValue: value,
            textContent: value,
            childNodes: [],
            attributes: [],
        };
    }

    describe('Step Expression - Axis Navigation', () => {
        it('should navigate child axis', () => {
            const root = createNode('root');
            const child1 = createNode('child', 1, root);
            const child2 = createNode('child', 1, root);
            root.childNodes = [child1, child2];
            child1.nextSibling = child2;
            child2.previousSibling = child1;

            const ast = parse('child::child') as XPathLocationPath;
            const context: XPathContext = { node: root, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBe(2);
        });

        it('should navigate parent axis', () => {
            const root = createNode('root');
            const child = createNode('child', 1, root);
            root.childNodes = [child];

            const ast = parse('parent::root') as XPathLocationPath;
            const context: XPathContext = { node: child, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBe(1);
            expect((result as any[])[0]).toBe(root);
        });

        it('should navigate parent axis with no parent', () => {
            const root = createNode('root');

            const ast = parse('parent::*') as XPathLocationPath;
            const context: XPathContext = { node: root, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBe(0);
        });

        it('should navigate self axis', () => {
            const root = createNode('root');

            const ast = parse('self::root') as XPathLocationPath;
            const context: XPathContext = { node: root, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBe(1);
            expect((result as any[])[0]).toBe(root);
        });

        it('should navigate self axis with different name', () => {
            const root = createNode('root');

            const ast = parse('self::different') as XPathLocationPath;
            const context: XPathContext = { node: root, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBe(0);
        });

        it('should navigate attribute axis', () => {
            const element = createNode('element');
            const attr = createAttributeNode('id', '123');
            element.attributes = [attr];

            const ast = parse('attribute::id') as XPathLocationPath;
            const context: XPathContext = { node: element, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBe(1);
        });

        it('should navigate descendant axis', () => {
            const root = createNode('root');
            const child = createNode('child', 1, root);
            const grandchild = createNode('grandchild', 1, child);
            root.childNodes = [child];
            child.childNodes = [grandchild];
            child.parentNode = root;
            grandchild.parentNode = child;

            const ast = parse('descendant::*') as XPathLocationPath;
            const context: XPathContext = { node: root, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBeGreaterThan(0);
        });

        it('should navigate descendant-or-self axis', () => {
            const root = createNode('root');
            const child = createNode('child', 1, root);
            root.childNodes = [child];
            child.parentNode = root;

            const ast = parse('descendant-or-self::*') as XPathLocationPath;
            const context: XPathContext = { node: root, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBeGreaterThanOrEqual(1);
        });

        it('should navigate ancestor axis', () => {
            const root = createNode('root');
            const child = createNode('child', 1, root);
            const grandchild = createNode('grandchild', 1, child);
            root.childNodes = [child];
            child.parentNode = root;
            child.childNodes = [grandchild];
            grandchild.parentNode = child;

            const ast = parse('ancestor::*') as XPathLocationPath;
            const context: XPathContext = { node: grandchild, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBeGreaterThan(0);
        });

        it('should navigate ancestor-or-self axis', () => {
            const root = createNode('root');
            const child = createNode('child', 1, root);
            root.childNodes = [child];
            child.parentNode = root;

            const ast = parse('ancestor-or-self::*') as XPathLocationPath;
            const context: XPathContext = { node: child, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBeGreaterThanOrEqual(1);
        });

        it('should navigate following-sibling axis', () => {
            const parent = createNode('parent');
            const sibling1 = createNode('sibling', 1, parent);
            const sibling2 = createNode('sibling', 1, parent);
            const sibling3 = createNode('sibling', 1, parent);

            sibling1.nextSibling = sibling2;
            sibling2.nextSibling = sibling3;
            sibling2.previousSibling = sibling1;
            sibling3.previousSibling = sibling2;

            parent.childNodes = [sibling1, sibling2, sibling3];

            const ast = parse('following-sibling::sibling') as XPathLocationPath;
            const context: XPathContext = { node: sibling1, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBe(2);
        });

        it('should navigate preceding-sibling axis', () => {
            const parent = createNode('parent');
            const sibling1 = createNode('sibling', 1, parent);
            const sibling2 = createNode('sibling', 1, parent);
            const sibling3 = createNode('sibling', 1, parent);

            sibling1.nextSibling = sibling2;
            sibling2.nextSibling = sibling3;
            sibling2.previousSibling = sibling1;
            sibling3.previousSibling = sibling2;

            parent.childNodes = [sibling1, sibling2, sibling3];

            const ast = parse('preceding-sibling::sibling') as XPathLocationPath;
            const context: XPathContext = { node: sibling3, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBe(2);
        });

        it('should navigate following axis', () => {
            const root = createNode('root');
            const child1 = createNode('child', 1, root);
            const child2 = createNode('child', 1, root);
            const grandchild = createNode('grandchild', 1, child1);

            root.childNodes = [child1, child2];
            child1.parentNode = root;
            child2.parentNode = root;
            child1.childNodes = [grandchild];
            grandchild.parentNode = child1;
            child1.nextSibling = child2;
            child2.previousSibling = child1;

            const ast = parse('following::*') as XPathLocationPath;
            const context: XPathContext = { node: child1, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBeGreaterThan(0);
        });

        it('should navigate preceding axis', () => {
            const root = createNode('root');
            const child1 = createNode('child', 1, root);
            const child2 = createNode('child', 1, root);
            const grandchild = createNode('grandchild', 1, child2);

            root.childNodes = [child1, child2];
            child1.parentNode = root;
            child2.parentNode = root;
            child2.childNodes = [grandchild];
            grandchild.parentNode = child2;
            child1.nextSibling = child2;
            child2.previousSibling = child1;

            const ast = parse('preceding::*') as XPathLocationPath;
            const context: XPathContext = { node: child2, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
        });
    });

    describe('Reverse axis proximity position (GitHub issue #3)', () => {
        // <fruit><banana><lady-finger-banana/></banana><apple/><pear/><kiwi/></fruit>
        function buildFruitTree() {
            const fruit = createNode('fruit');
            const banana = createNode('banana', 1, fruit);
            const ladyFinger = createNode('lady-finger-banana', 1, banana);
            const apple = createNode('apple', 1, fruit);
            const pear = createNode('pear', 1, fruit);
            const kiwi = createNode('kiwi', 1, fruit);

            banana.childNodes = [ladyFinger];
            fruit.childNodes = [banana, apple, pear, kiwi];

            banana.nextSibling = apple;
            apple.previousSibling = banana;
            apple.nextSibling = pear;
            pear.previousSibling = apple;
            pear.nextSibling = kiwi;
            kiwi.previousSibling = pear;

            return { fruit, banana, ladyFinger, apple, pear, kiwi };
        }

        it('preceding-sibling::*[1] returns the closest preceding sibling, not the first in document order', () => {
            const { apple, pear } = buildFruitTree();

            const ast = parse('preceding-sibling::*[1]') as XPathLocationPath;
            const context: XPathContext = { node: pear, position: 1, size: 1 };
            const result = ast.evaluate(context) as any[];

            expect(result).toEqual([apple]);
        });

        it('(preceding-sibling::*)[1] still uses document order, since parenthesizing breaks axis-based numbering', () => {
            const { banana, pear } = buildFruitTree();

            const ast = parse('(preceding-sibling::*)[1]') as XPathLocationPath;
            const context: XPathContext = { node: pear, position: 1, size: 1 };
            const result = ast.evaluate(context) as any[];

            expect(result).toEqual([banana]);
        });

        it('preceding::*[1] returns the closest preceding node in reverse document order', () => {
            const { apple, pear } = buildFruitTree();

            const ast = parse('preceding::*[1]') as XPathLocationPath;
            const context: XPathContext = { node: pear, position: 1, size: 1 };
            const result = ast.evaluate(context) as any[];

            expect(result).toEqual([apple]);
        });

        it('preceding::* is returned in document order', () => {
            const { banana, ladyFinger, apple, pear } = buildFruitTree();

            const ast = parse('preceding::*') as XPathLocationPath;
            const context: XPathContext = { node: pear, position: 1, size: 1 };
            const result = ast.evaluate(context) as any[];

            expect(result).toEqual([banana, ladyFinger, apple]);
        });

        it('ancestor::*[1] returns the closest ancestor', () => {
            const grandparent = createNode('root');
            const { fruit, pear } = buildFruitTree();
            grandparent.childNodes = [fruit];
            fruit.parentNode = grandparent;

            const ast = parse('ancestor::*[1]') as XPathLocationPath;
            const context: XPathContext = { node: pear, position: 1, size: 1 };
            const result = ast.evaluate(context) as any[];

            expect(result).toEqual([fruit]);
        });

        it('ancestor::* is returned in document order', () => {
            const grandparent = createNode('root');
            const { fruit, pear } = buildFruitTree();
            grandparent.childNodes = [fruit];
            fruit.parentNode = grandparent;

            const ast = parse('ancestor::*') as XPathLocationPath;
            const context: XPathContext = { node: pear, position: 1, size: 1 };
            const result = ast.evaluate(context) as any[];

            expect(result).toEqual([grandparent, fruit]);
        });
    });

    describe('Step Expression - Node Tests', () => {
        it('should match name node test', () => {
            const root = createNode('root');
            const child = createNode('element', 1, root);
            root.childNodes = [child];

            const ast = parse('child::element') as XPathLocationPath;
            const context: XPathContext = { node: root, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBe(1);
        });

        it('should not match different name', () => {
            const root = createNode('root');
            const child = createNode('element', 1, root);
            root.childNodes = [child];

            const ast = parse('child::different') as XPathLocationPath;
            const context: XPathContext = { node: root, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBe(0);
        });

        it('should match wildcard node test', () => {
            const root = createNode('root');
            const child1 = createNode('elem1', 1, root);
            const child2 = createNode('elem2', 1, root);
            root.childNodes = [child1, child2];
            child1.nextSibling = child2;
            child2.previousSibling = child1;

            const ast = parse('child::*') as XPathLocationPath;
            const context: XPathContext = { node: root, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBe(2);
        });

        it('should match text() node test', () => {
            const root = createNode('root');
            const text = createTextNode('hello', root);
            root.childNodes = [text];

            const ast = parse('child::text()') as XPathLocationPath;
            const context: XPathContext = { node: root, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBe(1);
        });

        it('should treat a CDATA section as text', () => {
            const root = createNode('root');
            root.textContent = undefined;
            const cdata = { ...createTextNode('hello', root), nodeName: '#cdata-section', nodeType: 4 };
            root.childNodes = [cdata];
            const context: XPathContext = { node: root, position: 1, size: 1 };

            expect(parse('child::text()').evaluate(context)).toEqual([cdata]);
            expect(parse("self::node() = 'hello'").evaluate(context)).toBe(true);
            expect(parse("contains(self::node(), 'ell')").evaluate(context)).toBe(true);
        });

        it('should match node() node test', () => {
            const root = createNode('root');
            const child = createNode('elem', 1, root);
            const text = createTextNode('hello', root);
            root.childNodes = [child, text];
            child.nextSibling = text;
            text.previousSibling = child;

            const ast = parse('child::node()') as XPathLocationPath;
            const context: XPathContext = { node: root, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBe(2);
        });

        it('should match comment() node test', () => {
            const root = createNode('root');
            const comment = {
                nodeType: 8,
                nodeName: '#comment',
                localName: '#comment',
                parentNode: root,
                textContent: 'comment text',
                childNodes: [],
                attributes: [],
            };
            root.childNodes = [comment];

            const ast = parse('child::comment()') as XPathLocationPath;
            const context: XPathContext = { node: root, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBeGreaterThanOrEqual(0);
        });

        it('should match processing-instruction() node test', () => {
            const root = createNode('root');
            const pi = {
                nodeType: 7,
                nodeName: 'processing-instruction',
                localName: 'processing-instruction',
                target: 'xml-stylesheet',
                parentNode: root,
                textContent: 'href="style.css"',
                childNodes: [],
                attributes: [],
            };
            root.childNodes = [pi];

            const ast = parse('child::processing-instruction()') as XPathLocationPath;
            const context: XPathContext = { node: root, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
        });
    });

    describe('Step Expression - Predicates', () => {
        it('should apply numeric position predicate', () => {
            const root = createNode('root');
            const child1 = createNode('item', 1, root);
            const child2 = createNode('item', 1, root);
            const child3 = createNode('item', 1, root);
            root.childNodes = [child1, child2, child3];
            child1.nextSibling = child2;
            child2.nextSibling = child3;
            child2.previousSibling = child1;
            child3.previousSibling = child2;

            const ast = parse('child::item[2]') as XPathLocationPath;
            const context: XPathContext = { node: root, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBe(1);
            expect((result as any[])[0]).toBe(child2);
        });

        it('should apply boolean predicate', () => {
            const root = createNode('root');
            const child1 = createNode('item', 1, root);
            const child2 = createNode('item', 1, root);
            root.childNodes = [child1, child2];
            child1.nextSibling = child2;
            child2.previousSibling = child1;

            // Predicate that returns true
            const ast = parse('child::item[true()]') as XPathLocationPath;
            const context: XPathContext = { node: root, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBe(2);
        });

        it('should apply multiple predicates', () => {
            const root = createNode('root');
            const child1 = createNode('item', 1, root);
            const child2 = createNode('item', 1, root);
            const child3 = createNode('item', 1, root);
            root.childNodes = [child1, child2, child3];

            const ast = parse('child::item[1][true()]') as XPathLocationPath;
            const context: XPathContext = { node: root, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
        });
    });

    describe('Location Path - Absolute Paths', () => {
        it('should handle absolute root path', () => {
            const root = createNode('root');

            const ast = parse('/') as XPathLocationPath;
            const context: XPathContext = { node: root, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
        });

        it('should handle absolute root element path', () => {
            const root = createNode('root');
            const child = createNode('child', 1, root);
            root.childNodes = [child];

            const ast = parse('/root') as XPathLocationPath;
            const context: XPathContext = { node: root, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
        });
    });

    describe('Location Path - Relative Paths', () => {
        it('should handle self abbreviation', () => {
            const root = createNode('root');

            const ast = parse('.') as XPathLocationPath;
            const context: XPathContext = { node: root, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBe(1);
            expect((result as any[])[0]).toBe(root);
        });

        it('should handle parent abbreviation', () => {
            const root = createNode('root');
            const child = createNode('child', 1, root);
            root.childNodes = [child];
            child.parentNode = root;

            const ast = parse('..') as XPathLocationPath;
            const context: XPathContext = { node: child, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBe(1);
            expect((result as any[])[0]).toBe(root);
        });
    });

    describe('Location Path - Attribute Axis', () => {
        it('should handle attribute shorthand', () => {
            const element = createNode('element');
            const attr = createAttributeNode('id', '123');
            element.attributes = [attr];

            const ast = parse('@id') as XPathLocationPath;
            const context: XPathContext = { node: element, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBe(1);
        });

        it('should handle attribute wildcard', () => {
            const element = createNode('element');
            const attr1 = createAttributeNode('id', '123');
            const attr2 = createAttributeNode('name', 'test');
            element.attributes = [attr1, attr2];

            const ast = parse('@*') as XPathLocationPath;
            const context: XPathContext = { node: element, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBe(2);
        });
    });

    describe('Location Path - Descendant Shorthand', () => {
        it('should handle // shorthand', () => {
            const root = createNode('root');
            const child = createNode('child', 1, root);
            const target = createNode('target', 1, child);
            root.childNodes = [child];
            child.parentNode = root;
            child.childNodes = [target];
            target.parentNode = child;

            const ast = parse('//target') as XPathLocationPath;
            const context: XPathContext = { node: root, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBeGreaterThan(0);
        });
    });

    describe('Steps that are not axis steps (XPath 2.0)', () => {
        const lexer20 = new XPathLexer('2.0');
        const parser20 = new XPath20Parser();

        const evaluate20 = (expression: string, node: any): any =>
            parser20.parse(lexer20.scan(expression)).evaluate({ node, position: 1, size: 1 });

        function buildTree() {
            const root = createNode('root');
            const first = createNode('a', 1, root);
            const second = createNode('a', 1, root);
            first.textContent = '1';
            second.textContent = '2';
            first.childNodes = [createTextNode('1', first)];
            second.childNodes = [createTextNode('2', second)];
            first.attributes = [{ ...createAttributeNode('x', 'p'), parentNode: first }];
            second.attributes = [{ ...createAttributeNode('x', 'q'), parentNode: second }];
            root.childNodes = [first, second];
            return { root, first, second };
        }

        it('evaluates a function call step for each node', () => {
            const { root } = buildTree();
            expect(evaluate20('a/string()', root)).toEqual(['1', '2']);
            expect(evaluate20('a/name()', root)).toEqual(['a', 'a']);
        });

        it('continues a path through attributes into a function call', () => {
            const { root } = buildTree();
            expect(evaluate20('a/@x/string()', root)).toEqual(['p', 'q']);
        });

        it('removes duplicate nodes from a parenthesized step', () => {
            const { root } = buildTree();
            expect(evaluate20('a/(..)', root)).toEqual([root]);
        });

        it('returns nodes from a parenthesized step in document order', () => {
            const { root, first, second } = buildTree();
            expect(evaluate20('a/(../a[2] | ../a[1])', root)).toEqual([first, second]);
        });

        it('rejects a step that returns both nodes and atomic values (XPTY0018)', () => {
            const { root } = buildTree();
            expect(() => evaluate20('a/(., 1)', root)).toThrow(/XPTY0018/);
        });

        it('rejects a path whose left side is not a node (XPTY0019)', () => {
            const { root } = buildTree();
            expect(() => evaluate20('(1, 2)/string()', root)).toThrow(/XPTY0019/);
        });

        it('rejects a function call step in XPath 1.0', () => {
            expect(() => parse('a/string()')).toThrow(/XPST0003/);
        });
    });

    describe('Edge Cases', () => {
        it('should handle empty node list', () => {
            const root = createNode('root');
            // No children

            const ast = parse('child::*') as XPathLocationPath;
            const context: XPathContext = { node: root, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBe(0);
        });

        it('should handle null node context', () => {
            const ast = parse('child::*') as XPathLocationPath;
            const context: XPathContext = { node: undefined, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBe(0);
        });

        it('should handle undefined node context', () => {
            const ast = parse('child::*') as XPathLocationPath;
            const context: XPathContext = { node: undefined, position: 1, size: 1 };
            const result = ast.evaluate(context);

            expect(Array.isArray(result)).toBe(true);
            expect((result as any[]).length).toBe(0);
        });
    });

    describe('Attributes stored in childNodes', () => {
        // xslt-processor's XNode keeps attributes in childNodes, which makes them
        // siblings of the element's children. No sibling-based axis includes them.
        // <r k="x"><a/><b/></r>
        function buildTree() {
            const r = createNode('r');
            const attr: any = { nodeType: 2, nodeName: 'k', localName: 'k', nodeValue: 'x', parentNode: r };
            const a = createNode('a', 1, r);
            const b = createNode('b', 1, r);
            r.childNodes = [attr, a, b];
            r.attributes = undefined;
            attr.nextSibling = a;
            a.previousSibling = attr;
            a.nextSibling = b;
            b.previousSibling = a;
            return { r, attr, a, b };
        }

        const evaluate = (expression: string, node: any) =>
            parse(expression).evaluate({ node, position: 1, size: 1 }) as any[];

        it('preceding:: excludes attributes', () => {
            const { a, b } = buildTree();
            expect(evaluate('preceding::node()', b)).toEqual([a]);
        });

        it('preceding-sibling:: excludes attributes', () => {
            const { a } = buildTree();
            expect(evaluate('preceding-sibling::node()', a)).toEqual([]);
        });

        it('an attribute has no siblings', () => {
            const { attr } = buildTree();
            expect(evaluate('following-sibling::node()', attr)).toEqual([]);
            expect(evaluate('preceding-sibling::node()', attr)).toEqual([]);
        });

        it("following:: of an attribute includes its element's children", () => {
            const { attr, a, b } = buildTree();
            expect(evaluate('following::node()', attr)).toEqual([a, b]);
        });
    });
});

describe('Document order of location paths', () => {
    // The ids follow document order.
    const tree = ['r1', ['a2', ['x3'], ['a4', ['x5']]], ['x6'], ['b7', ['x8']]];

    function build([id, ...children]: any[]): any {
        const name = id.replace(/\d/, '');
        const node: any = { id, nodeType: 1, nodeName: name, localName: name, childNodes: children.map(build) };
        node.childNodes.forEach((child: any, i: number) => {
            child.parentNode = node;
            child.previousSibling = node.childNodes[i - 1] ?? null;
            child.nextSibling = node.childNodes[i + 1] ?? null;
        });
        return node;
    }

    function idsOf(expression: string): string {
        const result = new XPath10Parser().parse(new XPathLexer().scan(expression)).evaluate({ node: build(tree) });
        return (result as any[]).map((node) => node.id).join(' ');
    }

    it('sorts the results of // when elements are nested', () => {
        // x6 is a child of the root, but comes after the elements inside a2.
        expect(idsOf('.//x')).toBe('x3 x5 x6 x8');
        expect(idsOf('.//*')).toBe('a2 x3 a4 x5 x6 b7 x8');
        expect(idsOf('.//a/x')).toBe('x3 x5');
    });

    it('sorts the results of axes that leave the context node', () => {
        expect(idsOf('.//x/..')).toBe('r1 a2 a4 b7');
        expect(idsOf('.//x/ancestor::*')).toBe('r1 a2 a4 b7');
        expect(idsOf('.//x/preceding::x')).toBe('x3 x5 x6');
        expect(idsOf('.//x/following::x')).toBe('x5 x6 x8');
    });

    it('counts positions in predicates before sorting', () => {
        expect(idsOf('.//x[1]')).toBe('x3 x5 x6 x8');
        expect(idsOf('.//x/ancestor::*[1]')).toBe('r1 a2 a4 b7');
    });
});

describe('XPath 2.0 steps', () => {
    const child = (name: string): any => ({ nodeType: 1, nodeName: name, localName: name, childNodes: [] });
    const evaluate = (expression: string, context: XPathContext) =>
        new XPath20Parser().parse(new XPathLexer('2.0').scan(expression)).evaluate(context);
    const root = child('r');
    root.childNodes = ['i', 'to', 'for', 'i'].map((name) => ({ ...child(name), parentNode: root }));
    const [first, to, loop, last] = root.childNodes;

    it('accept predicates after . and ..', () => {
        expect(evaluate('.[i]', { node: root })).toEqual([root]);
        expect(evaluate('.[missing]', { node: root })).toEqual([]);
        expect(evaluate('..[./to]/i[2]', { node: first })).toEqual([last]);
        expect(evaluate('(1, 2, 3)[.[. > 1]]', { node: root })).toEqual([2, 3]);
    });

    it('do not accept them in XPath 1.0', () => {
        expect(() => new XPath10Parser().parse(new XPathLexer('1.0').scan('.[1]'))).toThrow();
    });

    it('accept keywords as element names after a slash or an axis', () => {
        expect(evaluate('./to', { node: root })).toEqual([to]);
        expect(evaluate('child::for', { node: root })).toEqual([loop]);
        expect(evaluate('.//to', { node: root })).toEqual([to]);
        expect(evaluate('count(./to) to 2', { node: root })).toEqual([1, 2]);
    });
});
