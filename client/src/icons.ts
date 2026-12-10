import { ORE_MAP } from '@idle-miner/shared';

function hex(n: number): string {
  return '#' + n.toString(16).padStart(6, '0');
}

export const ICONS: Record<string, string> = {
  coin: `<svg viewBox="0 0 36 36">
    <defs>
      <radialGradient id="gCoin" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stop-color="#fff4a8"/>
        <stop offset="45%" stop-color="#f7c331"/>
        <stop offset="100%" stop-color="#b87308"/>
      </radialGradient>
    </defs>
    <circle cx="18" cy="19" r="14.5" fill="#6b3e04"/>
    <circle cx="18" cy="17.5" r="14.5" fill="url(#gCoin)" stroke="#5c3404" stroke-width="2"/>
    <circle cx="18" cy="17.5" r="10.8" fill="none" stroke="#ffe98a" stroke-width="1.4" opacity="0.8"/>
    <path d="M18 9.8l2.5 5 5.4.8-3.9 3.8.9 5.4L18 22.2l-4.9 2.6.9-5.4-3.9-3.8 5.4-.8z" fill="#b36d06"/>
    <path d="M18 9l2.5 5 5.4.8-3.9 3.8.9 5.4L18 21.4l-4.9 2.6.9-5.4-3.9-3.8 5.4-.8z" fill="#fff2a6"/>
    <ellipse cx="13.5" cy="10.5" rx="4.2" ry="2" transform="rotate(-24 13.5 10.5)" fill="#ffffff" opacity="0.55"/>
  </svg>`,

  token: `<svg viewBox="0 0 36 36">
    <defs>
      <linearGradient id="gTok" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#b8ecff"/>
        <stop offset="45%" stop-color="#3fa8f5"/>
        <stop offset="100%" stop-color="#134e8a"/>
      </linearGradient>
    </defs>
    <polygon points="18,4 31,11.5 31,26.5 18,34 5,26.5 5,11.5" fill="#0b2847"/>
    <polygon points="18,2.5 31,10 31,25 18,32.5 5,25 5,10" fill="url(#gTok)" stroke="#0d2f52" stroke-width="2" stroke-linejoin="round"/>
    <polygon points="18,7 26,12 26,23 18,28 10,23 10,12" fill="#2375bd" opacity="0.5"/>
    <polygon points="18,8.5 23.5,17.5 18,26.5 12.5,17.5" fill="#d9f5ff"/>
    <polygon points="18,8.5 23.5,17.5 18,17.5" fill="#ffffff" opacity="0.7"/>
  </svg>`,

  star: `<svg viewBox="0 0 36 36">
    <defs>
      <linearGradient id="gStar" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fff4a8"/>
        <stop offset="50%" stop-color="#ffc524"/>
        <stop offset="100%" stop-color="#c97700"/>
      </linearGradient>
    </defs>
    <path d="M18 4l4.5 9.2 10.1 1.5-7.3 7.1 1.7 10.1L18 27.1 9 31.9l1.7-10.1-7.3-7.1 10.1-1.5z" fill="#6b3e00"/>
    <path d="M18 2.5l4.5 9.2 10.1 1.5-7.3 7.1 1.7 10.1L18 25.6 9 30.4l1.7-10.1-7.3-7.1 10.1-1.5z" fill="url(#gStar)" stroke="#6b3e00" stroke-width="2" stroke-linejoin="round"/>
    <path d="M18 6l2.8 5.8 6.4.9-4.6 4.5 1.1 6.3-5.7-3z" fill="#ffffff" opacity="0.4"/>
  </svg>`,

  pickaxe: `<svg viewBox="0 0 36 36">
    <defs>
      <linearGradient id="gMetal" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#eef5fc"/>
        <stop offset="50%" stop-color="#9fb0c2"/>
        <stop offset="100%" stop-color="#4e5c6b"/>
      </linearGradient>
    </defs>
    <path d="M7 30L24 13" stroke="#42240d" stroke-width="6.5" stroke-linecap="round"/>
    <path d="M7 29.5L24 12.5" stroke="#a66732" stroke-width="4" stroke-linecap="round"/>
    <path d="M13 6c7 0 14.5 5 17 16l-5.2-1.4c-2-5.4-6.4-8.8-12-9.8z" fill="url(#gMetal)" stroke="#242e38" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="23.5" cy="12.5" r="2.8" fill="#e2ecf5" stroke="#242e38" stroke-width="1.5"/>
  </svg>`,

  drill: `<svg viewBox="0 0 36 36">
    <defs>
      <linearGradient id="gDr" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#ffcf54"/>
        <stop offset="100%" stop-color="#c97412"/>
      </linearGradient>
    </defs>
    <rect x="4" y="10" width="14" height="16" rx="4" fill="url(#gDr)" stroke="#4d2904" stroke-width="2"/>
    <circle cx="11" cy="18" r="3" fill="#4d2904"/>
    <path d="M18 10.5l14.5 7.5L18 25.5z" fill="#c7d4e0" stroke="#2b3540" stroke-width="2" stroke-linejoin="round"/>
    <path d="M21 12.5l-2 11M25.5 14.5l-1.8 7" stroke="#4d5c6b" stroke-width="2" stroke-linecap="round"/>
  </svg>`,

  miners: `<svg viewBox="0 0 36 36">
    <defs>
      <linearGradient id="gHelm" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#ffe169"/>
        <stop offset="100%" stop-color="#d48c10"/>
      </linearGradient>
    </defs>
    <path d="M6 22c0-8 5-13 12-13s12 5 12 13z" fill="url(#gHelm)" stroke="#593804" stroke-width="2"/>
    <rect x="4" y="21" width="28" height="4.5" rx="2.2" fill="#e09b16" stroke="#593804" stroke-width="2"/>
    <rect x="14" y="11" width="8" height="6.5" rx="2" fill="#fff9c4" stroke="#593804" stroke-width="1.8"/>
    <ellipse cx="12" cy="14" rx="2.5" ry="1.2" transform="rotate(-30 12 14)" fill="#ffffff" opacity="0.6"/>
  </svg>`,

  conveyor: `<svg viewBox="0 0 36 36">
    <rect x="3" y="16" width="30" height="11" rx="5.5" fill="#4f5863" stroke="#1b1f24" stroke-width="2"/>
    <rect x="6" y="18" width="24" height="3" rx="1.5" fill="#778494" opacity="0.5"/>
    <circle cx="9" cy="21.5" r="3" fill="#cdd7e0" stroke="#1b1f24" stroke-width="1.5"/>
    <circle cx="18" cy="21.5" r="3" fill="#cdd7e0" stroke="#1b1f24" stroke-width="1.5"/>
    <circle cx="27" cy="21.5" r="3" fill="#cdd7e0" stroke="#1b1f24" stroke-width="1.5"/>
    <polygon points="10,9 16,6 20,12 12,14" fill="#eb8a44" stroke="#54280a" stroke-width="1.6"/>
    <polygon points="21,9 27,8 29,14 22,14" fill="#ffd24a" stroke="#6b4b04" stroke-width="1.6"/>
  </svg>`,

  refinery: `<svg viewBox="0 0 36 36">
    <path d="M5 31V14l8 4.5V14l8 4.5V8h9v23z" fill="#8c6753" stroke="#291b14" stroke-width="2" stroke-linejoin="round"/>
    <rect x="9" y="21" width="7.5" height="10" rx="2" fill="#ff7828" stroke="#291b14" stroke-width="1.6"/>
    <rect x="11" y="24" width="3.5" height="6" rx="1" fill="#ffe175"/>
    <rect x="22" y="14" width="5" height="4.5" rx="1" fill="#ffd966"/>
    <circle cx="26" cy="4.5" r="2.6" fill="#d4dce3" opacity="0.85"/>
  </svg>`,

  ore: `<svg viewBox="0 0 36 36">
    <polygon points="6,26 4,15 14,7 27,9 32,19 25,29 12,30" fill="#785c48" stroke="#261b14" stroke-width="2" stroke-linejoin="round"/>
    <polygon points="14,7 27,9 21,17 9,15" fill="#9c7a62" opacity="0.65"/>
    <polygon points="10,17 15,11 20,16 15,22" fill="#ffd447" stroke="#6e4b04" stroke-width="1.4"/>
    <polygon points="21,20 26,15 29,21 24,26" fill="#5ff5e0" stroke="#115c53" stroke-width="1.4"/>
  </svg>`,

  mine: `<svg viewBox="0 0 36 36">
    <path d="M4 31V14c0-6 6-10 14-10s14 4 14 10v17z" fill="#211914" stroke="#8c5a30" stroke-width="2.5"/>
    <path d="M8 31V15h20v16" fill="none" stroke="#b8783e" stroke-width="3.5"/>
    <path d="M12 31l3.5-12h5L24 31" fill="none" stroke="#aab6c2" stroke-width="2.2"/>
    <line x1="13" y1="26" x2="23" y2="26" stroke="#aab6c2" stroke-width="2.2"/>
    <circle cx="18" cy="11" r="2.2" fill="#ffe28a"/>
  </svg>`,

  trophy: `<svg viewBox="0 0 36 36">
    <defs>
      <linearGradient id="gTr" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fff099"/>
        <stop offset="100%" stop-color="#d48c10"/>
      </linearGradient>
    </defs>
    <path d="M10 6h16v10c0 5-3.5 8.5-8 8.5S10 21 10 16z" fill="url(#gTr)" stroke="#5c3a04" stroke-width="2"/>
    <path d="M10 9H5.5c0 4.5 1.8 7 4.5 7M26 9h4.5c0 4.5-1.8 7-4.5 7" fill="none" stroke="#e09c16" stroke-width="2.4"/>
    <rect x="15.5" y="24" width="5" height="4" fill="#d48c10"/>
    <rect x="11" y="28" width="14" height="4" rx="2" fill="#b8760c" stroke="#5c3a04" stroke-width="1.8"/>
  </svg>`,

  crown: `<svg viewBox="0 0 36 36">
    <defs>
      <linearGradient id="gCr" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fff099"/>
        <stop offset="100%" stop-color="#d48c10"/>
      </linearGradient>
    </defs>
    <path d="M4 26L8 11l7 7 3-9 3 9 7-7 4 15z" fill="url(#gCr)" stroke="#5c3a04" stroke-width="2" stroke-linejoin="round"/>
    <rect x="5" y="25.5" width="26" height="4.5" rx="2" fill="#e09c16" stroke="#5c3a04" stroke-width="1.8"/>
    <circle cx="18" cy="21" r="2.2" fill="#e83b4a"/>
  </svg>`,

  cart: `<svg viewBox="0 0 36 36">
    <polygon points="10,12 16,6 23,8 26,12" fill="#ffd24a" stroke="#6e4b04" stroke-width="1.5"/>
    <path d="M5 12h26l-3.5 13H8.5z" fill="#6e533e" stroke="#241810" stroke-width="2" stroke-linejoin="round"/>
    <line x1="7" y1="16" x2="29" y2="16" stroke="#99775c" stroke-width="2"/>
    <circle cx="12" cy="28" r="3.4" fill="#c2cdd8" stroke="#241810" stroke-width="2"/>
    <circle cx="24" cy="28" r="3.4" fill="#c2cdd8" stroke="#241810" stroke-width="2"/>
  </svg>`,

  arrowUp: `<svg viewBox="0 0 36 36">
    <path d="M18 5l12 12h-6.5v13h-11V17H6z" fill="#301a02" stroke="#fff3b0" stroke-width="1.5" stroke-linejoin="round"/>
  </svg>`,

  gem: `<svg viewBox="0 0 36 36">
    <polygon points="18,3 30,13 18,33 6,13" fill="#4fe0d0" stroke="#104d47" stroke-width="2" stroke-linejoin="round"/>
    <polygon points="18,3 24,13 18,33 12,13" fill="#b8fff8" opacity="0.65"/>
  </svg>`,
};

export function oreSvg(oreId: string): string {
  const ore = ORE_MAP[oreId];
  if (!ore) return ICONS.ore;
  const c = hex(ore.color);
  const l = hex(ore.light);
  const d = hex(ore.dark);
  if (ore.shape === 'gem') {
    return `<svg viewBox="0 0 32 32"><polygon points="16,3 27,12 16,29 5,12" fill="${c}" stroke="${d}" stroke-width="2" stroke-linejoin="round"/><polygon points="16,3 21,12 16,29 11,12" fill="${l}" opacity="0.65"/></svg>`;
  }
  if (ore.shape === 'crystal') {
    return `<svg viewBox="0 0 32 32"><polygon points="16,2 25,11 22,29 10,29 7,11" fill="${c}" stroke="${d}" stroke-width="2" stroke-linejoin="round"/><polygon points="16,2 20,12 16,27 12,12" fill="${l}" opacity="0.7"/></svg>`;
  }
  if (ore.shape === 'star') {
    return `<svg viewBox="0 0 32 32"><path d="M16 2l4 9 10 1-7.5 7 2 10L16 24l-8.5 5 2-10L2 12l10-1z" fill="${c}" stroke="${d}" stroke-width="2" stroke-linejoin="round"/><circle cx="16" cy="15" r="4" fill="${l}"/></svg>`;
  }
  return `<svg viewBox="0 0 32 32"><polygon points="6,23 5,13 14,6 24,8 27,18 21,26 11,26" fill="${c}" stroke="${d}" stroke-width="2" stroke-linejoin="round"/><polygon points="10,12 16,8 21,12 15,16" fill="${l}" opacity="0.75"/></svg>`;
}

export function mineralSvg(color: number, light: number): string {
  return `<svg viewBox="0 0 32 32"><polygon points="16,3 26,9 28,20 18,29 7,25 5,13" fill="${hex(color)}" stroke="#161210" stroke-width="2" stroke-linejoin="round"/><polygon points="16,6 22,12 17,22 10,15" fill="${hex(light)}" opacity="0.7"/></svg>`;
}

export function hydrateStaticIcons(root: ParentNode = document) {
  root.querySelectorAll<HTMLElement>('[data-ico]').forEach((el) => {
    const key = el.dataset.ico!;
    if (ICONS[key]) el.innerHTML = ICONS[key];
  });
}
