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

/**
 * A value of type xs:dateTime. As a `Date`, it is the instant, to the millisecond.
 * As a string, it is the date and time as written.
 */
export interface XPathDateTime extends XPathDate {
    readonly hour: number;
    readonly minute: number;
    /** With decimals, if there are any. */
    readonly second: number;
}

export function isXPathDate(value: any): value is XPathDate {
    return value instanceof Date && 'timezoneOffset' in value && !isXPathDateTime(value);
}

export function isXPathDateTime(value: any): value is XPathDateTime {
    return value instanceof Date && 'hour' in value;
}

export function createXPathDate(year: number, month: number, day: number, timezoneOffset?: number): XPathDate {
    const date = createInstant(year, month, day, 0, 0, 0, timezoneOffset);
    const text = formatDay(year, month, day) + formatTimezone(timezoneOffset);
    return addProperties(date, { year, month, day, timezoneOffset, toString: () => text }) as XPathDate;
}

export function createXPathDateTime(
    year: number,
    month: number,
    day: number,
    hour: number,
    minute: number,
    second: number,
    timezoneOffset?: number
): XPathDateTime {
    const date = createInstant(year, month, day, hour, minute, second, timezoneOffset);
    const [, decimals] = second.toFixed(9).replace(/\.?0+$/, '').split('.');
    const time = `${pad(hour)}:${pad(minute)}:${pad(Math.floor(second))}${decimals ? `.${decimals}` : ''}`;
    const text = `${formatDay(year, month, day)}T${time}${formatTimezone(timezoneOffset)}`;
    return addProperties(date, {
        year,
        month,
        day,
        hour,
        minute,
        second,
        timezoneOffset,
        toString: () => text,
    }) as XPathDateTime;
}

/** Without a time zone, the date and time are local. */
function createInstant(
    year: number,
    month: number,
    day: number,
    hour: number,
    minute: number,
    second: number,
    timezoneOffset?: number
): Date {
    const milliseconds = Math.floor(Number((second * 1000).toFixed(6)));
    if (timezoneOffset === undefined) {
        const date = new Date(2000, 0, 1);
        date.setFullYear(year, month - 1, day);
        date.setHours(hour, minute, 0, milliseconds);
        return date;
    }
    const minutes = hour * 60 + minute - timezoneOffset;
    return new Date(utcMidnight(year, month, day).getTime() + minutes * 60000 + milliseconds);
}

function addProperties(date: Date, properties: Record<string, any>): Date {
    for (const [name, value] of Object.entries(properties)) {
        Object.defineProperty(date, name, { value });
    }
    return date;
}

function pad(value: number, length = 2): string {
    return String(Math.abs(value)).padStart(length, '0');
}

function formatDay(year: number, month: number, day: number): string {
    return `${year < 0 ? '-' : ''}${pad(year, 4)}-${pad(month)}-${pad(day)}`;
}

function formatTimezone(timezoneOffset?: number): string {
    if (timezoneOffset === undefined) {
        return '';
    }
    if (timezoneOffset === 0) {
        return 'Z';
    }
    const minutes = Math.abs(timezoneOffset);
    return `${timezoneOffset < 0 ? '-' : '+'}${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

const DAY_PATTERN = '(-?(?:[1-9]\\d{3,}|0\\d{3}))-(\\d{2})-(\\d{2})';
const TIMEZONE_PATTERN = '(Z|[+-](?:(?:0\\d|1[0-3]):[0-5]\\d|14:00))?';
const DATE_REGEX = new RegExp(`^${DAY_PATTERN}${TIMEZONE_PATTERN}$`);
const DATE_TIME_REGEX = new RegExp(`^${DAY_PATTERN}T(\\d{2}):(\\d{2}):(\\d{2})(\\.\\d+)?${TIMEZONE_PATTERN}$`);

/** Whether the day exists. If not, as in February 30, `Date` moves it to another month. */
function isCalendarDay(year: number, month: number, day: number): boolean {
    const date = utcMidnight(year, month, day);
    return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function parseTimezone(timezone?: string): number | undefined {
    if (!timezone) {
        return undefined;
    }
    if (timezone === 'Z') {
        return 0;
    }
    const minutes = Number(timezone.slice(1, 3)) * 60 + Number(timezone.slice(4));
    return timezone[0] === '-' ? 0 - minutes : minutes;
}

/**
 * Parses the format of xs:date: YYYY-MM-DD, with an optional time zone.
 */
export function parseXPathDate(value: string): XPathDate {
    const match = value.trim().match(DATE_REGEX);
    const [year, month, day] = (match ?? []).slice(1, 4).map(Number);
    if (!match || !isCalendarDay(year, month, day)) {
        throw new Error(`Invalid date value: "${value}"`);
    }
    return createXPathDate(year, month, day, parseTimezone(match[4]));
}

/**
 * Parses the format of xs:dateTime: YYYY-MM-DDThh:mm:ss, with optional decimals and time zone.
 */
export function parseXPathDateTime(value: string): XPathDateTime {
    const match = value.trim().match(DATE_TIME_REGEX);
    const [year, month, day, hour, minute, wholeSeconds] = (match ?? []).slice(1, 7).map(Number);
    // Nanoseconds are enough. More digits would not fit in a number.
    const second = wholeSeconds + Number((match?.[7] ?? '.0').slice(0, 10));
    const isEndOfDay = hour === 24 && minute === 0 && second === 0;
    if (
        !match ||
        !isCalendarDay(year, month, day) ||
        (hour > 23 && !isEndOfDay) ||
        minute > 59 ||
        wholeSeconds > 59
    ) {
        throw new Error(`Invalid dateTime value: "${value}"`);
    }

    const timezoneOffset = parseTimezone(match[8]);
    if (isEndOfDay) {
        const nextDay = utcMidnight(year, month, day + 1);
        return createXPathDateTime(
            nextDay.getUTCFullYear(),
            nextDay.getUTCMonth() + 1,
            nextDay.getUTCDate(),
            0,
            0,
            0,
            timezoneOffset
        );
    }
    return createXPathDateTime(year, month, day, hour, minute, second, timezoneOffset);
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

    cast(value: any): XPathDateTime {
        if (isXPathDateTime(value)) return value;
        if (isXPathDate(value)) {
            return createXPathDateTime(value.year, value.month, value.day, 0, 0, 0, value.timezoneOffset);
        }
        if (value instanceof Date) {
            return createXPathDateTime(
                value.getFullYear(),
                value.getMonth() + 1,
                value.getDate(),
                value.getHours(),
                value.getMinutes(),
                value.getSeconds() + value.getMilliseconds() / 1000
            );
        }
        if (typeof value === 'string') return parseXPathDateTime(value);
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
        if (isXPathDateTime(value)) {
            return createXPathDate(value.year, value.month, value.day, value.timezoneOffset);
        }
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
