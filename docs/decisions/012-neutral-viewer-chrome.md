# Decision 012: the viewer's own interface is neutral and recedes

Status: accepted, 13 December 2026.

## Decision

The viewer is a place where people judge other designs, often for hours. Its own interface
must not change how the screenshot looks, compete with it for attention or tire the eyes.

1. **No hue in the chrome.** Backgrounds, panels, text and controls are neutral greys with
   zero chroma. There are no warm or cool tints and no brand colour.
2. **Colour means something.** Colour appears only on status marks (failure, warning,
   missing, approved) and on comment pins. Status colours are desaturated and small: dots and
   text, never filled panels.
3. **Emphasis comes from lightness, not hue.** The primary action, Approve, is the lightest
   element in the dark theme and the darkest in the light theme. It has no colour.
4. **Dark grey, not black. Off-white, not white.** The dark theme uses #1c1c1c to #2f2f2f
   with text at #e3e3e3. The light theme is a neutral grey, not paper white.
5. **The reviewer chooses the surround.** The grey around the screenshot is dark, mid
   (photographic mid grey) or light, set independently of the theme (`g`) and remembered,
   so the eye does not re-adapt between surround and screen. Matrix uses it too, with no
   gaps between columns: each row is one strip with 1px translucent mid-grey seams, because
   crossing gaps make phantom dark spots (the Hermann grid illusion).
6. **The interface stays out of the way.** No bars: every control floats over a full-screen
   surface, grouped by job into as few layers as possible (path, screens, review loop, view
   dock; the viewer plan names them). Panels float over the screenshot and never resize it;
   scrollbars never take the edge margin; navigation does not collapse piece by piece.
   Focus mode (`f`) hides everything but the screenshot. Commenting opens a popover where
   the reviewer clicks and takes no permanent space.
7. **One surface, not boxes.** Controls stay ghost until hovered or pressed; only floating
   layers carry a ring and a soft shadow. Text is 13–14px Geist, with icons for viewports,
   pin and focus. There is no display type and no motion.

There are two themes, dark (the default) and light. Both follow every rule above.

## Why

- **Surround colour changes perceived colour.** Colour-critical viewing specifies a neutral
  grey surround ([ISO 3664](https://babelcolor.com/cta_iso3664-2.htm);
  [X-Rite](https://www.xritephoto.com/documents/literature/en/StandardViewingNTK_EN.pdf):
  neutral matte, 10–60% reflectance), and image tools say the same of their interface
  ([Photoshop and Lightroom](https://photography.tutsplus.com/tutorials/want-better-color-use-neutral-gray-themes-in-adobe-photoshop-and-lightroom--cms-23342)).
  Warm chrome would tint every screenshot, so the Darkroom and Putty themes were dropped.
- **Interfaces built for judging work recede.** Photoshop CS6 went dark to "remain in the
  background" ([CreativePro](https://creativepro.com/photoshop-cs6-beta-welcome-dark-side/));
  Figma UI3 keeps the work central and adds Minimize UI
  ([Figma](https://www.figma.com/blog/our-approach-to-designing-ui3/),
  [help](https://help.figma.com/hc/articles/23954856027159)); Lightroom's Lights Out dims
  the workspace ([Adobe](https://helpx.adobe.com/lightroom-classic/help/workspace-basics.html)).
  Focus mode is the same idea.
- **Saturated colour on dark tires the eyes; pure black and white raise contrast too far.**
  Material's dark theme uses #121212 and desaturated accents because vivid hues "vibrate"
  ([Material](https://m2.material.io/design/color/dark-theme)). The old orange Approve
  pulled the eye off the screenshot on every case.
- **Big brightness jumps cause strain**, though the effect size is debated
  ([reading rooms](https://pubmed.ncbi.nlm.nih.gov/17278493/),
  [surround](https://www.lrc.rpi.edu/resources/news/enews/Jan06/general308.html),
  [counter-evidence](https://www.cl.cam.ac.uk/~rkm38/pdfs/rempel09vvp.pdf)). Screenshots
  range from black to white, so the surround is the reviewer's choice.
- **Neither dark nor light suits everyone.** Dark on light reads better for proofreading
  ([Piepenbrock et al.](https://pubmed.ncbi.nlm.nih.gov/28166901/),
  [overview](https://cogsci.nl/blog/is-bright-text-on-a-dark-background-a-good-idea)); dark
  mode's fatigue benefit is mixed ([review](https://pmc.ncbi.nlm.nih.gov/articles/PMC11175232/)).
  Dark is the default so the screenshot is the brightest thing on screen; light is offered.

## What was not found, and alternatives

No published usability study of design-review tools exists; the rules come from
colour-viewing standards, image-editing tools and display ergonomics. We check them against
our own sessions and ask the first outside users which theme and surround they settle on.

- Branded themes (Graphite with orange, Putty with teal, Darkroom with amber): rejected,
  hue biases colour judgement and saturated accents compete with the work.
- Black (OLED) chrome: rejected, maximum contrast with light screenshots, halation.
- Automatic surround from the screenshot's average brightness: deferred to the real viewer,
  which can read the pixels.
