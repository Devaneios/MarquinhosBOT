import { Rectangle, type Container } from 'pixi.js';

type Point = { x: number; y: number };
type Gesture = {
  start?: (at: Point) => void;
  move: (at: Point, from: Point) => void;
  end: (at: Point, from: Point, dragged: boolean, cancel: boolean) => void;
};
/** One captured pointer per table. Coordinates stay in felt units at every canvas size. */
export function gestures(canvas: HTMLCanvasElement, root: Container) {
  let held:
    { id: number; from: Point; gesture: Gesture; dragged: boolean } | undefined;
  function local(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    return root.toLocal({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  }
  function move(e: PointerEvent) {
    if (!held || held.id !== e.pointerId) return;
    const at = local(e),
      { from } = held;
    if (Math.hypot(at.x - from.x, at.y - from.y) > 8) held.dragged = true;
    if (held.dragged) held.gesture.move(at, from);
  }
  function finish(e: PointerEvent) {
    if (!held || held.id !== e.pointerId) return;
    if (e.type === 'pointerup') move(e);
    const { gesture, from, dragged } = held;
    held = undefined;
    gesture.end(local(e), from, dragged, e.type !== 'pointerup');
  }
  canvas.addEventListener('pointermove', move);
  for (const event of [
    'pointerup',
    'pointercancel',
    'lostpointercapture',
  ] as const)
    canvas.addEventListener(event, finish);
  return {
    get busy() {
      return !!held;
    },
    bind(node: Container, width: number, height: number, gesture: Gesture) {
      node.hitArea = new Rectangle(-width / 2, -height / 2, width, height);
      node.eventMode = 'static';
      node.cursor = 'grab';
      node.on('pointerdown', (e) => {
        if (held || !e.isPrimary || e.button !== 0) return;
        canvas.setPointerCapture(e.pointerId);
        const from = e.getLocalPosition(root);
        held = { from, id: e.pointerId, gesture, dragged: false };
        gesture.start?.(from);
      });
    },
    destroy() {
      canvas.removeEventListener('pointermove', move);
      for (const event of [
        'pointerup',
        'pointercancel',
        'lostpointercapture',
      ] as const)
        canvas.removeEventListener(event, finish);
    },
  };
}
