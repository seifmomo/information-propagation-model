/* ==========================================================================
   THE SPREAD — cartoon host rig
   A hand-built SVG puppet: one head (cut from the real portrait), vector body,
   nine poses, speech-bubble typewriter and click reactions.
   Exposes window.Guide.
   ========================================================================== */
(function () {
  'use strict';

  const INK = '#101820';
  const COBALT = '#2B56E8';
  const COBALT_LIGHT = '#5B82FF';
  const COBALT_DARK = '#1B3AB4';
  const CREAM = '#F8EFDF';
  const ORANGE = '#FF5A36';
  const YELLOW = '#F7BF3E';
  const TEAL = '#173C3B';
  const SKIN = '#E8A586';
  const SKIN_SHADOW = '#C77F62';
  const MINT = '#1FAE7A';

  const POSES = ['idle', 'wave', 'point', 'shout', 'think', 'panic', 'cheer', 'shield', 'chill'];
  const HEAD_SRC = 'assets/img/guide-head.png';
  let uidCounter = 0;

  /* ---------- tiny SVG helpers ------------------------------------------- */

  function armChain(paths, outW, fillW, fill) {
    fill = fill || COBALT;
    let s = '<g fill="none" stroke-linecap="round" stroke-linejoin="round">';
    paths.forEach((d) => { s += `<path d="${d}" stroke="${INK}" stroke-width="${outW}"/>`; });
    paths.forEach((d) => { s += `<path d="${d}" stroke="${fill}" stroke-width="${fillW}"/>`; });
    s += '</g>';
    return s;
  }

  function cuff(x, y, rot) {
    return `<g transform="translate(${x} ${y}) rotate(${rot})">
      <rect x="-35" y="-12" width="70" height="24" rx="10" fill="${CREAM}" stroke="${INK}" stroke-width="8"/>
      <path d="M -22 -3 H 22" stroke="${INK}" stroke-width="4" stroke-linecap="round" opacity=".35"/>
    </g>`;
  }

  function megaphone(tx, ty, rot, scale, waves) {
    scale = scale || 1;
    const body = `
      <!-- handle -->
      <rect x="-25" y="-20" width="23" height="54" rx="9" fill="${YELLOW}" stroke="${INK}" stroke-width="8"/>
      <!-- cone body -->
      <path d="M -38 -72 L 62 -100 Q 76 -100 76 -86 L 76 -26 Q 76 -12 62 -12 L -38 -40 Q -50 -44 -50 -56 Q -50 -68 -38 -72 Z" fill="${ORANGE}" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>
      <!-- shine + band -->
      <path d="M -28 -64 L 4 -73" fill="none" stroke="${CREAM}" stroke-width="6" stroke-linecap="round" opacity=".55"/>
      <path d="M 30 -91 L 46 -95 L 46 -17 L 30 -21 Z" fill="${CREAM}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
      <!-- bell -->
      <ellipse cx="66" cy="-56" rx="13" ry="42" fill="${YELLOW}" stroke="${INK}" stroke-width="9"/>
      <ellipse cx="70" cy="-56" rx="5.5" ry="28" fill="${INK}" opacity=".88"/>
      ${waves ? `
      <g class="sound-waves" transform="translate(86 -56)" fill="none" stroke="${YELLOW}" stroke-width="8" stroke-linecap="round">
        <path class="sw sw1" d="M 0 -17 Q 16 0 0 17"/>
        <path class="sw sw2" d="M 16 -29 Q 40 0 16 29"/>
        <path class="sw sw3" d="M 32 -41 Q 66 0 32 41"/>
      </g>` : ''}
      <!-- hand gripping the handle -->
      <g class="grip-hand">
        <path d="M -26 -8 Q -6 -24 16 -12 Q 30 0 25 20 Q 19 36 0 37 Q -21 35 -26 17 Q -29 3 -26 -8 Z" fill="${SKIN}" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>
        <path d="M -14 2 Q -4 8 8 2 M -13 14 Q -2 20 10 14 M -8 26 Q 1 30 11 25" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" opacity=".8"/>
        <path d="M -20 -4 Q -4 -14 10 -8" fill="none" stroke="${CREAM}" stroke-width="4" stroke-linecap="round" opacity=".35"/>
      </g>`;
    return `<g transform="translate(${tx} ${ty}) rotate(${rot}) scale(${scale})">${body}</g>`;
  }

  function openHandSVG() {
    return `
      <g fill="${SKIN}" stroke="${INK}" stroke-width="7.5" stroke-linejoin="round">
        <rect x="-30" y="-66" width="16" height="64" rx="8" transform="rotate(-8 -22 -6)"/>
        <rect x="-12" y="-82" width="16" height="80" rx="8" transform="rotate(-1 -4 -4)"/>
        <rect x="6" y="-74" width="16" height="72" rx="8" transform="rotate(6 14 -4)"/>
        <rect x="22" y="-56" width="15" height="56" rx="7.5" transform="rotate(14 30 -2)"/>
      </g>
      <path d="M -32 -18 Q -8 -32 22 -18 Q 38 -4 32 20 Q 26 42 2 46 Q -20 46 -32 28 Q -38 4 -32 -18 Z" fill="${SKIN}" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>
      <path d="M -31 10 Q -50 -2 -58 12 Q -64 28 -46 36 Q -32 40 -22 30" fill="${SKIN}" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>
      <path d="M -15 -12 Q -2 -4 10 -12 M -4 18 Q 10 24 24 14 M -16 34 Q -4 42 12 36" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" opacity=".75"/>`;
  }

  function relaxedHandSVG() {
    return `
      <path d="M 148 622 Q 174 604 200 622 Q 214 644 204 664 Q 194 682 172 682 Q 148 676 144 652 Q 142 634 148 622 Z" fill="${SKIN}" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>
      <path d="M 162 642 Q 170 660 164 674 M 182 640 Q 190 658 186 674 M 194 630 Q 204 638 206 652" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" opacity=".75"/>
      <path d="M 150 630 Q 158 616 174 614" fill="none" stroke="${CREAM}" stroke-width="4" stroke-linecap="round" opacity=".35"/>`;
  }

  function pointingHandSVG() {
    return `
      <g>
        <rect x="-33" y="-12" width="66" height="24" rx="9" transform="translate(99 439) rotate(40)" fill="${CREAM}" stroke="${INK}" stroke-width="8"/>
        <path d="M 90 406 L 28 400 Q 12 401 12 412 Q 12 423 28 424 L 90 436 Z" fill="${SKIN}" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>
        <path d="M 24 410 Q 20 412 20 416" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" opacity=".5"/>
        <path d="M 68 406 Q 94 396 108 418 Q 118 440 102 454 Q 82 466 64 452 Q 52 440 54 420 Q 58 410 68 406 Z" fill="${SKIN}" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>
        <path d="M 86 430 Q 98 432 102 442 M 80 442 Q 92 446 96 454" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" opacity=".75"/>
        <path d="M 70 408 Q 76 392 90 394 Q 102 398 98 412" fill="${SKIN}" stroke="${INK}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M 68 424 Q 58 428 58 440" fill="none" stroke="${SKIN_SHADOW}" stroke-width="6" stroke-linecap="round" opacity=".8"/>
      </g>`;
  }

  function star(x, y, s, fill, cls) {
    return `<g transform="translate(${x} ${y}) scale(${s})"><path class="${cls || 'spark'}" d="M 0 -19 Q 4 -4 19 0 Q 4 4 0 19 Q -4 4 -19 0 Q -4 -4 0 -19 Z" fill="${fill}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/></g>`;
  }

  function mugSVG() {
    return `
      <g class="mug-steam" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round" opacity=".55">
        <path class="steam s1" d="M -88 -60 C -100 -76 -78 -84 -88 -102"/>
        <path class="steam s2" d="M -62 -66 C -76 -84 -50 -94 -62 -114"/>
        <path class="steam s3" d="M -38 -60 C -50 -76 -28 -86 -38 -102"/>
      </g>
      <!-- handle -->
      <path d="M -24 -24 Q 12 -24 12 2 Q 12 28 -24 28" fill="none" stroke="${INK}" stroke-width="18" stroke-linecap="round"/>
      <path d="M -24 -24 Q 12 -24 12 2 Q 12 28 -24 28" fill="none" stroke="${CREAM}" stroke-width="8" stroke-linecap="round"/>
      <!-- body -->
      <rect x="-102" y="-46" width="82" height="90" rx="17" fill="${CREAM}" stroke="${INK}" stroke-width="9"/>
      <rect x="-92" y="-10" width="62" height="28" rx="4" fill="${MINT}" opacity=".9"/>
      <text x="-61" y="9" text-anchor="middle" font-family="'Space Mono', monospace" font-size="11.5" font-weight="700" fill="${INK}" letter-spacing=".5">SEEN IT</text>
      <path d="M -90 -34 Q -82 -40 -70 -40" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" opacity=".3"/>
      <!-- hand wrapped round the handle -->
      <path d="M -24 -8 Q -4 -22 16 -10 Q 28 2 24 20 Q 18 36 0 36 Q -18 34 -24 16 Q -27 3 -24 -8 Z" fill="${SKIN}" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>
      <path d="M -12 2 Q -2 8 8 2 M -11 14 Q 0 20 10 14 M -7 25 Q 2 29 10 25" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" opacity=".8"/>`;
  }

  function shieldSVG() {
    return `
      <g class="shield-prop">
        <path d="M 255 352 L 378 396 L 372 524 Q 360 620 255 688 Q 150 620 138 524 L 132 396 Z" fill="${CREAM}" stroke="${INK}" stroke-width="11" stroke-linejoin="round"/>
        <path d="M 255 372 L 358 407 L 353 522 Q 343 604 255 662 Q 167 604 157 522 L 152 407 Z" fill="none" stroke="${MINT}" stroke-width="6" stroke-dasharray="2 13" stroke-linecap="round"/>
        <path d="M 255 388 L 344 419 L 339 508 Q 300 516 255 517 Q 210 516 171 508 L 166 419 Z" fill="${ORANGE}" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>
        <circle cx="255" cy="452" r="33" fill="${CREAM}" stroke="${INK}" stroke-width="8"/>
        <path d="M 238 452 L 250 464 L 274 438" fill="none" stroke="${INK}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
        <text x="255" y="572" text-anchor="middle" font-family="Anton, Impact, sans-serif" font-size="45" fill="${INK}" letter-spacing="1">FACT</text>
        <text x="255" y="620" text-anchor="middle" font-family="Anton, Impact, sans-serif" font-size="45" fill="${INK}" letter-spacing="1">CHECK</text>
        <path d="M 203 634 Q 255 650 307 634" fill="none" stroke="${ORANGE}" stroke-width="8" stroke-linecap="round"/>
        <!-- fingers peeking over the rim -->
        <g fill="${SKIN}" stroke="${INK}" stroke-width="7.5" stroke-linejoin="round">
          <rect x="122" y="436" width="20" height="46" rx="10" transform="rotate(-18 132 459)"/>
          <rect x="139" y="424" width="20" height="52" rx="10" transform="rotate(-8 149 450)"/>
          <rect x="157" y="420" width="20" height="50" rx="10" transform="rotate(2 167 445)"/>
        </g>
      </g>`;
  }

  /* ---------- pose library ----------------------------------------------- */
  /* Every pose has a BACK layer (sleeves, behind the torso) and a FRONT layer
     (hands, props, effects, drawn after the head). */

  const POSE = {};

  /* shared sleeve chains */
  const ARM_LEFT_HANG = armChain([
    'M 264 406 C 212 414 182 456 174 520 C 170 552 170 580 176 606'
  ], 80, 60);
  const ARM_RIGHT_DOWN = armChain([
    'M 464 402 C 510 410 540 440 552 492'
  ], 80, 60);
  const ARM_LEFT_UP = armChain([
    'M 262 406 C 204 400 168 366 154 310',
    'M 154 310 C 146 282 144 260 148 238'
  ], 80, 60);
  const ARM_RIGHT_UP = armChain([
    'M 466 402 C 512 400 548 378 560 348',
    'M 560 348 C 582 316 600 286 606 258'
  ], 80, 58);
  const ARM_POINT = `
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M 256 406 C 214 418 176 452 162 494" stroke="${INK}" stroke-width="82"/>
      <path d="M 162 494 C 140 486 116 464 96 440" stroke="${INK}" stroke-width="76"/>
      <path d="M 256 406 C 214 418 176 452 162 494" stroke="${COBALT}" stroke-width="62"/>
      <path d="M 162 494 C 140 486 116 464 96 440" stroke="${COBALT}" stroke-width="56"/>
    </g>
    <path d="M 212 441 C 194 458 180 476 175 500" fill="none" stroke="${COBALT_DARK}" stroke-width="18" stroke-linecap="round" opacity=".85"/>
    <path d="M 150 486 Q 164 478 178 470" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" opacity=".7"/>`;
  const ARM_RIGHT_MOUTH = armChain([
    'M 466 404 C 512 412 546 440 540 466',
    'M 540 466 C 522 428 496 380 446 332'
  ], 80, 58);

  const LEFT_UP_FRONT = `
    ${cuff(149, 236, -8)}
    <g transform="translate(146 194) rotate(-8)">
      <g class="wave-hand">${openHandSVG()}</g>
    </g>`;

  POSE.idle = {
    back: ARM_LEFT_HANG + ARM_RIGHT_DOWN,
    front: `
      ${cuff(176, 602, 6)}
      ${relaxedHandSVG()}
      ${cuff(551, 486, -24)}
      ${megaphone(557, 500, -20, 1, false)}`
  };

  POSE.wave = {
    back: ARM_LEFT_UP + ARM_RIGHT_DOWN,
    front: `
      ${LEFT_UP_FRONT}
      <g class="wave-lines" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round" opacity=".6">
        <path class="wline wl1" d="M 76 140 Q 62 164 68 190"/>
        <path class="wline wl2" d="M 50 152 Q 38 170 42 190"/>
        <path class="wline wl3" d="M 206 136 Q 222 160 214 186"/>
      </g>
      ${cuff(551, 486, -24)}
      ${megaphone(557, 500, -20, 1, false)}`
  };

  POSE.point = {
    back: ARM_POINT + ARM_RIGHT_DOWN,
    front: `
      ${pointingHandSVG()}
      ${cuff(551, 486, -24)}
      ${megaphone(557, 500, -20, 1, false)}`
  };

  POSE.shout = {
    back: ARM_POINT + ARM_RIGHT_MOUTH,
    front: `
      ${pointingHandSVG()}
      ${cuff(443, 333, -26)}
      ${megaphone(434, 316, -14, 1.1, true)}`
  };

  POSE.think = {
    back: armChain(['M 258 408 C 218 424 188 458 180 506'], 80, 60) + ARM_RIGHT_DOWN,
    front: `
      <g class="think-arm">
        ${armChain(['M 176 504 C 190 446 248 374 300 344'], 74, 54)}
        ${cuff(302, 348, 38)}
        <g class="chin-hand" transform="translate(328 330) rotate(14)">
          <path d="M -30 -8 Q -8 -28 18 -18 Q 38 -8 34 14 Q 28 36 4 41 Q -22 39 -32 19 Q -36 4 -30 -8 Z" fill="${SKIN}" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>
          <path d="M -16 -2 Q -4 6 10 0 M -14 12 Q -2 18 12 12 M -8 25 Q 2 29 12 24" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" opacity=".8"/>
          <path d="M 14 -16 Q 26 -36 40 -26 Q 48 -16 36 -4" fill="${SKIN}" stroke="${INK}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
      </g>
      <g class="think-bubble">
        <g transform="translate(90 78)">
          <ellipse cx="88" cy="60" rx="98" ry="62" fill="${CREAM}" stroke="${INK}" stroke-width="8"/>
          <text x="88" y="86" text-anchor="middle" font-family="Anton, Impact, sans-serif" font-size="78" fill="${INK}">?</text>
        </g>
        <circle cx="214" cy="184" r="13" fill="${CREAM}" stroke="${INK}" stroke-width="7"/>
        <circle cx="242" cy="212" r="9" fill="${CREAM}" stroke="${INK}" stroke-width="6"/>
        <circle cx="264" cy="234" r="6" fill="${CREAM}" stroke="${INK}" stroke-width="5"/>
      </g>
      ${cuff(551, 486, -24)}
      ${megaphone(557, 500, -20, 1, false)}`
  };

  POSE.panic = {
    back: ARM_LEFT_UP + ARM_RIGHT_UP,
    front: `
      ${cuff(149, 236, -8)}
      <g class="open-hand-panic" transform="translate(146 194) rotate(-14)">${openHandSVG()}</g>
      ${cuff(603, 262, 27)}
      ${megaphone(608, 250, -32, 0.98, false)}
      <!-- flying sweat -->
      <g transform="translate(552 120) rotate(24)"><path class="sweat s1" d="M 0 -18 Q 13 2 0 15 Q -13 2 0 -18 Z" fill="#9AD7FF" stroke="${INK}" stroke-width="6"/></g>
      <g transform="translate(604 158) rotate(38)"><path class="sweat s2" d="M 0 -15 Q 11 2 0 13 Q -11 2 0 -15 Z" fill="#9AD7FF" stroke="${INK}" stroke-width="6"/></g>
      <g transform="translate(200 96) rotate(-28)"><path class="sweat s3" d="M 0 -16 Q 12 2 0 14 Q -12 2 0 -16 Z" fill="#9AD7FF" stroke="${INK}" stroke-width="6"/></g>
      <!-- exclamation stickers -->
      <g class="bang b1" transform="translate(46 76) rotate(-12)">
        <circle r="30" fill="${ORANGE}" stroke="${INK}" stroke-width="8"/>
        <text x="0" y="15" text-anchor="middle" font-family="Anton, Impact, sans-serif" font-size="46" fill="${CREAM}">!</text>
      </g>
      <g class="bang b2" transform="translate(672 86) rotate(11)">
        <circle r="28" fill="${YELLOW}" stroke="${INK}" stroke-width="8"/>
        <text x="0" y="14" text-anchor="middle" font-family="Anton, Impact, sans-serif" font-size="42" fill="${INK}">!</text>
      </g>`
  };

  POSE.cheer = {
    back: ARM_LEFT_UP + ARM_RIGHT_UP,
    front: `
      ${cuff(149, 236, -8)}
      <g class="open-hand-cheer" transform="translate(146 194) rotate(-10)">${openHandSVG()}</g>
      ${cuff(603, 262, 27)}
      ${megaphone(608, 250, -32, 0.98, false)}
      ${star(92, 122, 1.2, YELLOW, 'spark k1')}
      ${star(44, 292, 0.8, ORANGE, 'spark k2')}
      ${star(652, 110, 0.95, YELLOW, 'spark k3')}
      ${star(386, 34, 0.65, CREAM, 'spark k4')}
      ${star(566, 62, 0.6, ORANGE, 'spark k5')}
      <g class="confetti">
        <rect class="conf c1" x="60" y="430" width="16" height="10" rx="3" fill="${MINT}" stroke="${INK}" stroke-width="4" transform="rotate(24 68 435)"/>
        <rect class="conf c2" x="628" y="304" width="16" height="10" rx="3" fill="${ORANGE}" stroke="${INK}" stroke-width="4" transform="rotate(-18 636 309)"/>
        <rect class="conf c3" x="76" y="586" width="15" height="10" rx="3" fill="${COBALT}" stroke="${INK}" stroke-width="4" transform="rotate(36 84 591)"/>
        <circle class="conf c4" cx="668" cy="498" r="8" fill="${MINT}" stroke="${INK}" stroke-width="4"/>
      </g>`
  };

  POSE.shield = {
    back: armChain(['M 260 406 C 224 418 198 448 188 488'], 80, 60) + ARM_RIGHT_DOWN,
    front: `
      ${shieldSVG()}
      ${cuff(551, 486, -24)}
      ${megaphone(557, 500, -20, 1, false)}`
  };

  POSE.chill = {
    back: ARM_LEFT_HANG + ARM_RIGHT_DOWN,
    front: `
      ${cuff(176, 602, 6)}
      ${relaxedHandSVG()}
      ${cuff(551, 486, -24)}
      <g transform="translate(562 498) rotate(-4)">
        ${mugSVG()}
      </g>
      <g class="zzz" font-family="Anton, Impact, sans-serif" fill="${COBALT}" stroke="${INK}" stroke-width="5" paint-order="stroke" stroke-linejoin="round">
        <text class="z z1" x="548" y="304" font-size="40">z</text>
        <text class="z z2" x="586" y="256" font-size="52">z</text>
        <text class="z z3" x="632" y="198" font-size="66">Z</text>
      </g>`
  };

  /* ---------- static body ------------------------------------------------ */

  function bodyMarkup(uid) {
    return `
      <!-- ground shadow -->
      <ellipse class="guide-shadow" cx="352" cy="806" rx="206" ry="22" fill="${INK}" opacity=".16"/>

      <!-- ============ LEGS ============ -->
      <path d="M 302 604 L 286 742 Q 283 755 296 758 L 346 758 Q 358 755 356 742 L 350 604 Z" fill="${TEAL}" stroke="${INK}" stroke-width="10" stroke-linejoin="round"/>
      <path d="M 300 612 L 292 738 L 318 742 L 324 612 Z" fill="#0F2B2A" opacity=".8"/>
      <path d="M 370 604 L 374 742 Q 373 755 386 758 L 436 758 Q 449 755 444 742 L 422 604 Z" fill="${TEAL}" stroke="${INK}" stroke-width="10" stroke-linejoin="round"/>
      <path d="M 404 612 L 412 742 L 438 738 L 426 612 Z" fill="#0F2B2A" opacity=".8"/>
      <path d="M 310 690 Q 322 700 338 694 M 388 694 Q 404 700 418 690" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" opacity=".55"/>

      <rect x="290" y="748" width="64" height="24" rx="5" fill="${YELLOW}" stroke="${INK}" stroke-width="9"/>
      <rect x="378" y="748" width="64" height="24" rx="5" fill="${YELLOW}" stroke="${INK}" stroke-width="9"/>
      <path d="M 300 760 H 340 M 388 760 H 428" stroke="${INK}" stroke-width="4" opacity=".55"/>

      <!-- sneakers -->
      <path d="M 292 752 Q 268 756 244 770 Q 222 782 230 796 Q 240 808 274 808 L 354 808 Q 366 802 362 780 L 354 754 Z" fill="${CREAM}" stroke="${INK}" stroke-width="10" stroke-linejoin="round"/>
      <path d="M 234 792 Q 290 804 362 790 L 360 812 Q 300 824 238 810 Z" fill="${ORANGE}" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>
      <path d="M 250 779 Q 272 768 300 762" fill="none" stroke="${COBALT}" stroke-width="9" stroke-linecap="round"/>
      <path d="M 302 776 L 330 770 M 308 790 L 334 785" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>
      <circle cx="278" cy="786" r="6" fill="${YELLOW}" stroke="${INK}" stroke-width="4"/>
      <path d="M 424 752 Q 448 756 470 770 Q 492 782 484 796 Q 474 808 440 808 L 362 808 Q 350 802 354 780 L 362 754 Z" fill="${CREAM}" stroke="${INK}" stroke-width="10" stroke-linejoin="round"/>
      <path d="M 480 792 Q 424 804 354 790 L 356 812 Q 414 824 476 810 Z" fill="${ORANGE}" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>
      <path d="M 464 779 Q 442 768 414 762" fill="none" stroke="${COBALT}" stroke-width="9" stroke-linecap="round"/>
      <path d="M 414 776 L 386 770 M 408 790 L 382 785" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>
      <circle cx="438" cy="786" r="6" fill="${YELLOW}" stroke="${INK}" stroke-width="4"/>`;
  }

  function torsoMarkup(uid) {
    return `
      <!-- ============ NECK ============ -->
      <path d="M 322 268 C 322 292 317 320 312 348 L 309 404 L 411 404 L 408 348 C 403 320 398 292 398 268 Z" fill="${SKIN}" stroke="${INK}" stroke-width="10" stroke-linejoin="round"/>
      <path d="M 323 286 C 333 312 345 327 360 332 C 375 327 387 312 397 286 L 400 322 C 390 340 376 349 360 350 C 344 349 330 340 320 322 Z" fill="${SKIN_SHADOW}" opacity=".72"/>

      <!-- ============ JACKET ============ -->
      <path d="M 300 366 C 268 372 242 392 228 432 L 248 608 C 252 628 268 642 292 644 L 428 644 C 452 642 468 628 472 608 L 492 432 C 478 392 452 372 420 366 Z" fill="${COBALT}" stroke="${INK}" stroke-width="10" stroke-linejoin="round"/>

      <g clip-path="url(#coatClip-${uid})">
        <path d="M 228 432 L 248 608 C 252 628 268 642 292 644 L 316 644 L 304 390 Z" fill="${COBALT_DARK}"/>
        <path d="M 300 366 L 448 396 L 434 446 L 292 398 Z" fill="${COBALT_DARK}" opacity=".55"/>
        <path d="M 228 432 L 252 436 L 270 644 L 246 620 Z" fill="url(#dots-${uid})"/>
        <path d="M 420 392 L 482 420 L 462 480 Z" fill="url(#dots-${uid})"/>
        <!-- tee under the open jacket -->
        <path d="M 326 368 L 394 368 L 388 646 L 332 646 Z" fill="${CREAM}" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>
        <!-- tee print: broadcast waves -->
        <g transform="translate(360 524)" fill="none" stroke="${ORANGE}" stroke-width="7" stroke-linecap="round">
          <circle cx="-16" cy="0" r="6" fill="${ORANGE}" stroke="none"/>
          <path d="M -2 -13 Q 12 0 -2 13"/>
          <path d="M 11 -25 Q 32 0 11 25"/>
          <path d="M 23 -36 Q 50 0 23 36" opacity=".85"/>
        </g>
        <path d="M 338 606 H 380" stroke="${INK}" stroke-width="5" stroke-linecap="round" opacity=".45"/>
        <circle cx="311" cy="480" r="8" fill="${YELLOW}" stroke="${INK}" stroke-width="4"/>
        <circle cx="315" cy="538" r="8" fill="${YELLOW}" stroke="${INK}" stroke-width="4"/>
        <circle cx="319" cy="594" r="8" fill="${YELLOW}" stroke="${INK}" stroke-width="4"/>
      </g>

      <path d="M 326 368 L 362 428 L 334 462 L 302 390 C 308 380 316 372 326 368 Z" fill="${COBALT_LIGHT}" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>
      <path d="M 394 368 L 358 428 L 386 462 L 420 390 C 414 380 404 372 394 368 Z" fill="${COBALT_LIGHT}" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>
      <path d="M 322 398 L 342 430 M 398 398 L 378 430" stroke="${CREAM}" stroke-width="5" stroke-linecap="round" opacity=".8"/>

      <!-- press pass tucked in pocket -->
      <g transform="rotate(7 426 536)">
        <rect x="405" y="496" width="46" height="66" rx="6" fill="${CREAM}" stroke="${INK}" stroke-width="8"/>
        <path d="M 416 514 H 440 M 416 528 H 434 M 416 542 H 438" stroke="${INK}" stroke-width="5" stroke-linecap="round" opacity=".75"/>
        <path d="M 405 496 H 428 V 510 Z" fill="${ORANGE}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
      </g>

      <g>
        <rect x="262" y="550" width="60" height="62" rx="8" fill="${COBALT}" stroke="${INK}" stroke-width="8"/>
        <path d="M 262 568 H 322" stroke="${INK}" stroke-width="6"/>
        <circle cx="292" cy="568" r="6" fill="${YELLOW}" stroke="${INK}" stroke-width="4"/>
        <rect x="400" y="550" width="60" height="62" rx="8" fill="${COBALT}" stroke="${INK}" stroke-width="8"/>
        <path d="M 400 568 H 460" stroke="${INK}" stroke-width="6"/>
        <circle cx="430" cy="568" r="6" fill="${YELLOW}" stroke="${INK}" stroke-width="4"/>
      </g>

      <!-- signal pin -->
      <g transform="translate(450 452) rotate(8)">
        <circle r="18" fill="${YELLOW}" stroke="${INK}" stroke-width="7"/>
        <circle cx="-5" cy="1" r="3" fill="${INK}"/>
        <path d="M 0 -6 Q 7 1 0 8 M 5 -11 Q 16 1 5 13" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
      </g>

      <path d="M 262 622 Q 360 634 458 622" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-dasharray="2 12" opacity=".6"/>`;
  }

  function defsMarkup(uid) {
    return `
      <defs>
        <pattern id="dots-${uid}" width="10" height="10" patternUnits="userSpaceOnUse">
          <circle cx="2.5" cy="2.5" r="2" fill="${INK}" opacity=".22"/>
        </pattern>
        <clipPath id="coatClip-${uid}">
          <path d="M 300 366 C 268 372 242 392 228 432 L 248 608 C 252 628 268 642 292 644 L 428 644 C 452 642 468 628 472 608 L 492 432 C 478 392 452 372 420 366 Z"/>
        </clipPath>
        <clipPath id="headClip-${uid}" clipPathUnits="userSpaceOnUse">
          <path d="M -10 -10 H 815 V 830 H 710 L 690 730 L 670 803 L 650 831 L 630 852 L 610 877 L 590 893 L 570 900 L 550 914 L 530 925 L 510 930 L 490 932 L 470 933 L 450 937 L 430 935 L 410 932 L 390 927 L 370 917 L 350 905 L 330 896 L 310 880 L 290 844 L 270 826 L 250 796 L 230 748 L 210 707 L 190 649 L 170 611 L 150 595 L 130 600 V 1045 H -10 Z"/>
        </clipPath>
      </defs>`;
  }

  function buildSVG(uid) {
    const back = POSES.map((p) => `<g class="pose pose-back pose-${p}">${POSE[p].back}</g>`).join('');
    const front = POSES.map((p) => `<g class="pose pose-front pose-${p}">${POSE[p].front}</g>`).join('');
    return `
      <svg class="guide-svg" viewBox="0 0 700 840" role="img" aria-label="Seif, the cartoon host of The Spread, in his blue jacket" xmlns="http://www.w3.org/2000/svg">
        ${defsMarkup(uid)}
        <g class="guide-bob">
          ${bodyMarkup(uid)}
          ${back}
          ${torsoMarkup(uid)}
          <!-- ============ HEAD (stylised portrait, jaw trimmed behind torso) ============ -->
          <g transform="translate(360 316)">
            <g class="head-rot">
              <g transform="translate(-360 -316)">
                <g transform="translate(202 6) scale(0.3545568)">
                  <g clip-path="url(#headClip-${uid})">
                    <image href="${HEAD_SRC}" x="0" y="0" width="801" height="1035" preserveAspectRatio="none"/>
                  </g>
                </g>
              </g>
            </g>
          </g>
          ${front}
        </g>
      </svg>`;
  }

  /* ---------- speech bubble helper --------------------------------------- */

  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const bubbleTimers = new WeakMap();

  function say(bubble, text, opts) {
    if (!bubble) return;
    opts = opts || {};
    const visual = bubble.querySelector('.bubble-visual') || bubble;
    const live = bubble.querySelector('.bubble-live');
    bubble.classList.add('is-speaking');
    if (live) live.textContent = text;
    else bubble.setAttribute('aria-label', text);

    const prev = bubbleTimers.get(bubble);
    if (prev) cancelAnimationFrame(prev);
    if (reduceMotion || opts.instant) {
      visual.textContent = text;
      bubble.classList.remove('is-speaking');
      return;
    }
    const speed = opts.speed || 15;
    const start = performance.now();
    const tick = (now) => {
      const n = Math.min(text.length, Math.floor((now - start) / speed));
      visual.textContent = text.slice(0, n);
      if (n < text.length) {
        bubbleTimers.set(bubble, requestAnimationFrame(tick));
      } else {
        bubble.classList.remove('is-speaking');
      }
    };
    bubbleTimers.set(bubble, requestAnimationFrame(tick));
  }

  /* ---------- mount ------------------------------------------------------- */

  function mount(el, opts) {
    opts = opts || {};
    if (!el) return null;
    const uid = opts.uid || ('g' + (++uidCounter));
    el.classList.add('guide');
    el.dataset.pose = opts.pose || 'idle';
    el.innerHTML = buildSVG(uid);

    const api = {
      el,
      svg: el.querySelector('svg'),
      setPose(name, force) {
        if (POSES.indexOf(name) === -1) name = 'idle';
        if (!force && el.dataset.pose === name) return;
        el.dataset.pose = name;
      },
      getPose() { return el.dataset.pose; },
      say(text, o) { say(opts.bubble || null, text, o); }
    };

    /* click reactions */
    if (opts.lines && opts.lines.length) {
      let idx = 0;
      el.classList.add('is-clickable');
      el.setAttribute('tabindex', '0');
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', opts.clickLabel || 'Click the cartoon host');
      const react = () => {
        const item = opts.lines[idx % opts.lines.length];
        idx += 1;
        api.setPose(item.pose || 'wave');
        api.say(item.text);
        el.classList.remove('is-poked');
        void el.offsetWidth;
        el.classList.add('is-poked');
      };
      el.addEventListener('click', react);
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); react(); }
      });
    }

    /* the head stays upright and centred on the shoulders in every pose */

    return api;
  }

  function mountAll(root) {
    root = root || document;
    root.querySelectorAll('[data-guide]').forEach((el) => {
      if (el.dataset.guideReady) return;
      el.dataset.guideReady = '1';
      let cfg = {};
      try { cfg = JSON.parse(el.dataset.guide || '{}'); } catch (e) { /* noop */ }
      const bubble = cfg.bubble ? document.querySelector(cfg.bubble) : null;
      const lines = cfg.lines || null;
      mount(el, {
        pose: el.dataset.pose || cfg.pose || 'idle',
        bubble,
        lines,
        clickLabel: cfg.clickLabel
      });
    });
  }

  window.Guide = { mount, mountAll, say, POSES };
})();
