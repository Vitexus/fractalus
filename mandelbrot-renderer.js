class MandelbrotRenderer {
    constructor() {
        this.canvas = document.getElementById('canvas');
        this.gl = null;
        this.program = null;
        this.autoSaveInterval = null;
        this.isAutoSave = false;
        this.isColorCycling = false;
        this.colorCycleSpeed = 1.0;
        this.lastColorCycleTime = 0;
        this.paletteChangeInterval = null;
        
        // Autopilot state
        this.isAutopilot = false;
        this.autopilotInterval = null;
        this.autopilotStartTime = 0;
        this.autopilotTarget = { x: 0, y: 0, zoom: 1 };
        this.autopilotTransition = { duration: 0, elapsed: 0 };
        
        // Fullscreen state
        this.isFullscreen = false;
        
        // Mandelbrot parameters
        this.zoom = 1.0;
        this.centerX = -0.5;
        this.centerY = 0.0;
        this.maxIterations = 100;
        
        // Color parameters
        this.colorOffset = 0.0;
        this.colorScale = 1.0;
        
        this.init();
    }
    
    init() {
        this.setupWebGL();
        this.createShaders();
        this.setupBuffers();
        this.setupEventListeners();
        this.render();
        this.startAnimationLoop();
    }
    
    setupWebGL() {
        this.gl = this.canvas.getContext('webgl');
        if (!this.gl) {
            alert('WebGL not supported in this browser');
            return;
        }
        
        this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
        this.gl.clearColor(0.0, 0.0, 0.0, 1.0);
    }
    
    createShaders() {
        const vertexShaderSource = `
            attribute vec2 a_position;
            varying vec2 v_position;
            
            void main() {
                gl_Position = vec4(a_position, 0.0, 1.0);
                v_position = a_position;
            }
        `;
        
        const fragmentShaderSource = `
            precision highp float;
            
            uniform float u_zoom;
            uniform vec2 u_center;
            uniform float u_maxIterations;
            uniform float u_colorOffset;
            uniform float u_colorScale;
            uniform vec2 u_resolution;
            
            varying vec2 v_position;
            
            vec3 hsv2rgb(vec3 c) {
                vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
                vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
                return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
            }
            
            void main() {
                vec2 coord = v_position;
                vec2 c = u_center + coord / u_zoom;
                
                vec2 z = vec2(0.0, 0.0);
                float iterations = 0.0;
                
                for (int i = 0; i < 1000; i++) {
                    if (iterations >= u_maxIterations) break;
                    if (dot(z, z) > 4.0) break;
                    
                    vec2 temp = vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y);
                    z = temp + c;
                    iterations += 1.0;
                }
                
                if (iterations >= u_maxIterations) {
                    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
                } else {
                    float smoothed = iterations + 1.0 - log(log(length(z))) / log(2.0);
                    float hue = mod((smoothed * u_colorScale + u_colorOffset) / 50.0, 1.0);
                    float saturation = 0.8 + 0.2 * sin(smoothed * 0.3);
                    float brightness = 0.5 + 0.5 * sin(smoothed * 0.1);
                    
                    vec3 color = hsv2rgb(vec3(hue, saturation, brightness));
                    gl_FragColor = vec4(color, 1.0);
                }
            }
        `;
        
        const vertexShader = this.compileShader(this.gl.VERTEX_SHADER, vertexShaderSource);
        const fragmentShader = this.compileShader(this.gl.FRAGMENT_SHADER, fragmentShaderSource);
        
        this.program = this.gl.createProgram();
        this.gl.attachShader(this.program, vertexShader);
        this.gl.attachShader(this.program, fragmentShader);
        this.gl.linkProgram(this.program);
        
        if (!this.gl.getProgramParameter(this.program, this.gl.LINK_STATUS)) {
            console.error('Shader program failed to link:', this.gl.getProgramInfoLog(this.program));
        }
        
        this.gl.useProgram(this.program);
    }
    
    compileShader(type, source) {
        const shader = this.gl.createShader(type);
        this.gl.shaderSource(shader, source);
        this.gl.compileShader(shader);
        
        if (!this.gl.getShaderParameter(shader, this.gl.COMPILE_STATUS)) {
            console.error('Shader compilation error:', this.gl.getShaderInfoLog(shader));
            this.gl.deleteShader(shader);
            return null;
        }
        
        return shader;
    }
    
    setupBuffers() {
        const vertices = new Float32Array([
            -1.0, -1.0,
             1.0, -1.0,
            -1.0,  1.0,
             1.0,  1.0
        ]);
        
        const buffer = this.gl.createBuffer();
        this.gl.bindBuffer(this.gl.ARRAY_BUFFER, buffer);
        this.gl.bufferData(this.gl.ARRAY_BUFFER, vertices, this.gl.STATIC_DRAW);
        
        const positionLocation = this.gl.getAttribLocation(this.program, 'a_position');
        this.gl.enableVertexAttribArray(positionLocation);
        this.gl.vertexAttribPointer(positionLocation, 2, this.gl.FLOAT, false, 0, 0);
    }
    
    setupEventListeners() {
        const startBtn = document.getElementById('startBtn');
        const stopBtn = document.getElementById('stopBtn');
        const screenshotBtn = document.getElementById('screenshotBtn');
        const publishBtn = document.getElementById('publishBtn');
        const cycleBtn = document.getElementById('cycleBtn');
        const cycleSpeed = document.getElementById('cycleSpeed');
        const speedValue = document.getElementById('speedValue');
        const fullscreenBtn = document.getElementById('fullscreenBtn');
        const autopilotBtn = document.getElementById('autopilotBtn');
        
        startBtn.addEventListener('click', () => this.startAutoSave());
        stopBtn.addEventListener('click', () => this.stopAutoSave());
        screenshotBtn.addEventListener('click', () => this.takeScreenshot());
        publishBtn.addEventListener('click', () => this.publishToMastodon());
        cycleBtn.addEventListener('click', () => this.toggleColorCycling());
        fullscreenBtn.addEventListener('click', () => this.toggleFullscreen());
        autopilotBtn.addEventListener('click', () => this.toggleAutopilot());
        
        cycleSpeed.addEventListener('input', (e) => {
            this.colorCycleSpeed = parseFloat(e.target.value);
            speedValue.textContent = `${this.colorCycleSpeed.toFixed(1)}x`;
        });
        
        // Fullscreen change event listener
        document.addEventListener('fullscreenchange', () => {
            this.handleFullscreenChange();
        });
        
        // Keyboard controls for color rotation
        document.addEventListener('keydown', (e) => {
            if (document.activeElement === document.body || document.activeElement === this.canvas) {
                let rotated = false;
                
                switch(e.key) {
                    case 'ArrowLeft':
                        this.colorOffset -= e.shiftKey ? 5 : 15;
                        if (this.colorOffset < 0) this.colorOffset += 360;
                        rotated = true;
                        break;
                    case 'ArrowRight':
                        this.colorOffset += e.shiftKey ? 5 : 15;
                        this.colorOffset = this.colorOffset % 360;
                        rotated = true;
                        break;
                    case 'r':
                    case 'R':
                        // Reset color offset
                        this.colorOffset = 0;
                        rotated = true;
                        this.updateStatus('Color palette reset');
                        break;
                    case 'f':
                    case 'F':
                        // Toggle fullscreen with F key
                        this.toggleFullscreen();
                        e.preventDefault();
                        return;
                    case 'Escape':
                        // Exit autopilot on escape
                        if (this.isAutopilot) {
                            this.toggleAutopilot();
                            e.preventDefault();
                        }
                        return;
                }
                
                if (rotated) {
                    this.render();
                    if (e.key !== 'r' && e.key !== 'R') {
                        this.updateStatus(`Color palette: ${Math.round(this.colorOffset)}°`);
                    }
                    e.preventDefault();
                }
            }
        });
        
        // Mouse interaction for palette control only
        let isPaletteChanging = false;
        let paletteChangeInterval = null;
        let paletteDirection = 0; // -1 for previous, +1 for next
        const paletteStep = 25; // degrees per step
        
        this.canvas.addEventListener('mousedown', (e) => {
            e.preventDefault();
            
            if (e.button === 0) { // Left mouse button - previous palette
                this.stepPalettePrevious();
                paletteDirection = -1;
                this.startContinuousPaletteChange();
            } else if (e.button === 2) { // Right mouse button - next palette
                this.stepPaletteNext();
                paletteDirection = 1;
                this.startContinuousPaletteChange();
            }
        });
        
        this.canvas.addEventListener('mouseup', (e) => {
            if (e.button === 0 || e.button === 2) {
                this.stopContinuousPaletteChange();
            }
        });
        
        this.canvas.addEventListener('mouseleave', () => {
            this.stopContinuousPaletteChange();
        });
        
        // Focus canvas for keyboard input
        this.canvas.addEventListener('mouseenter', () => {
            this.canvas.focus();
        });
        
        this.canvas.addEventListener('contextmenu', (e) => {
            e.preventDefault(); // Prevent context menu
        });
        
        // Mouse wheel zooming
        this.canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            
            const rect = this.canvas.getBoundingClientRect();
            const mouseX = e.clientX - rect.left;
            const mouseY = e.clientY - rect.top;
            
            // Convert mouse position to complex plane coordinates
            const complexX = (mouseX / rect.width * 2 - 1) / this.zoom + this.centerX;
            const complexY = -(mouseY / rect.height * 2 - 1) / this.zoom + this.centerY;
            
            // Zoom factor per wheel step
            const zoomFactor = e.deltaY < 0 ? 1.2 : 1 / 1.2;
            const newZoom = this.zoom * zoomFactor;
            
            // Calculate new center to keep mouse position fixed
            this.centerX = complexX - (mouseX / rect.width * 2 - 1) / newZoom;
            this.centerY = complexY + (mouseY / rect.height * 2 - 1) / newZoom;
            this.zoom = newZoom;
            
            // Clamp zoom to reasonable limits
            this.zoom = Math.max(0.1, Math.min(this.zoom, 1e10));
            
            this.render();
        });
    }
    
    render() {
        this.gl.clear(this.gl.COLOR_BUFFER_BIT);
        
        // Set uniforms
        const zoomLocation = this.gl.getUniformLocation(this.program, 'u_zoom');
        const centerLocation = this.gl.getUniformLocation(this.program, 'u_center');
        const maxIterationsLocation = this.gl.getUniformLocation(this.program, 'u_maxIterations');
        const colorOffsetLocation = this.gl.getUniformLocation(this.program, 'u_colorOffset');
        const colorScaleLocation = this.gl.getUniformLocation(this.program, 'u_colorScale');
        const resolutionLocation = this.gl.getUniformLocation(this.program, 'u_resolution');
        
        this.gl.uniform1f(zoomLocation, this.zoom);
        this.gl.uniform2f(centerLocation, this.centerX, this.centerY);
        this.gl.uniform1f(maxIterationsLocation, this.maxIterations);
        this.gl.uniform1f(colorOffsetLocation, this.colorOffset);
        this.gl.uniform1f(colorScaleLocation, this.colorScale);
        this.gl.uniform2f(resolutionLocation, this.canvas.width, this.canvas.height);
        
        this.gl.drawArrays(this.gl.TRIANGLE_STRIP, 0, 4);
    }
    
    randomizeParameters() {
        // Random zoom and position
        this.zoom = Math.random() * 1000 + 10;
        this.centerX = (Math.random() - 0.5) * 2;
        this.centerY = (Math.random() - 0.5) * 2;
        
        // Random color parameters
        this.colorOffset = Math.random() * 360;
        this.colorScale = Math.random() * 5 + 0.5;
        this.maxIterations = Math.floor(Math.random() * 200) + 50;
    }
    
    startAutoSave() {
        if (this.isAutoSave) return;
        
        this.isAutoSave = true;
        document.getElementById('startBtn').disabled = true;
        document.getElementById('stopBtn').disabled = false;
        
        // Take first screenshot immediately
        this.randomizeAndScreenshot();
        
        // Set up interval for every minute (60000ms)
        this.autoSaveInterval = setInterval(() => {
            this.randomizeAndScreenshot();
        }, 60000);
        
        this.updateStatus('Auto-save started - generating screenshots every minute');
        this.startTimer();
    }
    
    stopAutoSave() {
        if (!this.isAutoSave) return;
        
        if (this.autoSaveInterval) {
            clearInterval(this.autoSaveInterval);
            this.autoSaveInterval = null;
        }
        
        this.isAutoSave = false;
        document.getElementById('startBtn').disabled = false;
        document.getElementById('stopBtn').disabled = true;
        
        this.updateStatus('Auto-save stopped');
        document.getElementById('timer').textContent = '';
    }
    
    startTimer() {
        let seconds = 0;
        const timerElement = document.getElementById('timer');
        
        const timer = setInterval(() => {
            if (!this.isAutoSave) {
                clearInterval(timer);
                return;
            }
            
            seconds++;
            const remaining = 60 - (seconds % 60);
            timerElement.textContent = `Next screenshot in: ${remaining} seconds`;
            
            if (seconds % 60 === 0) {
                timerElement.textContent = 'Taking screenshot...';
            }
        }, 1000);
    }
    
    randomizeAndScreenshot() {
        this.randomizeParameters();
        this.render();
        setTimeout(() => {
            this.takeAutoScreenshot(); // Use auto version for scheduled saves
        }, 100); // Short delay to ensure render is complete
    }
    
    // Automatic save without dialogs (for scheduled auto-saves)
    takeAutoScreenshot() {
        try {
            const imageData = this.gl.readPixels(0, 0, this.canvas.width, this.canvas.height, this.gl.RGBA, this.gl.UNSIGNED_BYTE);
            const svg = this.convertToSVG(imageData);
            const metadata = this.getCurrentMetadata();
            
            // Use traditional download without dialogs for auto-saves
            this.downloadAutoSVG(svg);
            this.downloadAutoMetadata(metadata);
            
            this.updateStatus(`Auto-screenshot saved at ${new Date().toLocaleTimeString()}`);
        } catch (error) {
            console.error('Auto-screenshot failed:', error);
            this.updateStatus('Auto-screenshot failed - see console for details');
        }
    }
    
    // Traditional download without save dialog (for auto-saves)
    downloadAutoSVG(svgContent) {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const filename = `mandelbrot-${timestamp}.svg`;
        
        const blob = new Blob([svgContent], { type: 'image/svg+xml' });
        const url = URL.createObjectURL(blob);
        
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        
        setTimeout(() => {
            URL.revokeObjectURL(url);
        }, 1000);
    }
    
    downloadAutoMetadata(metadata) {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const filename = `mandelbrot-${timestamp}.json`;
        
        const jsonContent = JSON.stringify(metadata, null, 2);
        const blob = new Blob([jsonContent], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        
        setTimeout(() => {
            URL.revokeObjectURL(url);
        }, 1000);
    }
    
    async takeScreenshot() {
        try {
            const imageData = this.gl.readPixels(0, 0, this.canvas.width, this.canvas.height, this.gl.RGBA, this.gl.UNSIGNED_BYTE);
            const svg = this.convertToSVG(imageData);
            const metadata = this.getCurrentMetadata();
            
            // Download SVG and metadata with save dialogs
            await this.downloadSVG(svg);
            await this.downloadMetadata(metadata);
            
            this.updateStatus(`Screenshots ready - check save dialogs at ${new Date().toLocaleTimeString()}`);
        } catch (error) {
            console.error('Screenshot failed:', error);
            this.updateStatus('Screenshot failed - see console for details');
        }
    }
    
    convertToSVG(imageData) {
        const width = this.canvas.width;
        const height = this.canvas.height;
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        
        let svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" 
     width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <title>Mandelbrot Set - ${timestamp}</title>
  <desc>Generated by WebGL Mandelbrot Renderer</desc>
`;

        // Group pixels by color for efficiency
        const colorMap = new Map();
        
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const idx = ((height - y - 1) * width + x) * 4; // Flip Y coordinate
                const r = imageData[idx];
                const g = imageData[idx + 1];
                const b = imageData[idx + 2];
                const color = `rgb(${r},${g},${b})`;
                
                if (!colorMap.has(color)) {
                    colorMap.set(color, []);
                }
                colorMap.get(color).push({x, y});
            }
        }
        
        // Create SVG elements for each color group
        for (const [color, pixels] of colorMap) {
            if (pixels.length === 1) {
                // Single pixel
                const {x, y} = pixels[0];
                svg += `  <rect x="${x}" y="${y}" width="1" height="1" fill="${color}"/>\n`;
            } else {
                // Group adjacent pixels into rectangles for efficiency
                const rects = this.groupPixelsIntoRects(pixels);
                for (const rect of rects) {
                    svg += `  <rect x="${rect.x}" y="${rect.y}" width="${rect.width}" height="${rect.height}" fill="${color}"/>\n`;
                }
            }
        }
        
        svg += `</svg>`;
        return svg;
    }
    
    groupPixelsIntoRects(pixels) {
        // Simple grouping algorithm - group horizontally adjacent pixels
        const rects = [];
        const processed = new Set();
        
        for (const pixel of pixels) {
            const key = `${pixel.x},${pixel.y}`;
            if (processed.has(key)) continue;
            
            // Find horizontal run
            let width = 1;
            while (pixels.some(p => p.x === pixel.x + width && p.y === pixel.y)) {
                processed.add(`${pixel.x + width},${pixel.y}`);
                width++;
            }
            
            processed.add(key);
            rects.push({
                x: pixel.x,
                y: pixel.y,
                width: width,
                height: 1
            });
        }
        
        return rects;
    }
    
    async downloadSVG(svgContent) {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const suggestedFilename = `mandelbrot-${timestamp}.svg`;
        
        // Try modern File System Access API first (shows save dialog)
        if ('showSaveFilePicker' in window) {
            try {
                const fileHandle = await window.showSaveFilePicker({
                    suggestedName: suggestedFilename,
                    types: [{
                        description: 'SVG files',
                        accept: { 'image/svg+xml': ['.svg'] }
                    }]
                });
                
                const writable = await fileHandle.createWritable();
                await writable.write(svgContent);
                await writable.close();
                
                this.updateStatus(`SVG saved as ${fileHandle.name}`);
                return;
            } catch (error) {
                if (error.name !== 'AbortError') {
                    console.warn('File System Access API failed:', error);
                }
                // Fall back to traditional method
            }
        }
        
        // Fallback method - should still show save dialog in most browsers
        const blob = new Blob([svgContent], { type: 'image/svg+xml' });
        const url = URL.createObjectURL(blob);
        
        const a = document.createElement('a');
        a.href = url;
        a.download = suggestedFilename;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        
        setTimeout(() => {
            URL.revokeObjectURL(url);
        }, 1000);
    }
    
    getCurrentMetadata() {
        return {
            timestamp: new Date().toISOString(),
            centerX: this.centerX,
            centerY: this.centerY,
            zoom: this.zoom,
            maxIterations: this.maxIterations,
            colorOffset: this.colorOffset,
            colorScale: this.colorScale,
            canvasWidth: this.canvas.width,
            canvasHeight: this.canvas.height,
            generator: 'WebGL Mandelbrot Renderer',
            version: '1.0'
        };
    }
    
    async downloadMetadata(metadata) {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const suggestedFilename = `mandelbrot-${timestamp}.json`;
        const jsonContent = JSON.stringify(metadata, null, 2);
        
        // Try modern File System Access API first (shows save dialog)
        if ('showSaveFilePicker' in window) {
            try {
                const fileHandle = await window.showSaveFilePicker({
                    suggestedName: suggestedFilename,
                    types: [{
                        description: 'JSON files',
                        accept: { 'application/json': ['.json'] }
                    }]
                });
                
                const writable = await fileHandle.createWritable();
                await writable.write(jsonContent);
                await writable.close();
                
                this.updateStatus(`Metadata saved as ${fileHandle.name}`);
                return;
            } catch (error) {
                if (error.name !== 'AbortError') {
                    console.warn('File System Access API failed:', error);
                }
                // Fall back to traditional method
            }
        }
        
        // Fallback method
        const blob = new Blob([jsonContent], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        
        const a = document.createElement('a');
        a.href = url;
        a.download = suggestedFilename;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        
        setTimeout(() => {
            URL.revokeObjectURL(url);
        }, 1000);
    }
    
    updateStatus(message) {
        document.getElementById('statusText').textContent = message;
    }
    
    startAnimationLoop() {
        const animate = (currentTime) => {
            let needsRender = false;
            
            // Color cycling animation
            if (this.isColorCycling) {
                if (this.lastColorCycleTime === 0) {
                    this.lastColorCycleTime = currentTime;
                }
                
                const deltaTime = currentTime - this.lastColorCycleTime;
                this.lastColorCycleTime = currentTime;
                
                // Update color offset (360 degrees per 10 seconds by default)
                this.colorOffset += (deltaTime * this.colorCycleSpeed * 36) / 1000;
                this.colorOffset = this.colorOffset % 360;
                
                needsRender = true;
            }
            
            // Autopilot animation
            if (this.isAutopilot && this.autopilotTransition.duration > 0) {
                this.autopilotTransition.elapsed += 16.67; // ~60fps
                const progress = Math.min(this.autopilotTransition.elapsed / this.autopilotTransition.duration, 1.0);
                
                // Smooth easing function
                const easeInOut = progress < 0.5 
                    ? 2 * progress * progress 
                    : 1 - Math.pow(-2 * progress + 2, 3) / 2;
                
                // Interpolate position and zoom
                const startX = this.autopilotTransition.startX;
                const startY = this.autopilotTransition.startY;
                const startZoom = this.autopilotTransition.startZoom;
                
                this.centerX = startX + (this.autopilotTarget.x - startX) * easeInOut;
                this.centerY = startY + (this.autopilotTarget.y - startY) * easeInOut;
                this.zoom = startZoom * Math.pow(this.autopilotTarget.zoom / startZoom, easeInOut);
                
                needsRender = true;
                
                // Transition complete
                if (progress >= 1.0) {
                    this.autopilotTransition.duration = 0;
                    this.scheduleNextAutopilotMove();
                }
            }
            
            if (needsRender) {
                this.render();
            }
            
            requestAnimationFrame(animate);
        };
        
        requestAnimationFrame(animate);
    }
    
    toggleColorCycling() {
        const cycleBtn = document.getElementById('cycleBtn');
        
        if (this.isColorCycling) {
            this.isColorCycling = false;
            cycleBtn.textContent = '🌈 Start Color Cycling';
            this.updateStatus('Color cycling stopped');
        } else {
            this.isColorCycling = true;
            this.lastColorCycleTime = 0;
            cycleBtn.textContent = '⏸️ Stop Color Cycling';
            this.updateStatus('Color cycling started - enjoy the rainbow!');
        }
    }
    
    stepPalettePrevious() {
        this.colorOffset -= 25;
        if (this.colorOffset < 0) this.colorOffset += 360;
        this.render();
        this.updateStatus(`Palette step backward: ${Math.round(this.colorOffset)}°`);
    }
    
    stepPaletteNext() {
        this.colorOffset += 25;
        this.colorOffset = this.colorOffset % 360;
        this.render();
        this.updateStatus(`Palette step forward: ${Math.round(this.colorOffset)}°`);
    }
    
    startContinuousPaletteChange() {
        if (this.paletteChangeInterval) return;
        
        this.paletteChangeInterval = setInterval(() => {
            if (this.paletteDirection === -1) {
                this.stepPalettePrevious();
            } else if (this.paletteDirection === 1) {
                this.stepPaletteNext();
            }
        }, 150); // Change palette every 150ms when held
        
        this.updateStatus('Continuous palette changing... (release to stop)');
    }
    
    stopContinuousPaletteChange() {
        if (this.paletteChangeInterval) {
            clearInterval(this.paletteChangeInterval);
            this.paletteChangeInterval = null;
            this.paletteDirection = 0;
            this.updateStatus(`Palette at ${Math.round(this.colorOffset)}° - use wheel to zoom`);
        }
    }
    
    toggleFullscreen() {
        if (!document.fullscreenElement) {
            this.enterFullscreen();
        } else {
            this.exitFullscreen();
        }
    }
    
    async enterFullscreen() {
        try {
            await this.canvas.requestFullscreen();
        } catch (error) {
            console.warn('Fullscreen not supported:', error);
            this.updateStatus('Fullscreen not supported in this browser');
        }
    }
    
    async exitFullscreen() {
        try {
            await document.exitFullscreen();
        } catch (error) {
            console.warn('Exit fullscreen failed:', error);
        }
    }
    
    handleFullscreenChange() {
        const fullscreenBtn = document.getElementById('fullscreenBtn');
        const isFullscreen = document.fullscreenElement !== null;
        
        if (isFullscreen) {
            fullscreenBtn.textContent = '🗗 Exit Fullscreen';
            // Resize canvas to full screen
            this.canvas.width = window.screen.width;
            this.canvas.height = window.screen.height;
            this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
            this.updateStatus('Fullscreen mode activated - Press F or Esc to exit');
        } else {
            fullscreenBtn.textContent = '⛶ Fullscreen';
            // Restore original size
            this.canvas.width = 800;
            this.canvas.height = 800;
            this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
            this.updateStatus('Exited fullscreen mode');
        }
        
        this.isFullscreen = isFullscreen;
        this.render(); // Re-render with new dimensions
    }
    
    toggleAutopilot() {
        const autopilotBtn = document.getElementById('autopilotBtn');
        
        if (this.isAutopilot) {
            this.isAutopilot = false;
            if (this.autopilotInterval) {
                clearInterval(this.autopilotInterval);
                this.autopilotInterval = null;
            }
            this.autopilotTransition.duration = 0;
            autopilotBtn.textContent = '🚁 Start Autopilot';
            this.updateStatus('Autopilot stopped - manual control restored');
        } else {
            this.isAutopilot = true;
            this.autopilotStartTime = Date.now();
            autopilotBtn.textContent = '⏹️ Stop Autopilot';
            this.updateStatus('Autopilot engaged - exploring automatically (Esc to stop)');
            this.scheduleNextAutopilotMove();
            
            // Enable color cycling during autopilot if not already active
            if (!this.isColorCycling) {
                this.toggleColorCycling();
            }
        }
    }
    
    scheduleNextAutopilotMove() {
        if (!this.isAutopilot) return;
        
        // Random delay between moves (2-8 seconds)
        const delay = 2000 + Math.random() * 6000;
        
        setTimeout(() => {
            if (this.isAutopilot) {
                this.executeAutopilotMove();
            }
        }, delay);
    }
    
    executeAutopilotMove() {
        if (!this.isAutopilot) return;
        
        // Store current state for transition
        this.autopilotTransition.startX = this.centerX;
        this.autopilotTransition.startY = this.centerY;
        this.autopilotTransition.startZoom = this.zoom;
        this.autopilotTransition.elapsed = 0;
        
        // Decide on move type
        const moveType = Math.random();
        
        if (moveType < 0.6) {
            // Zoom in to interesting area (60% chance)
            this.planZoomInMove();
        } else if (moveType < 0.8) {
            // Explore nearby area (20% chance)
            this.planExploreMove();
        } else {
            // Zoom out and find new area (20% chance)
            this.planZoomOutMove();
        }
        
        // Occasionally change color parameters
        if (Math.random() < 0.3) {
            this.colorOffset += (Math.random() - 0.5) * 120;
            if (this.colorOffset < 0) this.colorOffset += 360;
            this.colorOffset = this.colorOffset % 360;
        }
        
        // Set transition duration (2-5 seconds)
        this.autopilotTransition.duration = 2000 + Math.random() * 3000;
    }
    
    planZoomInMove() {
        // Zoom in 2-10x
        const zoomMultiplier = 2 + Math.random() * 8;
        this.autopilotTarget.zoom = this.zoom * zoomMultiplier;
        
        // Small random offset from current center
        const offsetRange = 0.5 / this.zoom;
        this.autopilotTarget.x = this.centerX + (Math.random() - 0.5) * offsetRange;
        this.autopilotTarget.y = this.centerY + (Math.random() - 0.5) * offsetRange;
    }
    
    planExploreMove() {
        // Move to nearby area at similar zoom level
        const offsetRange = 1.0 / this.zoom;
        this.autopilotTarget.x = this.centerX + (Math.random() - 0.5) * offsetRange;
        this.autopilotTarget.y = this.centerY + (Math.random() - 0.5) * offsetRange;
        this.autopilotTarget.zoom = this.zoom * (0.8 + Math.random() * 0.4); // Slight zoom variation
    }
    
    planZoomOutMove() {
        // Zoom out and go to interesting coordinates
        this.autopilotTarget.zoom = Math.max(1, this.zoom / (2 + Math.random() * 8));
        
        // Go to known interesting areas or random exploration
        const interestingPoints = [
            { x: -0.7, y: 0.0 },      // Main bulb edge
            { x: 0.25, y: 0.0 },      // Period-2 bulb
            { x: -0.12, y: 0.74 },    // Spiral area
            { x: -0.8, y: 0.156 },    // Seahorse valley
            { x: -0.16, y: 1.04 },    // Top spiral
            { x: -1.25, y: 0.02 },    // Left edge detail
        ];
        
        if (Math.random() < 0.7 && interestingPoints.length > 0) {
            // Go to interesting point
            const point = interestingPoints[Math.floor(Math.random() * interestingPoints.length)];
            this.autopilotTarget.x = point.x + (Math.random() - 0.5) * 0.2;
            this.autopilotTarget.y = point.y + (Math.random() - 0.5) * 0.2;
        } else {
            // Random exploration
            this.autopilotTarget.x = (Math.random() - 0.5) * 3;
            this.autopilotTarget.y = (Math.random() - 0.5) * 3;
        }
    }
    
    async publishToMastodon() {
        try {
            const publishBtn = document.getElementById('publishBtn');
            publishBtn.disabled = true;
            publishBtn.textContent = '📤 Publishing...';
            
            this.updateStatus('Preparing screenshot for Mastodon...');
            
            // Get current screenshot data
            const imageData = this.gl.readPixels(0, 0, this.canvas.width, this.canvas.height, this.gl.RGBA, this.gl.UNSIGNED_BYTE);
            const metadata = this.getCurrentMetadata();
            
            // Convert to base64 image data
            const canvas = document.createElement('canvas');
            canvas.width = this.canvas.width;
            canvas.height = this.canvas.height;
            const ctx = canvas.getContext('2d');
            
            // Create ImageData and put it on temporary canvas
            const imgData = ctx.createImageData(this.canvas.width, this.canvas.height);
            for (let i = 0; i < imageData.length; i += 4) {
                const y = Math.floor(i / 4 / this.canvas.width);
                const x = (i / 4) % this.canvas.width;
                // Flip Y coordinate
                const flippedY = this.canvas.height - y - 1;
                const flippedIndex = (flippedY * this.canvas.width + x) * 4;
                
                imgData.data[flippedIndex] = imageData[i];     // R
                imgData.data[flippedIndex + 1] = imageData[i + 1]; // G
                imgData.data[flippedIndex + 2] = imageData[i + 2]; // B
                imgData.data[flippedIndex + 3] = imageData[i + 3]; // A
            }
            
            ctx.putImageData(imgData, 0, 0);
            const imageBase64 = canvas.toDataURL('image/png').split(',')[1];
            
            this.updateStatus('Posting to Mastodon...');
            
            // Send to web API
            const response = await fetch('http://localhost:8001/publish', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    image: imageBase64,
                    metadata: metadata
                })
            });
            
            if (response.ok) {
                const result = await response.json();
                this.updateStatus(`✅ Posted to Mastodon: ${result.message}`);
            } else {
                const error = await response.text();
                throw new Error(`Server error: ${error}`);
            }
            
        } catch (error) {
            console.error('Mastodon publish failed:', error);
            this.updateStatus(`❌ Failed to publish: ${error.message}`);
        } finally {
            const publishBtn = document.getElementById('publishBtn');
            publishBtn.disabled = false;
            publishBtn.textContent = '📤 Publish to Mastodon';
        }
    }
}

// Initialize the renderer when the page loads
document.addEventListener('DOMContentLoaded', () => {
    new MandelbrotRenderer();
});