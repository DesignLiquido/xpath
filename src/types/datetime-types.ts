/**
 * Date and time types: duration, dateTime, date, time
 */

import { AtomicType, AtomicTypeImpl, XS_NAMESPACE } from './base';

/**
 * Parse ISO 8601 duration format
 * Format: [-]P[nY][nM][nD][T[nH][nM][nS]]
 */
export function parseDuration(value: string): {
    negative: boolean;
    years: number;
    months: number;
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
} {
    const match = value.match(
        /^(-)?P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/
    );

    if (!match) {
        throw new Error(`Invalid duration format: "${value}"`);
    }

    // Check that at least one component is present
    const hasComponents = match.slice(2).some((component) => component !== undefined);
    if (!hasComponents) {
        throw new Error(`Invalid duration format: "${value}"`);
    }

    const isNegative = !!match[1];
    const sign = isNegative ? -1 : 1;

    return {
        negative: isNegative,
        years: sign * (parseInt(match[2]) || 0),
        months: sign * (parseInt(match[3]) || 0),
        days: sign * (parseInt(match[4]) || 0),
        hours: sign * (parseInt(match[5]) || 0),
        minutes: sign * (parseInt(match[6]) || 0),
        seconds: sign * (parseFloat(match[7]) || 0),
    };
}

/**
 * Parse ISO 8601 time format
 * Format: HH:MM:SS[.SSS][Z|±HH:MM]
 */
export function parseTime(value: string): {
    hours: number;
    minutes: number;
    seconds: number;
    timezone?: { sign: string; hours: number; minutes: number };
} {
    const match = value.match(/^(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)(?:Z|([+-])(\d{2}):(\d{2}))?$/);

    if (!match) {
        throw new Error(`Invalid time format: "${value}"`);
    }

    const hours = parseInt(match[1], 10);
    const minutes = parseInt(match[2], 10);
    const seconds = parseFloat(match[3]);

    // Validate ranges
    if (hours < 0 || hours > 23) {
        throw new Error(`Invalid hours value: ${hours}`);
    }
    if (minutes < 0 || minutes > 59) {
        throw new Error(`Invalid minutes value: ${minutes}`);
    }
    if (seconds < 0 || seconds >= 60) {
        throw new Error(`Invalid seconds value: ${seconds}`);
    }

    let timezone: { sign: string; hours: number; minutes: number } | undefined;
    if (match[4]) {
        timezone = {
            sign: match[4],
            hours: parseInt(match[5], 10),
            minutes: parseInt(match[6], 10),
        };
    }

    return { hours, minutes, seconds, timezone };
}

/** Date.UTC() and the Date constructor take the years 0 to 99 as 1900 to 1999. This does not. */
function utcMidnight(year: number, month: number, day: number): Date {
    const date = new Date(0);
    date.setUTCFullYear(year, month - 1, day);
    return date;
}

/**
 * A value of type xs:date. As a `Date`, it is the start of the day in its time zone,
 * or in the local time zone if it has none. As a string, it is the date as written.
 *
 * This is not a class that extends `Date`, because that does not work when compiled to ES5.
 */
export interface XPathDate extends Date {
    readonly year: number;
    /** From 1 to 12. */
    readonly month: number;
    readonly day: number;
    /** The time zone in minutes from UTC, if there is one. */
    readonly timezoneOffset?: number;
}

export function isXPathDate(value: any): value is XPathDate {
    return value instanceof Date && 'timezoneOffset' in value;
}

export function createXPathDate(year: number, month: number, day: number, timezoneOffset?: number): XPathDate {
    let date: Date;
    if (timezoneOffset === undefined) {
        date = new Date(2000, 0, 1);
        date.setFullYear(year, month - 1, day);
    } else {
        date = new Date(utcMidnight(year, month, day).getTime() - timezoneOffset * 60000);
    }

    const properties = {
        year,
        month,
        day,
        timezoneOffset,
        toString: () => formatXPathDate(year, month, day, timezoneOffset),
    };
    for (const [name, value] of Object.entries(properties)) {
        Object.defineProperty(date, name, { value });
    }
    return date as XPathDate;
}

function formatXPathDate(year: number, month: number, day: number, timezoneOffset?: number): string {
    const pad = (value: number, length = 2) => String(Math.abs(value)).padStart(length, '0');
    const date = `${year < 0 ? '-' : ''}${pad(year, 4)}-${pad(month)}-${pad(day)}`;
    if (timezoneOffset === undefined) {
        return date;
    }
    if (timezoneOffset === 0) {
        return `${date}Z`;
    }
    const minutes = Math.abs(timezoneOffset);
    return `${date}${timezoneOffset < 0 ? '-' : '+'}${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/**
 * Parses the format of xs:date: YYYY-MM-DD, with an optional time zone.
 */
export function parseXPathDate(value: string): XPathDate {
    const match = value
        .trim()
        .match(/^(-?(?:[1-9]\d{3,}|0\d{3}))-(\d{2})-(\d{2})(?:(Z)|([+-])(0\d|1[0-4]):([0-5]\d))?$/);
    if (!match) {
        throw new Error(`Invalid date value: "${value}"`);
    }

    const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
    // A day that does not exist, such as February 30, ends up in another month.
    const calendarDay = utcMidnight(year, month, day);
    if (calendarDay.getUTCMonth() !== month - 1 || calendarDay.getUTCDate() !== day) {
        throw new Error(`Invalid date value: "${value}"`);
    }

    let timezoneOffset: number | undefined;
    if (match[4]) {
        timezoneOffset = 0;
    } else if (match[5]) {
        const minutes = Number(match[6]) * 60 + Number(match[7]);
        if (minutes > 14 * 60) {
            throw new Error(`Invalid date value: "${value}"`);
        }
        timezoneOffset = match[5] === '-' ? 0 - minutes : minutes;
    }

    return createXPathDate(year, month, day, timezoneOffset);
}

/**
 * xs:duration - duration values
 */
export class DurationTypeImpl extends AtomicTypeImpl {
    constructor(baseType: AtomicType) {
        super('duration', XS_NAMESPACE, baseType, undefined);
    }

    validate(value: any): boolean {
        if (typeof value === 'object' && value !== null && 'years' in value) {
            return true;
        }
        return false;
    }

    cast(value: any): any {
        if (this.validate(value)) return value;
        if (typeof value === 'string') {
            return parseDuration(value);
        }
        throw new Error(`Cannot cast ${typeof value} to xs:duration`);
    }
}

/**
 * xs:dateTime - date and time combined
 */
export class DateTimeTypeImpl extends AtomicTypeImpl {
    constructor(baseType: AtomicType) {
        super('dateTime', XS_NAMESPACE, baseType, undefined);
    }

    validate(value: any): boolean {
        return value instanceof Date && !isXPathDate(value);
    }

    cast(value: any): Date {
        if (isXPathDate(value)) return new Date(value.getTime());
        if (value instanceof Date) return value;
        if (typeof value === 'string') {
            const date = new Date(value);
            if (isNaN(date.getTime())) {
                throw new Error(`Invalid dateTime value: "${value}"`);
            }
            return date;
        }
        throw new Error(`Cannot cast ${typeof value} to xs:dateTime`);
    }
}

/**
 * xs:date - date values (year-month-day)
 */
export class DateTypeImpl extends AtomicTypeImpl {
    constructor(baseType: AtomicType, primitive: AtomicType) {
        super('date', XS_NAMESPACE, baseType, primitive);
    }

    validate(value: any): boolean {
        return isXPathDate(value);
    }

    cast(value: any): XPathDate {
        if (isXPathDate(value)) return value;
        if (value instanceof Date) {
            return createXPathDate(value.getFullYear(), value.getMonth() + 1, value.getDate());
        }
        if (typeof value === 'string') return parseXPathDate(value);
        throw new Error(`Cannot cast ${typeof value} to xs:date`);
    }
}

/**
 * xs:time - time values (hours-minutes-seconds)
 */
export class TimeTypeImpl extends AtomicTypeImpl {
    constructor(baseType: AtomicType, primitive: AtomicType) {
        super('time', XS_NAMESPACE, baseType, primitive);
    }

    validate(value: any): boolean {
        if (typeof value === 'object' && value !== null && 'hours' in value) {
            return true;
        }
        return false;
    }

    cast(value: any): any {
        if (this.validate(value)) return value;
        if (typeof value === 'string') {
            return parseTime(value);
        }
        throw new Error(`Cannot cast ${typeof value} to xs:time`);
    }
}
