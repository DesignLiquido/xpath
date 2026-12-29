import { matchesNameTest } from './node-utils';

/** The functions of the node tests, such as `element()`. Their names can't be names of functions. */
export const NODE_TEST_NAMES = [
    'element',
    'attribute',
    'schema-element',
    'schema-attribute',
    'document-node',
    'namespace-node',
    'node',
    'text',
    'comment',
    'processing-instruction',
];

export interface NodeTest {
    type:
        | 'name'
        | 'node-type'
        | 'wildcard'
        | 'processing-instruction'
        | 'element'
        | 'attribute'
        | 'schema-element'
        | 'schema-attribute'
        | 'document-node'
        | 'namespace-node';
    name?: string;
    nodeType?: 'node' | 'text' | 'comment' | 'processing-instruction';
    elementType?: string; // Type constraint for element/attribute tests
    isWildcardName?: boolean; // Indicates wildcard in element(*, type) or attribute(*, type)
    target?: string; // For processing-instruction(target)
    elementTest?: NodeTest; // For document-node(element(...))
}

/** The part of the context that gives the namespaces of names. */
export interface NodeTestContext {
    namespaces?: Record<string, string>;
    defaultElementNamespace?: string;
}

/**
 * Whether a node matches a node test, in a step of a path or in a sequence type.
 * The types of elements and attributes need a schema, so they are ignored.
 */
export function matchesNodeTest(node: any, test: NodeTest, context?: NodeTestContext): boolean {
    const { nodeType } = node;
    const matchesName = () => !test.name || test.isWildcardName || matchesNameTest(node, test.name, context);

    switch (test.type) {
        case 'wildcard':
        case 'name':
            return (nodeType === 1 || nodeType === 2 || nodeType === 13) && matchesName();

        case 'element':
        case 'schema-element':
            return nodeType === 1 && matchesName();

        case 'attribute':
        case 'schema-attribute':
            return nodeType === 2 && matchesName();

        case 'document-node': {
            // The trees of variables are document nodes in XPath, but fragments (11) in the DOM
            if (nodeType !== 9 && nodeType !== 11) return false;
            if (!test.elementTest) return true;

            const elements = Array.from(node.childNodes || []).filter((child: any) => child.nodeType === 1);
            const root = elements.length === 0 ? node.documentElement : elements[0];
            return !!root && elements.length < 2 && matchesNodeTest(root, test.elementTest, context);
        }

        case 'namespace-node':
            return nodeType === 13;

        case 'node-type':
            switch (test.nodeType) {
                case 'node':
                    return true;
                case 'text':
                    return nodeType === 3 || nodeType === 4; // a CDATA section is text (XPath 1.0 section 5.7)
                case 'comment':
                    return nodeType === 8;
                case 'processing-instruction':
                    return nodeType === 7;
                default:
                    return false;
            }

        case 'processing-instruction':
            return nodeType === 7 && (!test.target || (node.target ?? node.nodeName) === test.target);

        default:
            return false;
    }
}

/** Writes a node test as in XPath, for error messages. */
export function describeNodeTest(test: NodeTest): string {
    const name = test.name ?? (test.isWildcardName ? '*' : '');
    switch (test.type) {
        case 'name':
            return name;
        case 'wildcard':
            return name || '*';
        case 'node-type':
            return `${test.nodeType}()`;
        case 'processing-instruction':
            return `processing-instruction(${test.target ?? ''})`;
        case 'document-node':
            return `document-node(${test.elementTest ? describeNodeTest(test.elementTest) : ''})`;
        default:
            return `${test.type}(${name}${test.elementType ? `, ${test.elementType}` : ''})`;
    }
}
