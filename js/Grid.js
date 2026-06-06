/**
 * Grid.js — Manages the 2D grid of nodes.
 * Handles creation, responsive scaling, neighbor lookup, and resets.
 */
import Node from './Node.js';

export default class Grid {
    /**
     * @param {number} canvasWidth  - Available canvas width in pixels
     * @param {number} canvasHeight - Available canvas height in pixels
     * @param {number} nodeSize     - Desired node size in pixels (default 28)
     */
    constructor(canvasWidth, canvasHeight, nodeSize = 28) {
        this.nodeSize = nodeSize;
        this.cols = Math.floor(canvasWidth / nodeSize);
        this.rows = Math.floor(canvasHeight / nodeSize);

        // Actual pixel dimensions used
        this.width = this.cols * nodeSize;
        this.height = this.rows * nodeSize;

        // Grid offset (center on canvas)
        this.offsetX = Math.floor((canvasWidth - this.width) / 2);
        this.offsetY = Math.floor((canvasHeight - this.height) / 2);

        /** @type {Node[][]} */
        this.nodes = [];

        // Start/End positions
        this.startRow = -1;
        this.startCol = -1;
        this.endRow = -1;
        this.endCol = -1;

        this._initGrid();
    }

    /**
     * Initialize the 2D grid array and place start/end nodes.
     */
    _initGrid() {
        this.nodes = [];
        for (let r = 0; r < this.rows; r++) {
            const row = [];
            for (let c = 0; c < this.cols; c++) {
                row.push(new Node(r, c));
            }
            this.nodes.push(row);
        }

        // Place start and end at sensible defaults
        this.startRow = Math.floor(this.rows / 2);
        this.startCol = Math.floor(this.cols / 4);
        this.endRow = Math.floor(this.rows / 2);
        this.endCol = Math.floor((this.cols * 3) / 4);

        this.nodes[this.startRow][this.startCol].isStart = true;
        this.nodes[this.endRow][this.endCol].isEnd = true;
    }

    /**
     * Get the node at given row/col. Returns null if out of bounds.
     * @param {number} row
     * @param {number} col
     * @returns {Node|null}
     */
    getNode(row, col) {
        if (row < 0 || row >= this.rows || col < 0 || col >= this.cols) return null;
        return this.nodes[row][col];
    }

    /**
     * Get the start node.
     */
    getStartNode() {
        return this.nodes[this.startRow][this.startCol];
    }

    /**
     * Get the end node.
     */
    getEndNode() {
        return this.nodes[this.endRow][this.endCol];
    }

    /**
     * Convert pixel coordinates to grid row/col.
     * @param {number} px - Pixel x relative to canvas
     * @param {number} py - Pixel y relative to canvas
     * @returns {{row: number, col: number}|null}
     */
    pixelToGrid(px, py) {
        const col = Math.floor((px - this.offsetX) / this.nodeSize);
        const row = Math.floor((py - this.offsetY) / this.nodeSize);
        if (row < 0 || row >= this.rows || col < 0 || col >= this.cols) return null;
        return { row, col };
    }

    /**
     * Get 4-connected neighbors of a node (up, right, down, left).
     * @param {Node} node
     * @returns {Node[]}
     */
    getNeighbors(node) {
        const neighbors = [];
        const dirs = [[-1, 0], [0, 1], [1, 0], [0, -1]];
        for (const [dr, dc] of dirs) {
            const nr = node.row + dr;
            const nc = node.col + dc;
            const neighbor = this.getNode(nr, nc);
            if (neighbor && !neighbor.isWall) {
                neighbors.push(neighbor);
            }
        }
        return neighbors;
    }

    /**
     * Move start node to a new position.
     */
    moveStart(newRow, newCol) {
        const target = this.getNode(newRow, newCol);
        if (!target || target.isEnd || target.isWall) return false;
        this.nodes[this.startRow][this.startCol].isStart = false;
        this.startRow = newRow;
        this.startCol = newCol;
        target.isStart = true;
        target.isWall = false;
        target.isWeight = false;
        target.weight = 1;
        return true;
    }

    /**
     * Move end node to a new position.
     */
    moveEnd(newRow, newCol) {
        const target = this.getNode(newRow, newCol);
        if (!target || target.isStart || target.isWall) return false;
        this.nodes[this.endRow][this.endCol].isEnd = false;
        this.endRow = newRow;
        this.endCol = newCol;
        target.isEnd = true;
        target.isWall = false;
        target.isWeight = false;
        target.weight = 1;
        return true;
    }

    /**
     * Clear only path visualization data (keep walls, start, end).
     */
    clearPath() {
        for (let r = 0; r < this.rows; r++) {
            for (let c = 0; c < this.cols; c++) {
                this.nodes[r][c].resetPath();
            }
        }
    }

    /**
     * Clear walls and weights (keep start and end).
     */
    clearWalls() {
        for (let r = 0; r < this.rows; r++) {
            for (let c = 0; c < this.cols; c++) {
                const node = this.nodes[r][c];
                node.isWall = false;
                node.isWeight = false;
                node.weight = 1;
            }
        }
    }

    /**
     * Full board reset.
     */
    clearAll() {
        for (let r = 0; r < this.rows; r++) {
            for (let c = 0; c < this.cols; c++) {
                this.nodes[r][c].reset();
            }
        }
        // Restore start/end
        this.nodes[this.startRow][this.startCol].isStart = true;
        this.nodes[this.endRow][this.endCol].isEnd = true;
    }
}
