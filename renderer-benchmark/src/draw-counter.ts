const DRAW_METHODS = [
  "drawArrays",
  "drawElements",
  "drawArraysInstanced",
  "drawElementsInstanced",
];

export function instrumentDrawCalls(context: WebGL2RenderingContext): {
  reset(): void;
  count(): number;
  triangles(): number;
} {
  let drawCalls = 0;
  let triangles = 0;
  const methods = context as unknown as Record<string, (...args: unknown[]) => unknown>;

  for (const name of DRAW_METHODS) {
    const original = methods[name]?.bind(context);
    if (!original) continue;
    Object.defineProperty(context, name, {
      configurable: true,
      value: (...args: unknown[]) => {
        drawCalls += 1;
        const mode = args[0] as number;
        const count = (name.includes("Elements") ? args[1] : args[2]) as number;
        const instances = name.endsWith("Instanced")
          ? args[name.includes("Elements") ? 4 : 3] as number
          : 1;
        if (mode === context.TRIANGLES) {
          triangles += Math.floor(count / 3) * instances;
        } else if (mode === context.TRIANGLE_STRIP || mode === context.TRIANGLE_FAN) {
          triangles += Math.max(0, count - 2) * instances;
        }
        return original(...args);
      },
    });
  }

  return {
    reset() {
      drawCalls = 0;
      triangles = 0;
    },
    count() {
      return drawCalls;
    },
    triangles() {
      return triangles;
    },
  };
}
