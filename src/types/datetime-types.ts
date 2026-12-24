/**
 * Date and time types: duration, dateTime, date, time
 */

import { XPathAtomicObject, addProperties, createAtomicObject, isAtomicObject } from './atomic-object';
import { AtomicType, AtomicTypeImpl, XS_NAMESPACE } from './base';

/**
 * A value of type xs:duration, or of xs:yearMonthDuration or xs:dayTimeDuration, which are
 * derived from it. If it is negative, so are its components.
 */
export interface XPathDuration extends XPathAtomicObject {
    readonly negative: boolean;
    readonly years: number;
    readonly months: number;
    readonly days: number;
    readonly hours: number;
    readonly minutes: number;
    /** With decimals, if there are any. */
    readonly seconds: number;
}

/**
 * Parse ISO 8601 duration format
 * Format: [-]P[nY][nM][nD][T[nH][nM][nS]]
 */
export function parseDuration(value: string): XPathDuration {
    const match = value.trim().match(
        /^(-)?P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/
    );

    if (!match) {
        throw new Error(`Invalid duration format: "${value}"`);
    }

    // Check that at least one component is present
    const hasComponents = match.slice(2).some((component) => component !== undefined);
    if (!hasComponents || value.trim().endsWith('T')) {
        throw new Error(`Invalid duration format: "${value}"`);
    }

    const isNegative = !!match[1];
    // Zero stays as it is: it must not become -0.
    const signed = (value: number) => (isNegative && value ? -value : value || 0);

    return createXPathDuration({
        negative: isNegative,
        years: signed(parseInt(match[2])),
        months: signed(parseInt(match[3])),
        days: signed(parseInt(match[4])),
        hours: signed(parseInt(match[5])),
        minutes: signed(parseInt(match[6])),
        seconds: signed(parseFloat(match[7])),
    });
}

interface DurationComponents {
    negative?: boolean;
    years?: number;
    months?: number;
    days?: number;
    hours?: number;
    minutes?: number;
    seconds?: number;
}

export type DurationTypeName = 'duration' | 'yearMonthDuration' | 'dayTimeDuration';

/**
 * As a string, a duration is in its canonical form: P13M is P1Y1M, and PT36H is P1DT12H.
 * The derived types drop the components that they don't have.
 */
export function createXPathDuration(
    components: DurationComponents,
    typeName: DurationTypeName = 'duration'
): XPathDuration {
    const { years = 0, months = 0 } = typeName === 'dayTimeDuration' ? {} : components;
    const { days = 0, hours = 0, minutes = 0, seconds = 0 } = typeName === 'yearMonthDuration' ? {} : components;
    const totalMonths = years * 12 + months;
    const totalSeconds = Number((((days * 24 + hours) * 60 + minutes) * 60 + seconds).toFixed(9));
    const text = formatDuration(totalMonths, totalSeconds);
    // Only durations of the same unit have an order: a month can be shorter or longer than 30 days.
    const order = { duration: undefined, yearMonthDuration: totalMonths, dayTimeDuration: totalSeconds }[typeName];
    return createAtomicObject(
        typeName,
        { negative: text[0] === '-', years, months, days, hours, minutes, seconds },
        typeName === 'yearMonthDuration' && totalMonths === 0 ? 'P0M' : text,
        text,
        { primitiveType: 'duration', order }
    );
}

function formatDuration(totalMonths: number, totalSeconds: number): string {
    const part = (value: number, unit: string) => (value ? `${value}${unit}` : '');
    const months = Math.abs(totalMonths);
    const seconds = Math.abs(totalSeconds);
    const wholeSeconds = Math.floor(seconds);

    const decimals = formatDecimals(seconds);
    const secondsPart = wholeSeconds % 60 || decimals ? `${wholeSeconds % 60}${decimals}S` : '';
    const date =
        part(Math.floor(months / 12), 'Y') + part(months % 12, 'M') + part(Math.floor(wholeSeconds / 86400), 'D');
    const time =
        part(Math.floor(wholeSeconds / 3600) % 24, 'H') + part(Math.floor(wholeSeconds / 60) % 60, 'M') + secondsPart;

    if (!date && !time) {
        return 'PT0S';
    }
    return `${totalMonths < 0 || totalSeconds < 0 ? '-' : ''}P${date}${time ? `T${time}` : ''}`;
}

/** The decimals of a number with their point, or nothing if it has none. */
function formatDecimals(value: number): string {
    const [, decimals] = value.toFixed(9).replace(/\.?0+$/, '').split('.');
    return decimals ? `.${decimals}` : '';
}

/**
 * A value of type xs:time. As a string, it is the time as written.
 */
export interface XPathTime {
    readonly hours: number;
    readonly minutes: number;
    /** With decimals, if there are any. */
    readonly seconds: number;
    readonly timezone?: { sign: string; hours: number; minutes: number };
    /** The time zone in minutes from UTC, if there is one. */
    readonly timezoneOffset?: number;
    /**
     * The instant at which it is this time on a fixed day, in milliseconds. It is only
     * meant to compare times. Without a time zone, the time is in the current local one.
     */
    getTime(): number;
    toString(): string;
}

export function isXPathTime(value: any): value is XPathTime {
    return (
        typeof value === 'object' &&
        value !== null &&
        !(value instanceof Date) &&
        'hours' in value &&
        typeof value.getTime === 'function'
    );
}

export function createXPathTime(
    hours: number,
    minutes: number,
    seconds: number,
    timezoneOffset?: number
): XPathTime {
    const time: any = { hours, minutes, seconds };
    if (timezoneOffset !== undefined) {
        const offset = Math.abs(timezoneOffset);
        time.timezone = {
            sign: timezoneOffset < 0 ? '-' : '+',
            hours: Math.floor(offset / 60),
            minutes: offset % 60,
        };
    }

    const text = formatTime(hours, minutes, seconds) + formatTimezone(timezoneOffset);
    return addProperties(time, {
        timezoneOffset,
        getTime: () =>
            createInstant(
                1972,
                12,
                31,
                hours,
                minutes,
                seconds,
                timezoneOffset ?? -new Date().getTimezoneOffset()
            ).getTime(),
        toString: () => text,
    });
}

/**
 * Parses the format of xs:time: hh:mm:ss, with optional decimals and time zone.
 */
export function parseTime(value: string): XPathTime {
    const match = value.trim().match(TIME_REGEX);
    const time = match && parseClock(match[1], match[2], match[3], match[4]);
    if (!match || !time) {
        throw new Error(`Invalid time format: "${value}"`);
    }
    return createXPathTime(time.hour % 24, time.minute, time.second, parseTimezone(match[5]));
}

/** Date.UTC() and the Date constructor take the years 0 to 99 as 1900 to 1999. This does not. */
export function utcMidnight(year: number, month: number, day: number): Date {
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
    const text = `${formatDay(year, month, day)}T${formatTime(hour, minute, second)}${formatTimezone(timezoneOffset)}`;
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
export function createInstant(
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

export function pad(value: number, length = 2): string {
    return String(Math.abs(value)).padStart(length, '0');
}

function formatDay(year: number, month: number, day: number): string {
    return `${year < 0 ? '-' : ''}${pad(year, 4)}-${pad(month)}-${pad(day)}`;
}

function formatTime(hour: number, minute: number, second: number): string {
    return `${pad(hour)}:${pad(minute)}:${pad(Math.floor(second))}${formatDecimals(second)}`;
}

export function formatTimezone(timezoneOffset?: number): string {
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
export const TIMEZONE_PATTERN = '(Z|[+-](?:(?:0\\d|1[0-3]):[0-5]\\d|14:00))?';
const TIME_PATTERN = '(\\d{2}):(\\d{2}):(\\d{2})(\\.\\d+)?';
const DATE_REGEX = new RegExp(`^${DAY_PATTERN}${TIMEZONE_PATTERN}$`);
const DATE_TIME_REGEX = new RegExp(`^${DAY_PATTERN}T${TIME_PATTERN}${TIMEZONE_PATTERN}$`);
const TIME_REGEX = new RegExp(`^${TIME_PATTERN}${TIMEZONE_PATTERN}$`);

/** Whether the day exists. If not, as in February 30, `Date` moves it to another month. */
export function isCalendarDay(year: number, month: number, day: number): boolean {
    const date = utcMidnight(year, month, day);
    return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** The parts of a time, or null if there is no such time. The hour can be 24 only in 24:00:00. */
function parseClock(
    hours: string,
    minutes: string,
    seconds: string,
    decimals?: string
): { hour: number; minute: number; second: number } | null {
    const [hour, minute] = [Number(hours), Number(minutes)];
    // Nanoseconds are enough. More digits would not fit in a number.
    const second = Number(seconds) + Number((decimals ?? '.0').slice(0, 10));
    const isEndOfDay = hour === 24 && minute === 0 && second === 0;
    if ((hour > 23 && !isEndOfDay) || minute > 59 || Number(seconds) > 59) {
        return null;
    }
    return { hour, minute, second };
}

export function parseTimezone(timezone?: string): number | undefined {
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
    const [year, month, day] = (match ?? []).slice(1, 4).map(Number);
    const time = match && parseClock(match[4], match[5], match[6], match[7]);
    if (!match || !time || !isCalendarDay(year, month, day)) {
        throw new Error(`Invalid dateTime value: "${value}"`);
    }

    const timezoneOffset = parseTimezone(match[8]);
    if (time.hour === 24) {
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
    return createXPathDateTime(year, month, day, time.hour, time.minute, time.second, timezoneOffset);
}

/**
 * xs:duration - duration values
 */
export class DurationTypeImpl extends AtomicTypeImpl {
    constructor(baseType: AtomicType) {
        super('duration', XS_NAMESPACE, baseType, undefined);
    }

    validate(value: any): boolean {
        return typeof value === 'object' && value !== null && 'years' in value;
    }

    cast(value: any): any {
        if (isAtomicObject(value) && value.atomicType === 'duration') return value;
        if (this.validate(value)) return createXPathDuration(value);
        if (typeof value === 'string') {
            return parseDuration(value);
        }
        throw new Error(`Cannot cast ${typeof value} to xs:duration`);
    }
}

/**
 * xs:yearMonthDuration (years and months) and xs:dayTimeDuration (days to seconds)
 */
export class DerivedDurationTypeImpl extends AtomicTypeImpl {
    constructor(
        private readonly typeName: 'yearMonthDuration' | 'dayTimeDuration',
        baseType: AtomicType
    ) {
        super(typeName, XS_NAMESPACE, baseType, baseType);
    }

    validate(value: any): boolean {
        return isAtomicObject(value) && value.atomicType === this.typeName;
    }

    cast(value: any): XPathDuration {
        if (this.validate(value)) return value;
        // A string can't have the components of the other type, but a duration loses them.
        const otherComponents = this.typeName === 'yearMonthDuration' ? /[DT]/ : /^[^T]*[YM]/;
        if (typeof value === 'string' && otherComponents.test(value)) {
            throw new Error(`Invalid ${this.typeName} format: "${value}"`);
        }
        return createXPathDuration(this.baseType!.cast(value), this.typeName);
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
        // Durations have hours as well.
        return typeof value === 'object' && value !== null && 'hours' in value && !('years' in value);
    }

    cast(value: any): XPathTime {
        if (isXPathTime(value)) return value;
        if (isXPathDateTime(value)) {
            return createXPathTime(value.hour, value.minute, value.second, value.timezoneOffset);
        }
        if (this.validate(value)) {
            const { hours, minutes, seconds, timezone } = value;
            const offset = timezone && timezone.hours * 60 + timezone.minutes;
            return createXPathTime(hours, minutes, seconds, timezone?.sign === '-' ? 0 - offset : offset);
        }
        if (typeof value === 'string') {
            return parseTime(value);
        }
        throw new Error(`Cannot cast ${typeof value} to xs:time`);
    }
}
