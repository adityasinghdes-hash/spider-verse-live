# 🕷️ SPIDER-VERSE LIVE MIRROR (Free Browser Multiverse AR)

A **\$0, 100% browser-based TouchDesigner-style interactive Spider-Verse mirror** built for classrooms, projectors, laptops, and phones.

Walk in front of the webcam — **multiple people in the frame** are each automatically transformed into a **different Spider-Man universe** while your **real room background stays 100% live**.

## Features
- **Multi-Person Tracking (up to 6 people simultaneously):** Every classmate gets a unique Spider-Man persona:
  - **Miles Morales** (`Earth-1610`) — black/red webbed mask + bursting comic lightning & doodles
  - **Spider-Man 2099** (`Earth-928`) — sharp crimson angular visor + neon magenta rim & cyber hexagons
  - **Peter B. Parker** (`Earth-616B`) — classic scarlet mask with blinking/squinting eyes + Spider-Sense waves
  - **Pavitr Prabhakar / Spider-Man India** (`Earth-50101`) — red/gold/turquoise mask + golden wrist bangles + Mumbattan rays
  - **Spider-Gwen** (`Earth-65`) — white hooded mask + pastel magenta/cyan watercolor splatters
  - **Spider-Punk / Hobie Brown** (`Earth-138`) — animated metallic mohawk spikes + anarchy zine rings
- **Real Background Preserved:** Uses live on-device MediaPipe segmentation so the room stays crisp 60 FPS while portals and comic bursts appear *behind* the people.
- **Spider-Verse "Animated on 2s" Feel:** People can animate at stepped comic framerate while the room stays smooth 60 FPS.
- **Interactive Classroom Gestures:**
  - 🙌 **Both hands raised above head** → Multiverse Glitch Swap (everyone swaps universes!)
  - ✋ **Raise one hand** → `THWIP!` shoots a comic web from your wrist
  - 👥 **Walk close to another Spider-Person** → Triggers Spider-Sense (`"YOU'RE LIKE ME!"`)
- **Classroom Kiosk Mode (`K` / `H`)** + **Comic Cover Photo Snapshot (`C`)** + **Procedural Web Audio SFX** (zero external audio files).

## How to Run Locally (10 seconds)
Because browsers require `localhost` or `HTTPS` for webcam access, serve the folder with any static server:

```powershell
# Using Python (built-in)
cd spider-verse-mirror
python -m http.server 8080
```
Then open **http://localhost:8080** in Chrome, Edge, or Safari!

## How to Share with Everyone for \$0
Upload the `spider-verse-mirror` folder to **GitHub Pages**, **Vercel**, or **Netlify Drop** — there is no backend, no API key, and zero hosting cost. Every user's device runs the AI tracking locally in their own browser.
