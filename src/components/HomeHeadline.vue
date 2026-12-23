<template>
  <svg class="slogan" role="img" viewBox="0 0 625 278">
    <defs>
      <linearGradient id="headlineGradient" x1="0" y1="0" x2=".85" y2=".65">
        <stop stop-color="#00d8ba"/><stop offset="1" stop-color="var(--headline-end,#00afc8)"/>
      </linearGradient>
      <g id="headlineText" stroke-linejoin="round">
        <text transform="translate(28 105) skewX(-8)" fill="var(--headline-ink,#222359)" font-family="Noto Sans JP,Hiragino Kaku Gothic ProN,Yu Gothic,Meiryo,sans-serif" font-size="109" textLength="436" lengthAdjust="spacingAndGlyphs">みんなで</text>
        <text transform="translate(7 216) skewX(-9)" fill="url(#headlineGradient)" font-family="Segoe UI Black,Arial Black,Noto Sans JP,sans-serif" font-size="124" textLength="543" lengthAdjust="spacingAndGlyphs">Wonderhoy</text>
        <path fill="#ff4389" d="M578 125l36-5-30 62-20 2zM567 189c21-3 20 24-2 27-21 3-20-24 2-27Z"/>
      </g>
    </defs>
    <path fill="#ffda38" d="M96 251Q265 220 600 232 442 245 242 265L285 251 105 266l16-10-50 5Z"/>
    <g stroke-linecap="round" stroke-linejoin="round">
      <use href="#headlineText" stroke="var(--headline-shadow,#8b94eb)" opacity=".31" stroke-width="15" transform="translate(1 7)"/>
      <use href="#headlineText" stroke="var(--headline-outline,#fff)" stroke-width="14"/>
      <use href="#headlineText"/>
    </g>
    <path fill="#ffdb3a" stroke="white" stroke-width="4" d="M521 30q2 32 32 39-32 2-45 33-2-29-29-36 30-2 42-36Z"/>
    <path fill="#05d7c0" d="M560 9q1 15 17 19-17 2-24 18-1-16-15-18 16-3 22-19Z"/>
  </svg>
</template>
