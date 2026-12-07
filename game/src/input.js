// Sunset Strikers — controls: keyboard plus mouse, with edge detection.
// The loop asks `held()` every frame for movement and `hit()` once per
// frame for one-shot actions (pass, switch, pause); `letGo()` catches the
// release of Space so a charged shot fires exactly when the key comes up.
const BINDINGS = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  shoot: ['Space'],
  pass: ['KeyX', 'KeyK'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  switch: ['Tab'],
  pause: ['KeyP', 'Escape'],
  confirm: ['Enter'],
  restart: ['KeyR'],
  mute: ['KeyM'],
};

export class Controls {
  constructor(canvas) {
    this.downKeys = new Set();
    this.hitKeys = new Set();
    this.releasedKeys = new Set();
    this.pointer = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };
    this.chargeTime = 0; // seconds Space has been held down
    this._shootWasHeld = false;

    window.addEventListener('keydown', (e) => {
      // Tab would move focus and Space would scroll: keep both in the game.
      if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (!e.repeat) this.hitKeys.add(e.code);
      this.downKeys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.downKeys.delete(e.code);
      this.releasedKeys.add(e.code);
    });
    window.addEventListener('blur', () => this.downKeys.clear());
    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.pointer.x = (e.clientX - r.left) * (canvas.width / r.width);
      this.pointer.y = (e.clientY - r.top) * (canvas.height / r.height);
    });
    canvas.addEventListener('pointerdown', (e) => {
      const r = canvas.getBoundingClientRect();
      this.pointer.clickX = (e.clientX - r.left) * (canvas.width / r.width);
      this.pointer.clickY = (e.clientY - r.top) * (canvas.height / r.height);
      this.pointer.clicked = true;
    });
  }

  held(action) {
    return BINDINGS[action].some((c) => this.downKeys.has(c));
  }
  hit(action) {
    return BINDINGS[action].some((c) => this.hitKeys.has(c));
  }
  letGo(action) {
    return BINDINGS[action].some((c) => this.releasedKeys.has(c));
  }

  // Normalised movement stick from WASD / arrow keys; diagonals stay at
  // full speed instead of going ~41% faster.
  stick() {
    let x = (this.held('right') ? 1 : 0) - (this.held('left') ? 1 : 0);
    let y = (this.held('down') ? 1 : 0) - (this.held('up') ? 1 : 0);
    if (x !== 0 && y !== 0) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    return { x, y };
  }

  // Track how long Space is held so a shot can be charged, then released.
  tickShoot(dt) {
    const held = this.held('shoot');
    if (held) this.chargeTime += dt;
    else if (this._shootWasHeld) this.chargeTime = 0;
    this._shootWasHeld = held;
  }

  // Called at the end of every frame: edges live for exactly one frame.
  clearEdges() {
    this.hitKeys.clear();
    this.releasedKeys.clear();
    this.pointer.clicked = false;
  }
}
