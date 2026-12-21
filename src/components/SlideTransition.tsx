import { Component, createRef, type ReactNode } from "react";
import {
  reducedMotion,
  transitionPlan,
  type SlideTransition,
} from "../presentation/transitions";

const COPIED_STYLES = [
  "position",
  "left",
  "top",
  "right",
  "bottom",
  "width",
  "height",
  "object-fit",
  "object-position",
  "transform",
  "filter",
  "opacity",
  "display",
  "visibility",
];
/**
 * A still copy of the slide on screen, made just before the next slide is
 * drawn. Videos (and canvases) become a picture of their current frame, so
 * the copy never loads or plays anything. Its text is drawn by CSS, not kept
 * as text, so the page (and screen readers) only read the live slide.
 */
export function stillCopy(source: HTMLElement): HTMLElement {
  const copy = source.cloneNode(true) as HTMLElement,
    from = source.querySelectorAll("video, canvas"),
    to = copy.querySelectorAll("video, canvas");
  from.forEach((element, i) => {
    const target = to[i] as HTMLElement | undefined;
    if (!target) return;
    if (target instanceof HTMLVideoElement) {
      // The copy must never load or sound: drop its source at once.
      target.removeAttribute("src");
      target.removeAttribute("autoplay");
      target.querySelectorAll("source").forEach((s) => s.remove());
      try {
        target.load();
      } catch {
        /* nothing to stop */
      }
    }
    const still = document.createElement("canvas");
    still.className = element.className;
    still.style.cssText = (element as HTMLElement).style.cssText;
    const style = getComputedStyle(element);
    for (const name of COPIED_STYLES)
      still.style.setProperty(name, style.getPropertyValue(name));
    try {
      const width =
          element instanceof HTMLVideoElement
            ? element.videoWidth
            : (element as HTMLCanvasElement).width,
        height =
          element instanceof HTMLVideoElement
            ? element.videoHeight
            : (element as HTMLCanvasElement).height;
      if (width && height) {
        still.width = width;
        still.height = height;
        still
          .getContext("2d")
          ?.drawImage(element as CanvasImageSource, 0, 0, width, height);
      }
    } catch {
      /* a frame that cannot be read stays empty for this short moment */
    }
    target.replaceWith(still);
  });
  for (const element of [copy, ...copy.querySelectorAll("*")]) {
    element.removeAttribute("id");
    element.removeAttribute("data-testid");
    element.removeAttribute("aria-live");
    element.removeAttribute("role");
  }
  const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT),
    texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  for (const text of texts) {
    if (!text.data) continue;
    const span = document.createElement("span");
    span.className = "ghost-text";
    span.dataset.text = text.data;
    text.replaceWith(span);
  }
  return copy;
}

type Props = {
  /** Changes when another slide is shown. */
  frameKey: string;
  /** The slide shows text/pictures (not Black or Kosongkan). */
  normal: boolean;
  transition?: SlideTransition;
  children: ReactNode;
};
/**
 * Holds the slide drawn on screen in a layer. When the slide changes, a still
 * copy of the old slide is put next to it and both are animated with the
 * chosen transition; the copy is removed when it ends. Nothing here delays or
 * changes what the slide reports as rendered.
 */
export class SlideTransitionLayer extends Component<Props> {
  private layer = createRef<HTMLDivElement>();
  private old = createRef<HTMLDivElement>();
  private running: Animation[] = [];
  private held: string[] = [];
  private run = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  getSnapshotBeforeUpdate(previous: Props): HTMLElement | null {
    const t = this.props.transition;
    if (
      !t ||
      t.kind === "none" ||
      !previous.frameKey ||
      previous.frameKey === this.props.frameKey ||
      !previous.normal ||
      !this.props.normal ||
      reducedMotion() ||
      !this.layer.current ||
      typeof this.layer.current.animate !== "function"
    )
      return null;
    return stillCopy(this.layer.current);
  }
  componentDidUpdate(previous: Props, _: unknown, still: HTMLElement | null) {
    if (still) this.play(still);
    else if (previous.frameKey !== this.props.frameKey || !this.props.normal)
      this.stop();
  }
  componentWillUnmount() {
    this.stop();
  }
  private play(still: HTMLElement) {
    this.stop();
    const t = this.props.transition,
      plan = t && transitionPlan(t),
      layer = this.layer.current,
      old = this.old.current;
    if (!t || !plan || !layer || !old) return;
    const run = ++this.run,
      timing: KeyframeAnimationOptions = {
        duration: t.ms,
        easing: plan.easing,
        fill: "both",
      };
    old.replaceChildren(still);
    old.dataset.active = plan.oldOnTop ? "top" : "under";
    for (const [name, value] of Object.entries(plan.nextStyle ?? {})) {
      layer.style.setProperty(name, value);
      this.held.push(name);
    }
    try {
      if (plan.old) this.running.push(old.animate(plan.old, timing));
      if (plan.next) this.running.push(layer.animate(plan.next, timing));
    } catch {
      this.stop();
      return;
    }
    const done = () => {
      if (run === this.run) this.stop();
    };
    void Promise.all(this.running.map((a) => a.finished)).then(done, done);
    // A hidden window may not run animations: never leave the copy behind.
    this.timer = setTimeout(done, t.ms + 400);
  }
  private stop() {
    this.run++;
    clearTimeout(this.timer);
    for (const animation of this.running) animation.cancel();
    this.running = [];
    const layer = this.layer.current,
      old = this.old.current;
    for (const name of this.held) layer?.style.removeProperty(name);
    this.held = [];
    if (old) {
      old.replaceChildren();
      delete old.dataset.active;
    }
  }
  render() {
    return (
      <>
        <div className="slide-layer" ref={this.layer}>
          {this.props.children}
        </div>
        <div className="slide-old" ref={this.old} aria-hidden="true" />
      </>
    );
  }
}
