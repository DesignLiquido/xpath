import { XPathContext, XPathResult } from '../context';
import { invalidCastArgument, typeMismatch } from '../errors';
import { AtomicType, resolveQNamePrefix } from '../types';
import { XPathExpression } from './expression';
import { getStringValueFromNode } from './node-utils';

/**
 * XPath 2.0 cast as expression (Section 3.10.2)
 * Converts a single value to the given atomic type.
 */
export class XPathCastExpression extends XPathExpression {
    /**
     * @param expression The value to convert. A node is converted from its string value.
     * @param type The target type.
     * @param allowsEmpty Whether the type was followed by `?`: an empty operand gives
     *                    an empty result, instead of an error.
     */
    constructor(
        private readonly expression: XPathExpression,
        private readonly type: AtomicType,
        private readonly allowsEmpty: boolean
    ) {
        super();
    }

    evaluate(context: XPathContext): XPathResult {
        const value = this.expression.evaluate(context);
        const sequence = Array.isArray(value) ? value : [value];
        const items: any[] = sequence.filter((item: any) => item !== null && item !== undefined);

        if (items.length === 0 && this.allowsEmpty) {
            return [];
        }

        if (items.length !== 1) {
            throw typeMismatch(
                'a single item',
                items.length === 0 ? 'an empty sequence' : `${items.length} items`,
                `cast as xs:${this.type.name}`
            );
        }

        const atomicValue = getStringValueFromNode(items[0]) ?? items[0];
        let result: any;
        try {
            result = this.type.cast(atomicValue);
        } catch {
            throw invalidCastArgument(atomicValue, `xs:${this.type.name}`);
        }
        return resolveQNamePrefix(result, context.namespaces);
    }

    toString(): string {
        return `${this.expression.toString()} cast as xs:${this.type.name}${this.allowsEmpty ? '?' : ''}`;
    }
}
