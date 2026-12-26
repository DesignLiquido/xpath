/**
 * URI and QName types: anyURI, QName
 */

import { XPathDynamicError } from '../errors';
import { XPathAtomicObject, createAtomicObject, isAtomicObject } from './atomic-object';
import { AtomicType, AtomicTypeImpl, XS_NAMESPACE } from './base';

/** A value of type xs:QName. As a string, it has its prefix but not its namespace. */
export interface XPathQName extends XPathAtomicObject {
    readonly localName: string;
    /** Empty if there is none, or if the prefix could not be resolved. */
    readonly namespaceURI: string;
    readonly prefix?: string;
}

const NCNAME_PATTERN = '[\\p{L}_][\\p{L}\\p{M}\\p{N}_.\u00B7-]*';
const QNAME_REGEX = new RegExp(`^(?:(${NCNAME_PATTERN}):)?(${NCNAME_PATTERN})$`, 'u');

const XML_NAMESPACE = 'http://www.w3.org/XML/1998/namespace';

export function isXPathQName(value: any): value is XPathQName {
    return isAtomicObject(value) && value.atomicType === 'QName';
}

export function createXPathQName(localName: string, namespaceURI: string, prefix?: string): XPathQName {
    // Names are equal whatever their prefix. A prefix that was not resolved has to count.
    const key = !namespaceURI && prefix ? `${prefix}:${localName}` : `{${namespaceURI}}${localName}`;
    return createAtomicObject(
        'QName',
        { localName, namespaceURI, prefix },
        prefix ? `${prefix}:${localName}` : localName,
        key
    );
}

/** Splits a name such as `p:local`. The result is null if it is not a valid one. */
export function parseQName(text: string): { prefix?: string; localName: string } | null {
    const match = text.trim().match(QNAME_REGEX);
    return match && { prefix: match[1], localName: match[2] };
}

/**
 * Sets the namespace of a name that was cast from a string, from the prefixes known to
 * the expression. Any other value is returned as it is.
 * @param namespaces The namespaces, by prefix. If they are not given, the name stays without
 * its namespace. If they are, it is an error if they don't have the prefix.
 */
export function resolveQNamePrefix<T>(value: T, namespaces?: Record<string, string>): T | XPathQName {
    if (!isXPathQName(value) || value.namespaceURI || !value.prefix) {
        return value;
    }

    const { localName, prefix } = value;
    if (prefix === 'xml') {
        return createXPathQName(localName, XML_NAMESPACE, prefix);
    }
    if (!namespaces) {
        return value;
    }
    const uri = Object.prototype.hasOwnProperty.call(namespaces, prefix) ? namespaces[prefix] : undefined;
    if (!uri) {
        throw new XPathDynamicError('FONS0004', `No namespace for prefix: ${prefix}`);
    }
    return createXPathQName(localName, uri, prefix);
}

/**
 * xs:anyURI - Uniform Resource Identifier
 */
export class AnyURITypeImpl extends AtomicTypeImpl {
    constructor(baseType: AtomicType) {
        super('anyURI', XS_NAMESPACE, baseType, undefined);
    }

    validate(value: any): boolean {
        return typeof value === 'string';
    }

    cast(value: any): string {
        if (typeof value === 'string') return value;
        throw new Error(`Cannot cast ${typeof value} to xs:anyURI`);
    }
}

/**
 * xs:QName - qualified name
 */
export class QNameTypeImpl extends AtomicTypeImpl {
    constructor(baseType: AtomicType) {
        super('QName', XS_NAMESPACE, baseType, undefined);
    }

    validate(value: any): boolean {
        return (
            typeof value === 'object' &&
            value !== null &&
            'localName' in value &&
            'namespaceURI' in value
        );
    }

    cast(value: any): XPathQName {
        if (isXPathQName(value)) return value;
        if (this.validate(value)) return createXPathQName(value.localName, value.namespaceURI, value.prefix);
        if (typeof value === 'string') {
            const name = parseQName(value);
            if (name) {
                return createXPathQName(name.localName, '', name.prefix);
            }
        }
        throw new Error(`Cannot cast ${typeof value} to xs:QName`);
    }
}
