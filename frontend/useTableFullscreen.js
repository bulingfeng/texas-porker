import { useCallback, useLayoutEffect, useRef, useState } from "react";

const narrow = "(max-width: 760px)";
const current = () => document.fullscreenElement ?? document.webkitFullscreenElement;
const exitMethod = () => document.exitFullscreen ?? document.webkitExitFullscreen;

function release(element) {
  if (current() !== element) return;
  try {
    Promise.resolve(exitMethod()?.call(document)).catch(() => {});
  } catch {
    // The browser may already have exited when the element was removed.
  }
}

export function useTableFullscreen(active) {
  const ref = useRef(null);
  const click = useRef(null);
  const owner = useRef(null);
  const [mode, setMode] = useState("normal");
  const [mobile, setMobile] = useState(() => window.matchMedia(narrow).matches);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!active || !element) {
      setMode("normal");
      return;
    }

    const media = window.matchMedia(narrow);
    const resize = () => setMobile(media.matches);
    let pending = null;
    let disposed = false;
    let local = false;
    let timer;
    const token = {};

    function finish() {
      clearTimeout(timer);
      pending = null;
    }

    function sync() {
      if (disposed) return;
      if (current() === element) {
        local = false;
        finish();
        setMode("native");
      } else if (!local) {
        finish();
        setMode("normal");
      }
    }

    function failed() {
      if (disposed || !pending) return;
      if (pending === "enter" && current() !== element) {
        finish();
        local = true;
        setMode("fallback");
      } else {
        sync();
      }
    }

    // Older WebKit versions signal completion only through DOM events.
    function run(kind, method, receiver) {
      pending = kind;
      try {
        const result = method.call(receiver);
        if (result?.then) {
          result.then(() => {
            if (disposed) {
              if (kind === "enter" && owner.current === token) release(element);
            } else if (pending === kind) {
              sync();
            }
          }, failed);
        } else if (pending) {
          timer = setTimeout(failed, 2000);
        }
      } catch {
        failed();
      }
    }

    click.current = () => {
      if (pending || disposed) return;
      if (current() === element) {
        run("exit", exitMethod(), document);
      } else if (local || media.matches) {
        local = !local;
        setMode(local ? "compact" : "normal");
      } else {
        const request = element.requestFullscreen ?? element.webkitRequestFullscreen;
        const supported = document.fullscreenEnabled ?? document.webkitFullscreenEnabled;
        if (!request || !exitMethod() || supported === false || current()) {
          local = true;
          setMode("fallback");
          return;
        }
        owner.current = token;
        run("enter", request, element);
      }
    };

    resize();
    sync();
    if (media.addEventListener) media.addEventListener("change", resize);
    else media.addListener(resize);
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("webkitfullscreenchange", sync);
    document.addEventListener("fullscreenerror", failed);
    document.addEventListener("webkitfullscreenerror", failed);
    return () => {
      disposed = true;
      click.current = null;
      clearTimeout(timer);
      if (media.removeEventListener) media.removeEventListener("change", resize);
      else media.removeListener(resize);
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("webkitfullscreenchange", sync);
      document.removeEventListener("fullscreenerror", failed);
      document.removeEventListener("webkitfullscreenerror", failed);
      if (owner.current === token && pending !== "exit") release(element);
    };
  }, [active]);

  const toggle = useCallback(() => click.current?.(), []);
  const fullscreen = active && mode === "native";
  const focus = active && mode !== "normal";
  const notice = active && mode === "fallback" ? "浏览器未能进入全屏，仅开启专注模式。" : "";
  const title = fullscreen ? "退出全屏" : mobile ? "切换专注模式" : focus ? "退出专注模式" : "进入全屏";
  return { ref, fullscreen, focus, notice, title, toggle };
}
