/**
 * MinHeap.js — A Min-Heap (Priority Queue) built from scratch.
 * Uses a standard array-based binary heap with O(log n) insert/extract.
 * No built-in sort functions are used.
 */
export default class MinHeap {
    /**
     * @param {function(a, b): number} comparator - Returns negative if a < b, positive if a > b, 0 if equal.
     */
    constructor(comparator) {
        this.heap = [];
        this.comparator = comparator;
        // Map: node key -> index in heap (for O(log n) decrease-key)
        this.positionMap = new Map();
    }

    /**
     * Number of elements in the heap.
     */
    get size() {
        return this.heap.length;
    }

    /**
     * Whether the heap is empty.
     */
    isEmpty() {
        return this.heap.length === 0;
    }

    /**
     * Generate a unique key for a node.
     */
    _key(node) {
        return `${node.row},${node.col}`;
    }

    /**
     * Get parent index.
     */
    _parent(i) {
        return (i - 1) >> 1;
    }

    /**
     * Get left child index.
     */
    _left(i) {
        return 2 * i + 1;
    }

    /**
     * Get right child index.
     */
    _right(i) {
        return 2 * i + 2;
    }

    /**
     * Swap two elements and update position map.
     */
    _swap(i, j) {
        const keyI = this._key(this.heap[i]);
        const keyJ = this._key(this.heap[j]);
        this.positionMap.set(keyI, j);
        this.positionMap.set(keyJ, i);
        const temp = this.heap[i];
        this.heap[i] = this.heap[j];
        this.heap[j] = temp;
    }

    /**
     * Bubble an element up to restore heap property.
     * O(log n)
     */
    _bubbleUp(i) {
        while (i > 0) {
            const parentIdx = this._parent(i);
            if (this.comparator(this.heap[i], this.heap[parentIdx]) < 0) {
                this._swap(i, parentIdx);
                i = parentIdx;
            } else {
                break;
            }
        }
    }

    /**
     * Sink an element down to restore heap property.
     * O(log n)
     */
    _sinkDown(i) {
        const n = this.heap.length;
        while (true) {
            let smallest = i;
            const left = this._left(i);
            const right = this._right(i);

            if (left < n && this.comparator(this.heap[left], this.heap[smallest]) < 0) {
                smallest = left;
            }
            if (right < n && this.comparator(this.heap[right], this.heap[smallest]) < 0) {
                smallest = right;
            }

            if (smallest !== i) {
                this._swap(i, smallest);
                i = smallest;
            } else {
                break;
            }
        }
    }

    /**
     * Insert a node into the heap.
     * O(log n)
     */
    insert(node) {
        const key = this._key(node);
        if (this.positionMap.has(key)) {
            // Node already in heap — update via decreaseKey logic
            this.decreaseKey(node);
            return;
        }
        this.heap.push(node);
        const idx = this.heap.length - 1;
        this.positionMap.set(key, idx);
        this._bubbleUp(idx);
    }

    /**
     * Extract the minimum element from the heap.
     * O(log n)
     */
    extractMin() {
        if (this.isEmpty()) return null;

        const min = this.heap[0];
        const key = this._key(min);
        this.positionMap.delete(key);

        const last = this.heap.pop();
        if (this.heap.length > 0) {
            this.heap[0] = last;
            this.positionMap.set(this._key(last), 0);
            this._sinkDown(0);
        }

        return min;
    }

    /**
     * Decrease the key (priority) of a node already in the heap.
     * The node's cost fields should already be updated before calling this.
     * O(log n)
     */
    decreaseKey(node) {
        const key = this._key(node);
        const idx = this.positionMap.get(key);
        if (idx === undefined) return;
        // Update the reference
        this.heap[idx] = node;
        this._bubbleUp(idx);
    }

    /**
     * Check if a node is in the heap.
     */
    contains(node) {
        return this.positionMap.has(this._key(node));
    }

    /**
     * Clear the heap.
     */
    clear() {
        this.heap = [];
        this.positionMap.clear();
    }
}
