import { XPathExpression } from './expression';
import { sortInDocumentOrder } from './document-order';

export class XPathUnionExpression extends XPathExpression {
    left: XPathExpression;
    right: XPathExpression;

    constructor(left: XPathExpression, right: XPathExpression) {
        super();
        this.left = left;
        this.right = right;
    }

    evaluate(context: any): any[] {
        const leftResult = this.left.evaluate(context);
        const rightResult = this.right.evaluate(context);

        // Both operands must be node-sets
        const leftNodes = Array.isArray(leftResult) ? leftResult : [];
        const rightNodes = Array.isArray(rightResult) ? rightResult : [];

        // Combine and remove duplicates, preserving document order
        return this.unionNodes(leftNodes, rightNodes);
    }

    private unionNodes(left: any[], right: any[]): any[] {
        const seen = new Set();
        const result: any[] = [];

        // Add left nodes
        for (const node of left) {
            if (!seen.has(node)) {
                seen.add(node);
                result.push(node);
            }
        }

        // Add right nodes not already in result
        for (const node of right) {
            if (!seen.has(node)) {
                seen.add(node);
                result.push(node);
            }
        }

        // Sort by document order
        return this.sortByDocumentOrder(result);
    }

    private sortByDocumentOrder(nodes: any[]): any[] {
        return sortInDocumentOrder(nodes);
    }
}
