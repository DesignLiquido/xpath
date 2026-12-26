/**
 * XPath 2.0 QName Functions
 *
 * Reference: https://www.w3.org/TR/xpath-functions/#QName-funcs
 */

import { NodeType } from '../constants';
import { XPathResult } from '../context';
import { XPathNode } from '../node';
import { XPathDynamicError } from '../errors';
import { XPathQName, createXPathQName, isXPathQName, parseQName } from '../types/uri-qname-types';

/**
 * fn:QName($paramURI as xs:string?, $paramQName as xs:string) as xs:QName
 * Returns an xs:QName with the namespace URI given in $paramURI.
 */
export function QName(paramURI: XPathResult, paramQName: XPathResult): XPathQName {
    const uri = toString(paramURI);
    const qname = toString(paramQName);
    const name = parseQName(qname);
    if (!name) {
        throw new XPathDynamicError('FOCA0002', `Invalid QName: ${qname || 'empty string'}`);
    }
    if (name.prefix && !uri) {
        throw new XPathDynamicError('FOCA0002', `No namespace for prefix: ${name.prefix}`);
    }
    return createXPathQName(name.localName, uri, name.prefix);
}

/**
 * fn:resolve-QName($qname as xs:string?, $element as element()) as xs:QName?
 * Returns an xs:QName value by taking an xs:string that has the lexical form of an xs:QName
 * and resolving it using the in-scope namespaces for a given element.
 */
export function resolveQName(qname: XPathResult, element: XPathResult): XPathQName | null {
    const qnameStr = toString(qname);
    if (!qnameStr) return null;

    const elem = getElement(element);
    if (!elem) {
        throw new Error('FORG0001: Second argument to resolve-QName must be an element');
    }

    const name = parseQName(qnameStr);
    if (!name) {
        throw new XPathDynamicError('FOCA0002', `Invalid QName: ${qnameStr}`);
    }
    const { prefix, localName } = name;
    const uri = namespaceUriForPrefix(prefix ?? '', element);
    if (prefix && !uri) {
        throw new XPathDynamicError('FONS0004', `No namespace for prefix: ${prefix}`);
    }
    return createXPathQName(localName, uri ?? '', prefix);
}

/**
 * fn:prefix-from-QName($arg as xs:QName?) as xs:NCName?
 * Returns the prefix of the xs:QName argument.
 */
export function prefixFromQName(arg: XPathResult): string | null {
    const qname = toString(arg);
    if (!qname) return null;

    // Handle Clark notation {uri}prefix:local
    let effectiveQName = qname;
    if (qname.startsWith('{')) {
        const closeBrace = qname.indexOf('}');
        if (closeBrace !== -1) {
            effectiveQName = qname.substring(closeBrace + 1);
        }
    }

    const colonIndex = effectiveQName.indexOf(':');
    if (colonIndex === -1) return null;

    return effectiveQName.substring(0, colonIndex);
}

/**
 * fn:local-name-from-QName($arg as xs:QName?) as xs:NCName?
 * Returns the local name of the xs:QName argument.
 */
export function localNameFromQName(arg: XPathResult): string | null {
    const qname = toString(arg);
    if (!qname) return null;

    // Handle Clark notation {uri}prefix:local or {uri}local
    let effectiveQName = qname;
    if (qname.startsWith('{')) {
        const closeBrace = qname.indexOf('}');
        if (closeBrace !== -1) {
            effectiveQName = qname.substring(closeBrace + 1);
        }
    }

    const colonIndex = effectiveQName.indexOf(':');
    if (colonIndex === -1) {
        return effectiveQName;
    }

    return effectiveQName.substring(colonIndex + 1);
}

/**
 * fn:namespace-uri-from-QName($arg as xs:QName?) as xs:anyURI?
 * Returns the namespace URI of the xs:QName argument.
 */
export function namespaceUriFromQName(arg: XPathResult): string | null {
    const value: any = Array.isArray(arg) ? arg[0] : arg;
    if (isXPathQName(value)) return value.namespaceURI;

    const qname = toString(arg);
    if (!qname) return null;

    // Handle Clark notation {uri}...
    if (qname.startsWith('{')) {
        const closeBrace = qname.indexOf('}');
        if (closeBrace !== -1) {
            return qname.substring(1, closeBrace);
        }
    }

    return null;
}

/**
 * fn:in-scope-prefixes($element as element()) as xs:string*
 * Returns the prefixes of the in-scope namespaces for an element.
 */
export function inScopePrefixes(element: XPathResult): string[] {
    const elem = getElement(element);
    if (!elem) {
        throw new Error('FORG0001: Argument to in-scope-prefixes must be an element');
    }

    // The closest declaration of a prefix hides the others. `xmlns=""` cancels the default one.
    const namespaces = new Map<string, string>([['xml', 'http://www.w3.org/XML/1998/namespace']]);
    for (let current: XPathNode | null = elem; current; current = current.parentNode as XPathNode | null) {
        for (const [prefix, uri] of getDeclarations(current)) {
            if (!namespaces.has(prefix)) {
                namespaces.set(prefix, uri);
            }
        }
    }
    return Array.from(namespaces.keys()).filter((prefix) => namespaces.get(prefix) !== '');
}

/**
 * fn:namespace-uri-for-prefix($prefix as xs:string?, $element as element()) as xs:anyURI?
 * Returns the namespace URI associated with a prefix in the in-scope namespaces for an element.
 */
export function namespaceUriForPrefix(prefix: XPathResult, element: XPathResult): string | null {
    const prefixStr = toString(prefix);
    const elem = getElement(element);

    if (!elem) {
        throw new Error('FORG0001: Second argument to namespace-uri-for-prefix must be an element');
    }

    // Handle xml prefix
    if (prefixStr === 'xml') {
        return 'http://www.w3.org/XML/1998/namespace';
    }

    return getNamespaceForPrefix(elem, prefixStr);
}

// ============================================================================
// Helper Functions
// ============================================================================

function toString(value: XPathResult): string {
    if (value === null || value === undefined) return '';
    if (Array.isArray(value)) {
        if (value.length === 0) return '';
        value = value[0];
    }
    if (isXPathQName(value)) {
        return value.namespaceURI ? `{${value.namespaceURI}}${value}` : String(value);
    }
    if (typeof value === 'object' && value !== null && 'textContent' in value) {
        return (value as { textContent?: string }).textContent ?? '';
    }
    return String(value);
}

function getElement(value: XPathResult): XPathNode | null {
    if (value === null || value === undefined) return null;
    if (Array.isArray(value)) {
        if (value.length === 0) return null;
        value = value[0];
    }

    if (typeof value === 'object' && value !== null && 'nodeType' in value) {
        const node = value as unknown as XPathNode;
        if (node.nodeType === NodeType.ELEMENT_NODE) {
            return node;
        }
    }

    return null;
}

/** The prefix and the URI of each namespace declaration in a node, whatever its node model. */
function getDeclarations(node: XPathNode): [string, string][] {
    const { attributes, childNodes } = node as { attributes?: any; childNodes?: any };
    let entries: [string, string][];
    if (attributes && typeof attributes.length !== 'number') {
        // An object with the values by name
        entries = Object.entries(attributes);
    } else {
        // Some models have the attributes among the children.
        const nodes: any[] = attributes
            ? Array.from(attributes)
            : Array.from(childNodes ?? []).filter((child: any) => child.nodeType === NodeType.ATTRIBUTE_NODE);
        entries = nodes.map((attribute) => [
            attribute.nodeName ?? attribute.name,
            attribute.nodeValue ?? attribute.value ?? '',
        ]);
    }
    return entries
        .filter(([name]) => name === 'xmlns' || name?.startsWith('xmlns:'))
        .map(([name, uri]) => [name.slice('xmlns:'.length), uri]);
}

function getNamespaceForPrefix(elem: XPathNode, prefix: string): string | null {
    const name = prefix ? `xmlns:${prefix}` : 'xmlns';
    for (let current: XPathNode | null = elem; current; current = current.parentNode as XPathNode | null) {
        const uri =
            current.getAttribute?.(name) ?? getDeclarations(current).find(([declared]) => declared === prefix)?.[1];
        if (uri !== null && uri !== undefined) {
            return uri || null;
        }
    }
    return null;
}
