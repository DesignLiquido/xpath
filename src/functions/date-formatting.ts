/**
 * Formatting of dates and times: fn:format-dateTime, fn:format-date and fn:format-time
 *
 * Reference: https://www.w3.org/TR/xpath-functions-31/#formatting-dates-and-times
 */

import { XPathDynamicError } from '../errors';
import {
    XPathDate,
    XPathDateTime,
    XPathTime,
    formatTimezone,
    isXPathDateTime,
    isXPathTime,
    pad,
    utcMidnight,
} from '../types/datetime-types';
import { toLetters, toRoman, toWords } from './string-functions-30';

/** A variable marker of the picture, such as `[MNn,3-3]`. */
interface Marker {
    text: string;
    component: string;
    /** The first presentation modifier: 1, 01, a, A, i, I, w, W, Ww, n, N, Nn, etc. */
    presentation: string;
    /** The second presentation modifier: a or t (alphabetic or traditional), c or o (cardinal or ordinal). */
    modifier: string;
    minWidth?: number;
    maxWidth?: number;
}

const DATE_COMPONENTS = 'YMDdFWwCE';
const TIME_COMPONENTS = 'HhPmsf';
const DEFAULT_LANGUAGE = 'en';
const DEFAULT_CALENDARS = ['', 'AD', 'CE', 'ISO'];

const DEFAULT_PRESENTATIONS: Record<string, string> = {
    F: 'n',
    P: 'n',
    C: 'n',
    E: 'n',
    m: '01',
    s: '01',
    Z: '01:01',
    z: '01:01',
};

/**
 * Formats a date, a time, or both.
 * @param value The value to format.
 * @param picture The format, such as `[D] [MNn] [Y]`.
 * @param language The language of the names, such as `en` or `pt-BR`. If it is not supported, English is used.
 * @param calendar The calendar. Only the Gregorian one is supported.
 */
export function formatDateOrTime(
    value: XPathDate | XPathDateTime | XPathTime,
    picture: string,
    language = '',
    calendar = ''
): string {
    const supportedLanguage = isSupportedLanguage(language || DEFAULT_LANGUAGE);
    const locale = supportedLanguage && language ? language : DEFAULT_LANGUAGE;

    // The specification asks for these notes, so that a replacement does not go unnoticed.
    const notes =
        (supportedLanguage ? '' : `[Language: ${DEFAULT_LANGUAGE}]`) +
        (DEFAULT_CALENDARS.includes(calendar.trim().replace(/^Q\{\}/, '')) ? '' : '[Calendar: AD]');

    return (
        notes +
        parsePicture(picture)
            .map((part) => (typeof part === 'string' ? part : formatComponent(value, part, locale)))
            .join('')
    );
}

function invalidPicture(message: string): XPathDynamicError {
    return new XPathDynamicError('FOFD1340', `Invalid date or time picture: ${message}`);
}

/** Splits the picture in literal text and markers. */
function parsePicture(picture: string): (string | Marker)[] {
    const parts = picture.match(/\[\[|\]\]|\[[^[\]]*\]|[^[\]]+|[[\]]/g) ?? [];
    return parts.map((part) => {
        if (part === '[' || part === ']') {
            throw invalidPicture(`"${part}" without its pair in "${picture}". As text, it must be doubled.`);
        }
        if (part === '[[' || part === ']]') {
            return part[0];
        }
        return part[0] === '[' ? parseMarker(part) : part;
    });
}

function parseMarker(text: string): Marker {
    const content = text.slice(1, -1).replace(/\s/g, '');
    const component = content.charAt(0);
    if (!component || !`${DATE_COMPONENTS}${TIME_COMPONENTS}Zz`.includes(component)) {
        throw invalidPicture(`"${text}" is not a known component.`);
    }

    const comma = content.lastIndexOf(',');
    const modifiers = content.slice(1, comma === -1 ? undefined : comma);
    const [, first, modifier] = modifiers.match(/^(.*?)([atco]?)$/) ?? ['', '', ''];
    // In [Da], the letter is the presentation. In [Dwa] and [Do], it is the second modifier.
    const presentation = !first && modifier === 'a' ? modifier : first;
    if (/[A-Za-z]/.test(presentation) && !/^([AaIiWwNn]|Ww|Nn)$/.test(presentation)) {
        if (presentation !== 'Z' || component !== 'Z') {
            throw invalidPicture(`"${text}" has an unknown presentation modifier.`);
        }
    }

    return {
        text,
        component,
        presentation: presentation || (DEFAULT_PRESENTATIONS[component] ?? '1'),
        modifier: presentation === modifier ? '' : modifier,
        ...(comma === -1 ? {} : parseWidth(content.slice(comma + 1), text)),
    };
}

function parseWidth(width: string, marker: string): { minWidth?: number; maxWidth?: number } {
    const match = width.match(/^(\*|\d+)(?:-(\*|\d+))?$/);
    const [minWidth, maxWidth] = (match ?? []).slice(1).map((part) => (!part || part === '*' ? undefined : Number(part)));
    if (!match || minWidth === 0 || maxWidth === 0 || (minWidth ?? 0) > (maxWidth ?? Infinity)) {
        throw invalidPicture(`"${marker}" has an invalid width.`);
    }
    return { minWidth, maxWidth };
}

function formatComponent(value: XPathDate | XPathDateTime | XPathTime, marker: Marker, locale: string): string {
    const { component } = marker;
    if (component === 'Z' || component === 'z') {
        return formatOffset(value.timezoneOffset, marker);
    }

    const isTime = isXPathTime(value);
    const hasTime = isTime || isXPathDateTime(value);
    if (DATE_COMPONENTS.includes(component) ? isTime : !hasTime) {
        const typeName = isTime ? 'time' : 'date';
        throw new XPathDynamicError('FOFD1350', `"${marker.text}" can't be used to format an xs:${typeName}.`);
    }

    if (isXPathTime(value)) {
        return formatTimeComponent(value.hours, value.minutes, value.seconds, marker, locale);
    }
    if (TIME_COMPONENTS.includes(component)) {
        const { hour, minute, second } = value as XPathDateTime;
        return formatTimeComponent(hour, minute, second, marker, locale);
    }
    return formatDateComponent(value, marker, locale);
}

function formatDateComponent({ year, month, day }: XPathDate, marker: Marker, locale: string): string {
    const date = utcMidnight(year, month, day);
    // From 1, Monday, to 7, Sunday.
    const weekday = date.getUTCDay() || 7;
    // Weeks go from Monday to Sunday, and belong to the year and month of their Thursday.
    const thursday = utcMidnight(year, month, day + 4 - weekday);

    switch (marker.component) {
        case 'Y':
            return formatYear(Math.abs(year), marker, locale);
        case 'M':
            return isName(marker)
                ? formatName(getName({ month: 'long' }, month - 1, 1, locale), marker, locale, () =>
                      getName({ month: 'short' }, month - 1, 1, locale)
                  )
                : formatNumber(month, marker, locale);
        case 'D':
            return formatNumber(day, marker, locale);
        case 'd':
            return formatNumber(getDayOfYear(date), marker, locale);
        case 'F':
            // January 1, 2024 was a Monday.
            return isName(marker)
                ? formatName(getName({ weekday: 'long' }, 0, weekday, locale), marker, locale, () =>
                      getName({ weekday: 'short' }, 0, weekday, locale)
                  )
                : formatNumber(weekday, marker, locale);
        case 'W':
            return formatNumber(Math.ceil(getDayOfYear(thursday) / 7), marker, locale);
        case 'w':
            return formatNumber(Math.ceil(thursday.getUTCDate() / 7), marker, locale);
        case 'C':
            return formatName('Gregorian', marker, locale);
        default:
            return formatName(year < 0 ? 'BC' : 'AD', marker, locale);
    }
}

function formatTimeComponent(hour: number, minute: number, second: number, marker: Marker, locale: string): string {
    switch (marker.component) {
        case 'H':
            return formatNumber(hour, marker, locale);
        case 'h':
            return formatNumber(hour % 12 || 12, marker, locale);
        case 'P':
            return formatName(hour < 12 ? 'Am' : 'Pm', marker, locale);
        case 'm':
            return formatNumber(minute, marker, locale);
        case 's':
            return formatNumber(Math.floor(second), marker, locale);
        default:
            return formatFraction(second, marker);
    }
}

/** From 1 to 366. */
function getDayOfYear(date: Date): number {
    return (date.getTime() - utcMidnight(date.getUTCFullYear(), 1, 1).getTime()) / 86400000 + 1;
}

function isName(marker: Marker): boolean {
    return /^(N|n|Nn)$/.test(marker.presentation);
}

function isSupportedLanguage(language: string): boolean {
    try {
        return Intl.DateTimeFormat.supportedLocalesOf(language).length > 0;
    } catch {
        // It is not a valid language tag.
        return false;
    }
}

/** The name of a month or day of the week of 2024. */
function getName(options: Intl.DateTimeFormatOptions, month: number, day: number, locale: string): string {
    const format = new Intl.DateTimeFormat(locale, {
        ...options,
        calendar: 'gregory',
        timeZone: 'UTC',
    } as Intl.DateTimeFormatOptions);
    return format.format(new Date(Date.UTC(2024, month, day)));
}

/** Names longer than the maximum width are abbreviated or, if there is no abbreviation that fits, cut. */
function formatName(name: string, marker: Marker, locale: string, getAbbreviation?: () => string): string {
    const { presentation, minWidth = 0, maxWidth = Infinity } = marker;
    let text = name;
    if (text.length > maxWidth) {
        const abbreviation = getAbbreviation?.().replace(/\.$/, '') ?? '';
        const fits = abbreviation && abbreviation.length <= maxWidth && abbreviation.length >= minWidth;
        text = fits ? abbreviation : text.slice(0, maxWidth);
    }

    if (presentation === 'N') {
        text = text.toLocaleUpperCase(locale);
    } else if (presentation === 'Nn') {
        text = text.charAt(0).toLocaleUpperCase(locale) + text.slice(1).toLocaleLowerCase(locale);
    } else {
        text = text.toLocaleLowerCase(locale);
    }
    return text.padEnd(minWidth);
}

/** The number of digits that a presentation such as 01 or #1 asks for. */
function getDigits(presentation: string): { min: number; max: number } | null {
    const match = presentation.match(/^(#*)(\d+)$/);
    return match && { min: match[2].length, max: presentation.length };
}

/** Years are the only numbers that lose digits: with 01, or with 2 as the maximum width, 2024 is 24. */
function formatYear(year: number, marker: Marker, locale: string): string {
    const digits = getDigits(marker.presentation);
    const hasWidth = marker.minWidth !== undefined || marker.maxWidth !== undefined;
    const maxDigits = hasWidth ? marker.maxWidth : digits && digits.max > 1 ? digits.max : undefined;
    return formatNumber(digits && maxDigits ? year % 10 ** maxDigits : year, marker, locale);
}

function formatNumber(value: number, marker: Marker, locale: string): string {
    const { presentation, modifier, minWidth = 0 } = marker;
    const isEnglish = /^en\b/i.test(locale);
    const isOrdinal = modifier === 'o' && isEnglish;

    if (/^[Ww]/.test(presentation) && isEnglish) {
        const cardinal = toWords(value).replace(/ty (?=one|two|three|four|five|six|seven|eight|nine)/g, 'ty-');
        const words = isOrdinal ? toOrdinalWords(cardinal) : cardinal;
        const text =
            presentation === 'Ww' ? words.replace(/\b\w/g, (letter) => letter.toUpperCase())
            : presentation === 'W' ? words.toUpperCase()
            : words;
        return text.padEnd(minWidth);
    }
    // There is no zero in letters or in Roman numerals.
    if (/^[Aa]$/.test(presentation) && value > 0) {
        return toLetters(value, presentation).padEnd(minWidth);
    }
    if (/^[Ii]$/.test(presentation) && value > 0) {
        const roman = toRoman(value);
        return (presentation === 'i' ? roman.toLowerCase() : roman).padEnd(minWidth);
    }

    // As the specification asks, other presentations are the same as 1.
    const digits = getDigits(presentation)?.min ?? 1;
    const text = String(value).padStart(minWidth || digits, '0');
    return isOrdinal ? text + getOrdinalSuffix(value) : text;
}

function getOrdinalSuffix(value: number): string {
    const isTeen = Math.floor(value / 10) % 10 === 1;
    return (!isTeen && ['', 'st', 'nd', 'rd'][value % 10]) || 'th';
}

const IRREGULAR_ORDINALS: Record<string, string> = {
    one: 'first',
    two: 'second',
    three: 'third',
    five: 'fifth',
    eight: 'eighth',
    nine: 'ninth',
    twelve: 'twelfth',
};

function toOrdinalWords(words: string): string {
    return words.replace(/[a-z]+$/, (word) => IRREGULAR_ORDINALS[word] ?? `${word.replace(/y$/, 'ie')}th`);
}

/** The decimals of the seconds, cut to the maximum width and without zeros after the minimum one. */
function formatFraction(second: number, marker: Marker): string {
    const digits = getDigits(marker.presentation) ?? { min: 1, max: 1 };
    const hasWidth = marker.minWidth !== undefined || marker.maxWidth !== undefined;
    const min = hasWidth ? marker.minWidth ?? 1 : digits.min;
    const max = hasWidth ? marker.maxWidth : digits.max > 1 ? digits.max : undefined;

    const decimals = second.toFixed(9).split('.')[1].slice(0, max);
    return decimals.replace(/0+$/, '').padEnd(min, '0');
}

/** Z is the offset from UTC, such as +05:30, and z is the same after GMT. */
function formatOffset(offset: number | undefined, marker: Marker): string {
    const { component, presentation, modifier } = marker;
    if (presentation === 'Z') {
        return getMilitaryLetter(offset) ?? formatTimezone(offset);
    }
    if (offset === undefined) {
        return '';
    }
    if (modifier === 't' && offset === 0) {
        return 'Z';
    }

    const hours = Math.floor(Math.abs(offset) / 60);
    const minutes = Math.abs(offset) % 60;
    // One or two digits are the hours, and three or four are the hours and minutes. Names of
    // time zones are not known, so they become +05:30.
    const [, hourDigits, separator, all] = presentation.match(/^(?:(\d\d?)([^\dA-Za-z])\d\d|(\d{1,4}))$/) ?? ['', '01', ':'];
    let text: string;
    if (!all) {
        text = pad(hours, hourDigits.length) + separator + pad(minutes);
    } else if (all.length > 2) {
        text = pad(hours, all.length - 2) + pad(minutes);
    } else {
        text = pad(hours, all.length) + (minutes ? `:${pad(minutes)}` : '');
    }
    return `${component === 'z' ? 'GMT' : ''}${offset < 0 ? '-' : '+'}${text}`;
}

/** The letter of a time zone: Z for UTC, A to M to the east, N to Y to the west, and J for none. */
function getMilitaryLetter(offset: number | undefined): string | undefined {
    if (offset === undefined) {
        return 'J';
    }
    const hours = offset / 60;
    if (hours % 1 !== 0 || Math.abs(hours) > 12) {
        return undefined;
    }
    return hours < 0 ? 'NOPQRSTUVWXY'[-hours - 1] : 'ZABCDEFGHIKLM'[hours];
}
