/**
 * Slide transitions: how the projector (and the Layar Tayang monitor) goes
 * from one slide to the next. Black and Kosongkan always switch at once.
 */
export const TRANSITION_KINDS = [
  "none",
  "blend",
  "wipe",
  "push",
  "cover",
  "reveal",
  "iris",
] as const;
export type TransitionKind = (typeof TRANSITION_KINDS)[number];
export const TRANSITION_DIRECTIONS = ["left", "right", "up", "down"] as const;
export type TransitionDirection = (typeof TRANSITION_DIRECTIONS)[number];
export type SlideTransition = {
  kind: TransitionKind;
  /** Wipe, Push, Cover, Reveal: the way the movement goes. */
  direction: TransitionDirection;
  /** Wipe: a soft edge instead of a sharp line. */
  softEdges: boolean;
  /** Iris: "out" opens from the centre, "in" closes towards it. */
  iris: "out" | "in";
  /** Length in milliseconds. */
  ms: number;
};
export const TRANSITION_MIN_MS = 100;
export const TRANSITION_MAX_MS = 3000;
export const DEFAULT_TRANSITION: SlideTransition = {
  kind: "blend",
  direction: "left",
  softEdges: true,
  iris: "out",
  ms: 500,
};
/** Names as in other worship software, with a short Indonesian hint. */
export const TRANSITION_LABELS: Record<
  TransitionKind,
  { name: string; hint: string }
> = {
  none: { name: "None", hint: "langsung (cut)" },
  blend: { name: "Blend", hint: "memudar halus" },
  wipe: { name: "Wipe", hint: "menyapu" },
  push: { name: "Push", hint: "mendorong keluar" },
  cover: { name: "Cover", hint: "menutupi" },
  reveal: { name: "Reveal", hint: "membuka" },
  iris: { name: "Iris", hint: "lingkaran" },
};
export const DIRECTION_LABELS: Record<TransitionDirection, string> = {
  left: "Ke kiri",
  right: "Ke kanan",
  up: "Ke atas",
  down: "Ke bawah",
};
/** Which choices matter for an effect (the others are kept, not shown). */
export const usesDirection = (kind: TransitionKind) =>
  kind === "wipe" || kind === "push" || kind === "cover" || kind === "reveal";
const KEYS = ["kind", "direction", "softEdges", "iris", "ms"];
export function validTransition(v: unknown): v is SlideTransition {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const x = v as Record<string, unknown>;
  return (
    Object.keys(x).every((key) => KEYS.includes(key)) &&
    TRANSITION_KINDS.includes(x.kind as TransitionKind) &&
    TRANSITION_DIRECTIONS.includes(x.direction as TransitionDirection) &&
    typeof x.softEdges === "boolean" &&
    (x.iris === "out" || x.iris === "in") &&
    Number.isInteger(x.ms) &&
    (x.ms as number) >= TRANSITION_MIN_MS &&
    (x.ms as number) <= TRANSITION_MAX_MS
  );
}
/** Old preferences have no transition: they get the default. */
export const transitionOf = (v: unknown): SlideTransition =>
  validTransition(v) ? v : DEFAULT_TRANSITION;

/**
 * How one transition is played with two layers: the old slide (a still copy)
 * and the new slide (the live one). Each gets keyframes; `oldOnTop` puts the
 * old slide above the new one (it leaves, showing the new one underneath).
 */
export type TransitionPlan = {
  oldOnTop: boolean;
  old?: Keyframe[];
  next?: Keyframe[];
  /** Styles held on the new slide while it plays (a soft wipe's mask). */
  nextStyle?: Record<string, string>;
  easing: string;
};
const ENTER: Record<TransitionDirection, string> = {
  left: "translateX(100%)",
  right: "translateX(-100%)",
  up: "translateY(100%)",
  down: "translateY(-100%)",
};
const EXIT: Record<TransitionDirection, string> = {
  left: "translateX(-100%)",
  right: "translateX(100%)",
  up: "translateY(-100%)",
  down: "translateY(100%)",
};
/** A sharp wipe: the new slide is uncovered from the side it moves away from. */
const WIPE_FROM: Record<TransitionDirection, string> = {
  right: "inset(0 100% 0 0)",
  left: "inset(0 0 0 100%)",
  down: "inset(0 0 100% 0)",
  up: "inset(100% 0 0 0)",
};
/**
 * A soft wipe: a mask 2.2 times the slide, opaque on one side with a soft band
 * in the middle, slides across. At the start only its clear end covers the
 * slide, at the end only its opaque end.
 */
const SOFT: Record<
  TransitionDirection,
  { gradient: string; size: string; from: string; to: string }
> = {
  right: {
    gradient: "linear-gradient(to right, #000 46%, transparent 54%)",
    size: "220% 100%",
    from: "100% 0%",
    to: "0% 0%",
  },
  left: {
    gradient: "linear-gradient(to left, #000 46%, transparent 54%)",
    size: "220% 100%",
    from: "0% 0%",
    to: "100% 0%",
  },
  down: {
    gradient: "linear-gradient(to bottom, #000 46%, transparent 54%)",
    size: "100% 220%",
    from: "0% 100%",
    to: "0% 0%",
  },
  up: {
    gradient: "linear-gradient(to top, #000 46%, transparent 54%)",
    size: "100% 220%",
    from: "0% 0%",
    to: "0% 100%",
  },
};
/** A circle this large (percent of the slide's diagonal / √2) covers 16:9. */
const IRIS_OPEN = "circle(72% at 50% 50%)",
  IRIS_SHUT = "circle(0% at 50% 50%)";
const MOVE = "cubic-bezier(0.45, 0, 0.2, 1)";
export function transitionPlan(t: SlideTransition): TransitionPlan | null {
  const d = t.direction;
  switch (t.kind) {
    case "none":
      return null;
    case "blend":
      return {
        oldOnTop: true,
        old: [{ opacity: 1 }, { opacity: 0 }],
        easing: "ease-in-out",
      };
    case "wipe":
      if (t.softEdges) {
        const s = SOFT[d];
        return {
          oldOnTop: false,
          next: [
            { maskPosition: s.from, webkitMaskPosition: s.from },
            { maskPosition: s.to, webkitMaskPosition: s.to },
          ] as Keyframe[],
          nextStyle: {
            "mask-image": s.gradient,
            "-webkit-mask-image": s.gradient,
            "mask-size": s.size,
            "-webkit-mask-size": s.size,
            "mask-repeat": "no-repeat",
            "-webkit-mask-repeat": "no-repeat",
            "mask-position": s.to,
            "-webkit-mask-position": s.to,
          },
          easing: "ease-in-out",
        };
      }
      return {
        oldOnTop: false,
        next: [{ clipPath: WIPE_FROM[d] }, { clipPath: "inset(0 0 0 0)" }],
        easing: "ease-in-out",
      };
    case "push":
      return {
        oldOnTop: false,
        old: [{ transform: "none" }, { transform: EXIT[d] }],
        next: [{ transform: ENTER[d] }, { transform: "none" }],
        easing: MOVE,
      };
    case "cover":
      return {
        oldOnTop: false,
        next: [{ transform: ENTER[d] }, { transform: "none" }],
        easing: MOVE,
      };
    case "reveal":
      return {
        oldOnTop: true,
        old: [{ transform: "none" }, { transform: EXIT[d] }],
        easing: MOVE,
      };
    case "iris":
      return t.iris === "out"
        ? {
            oldOnTop: false,
            next: [{ clipPath: IRIS_SHUT }, { clipPath: IRIS_OPEN }],
            easing: "ease-in-out",
          }
        : {
            oldOnTop: true,
            old: [{ clipPath: IRIS_OPEN }, { clipPath: IRIS_SHUT }],
            easing: "ease-in-out",
          };
  }
}
/** The operator's laptop asks for less motion (macOS/Windows setting). */
export function reducedMotion() {
  return (
    typeof matchMedia === "function" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
