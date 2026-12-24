/**
 * Arithmetic with dates, times and durations (XPath 2.0 and XQuery 1.0 Functions and
 * Operators, sections 10.6 to 10.8)
 *
 * - duration + duration, duration - duration, of the same type
 * - duration * number, number * duration, duration div number
 * - duration div duration, of the same type, which gives a number
 * - date, dateTime or time + duration, and minus a duration
 * - date - date, dateTime - dateTime, time - time, which give an xs:dayTimeDuration
 *
 * Only xs:yearMonthDuration and xs:dayTimeDuration take part, not xs:duration.
 */

import { divisionByZero, typeMismatch, XPathDynamicError } from '../errors';
import { isAtomicObject } from './atomic-object';
import {
    XPathDate,
    XPathDateTime,
    XPathDuration,
    XPathTime,
    createXPathDate,
    createXPathDateTime,
    createXPathDuration,
    createXPathTime,
    isXPathDate,
    isXPathDateTime,
    isXPathTime,
    utcMidnight,
} from './datetime-types';

type Point = XPathDate | XPathDateTime | XPathTime;
type OrderedDuration = XPathDuration & { readonly order: number };

const SECONDS_PER_DAY = 86400;

function isOrderedDuration(value: any): value is OrderedDuration {
    return isAtomicObject(value) && value.primitiveType === 'duration' && value.order !== undefined;
}

function isMonths(duration: XPathDuration): boolean {
    return duration.atomicType === 'yearMonthDuration';
}

function describe(value: any): string {
    if (isAtomicObject(value)) return `xs:${value.atomicType}`;
    if (isXPathTime(value)) return 'xs:time';
    if (isXPathDate(value)) return 'xs:date';
    return value instanceof Date ? 'xs:dateTime' : typeof value;
}

/** Whether a value is an object, such as a date, for which number arithmetic makes no sense. */
export function isNonNumericValue(value: any): boolean {
    return value instanceof Date || isXPathTime(value) || isAtomicObject(value);
}

/**
 * Calculates an operation in which at least one of the operands is a date, a time or a duration.
 * @param toNumber Converts an operand that has to be a number.
 */
export function calculateWithDates(
    leftOperand: any,
    rightOperand: any,
    operator: string,
    toNumber: (value: any) => number
): number | Point | XPathDuration {
    const [left, right] = [leftOperand, rightOperand].map(toXPathDateTime);

    if (isOrderedDuration(left) && isOrderedDuration(right) && left.atomicType === right.atomicType) {
        switch (operator) {
            case '+':
                return createDuration(left, left.order + right.order);
            case '-':
                return createDuration(left, left.order - right.order);
            case 'div':
                if (right.order === 0) {
                    throw divisionByZero();
                }
                return left.order / right.order;
        }
    } else if (isOrderedDuration(left) && !isNonNumericValue(right)) {
        if (operator === '*') {
            return multiply(left, toNumber(right));
        }
        if (operator === 'div') {
            return divide(left, toNumber(right));
        }
    } else if (isOrderedDuration(right) && !isNonNumericValue(left)) {
        if (operator === '*') {
            return multiply(right, toNumber(left));
        }
    } else if (isPoint(left) && isPoint(right)) {
        if (operator === '-' && describe(left) === describe(right)) {
            return createXPathDuration({ seconds: subtract(left, right) }, 'dayTimeDuration');
        }
    } else if (isPoint(left) && canAdd(left, right)) {
        if (operator === '+' || operator === '-') {
            return add(left, right, operator === '+' ? 1 : -1);
        }
    } else if (isPoint(right) && canAdd(right, left) && operator === '+') {
        return add(right, left, 1);
    }

    throw typeMismatch('operands that go together', `${describe(left)} and ${describe(right)}`, operator);
}

/**
 * Calculates fn:sum, fn:avg, fn:min or fn:max for dates, times and durations.
 * @returns The result, or undefined if none of the items is of these types.
 */
export function aggregateDates(name: 'sum' | 'avg' | 'min' | 'max', items: any[]): any {
    if (!items.some(isNonNumericValue)) {
        return undefined;
    }

    const values = items.map(toXPathDateTime);
    const type = describe(values[0]);
    const areDurations = values.every(isOrderedDuration);
    const other = values.find((value) => describe(value) !== type);
    if (other !== undefined) {
        throw invalidAggregate(name, `${type} and ${describe(other)}`);
    }

    if (name === 'sum' || name === 'avg') {
        if (!areDurations) {
            throw invalidAggregate(name, type);
        }
        const total = values.reduce((sum, value) => sum + value.order, 0);
        return createDuration(values[0], name === 'sum' ? total : total / values.length);
    }

    if (!areDurations && !values.every(isPoint)) {
        throw invalidAggregate(name, type);
    }
    const getOrder = (value: any): number => (isOrderedDuration(value) ? value.order : value.getTime());
    return values.reduce((best, value) => {
        const difference = getOrder(value) - getOrder(best);
        return (name === 'max' ? difference > 0 : difference < 0) ? value : best;
    });
}

function invalidAggregate(name: string, types: string): XPathDynamicError {
    return new XPathDynamicError('FORG0006', `Invalid argument type: ${name}() of ${types}`);
}

/**
 * Gives something that is equal (`===`) for equal atomic values. Dates, times, durations
 * and names are objects, which are never equal to one another.
 */
export function getDistinctKey(value: any): any {
    if (!isNonNumericValue(value)) {
        return value;
    }
    // The first character keeps the key apart from any text.
    return isAtomicObject(value)
        ? `\0${value.primitiveType} ${value.comparisonKey}`
        : `\0${describe(value)} ${value.getTime()}`;
}

/** A JavaScript date is taken as an xs:dateTime in local time. */
function toXPathDateTime(value: any): any {
    if (!(value instanceof Date) || isXPathDate(value) || isXPathDateTime(value)) {
        return value;
    }
    return createXPathDateTime(
        value.getFullYear(),
        value.getMonth() + 1,
        value.getDate(),
        value.getHours(),
        value.getMinutes(),
        value.getSeconds() + value.getMilliseconds() / 1000
    );
}

function isPoint(value: any): value is Point {
    return isXPathDate(value) || isXPathDateTime(value) || isXPathTime(value);
}

/** Months can't be added to a time. */
function canAdd(point: Point, duration: any): duration is OrderedDuration {
    return isOrderedDuration(duration) && !(isXPathTime(point) && isMonths(duration));
}

/** Makes a duration of the same type as another, from its months or seconds. */
function createDuration(like: XPathDuration, amount: number): XPathDuration {
    if (!Number.isFinite(amount)) {
        throw new XPathDynamicError('FODT0002', 'Overflow in duration arithmetic');
    }
    return isMonths(like)
        ? createXPathDuration({ months: Math.round(amount) }, 'yearMonthDuration')
        : createXPathDuration({ seconds: amount }, 'dayTimeDuration');
}

function multiply(duration: OrderedDuration, factor: number): XPathDuration {
    checkFactor(factor);
    return createDuration(duration, duration.order * factor);
}

function divide(duration: OrderedDuration, divisor: number): XPathDuration {
    checkFactor(divisor);
    if (divisor === 0) {
        throw new XPathDynamicError('FODT0002', 'Overflow in duration arithmetic: division by zero');
    }
    return createDuration(duration, duration.order / divisor);
}

function checkFactor(factor: number) {
    if (isNaN(factor)) {
        throw new XPathDynamicError('FOCA0005', 'A duration cannot be multiplied or divided by NaN');
    }
}

/** The day, counted from 1970, and the seconds in it. For a time, the day is always the same. */
function getDayAndSeconds(point: Point): [number, number] {
    if (isXPathTime(point)) {
        return [0, (point.hours * 60 + point.minutes) * 60 + point.seconds];
    }
    const day = utcMidnight(point.year, point.month, point.day).getTime() / 1000 / SECONDS_PER_DAY;
    return [day, isXPathDateTime(point) ? (point.hour * 60 + point.minute) * 60 + point.second : 0];
}

/**
 * The seconds between two points. These are calculated from their components: in local
 * time, a day in which the clocks change does not have 24 hours.
 */
function subtract(left: Point, right: Point): number {
    const localOffset = -new Date().getTimezoneOffset();
    const [leftDay, leftSeconds] = getDayAndSeconds(left);
    const [rightDay, rightSeconds] = getDayAndSeconds(right);
    const offset = (left.timezoneOffset ?? localOffset) - (right.timezoneOffset ?? localOffset);
    return (leftDay - rightDay) * SECONDS_PER_DAY + (leftSeconds - rightSeconds) - offset * 60;
}

/** Adds a duration to a point, which keeps its type and time zone. */
function add(point: Point, duration: OrderedDuration, sign: 1 | -1): Point {
    const amount = duration.order * sign;
    if (!isXPathTime(point) && isMonths(duration)) {
        return addMonths(point, amount);
    }

    const [startDay, startSeconds] = getDayAndSeconds(point);
    // Rounded to nanoseconds, as 0.1 + 0.2 is not 0.3.
    const total = Number((startSeconds + amount).toFixed(9));
    const days = Math.floor(total / SECONDS_PER_DAY);
    const seconds = Number((total - days * SECONDS_PER_DAY).toFixed(9));
    const hour = Math.floor(seconds / 3600);
    const minute = Math.floor(seconds / 60) % 60;
    const second = Number((seconds - hour * 3600 - minute * 60).toFixed(9));

    if (isXPathTime(point)) {
        return createXPathTime(hour, minute, second, point.timezoneOffset);
    }

    const date = new Date((startDay + days) * SECONDS_PER_DAY * 1000);
    return withDay(point, date, [hour, minute, second]);
}

/** If the resulting month does not have the day, it is the last one of the month. */
function addMonths(point: XPathDate | XPathDateTime, months: number): Point {
    const monthIndex = point.year * 12 + point.month - 1 + months;
    const year = Math.floor(monthIndex / 12);
    const month = monthIndex - year * 12 + 1;
    const lastDay = utcMidnight(year, month + 1, 0).getUTCDate();
    const date = utcMidnight(year, month, Math.min(point.day, lastDay));
    return withDay(point, date, isXPathDateTime(point) ? [point.hour, point.minute, point.second] : [0, 0, 0]);
}

/** Makes a point of the same type and time zone as another, in the day given in UTC. */
function withDay(like: XPathDate | XPathDateTime, date: Date, [hour, minute, second]: number[]): Point {
    if (isNaN(date.getTime())) {
        throw new XPathDynamicError('FODT0001', 'Overflow in date arithmetic');
    }
    const [year, month, day] = [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()];
    return isXPathDateTime(like)
        ? createXPathDateTime(year, month, day, hour, minute, second, like.timezoneOffset)
        : createXPathDate(year, month, day, like.timezoneOffset);
}
