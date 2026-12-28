/**
 * Document order helpers that work for any node model with `parentNode` and
 * `childNodes`, including models that store attributes in `childNodes` and
 * do not implement `compareDocumentPosition`.
 */

const ATTRIBUTE_NODE = 2;
const NAMESPACE_NODE = 13;
const ATTRIBUTE_RANK_OFFSET = Number.MAX_SAFE_INTEGER / 2;

/** The position of each child, by parent. Kept only while sorting, since trees can change. */
type ChildIndexes = Map<any, Map<any, number>>;

/** The node's parent, falling back to `ownerElement` for DOM attributes. */
function parentOf(node: any): any {
    return node?.parentNode ?? node?.ownerElement ?? null;
}

/**
 * The node's rank among its parent's children. Namespace nodes rank before
 * attributes, and attributes before child nodes, as XPath requires.
 */
function rankInParent(node: any, parent: any, childIndexes: ChildIndexes): number {
    let indexes = childIndexes.get(parent);
    if (!indexes) {
        indexes = new Map(Array.from(parent?.childNodes || []).map((child, i): [any, number] => [child, i]));
        childIndexes.set(parent, indexes);
    }
    const childIndex = indexes.get(node) ?? -1;

    if (node?.nodeType === ATTRIBUTE_NODE) {
        // Standard DOM keeps attributes in `attributes`; other models keep
        // them in `childNodes`. Either way, shift them ahead of every child.
        const attributeIndex = Array.from(parent?.attributes || []).indexOf(node);
        return (attributeIndex >= 0 ? attributeIndex : childIndex) - ATTRIBUTE_RANK_OFFSET;
    }

    // Namespace nodes are not children. Their relative order depends on the implementation.
    if (node?.nodeType === NAMESPACE_NODE) {
        return -Number.MAX_SAFE_INTEGER;
    }

    return childIndex;
}

function pathFromRoot(node: any): any[] {
    const path: any[] = [];
    let current = node;
    while (current) {
        path.unshift(current);
        current = parentOf(current);
    }
    return path;
}

/**
 * Compares two nodes by document order.
 * @returns A negative number if `a` comes first, positive if `b` comes first, 0 if equal or unrelated.
 */
export function compareDocumentOrder(a: any, b: any, childIndexes: ChildIndexes = new Map()): number {
    if (a === b) return 0;

    if (typeof a?.compareDocumentPosition === 'function') {
        const position = a.compareDocumentPosition(b);
        if (position & 4) return -1; // b follows a
        if (position & 2) return 1; // b precedes a
    }

    const pathA = pathFromRoot(a);
    const pathB = pathFromRoot(b);
    if (pathA[0] !== pathB[0]) return 0; // different trees

    let i = 0;
    while (i < pathA.length && i < pathB.length && pathA[i] === pathB[i]) {
        i++;
    }

    // One node is an ancestor of the other: the ancestor comes first.
    if (i === pathA.length) return -1;
    if (i === pathB.length) return 1;

    const parent = pathA[i - 1];
    return rankInParent(pathA[i], parent, childIndexes) - rankInParent(pathB[i], parent, childIndexes);
}

/** Sorts nodes into document order (in place) and returns them. */
export function sortInDocumentOrder<T>(nodes: T[]): T[] {
    const childIndexes: ChildIndexes = new Map();
    return nodes.sort((a, b) => compareDocumentOrder(a, b, childIndexes));
}
