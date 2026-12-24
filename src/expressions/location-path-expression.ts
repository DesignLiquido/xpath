import { hasNonNodeContextItem } from '../context';
import { contextItemNotNodeInPath } from '../errors';
import { XPathExpression } from './expression';
import { XPathStep } from './step-expression';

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

        // Apply each step
        for (const step of this.steps) {
            const nextNodes: any[] = [];

            for (const node of nodes) {
                const stepContext = { ...context, node };
                const result = step.evaluate(stepContext);
                nextNodes.push(...result);
            }

            // Remove duplicates while preserving document order
            nodes = this.uniqueNodes(nextNodes);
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
