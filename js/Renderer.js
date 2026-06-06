/**
 * Renderer.js — HTML5 Canvas rendering engine.
 * Handles grid drawing, smooth animations for visited/path nodes,
 * and visual effects like glowing paths and gradient transitions.
 * Uses requestAnimationFrame for 60fps rendering.
 */

// Color palette
const COLORS = {
    gridBg: '#0a0a18',
    gridLine: '#1a1a30',
    empty: '#12122a',
    wall: '#2c2c50',
    wallHighlight: '#3e3e62',
    weight: 'rgba(245, 158, 11, 0.30)',
    weightIcon: '#f59e0b',
    startFill: '#34d399',
    startGlow: 'rgba(52, 211, 153, 0.50)',
    endFill: '#f43f5e',
    endGlow: 'rgba(244, 63, 94, 0.50)',
    visitedStart: [124, 58, 237],   // purple
    visitedEnd: [6, 182, 212],      // cyan
    pathColor: '#fbbf24',
    pathGlow: 'rgba(251, 191, 36, 0.60)',
    pathCore: '#fef3c7',
    mazeCarve: 'rgba(52, 211, 153, 0.25)', // green flash when carving
};

export default class Renderer {
    /**
     * @param {HTMLCanvasElement} canvas
     * @param {import('./Grid.js').default} grid
     */
    constructor(canvas, grid) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.grid = grid;

        // Animation state
        this.animationQueue = [];      // Visited nodes to animate
        this.pathQueue = [];           // Path nodes to animate
        this.mazeQueue = [];           // Maze steps to animate (will be applied progressively)
        this.animIndex = 0;
        this.pathAnimIndex = 0;
        this.mazeAnimIndex = 0;
        this.isAnimating = false;
        this.isMazeAnimating = false;
        this.animFrameId = null;

        // Speed: nodes per frame
        this.speedSettings = {
            1: 3,    // Slow
            2: 10,   // Medium
            3: 40,   // Fast
        };
        this.speed = 2;

        // Timestamps for glow animation
        this.time = 0;

        // Animation completion callback
        this.onAnimationComplete = null;
        this.onMazeComplete = null;

        // Recently carved cells (for flash effect during maze gen)
        this._recentlyCarved = new Set();
        this._carveFlashDuration = 6; // frames
        this._carveFlashMap = new Map();
    }

    /**
     * Set the animation speed.
     * @param {number} level - 1 (slow), 2 (medium), 3 (fast)
     */
    setSpeed(level) {
        this.speed = level;
    }

    /**
     * Update grid reference (e.g., on resize).
     */
    setGrid(grid) {
        this.grid = grid;
    }

    /**
     * Get interpolated visited color based on visit order.
     * Creates a gradient from deep purple to light cyan.
     */
    _getVisitedColor(order, totalVisited, alpha = 1) {
        const t = totalVisited > 1 ? order / (totalVisited - 1) : 0;
        const r = Math.round(COLORS.visitedStart[0] + (COLORS.visitedEnd[0] - COLORS.visitedStart[0]) * t);
        const g = Math.round(COLORS.visitedStart[1] + (COLORS.visitedEnd[1] - COLORS.visitedStart[1]) * t);
        const b = Math.round(COLORS.visitedStart[2] + (COLORS.visitedEnd[2] - COLORS.visitedStart[2]) * t);
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }

    /**
     * Draw the entire grid (static frame).
     */
    drawGrid() {
        const { ctx, grid } = this;
        const { offsetX, offsetY, nodeSize, rows, cols, nodes } = grid;

        // Clear canvas
        ctx.fillStyle = COLORS.gridBg;
        ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        const pad = 1; // Gap between cells for grid lines

        // Count total visited for color interpolation
        let totalVisited = 0;
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                if (nodes[r][c].isVisited) totalVisited++;
            }
        }

        // Draw each cell
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const node = nodes[r][c];
                const x = offsetX + c * nodeSize + pad;
                const y = offsetY + r * nodeSize + pad;
                const size = nodeSize - pad * 2;

                this._drawNode(ctx, node, x, y, size, totalVisited);

                // Flash effect for recently carved maze cells
                const key = `${r},${c}`;
                if (this._carveFlashMap.has(key)) {
                    const framesLeft = this._carveFlashMap.get(key);
                    if (framesLeft > 0) {
                        const flashAlpha = (framesLeft / this._carveFlashDuration) * 0.4;
                        ctx.fillStyle = `rgba(52, 211, 153, ${flashAlpha})`;
                        this._roundRect(ctx, x, y, size, size, Math.max(2, size * 0.15));
                        ctx.fill();
                        this._carveFlashMap.set(key, framesLeft - 1);
                    } else {
                        this._carveFlashMap.delete(key);
                    }
                }
            }
        }
    }

    /**
     * Draw a single node.
     */
    _drawNode(ctx, node, x, y, size, totalVisited) {
        const cornerRadius = Math.max(2, size * 0.15);

        if (node.isStart) {
            // Start node with glow
            ctx.shadowColor = COLORS.startGlow;
            ctx.shadowBlur = 16;
            ctx.fillStyle = COLORS.startFill;
            this._roundRect(ctx, x, y, size, size, cornerRadius);
            ctx.fill();
            ctx.shadowBlur = 0;

            // Arrow icon
            this._drawStartIcon(ctx, x, y, size);
        } else if (node.isEnd) {
            // End node with glow
            ctx.shadowColor = COLORS.endGlow;
            ctx.shadowBlur = 16;
            ctx.fillStyle = COLORS.endFill;
            this._roundRect(ctx, x, y, size, size, cornerRadius);
            ctx.fill();
            ctx.shadowBlur = 0;

            // Target icon
            this._drawEndIcon(ctx, x, y, size);
        } else if (node.isPath) {
            // Path node with golden glow
            const pulse = 0.8 + 0.2 * Math.sin(this.time * 3.5 + node.pathOrder * 0.25);
            ctx.shadowColor = COLORS.pathGlow;
            ctx.shadowBlur = 14 * pulse;
            ctx.fillStyle = COLORS.pathColor;
            this._roundRect(ctx, x, y, size, size, cornerRadius);
            ctx.fill();
            ctx.shadowBlur = 0;

            // Inner bright core
            const coreSize = size * 0.35;
            const coreX = x + (size - coreSize) / 2;
            const coreY = y + (size - coreSize) / 2;
            ctx.fillStyle = COLORS.pathCore;
            ctx.globalAlpha = 0.55 * pulse;
            this._roundRect(ctx, coreX, coreY, coreSize, coreSize, coreSize * 0.3);
            ctx.fill();
            ctx.globalAlpha = 1;
        } else if (node.isVisited) {
            // Visited node with gradient color
            const color = this._getVisitedColor(node.visitedOrder, totalVisited);
            ctx.fillStyle = color;
            this._roundRect(ctx, x, y, size, size, cornerRadius);
            ctx.fill();
        } else if (node.isWall) {
            // Wall with subtle 3D look
            ctx.fillStyle = COLORS.wall;
            this._roundRect(ctx, x, y, size, size, cornerRadius);
            ctx.fill();

            // Top highlight
            const grad = ctx.createLinearGradient(x, y, x, y + size);
            grad.addColorStop(0, COLORS.wallHighlight);
            grad.addColorStop(0.3, 'transparent');
            ctx.fillStyle = grad;
            ctx.globalAlpha = 0.35;
            this._roundRect(ctx, x, y, size, size, cornerRadius);
            ctx.fill();
            ctx.globalAlpha = 1;
        } else if (node.isWeight) {
            // Weight / difficult terrain
            ctx.fillStyle = COLORS.weight;
            this._roundRect(ctx, x, y, size, size, cornerRadius);
            ctx.fill();

            // Weight indicator (diamond)
            this._drawWeightIcon(ctx, x, y, size);
        } else {
            // Empty cell
            ctx.fillStyle = COLORS.empty;
            this._roundRect(ctx, x, y, size, size, cornerRadius);
            ctx.fill();
        }
    }

    /**
     * Draw a rounded rectangle path.
     */
    _roundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
    }

    /**
     * Draw start node icon (play arrow).
     */
    _drawStartIcon(ctx, x, y, size) {
        const cx = x + size / 2;
        const cy = y + size / 2;
        const s = size * 0.3;
        ctx.fillStyle = '#fff';
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.moveTo(cx - s * 0.4, cy - s * 0.6);
        ctx.lineTo(cx + s * 0.6, cy);
        ctx.lineTo(cx - s * 0.4, cy + s * 0.6);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
    }

    /**
     * Draw end node icon (bullseye target).
     */
    _drawEndIcon(ctx, x, y, size) {
        const cx = x + size / 2;
        const cy = y + size / 2;
        ctx.strokeStyle = '#fff';
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = 1.5;

        ctx.beginPath();
        ctx.arc(cx, cy, size * 0.28, 0, Math.PI * 2);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(cx, cy, size * 0.14, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(cx, cy, size * 0.06, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 1;
    }

    /**
     * Draw weight node icon (diamond).
     */
    _drawWeightIcon(ctx, x, y, size) {
        const cx = x + size / 2;
        const cy = y + size / 2;
        const s = size * 0.22;
        ctx.fillStyle = COLORS.weightIcon;
        ctx.globalAlpha = 0.8;
        ctx.beginPath();
        ctx.moveTo(cx, cy - s);
        ctx.lineTo(cx + s, cy);
        ctx.lineTo(cx, cy + s);
        ctx.lineTo(cx - s, cy);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
    }

    // ========================
    //  Animation System
    // ========================

    /**
     * Start animating visited nodes, then the path.
     * @param {Node[]} visitedInOrder
     * @param {Node[]} path
     * @param {function} onComplete - Called when animation finishes
     */
    startVisualization(visitedInOrder, path, onComplete) {
        this.animationQueue = visitedInOrder;
        this.pathQueue = path;
        this.animIndex = 0;
        this.pathAnimIndex = 0;
        this.isAnimating = true;
        this.onAnimationComplete = onComplete;

        if (this.animFrameId) {
            cancelAnimationFrame(this.animFrameId);
        }

        this._animateLoop();
    }

    /**
     * Start animating maze generation with progressive carving.
     * Steps are applied to the grid one batch at a time.
     * @param {Array} steps - { row, col, isWall } objects
     * @param {function} onComplete
     */
    startMazeAnimation(steps, onComplete) {
        this.mazeQueue = steps;
        this.mazeAnimIndex = 0;
        this.isMazeAnimating = true;
        this.onMazeComplete = onComplete;
        this._carveFlashMap.clear();

        if (this.animFrameId) {
            cancelAnimationFrame(this.animFrameId);
        }

        this._mazeAnimLoop();
    }

    /**
     * Main animation loop for visited/path visualization.
     */
    _animateLoop() {
        const nodesPerFrame = this.speedSettings[this.speed] || 10;

        if (this.animIndex < this.animationQueue.length) {
            // Animate visited nodes
            const end = Math.min(this.animIndex + nodesPerFrame, this.animationQueue.length);
            for (let i = this.animIndex; i < end; i++) {
                const node = this.animationQueue[i];
                node.isVisited = true;
                node.visitedOrder = i;
            }
            this.animIndex = end;

            this.drawGrid();
            this.animFrameId = requestAnimationFrame(() => this._animateLoop());
        } else if (this.pathAnimIndex < this.pathQueue.length) {
            // Animate path nodes with slower pace for dramatic effect
            const pathPerFrame = Math.max(1, Math.floor(nodesPerFrame / 4));
            const end = Math.min(this.pathAnimIndex + pathPerFrame, this.pathQueue.length);
            for (let i = this.pathAnimIndex; i < end; i++) {
                this.pathQueue[i].isPath = true;
                this.pathQueue[i].pathOrder = i;
            }
            this.pathAnimIndex = end;

            this.drawGrid();
            this.animFrameId = requestAnimationFrame(() => this._animateLoop());
        } else {
            // Animation complete
            this.isAnimating = false;
            this._startGlowLoop();
            if (this.onAnimationComplete) this.onAnimationComplete();
        }
    }

    /**
     * Maze animation loop — progressively applies carving steps to the grid.
     */
    _mazeAnimLoop() {
        const stepsPerFrame = (this.speedSettings[this.speed] || 10) * 3;

        if (this.mazeAnimIndex < this.mazeQueue.length) {
            const end = Math.min(this.mazeAnimIndex + stepsPerFrame, this.mazeQueue.length);

            for (let i = this.mazeAnimIndex; i < end; i++) {
                const step = this.mazeQueue[i];
                const node = this.grid.getNode(step.row, step.col);
                if (node && !node.isStart && !node.isEnd) {
                    if (step.isWall) {
                        node.isWall = true;
                        node.isWeight = false;
                    } else {
                        node.isWall = false;
                    }
                    // Add flash effect
                    this._carveFlashMap.set(`${step.row},${step.col}`, this._carveFlashDuration);
                }
            }
            this.mazeAnimIndex = end;

            this.drawGrid();
            this.animFrameId = requestAnimationFrame(() => this._mazeAnimLoop());
        } else {
            this.isMazeAnimating = false;
            this._carveFlashMap.clear();
            this.drawGrid();
            if (this.onMazeComplete) this.onMazeComplete();
        }
    }

    /**
     * Continuous glow loop for path nodes (pulsing effect).
     */
    _startGlowLoop() {
        const glowLoop = () => {
            this.time += 0.016; // ~60fps
            this.drawGrid();
            if (this.pathQueue.length > 0 && !this.isAnimating) {
                this.animFrameId = requestAnimationFrame(glowLoop);
            }
        };
        glowLoop();
    }

    /**
     * Stop all animations.
     */
    stopAnimation() {
        this.isAnimating = false;
        this.isMazeAnimating = false;
        if (this.animFrameId) {
            cancelAnimationFrame(this.animFrameId);
            this.animFrameId = null;
        }
        this.animationQueue = [];
        this.pathQueue = [];
        this.mazeQueue = [];
        this.animIndex = 0;
        this.pathAnimIndex = 0;
        this.mazeAnimIndex = 0;
        this.time = 0;
        this._carveFlashMap.clear();
    }

    /**
     * Single static redraw (no animation).
     */
    render() {
        this.drawGrid();
    }
}
