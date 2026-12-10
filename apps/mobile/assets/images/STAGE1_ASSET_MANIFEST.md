# Stage 1 artwork inspection

Source: the approved Components and Onboarding folders in the Smart Lamp Google Drive. The PNGs are copied unchanged. Dimensions are width × height in pixels.

| File | Dimensions | Transparency and content |
| --- | --- | --- |
| pendant_off.png | 1199 × 1312 | RGBA; transparent corner; complete unlit lamp |
| pendant_bulb.png | 1190 × 1322 | RGBA; corner alpha 1/255; separate warm bulb/glow |
| pendant_warm.png | 1312 × 1199 | RGBA; transparent corner; complete warm-lit lamp |
| pendant_blue.png | 1199 × 1312 | RGBA; transparent corner; complete blue-lit lamp |
| pendant_purple.png | 1312 × 1199 | RGBA; transparent corner; complete purple-lit lamp |

The images do not share a registered canvas. The shared component scales and positions each complete lit image against the off image's canvas, using copper shade edge matching, then cross-fades the registered layers over 350 ms. The original PNG files remain unchanged. The shades are not identical artwork, so registration reduces movement but cannot make every detail pixel-identical. The separate bulb has a different canvas and remains unmodified and unused.

The original onboarding reference is 500 × 1008. Button samples used for the shared gradient are #F2C983 (top), #E9BD74 (middle) and #C99952 (bottom), with dark #1B0D05 text. The visual uses a dark serif label, pill shape and right arrow on onboarding. Font and measurements are approximated from the reference because its source design values were not supplied.
