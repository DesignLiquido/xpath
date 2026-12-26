import { XPathContext, XPathResult } from '../context';
import { XPathExpression } from './expression';
import { unresolvedNameReference } from '../errors';

export class XPathVariableReference extends XPathExpression {
    name: string;

    constructor(name: string) {
        super();
        this.name = name;
    }

    evaluate(context: XPathContext): XPathResult {
        if (!context.variables) {
            throw unresolvedNameReference(`$${this.name}`, 'variable');
        }

        if (!(this.name in context.variables)) {
            throw unresolvedNameReference(`$${this.name}`, 'variable');
        }

        // `for`, `some`, `every` and function parameters bind variables to single items.
        // The other expressions expect nodes in a sequence, as a path gives them.
        const value = context.variables[this.name];
        const isNode =
            value !== null && typeof value === 'object' && 'nodeType' in value && !value.__isMap;
        return isNode ? [value] : value;
    }

    toString(): string {
        return `$${this.name}`;
    }
}
