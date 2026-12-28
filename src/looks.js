// Dark mode only. The colors live in looks.css; the holograms keep their 60/40 blue and white palette.
const page = document.documentElement;

// Colors for the level meter, which is drawn on canvas and cannot read CSS variables directly.
export const look = { low: "#a9a9b1", high: "#ffffff", off: "#3a3a3f", hot: "#FFB547" };

export function connectLooks() {
  page.dataset.look = "dark";
  const style = getComputedStyle(page);
  const read = (name) => style.getPropertyValue(name).trim();
  Object.assign(look, {
    low: read("--meter-low") || look.low,
    high: read("--meter-high") || look.high,
    off: read("--meter-off") || look.off,
    hot: read("--meter-hot") || look.hot,
  });
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) themeMeta.content = read("--background") || "#09090a";
}
