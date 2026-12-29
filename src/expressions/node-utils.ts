/**
 * Utility for extracting string values from DOM nodes (XNode / XPathNode objects).
 *
 * XNode element nodes store `nodeValue` as the literal string `"null"` because
 * their constructor coerces the value via template literals. Actual text content
 * lives in child text nodes (nodeType 3). This helper traverses the child tree
 * to produce the correct string value.
 */

/**
 * Extract the string value from a DOM node object.
 *
 * Returns `null` if `node` is not a recognizable node object (e.g. a plain
 * number, boolean, or string), so callers can fall through to other logic.
 */
export function getStringValueFromNode(node: any): string | null {
    if (node === null || node === undefined) return null;
    if (typeof node !== 'object') return null;
    if (typeof node.nodeType !== 'number') return null;

    // Attribute, text, CDATA section, processing instruction, comment or namespace node —
    // value is stored directly in nodeValue
    if ([2, 3, 4, 7, 8, 13].includes(node.nodeType)) {
        const v = node.nodeValue;
        return (v !== null && v !== undefined && v !== 'null') ? String(v) : '';
    }

    // Element node, document node, or document fragment node (nodeType 11 — used by
    // xsl:variable/xsl:param result-tree fragments built from element content) —
    // text content is in descendant text nodes.
    if (node.nodeType === 1 || node.nodeType === 9 || node.nodeType === 11) {
        const children: any[] = node.childNodes;
        if (!children || children.length === 0) return '';

        let text = '';
        for (const child of children) {
            if (child.nodeType === 3 || child.nodeType === 4) {
                // Text node or CDATA section
                const v = child.nodeValue;
                if (v !== null && v !== undefined && v !== 'null') {
                    text += String(v);
                }
            } else if (child.nodeType === 1) {
                // Recurse into child elements
                text += getStringValueFromNode(child) ?? '';
            }
            // Skip attribute nodes (nodeType 2) and others
        }
        return text;
    }

    return null;
}

export const XML_NAMESPACE = 'http://www.w3.org/XML/1998/namespace';

/** Whether an attribute node is `xmlns` or `xmlns:prefix`. The DOM has them among the attributes, but XPath doesn't. */
export function isNamespaceDeclaration(attribute: any): boolean {
    return /^xmlns(:|$)/.test(attribute.nodeName ?? attribute.name ?? '');
}

const XHTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';

/** The part of a qualified name after the prefix, such as `name` in `ns:name`. */
export function extractLocalName(qname: string): string {
    return qname ? qname.substring(qname.indexOf(':') + 1) : '';
}

/**
 * Whether an element, attribute or namespace node matches a name test: `name`, `prefix:name`
 * or `prefix:*`. The kind of the node is not tested.
 *
 * Without a prefix, the name of an element is in the default element namespace of the
 * context, or in none, and the name of an attribute is in none.
 */
export function matchesNameTest(
    node: any,
    test: string,
    context?: { namespaces?: Record<string, string>; defaultElementNamespace?: string }
): boolean {
    const localName = extractLocalName(test);
    if (localName !== '*' && (node.localName || extractLocalName(node.nodeName)) !== localName) {
        return false;
    }

    const nodeUri = node.namespaceURI || node.namespaceUri || '';
    if (localName !== test) {
        const prefix = test.slice(0, -localName.length - 1);
        const uri = context?.namespaces?.[prefix] || (prefix === 'xml' ? XML_NAMESPACE : undefined);
        return !!uri && nodeUri === uri;
    }

    if (node.nodeType === 13) return true; // The name of a namespace node is its prefix
    if (node.nodeType !== 1) return nodeUri === '';
    if (nodeUri === (context?.defaultElementNamespace ?? '')) return true;

    // In HTML documents, HTML elements match without a prefix, as in browsers (DOM section 8)
    return nodeUri === XHTML_NAMESPACE && node.ownerDocument?.contentType === 'text/html';
}
