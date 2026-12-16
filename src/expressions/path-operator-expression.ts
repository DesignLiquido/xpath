/**
 * XPath 2.0 path operator (Section 3.2)
 *
 * Syntax: E1 / E2, where E2 is any step: an axis step, or a filter expression
 * such as a function call, a parenthesized expression or a variable reference.
 *
 * Each node of E1 becomes the context node for E2, with its position and
 * size. The results are combined as follows:
 * - all nodes: duplicates removed, in document order;
 * - all atomic values: concatenated in order;
 * - a mix of both: XPTY0018.
 *
 * Reference: https://www.w3.org/TR/xpath20/#id-path-expressions
 */

import { XPathContext, XPathResult } from '../context';
import { mixedPathContent, nonNodeInPath } from '../errors';
import { sortInDocumentOrder } from './document-order';
import { XPathExpression } from './expression';

export class XPathPathOperatorExpression extends XPathExpression {
    left: XPathExpression;
    right: XPathExpression;

    constructor(left: XPathExpression, right: XPathExpression) {
        super();
        this.left = left;
        this.right = right;
    }

    evaluate(context: XPathContext): XPathResult {
        const sequence = toSequence(this.left.evaluate(context));
        const size = sequence.length;

        const results: any[] = [];
        for (let i = 0; i < size; i++) {
            const item = sequence[i];
            if (!isNode(item)) {
                throw nonNodeInPath(typeof item);
            }

            results.push(...toSequence(this.right.evaluate({
                ...context,
                node: item,
                position: i + 1,
                size,
            })));
        }

        const nodeCount = results.filter(isNode).length;
        if (nodeCount === 0) {
            return results;
        }
        if (nodeCount !== results.length) {
            throw mixedPathContent();
        }

        return sortInDocumentOrder(Array.from(new Set(results)));
    }

    toString(): string {
        return `${this.left}/${this.right}`;
    }
}

function toSequence(value: XPathResult): any[] {
    if (value === null || value === undefined) {
        return [];
    }
    return Array.isArray(value) ? value : [value];
}

function isNode(value: any): boolean {
    return value !== null && typeof value === 'object' && typeof value.nodeType === 'number';
}
