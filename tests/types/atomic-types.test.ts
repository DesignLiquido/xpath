/**
 * Unit tests for XPath 2.0 Atomic Types
 */

import {
    ATOMIC_TYPES,
    getAtomicType,
    isInstanceOf,
    castAs,
    isNumericType,
    xsType,
} from '../../src/types';

describe('Atomic Types', () => {
    describe('Type Registry', () => {
        it('should have all basic built-in types', () => {
            expect(getAtomicType('string')).toBeDefined();
            expect(getAtomicType('boolean')).toBeDefined();
            expect(getAtomicType('decimal')).toBeDefined();
            expect(getAtomicType('float')).toBeDefined();
            expect(getAtomicType('double')).toBeDefined();
            expect(getAtomicType('integer')).toBeDefined();
            expect(getAtomicType('anyAtomicType')).toBeDefined();
            expect(getAtomicType('untypedAtomic')).toBeDefined();
        });

        it('should return undefined for unknown types', () => {
            expect(getAtomicType('unknownType')).toBeUndefined();
        });
    });

    describe('xs:string', () => {
        const stringType = getAtomicType('string')!;

        it('should validate strings', () => {
            expect(stringType.validate('hello')).toBe(true);
            expect(stringType.validate('')).toBe(true);
            expect(stringType.validate(123)).toBe(false);
            expect(stringType.validate(true)).toBe(false);
        });

        it('should cast values to string', () => {
            expect(castAs('hello', 'string')).toBe('hello');
            expect(castAs(123, 'string')).toBe('123');
            expect(castAs(true, 'string')).toBe('true');
            expect(castAs(false, 'string')).toBe('false');
        });

        it('should throw error for null/undefined', () => {
            expect(() => castAs(null, 'string')).toThrow();
            expect(() => castAs(undefined, 'string')).toThrow();
        });
    });

    describe('xs:boolean', () => {
        it('should validate booleans', () => {
            expect(isInstanceOf(true, 'boolean')).toBe(true);
            expect(isInstanceOf(false, 'boolean')).toBe(true);
            expect(isInstanceOf(1, 'boolean')).toBe(false);
            expect(isInstanceOf('true', 'boolean')).toBe(false);
        });

        it('should cast string values', () => {
            expect(castAs('true', 'boolean')).toBe(true);
            expect(castAs('false', 'boolean')).toBe(false);
            expect(castAs('1', 'boolean')).toBe(true);
            expect(castAs('0', 'boolean')).toBe(false);
            expect(castAs(' TRUE ', 'boolean')).toBe(true);
            expect(castAs(' FALSE ', 'boolean')).toBe(false);
        });

        it('should cast numeric values', () => {
            expect(castAs(1, 'boolean')).toBe(true);
            expect(castAs(0, 'boolean')).toBe(false);
            expect(castAs(-0, 'boolean')).toBe(false);
            expect(castAs(NaN, 'boolean')).toBe(false);
            expect(castAs(2, 'boolean')).toBe(true);
            expect(castAs(-1, 'boolean')).toBe(true);
            expect(castAs(0.5, 'boolean')).toBe(true);
            expect(castAs(Infinity, 'boolean')).toBe(true);
        });

        it('should throw error for invalid casts', () => {
            expect(() => castAs('yes', 'boolean')).toThrow();
            expect(() => castAs('2', 'boolean')).toThrow();
            expect(() => castAs('-1', 'boolean')).toThrow();
        });
    });

    describe('xs:decimal', () => {
        it('should validate decimal numbers', () => {
            expect(isInstanceOf(123, 'decimal')).toBe(true);
            expect(isInstanceOf(123.456, 'decimal')).toBe(true);
            expect(isInstanceOf(-123.456, 'decimal')).toBe(true);
            expect(isInstanceOf(Infinity, 'decimal')).toBe(false);
            expect(isInstanceOf(NaN, 'decimal')).toBe(false);
        });

        it('should cast string values', () => {
            expect(castAs('123', 'decimal')).toBe(123);
            expect(castAs('123.456', 'decimal')).toBe(123.456);
            expect(castAs('-123.456', 'decimal')).toBe(-123.456);
        });

        it('should cast boolean values', () => {
            expect(castAs(true, 'decimal')).toBe(1);
            expect(castAs(false, 'decimal')).toBe(0);
        });

        it('should throw error for invalid values', () => {
            expect(() => castAs('abc', 'decimal')).toThrow();
            expect(() => castAs('12abc', 'decimal')).toThrow();
            expect(() => castAs('1e2', 'decimal')).toThrow();
            expect(castAs('1e2', 'double')).toBe(100);
            expect(() => castAs(Infinity, 'decimal')).toThrow();
            expect(() => castAs(NaN, 'decimal')).toThrow();
        });
    });

    describe('xs:float and xs:double', () => {
        it('should validate float values', () => {
            expect(isInstanceOf(123.456, 'float')).toBe(true);
            expect(isInstanceOf(Infinity, 'float')).toBe(true);
            expect(isInstanceOf(-Infinity, 'float')).toBe(true);
            expect(isInstanceOf(NaN, 'float')).toBe(true);
        });

        it('should cast special values', () => {
            expect(castAs('INF', 'float')).toBe(Infinity);
            expect(castAs('-INF', 'float')).toBe(-Infinity);
            expect(castAs('NaN', 'float')).toBe(NaN);
        });

        it('should cast numeric strings', () => {
            expect(castAs('123.456', 'double')).toBe(123.456);
            expect(castAs(' 123.456 ', 'double')).toBe(123.456);
        });

        it('should cast boolean values', () => {
            expect(castAs(true, 'float')).toBe(1);
            expect(castAs(false, 'double')).toBe(0);
        });
    });

    describe('xs:integer', () => {
        it('should validate integers', () => {
            expect(isInstanceOf(123, 'integer')).toBe(true);
            expect(isInstanceOf(-123, 'integer')).toBe(true);
            expect(isInstanceOf(0, 'integer')).toBe(true);
            expect(isInstanceOf(123.456, 'integer')).toBe(false);
        });

        it('should cast values to integer', () => {
            expect(castAs(123.456, 'integer')).toBe(123);
            expect(castAs(123.999, 'integer')).toBe(123);
            expect(castAs(-123.456, 'integer')).toBe(-123);
            expect(castAs('123', 'integer')).toBe(123);
            expect(castAs(' +123 ', 'integer')).toBe(123);
            expect(castAs('-0123', 'integer')).toBe(-123);
        });

        it('should cast boolean values', () => {
            expect(castAs(true, 'integer')).toBe(1);
            expect(castAs(false, 'integer')).toBe(0);
        });

        it('should throw error for special values', () => {
            expect(() => castAs(Infinity, 'integer')).toThrow();
            for (const value of ['123.456', '5.0', '5.', '1e3', '', '-']) {
                expect(() => castAs(value, 'integer')).toThrow('to xs:integer');
                expect(() => castAs(value, 'int')).toThrow('to xs:integer');
            }
            expect(() => castAs(NaN, 'integer')).toThrow();
        });
    });

    describe('xs:duration', () => {
        it('should validate duration objects', () => {
            const duration = {
                years: 1,
                months: 2,
                days: 3,
                hours: 4,
                minutes: 5,
                seconds: 6,
            };
            expect(isInstanceOf(duration, 'duration')).toBe(true);
        });

        it('should parse ISO 8601 duration strings', () => {
            const duration1 = castAs('P1Y2M3DT4H5M6S', 'duration');
            expect(duration1.years).toBe(1);
            expect(duration1.months).toBe(2);
            expect(duration1.days).toBe(3);
            expect(duration1.hours).toBe(4);
            expect(duration1.minutes).toBe(5);
            expect(duration1.seconds).toBe(6);

            const duration2 = castAs('PT5H', 'duration');
            expect(duration2.hours).toBe(5);
            expect(duration2.minutes).toBe(0);

            const duration3 = castAs('P1Y', 'duration');
            expect(duration3.years).toBe(1);
            expect(duration3.months).toBe(0);
        });

        it('should parse negative durations', () => {
            const duration = castAs('-P1Y', 'duration');
            expect(duration.negative).toBe(true);
            expect(duration.years).toBe(-1);
        });

        it('should throw error for invalid format', () => {
            expect(() => castAs('1 year', 'duration')).toThrow();
            expect(() => castAs('P', 'duration')).toThrow();
        });
    });

    describe('xs:dateTime', () => {
        it('should validate Date objects', () => {
            expect(isInstanceOf(new Date(), 'dateTime')).toBe(true);
        });

        it('should cast ISO 8601 date strings', () => {
            const date = castAs('2024-01-15T10:30:00Z', 'dateTime');
            expect(date).toBeInstanceOf(Date);
            expect(date.getFullYear()).toBe(2024);
        });

        it('should throw error for invalid dates', () => {
            expect(() => castAs('not a date', 'dateTime')).toThrow();
        });
    });

    describe('xs:date', () => {
        it('should cast to date and reset time', () => {
            const date = castAs(castAs('2024-01-15T10:30:00', 'dateTime'), 'date');
            expect(date).toBeInstanceOf(Date);
            expect(String(date)).toBe('2024-01-15');
            expect(date.getHours()).toBe(0);
            expect(date.getMinutes()).toBe(0);
            expect(date.getSeconds()).toBe(0);
        });
    });

    describe('Durations, names and gregorian values as strings', () => {
        it.each([
            ['duration', 'P1Y2M3DT4H5M6.50S', 'P1Y2M3DT4H5M6.5S'],
            ['duration', 'P13M', 'P1Y1M'],
            ['duration', 'PT36H', 'P1DT12H'],
            ['duration', 'PT60S', 'PT1M'],
            ['duration', 'PT0.5S', 'PT0.5S'],
            ['duration', '-P1DT1S', '-P1DT1S'],
            ['duration', '-P0D', 'PT0S'],
            ['yearMonthDuration', 'P13M', 'P1Y1M'],
            ['yearMonthDuration', '-P1Y', '-P1Y'],
            ['yearMonthDuration', 'P0Y', 'P0M'],
            ['dayTimeDuration', 'PT36H', 'P1DT12H'],
            ['dayTimeDuration', 'P1DT1M', 'P1DT1M'],
            ['dayTimeDuration', 'PT5M', 'PT5M'],
            ['dayTimeDuration', 'P0D', 'PT0S'],
            ['QName', 'element', 'element'],
            ['QName', ' ex:élément ', 'ex:élément'],
            ['gYear', '2024', '2024'],
            ['gYear', '-0044Z', '-0044Z'],
            ['gYear', '12024', '12024'],
            ['gYearMonth', '2024-05+02:00', '2024-05+02:00'],
            ['gMonthDay', '--02-29', '--02-29'],
            ['gMonth', '--05-03:00', '--05-03:00'],
            ['gDay', '---31', '---31'],
        ])('writes the %s "%s" as %s', (type, value, expected) => {
            expect(String(castAs(value, type))).toBe(expected);
        });

        it.each([
            ['duration', 'P1DT'], ['duration', ''], ['yearMonthDuration', 'P1D'], ['yearMonthDuration', 'P1YT1H'],
            ['yearMonthDuration', 'P1DT5M'], ['dayTimeDuration', 'P1Y'], ['dayTimeDuration', 'P1M'],
            ['dayTimeDuration', 'P1M1DT1M'], ['dayTimeDuration', 'P'], ['QName', ''], ['QName', 'a b'], ['QName', '1a'], ['QName', 'a:b:c'],
            ['QName', ':a'], ['gYear', '24'], ['gYear', '02024'], ['gMonthDay', '--02-30'], ['gMonthDay', '--04-31'],
            ['gDay', '---06+15:00'],
        ])('rejects the %s "%s"', (type, value) => {
            expect(() => castAs(value, type)).toThrow();
        });

        it.each([
            ['gYear', '2024+02:00'],
            ['gYearMonth', '2024-05+02:00'],
            ['gMonthDay', '--05-06+02:00'],
            ['gMonth', '--05+02:00'],
            ['gDay', '---06+02:00'],
        ])('casts a date and a dateTime to %s', (type, expected) => {
            expect(String(castAs(castAs('2024-05-06+02:00', 'date'), type))).toBe(expected);
            expect(String(castAs(castAs('2024-05-06T23:00:00+02:00', 'dateTime'), type))).toBe(expected);
        });

        it('tells the types apart', () => {
            const types = ['date', 'dateTime', 'time', 'duration', 'gYear', 'gYearMonth', 'gMonth', 'gMonthDay', 'gDay', 'QName'];
            const values = [
                '2024-05-06', '2024-05-06T10:00:00', '10:00:00', 'P1D', '2024', '2024-05', '--05', '--05-06', '---06', 'a',
            ];
            values.forEach((value, i) => {
                const typed = castAs(value, types[i]);
                expect(types.filter((type) => isInstanceOf(typed, type))).toEqual([types[i]]);
            });
        });

        it('casts between the durations', () => {
            const duration = castAs('-P1Y2M3DT4H', 'duration');
            expect(String(castAs(duration, 'yearMonthDuration'))).toBe('-P1Y2M');
            expect(String(castAs(duration, 'dayTimeDuration'))).toBe('-P3DT4H');
            const months = castAs('P14M', 'yearMonthDuration');
            expect(String(castAs(months, 'duration'))).toBe('P1Y2M');
            expect(String(castAs(months, 'dayTimeDuration'))).toBe('PT0S');
        });

        it('takes the derived durations for durations, but not the opposite', () => {
            const months = castAs('P1M', 'yearMonthDuration');
            expect(isInstanceOf(months, 'duration')).toBe(true);
            expect(isInstanceOf(months, 'dayTimeDuration')).toBe(false);
            expect(isInstanceOf(castAs(months, 'duration'), 'yearMonthDuration')).toBe(false);
        });

        it('takes plain objects', () => {
            expect(String(castAs({ year: 2024, month: 5 }, 'gYearMonth'))).toBe('2024-05');
            expect(String(castAs({ years: 1, months: 2, days: 0, hours: 0, minutes: 0, seconds: 0 }, 'duration'))).toBe('P1Y2M');
        });
    });

    describe('xs:dateTime format', () => {
        it.each([
            ['2024-05-06T10:00:00', '2024-05-06T10:00:00'],
            [' 2024-05-06T10:00:00Z ', '2024-05-06T10:00:00Z'],
            ['2024-05-06T10:00:00-00:00', '2024-05-06T10:00:00Z'],
            ['2024-05-06T10:00:00+05:30', '2024-05-06T10:00:00+05:30'],
            ['2024-05-06T10:00:05.50', '2024-05-06T10:00:05.5'],
            ['2024-05-06T10:00:10.000', '2024-05-06T10:00:10'],
            ['2024-05-06T10:00:59.999999999999', '2024-05-06T10:00:59.999999999'],
            ['2024-12-31T24:00:00Z', '2025-01-01T00:00:00Z'],
            ['-0044-03-15T12:00:00', '-0044-03-15T12:00:00'],
        ])('casts "%s" to %s', (value, expected) => {
            expect(String(castAs(value, 'dateTime'))).toBe(expected);
        });

        it.each([
            '', '42', '2024-05-06', '2024-05-06 10:00:00', '2024-05-06T10:00', '2024-05-06T25:00:00',
            '2024-05-06T24:00:01', '2024-05-06T10:60:00', '2024-05-06T10:00:60', '2024-02-30T10:00:00',
            '2024-05-06T10:00:00+15:00', 'Mon May 06 2024 10:00:00',
        ])('rejects "%s"', (value) => {
            expect(() => castAs(value, 'dateTime')).toThrow('Invalid dateTime');
        });

        it('is the instant in its time zone', () => {
            expect(castAs('2024-05-06T10:00:00.25+05:30', 'dateTime').toISOString()).toBe('2024-05-06T04:30:00.250Z');
            expect(castAs('2024-05-06T10:00:00', 'dateTime').getTime()).toBe(new Date(2024, 4, 6, 10).getTime());
        });

        it('converts to and from xs:date with its time zone', () => {
            const date = castAs(castAs('2024-05-06T23:30:00-05:00', 'dateTime'), 'date');
            expect(String(date)).toBe('2024-05-06-05:00');
            expect(String(castAs(date, 'dateTime'))).toBe('2024-05-06T00:00:00-05:00');
        });

        it('takes the local time of a JavaScript date', () => {
            expect(String(castAs(new Date(2024, 4, 6, 10, 0, 5, 250), 'dateTime'))).toBe('2024-05-06T10:00:05.25');
        });
    });

    describe('xs:date format', () => {
        it.each([
            ['2024-05-06', '2024-05-06'],
            [' 2024-05-06 ', '2024-05-06'],
            ['2024-02-29', '2024-02-29'],
            ['2024-05-06Z', '2024-05-06Z'],
            ['2024-05-06+00:00', '2024-05-06Z'],
            ['2024-05-06-00:00', '2024-05-06Z'],
            ['2024-05-06+05:30', '2024-05-06+05:30'],
            ['2024-05-06-14:00', '2024-05-06-14:00'],
            ['0044-03-15', '0044-03-15'],
            ['-0044-03-15', '-0044-03-15'],
            ['12024-05-06', '12024-05-06'],
        ])('casts "%s" to %s', (value, expected) => {
            expect(String(castAs(value, 'date'))).toBe(expected);
        });

        it.each([
            '', '42', '2024', '2024-5-6', '05/06/2024', '2023-02-29', '2024-04-31', '2024-13-01', '2024-00-01',
            '2024-01-00', '2024-05-06T10:00:00', '2024-05-06+15:00', '2024-05-06+14:30', '02024-05-06',
        ])('rejects "%s"', (value) => {
            expect(() => castAs(value, 'date')).toThrow('Invalid date');
        });

        it('is the start of the day in its time zone', () => {
            expect(castAs('2024-05-06+05:30', 'date').toISOString()).toBe('2024-05-05T18:30:00.000Z');
            expect(castAs('2024-05-06', 'date').getTime()).toBe(new Date(2024, 4, 6).getTime());
        });

        it('is not a dateTime', () => {
            const date = castAs('2024-05-06', 'date');
            expect(isInstanceOf(date, 'date')).toBe(true);
            expect(isInstanceOf(date, 'dateTime')).toBe(false);
            expect(isInstanceOf(new Date(), 'date')).toBe(false);
            expect(isInstanceOf(castAs(date, 'dateTime'), 'dateTime')).toBe(true);
        });
    });

    describe('xs:time', () => {
        it('should validate time objects', () => {
            const time = { hours: 10, minutes: 30, seconds: 45 };
            expect(isInstanceOf(time, 'time')).toBe(true);
        });

        it('should parse time strings', () => {
            const time = castAs('10:30:45', 'time');
            expect(time.hours).toBe(10);
            expect(time.minutes).toBe(30);
            expect(time.seconds).toBe(45);
        });

        it('should parse time with timezone', () => {
            const time = castAs('10:30:45+05:30', 'time');
            expect(time.hours).toBe(10);
            expect(time.timezone).toBeDefined();
            expect(time.timezone.sign).toBe('+');
            expect(time.timezone.hours).toBe(5);
            expect(time.timezone.minutes).toBe(30);
        });

        it.each([
            ['10:30:45', '10:30:45'],
            [' 10:30:45Z ', '10:30:45Z'],
            ['10:30:45-00:00', '10:30:45Z'],
            ['10:30:45+05:30', '10:30:45+05:30'],
            ['10:30:05.50', '10:30:05.5'],
            ['24:00:00', '00:00:00'],
        ])('should write "%s" as %s', (value, expected) => {
            expect(String(castAs(value, 'time'))).toBe(expected);
        });

        it('should cast a dateTime with its time zone', () => {
            const dateTime = castAs('2024-05-06T23:30:05.5-05:00', 'dateTime');
            expect(String(castAs(dateTime, 'time'))).toBe('23:30:05.5-05:00');
            expect(() => castAs(castAs('2024-05-06', 'date'), 'time')).toThrow();
        });

        it('should cast a plain object', () => {
            const time = { hours: 9, minutes: 5, seconds: 0, timezone: { sign: '-', hours: 3, minutes: 30 } };
            expect(String(castAs(time, 'time'))).toBe('09:05:00-03:30');
        });

        it('should not take a duration for a time', () => {
            expect(isInstanceOf(castAs('PT1H', 'duration'), 'time')).toBe(false);
        });

        it.each(['', '24:00:01', '10:60:00', '10:30:60', '10:30:45+15:00'])('should reject "%s"', (value) => {
            expect(() => castAs(value, 'time')).toThrow('Invalid time');
        });

        it('should throw error for invalid time format', () => {
            expect(() => castAs('25:00:00', 'time')).toThrow();
            expect(() => castAs('10:30', 'time')).toThrow();
        });
    });

    describe('xs:anyURI', () => {
        it('should validate and cast URIs', () => {
            expect(isInstanceOf('http://example.com', 'anyURI')).toBe(true);
            expect(castAs('http://example.com', 'anyURI')).toBe('http://example.com');
            expect(castAs('relative/path', 'anyURI')).toBe('relative/path');
        });
    });

    describe('xs:QName', () => {
        it('should validate QName objects', () => {
            const qname = {
                localName: 'element',
                namespaceURI: 'http://example.com',
                prefix: 'ex',
            };
            expect(isInstanceOf(qname, 'QName')).toBe(true);
        });

        it('should parse QName strings', () => {
            const qname1 = castAs('element', 'QName');
            expect(qname1.localName).toBe('element');
            expect(qname1.prefix).toBeUndefined();

            const qname2 = castAs('ex:element', 'QName');
            expect(qname2.localName).toBe('element');
            expect(qname2.prefix).toBe('ex');
        });
    });

    describe('xs:untypedAtomic', () => {
        it('should validate strings', () => {
            expect(isInstanceOf('hello', 'untypedAtomic')).toBe(true);
            expect(isInstanceOf(123, 'untypedAtomic')).toBe(false);
        });

        it('should cast to string', () => {
            expect(castAs('hello', 'untypedAtomic')).toBe('hello');
            expect(castAs(123, 'untypedAtomic')).toBe('123');
        });
    });

    describe('Type Utilities', () => {
        it('should identify numeric types', () => {
            expect(isNumericType(getAtomicType('integer')!)).toBe(true);
            expect(isNumericType(getAtomicType('decimal')!)).toBe(true);
            expect(isNumericType(getAtomicType('float')!)).toBe(true);
            expect(isNumericType(getAtomicType('double')!)).toBe(true);
            expect(isNumericType(getAtomicType('string')!)).toBe(false);
            expect(isNumericType(getAtomicType('boolean')!)).toBe(false);
        });

        it('should generate qualified type names', () => {
            expect(xsType('string')).toBe('{http://www.w3.org/2001/XMLSchema}string');
            expect(xsType('integer')).toBe('{http://www.w3.org/2001/XMLSchema}integer');
        });
    });

    describe('xs:gYearMonth', () => {
        it('should validate gYearMonth objects', () => {
            const ym = { year: 2024, month: 1 };
            expect(isInstanceOf(ym, 'gYearMonth')).toBe(true);
        });

        it('should parse gYearMonth strings', () => {
            const ym = castAs('2024-01', 'gYearMonth');
            expect(ym.year).toBe(2024);
            expect(ym.month).toBe(1);
        });

        it('should parse negative years', () => {
            const ym = castAs('-0001-12', 'gYearMonth');
            expect(ym.year).toBe(-1);
            expect(ym.month).toBe(12);
        });

        it('should throw error for invalid month', () => {
            expect(() => castAs('2024-13', 'gYearMonth')).toThrow();
            expect(() => castAs('2024-00', 'gYearMonth')).toThrow();
        });

        it('should throw error for invalid format', () => {
            expect(() => castAs('2024', 'gYearMonth')).toThrow();
            expect(() => castAs('2024/01', 'gYearMonth')).toThrow();
        });
    });

    describe('xs:gYear', () => {
        it('should parse gYear strings', () => {
            const y = castAs('2024', 'gYear');
            expect(y.year).toBe(2024);
        });

        it('should parse negative years', () => {
            const y = castAs('-0001', 'gYear');
            expect(y.year).toBe(-1);
        });
    });

    describe('xs:gMonthDay', () => {
        it('should parse gMonthDay strings', () => {
            const md = castAs('--01-15', 'gMonthDay');
            expect(md.month).toBe(1);
            expect(md.day).toBe(15);
        });

        it('should throw error for invalid values', () => {
            expect(() => castAs('--13-15', 'gMonthDay')).toThrow();
            expect(() => castAs('--01-32', 'gMonthDay')).toThrow();
        });
    });

    describe('xs:gDay', () => {
        it('should parse gDay strings', () => {
            const d = castAs('---15', 'gDay');
            expect(d.day).toBe(15);
        });

        it('should throw error for invalid day', () => {
            expect(() => castAs('---32', 'gDay')).toThrow();
            expect(() => castAs('---00', 'gDay')).toThrow();
        });
    });

    describe('xs:gMonth', () => {
        it('should parse gMonth strings', () => {
            const m = castAs('--01', 'gMonth');
            expect(m.month).toBe(1);
        });

        it('should throw error for invalid month', () => {
            expect(() => castAs('--13', 'gMonth')).toThrow();
            expect(() => castAs('--00', 'gMonth')).toThrow();
        });
    });

    describe('xs:hexBinary', () => {
        it('should validate hex strings', () => {
            expect(isInstanceOf('48656C6C6F', 'hexBinary')).toBe(true);
            expect(isInstanceOf('0123456789ABCDEF', 'hexBinary')).toBe(true);
        });

        it('should validate Uint8Array', () => {
            expect(isInstanceOf(new Uint8Array([1, 2, 3]), 'hexBinary')).toBe(true);
        });

        it('should cast hex string to uppercase', () => {
            expect(castAs('48656c6c6f', 'hexBinary')).toBe('48656C6C6F');
        });

        it('should cast Uint8Array to hex', () => {
            const bytes = new Uint8Array([72, 101, 108, 108, 111]); // "Hello"
            expect(castAs(bytes, 'hexBinary')).toBe('48656C6C6F');
        });

        it('should reject invalid hex strings', () => {
            expect(() => castAs('ZZZZ', 'hexBinary')).toThrow();
            expect(() => castAs('123', 'hexBinary')).toThrow(); // odd length
        });
    });

    describe('xs:base64Binary', () => {
        it('should validate base64 strings', () => {
            expect(isInstanceOf('SGVsbG8=', 'base64Binary')).toBe(true);
            expect(isInstanceOf('AQIDBA==', 'base64Binary')).toBe(true);
        });

        it('should cast Uint8Array to base64', () => {
            const bytes = new Uint8Array([72, 101, 108, 108, 111]); // "Hello"
            expect(castAs(bytes, 'base64Binary')).toBe('SGVsbG8=');
        });

        it('should reject invalid base64 strings', () => {
            expect(() => castAs('SGVsbG8', 'base64Binary')).toThrow(); // invalid length
            expect(() => castAs('SGVs!G8=', 'base64Binary')).toThrow(); // invalid chars
        });
    });

    describe('Integer-derived types', () => {
        describe('xs:long', () => {
            it('should accept values in range', () => {
                expect(castAs(123456789, 'long')).toBe(123456789);
                expect(castAs(-123456789, 'long')).toBe(-123456789);
            });

            it('should reject out-of-range values', () => {
                expect(() => castAs(Number.MAX_SAFE_INTEGER + 1, 'long')).toThrow();
            });
        });

        describe('xs:int', () => {
            it('should accept values in range', () => {
                expect(castAs(2147483647, 'int')).toBe(2147483647);
                expect(castAs(-2147483648, 'int')).toBe(-2147483648);
            });

            it('should reject out-of-range values', () => {
                expect(() => castAs(2147483648, 'int')).toThrow();
                expect(() => castAs(-2147483649, 'int')).toThrow();
            });
        });

        describe('xs:short', () => {
            it('should accept values in range', () => {
                expect(castAs(32767, 'short')).toBe(32767);
                expect(castAs(-32768, 'short')).toBe(-32768);
            });

            it('should reject out-of-range values', () => {
                expect(() => castAs(32768, 'short')).toThrow();
                expect(() => castAs(-32769, 'short')).toThrow();
            });
        });

        describe('xs:byte', () => {
            it('should accept values in range', () => {
                expect(castAs(127, 'byte')).toBe(127);
                expect(castAs(-128, 'byte')).toBe(-128);
            });

            it('should reject out-of-range values', () => {
                expect(() => castAs(128, 'byte')).toThrow();
                expect(() => castAs(-129, 'byte')).toThrow();
            });
        });

        describe('xs:nonPositiveInteger', () => {
            it('should accept zero and negative values', () => {
                expect(castAs(0, 'nonPositiveInteger')).toBe(0);
                expect(castAs(-123, 'nonPositiveInteger')).toBe(-123);
            });

            it('should reject positive values', () => {
                expect(() => castAs(1, 'nonPositiveInteger')).toThrow();
            });
        });

        describe('xs:negativeInteger', () => {
            it('should accept negative values', () => {
                expect(castAs(-1, 'negativeInteger')).toBe(-1);
                expect(castAs(-123, 'negativeInteger')).toBe(-123);
            });

            it('should reject zero and positive values', () => {
                expect(() => castAs(0, 'negativeInteger')).toThrow();
                expect(() => castAs(1, 'negativeInteger')).toThrow();
            });
        });

        describe('xs:nonNegativeInteger', () => {
            it('should accept zero and positive values', () => {
                expect(castAs(0, 'nonNegativeInteger')).toBe(0);
                expect(castAs(123, 'nonNegativeInteger')).toBe(123);
            });

            it('should reject negative values', () => {
                expect(() => castAs(-1, 'nonNegativeInteger')).toThrow();
            });
        });

        describe('xs:positiveInteger', () => {
            it('should accept positive values', () => {
                expect(castAs(1, 'positiveInteger')).toBe(1);
                expect(castAs(123, 'positiveInteger')).toBe(123);
            });

            it('should reject zero and negative values', () => {
                expect(() => castAs(0, 'positiveInteger')).toThrow();
                expect(() => castAs(-1, 'positiveInteger')).toThrow();
            });
        });

        describe('xs:unsignedLong', () => {
            it('should accept non-negative values', () => {
                expect(castAs(0, 'unsignedLong')).toBe(0);
                expect(castAs(123456, 'unsignedLong')).toBe(123456);
            });

            it('should reject negative values', () => {
                expect(() => castAs(-1, 'unsignedLong')).toThrow();
            });
        });

        describe('xs:unsignedInt', () => {
            it('should accept values in range', () => {
                expect(castAs(0, 'unsignedInt')).toBe(0);
                expect(castAs(4294967295, 'unsignedInt')).toBe(4294967295);
            });

            it('should reject out-of-range values', () => {
                expect(() => castAs(-1, 'unsignedInt')).toThrow();
                expect(() => castAs(4294967296, 'unsignedInt')).toThrow();
            });
        });

        describe('xs:unsignedShort', () => {
            it('should accept values in range', () => {
                expect(castAs(0, 'unsignedShort')).toBe(0);
                expect(castAs(65535, 'unsignedShort')).toBe(65535);
            });

            it('should reject out-of-range values', () => {
                expect(() => castAs(-1, 'unsignedShort')).toThrow();
                expect(() => castAs(65536, 'unsignedShort')).toThrow();
            });
        });

        describe('xs:unsignedByte', () => {
            it('should accept values in range', () => {
                expect(castAs(0, 'unsignedByte')).toBe(0);
                expect(castAs(255, 'unsignedByte')).toBe(255);
            });

            it('should reject out-of-range values', () => {
                expect(() => castAs(-1, 'unsignedByte')).toThrow();
                expect(() => castAs(256, 'unsignedByte')).toThrow();
            });
        });
    });

    describe('Type Hierarchy', () => {
        it('should have correct base types', () => {
            const integerType = getAtomicType('integer')!;
            expect(integerType.baseType).toBeDefined();
            expect(integerType.baseType!.name).toBe('decimal');

            const untypedType = getAtomicType('untypedAtomic')!;
            expect(untypedType.baseType).toBeDefined();
            expect(untypedType.baseType!.name).toBe('anyAtomicType');

            const intType = getAtomicType('int')!;
            expect(intType.baseType).toBeDefined();
            expect(intType.baseType!.name).toBe('long');
        });

        it('should have correct primitive types', () => {
            const integerType = getAtomicType('integer')!;
            expect(integerType.primitive).toBeDefined();
            expect(integerType.primitive!.name).toBe('decimal');

            const dateType = getAtomicType('date')!;
            expect(dateType.primitive).toBeDefined();
            expect(dateType.primitive!.name).toBe('dateTime');

            const byteType = getAtomicType('byte')!;
            expect(byteType.primitive).toBeDefined();
            expect(byteType.primitive!.name).toBe('decimal');
        });
    });
});
