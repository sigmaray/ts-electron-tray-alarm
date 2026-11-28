export interface WindowBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function centeredWindowBounds(workArea: WindowBounds, desired: { width: number; height: number }): WindowBounds {
  const width = Math.max(1, Math.min(desired.width, workArea.width));
  const height = Math.max(1, Math.min(desired.height, workArea.height));
  return {
    x: workArea.x + Math.floor((workArea.width - width) / 2),
    y: workArea.y + Math.floor((workArea.height - height) / 2),
    width,
    height,
  };
}
