import { XPathContext, XPathResult, hasNonNodeContextItem } from '../context';
import { XPathNode } from '../node';
import { XPathExpression } from './expression';
import { JsonToXmlConverter, JsonToXmlOptions } from './json-to-xml-converter';
import {
    AtomicType,
    aggregateDates,
    castAs,
    getAtomicType,
    getDistinctKey,
    resolveQNamePrefix,
} from '../types';
import {
    functionSignatureMismatch,
    unresolvedNameReference,
    typeMismatch,
    invalidCastArgument,
    XPathDynamicError,
} from '../errors';
import * as HOF from '../functions/higher-order-functions';
import * as MATH from '../functions/math-functions';
import * as SEQ30 from '../functions/sequence-functions-30';
import * as SEQ from '../functions/sequence-functions';
import * as STR from '../functions/string-functions';
import { collectionFn, docAvailableFn, docFn } from '../functions/collection-functions';
import { errorFn } from '../functions/error-functions';
import { trace } from '../functions/trace-function';
import { DEFAULT_COLLATION } from '../constants';
import * as NUM from '../functions/numeric-functions';
import * as ENV from '../functions/environment-functions';
import * as STR30 from '../functions/string-functions-30';
import * as ARRAY from '../functions/array-functions';

import * as MAP from '../functions/map-functions';
import * as JSONF from '../functions/json-functions';
import * as QNAME from '../functions/qname-functions';
import * as URI from '../functions/uri-functions';
import * as NODE from '../functions/node-functions';
import * as DATE from '../functions/datetime-functions';
import { formatDateOrTime } from '../functions/date-formatting';
import { getStringValueFromNode } from './node-utils';

/**
 * Atomizes one item: a node gives its string value, any other item is
 * returned as it is.
 */
const atomizeItem = (item: any): any => {
    if (item === null || typeof item !== 'object') {
        return item;
    }
    if (typeof item.stringValue === 'function') {
        return item.stringValue();
    }
    if (typeof item.nodeType === 'number') {
        const value = getStringValueFromNode(item);
        if (value !== null) return value;
        if (typeof item.textContent === 'string') return item.textContent;
        return item.nodeValue === undefined || item.nodeValue === null ? '' : String(item.nodeValue);
    }
    return item;
};

/** Atomizes every item of a sequence (or a single item). */
const atomizeSequence = (arg: any): any[] => {
    if (arg === null || arg === undefined) return [];
    return (Array.isArray(arg) ? arg : [arg]).map(atomizeItem);
};

/**
 * The string value of an argument: the first item, atomized, or the empty
 * string for the empty sequence.
 */
const toStringValue = (arg: any): string => {
    const items = atomizeSequence(arg);
    return items.length === 0 ? '' : String(items[0] ?? '');
};

/** The numeric value of an argument, as `toStringValue` but for numbers. */
const toNumberValue = (arg: any): number => {
    const items = atomizeSequence(arg);
    return items.length === 0 ? NaN : Number(items[0]);
};

const isXPath1 = (context: XPathContext): boolean =>
    (context?.xpathVersion ?? context?.xsltVersion ?? '1.0') === '1.0';

/** The number that a string has, by the rules of xs:double, or null if it has none. */
const parseDouble = (text: string): number | null => {
    const value = text.replace(/^[\t\n\r ]+|[\t\n\r ]+$/g, '');
    if (/^[+-]?INF$/.test(value)) return value.startsWith('-') ? -Infinity : Infinity;
    if (value === 'NaN') return NaN;
    return /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(value) ? Number(value) : null;
};

/**
 * The items for fn:sum, fn:avg, fn:min and fn:max. The value of a node has no type, so
 * it counts as a number. It is an error if it is not one, or NaN in XPath 1.0.
 */
const toAggregateItems = (context: XPathContext, name: string, arg: any): any[] =>
    (arg === null || arg === undefined ? [] : Array.isArray(arg) ? arg : [arg]).map((item: any) => {
        const value = atomizeItem(item);
        if (typeof item?.nodeType !== 'number') return value;
        const number = parseDouble(String(value));
        if (number === null && !isXPath1(context)) {
            throw new XPathDynamicError('FORG0001', `${name}(): "${value}" is not a number`);
        }
        return number ?? NaN;
    });

/** The items for fn:sum and fn:avg, which can't have text that is not a number. */
const toNumericItems = (context: XPathContext, name: string, arg: any): any[] => {
    const items = toAggregateItems(context, name, arg);
    const text = items.find((item) => typeof item === 'string' && parseDouble(item) === null);
    if (text !== undefined && !isXPath1(context)) {
        throw new XPathDynamicError('FORG0006', `${name}(): "${text}" is not a number`);
    }
    return items;
};

/** The items for fn:min and fn:max, which can't have both numbers and other text. */
const toComparableItems = (context: XPathContext, name: string, arg: any): any[] => {
    const items = toAggregateItems(context, name, arg);
    return items.some((item) => typeof item === 'number') ? toNumericItems(context, name, items) : items;
};

/** Casts the argument of a constructor function called by reference, as in `xs:integer#1`. */
const castArgument = (arg: any, typeName: string): any => {
    const item = Array.isArray(arg) && arg.length === 1 ? arg[0] : arg;
    if (item === null || item === undefined || (Array.isArray(item) && item.length === 0)) {
        return [];
    }
    return castAs(atomizeItem(item), typeName);
};

/**
 * Calls a function of one argument with the argument cast to a type, and casts the result if
 * `resultType` is given. The empty sequence gives the empty sequence.
 */
const callWithType = (fn: (arg: any) => any, arg: any, typeName: string, resultType?: string): any => {
    const value = castArgument(arg, typeName);
    const result = Array.isArray(value) ? null : fn(value);
    if (result === null) return [];
    return resultType ? castAs(result, resultType) : result;
};

/** Calls one of the adjust-*-to-timezone functions. Without a time zone, they use the implicit one. */
const adjustToTimezone = (fn: typeof DATE.adjustDateToTimezone, typeName: string) =>
    (ctx: XPathContext, arg: any, ...timezone: any[]): any => {
        const target = timezone.length === 0 ? undefined : castArgument(timezone[0], 'dayTimeDuration');
        return callWithType((value) => fn(value, target, ctx), arg, typeName, typeName);
    };

/** fn:format-dateTime, fn:format-date or fn:format-time. The last argument, the place, has no effect. */
const formatWithPicture = (typeName: string) =>
    (_ctx: XPathContext, arg: any, picture: any, language?: any, calendar?: any): any =>
        callWithType(
            (value) =>
                formatDateOrTime(value, toStringValue(picture), toStringValue(language), toStringValue(calendar)),
            arg,
            typeName
        );

/**
 * Built-in function registry for XPath 2.0+ functions and for XPath 3.0
 * function references. Arguments arrive unatomized, so nodes must go
 * through atomizeItem, toStringValue or toNumberValue before use.
 */
const BUILT_IN_FUNCTIONS: Record<string, (context: XPathContext, ...args: any[]) => any> = {
    // String functions
    'upper-case': (_ctx, arg) => toStringValue(arg).toUpperCase(),
    'lower-case': (_ctx, arg) => toStringValue(arg).toLowerCase(),
    concat: (_ctx, ...args) => args.map((a) => toStringValue(a)).join(''),
    'string-join': (_ctx, seq, sep = '') =>
        atomizeSequence(seq).map((s) => String(s)).join(toStringValue(sep)),
    // Same rules as the unprefixed XPath 1.0 versions in XPathFunctionCall.
    substring: (_ctx, str, start, len?) => {
        const begin = Math.round(Number(start));
        const end = len === undefined ? Infinity : begin + Math.round(Number(len));
        return Array.from(toStringValue(str))
            .filter((_ch, i) => i + 1 >= begin && i + 1 < end)
            .join('');
    },
    'string-length': (_ctx, arg) => Array.from(toStringValue(arg)).length,
    'normalize-space': (_ctx, arg) =>
        toStringValue(arg)
            .replace(/^[\t\n\r ]+|[\t\n\r ]+$/g, '')
            .replace(/[\t\n\r ]+/g, ' '),
    contains: (_ctx, str, sub) => toStringValue(str).includes(toStringValue(sub)),
    'starts-with': (_ctx, str, sub) => toStringValue(str).startsWith(toStringValue(sub)),
    'ends-with': (_ctx, str, sub) => toStringValue(str).endsWith(toStringValue(sub)),
    translate: (_ctx, str, from, to) => {
        const s = toStringValue(str);
        const f = toStringValue(from);
        const t = toStringValue(to);
        let result = '';
        for (const char of s) {
            const idx = f.indexOf(char);
            if (idx === -1) result += char;
            else if (idx < t.length) result += t[idx];
        }
        return result;
    },
    'substring-before': (_ctx, str, sub) => {
        const index = toStringValue(str).indexOf(toStringValue(sub));
        return index === -1 ? '' : toStringValue(str).slice(0, index);
    },
    'substring-after': (_ctx, str, sub) => {
        const index = toStringValue(str).indexOf(toStringValue(sub));
        return index === -1 ? '' : toStringValue(str).slice(index + toStringValue(sub).length);
    },
    replace: (_ctx, input, pattern, replacement, flags?) =>
        STR.replace(toStringValue(input), toStringValue(pattern), toStringValue(replacement), toStringValue(flags)),
    matches: (_ctx, input, pattern, flags?) =>
        STR.matches(toStringValue(input), toStringValue(pattern), toStringValue(flags)),
    tokenize: (_ctx, input, pattern?, flags?) =>
        STR.tokenize(
            toStringValue(input),
            pattern === undefined ? undefined : toStringValue(pattern),
            toStringValue(flags)
        ),
    'codepoints-to-string': (_ctx, arg) => STR.codepointsToString(atomizeSequence(arg)),
    'string-to-codepoints': (_ctx, arg) => STR.stringToCodepoints(toStringValue(arg)),
    'normalize-unicode': (_ctx, arg, ...form) =>
        STR.normalizeUnicode(toStringValue(arg), ...form.map(toStringValue)),
    compare: (_ctx, first, second, ...collation) =>
        STR.compare(atomizeSequence(first), atomizeSequence(second), ...collation.map(toStringValue)) ?? [],
    'codepoint-equal': (_ctx, first, second) =>
        STR.codepointEqual(atomizeSequence(first), atomizeSequence(second)) ?? [],
    'default-collation': (ctx) => ctx.defaultCollation ?? DEFAULT_COLLATION,

    // Numeric functions
    abs: (_ctx, arg) => Math.abs(toNumberValue(arg)),
    ceiling: (_ctx, arg) => Math.ceil(toNumberValue(arg)),
    floor: (_ctx, arg) => Math.floor(toNumberValue(arg)),
    round: (_ctx, arg) => Math.round(toNumberValue(arg)),
    'round-half-to-even': (_ctx, arg, precision = 0) => {
        const p = Math.pow(10, Number(precision));
        const n = toNumberValue(arg) * p;
        const floor = Math.floor(n);
        const decimal = n - floor;
        if (decimal === 0.5) {
            return (floor % 2 === 0 ? floor : floor + 1) / p;
        }
        return Math.round(n) / p;
    },
    number: (_ctx, arg) => toNumberValue(arg),

    // Boolean functions
    true: () => true,
    false: () => false,
    not: (_ctx, arg) => !arg,
    boolean: (_ctx, arg) => {
        if (typeof arg === 'boolean') return arg;
        if (typeof arg === 'number') return arg !== 0 && !isNaN(arg);
        if (typeof arg === 'string') return arg.length > 0;
        if (Array.isArray(arg)) return arg.length > 0;
        return !!arg;
    },

    // Sequence functions
    count: (_ctx, seq) =>
        Array.isArray(seq) ? seq.length : seq === null || seq === undefined ? 0 : 1,
    sum: (ctx, seq, zero?) => SEQ.sum(toNumericItems(ctx, 'sum', seq), zero),
    avg: (ctx, seq) => NUM.avg(toNumericItems(ctx, 'avg', seq)),
    min: (ctx, seq, collation?) => NUM.min(toComparableItems(ctx, 'min', seq), collation),
    max: (ctx, seq, collation?) => NUM.max(toComparableItems(ctx, 'max', seq), collation),
    empty: (_ctx, seq) => {
        if (seq === null || seq === undefined) return true;
        if (Array.isArray(seq)) return seq.length === 0;
        return false;
    },
    exists: (_ctx, seq) => {
        if (seq === null || seq === undefined) return false;
        if (Array.isArray(seq)) return seq.length > 0;
        return true;
    },
    reverse: (_ctx, seq) => {
        if (!Array.isArray(seq)) return [seq];
        return [...seq].reverse();
    },
    'distinct-values': (_ctx, seq) => {
        const distinct = new Map<any, any>();
        for (const item of atomizeSequence(seq)) {
            const key = getDistinctKey(item);
            if (!distinct.has(key)) distinct.set(key, item);
        }
        return Array.from(distinct.values());
    },
    subsequence: (_ctx, seq, start, length?) => {
        if (!Array.isArray(seq)) seq = [seq];
        const startIdx = Math.round(Number(start)) - 1;
        if (length === undefined) {
            return seq.slice(Math.max(0, startIdx));
        }
        const len = Math.round(Number(length));
        return seq.slice(Math.max(0, startIdx), Math.max(0, startIdx) + len);
    },
    'insert-before': (_ctx, seq, pos, inserts) => {
        if (!Array.isArray(seq)) seq = seq === null ? [] : [seq];
        if (!Array.isArray(inserts)) inserts = [inserts];
        const position = Math.max(0, Math.round(Number(pos)) - 1);
        return [...seq.slice(0, position), ...inserts, ...seq.slice(position)];
    },
    remove: (_ctx, seq, pos) => {
        if (!Array.isArray(seq)) seq = [seq];
        const position = Math.round(Number(pos)) - 1;
        if (position < 0 || position >= seq.length) return seq;
        return [...seq.slice(0, position), ...seq.slice(position + 1)];
    },
    'index-of': (_ctx, seq, search) => {
        const items = atomizeSequence(search);
        if (items.length !== 1) {
            throw typeMismatch('a single item', `sequence of ${items.length} items`, 'index-of()');
        }
        return SEQ.indexOf(atomizeSequence(seq), items[0]);
    },
    'deep-equal': (_ctx, first, second) => SEQ.deepEqual(first, second),

    // Documents and collections, for contexts that have them
    doc: (ctx, uri) => {
        const [location] = atomizeSequence(uri);
        if (location === undefined) return [];
        const document = docFn(ctx, String(location));
        if (!document) {
            throw new XPathDynamicError('FODC0002', `doc(): the document "${location}" is not available`);
        }
        return [document];
    },
    'doc-available': (ctx, uri) => docAvailableFn(ctx, toStringValue(uri)),
    collection: (ctx, uri?) => collectionFn(ctx, toStringValue(uri) || undefined),

    error: (_ctx, code?, description?, errorObject?) =>
        errorFn(code, description === undefined ? undefined : toStringValue(description), errorObject),
    trace: (_ctx, value, label?) => trace(value, label === undefined ? undefined : toStringValue(label)),

    // Node functions
    position: (ctx) => ctx.position ?? 0,
    last: (ctx) => ctx.size ?? 0,
    string: (ctx, arg?) => {
        if (arg === undefined) {
            return ctx.node?.textContent ?? '';
        }
        if (Array.isArray(arg) && arg.length > 0) {
            return arg[0]?.textContent ?? String(arg[0]);
        }
        return String(arg);
    },
    'local-name': (ctx, arg?) => {
        const node = arg ? (Array.isArray(arg) ? arg[0] : arg) : ctx.node;
        return node?.localName ?? '';
    },
    'namespace-uri': (ctx, arg?) => {
        const node = arg ? (Array.isArray(arg) ? arg[0] : arg) : ctx.node;
        return node?.namespaceUri ?? '';
    },
    name: (ctx, arg?) => {
        const node = arg ? (Array.isArray(arg) ? arg[0] : arg) : ctx.node;
        return node?.nodeName ?? '';
    },
    'generate-id': (ctx, arg?) => NODE.generateId(arg, ctx),
    path: (ctx, arg?) => NODE.path(arg, ctx),
    'has-children': (ctx, arg?) => NODE.hasChildren(arg, ctx),

    // Higher-order functions (XPath 3.0)
    'for-each': HOF.forEach,
    filter: HOF.filter,
    'fold-left': HOF.foldLeft,
    'fold-right': HOF.foldRight,
    'for-each-pair': HOF.forEachPair,
    sort: SEQ30.sort,
    apply: HOF.apply,
    'function-name': HOF.functionName,
    'function-arity': HOF.functionArity,

    // Math functions (XPath 3.0 math namespace)
    'math:pi': MATH.pi,
    'math:exp': MATH.exp,
    'math:exp10': MATH.exp10,
    'math:log': MATH.log,
    'math:log10': MATH.log10,
    'math:pow': MATH.pow,
    'math:sqrt': MATH.sqrt,
    'math:sin': MATH.sin,
    'math:cos': MATH.cos,
    'math:tan': MATH.tan,
    'math:asin': MATH.asin,
    'math:acos': MATH.acos,
    'math:atan': MATH.atan,
    'math:atan2': MATH.atan2,

    // Sequence functions (XPath 3.0)
    head: (_ctx, seq) => SEQ.head(seq),
    tail: (_ctx, seq) => SEQ.tail(seq),
    innermost: SEQ30.innermost,
    outermost: SEQ30.outermost,

    // Environment functions (XPath 3.0)
    'environment-variable': ENV.environmentVariable,
    'available-environment-variables': ENV.availableEnvironmentVariables,

    // Array functions (XPath 3.1)
    'array:size': ARRAY.arraySize,
    'array:get': ARRAY.arrayGet,
    'array:put': ARRAY.arrayPut,
    'array:append': ARRAY.arrayAppend,
    'array:subarray': ARRAY.arraySubarray,
    'array:remove': ARRAY.arrayRemove,
    'array:insert-before': ARRAY.arrayInsertBefore,
    'array:head': ARRAY.arrayHead,
    'array:tail': ARRAY.arrayTail,
    'array:reverse': ARRAY.arrayReverse,
    'array:join': ARRAY.arrayJoin,
    'array:flatten': ARRAY.arrayFlatten,
    'array:for-each': ARRAY.arrayForEach,
    'array:filter': ARRAY.arrayFilter,
    'array:fold-left': ARRAY.arrayFoldLeft,
    'array:fold-right': ARRAY.arrayFoldRight,
    'array:sort': ARRAY.arraySort,

    // Map functions (XPath 3.1)
    'map:size': MAP.mapSize,
    'map:keys': MAP.mapKeys,
    'map:contains': MAP.mapContains,
    'map:get': MAP.mapGet,
    'map:put': MAP.mapPut,
    'map:entry': MAP.mapEntry,
    'map:merge': MAP.mapMerge,
    'map:for-each': MAP.mapForEach,
    'map:remove': MAP.mapRemove,

    // JSON functions (XPath 3.1)
    // Note: xml-to-json is NOT registered here because XSLT provides its own version
    // with version checking (only allowed in XSLT 3.0). The XSLT version is registered
    // via context.functions in xpath.ts and takes precedence.
    'parse-json': JSONF.parseJson,
    serialize: JSONF.serialize,
    'json-to-xml': JSONF.jsonToXml,

    // String functions (XPath 3.0 additions)
    'analyze-string': (ctx, input, pattern, flags?) =>
        STR30.analyzeString(ctx, toStringValue(input), toStringValue(pattern), toStringValue(flags)),
    'format-integer': STR30.formatInteger,
    'format-number': STR30.formatNumber,

    // XPath 2.0 Type Constructor Functions (xs:* namespace)
    // These wrap the type system's castAs functionality for function references
    'xs:string': (_ctx, arg) => castArgument(arg, 'string'),
    'xs:boolean': (_ctx, arg) => castArgument(arg, 'boolean'),
    'xs:decimal': (_ctx, arg) => castArgument(arg, 'decimal'),
    'xs:float': (_ctx, arg) => castArgument(arg, 'float'),
    'xs:double': (_ctx, arg) => castArgument(arg, 'double'),
    'xs:integer': (_ctx, arg) => castArgument(arg, 'integer'),
    'xs:duration': (_ctx, arg) => castArgument(arg, 'duration'),
    'xs:yearMonthDuration': (_ctx, arg) => castArgument(arg, 'yearMonthDuration'),
    'xs:dayTimeDuration': (_ctx, arg) => castArgument(arg, 'dayTimeDuration'),
    'xs:dateTime': (_ctx, arg) => castArgument(arg, 'dateTime'),
    'xs:date': (_ctx, arg) => castArgument(arg, 'date'),
    'xs:time': (_ctx, arg) => castArgument(arg, 'time'),
    'xs:anyURI': (_ctx, arg) => castArgument(arg, 'anyURI'),
    'xs:QName': (ctx, arg) => resolveQNamePrefix(castArgument(arg, 'QName'), ctx?.namespaces),
    'xs:untypedAtomic': (_ctx, arg) => castArgument(arg, 'untypedAtomic'),
    // Gregorian types
    'xs:gYearMonth': (_ctx, arg) => castArgument(arg, 'gYearMonth'),
    'xs:gYear': (_ctx, arg) => castArgument(arg, 'gYear'),
    'xs:gMonthDay': (_ctx, arg) => castArgument(arg, 'gMonthDay'),
    'xs:gDay': (_ctx, arg) => castArgument(arg, 'gDay'),
    'xs:gMonth': (_ctx, arg) => castArgument(arg, 'gMonth'),
    // Binary types
    'xs:hexBinary': (_ctx, arg) => castArgument(arg, 'hexBinary'),
    'xs:base64Binary': (_ctx, arg) => castArgument(arg, 'base64Binary'),
    // Integer-derived types
    'xs:long': (_ctx, arg) => castArgument(arg, 'long'),
    'xs:int': (_ctx, arg) => castArgument(arg, 'int'),
    'xs:short': (_ctx, arg) => castArgument(arg, 'short'),
    'xs:byte': (_ctx, arg) => castArgument(arg, 'byte'),
    'xs:nonPositiveInteger': (_ctx, arg) => castArgument(arg, 'nonPositiveInteger'),
    'xs:negativeInteger': (_ctx, arg) => castArgument(arg, 'negativeInteger'),
    'xs:nonNegativeInteger': (_ctx, arg) => castArgument(arg, 'nonNegativeInteger'),
    'xs:positiveInteger': (_ctx, arg) => castArgument(arg, 'positiveInteger'),
    'xs:unsignedLong': (_ctx, arg) => castArgument(arg, 'unsignedLong'),
    'xs:unsignedInt': (_ctx, arg) => castArgument(arg, 'unsignedInt'),
    'xs:unsignedShort': (_ctx, arg) => castArgument(arg, 'unsignedShort'),
    'xs:unsignedByte': (_ctx, arg) => castArgument(arg, 'unsignedByte'),

    // XPath 2.0 QName Functions
    QName: (_ctx, uri, qname) => QNAME.QName(toStringValue(uri), toStringValue(qname)),
    'resolve-QName': (_ctx, qname, element) => QNAME.resolveQName(toStringValue(qname), element),
    'prefix-from-QName': (_ctx, arg) => QNAME.prefixFromQName(arg),
    'local-name-from-QName': (_ctx, arg) => QNAME.localNameFromQName(arg),
    'namespace-uri-from-QName': (_ctx, arg) => QNAME.namespaceUriFromQName(arg),
    'in-scope-prefixes': (_ctx, element) => QNAME.inScopePrefixes(element),
    'namespace-uri-for-prefix': (_ctx, prefix, element) => QNAME.namespaceUriForPrefix(toStringValue(prefix), element),

    // XPath 2.0 URI Functions
    'static-base-uri': (ctx) => ctx.baseUri ?? [],
    'resolve-uri': (ctx, relative, base?) => URI.resolveUri(relative, base, ctx),
    'encode-for-uri': (_ctx, uriPart) => URI.encodeForUri(uriPart),
    'iri-to-uri': (_ctx, iri) => URI.iriToUri(iri),
    'escape-html-uri': (_ctx, uri) => URI.escapeHtmlUri(uri),

    // XPath 2.0 Node Functions (enhanced)
    root: (ctx, arg?) => NODE.root(arg, ctx),
    'base-uri': (ctx, arg?) => NODE.baseUri(arg, ctx),
    'document-uri': (ctx, arg?) => NODE.documentUri(arg, ctx),
    nilled: (ctx, arg?) => NODE.nilled(arg, ctx),
    'node-name': (ctx, arg?) => NODE.nodeName(arg, ctx),
    data: (_ctx, arg) => NODE.data(arg),
    lang: (ctx, testlang, node?) => NODE.lang(testlang, node, ctx),

    // XPath 2.0 Cardinality Functions
    'zero-or-one': (_ctx, arg) => SEQ.zeroOrOne(arg),
    'one-or-more': (_ctx, arg) => SEQ.oneOrMore(arg),
    'exactly-one': (_ctx, arg) => SEQ.exactlyOne(arg),
    unordered: (_ctx, arg) => SEQ.unordered(arg),

    // XPath 2.0 Date/Time Functions
    dateTime: (_ctx, date, time) => {
        const [day, hour] = [castArgument(date, 'date'), castArgument(time, 'time')];
        return Array.isArray(day) || Array.isArray(hour) ? [] : DATE.dateTime(day, hour);
    },
    'current-dateTime': (ctx) => castAs(DATE.currentDateTime(ctx), 'dateTime'),
    'current-date': (ctx) => castAs(DATE.currentDate(ctx), 'date'),
    'current-time': (ctx) => castAs(DATE.currentTime(ctx), 'time'),
    'implicit-timezone': (ctx) => castAs(DATE.implicitTimezone(ctx), 'dayTimeDuration'),
    'year-from-dateTime': (_ctx, arg) => callWithType(DATE.yearFromDateTime, arg, 'dateTime'),
    'month-from-dateTime': (_ctx, arg) => callWithType(DATE.monthFromDateTime, arg, 'dateTime'),
    'day-from-dateTime': (_ctx, arg) => callWithType(DATE.dayFromDateTime, arg, 'dateTime'),
    'hours-from-dateTime': (_ctx, arg) => callWithType(DATE.hoursFromDateTime, arg, 'dateTime'),
    'minutes-from-dateTime': (_ctx, arg) => callWithType(DATE.minutesFromDateTime, arg, 'dateTime'),
    'seconds-from-dateTime': (_ctx, arg) => callWithType(DATE.secondsFromDateTime, arg, 'dateTime'),
    'timezone-from-dateTime': (_ctx, arg) => callWithType(DATE.timezoneFromDateTime, arg, 'dateTime', 'dayTimeDuration'),
    'year-from-date': (_ctx, arg) => callWithType(DATE.yearFromDate, arg, 'date'),
    'month-from-date': (_ctx, arg) => callWithType(DATE.monthFromDate, arg, 'date'),
    'day-from-date': (_ctx, arg) => callWithType(DATE.dayFromDate, arg, 'date'),
    'timezone-from-date': (_ctx, arg) => callWithType(DATE.timezoneFromDate, arg, 'date', 'dayTimeDuration'),
    'hours-from-time': (_ctx, arg) => callWithType(DATE.hoursFromTime, arg, 'time'),
    'minutes-from-time': (_ctx, arg) => callWithType(DATE.minutesFromTime, arg, 'time'),
    'seconds-from-time': (_ctx, arg) => callWithType(DATE.secondsFromTime, arg, 'time'),
    'timezone-from-time': (_ctx, arg) => callWithType(DATE.timezoneFromTime, arg, 'time', 'dayTimeDuration'),
    'years-from-duration': (_ctx, arg) => callWithType(DATE.yearsFromDuration, arg, 'duration'),
    'months-from-duration': (_ctx, arg) => callWithType(DATE.monthsFromDuration, arg, 'duration'),
    'days-from-duration': (_ctx, arg) => callWithType(DATE.daysFromDuration, arg, 'duration'),
    'hours-from-duration': (_ctx, arg) => callWithType(DATE.hoursFromDuration, arg, 'duration'),
    'minutes-from-duration': (_ctx, arg) => callWithType(DATE.minutesFromDuration, arg, 'duration'),
    'seconds-from-duration': (_ctx, arg) => callWithType(DATE.secondsFromDuration, arg, 'duration'),
    'adjust-dateTime-to-timezone': adjustToTimezone(DATE.adjustDateTimeToTimezone, 'dateTime'),
    'adjust-date-to-timezone': adjustToTimezone(DATE.adjustDateToTimezone, 'date'),
    'adjust-time-to-timezone': adjustToTimezone(DATE.adjustTimeToTimezone, 'time'),
    'format-dateTime': formatWithPicture('dateTime'),
    'format-date': formatWithPicture('date'),
    'format-time': formatWithPicture('time'),
};

/**
 * Function arity information for variadic functions.
 * Format: [minArgs, maxArgs]
 */
const FUNCTION_ARITY: Record<string, [number, number]> = {
    concat: [2, Infinity],
    'upper-case': [1, 1],
    'lower-case': [1, 1],
    contains: [2, 3],
    'starts-with': [2, 3],
    'ends-with': [2, 3],
    'substring-before': [2, 3],
    'substring-after': [2, 3],
    translate: [3, 3],
    abs: [1, 1],
    ceiling: [1, 1],
    floor: [1, 1],
    true: [0, 0],
    false: [0, 0],
    not: [1, 1],
    boolean: [1, 1],
    count: [1, 1],
    sum: [1, 2],
    avg: [1, 1],
    min: [1, 2],
    max: [1, 2],
    empty: [1, 1],
    exists: [1, 1],
    reverse: [1, 1],
    'distinct-values': [1, 2],
    position: [0, 0],
    last: [0, 0],
    substring: [2, 3],
    'string-join': [1, 2],
    'normalize-space': [0, 1],
    'string-length': [0, 1],
    'local-name': [0, 1],
    'namespace-uri': [0, 1],
    name: [0, 1],
    'generate-id': [0, 1],
    path: [0, 1],
    'has-children': [0, 1],
    round: [1, 2],
    'round-half-to-even': [1, 2],
    string: [0, 1],
    number: [0, 1],
    replace: [3, 4],
    matches: [2, 3],
    tokenize: [1, 3],
    // XSLT 2.0 regex functions
    'regex-group': [1, 1],
    // XSLT 2.0 grouping functions
    'current-group': [0, 0],
    'current-grouping-key': [0, 0],
    'codepoints-to-string': [1, 1],
    'string-to-codepoints': [1, 1],
    'normalize-unicode': [1, 2],
    compare: [2, 3],
    'index-of': [2, 3],
    'deep-equal': [2, 3],
    doc: [1, 1],
    'doc-available': [1, 1],
    collection: [0, 1],
    error: [0, 3],
    trace: [1, 2],
    'codepoint-equal': [2, 2],
    'default-collation': [0, 0],
    subsequence: [2, 3],
    'insert-before': [3, 3],
    remove: [2, 2],
    // Higher-order functions
    'for-each': [2, 2],
    filter: [2, 2],
    'fold-left': [3, 3],
    'fold-right': [3, 3],
    'for-each-pair': [3, 3],
    sort: [1, 3],
    apply: [2, 2],
    'function-name': [1, 1],
    'function-arity': [1, 1],
    // Math functions
    'math:pi': [0, 0],
    'math:exp': [1, 1],
    'math:exp10': [1, 1],
    'math:log': [1, 1],
    'math:log10': [1, 1],
    'math:pow': [2, 2],
    'math:sqrt': [1, 1],
    'math:sin': [1, 1],
    'math:cos': [1, 1],
    'math:tan': [1, 1],
    'math:asin': [1, 1],
    'math:acos': [1, 1],
    'math:atan': [1, 1],
    'math:atan2': [2, 2],
    // Sequence functions (XPath 3.0)
    head: [1, 1],
    tail: [1, 1],
    innermost: [1, 1],
    outermost: [1, 1],
    // Environment functions (XPath 3.0)
    'environment-variable': [1, 1],
    'available-environment-variables': [0, 0],
    // Array functions (XPath 3.1)
    'array:size': [1, 1],
    'array:get': [2, 2],
    'array:put': [3, 3],
    'array:append': [2, 2],
    'array:subarray': [2, 3],
    'array:remove': [2, 2],
    'array:insert-before': [3, 3],
    'array:head': [1, 1],
    'array:tail': [1, 1],
    'array:reverse': [1, 1],
    'array:join': [1, 1],
    'array:flatten': [1, 1],
    'array:for-each': [2, 2],
    'array:filter': [2, 2],
    'array:fold-left': [3, 3],
    'array:fold-right': [3, 3],
    'array:sort': [1, 3],

    // Map functions (XPath 3.1)
    'map:size': [1, 1],
    'map:keys': [1, 1],
    'map:contains': [2, 2],
    'map:get': [2, 2],
    'map:put': [3, 3],
    'map:entry': [2, 2],
    'map:merge': [1, 2],
    'map:for-each': [2, 2],
    'map:remove': [2, 2],

    // JSON functions (XPath 3.1)
    // Note: xml-to-json arity not registered here - handled by XSLT context.functions
    'parse-json': [1, 2],
    serialize: [1, 2],
    'json-to-xml': [1, 2],

    // String functions (XPath 3.0 additions)
    'analyze-string': [2, 3],
    'format-integer': [2, 3],
    'format-number': [2, 3],

    // XPath 2.0 Type Constructor Functions (xs:* namespace)
    'xs:string': [1, 1],
    'xs:boolean': [1, 1],
    'xs:decimal': [1, 1],
    'xs:float': [1, 1],
    'xs:double': [1, 1],
    'xs:integer': [1, 1],
    'xs:duration': [1, 1],
    'xs:yearMonthDuration': [1, 1],
    'xs:dayTimeDuration': [1, 1],
    'xs:dateTime': [1, 1],
    'xs:date': [1, 1],
    'xs:time': [1, 1],
    'xs:anyURI': [1, 1],
    'xs:QName': [1, 1],
    'xs:untypedAtomic': [1, 1],
    'xs:gYearMonth': [1, 1],
    'xs:gYear': [1, 1],
    'xs:gMonthDay': [1, 1],
    'xs:gDay': [1, 1],
    'xs:gMonth': [1, 1],
    'xs:hexBinary': [1, 1],
    'xs:base64Binary': [1, 1],
    'xs:long': [1, 1],
    'xs:int': [1, 1],
    'xs:short': [1, 1],
    'xs:byte': [1, 1],
    'xs:nonPositiveInteger': [1, 1],
    'xs:negativeInteger': [1, 1],
    'xs:nonNegativeInteger': [1, 1],
    'xs:positiveInteger': [1, 1],
    'xs:unsignedLong': [1, 1],
    'xs:unsignedInt': [1, 1],
    'xs:unsignedShort': [1, 1],
    'xs:unsignedByte': [1, 1],

    // XPath 2.0 QName Functions
    QName: [2, 2],
    'resolve-QName': [2, 2],
    'prefix-from-QName': [1, 1],
    'local-name-from-QName': [1, 1],
    'namespace-uri-from-QName': [1, 1],
    'in-scope-prefixes': [1, 1],
    'namespace-uri-for-prefix': [2, 2],

    // XPath 2.0 URI Functions
    'static-base-uri': [0, 0],
    'resolve-uri': [1, 2],
    'encode-for-uri': [1, 1],
    'iri-to-uri': [1, 1],
    'escape-html-uri': [1, 1],

    // XPath 2.0 Node Functions (enhanced)
    root: [0, 1],
    'base-uri': [0, 1],
    'document-uri': [1, 1],
    nilled: [1, 1],
    'node-name': [1, 1],
    data: [1, 1],
    lang: [1, 2],

    // XPath 2.0 Cardinality Functions
    'zero-or-one': [1, 1],
    'one-or-more': [1, 1],
    'exactly-one': [1, 1],
    unordered: [1, 1],

    // XPath 2.0 Date/Time Functions
    dateTime: [2, 2],
    'current-dateTime': [0, 0],
    'current-date': [0, 0],
    'current-time': [0, 0],
    'implicit-timezone': [0, 0],
    'year-from-dateTime': [1, 1],
    'month-from-dateTime': [1, 1],
    'day-from-dateTime': [1, 1],
    'hours-from-dateTime': [1, 1],
    'minutes-from-dateTime': [1, 1],
    'seconds-from-dateTime': [1, 1],
    'timezone-from-dateTime': [1, 1],
    'year-from-date': [1, 1],
    'month-from-date': [1, 1],
    'day-from-date': [1, 1],
    'timezone-from-date': [1, 1],
    'hours-from-time': [1, 1],
    'minutes-from-time': [1, 1],
    'seconds-from-time': [1, 1],
    'timezone-from-time': [1, 1],
    'years-from-duration': [1, 1],
    'months-from-duration': [1, 1],
    'days-from-duration': [1, 1],
    'hours-from-duration': [1, 1],
    'minutes-from-duration': [1, 1],
    'seconds-from-duration': [1, 1],
    'adjust-dateTime-to-timezone': [1, 2],
    'adjust-date-to-timezone': [1, 2],
    'adjust-time-to-timezone': [1, 2],
    'format-dateTime': [2, 5],
    'format-date': [2, 5],
    'format-time': [2, 5],
};

/**
 * Get a built-in function implementation by name.
 */
export function getBuiltInFunction(
    name: string
): ((context: XPathContext, ...args: any[]) => any) | undefined {
    return BUILT_IN_FUNCTIONS[name];
}

/**
 * Get the arity range for a built-in function.
 */
export function getBuiltInFunctionArity(name: string): [number, number] | undefined {
    return FUNCTION_ARITY[name];
}

/** The functions that only `XPathFunctionCall` has, since they can't be called by reference. */
const CALL_ONLY_FUNCTIONS = ['regex-group', 'current-group', 'current-grouping-key'];

const PREFIXES: Record<string, string> = {
    'http://www.w3.org/2005/xpath-functions': '',
    'http://www.w3.org/2005/xpath-functions/math': 'math:',
    'http://www.w3.org/2005/xpath-functions/array': 'array:',
    'http://www.w3.org/2005/xpath-functions/map': 'map:',
    'http://www.w3.org/2001/XMLSchema': 'xs:',
};

/**
 * Whether a function of this library can be called.
 * @param name The name, as in a call: `max`, `fn:max`, `math:pi` or `Q{uri}name`.
 * @param arity The number of arguments. Without it, any number is accepted.
 */
export function isFunctionAvailable(name: string, arity?: number): boolean {
    const [, uri, localName] = /^Q\{([^{}]*)\}(.+)$/.exec(name) ?? [];
    const key = uri === undefined ? name.replace(/^fn:/, '') : `${PREFIXES[uri.trim()] ?? `{${uri}}`}${localName}`;
    const has = (functions: object) => Object.prototype.hasOwnProperty.call(functions, key);
    if (!has(BUILT_IN_FUNCTIONS) && !CALL_ONLY_FUNCTIONS.includes(key)) {
        return false;
    }
    const [minimum, maximum] = has(FUNCTION_ARITY) ? FUNCTION_ARITY[key] : [0, Infinity];
    return arity === undefined || (arity >= minimum && arity <= maximum);
}

export class XPathFunctionCall extends XPathExpression {
    name: string;
    args: XPathExpression[];
    private jsonConverter: JsonToXmlConverter = new JsonToXmlConverter();

    constructor(name: string, args: XPathExpression[]) {
        super();
        this.name = name;
        this.args = args;
    }

    evaluate(context: XPathContext): XPathResult {
        const evaluatedArgs = this.args.map((arg) => arg.evaluate(context));

        // XPath 2.0 constructor functions: QName(...) delegates to atomic type cast
        const constructorType = this.getConstructorType();
        if (constructorType) {
            if (evaluatedArgs.length !== 1) {
                throw functionSignatureMismatch(this.name, '1', evaluatedArgs.length);
            }

            const raw = evaluatedArgs[0];
            if (Array.isArray(raw)) {
                // The parameter type is `xs:anyAtomicType?`: empty gives empty.
                if (raw.length === 0) {
                    return [];
                }
                if (raw.length !== 1) {
                    throw typeMismatch(
                        'single item',
                        `sequence of ${raw.length} items`,
                        `constructor function ${this.name}`
                    );
                }
                return this.castConstructorValue(constructorType, raw[0], context);
            }

            if (raw === undefined || raw === null) {
                return [];
            }

            return this.castConstructorValue(constructorType, raw, context);
        }

        // Built-in XPath 1.0 functions
        switch (this.name) {
            // Node set functions
            case 'last':
                return context.size ?? 0;
            case 'position':
                return context.position ?? 0;
            case 'count':
                return Array.isArray(evaluatedArgs[0]) ? evaluatedArgs[0].length : 0;
            case 'local-name':
                return this.localName(evaluatedArgs, context);
            case 'namespace-uri':
                return this.namespaceUri(evaluatedArgs, context);
            case 'name':
                return this.nodeName(evaluatedArgs, context);

            // String functions
            case 'string':
                return this.stringValue(evaluatedArgs, context);
            case 'concat':
                return evaluatedArgs.map((arg) => this.convertToString(arg)).join('');
            case 'starts-with':
                return this.convertToString(evaluatedArgs[0]).startsWith(this.convertToString(evaluatedArgs[1]));
            case 'contains':
                return this.convertToString(evaluatedArgs[0]).includes(this.convertToString(evaluatedArgs[1]));
            case 'substring-before':
                return this.substringBefore(evaluatedArgs);
            case 'substring-after':
                return this.substringAfter(evaluatedArgs);
            case 'substring':
                return this.substring(evaluatedArgs, context);
            case 'string-length':
                return this.stringLength(evaluatedArgs, context);
            case 'normalize-space':
                return this.normalizeSpace(evaluatedArgs, context);
            case 'translate':
                return this.translate(evaluatedArgs);

            // Boolean functions
            case 'boolean':
                return this.toBoolean(evaluatedArgs[0]);
            case 'not':
                return !this.toBoolean(evaluatedArgs[0]);
            case 'true':
                return true;
            case 'false':
                return false;
            case 'lang':
                return this.lang(evaluatedArgs, context);

            // Number functions
            case 'number':
                return this.toNumber(evaluatedArgs, context);
            case 'sum':
                return this.sum(evaluatedArgs, context);
            case 'floor':
                return this.roundWith(Math.floor, evaluatedArgs[0], context);
            case 'ceiling':
                return this.roundWith(Math.ceil, evaluatedArgs[0], context);
            case 'round':
                return this.roundWith(Math.round, evaluatedArgs[0], context);

            // JSON functions (XPath 3.1)
            case 'json-to-xml':
                return this.jsonToXml(evaluatedArgs, context);

            // XSLT 2.0 regex-group function (used in xsl:analyze-string)
            case 'regex-group': {
                const groupIndex = Math.floor(Number(evaluatedArgs[0]));
                // Access regex groups from context.extensions (set during xsl:analyze-string)
                const regexGroups = context.extensions?.regexGroups as string[] | undefined;
                if (regexGroups && groupIndex >= 0 && groupIndex < regexGroups.length) {
                    return regexGroups[groupIndex] ?? '';
                }
                // If context doesn't have regex groups or index out of range, return empty string
                return '';
            }

            // XSLT 2.0 current-group function (used in xsl:for-each-group)
            case 'current-group': {
                // Access current group from context.extensions (set during xsl:for-each-group)
                const currentGroup = context.extensions?.currentGroup;
                return currentGroup ?? [];
            }

            // XSLT 2.0 current-grouping-key function (used in xsl:for-each-group)
            case 'current-grouping-key': {
                // Access current grouping key from context.extensions (set during xsl:for-each-group)
                const currentGroupingKey = context.extensions?.currentGroupingKey;
                return currentGroupingKey ?? '';
            }

            default:
                // Check for custom functions in context FIRST (including XSLT extension functions)
                // This allows XSLT/custom functions to override built-in functions if needed
                // `fn:` is the prefix of the functions without prefix
                const customFunc = context.functions?.[this.name] ??
                    (this.name.startsWith('fn:') ? context.functions?.[this.name.substring(3)] : undefined);
                if (typeof customFunc === 'function') {
                    // Call custom function with context as first argument, followed by evaluated args
                    // This allows XSLT functions to access context.node, context.variables, etc.
                    return customFunc(context, ...evaluatedArgs);
                }

                // Check built-in XPath 2.0/3.0 functions from the BUILT_IN_FUNCTIONS map
                let builtInFunc = BUILT_IN_FUNCTIONS[this.name];

                // If not found and name has fn: prefix, try without it (fn: is the default function namespace)
                if (!builtInFunc && this.name.startsWith('fn:')) {
                    const localName = this.name.substring(3); // Remove 'fn:' prefix
                    builtInFunc = BUILT_IN_FUNCTIONS[localName];
                }

                // If not found and name is an EQName, try to resolve it
                if (!builtInFunc && this.name.startsWith('Q{')) {
                    const { namespace, localName } = this.parseEQName(this.name);

                    // Try local name first
                    builtInFunc = BUILT_IN_FUNCTIONS[localName];

                    // If still not found and namespace is math, try with math: prefix
                    if (
                        !builtInFunc &&
                        namespace === 'http://www.w3.org/2005/xpath-functions/math'
                    ) {
                        builtInFunc = BUILT_IN_FUNCTIONS['math:' + localName];
                    }

                    // If still not found and namespace is array, try with array: prefix
                    if (
                        !builtInFunc &&
                        namespace === 'http://www.w3.org/2005/xpath-functions/array'
                    ) {
                        builtInFunc = BUILT_IN_FUNCTIONS['array:' + localName];
                    }
                }

                if (builtInFunc) {
                    return builtInFunc(context, ...evaluatedArgs);
                }

                throw unresolvedNameReference(this.name, 'function');
        }
    }

    private parseEQName(name: string): { namespace: string; localName: string } {
        // Parse EQName format: Q{namespace}localName
        const match = name.match(/^Q\{([^}]*)\}(.+)$/);
        if (match) {
            return {
                namespace: match[1],
                localName: match[2],
            };
        }
        // Fallback if not a valid EQName
        return { namespace: '', localName: name };
    }

    private getConstructorType(): AtomicType | undefined {
        // Only treat xs: namespace function names as constructor functions
        // to avoid clobbering user-defined functions like my:double
        if (!this.name.includes(':')) {
            return undefined;
        }

        const [prefix, localName] = this.name.split(':');
        if (!localName) {
            return undefined;
        }

        // Only xs: namespace is for constructor functions
        if (prefix !== 'xs') {
            return undefined;
        }

        return getAtomicType(localName);
    }

    private castConstructorValue(constructorType: AtomicType, value: unknown, context: XPathContext): XPathResult {
        // A node is converted from its string value.
        const atomicValue = atomizeItem(value);
        let result: any;
        try {
            result = constructorType.cast(atomicValue);
        } catch (err) {
            throw invalidCastArgument(atomicValue, this.name);
        }
        return resolveQNamePrefix(result, context.namespaces);
    }

    private toBoolean(value: XPathResult): boolean {
        if (typeof value === 'boolean') return value;
        if (typeof value === 'number') return value !== 0 && !isNaN(value);
        if (typeof value === 'string') return value.length > 0;
        if (Array.isArray(value)) return value.length > 0;
        return !!value;
    }

    /**
     * Converts a string to a number by XPath rules, not JavaScript's `Number()`,
     * which also accepts hex/octal/binary literals and "Infinity".
     * - XPath 1.0 §4.4: optional "-", digits with an optional fraction, nothing else.
     * - XPath 2.0+: the xs:double lexical form (exponents, INF, NaN).
     * Only XML whitespace (#x20, #x9, #xD, #xA) is trimmed.
     */
    private parseXPathNumber(text: string, context: XPathContext): number {
        const trimmed = text.replace(/^[\t\n\r ]+|[\t\n\r ]+$/g, '');
        const isXPath2 =
            (context.xpathVersion !== undefined && context.xpathVersion !== '1.0') ||
            (context.xsltVersion !== undefined && context.xsltVersion !== '1.0');

        if (isXPath2) {
            if (trimmed === 'INF' || trimmed === '+INF') return Infinity;
            if (trimmed === '-INF') return -Infinity;
            return /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(trimmed) ? Number(trimmed) : NaN;
        }

        return /^-?(\d+(\.\d*)?|\.\d+)$/.test(trimmed) ? Number(trimmed) : NaN;
    }

    private roundWith(
        fn: (n: number) => number,
        arg: XPathResult,
        context: XPathContext
    ): XPathResult {
        const isXPath2 =
            (context.xpathVersion !== undefined && context.xpathVersion !== '1.0') ||
            (context.xsltVersion !== undefined && context.xsltVersion !== '1.0');
        const isEmpty =
            arg === null || arg === undefined || (Array.isArray(arg) && arg.length === 0);
        if (isEmpty && isXPath2) return [];
        return fn(this.toNumber([arg], context));
    }

    private toNumber(args: XPathResult[], context: XPathContext): number {
        const toNumberFromString = (text: string): number => this.parseXPathNumber(text, context);

        if (args.length === 0) {
            return hasNonNodeContextItem(context)
                ? this.toNumber([context.contextItem], context)
                : toNumberFromString(this.stringValue([], context));
        }
        const value = args[0];

        // Handle NodeValue objects from XSLT context (NumberValue, StringValue, etc.)
        if (typeof value === 'object' && value !== null && 'numberValue' in value && typeof (value as any).numberValue === 'function') {
            return (value as any).numberValue();
        }

        // Handle node-set: get string value of first node then convert to number
        if (Array.isArray(value)) {
            if (value.length === 0) return NaN;
            const firstNode = value[0];
            if (typeof firstNode === 'number' || typeof firstNode === 'boolean') {
                return Number(firstNode);
            }
            // Get the string value of the node first
            const stringValue = this.getNodeStringValue(firstNode);
            return toNumberFromString(stringValue);
        }

        if (typeof value === 'object' && value !== null && 'nodeType' in value) {
            return toNumberFromString(this.getNodeStringValue(value));
        }

        if (typeof value === 'string') {
            return toNumberFromString(value);
        }

        return Number(value);
    }

    private stringValue(args: XPathResult[], context: XPathContext): string {
        if (args.length === 0) {
            return this.getNodeStringValue(context.node ?? context.contextItem);
        }
        const value = args[0];
        if (Array.isArray(value) && value.length > 0) {
            return this.getNodeStringValue(value[0]);
        }
        return String(value);
    }

    /**
     * Converts an XPath result to a string according to XPath 1.0 specification.
     * - Node-set: Returns the string-value of the first node in document order
     * - Number: Converts to string representation
     * - Boolean: Converts to 'true' or 'false'
     * - String: Returns as-is
     */
    private convertToString(value: XPathResult): string {
        // If it's a node-set (array), get the string-value of the first node
        if (Array.isArray(value)) {
            if (value.length === 0) {
                return '';
            }
            const firstNode = value[0];
            // Return the text content of the first node
            return this.getNodeStringValue(firstNode);
        }

        // For primitive values, use JavaScript's String conversion
        return String(value);
    }

    /**
     * Gets the string-value of a node according to XPath 1.0 specification.
     * - Element nodes: Concatenation of all descendant text nodes
     * - Text nodes: The character data
     * - Attribute nodes: The attribute value
     * - Other nodes: Their text content
     */
    private getNodeStringValue(node: any): string {
        if (node === null || node === undefined) {
            return '';
        }

        // Handle primitive atomic values (XPath 3.0 context items from simple map, etc.)
        if (typeof node === 'string') return node;
        if (typeof node === 'number') return String(node);
        if (typeof node === 'boolean') return node ? 'true' : 'false';

        // If textContent is available, use it
        if (typeof node.textContent === 'string') {
            return node.textContent;
        }

        // For text nodes (nodeType 3) or attribute nodes (nodeType 2), use nodeValue
        if (node.nodeType === 3 || node.nodeType === 2) {
            return node.nodeValue ?? '';
        }

        // For element nodes (nodeType 1), document nodes (nodeType 9),
        // or document fragments (nodeType 11), recursively get text content
        if (node.nodeType === 1 || node.nodeType === 9 || node.nodeType === 11) {
            return this.getDescendantTextContent(node);
        }

        // Fallback for other node types
        if (node.nodeValue !== undefined && node.nodeValue !== null) {
            return String(node.nodeValue);
        }

        return '';
    }

    /**
     * Recursively gets the text content of all descendant text nodes.
     */
    private getDescendantTextContent(node: any): string {
        if (!node.childNodes || node.childNodes.length === 0) {
            return '';
        }

        let text = '';
        for (let i = 0; i < node.childNodes.length; i++) {
            const child = node.childNodes[i];
            if (child.nodeType === 3 || child.nodeType === 4) { // Text node or CDATA section
                text += child.nodeValue ?? '';
            } else if (child.nodeType === 1) { // Element node
                text += this.getDescendantTextContent(child);
            }
        }
        return text;
    }

    private stringLength(args: XPathResult[], context: XPathContext): number {
        // Count Unicode characters, not UTF-16 code units (a surrogate pair is one character).
        const str = args.length === 0 ? this.stringValue([], context) : this.convertToString(args[0]);
        return Array.from(str).length;
    }

    private normalizeSpace(args: XPathResult[], context: XPathContext): string {
        const str = args.length === 0 ? this.stringValue([], context) : this.convertToString(args[0]);
        // Per the XPath/XQuery F&O spec, normalize-space() only collapses XML whitespace
        // (#x9, #xA, #xD, #x20). Using JS's .trim()/\s here is wrong because ECMA-262
        // treats U+00A0 (NBSP) and other Unicode spaces as whitespace too, which silently
        // corrupts real content (e.g. NBSP in text) into a plain space.
        return str.replace(/^[\t\n\r ]+|[\t\n\r ]+$/g, '').replace(/[\t\n\r ]+/g, ' ');
    }

    private substringBefore(args: XPathResult[]): string {
        const str = this.convertToString(args[0]);
        const search = this.convertToString(args[1]);
        const index = str.indexOf(search);
        return index === -1 ? '' : str.substring(0, index);
    }

    private substringAfter(args: XPathResult[]): string {
        const str = this.convertToString(args[0]);
        const search = this.convertToString(args[1]);
        const index = str.indexOf(search);
        return index === -1 ? '' : str.substring(index + search.length);
    }

    private substring(args: XPathResult[], context: XPathContext): string {
        // XPath 1.0 §4.2: the result holds each character whose 1-based position p
        // satisfies p >= round(start) and p < round(start) + round(length).
        // NaN and infinite arguments fall out of these comparisons naturally.
        // Positions count Unicode characters, not UTF-16 code units.
        const chars = Array.from(this.convertToString(args[0]));
        const start = Math.round(this.toNumber([args[1]], context));
        const end = args.length > 2 ? start + Math.round(this.toNumber([args[2]], context)) : Infinity;
        return chars.filter((_ch, i) => i + 1 >= start && i + 1 < end).join('');
    }

    private translate(args: XPathResult[]): string {
        const str = this.convertToString(args[0]);
        const from = this.convertToString(args[1]);
        const to = this.convertToString(args[2]);
        let result = '';
        for (const char of str) {
            const index = from.indexOf(char);
            if (index === -1) {
                result += char;
            } else if (index < to.length) {
                result += to[index];
            }
            // If index >= to.length, character is removed
        }
        return result;
    }

    private localName(args: XPathResult[], context: XPathContext): string {
        const node = this.getNodeArg(args, context);
        return node?.localName ?? '';
    }

    private namespaceUri(args: XPathResult[], context: XPathContext): string {
        const node = this.getNodeArg(args, context);
        return node?.namespaceUri ?? '';
    }

    private nodeName(args: XPathResult[], context: XPathContext): string {
        const node = this.getNodeArg(args, context);
        return node?.nodeName ?? '';
    }

    private getNodeArg(args: XPathResult[], context: XPathContext): XPathNode | undefined {
        if (args.length > 0 && Array.isArray(args[0])) {
            // An empty node-set has no name: it doesn't stand for the context node.
            return args[0][0];
        }
        if (args.length === 0 && hasNonNodeContextItem(context)) {
            throw typeMismatch('a node', typeof context.contextItem, `${this.name}()`);
        }
        return context.node;
    }

    private sum(args: XPathResult[], context: XPathContext): any {
        // XPath 1.0 §4.4: the sum of number(string-value) over the nodes. A node
        // whose value is not a number makes the whole sum NaN, as in IEEE 754.
        const nodeSet = args[0];
        if (nodeSet === null || nodeSet === undefined || (!Array.isArray(nodeSet) && isXPath1(context))) {
            return args[1] ?? 0;
        }
        const items: any[] = Array.isArray(nodeSet) ? nodeSet : [nodeSet];
        // The second argument, since XPath 2.0, is the result for the empty sequence.
        if (items.length === 0) return args[1] ?? 0;

        const dateResult = aggregateDates('sum', items);
        if (dateResult !== undefined) return dateResult;

        toNumericItems(context, 'sum', items);
        return items.reduce(
            (acc: number, node: XPathNode) =>
                acc + this.parseXPathNumber(this.getNodeStringValue(node), context),
            0
        );
    }

    private lang(args: XPathResult[], context: XPathContext): boolean {
        // XPath 1.0 §4.3: the language is the xml:lang of the context node or of
        // its nearest ancestor that has one. Subcodes match ("en" matches "en-US").
        const targetLang = this.convertToString(args[0]).toLowerCase();
        const nodeArg = args[1];
        if (args.length < 2 && hasNonNodeContextItem(context)) {
            throw typeMismatch('a node', typeof context.contextItem, 'lang()');
        }
        let node: any = Array.isArray(nodeArg) ? nodeArg[0] : nodeArg ?? context.node;
        while (node) {
            const lang = this.getXmlLang(node);
            if (lang !== null) {
                const nodeLang = lang.toLowerCase();
                return nodeLang === targetLang || nodeLang.startsWith(targetLang + '-');
            }
            node = node.parentNode ?? node.ownerElement;
        }
        return false;
    }

    /** Reads `xml:lang` from an element, whether or not its node model has getAttribute(). */
    private getXmlLang(node: any): string | null {
        if (node.nodeType !== 1) return null;
        if (typeof node.getAttribute === 'function') {
            const value = node.getAttribute('xml:lang');
            if (value !== null && value !== undefined) return value;
        }
        const attributes: any[] = [
            ...Array.from(node.attributes || []),
            ...Array.from(node.childNodes || []).filter((n: any) => n.nodeType === 2),
        ];
        const attribute = attributes.find((a: any) => (a.nodeName ?? a.name) === 'xml:lang');
        return attribute ? attribute.nodeValue ?? attribute.value ?? '' : null;
    }

    private jsonToXml(args: XPathResult[], context: XPathContext): XPathResult {
        // Check XSLT version - json-to-xml is only supported in XSLT 3.0+
        // If xsltVersion is not set (in xpath lib tests), allow it for now
        if (context.xsltVersion && context.xsltVersion !== '3.0') {
            throw new Error(
                'json-to-xml() is only supported in XSLT 3.0. Use version="3.0" in your stylesheet.'
            );
        }

        // Get JSON text (first argument)
        const jsonText = args.length > 0 ? String(args[0]) : null;

        // Get options (second argument) if provided
        let options: JsonToXmlOptions | undefined;
        if (args.length > 1 && typeof args[1] === 'object' && args[1] !== null) {
            options = this.mapToOptions(args[1] as Record<string, any>);
        }

        const documentNode = this.jsonConverter.convert(jsonText, options);

        // Return as node set (array) with single document node, or empty array if null
        return documentNode ? [documentNode] : [];
    }

    private mapToOptions(optionsMap: Record<string, any>): JsonToXmlOptions {
        const options: JsonToXmlOptions = {};

        if (optionsMap['liberal'] !== undefined) {
            options.liberal = Boolean(optionsMap['liberal']);
        }

        if (optionsMap['duplicates'] !== undefined) {
            const dup = String(optionsMap['duplicates']).toLowerCase();
            if (dup === 'reject' || dup === 'use-first' || dup === 'retain') {
                options.duplicates = dup as 'reject' | 'use-first' | 'retain';
            }
        }

        if (optionsMap['validate'] !== undefined) {
            options.validate = Boolean(optionsMap['validate']);
        }

        if (optionsMap['escape'] !== undefined) {
            options.escape = Boolean(optionsMap['escape']);
        }

        if (optionsMap['fallback'] !== undefined && typeof optionsMap['fallback'] === 'function') {
            options.fallback = optionsMap['fallback'];
        }

        return options;
    }
}
