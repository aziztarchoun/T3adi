# T3adi? Brand Guidelines v1.0

> Last updated: 2026-12-28
> Status: Draft, waiting for the owner's review

T3adi? (تعدّي؟) is an open-source, community map of dangerous road conditions in
Tunisia. The name is the question every driver asks: can I get through?

## Quick Reference

| Element         | Value                                                          |
| --------------- | -------------------------------------------------------------- |
| Primary Color   | #FBB615                                                        |
| Secondary Color | #0F283C                                                        |
| Heading Font    | Baloo Bhaijaan 2                                               |
| Body Font       | Inter (Latin), Tajawal (Arabic)                                |
| Voice           | Local, Funny, Clear, Honest                                    |
| Main line       | اللي تعدّى قبلك، يقلّك. (Whoever passed before you tells you.) |

---

## 1. Color Palette

### Primary Colors

| Name           | Hex     | RGB             | Usage                                      |
| -------------- | ------- | --------------- | ------------------------------------------ |
| Road Yellow    | #FBB615 | rgb(251,182,21) | Main action, logo, "caution"               |
| Yellow Pressed | #E5A20A | rgb(229,162,10) | Hover and pressed state of the main action |

### Secondary Colors

| Name          | Hex     | RGB              | Usage                                                  |
| ------------- | ------- | ---------------- | ------------------------------------------------------ |
| Navy          | #0F283C | rgb(15,40,60)    | Text, header, dark buttons, logo                       |
| Selected Tint | #FFF4D6 | rgb(255,244,214) | Chosen tiles, chips and routes, with a 2px navy border |

### Neutral Palette

| Name           | Hex     | RGB              | Usage                       |
| -------------- | ------- | ---------------- | --------------------------- |
| Paper          | #F8F8F6 | rgb(248,248,246) | Page and post backgrounds   |
| White          | #FFFFFF | rgb(255,255,255) | Sheets, cards, text on dark |
| Text Secondary | #4B5B68 | rgb(75,91,104)   | Captions, helper text       |
| Border         | #C9D1D6 | rgb(201,209,214) | Dividers, tiles             |

### Semantic Colors

| State            | Hex     | Usage                                         |
| ---------------- | ------- | --------------------------------------------- |
| Safe marker      | #16A34A | Map marker, circle                            |
| Caution marker   | #FBB615 | Map marker, triangle                          |
| Dangerous marker | #DC2626 | Map marker, diamond                           |
| Blocked marker   | #111827 | Map marker, octagon                           |
| Success          | #15803D | Success messages, any green behind white text |
| Error            | #B91C1C | Error messages                                |

Severity is never shown by colour alone. Shape carries it too.

### Accessibility

Contrast ratios, WCAG 2.1:

| Pair                    | Ratio   | Use for                   |
| ----------------------- | ------- | ------------------------- |
| Navy on white           | 15.11:1 | Any text                  |
| Navy on Road Yellow     | 8.49:1  | Any text                  |
| Road Yellow on navy     | 8.49:1  | Any text                  |
| Text Secondary on white | 7.01:1  | Any text                  |
| White on #15803D        | 5.01:1  | Any text                  |
| White on #DC2626        | 4.82:1  | Any text                  |
| White on #16A34A        | 3.29:1  | Icons and large text only |
| White on Road Yellow    | 1.77:1  | Never. Use navy           |

Minimum: 4.5:1 for text, 3:1 for large text and icons.

---

## 2. Typography

### Font Stack

```css
--font-heading: "Baloo Bhaijaan 2", "Tajawal", sans-serif;
--font-body: "Inter", "Tajawal", sans-serif;
```

One heading font covers Arabic and Latin, so both look like the same brand.

### Type Scale (app)

| Element       | Size       | Weight | Font    |
| ------------- | ---------- | ------ | ------- |
| Sheet title   | 24 to 26px | 800    | Heading |
| Section title | 17 to 18px | 700    | Heading |
| Body          | 16px       | 400    | Body    |
| Button        | 16px       | 700    | Body    |
| Secondary     | 14px       | 400    | Body    |

---

## 3. Logo Usage

The mark is a road inside a question mark. It is the "?" of the name, so
don't type a second "?" beside it.

### Variants

Files are in `../design assets/refined/logo/`.

| Variant    | File           | Use Case                         |
| ---------- | -------------- | -------------------------------- |
| Bilingual  | `bilingual-*`  | Banners, website, print          |
| Stacked    | `stacked-*`    | Square spaces                    |
| Latin      | `latin-*`      | App header in French and English |
| Arabic     | `arabic-*`     | App header in Arabic             |
| Mark       | `mark-*`       | Avatar, watermark                |
| Small mark | `mark-small-*` | 32px and smaller                 |

Endings: `-color` on light, `-on-dark` on navy, `-mono-navy` and `-mono-white`
on yellow, photos or one-colour print. The owner has not yet chosen between
bilingual and stacked as the main logo.

### Clear Space

Keep the height of the yellow dot free on every side.

### Don'ts

- Don't redraw, rotate, stretch, outline or add shadows
- Don't recolour outside the four endings above
- Don't mirror the mark in Arabic layouts
- Don't use the full mark under 32px. Use the small one
- Don't use the original files outside `refined/`

---

## 4. Voice & Tone

### Brand Personality

| Trait      | Description                                              |
| ---------- | -------------------------------------------------------- |
| **Local**  | Talks like a Tunisian driver, not like an institution    |
| **Funny**  | Jokes about the road and our habits, never about victims |
| **Clear**  | One idea, few words, understood at a glance              |
| **Honest** | Says who the data comes from and what it can't promise   |

### Languages

| Where     | Language                                                       |
| --------- | -------------------------------------------------------------- |
| Instagram | Derja in Arabic script first, some Arabizi, French for support |
| App       | Arabic, French, English. French uses "vous"                    |
| GitHub    | English                                                        |

### Tone by Context

| Context        | Tone                  | Example                                           |
| -------------- | --------------------- | ------------------------------------------------- |
| Reels          | Sketches, playful     | "عادي، نعدّي!" then "لا."                         |
| Posts          | Short and direct      | "المطر صبّت؟ شوف الخريطة قبل ما تخرج."            |
| App buttons    | Say the action        | "Signaler"                                        |
| Error messages | Calm, what to do next | "Impossible d'envoyer le signalement. Réessayez." |
| Safety notes   | Serious, no jokes     | "N'utilisez pas la carte en conduisant."          |

### Forbidden Phrases

- "Safe road" (or طريق آمن: we can't guarantee it. Say "someone got through")
- "Official data" (it comes from users)
- "Real-time" (reports can be old. Show their age)
- "Thousands of users" (or any number we can't prove)

### Always

- Show "بيانات من الناس، موش رسمية" or "Données communautaires, pas officielles" in the app and in videos
- Tell people to stop the car before reporting
- Never show a driver using the phone while the car is moving
- Never joke about a real accident or a real place where someone was hurt

---

## 5. Imagery Guidelines

### Characters

| Character | Shape                  | Personality                                   |
| --------- | ---------------------- | --------------------------------------------- |
| تعدّي     | Green circle           | Relaxed, helpful                              |
| رد بالك   | Yellow triangle        | Curious, a bit worried. The reporter          |
| ما تعدّيش | Red diamond            | Strict, firm                                  |
| مسكّرة    | Black octagon          | Tired, final                                  |
| الحفرة    | Dark hole, yellow eyes | The villain. Proud, hungry, scared of the map |

### Illustrations

- Flat shapes, thick navy outlines, round corners
- White outline around signs
- Tunisian settings: domes, arched windows, rain, wide roads
- Don't copy another app's mascot, colours or jokes

### Icons and markers

Files are in `../design assets/refined/markers/`. The shape shows severity and
the symbol shows the hazard.

---

## 6. Design Components

| Element               | Value                                                    |
| --------------------- | -------------------------------------------------------- |
| Main button           | #FBB615 background, #0F283C text, 52px high, 14px radius |
| Dark button           | #0F283C background, white text                           |
| Outlined button       | White, 1.5px #8795A0 border                              |
| Focus ring            | 3px #0F283C, 3px offset. #FBB615 on navy                 |
| Sheets                | 22px radius on the top corners                           |
| Smallest touch target | 44px                                                     |

Don't use the old teal #03AB82. It is too close to the "safe" green. Full app
spec: `../design assets/refined/mockup/MOCKUP.md`.

---

## 7. For AI agents

- The live colour source is `apps/web/src/index.css` and
  `apps/web/tailwind.config.js`. Change colours there.
- Don't run the brand skill's `sync-brand-to-tokens.cjs` in this repo, with or
  without `--force`. It would create a second set of tokens in `assets/`, and it
  does not look inside `apps/web`, so it may not warn you.
- If a rule here conflicts with a request, tell the owner before going ahead.

---

## Changelog

| Version | Date       | Changes       |
| ------- | ---------- | ------------- |
| 1.0     | 2026-12-28 | First version |
