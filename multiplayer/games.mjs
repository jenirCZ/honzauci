const field = { width: 720, height: 420 };
const speed = 160;
const rows = 4;
const columns = 8;
export const roomCapacity = rows * columns;

function clamp(value, max) {
  return Math.min(max - 14, Math.max(14, value));
}

const arena = {
  field,
  spawn(slot) {
    return {
      x: (slot % columns + 0.5) * field.width / columns,
      y: (Math.floor(slot / columns) + 0.5) * field.height / rows,
    };
  },
  step(position, dx, dy, dt) {
    const x = clamp(position.x + dx * speed * dt, field.width);
    const y = clamp(position.y + dy * speed * dt, field.height);
    const changed = position.x !== x || position.y !== y;
    position.x = x;
    position.y = y;
    return changed;
  },
  snapshot(position) {
    return { x: Math.round(position.x), y: Math.round(position.y) };
  },
};

const lobby = {
  field: null,
  spawn: () => ({}),
  step: () => false,
  snapshot: () => ({}),
};

export const games = new Map([
  ['arena', arena],
  ['lobby', lobby],
]);
