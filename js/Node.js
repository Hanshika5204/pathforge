/**
 * Node.js — Node class for the pathfinding grid.
 * Each node has spatial coordinates, cost properties, and state flags.
 */
export default class Node {
    /**
     * @param {number} row
     * @param {number} col
     */
    constructor(row, col) {
        this.row = row;
        this.col = col;

        // State flags
        this.isWall = false;
        this.isStart = false;
        this.isEnd = false;
        this.isWeight = false; // Difficult terrain

        // Cost properties (for A* and Dijkstra's)
        this.gCost = Infinity;  // Distance from start
        this.hCost = 0;         // Heuristic (estimated distance to end)
        this.fCost = Infinity;  // gCost + hCost

        // Path reconstruction
        this.parent = null;

        // Visualization state
        this.isVisited = false;
        this.isPath = false;
        this.visitedOrder = -1;   // When this node was visited (for animation)
        this.pathOrder = -1;      // Position in final path (for animation)

        // Weight cost (1 = normal, 5 = difficult terrain)
        this.weight = 1;
    }

    /**
     * Reset pathfinding-related properties (keep walls / start / end).
     */
    resetPath() {
        this.gCost = Infinity;
        this.hCost = 0;
        this.fCost = Infinity;
        this.parent = null;
        this.isVisited = false;
        this.isPath = false;
        this.visitedOrder = -1;
        this.pathOrder = -1;
    }

    /**
     * Full reset back to empty node.
     */
    reset() {
        this.isWall = false;
        this.isStart = false;
        this.isEnd = false;
        this.isWeight = false;
        this.weight = 1;
        this.resetPath();
    }

    /**
     * Make this node difficult terrain.
     */
    setWeight() {
        if (this.isStart || this.isEnd) return;
        this.isWeight = true;
        this.isWall = false;
        this.weight = 5;
    }

    /**
     * Make this node a wall.
     */
    setWall() {
        if (this.isStart || this.isEnd) return;
        this.isWall = true;
        this.isWeight = false;
        this.weight = 1;
    }

    /**
     * Clear wall / weight status.
     */
    clearObstacle() {
        this.isWall = false;
        this.isWeight = false;
        this.weight = 1;
    }
}
