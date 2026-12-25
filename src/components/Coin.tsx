/** The play-time coin. It turns by itself unless the device asks for less movement. */
export default function Coin({ size = 72 }: { size?: number }) {
  return (
    <span className="bp-coin" style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="46" fill="#ffd23f" stroke="#2b1636" strokeWidth="6" />
        <circle cx="50" cy="50" r="34" fill="none" stroke="#e39a10" strokeWidth="5" />
        {/* a three-toed dino footprint */}
        <path
          d="M50 76C40 76 36 68 39 60C35 56 28 46 26 38C32 36 40 42 44 49C44 40 46 30 50 22C54 30 56 40 56 49C60 42 68 36 74 38C72 46 65 56 61 60C64 68 60 76 50 76Z"
          fill="#c4561b"
        />
        <path d="M22 30A36 36 0 0 1 42 14" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" opacity=".8" />
      </svg>
    </span>
  );
}
