// Use the viewer's browser clock rather than the deployment server's timezone.
// The neutral server snapshot also keeps pre-rendering/hydration deterministic.
export function getServerGreeting() {
  return "Welcome";
}

export function getBrowserGreeting() {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

// A backgrounded tab may throttle timers; re-evaluate on return or history restore.
// Only the greeting changes. No dashboard data is re-fetched by this subscription.
export function subscribeWorkspaceGreeting(onChange: () => void) {
  const timer = window.setInterval(onChange, 60_000);
  window.addEventListener("focus", onChange);
  window.addEventListener("pageshow", onChange);
  document.addEventListener("visibilitychange", onChange);

  return () => {
    window.clearInterval(timer);
    window.removeEventListener("focus", onChange);
    window.removeEventListener("pageshow", onChange);
    document.removeEventListener("visibilitychange", onChange);
  };
}
