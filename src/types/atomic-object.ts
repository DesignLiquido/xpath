/**
 * Values of the atomic types that have no counterpart in JavaScript, such as xs:duration
 * or xs:gYear, are objects with their components.
 */

export interface XPathAtomicObject {
    /** The local name of the type, such as `duration`. */
    readonly atomicType: string;
    /** Two values of the same type are equal if their keys are. These types have no order. */
    readonly comparisonKey: string;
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
    comparisonKey: string
): T & XPathAtomicObject {
    return addProperties(components, { atomicType, comparisonKey, toString: () => text }) as T & XPathAtomicObject;
}

/** Adds properties that are not listed with the components of the value. */
export function addProperties<T>(target: T, properties: Record<string, any>): T {
    for (const [name, value] of Object.entries(properties)) {
        Object.defineProperty(target, name, { value });
    }
    return target;
}
