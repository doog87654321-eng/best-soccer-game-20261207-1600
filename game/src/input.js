// Keyboard and mouse state for Sunset Strikers.
// Tracks held keys, edge-triggered presses, and pointer clicks on the canvas.
const GAME_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyX', 'Space',
  'ShiftLeft', 'ShiftRight', 'Tab', 'KeyP', 'KeyR', 'Enter',
]);

export class InputTracker {
  constructor(canvas) {
    this.canvas = canvas;
    this.down = new Set();
    this.pressed = new Set();
    this.mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };
    this._onKeyDown = (event) => {
      if (GAME_KEYS.has(event.code)) event.preventDefault();
      if (!event.repeat) this.pressed.add(event.code);
      this.down.add(event.code);
    };
    this._onKeyUp = (event) => {
      this.down.delete(event.code);
    };
    this._onBlur = () => {
      this.down.clear();
    };
    this._onMouseMove = (event) => {
      const rect = this.canvas.getBoundingClientRect();
      const scaleX = this.canvas.width / rect.width;
      const scaleY = this.canvas.height / rect.height;
      this.mouse.x = (event.clientX - rect.left) * scaleX;
      this.mouse.y = (event.clientY - rect.top) * scaleY;
    };
    this._onMouseDown = (event) => {
      this._onMouseMove(event);
      this.mouse.clicked = true;
      this.mouse.clickX = this.mouse.x;
      this.mouse.clickY = this.mouse.y;
    };
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    this.canvas.addEventListener('mousemove', this._onMouseMove);
    this.canvas.addEventListener('mousedown', this._onMouseDown);
  }

  isDown(code) {
    return this.down.has(code);
  }

  // True once for the frame in which the key went down.
  wasPressed(code) {
    return this.pressed.has(code);
  }

  // Movement axes from WASD or the arrow keys. Returns {x, y} in -1..1.
  moveAxes() {
    let x = 0;
    let y = 0;
    if (this.down.has('ArrowLeft') || this.down.has('KeyA')) x -= 1;
    if (this.down.has('ArrowRight') || this.down.has('KeyD')) x += 1;
    if (this.down.has('ArrowUp') || this.down.has('KeyW')) y -= 1;
    if (this.down.has('ArrowDown') || this.down.has('KeyS')) y += 1;
    if (x !== 0 && y !== 0) {
      const inv = 1 / Math.hypot(x, y);
      x *= inv;
      y *= inv;
    }
    return { x, y };
  }

  // -1 while aiming at the top corner, +1 at the bottom corner, else 0.
  aimDirection() {
    if (this.down.has('ArrowUp') || this.down.has('KeyW')) return -1;
    if (this.down.has('ArrowDown') || this.down.has('KeyS')) return 1;
    return 0;
  }

  isSprinting() {
    return this.down.has('ShiftLeft') || this.down.has('ShiftRight');
  }

  // Consume the click so each click is handled once.
  takeClick() {
    if (!this.mouse.clicked) return null;
    this.mouse.clicked = false;
    return { x: this.mouse.clickX, y: this.mouse.clickY };
  }

  // Call at the end of every frame: edge presses live for one frame only.
  endFrame() {
    this.pressed.clear();
  }
}
