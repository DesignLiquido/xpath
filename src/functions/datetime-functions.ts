/**
 * XPath 2.0 Date/Time Functions
 *
 * Reference: https://www.w3.org/TR/xpath-functions/#dates-times
 */

import { XPathContext, XPathResult } from '../context';
import { XPathDynamicError } from '../errors';
import {
    XPathDate,
    XPathDateTime,
    XPathDuration,
    XPathTime,
    createXPathDate,
    createXPathDateTime,
    createXPathDuration,
    isXPathDate,
    isXPathDateTime,
    parseDuration as parseXPathDuration,
    parseXPathDate,
    parseXPathDateTime,
    utcMidnight,
} from '../types/datetime-types';

// ============================================================================
// Constructor Function
// ============================================================================

/**
 * fn:dateTime($arg1 as xs:date?, $arg2 as xs:time?) as xs:dateTime?
 * Joins a date and a time. The time zone may come from any of them, or from both if it is
 * the same.
 */
export function dateTime(date: XPathDate, time: XPathTime): XPathDateTime {
    const isConflict =
        date.timezoneOffset !== undefined &&
        time.timezoneOffset !== undefined &&
        date.timezoneOffset !== time.timezoneOffset;
    if (isConflict) {
        throw new XPathDynamicError('FORG0008', `dateTime(): ${date} and ${time} have different time zones`);
    }
    return createXPathDateTime(
        date.year,
        date.month,
        date.day,
        time.hours,
        time.minutes,
        time.seconds,
        date.timezoneOffset ?? time.timezoneOffset
    );
}

// ============================================================================
// Current Date/Time Functions
// ============================================================================

/**
 * fn:current-dateTime() as xs:dateTime
 * Returns the current date and time.
 */
export function currentDateTime(context: XPathContext): string {
    const offset = getImplicitOffset(context);
    return formatDateTime(getCurrentTime(context, offset), offset);
}

/**
 * fn:current-date() as xs:date
 * Returns the current date.
 */
export function currentDate(context: XPathContext): string {
    const offset = getImplicitOffset(context);
    return formatDate(getCurrentTime(context, offset), offset);
}

/**
 * fn:current-time() as xs:time
 * Returns the current time.
 */
export function currentTime(context: XPathContext): string {
    const offset = getImplicitOffset(context);
    return formatTime(getCurrentTime(context, offset), offset);
}

/**
 * fn:implicit-timezone() as xs:dayTimeDuration
 * Returns the value of the implicit timezone property from the dynamic context.
 */
export function implicitTimezone(context: XPathContext): string {
    return formatTimezoneAsDuration(getImplicitOffset(context));
}

/** The implicit time zone in minutes from UTC. It is the local one, unless the context has another. */
function getImplicitOffset(context?: XPathContext): number {
    const now = context?.currentDateTime ?? new Date();
    return normalizeTimezone(context?.implicitTimezone, -now.getTimezoneOffset());
}

/** A date whose UTC components are those of the current time in the given time zone. */
function getCurrentTime(context: XPathContext, offset: number): Date {
    const now = context.currentDateTime ?? new Date();
    return new Date(now.getTime() + offset * 60000);
}

// ============================================================================
// Component Extraction from dateTime
// ============================================================================

/**
 * fn:year-from-dateTime($arg as xs:dateTime?) as xs:integer?
 * Returns the year component from a dateTime value.
 */
export function yearFromDateTime(arg: XPathResult): number | null {
    return getComponents(arg)?.year ?? null;
}

/**
 * fn:month-from-dateTime($arg as xs:dateTime?) as xs:integer?
 * Returns the month component from a dateTime value.
 */
export function monthFromDateTime(arg: XPathResult): number | null {
    return getComponents(arg)?.month ?? null;
}

/**
 * fn:day-from-dateTime($arg as xs:dateTime?) as xs:integer?
 * Returns the day component from a dateTime value.
 */
export function dayFromDateTime(arg: XPathResult): number | null {
    return getComponents(arg)?.day ?? null;
}

/**
 * fn:hours-from-dateTime($arg as xs:dateTime?) as xs:integer?
 * Returns the hours component from a dateTime value.
 */
export function hoursFromDateTime(arg: XPathResult): number | null {
    return getComponents(arg)?.hour ?? null;
}

/**
 * fn:minutes-from-dateTime($arg as xs:dateTime?) as xs:integer?
 * Returns the minutes component from a dateTime value.
 */
export function minutesFromDateTime(arg: XPathResult): number | null {
    return getComponents(arg)?.minute ?? null;
}

/**
 * fn:seconds-from-dateTime($arg as xs:dateTime?) as xs:decimal?
 * Returns the seconds component from a dateTime value.
 */
export function secondsFromDateTime(arg: XPathResult): number | null {
    return getComponents(arg)?.second ?? null;
}

/**
 * fn:timezone-from-dateTime($arg as xs:dateTime?) as xs:dayTimeDuration?
 * Returns the timezone component from a dateTime value.
 */
export function timezoneFromDateTime(arg: XPathResult): string | null {
    const str = toString(arg);
    if (!str) return null;

    const tzMatch = str.match(/([+-]\d{2}:\d{2}|Z)$/);
    if (!tzMatch) return null;

    const tz = tzMatch[1];
    if (tz === 'Z') return 'PT0S';

    const [hours, mins] = tz.split(':').map(Number);
    const totalMinutes = Math.abs(hours) * 60 + Math.abs(mins);
    const sign = tz.startsWith('-') ? '-' : '';

    return formatTimezoneAsDuration(sign === '-' ? -totalMinutes : totalMinutes);
}

// ============================================================================
// Component Extraction from date
// ============================================================================

/**
 * fn:year-from-date($arg as xs:date?) as xs:integer?
 * Returns the year component from a date value.
 */
export function yearFromDate(arg: XPathResult): number | null {
    return yearFromDateTime(arg);
}

/**
 * fn:month-from-date($arg as xs:date?) as xs:integer?
 * Returns the month component from a date value.
 */
export function monthFromDate(arg: XPathResult): number | null {
    return monthFromDateTime(arg);
}

/**
 * fn:day-from-date($arg as xs:date?) as xs:integer?
 * Returns the day component from a date value.
 */
export function dayFromDate(arg: XPathResult): number | null {
    return dayFromDateTime(arg);
}

/**
 * fn:timezone-from-date($arg as xs:date?) as xs:dayTimeDuration?
 * Returns the timezone component from a date value.
 */
export function timezoneFromDate(arg: XPathResult): string | null {
    return timezoneFromDateTime(arg);
}

// ============================================================================
// Component Extraction from time
// ============================================================================

/**
 * fn:hours-from-time($arg as xs:time?) as xs:integer?
 * Returns the hours component from a time value.
 */
export function hoursFromTime(arg: XPathResult): number | null {
    const str = toString(arg);
    if (!str) return null;

    // Parse time format: HH:MM:SS.sss(timezone)?
    const timeMatch = str.match(/^(\d{2}):/);
    return timeMatch ? parseInt(timeMatch[1], 10) : null;
}

/**
 * fn:minutes-from-time($arg as xs:time?) as xs:integer?
 * Returns the minutes component from a time value.
 */
export function minutesFromTime(arg: XPathResult): number | null {
    const str = toString(arg);
    if (!str) return null;

    const timeMatch = str.match(/^\d{2}:(\d{2}):/);
    return timeMatch ? parseInt(timeMatch[1], 10) : null;
}

/**
 * fn:seconds-from-time($arg as xs:time?) as xs:decimal?
 * Returns the seconds component from a time value.
 */
export function secondsFromTime(arg: XPathResult): number | null {
    const str = toString(arg);
    if (!str) return null;

    const timeMatch = str.match(/^\d{2}:\d{2}:(\d{2}(?:\.\d+)?)/);
    return timeMatch ? parseFloat(timeMatch[1]) : null;
}

/**
 * fn:timezone-from-time($arg as xs:time?) as xs:dayTimeDuration?
 * Returns the timezone component from a time value.
 */
export function timezoneFromTime(arg: XPathResult): string | null {
    return timezoneFromDateTime(arg);
}

// ============================================================================
// Component Extraction from duration
// ============================================================================

/**
 * fn:years-from-duration($arg as xs:duration?) as xs:integer?
 * Returns the years component from a duration value.
 */
export function yearsFromDuration(arg: XPathResult): number | null {
    const duration = parseDuration(arg);
    return duration ? duration.years : null;
}

/**
 * fn:months-from-duration($arg as xs:duration?) as xs:integer?
 * Returns the months component from a duration value.
 */
export function monthsFromDuration(arg: XPathResult): number | null {
    const duration = parseDuration(arg);
    return duration ? duration.months : null;
}

/**
 * fn:days-from-duration($arg as xs:duration?) as xs:integer?
 * Returns the days component from a duration value.
 */
export function daysFromDuration(arg: XPathResult): number | null {
    const duration = parseDuration(arg);
    return duration ? duration.days : null;
}

/**
 * fn:hours-from-duration($arg as xs:duration?) as xs:integer?
 * Returns the hours component from a duration value.
 */
export function hoursFromDuration(arg: XPathResult): number | null {
    const duration = parseDuration(arg);
    return duration ? duration.hours : null;
}

/**
 * fn:minutes-from-duration($arg as xs:duration?) as xs:integer?
 * Returns the minutes component from a duration value.
 */
export function minutesFromDuration(arg: XPathResult): number | null {
    const duration = parseDuration(arg);
    return duration ? duration.minutes : null;
}

/**
 * fn:seconds-from-duration($arg as xs:duration?) as xs:decimal?
 * Returns the seconds component from a duration value.
 */
export function secondsFromDuration(arg: XPathResult): number | null {
    const duration = parseDuration(arg);
    return duration ? duration.seconds : null;
}

// ============================================================================
// Timezone Adjustment Functions
// ============================================================================

/**
 * fn:adjust-dateTime-to-timezone($arg as xs:dateTime?) as xs:dateTime?
 * fn:adjust-dateTime-to-timezone($arg as xs:dateTime?, $timezone as xs:dayTimeDuration?) as xs:dateTime?
 * Adjusts a dateTime value to a specific timezone.
 */
export function adjustDateTimeToTimezone(
    arg: XPathResult,
    timezone?: XPathResult,
    context?: XPathContext
): string | null {
    return adjustTimezone(arg, timezone, context)?.toString() ?? null;
}

/**
 * fn:adjust-date-to-timezone($arg as xs:date?) as xs:date?
 * fn:adjust-date-to-timezone($arg as xs:date?, $timezone as xs:dayTimeDuration?) as xs:date?
 * Adjusts a date value to a specific timezone.
 */
export function adjustDateToTimezone(
    arg: XPathResult,
    timezone?: XPathResult,
    context?: XPathContext
): string | null {
    const result = adjustTimezone(arg, timezone, context);
    return result && createXPathDate(result.year, result.month, result.day, result.timezoneOffset).toString();
}

/**
 * fn:adjust-time-to-timezone($arg as xs:time?) as xs:time?
 * fn:adjust-time-to-timezone($arg as xs:time?, $timezone as xs:dayTimeDuration?) as xs:time?
 * Adjusts a time value to a specific timezone.
 */
export function adjustTimeToTimezone(
    arg: XPathResult,
    timezone?: XPathResult,
    context?: XPathContext
): string | null {
    const str = toString(arg);
    if (!str) return null;

    // Prepend a dummy date for parsing
    const fullDateTime = `2000-01-01T${str}`;
    const result = adjustDateTimeToTimezone(fullDateTime, timezone, context);
    if (!result) return null;

    // Extract just the time part
    const timeStart = result.indexOf('T') + 1;
    return result.substring(timeStart);
}

/**
 * The date and time at the same instant in another time zone. If it has no time zone, or
 * if the new one is the empty sequence, only the time zone changes.
 */
function adjustTimezone(arg: XPathResult, timezone?: XPathResult, context?: XPathContext): XPathDateTime | null {
    const value = getComponents(arg);
    if (!value) return null;

    const { year, month, day, hour, minute, second, timezoneOffset } = value;
    const targetOffset = getTargetOffset(timezone, context);
    if (timezoneOffset === undefined || targetOffset === undefined) {
        return createXPathDateTime(year, month, day, hour, minute, second, targetOffset);
    }

    const adjusted = utcMidnight(year, month, day);
    adjusted.setUTCMinutes(hour * 60 + minute + targetOffset - timezoneOffset);
    return createXPathDateTime(
        adjusted.getUTCFullYear(),
        adjusted.getUTCMonth() + 1,
        adjusted.getUTCDate(),
        adjusted.getUTCHours(),
        adjusted.getUTCMinutes(),
        second,
        targetOffset
    );
}

/** In minutes from UTC, or undefined to remove the time zone. */
function getTargetOffset(timezone?: XPathResult, context?: XPathContext): number | undefined {
    if (timezone === undefined) {
        return getImplicitOffset(context);
    }
    if (timezone === null || (Array.isArray(timezone) && timezone.length === 0)) {
        return undefined;
    }
    const minutes = parseDurationToMinutes(toString(timezone));
    if (Math.abs(minutes) > 14 * 60 || minutes % 1 !== 0) {
        throw new XPathDynamicError(
            'FODT0003',
            `Invalid time zone: ${toString(timezone)}. It must be a number of minutes, from -PT14H to PT14H.`
        );
    }
    return minutes;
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
    if (typeof value === 'object' && value !== null && 'textContent' in value) {
        return (value as { textContent?: string }).textContent ?? '';
    }
    return String(value);
}

interface DateTimeComponents {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
    second: number;
    /** In minutes from UTC, if there is a time zone. */
    timezoneOffset?: number;
}

/**
 * The components of a date or dateTime, or of a string or node with one. They are the ones
 * written, in their own time zone, so they don't depend on the local one.
 */
function getComponents(value: XPathResult): DateTimeComponents | null {
    const item: any = Array.isArray(value) ? value[0] : value;
    const date = item instanceof Date ? item : parseDateTime(toString(item));
    if (!date || isXPathDateTime(date)) {
        return date as XPathDateTime | null;
    }
    if (isXPathDate(date)) {
        const { year, month, day, timezoneOffset } = date;
        return { year, month, day, hour: 0, minute: 0, second: 0, timezoneOffset };
    }

    // Other dates have no time zone of their own.
    return {
        year: date.getFullYear(),
        month: date.getMonth() + 1,
        day: date.getDate(),
        hour: date.getHours(),
        minute: date.getMinutes(),
        second: date.getSeconds() + date.getMilliseconds() / 1000,
        timezoneOffset: -date.getTimezoneOffset(),
    };
}

function parseDateTime(text: string): Date | null {
    if (!text) return null;

    for (const parse of [parseXPathDateTime, parseXPathDate]) {
        try {
            return parse(text);
        } catch {
            // It is in another format.
        }
    }

    const date = new Date(text);
    return isNaN(date.getTime()) ? null : date;
}

/** The components as in the canonical form: PT36H has 1 day and 12 hours. If it is negative, so are they. */
function parseDuration(value: XPathResult): XPathDuration | null {
    try {
        return parseXPathDuration(parseXPathDuration(toString(value)).toString());
    } catch {
        return null;
    }
}

function parseDurationToMinutes(duration: string): number {
    const { order = 0 } = createXPathDuration(parseXPathDuration(duration), 'dayTimeDuration');
    return order / 60;
}

function formatDateTime(dt: Date, timezoneOffset?: number): string {
    const year = dt.getUTCFullYear();
    const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const day = String(dt.getUTCDate()).padStart(2, '0');
    const hours = String(dt.getUTCHours()).padStart(2, '0');
    const minutes = String(dt.getUTCMinutes()).padStart(2, '0');
    const seconds = String(dt.getUTCSeconds()).padStart(2, '0');
    const ms = dt.getUTCMilliseconds();

    let result = `${year}-${month}-${day}T${hours}:${minutes}:${seconds}`;
    if (ms > 0) {
        result += `.${String(ms).padStart(3, '0')}`;
    }

    if (timezoneOffset !== undefined) {
        result += formatTimezoneOffset(timezoneOffset);
    }

    return result;
}

function formatDate(dt: Date, timezoneOffset?: number): string {
    const year = dt.getUTCFullYear();
    const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const day = String(dt.getUTCDate()).padStart(2, '0');

    let result = `${year}-${month}-${day}`;
    if (timezoneOffset !== undefined) {
        result += formatTimezoneOffset(timezoneOffset);
    }

    return result;
}

function formatTime(dt: Date, timezoneOffset?: number): string {
    const hours = String(dt.getUTCHours()).padStart(2, '0');
    const minutes = String(dt.getUTCMinutes()).padStart(2, '0');
    const seconds = String(dt.getUTCSeconds()).padStart(2, '0');
    const ms = dt.getMilliseconds();

    let result = `${hours}:${minutes}:${seconds}`;
    if (ms > 0) {
        result += `.${String(ms).padStart(3, '0')}`;
    }

    if (timezoneOffset !== undefined) {
        result += formatTimezoneOffset(timezoneOffset);
    }

    return result;
}

function formatTimezoneOffset(offsetMinutes: number): string {
    if (offsetMinutes === 0) return 'Z';

    const sign = offsetMinutes >= 0 ? '+' : '-';
    const absOffset = Math.abs(offsetMinutes);
    const hours = String(Math.floor(absOffset / 60)).padStart(2, '0');
    const mins = String(absOffset % 60).padStart(2, '0');

    return `${sign}${hours}:${mins}`;
}

function formatTimezoneAsDuration(offsetMinutes: number): string {
    if (offsetMinutes === 0) return 'PT0S';

    const sign = offsetMinutes < 0 ? '-' : '';
    const absOffset = Math.abs(offsetMinutes);
    const hours = Math.floor(absOffset / 60);
    const mins = absOffset % 60;

    let result = `${sign}PT`;
    if (hours > 0) result += `${hours}H`;
    if (mins > 0) result += `${mins}M`;
    if (hours === 0 && mins === 0) result += '0S';

    return result;
}

// Normalize implicit timezone value to minutes. Accepts a number, an offset (-05:00) or a duration (-PT5H).
function normalizeTimezone(value: string | number | undefined, fallback: number): number {
    if (value === undefined || value === null) return fallback;
    if (typeof value === 'number' && !isNaN(value)) return value;

    const str = String(value).trim();
    if (str === '' || str.toUpperCase() === 'Z') return 0;

    if (/^-?PT(?=\d)(\d+H)?(\d+M)?(\d+(\.\d+)?S)?$/.test(str)) return parseDurationToMinutes(str);

    const match = str.match(/^([+-])(\d{2}):(\d{2})$/);
    if (!match) return fallback;

    const sign = match[1] === '-' ? -1 : 1;
    const hours = parseInt(match[2], 10);
    const minutes = parseInt(match[3], 10);
    return sign * (hours * 60 + minutes);
}
