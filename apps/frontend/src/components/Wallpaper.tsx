/** Fixed backdrop behind every page: blue glow (CSS) plus drifting ribbons of light. */
const strands = (count: number, base: number, amp: number, step: number) =>
  Array.from({ length: count }, (_, i) => {
    const y = base + i * step;
    const a = amp + i * 5;
    return `M0 ${y} C 360 ${y - a}, 620 ${y + a}, 960 ${y} S 1560 ${y - a * 1.1}, 1920 ${y - 30}`;
  });

export default function Wallpaper() {
  return (
    <div className="wallpaper" aria-hidden>
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="none" fill="none">
        <defs>
          <linearGradient id="ribbon-a" x1="0" x2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset=".5" stopColor="#d8f6ff" stopOpacity=".5" />
            <stop offset="1" stopColor="#fff" stopOpacity=".05" />
          </linearGradient>
        </defs>
        <path d="M0 640 C 360 460, 620 820, 960 640 S 1560 450, 1920 610 L1920 700 C 1560 560, 1300 800, 960 740 S 360 600, 0 760 Z" fill="url(#ribbon-a)" opacity=".5" />
        {strands(9, 610, 150, 13).map((d) => (
          <path key={d} d={d} stroke="url(#ribbon-a)" strokeWidth="1.4" />
        ))}
      </svg>
      <svg viewBox="0 0 1920 1080" preserveAspectRatio="none" fill="none">
        <defs>
          <linearGradient id="ribbon-b" x1="0" x2="1">
            <stop offset="0" stopColor="#b8ffe6" stopOpacity=".05" />
            <stop offset=".6" stopColor="#c8fff0" stopOpacity=".42" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M0 780 C 400 640, 700 960, 1060 770 S 1600 640, 1920 800 L1920 880 C 1560 720, 1300 900, 1060 840 S 360 760, 0 880 Z" fill="url(#ribbon-b)" opacity=".45" />
        {strands(7, 760, 120, 16).map((d) => (
          <path key={d} d={d} stroke="url(#ribbon-b)" strokeWidth="1.2" />
        ))}
      </svg>
    </div>
  );
}
