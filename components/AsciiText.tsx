'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';

// Component ported and enhanced from https://codepen.io/JuanFuentes/pen/eYEeoyE

const vertexShader = `
varying vec2 vUv;
uniform float uTime;
uniform float mouse;
uniform float uEnableWaves;

void main() {
  vUv = uv;
  float time = uTime * 5.;
  
  float waveFactor = uEnableWaves;
  
  vec3 transformed = position;
  
  transformed.x += sin(time + position.y) * 0.5 * waveFactor;
  transformed.y += cos(time + position.z) * 0.15 * waveFactor;
  transformed.z += sin(time + position.x) * waveFactor;
  
  gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
}
`;

const fragmentShader = `
varying vec2 vUv;
uniform float mouse;
uniform float uTime;
uniform sampler2D uTexture;

void main() {
  float time = uTime;
  vec2 pos = vUv;
  
  float move = sin(time + mouse) * 0.01;
  float r = texture2D(uTexture, pos + cos(time * 2. - time + pos.x) * .01).r;
  float g = texture2D(uTexture, pos + tan(time * .5 + pos.x - time) * .01).g;
  float b = texture2D(uTexture, pos - cos(time * 2. + time + pos.y) * .01).b;
  float a = texture2D(uTexture, pos).a;
  gl_FragColor = vec4(r, g, b, a);
}
`;

// TypeScript workaround for modifying the Math object
declare global {
  interface Math {
    map(n: number, start: number, stop: number, start2: number, stop2: number): number;
  }
}

Math.map = function (n: number, start: number, stop: number, start2: number, stop2: number) {
  return ((n - start) / (stop - start)) * (stop2 - start2) + start2;
};

// how far the art tilts toward the cursor (radians), and how much of its box it fills: the
// margin leaves room for the near edge, which grows as it tips toward you
const TILT = 0.35;
const FILL = 0.78;
const PX_RATIO = typeof window !== 'undefined' ? window.devicePixelRatio : 1;

/**
 * Turns the 3D scene into characters. They're painted on a canvas, not written as page text:
 * phones treat small page text their own way (Safari enlarges it, a minimum font size blows it
 * up, a huge shrunk text layer may not be painted at all), and each of those broke the art.
 * A canvas is drawn exactly as asked, on every screen.
 */
class AsciiFilter {
  renderer: THREE.WebGLRenderer;
  domElement: HTMLDivElement;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  // one byte per channel per character, read straight back from WebGL
  pixels: Uint8Array = new Uint8Array(0);
  /** the characters last drawn, so an unchanged frame isn't painted again */
  text = '';
  filterValue = '';
  deg: number;
  invert: boolean;
  fontSize: number;
  /** 'fit': the characters size themselves to the screen, every time it changes size */
  fit: boolean;
  fontFamily: string;
  charset: string;
  width: number = 0;
  height: number = 0;
  center: { x: number; y: number } = { x: 0, y: 0 };
  mouse: { x: number; y: number } = { x: 0, y: 0 };
  cols: number = 0;
  rows: number = 0;
  /** one character's width, and where the grid starts so it sits in the middle */
  advance = 0;
  offsetX = 0;
  offsetY = 0;
  /** the ink colour (the page's text colour), looked up now and then as the theme changes */
  ink = '';
  inkCheckedAt = 0;

  constructor(renderer: THREE.WebGLRenderer, { fontSize, fontFamily, charset, invert }: any = {}) {
    this.renderer = renderer;
    this.domElement = document.createElement('div');
    this.domElement.style.position = 'absolute';
    this.domElement.style.top = '0';
    this.domElement.style.left = '0';
    this.domElement.style.width = '100%';
    this.domElement.style.height = '100%';
    // follow the site theme: dark ink on the light background, cream on dark
    this.domElement.style.color = 'var(--foreground)';

    this.canvas = document.createElement('canvas');
    this.canvas.style.position = 'absolute';
    this.canvas.style.left = '0';
    this.canvas.style.top = '0';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.pointerEvents = 'none';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.domElement.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d') as CanvasRenderingContext2D;

    this.deg = 0;
    this.invert = invert ?? true;
    this.fit = fontSize === 'fit';
    this.fontSize = typeof fontSize === 'number' ? fontSize : 12;
    this.fontFamily = fontFamily ?? "Courier New, monospace";
    this.charset = charset ?? " .';:!+*($W&@#";

    this.onMouseMove = this.onMouseMove.bind(this);
    document.addEventListener('mousemove', this.onMouseMove);
  }

  setSize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.reset();

    this.center = { x: width / 2, y: height / 2 };
    this.mouse = { x: this.center.x, y: this.center.y };
  }

  onMouseMove(e: MouseEvent) {
    this.mouse = { x: (e.clientX * PX_RATIO), y: (e.clientY * PX_RATIO) };
  }

  reset() {
    // finer characters on narrower screens, where the width squeezes the words. Worked out
    // again on every resize: a size picked once, on a wide window, stayed big after the
    // window was narrowed, leaving only a handful of characters to make out each word
    if (this.fit) this.fontSize = Math.round(Math.min(12, Math.max(5, window.innerWidth / 110)));
    // sharp on a dense screen, but no more than 2x: it's repainted many times a second
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.round(this.width * dpr));
    this.canvas.height = Math.max(1, Math.round(this.height * dpr));
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = `${this.fontSize}px ${this.fontFamily}`;
    ctx.textBaseline = 'top';
    // as many characters as really fit, measured in the font itself
    this.advance = ctx.measureText('M').width || this.fontSize * 0.6;
    this.cols = Math.max(1, Math.floor(this.width / this.advance));
    this.rows = Math.max(1, Math.floor(this.height / this.fontSize));
    this.offsetX = (this.width - this.cols * this.advance) / 2;
    this.offsetY = (this.height - this.rows * this.fontSize) / 2;
    this.text = '';

    // WebGL draws exactly one pixel per character: the scene is only ever seen as this grid,
    // so drawing it any larger is wasted work (and a phone's screen is 3x)
    this.renderer.setSize(this.cols, this.rows, false);
    this.pixels = new Uint8Array(this.cols * this.rows * 4);
  }

  render(scene: THREE.Scene, camera: THREE.Camera) {
    this.renderer.render(scene, camera);
    // read back in the same task as the draw, so no preserved drawing buffer is needed
    const gl = this.renderer.getContext();
    const w = this.cols;
    const h = this.rows;
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, this.pixels);
    this.asciiify(this.pixels, w, h);
    this.hue();
  }

  asciiify(px: Uint8Array, w: number, h: number) {
    const last = this.charset.length - 1;
    const lines: string[] = [];
    // WebGL's rows run bottom to top
    for (let y = h - 1; y >= 0; y--) {
      let row = '';
      for (let x = 0; x < w; x++) {
        const i = (x + y * w) * 4;
        const a = px[i + 3];
        if (a === 0) {
          row += ' ';
          continue;
        }
        // the colours come back multiplied by their alpha: undo that, as a 2D canvas would
        const gray = Math.min((0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) / a, 1);
        let idx = Math.floor((1 - gray) * last);
        if (this.invert) idx = last - idx;
        row += this.charset[idx];
      }
      lines.push(row);
    }

    // the theme can change at any time: check the ink colour every second or so
    const now = performance.now();
    let inkChanged = false;
    if (!this.ink || now - this.inkCheckedAt > 1000) {
      this.inkCheckedAt = now;
      const ink = getComputedStyle(this.domElement).color;
      inkChanged = ink !== this.ink;
      this.ink = ink;
    }
    // only paint when the picture actually changed
    const str = lines.join('\n');
    if (str === this.text && !inkChanged) return;
    this.text = str;

    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.fillStyle = this.ink;
    ctx.font = `${this.fontSize}px ${this.fontFamily}`;
    ctx.textBaseline = 'top';
    for (let r = 0; r < lines.length; r++) {
      const row = lines[r];
      const y = this.offsetY + r * this.fontSize;
      // character by character, each in its own cell, so the grid holds in any font
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch !== ' ') ctx.fillText(ch, this.offsetX + c * this.advance, y);
      }
    }
  }

  hue() {
    const deg = (Math.atan2(this.mouse.y - this.center.y, this.mouse.x - this.center.x) * 180) / Math.PI;
    this.deg += (deg - this.deg) * 0.075;
    // a filter costs a whole extra pass, so skip it while it would do nothing
    // (always, on touch screens, where there's no cursor to follow)
    const value = Math.abs(this.deg) < 0.5 ? '' : `hue-rotate(${this.deg.toFixed(1)}deg)`;
    if (value !== this.filterValue) {
      this.filterValue = value;
      this.canvas.style.filter = value;
    }
  }

  dispose() {
    document.removeEventListener('mousemove', this.onMouseMove);
  }
}

class CanvasTxt {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  text: string;
  fontSize: number;
  fontFamily: string;
  color: string;
  font: string;
  /** when set, this image is drawn (tinted with `color`) instead of the text */
  image: HTMLCanvasElement | null = null;
  /** part of the image to draw, as fractions: [x, y, width, height] */
  crop: [number, number, number, number] = [0, 0, 1, 1];

  constructor(text: string, { fontSize = 200, fontFamily = 'Arial', color = 'white' }: any = {}) {
    this.canvas = document.createElement('canvas');
    this.context = this.canvas.getContext('2d') as CanvasRenderingContext2D;
    this.text = text;
    this.fontSize = fontSize;
    this.fontFamily = fontFamily;
    this.color = color;
    
    this.font = `600 ${this.fontSize}px ${this.fontFamily}`;
    this.resize();
  }
  
  resize() {
    if (this.image) {
      const [, , cw, ch] = this.crop;
      const w = 1400;
      const h = Math.round(w * ((this.image.height * ch) / (this.image.width * cw)));
      this.canvas.width = w + 80;
      this.canvas.height = h + 80;
      return;
    }
    this.context.font = this.font;
    const lines = this.text.split('\n');
    let maxWidth = 0;
    lines.forEach(line => {
      const metrics = this.context.measureText(line);
      if (metrics.width > maxWidth) {
        maxWidth = metrics.width;
      }
    });
    const metric = this.context.measureText('M');
    // Actual bounding box is more accurate for tight rendering
    const textHeight = metric.actualBoundingBoxAscent + metric.actualBoundingBoxDescent || this.fontSize;
    
    this.canvas.width = Math.max(1, Math.ceil(maxWidth) + 40);
    this.canvas.height = Math.max(1, textHeight * lines.length + (lines.length * this.fontSize * 0.2) + 40);
  }
  
  render() {
    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.image) {
      // draw the image, then paint it in a flat colour so it reads like the text
      this.context.globalCompositeOperation = 'source-over';
      const [cx, cy, cw, ch] = this.crop;
      const iw = this.image.width;
      const ih = this.image.height;
      this.context.drawImage(
        this.image,
        cx * iw, cy * ih, cw * iw, ch * ih,
        40, 40, this.canvas.width - 80, this.canvas.height - 80
      );
      this.context.globalCompositeOperation = 'source-in';
      this.context.fillStyle = this.color;
      this.context.fillRect(0, 0, this.canvas.width, this.canvas.height);
      this.context.globalCompositeOperation = 'source-over';
      return;
    }
    this.context.fillStyle = this.color;
    this.context.font = this.font;
    this.context.textAlign = 'center';
    this.context.textBaseline = 'middle';
    const lines = this.text.split('\n');
    const xPos = this.canvas.width / 2;
    // Calculate total height to center block vertically
    const metric = this.context.measureText('M');
    const lineHeight = metric.actualBoundingBoxAscent + metric.actualBoundingBoxDescent + (this.fontSize * 0.2) || this.fontSize * 1.2;
    const totalHeight = lineHeight * lines.length;
    const startY = (this.canvas.height - totalHeight) / 2 + (lineHeight / 2);
    
    lines.forEach((line, i) => {
      this.context.fillText(line, xPos, startY + (i * lineHeight));
    });
  }
  
  get texture() { return this.canvas; }
  getWidth() { return this.canvas.width; }
  getHeight() { return this.canvas.height; }
}

class CanvAscii {
  textString: string;
  asciiFontSize: number | 'fit';
  textFontSize: number;
  textColor: string;
  planeBaseHeight: number;
  container: HTMLElement;
  width: number;
  height: number;
  enableWaves: boolean;
  camera: THREE.PerspectiveCamera;
  scene: THREE.Scene;
  mouse: { x: number; y: number };
  renderer!: THREE.WebGLRenderer;
  filter!: AsciiFilter;
  textCanvas!: CanvasTxt;
  texture!: THREE.CanvasTexture;
  geometry!: THREE.PlaneGeometry;
  material!: THREE.ShaderMaterial;
  mesh!: THREE.Mesh;
  animationFrameId: number = 0;
  // only drawn while on screen and not faded out
  onScreen = true;
  observer?: IntersectionObserver;
  // touch screens draw the characters at 30 frames a second: it reads the same, at half the cost
  frameGap = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches ? 1000 / 30 - 2 : 0;
  lastDraw = 0;

  constructor({ text, asciiFontSize, textFontSize, textColor, planeBaseHeight, containerElem, width, height, enableWaves }: any) {
    this.textString = text;
    this.asciiFontSize = asciiFontSize;
    this.textFontSize = textFontSize;
    this.textColor = textColor;
    this.planeBaseHeight = planeBaseHeight;
    this.container = containerElem;
    this.width = width;
    this.height = height;
    this.enableWaves = enableWaves;
    
    this.camera = new THREE.PerspectiveCamera(45, this.width / this.height, 1, 1000);
    this.camera.position.z = 30;
    this.scene = new THREE.Scene();
    this.mouse = { x: this.width / 2, y: this.height / 2 };
    this.onMouseMove = this.onMouseMove.bind(this);
    this.init();
  }
  
  async init() {
    // the render is only ever shrunk down to a grid of characters, so one pixel per CSS pixel
    // and no antialiasing look the same and cost a fraction (a phone's screen is 3x)
    this.renderer = new THREE.WebGLRenderer({ 
      antialias: false, 
      alpha: true,
      powerPreference: 'low-power'
    });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(this.width, this.height);
    
    this.filter = new AsciiFilter(this.renderer, {
      fontFamily: '"Share Tech Mono", Courier New, monospace',
      fontSize: this.asciiFontSize,
      invert: true
    });
    // CRITICAL: Initialize the grid size so it doesn't default to 300x150
    this.filter.setSize(this.width, this.height);
    
    this.container.appendChild(this.filter.domElement);
    
    // We already load Share Tech Mono in Next.js layout, so we don't strictly need document.fonts.load fallback here
    
    this.setMesh();
    this.animate();
  }
  
  setText(newText: string) {
    this.textString = newText;
    if (this.textCanvas) {
      this.textCanvas.text = newText;
      this.refresh();
    }
  }

  setImage(image: HTMLCanvasElement | null, crop: [number, number, number, number] = [0, 0, 1, 1]) {
    if (this.textCanvas) {
      this.textCanvas.image = image;
      this.textCanvas.crop = crop;
      this.refresh();
    }
  }

  refresh() {
    if (this.textCanvas) {
      this.textCanvas.resize();
      this.textCanvas.render();
      
      // Fix WebGL texture bounds overflow by recreating the texture entirely on size change
      if (this.texture) this.texture.dispose();
      this.texture = new THREE.CanvasTexture(this.textCanvas.texture);
      // shrunk to a few pixels per letter: mipmaps average it out instead of flickering
      this.texture.minFilter = THREE.LinearMipmapLinearFilter;
      
      if (this.material) {
        this.material.uniforms.uTexture.value = this.texture;
      }
      
      this.fitPlane();
    }
  }

  /** sizes the word's plane to fill its box (with room to tilt), whatever shape the box is */
  fitPlane() {
    if (!this.textCanvas) return;
    // inside the camera's view (FOV 45, z=30)
    const textAspect = this.textCanvas.getWidth() / this.textCanvas.getHeight();
    const vHeight = 2 * Math.tan((45 / 2) * Math.PI / 180) * 30; // ~24.85
    const vWidth = vHeight * (this.width / this.height);
    let planeW = vWidth * FILL;
    let planeH = planeW / textAspect;
    if (planeH > vHeight * 0.8) {
      planeH = vHeight * 0.8;
      planeW = planeH * textAspect;
    }
    if (this.geometry) this.geometry.dispose();
    this.geometry = new THREE.PlaneGeometry(planeW, planeH, 36, 36);
    if (this.mesh) this.mesh.geometry = this.geometry;
  }

  setMesh() {
    this.textCanvas = new CanvasTxt(this.textString, {
      fontSize: this.textFontSize,
      fontFamily: '"Share Tech Mono", Courier New, monospace',
      color: this.textColor
    });
    this.textCanvas.render();
    
    this.texture = new THREE.CanvasTexture(this.textCanvas.texture);
    // shrunk to a few pixels per letter: mipmaps average it out instead of flickering
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    
    const textAspect = this.textCanvas.getWidth() / this.textCanvas.getHeight();
    const vHeight = 2 * Math.tan((45 / 2) * Math.PI / 180) * 30;
    const vWidth = vHeight * (this.width / this.height);
    
    let planeW = vWidth * FILL;
    let planeH = planeW / textAspect;
    if (planeH > vHeight * 0.8) {
       planeH = vHeight * 0.8;
       planeW = planeH * textAspect;
    }
    
    this.geometry = new THREE.PlaneGeometry(planeW, planeH, 36, 36);
    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        mouse: { value: 1.0 },
        uTexture: { value: this.texture },
        uEnableWaves: { value: this.enableWaves ? 1.0 : 0.0 }
      }
    });
    
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.scene.add(this.mesh);
  }
  
  setSize(w: number, h: number) {
    this.width = w;
    this.height = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.filter.setSize(w, h);
    // the box changed shape: the word is fitted to it again, or it ran off a narrowed box
    if (this.mesh) this.fitPlane();
    // and it faces straight ahead again: a cursor spot kept from the old size lay far outside
    // the new box, and tipped the word steeply away
    this.mouse = { x: w / 2, y: h / 2 };
  }
  
  onMouseMove(evt: any) {
    const e = evt.touches ? evt.touches[0] : evt;
    if (!this.container) return;
    const bounds = this.container.getBoundingClientRect();
    
    let mx = e.clientX - bounds.left;
    let my = e.clientY - bounds.top;
    
    // Clamp to prevent wild over-rotation when mouse leaves the element
    mx = Math.max(0, Math.min(this.width, mx));
    my = Math.max(0, Math.min(this.height, my));
    
    this.mouse = { x: mx, y: my };
  }
  
  animate() {
    this.observer = new IntersectionObserver(([entry]) => {
      this.onScreen = entry.isIntersecting;
    });
    this.observer.observe(this.container);
    const frame = (now = performance.now()) => {
      this.animationFrameId = requestAnimationFrame(frame);
      if (!this.onScreen) return;
      if (now - this.lastDraw < this.frameGap) return;
      // faded out or hidden (by the home journey): nothing to see, so nothing to draw
      if (this.container.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) === false) return;
      this.lastDraw = now;
      this.render();
    };
    frame();
  }
  
  render() {
    const time = new Date().getTime() * 0.001;
    if (this.mesh) {
      (this.mesh.material as THREE.ShaderMaterial).uniforms.uTime.value = Math.sin(time);
      this.updateRotation();
    }
    this.filter.render(this.scene, this.camera);
  }
  
  updateRotation() {
    // a gentle tilt: tipped further, the near edge swung out past the box and was cut off
    const x = Math.map(this.mouse.y, 0, this.height, TILT, -TILT);
    const y = Math.map(this.mouse.x, 0, this.width, -TILT, TILT);
    if(this.mesh) {
      this.mesh.rotation.x += (x - this.mesh.rotation.x) * 0.05;
      this.mesh.rotation.y += (y - this.mesh.rotation.y) * 0.05;
    }
  }
  
  dispose() {
    cancelAnimationFrame(this.animationFrameId);
    this.observer?.disconnect();
    this.filter.dispose();
    if (this.geometry) this.geometry.dispose();
    if (this.material) this.material.dispose();
    if (this.texture) this.texture.dispose();
    // let the WebGL context go: browsers allow only a handful at once (Safari especially), and
    // the home page mounts and unmounts these as it scrolls
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.forceContextLoss();
    }
  }
}

export interface ASCIITextProps {
  text?: string;
  /** a size in pixels, or 'fit' to follow the screen's width */
  asciiFontSize?: number | 'fit';
  textFontSize?: number;
  textColor?: string;
  planeBaseHeight?: number;
  enableWaves?: boolean;
  /** draw this image (e.g. a logo SVG) instead of the text */
  imageSrc?: string;
  /** part of the image to draw, as fractions: [x, y, width, height] */
  imageCrop?: [number, number, number, number];
}

export default function ASCIIText({
  text = 'hey!',
  asciiFontSize = 8,
  textFontSize = 200,
  textColor = '#ffffff',
  planeBaseHeight = 8,
  enableWaves = true,
  imageSrc,
  imageCrop
}: ASCIITextProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<CanvAscii | null>(null);
  
  useEffect(() => {
    // Explicit return if SSR or no container
    if (typeof window === 'undefined' || !containerRef.current) return;
    
    // Polyfill Math.map if needed by updateRotation
    if (!(Math as any).map) {
      (Math as any).map = function (val: number, in_min: number, in_max: number, out_min: number, out_max: number) {
        return (val - in_min) * (out_max - out_min) / (in_max - in_min) + out_min;
      };
    }

    const container = containerRef.current;
    
    // Wait for the container to actually have dimensions before initializing WebGL
    let { width, height } = container.getBoundingClientRect();
    if (width === 0 || height === 0) {
      width = window.innerWidth;
      height = window.innerHeight;
    }
    
    // Prevent double instantiations in Strict Mode
    if (instanceRef.current) {
      instanceRef.current.dispose();
      while (container.firstChild) {
        container.removeChild(container.firstChild);
      }
    }
    
    instanceRef.current = new CanvAscii({
      text, 
      asciiFontSize, 
      textFontSize, 
      textColor, 
      planeBaseHeight,
      containerElem: container,
      width: width,
      height: height,
      enableWaves
    });
    
    // follows the container itself, not the window: on a phone the window resizes every
    // time the address bar slides in or out, and this box doesn't
    let lastW = width;
    let lastH = height;
    const resizer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (!width || !height || (width === lastW && height === lastH)) return;
      lastW = width;
      lastH = height;
      instanceRef.current?.setSize(width, height);
    });
    resizer.observe(container);
    
    const handleMouseMove = (e: MouseEvent) => {
      if (instanceRef.current) instanceRef.current.onMouseMove(e);
    };
    
    // Fix: passive listeners are better for performance
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    
    return () => {
      resizer.disconnect();
      window.removeEventListener('mousemove', handleMouseMove);
      if (instanceRef.current) {
        instanceRef.current.dispose();
        instanceRef.current = null;
      }
      if (container) {
         while(container.firstChild) {
            container.removeChild(container.firstChild);
         }
      }
    };
  }, []); // Re-run only on mount and unmount

  // Swap in an image (e.g. the logo) once it has loaded
  useEffect(() => {
    if (!imageSrc) {
      instanceRef.current?.setImage(null);
      return;
    }
    let cancelled = false;
    const img = new Image();
    const [cx = 0, cy = 0, cw = 1, ch = 1] = imageCrop ?? [];
    img.onload = () => {
      if (cancelled) return;
      // Rasterise the whole image first: browsers crop SVGs unreliably when
      // asked to draw only part of one.
      const raster = document.createElement('canvas');
      raster.width = 2400;
      raster.height = Math.round(2400 * (img.naturalHeight / img.naturalWidth || 1));
      raster.getContext('2d')?.drawImage(img, 0, 0, raster.width, raster.height);
      instanceRef.current?.setImage(raster, [cx, cy, cw, ch]);
    };
    img.src = imageSrc;
    return () => {
      cancelled = true;
    };
  }, [imageSrc, imageCrop]);

  // React to text prop changes without remounting the entire ThreeJS scene
  useEffect(() => {
    if (instanceRef.current) {
       instanceRef.current.setText(text);
    }
  }, [text]);
  
  return (
    <div ref={containerRef} style={{ width: '100%', height: '100%', position: 'relative', overflow: 'hidden', background: 'transparent' }} />
  );
}
