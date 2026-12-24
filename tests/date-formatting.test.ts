import { formatDateOrTime } from '../src/functions/date-formatting';
import { castAs } from '../src/types';

const dateTime = castAs('2024-05-06T15:04:05.125-05:00', 'dateTime');
const date = (value: string, picture: string, ...rest: string[]) =>
    formatDateOrTime(castAs(value, 'date'), picture, ...rest);
const time = (value: string, picture: string) => formatDateOrTime(castAs(value, 'time'), picture);

describe('Formatting of dates and times', () => {
    it.each([
        // Defaults
        ['[Y]-[M]-[D] [H]:[m]:[s].[f]', '2024-5-6 15:04:05.125'],
        ['[F] [h] [P] [d] [W] [w] [E] [C]', 'monday 3 pm 127 19 2 ad gregorian'],
        ['[Z] [z]', '-05:00 GMT-05:00'],
        // Digits
        ['[Y0001]-[M01]-[D01]T[H01]:[m01]:[s01].[f001][Z]', '2024-05-06T15:04:05.125-05:00'],
        ['[Y01] [Y,2-2] [Y,2] [Y,*-2] [Y0001,2-2]', '24 24 2024 24 24'],
        ['[M,2] [M,2-2] [d01] [H1] [m1] [F1]', '05 05 127 15 4 1'],
        ['[f1] [f01] [f0001] [f,1-2] [f,4]', '125 12 1250 12 1250'],
        // Names
        ['[MN] [Mn] [MNn] [FNn] [PN] [Pn]', 'MAY may May Monday PM pm'],
        ['[FNn,3-3] [FN,*-2] [FNn,8]|', 'Mon MO Monday  |'],
        // Letters, Roman numerals, words and ordinals
        ['[Da] [DA] [Di] [DI] [YI]', 'f F vi VI MMXXIV'],
        ['[Dw] [DW] [DWw] [Yw]', 'six SIX Six two thousand twenty-four'],
        ['[D1o] [Do] [Dwo] [DWwo] [dwo]', '6th 6th sixth Sixth one hundred twenty-seventh'],
        // Time zones
        ['[Z0] [Z01] [Z001] [Z0001] [Z1:01] [Z01.01] [z0]', '-5 -05 -500 -0500 -5:00 -05.00 GMT-5'],
        ['[ZZ] [ZN]', 'R -05:00'],
        // Text and spaces
        ['[[[D]]] [ Y 0001 ] [M\n01]', '[6] 2024 05'],
        ['', ''],
    ])('%s gives "%s"', (picture, expected) => {
        expect(formatDateOrTime(dateTime, picture)).toBe(expected);
    });

    it('ordinals', () => {
        const days = [1, 2, 3, 4, 11, 12, 13, 20, 21, 22, 23, 30, 31];
        const format = (picture: string) => days.map((day) => date(`2024-01-${String(day).padStart(2, '0')}`, picture));
        expect(format('[D1o]').join(' ')).toBe('1st 2nd 3rd 4th 11th 12th 13th 20th 21st 22nd 23rd 30th 31st');
        expect(format('[Dwo]').join(' ')).toBe(
            'first second third fourth eleventh twelfth thirteenth twentieth twenty-first twenty-second twenty-third ' +
                'thirtieth thirty-first'
        );
    });

    it('weeks go from Monday to Sunday, and belong to the period of their Thursday', () => {
        expect(date('2021-01-03', '[W]')).toBe('53');
        expect(date('2021-01-04', '[W]')).toBe('1');
        expect(date('2024-12-30', '[W]')).toBe('1');
        // The examples of the specification.
        expect(date('2013-01-29', '[w]')).toBe('5');
        expect(date('2013-02-01', '[w]')).toBe('5');
        expect(date('2024-12-31', '[d] [F1]')).toBe('366 2');
        expect(date('2024-05-05', '[F1]')).toBe('7');
    });

    it('12-hour clock', () => {
        const hours = ['00', '01', '11', '12', '13', '23'].map((hour) => time(`${hour}:00:00`, '[h][P]'));
        expect(hours).toEqual(['12am', '1am', '11am', '12pm', '1pm', '11pm']);
    });

    it('fractions of a second', () => {
        expect(time('10:00:00', '[f]|[f001]|[f,1-3]')).toBe('0|000|0');
        expect(time('10:00:59.9999', '[s].[f01]')).toBe('59.99');
    });

    it('time zones', () => {
        const picture = '[Z]|[Z0]|[Z0001]|[Z01:01t]|[Zt]|[ZZ]|[z0]';
        expect(time('10:00:00Z', picture)).toBe('+00:00|+0|+0000|Z|Z|Z|GMT+0');
        expect(time('10:00:00+05:30', picture)).toBe('+05:30|+5:30|+0530|+05:30|+05:30|+05:30|GMT+5:30');
        expect(time('10:00:00+10:00', '[ZZ]')).toBe('K');
        expect(time('10:00:00', picture)).toBe('|||||J|');
    });

    it('years before the common era', () => {
        expect(date('-0044-03-15', '[D] [MNn] [Y] [EN]')).toBe('15 March 44 BC');
    });

    it('languages', () => {
        const picture = '[FNn], [D] de [Mn] de [Y]';
        expect(date('2024-05-06', picture, 'pt-BR')).toBe('Segunda-feira, 6 de maio de 2024');
        expect(date('2024-03-06', '[MNn] [MNn,3-3]', 'de')).toBe('März Mär');
        expect(date('2024-05-06', '[Fn,3-3]', 'pt')).toBe('seg');
        // Ordinals and words are only known in English.
        expect(date('2024-05-06', '[D1o] [Dw]', 'pt')).toBe('6 6');
        expect(date('2024-05-06', '[MNn]', 'en-US')).toBe('May');
    });

    it('notes the use of another language or calendar', () => {
        expect(date('2024-05-06', '[MNn]', 'xx')).toBe('[Language: en]May');
        expect(date('2024-05-06', '[MNn]', 'not a language')).toBe('[Language: en]May');
        expect(date('2024-05-06', '[MNn]', '', 'AH')).toBe('[Calendar: AD]May');
        expect(date('2024-05-06', '[MNn]', 'en', 'ISO')).toBe('May');
    });

    it.each(['[', ']', '[Y', 'Y]', '[]', '[yyyy]', '[Yyyy]', '[MZ]', '[Y,0]', '[Y,3-2]', '[Y,a]', '[Y,]'])(
        'the picture %s is invalid',
        (picture) => {
            expect(() => formatDateOrTime(dateTime, picture)).toThrow('Invalid date or time picture');
        }
    );

    it('the components must be those of the type', () => {
        for (const component of 'HhPmsf') {
            expect(() => date('2024-05-06', `[${component}]`)).toThrow("can't be used to format an xs:date");
        }
        for (const component of 'YMDdFWwCE') {
            expect(() => time('10:00:00', `[${component}]`)).toThrow("can't be used to format an xs:time");
        }
    });
});
