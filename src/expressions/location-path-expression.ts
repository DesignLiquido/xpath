import { hasNonNodeContextItem } from '../context';
import { contextItemNotNodeInPath } from '../errors';
import { sortInDocumentOrder } from './document-order';
import { XPathExpression } from './expression';
import { XPathStep } from './step-expression';

/** Axes that stay inside the subtree of the context node. */
const SUBTREE_AXES = ['self', 'child', 'attribute', 'namespace', 'descendant', 'descendant-or-self'];

/** Axes that can select a node together with one of its ancestors. */
const NESTING_AXES = ['descendant', 'descendant-or-self'];

export class XPathLocationPath extends XPathExpression {
    steps: XPathStep[];
    absolute: boolean;

    constructor(steps: XPathStep[], absolute: boolean = false) {
        super();
        this.steps = steps;
        this.absolute = absolute;
    }

    evaluate(context: any): any {
        let nodes: any[];

        if (this.absolute) {
            // Start from document root
            // Strictly, this is an error if the context item is not a node.
            const root = this.getDocumentRoot(context?.node ?? context?.outerNode);
            nodes = root ? [root] : [];
        } else {
            // Start from context node or context item (XPath 3.0)
            if (context?.node) {
                nodes = [context.node];
            } else if (context && hasNonNodeContextItem(context)) {
                // The context item is not a node: only `.` is valid.
                const [firstStep] = this.steps;
                if (
                    this.steps.length !== 1 ||
                    firstStep.axis !== 'self' ||
                    firstStep.nodeTest.type !== 'node-type' ||
                    firstStep.nodeTest.nodeType !== 'node'
                ) {
                    throw contextItemNotNodeInPath();
                }
                // The item itself, not a sequence, as a literal would give.
                return firstStep.predicates.length === 0 ? context.contextItem : firstStep.evaluate(context);
            } else {
                nodes = [];
            }
        }

        // Whether no node of `nodes` is an ancestor of another one.
        let disjoint = true;

        // Apply each step
        for (const step of this.steps) {
            const nextNodes: any[] = [];

            for (const node of nodes) {
                const stepContext = { ...context, node };
                const result = step.evaluate(stepContext);
                nextNodes.push(...result);
            }

            // A step gives its nodes in document order for one context node. The results for
            // several context nodes only follow one another if they come from disjoint subtrees.
            const staysInSubtree = SUBTREE_AXES.includes(step.axis);
            const inOrder = nodes.length < 2 || (disjoint && staysInSubtree);

            nodes = this.uniqueNodes(nextNodes);
            if (!inOrder) {
                sortInDocumentOrder(nodes);
            }

            disjoint = nodes.length < 2 || (disjoint && staysInSubtree && !NESTING_AXES.includes(step.axis));
        }

        return nodes;
    }

    private getDocumentRoot(node: any): any {
        if (!node) return null;

        let root = node;
        while (root.parentNode) {
            root = root.parentNode;
        }

        // Return the document node itself (not the document element)
        // In XPath, "/" represents the document node, and "/test" selects
        // children of the document node named "test"
        return root;
    }

    private uniqueNodes(nodes: any[]): any[] {
        const seen = new Set();
        const result: any[] = [];

        for (const node of nodes) {
            if (!seen.has(node)) {
                seen.add(node);
                result.push(node);
            }
        }

        return result;
    }
}
