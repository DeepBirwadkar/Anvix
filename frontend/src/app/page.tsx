"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";

/* ─────────────────────────────────────────────────────────────
   ANVIX landing page: cartoon study buddy
   - One recurring character, Nib, with a few moods
   - Ink + cream base with one warm accent
   - A "study place" map and a lesson player (albums and tracks)
   - Light CSS only, no WebGL. Reduced motion is respected.
   Sound files are optional: if /public/sounds/<file>.mp3 is missing, the player
   uses a short built-in chime and still runs, so nothing looks broken.
   ───────────────────────────────────────────────────────────── */

const CSS = String.raw`@import url('https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Nunito:wght@400;600;700;800&display=swap');

:root {
  --cream: #fff7e8;
  --paper: #fffdf7;
  --ink: #1d1b2e;
  --ink-2: #3c3852;
  --ink-soft: #5b5670;
  --accent: #ffc53d;
  --green: #2fb27a;
  --display: "Fredoka", "Nunito", system-ui, sans-serif;
  --body: "Nunito", system-ui, Arial, sans-serif;
  /* the cartoon cursor is defined once here: a tiny Nib, pink over things you can click */
  --cursor: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'%3E%3Cg transform='translate(16 16) rotate(-45) scale(.14) translate(-100 -100)'%3E%3Cpath d='M100 14C112 36 150 60 158 110C166 160 136 186 100 186C64 186 34 160 42 110C50 60 88 36 100 14Z' fill='%23ffc53d' stroke='%231d1b2e' stroke-width='16' stroke-linejoin='round'/%3E%3Cpath d='M100 8 116 50H84Z' fill='%231d1b2e' stroke='%231d1b2e' stroke-width='10' stroke-linejoin='round'/%3E%3Cellipse cx='76' cy='116' rx='11' ry='14' fill='%231d1b2e'/%3E%3Cellipse cx='124' cy='116' rx='11' ry='14' fill='%231d1b2e'/%3E%3Ccircle cx='80' cy='110' r='4.5' fill='%23fff'/%3E%3Ccircle cx='128' cy='110' r='4.5' fill='%23fff'/%3E%3Cpath d='M84 140Q100 158 116 140' fill='none' stroke='%231d1b2e' stroke-width='9' stroke-linecap='round'/%3E%3C/g%3E%3C/svg%3E") 7 7, auto;
  --cursor-link: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'%3E%3Cg transform='translate(16 16) rotate(-45) scale(.14) translate(-100 -100)'%3E%3Cpath d='M100 14C112 36 150 60 158 110C166 160 136 186 100 186C64 186 34 160 42 110C50 60 88 36 100 14Z' fill='%23ff8fb1' stroke='%231d1b2e' stroke-width='16' stroke-linejoin='round'/%3E%3Cpath d='M100 8 116 50H84Z' fill='%231d1b2e' stroke='%231d1b2e' stroke-width='10' stroke-linejoin='round'/%3E%3Cellipse cx='76' cy='116' rx='11' ry='14' fill='%231d1b2e'/%3E%3Cellipse cx='124' cy='116' rx='11' ry='14' fill='%231d1b2e'/%3E%3Ccircle cx='80' cy='110' r='4.5' fill='%23fff'/%3E%3Ccircle cx='128' cy='110' r='4.5' fill='%23fff'/%3E%3Cpath d='M84 140Q100 158 116 140' fill='none' stroke='%231d1b2e' stroke-width='9' stroke-linecap='round'/%3E%3C/g%3E%3C/svg%3E") 7 7, pointer;
}

* { box-sizing: border-box; }
html { scroll-behavior: smooth; scroll-padding-top: 96px; }
body { margin: 0; background: var(--cream); color: var(--ink); font-family: var(--body); font-size: 18px; line-height: 1.6; -webkit-font-smoothing: antialiased; }
a { color: inherit; text-decoration: none; }
html, body { cursor: var(--cursor); }
a, button, [role="button"], summary, label, select, input[type="range"], input[type="color"], input[type="checkbox"], .btn, .room, .track, .ctl, .bk-cover { cursor: var(--cursor-link) !important; }
button:disabled { cursor: not-allowed !important; }
input:not([type]), input[type="text"], textarea { cursor: text !important; }

button { font: inherit; color: inherit; }
h1, h2, h3, p, ol, ul, figure { margin-top: 0; }
h1, h2, h3 { font-family: var(--display); color: var(--ink); line-height: 1.1; }
h1 { font-size: clamp(42px, 6vw, 74px); font-weight: 700; letter-spacing: -.01em; margin-bottom: 20px; }
h2 { font-size: clamp(32px, 4.2vw, 50px); font-weight: 700; margin-bottom: 14px; }
h3 { font-size: 24px; font-weight: 600; margin-bottom: 6px; }
p { color: var(--ink-2); }
:focus-visible { outline: 3px solid var(--ink); outline-offset: 3px; border-radius: 10px; }
.skip { position: absolute; left: -999px; top: 8px; z-index: 100; padding: 10px 16px; border: 3px solid var(--ink); border-radius: 14px; background: var(--accent); font-weight: 800; }
.skip:focus { left: 12px; }

.wrap { width: min(1140px, calc(100% - 40px)); margin: 0 auto; }

/* buttons: chunky, with a pressable bottom edge */
.btn { display: inline-flex; align-items: center; justify-content: center; gap: 10px; min-height: 56px; padding: 0 28px; border: 3px solid var(--ink); border-radius: 18px; background: var(--paper); color: var(--ink); font-family: var(--display); font-weight: 600; font-size: 19px; box-shadow: 0 5px 0 var(--ink); transition: transform .08s ease, box-shadow .08s ease; }
.btn:hover { transform: translateY(-2px); box-shadow: 0 7px 0 var(--ink); }
.btn:active { transform: translateY(4px); box-shadow: 0 1px 0 var(--ink); }
.btn-accent { background: var(--accent); }
.btn-ink { background: var(--ink); color: var(--paper); }
.btn-small { min-height: 46px; padding: 0 20px; font-size: 17px; border-radius: 14px; box-shadow: 0 4px 0 var(--ink); }
.btn-small:active { box-shadow: 0 0 0 var(--ink); }

/* header */
.top { position: sticky; top: 0; z-index: 30; background: var(--cream); border-bottom: 3px solid var(--ink); }
.top-in { height: 78px; display: flex; align-items: center; justify-content: space-between; gap: 20px; }
.brand { display: inline-flex; align-items: center; gap: 10px; font-family: var(--display); font-size: 30px; font-weight: 700; color: var(--ink); }
.brand-dot { width: 40px; height: 40px; border: 3px solid var(--ink); border-radius: 50% 50% 50% 8%; background: var(--accent); display: grid; place-items: center; font-size: 20px; }
.nav { display: flex; gap: 6px; }
.nav a { padding: 10px 14px; border-radius: 12px; font-weight: 700; color: var(--ink-2); }
.nav a:hover { background: var(--paper); color: var(--ink); }
.top-actions { display: flex; align-items: center; gap: 10px; }
.log { font-weight: 800; padding: 10px 12px; color: var(--ink); }
.menu-btn { display: none; width: 48px; height: 48px; border: 3px solid var(--ink); border-radius: 14px; background: var(--paper); cursor: pointer; }
.menu-panel { display: none; flex-direction: column; gap: 4px; padding: 10px 0 16px; border-top: 3px solid var(--ink); }
.menu-panel a { padding: 14px; border-radius: 12px; font-weight: 800; background: var(--paper); border: 2px solid var(--ink); }

/* Nib, the mascot */
.nib { display: block; width: 100%; height: auto; overflow: visible; }
.nib .bob { transform-origin: 100px 180px; animation: bob 3.6s ease-in-out infinite; }
.nib .blink { transform-origin: center; animation: blink 5s infinite; }
.nib .arm { transition: transform .4s ease; }
.nib .arm-l { transform-origin: 46px 122px; }
.nib .arm-r { transform-origin: 154px 122px; }
.nib-cheer .arm-l { transform: rotate(22deg); } .nib-cheer .arm-r { transform: rotate(-22deg); }
.nib-cheer .bob { animation: hop .7s ease-in-out infinite; }
.nib-think .look { transform: translate(6px, -6px); transition: transform .4s ease; }
.nib-sleep .bob { animation-duration: 6s; }
@keyframes bob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
@keyframes hop { 0%,100% { transform: translateY(0) scale(1,1); } 40% { transform: translateY(-14px) scale(.97,1.04); } 70% { transform: translateY(0) scale(1.04,.96); } }
@keyframes blink { 0%, 94%, 100% { transform: scaleY(1); } 96% { transform: scaleY(.1); } }

/* hero */
.hero { display: grid; grid-template-columns: 1.1fr .9fr; gap: 48px; align-items: center; padding: 56px 0 80px; }
.hero-copy > p { font-size: 21px; max-width: 30em; margin-bottom: 30px; }
.hero-actions { display: flex; gap: 14px; flex-wrap: wrap; align-items: center; }
.hero-note { margin-top: 22px; font-weight: 700; color: var(--ink-soft); font-size: 16px; }
.hero-stage { position: relative; background: var(--paper); border: 3px solid var(--ink); border-radius: 32px; padding: 28px 24px 22px; box-shadow: 0 10px 0 var(--ink); }
.bubble { position: relative; background: var(--paper); border: 3px solid var(--ink); border-radius: 20px; padding: 14px 18px; font-weight: 700; color: var(--ink); margin-bottom: 14px; min-height: 64px; }
.bubble::after { content: ""; position: absolute; left: 36px; bottom: -14px; width: 22px; height: 22px; background: var(--paper); border-right: 3px solid var(--ink); border-bottom: 3px solid var(--ink); transform: rotate(45deg); }
.today { margin-top: 18px; padding: 14px 16px; border: 3px solid var(--ink); border-radius: 18px; background: var(--cream); }
.today-row { display: flex; justify-content: space-between; font-weight: 800; color: var(--ink); font-size: 16px; }
.bar { height: 16px; margin-top: 10px; border: 3px solid var(--ink); border-radius: 999px; background: var(--paper); overflow: hidden; }
.bar i { display: block; height: 100%; width: 60%; background: var(--green); border-right: 3px solid var(--ink); }

/* section frame */
.section { padding: 84px 0; border-top: 3px solid var(--ink); }
.section-head { max-width: 40em; margin-bottom: 36px; }
.section-head p { font-size: 19px; }

/* study place map */
.map { display: grid; grid-template-columns: 1.25fr .85fr; gap: 32px; align-items: stretch; }
.world { position: relative; display: flex; flex-direction: column; background: var(--paper); border: 3px solid var(--ink); border-radius: 28px; padding: 22px; box-shadow: 0 10px 0 var(--ink); }
.world-hint { display: inline-flex; align-self: flex-start; align-items: center; gap: 8px; margin: 0 0 14px; padding: 6px 14px; border: 3px solid var(--ink); border-radius: 999px; background: #fff1c2; font-family: var(--display); font-weight: 600; font-size: 16px; color: var(--ink); }
.world-ground { position: relative; flex: 1; min-height: 330px; border: 3px solid var(--ink); border-radius: 22px; overflow: hidden; background: radial-gradient(circle at 12% 14%, #fff 0 22px, transparent 23px), radial-gradient(circle at 17% 14%, #fff 0 16px, transparent 17px), radial-gradient(circle at 88% 10%, #fff 0 18px, transparent 19px), linear-gradient(#cfeaff 0 70%, #bfe9cf 70%); margin-bottom: 18px; }
.world-ground::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 64px; background: #7fd8b0; border-top: 3px solid var(--ink); }
.world-path { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 0; pointer-events: none; }
.world-path path { fill: none; stroke: var(--ink); stroke-width: 4; stroke-dasharray: 3 11; stroke-linecap: round; vector-effect: non-scaling-stroke; opacity: .55; }
.room { position: absolute; z-index: 1; width: 112px; min-height: 112px; padding: 14px 8px 10px; border: 3px solid var(--ink); border-radius: 20px; background: var(--paper); box-shadow: 0 6px 0 var(--ink); font-family: var(--display); font-weight: 600; font-size: 17px; line-height: 1.15; text-align: center; color: var(--ink); translate: -50% 0; transition: transform .12s ease, box-shadow .12s ease, background .2s ease; }
.room:hover { transform: translateY(-4px); box-shadow: 0 10px 0 var(--ink); }
.room[aria-pressed="true"] { background: var(--c, var(--accent)); transform: translateY(4px); box-shadow: 0 2px 0 var(--ink); }
.room-no { position: absolute; top: -13px; left: -13px; display: grid; place-items: center; width: 28px; height: 28px; border: 3px solid var(--ink); border-radius: 50%; background: var(--c, var(--accent)); font-size: 14px; font-weight: 700; }
.room[aria-pressed="true"] .room-no { background: #fffdf7; }
.room-ico { display: block; margin: 0 auto 6px; width: 40px; height: 40px; }
.vicon { display: inline-block; vertical-align: middle; flex: none; overflow: visible; }
.deco { position: absolute; pointer-events: none; z-index: 2; }
.walker { position: absolute; z-index: 3; bottom: 4px; width: 92px; transition: left .7s cubic-bezier(.3,.8,.3,1); transform: translateX(-50%); pointer-events: none; }
.world-desc { font-size: 19px; color: var(--ink); font-weight: 700; margin: 0; }

.room-panel { display: flex; flex-direction: column; border: 3px solid var(--ink); border-radius: 28px; background: var(--paper); padding: 0; overflow: hidden; box-shadow: 0 10px 0 var(--ink); }
.room-panel-top { display: flex; align-items: center; gap: 14px; padding: 20px 24px; border-bottom: 3px solid var(--ink); background: var(--c, var(--accent)); transition: background .25s ease; }
.room-panel-ico { display: grid; place-items: center; flex: none; width: 62px; height: 62px; border: 3px solid var(--ink); border-radius: 18px; background: #fffdf7; box-shadow: 0 4px 0 var(--ink); }
.room-step { margin: 0 0 2px; font-family: var(--display); font-weight: 600; font-size: 15px; letter-spacing: .04em; text-transform: uppercase; color: var(--ink); }
.room-panel h3 { margin: 0; font-size: 28px; line-height: 1.1; }
.room-body { flex: 1; padding: 22px 24px 8px; }
.room-body > p { margin: 0; color: var(--ink); font-weight: 600; font-size: 18px; line-height: 1.5; }
.room-panel ul { list-style: none; padding: 0; margin: 18px 0 0; }
.room-panel li { position: relative; margin-bottom: 12px; padding-left: 34px; color: var(--ink); font-weight: 700; font-size: 17px; line-height: 1.4; }
.room-panel li::before { content: "\2713"; position: absolute; left: 0; top: -1px; display: grid; place-items: center; width: 24px; height: 24px; border: 2.5px solid var(--ink); border-radius: 50%; background: var(--c, var(--accent)); font-size: 13px; font-weight: 800; }
.room-nav { display: flex; gap: 12px; padding: 14px 24px 24px; }
.room-nav button { flex: 1; padding: 12px 14px; border: 3px solid var(--ink); border-radius: 999px; background: var(--paper); box-shadow: 0 4px 0 var(--ink); font-family: var(--display); font-weight: 600; font-size: 17px; color: var(--ink); transition: transform .1s ease, box-shadow .1s ease; }
.room-nav button.next { background: var(--accent); }
.room-nav button:hover { transform: translateY(-2px); box-shadow: 0 6px 0 var(--ink); }
.room-nav button:active { transform: translateY(3px); box-shadow: 0 1px 0 var(--ink); }

/* lesson player (music-player style) */
.player { display: grid; grid-template-columns: 1fr 1.1fr; border: 3px solid var(--ink); border-radius: 32px; background: var(--paper); overflow: hidden; box-shadow: 0 10px 0 var(--ink); }
.album { position: relative; padding: 32px; display: flex; flex-direction: column; justify-content: space-between; gap: 18px; min-height: 480px; background-color: var(--album, #ffc53d); background-image: radial-gradient(circle, rgba(29,27,46,.14) 2px, transparent 2.5px); background-size: 26px 26px; border-right: 3px solid var(--ink); transition: background-color .35s ease; }
.album-tag { display: inline-block; padding: 6px 14px; border: 3px solid var(--ink); border-radius: 999px; background: var(--paper); font-weight: 800; font-size: 15px; color: var(--ink); }
.album h3 { font-size: 38px; margin: 16px 0 6px; color: var(--ink); }
.album p { color: var(--ink); font-weight: 600; margin: 0; }
.disc-wrap { position: relative; width: min(230px, 62%); aspect-ratio: 1; margin: 0 auto; }
.disc { position: absolute; inset: 0; border-radius: 50%; border: 3px solid var(--ink); background: repeating-radial-gradient(circle at center, #1d1b2e 0 5px, #2e2c47 5px 7px); box-shadow: 0 7px 0 var(--ink); }
.disc::before { content: ""; position: absolute; inset: 0; border-radius: 50%; background: conic-gradient(from 0deg, transparent 0 18%, rgba(255,255,255,.38) 24%, transparent 30% 68%, rgba(255,255,255,.26) 74%, transparent 80%); }
.disc::after { content: ""; position: absolute; inset: 31%; border-radius: 50%; background: var(--album, #ffc53d); border: 3px solid var(--ink); }
.disc-wrap.spin .disc { animation: spin 4.5s linear infinite; }
.disc-nib { position: absolute; left: 50%; top: 50%; width: 74px; transform: translate(-50%, -46%); z-index: 1; }
@keyframes spin { to { transform: rotate(360deg); } }
.now { display: flex; align-items: center; font-weight: 800; color: var(--ink); font-size: 17px; }
.sound-note { margin: 10px 0 0; padding: 8px 12px; border: 3px solid var(--ink); border-radius: 14px; background: #fff1c2; font-weight: 700; font-size: 15px; line-height: 1.4; color: var(--ink); }
.eq { display: inline-flex; align-items: flex-end; gap: 3px; height: 18px; margin-right: 10px; flex: none; }
.eq i { display: block; width: 4px; height: 28%; border-radius: 2px; background: var(--ink); }
.eq.on i { animation: eq .9s ease-in-out infinite; }
.eq i:nth-child(2) { animation-delay: .15s; } .eq i:nth-child(3) { animation-delay: .3s; } .eq i:nth-child(4) { animation-delay: .45s; }
.eq-sm { height: 16px; margin: 0; } .eq-sm i { width: 3px; }
@keyframes eq { 0%, 100% { height: 25%; } 50% { height: 100%; } }
.progress { margin-top: 14px; }
.progress-bar { height: 16px; border: 3px solid var(--ink); border-radius: 999px; background: var(--paper); overflow: hidden; }
.progress-bar i { display: block; height: 100%; background: var(--ink); transition: width .25s linear; }
.controls { display: flex; gap: 12px; align-items: center; margin-top: 18px; }
.ctl { width: 60px; height: 60px; display: grid; place-items: center; border: 3px solid var(--ink); border-radius: 50%; background: var(--paper); color: var(--ink); box-shadow: 0 4px 0 var(--ink); transition: transform .08s ease, box-shadow .08s ease; }
.ctl:hover { transform: translateY(-2px); box-shadow: 0 6px 0 var(--ink); }
.ctl:active { transform: translateY(3px); box-shadow: none; }
.ctl-main { width: 76px; height: 76px; background: var(--ink); color: var(--paper); }
.tracks { padding: 28px 30px; display: flex; flex-direction: column; }
.album-select { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 18px; }
.album-select button { min-height: 44px; padding: 8px 16px; border: 3px solid var(--ink); border-radius: 999px; background: var(--paper); font-weight: 800; font-size: 15px; color: var(--ink); transition: background .15s ease; }
.album-select button:hover { background: var(--cream); }
.album-select button[aria-pressed="true"] { background: var(--ink); color: var(--paper); }
.track-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
.track { display: flex; align-items: center; gap: 14px; width: 100%; padding: 14px 16px; border: 3px solid var(--ink); border-radius: 18px; background: var(--paper); text-align: left; font-weight: 800; font-size: 18px; color: var(--ink); transition: background .15s ease, transform .12s ease; }
.track:hover { background: var(--cream); transform: translateX(3px); }
.track[aria-current="true"] { background: color-mix(in srgb, var(--album, #ffc53d) 26%, #fffdf7); box-shadow: 0 4px 0 var(--ink); }
.track-n { width: 36px; height: 36px; border-radius: 50%; border: 3px solid var(--ink); display: grid; place-items: center; flex-shrink: 0; font-size: 15px; }
.track[aria-current="true"] .track-n { background: var(--ink); color: var(--paper); }
.track-meta { font-size: 14px; color: var(--ink-soft); font-weight: 700; }
.lesson-card { margin-top: 20px; display: flex; gap: 14px; align-items: center; padding: 16px 18px; border: 3px solid var(--ink); border-radius: 22px; background: var(--cream); }
.lesson-nib { width: 64px; flex: none; }
.lesson-h { font-family: var(--display); font-weight: 600; font-size: 15px; color: var(--ink-soft); margin: 0 0 2px; }
.lesson-t { margin: 0; font-weight: 700; color: var(--ink); font-size: 17px; line-height: 1.45; }

/* FAQ */
.faq { display: grid; grid-template-columns: .8fr 1.2fr; gap: 48px; }
.faq-list { display: grid; gap: 12px; align-content: start; }
.faq-item { border: 3px solid var(--ink); border-radius: 18px; background: var(--paper); overflow: hidden; }
.faq-item button { width: 100%; min-height: 64px; display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 14px 20px; border: 0; background: transparent; text-align: left; font-family: var(--display); font-size: 20px; font-weight: 600; color: var(--ink); }
.faq-item button b { width: 34px; height: 34px; border: 3px solid var(--ink); border-radius: 50%; display: grid; place-items: center; background: var(--accent); flex-shrink: 0; font-size: 20px; line-height: 1; }
.faq-a { display: grid; grid-template-rows: 0fr; transition: grid-template-rows .3s ease; }
.faq-open .faq-a { grid-template-rows: 1fr; }
.faq-a > div { overflow: hidden; min-height: 0; }
.faq-a p { margin: 0; padding: 0 20px 20px; font-size: 17px; }

/* closing */
.closing { position: relative; display: grid; grid-template-columns: auto 1fr; gap: 36px; align-items: center; background: var(--accent); border: 3px solid var(--ink); border-radius: 32px; padding: 44px; box-shadow: 0 10px 0 var(--ink); margin-bottom: 72px; }
.closing h2 { margin-bottom: 10px; }
.closing p { color: var(--ink); font-size: 19px; font-weight: 600; margin-bottom: 22px; }

/* footer */
.foot { border-top: 3px solid var(--ink); padding: 34px 0 40px; }
.foot-in { display: flex; justify-content: space-between; align-items: center; gap: 20px; flex-wrap: wrap; }
.foot-links { display: flex; gap: 18px; font-weight: 800; }
.foot-links a { padding: 8px 0; }
.foot-links a:hover { text-decoration: underline; text-decoration-thickness: 3px; text-underline-offset: 5px; }
.foot p { font-size: 15px; margin: 18px 0 0; color: var(--ink-soft); }

/* stickers: die-cut look. They are toys: drag and throw them. Not focusable, so they never get in the way of the keyboard. */
main { position: relative; overflow-x: clip; }
.section, .faq { position: relative; }
.sticker { position: absolute; z-index: 5; display: grid; place-items: center; transform: translate(var(--dx, 0px), var(--dy, 0px)) rotate(calc(var(--rot, 0deg) + var(--tilt, 0deg))); transition: transform .2s cubic-bezier(.3, 1.6, .5, 1); touch-action: none; user-select: none; -webkit-user-select: none; cursor: grab !important; }
.sticker svg, .sticker-img { display: block; filter: drop-shadow(3px 0 0 #fff) drop-shadow(-3px 0 0 #fff) drop-shadow(0 3px 0 #fff) drop-shadow(0 -3px 0 #fff) drop-shadow(0 6px 0 rgba(29, 27, 46, .3)); }
.sticker-img { object-fit: contain; }
.sticker:hover { transform: translate(var(--dx, 0px), var(--dy, 0px)) rotate(calc(var(--rot, 0deg) + var(--tilt, 0deg) + 9deg)) scale(1.15); }
.sticker-hop { animation: sticker-hop .55s ease-out; }
.sticker-settle { animation: sticker-settle .42s ease-out; }
@keyframes sticker-hop { 0% { translate: 0 0; } 35% { translate: 0 -26px; } 65% { translate: 0 0; } 82% { translate: 0 -8px; } 100% { translate: 0 0; } }
@keyframes sticker-settle { 0% { scale: 1.2; } 45% { scale: .88; } 75% { scale: 1.05; } 100% { scale: 1; } }
.sticker.sticker-drag { z-index: 60; transition: none; cursor: grabbing !important; transform: translate(var(--dx, 0px), var(--dy, 0px)) rotate(calc(var(--rot, 0deg) + var(--tilt, 0deg))) scale(1.16); }
.sticker.sticker-drag svg, .sticker.sticker-drag .sticker-img { filter: drop-shadow(3px 0 0 #fff) drop-shadow(-3px 0 0 #fff) drop-shadow(0 3px 0 #fff) drop-shadow(0 -3px 0 #fff) drop-shadow(0 16px 6px rgba(29, 27, 46, .32)); }
.sticker.sticker-drag .sticker-tip { opacity: 0; }
.sticker-tip { position: absolute; top: calc(100% + 10px); left: 50%; transform: translateX(-50%) rotate(calc(var(--rot, 0deg) * -1)); white-space: nowrap; padding: 6px 16px 7px; border: 3px solid var(--ink); border-radius: 18px; text-align: center; line-height: 1.25; background: var(--paper); box-shadow: 0 3px 0 var(--ink); font-family: var(--display); font-weight: 600; font-size: 15px; color: var(--ink); opacity: 0; pointer-events: none; transition: opacity .15s ease; }
.sticker:hover .sticker-tip { opacity: 1; }
.sticker-tip small { display: block; font-family: var(--body); font-weight: 700; font-size: 12px; color: var(--ink-soft); }

/* features */
.features { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; }
.feature { position: relative; padding: 26px 24px 30px; border: 3px solid var(--ink); border-radius: 26px; background: var(--tint, #fffdf7); box-shadow: 0 8px 0 var(--ink); transition: transform .15s ease, box-shadow .15s ease; }
.feature:hover { transform: translateY(-4px) rotate(-.6deg); box-shadow: 0 12px 0 var(--ink); }
.feature-icon { display: grid; place-items: center; width: 70px; height: 70px; margin-bottom: 18px; border: 3px solid var(--ink); border-radius: 22px; background: #fffdf7; box-shadow: 0 4px 0 var(--ink); }
.feature h3 { font-size: 26px; margin-bottom: 8px; }
.feature p { margin: 0; color: var(--ink); font-weight: 600; font-size: 17px; line-height: 1.55; }
@media (max-width: 920px) { .features { grid-template-columns: repeat(2, 1fr); } }
@media (max-width: 560px) { .features { grid-template-columns: 1fr; } .feature h3 { font-size: 24px; } }
@media (max-width: 700px) {
  .sticker-wide { display: none; }
  .sticker svg, .sticker-img { width: 46px; height: 46px; }
  .section .sticker { top: 8px !important; right: 12px !important; left: auto !important; }
}

/* responsive */
@media (max-width: 920px) {
  .nav, .log { display: none; }
  .menu-btn { display: grid; place-items: center; }
  .menu-panel.open { display: flex; }
  .hero, .map, .faq { grid-template-columns: 1fr; gap: 36px; }
  .hero { padding: 36px 0 60px; }
  .player { grid-template-columns: 1fr; }
  .album { border-right: 0; border-bottom: 3px solid var(--ink); min-height: 0; }
  .closing { grid-template-columns: 1fr; text-align: center; padding: 32px 24px; }
  .closing .nib { max-width: 150px; margin: 0 auto; }
}
@media (max-width: 560px) {
  body { font-size: 17px; }
  .wrap { width: calc(100% - 28px); }
  .hero-copy > p { font-size: 18px; }
  .hero-actions .btn { width: 100%; }
  .world { padding: 16px; }
  .world-ground { min-height: 340px; }
  .room { width: 68px; min-height: 84px; padding: 12px 2px 8px; font-size: 13px; }
  .room-ico { width: 28px; height: 28px; margin-bottom: 4px; }
  .room-no { top: -12px; left: -8px; width: 24px; height: 24px; font-size: 12px; }
  .room-panel h3 { font-size: 24px; }
  .tracks, .album { padding: 22px; }
  .album h3 { font-size: 30px; }
  .section { padding: 60px 0; }
}

/* extra polish */
body { background-image: radial-gradient(circle, rgba(29,27,46,.07) 1.5px, transparent 1.8px); background-size: 28px 28px; }
.hero-stage { background: linear-gradient(180deg, #fffdf7 0%, #fff1c2 100%); }
.feature:nth-child(even):hover { transform: translateY(-4px) rotate(.6deg); }
.faq-item { transition: transform .12s ease, box-shadow .12s ease; }
.faq-item:hover { box-shadow: 0 4px 0 var(--ink); transform: translateY(-2px); }
.btn-accent:focus-visible, .btn:focus-visible { outline-offset: 5px; }

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation: none !important; transition-duration: .01ms !important; scroll-behavior: auto !important; }
}
`;

type Mood = "idle" | "think" | "cheer" | "sleep";

/* Nib: an original pen-nib character. Mood changes the face and pose only. */
function Nib({ mood = "idle", width = 180 }: { mood?: Mood; width?: number }) {
  const labels: Record<Mood, string> = {
    idle: "Nib is smiling",
    think: "Nib is thinking",
    cheer: "Nib is cheering",
    sleep: "Nib is resting",
  };
  const INK = "#1d1b2e";
  const line = { stroke: INK, strokeWidth: 5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const BODY = "M100 14 C112 36 150 60 158 110 C166 160 136 186 100 186 C64 186 34 160 42 110 C50 60 88 36 100 14Z";
  const star = (x: number, y: number, fill: string, k = 1) => (
    <path key={`${x}-${y}`} transform={`translate(${x} ${y}) scale(${k})`} d="M0 -9 L2.6 -2.6 L9 0 L2.6 2.6 L0 9 L-2.6 2.6 L-9 0 L-2.6 -2.6Z" fill={fill} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
  );
  return (
    <svg className={`nib nib-${mood}`} viewBox="0 0 200 200" style={{ maxWidth: width }} role="img" aria-label={labels[mood]}>
      <ellipse cx="100" cy="193" rx="46" ry="5.5" fill={INK} opacity=".14" />
      <g className="bob">
        <ellipse cx="78" cy="185" rx="15" ry="7" fill="#f5a800" {...line} strokeWidth={4} />
        <ellipse cx="122" cy="185" rx="15" ry="7" fill="#f5a800" {...line} strokeWidth={4} />

        <g className="arm arm-l">
          <path d="M44 122 C20 116 14 96 24 82" fill="none" {...line} strokeWidth={6} />
          <circle cx="24" cy="80" r="8" fill="#ffc53d" {...line} strokeWidth={4} />
        </g>
        <g className="arm arm-r">
          <path d="M156 122 C180 116 186 96 176 82" fill="none" {...line} strokeWidth={6} />
          <circle cx="176" cy="80" r="8" fill="#ffc53d" {...line} strokeWidth={4} />
        </g>

        <path d={BODY} fill="#ffc53d" />
        <path d="M44 128 C52 164 74 180 100 180 C126 180 148 164 156 128 C140 156 120 166 100 166 C80 166 60 156 44 128Z" fill="#f5a800" opacity=".55" />
        <path d="M62 98 C64 80 74 64 88 52" fill="none" stroke="#fff2b8" strokeWidth="7" strokeLinecap="round" />
        <circle cx="58" cy="114" r="3.5" fill="#fff2b8" />
        <path d={BODY} fill="none" {...line} strokeWidth={5.5} />

        <path d="M100 6 L115 48 L85 48Z" fill={INK} {...line} strokeWidth={4} />
        <path d="M100 18 V37" fill="none" stroke="#fffdf7" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="100" cy="40" r="3.6" fill="#fffdf7" />

        {mood === "think" && (
          <g fill="none" {...line} strokeWidth={4}>
            <path d="M62 92 Q74 86 88 92" />
            <path d="M114 84 Q126 78 138 84" />
          </g>
        )}
        {mood === "cheer" && (
          <g fill="none" {...line} strokeWidth={4}>
            <path d="M64 88 Q76 80 88 88" />
            <path d="M112 88 Q124 80 136 88" />
          </g>
        )}

        {mood === "sleep" ? (
          <g fill="none" {...line} strokeWidth={5}>
            <path d="M64 112 Q76 124 88 112" />
            <path d="M112 112 Q124 124 136 112" />
          </g>
        ) : (
          <g className="blink">
            <g className="look">
              <ellipse cx="76" cy="112" rx="11" ry="13" fill={INK} />
              <ellipse cx="124" cy="112" rx="11" ry="13" fill={INK} />
              <circle cx="80" cy="106" r="4.6" fill="#fffdf7" />
              <circle cx="128" cy="106" r="4.6" fill="#fffdf7" />
              <circle cx="72" cy="118" r="2" fill="#fffdf7" />
              <circle cx="120" cy="118" r="2" fill="#fffdf7" />
            </g>
          </g>
        )}

        <ellipse cx="58" cy="134" rx="9" ry="6" fill="#ff7f8f" opacity=".6" />
        <ellipse cx="142" cy="134" rx="9" ry="6" fill="#ff7f8f" opacity=".6" />

        {mood === "cheer" ? (
          <>
            <path d="M82 132 Q100 168 118 132 Z" fill={INK} stroke={INK} strokeWidth={4} strokeLinejoin="round" />
            <path d="M91 143 Q100 137 109 143 Q100 149 91 143Z" fill="#ff7a8a" />
          </>
        ) : mood === "think" ? (
          <path d="M88 140 Q94 134 100 140 T112 140" fill="none" {...line} strokeWidth={4.5} />
        ) : mood === "sleep" ? (
          <ellipse cx="100" cy="142" rx="5" ry="4" fill={INK} />
        ) : (
          <path d="M84 134 Q100 152 116 134" fill="none" {...line} strokeWidth={5} />
        )}
      </g>

      {mood === "cheer" && (<>{star(28, 36, "#ff8fb1", 1.1)}{star(176, 40, "#7fd8b0", 1)}{star(160, 14, "#fffdf7", .7)}</>)}
      {mood === "think" && (
        <g fill="#fffdf7" stroke={INK} strokeWidth={3}>
          <circle cx="150" cy="44" r="3" />
          <circle cx="161" cy="32" r="4.5" />
          <circle cx="176" cy="16" r="7" />
        </g>
      )}
      {mood === "sleep" && (
        <g fontFamily="Fredoka, sans-serif" fontWeight="700" fill={INK}>
          <text x="150" y="56" fontSize="26">z</text>
          <text x="166" y="38" fontSize="20">z</text>
          <text x="178" y="24" fontSize="14">z</text>
        </g>
      )}
    </svg>
  );
}

/* The study places. Nib walks to whichever one is picked. */
const rooms = [
  { id: "notes", label: "Notes", icon: "notes", x: 14, color: "#ffc53d", mood: "idle" as Mood, title: "The notes room", desc: "Add your notes or book pages. Anvix makes short study material you can search.", points: ["Upload photos, PDFs or scans", "Check the text before you study", "Mark the important parts"] },
  { id: "practice", label: "Practice", icon: "practice", x: 38, color: "#ff8fb1", mood: "think" as Mood, title: "The practice room", desc: "Answer questions out loud or on paper. Try first, then check the answer.", points: ["Short answers and real-life examples", "See the model answer after you try", "Be honest about what you got right"] },
  { id: "review", label: "Review", icon: "review", x: 62, color: "#7fd8b0", mood: "cheer" as Mood, title: "The review room", desc: "Anvix brings back the topics you are about to forget.", points: ["Study for a few minutes at a time", "Topics come back on a schedule", "See what needs more practice"] },
  { id: "exam", label: "Exam day", icon: "flag", x: 84, color: "#8ec5ff", mood: "sleep" as Mood, title: "Exam day", desc: "A short recap of what you learned, so you feel ready.", points: ["A one-page summary for each topic", "Weakest topics first", "Get a good night's sleep"] },
];

/* Albums and tracks, like a music player.
   "sound" is optional: add the file to public/sounds/. If it is missing, a built-in chime plays instead. */
const albums = [
  {
    name: "Operating Systems",
    color: "#ffc53d",
    blurb: "How a computer shares its time and memory.",
    tracks: [
      { title: "Deadlock", length: "0:11", sound: "/sounds/oh-hell-nah.mp3", fx: "Oh hell nah", lesson: "A deadlock is when processes wait for each other forever. It needs four conditions at once." },
      { title: "Paging", length: "0:04", sound: "/sounds/anime-wow.mp3", fx: "Anime wow", lesson: "Paging cuts memory into small equal parts, so programs do not need one big space." },
      { title: "Scheduling", length: "0:13", sound: "/sounds/cid-le-mdc.mp3", fx: "CID", lesson: "The scheduler picks which program runs next. Round robin gives each one a fair turn." },
    ],
  },
  {
    name: "DBMS",
    color: "#ff8fb1",
    blurb: "How databases store and find information.",
    tracks: [
      { title: "Keys", length: "0:01", sound: "/sounds/mac-quack.mp3", fx: "Quack", lesson: "A foreign key links one table to another, using a key from the other table." },
      { title: "Normalisation", length: "0:10", sound: "/sounds/depression-indian.mp3", fx: "Sad song", lesson: "Store each fact in one place. This avoids mistakes when you update data." },
      { title: "Joins", length: "0:12", sound: "/sounds/spiderman-meme-song.mp3", fx: "Spider-Man meme", lesson: "A join combines rows from two tables that share a matching value." },
    ],
  },
  {
    name: "Networks",
    color: "#8ec5ff",
    blurb: "How computers send information to each other.",
    tracks: [
      { title: "TCP vs UDP", length: "0:04", sound: "/sounds/cat-laugh.mp3", fx: "Cat laugh", lesson: "TCP is reliable and checks delivery. UDP is faster but does not check." },
      { title: "OSI layers", length: "0:12", sound: "/sounds/chicken-scream.mp3", fx: "Chicken scream", lesson: "Seven layers, from cables up to the apps you use." },
      { title: "IP address", length: "0:02", sound: "/sounds/fahhh.mp3", fx: "Fahhh", lesson: "An IP address is like a home address for a device, so data knows where to send things." },
    ],
  },
];

const faqs = [
  ["Is Anvix free to start?", "Yes. You can start on the free plan. The pricing page has the latest details."],
  ["Can I use handwritten notes?", "Yes. Take a photo or scan your handwritten notes, then check the text."],
  ["Does Anvix replace teachers?", "No. It helps you practise and revise. Your teacher still teaches the class."],
  ["Is this a company product?", "No. Anvix is an academic project by four diploma students, and it is not sponsored."],
];

const TEAM = ["Deep Birwadkar", "Harshali Kudu", "Ritik Pawar", "Ambuj Yadav"];

/* a short built-in chime, used when a sound file is missing (no files needed) */
function playChime(ctx: AudioContext, seed: number) {
  const notes = [523.25, 659.25, 783.99];
  const t0 = ctx.currentTime;
  notes.forEach((f, k) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "triangle";
    o.frequency.value = f * (1 + (seed % 3) * 0.12);
    const at = t0 + k * 0.12;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.16, at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.36);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(at);
    o.stop(at + 0.4);
  });
}
const lenToSeconds = (s: string) => {
  const [m, sec] = s.split(":").map(Number);
  return (m || 0) * 60 + (sec || 0);
};

/* Vector icons, drawn in the page's ink-outline style. Solid parts use currentColor. */
function VIcon({ name, size = 32, className, style }: { name: string; size?: number; className?: string; style?: React.CSSProperties }) {
  const s = { stroke: "#1d1b2e", strokeWidth: 3, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  let body: React.ReactNode = null;
  switch (name) {
    case "notes":
      body = (<><rect x="10" y="7" width="28" height="34" rx="5" fill="#fffdf7" {...s} /><path d="M17 17h14M17 24h14M17 31h9" fill="none" {...s} /></>);
      break;
    case "practice":
      body = (<><path d="M12 36 14 27 31 10a4 4 0 0 1 6 6L20 33Z" fill="#ffc53d" {...s} /><path d="M28 13l6 6" fill="none" {...s} /></>);
      break;
    case "review":
      body = (<><path d="M36 20a14 14 0 0 0-25-4M11 28a14 14 0 0 0 25 4" fill="none" {...s} /><path d="M10 10v8h8M38 38v-8h-8" fill="none" {...s} /><circle cx="24" cy="24" r="6" fill="#ff8fb1" {...s} /></>);
      break;
    case "flag":
      body = (<><path d="M12 42V7" fill="none" {...s} /><path d="M12 9h24l-6 8 6 8H12Z" fill="#7fd8b0" {...s} /></>);
      break;
    case "play":
      body = <path d="M17 12v24l20-12Z" fill="currentColor" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" />;
      break;
    case "pause":
      body = (<><rect x="13" y="11" width="8" height="26" rx="2" fill="currentColor" /><rect x="27" y="11" width="8" height="26" rx="2" fill="currentColor" /></>);
      break;
    case "prev":
      body = (<><rect x="10" y="12" width="4" height="24" rx="1" fill="currentColor" /><path d="M34 12v24L16 24Z" fill="currentColor" /></>);
      break;
    case "next":
      body = (<><path d="M14 12v24l18-12Z" fill="currentColor" /><rect x="34" y="12" width="4" height="24" rx="1" fill="currentColor" /></>);
      break;
    case "menu":
      body = <path d="M10 15h28M10 24h28M10 33h28" fill="none" {...s} />;
      break;
    case "close":
      body = <path d="M14 14l20 20M34 14 14 34" fill="none" {...s} />;
      break;
    case "nib":
      body = (<><path d="M24 5C27 12 38 17 40 29 42 40 34 44 24 44S6 40 8 29C10 17 21 12 24 5Z" fill="#ffc53d" {...s} /><circle cx="18" cy="29" r="2.6" fill="#1d1b2e" /><circle cx="30" cy="29" r="2.6" fill="#1d1b2e" /><path d="M19 35q5 4 10 0" fill="none" {...s} strokeWidth={2.5} /></>);
      break;
    case "flower":
      body = (<><g fill="#ff8fb1" {...s} strokeWidth={2.5}><circle cx="24" cy="11" r="7" /><circle cx="37" cy="20" r="7" /><circle cx="32" cy="36" r="7" /><circle cx="16" cy="36" r="7" /><circle cx="11" cy="20" r="7" /></g><circle cx="24" cy="24" r="6.5" fill="#ffc53d" {...s} strokeWidth={2.5} /></>);
      break;
    case "bolt":
      body = <path d="M27 4 10 27h11l-3 17 20-25H27Z" fill="#ffc53d" {...s} />;
      break;
    case "star":
      body = <path d="M24 5 29.5 18 43 19 33 28.5 36 42 24 35 12 42 15 28.5 5 19 18.5 18Z" fill="#ffc53d" {...s} />;
      break;
    case "bulb":
      body = (<><path d="M24 6a12 12 0 0 0-7 21.8V33h14v-5.2A12 12 0 0 0 24 6Z" fill="#ffe08a" {...s} /><path d="M18 38h12M20 43h8" fill="none" {...s} /><path d="M20 20c1-3 3-5 6-5" fill="none" stroke="#fffdf7" strokeWidth="3" strokeLinecap="round" /></>);
      break;
    case "rocket":
      body = (<><path d="M15 28 8 35l3 4 6-4Z" fill="#ff8fb1" {...s} /><path d="M33 28l7 7-3 4-6-4Z" fill="#ff8fb1" {...s} /><path d="M24 4c8 6 11 14 9 24l-6 5H21l-6-5C13 18 16 10 24 4Z" fill="#fffdf7" {...s} /><circle cx="24" cy="18" r="4.5" fill="#8ec5ff" {...s} /><path d="M20 37c0 4 4 7 4 7s4-3 4-7Z" fill="#ffc53d" {...s} /></>);
      break;
    case "trophy":
      body = (<><path d="M14 12H8c0 8 3 11 7 12M34 12h6c0 8-3 11-7 12" fill="none" {...s} /><path d="M14 7h20v11a10 10 0 0 1-20 0Z" fill="#ffc53d" {...s} /><path d="M24 28v7M16 42h16l-2-7H18Z" fill="#fffdf7" {...s} /></>);
      break;
    case "book":
      body = (<><path d="M5 11c7-3 13-3 19 2v27c-6-5-12-5-19-2Z" fill="#8ec5ff" {...s} /><path d="M43 11c-7-3-13-3-19 2v27c6-5 12-5 19-2Z" fill="#fffdf7" {...s} /></>);
      break;
    case "mic":
      body = (<><rect x="17" y="5" width="14" height="24" rx="7" fill="#ffc53d" {...s} /><path d="M10 23a14 14 0 0 0 28 0M24 37v6M17 43h14" fill="none" {...s} /></>);
      break;
    case "sparkle":
      body = <path d="M24 4 29 19 44 24 29 29 24 44 19 29 4 24 19 19Z" fill="#ffc53d" {...s} />;
      break;
    case "heart":
      body = <path d="M24 42C10 32 5 24 6 16 8 8 18 6 24 14c6-8 16-6 18 2 1 8-4 16-18 26Z" fill="#ff8fb1" {...s} />;
      break;
  }
  return (
    <svg className={`vicon${className ? ` ${className}` : ""}`} viewBox="0 0 48 48" width={size} height={size} style={style} aria-hidden="true" focusable="false">
      {body}
    </svg>
  );
}

/* ───────────── Stickers ─────────────
   Every sticker lives in this one list, so they are easy to replace.
   Grab a sticker and drag it. Let go while moving and it flies, slides and bounces off the page edges.
   They are decorative toys, so they are hidden from screen readers and are not keyboard tab stops.
   - where: which section it sits in (page, hero, places, notebook, lessons, faq, closing).
   - icon:  a built-in vector icon, OR src: your own image in the public folder
   - pos:   where it starts (top, right, bottom, left), rotate: tilt in degrees, size: in pixels */
type StickerDef = {
  id: string;
  where: string;
  icon?: string;
  src?: string;
  label: string;
  pos: React.CSSProperties;
  rotate?: number;
  size?: number;
  hideOnPhone?: boolean;
};

const STICKERS: StickerDef[] = [
  { id: "page-flower", where: "page", icon: "flower", label: "Flower", pos: { top: 98, left: "2.5%" }, rotate: -14, size: 62 },
  { id: "page-bolt", where: "page", icon: "bolt", label: "Lightning", pos: { top: 140, right: "3%" }, rotate: 12, size: 58 },
  { id: "page-heart", where: "page", icon: "heart", label: "Heart", pos: { top: 560, right: "2%" }, rotate: -10, size: 56, hideOnPhone: true },
  { id: "page-sparkle", where: "page", icon: "sparkle", label: "Sparkle", pos: { top: 700, left: "47%" }, rotate: 16, size: 52, hideOnPhone: true },
  { id: "hero-star", where: "hero", icon: "star", label: "Star", pos: { top: -32, left: 10 }, rotate: -12, size: 66 },
  { id: "hero-bulb", where: "hero", icon: "bulb", label: "Light bulb", pos: { bottom: -34, right: 12 }, rotate: 10, size: 62 },
  { id: "places-rocket", where: "places", icon: "rocket", label: "Rocket", pos: { top: 30, right: 28 }, rotate: 12, size: 64 },
  { id: "places-book", where: "places", icon: "book", label: "Book", pos: { top: 86, right: 150 }, rotate: -8, size: 56, hideOnPhone: true },
  { id: "notebook-star", where: "notebook", icon: "star", label: "Star", pos: { top: 30, right: 28 }, rotate: 14, size: 62 },
  { id: "lessons-trophy", where: "lessons", icon: "trophy", label: "Trophy", pos: { top: 28, right: 28 }, rotate: -10, size: 64 },
  { id: "lessons-heart", where: "lessons", icon: "heart", label: "Heart", pos: { top: 90, right: 150 }, rotate: 8, size: 52, hideOnPhone: true },
  { id: "faq-sparkle", where: "faq", icon: "sparkle", label: "Sparkle", pos: { top: 0, left: 250 }, rotate: 10, size: 56 },
  { id: "closing-heart", where: "closing", icon: "heart", label: "Heart", pos: { top: -30, right: 34 }, rotate: -10, size: 62 },
];

/* Where you leave a sticker is remembered on this device. */
const STICKER_KEY = "anvix-sticker-offsets-v1";

function readOffsets(): Record<string, { x: number; y: number }> {
  try {
    const raw = localStorage.getItem(STICKER_KEY);
    const o = raw ? JSON.parse(raw) : {};
    return o && typeof o === "object" ? o : {};
  } catch {
    return {};
  }
}

function Sticker({ st }: { st: StickerDef }) {
  const size = st.size ?? 60;
  const ref = useRef<HTMLDivElement>(null);
  const pos = useRef({ x: 0, y: 0 });
  const g = useRef({ active: false, moved: false, sx: 0, sy: 0, ox: 0, oy: 0, lx: 0, ly: 0, lt: 0, vx: 0, vy: 0, py: 0 });
  const raf = useRef(0);
  const hopTimer = useRef(0);

  const put = (x: number, y: number) => {
    const el = ref.current;
    if (!el) return;
    pos.current = { x, y };
    el.style.setProperty("--dx", `${x}px`);
    el.style.setProperty("--dy", `${y}px`);
  };
  const tilt = (deg: number) => ref.current?.style.setProperty("--tilt", `${deg}deg`);
  const save = () => {
    try {
      const all = readOffsets();
      all[st.id] = pos.current;
      localStorage.setItem(STICKER_KEY, JSON.stringify(all));
    } catch { /* storage can be blocked */ }
  };
  const stopLoop = () => {
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = 0;
  };
  const settle = () => {
    const el = ref.current;
    if (!el) return;
    el.classList.remove("sticker-settle");
    void el.offsetWidth; /* restart the little squish */
    el.classList.add("sticker-settle");
    window.setTimeout(() => el.classList.remove("sticker-settle"), 420);
  };
  const hop = () => {
    const el = ref.current;
    if (!el) return;
    el.classList.remove("sticker-hop");
    void el.offsetWidth;
    el.classList.add("sticker-hop");
    window.clearTimeout(hopTimer.current);
    hopTimer.current = window.setTimeout(() => el.classList.remove("sticker-hop"), 560);
  };

  useEffect(() => {
    const saved = readOffsets()[st.id];
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) put(saved.x, saved.y);
    return () => {
      stopLoop();
      window.clearTimeout(hopTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st.id]);

  /* while you hold a sticker near the top or bottom of the screen, the page scrolls so you can carry it to another section */
  const dragLoop = () => {
    const d = g.current;
    if (!d.active || !d.moved) { raf.current = 0; return; }
    const zone = 90;
    const H = window.innerHeight;
    let dir = 0;
    let depth = 0;
    if (d.py < zone) { dir = -1; depth = (zone - d.py) / zone; }
    else if (d.py > H - zone) { dir = 1; depth = (d.py - (H - zone)) / zone; }
    if (dir) {
      const before = window.scrollY;
      window.scrollBy(0, dir * Math.round(6 + 16 * Math.min(1, depth)));
      const moved = window.scrollY - before;
      if (moved) { d.oy += moved; put(pos.current.x, pos.current.y + moved); }
    }
    raf.current = requestAnimationFrame(dragLoop);
  };

  /* after a throw: slide, slow down, and bounce off the page edges */
  const fly = (startVx: number, startVy: number) => {
    let vx = startVx;
    let vy = startVy;
    stopLoop();
    const step = () => {
      const el = ref.current;
      if (!el) return;
      put(pos.current.x + vx, pos.current.y + vy);
      vx *= 0.94;
      vy *= 0.94;
      const r = el.getBoundingClientRect();
      const W = document.documentElement.clientWidth;
      const top = r.top + window.scrollY;
      const bottom = top + r.height;
      const docH = document.documentElement.scrollHeight;
      if (r.left < 0 && vx < 0) vx = -vx * 0.6;
      else if (r.right > W && vx > 0) vx = -vx * 0.6;
      if (top < 0 && vy < 0) vy = -vy * 0.6;
      else if (bottom > docH && vy > 0) vy = -vy * 0.6;
      tilt(Math.max(-30, Math.min(30, vx * 2)));
      if (Math.hypot(vx, vy) < 0.4) {
        raf.current = 0;
        tilt(0);
        el.classList.remove("sticker-drag");
        save();
        settle();
        return;
      }
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  };

  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    stopLoop();
    const d = g.current;
    d.active = true;
    d.moved = false;
    d.sx = e.clientX; d.sy = e.clientY;
    d.ox = pos.current.x; d.oy = pos.current.y;
    d.lx = e.clientX; d.ly = e.clientY; d.lt = performance.now();
    d.vx = 0; d.vy = 0; d.py = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = g.current;
    if (!d.active) return;
    const dx = e.clientX - d.sx;
    const dy = e.clientY - d.sy;
    if (!d.moved) {
      if (Math.hypot(dx, dy) < 6) return;
      d.moved = true;
      e.currentTarget.classList.add("sticker-drag");
      raf.current = requestAnimationFrame(dragLoop);
    }
    const now = performance.now();
    const dt = Math.max(1, now - d.lt);
    d.vx = d.vx * 0.6 + ((e.clientX - d.lx) / dt) * 16 * 0.4;
    d.vy = d.vy * 0.6 + ((e.clientY - d.ly) / dt) * 16 * 0.4;
    d.lx = e.clientX; d.ly = e.clientY; d.lt = now; d.py = e.clientY;
    put(d.ox + dx, d.oy + dy);
    tilt(Math.max(-20, Math.min(20, d.vx * 1.5)));
  };
  const up = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = g.current;
    if (!d.active) return;
    d.active = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    stopLoop();
    if (!d.moved) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const held = performance.now() - d.lt > 90; /* if you paused before letting go, it just drops */
    let vx = held || reduced ? 0 : d.vx;
    let vy = held || reduced ? 0 : d.vy;
    const speed = Math.hypot(vx, vy);
    if (speed > 38) { vx = (vx / speed) * 38; vy = (vy / speed) * 38; }
    if (speed < 1.5) {
      e.currentTarget.classList.remove("sticker-drag");
      tilt(0);
      save();
      settle();
    } else {
      fly(vx, vy);
    }
  };
  const click = () => {
    if (g.current.moved) { g.current.moved = false; return; }
    hop();
  };

  const style = { ...st.pos, "--rot": `${st.rotate ?? 0}deg` } as React.CSSProperties;
  return (
    <div
      ref={ref}
      className={`sticker${st.hideOnPhone ? " sticker-wide" : ""}`}
      style={style}
      aria-hidden="true"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onClick={click}
      onDragStart={(e) => e.preventDefault()}
    >
      {st.src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="sticker-img" src={st.src} alt="" width={size} height={size} draggable={false} />
      ) : (
        <VIcon name={st.icon ?? "sparkle"} size={size} />
      )}
      <span className="sticker-tip">
        {st.label}
        <small>grab me and throw me</small>
      </span>
    </div>
  );
}

function Stickers({ where }: { where: string }) {
  return <>{STICKERS.filter((x) => x.where === where).map((x) => <Sticker key={x.id} st={x} />)}</>;
}

/* ───────────── Features ───────────── */
const FEATURES = [
  { icon: "review", title: "Remembers for you", text: "Anvix keeps track of what you know and what you forget. Then it plans your revision for you.", color: "#ffe08a" },
  { icon: "notes", title: "Reads your notes", text: "Take a photo of your handwritten notes or upload a PDF. Anvix turns it into text you can check and search.", color: "#bfe3ff" },
  { icon: "practice", title: "Practice with real examples", text: "Work through real-life problems step by step. You get feedback after every step.", color: "#ffc2d6" },
  { icon: "bulb", title: "See it, not just read it", text: "Pictures, 3D models and a whiteboard make hard topics easier to imagine.", color: "#c9f0dc" },
  { icon: "trophy", title: "Marks your answers", text: "Write your answer and see your score, what you missed, and how ready you are for your exam.", color: "#dccfff" },
  { icon: "mic", title: "Ask by voice", text: "Ask your doubts by voice or by typing. Anvix answers, and can read the answer out loud.", color: "#ffd7b0" },
];

/* ───────────── Notebook ─────────────
   One ANVIX book pre-filled with easy General Knowledge notes.
   Scroll to turn the pages, or use the buttons. "Customise" changes colours, restores the notes, or clears pages. */

const BK_PW = 340; // page width  (design pixels, the whole book scales to fit)
const BK_PH = 470; // page height
const BK_N = 5; // leaves (each leaf has a front page and a back page)
const BK_PAGES = 8; // writable pages (page 2 to page 9)
const BK_STICKY_TOP = 92; // gap above the book while it is pinned. The site header is about 81px tall, so the book stays clear of it.
const BK_KEY = "anvix-book-cartoon-v1";

const bkClamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const bkLerp = (a: number, b: number, k: number) => a + (b - a) * k;

const BK_COVERS = [
  { name: "Sunny", c: "#ffc53d" },
  { name: "Ink", c: "#1d1b2e" },
  { name: "Bubblegum", c: "#ff8fb1" },
  { name: "Mint", c: "#7fd8b0" },
  { name: "Sky", c: "#8ec5ff" },
  { name: "Lilac", c: "#b9a1ff" },
];
const BK_PAPERS = [
  { id: "white", name: "White", c: "#ffffff" },
  { id: "cream", name: "Cream", c: "#fbf6ee" },
  { id: "butter", name: "Butter", c: "#fff4cf" },
  { id: "mint", name: "Mint", c: "#eaf4e6" },
  { id: "sky", name: "Sky", c: "#e9f1fb" },
];

type BkPage = { h: string; b: string };
type BkState = { name: string; cover: string; paper: string; pages: BkPage[] };

const bkBlank = (): BkPage[] => Array.from({ length: BK_PAGES }, () => ({ h: "", b: "" }));

const BK_GK_NOTES: BkPage[] = [
  { h: "India at a glance", b: "• Capital: New Delhi\n• Currency: Indian Rupee (₹)\n• National flag: Tiranga\n• The Constitution came into effect on 26 January 1950.\n• Independence Day: 15 August\n• Republic Day: 26 January\n\nExample: India celebrates Independence Day every year on 15 August." },
  { h: "India and its places", b: "• India is in South Asia.\n• The Himalayas lie in the north.\n• The Thar Desert is mainly in Rajasthan.\n• The Ganga is one of India's major rivers.\n• The Indian Ocean lies to the south of India.\n\nExample: People visit the Himalayas for mountain scenery and trekking." },
  { h: "Basic science", b: "• Matter commonly exists as solid, liquid, or gas.\n• Plants use sunlight, water, and carbon dioxide to make food. This is photosynthesis.\n• The human heart pumps blood around the body.\n• Water freezes at about 0°C and boils at about 100°C at normal sea-level pressure.\n\nExample: Ice is solid water; when it melts, it becomes liquid water." },
  { h: "Solar system", b: "• The Sun is a star at the centre of our solar system.\n• There are eight recognised planets.\n• Order from the Sun: Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus, Neptune.\n• Earth takes about 365.25 days to orbit the Sun.\n• The Moon is Earth's natural satellite.\n\nExample: Earth has day and night because it rotates on its axis." },
  { h: "Computer basics", b: "• Hardware means the physical parts of a computer.\n• Software means programs and instructions.\n• CPU processes instructions.\n• RAM temporarily stores data while programs are running.\n• An operating system manages hardware and software resources.\n\nExample: A keyboard is hardware; a web browser is software." },
  { h: "Internet safety", b: "• Use a different, strong password for each important account.\n• Never share OTPs or passwords with anyone.\n• Check a website address before entering personal details.\n• Avoid unknown links and unexpected attachments.\n• Turn on two-factor authentication when available.\n\nExample: A bank will not need you to tell a caller your OTP." },
  { h: "Environment", b: "• Reduce, reuse, and recycle to cut waste.\n• Save water by fixing leaks and closing taps when not needed.\n• Switch off unused lights and devices.\n• Trees absorb carbon dioxide and provide habitats.\n• Renewable energy includes solar and wind power.\n\nExample: Carrying a reusable bottle can reduce single-use plastic waste." },
  { h: "Civics and learning", b: "• The Constitution is the supreme law of India.\n• Parliament makes laws at the Union level.\n• The Election Commission of India conducts elections to Parliament and State Legislatures.\n• A budget is a plan for income and spending.\n• Revision, practice, and sleep help learning.\n\nQuick revision: Capital—New Delhi; currency—Indian Rupee; Republic Day—26 January; Independence Day—15 August." },
];

const bkStart = (name: string): BkState => ({ name, cover: BK_COVERS[0].c, paper: BK_PAPERS[0].id, pages: BK_GK_NOTES.map((p) => ({ ...p })) });

function bkRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function bkMix(hex: string, to: string, k: number) {
  const a = bkRgb(hex);
  const b = bkRgb(to);
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(",")})`;
}
function bkAlpha(hex: string, al: number) {
  const [r, g, b] = bkRgb(hex);
  return `rgba(${r},${g},${b},${al})`;
}
function bkIsLight(hex: string) {
  const [r, g, b] = bkRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62;
}

/* the element that really scrolls: the nearest parent with overflow auto/scroll, or the window */
function bkScroller(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
    const c = getComputedStyle(p);
    if (/(auto|scroll|overlay)/.test(c.overflowY) && p.scrollHeight > p.clientHeight + 1) return p;
  }
  return null;
}

/* position:sticky stops working when a parent has overflow hidden/auto/scroll. If so, the book pins itself with JavaScript. */
function bkStickyBroken(el: HTMLElement, sc: HTMLElement | null) {
  const bad = (v: string) => v === "hidden" || v === "auto" || v === "scroll";
  const root = getComputedStyle(document.documentElement);
  const rootOk = !bad(root.overflowX) && !bad(root.overflowY);
  if (sc) { for (let p = el.parentElement; p && p !== sc; p = p.parentElement) { const c = getComputedStyle(p); if (bad(c.overflowX) || bad(c.overflowY)) return true; } return false; }
  for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
    if (p === document.body && rootOk) continue;
    const c = getComputedStyle(p);
    if (bad(c.overflowX) || bad(c.overflowY)) return true;
  }
  return false;
}

function bkClean(raw: unknown, base: BkState): BkState {
  if (!raw || typeof raw !== "object") return base;
  const o = raw as Record<string, unknown>;
  const str = (v: unknown, d: string, max: number) => (typeof v === "string" ? v.slice(0, max) : d);
  const pages = bkBlank();
  if (Array.isArray(o.pages)) {
    o.pages.slice(0, BK_PAGES).forEach((p, i) => {
      if (p && typeof p === "object") {
        const q = p as Record<string, unknown>;
        pages[i] = { h: str(q.h, "", 40), b: str(q.b, "", 900) };
      }
    });
  }
  return {
    name: str(o.name, base.name, 22),
    cover: typeof o.cover === "string" && /^#[0-9a-f]{6}$/i.test(o.cover) ? o.cover : base.cover,
    paper: BK_PAPERS.some((c) => c.id === o.paper) ? (o.paper as string) : base.paper,
    pages,
  };
}

const BkNav = React.createContext<{ next: () => void; prev: () => void }>({ next: () => { }, prev: () => { } });

function BkSheet({ n, side, children }: { n: number; side: "l" | "r"; children: React.ReactNode }) {
  const nav = React.useContext(BkNav);
  return (
    <div className={`bk-paper bk-${side}`}>
      <div className="bk-pad">{children}</div>
      <span className="bk-pn">{String(n).padStart(2, "0")}</span>
      {side === "r" && n < 10 && <button type="button" className="bk-turn bk-turn-r" onClick={nav.next}>Next page <span aria-hidden="true">→</span></button>}
      {side === "l" && <button type="button" className="bk-turn bk-turn-l" onClick={nav.prev}><span aria-hidden="true">←</span> Back</button>}
    </div>
  );
}

function BkNote({ n, side, data, onChange, ph }: { n: number; side: "l" | "r"; data: BkPage; onChange: (p: Partial<BkPage>) => void; ph: string }) {
  return (
    <BkSheet n={n} side={side}>
      <input className="bk-h-in" value={data.h} maxLength={28} placeholder="Page title" spellCheck={false} aria-label={`Page ${n} title`} onChange={(e) => onChange({ h: e.target.value })} />
      <textarea className="bk-ta" value={data.b} maxLength={900} placeholder={ph} aria-label={`Page ${n} notes`} onChange={(e) => onChange({ b: e.target.value })} />
    </BkSheet>
  );
}

function BkWelcome({ name, setName, pages, goPage }: { name: string; setName: (v: string) => void; pages: BkPage[]; goPage: (p: number) => void }) {
  return (
    <BkSheet n={1} side="l">
      <p className="bk-mono">This notebook belongs to</p>
      <input className="bk-h-in bk-owner" value={name} maxLength={22} placeholder="Your name" spellCheck={false} aria-label="Your name" onChange={(e) => setName(e.target.value)} />
      <p className="bk-mono bk-mono-gap">Contents</p>
      <ul className="bk-toc">
        {pages.map((p, i) => (
          <li key={i}>
            <button type="button" onClick={() => goPage(i + 2)} className={p.h.trim() ? "" : "empty"}>
              <span>{p.h.trim() || "Empty page"}</span>
              <i aria-hidden="true" />
              <b>{String(i + 2).padStart(2, "0")}</b>
            </button>
          </li>
        ))}
      </ul>
    </BkSheet>
  );
}

function BkEnd({ who, href }: { who: string; href: string }) {
  return (
    <BkSheet n={10} side="r">
      <p className="bk-mono">The last page</p>
      <h3 className="bk-t">Keep going.</h3>
      <p className="bk-body">Keep all your notes together in one ANVIX notebook and revise whenever you need.</p>
      <a className="bk-cta" href={href}>Start free <span aria-hidden="true">↗</span></a>
      <p className="bk-sign">{who ? `— ${who}` : "— you"}</p>
      <p className="bk-fine">Notes written here are saved on this device only.</p>
    </BkSheet>
  );
}

function BkCover({ name, setName, open }: { name: string; setName: (v: string) => void; open: () => void }) {
  return (
    <div className="bk-cover" onClick={(e) => { if (!(e.target as HTMLElement).closest("input,button")) open(); }}>
      <div className="bk-spine" aria-hidden="true" />
      <div className="bk-cover-in">
        <p className="bk-brand">Anvix notebook</p>
        <div className="bk-rule" aria-hidden="true" />
        <h3 className="bk-cover-title">ANVIX</h3>
        <p className="bk-cover-subtitle">One book. All your notes.</p>
        <label className="bk-namefield">
          <span>Your name</span>
          <input className="bk-in bk-in-name" value={name} maxLength={22} placeholder="Enter your name" onChange={(e) => setName(e.target.value)} aria-label="Your name" spellCheck={false} />
        </label>
        <button type="button" className="bk-open" onClick={open}>Open notebook <span aria-hidden="true">→</span></button>
      </div>
    </div>
  );
}

function AnvixBook({ ctaHref = "/signup", defaultName = "" }: { ctaHref?: string; defaultName?: string }) {
  const [st, setSt] = useState<BkState>(() => bkStart(defaultName));
  const [spread, setSpread] = useState(0);
  const [narrow, setNarrow] = useState(false);
  const [panel, setPanel] = useState(false);
  const [saved, setSaved] = useState(true);
  const [jsPin, setJsPin] = useState(false);
  const jsPinRef = useRef(false);
  const scRef = useRef<HTMLElement | null>(null);
  const narrowRef = useRef(false);
  const syncRef = useRef<() => void>(() => { });
  const loaded = useRef(false);

  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const scaleRef = useRef<HTMLDivElement>(null);
  const bookRef = useRef<HTMLDivElement>(null);
  const stackL = useRef<HTMLDivElement>(null);
  const stackR = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelBtn = useRef<HTMLButtonElement>(null);
  const leafRefs = useRef<(HTMLDivElement | null)[]>([]);
  const frontRefs = useRef<(HTMLDivElement | null)[]>([]);
  const backRefs = useRef<(HTMLDivElement | null)[]>([]);

  const cur = useRef(0);
  const target = useRef(0);
  const raf = useRef(0);
  const idle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const size = useRef({ w: 900, h: 640 });
  const reduced = useRef(false);
  const spreadRef = useRef(0);
  const manualUntil = useRef(0);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(BK_KEY);
      if (raw) setSt((s) => bkClean(JSON.parse(raw), s));
    } catch { /* storage can be blocked */ }
    loaded.current = true;
  }, []);
  useEffect(() => {
    if (!loaded.current) return;
    setSaved(false);
    const t = setTimeout(() => {
      try { localStorage.setItem(BK_KEY, JSON.stringify(st)); } catch { /* ignore */ }
      setSaved(true);
    }, 350);
    return () => clearTimeout(t);
  }, [st]);

  const setName = (v: string) => setSt((s) => ({ ...s, name: v }));
  const setPage = (i: number, p: Partial<BkPage>) => setSt((s) => ({ ...s, pages: s.pages.map((x, j) => (j === i ? { ...x, ...p } : x)) }));
  const who = st.name.trim();
  const hasNotes = st.pages.some((p) => p.h || p.b);
  const addExample = () => {
    if (hasNotes && !window.confirm("Restore the original General Knowledge notes? Your current page edits will be replaced.")) return;
    setSt((s) => ({ ...s, pages: BK_GK_NOTES.map((p) => ({ ...p })) }));
  };
  const clearPages = () => {
    if (hasNotes && !window.confirm("Clear all pages? This cannot be undone.")) return;
    setSt((s) => ({ ...s, pages: bkBlank() }));
  };

  /* Draw the book at a position "pos" measured in stops.
     Wide screens: 1 stop = 1 spread (0 = closed, N = last spread).
     Phones: 1 stop = 1 page (0 = cover, 2N = last page), the camera pans between pages. */
  const apply = useCallback((pos: number) => {
    const nar = narrowRef.current;
    const { w, h } = size.current;
    const cap = 1.12;
    const sOne = Math.min(cap, w / (BK_PW + 56), h / (BK_PH + 44));
    const sTwo = Math.min(cap, w / (2 * BK_PW + 40), h / (BK_PH + 44));
    const ang = (i: number) => bkClamp(nar ? pos - 2 * i : pos - i);
    const a0 = ang(0);
    let prog = 0;
    for (let i = 0; i < BK_N; i++) prog += ang(i) / BK_N;

    let shift: number;
    if (nar) {
      const k = Math.floor(pos);
      const f = pos - k;
      shift = (k % 2 === 0 ? -0.5 + f : 0.5 - f) * BK_PW;
    } else {
      shift = -0.5 * BK_PW * (1 - a0);
    }
    const s = nar ? sOne : bkLerp(sOne, sTwo, a0);

    if (scaleRef.current) scaleRef.current.style.transform = `translate(-50%,-50%) scale(${s})`;
    if (bookRef.current) bookRef.current.style.transform = `translateX(${shift}px)`;
    if (stackL.current) { const wl = 9 * prog; stackL.current.style.left = `${-wl}px`; stackL.current.style.width = `${BK_PW + wl}px`; stackL.current.style.opacity = String(a0); }
    if (stackR.current) stackR.current.style.width = `${BK_PW + 9 * (1 - prog)}px`;
    if (shadowRef.current) shadowRef.current.style.width = `${BK_PW * 0.92 * (nar ? 1 : 1 + a0)}px`;
    if (endRef.current) endRef.current.toggleAttribute("inert", ang(BK_N - 1) <= 0.5);
    for (let i = 0; i < BK_N; i++) {
      const a = ang(i);
      const leaf = leafRefs.current[i];
      if (!leaf) continue;
      leaf.style.transform = `rotateY(${-180 * a}deg)`;
      leaf.style.zIndex = a > 0 && a < 1 ? "100" : a >= 1 ? String(i + 1) : String(BK_N - i + 1);
      leaf.style.setProperty("--a", String(a));
      frontRefs.current[i]?.toggleAttribute("inert", a > 0.5);
      backRefs.current[i]?.toggleAttribute("inert", a <= 0.5);
    }
    const sp = Math.round(pos);
    if (sp !== spreadRef.current) { spreadRef.current = sp; setSpread(sp); }
  }, []);

  const tick = useCallback(() => {
    const d = target.current - cur.current;
    if (Math.abs(d) < 0.0006 || reduced.current) {
      cur.current = target.current;
      apply(cur.current);
      raf.current = 0;
      return;
    }
    cur.current += d * 0.13;
    apply(cur.current);
    raf.current = requestAnimationFrame(tick);
  }, [apply]);
  const kick = useCallback(() => { if (!raf.current) raf.current = requestAnimationFrame(tick); }, [tick]);

  const metrics = useCallback(() => {
    const outer = outerRef.current!;
    const inner = innerRef.current!;
    const sc = scRef.current;
    const pos = sc ? sc.scrollTop : window.scrollY;
    const top = outer.getBoundingClientRect().top - (sc ? sc.getBoundingClientRect().top : 0) + pos;
    return { top, pos, total: Math.max(1, outer.offsetHeight - inner.offsetHeight) };
  }, []);

  useEffect(() => {
    reduced.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const onScroll = () => {
      if (!outerRef.current || !innerRef.current) return;
      const found = bkScroller(outerRef.current);
      if (found !== scRef.current) { scRef.current = found; outerRef.current.style.setProperty("--bk-vh", `${found ? found.clientHeight : window.innerHeight}px`); jsPinRef.current = bkStickyBroken(outerRef.current, found); setJsPin(jsPinRef.current); }
      const { top, pos, total } = metrics();
      const p = bkClamp((pos + BK_STICKY_TOP - top) / total);
      if (jsPinRef.current) innerRef.current.style.transform = `translate3d(0,${Math.round(bkClamp(pos + BK_STICKY_TOP - top, 0, total))}px,0)`;
      if (Date.now() >= manualUntil.current) {
        target.current = p * (narrowRef.current ? 2 * BK_N : BK_N);
        kick();
      }
      if (idle.current) clearTimeout(idle.current);
      idle.current = setTimeout(() => { target.current = Math.round(target.current); kick(); }, 220);
    };
    const measure = () => {
      if (!stageRef.current) return;
      if (outerRef.current) {
        scRef.current = bkScroller(outerRef.current);
        const vh = scRef.current ? scRef.current.clientHeight : window.innerHeight;
        outerRef.current.style.setProperty("--bk-vh", `${vh}px`);
      }
      const broken = !!outerRef.current && bkStickyBroken(outerRef.current, scRef.current);
      if (broken !== jsPinRef.current) { jsPinRef.current = broken; setJsPin(broken); if (innerRef.current && !broken) innerRef.current.style.transform = ""; onScroll(); }
      size.current = { w: stageRef.current.clientWidth, h: stageRef.current.clientHeight };
      const nar = size.current.w < 560;
      if (nar !== narrowRef.current) { narrowRef.current = nar; setNarrow(nar); }
      apply(cur.current);
    };
    syncRef.current = () => { onScroll(); cur.current = target.current; apply(cur.current); };
    const ro = new ResizeObserver(measure);
    if (stageRef.current) ro.observe(stageRef.current);
    measure();
    onScroll();
    cur.current = target.current;
    apply(cur.current);
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
      ro.disconnect();
      if (raf.current) cancelAnimationFrame(raf.current);
      if (idle.current) clearTimeout(idle.current);
    };
  }, [apply, kick, metrics]);

  useEffect(() => { apply(cur.current); }, [apply]);
  useEffect(() => { syncRef.current(); }, [narrow]);

  useEffect(() => {
    if (!panel) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setPanel(false); panelBtn.current?.focus(); } };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (panelRef.current?.contains(t) || panelBtn.current?.contains(t)) return;
      setPanel(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("pointerdown", onDown); };
  }, [panel]);

  /* Controls turn the book directly, so Open notebook / Next / Back always work, even inside layouts with nested scrolling. */
  const goStop = useCallback((stop: number) => {
    const maxStop = narrowRef.current ? 2 * BK_N : BK_N;
    const next = bkClamp(stop, 0, maxStop);
    manualUntil.current = Date.now() + 900;
    target.current = next;
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = 0;
    cur.current = next;
    apply(next);
  }, [apply]);
  const goPage = useCallback((p: number) => goStop(narrowRef.current ? p : Math.ceil(p / 2)), [goStop]);
  const step = (d: number) => goStop(Math.round(target.current) + d);
  const M = narrow ? 2 * BK_N : BK_N;

  const onKey = (e: React.KeyboardEvent) => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
  };

  const note = (i: number) => (
    <BkNote
      n={i + 2}
      side={i % 2 === 0 ? "r" : "l"}
      data={st.pages[i]}
      onChange={(p) => setPage(i, p)}
      ph={i === 0 ? "Click here and start writing. Your notes save on this device." : "Write your notes here…"}
    />
  );
  const leaves: [React.ReactNode, React.ReactNode][] = [
    [<BkCover key="c" name={st.name} setName={setName} open={() => goStop(1)} />, <BkWelcome name={st.name} setName={setName} pages={st.pages} goPage={goPage} />],
    [note(0), note(1)],
    [note(2), note(3)],
    [note(4), note(5)],
    [note(6), note(7)],
  ];

  const label = spread === 0 ? "Cover" : narrow ? `Page ${spread} of ${2 * BK_N}` : `Pages ${spread * 2 - 1} and ${spread * 2}`;

  const cv = st.cover;
  const ct = bkIsLight(cv) ? "#211b18" : "#ffffff";
  const pp = BK_PAPERS.find((c) => c.id === st.paper) ?? BK_PAPERS[0];
  const vars = {
    "--bk-cv": cv,
    "--bk-cv-hi": bkMix(cv, "#ffffff", 0.16),
    "--bk-cv-lo": bkMix(cv, "#000000", 0.5),
    "--bk-cv-lo2": bkMix(cv, "#000000", 0.25),
    "--bk-cvt": ct,
    "--bk-cvt-60": bkAlpha(ct, 0.6),
    "--bk-cvt-35": bkAlpha(ct, 0.35),
    "--bk-cvt-10": bkAlpha(ct, 0.12),
    "--bk-paper": pp.c,
  } as React.CSSProperties;
  const customCover = !BK_COVERS.some((c) => c.c.toLowerCase() === cv.toLowerCase());

  return (
    <div className={`bk${jsPin ? " bk-js" : ""}`} ref={outerRef} style={{ ...vars, height: `calc(var(--bk-vh, 100svh) * ${(1 + (M * (narrow ? 30 : 42)) / 100).toFixed(3)})` }}>
      <div className="bk-sticky" ref={innerRef}>
        <div className="bk-stage" ref={stageRef} role="group" aria-label="Notebook. Use the left and right arrow keys to turn pages." tabIndex={0} onKeyDown={onKey}>
          <div className="bk-scale" ref={scaleRef}>
            <div className="bk-shadow" ref={shadowRef} aria-hidden="true" />
            <BkNav.Provider value={{ next: () => step(1), prev: () => step(-1) }}>
              <div className="bk-book" ref={bookRef}>
                <div className="bk-stack bk-stack-r" ref={stackR} aria-hidden="true" />
                <div className="bk-stack bk-stack-l" ref={stackL} aria-hidden="true" />
                <div className="bk-end" ref={endRef}><BkEnd who={who} href={ctaHref} /></div>
                {leaves.map(([front, back], i) => (
                  <div className="bk-leaf" key={i} ref={(el) => { leafRefs.current[i] = el; }}>
                    <div className={`bk-face bk-front${i === 0 ? " bk-front-cover" : ""}`} ref={(el) => { frontRefs.current[i] = el; }}>
                      {front}
                      <div className="bk-shade" aria-hidden="true" />
                    </div>
                    <div className="bk-face bk-back" ref={(el) => { backRefs.current[i] = el; }}>
                      {back}
                      <div className="bk-shade" aria-hidden="true" />
                    </div>
                  </div>
                ))}
              </div>
            </BkNav.Provider>
          </div>
        </div>

        <div className="bk-ctl">
          <button type="button" className="bk-nav" onClick={() => step(-1)} disabled={spread === 0}><span aria-hidden="true">←</span> Back</button>
          {!narrow && (
            <div className="bk-dots" role="group" aria-label="Jump to a spread">
              {Array.from({ length: BK_N + 1 }, (_, i) => (
                <button key={i} type="button" className={i === spread ? "on" : ""} onClick={() => goStop(i)} aria-label={i === 0 ? "Cover" : `Pages ${i * 2 - 1} and ${i * 2}`} aria-current={i === spread} />
              ))}
            </div>
          )}
          <button type="button" className="bk-nav bk-nav-next" onClick={() => step(1)} disabled={spread >= M}>Next <span aria-hidden="true">→</span></button>
          <div className="bk-pop">
            <button ref={panelBtn} type="button" className="bk-nav bk-nav-tool" aria-expanded={panel} aria-controls="bk-panel" onClick={() => setPanel((v) => !v)}>
              <span className="bk-dot" aria-hidden="true" style={{ background: cv }} /> Customise
            </button>
            {panel && (
              <div className="bk-panel" id="bk-panel" ref={panelRef} role="dialog" aria-label="Customise notebook">
                <p className="bk-ph">Cover colour</p>
                <div className="bk-sw" role="group" aria-label="Cover colour">
                  {BK_COVERS.map((c) => (
                    <button key={c.c} type="button" className={`bk-swatch${cv.toLowerCase() === c.c ? " sel" : ""}`} style={{ background: c.c }} aria-label={c.name} aria-pressed={cv.toLowerCase() === c.c} onClick={() => setSt((s) => ({ ...s, cover: c.c }))} />
                  ))}
                  <label className={`bk-swatch bk-custom${customCover ? " sel" : ""}`} title="Pick any colour" style={customCover ? { background: cv } : undefined}>
                    <span aria-hidden="true" style={customCover ? { color: ct } : undefined}>+</span>
                    <input type="color" value={cv} aria-label="Pick any cover colour" onChange={(e) => setSt((s) => ({ ...s, cover: e.target.value }))} />
                  </label>
                </div>
                <p className="bk-ph">Paper colour</p>
                <div className="bk-sw" role="group" aria-label="Paper colour">
                  {BK_PAPERS.map((c) => (
                    <button key={c.id} type="button" className={`bk-swatch${st.paper === c.id ? " sel" : ""}`} style={{ background: c.c }} aria-label={c.name} aria-pressed={st.paper === c.id} onClick={() => setSt((s) => ({ ...s, paper: c.id }))} />
                  ))}
                </div>
                <div className="bk-prow">
                  <button type="button" className="bk-pbtn bk-pbtn-soft" onClick={addExample}>Restore GK notes</button>
                  <button type="button" className="bk-pbtn" onClick={clearPages} disabled={!hasNotes}>Clear pages</button>
                </div>
                <p className={`bk-status${saved ? " ok" : ""}`} aria-live="polite">{saved ? "Saved on this device" : "Saving…"}</p>
              </div>
            )}
          </div>
        </div>
        <p className="bk-live" aria-live="polite">{label}</p>
      </div>

      <style dangerouslySetInnerHTML={{ __html: BK_CSS + BK_THEME }} />
    </div>
  );
}

const BK_CSS = `
.bk{--bk-line:rgba(255,255,255,.28);--bk-red:#d6292f;--bk-pi:#14206b;--bk-text:#333d86;
--bk-cv:#d6292f;--bk-cv-hi:#e8574d;--bk-cv-lo:#5a0f13;--bk-cv-lo2:#8d1a20;--bk-cvt:#ffffff;--bk-cvt-60:rgba(255,255,255,.6);--bk-cvt-35:rgba(255,255,255,.35);--bk-cvt-10:rgba(255,255,255,.12);--bk-paper:#ffffff;
--bk-sans:"Bricolage Grotesque",ui-sans-serif,system-ui,Arial,sans-serif;--bk-hand:"Caveat","Segoe Script",cursive;
position:relative;width:min(1160px,calc(100% - 32px));margin:0 auto;color:#fff;font-family:var(--bk-sans)}
.bk *{box-sizing:border-box}
.bk-sticky{position:sticky;top:${BK_STICKY_TOP}px;height:calc(var(--bk-vh,100svh) - ${BK_STICKY_TOP + 16}px);min-height:560px;display:flex;flex-direction:column;align-items:center;padding:6px 0 6px}
.bk-stage{position:relative;flex:1;min-height:0;width:100%;outline:none}
.bk-stage:focus-visible{outline:3px solid #fff;outline-offset:-3px;border-radius:12px}
.bk-scale{position:absolute;left:50%;top:50%;width:${BK_PW * 2}px;height:${BK_PH}px;transform-origin:center center}
.bk-shadow{position:absolute;left:50%;bottom:-28px;height:36px;border-radius:50%;background:radial-gradient(ellipse at center,rgba(0,0,0,.55),rgba(0,0,0,0) 70%);translate:-50% 0}
.bk-book{position:absolute;inset:0;perspective:2400px}

.bk-leaf{position:absolute;top:0;left:${BK_PW}px;width:${BK_PW}px;height:${BK_PH}px;transform-origin:left center;transform-style:preserve-3d;will-change:transform}
.bk-face{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;overflow:hidden}
.bk-front{border-radius:3px 12px 12px 3px;box-shadow:1px 0 0 #e3e8f5,2px 1px 0 #c5cde6,3px 1px 0 #e3e8f5}
.bk-back{transform:rotateY(180deg);border-radius:12px 3px 3px 12px}
.bk-stack{position:absolute;top:4px;height:${BK_PH - 8}px;background:#dfe5f4;border:1px solid #b9c3e2;border-radius:3px 13px 13px 3px}
.bk-stack-r{left:${BK_PW}px;width:${BK_PW + 9}px}
.bk-stack-l{left:0;width:${BK_PW}px;border-radius:13px 3px 3px 13px;opacity:0}
.bk-end{position:absolute;top:0;left:${BK_PW}px;width:${BK_PW}px;height:${BK_PH}px;border-radius:3px 12px 12px 3px;overflow:hidden;z-index:0;box-shadow:inset 0 0 0 1px #b9c3e2}

.bk.bk-js .bk-sticky{position:relative;top:0;will-change:transform}

.bk-shade{position:absolute;inset:0;pointer-events:none}
.bk-front .bk-shade{background:linear-gradient(to right,rgba(10,16,60,.26),rgba(10,16,60,0) 14%),linear-gradient(to left,rgba(10,16,60,.9),rgba(10,16,60,0));opacity:calc(var(--a,0) * .3)}
.bk-back .bk-shade{background:linear-gradient(to left,rgba(10,16,60,.26),rgba(10,16,60,0) 14%),linear-gradient(to right,rgba(10,16,60,.9),rgba(10,16,60,0));opacity:calc((1 - var(--a,0)) * .3)}
.bk-front .bk-paper::after,.bk-end .bk-paper::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(to right,rgba(10,16,60,.14),rgba(10,16,60,0) 9%)}
.bk-back .bk-paper::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(to left,rgba(10,16,60,.14),rgba(10,16,60,0) 9%)}

.bk-paper{position:absolute;inset:0;color:var(--bk-text);background-color:var(--bk-paper);background-image:repeating-linear-gradient(to bottom,transparent 0,transparent 27px,rgba(35,56,184,.15) 27px,rgba(35,56,184,.15) 28px);background-position:0 -2px;font-family:var(--bk-sans);font-size:14px;line-height:28px;overflow:hidden;transition:background-color 200ms ease}
.bk-pad{position:absolute;inset:0;padding:26px 24px 48px 42px}
.bk-l .bk-pad{padding:26px 40px 48px 28px}
.bk-paper p{margin:0}
.bk-pn{position:absolute;bottom:17px;left:50%;transform:translateX(-50%);font-size:12px;font-weight:600;line-height:1;color:#6b74a8}
.bk-mono{font-size:13px;font-weight:500;line-height:28px;color:#586194}
.bk-mono-gap{margin-top:14px!important}
.bk-t{margin:0 0 14px;font-family:var(--bk-sans);font-weight:760;font-size:32px;line-height:42px;letter-spacing:-.025em;color:var(--bk-pi)}
.bk-body{font-size:15px;line-height:28px}
.bk-fine{margin-top:14px!important;font-size:12px;line-height:18px;color:#586194}

.bk-h-in{display:block;width:100%;height:42px;margin:0 0 14px;padding:0 4px;background:transparent;border:1px solid transparent;border-radius:4px;outline:none;font-family:var(--bk-sans);font-weight:740;font-size:25px;line-height:40px;letter-spacing:-.02em;color:var(--bk-pi);transition:border-color 120ms ease,box-shadow 120ms ease,background 120ms ease}
.bk-h-in::placeholder,.bk-ta::placeholder{color:#9aa3cf;font-weight:500}
.bk-h-in:hover{background:rgba(255,255,255,.6)}
.bk-h-in:focus,.bk-ta:focus{border-color:#2338b8;box-shadow:0 0 0 3px rgba(35,56,184,.16);background:rgba(255,255,255,.7)}
.bk-ta{display:block;width:100%;height:336px;margin:0;padding:0 4px;background:transparent;border:1px solid transparent;border-radius:4px;outline:none;resize:none;overflow-y:auto;scrollbar-width:none;font-family:var(--bk-sans);font-size:15px;line-height:28px;color:var(--bk-text);transition:border-color 120ms ease,box-shadow 120ms ease,background 120ms ease}
.bk-ta::-webkit-scrollbar{width:0;height:0}
.bk-owner{margin:0;font-size:30px}
.bk-toc{list-style:none;margin:0;padding:0}
.bk-toc button{all:unset;box-sizing:border-box;display:flex;align-items:baseline;gap:8px;width:100%;cursor:pointer;font-family:var(--bk-sans);font-weight:600;font-size:15px;line-height:28px;color:var(--bk-pi)}
.bk-toc button.empty span{color:#8d96c4;font-weight:400}
.bk-toc button:hover span{color:var(--bk-red)}
.bk-toc button:focus-visible{outline:2px solid #2338b8;outline-offset:2px;border-radius:4px}
.bk-toc i{flex:1;border-bottom:1px dotted #8d96c4;transform:translateY(-4px)}
.bk-toc b{font-weight:600;font-size:12px;color:#586194}

.bk-turn{position:absolute;bottom:9px;height:30px;padding:0 13px;border:1.5px solid var(--bk-pi);border-radius:5px;background:rgba(255,255,255,.8);color:var(--bk-pi);font-family:var(--bk-sans);font-weight:650;font-size:12px;line-height:1;cursor:pointer;transition:background 120ms ease,color 120ms ease}
.bk-turn:hover{background:var(--bk-pi);color:#fff}
.bk-turn:focus-visible{outline:2px solid #2338b8;outline-offset:2px}
.bk-turn-r{right:14px}
.bk-turn-l{left:14px}

.bk-cta{display:inline-flex;align-items:center;justify-content:center;margin-top:10px;height:46px;padding:0 24px;border:2px solid var(--bk-pi);border-radius:6px;background:var(--bk-pi);color:#fff;text-decoration:none;font-family:var(--bk-sans);font-weight:650;font-size:15px;line-height:1;transition:background .15s ease,border-color .15s ease}
.bk-cta:hover{background:#2338b8;border-color:#2338b8}
.bk-cta:focus-visible{outline:2px solid #2338b8;outline-offset:3px}
.bk-sign{margin-top:18px!important;font-family:var(--bk-hand);font-weight:700;font-size:34px;line-height:36px;color:var(--bk-red);transform:rotate(-2deg);word-break:break-word}

.bk-front-cover{box-shadow:0 0 0 1px rgba(255,255,255,.14),1px 0 0 #000,3px 1px 0 var(--bk-cv-lo2)}
.bk-cover{position:absolute;inset:0;border-radius:3px 13px 13px 3px;background:radial-gradient(120% 90% at 30% 10%,var(--bk-cv-hi),var(--bk-cv) 70%);color:var(--bk-cvt);cursor:pointer;transition:background 220ms ease,color 220ms ease;overflow:hidden}
.bk-cover::after{content:"";position:absolute;inset:12px 12px 12px 30px;border:1px solid var(--bk-cvt-35);border-radius:2px 9px 9px 2px;pointer-events:none}
.bk-spine{position:absolute;left:0;top:0;bottom:0;width:18px;background:linear-gradient(to right,var(--bk-cv-lo),var(--bk-cv-lo2) 70%,var(--bk-cv));border-right:1px solid var(--bk-cvt-35)}
.bk-cover-in{position:absolute;inset:0;padding:34px 34px 34px 50px;display:flex;flex-direction:column;z-index:1}
.bk-brand{margin:0;font-size:14px;font-weight:600;color:var(--bk-cvt);opacity:.9}
.bk-cover-title{margin:auto 0 8px;font-family:var(--bk-sans);font-size:clamp(40px,4.4vw,54px);line-height:1;font-weight:780;letter-spacing:-.03em;color:var(--bk-cvt);text-shadow:0 5px 24px rgba(0,0,0,.18)}
.bk-cover-subtitle{margin:10px 0 0;font-size:15px;color:var(--bk-cvt-60)}
.bk-cover .bk-namefield{margin-top:14px}
.bk-cover .bk-open{margin-top:18px}
.bk-rule{width:32px;height:3px;margin:18px 0 0;background:var(--bk-cvt);opacity:.75;border-radius:2px}
.bk-in{width:100%;background:transparent;border:0;border-bottom:1px dashed var(--bk-cvt-35);border-radius:0;color:var(--bk-cvt);outline:none;padding:0 2px;transition:border-color 120ms ease,background 120ms ease}
.bk-in::placeholder{color:var(--bk-cvt-60);font-weight:500}
.bk-in:hover{border-bottom-color:var(--bk-cvt-60)}
.bk-in:focus{border-bottom:1px solid var(--bk-cvt);background:var(--bk-cvt-10)}
.bk-namefield{display:block;margin-top:34px}
.bk-namefield span{display:block;margin-bottom:4px;font-size:13px;font-weight:500;color:var(--bk-cvt);opacity:.85}
.bk-in-name{font-family:var(--bk-sans);font-weight:600;font-size:17px;line-height:30px;height:32px}
.bk-open{align-self:flex-start;margin-top:30px;height:44px;padding:0 20px;border:2px solid var(--bk-cvt-60);border-radius:6px;background:var(--bk-cvt-10);color:var(--bk-cvt);font-family:var(--bk-sans);font-weight:650;font-size:14px;line-height:1;cursor:pointer;transition:background 120ms ease}
.bk-open:hover{background:var(--bk-cvt-35)}
.bk-open:focus-visible{outline:2px solid var(--bk-cvt);outline-offset:3px}

.bk-ctl{position:relative;z-index:5;display:flex;align-items:center;justify-content:center;gap:12px;flex:none;margin-top:8px}
.bk-nav{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:44px;padding:0 20px;border:2px solid var(--bk-line);border-radius:6px;background:rgba(255,255,255,.08);color:#fff;font-family:var(--bk-sans);font-weight:650;font-size:14px;line-height:1;cursor:pointer;transition:background .15s ease,border-color .15s ease,color .15s ease}
.bk-nav:hover:not(:disabled){background:rgba(255,255,255,.18);border-color:#fff}
.bk-nav:disabled{opacity:.35;cursor:not-allowed}
.bk-nav:focus-visible,.bk-dots button:focus-visible{outline:3px solid #fff;outline-offset:3px}
.bk-nav-next{background:#fff;border-color:#fff;color:var(--bk-pi)}
.bk-nav-next:hover:not(:disabled){background:#dfe5ff;border-color:#dfe5ff}
.bk-nav-tool[aria-expanded="true"]{background:rgba(255,255,255,.2);border-color:#fff}
.bk-dot{display:inline-block;width:14px;height:14px;border-radius:50%;border:2px solid #fff}
.bk-dots{display:flex;gap:2px;align-items:center}
.bk-dots button{width:22px;height:30px;padding:0;border:0;background:transparent;cursor:pointer;display:grid;place-items:center}
.bk-dots button::before{content:"";width:8px;height:8px;border-radius:50%;background:rgba(255,255,255,.35);transition:background 120ms ease,transform 120ms ease}
.bk-dots button.on::before{background:#fff;transform:scale(1.4)}
.bk-live{margin:6px 0 0;font-size:14px;font-weight:500;color:#c4ccf2;flex:none}
.bk-pop{position:relative;margin-left:6px}
.bk-panel{position:absolute;right:0;bottom:calc(100% + 12px);width:300px;padding:20px;background:#fafbfe;color:var(--bk-pi);border:2px solid var(--bk-pi);border-radius:8px;box-shadow:0 22px 50px rgba(5,10,50,.5)}
.bk-ph{margin:0 0 10px;font-size:14px;font-weight:600;color:#586194}
.bk-sw{display:flex;gap:9px;flex-wrap:wrap;margin-bottom:18px}
.bk-swatch{position:relative;width:28px;height:28px;padding:0;border:2px solid #fff;outline:1px solid #8d96c4;border-radius:50%;cursor:pointer;transition:transform 120ms ease}
.bk-swatch:hover{transform:scale(1.1)}
.bk-swatch.sel{outline:2px solid var(--bk-pi);outline-offset:2px}
.bk-swatch:focus-visible,.bk-custom:focus-within{outline:3px solid #2338b8;outline-offset:2px}
.bk-custom{display:grid;place-items:center;background:#fff;border:1px dashed #586194;outline:0;overflow:hidden;color:#586194;font-size:17px;line-height:1}
.bk-custom.sel{outline:2px solid var(--bk-pi);outline-offset:2px;border-style:solid;border-color:#fff}
.bk-custom input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;border:0;padding:0}
.bk-prow{display:grid;gap:8px;margin-top:4px}
.bk-pbtn{height:42px;padding:0 14px;border:2px solid var(--bk-pi);border-radius:6px;background:transparent;color:var(--bk-pi);font-family:var(--bk-sans);font-weight:650;font-size:14px;cursor:pointer;transition:background .15s ease,color .15s ease}
.bk-pbtn:hover:not(:disabled){background:var(--bk-pi);color:#fff}
.bk-pbtn:disabled{opacity:.35;cursor:not-allowed}
.bk-pbtn:focus-visible{outline:3px solid #2338b8;outline-offset:2px}
.bk-pbtn-soft{background:#e6eaff}
.bk-status{margin:14px 0 0;font-size:14px;color:#586194}
.bk-status.ok{color:#1d7a4a;font-weight:650}

@media (max-height:700px){.bk-live{display:none}}
@media (max-width:640px){
.bk-ctl{gap:8px}
.bk-nav{padding:0 14px}
.bk-pop{margin-left:0}
}
@media (prefers-reduced-motion:reduce){.bk *{transition:none!important}}
`;

/* cartoon theme for the notebook: ink outlines, cream desk, chunky controls */
const BK_THEME = `
.bk{--bk-sans:"Nunito",system-ui,Arial,sans-serif;--bk-pi:#1d1b2e;--bk-text:#3c3852;color:var(--ink)}
.bk-live{color:var(--ink-soft);font-weight:700}
.bk-stage:focus-visible{outline-color:var(--ink)}
.bk-shadow{background:radial-gradient(ellipse at center,rgba(29,27,46,.22),rgba(29,27,46,0) 70%)}
.bk-paper{background-color:#fffdf7;background-image:radial-gradient(circle,rgba(29,27,46,.16) 1.3px,transparent 1.6px);background-size:22px 22px;background-position:8px 8px;border:3px solid var(--ink);border-radius:inherit}
.bk-stack{background:#fffdf7;border:3px solid var(--ink)}
.bk-stack-r{box-shadow:6px 6px 0 var(--ink)}
.bk-front{box-shadow:6px 6px 0 var(--ink)}
.bk-front-cover{box-shadow:6px 6px 0 var(--ink)}
.bk-end{box-shadow:none;border:3px solid var(--ink)}
.bk-pn{color:var(--ink-soft);font-family:"Nunito",sans-serif;font-weight:800}
.bk-mono{color:var(--ink-soft);font-family:"Nunito",sans-serif;font-weight:800;letter-spacing:.04em}
.bk-t{font-family:"Fredoka",sans-serif;font-weight:700;color:var(--ink);letter-spacing:0}
.bk-body{font-size:16px;color:var(--ink-2)}
.bk-fine{color:var(--ink-soft)}
.bk-h-in{font-family:"Fredoka",sans-serif;font-weight:600;color:var(--ink);letter-spacing:0}
.bk-h-in:hover{background:rgba(255,197,61,.2)}
.bk-h-in:focus,.bk-ta:focus{border-color:var(--ink);box-shadow:0 0 0 4px rgba(255,197,61,.55);background:#fff}
.bk-h-in::placeholder,.bk-ta::placeholder{color:#8e88a6}
.bk-ta{color:var(--ink-2)}
.bk-toc button{font-family:"Fredoka",sans-serif;font-weight:500}
.bk-toc button:hover span{color:#c2304f}
.bk-toc button.empty span{color:#8e88a6}
.bk-toc i{border-bottom:2px dotted rgba(29,27,46,.35)}
.bk-toc b{color:var(--ink-soft)}
.bk-turn{border:3px solid var(--ink);border-radius:999px;background:#fff;color:var(--ink);font-family:"Nunito",sans-serif;font-weight:800;box-shadow:0 3px 0 var(--ink)}
.bk-turn:hover{background:var(--accent,#ffc53d);color:var(--ink)}
.bk-cta{background:var(--ink);color:#fff;border:3px solid var(--ink);border-radius:999px;font-family:"Fredoka",sans-serif;font-weight:600;font-size:16px;min-height:50px;box-shadow:0 4px 0 #000}
.bk-cta:hover{background:#ffc53d;color:var(--ink)}
.bk-sign{font-family:"Fredoka",sans-serif;font-weight:600;font-size:26px;line-height:34px;color:var(--ink);transform:rotate(-2deg)}
.bk-cover{border:3px solid var(--ink);border-radius:3px 16px 16px 3px}
.bk-cover::after{border-color:rgba(29,27,46,.35);border-radius:4px 12px 12px 4px}
.bk-spine{border-right:3px solid var(--ink)}
.bk-cover-title{font-family:"Fredoka",sans-serif;font-weight:700;letter-spacing:0}
.bk-brand,.bk-cover-subtitle,.bk-namefield span{font-family:"Nunito",sans-serif;font-weight:800}
.bk-in{font-family:"Fredoka",sans-serif}
.bk-open{border:3px solid var(--ink);border-radius:999px;background:#fff;color:var(--ink);font-family:"Fredoka",sans-serif;font-weight:600;font-size:15px;box-shadow:0 4px 0 var(--ink)}
.bk-open:hover{background:var(--accent,#ffc53d)}
.bk-nav{background:#fff;color:var(--ink);border:3px solid var(--ink);border-radius:999px;font-family:"Fredoka",sans-serif;font-weight:600;font-size:15px;box-shadow:0 4px 0 var(--ink)}
.bk-nav:hover:not(:disabled){background:#ffc53d;border-color:var(--ink);color:var(--ink)}
.bk-nav:active:not(:disabled){transform:translateY(3px);box-shadow:0 1px 0 var(--ink)}
.bk-nav-next{background:var(--ink);color:#fffdf7;border-color:var(--ink)}
.bk-nav-next:hover:not(:disabled){background:#3c3852;color:#fffdf7;border-color:var(--ink)}
.bk-nav-tool[aria-expanded="true"]{background:#ffc53d;color:var(--ink)}
.bk-dot{border:3px solid var(--ink)}
.bk-dots button::before{background:rgba(29,27,46,.25)}
.bk-dots button.on::before{background:var(--ink)}
.bk-panel{background:#fffdf7;color:var(--ink);border:3px solid var(--ink);border-radius:24px;box-shadow:0 8px 0 var(--ink)}
.bk-ph{color:var(--ink-soft);font-family:"Nunito",sans-serif;font-weight:800}
.bk-swatch{border:3px solid var(--ink);outline:0}
.bk-swatch.sel{outline:3px solid var(--ink);outline-offset:3px}
.bk-swatch:focus-visible,.bk-custom:focus-within{outline:3px solid var(--ink);outline-offset:3px}
.bk-custom{background:#fff;border:2px dashed var(--ink);color:var(--ink)}
.bk-custom.sel{border:3px solid var(--ink)}
.bk-pbtn{border:3px solid var(--ink);border-radius:14px;background:#fff;color:var(--ink);font-family:"Fredoka",sans-serif;font-weight:600;font-size:15px;box-shadow:0 3px 0 var(--ink)}
.bk-pbtn:hover:not(:disabled){background:var(--ink);color:#fffdf7}
.bk-pbtn-soft{background:#ffc53d}
.bk-status{color:var(--ink-soft);font-weight:700}
.bk-status.ok{color:#1f7a53}
`;

export default function AnvixLandingPage() {
  const [mood, setMood] = useState<Mood>("idle");
  const [room, setRoom] = useState(0);
  const [album, setAlbum] = useState(0);
  const [track, setTrack] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [bad, setBad] = useState<Record<string, true>>({}); // sound files that could not be loaded
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [menuOpen, setMenuOpen] = useState(false);

  const bubble: Record<Mood, string> = {
    idle: "Hi, main Nib hoon, Anvix ka study buddy. Ek jagah chuno aur chhote se start karte hain.",
    think: "Try it from memory first. Then check the answer.",
    cheer: "Ek aur topic done. Anvix ko tum pe proud hai!",
    sleep: "Tomorrow is for resting. You've done enough today.",
  };

  /* The lesson player. Each track plays its own sound file. If the file is missing, a built-in chime plays and the bar still runs. */
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const loadedSrc = useRef("");
  const trackCount = albums[album].tracks.length;
  const current = albums[album].tracks[track];
  const src = current.sound;
  const usingChime = !!bad[src];

  useEffect(() => {
    const au = new Audio();
    au.preload = "auto";
    audioRef.current = au;
    return () => { au.pause(); audioRef.current = null; };
  }, []);

  useEffect(() => {
    const au = audioRef.current;
    if (!au) return;
    const onErr = () => { const key = loadedSrc.current; if (key) setBad((b) => ({ ...b, [key]: true })); };
    const onTime = () => { if (au.duration > 0) setProgress((au.currentTime / au.duration) * 100); };
    const onEnd = () => {
      if (track + 1 < trackCount) { setTrack(track + 1); setProgress(0); }
      else { setPlaying(false); setProgress(0); }
    };
    au.addEventListener("timeupdate", onTime);
    au.addEventListener("ended", onEnd);
    au.addEventListener("error", onErr);
    return () => { au.removeEventListener("timeupdate", onTime); au.removeEventListener("ended", onEnd); au.removeEventListener("error", onErr); };
  }, [track, trackCount]);

  /* real audio */
  useEffect(() => {
    const au = audioRef.current;
    if (!au) return;
    if (usingChime) { au.pause(); return; }
    if (loadedSrc.current !== src) {
      loadedSrc.current = src;
      au.src = src;
      au.currentTime = 0;
    }
    if (playing) {
      au.play().catch((e: unknown) => {
        if (e instanceof DOMException && e.name === "NotSupportedError") setBad((b) => ({ ...b, [src]: true }));
        else if (!(e instanceof DOMException && e.name === "AbortError")) setPlaying(false);
      });
    } else {
      au.pause();
    }
  }, [playing, src, usingChime]);

  /* built-in chime: play it once, then run the progress bar for the length of the track */
  useEffect(() => {
    if (!(playing && usingChime)) return;
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        ctxRef.current = ctxRef.current ?? new AC();
        void ctxRef.current.resume();
        playChime(ctxRef.current, track + album);
      }
    } catch { /* audio can be blocked, the bar still runs */ }
    const total = Math.max(3, lenToSeconds(current.length)) * 1000;
    const start = Date.now();
    const id = window.setInterval(() => {
      const p = ((Date.now() - start) / total) * 100;
      if (p >= 100) {
        window.clearInterval(id);
        if (track + 1 < trackCount) { setTrack(track + 1); setProgress(0); }
        else { setPlaying(false); setProgress(0); }
      } else {
        setProgress(p);
      }
    }, 100);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, usingChime, track, album]);

  const pickAlbum = (i: number) => {
    setPlaying(false);
    setAlbum(i);
    setTrack(0);
    setProgress(0);
  };
  const pickTrack = (i: number) => {
    if (i === track && audioRef.current) audioRef.current.currentTime = 0;
    setTrack(i);
    setProgress(0);
    setPlaying(true);
  };
  const next = () => {
    setTrack((t) => Math.min(t + 1, albums[album].tracks.length - 1));
    setProgress(0);
  };
  const prev = () => {
    setTrack((t) => Math.max(t - 1, 0));
    setProgress(0);
  };

  /* "Anvix, explain": the browser's own free voice reads the lesson out loud. No mp3 needed. */
  const [speaking, setSpeaking] = useState(false);
  const speak = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    if (speaking) { synth.cancel(); setSpeaking(false); return; }
    setPlaying(false);
    const u = new SpeechSynthesisUtterance(`${current.title}. ${current.lesson}`);
    u.lang = "en-IN";
    u.rate = 0.95;
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    synth.cancel();
    setSpeaking(true);
    synth.speak(u);
  };
  /* stop the voice when the lesson changes, when a track starts playing, and when leaving the page */
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }, [album, track]);
  useEffect(() => {
    if (!playing || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }, [playing]);
  useEffect(() => () => { if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel(); }, []);

  const closeMenu = () => setMenuOpen(false);

  const selectedRoom = rooms[room];

  return (
    <main id="top">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <a href="#places" className="skip">Skip to content</a>

      <header className="top">
        <div className="wrap top-in">
          <Link className="brand" href="/">
            <span className="brand-dot" aria-hidden="true">a</span>anvix
          </Link>
          <nav className="nav" aria-label="Main">
            <a href="#places">Places</a>
            <a href="#notebook">Notebook</a>
            <a href="#features">Features</a>
            <a href="#lessons">Lessons</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className="top-actions">
            <Link className="log" href="/login">Log in</Link>
            <Link className="btn btn-accent btn-small" href="/signup">Start free</Link>
            <button type="button" className="menu-btn" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} aria-controls="menu-panel" onClick={() => setMenuOpen((v) => !v)}>
              <VIcon name={menuOpen ? "close" : "menu"} size={22} />
            </button>
          </div>
        </div>
        <div id="menu-panel" className={`wrap menu-panel${menuOpen ? " open" : ""}`}>
          <a href="#places" onClick={closeMenu}>Places</a>
          <a href="#notebook" onClick={closeMenu}>Notebook</a>
          <a href="#features" onClick={closeMenu}>Features</a>
          <a href="#lessons" onClick={closeMenu}>Lessons</a>
          <a href="#faq" onClick={closeMenu}>FAQ</a>
          <Link href="/login" onClick={closeMenu}>Log in</Link>
        </div>
      </header>

      <section className="wrap hero">
        <div className="hero-copy">
          <h1>Study a little.<br />Remember a lot.</h1>
          <p>Anvix helps you study. It turns your notes into short lessons, asks you questions, and reminds you of things before you forget them.</p>
          <div className="hero-actions">
            <Link className="btn btn-accent" href="/signup">Start free</Link>
            <a className="btn" href="#places">See the places</a>
          </div>
          <p className="hero-note">Free to start. Built for MSBTE K-Scheme students.</p>
        </div>

        <div className="hero-stage">
          <Stickers where="hero" />
          <div className="bubble" aria-live="polite">{bubble[mood]}</div>
          <Nib mood={mood} width={220} />
          <div className="today" aria-label="Example progress for today">
            <div className="today-row"><span>Today&apos;s session (example)</span><span>3 of 5 topics</span></div>
            <div className="bar"><i style={{ width: "60%" }} /></div>
          </div>
          <div className="hero-actions" style={{ marginTop: 16 }}>
            <button type="button" className="btn btn-small" onClick={() => setMood("cheer")}>Cheer Nib on</button>
            <button type="button" className="btn btn-small" onClick={() => setMood("think")}>Make Nib think</button>
            <button type="button" className="btn btn-small" onClick={() => setMood("sleep")}>Rest</button>
            {mood !== "idle" && <button type="button" className="btn btn-small" onClick={() => setMood("idle")}>Wake up</button>}
          </div>
        </div>
      </section>

      <section className="wrap section" id="places">
        <div className="section-head">
          <h2>Four places to study.</h2>
          <p>Pick a place and Nib will take you there. Each place has one job.</p>
          <Stickers where="places" />
        </div>
        <div className="map">
          <div className="world">
            <p className="world-hint">Tap a place. Nib walks there.</p>
            <div className="world-ground" role="group" aria-label="Study places">
              <svg className="world-path" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <path d="M14 32 C26 32 26 52 38 52 S50 32 62 32 S74 52 84 52" />
              </svg>
              {rooms.map((r, i) => (
                <button
                  key={r.id}
                  type="button"
                  className="room"
                  style={{ left: `${r.x}%`, top: i % 2 === 0 ? 30 : 100, "--c": r.color } as React.CSSProperties}
                  aria-pressed={room === i}
                  onClick={() => { setRoom(i); setMood(r.mood); }}
                >
                  <span className="room-no" aria-hidden="true">{i + 1}</span>
                  <span className="room-ico" aria-hidden="true"><VIcon name={r.icon} size={40} /></span>
                  {r.label}
                </button>
              ))}
              <div className="walker" style={{ left: `${selectedRoom.x}%` }} aria-hidden="true">
                <Nib mood={selectedRoom.mood} width={90} />
              </div>
            </div>
            <p className="world-desc">You&apos;re in: {selectedRoom.title}</p>
          </div>
          <aside className="room-panel" aria-live="polite" style={{ "--c": selectedRoom.color } as React.CSSProperties}>
            <div className="room-panel-top">
              <span className="room-panel-ico" aria-hidden="true"><VIcon name={selectedRoom.icon} size={40} /></span>
              <div>
                <p className="room-step">Place {room + 1} of {rooms.length}</p>
                <h3>{selectedRoom.title}</h3>
              </div>
            </div>
            <div className="room-body">
              <p>{selectedRoom.desc}</p>
              <ul>
                {selectedRoom.points.map((p) => <li key={p}>{p}</li>)}
              </ul>
            </div>
            <div className="room-nav">
              <button type="button" onClick={() => { const n = (room + rooms.length - 1) % rooms.length; setRoom(n); setMood(rooms[n].mood); }}>← Back</button>
              <button type="button" className="next" onClick={() => { const n = (room + 1) % rooms.length; setRoom(n); setMood(rooms[n].mood); }}>Next place →</button>
            </div>
          </aside>
        </div>
      </section>

      <section className="wrap section" id="notebook" aria-label="Notebook">
        <div className="section-head">
          <h2>Your notebook, already started.</h2>
          <p>Open the notebook and read the general knowledge notes. Edit them or write your own. It saves on your device.</p>
          <Stickers where="notebook" />
        </div>
        <AnvixBook ctaHref="/signup" />
      </section>

      <section className="wrap section" id="features" aria-label="Features">
        <div className="section-head">
          <h2>What Anvix can do.</h2>
          <p>Six things that make studying easier.</p>
        </div>
        <ul className="features">
          {FEATURES.map((f) => (
            <li key={f.title} className="feature" style={{ "--tint": f.color } as React.CSSProperties}>
              <span className="feature-icon" aria-hidden="true"><VIcon name={f.icon} size={44} /></span>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="wrap section" id="lessons">
        <div className="section-head">
          <h2>Lessons, like songs in an album.</h2>
          <p>Pick a subject, then a lesson. Each lesson takes a few minutes.</p>
          <Stickers where="lessons" />
        </div>
        <div className="player" style={{ "--album": albums[album].color } as React.CSSProperties}>
          <div className="album">
            <div>
              <span className="album-tag">Subject {album + 1} of {albums.length}</span>
              <h3>{albums[album].name}</h3>
              <p>{albums[album].blurb}</p>
            </div>

            <div className={`disc-wrap${playing ? " spin" : ""}`} aria-hidden="true">
              <div className="disc" />
              <div className="disc-nib"><Nib mood={playing ? "cheer" : "idle"} width={74} /></div>
              <VIcon name="sparkle" size={36} className="deco" style={{ top: 0, right: 6, transform: "rotate(14deg)" }} />
              <VIcon name="heart" size={32} className="deco" style={{ bottom: 6, left: 4, transform: "rotate(-12deg)" }} />
            </div>

            <div>
              <p className="now" aria-live="polite">
                <span className={`eq${playing ? " on" : ""}`} aria-hidden="true"><i /><i /><i /><i /></span>
                {playing ? "Now playing" : "Paused"}: {current.title}
              </p>
              {usingChime && process.env.NODE_ENV !== "production" && (
                <p className="sound-note">
                  Dev note: <b>{current.sound.split("/").pop()}</b> is not in <b>public/sounds/</b>, so a built-in chime plays instead.
                </p>
              )}
              <div className="progress" role="progressbar" aria-label="Lesson progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}>
                <div className="progress-bar"><i style={{ width: `${progress}%` }} /></div>
              </div>
              <div className="controls">
                <button type="button" className="ctl" aria-label="Previous lesson" onClick={prev}><VIcon name="prev" size={24} /></button>
                <button
                  type="button"
                  className="ctl ctl-main"
                  aria-label={playing ? "Pause" : "Play"}
                  onClick={() => setPlaying((v) => !v)}
                >
                  <VIcon name={playing ? "pause" : "play"} size={28} />
                </button>
                <button type="button" className="ctl" aria-label="Next lesson" onClick={next}><VIcon name="next" size={24} /></button>
              </div>
            </div>
          </div>

          <div className="tracks">
            <div className="album-select" role="group" aria-label="Choose a subject">
              {albums.map((a, i) => (
                <button key={a.name} type="button" aria-pressed={album === i} onClick={() => pickAlbum(i)}>
                  {a.name}
                </button>
              ))}
            </div>
            <ul className="track-list">
              {albums[album].tracks.map((t, i) => (
                <li key={t.title}>
                  <button
                    type="button"
                    className="track"
                    aria-current={track === i ? "true" : undefined}
                    onClick={() => pickTrack(i)}
                  >
                    <span className="track-n" aria-hidden="true">{track === i && playing ? <VIcon name="play" size={16} /> : i + 1}</span>
                    <span style={{ flex: 1 }}>
                      {t.title}
                      <span className="track-meta" style={{ display: "block" }}>{t.fx} · {t.length}</span>
                    </span>
                    {track === i && <span className={`eq eq-sm${playing ? " on" : ""}`} aria-hidden="true"><i /><i /><i /></span>}
                  </button>
                </li>
              ))}
            </ul>
            <div className="lesson-card" aria-live="polite">
              <div className="lesson-nib" aria-hidden="true"><Nib mood={speaking ? "cheer" : "think"} width={64} /></div>
              <div>
                <p className="lesson-h">Anvix says</p>
                <p className="lesson-t">{current.lesson}</p>
                <button type="button" className="btn btn-small btn-accent" style={{ marginTop: 10 }} onClick={speak}>
                  <VIcon name="mic" size={20} /> {speaking ? "Stop" : "Anvix, explain"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="wrap section" id="faq">
        <div className="faq">
          <div>
            <h2>Questions</h2>
            <p>Quick answers to common questions.</p>
            <Stickers where="faq" />
            <Nib mood="think" width={150} />
          </div>
          <div className="faq-list">
            {faqs.map(([q, a], i) => {
              const open = openFaq === i;
              return (
                <article key={q} className={`faq-item${open ? " faq-open" : ""}`}>
                  <button type="button" aria-expanded={open} aria-controls={`faq-${i}`} id={`faq-q-${i}`} onClick={() => setOpenFaq(open ? null : i)}>
                    <span>{q}</span>
                    <b aria-hidden="true">{open ? "−" : "+"}</b>
                  </button>
                  <div className="faq-a" id={`faq-${i}`} role="region" aria-labelledby={`faq-q-${i}`} aria-hidden={!open}>
                    <div><p>{a}</p></div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <div className="wrap">
        <section className="closing">
          <Stickers where="closing" />
          <Nib mood="cheer" width={150} />
          <div>
            <h2>Notes lao. Anvix aur Nib wait kar rahe hain.</h2>
            <p>Add one page of notes today. Start small.</p>
            <Link className="btn btn-ink" href="/signup">Start free</Link>
          </div>
        </section>
      </div>

      <footer className="wrap foot">
        <div className="foot-in">
          <Link className="brand" href="/"><span className="brand-dot" aria-hidden="true">a</span>anvix</Link>
          <nav className="foot-links" aria-label="Footer">
            <Link href="/pricing">Pricing</Link>
            <Link href="/login">Log in</Link>
            <Link href="/signup">Sign up</Link>
          </nav>
        </div>
        <p>An academic project for MSBTE K-Scheme students. Built by {TEAM.join(", ")}.</p>
        <p>© {new Date().getFullYear()} Anvix. Made for students.</p>
      </footer>

      {/* decorative stickers sit last in the page, so they never come before real content for keyboard or screen-reader users */}
      <Stickers where="page" />
    </main>
  );
}