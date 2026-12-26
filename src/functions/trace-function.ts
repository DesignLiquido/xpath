/**
 * XPath 2.0 Trace Function
 *
 * Reference: https://www.w3.org/TR/xpath-functions/#func-trace
 */

import { isXPathArray } from '../expressions/array-constructor-expression';
import { isXPathMap } from '../expressions/map-constructor-expression';

/**
 * fn:trace($value as item()*, $label as xs:string) as item()*
 * Writes the value to the console, and returns it unchanged. The label is optional since
 * XPath 3.1.
 */
export function trace(value: any, label?: string): any {
    console.log(`[trace] ${label ? `${label}: ` : ''}${describe(value)}`);
    return value;
}

function describe(value: any): string {
    if (value === null || value === undefined) return '()';
    if (isXPathArray(value)) {
        return `[${value.members.map(describe).join(', ')}]`;
    }
    if (Array.isArray(value)) {
        return value.length === 1 ? describe(value[0]) : `(${value.map(describe).join(', ')})`;
    }
    if (isXPathMap(value)) {
        const entries = Object.keys(value)
            .filter((key) => key !== '__isMap')
            .map((key) => `${describe(key)}: ${describe(value[key])}`);
        return `map{${entries.join(', ')}}`;
    }
    if (typeof value === 'string') return `"${value}"`;
    if (value.__isFunctionItem) return `function ${value.name ?? '(anonymous)'}#${value.arity}`;
    if (typeof value.nodeType === 'number') return describeNode(value);
    return String(value);
}

function describeNode(node: any): string {
    const escape = (text: any) => String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const children: any[] = Array.from(node.childNodes ?? []);
    const content = () => children.filter((child) => child.nodeType !== 2).map(describeNode).join('');

    switch (node.nodeType) {
        case 1: {
            const attributes: any[] = Array.from(node.attributes ?? children.filter((child) => child.nodeType === 2));
            const start = [node.nodeName, ...attributes.map(describeNode)].join(' ');
            const text = content();
            return text ? `<${start}>${text}</${node.nodeName}>` : `<${start}/>`;
        }
        case 2:
            return `${node.nodeName}="${escape(node.nodeValue).replace(/"/g, '&quot;')}"`;
        case 7:
            return `<?${node.nodeName} ${node.nodeValue}?>`;
        case 8:
            return `<!--${node.nodeValue}-->`;
        case 9:
        case 11:
            return content();
        default:
            return escape(node.nodeValue ?? node.textContent);
    }
}
