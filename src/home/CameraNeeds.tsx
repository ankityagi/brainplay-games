import { ReactNode } from 'react';

const INK = '#2b1636';

function Need({ title, art, children }: { title: string; art: ReactNode; children: ReactNode }) {
  return (
    <li>
      <svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke={INK} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round">
        {art}
      </svg>
      <div>
        <h4>{title}</h4>
        <p>{children}</p>
      </div>
    </li>
  );
}

/** What every camera game needs, said once for the whole shelf. */
export default function CameraNeeds() {
  return (
    <aside className="bp-needs" aria-labelledby="h-needs">
      <h3 id="h-needs">Before you play</h3>
      <ul>
        <Need
          title="A camera"
          art={
            <>
              <rect x="13" y="5" width="38" height="54" rx="7" fill="#fff" />
              <rect x="19" y="17" width="26" height="33" rx="3" fill="#7bd8d6" />
              <circle cx="32" cy="11" r="1.6" fill={INK} strokeWidth="3" />
              <path d="M26 41Q32 47 38 41M27 30V32M37 30V32" />
            </>
          }
        >
          Use an iPad or a laptop with Safari or Chrome. When it asks for the camera, choose Allow.
        </Need>
        <Need
          title="Room to move"
          art={
            <>
              <ellipse cx="32" cy="53" rx="27" ry="7" fill="#a5e36b" />
              <circle cx="32" cy="13" r="8" fill="#ffd23f" />
              <path d="M32 24V38M32 27L15 17M32 27L49 17M32 38L22 52M32 38L42 52" />
            </>
          }
        >
          Clear the floor, then step back until the camera can see all of you.
        </Need>
        <Need
          title="Just for you"
          art={
            <>
              <path d="M21 28V19A11 11 0 0 1 43 19V28" />
              <rect x="12" y="28" width="40" height="30" rx="7" fill="#ffd23f" />
              <path d="M32 41V47" strokeWidth="7" />
            </>
          }
        >
          The camera picture stays on your device. It is never saved or sent.
        </Need>
      </ul>
    </aside>
  );
}
