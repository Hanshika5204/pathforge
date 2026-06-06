/**
 * main.js — Application Controller
 * Orchestrates grid, renderer, algorithms, and user interaction.
 * Handles mouse events, control panel, image upload, and responsive resizing.
 */
import Grid from './Grid.js';
import Renderer from './Renderer.js';
import { astar, dijkstra, generateMaze } from './Algorithms.js';

// ===========================
//  DOM References
// ===========================
const canvasContainer = document.getElementById('canvas-container');
const gridCanvas = document.getElementById('grid-canvas');
const bgCanvas = document.getElementById('bg-canvas');
const algorithmSelect = document.getElementById('algorithm-select');
const speedSlider = document.getElementById('speed-slider');
const speedLabel = document.getElementById('speed-label');
const btnVisualize = document.getElementById('btn-visualize');
const btnMaze = document.getElementById('btn-maze');
const btnClearPath = document.getElementById('btn-clear-path');
const btnClearAll = document.getElementById('btn-clear-all');
const btnWall = document.getElementById('btn-wall');
const btnWeight = document.getElementById('btn-weight');
const imageUpload = document.getElementById('image-upload');
const instructions = document.getElementById('instructions');
const toastEl = document.getElementById('toast');

// Stat displays
const statVisited = document.querySelector('#stat-visited .stat-value');
const statPath = document.querySelector('#stat-path .stat-value');
const statTime = document.querySelector('#stat-time .stat-value');

// ===========================
//  State
// ===========================
let grid = null;
let renderer = null;
let isRunning = false;
let drawMode = 'wall'; // 'wall' or 'weight'
let lastResult = null; // Store last algorithm result for drag preview

// Mouse interaction state
let mouseDown = false;
let draggingStart = false;
let draggingEnd = false;
let isErasing = false;
let lastToggledNode = null; // Prevent re-toggling same node on drag

// ===========================
//  Initialization
// ===========================
function init() {
    resizeCanvas();
    createGrid();
    renderer = new Renderer(gridCanvas, grid);
    renderer.render();
    setupBackgroundParticles();
    setupEvents();
    updateSpeedLabel();
}

function resizeCanvas() {
    const rect = canvasContainer.getBoundingClientRect();
    gridCanvas.width = rect.width;
    gridCanvas.height = rect.height;
}

function createGrid() {
    const nodeSize = calculateNodeSize();
    grid = new Grid(gridCanvas.width, gridCanvas.height, nodeSize);
}

function calculateNodeSize() {
    const area = gridCanvas.width * gridCanvas.height;
    if (area > 1500000) return 30;
    if (area > 800000) return 26;
    if (area > 400000) return 22;
    return 18;
}

// ===========================
//  Event Setup
// ===========================
function setupEvents() {
    // Canvas mouse events
    gridCanvas.addEventListener('mousedown', onMouseDown);
    gridCanvas.addEventListener('mousemove', onMouseMove);
    gridCanvas.addEventListener('mouseup', onMouseUp);
    gridCanvas.addEventListener('mouseleave', onMouseUp);

    // Touch events for mobile
    gridCanvas.addEventListener('touchstart', onTouchStart, { passive: false });
    gridCanvas.addEventListener('touchmove', onTouchMove, { passive: false });
    gridCanvas.addEventListener('touchend', onTouchEnd);

    // Control panel
    btnVisualize.addEventListener('click', onVisualize);
    btnMaze.addEventListener('click', onGenerateMaze);
    btnClearPath.addEventListener('click', onClearPath);
    btnClearAll.addEventListener('click', onClearAll);
    speedSlider.addEventListener('input', onSpeedChange);
    imageUpload.addEventListener('change', onImageUpload);

    // Draw mode buttons
    btnWall.addEventListener('click', () => setDrawMode('wall'));
    btnWeight.addEventListener('click', () => setDrawMode('weight'));

    // Keyboard shortcuts
    document.addEventListener('keydown', onKeyDown);

    // Window resize
    window.addEventListener('resize', debounce(onResize, 250));
}

// ===========================
//  Keyboard Shortcuts
// ===========================
function onKeyDown(e) {
    if (isRunning) return;
    switch (e.key.toLowerCase()) {
        case 'enter':
        case ' ':
            e.preventDefault();
            onVisualize();
            break;
        case 'm':
            onGenerateMaze();
            break;
        case 'c':
            onClearPath();
            break;
        case 'x':
            onClearAll();
            break;
        case 'w':
            setDrawMode('wall');
            break;
        case 'g':
            setDrawMode('weight');
            break;
    }
}

// ===========================
//  Draw Mode
// ===========================
function setDrawMode(mode) {
    drawMode = mode;
    btnWall.classList.toggle('active', mode === 'wall');
    btnWeight.classList.toggle('active', mode === 'weight');
}

// ===========================
//  Mouse Handlers
// ===========================
function getGridPos(e) {
    const rect = gridCanvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    return grid.pixelToGrid(px, py);
}

function onMouseDown(e) {
    if (isRunning) return;
    e.preventDefault();
    mouseDown = true;
    lastToggledNode = null;

    const pos = getGridPos(e);
    if (!pos) return;

    const node = grid.getNode(pos.row, pos.col);
    if (!node) return;

    if (node.isStart) {
        draggingStart = true;
        gridCanvas.style.cursor = 'grabbing';
        return;
    }
    if (node.isEnd) {
        draggingEnd = true;
        gridCanvas.style.cursor = 'grabbing';
        return;
    }

    // Determine if erasing or drawing
    if (drawMode === 'wall') {
        isErasing = node.isWall;
    } else {
        isErasing = node.isWeight;
    }

    toggleNode(node);
    lastToggledNode = node;
    renderer.render();
}

function onMouseMove(e) {
    if (!mouseDown || isRunning) return;
    e.preventDefault();

    const pos = getGridPos(e);
    if (!pos) return;

    if (draggingStart) {
        grid.moveStart(pos.row, pos.col);
        // Live re-solve if there's a previous visualization
        if (hasVisualization()) {
            liveSolve();
        }
        renderer.render();
        return;
    }

    if (draggingEnd) {
        grid.moveEnd(pos.row, pos.col);
        if (hasVisualization()) {
            liveSolve();
        }
        renderer.render();
        return;
    }

    const node = grid.getNode(pos.row, pos.col);
    if (!node || node.isStart || node.isEnd) return;
    // Don't re-toggle the same node
    if (node === lastToggledNode) return;

    toggleNode(node);
    lastToggledNode = node;
    renderer.render();
}

function onMouseUp() {
    mouseDown = false;
    draggingStart = false;
    draggingEnd = false;
    isErasing = false;
    lastToggledNode = null;
    gridCanvas.style.cursor = 'crosshair';
}

function toggleNode(node) {
    if (isErasing) {
        node.clearObstacle();
    } else if (drawMode === 'wall') {
        node.setWall();
    } else {
        node.setWeight();
    }
}

/**
 * Live re-solve during start/end drag. Runs algorithm instantly.
 */
function liveSolve() {
    grid.clearPath();
    const result = runAlgorithmSilent();
    if (result) {
        // Mark all visited/path instantly (no animation)
        for (let i = 0; i < result.visitedInOrder.length; i++) {
            result.visitedInOrder[i].isVisited = true;
            result.visitedInOrder[i].visitedOrder = i;
        }
        // Path is already marked by reconstructPath
        updateStats(result);
    }
}

// ===========================
//  Touch Handlers
// ===========================
function onTouchStart(e) {
    e.preventDefault();
    const touch = e.touches[0];
    const fakeEvent = { clientX: touch.clientX, clientY: touch.clientY, preventDefault: () => {} };
    onMouseDown(fakeEvent);
}

function onTouchMove(e) {
    e.preventDefault();
    const touch = e.touches[0];
    const fakeEvent = { clientX: touch.clientX, clientY: touch.clientY, preventDefault: () => {} };
    onMouseMove(fakeEvent);
}

function onTouchEnd() {
    onMouseUp();
}

// ===========================
//  Algorithm Execution
// ===========================
function onVisualize() {
    if (isRunning) {
        // Stop current animation
        renderer.stopAnimation();
        isRunning = false;
        setUIEnabled(true);
        updateVisualizeButton(false);
        return;
    }

    // Clear previous visualization
    grid.clearPath();
    renderer.stopAnimation();
    renderer.render();

    // Run algorithm
    const algo = algorithmSelect.value;
    const startTime = performance.now();
    let result;

    if (algo === 'astar') {
        result = astar(grid);
    } else {
        result = dijkstra(grid);
    }

    const elapsed = (performance.now() - startTime).toFixed(1);
    lastResult = result;

    updateStats(result, elapsed);

    if (result.visitedInOrder.length === 0) {
        showToast('No path to explore! Clear some walls first.', 'error');
        return;
    }

    // Clear visited/path flags — animation will set them progressively
    grid.clearPath();

    isRunning = true;
    setUIEnabled(false);
    updateVisualizeButton(true);

    // Hide instructions
    instructions.classList.add('hidden');

    renderer.setSpeed(parseInt(speedSlider.value));
    renderer.startVisualization(result.visitedInOrder, result.path, () => {
        isRunning = false;
        setUIEnabled(true);
        updateVisualizeButton(false);

        if (!result.found) {
            showToast('No path found! The target is unreachable.', 'error');
        } else {
            showToast(`✨ Path found! ${result.path.length} nodes · ${result.visitedInOrder.length} explored · ${elapsed}ms`, 'success');
        }
    });
}

function updateVisualizeButton(running) {
    if (running) {
        btnVisualize.innerHTML = `
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>
            Stop`;
        btnVisualize.classList.add('running');
        btnVisualize.disabled = false; // Keep enabled so user can stop
    } else {
        btnVisualize.innerHTML = `
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg>
            Visualize Path`;
        btnVisualize.classList.remove('running');
    }
}

/**
 * Run algorithm silently (no animation) for live preview during drag.
 */
function runAlgorithmSilent() {
    const algo = algorithmSelect.value;
    if (algo === 'astar') {
        return astar(grid);
    }
    return dijkstra(grid);
}

/**
 * Check if there's an active visualization on the grid.
 */
function hasVisualization() {
    for (let r = 0; r < grid.rows; r++) {
        for (let c = 0; c < grid.cols; c++) {
            if (grid.nodes[r][c].isVisited || grid.nodes[r][c].isPath) return true;
        }
    }
    return false;
}

// ===========================
//  Maze Generation
// ===========================
function onGenerateMaze() {
    if (isRunning) return;

    // Reset the grid first
    grid.clearPath();
    grid.clearWalls();
    renderer.stopAnimation();
    renderer.render();

    // Generate maze steps (does NOT modify the grid)
    const steps = generateMaze(grid);

    isRunning = true;
    setUIEnabled(false);
    instructions.classList.add('hidden');

    renderer.setSpeed(parseInt(speedSlider.value));
    renderer.startMazeAnimation(steps, () => {
        isRunning = false;
        setUIEnabled(true);
        showToast('🏗️ Maze generated! Hit "Visualize" to find the path.', 'success');
    });
}

// ===========================
//  Clear Functions
// ===========================
function onClearPath() {
    if (isRunning) return;
    renderer.stopAnimation();
    grid.clearPath();
    renderer.render();
    resetStats();
    lastResult = null;
}

function onClearAll() {
    if (isRunning) return;
    renderer.stopAnimation();
    grid.clearAll();
    renderer.render();
    resetStats();
    lastResult = null;
    instructions.classList.remove('hidden');
}

// ===========================
//  Speed Control
// ===========================
function onSpeedChange() {
    updateSpeedLabel();
    if (renderer) {
        renderer.setSpeed(parseInt(speedSlider.value));
    }
}

function updateSpeedLabel() {
    const labels = { 1: 'Slow', 2: 'Medium', 3: 'Fast' };
    speedLabel.textContent = labels[speedSlider.value] || 'Medium';
}

// ===========================
//  Image Upload → Walls
// ===========================
function onImageUpload(e) {
    if (isRunning) return;
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
        const img = new Image();
        img.onload = () => {
            convertImageToWalls(img);
            showToast('🖼️ Image converted to walls!', 'success');
        };
        img.src = evt.target.result;
    };
    reader.readAsDataURL(file);

    // Reset input so the same file can be re-uploaded
    e.target.value = '';
}

function convertImageToWalls(img) {
    // Draw image to an offscreen canvas at grid resolution
    const offscreen = document.createElement('canvas');
    offscreen.width = grid.cols;
    offscreen.height = grid.rows;
    const ctx = offscreen.getContext('2d');
    ctx.drawImage(img, 0, 0, grid.cols, grid.rows);

    const imageData = ctx.getImageData(0, 0, grid.cols, grid.rows);
    const data = imageData.data;

    // Convert dark pixels to walls
    const threshold = 128;
    grid.clearAll();
    grid.clearPath();

    for (let r = 0; r < grid.rows; r++) {
        for (let c = 0; c < grid.cols; c++) {
            const idx = (r * grid.cols + c) * 4;
            const brightness = (data[idx] + data[idx + 1] + data[idx + 2]) / 3;

            if (brightness < threshold) {
                const node = grid.getNode(r, c);
                if (node && !node.isStart && !node.isEnd) {
                    node.setWall();
                }
            }
        }
    }

    renderer.render();
}

// ===========================
//  Stats Display
// ===========================
function updateStats(result, elapsed) {
    if (!result) return;
    animateCounter(statVisited, result.visitedInOrder.length);
    animateCounter(statPath, result.found ? result.path.length : '—');
    statTime.textContent = elapsed ? `${elapsed}ms` : '—';
}

function animateCounter(el, target) {
    if (typeof target !== 'number') {
        el.textContent = target;
        return;
    }
    const duration = 400;
    const start = parseInt(el.textContent) || 0;
    const diff = target - start;
    if (diff === 0) { el.textContent = target; return; }
    const startTime = performance.now();

    function step(now) {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / duration, 1);
        // Ease out
        const eased = 1 - Math.pow(1 - progress, 3);
        el.textContent = Math.round(start + diff * eased);
        if (progress < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
}

function resetStats() {
    statVisited.textContent = '0';
    statPath.textContent = '0';
    statTime.textContent = '0ms';
}

// ===========================
//  UI Helpers
// ===========================
function setUIEnabled(enabled) {
    algorithmSelect.disabled = !enabled;
    btnMaze.disabled = !enabled;
    btnClearPath.disabled = !enabled;
    btnClearAll.disabled = !enabled;
    btnWall.disabled = !enabled;
    btnWeight.disabled = !enabled;
    imageUpload.disabled = !enabled;
}

let toastTimeout = null;
function showToast(message, type = '') {
    toastEl.textContent = message;
    toastEl.className = 'toast ' + type;
    // Force reflow to restart animation
    void toastEl.offsetWidth;
    if (toastTimeout) clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
        toastEl.classList.add('hidden');
    }, 4000);
}

function debounce(fn, delay) {
    let timer;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), delay);
    };
}

// ===========================
//  Resize Handler
// ===========================
function onResize() {
    if (isRunning) return;

    renderer.stopAnimation();
    resizeCanvas();

    // Preserve start/end relative positions
    const oldStartR = grid.startRow / grid.rows;
    const oldStartC = grid.startCol / grid.cols;
    const oldEndR = grid.endRow / grid.rows;
    const oldEndC = grid.endCol / grid.cols;

    createGrid();

    // Restore relative positions
    const newStartR = Math.min(Math.floor(oldStartR * grid.rows), grid.rows - 1);
    const newStartC = Math.min(Math.floor(oldStartC * grid.cols), grid.cols - 1);
    const newEndR = Math.min(Math.floor(oldEndR * grid.rows), grid.rows - 1);
    const newEndC = Math.min(Math.floor(oldEndC * grid.cols), grid.cols - 1);

    grid.nodes[grid.startRow][grid.startCol].isStart = false;
    grid.nodes[grid.endRow][grid.endCol].isEnd = false;
    grid.startRow = newStartR;
    grid.startCol = newStartC;
    grid.endRow = newEndR;
    grid.endCol = newEndC;
    grid.nodes[newStartR][newStartC].isStart = true;
    grid.nodes[newEndR][newEndC].isEnd = true;

    renderer.setGrid(grid);
    renderer.render();
    resetStats();
    lastResult = null;

    // Resize background canvas
    setupBackgroundParticles();
}

// ===========================
//  Background Particles (Ambient)
// ===========================
let bgAnimId = null;
function setupBackgroundParticles() {
    if (bgAnimId) cancelAnimationFrame(bgAnimId);

    const canvas = bgCanvas;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const ctx = canvas.getContext('2d');

    const particles = [];
    const count = Math.min(60, Math.floor((canvas.width * canvas.height) / 25000));

    for (let i = 0; i < count; i++) {
        particles.push({
            x: Math.random() * canvas.width,
            y: Math.random() * canvas.height,
            vx: (Math.random() - 0.5) * 0.25,
            vy: (Math.random() - 0.5) * 0.25,
            radius: Math.random() * 1.5 + 0.5,
            alpha: Math.random() * 0.4 + 0.1,
        });
    }

    function animate() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        for (const p of particles) {
            p.x += p.vx;
            p.y += p.vy;

            if (p.x < 0) p.x = canvas.width;
            if (p.x > canvas.width) p.x = 0;
            if (p.y < 0) p.y = canvas.height;
            if (p.y > canvas.height) p.y = 0;

            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(167, 139, 250, ${p.alpha})`;
            ctx.fill();
        }

        // Draw connections between nearby particles
        for (let i = 0; i < particles.length; i++) {
            for (let j = i + 1; j < particles.length; j++) {
                const dx = particles[i].x - particles[j].x;
                const dy = particles[i].y - particles[j].y;
                const dist = dx * dx + dy * dy; // Squared for performance
                if (dist < 14400) { // 120^2
                    ctx.beginPath();
                    ctx.moveTo(particles[i].x, particles[i].y);
                    ctx.lineTo(particles[j].x, particles[j].y);
                    ctx.strokeStyle = `rgba(167, 139, 250, ${0.07 * (1 - Math.sqrt(dist) / 120)})`;
                    ctx.lineWidth = 0.5;
                    ctx.stroke();
                }
            }
        }

        bgAnimId = requestAnimationFrame(animate);
    }

    animate();
}

// ===========================
//  Boot
// ===========================
init();
