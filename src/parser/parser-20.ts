import {
    XPathCastableExpression,
    XPathConditionalExpression,
    XPathExpression,
    XPathForExpression,
    XPathInstanceOfExpression,
    XPathQuantifiedExpression,
    XPathTreatExpression,
    XPathUnaryExpression,
    XPathUnionExpression,
    XPathVariableReference,
    RangeExpression,
    CommaExpression,
    XPathLocationPath,
    XPathPathOperatorExpression,
    XPathStep,
    ValueComparisonExpression,
    ValueComparisonOperator,
    NodeComparisonExpression,
    IntersectExpression,
    ExceptExpression,
    ArithmeticOperator,
    XPathArithmeticExpression,
    XPathCastExpression,
} from '../expressions';
import { NODE_TEST_NAMES } from '../expressions/node-test';
import { XPathToken } from '../lexer/token';
import {
    AtomicType,
    ITEM_TYPE,
    OccurrenceIndicator,
    SequenceType,
    createAtomicSequenceType,
    createEmptySequenceType,
    createItemSequenceType,
    createNodeItemType,
    getAtomicType,
} from '../types';
import { XPathBaseParserOptions } from '../xslt-extensions';
import { XPathBaseParser } from './base-parser';

const VALUE_COMPARISON_OPERATORS = ['eq', 'ne', 'lt', 'le', 'gt', 'ge'];

export class XPath20Parser extends XPathBaseParser {
    constructor(options?: XPathBaseParserOptions) {
        super(options);
        // Allow 3.0/3.1 to pass through for XPath30Parser subclass
        // XPath 2.0 features are a subset of 3.0/3.1
        this.ensureVersionSupport(['2.0', '3.0', '3.1'], '2.0');
    }

    /**
     * Expr ::= ExprSingle ("," ExprSingle)*
     */
    protected parseExpr(): XPathExpression {
        const first = this.parseExprSingle();
        if (!this.check('COMMA')) {
            return first;
        }

        const operands: XPathExpression[] = [first];
        while (this.match('COMMA')) {
            operands.push(this.parseExprSingle());
        }
        return new CommaExpression(operands);
    }

    /**
     * ExprSingle ::= ForExpr | QuantifiedExpr | IfExpr | OrExpr
     * (IfExpr is handled as a primary expression.)
     */
    protected parseExprSingle(): XPathExpression {
        if (this.checkReservedWord('for')) {
            return this.parseForExpr();
        }

        if (this.checkReservedWord('some') || this.checkReservedWord('every')) {
            return this.parseQuantifiedExpr();
        }

        return super.parseExprSingle();
    }

    /**
     * ComparisonExpr: XPath 2.0 adds the value comparisons (eq, ne, lt, le, gt, ge)
     * and the node comparison `is`.
     *
     * Their names are not reserved: an element can be called `lt`. They are operators
     * only here, after an operand, where a name can't be anything else.
     */
    protected parseRelationalExpr(): XPathExpression {
        const left = super.parseRelationalExpr();

        if (this.matchOperatorName('is')) {
            return new NodeComparisonExpression(left, 'is', this.parseAdditiveExpr());
        }

        if (!this.check('IDENTIFIER') || !VALUE_COMPARISON_OPERATORS.includes(this.peek().lexeme)) {
            return left;
        }

        // Comparisons are not associative: `a eq b eq c` is a syntax error.
        const operator = this.advance().lexeme as ValueComparisonOperator;
        return new ValueComparisonExpression(left, operator, this.parseAdditiveExpr());
    }

    /**
     * PathExpr: in XPath 2.0 a step can be any filter expression, not only
     * an axis step, as in `a/string()` or `$x/(b | c)`. The base parser
     * stops a location path before such a step (see
     * checkSlashBeforeAxisStep); the path goes on here.
     */
    protected parsePathExpr(): XPathExpression {
        let expr = super.parsePathExpr();

        while (this.match('SLASH', 'DOUBLE_SLASH')) {
            if (this.previous().type === 'DOUBLE_SLASH') {
                expr = new XPathPathOperatorExpression(
                    expr,
                    new XPathLocationPath([
                        new XPathStep('descendant-or-self', { type: 'node-type', nodeType: 'node' }),
                    ], false)
                );
            }

            const step = this.isStepStart() || this.isReservedElementName()
                ? new XPathLocationPath(this.parseRelativeLocationPath(), false)
                : this.parseFilterExpr();
            expr = new XPathPathOperatorExpression(expr, step);
        }

        return expr;
    }

    protected checkSlashBeforeAxisStep(): boolean {
        if (!this.check('SLASH') && !this.check('DOUBLE_SLASH')) {
            return false;
        }

        // Look at the token after the slash.
        this.current++;
        const isAxisStep = this.isStepStart() || this.isReservedElementName();
        this.current--;
        return isAxisStep;
    }

    /**
     * Whether the current token, which comes after a slash, is an element name that is
     * also a keyword, as in `a/to`. An expression that starts with a keyword goes on
     * with a parenthesis or a brace, and the functions `map:*` and `array:*` with a colon.
     */
    private isReservedElementName(): boolean {
        const next = this.peekNext()?.type;
        return this.check('RESERVED_WORD') &&
            next !== 'OPEN_PAREN' && next !== 'OPEN_CURLY_BRACKET' && next !== 'COLON';
    }

    /** `.` and `..` can have predicates since XPath 2.0, as in `.[. > 1]`. */
    protected parseAbbreviatedStepPredicates(): XPathExpression[] {
        return this.parsePredicates();
    }

    /**
     * Consumes the current token if it is one of the given operator names. They are
     * not reserved: call this only after an operand, where a name can't be anything else.
     * @returns The operator name, or null if the token is something else.
     */
    private matchOperatorName(...names: string[]): string | null {
        if ((this.check('IDENTIFIER') || this.check('OPERATOR')) && names.includes(this.peek().lexeme)) {
            return this.advance().lexeme;
        }
        return null;
    }

    /**
     * MultiplicativeExpr: XPath 2.0 adds `idiv`. Its operands are union expressions,
     * because the unary operators moved below `cast as` (see parseUnaryExpr).
     */
    protected parseMultiplicativeExpr(): XPathExpression {
        let left = this.parseUnionExpr();

        while (true) {
            const operator = this.match('ASTERISK') ? '*' : this.matchOperatorName('div', 'idiv', 'mod');
            if (!operator) {
                return left;
            }
            left = new XPathArithmeticExpression(left, this.parseUnionExpr(), operator as ArithmeticOperator);
        }
    }

    protected parseUnionExpr(): XPathExpression {
        let left = this.parseIntersectExceptExpr();

        while (this.match('PIPE') || this.matchOperatorName('union')) {
            left = new XPathUnionExpression(left, this.parseIntersectExceptExpr());
        }

        return left;
    }

    /**
     * IntersectExceptExpr ::= InstanceofExpr (("intersect" | "except") InstanceofExpr)*
     */
    private parseIntersectExceptExpr(): XPathExpression {
        let left = this.parseIntersectExceptOperand();

        while (true) {
            const operator = this.matchOperatorName('intersect', 'except');
            if (!operator) {
                return left;
            }
            const right = this.parseIntersectExceptOperand();
            left = operator === 'intersect'
                ? new IntersectExpression(left, right)
                : new ExceptExpression(left, right);
        }
    }

    protected parseIntersectExceptOperand(): XPathExpression {
        return this.parseInstanceOfExpr();
    }

    protected parsePrimaryExpr(): XPathExpression {
        if (this.check('RESERVED_WORD') && this.peek().lexeme === 'if') {
            return this.parseIfExpr();
        }

        // Variable reference: $name
        // In XPath 2.0+, variable names can be any NCName, including reserved words like 'name'
        if (this.check('DOLLAR')) {
            this.advance(); // consume $
            const name = this.parseVariableReferenceName();
            return new XPathVariableReference(name);
        }

        return super.parsePrimaryExpr();
    }

    private parseInstanceOfExpr(): XPathExpression {
        let expr = this.parseTreatExpr();

        if (this.checkReservedWord('instance')) {
            this.advance();
            this.consumeReservedWord('of', "Expected 'of' after 'instance'");
            const sequenceType = this.parseSequenceType();
            expr = new XPathInstanceOfExpression(expr, sequenceType);
        }

        return expr;
    }

    private parseTreatExpr(): XPathExpression {
        let expr = this.parseCastableExpr();

        if (this.checkReservedWord('treat')) {
            this.advance();
            this.consumeReservedWord('as', "Expected 'as' after 'treat'");
            const sequenceType = this.parseSequenceType();
            expr = new XPathTreatExpression(expr, sequenceType);
        }

        return expr;
    }

    private parseCastableExpr(): XPathExpression {
        let expr = this.parseCastExpr();

        if (this.checkReservedWord('castable')) {
            this.advance();
            this.consumeReservedWord('as', "Expected 'as' after 'castable'");
            const sequenceType = this.parseSequenceType();
            expr = new XPathCastableExpression(expr, sequenceType);
        }

        return expr;
    }

    /**
     * CastExpr ::= operand ("cast" "as" AtomicType "?"?)?
     */
    protected parseCastExpr(): XPathExpression {
        const expr = this.parseCastOperand();

        if (!this.checkReservedWord('cast')) {
            return expr;
        }

        this.advance();
        this.consumeReservedWord('as', "Expected 'as' after 'cast'");
        // Only `?` can follow the type here: in `$x cast as xs:integer * 2`, the `*` multiplies.
        const type = this.parseAtomicType();
        return new XPathCastExpression(expr, type, this.match('QUESTION'));
    }

    protected parseCastOperand(): XPathExpression {
        return this.parseUnaryExpr();
    }

    /**
     * UnaryExpr ::= ("-" | "+")* ValueExpr
     *
     * In XPath 1.0 the minus applies after the union operator. Since XPath 2.0 it applies
     * before every operator except those in ValueExpr: `-1 cast as xs:string` casts -1.
     */
    protected parseUnaryExpr(): XPathExpression {
        if (this.match('MINUS', 'PLUS')) {
            const operator = this.previous().type === 'MINUS' ? '-' : '+';
            return new XPathUnaryExpression(operator, this.parseUnaryExpr());
        }

        return this.parseValueExpr();
    }

    protected parseValueExpr(): XPathExpression {
        return this.parsePathExpr();
    }

    private parseIfExpr(): XPathExpression {
        this.advance();
        this.consume('OPEN_PAREN', "Expected '(' after 'if'");
        const testExpr = this.parseExpr();
        this.consume('CLOSE_PAREN', "Expected ')' after if test expression");

        if (!(this.check('RESERVED_WORD') && this.peek().lexeme === 'then')) {
            throw new Error("Expected 'then' in conditional expression");
        }
        this.advance();
        const thenExpr = this.parseExprSingle();

        if (!(this.check('RESERVED_WORD') && this.peek().lexeme === 'else')) {
            throw new Error("Expected 'else' in conditional expression");
        }
        this.advance();
        const elseExpr = this.parseExprSingle();

        return new XPathConditionalExpression(testExpr, thenExpr, elseExpr);
    }

    private parseQuantifiedExpr(): XPathExpression {
        const quantifier = this.consumeReservedWordOneOf(
            ['some', 'every'],
            "Expected 'some' or 'every' at start of quantified expression"
        ) as 'some' | 'every';

        const bindings: { variable: string; expression: XPathExpression }[] = [];
        do {
            bindings.push(this.parseForBinding());
        } while (this.match('COMMA'));

        this.consumeReservedWord(
            'satisfies',
            "Expected 'satisfies' after quantified expression bindings"
        );
        const satisfiesExpr = this.parseExprSingle();

        return new XPathQuantifiedExpression(quantifier, bindings, satisfiesExpr);
    }

    private parseForExpr(): XPathExpression {
        this.consumeReservedWord('for', "Expected 'for' at start of for expression");

        const bindings: { variable: string; expression: XPathExpression }[] = [];
        do {
            bindings.push(this.parseForBinding());
        } while (this.match('COMMA'));

        this.consumeReservedWord('return', "Expected 'return' in for expression");
        const returnExpr = this.parseExprSingle();

        return new XPathForExpression(bindings, returnExpr);
    }

    private parseForBinding(): { variable: string; expression: XPathExpression } {
        this.consume('DOLLAR', "Expected '$' after 'for'");
        const name = this.parseVariableReferenceName();
        this.consumeReservedWord('in', "Expected 'in' after variable name in for clause");
        const expression = this.parseExprSingle();
        return { variable: name, expression };
    }

    protected parseSequenceType(): SequenceType {
        if (this.checkName('empty-sequence')) {
            this.advance();
            this.consume('OPEN_PAREN', "Expected '(' after empty-sequence");
            this.consume('CLOSE_PAREN', "Expected ')' after empty-sequence");
            return createEmptySequenceType();
        }

        if (this.checkName('item')) {
            this.advance();
            this.consume('OPEN_PAREN', "Expected '(' after item");
            this.consume('CLOSE_PAREN', "Expected ')' after item()");
            const occurrence = this.parseOccurrenceIndicator();
            return createItemSequenceType(ITEM_TYPE, occurrence);
        }

        // map(key-type, value-type) - XPath 3.1 support in 2.0 parser
        if (this.checkName('map')) {
            this.advance();
            this.consume('OPEN_PAREN', "Expected '(' after map");

            let keyType: SequenceType | null = null;
            let valueType: SequenceType | null = null;

            if (this.match('ASTERISK')) {
                // map(*)
                this.consume('CLOSE_PAREN', "Expected ')' after map(*)");
            } else {
                // map(key-type, value-type)
                keyType = this.parseSequenceType();
                this.consume('COMMA', "Expected ',' after key type in map()");
                valueType = this.parseSequenceType();
                this.consume('CLOSE_PAREN', "Expected ')' after map type");
            }

            const occurrence = this.parseOccurrenceIndicator();

            // Create typed map test
            const { createTypedMapTest } = require('../types/typed-collection-types');
            const mapItemType = createTypedMapTest(keyType, valueType);
            return createItemSequenceType(mapItemType, occurrence);
        }

        // array(member-type) - XPath 3.1 support in 2.0 parser
        if (this.checkName('array')) {
            this.advance();
            this.consume('OPEN_PAREN', "Expected '(' after array");

            let memberType: SequenceType | null = null;

            if (this.match('ASTERISK')) {
                // array(*)
                this.consume('CLOSE_PAREN', "Expected ')' after array(*)");
            } else {
                // array(member-type)
                memberType = this.parseSequenceType();
                this.consume('CLOSE_PAREN', "Expected ')' after array type");
            }

            const occurrence = this.parseOccurrenceIndicator();

            // Create typed array test
            const { createTypedArrayTest } = require('../types/typed-collection-types');
            const arrayItemType = createTypedArrayTest(memberType);
            return createItemSequenceType(arrayItemType, occurrence);
        }

        if (this.isNodeTypeStart()) {
            const nodeType = createNodeItemType(this.parseNodeTest());
            return createItemSequenceType(nodeType, this.parseOccurrenceIndicator());
        }

        const atomicType = this.parseAtomicType();
        const occurrence = this.parseOccurrenceIndicator();
        return createAtomicSequenceType(atomicType, occurrence);
    }

    /** Whether the type of a node comes next, such as `element(name)`. */
    protected isNodeTypeStart(): boolean {
        return this.peekNext()?.type === 'OPEN_PAREN' && NODE_TEST_NAMES.includes(this.peek().lexeme);
    }

    private parseAtomicType(): AtomicType {
        const qname = this.parseQName();
        const atomicType = getAtomicType(this.stripPrefix(qname));
        if (!atomicType) {
            throw new Error(`Unknown atomic type: ${qname}`);
        }
        return atomicType;
    }

    /**
     * Override parseAdditiveExpr to insert range expression (to) parsing.
     * Precedence: AdditiveExpr -> RangeExpr -> MultiplicativeExpr
     */
    protected parseAdditiveExpr(): XPathExpression {
        let left = this.parseRangeExpr();

        while (this.match('PLUS', 'MINUS')) {
            const operator = this.previous().lexeme as '+' | '-';
            const right = this.parseRangeExpr();
            left = new (require('../expressions').XPathArithmeticExpression)(left, right, operator);
        }

        return left;
    }

    /**
     * Parse range expression (to).
     * Syntax: expr to expr
     * Returns a sequence of consecutive integers from start to end.
     */
    protected parseRangeExpr(): XPathExpression {
        let left = this.parseMultiplicativeExpr();

        if (this.checkReservedWord('to')) {
            this.advance();
            const right = this.parseMultiplicativeExpr();
            left = new RangeExpression(left, right);
        }

        return left;
    }

    private parseOccurrenceIndicator(): OccurrenceIndicator {
        if (this.match('QUESTION')) return OccurrenceIndicator.ZERO_OR_ONE;
        if (this.match('ASTERISK')) return OccurrenceIndicator.ZERO_OR_MORE;
        if (this.match('PLUS')) return OccurrenceIndicator.ONE_OR_MORE;
        return OccurrenceIndicator.EXACTLY_ONE;
    }

    private parseQName(): string {
        const first = this.consumeNameToken('Expected type name in SequenceType');
        if (this.match('COLON')) {
            const local = this.consumeNameToken(
                'Expected local name after : in SequenceType'
            ).lexeme;
            return `${first.lexeme}:${local}`;
        }
        return first.lexeme;
    }

    private stripPrefix(qname: string): string {
        const parts = qname.split(':');
        return parts.length === 2 ? parts[1] : parts[0];
    }

    private consumeNameToken(message: string): XPathToken {
        if (this.isNameToken()) {
            return this.advance();
        }
        throw new Error(`${message}. Got: ${this.peek()?.lexeme ?? 'EOF'}`);
    }

    private isNameToken(): boolean {
        if (this.isAtEnd()) return false;
        const type = this.peek().type;
        return (
            type === 'IDENTIFIER' ||
            type === 'FUNCTION' ||
            type === 'NODE_TYPE' ||
            type === 'OPERATOR' ||
            type === 'LOCATION' ||
            type === 'RESERVED_WORD'
        );
    }

    private checkName(name: string): boolean {
        return this.isNameToken() && this.peek().lexeme === name;
    }

    private checkReservedWord(word: string): boolean {
        return this.check('RESERVED_WORD') && this.peek().lexeme === word;
    }

    private consumeReservedWord(word: string, message: string): void {
        if (this.checkReservedWord(word)) {
            this.advance();
            return;
        }
        throw new Error(`${message}. Got: ${this.peek()?.lexeme ?? 'EOF'}`);
    }

    private consumeReservedWordOneOf(words: string[], message: string): string {
        for (const word of words) {
            if (this.checkReservedWord(word)) {
                this.advance();
                return word;
            }
        }
        throw new Error(`${message}. Got: ${this.peek()?.lexeme ?? 'EOF'}`);
    }
}
