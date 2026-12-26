/**
 * XPath 2.0 String Functions
 *
 * Reference: https://www.w3.org/TR/xpath-functions/#string-functions
 */

import { XPathContext, XPathResult } from '../context';
import { XPathDynamicError } from '../errors';
import { compareStrings } from './numeric-functions';
import { countGroups, createRegex } from '../expressions/regex-parser';

/**
 * fn:upper-case($arg as xs:string?) as xs:string
 * Converts a string to upper case.
 */
export function upperCase(arg: XPathResult): string {
    if (arg === null || arg === undefined) return '';
    if (Array.isArray(arg)) {
        if (arg.length === 0) return '';
        arg = arg[0];
    }
    return String(arg).toUpperCase();
}

/**
 * fn:lower-case($arg as xs:string?) as xs:string
 * Converts a string to lower case.
 */
export function lowerCase(arg: XPathResult): string {
    if (arg === null || arg === undefined) return '';
    if (Array.isArray(arg)) {
        if (arg.length === 0) return '';
        arg = arg[0];
    }
    return String(arg).toLowerCase();
}

/**
 * fn:ends-with($arg1 as xs:string?, $arg2 as xs:string?) as xs:boolean
 * Returns true if the first argument ends with the second argument.
 */
export function endsWith(arg1: XPathResult, arg2: XPathResult): boolean {
    const str1 = toString(arg1);
    const str2 = toString(arg2);
    if (str2 === '') return true;
    return str1.endsWith(str2);
}

/**
 * fn:matches($input as xs:string?, $pattern as xs:string) as xs:boolean
 * fn:matches($input as xs:string?, $pattern as xs:string, $flags as xs:string) as xs:boolean
 * Returns true if the input string matches the regular expression.
 */
export function matches(input: XPathResult, pattern: XPathResult, flags?: XPathResult): boolean {
    return createRegex(toString(pattern), toString(flags)).test(toString(input));
}

/**
 * fn:replace($input as xs:string?, $pattern as xs:string, $replacement as xs:string) as xs:string
 * fn:replace($input as xs:string?, $pattern as xs:string, $replacement as xs:string, $flags as xs:string) as xs:string
 * Replaces substrings matching a pattern with a replacement string.
 */
export function replace(
    input: XPathResult,
    pattern: XPathResult,
    replacement: XPathResult,
    flags?: XPathResult
): string {
    const flagsStr = toString(flags);
    const regex = createSeparatorRegex(toString(pattern), flagsStr);
    const replacementStr = toString(replacement);
    if (flagsStr.includes('q')) {
        return toString(input).replace(regex, () => replacementStr);
    }

    if (!/^(?:[^\\$]|\\[\\$]|\$\d)*$/.test(replacementStr)) {
        throw new XPathDynamicError(
            'FORX0004',
            `Invalid replacement "${replacementStr}": "$" must be before a digit, and "\\" before "$" or "\\"`
        );
    }
    const groupCount = countGroups(regex);
    return toString(input).replace(regex, (...groups: any[]) =>
        replacementStr.replace(/\\(.)|\$(\d+)/g, (_part, escaped: string | undefined, digits: string) => {
            if (escaped) {
                return escaped;
            }
            // `$12` is the group 12, or the group 1 before a 2 if there are not that many.
            let length = digits.length;
            while (length > 1 && Number(digits.slice(0, length)) > groupCount) {
                length--;
            }
            const group = Number(digits.slice(0, length));
            return (group <= groupCount ? groups[group] ?? '' : '') + digits.slice(length);
        })
    );
}

/**
 * fn:tokenize($input as xs:string?) as xs:string*
 * fn:tokenize($input as xs:string?, $pattern as xs:string) as xs:string*
 * fn:tokenize($input as xs:string?, $pattern as xs:string, $flags as xs:string) as xs:string*
 * Splits a string at each match of the pattern. A match at the start or at the end, or next to
 * another, gives an empty string. Without the pattern, it gives the words of the string.
 */
export function tokenize(input: XPathResult, pattern?: XPathResult, flags?: XPathResult): string[] {
    const str = toString(input);
    if (pattern === undefined) {
        return str.split(/[\t\n\r ]+/).filter((word) => word !== '');
    }

    const regex = createSeparatorRegex(toString(pattern), toString(flags));
    if (str === '') return [];

    const tokens: string[] = [];
    let start = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(str))) {
        tokens.push(str.slice(start, match.index));
        start = regex.lastIndex;
    }
    return [...tokens, str.slice(start)];
}

/** Creates a regular expression that finds all matches. It can't match the empty string. */
export function createSeparatorRegex(pattern: string, flags: string): RegExp {
    if (createRegex(pattern, flags).test('')) {
        throw new XPathDynamicError('FORX0003', `The regular expression "${pattern}" matches the empty string`);
    }
    return createRegex(pattern, flags, 'g');
}

/**
 * fn:normalize-unicode($arg as xs:string?) as xs:string
 * fn:normalize-unicode($arg as xs:string?, $normalizationForm as xs:string) as xs:string
 * Returns the value of $arg after applying Unicode normalization.
 */
export function normalizeUnicode(arg: XPathResult, form?: XPathResult): string {
    const str = toString(arg);
    if (str === '') return '';

    let normForm = form !== undefined ? toString(form).toUpperCase().trim() : 'NFC';

    // Empty normalization form means no normalization
    if (normForm === '') return str;

    // Map XPath normalization forms to JavaScript forms
    const formMap: Record<string, 'NFC' | 'NFD' | 'NFKC' | 'NFKD'> = {
        NFC: 'NFC',
        NFD: 'NFD',
        NFKC: 'NFKC',
        NFKD: 'NFKD',
        'FULLY-NORMALIZED': 'NFC', // Approximate with NFC
    };

    const jsForm = formMap[normForm];
    if (!jsForm) {
        throw new XPathDynamicError('FOCH0003', `Unsupported normalization form: ${normForm}`);
    }

    return str.normalize(jsForm);
}

/**
 * fn:codepoints-to-string($arg as xs:integer*) as xs:string
 * Creates a string from a sequence of Unicode code points.
 */
export function codepointsToString(arg: XPathResult): string {
    if (arg === null || arg === undefined) return '';

    const codepoints = Array.isArray(arg) ? arg : [arg];

    const chars: string[] = [];
    for (const cp of codepoints) {
        const codepoint = Number(cp);
        // The characters that XML 1.0 allows
        const isValid =
            Number.isInteger(codepoint) &&
            ([0x9, 0xa, 0xd].includes(codepoint) ||
                (codepoint >= 0x20 && codepoint <= 0xd7ff) ||
                (codepoint >= 0xe000 && codepoint <= 0xfffd) ||
                (codepoint >= 0x10000 && codepoint <= 0x10ffff));
        if (!isValid) {
            throw new XPathDynamicError('FOCH0001', `Code point not valid in XML: ${cp}`);
        }
        chars.push(String.fromCodePoint(codepoint));
    }

    return chars.join('');
}

/**
 * fn:string-to-codepoints($arg as xs:string?) as xs:integer*
 * Returns the sequence of Unicode code points that constitute the string.
 */
export function stringToCodepoints(arg: XPathResult): number[] {
    const str = toString(arg);
    if (str === '') return [];

    const codepoints: number[] = [];
    for (const char of str) {
        const cp = char.codePointAt(0);
        if (cp !== undefined) {
            codepoints.push(cp);
        }
    }

    return codepoints;
}

/**
 * fn:codepoint-equal($comparand1 as xs:string?, $comparand2 as xs:string?) as xs:boolean?
 * Compares two strings by code points, without a collation. If one of them is the empty
 * sequence, so is the result (null).
 */
export function codepointEqual(comparand1: XPathResult, comparand2: XPathResult): boolean | null {
    const isEmpty = (value: XPathResult) =>
        value === null || value === undefined || (Array.isArray(value) && value.length === 0);
    return isEmpty(comparand1) || isEmpty(comparand2) ? null : toString(comparand1) === toString(comparand2);
}

/**
 * fn:compare($comparand1 as xs:string?, $comparand2 as xs:string?) as xs:integer?
 * fn:compare($comparand1 as xs:string?, $comparand2 as xs:string?, $collation as xs:string) as xs:integer?
 * Returns -1, 0, or 1 depending on whether the first comparand is less than, equal to, or greater than the second.
 */
export function compare(
    comparand1: XPathResult,
    comparand2: XPathResult,
    collation?: XPathResult
): number | null {
    // Empty sequence handling
    if (
        comparand1 === null ||
        comparand1 === undefined ||
        (Array.isArray(comparand1) && comparand1.length === 0)
    ) {
        return null;
    }
    if (
        comparand2 === null ||
        comparand2 === undefined ||
        (Array.isArray(comparand2) && comparand2.length === 0)
    ) {
        return null;
    }

    const str1 = toString(comparand1);
    const str2 = toString(comparand2);

    return Math.sign(compareStrings(str1, str2, collation === undefined ? undefined : toString(collation)));
}

/**
 * fn:string-join($arg1 as xs:string*, $arg2 as xs:string) as xs:string
 * Returns a string created by concatenating the items in a sequence, with a defined separator.
 */
export function stringJoin(arg1: XPathResult, arg2: XPathResult): string {
    const separator = toString(arg2);

    if (arg1 === null || arg1 === undefined) return '';
    if (!Array.isArray(arg1)) return toString(arg1);

    return arg1.map((item) => toString(item)).join(separator);
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Converts XPath result to string, handling empty sequences.
 */
function toString(value: XPathResult): string {
    if (value === null || value === undefined) return '';
    if (Array.isArray(value)) {
        if (value.length === 0) return '';
        // Get string value of first item
        const first = value[0];
        if (first && typeof first === 'object' && 'textContent' in first) {
            return first.textContent ?? '';
        }
        return String(first);
    }
    if (typeof value === 'object' && value !== null && 'textContent' in value) {
        return (value as { textContent?: string }).textContent ?? '';
    }
    return String(value);
}
