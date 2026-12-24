/**
 * Values of the atomic types that have no counterpart in JavaScript, such as xs:duration
 * or xs:gYear, are objects with their components.
 */

import { typeMismatch } from '../errors';

export interface XPathAtomicObject {
    /** The local name of the type, such as `duration`. */
    readonly atomicType: string;
    /** The type whose values this one can be equal to: `duration` for all the durations. */
    readonly primitiveType: string;
    /** Two values of the same primitive type are equal if their keys are. */
    readonly comparisonKey: string;
    /** The position among the values of the type, for the types that have an order. */
    readonly order?: number;
    /** The value cast to xs:string. */
    toString(): string;
}

export function isAtomicObject(value: any): value is XPathAtomicObject {
    return typeof value === 'object' && value !== null && typeof value.atomicType === 'string';
}

/**
 * Makes an atomic value from its components.
 */
export function createAtomicObject<T extends object>(
    atomicType: string,
    components: T,
    text: string,
    comparisonKey: string,
    { primitiveType = atomicType, order }: { primitiveType?: string; order?: number } = {}
): T & XPathAtomicObject {
    return addProperties(components, {
        atomicType,
        primitiveType,
        comparisonKey,
        order,
        toString: () => text,
    }) as T & XPathAtomicObject;
}

/**
 * Gives two strings or numbers that compare as the values do.
 * @param isEquality Whether the values are compared for equality, not for order.
 */
export function getComparableValues(
    left: XPathAtomicObject,
    right: XPathAtomicObject,
    isEquality: boolean
): [string, string] | [number, number] {
    if (left.primitiveType !== right.primitiveType) {
        throw typeMismatch(`xs:${left.atomicType}`, `xs:${right.atomicType}`, 'comparison');
    }
    if (isEquality) {
        return [left.comparisonKey, right.comparisonKey];
    }
    if (left.atomicType !== right.atomicType || left.order === undefined || right.order === undefined) {
        throw typeMismatch('values with an order', `xs:${left.atomicType} and xs:${right.atomicType}`, 'comparison');
    }
    return [left.order, right.order];
}

/** Adds properties that are not listed with the components of the value. */
export function addProperties<T>(target: T, properties: Record<string, any>): T {
    for (const [name, value] of Object.entries(properties)) {
        Object.defineProperty(target, name, { value });
    }
    return target;
}
