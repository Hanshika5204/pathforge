/**
 * Algorithms.js — Pathfinding and Maze Generation algorithms.
 * 
 * Implements:
 *  - A* Search (Manhattan distance heuristic)
 *  - Dijkstra's Algorithm (weighted, handles difficult terrain)
 *  - Backtracking path reconstruction
 *  - Recursive Backtracking maze generation
 */
import MinHeap from './MinHeap.js';

/**
 * Manhattan distance heuristic: |x1 - x2| + |y1 - y2|
 */
function manhattanDistance(nodeA, nodeB) {
    return Math.abs(nodeA.row - nodeB.row) + Math.abs(nodeA.col - nodeB.col);
}

/**
 * Reconstruct the optimal path by following parent pointers.
 * @param {import('./Node.js').default} endNode
 * @returns {import('./Node.js').default[]} - The path from start to end (inclusive).
 */
export function reconstructPath(endNode) {
    const path = [];
    let current = endNode;
    while (current !== null) {
        path.unshift(current);
        current = current.parent;
    }
    // Assign path order for animation
    for (let i = 0; i < path.length; i++) {
        path[i].isPath = true;
        path[i].pathOrder = i;
    }
    return path;
}

/**
 * A* Search Algorithm.
 * Uses Manhattan Distance as the heuristic.
 * 
 * @param {import('./Grid.js').default} grid
 * @returns {{ visitedInOrder: Node[], path: Node[], found: boolean }}
 */
export function astar(grid) {
    const startNode = grid.getStartNode();
    const endNode = grid.getEndNode();
    const visitedInOrder = [];

    // Initialize start node
    startNode.gCost = 0;
    startNode.hCost = manhattanDistance(startNode, endNode);
    startNode.fCost = startNode.gCost + startNode.hCost;

    // Comparator: sort by fCost, break ties by hCost (closer to goal preferred)
    const openSet = new MinHeap((a, b) => {
        if (a.fCost !== b.fCost) return a.fCost - b.fCost;
        return a.hCost - b.hCost;
    });

    openSet.insert(startNode);

    while (!openSet.isEmpty()) {
        const current = openSet.extractMin();

        // Skip if already visited (can happen with duplicate entries)
        if (current.isVisited) continue;

        current.isVisited = true;
        current.visitedOrder = visitedInOrder.length;
        visitedInOrder.push(current);

        // Found the target!
        if (current === endNode) {
            const path = reconstructPath(endNode);
            return { visitedInOrder, path, found: true };
        }

        // Explore neighbors
        const neighbors = grid.getNeighbors(current);
        for (const neighbor of neighbors) {
            if (neighbor.isVisited) continue;

            const tentativeG = current.gCost + neighbor.weight;
            if (tentativeG < neighbor.gCost) {
                neighbor.parent = current;
                neighbor.gCost = tentativeG;
                neighbor.hCost = manhattanDistance(neighbor, endNode);
                neighbor.fCost = neighbor.gCost + neighbor.hCost;

                if (openSet.contains(neighbor)) {
                    openSet.decreaseKey(neighbor);
                } else {
                    openSet.insert(neighbor);
                }
            }
        }
    }

    // No path found
    return { visitedInOrder, path: [], found: false };
}

/**
 * Dijkstra's Algorithm (weighted).
 * Handles difficult terrain via node weights.
 * 
 * @param {import('./Grid.js').default} grid
 * @returns {{ visitedInOrder: Node[], path: Node[], found: boolean }}
 */
export function dijkstra(grid) {
    const startNode = grid.getStartNode();
    const endNode = grid.getEndNode();
    const visitedInOrder = [];

    // Initialize start node
    startNode.gCost = 0;
    startNode.fCost = 0;

    // Compare by gCost only
    const openSet = new MinHeap((a, b) => a.gCost - b.gCost);
    openSet.insert(startNode);

    while (!openSet.isEmpty()) {
        const current = openSet.extractMin();

        if (current.isVisited) continue;

        current.isVisited = true;
        current.visitedOrder = visitedInOrder.length;
        visitedInOrder.push(current);

        // Found the target!
        if (current === endNode) {
            const path = reconstructPath(endNode);
            return { visitedInOrder, path, found: true };
        }

        // Explore neighbors
        const neighbors = grid.getNeighbors(current);
        for (const neighbor of neighbors) {
            if (neighbor.isVisited) continue;

            const tentativeG = current.gCost + neighbor.weight;
            if (tentativeG < neighbor.gCost) {
                neighbor.parent = current;
                neighbor.gCost = tentativeG;
                neighbor.fCost = tentativeG; // No heuristic

                if (openSet.contains(neighbor)) {
                    openSet.decreaseKey(neighbor);
                } else {
                    openSet.insert(neighbor);
                }
            }
        }
    }

    // No path found
    return { visitedInOrder, path: [], found: false };
}

/**
 * Recursive Backtracking Maze Generation.
 * Returns an array of animation steps WITHOUT modifying the grid.
 * The caller is responsible for applying steps progressively.
 * 
 * @param {import('./Grid.js').default} grid
 * @returns {Array<{row: number, col: number, isWall: boolean}>} - Animation steps
 */
export function generateMaze(grid) {
    const steps = [];
    const rows = grid.rows;
    const cols = grid.cols;

    // Step 1: Record setting ALL cells to walls (animation will show them building up)
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const node = grid.nodes[r][c];
            if (!node.isStart && !node.isEnd) {
                steps.push({ row: r, col: c, isWall: true });
            }
        }
    }

    // Track visited cells for maze generation (independent of pathfinding visited)
    const mazeVisited = Array.from({ length: rows }, () => Array(cols).fill(false));

    /**
     * Shuffle an array in-place (Fisher-Yates).
     */
    function shuffle(arr) {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    }

    /**
     * Carve passages using iterative DFS (avoid stack overflow on large grids).
     */
    function carve(startR, startC) {
        const stack = [[startR, startC]];
        mazeVisited[startR][startC] = true;

        // Carve the starting cell
        if (!grid.nodes[startR][startC].isStart && !grid.nodes[startR][startC].isEnd) {
            steps.push({ row: startR, col: startC, isWall: false });
        }

        while (stack.length > 0) {
            const [cr, cc] = stack[stack.length - 1];

            // Directions: [dr, dc] — step of 2 to allow wall between cells
            const directions = shuffle([[-2, 0], [2, 0], [0, -2], [0, 2]]);
            let carved = false;

            for (const [dr, dc] of directions) {
                const nr = cr + dr;
                const nc = cc + dc;
                // Wall cell between current and neighbor
                const wr = cr + dr / 2;
                const wc = cc + dc / 2;

                if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !mazeVisited[nr][nc]) {
                    mazeVisited[nr][nc] = true;

                    // Carve the wall between
                    if (!grid.nodes[wr][wc].isStart && !grid.nodes[wr][wc].isEnd) {
                        steps.push({ row: wr, col: wc, isWall: false });
                    }

                    // Carve the destination
                    if (!grid.nodes[nr][nc].isStart && !grid.nodes[nr][nc].isEnd) {
                        steps.push({ row: nr, col: nc, isWall: false });
                    }

                    stack.push([nr, nc]);
                    carved = true;
                    break;
                }
            }

            if (!carved) {
                stack.pop();
            }
        }
    }

    // Start carving from (1,1) for proper maze alignment on odd cells
    if (1 < rows && 1 < cols) {
        carve(1, 1);
    }

    // Ensure start and end nodes and their immediate neighbors are clear
    const ensureClear = (r, c) => {
        const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
        for (const [dr, dc] of dirs) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
                const node = grid.nodes[nr][nc];
                if (!node.isStart && !node.isEnd) {
                    steps.push({ row: nr, col: nc, isWall: false });
                }
            }
        }
    };

    ensureClear(grid.startRow, grid.startCol);
    ensureClear(grid.endRow, grid.endCol);

    return steps;
}
