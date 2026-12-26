/**
 * XPath Regular Expression Parser
 *
 * Translates XPath regular expressions to JavaScript ones, which always have the `u` flag.
 * What JavaScript has and XPath does not, such as `\b` and lookaheads, is kept as it is.
 *
 * Reference: XPath functions, section 5.6.1, and XML Schema Part 2, appendix F
 */

import { XPathDynamicError } from '../errors';

/**
 * A set of characters, as the content of a JavaScript character class. If `isNegated`, it has
 * all the other characters.
 */
interface CharacterSet {
    content: string;
    isNegated: boolean;
}

const NAME_START_CHARACTERS =
    ':A-Z_a-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C\\u200D' +
    '\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD\\u{10000}-\\u{EFFFF}';
const NAME_CHARACTERS = `${NAME_START_CHARACTERS}\\-.0-9\\u00B7\\u0300-\\u036F\\u203F\\u2040`;

const ESCAPED_SETS: Record<string, CharacterSet> = {
    s: { content: ' \\t\\n\\r', isNegated: false },
    d: { content: '\\p{Nd}', isNegated: false },
    // All characters but punctuation, separators and others
    w: { content: '\\p{P}\\p{Z}\\p{C}', isNegated: true },
    i: { content: NAME_START_CHARACTERS, isNegated: false },
    c: { content: NAME_CHARACTERS, isNegated: false },
};

const CATEGORY = /^(?:L[ultmo]?|M[nce]?|N[dlo]?|P[cdseifo]?|Z[slp]?|S[mcko]?|C[cfosn]?)$/;

/** The first and last characters of each block, for `\p{IsBlock}`. */
const BLOCKS: Record<string, string> = {
    BasicLatin: '0-7F',
    'Latin-1Supplement': '80-FF',
    'LatinExtended-A': '100-17F',
    'LatinExtended-B': '180-24F',
    IPAExtensions: '250-2AF',
    SpacingModifierLetters: '2B0-2FF',
    CombiningDiacriticalMarks: '300-36F',
    Greek: '370-3FF',
    GreekandCoptic: '370-3FF',
    Cyrillic: '400-4FF',
    CyrillicSupplement: '500-52F',
    Armenian: '530-58F',
    Hebrew: '590-5FF',
    Arabic: '600-6FF',
    Syriac: '700-74F',
    Thaana: '780-7BF',
    Devanagari: '900-97F',
    Bengali: '980-9FF',
    Gurmukhi: 'A00-A7F',
    Gujarati: 'A80-AFF',
    Oriya: 'B00-B7F',
    Tamil: 'B80-BFF',
    Telugu: 'C00-C7F',
    Kannada: 'C80-CFF',
    Malayalam: 'D00-D7F',
    Sinhala: 'D80-DFF',
    Thai: 'E00-E7F',
    Lao: 'E80-EFF',
    Tibetan: 'F00-FFF',
    Myanmar: '1000-109F',
    Georgian: '10A0-10FF',
    HangulJamo: '1100-11FF',
    Ethiopic: '1200-137F',
    Cherokee: '13A0-13FF',
    UnifiedCanadianAboriginalSyllabics: '1400-167F',
    Ogham: '1680-169F',
    Runic: '16A0-16FF',
    Khmer: '1780-17FF',
    Mongolian: '1800-18AF',
    LatinExtendedAdditional: '1E00-1EFF',
    GreekExtended: '1F00-1FFF',
    GeneralPunctuation: '2000-206F',
    SuperscriptsandSubscripts: '2070-209F',
    CurrencySymbols: '20A0-20CF',
    CombiningMarksforSymbols: '20D0-20FF',
    CombiningDiacriticalMarksforSymbols: '20D0-20FF',
    LetterlikeSymbols: '2100-214F',
    NumberForms: '2150-218F',
    Arrows: '2190-21FF',
    MathematicalOperators: '2200-22FF',
    MiscellaneousTechnical: '2300-23FF',
    ControlPictures: '2400-243F',
    OpticalCharacterRecognition: '2440-245F',
    EnclosedAlphanumerics: '2460-24FF',
    BoxDrawing: '2500-257F',
    BlockElements: '2580-259F',
    GeometricShapes: '25A0-25FF',
    MiscellaneousSymbols: '2600-26FF',
    Dingbats: '2700-27BF',
    BraillePatterns: '2800-28FF',
    CJKRadicalsSupplement: '2E80-2EFF',
    KangxiRadicals: '2F00-2FDF',
    IdeographicDescriptionCharacters: '2FF0-2FFF',
    CJKSymbolsandPunctuation: '3000-303F',
    Hiragana: '3040-309F',
    Katakana: '30A0-30FF',
    Bopomofo: '3100-312F',
    HangulCompatibilityJamo: '3130-318F',
    Kanbun: '3190-319F',
    BopomofoExtended: '31A0-31BF',
    EnclosedCJKLettersandMonths: '3200-32FF',
    CJKCompatibility: '3300-33FF',
    CJKUnifiedIdeographsExtensionA: '3400-4DBF',
    CJKUnifiedIdeographs: '4E00-9FFF',
    YiSyllables: 'A000-A48F',
    YiRadicals: 'A490-A4CF',
    HangulSyllables: 'AC00-D7AF',
    PrivateUse: 'E000-F8FF',
    PrivateUseArea: 'E000-F8FF',
    CJKCompatibilityIdeographs: 'F900-FAFF',
    AlphabeticPresentationForms: 'FB00-FB4F',
    'ArabicPresentationForms-A': 'FB50-FDFF',
    CombiningHalfMarks: 'FE20-FE2F',
    CJKCompatibilityForms: 'FE30-FE4F',
    SmallFormVariants: 'FE50-FE6F',
    'ArabicPresentationForms-B': 'FE70-FEFF',
    HalfwidthandFullwidthForms: 'FF00-FFEF',
    Specials: 'FFF0-FFFF',
    OldItalic: '10300-1032F',
    Gothic: '10330-1034F',
    Deseret: '10400-1044F',
    ByzantineMusicalSymbols: '1D000-1D0FF',
    MusicalSymbols: '1D100-1D1FF',
    MathematicalAlphanumericSymbols: '1D400-1D7FF',
    CJKUnifiedIdeographsExtensionB: '20000-2A6DF',
    CJKCompatibilityIdeographsSupplement: '2F800-2FA1F',
    Tags: 'E0000-E007F',
};

const cache = new Map<string, string>();
const MAXIMUM_CACHE_SIZE = 500;

/**
 * Creates a JavaScript regular expression from an XPath one.
 * @param pattern The regular expression.
 * @param flags The XPath flags: `s`, `m`, `i`, `x` and `q`.
 * @param extraFlags The JavaScript flags to add, such as `g`.
 */
export function createRegex(pattern: string, flags: string = '', extraFlags: string = ''): RegExp {
    const invalidFlag = /[^smixq]/.exec(flags);
    if (invalidFlag) {
        throw new XPathDynamicError('FORX0001', `Invalid flag "${invalidFlag[0]}" of a regular expression`);
    }

    const key = `${flags} ${pattern}`;
    let source = cache.get(key);
    if (source === undefined) {
        source = flags.includes('q')
            ? Array.from(pattern).map(escapeCharacter).join('')
            : translateXPathRegex(
                  flags.includes('x') ? removeWhitespace(pattern) : pattern,
                  flags.includes('s')
              );
    }

    let regex: RegExp;
    try {
        const kept = ['i', 'm'].filter((flag) => flags.includes(flag)).join('');
        regex = new RegExp(source, `u${kept}${extraFlags}`);
    } catch (e) {
        throw invalidRegex(pattern, (e as Error).message);
    }
    if (cache.size >= MAXIMUM_CACHE_SIZE) {
        cache.clear();
    }
    cache.set(key, source);
    return regex;
}

/** The number of groups in parentheses of a regular expression. */
export function countGroups(regex: RegExp): number {
    return new RegExp(`${regex.source}|`, regex.flags).exec('')!.length - 1;
}

function invalidRegex(pattern: string, reason: string): XPathDynamicError {
    return new XPathDynamicError('FORX0002', `Invalid regular expression "${pattern}": ${reason}`);
}

function escapeCharacter(char: string): string {
    return /[\\^$.*+?()[\]{}|/]/.test(char) ? `\\${char}` : char;
}

/** Removes the whitespace out of character classes, for the `x` flag. */
function removeWhitespace(pattern: string): string {
    let depth = 0;
    return pattern.replace(/\\[^\t\n\r ]|[[\]]|[\t\n\r ]+/g, (part) => {
        if (part === '[') {
            depth++;
        } else if (part === ']') {
            depth = Math.max(0, depth - 1);
        } else if (depth === 0 && /^[\t\n\r ]/.test(part)) {
            return '';
        }
        return part;
    });
}

/**
 * Translates the syntax of an XPath regular expression to the one of JavaScript, for a
 * `RegExp` with the `u` flag.
 * @param pattern The regular expression.
 * @param dotAll Whether `.` matches line endings too.
 */
export function translateXPathRegex(pattern: string, dotAll: boolean = false): string {
    let position = 0;
    let groups = 0;

    /** Takes what comes next if it matches an expression, which starts with `^`. */
    const take = (expression: RegExp): RegExpExecArray | null => {
        const match = expression.exec(pattern.slice(position));
        position += match ? match[0].length : 0;
        return match;
    };

    /** Reads the escape of a set of characters, such as `\d` or `\p{L}`, if there is one. */
    const readSet = (): CharacterSet | null => {
        const simple = take(/^\\([sdwicSDWIC])/);
        if (simple) {
            const set = ESCAPED_SETS[simple[1].toLowerCase()];
            return simple[1] in ESCAPED_SETS ? set : { ...set, isNegated: !set.isNegated };
        }

        const property = take(/^\\([pP])\{([^{}]*)\}/);
        if (!property) {
            return null;
        }
        const [, letter, name] = property;
        if (CATEGORY.test(name)) {
            return { content: `\\${letter}{${name}}`, isNegated: false };
        }
        const block = name.startsWith('Is') && Object.prototype.hasOwnProperty.call(BLOCKS, name.slice(2))
            ? BLOCKS[name.slice(2)]
            : undefined;
        if (!block) {
            throw invalidRegex(pattern, `"${name}" is not a known category or block`);
        }
        const content = block.split('-').map((code) => `\\u{${code}}`).join('-');
        return { content, isNegated: letter === 'P' };
    };

    /** Reads a character of a class, which may be escaped. */
    const readClassCharacter = (): string => {
        const escaped = take(/^\\(?:[nrt]|x[\dA-Fa-f]{2}|u[\dA-Fa-f]{4}|u\{[\dA-Fa-f]+\})/);
        if (escaped) {
            return escaped[0];
        }
        const match = take(/^(?:\\([^A-Za-z\d])|([\uD800-\uDBFF][\uDC00-\uDFFF]|[^\\]))/);
        if (!match) {
            throw invalidRegex(pattern, `"${pattern.slice(position, position + 2)}" is not a valid escape in []`);
        }
        const char = match[1] ?? match[2];
        return char === '-' ? '\\-' : escapeCharacter(char);
    };

    const readClass = (): string => {
        const isNegated = take(/^\[\^?/)![0] === '[^';
        let content = '';
        // The sets with all characters but some can't be joined with others in [].
        const alternatives: string[] = [];
        let subtracted = '';

        while (!take(/^\]/)) {
            if (position >= pattern.length) {
                throw invalidRegex(pattern, 'there is a "[" without its "]"');
            }
            if (content || alternatives.length > 0) {
                if (take(/^-(?=\[)/)) {
                    subtracted = readClass();
                    if (pattern[position] !== ']') {
                        throw invalidRegex(pattern, 'a subtraction must be the last part of []');
                    }
                    continue;
                }
            }

            const set = readSet();
            if (set) {
                if (set.isNegated) {
                    alternatives.push(`[^${set.content}]`);
                } else {
                    content += set.content;
                }
                continue;
            }
            content += readClassCharacter();
            if (take(/^-(?![[\]])/)) {
                content += `-${readClassCharacter()}`;
            }
        }
        if (!content && alternatives.length === 0) {
            throw invalidRegex(pattern, '[] is empty');
        }

        let result: string;
        if (alternatives.length === 0) {
            result = `[${isNegated ? '^' : ''}${content}]`;
        } else {
            const all = [...(content ? [`[${content}]`] : []), ...alternatives].join('|');
            result = isNegated ? `(?:(?!${all})[^])` : `(?:${all})`;
        }
        return subtracted ? `(?:(?!${subtracted})${result})` : result;
    };

    const readBackReference = (digits: string): string => {
        // `\12` is the group 12, or the group 1 before a 2 if there are not that many.
        let length = digits.length;
        while (length > 1 && Number(digits.slice(0, length)) > groups) {
            length--;
        }
        const group = Number(digits.slice(0, length));
        if (group === 0 || group > groups) {
            throw invalidRegex(pattern, `there is no group ${group} before "\\${digits}"`);
        }
        position -= digits.length - length;
        return `(?:\\${group})`;
    };

    let result = '';
    while (position < pattern.length) {
        const char = pattern[position];
        if (char === '[') {
            result += readClass();
            continue;
        }
        if (char === '\\') {
            const set = readSet();
            if (set) {
                result += `[${set.isNegated ? '^' : ''}${set.content}]`;
                continue;
            }
            const reference = take(/^\\(\d+)/);
            if (reference) {
                result += readBackReference(reference[1]);
                continue;
            }
            // JavaScript reports the letters that it does not know either.
            const escaped = take(/^\\(?:([A-Za-z])|([^]))/);
            if (!escaped) {
                throw invalidRegex(pattern, 'it ends with "\\"');
            }
            result += escaped[1] ? escaped[0] : escapeCharacter(escaped[2]);
            // The braces of `\u{1F600}` are not a quantifier.
            result += escaped[1] === 'u' ? take(/^\{[\dA-Fa-f]+\}/)?.[0] ?? '' : '';
            continue;
        }

        const quantifier = take(/^\{\d+(?:,\d*)?\}/);
        if (quantifier) {
            result += quantifier[0];
            continue;
        }
        position++;
        if (char === '(') {
            // The groups with a name, of JavaScript, count too.
            groups += /^(?!\?)|^\?<[^=!]/.test(pattern.slice(position, position + 3)) ? 1 : 0;
            result += char;
        } else if (char === '.') {
            result += dotAll ? '[^]' : '[^\\n\\r]';
        } else {
            result += /[\]{}]/.test(char) ? `\\${char}` : char;
        }
    }
    return result;
}
