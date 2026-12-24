/**
 * Gregorian date types: gYearMonth, gYear, gMonthDay, gDay, gMonth
 */

import { XPathAtomicObject, createAtomicObject, isAtomicObject } from './atomic-object';
import { AtomicType, AtomicTypeImpl, XS_NAMESPACE } from './base';
import {
    TIMEZONE_PATTERN,
    createInstant,
    formatTimezone,
    isCalendarDay,
    isXPathDate,
    isXPathDateTime,
    pad,
    parseTimezone,
} from './datetime-types';

type Component = 'year' | 'month' | 'day';

/** A value of one of the gregorian types. It has only the components of its type. */
export interface XPathGregorian extends XPathAtomicObject {
    readonly year?: number;
    readonly month?: number;
    readonly day?: number;
    /** The time zone in minutes from UTC, if there is one. */
    readonly timezoneOffset?: number;
}

const COMPONENTS: Component[] = ['year', 'month', 'day'];
const COMPONENT_PATTERNS = { year: '(-?(?:[1-9]\\d{3,}|0\\d{3}))', month: '(\\d{2})', day: '(\\d{2})' };

/**
 * A date without some of its components. In the text, each one missing at the start is
 * replaced by a hyphen: 2024-05, --05-06, ---06.
 */
abstract class GregorianTypeImpl extends AtomicTypeImpl {
    private readonly regex: RegExp;

    protected constructor(
        name: string,
        baseType: AtomicType,
        private readonly prefix: string,
        private readonly components: Component[]
    ) {
        super(name, XS_NAMESPACE, baseType, undefined);
        const pattern = components.map((component) => COMPONENT_PATTERNS[component]).join('-');
        this.regex = new RegExp(`^${prefix}${pattern}${TIMEZONE_PATTERN}$`);
    }

    validate(value: any): boolean {
        if (typeof value !== 'object' || value === null || value instanceof Date) {
            return false;
        }
        if (isAtomicObject(value)) {
            return value.atomicType === this.name;
        }
        return COMPONENTS.every((component) => component in value === this.components.includes(component));
    }

    cast(value: any): XPathGregorian {
        if (isAtomicObject(value) && value.atomicType === this.name) return value;
        if (isXPathDate(value) || isXPathDateTime(value) || this.validate(value)) {
            return this.create(value, value.timezoneOffset);
        }
        if (typeof value !== 'string') {
            throw new Error(`Cannot cast ${typeof value} to xs:${this.name}`);
        }

        const match = value.trim().match(this.regex);
        if (!match) {
            throw new Error(`Invalid ${this.name} format: "${value}"`);
        }
        const parsed: Partial<Record<Component, number>> = {};
        this.components.forEach((component, i) => {
            parsed[component] = Number(match[i + 1]);
        });
        return this.create(parsed, parseTimezone(match[this.components.length + 1]));
    }

    private create(source: Partial<Record<Component, number>>, timezoneOffset?: number): XPathGregorian {
        const components: Partial<Record<Component | 'timezoneOffset', number>> = {};
        for (const component of this.components) {
            components[component] = source[component];
        }

        // Values are compared by the day they start in. 1972 is a leap year, for February 29.
        const { year = 1972, month = this.name === 'gDay' ? 12 : 1, day = 1 } = components;
        if (!isCalendarDay(year, month, day)) {
            throw new Error(`Invalid ${this.name} value`);
        }
        if (timezoneOffset !== undefined) {
            components.timezoneOffset = timezoneOffset;
        }

        const text = this.components
            .map((component) => {
                const number = components[component] as number;
                return component === 'year' ? `${number < 0 ? '-' : ''}${pad(number, 4)}` : pad(number);
            })
            .join('-');
        const start = createInstant(year, month, day, 0, 0, 0, timezoneOffset ?? -new Date().getTimezoneOffset());
        return createAtomicObject(
            this.name,
            components,
            this.prefix + text + formatTimezone(timezoneOffset),
            String(start.getTime())
        );
    }
}

/**
 * xs:gYearMonth - gregorian year and month: YYYY-MM
 */
export class GYearMonthTypeImpl extends GregorianTypeImpl {
    constructor(baseType: AtomicType) {
        super('gYearMonth', baseType, '', ['year', 'month']);
    }
}

/**
 * xs:gYear - gregorian year: YYYY
 */
export class GYearTypeImpl extends GregorianTypeImpl {
    constructor(baseType: AtomicType) {
        super('gYear', baseType, '', ['year']);
    }
}

/**
 * xs:gMonthDay - gregorian month and day: --MM-DD
 */
export class GMonthDayTypeImpl extends GregorianTypeImpl {
    constructor(baseType: AtomicType) {
        super('gMonthDay', baseType, '--', ['month', 'day']);
    }
}

/**
 * xs:gDay - gregorian day: ---DD
 */
export class GDayTypeImpl extends GregorianTypeImpl {
    constructor(baseType: AtomicType) {
        super('gDay', baseType, '---', ['day']);
    }
}

/**
 * xs:gMonth - gregorian month: --MM
 */
export class GMonthTypeImpl extends GregorianTypeImpl {
    constructor(baseType: AtomicType) {
        super('gMonth', baseType, '--', ['month']);
    }
}
