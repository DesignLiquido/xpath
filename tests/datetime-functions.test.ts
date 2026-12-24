/**
 * XPath 2.0+ Date/Time Functions Tests
 * 
 * Comprehensive testing of all date/time functions including:
 * - Current date/time functions
 * - Component extraction functions
 * - Timezone handling
 * - Duration functions
 * - Edge cases and error scenarios
 */

import {
    currentDateTime,
    currentDate,
    currentTime,
    implicitTimezone,
    yearFromDateTime,
    monthFromDateTime,
    dayFromDateTime,
    hoursFromDateTime,
    minutesFromDateTime,
    secondsFromDateTime,
    timezoneFromDateTime,
    yearFromDate,
    monthFromDate,
    dayFromDate,
    timezoneFromDate,
    hoursFromTime,
    minutesFromTime,
    secondsFromTime,
    timezoneFromTime,
    yearsFromDuration,
    monthsFromDuration,
    daysFromDuration,
    hoursFromDuration,
    minutesFromDuration,
    secondsFromDuration,
    adjustDateTimeToTimezone,
    adjustDateToTimezone,
    adjustTimeToTimezone,
} from '../src/functions/datetime-functions';
import { createContext } from '../src/context';
import { castAs } from '../src/types';

describe('XPath Date/Time Functions (XPath 2.0+)', () => {
    // Dummy node for context creation
    const dummyNode = {
        nodeType: 1,
        nodeName: 'test',
        localName: 'test',
        textContent: '',
        parentNode: null,
        childNodes: [],
    } as any;

    // Fixed datetime for consistent testing
    const testDate = new Date('2025-06-15T14:30:45.500Z');
    const mockContext = createContext(dummyNode, {
        currentDateTime: testDate,
        implicitTimezone: 'Z', // UTC
    });

    describe('Current Date/Time Functions', () => {
        it('current-dateTime() returns current datetime with timezone', () => {
            const result = currentDateTime(mockContext);
            expect(result).toBeDefined();
            expect(result).toContain('T');
            expect(result).toMatch(/Z|[+-]\d{2}:\d{2}$/);
        });

        it('current-dateTime() uses context datetime', () => {
            const context = createContext(dummyNode, {
                currentDateTime: new Date('2020-01-15T10:30:00Z'),
                implicitTimezone: 'Z',
            });
            expect(currentDateTime(context)).toBe('2020-01-15T10:30:00Z');
        });

        it('the current date and time are in the implicit timezone', () => {
            const inTimezone = (implicitTimezone: string) => {
                const context = createContext(dummyNode, {
                    currentDateTime: new Date('2025-06-15T20:30:45Z'),
                    implicitTimezone,
                });
                return [currentDateTime(context), currentDate(context), currentTime(context)];
            };
            expect(inTimezone('+05:30')).toEqual(['2025-06-16T02:00:45+05:30', '2025-06-16+05:30', '02:00:45+05:30']);
            expect(inTimezone('-08:00')).toEqual(['2025-06-15T12:30:45-08:00', '2025-06-15-08:00', '12:30:45-08:00']);
            expect(inTimezone('PT5H30M')).toEqual(inTimezone('+05:30'));
            expect(inTimezone('-PT8H')).toEqual(inTimezone('-08:00'));
        });

        it('the implicit timezone is the local one by default', () => {
            // Local times, in January and July because of daylight saving time.
            for (const month of [0, 6]) {
                const now = new Date(2025, month, 15, 23, 30, 45);
                const context = createContext(dummyNode, { currentDateTime: now });
                const result = currentDateTime(context);
                expect(result).toMatch(/^2025-0[17]-15T23:30:45(Z|[+-]\d{2}:\d{2})$/);
                expect(new Date(result).getTime()).toBe(now.getTime());
                expect(currentDate(context)).toMatch(/^2025-0[17]-15(Z|[+-])/);
                expect(currentTime(context)).toMatch(/^23:30:45(Z|[+-])/);
                expect(timezoneFromDateTime(result)).toBe(implicitTimezone(context));
            }
        });

        it('current-date() returns just the date part', () => {
            const result = currentDate(mockContext);
            expect(result).toMatch(/^\d{4}-\d{2}-\d{2}/);
            expect(result).not.toContain('T');
        });

        it('current-date() with timezone', () => {
            const result = currentDate(mockContext);
            expect(result).toMatch(/Z|[+-]\d{2}:\d{2}$/);
        });

        it('current-time() returns just the time part', () => {
            const result = currentTime(mockContext);
            expect(result).toMatch(/^\d{2}:\d{2}:\d{2}/);
        });

        it('current-time() with timezone', () => {
            const result = currentTime(mockContext);
            expect(result).toMatch(/Z|[+-]\d{2}:\d{2}$/);
        });

        it('implicit-timezone() returns timezone as duration', () => {
            const result = implicitTimezone(mockContext);
            expect(result).toBe('PT0S'); // UTC is zero offset
        });

        it('implicit-timezone() with positive offset', () => {
            const context = createContext(dummyNode, { implicitTimezone: '+05:30' });
            const result = implicitTimezone(context);
            expect(result).toBe('PT5H30M');
        });

        it('implicit-timezone() with negative offset', () => {
            const context = createContext(dummyNode, { implicitTimezone: '-08:00' });
            const result = implicitTimezone(context);
            expect(result).toBe('-PT8H');
        });
    });

    describe('Component Extraction from dateTime', () => {
        it('year-from-dateTime() extracts year', () => {
            const result = yearFromDateTime('2025-06-15T14:30:45Z');
            expect(result).toBe(2025);
        });

        it('year-from-dateTime() handles different years', () => {
            const result = yearFromDateTime('1999-12-31T23:59:59Z');
            expect(result).toBe(1999);
        });

        it('year-from-dateTime() returns null for empty sequence', () => {
            const result = yearFromDateTime(null);
            expect(result).toBeNull();
        });

        it('month-from-dateTime() extracts month', () => {
            const result = monthFromDateTime('2025-06-15T14:30:45Z');
            expect(result).toBe(6);
        });

        it('month-from-dateTime() handles all months', () => {
            expect(monthFromDateTime('2025-06-15T14:30:45Z')).toBe(6);
            expect(monthFromDateTime('2025-12-31T23:59:59Z')).toBe(12);
            expect(monthFromDateTime('2025-01-01T00:00:00Z')).toBe(1);
        });

        it('day-from-dateTime() extracts day', () => {
            const result = dayFromDateTime('2025-06-15T14:30:45Z');
            expect(result).toBe(15);
        });

        it('day-from-dateTime() handles month boundaries', () => {
            expect(dayFromDateTime('2025-06-01T00:00:00Z')).toBe(1);
            expect(dayFromDateTime('2025-06-30T23:59:59Z')).toBe(30);
        });

        it('hours-from-dateTime() extracts hours', () => {
            const result = hoursFromDateTime('2025-06-15T14:30:45Z');
            expect(result).toBe(14);
        });

        it('hours-from-dateTime() handles hour range', () => {
            expect(hoursFromDateTime('2025-06-15T00:00:00Z')).toBe(0);
            expect(hoursFromDateTime('2025-06-15T23:00:00-08:00')).toBe(23);
        });

        it('minutes-from-dateTime() extracts minutes', () => {
            const result = minutesFromDateTime('2025-06-15T14:30:45Z');
            expect(result).toBe(30);
        });

        it('seconds-from-dateTime() extracts seconds with decimals', () => {
            const result = secondsFromDateTime('2025-06-15T14:30:45.500Z');
            expect(result).toBeCloseTo(45.5, 1);
        });

        it('seconds-from-dateTime() handles whole seconds', () => {
            const result = secondsFromDateTime('2025-06-15T14:30:45Z');
            expect(result).toBeCloseTo(45, 0);
        });

        it('timezone-from-dateTime() extracts timezone', () => {
            const result = timezoneFromDateTime('2025-06-15T14:30:45Z');
            expect(result).toBe('PT0S');
        });

        it('timezone-from-dateTime() handles positive offset', () => {
            const result = timezoneFromDateTime('2025-06-15T14:30:45+05:30');
            expect(result).toBeDefined();
        });

        it('timezone-from-dateTime() handles negative offset', () => {
            const result = timezoneFromDateTime('2025-06-15T14:30:45-08:00');
            expect(result).toBeDefined();
        });

        it('timezone-from-dateTime() returns null for no timezone', () => {
            const result = timezoneFromDateTime('2025-06-15T14:30:45');
            expect(result).toBeNull();
        });
    });

    describe('Component Extraction from Date', () => {
        it('year-from-date() extracts year from date', () => {
            const result = yearFromDate('2025-06-15');
            expect(result).toBe(2025);
        });

        it('month-from-date() extracts month from date', () => {
            const result = monthFromDate('2025-06-15');
            expect(result).toBe(6);
        });

        it('day-from-date() extracts day from date', () => {
            expect(dayFromDate('2025-06-15')).toBe(15);
            expect(dayFromDate('2025-06-15+14:00')).toBe(15);
            expect(dayFromDate('2025-06-15T12:00:00Z')).toBe(15);
        });

        it('timezone-from-date() extracts timezone', () => {
            const result = timezoneFromDate('2025-06-15Z');
            expect(result).toBe('PT0S');
        });

        it('date functions return null for empty sequence', () => {
            expect(yearFromDate(null)).toBeNull();
            expect(monthFromDate(null)).toBeNull();
            expect(dayFromDate(null)).toBeNull();
        });
    });

    describe('Component Extraction from Time', () => {
        it('hours-from-time() extracts hours', () => {
            const result = hoursFromTime('14:30:45Z');
            expect(result).toBe(14);
        });

        it('minutes-from-time() extracts minutes', () => {
            const result = minutesFromTime('14:30:45Z');
            expect(result).toBe(30);
        });

        it('seconds-from-time() extracts seconds with decimals', () => {
            const result = secondsFromTime('14:30:45.500Z');
            expect(result).toBeCloseTo(45.5, 1);
        });

        it('timezone-from-time() extracts timezone', () => {
            const result = timezoneFromTime('14:30:45Z');
            expect(result).toBe('PT0S');
        });

        it('timezone-from-time() with positive offset', () => {
            const result = timezoneFromTime('14:30:45+05:30');
            expect(result).toBeDefined();
        });

        it('time functions return null for empty sequence', () => {
            expect(hoursFromTime(null)).toBeNull();
            expect(minutesFromTime(null)).toBeNull();
            expect(secondsFromTime(null)).toBeNull();
        });
    });

    describe('Component Extraction from Duration', () => {
        it('years-from-duration() extracts years', () => {
            const result = yearsFromDuration('P1Y');
            expect(result).toBe(1);
        });

        it('years-from-duration() handles multiple years', () => {
            const result = yearsFromDuration('P5Y');
            expect(result).toBe(5);
        });

        it('months-from-duration() extracts months', () => {
            const result = monthsFromDuration('P1Y2M');
            expect(result).toBe(2);
        });

        it('days-from-duration() extracts days', () => {
            const result = daysFromDuration('P1Y2M3D');
            expect(result).toBe(3);
        });

        it('hours-from-duration() extracts hours', () => {
            const result = hoursFromDuration('PT5H');
            expect(result).toBe(5);
        });

        it('minutes-from-duration() extracts minutes', () => {
            const result = minutesFromDuration('PT30M');
            expect(result).toBe(30);
        });

        it('seconds-from-duration() extracts seconds', () => {
            const result = secondsFromDuration('PT45.5S');
            expect(result).toBeCloseTo(45.5, 1);
        });

        it('duration functions with combined components', () => {
            const y = yearsFromDuration('P1Y2M3DT4H5M6S');
            const m = monthsFromDuration('P1Y2M3DT4H5M6S');
            const d = daysFromDuration('P1Y2M3DT4H5M6S');
            const h = hoursFromDuration('P1Y2M3DT4H5M6S');
            const min = minutesFromDuration('P1Y2M3DT4H5M6S');
            const s = secondsFromDuration('P1Y2M3DT4H5M6S');

            expect(y).toBe(1);
            expect(m).toBe(2);
            expect(d).toBe(3);
            expect(h).toBe(4);
            expect(min).toBe(5);
            expect(s).toBeCloseTo(6, 0);
        });

        it('duration functions return null for empty sequence', () => {
            expect(yearsFromDuration(null)).toBeNull();
            expect(monthsFromDuration(null)).toBeNull();
            expect(daysFromDuration(null)).toBeNull();
        });

        it('negative duration extraction', () => {
            expect(yearsFromDuration('-P1Y')).toBe(-1);
            expect(monthsFromDuration('-P1Y')).toBe(0);
            expect(secondsFromDuration('-PT1M5.5S')).toBe(-5.5);
        });

        it('uses the canonical form of the duration', () => {
            expect([yearsFromDuration('P14M'), monthsFromDuration('P14M')]).toEqual([1, 2]);
            expect([daysFromDuration('PT36H'), hoursFromDuration('PT36H')]).toEqual([1, 12]);
        });
    });

    describe('Timezone Adjustment Functions', () => {
        it('adjust-dateTime-to-timezone() with UTC', () => {
            expect(adjustDateTimeToTimezone('2025-06-15T14:30:45+02:00', 'PT0S')).toBe('2025-06-15T12:30:45Z');
        });

        it('adjust-dateTime-to-timezone() converts timezone', () => {
            expect(adjustDateTimeToTimezone('2025-06-15T14:30:45Z', 'PT5H')).toBe('2025-06-15T19:30:45+05:00');
            expect(adjustDateTimeToTimezone('2025-06-15T14:30:45.5+05:30', '-PT10H')).toBe(
                '2025-06-14T23:00:45.5-10:00'
            );
            expect(adjustDateTimeToTimezone('2024-12-31T20:00:00Z', 'PT5H')).toBe('2025-01-01T01:00:00+05:00');
        });

        it('adjust-dateTime-to-timezone() only adds the timezone if there is none', () => {
            expect(adjustDateTimeToTimezone('2025-06-15T14:30:45', '-PT5H')).toBe('2025-06-15T14:30:45-05:00');
        });

        it('adjust-dateTime-to-timezone() with implicit timezone', () => {
            const result = adjustDateTimeToTimezone('2025-06-15T14:30:45+02:00', undefined, mockContext);
            expect(result).toBe('2025-06-15T12:30:45Z');
        });

        it('adjust-dateTime-to-timezone() removes timezone when null', () => {
            expect(adjustDateTimeToTimezone('2025-06-15T14:30:45+05:00', null)).toBe('2025-06-15T14:30:45');
            expect(adjustDateTimeToTimezone('2025-06-15T14:30:45Z', [])).toBe('2025-06-15T14:30:45');
        });

        it('adjust-date-to-timezone() adjusts date timezone', () => {
            expect(adjustDateToTimezone('2025-06-15Z', 'PT0S')).toBe('2025-06-15Z');
            expect(adjustDateToTimezone('2025-06-15Z', '-PT5H')).toBe('2025-06-14-05:00');
            expect(adjustDateToTimezone('2025-06-15', 'PT5H30M')).toBe('2025-06-15+05:30');
            expect(adjustDateToTimezone('2025-06-15-05:00', null)).toBe('2025-06-15');
        });

        it('adjust-time-to-timezone() adjusts time timezone', () => {
            expect(adjustTimeToTimezone('14:30:45Z', 'PT0S')).toBe('14:30:45Z');
            expect(adjustTimeToTimezone('14:30:45Z', 'PT10H')).toBe('00:30:45+10:00');
            expect(adjustTimeToTimezone('14:30:45', '-PT5H')).toBe('14:30:45-05:00');
            expect(adjustTimeToTimezone('14:30:45-05:00', null)).toBe('14:30:45');
        });

        it('the adjust functions accept date and time values', () => {
            expect(adjustDateTimeToTimezone(castAs('2025-06-15T14:30:45Z', 'dateTime'), 'PT5H')).toBe(
                '2025-06-15T19:30:45+05:00'
            );
            expect(adjustDateToTimezone(castAs('2025-06-15Z', 'date'), '-PT5H')).toBe('2025-06-14-05:00');
            expect(adjustTimeToTimezone(castAs('14:30:45Z', 'time'), 'PT5H')).toBe('19:30:45+05:00');
        });

        it('the timezone must be a number of minutes, up to 14 hours', () => {
            expect(adjustTimeToTimezone('12:00:00Z', '-PT14H')).toBe('22:00:00-14:00');
            for (const timezone of ['PT14H1M', '-P1D', 'PT30S']) {
                expect(() => adjustTimeToTimezone('12:00:00Z', timezone)).toThrow('Invalid time zone');
            }
        });

        it('adjust-date-to-timezone() returns null for empty sequence', () => {
            const result = adjustDateToTimezone(null);
            expect(result).toBeNull();
        });

        it('adjust-time-to-timezone() returns null for empty sequence', () => {
            const result = adjustTimeToTimezone(null);
            expect(result).toBeNull();
        });
    });

    describe('Edge Cases and Error Handling', () => {
        it('leap year date handling - Feb 29', () => {
            const result = dayFromDate('2024-02-29T12:00:00Z');
            expect(result).toBe(29);
        });

        it('year boundaries', () => {
            const result = yearFromDate('2024-12-31');
            expect(result).toBe(2024);
        });

        it('microseconds in dateTime', () => {
            const result = secondsFromDateTime('2025-06-15T14:30:45.999999Z');
            expect(result).toBeGreaterThan(45);
        });

        it('midnight handling in time', () => {
            const result = hoursFromTime('00:00:00Z');
            expect(result).toBe(0);
        });

        it('negative duration handling', () => {
            const result = yearsFromDuration('-P2Y');
            expect(result).toBe(-2);
        });

        it('zero duration', () => {
            const result = hoursFromDuration('PT0H');
            expect(result).toBe(0);
        });

        it('duration with all components', () => {
            const result = secondsFromDuration('P1Y2M3DT4H5M6.789S');
            expect(result).toBeCloseTo(6.789, 2);
        });

        it('timezone positive offset', () => {
            const result = timezoneFromDateTime('2025-06-15T14:30:45+12:00');
            expect(result).toBeDefined();
        });

        it('timezone negative offset', () => {
            const result = timezoneFromDateTime('2025-06-15T14:30:45-12:00');
            expect(result).toBeDefined();
        });

        it('timezone with minutes', () => {
            const result = timezoneFromDateTime('2025-06-15T14:30:45+05:45');
            expect(result).toBeDefined();
        });
    });

    describe('Component Combinations', () => {
        it('extracting full date components', () => {
            const y = yearFromDate('2025-06-15T12:00:00Z');
            const m = monthFromDate('2025-06-15T12:00:00Z');
            const d = dayFromDate('2025-06-15T12:00:00Z');

            expect(y).toBe(2025);
            expect(m).toBe(6);
            expect(d).toBe(15);
        });

        it('extracting full time components', () => {
            const h = hoursFromTime('14:30:45.500Z');
            const min = minutesFromTime('14:30:45.500Z');
            const s = secondsFromTime('14:30:45.500Z');

            expect(h).toBe(14);
            expect(min).toBe(30);
            expect(s).toBeCloseTo(45.5, 1);
        });

        it('extracting duration with mixed units', () => {
            const duration = 'P1Y3M15DT10H30M45.5S';
            const y = yearsFromDuration(duration);
            const m = monthsFromDuration(duration);
            const d = daysFromDuration(duration);
            const h = hoursFromDuration(duration);
            const min = minutesFromDuration(duration);
            const s = secondsFromDuration(duration);

            expect(y).toBe(1);
            expect(m).toBe(3);
            expect(d).toBe(15);
            expect(h).toBe(10);
            expect(min).toBe(30);
            expect(s).toBeCloseTo(45.5, 1);
        });
    });

    describe('Context-Dependent Functions', () => {
        it('current-dateTime() with different contexts', () => {
            const date1 = new Date('2020-01-01T00:00:00Z');
            const date2 = new Date('2025-12-31T23:59:59Z');

            const context1 = createContext(dummyNode, { currentDateTime: date1, implicitTimezone: 'Z' });
            const context2 = createContext(dummyNode, { currentDateTime: date2, implicitTimezone: 'Z' });

            const result1 = yearFromDateTime(currentDateTime(context1));
            const result2 = yearFromDateTime(currentDateTime(context2));

            expect(result1).toBe(2020);
            expect(result2).toBe(2025);
        });

        it('implicit-timezone() affects date adjustments', () => {
            const context1 = createContext(dummyNode, { implicitTimezone: '+00:00' });
            const context2 = createContext(dummyNode, { implicitTimezone: '+05:30' });

            const result1 = implicitTimezone(context1);
            const result2 = implicitTimezone(context2);

            expect(result1).toBe('PT0S');
            expect(result2).toBeDefined();
        });
    });

    describe('Null/Empty Handling', () => {
        it('dateTime functions return null for null input', () => {
            expect(yearFromDateTime(null)).toBeNull();
            expect(monthFromDateTime(null)).toBeNull();
            expect(dayFromDateTime(null)).toBeNull();
            expect(hoursFromDateTime(null)).toBeNull();
            expect(minutesFromDateTime(null)).toBeNull();
            expect(secondsFromDateTime(null)).toBeNull();
        });

        it('date functions return null for null input', () => {
            expect(yearFromDate(null)).toBeNull();
            expect(monthFromDate(null)).toBeNull();
            expect(dayFromDate(null)).toBeNull();
        });

        it('time functions return null for null input', () => {
            expect(hoursFromTime(null)).toBeNull();
            expect(minutesFromTime(null)).toBeNull();
            expect(secondsFromTime(null)).toBeNull();
        });

        it('duration functions return null for null input', () => {
            expect(yearsFromDuration(null)).toBeNull();
            expect(monthsFromDuration(null)).toBeNull();
            expect(daysFromDuration(null)).toBeNull();
        });

        it('timezone functions return null for missing timezone', () => {
            const result = timezoneFromDateTime('2025-06-15T14:30:45');
            expect(result).toBeNull();
        });
    });
});

describe('Components of an xs:date value', () => {
    it('are those of the date as written', () => {
        for (const value of ['2024-05-06', '2024-05-06Z', '2024-05-06+14:00']) {
            const date = castAs(value, 'date');
            expect([yearFromDate(date), monthFromDate(date), dayFromDate(date)]).toEqual([2024, 5, 6]);
        }
    });
});

describe('Components of an xs:dateTime value', () => {
    it('are those of the time as written', () => {
        const value = castAs('2024-05-06T23:15:05.5-05:00', 'dateTime');
        expect([yearFromDateTime(value), monthFromDateTime(value), dayFromDateTime(value)]).toEqual([2024, 5, 6]);
        expect([hoursFromDateTime(value), minutesFromDateTime(value), secondsFromDateTime(value)]).toEqual([23, 15, 5.5]);
        expect(timezoneFromDateTime(value)).toBe('-PT5H');
    });
});

describe('Components of an xs:time value', () => {
    it('are those of the time as written', () => {
        const value = castAs('23:15:05.5-05:00', 'time');
        expect([hoursFromTime(value), minutesFromTime(value), secondsFromTime(value)]).toEqual([23, 15, 5.5]);
        expect(timezoneFromTime(value)).toBe('-PT5H');
    });
});
